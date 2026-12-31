import { type Actor, type ActorTarget, type ActorVM, type Ref, type Result } from './api.js';
export declare const spriteName: (target: ActorTarget) => string;
export declare const original: (target: ActorTarget) => boolean;
export declare const localScalar: (variable: {
    isCloud?: boolean;
    type: string;
}) => boolean;
type Entry = {
    target: ActorTarget;
    owner: ActorTarget;
    ref: Ref;
};
export declare class Registry {
    private readonly vm;
    private refs;
    private entries;
    private sequence;
    private readonly namespace;
    constructor(vm: ActorVM);
    remove(target: ActorTarget): void;
    private drop;
    sync(): MapIterator<Entry>;
    entry(ref: Ref): Entry | undefined;
    self(target: ActorTarget): string | null;
    snapshot({ ref, target, owner }: Entry): Actor;
    list(sprite: string, name?: string): Result<readonly Ref[]>;
    find(sprite: string, name: string): {
        ok: false;
        code: string;
    } | {
        ok: true;
        value: string;
    };
    nameSelf(target: ActorTarget, input: string): {
        ok: false;
        code: string;
    } | {
        ok: true;
        value: undefined;
    };
}
export {};
