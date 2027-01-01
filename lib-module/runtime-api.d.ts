import type { ExtensionHost } from '@kubohiroya/turbowarp-runtime-adapter/extension';
import type { CloneTarget, CloneVM } from './api.js';
export type { ExtensionModuleMetadata, ScratchTranslate, TurboWarpExtension } from '@kubohiroya/turbowarp-runtime-adapter/extension';
export interface ScratchVM {
    runtime: CloneVM;
    editingTarget?: CloneTarget | null;
    refreshWorkspace?(): void;
    on?(event: 'targetsUpdate', listener: () => void): unknown;
    off?(event: 'targetsUpdate', listener: () => void): unknown;
    removeListener?(event: 'targetsUpdate', listener: () => void): unknown;
}
export interface ScratchApi extends ExtensionHost {
    vm?: ScratchVM;
}
