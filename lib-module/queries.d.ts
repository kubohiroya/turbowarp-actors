import { type ActorVM, type ActorTarget, type ActorVariable, type Ref, type Result, type SpriteRef, type VariableRef } from './api.js';
import { type Registry } from './registry.js';
export declare function scalar(target: ActorTarget, id: string): {
    name: string;
    type: string;
    value: unknown;
    isCloud?: boolean;
} | undefined;
export declare function hasVariable(registry: Registry, ref: Ref, variable: VariableRef): Result<boolean>;
export declare function readVariable(registry: Registry, ref: Ref, variable: VariableRef): Result<unknown>;
export declare function listVariables(registry: Registry, ref: Ref): Result<readonly ActorVariable[]>;
export declare function findWhere(vm: ActorVM, registry: Registry, caller: ActorTarget, signal: AbortSignal, sprite: SpriteRef, predicate: string): Promise<Result<readonly Ref[]>>;
