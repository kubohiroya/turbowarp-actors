import {extensionConfig} from './config.js';
import definitions from './block-definitions.json' with {type: 'json'};
import type {ScratchApi, TurboWarpExtension} from './runtime-api.js';
import {error, success, supportsCloneKeys, type Clone, type Clones, type CloneService, type CloneTarget,
  type CloneVM, type Ref, type Result, type Thread, type VariableRef} from './api.js';
import {events, symbols} from './delivery.js';
import {scalar} from './queries.js';
import {original, spriteName} from './registry.js';
import {CLONES_PORT, installClones} from './runtime.js';

type Args = Record<string, unknown>;
type Util = {target: CloneTarget; thread: Thread};
type LoopUtil = Util & {stackFrame: object; startBranch(branch: number, loop: boolean): void};
type Loop = {frame: object; refs: readonly Ref[]; index: number};
type MenuItem = {value: string; text: string};
const properties = {ref: '参照', sprite: 'スプライト', name: '名前', x: 'x座標', y: 'y座標',
  direction: '向き', size: '大きさ', visible: '表示中'};
const none = [{text: '—', value: ''}];
function asReporter(result: Result<unknown> | undefined) {
  if (!result?.ok) return result;
  const value = result.value;
  if (value == null) return success('');
  if (typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') return success(value);
  try {
    const text = JSON.stringify(value);
    if (text !== undefined) return success(text);
  } catch { /* Circular values cannot be represented as Scratch text. */ }
  return error('INVALID_VALUE');
}

function property(clone: Clone, key: unknown) {
  return typeof key === 'string' && Object.hasOwn(properties, key) ?
    success(clone[key as keyof Clone]) : error('INVALID_PROPERTY');
}

function ownerOf(vm: CloneVM | undefined, variableId: string) {
  const owners = vm?.targets.filter(t => original(t) && Object.hasOwn(t.variables ?? {}, variableId));
  return owners?.length === 1 ? owners[0] : undefined;
}

function variableRef(value: unknown, vm?: CloneVM): VariableRef | undefined {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    if (typeof parsed?.variableId !== 'string' || !parsed.variableId) return;
    // Legacy menus and direct callers provide a runtime owner. Never redirect a mismatched pair.
    if (typeof parsed.ownerId === 'string') return parsed;
    if (Object.hasOwn(parsed, 'ownerId')) return;
    const owner = ownerOf(vm, parsed.variableId);
    if (owner) return {ownerId: owner.id, variableId: parsed.variableId};
  } catch { /* A missing or obsolete choice cannot address a variable. */ }
}

export class ClonesExtension implements TurboWarpExtension {
  private readonly service?: CloneService;
  private readonly vm?: CloneVM;
  private readonly errors = new WeakMap<Thread, string>();
  private readonly loops = new WeakMap<Thread, Loop[]>();
  private readonly owned: boolean;

  constructor(private readonly scratch: ScratchApi, readonly api?: Clones) {
    const vm = scratch.vm?.runtime;
    this.owned = !api && !!vm && !Reflect.has(vm, CLONES_PORT);
    if (vm) {
      this.vm = vm;
      if (!api) this.service = installClones(vm, {
        projectOpcode: local => scratch.extensions.projectOpcode?.(local) ?? extensionConfig.id + '_' + local
      });
    }
  }

  dispose() {
    if (this.owned) this.service?.dispose();
  }

  getInfo() {
    const japanese = this.scratch.translate.language?.split('-')[0] === 'ja';
    const choices = (values: Record<string, string>) =>
      Object.entries(values).map(([value, label]) => ({text: japanese ? label : value, value}));
    return {
      id: extensionConfig.id,
      name: japanese ? 'クローン' : this.scratch.translate(definitions.extensionName),
      docsURI: extensionConfig.docsURI,
      blockIconURI: extensionConfig.blockIconURI,
      blocks: definitions.blocks.map(block => ({
        opcode: block.opcode,
        blockType: this.scratch.BlockType[block.blockType as keyof ScratchApi['BlockType']] ??
          block.blockType.toLowerCase(),
        text: japanese ? block.ja : this.scratch.translate(block.text),
        arguments: Object.fromEntries(Object.entries(block.arguments).map(([key, arg]) =>
          [key, {...arg, type: this.scratch.ArgumentType.STRING,
            ...(japanese && key === 'KEY' ? {defaultValue: '花子'} : {})}])),
        ...(block.opcode === 'whenChanged' ? {filter: ['stage']} :
          ['whenAddressed', 'registerKey', 'unregisterKey'].includes(block.opcode) ? {filter: ['sprite']} : {}),
        ...(block.blockType === 'EVENT' ? {isEdgeActivated: false, shouldRestartExistingThreads: false} : {}),
        ...(block.blockType === 'REPORTER' ? {disableMonitor: true} : {})
      })),
      menus: {
        ...definitions.menus,
        properties: {...definitions.menus.properties, items: choices(properties)},
        kinds: {...definitions.menus.kinds, items: choices({added: '増えた', removed: '消えた'})}
      }
    };
  }

  spriteItems() {
    const items = this.service?.spriteNames?.() ?? this.vm?.targets.filter(original).map(spriteName) ?? [];
    return items.length ? items : none;
  }

  eventItems(targetId?: string) {
    const id = targetId ?? this.vm?.getEditingTarget?.()?.id;
    const items = this.vm && id && symbols(this.vm)?.menuItems?.(id, 'event');
    return items?.length ? items : none;
  }

  variableItems(targetId?: string) {
    if (targetId && !this.vm?.targets.some(target => target.id === targetId)) return none;
    const items: MenuItem[] = [];
    for (const owner of this.vm?.targets.filter(original) ?? []) {
      for (const variableId of Object.keys(owner.variables ?? {})) {
        const local = scalar(owner, variableId);
        // Target IDs change on SB3 reload. Never resolve duplicate IDs by sprite order.
        if (local && ownerOf(this.vm, variableId) === owner) {
          items.push({text: spriteName(owner) + ' / ' + local.name, value: JSON.stringify({variableId})});
        }
      }
    }
    return items.length ? items : none;
  }

  hasProvider(_args?: Args, util?: Util) {
    if (util) this.errors.delete(util.thread);
    return !!this.api || (!!this.vm && !!this.service && Reflect.get(this.vm, CLONES_PORT) === this.service);
  }

  private port(util: Util): Clones | undefined {
    return this.api ?? this.service?.forTarget(util.target);
  }

  private result<T>(thread: Thread, result?: Result<T>, fallback = ''): T | string {
    if (result?.ok) {
      this.errors.delete(thread);
      return result.value;
    }
    this.errors.set(thread, result?.code ?? 'UNAVAILABLE');
    return fallback;
  }

  lastError(_: Args, {thread}: Util) { return this.errors.get(thread) ?? ''; }

  count(args: Args, util: Util) {
    const refs = this.port(util)?.list(String(args.SPRITE));
    return this.result(util.thread, refs?.ok ? success(refs.value.length) : refs);
  }

  isClone(_: Args, util: Util) {
    const port = this.port(util);
    return this.result(util.thread, port && success(!!port.self())) === true;
  }

  self(_: Args, util: Util) {
    const port = this.port(util);
    return this.result(util.thread, port && success(port.self() ?? ''));
  }

  registerKey(args: Args, util: Util) {
    this.result(util.thread, this.port(util)?.registerKey?.(String(args.KEY ?? '')));
  }

  unregisterKey(_: Args, util: Util) {
    this.result(util.thread, this.port(util)?.unregisterKey?.());
  }

  private keySprite(args: Args) {
    const name = String(args.SPRITE);
    if (this.service && supportsCloneKeys(this.service)) return this.service.resolveSprite(name);
    return this.api?.resolveSprite?.(name);
  }

  getByKey(args: Args, util: Util) {
    const sprite = this.keySprite(args);
    return this.result(util.thread, sprite?.ok ?
      this.port(util)?.getByKey?.(sprite.value, String(args.KEY ?? '')) : sprite);
  }

  hasKey(args: Args, util: Util) {
    const sprite = this.keySprite(args);
    return this.result(util.thread, sprite?.ok ?
      this.port(util)?.hasKey?.(sprite.value, String(args.KEY ?? '')) : sprite) === true;
  }

  async sendToKey(args: Args, util: Util) {
    const {thread} = util;
    const sprite = this.keySprite(args);
    this.result(thread, sprite?.ok ?
      await this.port(util)?.sendToKey?.(sprite.value, String(args.KEY ?? ''), args.EVENT, args.DATA) : sprite);
  }

  nameSelf(args: Args, util: Util) {
    this.result(util.thread, this.port(util)?.nameSelf(String(args.NAME)));
  }

  myName(_: Args, util: Util) {
    const port = this.port(util);
    const ref = port?.self();
    const clone = ref ? port?.read(ref) : port && error('NOT_CLONE');
    return this.result(util.thread, clone?.ok ? success(clone.value.name) : clone);
  }

  find(args: Args, util: Util) {
    return this.result(util.thread, this.port(util)?.find(String(args.SPRITE), String(args.NAME)));
  }

  valid(args: Args, util: Util) {
    const port = this.port(util);
    return this.result(util.thread, port && success(port.valid(String(args.REF)))) === true;
  }

  private stack(thread: Thread) {
    const frames = thread.stackFrames;
    let stack = this.loops.get(thread) ?? [];
    if (!thread.isCompiled && frames?.length) stack = stack.filter(loop => frames.some(f => f.executionContext === loop.frame));
    this.loops.set(thread, stack);
    return stack;
  }

  forEach(args: Args, util: LoopUtil) {
    const {thread, stackFrame} = util;
    const stack = this.stack(thread);
    const port = this.port(util);
    let loop = stack.find(entry => entry.frame === stackFrame);
    if (!loop) {
      const result = port?.list(String(args.SPRITE));
      if (!result?.ok) { this.result(thread, result); return; }
      loop = {frame: stackFrame, refs: result.value, index: -1};
      stack.push(loop);
    }
    this.errors.delete(thread);
    while (++loop.index < loop.refs.length) {
      if (!port?.valid(loop.refs[loop.index]!)) continue;
      util.startBranch(1, true);
      return;
    }
    stack.splice(stack.indexOf(loop));
  }

  current(_: Args, {thread}: Util) {
    const loop = this.stack(thread).at(-1);
    return this.result(thread, loop ? success(loop.refs[loop.index]!) : error('OUTSIDE_LOOP'));
  }

  read(args: Args, util: Util) {
    const clone = this.port(util)?.read(String(args.REF));
    return this.result(util.thread, clone?.ok ? property(clone.value, args.PROPERTY) : clone);
  }

  readVariable(args: Args, util: Util) {
    const variable = variableRef(args.VARIABLE, this.vm);
    return this.result(util.thread, asReporter(variable ?
      this.port(util)?.readVariable(String(args.REF), variable) : error('INVALID_VARIABLE')));
  }

  hasVariable(args: Args, util: Util) {
    const variable = variableRef(args.VARIABLE, this.vm);
    const found = variable ? this.port(util)?.hasVariable(String(args.REF), variable) : error('INVALID_VARIABLE');
    return this.result(util.thread, found) === true;
  }

  listVariables(args: Args, util: Util) {
    const variables = this.port(util)?.listVariables(String(args.REF));
    return this.result(util.thread, variables?.ok ?
      success(JSON.stringify(variables.value.map(item => item.name))) : variables, '[]');
  }

  async findWhere(args: Args, util: Util) {
    const {thread} = util;
    const vm = this.vm;
    const sprite = String(args.SPRITE);
    const resolved = this.service?.resolveSprite?.(sprite);
    if (resolved && !resolved.ok) return this.result(thread, resolved);
    const owner = resolved?.value ?? vm?.targets.find(t => original(t) && spriteName(t) === sprite);
    if (!vm || !owner) return this.result(thread, error('NOT_FOUND'));
    // A stopped script need not imply stop-all or removal of its sprite.
    const controller = new AbortController();
    const off = vm.off ?? vm.removeListener;
    const check = () => {
      if (thread.isKilled || !vm.threads?.includes(thread)) controller.abort();
    };
    if (off && vm.threads?.includes(thread)) vm.on?.('AFTER_EXECUTE', check);
    try {
      const refs = await this.port(util)?.findWhere('ownerId' in owner ? owner : {ownerId: owner.id}, String(args.PREDICATE),
        {signal: controller.signal});
      return this.result(thread, refs?.ok ? success(JSON.stringify(refs.value)) : refs);
    } finally {
      off?.call(vm, 'AFTER_EXECUTE', check);
    }
  }

  async sendTo(args: Args, util: Util) {
    const {thread} = util;
    this.result(thread, await this.port(util)?.sendTo(String(args.REF), args.EVENT, args.DATA));
  }

  eventData(_: Args, {thread}: Util) {
    const context = this.vm && events(this.vm)?.contextFor(thread);
    return this.result(thread, asReporter(context?.kind === 'targeted' ? success(context.data) : error('OUTSIDE_EVENT')));
  }

  changeProperty(args: Args, {thread}: Util) {
    const clone = this.service?.snapshotFor(thread);
    return this.result(thread, clone ? property(clone, args.PROPERTY) : error('OUTSIDE_CHANGE'));
  }
}
