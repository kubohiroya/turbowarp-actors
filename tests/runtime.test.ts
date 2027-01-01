import {EventEmitter} from 'node:events';
import {describe, expect, it, vi} from 'vitest';
import {CLONES_PORT, installClones, ACTORS_PORT, createExtension, installActors, type ActorTarget,
  type ActorVM, type Result, type ScratchApi, type Thread} from '../src/bundle-module.js';

const named = (name: string) => ({
  name: {name: 'actorName', type: '', value: name},
  health: {name: 'HP', type: '', value: 5}
});
const value = <T>(result: Result<T>): T => {
  if (!result.ok) throw Error(result.code);
  return result.value;
};
function project() {
  const stage: ActorTarget = {id: 'stage', isStage: true};
  const owner = {id: 'owner', isOriginal: true, sprite: {name: '村人'}, variables: named('')};
  const clone = (id: string, name: string) =>
    ({...owner, id, isOriginal: false, x: 12, y: -42, direction: 18, size: 50, visible: false, variables: named(name)});
  const a = clone('a', ' 花子 '), b = clone('b', '太郎'), c = clone('c', '');
  const targets: ActorTarget[] = [stage, owner, a, b, c];
  const threads: Thread[] = [];
  const startScript = vi.fn(() => {
    const thread: Thread = {};
    threads.push(thread);
    return thread;
  });
  const vm = Object.assign(new EventEmitter(), {
    targets, threads, getThreadExecutionPort: () => ({startScript}), _stopThread: vi.fn()
  }) satisfies ActorVM;
  const scratch: ScratchApi = {
    vm: {runtime: vm},
    extensions: {unsandboxed: true, register: vi.fn()},
    BlockType: {COMMAND: 'command', REPORTER: 'reporter', BOOLEAN: 'Boolean', HAT: 'hat'},
    ArgumentType: {STRING: 'string', NUMBER: 'number', BOOLEAN: 'Boolean'},
    Cast: {toString: String, toBoolean: Boolean, toNumber: Number},
    translate: Object.assign((message: string | {default: string}) =>
      typeof message === 'string' ? message : message.default, {language: 'ja-JP'})
  };
  const remove = (target: ActorTarget) => {
    targets.splice(targets.indexOf(target), 1);
    vm.emit('targetWasRemoved', target);
  };
  const service = installActors(vm);
  const api = service.forTarget(stage);
  const after = () => vm.emit('AFTER_EXECUTE');
  const before = () => vm.emit('BEFORE_EXECUTE');
  return {stage, owner, a, b, c, targets, clone, remove, service, api, vm, scratch, after, before, threads, startScript};
}

describe('live clones', () => {
  it('orders unnamed clones by creation, gives frozen copies and rejects replaced, foreign or orphaned clones', () => {
    const {vm, stage, owner, a, b, c, clone, targets, api, service, remove} = project();
    expect(installActors(vm)).toBe(service);
    expect(installClones(vm)).toBe(service);
    expect(CLONES_PORT).toBe(ACTORS_PORT);
    expect(CLONES_PORT).toBe(Symbol.for('@kubohiroya/turbowarp-actors/actors/v1'));
    expect(api.self()).toBeNull();
    expect(service.forTarget(owner).self()).toBeNull();
    const refs = value(api.list('村人'));
    expect(refs).toEqual([a,b,c].map(target => service.forTarget(target).self()));
    targets.reverse();
    expect(value(api.list('村人'))).toEqual(refs);
    const ref = value(api.find('村人', '花子'));
    const snapshot = value(api.read(ref));
    expect(snapshot).toEqual({ref, name: '花子', sprite: '村人', x: 12, y: -42, size: 50, direction: 18, visible: false});
    expect(Object.isFrozen(snapshot)).toBe(true);
    a.x = 24;
    expect(snapshot.x).toBe(12);
    expect(project().api.valid(ref)).toBe(false);
    remove(a);
    const replacement = clone(a.id, '花子');
    targets.push(replacement);
    expect(value(api.find('村人', '花子'))).not.toBe(ref);
    expect(api.read(ref)).toEqual({ok: false, code: 'STALE_REF'});
    remove(owner);
    expect(service.forTarget(replacement).self()).toBeNull();
    expect(service.forTarget(stage).valid(refs[2]!)).toBe(false);
    const stranger = service.forTarget({...stage});
    expect(stranger.list('村人')).toMatchObject({code: 'NO_TARGET'});
  });

  it('observes edits and ambiguous or missing names and changes only the existing local scalar', () => {
    const {api, service, a, b, c} = project();
    expect(api.nameSelf('太郎')).toMatchObject({code: 'NOT_CLONE'});
    expect(api.find('村人', '  ')).toMatchObject({code: 'NOT_FOUND'});
    expect(service.forTarget(c).nameSelf(' 花子')).toMatchObject({code: 'DUPLICATE_NAME'});
    expect(c.variables.name.value).toBe('');
    b.variables.name.value = '花子';
    expect(api.find('村人', '花子')).toMatchObject({code: 'AMBIGUOUS'});
    expect(service.forTarget(a).nameSelf('  ')).toMatchObject({ok: true});
    expect(value(api.find('村人', '花子'))).toEqual(service.forTarget(b).self());
    c.variables.name.type = 'list';
    expect(service.forTarget(c).nameSelf('新')).toMatchObject({code: 'NO_VARIABLE'});
    expect(c.variables.name.value).toBe('');
  });

  it.each(['PROJECT_START', 'PROJECT_LOADED', 'PROJECT_STOP_ALL'])('invalidates ports and pending work on %s', async event => {
    const {after, before, vm, api, service, stage} = project();
    const prior = value(api.find('村人', '花子'));
    const listener = vi.fn();
    api.onChange(listener);
    const calls = vi.fn(() => new Promise(() => {}));
    Reflect.set(vm, Symbol.for('@kubohiroya/turbowarp-named-functions/function-calls/v1'), {callResult: calls});
    const pending = api.findWhere({ownerId: 'owner'}, 'test');
    after();
    vm.emit(event);
    before();
    expect(await pending).toMatchObject({code: 'CANCELLED'});
    expect(api.list('村人')).toMatchObject({code: 'NO_TARGET'});
    expect(service.forTarget(stage).valid(prior)).toBe(false);
    expect(listener).not.toHaveBeenCalled();
    service.dispose();
    expect(Reflect.has(vm, ACTORS_PORT)).toBe(false);
    expect(vm.eventNames()).toEqual([]);
  });

  it('defers changes by one step and holds each last snapshot on its stage thread only', () => {
    const {after, before, api, service, a, b, stage, clone, targets, remove, threads, startScript} = project();
    const listener = vi.fn();
    const off = api.onChange(listener);
    const transient = clone('x', 'Gone');
    targets.push(transient);
    remove(transient);
    const blocks = {
      getScripts: () => ['gone'],
      getBlock: () => ({opcode: 'kubohiroyaactors_whenChanged', fields: {KIND: {value: 'removed'}, SPRITE: {value: '村人'}}})
    };
    Object.assign(stage, {blocks});
    Object.assign(a, {blocks});
    after();
    expect(listener).not.toHaveBeenCalled();
    before();
    expect(listener).toHaveBeenCalledTimes(3);
    off(); off();
    remove(a); remove(b);
    after();
    expect(startScript).not.toHaveBeenCalled();
    before();
    expect(listener).toHaveBeenCalledTimes(3);
    expect(startScript).toHaveBeenCalledTimes(2);
    expect(startScript).toHaveBeenCalledWith('gone', stage);
    expect(threads.map(thread => service.snapshotFor(thread)?.name)).toEqual(['花子','太郎']);
    const first = threads.shift()!;
    expect(api.valid(service.snapshotFor(first)!.ref)).toBe(false);
    after();
    expect(service.snapshotFor(first)).toBeUndefined();
  });
});

describe('queries and blocks', () => {
  it('reads only the selected clone and copies nested values without Named Values', () => {
    const {api, a, b, owner, scratch, stage, remove} = project();
    const ref = value(api.find('村人', '花子'));
    const variable = {ownerId: owner.id, variableId: 'health'};
    const object = {hp: [10]};
    Object.assign(a.variables.health, {value: object});
    b.variables.health.value = 23;
    owner.variables.health.value = 100;
    const ext = createExtension(scratch);
    const args = {REF: ref, VARIABLE: ext.variableItems().find(item => item.text.endsWith(' / HP'))!.value};
    const util = {target: stage, thread: {}};
    expect(ext.readVariable(args, util)).toBe('{"hp":[10]}');
    expect(ext.hasVariable(args, util)).toBe(true);
    expect(JSON.parse(String(ext.listVariables(args, util)))).toEqual(['actorName', 'HP']);
    const copy = value(api.readVariable(ref, variable)) as typeof object;
    copy.hp.push(77);
    expect(object.hp).toEqual([10]);
    expect(value(api.readVariable(value(api.find('村人', '太郎')), variable))).toBe(23);
    expect(owner.variables.health.value).toBe(100);
    const list = value(api.listVariables(ref));
    expect(list[1]).toEqual({...variable, name: 'HP'});
    expect(Object.isFrozen(list)).toBe(true);
    expect(Object.isFrozen(list[1])).toBe(true);
    expect(api.readVariable(ref, {...variable, ownerId: 'other'})).toMatchObject({code: 'INVALID_VARIABLE'});
    remove(a);
    expect(ext.hasVariable(args, util)).toBe(false);
    expect(ext.listVariables(args, util)).toBe('[]');
    expect(ext.lastError({}, util)).toBe('STALE_REF');
    expect(api.readVariable(ref, variable)).toMatchObject({code: 'STALE_REF'});
    api.dispose();
    expect(api.listVariables(ref)).toMatchObject({code: 'NO_TARGET'});
  });

  it('excludes cloud, list, stage-only and missing variables and checks existence without reading values', () => {
    const {api, owner, a, stage, scratch} = project();
    const ref = value(api.find('村人', '花子'));
    const variable = {ownerId: owner.id, variableId: 'health'};
    stage.variables = {global: {name: 'HP', type: '', value: 99}};
    for (const target of [owner, a]) Object.assign(target.variables, {
      cloud: {name: 'cloud', type: '', value: 0, isCloud: true},
      items: {name: 'list', type: 'list', value: []}
    });
    Object.assign(a.variables.health, {value: () => 1});
    expect(value(api.hasVariable(ref, variable))).toBe(true);
    expect(api.readVariable(ref, variable)).toMatchObject({code: 'INVALID_VALUE'});
    expect(createExtension(scratch).variableItems().map(item => item.text)).toEqual(['村人 / actorName', '村人 / HP']);
    for (const variableId of ['global', 'items', 'cloud', 'gone', '__proto__']) {
      const choice = {...variable, variableId};
      expect(value(api.hasVariable(ref, choice))).toBe(false);
      expect(api.readVariable(ref, choice)).toMatchObject({code: 'INVALID_VARIABLE'});
    }
    Object.assign(a.variables.health, {isCloud: true});
    expect(value(api.hasVariable(ref, variable))).toBe(false);
    expect(value(api.listVariables(ref)).map(item => item.variableId)).toEqual(['name']);
  });

  it('restores a menu after reload without following names or mismatched owners', () => {
    const saved = createExtension(project().scratch).variableItems('stage').find(item => item.text.endsWith(' / HP'))!.value;
    expect(JSON.parse(saved)).toEqual({variableId: 'health'});
    const {scratch, a, targets, owner, stage, api} = project();
    const ext = createExtension(scratch);
    owner.id = 'new-runtime-id';
    owner.variables.health.name = 'Life';
    a.variables.health.value = 23;
    const ref = value(api.find('村人', '花子'));
    const get = (choice: string) => ext.readVariable({REF: ref, VARIABLE: choice}, {target: stage, thread: {}});
    expect(get(saved)).toBe(23);
    expect(value(api.listVariables(ref))[1]?.name).toBe('Life');
    expect(get(JSON.stringify({ownerId: 'owner', variableId: 'health'}))).toBe('');
    expect(get(JSON.stringify({ownerId: owner.id, variableId: 'health'}))).toBe(23);
    targets.push({...owner, id: 'other', sprite: {name: 'Other'}});
    expect(get(saved)).toBe(23);
    expect(ext.variableItems('stage').map(item => item.text)).toEqual(['村人, Other / actorName', '村人, Other / Life']);
    targets.pop();
    Reflect.deleteProperty(owner.variables, 'health');
    Object.assign(owner.variables, {newId: {name: 'Life', value: 10, type: ''}});
    expect(get(saved)).toBe('');
    expect(value(api.hasVariable(ref, {ownerId: owner.id, variableId: 'health'}))).toBe(false);
  });

  it('passes the captured predicate unchanged and revalidates the initial set after awaits', async () => {
    const {api, a, c, remove, service, vm, targets, clone} = project();
    const selected = service.forTarget(c).self();
    const predicate = '{"$function":"choose","with":{"scope":{"n":1}}}';
    const callResult = vi.fn(async () => ({ok: true, value: true as unknown}));
    callResult.mockImplementationOnce(async () => {
      targets.push(clone('new', '追加'));
      return {ok: true, value: true};
    }).mockImplementationOnce(async () => {
      remove(a);
      return {ok: true, value: false};
    });
    const sprite = {ownerId: 'owner'};
    expect(await api.findWhere(sprite, predicate)).toMatchObject({code: 'UNAVAILABLE'});
    Reflect.set(vm, Symbol.for('@kubohiroya/turbowarp-named-functions/function-calls/v1'), {callResult});
    expect(value(await api.findWhere(sprite, predicate))).toEqual([selected]);
    expect(callResult).toHaveBeenLastCalledWith(predicate, [selected], 'stage', {signal: expect.any(AbortSignal)});
    expect(callResult).toHaveBeenCalledTimes(3);
    callResult.mockResolvedValue({ok: true, value: 1});
    expect(await api.findWhere(sprite, predicate)).toMatchObject({code: 'NOT_BOOLEAN'});
  });

  it('isolates loop frames and errors across threads, skips removed and excludes new clones', () => {
    const {scratch, stage, clone, remove, targets, a, b, c, service} = project();
    const ext = createExtension(scratch);
    const util = {target: stage, thread: {}, stackFrame: {}, startBranch: vi.fn()};
    const inner = {...util, stackFrame: {}};
    const other = {...util, thread: {}};
    const args = {SPRITE: '村人'};
    const first = service.forTarget(a).self();
    ext.forEach(args, util);
    expect(ext.current({}, util)).toBe(first);
    expect(ext.current({}, other)).toBe('');
    expect(ext.lastError({}, other)).toBe('OUTSIDE_LOOP');
    expect(ext.lastError({}, util)).toBe('');
    ext.forEach(args, inner);
    ext.forEach(args, inner);
    expect(ext.current({}, inner)).toBe(service.forTarget(b).self());
    ext.forEach(args, inner);
    ext.forEach(args, inner);
    expect(ext.current({}, util)).toBe(first);
    remove(b);
    targets.push(clone('extra', '追加'));
    ext.forEach(args, util);
    expect(ext.current({}, util)).toBe(service.forTarget(c).self());
    ext.forEach(args, util);
    expect(ext.current({}, util)).toBe('');
    expect(ext.count(args, other)).toBe(3);
    expect(ext.lastError({}, other)).toBe('');
  });

  it('resolves key blocks per sprite and tracks errors in the calling thread only', async () => {
    const {scratch, stage, owner, a, b, vm} = project();
    const extension = createExtension(scratch);
    const args = {SPRITE: '村人', KEY: 'hana', EVENT: 'hit', DATA: 'arrived'};
    const target = {target: a, thread: {}};
    const other = {target: b, thread: {}};
    const caller = {target: stage, thread: {}};
    for (const invalid of [stage, owner]) {
      const util = {target: invalid, thread: {}};
      extension.registerKey(args, util);
      expect(extension.lastError({}, util)).toBe('NOT_CLONE');
    }
    extension.registerKey(args, target);
    extension.registerKey(args, other);
    expect(extension.lastError({}, other)).toBe('DUPLICATE_KEY');
    expect(extension.getByKey(args, caller)).toBe(extension.self({}, target));
    expect(extension.hasKey(args, caller)).toBe(true);
    await extension.sendToKey(args, caller);
    expect(extension.lastError({}, caller)).toBe('UNAVAILABLE');
    const deliverTo = vi.fn(async () => ({ok: true, value: {accepted: 1}}));
    Reflect.set(vm, Symbol.for('@kubohiroya/turbowarp-events/events/v1'), {
      version: 1, capabilities: () => ({targeted: true}), attachContext: vi.fn(), forTarget: () => ({deliverTo})
    });
    await extension.sendToKey(args, caller);
    expect(deliverTo).toHaveBeenCalledExactlyOnceWith(a, 'hit', 'arrived');
    expect(extension.lastError({}, caller)).toBe('');
    extension.unregisterKey({}, target);
    expect(extension.hasKey(args, caller)).toBe(false);
    expect(extension.lastError({}, caller)).toBe('');
    expect(extension.getByKey(args, caller)).toBe('');
    expect(extension.lastError({}, caller)).toBe('NOT_FOUND');
    await extension.sendToKey({...args, KEY: '花子'}, caller);
    expect(extension.lastError({}, caller)).toBe('NOT_FOUND');
    expect(deliverTo).toHaveBeenCalledOnce();
    expect(extension.lastError({}, other)).toBe('DUPLICATE_KEY');
  });

  it('never falls back to legacy names or direct sends when the installed v1 lacks key delivery', async () => {
    const {vm, scratch, stage, a, api, service} = project();
    const find = vi.fn(), sendTo = vi.fn();
    const keyOnly = {...api, find, sendTo};
    delete keyOnly.sendToKey;
    const ext = createExtension(scratch, keyOnly);
    const util = {target: stage, thread: {}};
    const args = {SPRITE: '村人', KEY: '花子', EVENT: 'hit', DATA: 'arrived'};
    service.forTarget(a).registerKey!('花子');
    expect(ext.hasKey(args, util)).toBe(true);
    await ext.sendToKey(args, util);
    expect(ext.lastError({}, util)).toBe('UNAVAILABLE');
    expect(find).not.toHaveBeenCalled();
    expect(sendTo).not.toHaveBeenCalled();
    service.dispose();
    Object.defineProperty(vm, CLONES_PORT, {value: {version: 1, forTarget: () => ({find, sendTo})}});
    const legacy = createExtension(scratch);
    legacy.registerKey(args, util);
    expect(legacy.lastError({}, util)).toBe('UNAVAILABLE');
    expect(legacy.getByKey(args, util)).toBe('');
    expect(legacy.hasKey(args, util)).toBe(false);
    await legacy.sendToKey(args, util);
    expect(legacy.lastError({}, util)).toBe('UNAVAILABLE');
    expect(find).not.toHaveBeenCalled();
    expect(sendTo).not.toHaveBeenCalled();
  });

  it('uses only targeted events and binds the exact context through thread continuation and abort', async () => {
    const {scratch, api, vm, a, stage, threads, before} = project();
    const ext = createExtension(scratch);
    const ref = value(api.find('村人', '花子'));
    expect(await api.sendTo(ref, 'x:Hit', 4)).toMatchObject({code: 'UNAVAILABLE'});
    const controller = new AbortController();
    const context = {kind: 'targeted', signal: controller.signal, data: 4};
    const detach = vi.fn();
    const attachContext = vi.fn(() => detach);
    const remove = vi.fn();
    type Receiver = (event: string, id: string, run: (context: unknown) => Promise<void>,
      options: {targeted: true}) => Result<() => void>;
    const receive = vi.fn<Receiver>(() => ({ok: true, value: remove}));
    const deliverTo = vi.fn(async () => ({ok: true, value: {accepted: 0}}));
    const service = {version: 1, capabilities: () => ({targeted: true}), attachContext,
      contextFor: () => context, forTarget: (target: ActorTarget) => target === stage ? {deliverTo} : {receive}};
    Reflect.set(vm, Symbol.for('@kubohiroya/turbowarp-events/events/v1'), service);
    expect(value(await api.sendTo(ref, 'x:Hit', 4))).toBe(0);
    expect(deliverTo).toHaveBeenCalledWith(a, 'x:Hit', 4);
    Object.assign(a, {blocks: {
      getScripts: () => ['direct'],
      getBlock: () => ({opcode: 'kubohiroyaactors_whenAddressed', fields: {EVENT: {value: 'x:Hit'}}})
    }});
    before();
    expect(receive).toHaveBeenCalledWith('x:Hit', 'direct', expect.any(Function), {targeted: true});
    const waiting = receive.mock.calls[0]![2](context);
    expect(attachContext).toHaveBeenCalledWith(threads[0], context);
    expect(ext.eventData({}, {thread: threads[0]!, target: a})).toBe(4);
    controller.abort();
    await waiting;
    expect(detach).toHaveBeenCalledTimes(1);
    expect(vm._stopThread).toHaveBeenCalledWith(threads[0]);
  });
});

const callsKey = Symbol.for('@kubohiroya/turbowarp-named-functions/function-calls/v1');
const sprite = {ownerId: 'owner'};
type Invoke = (predicate: string, args: string[], targetId: string,
  options: {onThread(thread: Thread): void}) => Promise<unknown>;

describe('Named Functions 0.29.1', () => {
  it('passes captures, the caller and each ref unchanged, and releases completed threads', async () => {
    const {api, vm} = project();
    const refs = value(api.list('村人'));
    const predicate = '{"$function":"test","with":{"args":{"wanted":"花子"}}}';
    const resolve = vi.fn(() => ({blockId: 'test'}));
    const call = vi.fn<Invoke>(async (callee, args, caller, {onThread}) => {
      expect(callee).toBe(predicate);
      expect(caller).toBe('stage');
      onThread({});
      return args[0] === refs[1];
    });
    Reflect.set(vm, callsKey, {resolve, call});
    expect(value(await api.findWhere(sprite, predicate))).toEqual([refs[1]]);
    expect(resolve).toHaveBeenCalledWith(predicate, 'stage');
    expect(call.mock.calls.map(([, args]) => args)).toEqual(refs.map(ref => [ref]));
    api.dispose();
    expect(vm._stopThread).not.toHaveBeenCalled();
  });

  it('distinguishes hidden, rejected and non-boolean calls, with no fallback after callResult', async () => {
    const {api, vm} = project();
    const call = vi.fn<Invoke>().mockRejectedValueOnce(Error('validation failed')).mockResolvedValue('true');
    const resolve = vi.fn().mockReturnValueOnce(undefined).mockReturnValue({});
    Reflect.set(vm, callsKey, {resolve, call});
    expect(await api.findWhere(sprite, 'hidden')).toMatchObject({code: 'NOT_FOUND'});
    expect(call).not.toHaveBeenCalled();
    expect(await api.findWhere(sprite, 'throws')).toMatchObject({code: 'EXECUTION_FAILED'});
    expect(await api.findWhere(sprite, 'text')).toMatchObject({code: 'NOT_BOOLEAN'});
    Reflect.set(vm, callsKey, {resolve, call, callResult: async () => ({ok: false, code: 'OUT_OF_SCOPE'})});
    expect(await api.findWhere(sprite, 'private')).toMatchObject({code: 'OUT_OF_SCOPE'});
    expect(call).toHaveBeenCalledTimes(2);
  });

  it('cancels just the stopped script on a shared target and releases its observer', async () => {
    const {scratch, vm, stage, threads, after, api} = project();
    const ext = createExtension(scratch);
    const caller = {isKilled: false};
    threads.push(caller);
    const prior = vm.listenerCount('AFTER_EXECUTE');
    const worker = {isKilled: false};
    const call = vi.fn<Invoke>((predicate, args, callerId, {onThread}) => {
      if (predicate !== 'wait') return Promise.resolve(true);
      onThread(worker);
      return new Promise(() => {});
    });
    Reflect.set(vm, callsKey, {resolve: () => ({}), call});
    const waiting = ext.findWhere({SPRITE: '村人', PREDICATE: 'wait'}, {thread: caller, target: stage});
    const other = api.findWhere(sprite, 'other');
    caller.isKilled = true;
    after();
    expect(await waiting).toBe('');
    expect(ext.lastError({}, {thread: caller, target: stage})).toBe('CANCELLED');
    expect(vm._stopThread).toHaveBeenCalledExactlyOnceWith(worker);
    expect(vm.listenerCount('AFTER_EXECUTE')).toBe(prior);
    expect(value(await other)).toHaveLength(3);
  });

  it('cancels before calling, while waiting for a delayed onThread, and when the provider changes', async () => {
    const {vm, api} = project();
    const call = vi.fn<Invoke>(() => new Promise(() => {}));
    Reflect.set(vm, callsKey, {resolve: () => ({}), call});
    const controller = new AbortController();
    const waiting = api.findWhere(sprite, 'delayed', {signal: controller.signal});
    controller.abort();
    expect(await waiting).toMatchObject({code: 'CANCELLED'});
    expect(await api.findWhere(sprite, 'delayed', {signal: controller.signal})).toMatchObject({code: 'CANCELLED'});
    expect(call).toHaveBeenCalledTimes(1);
    const thread = {isKilled: false};
    call.mock.calls[0]![3].onThread(thread);
    expect(vm._stopThread).toHaveBeenCalledExactlyOnceWith(thread);
    call.mockResolvedValue(true);
    const pending = api.findWhere(sprite, 'test');
    Reflect.deleteProperty(vm, callsKey);
    expect(await pending).toMatchObject({code: 'CANCELLED'});
    expect(call).toHaveBeenCalledTimes(2);
  });
});
