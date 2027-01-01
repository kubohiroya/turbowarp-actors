import type { ExtensionHost } from '@kubohiroya/turbowarp-runtime-adapter/extension';
import type { CloneVM } from './api.js';
export type { ExtensionModuleMetadata, ScratchTranslate, TurboWarpExtension } from '@kubohiroya/turbowarp-runtime-adapter/extension';
export interface ScratchApi extends ExtensionHost {
    vm?: {
        runtime: CloneVM;
    };
}
