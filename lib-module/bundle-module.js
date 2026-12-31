import { extensionConfig } from './config.js';
import { ActorsExtension } from './extension.js';
export { ActorsExtension };
export const bundleModuleMetadata = Object.freeze({
    formatVersion: 1,
    id: extensionConfig.id,
    unsandboxed: extensionConfig.unsandboxed ? 'required' : 'not-needed'
});
/** The host owns the provider and registers the extension explicitly. */
export function createExtension(scratch, api) {
    return new ActorsExtension(scratch, api);
}
export { installActors, ACTORS_PORT } from './runtime.js';
