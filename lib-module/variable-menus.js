import { scalar } from './queries.js';
import { original, spriteName } from './registry.js';
export const variableValue = (variableId) => JSON.stringify({ variableId });
/** Older works also saved the runtime ID of the original. */
export function readVariableValue(value) {
    try {
        const parsed = typeof value === 'string' ? JSON.parse(value) : value;
        if (typeof parsed?.variableId !== 'string' || !parsed.variableId)
            return;
        if (Object.hasOwn(parsed, 'ownerId') && typeof parsed.ownerId !== 'string')
            return;
        return parsed;
    }
    catch { /* A missing or obsolete choice cannot address a variable. */ }
}
const scalars = (owner) => Object.keys(owner.variables ?? {}).flatMap(id => {
    const local = scalar(owner, id);
    return local ? [{ id, name: local.name }] : [];
});
/** Lists the variables of all sprites, and keeps the choices in blocks right while sprites are edited. */
export class VariableMenus {
    constructor(editor, opcode, missing) {
        this.editor = editor;
        this.opcode = opcode;
        this.missing = missing;
        this.known = new WeakSet();
        this.names = '';
        this.listener = () => this.follow();
        this.vm = editor.runtime;
        // The VM has no event for a duplicated sprite. It tells the editor about its targets before it shows their blocks.
        editor.on?.('targetsUpdate', this.listener);
        this.follow();
    }
    dispose() {
        (this.editor.off ?? this.editor.removeListener)?.call(this.editor, 'targetsUpdate', this.listener);
    }
    /** The VM shows the blocks of another sprite before it tells the runtime, so its own answer comes first. */
    edited(targetId) {
        return this.editor.editingTarget ?? this.vm.targets.find(target => target.id === targetId) ??
            this.vm.getEditingTarget?.();
    }
    items(targetId) {
        const owners = new Map();
        for (const owner of this.vm.targets.filter(original)) {
            for (const { id, name } of scalars(owner)) {
                const found = owners.get(id) ?? [];
                found.push({ sprite: spriteName(owner), name });
                owners.set(id, found);
            }
        }
        const items = Array.from(owners, ([id, found]) => ({ value: variableValue(id), text: this.label(found) }));
        // A block whose variable was deleted tells so, and keeps its choice.
        const values = new Set(items.map(item => item.value));
        for (const { value } of this.fields(this.edited(targetId))) {
            const choice = readVariableValue(value);
            if (!choice || values.has(String(value)))
                continue;
            values.add(String(value));
            const owner = choice.ownerId === undefined ? undefined :
                this.vm.targets.find(target => original(target) && target.id === choice.ownerId);
            const local = owner && scalar(owner, choice.variableId);
            items.push({ value: String(value),
                text: owner && local ? spriteName(owner) + ' / ' + local.name : this.missing() });
        }
        return items;
    }
    // Adding a sprite file twice gives both sprites the same variable IDs. One choice then stands for each of them.
    label(found) {
        const sprites = found.map(({ sprite }) => sprite).join(', ');
        return found.every(({ name }) => name === found[0].name) ? sprites + ' / ' + found[0].name :
            found.map(({ sprite, name }) => sprite + ' / ' + name).join(', ');
    }
    fields(target) {
        return Object.values(target?.blocks?._blocks ?? {}).flatMap(block => {
            const field = block?.opcode === this.opcode ? block.fields?.variables : undefined;
            return field ? [field] : [];
        });
    }
    follow() {
        const originals = this.vm.targets.filter(original);
        const stage = this.vm.targets.find(target => target.isStage);
        // This also runs while sprites move. Blocks are read only after sprites were added, removed or renamed.
        const names = JSON.stringify(originals.map(target => [target.id, spriteName(target)]));
        const editing = this.edited();
        if (names === this.names && editing?.id === this.shown?.targetId)
            return;
        this.names = names;
        // Without a known stage this is another project, and none of its sprites is a copy.
        const opened = !stage || !this.known.has(stage);
        if (!opened) {
            const before = originals.filter(target => this.known.has(target.sprite));
            for (const target of originals)
                if (!this.known.has(target.sprite))
                    this.useOwn(target, before);
        }
        if (stage)
            this.known.add(stage);
        for (const target of originals)
            this.known.add(target.sprite);
        const used = new Set(this.fields(editing).map(field => String(field.value)));
        const labels = used.size ? JSON.stringify(this.items(editing.id).filter(item => used.has(item.value))) : '';
        const last = this.shown;
        this.shown = editing && { targetId: editing.id, labels };
        if (!opened && last && last.targetId === editing?.id && last.labels !== labels)
            this.editor.refreshWorkspace?.();
    }
    /** The VM gives the variables of a duplicated sprite new IDs, but corrects only the blocks of Scratch. */
    useOwn(copy, others) {
        const fields = this.fields(copy);
        if (!fields.length)
            return;
        const base = (target) => spriteName(target).replace(/\d+$/, '');
        const signature = (target) => JSON.stringify([base(target),
            Object.values(target.variables ?? {}).map(({ name, type }) => [name, type]).sort(),
            this.fields(target).map(field => String(field.value)).sort()]);
        const same = signature(copy);
        const sources = others.filter(target => base(target) === base(copy) && signature(target) === same);
        const own = new Map(scalars(copy).map(({ id, name }) => [name, id]));
        let changed = false;
        for (const field of fields) {
            const choice = readVariableValue(field.value);
            // A sprite from a file keeps its variable IDs.
            if (!choice || scalar(copy, choice.variableId))
                continue;
            const source = sources.find(target => scalar(target, choice.variableId) &&
                (choice.ownerId === undefined || choice.ownerId === target.id));
            const id = source && own.get(scalar(source, choice.variableId).name);
            if (!id)
                continue;
            field.value = variableValue(id);
            changed = true;
        }
        if (changed)
            copy.blocks?.resetCache?.();
    }
}
