import { error, success } from './api.js';
const eventsKey = Symbol.for('@kubohiroya/turbowarp-events/events/v1');
const symbolsKey = Symbol.for('@kubohiroya/turbowarp-named-values/symbols/v1');
export function symbols(vm) {
    return Reflect.get(vm, symbolsKey);
}
export function events(vm) {
    const service = Reflect.get(vm, eventsKey);
    if (service?.version === 1 && service.capabilities?.()?.targeted)
        return service;
}
export class Delivery {
    constructor(vm, opcode) {
        this.vm = vm;
        this.opcode = opcode;
        this.hats = new Map();
        this.running = new Map();
        this.changes = new WeakMap();
        this.dirty = true;
        this.indexed = new WeakMap();
    }
    ready() {
        const service = events(this.vm);
        if (typeof service?.attachContext === 'function' && typeof service.forTarget === 'function' && this.vm.threads &&
            typeof this.vm.getThreadExecutionPort?.()?.startScript === 'function')
            return service;
    }
    available() {
        return !!this.ready();
    }
    async launch(registry, target, id, event, clone) {
        const engine = this.vm.getThreadExecutionPort?.();
        if (!engine || !this.vm.threads || !registry.contains(target))
            throw Error('UNAVAILABLE');
        const thread = engine.startScript(id, target);
        let detach;
        try {
            if (event)
                detach = event.service.attachContext(thread, event.context);
            if (clone)
                this.changes.set(thread, clone);
        }
        catch (cause) {
            this.vm._stopThread?.(thread);
            throw cause;
        }
        const signal = event?.context.signal;
        return new Promise(done => {
            const finish = (stop = false) => {
                if (!this.running.delete(thread))
                    return;
                signal?.removeEventListener('abort', abort);
                detach?.();
                this.changes.delete(thread);
                if (stop && !thread.isKilled)
                    this.vm._stopThread?.(thread);
                done();
            };
            const abort = () => finish(true);
            this.running.set(thread, { target, finish });
            signal?.addEventListener('abort', abort, { once: true });
            if (signal?.aborted)
                abort();
        });
    }
    changed(registry, kind, clone) {
        const stage = registry.stage;
        if (!stage?.blocks?.getScripts)
            return;
        for (const id of stage.blocks.getScripts()) {
            const block = stage.blocks.getBlock(id);
            if (block?.opcode === this.opcode('whenChanged') && block.fields?.SPRITE?.value === clone.sprite &&
                block.fields?.KIND?.value === kind) {
                void this.launch(registry, stage, id, undefined, clone).catch(() => { });
            }
        }
    }
    step() {
        if (!this.running.size)
            return;
        const active = new Set(this.vm.threads);
        for (const [thread, run] of this.running) {
            if (thread.isKilled || !active.has(thread))
                run.finish();
        }
    }
    index(registry, target, service, force = false) {
        const port = service?.forTarget(target);
        const currentIndex = this.indexed.get(target);
        if (!force && currentIndex && currentIndex.port === port && currentIndex.blocks === target.blocks)
            return;
        this.indexed.delete(target);
        const registrations = this.hats.get(target) ?? new Map();
        const seen = new Set();
        if (port && service && target.blocks?.getScripts) {
            for (const id of target.blocks.getScripts()) {
                const block = target.blocks.getBlock(id);
                if (block?.opcode !== this.opcode('whenAddressed'))
                    continue;
                const value = block.fields?.EVENT?.value;
                if (typeof value !== 'string' || !value)
                    continue;
                const current = registrations.get(id);
                seen.add(id);
                if (current?.port === port && current.value === value)
                    continue;
                current?.remove();
                registrations.delete(id);
                const result = port.receive(value, id, context => this.launch(registry, target, id, { service, context }), { targeted: true });
                if (result.ok)
                    registrations.set(id, { port, value, remove: result.value });
            }
        }
        for (const [id, registration] of registrations) {
            if (seen.has(id))
                continue;
            registration.remove();
            registrations.delete(id);
        }
        // An unresolved event is retried on symbol/project changes, never by scanning on every send.
        if (port)
            this.indexed.set(target, { port, blocks: target.blocks });
        if (registrations.size)
            this.hats.set(target, registrations);
        else
            this.hats.delete(target);
    }
    invalidate() {
        this.dirty = true;
        this.indexed = new WeakMap();
    }
    sync(registry) {
        const provider = symbols(this.vm);
        if (this.menus !== provider) {
            this.invalidate();
            this.stopWatching?.();
            this.menus = provider;
            this.stopWatching = provider?.onChange?.(() => this.invalidate());
            provider?.registerMenu?.({ opcode: this.opcode('whenAddressed'), field: 'EVENT', use: 'event' });
            provider?.registerMenu?.({ opcode: this.opcode('menu_events'), field: 'events', use: 'event' });
        }
        const service = this.ready();
        const entries = registry.sync();
        if (this.provider !== service || this.dirty || (!service && this.hats.size)) {
            this.provider = service;
            this.dirty = false;
            if (service || this.hats.size) {
                for (const { target } of entries)
                    this.index(registry, target, service, true);
            }
        }
        else if (service) {
            // A provider can discard its ports without replacing the service.
            if (this.epoch !== service.registrationEpoch) {
                for (const target of this.hats.keys())
                    this.index(registry, target, service);
            }
            for (const target of registry.unindexed)
                this.index(registry, target, service);
        }
        this.epoch = service?.registrationEpoch;
        registry.unindexed.clear();
    }
    async send(registry, caller, ref, event, data) {
        const entry = registry.entry(ref);
        if (!entry)
            return error('STALE_REF');
        try {
            const service = this.ready();
            // A different provider (even a missing one) may be transient within this tick.
            if (service !== this.provider)
                registry.unindexed.add(entry.target);
            this.index(registry, entry.target, service);
            if (!service)
                return error('UNAVAILABLE');
            const result = await service.forTarget(caller).deliverTo(entry.target, event, data);
            if (!registry.entry(ref))
                return error('STALE_REF');
            return result.ok ? success(result.value.accepted) : result;
        }
        catch {
            return error('UNAVAILABLE');
        }
    }
    remove(target) {
        this.indexed.delete(target);
        const registrations = this.hats.get(target);
        this.hats.delete(target);
        if (registrations)
            for (const entry of registrations.values())
                entry.remove();
        for (const run of this.running.values())
            if (run.target === target)
                run.finish(true);
    }
    dispose() {
        this.stopWatching?.();
        this.stopWatching = undefined;
        this.menus = undefined;
    }
    reset() {
        this.invalidate();
        this.provider = undefined;
        for (const target of this.hats.keys())
            this.remove(target);
        for (const run of this.running.values())
            run.finish(true);
    }
}
