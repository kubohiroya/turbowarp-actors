import { error, success } from './api.js';
export const spriteName = (target) => target.getName?.() ?? target.sprite?.name ?? '';
export const original = (target) => !target.isStage && target.isOriginal !== false && !!target.sprite;
export const localScalar = (variable) => variable.type === '' && !variable.isCloud;
const nameVariable = (target) => Object.values(target.variables ?? {})
    .find(variable => localScalar(variable) && variable.name === 'actorName');
const actorName = (target) => String(nameVariable(target)?.value ?? '').trim();
export class Registry {
    constructor(vm) {
        this.vm = vm;
        this.refs = new WeakMap();
        this.entries = new Map();
        this.sequence = 0;
        this.namespace = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    }
    remove(target) {
        for (const entry of this.entries.values()) {
            if (entry.target === target || entry.owner === target)
                this.drop(entry);
        }
    }
    drop(entry) {
        this.entries.delete(entry.ref);
        this.refs.delete(entry.target);
    }
    // A complete reconciliation also catches removals on hosts without target notifications.
    sync() {
        const live = new Set(this.vm.targets);
        const owners = new Map(this.vm.targets.filter(original).map(target => [target.sprite, target]));
        for (const entry of this.entries.values()) {
            if (!live.has(entry.target) || entry.target.isOriginal !== false || entry.target.isStage ||
                owners.get(entry.target.sprite) !== entry.owner)
                this.drop(entry);
        }
        for (const target of live) {
            if (target.isStage || target.isOriginal !== false || this.refs.has(target))
                continue;
            const owner = owners.get(target.sprite);
            if (!owner)
                continue;
            const ref = this.namespace + '-' + ++this.sequence;
            this.refs.set(target, ref);
            this.entries.set(ref, { ref, target, owner });
        }
        return this.entries.values();
    }
    entry(ref) {
        const entry = this.entries.get(ref);
        if (!entry)
            return;
        const { owner, target } = entry;
        if (!this.vm.targets.includes(target) || !this.vm.targets.includes(owner) || target.isOriginal !== false ||
            target.isStage || target.sprite !== owner.sprite || !original(owner)) {
            this.drop(entry);
            return;
        }
        return entry;
    }
    self(target) {
        this.sync();
        return this.refs.get(target) ?? null;
    }
    snapshot({ ref, target, owner }) {
        return Object.freeze({ ref, sprite: spriteName(owner), name: actorName(target),
            x: target.x ?? 0, y: target.y ?? 0, size: target.size ?? 100, direction: target.direction ?? 90,
            visible: target.visible ?? true });
    }
    list(sprite, name) {
        const owners = this.vm.targets.filter(t => original(t) && spriteName(t) === sprite);
        if (owners.length !== 1)
            return error(owners.length ? 'AMBIGUOUS' : 'NOT_FOUND');
        const refs = Array.from(this.sync()).filter(({ owner, target }) => owner === owners[0] &&
            (name === undefined || (name !== '' && actorName(target) === name))).map(entry => entry.ref);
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
        if (name && Array.from(this.entries.values()).some(e => e.target !== target &&
            e.target.sprite === target.sprite && actorName(e.target) === name))
            return error('DUPLICATE_NAME');
        variable.value = name;
        return success(undefined);
    }
}
