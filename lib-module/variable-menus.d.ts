import type { ScratchVM } from './runtime-api.js';
export type MenuItem = {
    value: string;
    text: string;
};
export declare const variableValue: (variableId: string) => string;
/** Older works also saved the runtime ID of the original. */
export declare function readVariableValue(value: unknown): {
    variableId: string;
    ownerId?: string;
} | undefined;
/** Lists the variables of all sprites, and keeps the choices in blocks right while sprites are edited. */
export declare class VariableMenus {
    private readonly editor;
    private readonly opcode;
    private readonly missing;
    private readonly known;
    private names;
    private shown;
    private readonly listener;
    private readonly vm;
    constructor(editor: ScratchVM, opcode: string, missing: () => string);
    dispose(): void;
    /** The VM shows the blocks of another sprite before it tells the runtime, so its own answer comes first. */
    private edited;
    items(targetId?: string): MenuItem[];
    private label;
    private fields;
    private follow;
    /** The VM gives the variables of a duplicated sprite new IDs, but corrects only the blocks of Scratch. */
    private useOwn;
}
