import { error, success } from './api.js';
const eventsKey = Symbol.for('@kubohiroya/turbowarp-events/events/v1');
const symbolsKey = Symbol.for('@kubohiroya/turbowarp-named-values/symbols/v1');
export function symbols(vm) {
    return Reflect.get(vm, symbolsKey);
}
export function events(vm) {
    const service = Reflect.get(vm, eventsKey);
    if (service?.version === 1 && service.capabilities().targeted)
        return service;
}
export class Delivery {
    constructor(vm, opcode) {
        this.vm = vm;
        this.opcode = opcode;
        this.hats = new Map();
        this.running = new Map();
        this.changes = new WeakMap();
    }
    async launch(target, id, event, clone) {
        const engine = this.vm.getThreadExecutionPort?.();
        if (!engine || !this.vm.threads || !this.vm.targets.includes(target))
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
    changed(kind, clone) {
        const stage = this.vm.targets.find(target => target.isStage);
        if (!stage?.blocks?.getScripts)
            return;
        for (const id of stage.blocks.getScripts()) {
            const block = stage.blocks.getBlock(id);
            if (block?.opcode === this.opcode('whenChanged') && block.fields?.SPRITE?.value === clone.sprite &&
                block.fields?.KIND?.value === kind) {
                void this.launch(stage, id, undefined, clone).catch(() => { });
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
    index(target, service) {
        const registrations = this.hats.get(target) ?? new Map();
        const seen = new Set();
        if (service?.attachContext && this.vm.threads && this.vm.getThreadExecutionPort && target.blocks?.getScripts) {
            for (const id of target.blocks.getScripts()) {
                const block = target.blocks.getBlock(id);
                if (block?.opcode !== this.opcode('whenAddressed'))
                    continue;
                const value = block.fields?.EVENT?.value;
                if (typeof value !== 'string' || !value)
                    continue;
                const port = service.forTarget(target);
                const current = registrations.get(id);
                seen.add(id);
                if (current?.port === port && current.value === value)
                    continue;
                current?.remove();
                registrations.delete(id);
                const result = port.receive(value, id, context => this.launch(target, id, { service, context }), { targeted: true });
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
        if (registrations.size)
            this.hats.set(target, registrations);
        else
            this.hats.delete(target);
    }
    sync(registry) {
        const provider = symbols(this.vm);
        if (this.menus !== provider) {
            this.menus = provider;
            provider?.registerMenu?.({ opcode: this.opcode('whenAddressed'), field: 'EVENT', use: 'event' });
            provider?.registerMenu?.({ opcode: this.opcode('menu_events'), field: 'events', use: 'event' });
        }
        const service = events(this.vm);
        const clones = new Set(Array.from(registry.sync(), entry => entry.target));
        for (const target of this.hats.keys())
            if (!clones.has(target))
                this.remove(target);
        if (service || this.hats.size)
            for (const target of clones)
                this.index(target, service);
    }
    async send(registry, caller, ref, event, data) {
        const entry = registry.entry(ref);
        if (!entry)
            return error('STALE_REF');
        try {
            const service = events(this.vm);
            if (!service)
                return error('UNAVAILABLE');
            this.index(entry.target, service);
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
        const registrations = this.hats.get(target);
        this.hats.delete(target);
        if (registrations)
            for (const entry of registrations.values())
                entry.remove();
        for (const run of this.running.values())
            if (run.target === target)
                run.finish(true);
    }
    reset() {
        for (const target of this.hats.keys())
            this.remove(target);
        for (const run of this.running.values())
            run.finish(true);
    }
}
