import { type Clone, type CloneTarget, type CloneVM, type Ref, type Result } from './api.js';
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
};
export declare class Registry {
    private readonly vm;
    private refs;
    private entries;
    private sequence;
    private readonly namespace;
    constructor(vm: CloneVM);
    remove(target: CloneTarget): void;
    private drop;
    sync(): MapIterator<Entry>;
    entry(ref: Ref): Entry | undefined;
    self(target: CloneTarget): string | null;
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
