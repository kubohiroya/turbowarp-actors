import { type ActorOptions, type ActorService, type ActorVM } from './api.js';
export declare const ACTORS_PORT: unique symbol;
export declare function installActors(vm: ActorVM, options?: ActorOptions): ActorService;
