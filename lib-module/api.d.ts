export type Ref = string;
export type Result<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    code: string;
};
export type Clone = Readonly<{
    ref: Ref;
    sprite: string;
    name: string;
    x: number;
    y: number;
    direction: number;
    size: number;
    visible: boolean;
}>;
export interface CloneKeys<SpriteRef> {
    registerKey(key: string): Result<void>;
    unregisterKey(): Result<void>;
    getByKey(sprite: SpriteRef, key: string): Result<Ref>;
    hasKey(sprite: SpriteRef, key: string): Result<boolean>;
}
export interface Clones<VariableRef = unknown, Value = unknown, SpriteRef = unknown, FunctionRef = unknown, EventSymbol = unknown> extends Partial<CloneKeys<SpriteRef>> {
    resolveSprite?(name: string): Result<SpriteRef>;
    sendToKey?(sprite: SpriteRef, key: string, event: EventSymbol, data: unknown): Promise<Result<number>>;
    self(): Ref | null;
    list(sprite: string): Result<readonly Ref[]>;
    find(sprite: string, name: string): Result<Ref>;
    read(ref: Ref): Result<Clone>;
    readVariable(ref: Ref, variable: VariableRef): Result<Value>;
    hasVariable(ref: Ref, variable: VariableRef): Result<boolean>;
    listVariables(ref: Ref): Result<readonly CloneVariable[]>;
    findWhere(sprite: SpriteRef, predicate: FunctionRef, options?: {
        signal?: AbortSignal;
    }): Promise<Result<readonly Ref[]>>;
    nameSelf(name: string): Result<void>;
    sendTo(ref: Ref, event: EventSymbol, data: unknown): Promise<Result<number>>;
    valid(ref: Ref): boolean;
    onChange(fn: (kind: 'added' | 'removed', clone: Clone) => void): () => void;
    dispose(): void;
}
export type VariableRef = Readonly<{
    ownerId: string;
    variableId: string;
}>;
export type CloneVariable = VariableRef & Readonly<{
    name: string;
}>;
export type SpriteRef = Readonly<{
    ownerId: string;
}>;
export type EventRef = string | Readonly<{
    symbolId: string;
}> | Readonly<{
    $symbol: string;
}>;
export type ClonePort = Clones<VariableRef, unknown, SpriteRef, string, EventRef>;
export type Listener = Parameters<ClonePort['onChange']>[0];
export interface CloneService {
    readonly version: 1;
    capabilities?(): {
        keys: boolean;
        targeted: boolean;
    };
    forTarget(target: CloneTarget): ClonePort;
    spriteNames?(): readonly string[];
    resolveSprite?(name: string): Result<SpriteRef>;
    snapshotFor(thread: object): Clone | undefined;
    reset(): void;
    dispose(): void;
}
export type KeyedCloneService = Omit<CloneService, 'forTarget'> & Required<Pick<CloneService, 'spriteNames' | 'resolveSprite'>> & {
    forTarget(target: CloneTarget): ClonePort & CloneKeys<SpriteRef>;
};
export declare function supportsCloneKeys(service: CloneService): service is KeyedCloneService;
export interface CloneTarget {
    readonly id: string;
    isStage?: boolean;
    isOriginal?: boolean;
    sprite?: {
        name?: string;
    };
    getName?(): string;
    variables?: Record<string, {
        name: string;
        type: string;
        value: unknown;
        isCloud?: boolean;
    }>;
    x?: number;
    y?: number;
    direction?: number;
    size?: number;
    visible?: boolean;
    blocks?: {
        getScripts(): readonly string[];
        getBlock(id: string): {
            opcode: string;
            fields?: Record<string, {
                value: unknown;
            }>;
        } | undefined;
        readonly _blocks?: Record<string, {
            opcode: string;
            fields?: Record<string, {
                value: unknown;
            }>;
        } | undefined>;
        resetCache?(): void;
    };
}
export interface Thread {
    isKilled?: boolean;
    isCompiled?: boolean;
    stackFrames?: readonly {
        executionContext?: unknown;
    }[];
}
export interface CloneVM {
    readonly targets: readonly CloneTarget[];
    readonly threads?: readonly Thread[];
    getThreadExecutionPort?(): {
        startScript(id: string, target: CloneTarget): Thread;
    } | undefined;
    getEditingTarget?(): CloneTarget | undefined;
    _stopThread?(thread: Thread): void;
    on?(event: string, listener: (target?: CloneTarget) => void): unknown;
    off?(event: string, listener: (target?: CloneTarget) => void): unknown;
    removeListener?(event: string, listener: (target?: CloneTarget) => void): unknown;
}
export type CloneOptions = {
    /** Set false for hosts without reliable target removal events or append-only additions. */
    targetNotifications?: boolean;
    projectOpcode?: (opcode: string) => string;
};
export declare const success: <T>(value: T) => {
    ok: true;
    value: T;
};
export declare const error: (code: string) => {
    ok: false;
    code: string;
};
/** @deprecated Use the Clone and Clones type names. */
export type { Clone as Actor, Clones as Actors, CloneVariable as ActorVariable, ClonePort as ActorPort, CloneService as ActorService, CloneTarget as ActorTarget, CloneVM as ActorVM, CloneOptions as ActorOptions };
