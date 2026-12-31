import { type Clone, type CloneTarget, type CloneVM, type Listener, type Ref, type Result, type SpriteRef } from './api.js';
export declare const spriteName: (target: CloneTarget) => string;
export declare const original: (target: CloneTarget) => boolean;
export declare const localScalar: (variable: {
    isCloud?: boolean;
    type: string;
}) => boolean;
type Entry = {
    target: CloneTarget;
    owner: CloneTarget;
    ref: Ref;
    key?: string;
};
export declare class Registry {
    private readonly vm;
    private incremental;
    private readonly onRemove;
    private readonly live;
    private readonly slots;
    private indexedTargets;
    private removalPending;
    private readonly removed;
    private readonly entries;
    private readonly byTarget;
    private readonly bySprite;
    private readonly owners;
    private readonly names;
    private readonly added;
    private readonly deleted;
    readonly unindexed: Set<CloneTarget>;
    stage: CloneTarget | undefined;
    private closed;
    private sequence;
    private readonly namespace;
    constructor(vm: CloneVM, incremental: boolean, onRemove: (target: CloneTarget) => void);
    clear(): void;
    private indexName;
    refreshNames(): void;
    private add;
    remove(target: CloneTarget): void;
    private drop;
    sync(reordered?: boolean): MapIterator<Entry>;
    collectChanges(pending: Parameters<Listener>[]): void;
    contains(target: CloneTarget): boolean;
    entry(ref: Ref): Entry | undefined;
    self(target: CloneTarget): string | null;
    get keysAvailable(): boolean;
    registerKey(target: CloneTarget, input: string): {
        ok: false;
        code: string;
    } | {
        ok: true;
        value: undefined;
    };
    unregisterKey(target: CloneTarget): {
        ok: false;
        code: string;
    } | {
        ok: true;
        value: undefined;
    };
    getByKey(sprite: SpriteRef, input: string): Result<Ref>;
    hasKey(sprite: SpriteRef, key: string): Result<boolean>;
    spriteNames(): string[];
    private groupNamed;
    resolveSprite(name: string): Result<SpriteRef>;
    candidates(sprite: SpriteRef): Entry[] | undefined;
    snapshot({ ref, target, owner }: Entry): Clone;
    list(sprite: string, name?: string): Result<readonly Ref[]>;
    find(sprite: string, name: string): {
        ok: false;
        code: string;
    } | {
        ok: true;
        value: string;
    };
    nameSelf(target: CloneTarget, input: string): {
        ok: false;
        code: string;
    } | {
        ok: true;
        value: undefined;
    };
}
export {};
