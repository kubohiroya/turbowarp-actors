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
	unsandboxed: false,
	docsURI: "https://github.com/kubohiroya/turbowarp-actors#readme",
	blockIconURI: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA0OCA0OCI+PHJlY3Qgd2lkdGg9IjQ4IiBoZWlnaHQ9IjQ4IiByeD0iMTIiIGZpbGw9IiNCNTQ3MjYiLz48ZyBzdHJva2U9IndoaXRlIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIHN0cm9rZS13aWR0aD0iMyI+PGNpcmNsZSBjeD0iMTciIGN5PSIxNyIgcj0iNiIvPjxwYXRoIGQ9Ik02IDM2di0zYTExIDExIDAgMCAxIDIyIDB2M00yOSAxMWE2IDYgMCAwIDEgMCAxMm00IDNxOCAyIDggMTAiLz48L2c+PC9zdmc+Cg=="
});
var block_definitions_default = {
	extensionName: "Actors",
	blocks: [{
		"opcode": "hasProvider",
		"blockType": "BOOLEAN",
		"text": "Actors API connected?",
		"description": "Checks whether the host supplied an API provider to this instance.",
		"arguments": {}
	}]
};
// src/extension.ts
var ActorsExtension = class {
	constructor(scratch, api) {
		this.scratch = scratch;
		this.api = api;
	}
	getInfo() {
		const japanese = this.scratch.translate.language?.split("-")[0] === "ja";
		return {
			id: extensionConfig.id,
			name: japanese ? "アクター" : this.scratch.translate(block_definitions_default.extensionName),
			docsURI: extensionConfig.docsURI,
			blockIconURI: extensionConfig.blockIconURI,
			blocks: block_definitions_default.blocks.map((block) => ({
				opcode: block.opcode,
				blockType: this.scratch.BlockType.BOOLEAN,
				text: japanese ? "アクター API に接続している" : this.scratch.translate(block.text),
				arguments: block.arguments
			}))
		};
	}
	hasProvider() {
		return this.api != null;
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
