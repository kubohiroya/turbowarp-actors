import { type CloneVM, type CloneTarget, type CloneVariable, type Ref, type Result, type SpriteRef, type VariableRef } from './api.js';
import { type Registry } from './registry.js';
export declare function scalar(target: CloneTarget, id: string): {
    name: string;
    type: string;
    value: unknown;
    isCloud?: boolean;
} | undefined;
export declare function hasVariable(registry: Registry, ref: Ref, variable: VariableRef): Result<boolean>;
export declare function readVariable(registry: Registry, ref: Ref, variable: VariableRef): Result<unknown>;
export declare function listVariables(registry: Registry, ref: Ref): Result<readonly CloneVariable[]>;
export declare function findWhere(vm: CloneVM, registry: Registry, caller: CloneTarget, signal: AbortSignal, sprite: SpriteRef, predicate: string): Promise<Result<readonly Ref[]>>;
