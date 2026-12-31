import {error, success, type Actor, type ActorTarget, type ActorVM, type Ref, type Result} from './api.js';

export const spriteName = (target: ActorTarget) => target.getName?.() ?? target.sprite?.name ?? '';
export const original = (target: ActorTarget) => !target.isStage && target.isOriginal !== false && !!target.sprite;
export const localScalar = (variable: {isCloud?: boolean; type: string}) => variable.type === '' && !variable.isCloud;
const nameVariable = (target: ActorTarget) => Object.values(target.variables ?? {})
  .find(variable => localScalar(variable) && variable.name === 'actorName');
const actorName = (target: ActorTarget) => String(nameVariable(target)?.value ?? '').trim();

type Entry = {target: ActorTarget; owner: ActorTarget; ref: Ref};

export class Registry {
  private refs = new WeakMap<ActorTarget, Ref>();
  private entries = new Map<Ref, Entry>();
  private sequence = 0;
  private readonly namespace = Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join('');

  constructor(private readonly vm: ActorVM) {}

  remove(target: ActorTarget) {
    for (const entry of this.entries.values()) {
      if (entry.target === target || entry.owner === target) this.drop(entry);
    }
  }

  private drop(entry: Entry) {
    this.entries.delete(entry.ref);
    this.refs.delete(entry.target);
  }

  // A complete reconciliation also catches removals on hosts without target notifications.
  sync() {
    const live = new Set(this.vm.targets);
    const owners = new Map(this.vm.targets.filter(original).map(target => [target.sprite, target]));
    for (const entry of this.entries.values()) {
      if (!live.has(entry.target) || entry.target.isOriginal !== false || entry.target.isStage ||
          owners.get(entry.target.sprite) !== entry.owner) this.drop(entry);
    }
    for (const target of live) {
      if (target.isStage || target.isOriginal !== false || this.refs.has(target)) continue;
      const owner = owners.get(target.sprite);
      if (!owner) continue;
      const ref = this.namespace + '-' + ++this.sequence;
      this.refs.set(target, ref);
      this.entries.set(ref, {ref, target, owner});
    }
    return this.entries.values();
  }

  entry(ref: Ref) {
    const entry = this.entries.get(ref);
    if (!entry) return;
    const {owner, target} = entry;
    if (!this.vm.targets.includes(target) || !this.vm.targets.includes(owner) || target.isOriginal !== false ||
        target.isStage || target.sprite !== owner.sprite || !original(owner)) {
      this.drop(entry);
      return;
    }
    return entry;
  }

  self(target: ActorTarget) {
    this.sync();
    return this.refs.get(target) ?? null;
  }

  snapshot({ref, target, owner}: Entry): Actor {
    return Object.freeze({ref, sprite: spriteName(owner), name: actorName(target),
      x: target.x ?? 0, y: target.y ?? 0, size: target.size ?? 100, direction: target.direction ?? 90,
      visible: target.visible ?? true});
  }

  list(sprite: string, name?: string): Result<readonly Ref[]> {
    const owners = this.vm.targets.filter(t => original(t) && spriteName(t) === sprite);
    if (owners.length !== 1) return error(owners.length ? 'AMBIGUOUS' : 'NOT_FOUND');
    const refs = Array.from(this.sync()).filter(({owner, target}) => owner === owners[0] &&
      (name === undefined || (name !== '' && actorName(target) === name))).map(entry => entry.ref);
    return success(Object.freeze(refs));
  }

  find(sprite: string, name: string) {
    const matches = this.list(sprite, name.trim());
    if (!matches.ok) return matches;
    if (matches.value.length !== 1) return error(matches.value.length ? 'AMBIGUOUS' : 'NOT_FOUND');
    return success(matches.value[0]!);
  }

  nameSelf(target: ActorTarget, input: string) {
    if (!this.self(target)) return error('NOT_CLONE');
    const variable = nameVariable(target);
    if (!variable) return error('NO_VARIABLE');
    const name = input.trim();
    if (name && Array.from(this.entries.values()).some(e => e.target !== target &&
        e.target.sprite === target.sprite && actorName(e.target) === name)) return error('DUPLICATE_NAME');
    variable.value = name;
    return success(undefined);
  }
}
