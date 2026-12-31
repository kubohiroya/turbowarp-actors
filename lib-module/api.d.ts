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
    findWhere(sprite: SpriteRef, predicate: FunctionRef): Promise<Result<readonly Ref[]>>;
    nameSelf(name: string): Result<void>;
    sendTo(ref: Ref, event: EventSymbol, data: unknown): Promise<Result<number>>;
    valid(ref: Ref): boolean;
    onChange(fn: (kind: 'added' | 'removed', actor: Actor) => void): () => void;
    dispose(): void;
}
