import { error, success } from './api.js';
import { Registry } from './registry.js';
import { findWhere, hasVariable, listVariables, readVariable } from './queries.js';
import { Delivery } from './delivery.js';
import { extensionConfig } from './config.js';
// Reuse the original symbol so mixed bundles cannot register duplicate listeners.
export const CLONES_PORT = Symbol.for('@kubohiroya/turbowarp-actors/actors/v1');
export function installClones(vm, options = {}) {
    const existing = Reflect.get(vm, CLONES_PORT);
    if (existing?.version === 1)
        return existing;
    if (existing)
        throw Error('Incompatible Clones service');
    const delivery = new Delivery(vm, options.projectOpcode ?? (local => extensionConfig.id + '_' + local));
    let registry = new Registry(vm);
    let previous = new Map();
    let pending = [];
    const ports = new Map();
    const listeners = new Set();
    let disposed = false;
    function forTarget(target) {
        const existing = ports.get(target);
        if (existing)
            return existing;
        const lifetime = new AbortController();
        const subscriptions = new Set();
        const live = () => !disposed && ports.get(target) === port && vm.targets.includes(target);
        // Return promptly even when a third-party provider ignores cancellation.
        async function run(operation, signal) {
            if (!live())
                return error('NO_TARGET');
            const cancellation = signal ? AbortSignal.any([signal, lifetime.signal]) : lifetime.signal;
            if (cancellation.aborted)
                return error('CANCELLED');
            let abort;
            const stopped = new Promise(resolve => {
                abort = () => resolve(error('CANCELLED'));
                cancellation.addEventListener('abort', abort, { once: true });
            });
            try {
                return await Promise.race([stopped, operation(cancellation)]);
            }
            finally {
                cancellation.removeEventListener('abort', abort);
            }
        }
        const port = {
            self: () => live() ? registry.self(target) : null,
            list: sprite => live() ? registry.list(sprite) : error('NO_TARGET'),
            find: (sprite, name) => live() ? registry.find(sprite, name) : error('NO_TARGET'),
            nameSelf: name => live() ? registry.nameSelf(target, name) : error('NO_TARGET'),
            valid: ref => live() && !!registry.entry(ref),
            read(ref) {
                if (!live())
                    return error('NO_TARGET');
                const entry = registry.entry(ref);
                return entry ? success(registry.snapshot(entry)) : error('STALE_REF');
            },
            readVariable: (ref, variable) => live()
                ? readVariable(registry, ref, variable) : error('NO_TARGET'),
            hasVariable: (ref, variable) => live()
                ? hasVariable(registry, ref, variable) : error('NO_TARGET'),
            listVariables: ref => live() ? listVariables(registry, ref) : error('NO_TARGET'),
            findWhere: (sprite, predicate, request) => run(signal => findWhere(vm, registry, target, signal, sprite, predicate), request?.signal),
            sendTo: (ref, event, data) => run(() => delivery.send(registry, target, ref, event, data)),
            onChange(fn) {
                const listener = (kind, clone) => { if (live())
                    fn(kind, clone); };
                if (live()) {
                    subscriptions.add(listener);
                    listeners.add(listener);
                }
                return () => { subscriptions.delete(listener); listeners.delete(listener); };
            },
            dispose() {
                if (ports.get(target) !== port)
                    return;
                ports.delete(target);
                for (const listener of subscriptions)
                    listeners.delete(listener);
                subscriptions.clear();
                lifetime.abort();
            }
        };
        if (!disposed && vm.targets.includes(target))
            ports.set(target, port);
        return Object.freeze(port);
    }
    function after() {
        delivery.step();
        for (const [target, port] of ports)
            if (!vm.targets.includes(target))
                port.dispose();
        const next = new Map();
        for (const entry of registry.sync()) {
            const snapshot = registry.snapshot(entry);
            next.set(entry.ref, snapshot);
            if (!previous.has(entry.ref))
                pending.push(['added', snapshot]);
        }
        for (const [ref, clone] of previous)
            if (!next.has(ref))
                pending.push(['removed', clone]);
        previous = next;
    }
    function before() {
        delivery.sync(registry);
        const generation = registry;
        const batch = pending;
        pending = [];
        for (const [kind, clone] of batch) {
            if (generation !== registry || disposed)
                break;
            delivery.changed(kind, clone);
            for (const listener of [...listeners]) {
                if (!listeners.has(listener))
                    continue;
                try {
                    listener(kind, clone);
                }
                catch { /* Isolate observers. */ }
            }
        }
    }
    function remove(target) {
        if (!target)
            return;
        registry.remove(target);
        delivery.remove(target);
        ports.get(target)?.dispose();
    }
    function reset() {
        pending = [];
        previous.clear();
        for (const port of [...ports.values()])
            port.dispose();
        delivery.reset();
        registry = new Registry(vm);
    }
    const bindings = [
        ['BEFORE_EXECUTE', before], ['AFTER_EXECUTE', after], ['targetWasRemoved', remove],
        ['PROJECT_STOP_ALL', reset], ['PROJECT_LOADED', reset], ['PROJECT_START', reset]
    ];
    const service = {
        version: 1, forTarget, reset, snapshotFor: thread => delivery.changes.get(thread),
        dispose() {
            if (disposed)
                return;
            disposed = true;
            const off = vm.off ?? vm.removeListener;
            for (const [event, listener] of bindings)
                off?.call(vm, event, listener);
            reset();
            if (Reflect.get(vm, CLONES_PORT) === service)
                Reflect.deleteProperty(vm, CLONES_PORT);
        }
    };
    Object.defineProperty(vm, CLONES_PORT, { value: Object.freeze(service), configurable: true });
    for (const [event, listener] of bindings)
        vm.on?.(event, listener);
    delivery.sync(registry);
    return service;
}
