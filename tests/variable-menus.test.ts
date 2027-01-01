import {EventEmitter} from 'node:events';
import {describe, expect, it, vi} from 'vitest';
import {createExtension, type CloneTarget, type CloneVM, type ScratchApi} from '../src/bundle-module.js';

type Blocks = NonNullable<CloneTarget['blocks']>;
const opcode = 'kubohiroyaactors_menu_variables';
const choice = (variableId: string, ownerId?: string) => JSON.stringify({...(ownerId && {ownerId}), variableId});
const blocks = (...values: string[]) => {
  const all = Object.fromEntries(values.map((value, i) => ['b' + i, {opcode, fields: {variables: {value}}}]));
  return {_blocks: all, getScripts: () => [], getBlock: (id: string) => all[id], resetCache: vi.fn()} satisfies Blocks;
};
const chosen = (target: CloneTarget) => Object.values(target.blocks!._blocks!).map(block => block!.fields!.variables!.value);
const sprite = (id: string, name: string, variables: Record<string, string>, ...values: string[]) => ({
  id, isOriginal: true, sprite: {name}, blocks: blocks(...values),
  variables: Object.fromEntries(Object.entries(variables).map(([key, text]) => [key, {name: text, type: '', value: 0}]))
});

function editor(language: string, ...sprites: CloneTarget[]) {
  const targets: CloneTarget[] = [{id: 'stage', isStage: true}, ...sprites];
  const runtime = Object.assign(new EventEmitter(), {targets}) satisfies CloneVM;
  const vm = Object.assign(new EventEmitter(), {
    runtime, editingTarget: sprites[0] as CloneTarget, refreshWorkspace: vi.fn()
  });
  const scratch: ScratchApi = {
    vm, extensions: {unsandboxed: true, register: vi.fn()},
    BlockType: {COMMAND: 'command', REPORTER: 'reporter', BOOLEAN: 'Boolean', HAT: 'hat'},
    ArgumentType: {STRING: 'string', NUMBER: 'number', BOOLEAN: 'Boolean'},
    Cast: {toString: String, toBoolean: Boolean, toNumber: Number},
    translate: Object.assign((message: string | {default: string}) =>
      typeof message === 'string' ? message : message.default, {language})
  };
  const ext = createExtension(scratch);
  const add = (target: CloneTarget) => {
    targets.push(target);
    vm.editingTarget = target;
    vm.emit('targetsUpdate');
  };
  return {vm, targets, ext, add};
}

describe('variable choices while sprites are edited', () => {
  it('points the blocks of a duplicated sprite to its own variables and leaves those of other sprites', () => {
    const hero = sprite('hero', 'Hero', {hp: 'HP', mp: 'MP'}, choice('hp'), choice('mp', 'hero'), choice('foe'), 'free text');
    const foe = sprite('foe', 'Foe', {foe: 'HP'});
    const {add} = editor('en', hero, foe);
    const copy = sprite('copy', 'Hero2', {hp2: 'HP', mp2: 'MP'}, ...chosen(hero) as string[]);
    add(copy);
    expect(chosen(copy)).toEqual([choice('hp2'), choice('mp2'), choice('foe'), 'free text']);
    expect(copy.blocks.resetCache).toHaveBeenCalledTimes(1);
    expect(chosen(hero)).toEqual([choice('hp'), choice('mp', 'hero'), choice('foe'), 'free text']);
    // A copy of the copy follows the copy.
    const third = sprite('third', 'Hero3', {hp3: 'HP', mp3: 'MP'}, ...chosen(copy) as string[]);
    add(third);
    expect(chosen(third)).toEqual([choice('hp3'), choice('mp3'), choice('foe'), 'free text']);
  });

  it('does not take a new sprite, an opened project or a later edit for a copy', () => {
    const hero = sprite('hero', 'Hero', {hp: 'HP'}, choice('hp'));
    const {add, targets, vm} = editor('en', hero);
    const enemy = sprite('enemy', 'Enemy', {own: 'HP'}, choice('hp'));
    add(enemy);
    expect(chosen(enemy)).toEqual([choice('hp')]);
    const other = sprite('other', 'Hero2', {own: 'HP', more: 'MP'}, choice('hp'));
    add(other);
    expect(chosen(other)).toEqual([choice('hp')]);
    const opened = [sprite('a', 'Hero', {hp: 'HP'}, choice('hp')), sprite('b', 'Hero2', {own: 'HP'}, choice('hp'))];
    targets.splice(0, targets.length, {id: 'next', isStage: true}, ...opened);
    vm.emit('targetsUpdate');
    expect(chosen(opened[1]!)).toEqual([choice('hp')]);
  });

  it('keeps one choice for sprites from the same file, which share variable ids', () => {
    const hero = sprite('hero', 'Hero', {hp: 'HP'}, choice('hp'));
    const {add, ext} = editor('en', hero);
    const again = sprite('again', 'Hero2', {hp: 'HP'}, choice('hp'));
    add(again);
    expect(chosen(again)).toEqual([choice('hp')]);
    expect(ext.variableItems()).toEqual([{text: 'Hero, Hero2 / HP', value: choice('hp')}]);
    again.variables.hp!.name = 'Life';
    expect(ext.variableItems()).toEqual([{text: 'Hero / HP, Hero2 / Life', value: choice('hp')}]);
  });

  it('reads the variable of the clone when sprites share variable ids', () => {
    const hero = sprite('hero', 'Hero', {hp: 'HP', mp: 'MP'}), again = sprite('again', 'Hero2', {hp: 'HP'});
    const clone = (of: typeof hero, id: string, value: number) =>
      ({...of, id, isOriginal: false, variables: {hp: {name: 'HP', type: '', value}}});
    const {ext, targets} = editor('en', hero, again);
    targets.push(clone(hero, 'c1', 7), clone(again, 'c2', 8));
    const ref = (i: number) => ext.self({}, {target: targets[i]!, thread: {}});
    const util = {target: targets[0]!, thread: {}};
    const read = (i: number, id: string) => [ext.hasVariable({REF: ref(i), VARIABLE: choice(id)}, util),
      ext.readVariable({REF: ref(i), VARIABLE: choice(id)}, util), ext.lastError({}, util)];
    expect(read(3, 'hp')).toEqual([true, 7, '']);
    expect(read(4, 'hp')).toEqual([true, 8, '']);
    // The clone has lost it, it is of another sprite, or nobody has it.
    expect(read(3, 'mp')).toEqual([false, '', 'INVALID_VARIABLE']);
    expect(read(4, 'mp')).toEqual([false, '', 'INVALID_VARIABLE']);
    expect(read(3, 'gone')).toEqual([false, '', 'INVALID_VARIABLE']);
    expect(ext.readVariable({REF: 'gone', VARIABLE: choice('hp')}, util)).toBe('');
    expect(ext.lastError({}, util)).toBe('STALE_REF');
  });

  it.each([['ja-JP', '（削除された変数）'], ['en', '(deleted variable)']])('names a deleted variable (%s)', (language, text) => {
    const hero = sprite('hero', 'Hero', {hp: 'HP'}, choice('gone'), choice('hp'), choice('hp', 'hero'), choice('hp', 'old'), 'x');
    const {ext, vm, targets} = editor(language, hero, sprite('foe', 'Foe', {}, choice('elsewhere')));
    const items = [{text: 'Hero / HP', value: choice('hp')}, {text, value: choice('gone')},
      {text: 'Hero / HP', value: choice('hp', 'hero')}, {text, value: choice('hp', 'old')}];
    // The runtime can still name the sprite that was edited before.
    expect(ext.variableItems('foe')).toEqual(items);
    // While a project is opened, it is a sprite of the last project.
    expect(ext.variableItems('closed')).toEqual(items);
    vm.editingTarget = targets[2]!;
    expect(ext.variableItems('hero')).toEqual([items[0], {text, value: choice('elsewhere')}]);
  });

  it('shows the blocks again only when a name in them has changed, and stops after disposal', () => {
    const hero = sprite('hero', 'Hero', {hp: 'HP'}, choice('hp')), foe = sprite('foe', 'Foe', {});
    const {ext, vm} = editor('en', hero, foe);
    const rename = (target: typeof hero, name: string) => { target.sprite.name = name; vm.emit('targetsUpdate'); };
    vm.emit('targetsUpdate');
    rename(foe, 'Enemy');
    expect(vm.refreshWorkspace).not.toHaveBeenCalled();
    rename(hero, 'Knight');
    expect(vm.refreshWorkspace).toHaveBeenCalledTimes(1);
    vm.editingTarget = foe;
    rename(hero, 'King');
    expect(vm.refreshWorkspace).toHaveBeenCalledTimes(1);
    ext.dispose();
    expect(vm.listenerCount('targetsUpdate')).toBe(0);
  });
});
