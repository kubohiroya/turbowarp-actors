import {error, success, type Clone, type CloneTarget, type CloneVM, type EventRef,
  type Result, type Thread} from './api.js';
import type {Registry} from './registry.js';

const eventsKey = Symbol.for('@kubohiroya/turbowarp-events/events/v1');
const symbolsKey = Symbol.for('@kubohiroya/turbowarp-named-values/symbols/v1');
interface Symbols {
  onChange?(listener: () => void): () => void;
  registerMenu?(field: {opcode: string; field: string; use: 'event'}): void;
  menuItems?(targetId: string, use: 'event'): {text: string; value: string}[];
}
interface Context {kind: string; signal: AbortSignal; data: unknown}
interface TargetEvents {
  receive(event: EventRef, id: string, handle: (context: Context) => Promise<void>,
    options: {targeted: true}): Result<() => void>;
  deliverTo(target: CloneTarget, event: EventRef, data: unknown): Promise<Result<{accepted: number}>>;
}
interface Events {
  version: 1;
  readonly registrationEpoch?: number;
  forTarget(target: CloneTarget): TargetEvents;
  capabilities(): {targeted: boolean};
  attachContext(thread: object, context: Context): () => void;
  contextFor(thread: object): Context | undefined;
}
type Registration = {port: TargetEvents; value: string; remove: () => void};
type Run = {target: CloneTarget; finish: (stop?: boolean) => void};

export function symbols(vm: CloneVM): Symbols | undefined {
  return Reflect.get(vm, symbolsKey);
}

export function events(vm: CloneVM): Events | undefined {
  const service: Events | undefined = Reflect.get(vm, eventsKey);
  if (service?.version === 1 && service.capabilities?.()?.targeted) return service;
}

export class Delivery {
  private readonly hats = new Map<CloneTarget, Map<string, Registration>>();
  private readonly running = new Map<Thread, Run>();
  readonly changes = new WeakMap<object, Clone>();
  private menus: Symbols | undefined;
  private provider: Events | undefined;
  private epoch: number | undefined;
  private stopWatching: (() => void) | undefined;
  private dirty = true;
  private indexed = new WeakMap<CloneTarget, {port: TargetEvents; blocks: CloneTarget['blocks']}>();

  constructor(private readonly vm: CloneVM, private readonly opcode: (key: string) => string) {}

  private ready() {
    const service = events(this.vm);
    if (typeof service?.attachContext === 'function' && typeof service.forTarget === 'function' && this.vm.threads &&
        typeof this.vm.getThreadExecutionPort?.()?.startScript === 'function') return service;
  }

  available() {
    return !!this.ready();
  }

  private async launch(registry: Registry, target: CloneTarget, id: string, event?: {service: Events; context: Context}, clone?: Clone) {
    const engine = this.vm.getThreadExecutionPort?.();
    if (!engine || !this.vm.threads || !registry.contains(target)) throw Error('UNAVAILABLE');
    const thread = engine.startScript(id, target);
    let detach: (() => void) | undefined;
    try {
      if (event) detach = event.service.attachContext(thread, event.context);
      if (clone) this.changes.set(thread, clone);
    } catch (cause) {
      this.vm._stopThread?.(thread);
      throw cause;
    }
    const signal = event?.context.signal;
    return new Promise<void>(done => {
      const finish = (stop = false) => {
        if (!this.running.delete(thread)) return;
        signal?.removeEventListener('abort', abort);
        detach?.();
        this.changes.delete(thread);
        if (stop && !thread.isKilled) this.vm._stopThread?.(thread);
        done();
      };
      const abort = () => finish(true);
      this.running.set(thread, {target, finish});
      signal?.addEventListener('abort', abort, {once: true});
      if (signal?.aborted) abort();
    });
  }

  changed(registry: Registry, kind: 'added' | 'removed', clone: Clone) {
    const stage = registry.stage;
    if (!stage?.blocks?.getScripts) return;
    for (const id of stage.blocks.getScripts()) {
      const block = stage.blocks.getBlock(id);
      if (block?.opcode === this.opcode('whenChanged') && block.fields?.SPRITE?.value === clone.sprite &&
          block.fields?.KIND?.value === kind) {
        void this.launch(registry, stage, id, undefined, clone).catch(() => { /* Host does not support launching hats. */ });
      }
    }
  }

  step() {
    if (!this.running.size) return;
    const active = new Set(this.vm.threads);
    for (const [thread, run] of this.running) {
      if (thread.isKilled || !active.has(thread)) run.finish();
    }
  }

  private index(registry: Registry, target: CloneTarget, service: Events | undefined, force = false) {
    const port = service?.forTarget(target);
    const currentIndex = this.indexed.get(target);
    if (!force && currentIndex && currentIndex.port === port && currentIndex.blocks === target.blocks) return;
    this.indexed.delete(target);
    const registrations = this.hats.get(target) ?? new Map<string, Registration>();
    const seen = new Set<string>();
    if (port && service && target.blocks?.getScripts) {
      for (const id of target.blocks.getScripts()) {
        const block = target.blocks.getBlock(id);
        if (block?.opcode !== this.opcode('whenAddressed')) continue;
        const value = block.fields?.EVENT?.value;
        if (typeof value !== 'string' || !value) continue;
        const current = registrations.get(id);
        seen.add(id);
        if (current?.port === port && current.value === value) continue;
        current?.remove();
        registrations.delete(id);
        const result = port.receive(value, id, context =>
          this.launch(registry, target, id, {service, context}), {targeted: true});
        if (result.ok) registrations.set(id, {port, value, remove: result.value});
      }
    }
    for (const [id, registration] of registrations) {
      if (seen.has(id)) continue;
      registration.remove();
      registrations.delete(id);
    }
    // An unresolved event is retried on symbol/project changes, never by scanning on every send.
    if (port) this.indexed.set(target, {port, blocks: target.blocks});
    if (registrations.size) this.hats.set(target, registrations);
    else this.hats.delete(target);
  }

  invalidate() {
    this.dirty = true;
    this.indexed = new WeakMap();
  }

  sync(registry: Registry) {
    const provider = symbols(this.vm);
    if (this.menus !== provider) {
      this.invalidate();
      this.stopWatching?.();
      this.menus = provider;
      this.stopWatching = provider?.onChange?.(() => this.invalidate());
      provider?.registerMenu?.({opcode: this.opcode('whenAddressed'), field: 'EVENT', use: 'event'});
      provider?.registerMenu?.({opcode: this.opcode('menu_events'), field: 'events', use: 'event'});
    }
    const service = this.ready();
    const entries = registry.sync();
    if (this.provider !== service || this.dirty || (!service && this.hats.size)) {
      this.provider = service;
      this.dirty = false;
      if (service || this.hats.size) {
        for (const {target} of entries) this.index(registry, target, service, true);
      }
    } else if (service) {
      // A provider can discard its ports without replacing the service.
      if (this.epoch !== service.registrationEpoch) {
        for (const target of this.hats.keys()) this.index(registry, target, service);
      }
      for (const target of registry.unindexed) this.index(registry, target, service);
    }
    this.epoch = service?.registrationEpoch;
    registry.unindexed.clear();
  }

  async send(registry: Registry, caller: CloneTarget, ref: string, event: EventRef,
    data: unknown): Promise<Result<number>> {
    const entry = registry.entry(ref);
    if (!entry) return error('STALE_REF');
    try {
      const service = this.ready();
      // A different provider (even a missing one) may be transient within this tick.
      if (service !== this.provider) registry.unindexed.add(entry.target);
      this.index(registry, entry.target, service);
      if (!service) return error('UNAVAILABLE');
      const result = await service.forTarget(caller).deliverTo(entry.target, event, data);
      if (!registry.entry(ref)) return error('STALE_REF');
      return result.ok ? success(result.value.accepted) : result;
    } catch {
      return error('UNAVAILABLE');
    }
  }

  remove(target: CloneTarget) {
    this.indexed.delete(target);
    const registrations = this.hats.get(target);
    this.hats.delete(target);
    if (registrations) for (const entry of registrations.values()) entry.remove();
    for (const run of this.running.values()) if (run.target === target) run.finish(true);
  }

  dispose() {
    this.stopWatching?.();
    this.stopWatching = undefined;
    this.menus = undefined;
  }

  reset() {
    this.invalidate();
    this.provider = undefined;
    for (const target of this.hats.keys()) this.remove(target);
    for (const run of this.running.values()) run.finish(true);
  }
}
