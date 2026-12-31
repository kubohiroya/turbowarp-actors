import {error, success, type Clone, type CloneTarget, type CloneVM, type Listener, type Ref, type Result,
  type SpriteRef} from './api.js';

export const spriteName = (target: CloneTarget) => target.getName?.() ?? target.sprite?.name ?? '';
export const original = (target: CloneTarget) => !target.isStage && target.isOriginal !== false && !!target.sprite;
export const localScalar = (variable: {isCloud?: boolean; type: string}) => variable.type === '' && !variable.isCloud;
const nameVariable = (target: CloneTarget) => Object.values(target.variables ?? {})
  .find(variable => localScalar(variable) && variable.name === 'actorName');
const actorName = (target: CloneTarget) => String(nameVariable(target)?.value ?? '').trim();

type Entry = {target: CloneTarget; owner: CloneTarget; ref: Ref; key?: string};
type Group = {owner: CloneTarget; entries: Set<Entry>; keys: Map<string, Ref>; name: string};

export class Registry {
  private readonly live = new Set<CloneTarget>();
  private readonly slots = new WeakMap<CloneTarget, number>();
  private indexedTargets: readonly CloneTarget[] | undefined;
  private removalPending = false;
  private readonly removed = new WeakSet<CloneTarget>();
  private readonly entries = new Map<Ref, Entry>();
  private readonly byTarget = new WeakMap<CloneTarget, Entry>();
  private readonly bySprite = new Map<CloneTarget['sprite'], Group>();
  private readonly owners = new Map<string, Group>();
  private readonly names = new Map<string, Set<Group>>();
  private readonly added = new Set<Entry>();
  private readonly deleted: Clone[] = [];
  readonly unindexed = new Set<CloneTarget>();
  stage: CloneTarget | undefined;
  private closed = false;
  private sequence = 0;
  private readonly namespace = Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join('');

  constructor(private readonly vm: CloneVM, private incremental: boolean,
    private readonly onRemove: (target: CloneTarget) => void) {}

  clear() {
    this.closed = true;
    this.live.clear();
    this.entries.clear();
    this.owners.clear();
    this.names.clear();
    this.bySprite.clear();
    this.added.clear();
    this.unindexed.clear();
    this.deleted.length = 0;
    this.stage = undefined;
  }

  private indexName(group: Group) {
    group.name = spriteName(group.owner);
    const matches = this.names.get(group.name) ?? new Set<Group>();
    matches.add(group);
    this.names.set(group.name, matches);
  }

  refreshNames() {
    this.names.clear();
    for (const group of this.owners.values()) this.indexName(group);
  }

  private add(target: CloneTarget) {
    if (this.live.has(target) || this.removed.has(target)) return;
    this.live.add(target);
    if (target.isStage) this.stage = target;
    else if (original(target)) {
      const group: Group = {owner: target, entries: new Set(), keys: new Map(), name: ''};
      this.bySprite.set(target.sprite, group);
      this.owners.set(target.id, group);
      this.indexName(group);
    } else if (target.isOriginal === false) {
      const group = this.bySprite.get(target.sprite);
      if (!group) return;
      const ref = this.namespace + '-' + ++this.sequence;
      const entry = {target, owner: group.owner, ref};
      this.entries.set(ref, entry);
      this.byTarget.set(target, entry);
      group.entries.add(entry);
      this.added.add(entry);
      this.unindexed.add(target);
    }
  }

  remove(target: CloneTarget) {
    // The VM fires targetWasRemoved inside the old array's filter callback.
    this.removed.add(target);
    this.removalPending = true;
    if (!this.live.delete(target)) return;
    this.slots.delete(target);
    if (target === this.stage) this.stage = undefined;
    const group = this.bySprite.get(target.sprite);
    if (group?.owner === target) {
      for (const entry of group.entries) this.drop(entry, group);
      this.bySprite.delete(target.sprite);
      this.owners.delete(target.id);
      const named = this.names.get(group.name);
      named?.delete(group);
      if (!named?.size) this.names.delete(group.name);
    }
    const entry = this.byTarget.get(target);
    if (entry && group) this.drop(entry, group);
    else this.onRemove(target);
  }

  private drop(entry: Entry, group: Group) {
    if (!this.added.delete(entry)) this.deleted.push(this.snapshot(entry));
    this.unindexed.delete(entry.target);
    group.entries.delete(entry);
    if (entry.key !== undefined) group.keys.delete(entry.key);
    this.entries.delete(entry.ref);
    this.byTarget.delete(entry.target);
    this.onRemove(entry.target);
  }

  // TurboWarp appends to targets only after createClone has copied its variables.
  // The early targetWasCreated event is not a membership notification.
  sync(reordered = false) {
    if (this.closed) return this.entries.values();
    const targets = this.vm.targets;
    let start = this.live.size;
    // An editor reorder replaces the array. A notified removal normally just
    // compacts it; validate shifted slots on demand instead of rescanning here.
    if (reordered || !this.incremental || targets.length < start ||
        (this.indexedTargets !== targets && start && (!this.removalPending || targets.length !== start))) {
      const current = new Set(targets);
      for (const target of this.live) {
        if (!current.has(target)) {
          this.incremental = false;
          this.remove(target);
        }
      }
      start = 0;
    }
    this.indexedTargets = targets;
    this.removalPending = false;
    if (start < targets.length) {
      const clones: CloneTarget[] = [];
      for (let i = start; i < targets.length; i++) {
        const target = targets[i]!;
        this.slots.set(target, i);
        if (target.isOriginal === false && !target.isStage) clones.push(target);
        else this.add(target);
      }
      for (const target of clones) this.add(target);
    }
    return this.entries.values();
  }

  collectChanges(pending: Parameters<Listener>[]) {
    this.sync();
    for (const entry of this.added) pending.push(['added', this.snapshot(entry)]);
    this.added.clear();
    for (const clone of this.deleted) pending.push(['removed', clone]);
    this.deleted.length = 0;
  }

  contains(target: CloneTarget) {
    this.sync();
    const slot = this.slots.get(target);
    if (slot !== undefined && this.vm.targets[slot] !== target) this.sync(true);
    return this.live.has(target);
  }

  entry(ref: Ref) {
    this.sync();
    const entry = this.entries.get(ref);
    return entry && this.contains(entry.target) && this.contains(entry.owner) ? entry : undefined;
  }

  self(target: CloneTarget) {
    this.sync();
    return this.byTarget.get(target)?.ref ?? null;
  }

  get keysAvailable() {
    return this.incremental && !this.closed;
  }

  registerKey(target: CloneTarget, input: string) {
    if (!this.incremental) return error('UNAVAILABLE');
    const entry = this.byTarget.get(target);
    if (!entry) return error('NOT_CLONE');
    const key = typeof input === 'string' && input.trim();
    if (!key) return error('INVALID_KEY');
    if (key === entry.key) return success(undefined);
    const keys = this.bySprite.get(target.sprite)!.keys;
    if (keys.has(key)) return error('DUPLICATE_KEY');
    if (entry.key !== undefined) keys.delete(entry.key);
    entry.key = key;
    keys.set(key, entry.ref);
    return success(undefined);
  }

  unregisterKey(target: CloneTarget) {
    if (!this.incremental) return error('UNAVAILABLE');
    const entry = this.byTarget.get(target);
    if (!entry) return error('NOT_CLONE');
    if (entry.key !== undefined) {
      this.bySprite.get(target.sprite)!.keys.delete(entry.key);
      delete entry.key;
    }
    return success(undefined);
  }

  getByKey(sprite: SpriteRef, input: string): Result<Ref> {
    if (!this.incremental) return error('UNAVAILABLE');
    const key = typeof input === 'string' && input.trim();
    if (!key) return error('INVALID_KEY');
    const ref = this.owners.get(sprite?.ownerId)?.keys.get(key);
    return ref && this.entry(ref) ? success(ref) : error('NOT_FOUND');
  }

  hasKey(sprite: SpriteRef, key: string): Result<boolean> {
    const result = this.getByKey(sprite, key);
    return result.ok || result.code === 'NOT_FOUND' ? success(result.ok) : result;
  }

  spriteNames() {
    this.sync();
    return [...this.names.keys()];
  }

  private groupNamed(name: string): Result<Group> {
    this.sync();
    const groups = this.names.get(name);
    if (!groups || groups.size !== 1) return error(groups ? 'AMBIGUOUS' : 'NOT_FOUND');
    return success(groups.values().next().value!);
  }

  resolveSprite(name: string): Result<SpriteRef> {
    const group = this.groupNamed(name);
    return group.ok ? success({ownerId: group.value.owner.id}) : group;
  }

  candidates(sprite: SpriteRef) {
    this.sync();
    const group = this.owners.get(sprite?.ownerId);
    return group && Array.from(group.entries);
  }

  snapshot({ref, target, owner}: Entry): Clone {
    return Object.freeze({ref, sprite: spriteName(owner), name: actorName(target),
      x: target.x ?? 0, y: target.y ?? 0, size: target.size ?? 100, direction: target.direction ?? 90,
      visible: target.visible ?? true});
  }

  list(sprite: string, name?: string): Result<readonly Ref[]> {
    const group = this.groupNamed(sprite);
    if (!group.ok) return group;
    const refs = Array.from(group.value.entries).filter(({target}) =>
      name === undefined || (name !== '' && actorName(target) === name)).map(entry => entry.ref);
    return success(Object.freeze(refs));
  }

  find(sprite: string, name: string) {
    const matches = this.list(sprite, name.trim());
    if (!matches.ok) return matches;
    if (matches.value.length !== 1) return error(matches.value.length ? 'AMBIGUOUS' : 'NOT_FOUND');
    return success(matches.value[0]!);
  }

  nameSelf(target: CloneTarget, input: string) {
    if (!this.self(target)) return error('NOT_CLONE');
    const variable = nameVariable(target);
    if (!variable) return error('NO_VARIABLE');
    const name = input.trim();
    if (name && Array.from(this.bySprite.get(target.sprite)!.entries).some(e => e.target !== target &&
        actorName(e.target) === name)) return error('DUPLICATE_NAME');
    variable.value = name;
    return success(undefined);
  }
}
