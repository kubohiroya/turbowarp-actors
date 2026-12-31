import { ClonesExtension } from './extension.js';
import type { Clones } from './api.js';
import type { ExtensionModuleMetadata, ScratchApi } from './runtime-api.js';
export type * from './api.js';
export { supportsCloneKeys } from './api.js';
export type * from './runtime-api.js';
export { ClonesExtension };
/** Direct event locations, using the same schema as TurboWarp Events. */
export declare function eventBlockMetadata(projectOpcode?: (local: string) => string): readonly Readonly<{
    operation: "sendToKey" | "sendTo" | "whenAddressed";
    opcode: string;
    eventField: "EVENT";
    location: "field" | "input";
    waitsForCompletion: false;
    targeted: true;
}>[];
export declare const bundleModuleMetadata: ExtensionModuleMetadata;
/** The host owns the provider and registers the extension explicitly. */
export declare function createExtension(scratch: ScratchApi, api?: Clones): ClonesExtension;
export { installClones, CLONES_PORT } from './runtime.js';
export { ClonesExtension as ActorsExtension };
export { installClones as installActors, CLONES_PORT as ACTORS_PORT } from './runtime.js';
