import {error, success, type ActorVM, type ActorTarget, type PublicVariables, type Ref,
  type Result, type SpriteRef, type VariableRef} from './api.js';
import {localScalar, original, type Registry} from './registry.js';

export const variablesKey = Symbol.for('@kubohiroya/turbowarp-named-values/public-variables/v1');
const functionsKey = Symbol.for('@kubohiroya/turbowarp-named-functions/function-calls/v1');
interface Functions {
  callResult(callee: string, args: unknown[], callerId: string, options: {signal: AbortSignal}):
    Promise<Result<unknown>>;
}

export function readVariable(vm: ActorVM, registry: Registry, caller: ActorTarget, ref: string,
  variable: VariableRef, provider?: PublicVariables): Result<unknown> {
  const entry = registry.entry(ref);
  if (!entry) return error('STALE_REF');
  if (!variable || variable.ownerId !== entry.owner.id || !variable.variableId) return error('INVALID_VARIABLE');
  for (const target of [entry.owner, entry.target]) {
    const vars = target.variables;
    const local = vars && Object.hasOwn(vars, variable.variableId) && vars[variable.variableId];
    if (!local || !localScalar(local)) return error('INVALID_VARIABLE');
  }
  // Visibility belongs to Named Values. Never read the raw scalar on failure.
  try {
    const port: PublicVariables | undefined = provider ?? Reflect.get(vm, variablesKey);
    if (!port) return error('UNAVAILABLE');
    const result = port.read(caller.id, entry.target.id, variable.variableId);
    return result.ok ? success(structuredClone(result.value)) : result;
  } catch {
    return error('UNAVAILABLE');
  }
}

export async function findWhere(vm: ActorVM, registry: Registry, caller: ActorTarget, signal: AbortSignal,
  sprite: SpriteRef, predicate: string): Promise<Result<readonly Ref[]>> {
  const owner = vm.targets.find(t => original(t) && t.id === sprite?.ownerId);
  if (!owner) return error('NOT_FOUND');
  const functions: Functions | undefined = Reflect.get(vm, functionsKey);
  if (!functions?.callResult) return error('UNAVAILABLE');
  const candidates = Array.from(registry.sync()).filter(e => e.owner === owner);
  const matches: Ref[] = [];
  try {
    for (const {ref} of candidates) {
      if (!registry.entry(ref)) continue;
      const result = await functions.callResult(predicate, [ref], caller.id, {signal});
      if (signal.aborted || !vm.targets.includes(caller)) return error('CANCELLED');
      if (!registry.entry(ref)) continue;
      if (!result.ok) return result;
      if (typeof result.value !== 'boolean') return error('NOT_BOOLEAN');
      if (result.value) matches.push(ref);
    }
    return success(Object.freeze(matches.filter(ref => registry.entry(ref))));
  } catch {
    return error(signal.aborted ? 'CANCELLED' : 'UNAVAILABLE');
  }
}
