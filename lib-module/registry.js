import { error, success } from './api.js';
export const spriteName = (target) => target.getName?.() ?? target.sprite?.name ?? '';
export const original = (target) => !target.isStage && target.isOriginal !== false && !!target.sprite;
export const localScalar = (variable) => variable.type === '' && !variable.isCloud;
const nameVariable = (target) => Object.values(target.variables ?? {})
    .find(variable => localScalar(variable) && variable.name === 'actorName');
const actorName = (target) => String(nameVariable(target)?.value ?? '').trim();
export class Registry {
    constructor(vm, incremental, onRemove) {
        this.vm = vm;
        this.incremental = incremental;
        this.onRemove = onRemove;
        this.live = new Set();
        this.slots = new WeakMap();
        this.removalPending = false;
        this.removed = new WeakSet();
        this.entries = new Map();
        this.byTarget = new WeakMap();
        this.bySprite = new Map();
        this.owners = new Map();
        this.names = new Map();
        this.added = new Set();
        this.deleted = [];
        this.unindexed = new Set();
        this.closed = false;
        this.sequence = 0;
        this.namespace = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    }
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
    indexName(group) {
        group.name = spriteName(group.owner);
        const matches = this.names.get(group.name) ?? new Set();
        matches.add(group);
        this.names.set(group.name, matches);
    }
    refreshNames() {
        this.names.clear();
        for (const group of this.owners.values())
            this.indexName(group);
    }
    add(target) {
        if (this.live.has(target) || this.removed.has(target))
            return;
        this.live.add(target);
        if (target.isStage)
            this.stage = target;
        else if (original(target)) {
            const group = { owner: target, entries: new Set(), keys: new Map(), name: '' };
            this.bySprite.set(target.sprite, group);
            this.owners.set(target.id, group);
            this.indexName(group);
        }
        else if (target.isOriginal === false) {
            const group = this.bySprite.get(target.sprite);
            if (!group)
                return;
            const ref = this.namespace + '-' + ++this.sequence;
            const entry = { target, owner: group.owner, ref };
            this.entries.set(ref, entry);
            this.byTarget.set(target, entry);
            group.entries.add(entry);
            this.added.add(entry);
            this.unindexed.add(target);
        }
    }
    remove(target) {
        // The VM fires targetWasRemoved inside the old array's filter callback.
        this.removed.add(target);
        this.removalPending = true;
        if (!this.live.delete(target))
            return;
        this.slots.delete(target);
        if (target === this.stage)
            this.stage = undefined;
        const group = this.bySprite.get(target.sprite);
        if (group?.owner === target) {
            for (const entry of group.entries)
                this.drop(entry, group);
            this.bySprite.delete(target.sprite);
            this.owners.delete(target.id);
            const named = this.names.get(group.name);
            named?.delete(group);
            if (!named?.size)
                this.names.delete(group.name);
        }
        const entry = this.byTarget.get(target);
        if (entry && group)
            this.drop(entry, group);
        else
            this.onRemove(target);
    }
    drop(entry, group) {
        if (!this.added.delete(entry))
            this.deleted.push(this.snapshot(entry));
        this.unindexed.delete(entry.target);
        group.entries.delete(entry);
        if (entry.key !== undefined)
            group.keys.delete(entry.key);
        this.entries.delete(entry.ref);
        this.byTarget.delete(entry.target);
        this.onRemove(entry.target);
    }
    // TurboWarp appends to targets only after createClone has copied its variables.
    // The early targetWasCreated event is not a membership notification.
    sync(reordered = false) {
        if (this.closed)
            return this.entries.values();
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
            const clones = [];
            for (let i = start; i < targets.length; i++) {
                const target = targets[i];
                this.slots.set(target, i);
                if (target.isOriginal === false && !target.isStage)
                    clones.push(target);
                else
                    this.add(target);
            }
            for (const target of clones)
                this.add(target);
        }
        return this.entries.values();
    }
    collectChanges(pending) {
        this.sync();
        for (const entry of this.added)
            pending.push(['added', this.snapshot(entry)]);
        this.added.clear();
        for (const clone of this.deleted)
            pending.push(['removed', clone]);
        this.deleted.length = 0;
    }
    contains(target) {
        this.sync();
        const slot = this.slots.get(target);
        if (slot !== undefined && this.vm.targets[slot] !== target)
            this.sync(true);
        return this.live.has(target);
    }
    entry(ref) {
        this.sync();
        const entry = this.entries.get(ref);
        return entry && this.contains(entry.target) && this.contains(entry.owner) ? entry : undefined;
    }
    self(target) {
        this.sync();
        return this.byTarget.get(target)?.ref ?? null;
    }
    get keysAvailable() {
        return this.incremental && !this.closed;
    }
    registerKey(target, input) {
        if (!this.incremental)
            return error('UNAVAILABLE');
        const entry = this.byTarget.get(target);
        if (!entry)
            return error('NOT_CLONE');
        const key = typeof input === 'string' && input.trim();
        if (!key)
            return error('INVALID_KEY');
        if (key === entry.key)
            return success(undefined);
        const keys = this.bySprite.get(target.sprite).keys;
        if (keys.has(key))
            return error('DUPLICATE_KEY');
        if (entry.key !== undefined)
            keys.delete(entry.key);
        entry.key = key;
        keys.set(key, entry.ref);
        return success(undefined);
    }
    unregisterKey(target) {
        if (!this.incremental)
            return error('UNAVAILABLE');
        const entry = this.byTarget.get(target);
        if (!entry)
            return error('NOT_CLONE');
        if (entry.key !== undefined) {
            this.bySprite.get(target.sprite).keys.delete(entry.key);
            delete entry.key;
        }
        return success(undefined);
    }
    getByKey(sprite, input) {
        if (!this.incremental)
            return error('UNAVAILABLE');
        const key = typeof input === 'string' && input.trim();
        if (!key)
            return error('INVALID_KEY');
        const ref = this.owners.get(sprite?.ownerId)?.keys.get(key);
        return ref && this.entry(ref) ? success(ref) : error('NOT_FOUND');
    }
    hasKey(sprite, key) {
        const result = this.getByKey(sprite, key);
        return result.ok || result.code === 'NOT_FOUND' ? success(result.ok) : result;
    }
    spriteNames() {
        this.sync();
        return [...this.names.keys()];
    }
    groupNamed(name) {
        this.sync();
        const groups = this.names.get(name);
        if (!groups || groups.size !== 1)
            return error(groups ? 'AMBIGUOUS' : 'NOT_FOUND');
        return success(groups.values().next().value);
    }
    resolveSprite(name) {
        const group = this.groupNamed(name);
        return group.ok ? success({ ownerId: group.value.owner.id }) : group;
    }
    candidates(sprite) {
        this.sync();
        const group = this.owners.get(sprite?.ownerId);
        return group && Array.from(group.entries);
    }
    snapshot({ ref, target, owner }) {
        return Object.freeze({ ref, sprite: spriteName(owner), name: actorName(target),
            x: target.x ?? 0, y: target.y ?? 0, size: target.size ?? 100, direction: target.direction ?? 90,
            visible: target.visible ?? true });
    }
    list(sprite, name) {
        const group = this.groupNamed(sprite);
        if (!group.ok)
            return group;
        const refs = Array.from(group.value.entries).filter(({ target }) => name === undefined || (name !== '' && actorName(target) === name)).map(entry => entry.ref);
        return success(Object.freeze(refs));
    }
    find(sprite, name) {
        const matches = this.list(sprite, name.trim());
        if (!matches.ok)
            return matches;
        if (matches.value.length !== 1)
            return error(matches.value.length ? 'AMBIGUOUS' : 'NOT_FOUND');
        return success(matches.value[0]);
    }
    nameSelf(target, input) {
        if (!this.self(target))
            return error('NOT_CLONE');
        const variable = nameVariable(target);
        if (!variable)
            return error('NO_VARIABLE');
        const name = input.trim();
        if (name && Array.from(this.bySprite.get(target.sprite).entries).some(e => e.target !== target &&
            actorName(e.target) === name))
            return error('DUPLICATE_NAME');
        variable.value = name;
        return success(undefined);
    }
}
