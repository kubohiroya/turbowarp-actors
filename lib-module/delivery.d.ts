import { type Actor, type ActorTarget, type ActorVM, type EventRef, type Result } from './api.js';
import type { Registry } from './registry.js';
interface Symbols {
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
    deliverTo(target: ActorTarget, event: EventRef, data: unknown): Promise<Result<{
        accepted: number;
    }>>;
}
interface Events {
    version: 1;
    forTarget(target: ActorTarget): TargetEvents;
    capabilities(): {
        targeted: boolean;
    };
    attachContext(thread: object, context: Context): () => void;
    contextFor(thread: object): Context | undefined;
}
export declare function symbols(vm: ActorVM): Symbols | undefined;
export declare function events(vm: ActorVM): Events | undefined;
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
    constructor(vm: ActorVM, opcode: (key: string) => string);
    private launch;
    changed(kind: 'added' | 'removed', actor: Actor): void;
    step(): void;
    private index;
    sync(registry: Registry): void;
    send(registry: Registry, caller: ActorTarget, ref: string, event: EventRef, data: unknown): Promise<Result<number>>;
    remove(target: ActorTarget): void;
    reset(): void;
}
export {};
