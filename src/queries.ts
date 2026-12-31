import {error, success, type CloneVM, type CloneTarget, type CloneVariable, type Ref,
  type Result, type SpriteRef, type Thread, type VariableRef} from './api.js';
import {localScalar, original, type Registry} from './registry.js';

const functionsKey = Symbol.for('@kubohiroya/turbowarp-named-functions/function-calls/v1');
interface Functions {
  resolve?(callee: string, callerId: string): unknown;
  call?(callee: string, args: unknown[], callerId: string, options: {onThread(thread: Thread): void}): Promise<unknown>;
  callResult?(callee: string, args: unknown[], callerId: string, options: {signal: AbortSignal}):
    Promise<Result<unknown>>;
}

// Named Functions 0.29.1 exposes the script through onThread. A later port
// can instead own cancellation and report more precise failure codes.
async function callPredicate(vm: CloneVM, functions: Functions, predicate: string, ref: Ref,
  callerId: string, signal: AbortSignal): Promise<Result<unknown>> {
  if (functions.callResult) return functions.callResult(predicate, [ref], callerId, {signal});
  if (!functions.resolve || !functions.call) return error('UNAVAILABLE');
  if (!functions.resolve(predicate, callerId)) return error('NOT_FOUND');
  let active: Thread | undefined;
  const stop = () => {
    if (active && !active.isKilled) vm._stopThread?.(active);
    active = undefined;
  };
  signal.addEventListener('abort', stop, {once: true});
  try {
    const value = await functions.call(predicate, [ref], callerId, {
      onThread(thread) {
        active = thread;
        if (signal.aborted) stop();
      }
    });
    return active?.isKilled ? error('CANCELLED') : success(value);
  } finally {
    signal.removeEventListener('abort', stop);
    active = undefined;
  }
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
  const owner = vm.targets.find(t => original(t) && t.id === sprite?.ownerId);
  if (!owner) return error('NOT_FOUND');
  const functions: Functions | undefined = Reflect.get(vm, functionsKey);
  if (!functions?.callResult && !(functions?.resolve && functions.call)) return error('UNAVAILABLE');
  const candidates = Array.from(registry.sync()).filter(e => e.owner === owner);
  const matches: Ref[] = [];
  try {
    for (const {ref} of candidates) {
      if (!registry.entry(ref)) continue;
      const result = await callPredicate(vm, functions, predicate, ref, caller.id, signal);
      if (signal.aborted || !vm.targets.includes(caller) || Reflect.get(vm, functionsKey) !== functions) {
        return error('CANCELLED');
      }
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
