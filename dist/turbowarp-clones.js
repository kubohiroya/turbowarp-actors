// Name: TurboWarp Clones
// ID: kubohiroyaactors
// Description: Find live clones, read their local variables and send events to individual clones.
// By: Hiroya Kubo
// License: MPL-2.0
// Unsandboxed: required

(function (Scratch) {
  'use strict';

// node_modules/.pnpm/@kubohiroya+turbowarp-runtime-adapter@0.8.1/node_modules/@kubohiroya/turbowarp-runtime-adapter/dist/extension.js
/** What every extension of the family needs to describe itself to TurboWarp. No DOM and no VM. */
/** What an entry for bundles says about the extension before there is a host. */
var moduleMetadata = ({ id, unsandboxed }) => Object.freeze({
	formatVersion: 1,
	id,
	unsandboxed: unsandboxed ? "required" : "not-needed"
});
/** For a standalone script, before it registers an extension that cannot work in the sandbox. */
function requireUnsandboxed({ extensions }, { name, unsandboxed }) {
	if (unsandboxed && !extensions.unsandboxed) throw new Error(`${name} must run unsandboxed. When TurboWarp asks to load it, choose to run it without the sandbox.`);
}
var isJapanese = ({ translate }) => /^ja(?:-|$)/i.test(translate?.language ?? "");
/** The opcode that a block has in a project, also in a bundle that renames it. */
var projectOpcode = ({ extensions }, id, opcode) => extensions.projectOpcode?.(opcode) ?? `${id}_${opcode}`;
/** `getInfo` without the menus, from `extension-config.json` and `block-definitions.json`. */
function describeExtension(scratch, config, definitions, japaneseName) {
	const japanese = isJapanese(scratch);
	const typeIn = (types, type) => types[type];
	return {
		id: config.id,
		name: japanese ? japaneseName : scratch.translate(definitions.extensionName),
		docsURI: config.docsURI,
		blockIconURI: config.blockIconURI,
		blocks: definitions.blocks.map((block) => ({
			opcode: block.opcode,
			...block.blockType === "EVENT" ? { isEdgeActivated: false } : {},
			...block.blockType === "LOOP" ? { branchCount: 1 } : {},
			blockType: typeIn(scratch.BlockType, block.blockType) ?? block.blockType.toLowerCase(),
			text: japanese ? block.ja : scratch.translate(block.text),
			arguments: Object.fromEntries(Object.entries(block.arguments).map(([name, argument]) => [name, {
				...argument,
				type: typeIn(scratch.ArgumentType, argument.type)
			}]))
		}))
	};
}
/** Listens until the returned function is called. Does nothing without a runtime. */
function listen(runtime, listeners) {
	for (const [event, listener] of Object.entries(listeners)) runtime?.on?.(event, listener);
	return () => {
		const off = runtime?.off ?? runtime?.removeListener;
		for (const [event, listener] of Object.entries(listeners)) off?.call(runtime, event, listener);
	};
}
/** The two outcomes of an operation that does not throw. */
var success = (value) => ({
	ok: true,
	value
});
var failure = (code) => ({
	ok: false,
	code
});
// src/config.ts
var extensionConfig = Object.freeze({
	id: "kubohiroyaactors",
	slug: "turbowarp-clones",
	name: "TurboWarp Clones",
	description: "Find live clones, read their local variables and send events to individual clones.",
	author: "Hiroya Kubo",
	license: "MPL-2.0",
	unsandboxed: true,
	docsURI: "https://github.com/kubohiroya/turbowarp-clones#readme",
	blockIconURI: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA0OCA0OCI+PHJlY3Qgd2lkdGg9IjQ4IiBoZWlnaHQ9IjQ4IiByeD0iMTIiIGZpbGw9IiNCNTQ3MjYiLz48ZyBzdHJva2U9IndoaXRlIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iMyI+PGNpcmNsZSBjeD0iMTciIGN5PSIxNyIgcj0iNiIvPjxwYXRoIGQ9Ik02IDM2di0zYTExIDExIDAgMCAxIDIyIDB2M00yOSAxMWE2IDYgMCAwIDEgMCAxMm00IDNxOCAyIDggMTAiLz48L2c+PC9zdmc+Cg=="
});
// node_modules/.pnpm/@kubohiroya+turbowarp-runtime-adapter@0.8.1/node_modules/@kubohiroya/turbowarp-runtime-adapter/dist/ports.js
/**
* How an extension uses the symbols of Named Values and the functions of Named Functions. Those two decide who may use
* what; nothing here repeats their rules. Ports are looked up at each use, so the order of loading does not matter.
*/
var SYMBOLS_PORT = Symbol.for("@kubohiroya/turbowarp-named-values/symbols/v1");
var FUNCTION_CALLS_PORT = Symbol.for("@kubohiroya/turbowarp-named-functions/function-calls/v1");
/** Undefined without Named Values. */
var symbolsOf = (runtime) => runtime && Reflect.get(runtime, SYMBOLS_PORT);
/** Undefined when Named Functions is missing or too old to report failure and cancellation. */
function functionsOf(runtime) {
	const port = runtime && Reflect.get(runtime, FUNCTION_CALLS_PORT);
	return typeof port?.callResult === "function" ? port : void 0;
}
/** Calls a function as a script of the target would. Never rejects. */
function callFunction(runtime, callee, args, targetId, options) {
	return functionsOf(runtime)?.callResult(callee, args, targetId, options) ?? Promise.resolve(failure("UNAVAILABLE"));
}
/**
* Registers the menus of events once with each Named Values that turns up. Call the returned function whenever the
* blocks may be shown; it gives the port. The editor then offers to make an event from those menus.
*/
function eventMenus(menus, onProvider) {
	let known;
	return (runtime) => {
		const port = symbolsOf(runtime);
		if (port !== known) {
			known = port;
			onProvider?.(port);
			for (const menu of menus) port?.registerMenu?.({
				...menu,
				use: "event"
			});
		}
		return port;
	};
}
var block_definitions_default = {
	extensionName: "Clones",
	blocks: [
		{
			"opcode": "hasProvider",
			"blockType": "BOOLEAN",
			"text": "Clones API connected?",
			"ja": "クローン API に接続している",
			"description": "Checks whether a Clones provider is available.",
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
			"text": "my clone reference",
			"ja": "自分の参照",
			"description": "Returns a reference for a live clone only.",
			"arguments": {}
		},
		{
			"opcode": "registerKey",
			"blockType": "COMMAND",
			"text": "register [KEY] as my clone key",
			"ja": "このクローンのキーを [KEY] として登録する",
			"description": "Registers a unique key for this clone within its sprite.",
			"arguments": { "KEY": {
				"type": "STRING",
				"defaultValue": "Hanako"
			} }
		},
		{
			"opcode": "unregisterKey",
			"blockType": "COMMAND",
			"text": "release my clone key",
			"ja": "自分のキーを解除する",
			"description": "Releases the current key without invalidating this clone’s reference.",
			"arguments": {}
		},
		{
			"opcode": "getByKey",
			"blockType": "REPORTER",
			"text": "clone of [SPRITE] with key [KEY]",
			"ja": "[SPRITE] のキー [KEY] のクローン",
			"description": "Returns the live clone reference registered for this sprite and key.",
			"arguments": {
				"SPRITE": {
					"type": "STRING",
					"menu": "sprites"
				},
				"KEY": {
					"type": "STRING",
					"defaultValue": "Hanako"
				}
			}
		},
		{
			"opcode": "hasKey",
			"blockType": "BOOLEAN",
			"text": "does [SPRITE] have key [KEY]?",
			"ja": "[SPRITE] にキー [KEY] がある",
			"description": "Checks whether a clone of this sprite has registered the key.",
			"arguments": {
				"SPRITE": {
					"type": "STRING",
					"menu": "sprites"
				},
				"KEY": {
					"type": "STRING",
					"defaultValue": "Hanako"
				}
			}
		},
		{
			"opcode": "nameSelf",
			"blockType": "COMMAND",
			"text": "set my clone name to [NAME]",
			"ja": "自分のクローン名を [NAME] にする",
			"description": "Updates the existing local actorName variable. Empty text clears it.",
			"arguments": { "NAME": {
				"type": "STRING",
				"defaultValue": "Hanako"
			} }
		},
		{
			"opcode": "myName",
			"blockType": "REPORTER",
			"text": "my clone name",
			"ja": "自分のクローン名",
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
			"opcode": "sendToKey",
			"blockType": "COMMAND",
			"text": "send [EVENT] with data [DATA] to [SPRITE] with key [KEY]",
			"ja": "[SPRITE] のキー [KEY] に [EVENT] をデータ [DATA] とともに送る",
			"description": "Resolves the key once and sends only to the addressed clone.",
			"arguments": {
				"SPRITE": {
					"type": "STRING",
					"menu": "sprites"
				},
				"KEY": {
					"type": "STRING",
					"defaultValue": "Hanako"
				},
				"EVENT": {
					"type": "STRING",
					"menu": "events"
				},
				"DATA": {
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
			"text": "changed clone's [PROPERTY]",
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
			"text": "last clone error",
			"ja": "直前のクローン操作のエラー",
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
function supportsCloneKeys(service) {
	return typeof service.resolveSprite === "function" && typeof service.spriteNames === "function";
}
// src/delivery.ts
var eventsKey = Symbol.for("@kubohiroya/turbowarp-events/events/v1");
function events(vm) {
	const service = Reflect.get(vm, eventsKey);
	if (service?.version === 1 && service.capabilities?.()?.targeted) return service;
}
var Delivery = class {
	constructor(vm, opcode) {
		this.vm = vm;
		this.opcode = opcode;
		this.hats = /* @__PURE__ */ new Map();
		this.running = /* @__PURE__ */ new Map();
		this.changes = /* @__PURE__ */ new WeakMap();
		this.dirty = true;
		this.indexed = /* @__PURE__ */ new WeakMap();
		this.menus = eventMenus([{
			opcode: opcode("whenAddressed"),
			field: "EVENT"
		}, {
			opcode: opcode("menu_events"),
			field: "events"
		}], (provider) => {
			this.invalidate();
			this.stopWatching?.();
			this.stopWatching = provider?.onChange?.(() => this.invalidate());
		});
	}
	ready() {
		const service = events(this.vm);
		if (typeof service?.attachContext === "function" && typeof service.forTarget === "function" && this.vm.threads && typeof this.vm.getThreadExecutionPort?.()?.startScript === "function") return service;
	}
	available() {
		return !!this.ready();
	}
	async launch(registry, target, id, event, clone) {
		const engine = this.vm.getThreadExecutionPort?.();
		if (!engine || !this.vm.threads || !registry.contains(target)) throw Error("UNAVAILABLE");
		const thread = engine.startScript(id, target);
		let detach;
		try {
			if (event) detach = event.service.attachContext(thread, event.context);
			if (clone) this.changes.set(thread, clone);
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
	changed(registry, kind, clone) {
		const stage = registry.stage;
		if (!stage?.blocks?.getScripts) return;
		for (const id of stage.blocks.getScripts()) {
			const block = stage.blocks.getBlock(id);
			if (block?.opcode === this.opcode("whenChanged") && block.fields?.SPRITE?.value === clone.sprite && block.fields?.KIND?.value === kind) this.launch(registry, stage, id, void 0, clone).catch(() => {});
		}
	}
	step() {
		if (!this.running.size) return;
		const active = new Set(this.vm.threads);
		for (const [thread, run] of this.running) if (thread.isKilled || !active.has(thread)) run.finish();
	}
	index(registry, target, service, force = false) {
		const port = service?.forTarget(target);
		const currentIndex = this.indexed.get(target);
		if (!force && currentIndex && currentIndex.port === port && currentIndex.blocks === target.blocks) return;
		this.indexed.delete(target);
		const registrations = this.hats.get(target) ?? /* @__PURE__ */ new Map();
		const seen = /* @__PURE__ */ new Set();
		if (port && service && target.blocks?.getScripts) for (const id of target.blocks.getScripts()) {
			const block = target.blocks.getBlock(id);
			if (block?.opcode !== this.opcode("whenAddressed")) continue;
			const value = block.fields?.EVENT?.value;
			if (typeof value !== "string" || !value) continue;
			const current = registrations.get(id);
			seen.add(id);
			if (current?.port === port && current.value === value) continue;
			current?.remove();
			registrations.delete(id);
			const result = port.receive(value, id, (context) => this.launch(registry, target, id, {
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
		if (port) this.indexed.set(target, {
			port,
			blocks: target.blocks
		});
		if (registrations.size) this.hats.set(target, registrations);
		else this.hats.delete(target);
	}
	invalidate() {
		this.dirty = true;
		this.indexed = /* @__PURE__ */ new WeakMap();
	}
	sync(registry) {
		this.menus(this.vm);
		const service = this.ready();
		const entries = registry.sync();
		if (this.provider !== service || this.dirty || !service && this.hats.size) {
			this.provider = service;
			this.dirty = false;
			if (service || this.hats.size) for (const { target } of entries) this.index(registry, target, service, true);
		} else if (service) {
			if (this.epoch !== service.registrationEpoch) for (const target of this.hats.keys()) this.index(registry, target, service);
			for (const target of registry.unindexed) this.index(registry, target, service);
		}
		this.epoch = service?.registrationEpoch;
		registry.unindexed.clear();
	}
	async send(registry, caller, ref, event, data) {
		const entry = registry.entry(ref);
		if (!entry) return failure("STALE_REF");
		try {
			const service = this.ready();
			if (service !== this.provider) registry.unindexed.add(entry.target);
			this.index(registry, entry.target, service);
			if (!service) return failure("UNAVAILABLE");
			const result = await service.forTarget(caller).deliverTo(entry.target, event, data);
			if (!registry.entry(ref)) return failure("STALE_REF");
			return result.ok ? success(result.value.accepted) : result;
		} catch {
			return failure("UNAVAILABLE");
		}
	}
	remove(target) {
		this.indexed.delete(target);
		const registrations = this.hats.get(target);
		this.hats.delete(target);
		if (registrations) for (const entry of registrations.values()) entry.remove();
		for (const run of this.running.values()) if (run.target === target) run.finish(true);
	}
	dispose() {
		this.stopWatching?.();
		this.stopWatching = void 0;
	}
	reset() {
		this.invalidate();
		this.provider = void 0;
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
	constructor(vm, incremental, onRemove) {
		this.vm = vm;
		this.incremental = incremental;
		this.onRemove = onRemove;
		this.live = /* @__PURE__ */ new Set();
		this.slots = /* @__PURE__ */ new WeakMap();
		this.removalPending = false;
		this.removed = /* @__PURE__ */ new WeakSet();
		this.entries = /* @__PURE__ */ new Map();
		this.byTarget = /* @__PURE__ */ new WeakMap();
		this.bySprite = /* @__PURE__ */ new Map();
		this.owners = /* @__PURE__ */ new Map();
		this.names = /* @__PURE__ */ new Map();
		this.added = /* @__PURE__ */ new Set();
		this.deleted = [];
		this.unindexed = /* @__PURE__ */ new Set();
		this.closed = false;
		this.sequence = 0;
		this.namespace = Array.from(crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
	}
	clear() {
		this.closed = true;
		this.live.clear();
		this.entries.clear();
		this.owners.clear();
		this.names.clear();
		this.bySprite.clear();
		this.added.clear();
		this.unindexed.clear();
		this.deleted.length = 0;
		this.stage = void 0;
	}
	indexName(group) {
		group.name = spriteName(group.owner);
		const matches = this.names.get(group.name) ?? /* @__PURE__ */ new Set();
		matches.add(group);
		this.names.set(group.name, matches);
	}
	refreshNames() {
		this.names.clear();
		for (const group of this.owners.values()) this.indexName(group);
	}
	add(target) {
		if (this.live.has(target) || this.removed.has(target)) return;
		this.live.add(target);
		if (target.isStage) this.stage = target;
		else if (original(target)) {
			const group = {
				owner: target,
				entries: /* @__PURE__ */ new Set(),
				keys: /* @__PURE__ */ new Map(),
				name: ""
			};
			this.bySprite.set(target.sprite, group);
			this.owners.set(target.id, group);
			this.indexName(group);
		} else if (target.isOriginal === false) {
			const group = this.bySprite.get(target.sprite);
			if (!group) return;
			const ref = this.namespace + "-" + ++this.sequence;
			const entry = {
				target,
				owner: group.owner,
				ref
			};
			this.entries.set(ref, entry);
			this.byTarget.set(target, entry);
			group.entries.add(entry);
			this.added.add(entry);
			this.unindexed.add(target);
		}
	}
	remove(target) {
		this.removed.add(target);
		this.removalPending = true;
		if (!this.live.delete(target)) return;
		this.slots.delete(target);
		if (target === this.stage) this.stage = void 0;
		const group = this.bySprite.get(target.sprite);
		if (group?.owner === target) {
			for (const entry of group.entries) this.drop(entry, group);
			this.bySprite.delete(target.sprite);
			this.owners.delete(target.id);
			const named = this.names.get(group.name);
			named?.delete(group);
			if (!named?.size) this.names.delete(group.name);
		}
		const entry = this.byTarget.get(target);
		if (entry && group) this.drop(entry, group);
		else this.onRemove(target);
	}
	drop(entry, group) {
		if (!this.added.delete(entry)) this.deleted.push(this.snapshot(entry));
		this.unindexed.delete(entry.target);
		group.entries.delete(entry);
		if (entry.key !== void 0) group.keys.delete(entry.key);
		this.entries.delete(entry.ref);
		this.byTarget.delete(entry.target);
		this.onRemove(entry.target);
	}
	sync(reordered = false) {
		if (this.closed) return this.entries.values();
		const targets = this.vm.targets;
		let start = this.live.size;
		if (reordered || !this.incremental || targets.length < start || this.indexedTargets !== targets && start && (!this.removalPending || targets.length !== start)) {
			const current = new Set(targets);
			for (const target of this.live) if (!current.has(target)) {
				this.incremental = false;
				this.remove(target);
			}
			start = 0;
		}
		this.indexedTargets = targets;
		this.removalPending = false;
		if (start < targets.length) {
			const clones = [];
			for (let i = start; i < targets.length; i++) {
				const target = targets[i];
				this.slots.set(target, i);
				if (target.isOriginal === false && !target.isStage) clones.push(target);
				else this.add(target);
			}
			for (const target of clones) this.add(target);
		}
		return this.entries.values();
	}
	collectChanges(pending) {
		this.sync();
		for (const entry of this.added) pending.push(["added", this.snapshot(entry)]);
		this.added.clear();
		for (const clone of this.deleted) pending.push(["removed", clone]);
		this.deleted.length = 0;
	}
	contains(target) {
		this.sync();
		const slot = this.slots.get(target);
		if (slot !== void 0 && this.vm.targets[slot] !== target) this.sync(true);
		return this.live.has(target);
	}
	entry(ref) {
		this.sync();
		const entry = this.entries.get(ref);
		return entry && this.contains(entry.target) && this.contains(entry.owner) ? entry : void 0;
	}
	self(target) {
		this.sync();
		return this.byTarget.get(target)?.ref ?? null;
	}
	get keysAvailable() {
		return this.incremental && !this.closed;
	}
	registerKey(target, input) {
		if (!this.incremental) return failure("UNAVAILABLE");
		const entry = this.byTarget.get(target);
		if (!entry) return failure("NOT_CLONE");
		const key = typeof input === "string" && input.trim();
		if (!key) return failure("INVALID_KEY");
		if (key === entry.key) return success(void 0);
		const keys = this.bySprite.get(target.sprite).keys;
		if (keys.has(key)) return failure("DUPLICATE_KEY");
		if (entry.key !== void 0) keys.delete(entry.key);
		entry.key = key;
		keys.set(key, entry.ref);
		return success(void 0);
	}
	unregisterKey(target) {
		if (!this.incremental) return failure("UNAVAILABLE");
		const entry = this.byTarget.get(target);
		if (!entry) return failure("NOT_CLONE");
		if (entry.key !== void 0) {
			this.bySprite.get(target.sprite).keys.delete(entry.key);
			delete entry.key;
		}
		return success(void 0);
	}
	getByKey(sprite, input) {
		if (!this.incremental) return failure("UNAVAILABLE");
		const key = typeof input === "string" && input.trim();
		if (!key) return failure("INVALID_KEY");
		const ref = this.owners.get(sprite?.ownerId)?.keys.get(key);
		return ref && this.entry(ref) ? success(ref) : failure("NOT_FOUND");
	}
	hasKey(sprite, key) {
		const result = this.getByKey(sprite, key);
		return result.ok || result.code === "NOT_FOUND" ? success(result.ok) : result;
	}
	spriteNames() {
		this.sync();
		return [...this.names.keys()];
	}
	groupNamed(name) {
		this.sync();
		const groups = this.names.get(name);
		if (!groups || groups.size !== 1) return failure(groups ? "AMBIGUOUS" : "NOT_FOUND");
		return success(groups.values().next().value);
	}
	resolveSprite(name) {
		const group = this.groupNamed(name);
		return group.ok ? success({ ownerId: group.value.owner.id }) : group;
	}
	candidates(sprite) {
		this.sync();
		const group = this.owners.get(sprite?.ownerId);
		return group && Array.from(group.entries);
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
		const group = this.groupNamed(sprite);
		if (!group.ok) return group;
		const refs = Array.from(group.value.entries).filter(({ target }) => name === void 0 || name !== "" && actorName(target) === name).map((entry) => entry.ref);
		return success(Object.freeze(refs));
	}
	find(sprite, name) {
		const matches = this.list(sprite, name.trim());
		if (!matches.ok) return matches;
		if (matches.value.length !== 1) return failure(matches.value.length ? "AMBIGUOUS" : "NOT_FOUND");
		return success(matches.value[0]);
	}
	nameSelf(target, input) {
		if (!this.self(target)) return failure("NOT_CLONE");
		const variable = nameVariable(target);
		if (!variable) return failure("NO_VARIABLE");
		const name = input.trim();
		if (name && Array.from(this.bySprite.get(target.sprite).entries).some((e) => e.target !== target && actorName(e.target) === name)) return failure("DUPLICATE_NAME");
		variable.value = name;
		return success(void 0);
	}
};
// src/queries.ts
function scalar(target, id) {
	const vars = target.variables;
	const local = vars && Object.hasOwn(vars, id) ? vars[id] : void 0;
	return id && local && localScalar(local) && typeof local.name === "string" ? local : void 0;
}
function lookupVariable(registry, ref, variable) {
	const entry = registry.entry(ref);
	if (!entry) return failure("STALE_REF");
	if (variable?.ownerId !== entry.owner.id || typeof variable.variableId !== "string" || !variable.variableId) return failure("INVALID_VARIABLE");
	return success(scalar(entry.owner, variable.variableId) && scalar(entry.target, variable.variableId));
}
function hasVariable(registry, ref, variable) {
	const found = lookupVariable(registry, ref, variable);
	return found.ok ? success(!!found.value) : found;
}
function readVariable(registry, ref, variable) {
	const found = lookupVariable(registry, ref, variable);
	if (!found.ok) return found;
	if (!found.value) return failure("INVALID_VARIABLE");
	try {
		return success(structuredClone(found.value.value));
	} catch {
		return failure("INVALID_VALUE");
	}
}
function listVariables(registry, ref) {
	const entry = registry.entry(ref);
	if (!entry) return failure("STALE_REF");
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
	const candidates = registry.candidates(sprite);
	if (!candidates) return failure("NOT_FOUND");
	const matches = [];
	try {
		for (const { ref } of candidates) {
			if (!registry.entry(ref)) continue;
			const result = await callFunction(vm, predicate, [ref], caller.id, { signal });
			if (signal.aborted || !registry.contains(caller)) return failure("CANCELLED");
			if (!registry.entry(ref)) continue;
			if (!result.ok) return result;
			if (typeof result.value !== "boolean") return failure("NOT_BOOLEAN");
			if (result.value) matches.push(ref);
		}
		return success(Object.freeze(matches.filter((ref) => registry.entry(ref))));
	} catch {
		return failure(signal.aborted ? "CANCELLED" : "EXECUTION_FAILED");
	}
}
// src/runtime.ts
var CLONES_PORT = Symbol.for("@kubohiroya/turbowarp-actors/actors/v1");
function installClones(vm, options = {}) {
	const existing = Reflect.get(vm, CLONES_PORT);
	if (existing?.version === 1) return existing;
	if (existing) throw Error("Incompatible Clones service");
	const delivery = new Delivery(vm, options.projectOpcode ?? ((local) => extensionConfig.id + "_" + local));
	const incremental = !!(vm.on && (vm.off || vm.removeListener)) && options.targetNotifications !== false;
	let registry = new Registry(vm, incremental, remove);
	let pending = [];
	const ports = /* @__PURE__ */ new Map();
	const listeners = /* @__PURE__ */ new Set();
	let disposed = false;
	function forTarget(target) {
		const existing = ports.get(target);
		if (existing) return existing;
		const lifetime = new AbortController();
		const subscriptions = /* @__PURE__ */ new Set();
		const live = () => !disposed && ports.get(target) === port && registry.contains(target);
		async function run(operation, signal) {
			if (!live()) return failure("NO_TARGET");
			const cancellation = signal ? AbortSignal.any([signal, lifetime.signal]) : lifetime.signal;
			if (cancellation.aborted) return failure("CANCELLED");
			let abort;
			const stopped = new Promise((resolve) => {
				abort = () => resolve(failure("CANCELLED"));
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
			resolveSprite: (name) => live() ? registry.resolveSprite(name) : failure("NO_TARGET"),
			async sendToKey(sprite, key, event, data) {
				const ref = port.getByKey(sprite, key);
				return ref.ok ? port.sendTo(ref.value, event, data) : ref;
			},
			registerKey: (key) => live() ? registry.registerKey(target, key) : failure("NO_TARGET"),
			unregisterKey: () => live() ? registry.unregisterKey(target) : failure("NO_TARGET"),
			getByKey: (sprite, key) => live() ? registry.getByKey(sprite, key) : failure("NO_TARGET"),
			hasKey: (sprite, key) => live() ? registry.hasKey(sprite, key) : failure("NO_TARGET"),
			list: (sprite) => live() ? registry.list(sprite) : failure("NO_TARGET"),
			find: (sprite, name) => live() ? registry.find(sprite, name) : failure("NO_TARGET"),
			nameSelf: (name) => live() ? registry.nameSelf(target, name) : failure("NO_TARGET"),
			valid: (ref) => live() && !!registry.entry(ref),
			read(ref) {
				if (!live()) return failure("NO_TARGET");
				const entry = registry.entry(ref);
				return entry ? success(registry.snapshot(entry)) : failure("STALE_REF");
			},
			readVariable: (ref, variable) => live() ? readVariable(registry, ref, variable) : failure("NO_TARGET"),
			hasVariable: (ref, variable) => live() ? hasVariable(registry, ref, variable) : failure("NO_TARGET"),
			listVariables: (ref) => live() ? listVariables(registry, ref) : failure("NO_TARGET"),
			findWhere: (sprite, predicate, request) => run((signal) => findWhere(vm, registry, target, signal, sprite, predicate), request?.signal),
			sendTo: (ref, event, data) => run(() => delivery.send(registry, target, ref, event, data)),
			onChange(fn) {
				const listener = (kind, clone) => {
					if (live()) fn(kind, clone);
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
		if (!disposed && registry.contains(target)) ports.set(target, port);
		return Object.freeze(port);
	}
	function after() {
		delivery.step();
		registry.collectChanges(pending);
	}
	function before() {
		delivery.sync(registry);
		const generation = registry;
		const batch = pending;
		pending = [];
		for (const [kind, clone] of batch) {
			if (generation !== registry || disposed) break;
			delivery.changed(registry, kind, clone);
			for (const listener of [...listeners]) {
				if (!listeners.has(listener)) continue;
				try {
					listener(kind, clone);
				} catch {}
			}
		}
	}
	function remove(target) {
		delivery.remove(target);
		ports.get(target)?.dispose();
	}
	function reset() {
		pending = [];
		registry.clear();
		for (const port of [...ports.values()]) port.dispose();
		delivery.reset();
		registry = new Registry(vm, incremental, remove);
	}
	let stop = () => void 0;
	const service = {
		version: 1,
		forTarget,
		reset,
		capabilities: () => ({
			keys: !disposed && registry.keysAvailable,
			targeted: !disposed && delivery.available()
		}),
		spriteNames: () => disposed ? [] : registry.spriteNames(),
		resolveSprite: (name) => disposed ? failure("UNAVAILABLE") : registry.resolveSprite(name),
		snapshotFor: (thread) => delivery.changes.get(thread),
		dispose() {
			if (disposed) return;
			disposed = true;
			stop();
			reset();
			delivery.dispose();
			if (Reflect.get(vm, CLONES_PORT) === service) Reflect.deleteProperty(vm, CLONES_PORT);
		}
	};
	Object.defineProperty(vm, CLONES_PORT, {
		value: Object.freeze(service),
		configurable: true
	});
	stop = listen(vm, {
		BEFORE_EXECUTE: before,
		AFTER_EXECUTE: after,
		targetWasRemoved: (target) => {
			if (target) registry.remove(target);
		},
		PROJECT_CHANGED: () => {
			registry.refreshNames();
			delivery.invalidate();
		},
		PROJECT_STOP_ALL: reset,
		PROJECT_LOADED: reset,
		PROJECT_START: reset
	});
	delivery.sync(registry);
	return service;
}
// src/variable-menus.ts
var variableValue = (variableId) => JSON.stringify({ variableId });
/** Older works also saved the runtime ID of the original. */
function readVariableValue(value) {
	try {
		const parsed = typeof value === "string" ? JSON.parse(value) : value;
		if (typeof parsed?.variableId !== "string" || !parsed.variableId) return;
		if (Object.hasOwn(parsed, "ownerId") && typeof parsed.ownerId !== "string") return;
		return parsed;
	} catch {}
}
var scalars = (owner) => Object.keys(owner.variables ?? {}).flatMap((id) => {
	const local = scalar(owner, id);
	return local ? [{
		id,
		name: local.name
	}] : [];
});
/** Lists the variables of all sprites, and keeps the choices in blocks right while sprites are edited. */
var VariableMenus = class {
	constructor(editor, opcode, missing) {
		this.editor = editor;
		this.opcode = opcode;
		this.missing = missing;
		this.known = /* @__PURE__ */ new WeakSet();
		this.names = "";
		this.listener = () => this.follow();
		this.vm = editor.runtime;
		editor.on?.("targetsUpdate", this.listener);
		this.follow();
	}
	dispose() {
		(this.editor.off ?? this.editor.removeListener)?.call(this.editor, "targetsUpdate", this.listener);
	}
	/** The VM shows the blocks of another sprite before it tells the runtime, so its own answer comes first. */
	edited(targetId) {
		return this.editor.editingTarget ?? this.vm.targets.find((target) => target.id === targetId) ?? this.vm.getEditingTarget?.();
	}
	items(targetId) {
		const owners = /* @__PURE__ */ new Map();
		for (const owner of this.vm.targets.filter(original)) for (const { id, name } of scalars(owner)) {
			const found = owners.get(id) ?? [];
			found.push({
				sprite: spriteName(owner),
				name
			});
			owners.set(id, found);
		}
		const items = Array.from(owners, ([id, found]) => ({
			value: variableValue(id),
			text: this.label(found)
		}));
		const values = new Set(items.map((item) => item.value));
		for (const { value } of this.fields(this.edited(targetId))) {
			const choice = readVariableValue(value);
			if (!choice || values.has(String(value))) continue;
			values.add(String(value));
			const owner = choice.ownerId === void 0 ? void 0 : this.vm.targets.find((target) => original(target) && target.id === choice.ownerId);
			const local = owner && scalar(owner, choice.variableId);
			items.push({
				value: String(value),
				text: owner && local ? spriteName(owner) + " / " + local.name : this.missing()
			});
		}
		return items;
	}
	label(found) {
		const sprites = found.map(({ sprite }) => sprite).join(", ");
		return found.every(({ name }) => name === found[0].name) ? sprites + " / " + found[0].name : found.map(({ sprite, name }) => sprite + " / " + name).join(", ");
	}
	fields(target) {
		return Object.values(target?.blocks?._blocks ?? {}).flatMap((block) => {
			const field = block?.opcode === this.opcode ? block.fields?.variables : void 0;
			return field ? [field] : [];
		});
	}
	follow() {
		const originals = this.vm.targets.filter(original);
		const stage = this.vm.targets.find((target) => target.isStage);
		const names = JSON.stringify(originals.map((target) => [target.id, spriteName(target)]));
		const editing = this.edited();
		if (names === this.names && editing?.id === this.shown?.targetId) return;
		this.names = names;
		const opened = !stage || !this.known.has(stage);
		if (!opened) {
			const before = originals.filter((target) => this.known.has(target.sprite));
			for (const target of originals) if (!this.known.has(target.sprite)) this.useOwn(target, before);
		}
		if (stage) this.known.add(stage);
		for (const target of originals) this.known.add(target.sprite);
		const used = new Set(this.fields(editing).map((field) => String(field.value)));
		const labels = used.size ? JSON.stringify(this.items(editing.id).filter((item) => used.has(item.value))) : "";
		const last = this.shown;
		this.shown = editing && {
			targetId: editing.id,
			labels
		};
		if (!opened && last && last.targetId === editing?.id && last.labels !== labels) this.editor.refreshWorkspace?.();
	}
	/** The VM gives the variables of a duplicated sprite new IDs, but corrects only the blocks of Scratch. */
	useOwn(copy, others) {
		const fields = this.fields(copy);
		if (!fields.length) return;
		const base = (target) => spriteName(target).replace(/\d+$/, "");
		const signature = (target) => JSON.stringify([
			base(target),
			Object.values(target.variables ?? {}).map(({ name, type }) => [name, type]).sort(),
			this.fields(target).map((field) => String(field.value)).sort()
		]);
		const same = signature(copy);
		const sources = others.filter((target) => base(target) === base(copy) && signature(target) === same);
		const own = new Map(scalars(copy).map(({ id, name }) => [name, id]));
		let changed = false;
		for (const field of fields) {
			const choice = readVariableValue(field.value);
			if (!choice || scalar(copy, choice.variableId)) continue;
			const source = sources.find((target) => scalar(target, choice.variableId) && (choice.ownerId === void 0 || choice.ownerId === target.id));
			const id = source && own.get(scalar(source, choice.variableId).name);
			if (!id) continue;
			field.value = variableValue(id);
			changed = true;
		}
		if (changed) copy.blocks?.resetCache?.();
	}
};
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
	return failure("INVALID_VALUE");
}
function property(clone, key) {
	return typeof key === "string" && Object.hasOwn(properties, key) ? success(clone[key]) : failure("INVALID_PROPERTY");
}
var ClonesExtension = class {
	constructor(scratch, api) {
		this.scratch = scratch;
		this.api = api;
		this.errors = /* @__PURE__ */ new WeakMap();
		this.loops = /* @__PURE__ */ new WeakMap();
		const vm = scratch.vm?.runtime;
		this.owned = !api && !!vm && !Reflect.has(vm, CLONES_PORT);
		if (vm) {
			this.vm = vm;
			this.variables = new VariableMenus(scratch.vm, projectOpcode(scratch, extensionConfig.id, "menu_variables"), () => this.japanese ? "（削除された変数）" : "(deleted variable)");
			if (!api) this.service = installClones(vm, { projectOpcode: (local) => projectOpcode(scratch, extensionConfig.id, local) });
		}
	}
	get japanese() {
		return isJapanese(this.scratch);
	}
	dispose() {
		this.variables?.dispose();
		if (this.owned) this.service?.dispose();
	}
	getInfo() {
		const { japanese } = this;
		const choices = (values) => Object.entries(values).map(([value, label]) => ({
			text: japanese ? label : value,
			value
		}));
		const described = describeExtension(this.scratch, extensionConfig, block_definitions_default, "クローン");
		return {
			...described,
			blocks: described.blocks.map((block) => ({
				...block,
				...japanese && block.arguments.KEY ? { arguments: {
					...block.arguments,
					KEY: {
						...block.arguments.KEY,
						defaultValue: "花子"
					}
				} } : {},
				...block.opcode === "whenChanged" ? { filter: ["stage"] } : [
					"whenAddressed",
					"registerKey",
					"unregisterKey"
				].includes(block.opcode) ? { filter: ["sprite"] } : {},
				...block.isEdgeActivated === false ? { shouldRestartExistingThreads: false } : {},
				...block.blockType === this.scratch.BlockType.REPORTER ? { disableMonitor: true } : {}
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
		const items = this.service?.spriteNames?.() ?? this.vm?.targets.filter(original).map(spriteName) ?? [];
		return items.length ? items : none;
	}
	eventItems(targetId) {
		const id = targetId ?? this.vm?.getEditingTarget?.()?.id;
		const items = this.vm && id && symbolsOf(this.vm)?.menuItems?.(id, "event");
		return items?.length ? items : none;
	}
	variableItems(targetId) {
		const items = this.variables?.items(targetId) ?? [];
		return items.length ? items : none;
	}
	hasProvider(_args, util) {
		if (util) this.errors.delete(util.thread);
		return !!this.api || !!this.vm && !!this.service && Reflect.get(this.vm, CLONES_PORT) === this.service;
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
	registerKey(args, util) {
		this.result(util.thread, this.port(util)?.registerKey?.(String(args.KEY ?? "")));
	}
	unregisterKey(_, util) {
		this.result(util.thread, this.port(util)?.unregisterKey?.());
	}
	keySprite(args) {
		const name = String(args.SPRITE);
		if (this.service && supportsCloneKeys(this.service)) return this.service.resolveSprite(name);
		return this.api?.resolveSprite?.(name);
	}
	getByKey(args, util) {
		const sprite = this.keySprite(args);
		return this.result(util.thread, sprite?.ok ? this.port(util)?.getByKey?.(sprite.value, String(args.KEY ?? "")) : sprite);
	}
	hasKey(args, util) {
		const sprite = this.keySprite(args);
		return this.result(util.thread, sprite?.ok ? this.port(util)?.hasKey?.(sprite.value, String(args.KEY ?? "")) : sprite) === true;
	}
	async sendToKey(args, util) {
		const { thread } = util;
		const sprite = this.keySprite(args);
		this.result(thread, sprite?.ok ? await this.port(util)?.sendToKey?.(sprite.value, String(args.KEY ?? ""), args.EVENT, args.DATA) : sprite);
	}
	nameSelf(args, util) {
		this.result(util.thread, this.port(util)?.nameSelf(String(args.NAME)));
	}
	myName(_, util) {
		const port = this.port(util);
		const ref = port?.self();
		const clone = ref ? port?.read(ref) : port && failure("NOT_CLONE");
		return this.result(util.thread, clone?.ok ? success(clone.value.name) : clone);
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
		return this.result(thread, loop ? success(loop.refs[loop.index]) : failure("OUTSIDE_LOOP"));
	}
	read(args, util) {
		const clone = this.port(util)?.read(String(args.REF));
		return this.result(util.thread, clone?.ok ? property(clone.value, args.PROPERTY) : clone);
	}
	/** Sprites from the same file share variable IDs, so the clone decides whose variable a choice is. */
	variable(args, util) {
		const choice = readVariableValue(args.VARIABLE);
		if (!choice) return failure("INVALID_VARIABLE");
		const { ownerId, variableId } = choice;
		if (ownerId !== void 0) return success({
			ownerId,
			variableId
		});
		const own = this.port(util)?.listVariables(String(args.REF));
		if (!own?.ok) return own;
		const found = own.value.find((item) => item.variableId === variableId) ?? this.vm?.targets.filter((t) => original(t) && scalar(t, variableId)).map((t) => ({ ownerId: t.id }))[0];
		return found ? success({
			ownerId: found.ownerId,
			variableId
		}) : failure("INVALID_VARIABLE");
	}
	readVariable(args, util) {
		const variable = this.variable(args, util);
		return this.result(util.thread, asReporter(variable?.ok ? this.port(util)?.readVariable(String(args.REF), variable.value) : variable));
	}
	hasVariable(args, util) {
		const variable = this.variable(args, util);
		return this.result(util.thread, variable?.ok ? this.port(util)?.hasVariable(String(args.REF), variable.value) : variable) === true;
	}
	listVariables(args, util) {
		const variables = this.port(util)?.listVariables(String(args.REF));
		return this.result(util.thread, variables?.ok ? success(JSON.stringify(variables.value.map((item) => item.name))) : variables, "[]");
	}
	async findWhere(args, util) {
		const { thread } = util;
		const vm = this.vm;
		const sprite = String(args.SPRITE);
		const resolved = this.service?.resolveSprite?.(sprite);
		if (resolved && !resolved.ok) return this.result(thread, resolved);
		const owner = resolved?.value ?? vm?.targets.find((t) => original(t) && spriteName(t) === sprite);
		if (!vm || !owner) return this.result(thread, failure("NOT_FOUND"));
		const controller = new AbortController();
		const off = vm.off ?? vm.removeListener;
		const check = () => {
			if (thread.isKilled || !vm.threads?.includes(thread)) controller.abort();
		};
		if (off && vm.threads?.includes(thread)) vm.on?.("AFTER_EXECUTE", check);
		try {
			const refs = await this.port(util)?.findWhere("ownerId" in owner ? owner : { ownerId: owner.id }, String(args.PREDICATE), { signal: controller.signal });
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
		return this.result(thread, asReporter(context?.kind === "targeted" ? success(context.data) : failure("OUTSIDE_EVENT")));
	}
	changeProperty(args, { thread }) {
		const clone = this.service?.snapshotFor(thread);
		return this.result(thread, clone ? property(clone, args.PROPERTY) : failure("OUTSIDE_CHANGE"));
	}
};
moduleMetadata(extensionConfig);
/** The host owns the provider and registers the extension explicitly. */
function createExtension(scratch, api) {
	return new ClonesExtension(scratch, api);
}
// src/index.ts
requireUnsandboxed(Scratch, extensionConfig);
Scratch.extensions.register(createExtension(Scratch));

})(Scratch);
