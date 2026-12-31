import { error, success } from './api.js';
import { localScalar, original } from './registry.js';
export const variablesKey = Symbol.for('@kubohiroya/turbowarp-named-values/public-variables/v1');
const functionsKey = Symbol.for('@kubohiroya/turbowarp-named-functions/function-calls/v1');
export function readVariable(vm, registry, caller, ref, variable, provider) {
    const entry = registry.entry(ref);
    if (!entry)
        return error('STALE_REF');
    if (!variable || variable.ownerId !== entry.owner.id || !variable.variableId)
        return error('INVALID_VARIABLE');
    for (const target of [entry.owner, entry.target]) {
        const vars = target.variables;
        const local = vars && Object.hasOwn(vars, variable.variableId) && vars[variable.variableId];
        if (!local || !localScalar(local))
            return error('INVALID_VARIABLE');
    }
    // Visibility belongs to Named Values. Never read the raw scalar on failure.
    try {
        const port = provider ?? Reflect.get(vm, variablesKey);
        if (!port)
            return error('UNAVAILABLE');
        const result = port.read(caller.id, entry.target.id, variable.variableId);
        return result.ok ? success(structuredClone(result.value)) : result;
    }
    catch {
        return error('UNAVAILABLE');
    }
}
export async function findWhere(vm, registry, caller, signal, sprite, predicate) {
    const owner = vm.targets.find(t => original(t) && t.id === sprite?.ownerId);
    if (!owner)
        return error('NOT_FOUND');
    const functions = Reflect.get(vm, functionsKey);
    if (!functions?.callResult)
        return error('UNAVAILABLE');
    const candidates = Array.from(registry.sync()).filter(e => e.owner === owner);
    const matches = [];
    try {
        for (const { ref } of candidates) {
            if (!registry.entry(ref))
                continue;
            const result = await functions.callResult(predicate, [ref], caller.id, { signal });
            if (signal.aborted || !vm.targets.includes(caller))
                return error('CANCELLED');
            if (!registry.entry(ref))
                continue;
            if (!result.ok)
                return result;
            if (typeof result.value !== 'boolean')
                return error('NOT_BOOLEAN');
            if (result.value)
                matches.push(ref);
        }
        return success(Object.freeze(matches.filter(ref => registry.entry(ref))));
    }
    catch {
        return error(signal.aborted ? 'CANCELLED' : 'UNAVAILABLE');
    }
}
