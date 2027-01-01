import {error, success, type CloneVM, type CloneTarget, type CloneVariable, type Ref,
  type Result, type SpriteRef, type VariableRef} from './api.js';
import {localScalar, type Registry} from './registry.js';

const functionsKey = Symbol.for('@kubohiroya/turbowarp-named-functions/function-calls/v1');
interface Functions {
  tryCall?(callee: string, args: unknown[], callerId: string, options: {signal: AbortSignal}): Promise<Result<unknown>>;
}

// Named Functions 0.30.0 or later decides what a target may call, and reports failure and cancellation itself.
async function callPredicate(vm: CloneVM, predicate: string, ref: Ref, callerId: string,
  signal: AbortSignal): Promise<Result<unknown>> {
  const port: Functions | undefined = Reflect.get(vm, functionsKey);
  return port?.tryCall ? port.tryCall(predicate, [ref], callerId, {signal}) : error('UNAVAILABLE');
}

// Never use the VM's stage fallback. A clone can outlive a local variable on its original.
export function scalar(target: CloneTarget, id: string) {
  const vars = target.variables;
  const local = vars && Object.hasOwn(vars, id) ? vars[id] : undefined;
  return id && local && localScalar(local) && typeof local.name === 'string' ? local : undefined;
}

function lookupVariable(registry: Registry, ref: Ref, variable: VariableRef) {
  const entry = registry.entry(ref);
  if (!entry) return error('STALE_REF');
  if (variable?.ownerId !== entry.owner.id || typeof variable.variableId !== 'string' || !variable.variableId) {
    return error('INVALID_VARIABLE');
  }
  return success(scalar(entry.owner, variable.variableId) && scalar(entry.target, variable.variableId));
}

export function hasVariable(registry: Registry, ref: Ref, variable: VariableRef): Result<boolean> {
  const found = lookupVariable(registry, ref, variable);
  return found.ok ? success(!!found.value) : found;
}

export function readVariable(registry: Registry, ref: Ref, variable: VariableRef): Result<unknown> {
  const found = lookupVariable(registry, ref, variable);
  if (!found.ok) return found;
  if (!found.value) return error('INVALID_VARIABLE');
  try {
    return success(structuredClone(found.value.value));
  } catch {
    return error('INVALID_VALUE');
  }
}

export function listVariables(registry: Registry, ref: Ref): Result<readonly CloneVariable[]> {
  const entry = registry.entry(ref);
  if (!entry) return error('STALE_REF');
  const {owner, target} = entry;
  const variables = Object.keys(owner.variables ?? {}).flatMap(variableId => {
    const local = scalar(owner, variableId);
    return local && scalar(target, variableId) ?
      [Object.freeze({ownerId: owner.id, variableId, name: local.name})] : [];
  });
  return success(Object.freeze(variables));
}

export async function findWhere(vm: CloneVM, registry: Registry, caller: CloneTarget, signal: AbortSignal,
  sprite: SpriteRef, predicate: string): Promise<Result<readonly Ref[]>> {
  const candidates = registry.candidates(sprite);
  if (!candidates) return error('NOT_FOUND');
  const matches: Ref[] = [];
  try {
    for (const {ref} of candidates) {
      if (!registry.entry(ref)) continue;
      const result = await callPredicate(vm, predicate, ref, caller.id, signal);
      if (signal.aborted || !registry.contains(caller)) return error('CANCELLED');
      if (!registry.entry(ref)) continue;
      if (!result.ok) return result;
      if (typeof result.value !== 'boolean') return error('NOT_BOOLEAN');
      if (result.value) matches.push(ref);
    }
    return success(Object.freeze(matches.filter(ref => registry.entry(ref))));
  } catch {
    return error(signal.aborted ? 'CANCELLED' : 'EXECUTION_FAILED');
  }
}
