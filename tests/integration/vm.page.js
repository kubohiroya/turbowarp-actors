import {installEvents} from '../../../turbowarp-events/lib-module/bundle-module.js';
import {installClones} from '../../lib-module/bundle-module.js';

const id = 'kubohiroyaactors';
const common = {
  lists: {}, broadcasts: {}, comments: {}, sounds: [], currentCostume: 0, volume: 100,
  costumes: [{name: 'blank', assetId: '0'.repeat(32), md5ext: '0'.repeat(32) + '.svg',
    dataFormat: 'svg', rotationCenterX: 0, rotationCenterY: 0}]
};
const block = (opcode, parent, next, inputs = {}, fields = {}) => ({
  opcode, parent, next, topLevel: !parent, shadow: false, inputs, fields, ...(!parent ? {x: 40, y: 20} : {})
});
const set = (parent, next, name, source) => block('data_setvariableto', parent, next,
  {VALUE: [3, source, [10, '']]}, {VARIABLE: [name, name]});
const add = (parent, next, name) => block('data_changevariableby', parent, next,
  {VALUE: [1, [4, '1']]}, {VARIABLE: [name, name]});
const stage = {
  ...common, isStage: true, name: 'Stage', layerOrder: 0, tempo: 60, videoTransparency: 50, videoState: 'off',
  variables: {changes: ['changes', 0], iterations: ['iterations', 0], last: ['last', '']},
  blocks: {
    watch: block(id + '_whenChanged', null, 'inc', {}, {SPRITE: ['Villager', null], KIND: ['added', null]}),
    inc: add('watch', null, 'changes'),
    run: block('event_whenflagclicked', null, 'pause'),
    pause: block('control_wait', 'run', 'iterate', {DURATION: [1, [4, '0']]}),
    iterate: block(id + '_forEach', 'pause', null, {SPRITE: [1, [10, 'Villager']], SUBSTACK: [2, 'tick']}),
    tick: add('iterate', 'summarize', 'iterations'),
    summarize: set('tick', null, 'last', 'name'),
    name: block(id + '_read', 'summarize', null, {REF: [3, 'ref', [10, '']], PROPERTY: [1, [10, 'name']]}),
    ref: block(id + '_current', 'name', null)
  }
};
const sprite = {
  ...common, name: 'Villager', isStage: false, visible: true, layerOrder: 1, x: 0, y: 0,
  size: 100, direction: 90, draggable: false, rotationStyle: 'all around',
  variables: {actor: ['actorName', ''], inbox: ['inbox', '']},
  blocks: {
    direct: block(id + '_whenAddressed', null, 'receive', {}, {EVENT: ['hit:Hit', null]}),
    receive: set('direct', null, 'inbox', 'payload'),
    payload: block(id + '_eventData', 'receive', null)
  }
};

globalThis.exercise = async (language, compiled) => {
  const host = await globalThis.EditorRuntime.start(globalThis.document.getElementById('workspace'), {locale: language});
  const {vm} = host;
  const runtime = vm.runtime;
  globalThis.Scratch = {
    ...globalThis.EditorRuntime.vmModules.ScratchCommon,
    translate: Object.assign(text => text, {language, setup() {}}),
    extensions: {unsandboxed: true, register: ext => host.registerExtension(ext)}, vm
  };
  await import('../../../turbowarp-named-values/dist/turbowarp-named-values.js');
  const events = installEvents(runtime);
  await import('../../dist/turbowarp-clones.js');
  await host.loadProject({targets: [stage, sprite], monitors: [], extensions: [id], meta: {semver: '3.0.0'}});
  vm.setCompilerOptions({enabled: compiled});
  const cloneService = installClones(runtime);
  const owner = runtime.targets.find(target => !target.isStage);
  const backdrop = runtime.getTargetForStage();
  backdrop.extensionStorage.kubohiroyanamedvalues = {version: 1, definitions: [
    {id: 'hit', kind: 'symbol', name: 'Hit', scope: 'global', use: 'event'}
  ]};
  runtime.greenFlag();
  const api = cloneService.forTarget(backdrop);
  runtime._step();
  const spriteRef = {ownerId: owner.id};
  const clones = ['A', 'Hanako', 'C'].map((name, index) => {
    const clone = owner.makeClone();
    runtime.addTarget(clone);
    const port = cloneService.forTarget(clone);
    port.nameSelf(name);
    const result = port.registerKey('seat-' + index);
    if (!result.ok) throw Error(result.code);
    return clone;
  });
  // Resolve before the next VM step. The key and the legacy name are independent.
  const ref = api.getByKey(spriteRef, 'seat-1').value;
  const sameClone = !!ref && ref === api.find('Villager', 'Hanako').value;
  const count = api.list('Villager').value?.length;
  let leak = false;
  events.forTarget(clones[1]).receive({symbolId: 'hit'}, 'normal', () => { leak = true; });
  const delivery = await api.sendTo(ref, {symbolId: 'hit'}, 'arrived');
  for (let i = 0; i < 15; ++i) {
    runtime._step();
    await Promise.resolve();
  }
  const inbox = clones.map(c => c.variables.inbox.value);
  const {iterations, changes, last} = backdrop.variables;
  const added = changes.value;
  // Saturate one active receiver plus 32 queued messages, then replace its clone.
  for (let index = 0; index < 33; ++index) {
    const result = await api.sendTo(ref, {symbolId: 'hit'}, 'old ' + index);
    if (!result.ok || result.value !== 1) throw Error(JSON.stringify(result));
  }
  const waiting = api.sendTo(ref, {symbolId: 'hit'}, 'too late');
  runtime.disposeTarget(clones[1]);
  const released = api.hasKey(spriteRef, 'seat-1');
  const replacement = owner.makeClone();
  runtime.addTarget(replacement);
  const newPort = cloneService.forTarget(replacement);
  newPort.nameSelf('Hanako');
  const registered = newPort.registerKey('seat-1');
  if (!registered.ok) throw Error(registered.code);
  const reused = api.find('Villager', 'Hanako').value === ref;
  const {code: blocked} = await Promise.race([
    waiting,
    new Promise((_, reject) => globalThis.setTimeout(() => reject(Error('Unreleased sender')), 3000))
  ]);
  runtime._step();
  await Promise.resolve();
  runtime._step();
  const leakedPayload = replacement.variables.inbox.value;
  const fresh = newPort.self();
  const rebound = !!fresh && fresh !== ref && api.getByKey(spriteRef, 'seat-1').value === fresh;
  // A provider-only reset must restore hats without a Clones send priming the index.
  let restored;
  if (events.registrationEpoch !== undefined) {
    events.reset();
    runtime._step();
    const direct = await events.forTarget(backdrop).deliverTo(replacement, {symbolId: 'hit'}, 'restored');
    if (!direct.ok) throw Error(direct.code);
    await Promise.resolve();
    runtime._step();
    restored = {accepted: direct.value.accepted, payload: replacement.variables.inbox.value};
  }
  runtime.stopAll();
  const nextRun = cloneService.forTarget(backdrop);
  const stale = !nextRun.valid(fresh);
  const cleared = nextRun.hasKey(spriteRef, 'seat-1');
  return {count, delivery, inbox, iterations: iterations.value, changes: added, last: last.value,
    sameClone, released, rebound, restored, cleared, stale, leak, blocked, reused, leakedPayload, port: !!runtime.getThreadExecutionPort};
};
