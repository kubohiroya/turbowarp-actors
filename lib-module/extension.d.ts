import type { ScratchApi, TurboWarpExtension } from './runtime-api.js';
import { type Clones, type CloneTarget, type Thread } from './api.js';
import { type MenuItem } from './variable-menus.js';
type Args = Record<string, unknown>;
type Util = {
    target: CloneTarget;
    thread: Thread;
};
type LoopUtil = Util & {
    stackFrame: object;
    startBranch(branch: number, loop: boolean): void;
};
export declare class ClonesExtension implements TurboWarpExtension {
    private readonly scratch;
    readonly api?: Clones | undefined;
    private readonly service?;
    private readonly vm?;
    private readonly errors;
    private readonly loops;
    private readonly owned;
    private readonly variables?;
    constructor(scratch: ScratchApi, api?: Clones | undefined);
    private get japanese();
    dispose(): void;
    getInfo(): {
        id: string;
        name: string;
        docsURI: string;
        blockIconURI: string;
        blocks: {
            disableMonitor?: boolean;
            isEdgeActivated?: boolean;
            shouldRestartExistingThreads?: boolean;
            filter?: string[];
            opcode: string;
            blockType: string;
            text: string;
            arguments: {
                [k: string]: {
                    defaultValue?: string;
                    type: string;
                    menu: string;
                } | {
                    defaultValue: string;
                    type: string;
                } | {
                    defaultValue?: string;
                    type: string;
                    menu: string;
                } | {
                    defaultValue: string;
                    type: string;
                };
            };
        }[];
        menus: {
            properties: {
                items: {
                    text: string;
                    value: string;
                }[];
                acceptReporters: boolean;
            };
            kinds: {
                items: {
                    text: string;
                    value: string;
                }[];
                acceptReporters: boolean;
            };
            sprites: {
                acceptReporters: boolean;
                items: string;
            };
            watchSprites: {
                acceptReporters: boolean;
                items: string;
            };
            events: {
                acceptReporters: boolean;
                items: string;
            };
            directEvents: {
                acceptReporters: boolean;
                items: string;
            };
            variables: {
                acceptReporters: boolean;
                items: string;
            };
        };
    };
    spriteItems(): readonly string[] | {
        text: string;
        value: string;
    }[];
    eventItems(targetId?: string): "" | {
        text: string;
        value: string;
    }[];
    variableItems(targetId?: string): MenuItem[];
    hasProvider(_args?: Args, util?: Util): boolean;
    private port;
    private result;
    lastError(_: Args, { thread }: Util): string;
    count(args: Args, util: Util): string | number;
    isClone(_: Args, util: Util): boolean;
    self(_: Args, util: Util): string;
    registerKey(args: Args, util: Util): void;
    unregisterKey(_: Args, util: Util): void;
    private keySprite;
    getByKey(args: Args, util: Util): string;
    hasKey(args: Args, util: Util): boolean;
    sendToKey(args: Args, util: Util): Promise<void>;
    nameSelf(args: Args, util: Util): void;
    myName(_: Args, util: Util): string;
    find(args: Args, util: Util): string;
    valid(args: Args, util: Util): boolean;
    private stack;
    forEach(args: Args, util: LoopUtil): void;
    current(_: Args, { thread }: Util): string;
    read(args: Args, util: Util): string | number | boolean;
    /** Sprites from the same file share variable IDs, so the clone decides whose variable a choice is. */
    private variable;
    readVariable(args: Args, util: Util): string | number | boolean;
    hasVariable(args: Args, util: Util): boolean;
    listVariables(args: Args, util: Util): string;
    findWhere(args: Args, util: Util): Promise<unknown>;
    sendTo(args: Args, util: Util): Promise<void>;
    eventData(_: Args, { thread }: Util): string | number | boolean;
    changeProperty(args: Args, { thread }: Util): string | number | boolean;
}
export {};
