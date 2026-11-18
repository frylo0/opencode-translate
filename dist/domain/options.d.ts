export declare const SOURCE_MODES: readonly ["auto", "selection", "clipboard", "prompt"];
export type SourceMode = (typeof SOURCE_MODES)[number];
export declare const DEFAULT_MAX_CHARS = 8000;
export declare const DEFAULT_TIMEOUT_MS = 1000;
export interface Options {
    /** Which source to try first; the input dialog is always the last resort. */
    readonly source: SourceMode;
    /** Sources longer than this are cut and marked. */
    readonly maxChars: number;
    /** Overrides the platform clipboard command. */
    readonly clipboardCommand?: readonly string[];
    /** Show the source above the result. */
    readonly showSource: boolean;
}
export declare const DEFAULT_OPTIONS: Options;
/** Plugin options are untyped JSON; normalize them once at the composition root. */
export declare function normalizeOptions(raw: unknown): Options;
