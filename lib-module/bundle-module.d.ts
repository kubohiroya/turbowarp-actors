import { ActorsExtension } from './extension.js';
import type { Actors } from './api.js';
import type { ExtensionModuleMetadata, ScratchApi } from './runtime-api.js';
export type * from './api.js';
export type * from './runtime-api.js';
export { ActorsExtension };
export declare const bundleModuleMetadata: ExtensionModuleMetadata;
/** The host owns the provider and registers the extension explicitly. */
export declare function createExtension(scratch: ScratchApi, api?: Actors): ActorsExtension;
export { installActors, ACTORS_PORT } from './runtime.js';
