import {extensionConfig} from './config.js';
import {ClonesExtension} from './extension.js';
import type {Clones} from './api.js';
import type {ExtensionModuleMetadata, ScratchApi} from './runtime-api.js';

export type * from './api.js';
export {supportsCloneKeys} from './api.js';
export type * from './runtime-api.js';
export {ClonesExtension};

/** Direct event locations, using the same schema as TurboWarp Events. */
export function eventBlockMetadata(projectOpcode = (local: string) => extensionConfig.id + '_' + local) {
  return Object.freeze((['whenAddressed', 'sendTo', 'sendToKey'] as const).map(operation =>
    Object.freeze({
      operation, opcode: projectOpcode(operation), eventField: 'EVENT' as const,
      location: operation === 'whenAddressed' ? 'field' as const : 'input' as const,
      waitsForCompletion: false, targeted: true
    })));
}

export const bundleModuleMetadata: ExtensionModuleMetadata = Object.freeze({
  formatVersion: 1,
  id: extensionConfig.id,
  unsandboxed: extensionConfig.unsandboxed ? 'required' : 'not-needed'
});

/** The host owns the provider and registers the extension explicitly. */
export function createExtension(scratch: ScratchApi, api?: Clones): ClonesExtension {
  return new ClonesExtension(scratch, api);
}
export {installClones, CLONES_PORT} from './runtime.js';

// Keep imports from the previous package API bound to the same VM service.
export {ClonesExtension as ActorsExtension};
export {installClones as installActors, CLONES_PORT as ACTORS_PORT} from './runtime.js';
