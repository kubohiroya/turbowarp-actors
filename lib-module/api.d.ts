export type Ref = string;
export type Result<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    code: string;
};
export type Actor = Readonly<{
    ref: Ref;
    sprite: string;
    name: string;
    x: number;
    y: number;
    direction: number;
    size: number;
    visible: boolean;
}>;
export interface Actors<VariableRef = unknown, Value = unknown, SpriteRef = unknown, FunctionRef = unknown, EventSymbol = unknown> {
    self(): Ref | null;
    list(sprite: string): Result<readonly Ref[]>;
    find(sprite: string, name: string): Result<Ref>;
    read(ref: Ref): Result<Actor>;
    readVariable(ref: Ref, variable: VariableRef): Result<Value>;
    findWhere(sprite: SpriteRef, predicate: FunctionRef, options?: {
        signal?: AbortSignal;
    }): Promise<Result<readonly Ref[]>>;
    nameSelf(name: string): Result<void>;
    sendTo(ref: Ref, event: EventSymbol, data: unknown): Promise<Result<number>>;
    valid(ref: Ref): boolean;
    onChange(fn: (kind: 'added' | 'removed', actor: Actor) => void): () => void;
    dispose(): void;
}
export type VariableRef = Readonly<{
    ownerId: string;
    variableId: string;
}>;
export type SpriteRef = Readonly<{
    ownerId: string;
}>;
export type EventRef = string | Readonly<{
    symbolId: string;
}> | Readonly<{
    $symbol: string;
}>;
export type ActorPort = Actors<VariableRef, unknown, SpriteRef, string, EventRef>;
export type Listener = Parameters<ActorPort['onChange']>[0];
export interface PublicVariables {
    list?(callerTargetId: string, ownerId: string): readonly {
        name: string;
        variableId: string;
    }[];
    read(callerTargetId: string, instanceTargetId: string, variableId: string): Result<unknown>;
}
export interface ActorService {
    readonly version: 1;
    forTarget(target: ActorTarget): ActorPort;
    publicVariables(): PublicVariables | undefined;
    snapshotFor(thread: object): Actor | undefined;
    reset(): void;
    dispose(): void;
}
export interface ActorTarget {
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
    };
}
export interface Thread {
    isKilled?: boolean;
    isCompiled?: boolean;
    stackFrames?: readonly {
        executionContext?: unknown;
    }[];
}
export interface ActorVM {
    readonly targets: readonly ActorTarget[];
    readonly threads?: readonly Thread[];
    getThreadExecutionPort?(): {
        startScript(id: string, target: ActorTarget): Thread;
    } | undefined;
    getEditingTarget?(): ActorTarget | undefined;
    _stopThread?(thread: Thread): void;
    on?(event: string, listener: (target?: ActorTarget) => void): unknown;
    off?(event: string, listener: (target?: ActorTarget) => void): unknown;
    removeListener?(event: string, listener: (target?: ActorTarget) => void): unknown;
}
export type ActorOptions = {
    projectOpcode?: (opcode: string) => string;
    publicVariables?: PublicVariables;
};
export declare const success: <T>(value: T) => {
    ok: true;
    value: T;
};
export declare const error: (code: string) => {
    ok: false;
    code: string;
};
