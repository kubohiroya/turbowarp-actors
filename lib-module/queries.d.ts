import { type ActorVM, type ActorTarget, type PublicVariables, type Ref, type Result, type SpriteRef, type VariableRef } from './api.js';
import { type Registry } from './registry.js';
export declare const variablesKey: unique symbol;
export declare function readVariable(vm: ActorVM, registry: Registry, caller: ActorTarget, ref: string, variable: VariableRef, provider?: PublicVariables): Result<unknown>;
export declare function findWhere(vm: ActorVM, registry: Registry, caller: ActorTarget, signal: AbortSignal, sprite: SpriteRef, predicate: string): Promise<Result<readonly Ref[]>>;
