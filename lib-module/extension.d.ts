import type { ScratchApi, TurboWarpExtension } from './runtime-api.js';
import type { Actors } from './api.js';
export declare class ActorsExtension implements TurboWarpExtension {
    private readonly scratch;
    readonly api?: Actors | undefined;
    constructor(scratch: ScratchApi, api?: Actors | undefined);
    getInfo(): {
        id: string;
        name: string;
        docsURI: string;
        blockIconURI: string;
        blocks: {
            opcode: string;
            blockType: string;
            text: string;
            arguments: {};
        }[];
    };
    hasProvider(): boolean;
}
