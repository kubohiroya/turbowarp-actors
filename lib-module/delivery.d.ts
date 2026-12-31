import { type Clone, type CloneTarget, type CloneVM, type EventRef, type Result } from './api.js';
import type { Registry } from './registry.js';
interface Symbols {
    onChange?(listener: () => void): () => void;
    registerMenu?(field: {
        opcode: string;
        field: string;
        use: 'event';
    }): void;
    menuItems?(targetId: string, use: 'event'): {
        text: string;
        value: string;
    }[];
}
interface Context {
    kind: string;
    signal: AbortSignal;
    data: unknown;
}
interface TargetEvents {
    receive(event: EventRef, id: string, handle: (context: Context) => Promise<void>, options: {
        targeted: true;
    }): Result<() => void>;
    deliverTo(target: CloneTarget, event: EventRef, data: unknown): Promise<Result<{
        accepted: number;
    }>>;
}
interface Events {
    version: 1;
    readonly registrationEpoch?: number;
    forTarget(target: CloneTarget): TargetEvents;
    capabilities(): {
        targeted: boolean;
    };
    attachContext(thread: object, context: Context): () => void;
    contextFor(thread: object): Context | undefined;
}
export declare function symbols(vm: CloneVM): Symbols | undefined;
export declare function events(vm: CloneVM): Events | undefined;
export declare class Delivery {
    private readonly vm;
    private readonly opcode;
    private readonly hats;
    private readonly running;
    readonly changes: WeakMap<object, Readonly<{
        ref: import("./api.js").Ref;
        sprite: string;
        name: string;
        x: number;
        y: number;
        direction: number;
        size: number;
        visible: boolean;
    }>>;
    private menus;
    private provider;
    private epoch;
    private stopWatching;
    private dirty;
    private indexed;
    constructor(vm: CloneVM, opcode: (key: string) => string);
    private ready;
    available(): boolean;
    private launch;
    changed(registry: Registry, kind: 'added' | 'removed', clone: Clone): void;
    step(): void;
    private index;
    invalidate(): void;
    sync(registry: Registry): void;
    send(registry: Registry, caller: CloneTarget, ref: string, event: EventRef, data: unknown): Promise<Result<number>>;
    remove(target: CloneTarget): void;
    dispose(): void;
    reset(): void;
}
export {};
