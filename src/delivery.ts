import {error, success, type Actor, type ActorTarget, type ActorVM, type EventRef,
  type Result, type Thread} from './api.js';
import type {Registry} from './registry.js';

const eventsKey = Symbol.for('@kubohiroya/turbowarp-events/events/v1');
const symbolsKey = Symbol.for('@kubohiroya/turbowarp-named-values/symbols/v1');
interface Symbols {
  registerMenu?(field: {opcode: string; field: string; use: 'event'}): void;
  menuItems?(targetId: string, use: 'event'): {text: string; value: string}[];
}
interface Context {kind: string; signal: AbortSignal; data: unknown}
interface TargetEvents {
  receive(event: EventRef, id: string, handle: (context: Context) => Promise<void>,
    options: {targeted: true}): Result<() => void>;
  deliverTo(target: ActorTarget, event: EventRef, data: unknown): Promise<Result<{accepted: number}>>;
}
interface Events {
  version: 1;
  forTarget(target: ActorTarget): TargetEvents;
  capabilities(): {targeted: boolean};
  attachContext(thread: object, context: Context): () => void;
  contextFor(thread: object): Context | undefined;
}
type Registration = {port: TargetEvents; value: string; remove: () => void};
type Run = {target: ActorTarget; finish: (stop?: boolean) => void};

export function symbols(vm: ActorVM): Symbols | undefined {
  return Reflect.get(vm, symbolsKey);
}

export function events(vm: ActorVM): Events | undefined {
  const service: Events | undefined = Reflect.get(vm, eventsKey);
  if (service?.version === 1 && service.capabilities().targeted) return service;
}

export class Delivery {
  private readonly hats = new Map<ActorTarget, Map<string, Registration>>();
  private readonly running = new Map<Thread, Run>();
  readonly changes = new WeakMap<object, Actor>();
  private menus: Symbols | undefined;

  constructor(private readonly vm: ActorVM, private readonly opcode: (key: string) => string) {}

  private async launch(target: ActorTarget, id: string, event?: {service: Events; context: Context}, actor?: Actor) {
    const engine = this.vm.getThreadExecutionPort?.();
    if (!engine || !this.vm.threads || !this.vm.targets.includes(target)) throw Error('UNAVAILABLE');
    const thread = engine.startScript(id, target);
    let detach: (() => void) | undefined;
    try {
      if (event) detach = event.service.attachContext(thread, event.context);
      if (actor) this.changes.set(thread, actor);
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

  changed(kind: 'added' | 'removed', actor: Actor) {
    const stage = this.vm.targets.find(target => target.isStage);
    if (!stage?.blocks?.getScripts) return;
    for (const id of stage.blocks.getScripts()) {
      const block = stage.blocks.getBlock(id);
      if (block?.opcode === this.opcode('whenChanged') && block.fields?.SPRITE?.value === actor.sprite &&
          block.fields?.KIND?.value === kind) {
        void this.launch(stage, id, undefined, actor).catch(() => { /* Host does not support launching hats. */ });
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

  private index(target: ActorTarget, service?: Events) {
    const registrations = this.hats.get(target) ?? new Map<string, Registration>();
    const seen = new Set<string>();
    if (service?.attachContext && this.vm.threads && this.vm.getThreadExecutionPort && target.blocks?.getScripts) {
      for (const id of target.blocks.getScripts()) {
        const block = target.blocks.getBlock(id);
        if (block?.opcode !== this.opcode('whenAddressed')) continue;
        const value = block.fields?.EVENT?.value;
        if (typeof value !== 'string' || !value) continue;
        const port = service.forTarget(target);
        const current = registrations.get(id);
        seen.add(id);
        if (current?.port === port && current.value === value) continue;
        current?.remove();
        registrations.delete(id);
        const result = port.receive(value, id, context =>
          this.launch(target, id, {service, context}), {targeted: true});
        if (result.ok) registrations.set(id, {port, value, remove: result.value});
      }
    }
    for (const [id, registration] of registrations) {
      if (seen.has(id)) continue;
      registration.remove();
      registrations.delete(id);
    }
    if (registrations.size) this.hats.set(target, registrations);
    else this.hats.delete(target);
  }

  sync(registry: Registry) {
    const provider = symbols(this.vm);
    if (this.menus !== provider) {
      this.menus = provider;
      provider?.registerMenu?.({opcode: this.opcode('whenAddressed'), field: 'EVENT', use: 'event'});
      provider?.registerMenu?.({opcode: this.opcode('menu_events'), field: 'events', use: 'event'});
    }
    const service = events(this.vm);
    const clones = new Set(Array.from(registry.sync(), entry => entry.target));
    for (const target of this.hats.keys()) if (!clones.has(target)) this.remove(target);
    if (service || this.hats.size) for (const target of clones) this.index(target, service);
  }

  async send(registry: Registry, caller: ActorTarget, ref: string, event: EventRef,
    data: unknown): Promise<Result<number>> {
    const entry = registry.entry(ref);
    if (!entry) return error('STALE_REF');
    try {
      const service = events(this.vm);
      if (!service) return error('UNAVAILABLE');
      this.index(entry.target, service);
      const result = await service.forTarget(caller).deliverTo(entry.target, event, data);
      if (!registry.entry(ref)) return error('STALE_REF');
      return result.ok ? success(result.value.accepted) : result;
    } catch {
      return error('UNAVAILABLE');
    }
  }

  remove(target: ActorTarget) {
    const registrations = this.hats.get(target);
    this.hats.delete(target);
    if (registrations) for (const entry of registrations.values()) entry.remove();
    for (const run of this.running.values()) if (run.target === target) run.finish(true);
  }

  reset() {
    for (const target of this.hats.keys()) this.remove(target);
    for (const run of this.running.values()) run.finish(true);
  }
}
