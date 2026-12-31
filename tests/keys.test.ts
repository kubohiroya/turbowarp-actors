import {EventEmitter} from 'node:events';
import {describe, expect, it, vi} from 'vitest';
import {Registry} from '../src/registry.js';
import {CLONES_PORT, installClones, supportsCloneKeys, type CloneTarget, type CloneVM, type Result} from '../src/bundle-module.js';

const value = <T>(r: Result<T>) => {
  if (!r.ok) throw Error(r.code);
  return r.value;
};
const sprite = {ownerId: 'owner'};
function install(vm: CloneVM) {
  const service = installClones(vm);
  if (!supportsCloneKeys(service)) throw Error('Key support missing');
  return service;
}
function project(size = 3) {
  const stage: CloneTarget = {id: 'stage', isStage: true};
  const owner = {id: sprite.ownerId, isOriginal: true, sprite: {name: 'Enemy'}};
  const other = {id: 'second', isOriginal: true, sprite: {name: 'Other'}};
  const make = (id: string, source = owner): CloneTarget => ({id, sprite: source.sprite, isOriginal: false});
  const a = make('a');
  const b = make('b');
  const c = make('c', other);
  const targets: CloneTarget[] = [stage, owner, other, a, b, c];
  for (let i = 3; i < size; i++) targets.push(make(String(i)));
  const vm = Object.assign(new EventEmitter(), {targets, threads: [], getThreadExecutionPort: () => ({startScript: vi.fn()})});
  const service = install(vm);
  const api = service.forTarget(stage);
  const step = () => { vm.emit('AFTER_EXECUTE'); vm.emit('BEFORE_EXECUTE'); };
  return {api, service, vm, stage, owner, a, b, c, make, step};
}

describe('clone keys', () => {
  it('detects a previously installed v1 service without replacing it', () => {
    const vm = {targets: []};
    const legacy = Object.freeze({version: 1, forTarget: () => ({})});
    Reflect.set(vm, CLONES_PORT, legacy);
    const service = installClones(vm);
    expect(service).toBe(legacy);
    expect(supportsCloneKeys(service)).toBe(false);
    expect(Reflect.get(vm, CLONES_PORT)).toBe(legacy);
  });

  it('keeps one exact key per clone, accepts unnamed clones and preserves both mappings on a collision', () => {
    const {api, service, owner, a, b, c} = project();
    expect(api.registerKey('x')).toMatchObject({code: 'NOT_CLONE'});
    expect(service.forTarget(owner).unregisterKey()).toMatchObject({code: 'NOT_CLONE'});
    const first = service.forTarget(a), second = service.forTarget(b), other = service.forTarget(c);
    expect(first.registerKey('  ')).toMatchObject({code: 'INVALID_KEY'});
    expect(api.getByKey(sprite, '')).toMatchObject({code: 'INVALID_KEY'});
    expect(api.hasKey(sprite, ' ')).toMatchObject({code: 'INVALID_KEY'});
    for (const key of ['  A ', 'A']) value(first.registerKey(key));
    value(second.registerKey('a'));
    value(other.registerKey('A'));
    expect(second.registerKey(' A ')).toMatchObject({code: 'DUPLICATE_KEY'});
    expect(value(api.getByKey(sprite, 'a'))).toBe(second.self());
    expect(value(api.getByKey(sprite, ' A '))).toBe(first.self());
    expect(value(api.getByKey({ownerId: 'second'}, 'A'))).toBe(other.self());
    const ref = first.self();
    value(first.registerKey('__proto__'));
    expect(value(api.hasKey(sprite, 'A'))).toBe(false);
    expect(api.getByKey(sprite, 'A')).toMatchObject({code: 'NOT_FOUND'});
    expect(value(api.getByKey(sprite, '__proto__'))).toBe(ref);
    value(first.unregisterKey());
    value(first.unregisterKey());
    expect(value(api.hasKey(sprite, '__proto__'))).toBe(false);
    expect(api.valid(ref!)).toBe(true);
    expect(value(api.list('Enemy'))).toEqual([ref, second.self()]);
    expect(a.variables).toBeUndefined();
  });

  it('does not inherit a key or change one through a legacy variable assignment', () => {
    const {api, service, vm, make, a, step} = project();
    step();
    const changes = vi.fn();
    api.onChange(changes);
    value(service.forTarget(a).registerKey('A'));
    a.variables = {name: {name: 'actorName', value: 'B', type: ''}};
    const added = make('late');
    vm.emit('targetWasCreated', added);
    expect(service.forTarget(added).registerKey('B')).toMatchObject({code: 'NO_TARGET'});
    added.variables = structuredClone(a.variables);
    vm.targets.push(added);
    const child = service.forTarget(added);
    expect(value(api.hasKey(sprite, 'B'))).toBe(false);
    expect(value(api.getByKey(sprite, 'A'))).toBe(service.forTarget(a).self());
    value(child.registerKey('B'));
    expect(value(api.getByKey(sprite, 'B'))).toBe(child.self());
    vm.emit('targetWasRemoved', added);
    expect(value(api.hasKey(sprite, 'B'))).toBe(false);
    vm.targets = vm.targets.filter(t => t !== added);
    step();
    expect(changes).not.toHaveBeenCalled();
  });

  it('rejects stale references across removal inside filter and same-id replacement before the next step', () => {
    const {api, service, vm, a, make, owner} = project();
    const first = service.forTarget(a);
    value(first.registerKey('A'));
    const prior = value(api.getByKey(sprite, 'A'));
    vm.targets = vm.targets.filter(t => {
      if (t !== a) return true;
      vm.emit('targetWasRemoved', a);
      expect(api.valid(prior)).toBe(false);
      return false;
    });
    const replacement = make('a');
    vm.targets.push(replacement);
    expect(value(api.hasKey(sprite, 'A'))).toBe(false);
    value(service.forTarget(replacement).registerKey('A'));
    expect(value(api.getByKey(sprite, 'A'))).not.toBe(prior);
    expect(first.registerKey('back')).toMatchObject({code: 'NO_TARGET'});
    vm.targets = vm.targets.filter(t => t !== owner);
    vm.emit('targetWasRemoved', owner);
    expect(value(api.hasKey(sprite, 'A'))).toBe(false);
    expect(service.forTarget(replacement).self()).toBeNull();
  });

  it.each(['PROJECT_START', 'PROJECT_STOP_ALL', 'PROJECT_LOADED', 'dispose'])('clears keys on %s', kind => {
    const {vm, service, api, a, stage} = project();
    const first = service.forTarget(a);
    value(first.registerKey('A'));
    const ref = value(api.getByKey(sprite, 'A'));
    expect(value(project().api.hasKey(sprite, 'A'))).toBe(false);
    if (kind === 'dispose') service.dispose();
    else vm.emit(kind);
    expect(first.registerKey('new')).toMatchObject({code: 'NO_TARGET'});
    const fresh = install(vm).forTarget(stage);
    expect(value(fresh.hasKey(sprite, 'A'))).toBe(false);
    expect(fresh.valid(ref)).toBe(false);
  });

  it('handles reordered arrays and renamed sprites while retaining creation order', () => {
    const {vm, api, service, a, b, owner, make} = project();
    const refs = [a, b].map(t => service.forTarget(t).self());
    const pending = make('pending');
    vm.targets.push(pending);
    vm.targets = [...vm.targets].reverse();
    value(service.forTarget(pending).registerKey('late'));
    const ref = value(api.getByKey(sprite, 'late'));
    owner.sprite.name = 'Pursuer';
    vm.emit('PROJECT_CHANGED');
    expect(service.resolveSprite('Enemy')).toMatchObject({code: 'NOT_FOUND'});
    expect(value(service.resolveSprite('Pursuer'))).toEqual(sprite);
    expect(value(api.list('Pursuer'))).toEqual([...refs, ref]);
    owner.sprite.name = 'Other';
    vm.emit('PROJECT_CHANGED');
    expect(service.resolveSprite('Other')).toMatchObject({code: 'AMBIGUOUS'});
  });

  it('fails closed without notifications or after an unannounced target replacement', () => {
    const {stage, a, vm, api, service, make} = project();
    const first = service.forTarget(a);
    value(first.registerKey('A'));
    const old = first.self()!;
    vm.targets[vm.targets.indexOf(a)] = make(a.id);
    expect(api.valid(old)).toBe(false);
    expect(api.getByKey(sprite, 'A')).toMatchObject({code: 'UNAVAILABLE'});
    const legacy = install({targets: vm.targets}).forTarget(stage);
    expect(legacy.hasKey(sprite, 'unknown')).toMatchObject({code: 'UNAVAILABLE'});
    expect(installClones(vm).capabilities?.()?.keys).toBe(false);
    expect(value(legacy.list('Enemy'))).toHaveLength(2);
  });

  it.each([true, false])('registers hats after thread port attachment with step=%s', async stepped => {
    const {vm, step, a, api, service} = project();
    const receive = vi.fn(() => ({ok: true, value: vi.fn()}));
    const deliverTo = vi.fn(async () => ({ok: true, value: {accepted: receive.mock.calls.length}}));
    const port = {receive, deliverTo};
    Reflect.set(vm, Symbol.for('@kubohiroya/turbowarp-events/events/v1'), {
      version: 1, capabilities: () => ({targeted: true}), forTarget: () => port, attachContext: vi.fn()
    });
    a.blocks = {
      getScripts: () => ['direct'],
      getBlock: () => ({opcode: 'kubohiroyaactors_whenAddressed', fields: {EVENT: {value: 'hit'}}})
    };
    const start = vm.getThreadExecutionPort;
    Reflect.deleteProperty(vm, 'getThreadExecutionPort');
    step();
    expect(receive).not.toHaveBeenCalled();
    vm.getThreadExecutionPort = start;
    if (stepped) step();
    const ref = service.forTarget(a).self()!;
    expect(value(await api.sendTo(ref, 'hit', 1))).toBe(1);
  });

  it('rebinds hats after Events resets its ports and releases the symbol observer on disposal', () => {
    const {service, vm, a, step} = project();
    a.blocks = {
      getScripts: () => ['direct'],
      getBlock: () => ({opcode: 'kubohiroyaactors_whenAddressed', fields: {EVENT: {value: 'hit'}}})
    };
    const remove = vi.fn();
    const receive = vi.fn(() => ({ok: true, value: remove}));
    const unsubscribe = vi.fn();
    let port = {receive};
    const events = {version: 1, capabilities: () => ({targeted: true}), forTarget: () => port,
      registrationEpoch: 0, attachContext: vi.fn()};
    Reflect.set(vm, Symbol.for('@kubohiroya/turbowarp-events/events/v1'), events);
    Reflect.set(vm, Symbol.for('@kubohiroya/turbowarp-named-values/symbols/v1'), {onChange: () => unsubscribe});
    step();
    expect(receive).toHaveBeenCalledOnce();
    port = {receive};
    events.registrationEpoch++;
    step();
    expect(remove).toHaveBeenCalledOnce();
    expect(receive).toHaveBeenCalledTimes(2);
    service.dispose();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it.each(['rename', 'delete', 'stop'])('pins a pending send across key reuse and %s', async change => {
    const {vm, service, stage, api, a, b} = project();
    let admit!: () => void;
    const pending = new Promise(resolve => { admit = () => resolve({ok: true, value: {accepted: 2}}); });
    const deliverTo = vi.fn(() => pending);
    const send = vi.fn();
    Reflect.set(vm, Symbol.for('@kubohiroya/turbowarp-events/events/v1'), {
      version: 1, capabilities: () => ({targeted: true}), attachContext: vi.fn(),
      forTarget: () => ({deliverTo, send})
    });
    const first = service.forTarget(a);
    value(first.registerKey('seat'));
    const lookup = vi.spyOn(Registry.prototype, 'getByKey');
    try {
      const event = {symbolId: 'hit'};
      const payload = {n: 1};
      const result = api.sendToKey!(sprite, 'seat', event, payload);
      expect(deliverTo).toHaveBeenCalledWith(a, event, payload);
      if (change === 'delete') {
        vm.targets = vm.targets.filter(target => target !== a);
        vm.emit('targetWasRemoved', a);
      } else if (change === 'stop') vm.emit('PROJECT_STOP_ALL');
      else value(first.registerKey('other'));
      value(service.forTarget(b).registerKey('seat'));
      admit();
      expect(await result).toEqual(change === 'rename' ? {ok: true, value: 2}
        : {ok: false, code: change === 'delete' ? 'STALE_REF' : 'CANCELLED'});
      expect(lookup).toHaveBeenCalledOnce();
      expect(deliverTo).toHaveBeenCalledOnce();
      expect(send).not.toHaveBeenCalled();
      expect(value(service.forTarget(stage).getByKey(sprite, 'seat'))).toBe(service.forTarget(b).self());
    } finally {
      lookup.mockRestore();
    }
  });

  it('restores the receiver after temporary port loss within a single VM tick', async () => {
    const {vm, service, api, a, step} = project();
    value(service.forTarget(a).registerKey('seat'));
    const remove = vi.fn();
    const receive = vi.fn(() => ({ok: true, value: remove}));
    const deliverTo = vi.fn();
    const port = {receive, deliverTo};
    a.blocks = {
      getScripts: () => ['direct'],
      getBlock: () => ({opcode: 'kubohiroyaactors_whenAddressed', fields: {EVENT: {value: 'hit'}}})
    };
    Reflect.set(vm, Symbol.for('@kubohiroya/turbowarp-events/events/v1'), {
      version: 1, capabilities: () => ({targeted: true}), attachContext: vi.fn(), forTarget: () => port
    });
    step();
    const engine = vm.getThreadExecutionPort;
    Reflect.set(vm, 'getThreadExecutionPort', () => undefined);
    expect(await api.sendToKey!(sprite, 'seat', 'hit', 1)).toEqual({ok: false, code: 'UNAVAILABLE'});
    expect(remove).toHaveBeenCalledOnce();
    vm.getThreadExecutionPort = engine;
    step();
    expect(receive).toHaveBeenCalledTimes(2);
    expect(deliverTo).not.toHaveBeenCalled();
  });

  it('refreshes only direct hats on edits and distinguishes zero matches from missing support', async () => {
    const {vm, service, api, a, step} = project();
    value(service.forTarget(a).registerKey('seat'));
    const send = () => api.sendToKey!(sprite, 'seat', 'hit', 1);
    expect(service.capabilities?.()).toEqual({keys: true, targeted: false});
    expect(await send()).toEqual({ok: false, code: 'UNAVAILABLE'});
    let event = 'hit';
    const getScripts = vi.fn(() => event ? ['normal', 'direct'] : []);
    a.blocks = {getScripts, getBlock: id => ({
      opcode: id === 'direct' ? 'kubohiroyaactors_whenAddressed' : 'event_whenbroadcastreceived',
      fields: {EVENT: {value: event}}
    })};
    const remove = vi.fn();
    const receive = vi.fn((value: string) => value === 'unknown'
      ? {ok: false, code: 'NOT_FOUND'} : {ok: true, value: remove});
    const deliverTo = vi.fn(async () => ({ok: true, value: {accepted: 0}}));
    const port = {receive, deliverTo};
    Reflect.set(vm, Symbol.for('@kubohiroya/turbowarp-events/events/v1'), {
      version: 1, capabilities: () => ({targeted: true}), attachContext: vi.fn(), forTarget: () => port
    });
    expect(service.capabilities?.()).toEqual({keys: true, targeted: true});
    expect(getScripts).not.toHaveBeenCalled();
    step();
    expect(receive).toHaveBeenCalledExactlyOnceWith('hit', 'direct', expect.any(Function), {targeted: true});
    const engine = vm.getThreadExecutionPort;
    Reflect.set(vm, 'getThreadExecutionPort', () => undefined);
    expect(service.capabilities?.()?.targeted).toBe(false);
    step();
    expect(remove).toHaveBeenCalledOnce();
    expect(await send()).toEqual({ok: false, code: 'UNAVAILABLE'});
    expect(deliverTo).not.toHaveBeenCalled();
    vm.getThreadExecutionPort = engine;
    expect(value(await send())).toBe(0);
    expect(receive).toHaveBeenCalledTimes(2);
    step();
    for (const next of ['other', '', 'unknown', 'hit']) {
      event = next;
      getScripts.mockClear();
      vm.emit('PROJECT_CHANGED');
      for (let i = 0; i < 3; ++i) expect(value(await send())).toBe(0);
      expect(getScripts).toHaveBeenCalledOnce();
    }
    expect(receive.mock.calls.map(([name]) => name)).toEqual(['hit', 'hit', 'other', 'unknown', 'hit']);
    expect(remove).toHaveBeenCalledTimes(3);
    service.dispose();
    expect(service.capabilities?.()).toEqual({keys: false, targeted: false});
    expect(remove).toHaveBeenCalledTimes(4);
  });

  it.each([10, 1000])('avoids target scans, name reads and hat scans after setup with %i clones', async size => {
    const {api, vm, service, a, step} = project(size);
    const getScripts = vi.fn(() => ['direct']);
    const getBlock = vi.fn(() => ({opcode: 'kubohiroyaactors_whenAddressed', fields: {EVENT: {value: 'hit'}}}));
    const receive = vi.fn(() => ({ok: true, value: vi.fn()}));
    const deliverTo = vi.fn(async () => ({ok: true, value: {accepted: 1}}));
    const port = {receive, deliverTo};
    Reflect.set(vm, Symbol.for('@kubohiroya/turbowarp-events/events/v1'), {
      version: 1, capabilities: () => ({targeted: true}), forTarget: () => port, attachContext: vi.fn()
    });
    a.blocks = {getScripts, getBlock};
    const source = vm.targets;
    let reads = 0;
    vm.targets = new Proxy(source, {get(target, prop, receiver) {
      if (typeof prop === 'string' && /^\d+$/.test(prop)) reads++;
      return Reflect.get(target, prop, receiver);
    }});
    step();
    const clone = service.forTarget(a);
    value(clone.registerKey('hit'));
    const readName = vi.fn(() => ({}));
    Object.defineProperty(a, 'variables', {get: readName});
    reads = 0;
    getScripts.mockClear();
    for (let i = 0; i < 5; i++) step();
    expect(reads).toBe(0);
    expect(value(service.resolveSprite('Enemy'))).toEqual(sprite);
    expect(value(await api.sendToKey!(sprite, 'hit', 'hit', 'data'))).toBe(1);
    expect(reads).toBeLessThanOrEqual(10);
    reads = 0;
    const ref = value(api.getByKey(sprite, 'hit'));
    expect(value(await api.sendTo(ref, 'hit', 'data'))).toBe(1);
    expect(deliverTo).toHaveBeenCalledWith(a, 'hit', 'data');
    expect(reads).toBeLessThanOrEqual(10);
    expect(getScripts).not.toHaveBeenCalled();
    expect(readName).not.toHaveBeenCalled();
    vm.emit('PROJECT_CHANGED');
    step();
    expect(getScripts).toHaveBeenCalledOnce();
  });
});
