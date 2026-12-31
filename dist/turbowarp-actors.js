// Name: TurboWarp Actors
// ID: kubohiroyaactors
// Description: Find live sprites and clones, inspect their public state and notify individual actors.
// By: Hiroya Kubo
// License: MPL-2.0

(function (Scratch) {
  'use strict';

// src/config.ts
var extensionConfig = Object.freeze({
	id: "kubohiroyaactors",
	slug: "turbowarp-actors",
	name: "TurboWarp Actors",
	description: "Find live sprites and clones, inspect their public state and notify individual actors.",
	author: "Hiroya Kubo",
	license: "MPL-2.0",
	unsandboxed: true,
	docsURI: "https://github.com/kubohiroya/turbowarp-actors#readme",
	blockIconURI: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA0OCA0OCI+PHJlY3Qgd2lkdGg9IjQ4IiBoZWlnaHQ9IjQ4IiByeD0iMTIiIGZpbGw9IiNCNTQ3MjYiLz48ZyBzdHJva2U9IndoaXRlIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iMyI+PGNpcmNsZSBjeD0iMTciIGN5PSIxNyIgcj0iNiIvPjxwYXRoIGQ9Ik02IDM2di0zYTExIDExIDAgMCAxIDIyIDB2M00yOSAxMWE2IDYgMCAwIDEgMCAxMm00IDNxOCAyIDggMTAiLz48L2c+PC9zdmc+Cg=="
});
var block_definitions_default = {
	extensionName: "Actors",
	blocks: [
		{
			"opcode": "hasProvider",
			"blockType": "BOOLEAN",
			"text": "Actors API connected?",
			"ja": "アクター API に接続している",
			"description": "Checks whether an Actors provider is available.",
			"arguments": {}
		},
		{
			"opcode": "count",
			"blockType": "REPORTER",
			"text": "clone count of [SPRITE]",
			"ja": "[SPRITE] のクローンの数",
			"description": "Counts all live clones including unnamed clones.",
			"arguments": { "SPRITE": {
				"type": "STRING",
				"menu": "sprites"
			} }
		},
		{
			"opcode": "isClone",
			"blockType": "BOOLEAN",
			"text": "am I a clone?",
			"ja": "自分はクローン",
			"description": "Checks whether the current target is a live clone.",
			"arguments": {}
		},
		{
			"opcode": "self",
			"blockType": "REPORTER",
			"text": "my actor reference",
			"ja": "自分の参照",
			"description": "Returns a reference for a live clone only.",
			"arguments": {}
		},
		{
			"opcode": "nameSelf",
			"blockType": "COMMAND",
			"text": "set my actor name to [NAME]",
			"ja": "自分のアクター名を [NAME] にする",
			"description": "Updates the existing local actorName variable. Empty text clears it.",
			"arguments": { "NAME": {
				"type": "STRING",
				"defaultValue": "Hanako"
			} }
		},
		{
			"opcode": "myName",
			"blockType": "REPORTER",
			"text": "my actor name",
			"ja": "自分のアクター名",
			"description": "Returns the trimmed local actorName of this clone.",
			"arguments": {}
		},
		{
			"opcode": "find",
			"blockType": "REPORTER",
			"text": "reference to [NAME] in [SPRITE]",
			"ja": "[SPRITE] の [NAME] の参照",
			"description": "Returns a reference if exactly one clone has this nonempty name.",
			"arguments": {
				"NAME": {
					"type": "STRING",
					"defaultValue": "Hanako"
				},
				"SPRITE": {
					"type": "STRING",
					"menu": "sprites"
				}
			}
		},
		{
			"opcode": "valid",
			"blockType": "BOOLEAN",
			"text": "is [REF] valid?",
			"ja": "[REF] は有効",
			"description": "Checks the reference against the current VM run.",
			"arguments": { "REF": {
				"type": "STRING",
				"defaultValue": ""
			} }
		},
		{
			"opcode": "forEach",
			"blockType": "LOOP",
			"text": "for each clone of [SPRITE]",
			"ja": "[SPRITE] の各クローンについて",
			"description": "Runs the body on the caller, skipping removed clones.",
			"arguments": { "SPRITE": {
				"type": "STRING",
				"menu": "sprites"
			} }
		},
		{
			"opcode": "current",
			"blockType": "REPORTER",
			"text": "current reference",
			"ja": "現在の参照",
			"description": "Returns the innermost loop reference.",
			"arguments": {}
		},
		{
			"opcode": "read",
			"blockType": "REPORTER",
			"text": "[PROPERTY] of [REF]",
			"ja": "[REF] の [PROPERTY]",
			"description": "Reads one property of a live clone.",
			"arguments": {
				"PROPERTY": {
					"type": "STRING",
					"menu": "properties"
				},
				"REF": {
					"type": "STRING",
					"defaultValue": ""
				}
			}
		},
		{
			"opcode": "readVariable",
			"blockType": "REPORTER",
			"text": "variable [VARIABLE] of [REF]",
			"ja": "[REF] の変数 [VARIABLE]",
			"description": "Reads a sprite-local scalar on the selected clone. Objects and arrays are returned as JSON text.",
			"arguments": {
				"VARIABLE": {
					"type": "STRING",
					"menu": "variables"
				},
				"REF": {
					"type": "STRING",
					"defaultValue": ""
				}
			}
		},
		{
			"opcode": "hasVariable",
			"blockType": "BOOLEAN",
			"text": "does [REF] have variable [VARIABLE]?",
			"ja": "[REF] に変数 [VARIABLE] がある",
			"description": "Checks the local variable on the original and this clone without reading its value.",
			"arguments": {
				"VARIABLE": {
					"type": "STRING",
					"menu": "variables"
				},
				"REF": {
					"type": "STRING",
					"defaultValue": ""
				}
			}
		},
		{
			"opcode": "listVariables",
			"blockType": "REPORTER",
			"text": "variable names of [REF]",
			"ja": "[REF] の変数名の一覧",
			"description": "Returns the local variable names of this clone as a JSON array.",
			"arguments": { "REF": {
				"type": "STRING",
				"defaultValue": ""
			} }
		},
		{
			"opcode": "findWhere",
			"blockType": "REPORTER",
			"text": "clones of [SPRITE] matching [PREDICATE]",
			"ja": "[SPRITE] のうち [PREDICATE] を満たす参照一覧",
			"description": "Returns a JSON list of references accepted by the predicate.",
			"arguments": {
				"SPRITE": {
					"type": "STRING",
					"menu": "sprites"
				},
				"PREDICATE": {
					"type": "STRING",
					"defaultValue": "isActive"
				}
			}
		},
		{
			"opcode": "sendTo",
			"blockType": "COMMAND",
			"text": "send [EVENT] with [DATA] to [REF]",
			"ja": "[REF] に [EVENT] を [DATA] とともに送る",
			"description": "Delivers to matching direct hats on this clone only.",
			"arguments": {
				"EVENT": {
					"type": "STRING",
					"menu": "events"
				},
				"DATA": {
					"type": "STRING",
					"defaultValue": ""
				},
				"REF": {
					"type": "STRING",
					"defaultValue": ""
				}
			}
		},
		{
			"opcode": "whenAddressed",
			"blockType": "EVENT",
			"text": "when I receive [EVENT] directly",
			"ja": "自分宛ての [EVENT] が届くたびに",
			"description": "Starts on the addressed clone only.",
			"arguments": { "EVENT": {
				"type": "STRING",
				"menu": "directEvents"
			} }
		},
		{
			"opcode": "eventData",
			"blockType": "REPORTER",
			"text": "direct event data",
			"ja": "自分宛てのイベントの内容",
			"description": "Returns the payload of the current event.",
			"arguments": {}
		},
		{
			"opcode": "whenChanged",
			"blockType": "EVENT",
			"text": "when a clone of [SPRITE] is [KIND]",
			"ja": "[SPRITE] が [KIND] とき",
			"description": "Starts on the stage at the next step.",
			"arguments": {
				"SPRITE": {
					"type": "STRING",
					"menu": "watchSprites"
				},
				"KIND": {
					"type": "STRING",
					"menu": "kinds"
				}
			}
		},
		{
			"opcode": "changeProperty",
			"blockType": "REPORTER",
			"text": "changed actor's [PROPERTY]",
			"ja": "その個体の [PROPERTY]",
			"description": "Reads a snapshot in the current change hat.",
			"arguments": { "PROPERTY": {
				"type": "STRING",
				"menu": "properties"
			} }
		},
		{
			"opcode": "lastError",
			"blockType": "REPORTER",
			"text": "last actor error",
			"ja": "直前のアクター操作のエラー",
			"description": "Returns the error code in this thread without clearing it.",
			"arguments": {}
		}
	],
	menus: {
		"sprites": {
			"acceptReporters": true,
			"items": "spriteItems"
		},
		"watchSprites": {
			"acceptReporters": false,
			"items": "spriteItems"
		},
		"properties": {
			"acceptReporters": true,
			"items": [
				"ref",
				"sprite",
				"name",
				"x",
				"y",
				"direction",
				"size",
				"visible"
			]
		},
		"events": {
			"acceptReporters": true,
			"items": "eventItems"
		},
		"directEvents": {
			"acceptReporters": false,
			"items": "eventItems"
		},
		"variables": {
			"acceptReporters": true,
			"items": "variableItems"
		},
		"kinds": {
			"acceptReporters": false,
			"items": ["added", "removed"]
		}
	}
};
// src/api.ts
var success = (value) => ({
	ok: true,
	value
});
var error = (code) => ({
	ok: false,
	code
});
// src/delivery.ts
var eventsKey = Symbol.for("@kubohiroya/turbowarp-events/events/v1");
var symbolsKey = Symbol.for("@kubohiroya/turbowarp-named-values/symbols/v1");
function symbols(vm) {
	return Reflect.get(vm, symbolsKey);
}
function events(vm) {
	const service = Reflect.get(vm, eventsKey);
	if (service?.version === 1 && service.capabilities().targeted) return service;
}
var Delivery = class {
	constructor(vm, opcode) {
		this.vm = vm;
		this.opcode = opcode;
		this.hats = /* @__PURE__ */ new Map();
		this.running = /* @__PURE__ */ new Map();
		this.changes = /* @__PURE__ */ new WeakMap();
	}
	async launch(target, id, event, actor) {
		const engine = this.vm.getThreadExecutionPort?.();
		if (!engine || !this.vm.threads || !this.vm.targets.includes(target)) throw Error("UNAVAILABLE");
		const thread = engine.startScript(id, target);
		let detach;
		try {
			if (event) detach = event.service.attachContext(thread, event.context);
			if (actor) this.changes.set(thread, actor);
		} catch (cause) {
			this.vm._stopThread?.(thread);
			throw cause;
		}
		const signal = event?.context.signal;
		return new Promise((done) => {
			const finish = (stop = false) => {
				if (!this.running.delete(thread)) return;
				signal?.removeEventListener("abort", abort);
				detach?.();
				this.changes.delete(thread);
				if (stop && !thread.isKilled) this.vm._stopThread?.(thread);
				done();
			};
			const abort = () => finish(true);
			this.running.set(thread, {
				target,
				finish
			});
			signal?.addEventListener("abort", abort, { once: true });
			if (signal?.aborted) abort();
		});
	}
	changed(kind, actor) {
		const stage = this.vm.targets.find((target) => target.isStage);
		if (!stage?.blocks?.getScripts) return;
		for (const id of stage.blocks.getScripts()) {
			const block = stage.blocks.getBlock(id);
			if (block?.opcode === this.opcode("whenChanged") && block.fields?.SPRITE?.value === actor.sprite && block.fields?.KIND?.value === kind) this.launch(stage, id, void 0, actor).catch(() => {});
		}
	}
	step() {
		if (!this.running.size) return;
		const active = new Set(this.vm.threads);
		for (const [thread, run] of this.running) if (thread.isKilled || !active.has(thread)) run.finish();
	}
	index(target, service) {
		const registrations = this.hats.get(target) ?? /* @__PURE__ */ new Map();
		const seen = /* @__PURE__ */ new Set();
		if (service?.attachContext && this.vm.threads && this.vm.getThreadExecutionPort && target.blocks?.getScripts) for (const id of target.blocks.getScripts()) {
			const block = target.blocks.getBlock(id);
			if (block?.opcode !== this.opcode("whenAddressed")) continue;
			const value = block.fields?.EVENT?.value;
			if (typeof value !== "string" || !value) continue;
			const port = service.forTarget(target);
			const current = registrations.get(id);
			seen.add(id);
			if (current?.port === port && current.value === value) continue;
			current?.remove();
			registrations.delete(id);
			const result = port.receive(value, id, (context) => this.launch(target, id, {
				service,
				context
			}), { targeted: true });
			if (result.ok) registrations.set(id, {
				port,
				value,
				remove: result.value
			});
		}
		for (const [id, registration] of registrations) {
			if (seen.has(id)) continue;
			registration.remove();
			registrations.delete(id);
		}
		if (registrations.size) this.hats.set(target, registrations);
		else this.hats.delete(target);
	}
	sync(registry) {
		const provider = symbols(this.vm);
		if (this.menus !== provider) {
			this.menus = provider;
			provider?.registerMenu?.({
				opcode: this.opcode("whenAddressed"),
				field: "EVENT",
				use: "event"
			});
			provider?.registerMenu?.({
				opcode: this.opcode("menu_events"),
				field: "events",
				use: "event"
			});
		}
		const service = events(this.vm);
		const clones = new Set(Array.from(registry.sync(), (entry) => entry.target));
		for (const target of this.hats.keys()) if (!clones.has(target)) this.remove(target);
		if (service || this.hats.size) for (const target of clones) this.index(target, service);
	}
	async send(registry, caller, ref, event, data) {
		const entry = registry.entry(ref);
		if (!entry) return error("STALE_REF");
		try {
			const service = events(this.vm);
			if (!service) return error("UNAVAILABLE");
			this.index(entry.target, service);
			const result = await service.forTarget(caller).deliverTo(entry.target, event, data);
			if (!registry.entry(ref)) return error("STALE_REF");
			return result.ok ? success(result.value.accepted) : result;
		} catch {
			return error("UNAVAILABLE");
		}
	}
	remove(target) {
		const registrations = this.hats.get(target);
		this.hats.delete(target);
		if (registrations) for (const entry of registrations.values()) entry.remove();
		for (const run of this.running.values()) if (run.target === target) run.finish(true);
	}
	reset() {
		for (const target of this.hats.keys()) this.remove(target);
		for (const run of this.running.values()) run.finish(true);
	}
};
// src/registry.ts
var spriteName = (target) => target.getName?.() ?? target.sprite?.name ?? "";
var original = (target) => !target.isStage && target.isOriginal !== false && !!target.sprite;
var localScalar = (variable) => variable.type === "" && !variable.isCloud;
var nameVariable = (target) => Object.values(target.variables ?? {}).find((variable) => localScalar(variable) && variable.name === "actorName");
var actorName = (target) => String(nameVariable(target)?.value ?? "").trim();
var Registry = class {
	constructor(vm) {
		this.vm = vm;
		this.refs = /* @__PURE__ */ new WeakMap();
		this.entries = /* @__PURE__ */ new Map();
		this.sequence = 0;
		this.namespace = Array.from(crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
	}
	remove(target) {
		for (const entry of this.entries.values()) if (entry.target === target || entry.owner === target) this.drop(entry);
	}
	drop(entry) {
		this.entries.delete(entry.ref);
		this.refs.delete(entry.target);
	}
	sync() {
		const live = new Set(this.vm.targets);
		const owners = new Map(this.vm.targets.filter(original).map((target) => [target.sprite, target]));
		for (const entry of this.entries.values()) if (!live.has(entry.target) || entry.target.isOriginal !== false || entry.target.isStage || owners.get(entry.target.sprite) !== entry.owner) this.drop(entry);
		for (const target of live) {
			if (target.isStage || target.isOriginal !== false || this.refs.has(target)) continue;
			const owner = owners.get(target.sprite);
			if (!owner) continue;
			const ref = this.namespace + "-" + ++this.sequence;
			this.refs.set(target, ref);
			this.entries.set(ref, {
				ref,
				target,
				owner
			});
		}
		return this.entries.values();
	}
	entry(ref) {
		const entry = this.entries.get(ref);
		if (!entry) return;
		const { owner, target } = entry;
		if (!this.vm.targets.includes(target) || !this.vm.targets.includes(owner) || target.isOriginal !== false || target.isStage || target.sprite !== owner.sprite || !original(owner)) {
			this.drop(entry);
			return;
		}
		return entry;
	}
	self(target) {
		this.sync();
		return this.refs.get(target) ?? null;
	}
	snapshot({ ref, target, owner }) {
		return Object.freeze({
			ref,
			sprite: spriteName(owner),
			name: actorName(target),
			x: target.x ?? 0,
			y: target.y ?? 0,
			size: target.size ?? 100,
			direction: target.direction ?? 90,
			visible: target.visible ?? true
		});
	}
	list(sprite, name) {
		const owners = this.vm.targets.filter((t) => original(t) && spriteName(t) === sprite);
		if (owners.length !== 1) return error(owners.length ? "AMBIGUOUS" : "NOT_FOUND");
		const refs = Array.from(this.sync()).filter(({ owner, target }) => owner === owners[0] && (name === void 0 || name !== "" && actorName(target) === name)).map((entry) => entry.ref);
		return success(Object.freeze(refs));
	}
	find(sprite, name) {
		const matches = this.list(sprite, name.trim());
		if (!matches.ok) return matches;
		if (matches.value.length !== 1) return error(matches.value.length ? "AMBIGUOUS" : "NOT_FOUND");
		return success(matches.value[0]);
	}
	nameSelf(target, input) {
		if (!this.self(target)) return error("NOT_CLONE");
		const variable = nameVariable(target);
		if (!variable) return error("NO_VARIABLE");
		const name = input.trim();
		if (name && Array.from(this.entries.values()).some((e) => e.target !== target && e.target.sprite === target.sprite && actorName(e.target) === name)) return error("DUPLICATE_NAME");
		variable.value = name;
		return success(void 0);
	}
};
// src/queries.ts
var functionsKey = Symbol.for("@kubohiroya/turbowarp-named-functions/function-calls/v1");
async function callPredicate(vm, functions, predicate, ref, callerId, signal) {
	if (functions.callResult) return functions.callResult(predicate, [ref], callerId, { signal });
	if (!functions.resolve || !functions.call) return error("UNAVAILABLE");
	if (!functions.resolve(predicate, callerId)) return error("NOT_FOUND");
	let active;
	const stop = () => {
		if (active && !active.isKilled) vm._stopThread?.(active);
		active = void 0;
	};
	signal.addEventListener("abort", stop, { once: true });
	try {
		const value = await functions.call(predicate, [ref], callerId, { onThread(thread) {
			active = thread;
			if (signal.aborted) stop();
		} });
		return active?.isKilled ? error("CANCELLED") : success(value);
	} finally {
		signal.removeEventListener("abort", stop);
		active = void 0;
	}
}
function scalar(target, id) {
	const vars = target.variables;
	const local = vars && Object.hasOwn(vars, id) ? vars[id] : void 0;
	return id && local && localScalar(local) && typeof local.name === "string" ? local : void 0;
}
function lookupVariable(registry, ref, variable) {
	const entry = registry.entry(ref);
	if (!entry) return error("STALE_REF");
	if (variable?.ownerId !== entry.owner.id || typeof variable.variableId !== "string" || !variable.variableId) return error("INVALID_VARIABLE");
	return success(scalar(entry.owner, variable.variableId) && scalar(entry.target, variable.variableId));
}
function hasVariable(registry, ref, variable) {
	const found = lookupVariable(registry, ref, variable);
	return found.ok ? success(!!found.value) : found;
}
function readVariable(registry, ref, variable) {
	const found = lookupVariable(registry, ref, variable);
	if (!found.ok) return found;
	if (!found.value) return error("INVALID_VARIABLE");
	try {
		return success(structuredClone(found.value.value));
	} catch {
		return error("INVALID_VALUE");
	}
}
function listVariables(registry, ref) {
	const entry = registry.entry(ref);
	if (!entry) return error("STALE_REF");
	const { owner, target } = entry;
	const variables = Object.keys(owner.variables ?? {}).flatMap((variableId) => {
		const local = scalar(owner, variableId);
		return local && scalar(target, variableId) ? [Object.freeze({
			ownerId: owner.id,
			variableId,
			name: local.name
		})] : [];
	});
	return success(Object.freeze(variables));
}
async function findWhere(vm, registry, caller, signal, sprite, predicate) {
	const owner = vm.targets.find((t) => original(t) && t.id === sprite?.ownerId);
	if (!owner) return error("NOT_FOUND");
	const functions = Reflect.get(vm, functionsKey);
	if (!functions?.callResult && !(functions?.resolve && functions.call)) return error("UNAVAILABLE");
	const candidates = Array.from(registry.sync()).filter((e) => e.owner === owner);
	const matches = [];
	try {
		for (const { ref } of candidates) {
			if (!registry.entry(ref)) continue;
			const result = await callPredicate(vm, functions, predicate, ref, caller.id, signal);
			if (signal.aborted || !vm.targets.includes(caller) || Reflect.get(vm, functionsKey) !== functions) return error("CANCELLED");
			if (!registry.entry(ref)) continue;
			if (!result.ok) return result;
			if (typeof result.value !== "boolean") return error("NOT_BOOLEAN");
			if (result.value) matches.push(ref);
		}
		return success(Object.freeze(matches.filter((ref) => registry.entry(ref))));
	} catch {
		return error(signal.aborted ? "CANCELLED" : "EXECUTION_FAILED");
	}
}
// src/runtime.ts
var ACTORS_PORT = Symbol.for("@kubohiroya/turbowarp-actors/actors/v1");
function installActors(vm, options = {}) {
	const existing = Reflect.get(vm, ACTORS_PORT);
	if (existing?.version === 1) return existing;
	if (existing) throw Error("Incompatible Actors service");
	const delivery = new Delivery(vm, options.projectOpcode ?? ((local) => extensionConfig.id + "_" + local));
	let registry = new Registry(vm);
	let previous = /* @__PURE__ */ new Map();
	let pending = [];
	const ports = /* @__PURE__ */ new Map();
	const listeners = /* @__PURE__ */ new Set();
	let disposed = false;
	function forTarget(target) {
		const existing = ports.get(target);
		if (existing) return existing;
		const lifetime = new AbortController();
		const subscriptions = /* @__PURE__ */ new Set();
		const live = () => !disposed && ports.get(target) === port && vm.targets.includes(target);
		async function run(operation, signal) {
			if (!live()) return error("NO_TARGET");
			const cancellation = signal ? AbortSignal.any([signal, lifetime.signal]) : lifetime.signal;
			if (cancellation.aborted) return error("CANCELLED");
			let abort;
			const stopped = new Promise((resolve) => {
				abort = () => resolve(error("CANCELLED"));
				cancellation.addEventListener("abort", abort, { once: true });
			});
			try {
				return await Promise.race([stopped, operation(cancellation)]);
			} finally {
				cancellation.removeEventListener("abort", abort);
			}
		}
		const port = {
			self: () => live() ? registry.self(target) : null,
			list: (sprite) => live() ? registry.list(sprite) : error("NO_TARGET"),
			find: (sprite, name) => live() ? registry.find(sprite, name) : error("NO_TARGET"),
			nameSelf: (name) => live() ? registry.nameSelf(target, name) : error("NO_TARGET"),
			valid: (ref) => live() && !!registry.entry(ref),
			read(ref) {
				if (!live()) return error("NO_TARGET");
				const entry = registry.entry(ref);
				return entry ? success(registry.snapshot(entry)) : error("STALE_REF");
			},
			readVariable: (ref, variable) => live() ? readVariable(registry, ref, variable) : error("NO_TARGET"),
			hasVariable: (ref, variable) => live() ? hasVariable(registry, ref, variable) : error("NO_TARGET"),
			listVariables: (ref) => live() ? listVariables(registry, ref) : error("NO_TARGET"),
			findWhere: (sprite, predicate, request) => run((signal) => findWhere(vm, registry, target, signal, sprite, predicate), request?.signal),
			sendTo: (ref, event, data) => run(() => delivery.send(registry, target, ref, event, data)),
			onChange(fn) {
				const listener = (kind, actor) => {
					if (live()) fn(kind, actor);
				};
				if (live()) {
					subscriptions.add(listener);
					listeners.add(listener);
				}
				return () => {
					subscriptions.delete(listener);
					listeners.delete(listener);
				};
			},
			dispose() {
				if (ports.get(target) !== port) return;
				ports.delete(target);
				for (const listener of subscriptions) listeners.delete(listener);
				subscriptions.clear();
				lifetime.abort();
			}
		};
		if (!disposed && vm.targets.includes(target)) ports.set(target, port);
		return Object.freeze(port);
	}
	function after() {
		delivery.step();
		for (const [target, port] of ports) if (!vm.targets.includes(target)) port.dispose();
		const next = /* @__PURE__ */ new Map();
		for (const entry of registry.sync()) {
			const snapshot = registry.snapshot(entry);
			next.set(entry.ref, snapshot);
			if (!previous.has(entry.ref)) pending.push(["added", snapshot]);
		}
		for (const [ref, actor] of previous) if (!next.has(ref)) pending.push(["removed", actor]);
		previous = next;
	}
	function before() {
		delivery.sync(registry);
		const generation = registry;
		const batch = pending;
		pending = [];
		for (const [kind, actor] of batch) {
			if (generation !== registry || disposed) break;
			delivery.changed(kind, actor);
			for (const listener of [...listeners]) {
				if (!listeners.has(listener)) continue;
				try {
					listener(kind, actor);
				} catch {}
			}
		}
	}
	function remove(target) {
		if (!target) return;
		registry.remove(target);
		delivery.remove(target);
		ports.get(target)?.dispose();
	}
	function reset() {
		pending = [];
		previous.clear();
		for (const port of [...ports.values()]) port.dispose();
		delivery.reset();
		registry = new Registry(vm);
	}
	const bindings = [
		["BEFORE_EXECUTE", before],
		["AFTER_EXECUTE", after],
		["targetWasRemoved", remove],
		["PROJECT_STOP_ALL", reset],
		["PROJECT_LOADED", reset],
		["PROJECT_START", reset]
	];
	const service = {
		version: 1,
		forTarget,
		reset,
		snapshotFor: (thread) => delivery.changes.get(thread),
		dispose() {
			if (disposed) return;
			disposed = true;
			const off = vm.off ?? vm.removeListener;
			for (const [event, listener] of bindings) off?.call(vm, event, listener);
			reset();
			if (Reflect.get(vm, ACTORS_PORT) === service) Reflect.deleteProperty(vm, ACTORS_PORT);
		}
	};
	Object.defineProperty(vm, ACTORS_PORT, {
		value: Object.freeze(service),
		configurable: true
	});
	for (const [event, listener] of bindings) vm.on?.(event, listener);
	delivery.sync(registry);
	return service;
}
// src/extension.ts
var properties = {
	ref: "参照",
	sprite: "スプライト",
	name: "名前",
	x: "x座標",
	y: "y座標",
	direction: "向き",
	size: "大きさ",
	visible: "表示中"
};
var none = [{
	text: "—",
	value: ""
}];
function asReporter(result) {
	if (!result?.ok) return result;
	const value = result.value;
	if (value == null) return success("");
	if (typeof value === "string" || typeof value === "boolean" || typeof value === "number") return success(value);
	try {
		const text = JSON.stringify(value);
		if (text !== void 0) return success(text);
	} catch {}
	return error("INVALID_VALUE");
}
function property(actor, key) {
	return typeof key === "string" && Object.hasOwn(properties, key) ? success(actor[key]) : error("INVALID_PROPERTY");
}
function ownerOf(vm, variableId) {
	const owners = vm?.targets.filter((t) => original(t) && Object.hasOwn(t.variables ?? {}, variableId));
	return owners?.length === 1 ? owners[0] : void 0;
}
function variableRef(value, vm) {
	try {
		const parsed = typeof value === "string" ? JSON.parse(value) : value;
		if (typeof parsed?.variableId !== "string" || !parsed.variableId) return;
		if (typeof parsed.ownerId === "string") return parsed;
		if (Object.hasOwn(parsed, "ownerId")) return;
		const owner = ownerOf(vm, parsed.variableId);
		if (owner) return {
			ownerId: owner.id,
			variableId: parsed.variableId
		};
	} catch {}
}
var ActorsExtension = class {
	constructor(scratch, api) {
		this.scratch = scratch;
		this.api = api;
		this.errors = /* @__PURE__ */ new WeakMap();
		this.loops = /* @__PURE__ */ new WeakMap();
		const vm = scratch.vm?.runtime;
		this.owned = !api && !!vm && !Reflect.has(vm, ACTORS_PORT);
		if (vm) {
			this.vm = vm;
			if (!api) this.service = installActors(vm, { projectOpcode: (local) => scratch.extensions.projectOpcode?.(local) ?? extensionConfig.id + "_" + local });
		}
	}
	dispose() {
		if (this.owned) this.service?.dispose();
	}
	getInfo() {
		const japanese = this.scratch.translate.language?.split("-")[0] === "ja";
		const choices = (values) => Object.entries(values).map(([value, label]) => ({
			text: japanese ? label : value,
			value
		}));
		return {
			id: extensionConfig.id,
			name: japanese ? "アクター" : this.scratch.translate(block_definitions_default.extensionName),
			docsURI: extensionConfig.docsURI,
			blockIconURI: extensionConfig.blockIconURI,
			blocks: block_definitions_default.blocks.map((block) => ({
				opcode: block.opcode,
				blockType: this.scratch.BlockType[block.blockType] ?? block.blockType.toLowerCase(),
				text: japanese ? block.ja : this.scratch.translate(block.text),
				arguments: Object.fromEntries(Object.entries(block.arguments).map(([key, arg]) => [key, {
					...arg,
					type: this.scratch.ArgumentType.STRING
				}])),
				...block.opcode === "whenChanged" ? { filter: ["stage"] } : block.opcode === "whenAddressed" ? { filter: ["sprite"] } : {},
				...block.blockType === "EVENT" ? {
					isEdgeActivated: false,
					shouldRestartExistingThreads: false
				} : {},
				...block.blockType === "REPORTER" ? { disableMonitor: true } : {}
			})),
			menus: {
				...block_definitions_default.menus,
				properties: {
					...block_definitions_default.menus.properties,
					items: choices(properties)
				},
				kinds: {
					...block_definitions_default.menus.kinds,
					items: choices({
						added: "増えた",
						removed: "消えた"
					})
				}
			}
		};
	}
	spriteItems() {
		const items = this.vm?.targets.filter(original).map(spriteName) ?? [];
		return items.length ? items : none;
	}
	eventItems(targetId) {
		const id = targetId ?? this.vm?.getEditingTarget?.()?.id;
		const items = this.vm && id && symbols(this.vm)?.menuItems?.(id, "event");
		return items?.length ? items : none;
	}
	variableItems(targetId) {
		if (targetId && !this.vm?.targets.some((target) => target.id === targetId)) return none;
		const items = [];
		for (const owner of this.vm?.targets.filter(original) ?? []) for (const variableId of Object.keys(owner.variables ?? {})) {
			const local = scalar(owner, variableId);
			if (local && ownerOf(this.vm, variableId) === owner) items.push({
				text: spriteName(owner) + " / " + local.name,
				value: JSON.stringify({ variableId })
			});
		}
		return items.length ? items : none;
	}
	hasProvider(_args, util) {
		if (util) this.errors.delete(util.thread);
		return !!this.api || !!this.vm && !!this.service && Reflect.get(this.vm, ACTORS_PORT) === this.service;
	}
	port(util) {
		return this.api ?? this.service?.forTarget(util.target);
	}
	result(thread, result, fallback = "") {
		if (result?.ok) {
			this.errors.delete(thread);
			return result.value;
		}
		this.errors.set(thread, result?.code ?? "UNAVAILABLE");
		return fallback;
	}
	lastError(_, { thread }) {
		return this.errors.get(thread) ?? "";
	}
	count(args, util) {
		const refs = this.port(util)?.list(String(args.SPRITE));
		return this.result(util.thread, refs?.ok ? success(refs.value.length) : refs);
	}
	isClone(_, util) {
		const port = this.port(util);
		return this.result(util.thread, port && success(!!port.self())) === true;
	}
	self(_, util) {
		const port = this.port(util);
		return this.result(util.thread, port && success(port.self() ?? ""));
	}
	nameSelf(args, util) {
		this.result(util.thread, this.port(util)?.nameSelf(String(args.NAME)));
	}
	myName(_, util) {
		const port = this.port(util);
		const ref = port?.self();
		const actor = ref ? port?.read(ref) : port && error("NOT_CLONE");
		return this.result(util.thread, actor?.ok ? success(actor.value.name) : actor);
	}
	find(args, util) {
		return this.result(util.thread, this.port(util)?.find(String(args.SPRITE), String(args.NAME)));
	}
	valid(args, util) {
		const port = this.port(util);
		return this.result(util.thread, port && success(port.valid(String(args.REF)))) === true;
	}
	stack(thread) {
		const frames = thread.stackFrames;
		let stack = this.loops.get(thread) ?? [];
		if (!thread.isCompiled && frames?.length) stack = stack.filter((loop) => frames.some((f) => f.executionContext === loop.frame));
		this.loops.set(thread, stack);
		return stack;
	}
	forEach(args, util) {
		const { thread, stackFrame } = util;
		const stack = this.stack(thread);
		const port = this.port(util);
		let loop = stack.find((entry) => entry.frame === stackFrame);
		if (!loop) {
			const result = port?.list(String(args.SPRITE));
			if (!result?.ok) {
				this.result(thread, result);
				return;
			}
			loop = {
				frame: stackFrame,
				refs: result.value,
				index: -1
			};
			stack.push(loop);
		}
		this.errors.delete(thread);
		while (++loop.index < loop.refs.length) {
			if (!port?.valid(loop.refs[loop.index])) continue;
			util.startBranch(1, true);
			return;
		}
		stack.splice(stack.indexOf(loop));
	}
	current(_, { thread }) {
		const loop = this.stack(thread).at(-1);
		return this.result(thread, loop ? success(loop.refs[loop.index]) : error("OUTSIDE_LOOP"));
	}
	read(args, util) {
		const actor = this.port(util)?.read(String(args.REF));
		return this.result(util.thread, actor?.ok ? property(actor.value, args.PROPERTY) : actor);
	}
	readVariable(args, util) {
		const variable = variableRef(args.VARIABLE, this.vm);
		return this.result(util.thread, asReporter(variable ? this.port(util)?.readVariable(String(args.REF), variable) : error("INVALID_VARIABLE")));
	}
	hasVariable(args, util) {
		const variable = variableRef(args.VARIABLE, this.vm);
		const found = variable ? this.port(util)?.hasVariable(String(args.REF), variable) : error("INVALID_VARIABLE");
		return this.result(util.thread, found) === true;
	}
	listVariables(args, util) {
		const variables = this.port(util)?.listVariables(String(args.REF));
		return this.result(util.thread, variables?.ok ? success(JSON.stringify(variables.value.map((item) => item.name))) : variables, "[]");
	}
	async findWhere(args, util) {
		const { thread } = util;
		const vm = this.vm;
		const owner = vm?.targets.find((t) => original(t) && spriteName(t) === String(args.SPRITE));
		if (!vm || !owner) return this.result(thread, error("NOT_FOUND"));
		const controller = new AbortController();
		const off = vm.off ?? vm.removeListener;
		const check = () => {
			if (thread.isKilled || !vm.threads?.includes(thread)) controller.abort();
		};
		if (off && vm.threads?.includes(thread)) vm.on?.("AFTER_EXECUTE", check);
		try {
			const refs = await this.port(util)?.findWhere({ ownerId: owner.id }, String(args.PREDICATE), { signal: controller.signal });
			return this.result(thread, refs?.ok ? success(JSON.stringify(refs.value)) : refs);
		} finally {
			off?.call(vm, "AFTER_EXECUTE", check);
		}
	}
	async sendTo(args, util) {
		const { thread } = util;
		this.result(thread, await this.port(util)?.sendTo(String(args.REF), args.EVENT, args.DATA));
	}
	eventData(_, { thread }) {
		const context = this.vm && events(this.vm)?.contextFor(thread);
		return this.result(thread, asReporter(context?.kind === "targeted" ? success(context.data) : error("OUTSIDE_EVENT")));
	}
	changeProperty(args, { thread }) {
		const actor = this.service?.snapshotFor(thread);
		return this.result(thread, actor ? property(actor, args.PROPERTY) : error("OUTSIDE_CHANGE"));
	}
};
Object.freeze({
	formatVersion: 1,
	id: extensionConfig.id,
	unsandboxed: extensionConfig.unsandboxed ? "required" : "not-needed"
});
/** The host owns the provider and registers the extension explicitly. */
function createExtension(scratch, api) {
	return new ActorsExtension(scratch, api);
}
// src/index.ts
if (extensionConfig.unsandboxed && !Scratch.extensions.unsandboxed) throw new Error(`${extensionConfig.name} must run unsandboxed.`);
Scratch.extensions.register(createExtension(Scratch));

})(Scratch);
