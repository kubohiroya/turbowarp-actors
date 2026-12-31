import { extensionConfig } from './config.js';
import { ClonesExtension } from './extension.js';
export { supportsCloneKeys } from './api.js';
export { ClonesExtension };
/** Direct event locations, using the same schema as TurboWarp Events. */
export function eventBlockMetadata(projectOpcode = (local) => extensionConfig.id + '_' + local) {
    return Object.freeze(['whenAddressed', 'sendTo', 'sendToKey'].map(operation => Object.freeze({
        operation, opcode: projectOpcode(operation), eventField: 'EVENT',
        location: operation === 'whenAddressed' ? 'field' : 'input',
        waitsForCompletion: false, targeted: true
    })));
}
export const bundleModuleMetadata = Object.freeze({
    formatVersion: 1,
    id: extensionConfig.id,
    unsandboxed: extensionConfig.unsandboxed ? 'required' : 'not-needed'
});
/** The host owns the provider and registers the extension explicitly. */
export function createExtension(scratch, api) {
    return new ClonesExtension(scratch, api);
}
export { installClones, CLONES_PORT } from './runtime.js';
// Keep imports from the previous package API bound to the same VM service.
export { ClonesExtension as ActorsExtension };
export { installClones as installActors, CLONES_PORT as ACTORS_PORT } from './runtime.js';
