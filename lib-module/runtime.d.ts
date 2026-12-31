import { type CloneOptions, type CloneService, type CloneVM } from './api.js';
export declare const CLONES_PORT: unique symbol;
export declare function installClones(vm: CloneVM, options?: CloneOptions): CloneService;
