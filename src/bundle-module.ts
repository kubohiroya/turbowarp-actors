import {extensionConfig} from './config.js';
import {ActorsExtension} from './extension.js';
import type {Actors} from './api.js';
import type {ExtensionModuleMetadata, ScratchApi} from './runtime-api.js';

export type * from './api.js';
export type * from './runtime-api.js';
export {ActorsExtension};

export const bundleModuleMetadata: ExtensionModuleMetadata = Object.freeze({
  formatVersion: 1,
  id: extensionConfig.id,
  unsandboxed: extensionConfig.unsandboxed ? 'required' : 'not-needed'
});

/** The host owns the provider and registers the extension explicitly. */
export function createExtension(scratch: ScratchApi, api?: Actors): ActorsExtension {
  return new ActorsExtension(scratch, api);
}
export {installActors, ACTORS_PORT} from './runtime.js';
