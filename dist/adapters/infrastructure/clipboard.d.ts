import { type PlatformEnv } from "./clipboard-command.js";
/** Minimal child-process surface, so tests can inject a fake without a real process. */
export interface ClipboardProcess {
    readonly stdout: {
        on(event: "data", listener: (chunk: Buffer | string) => void): unknown;
    } | null;
    once(event: "error", listener: (error: Error) => void): unknown;
    once(event: "close", listener: (code: number | null) => void): unknown;
    kill(signal?: NodeJS.Signals): unknown;
}
export type SpawnClipboard = (command: string, args: readonly string[], options: {
    readonly stdio: readonly ["ignore", "pipe", "ignore"];
}) => ClipboardProcess;
export interface ReadClipboardOptions extends PlatformEnv {
    /** Explicit argv; when omitted, the platform command is auto-detected. */
    readonly command?: readonly string[];
    /** Defaults to 1s; a hanging clipboard helper must not block the shortcut. */
    readonly timeoutMs?: number;
    /** Test seam. */
    readonly spawn?: SpawnClipboard;
}
/**
 * Read text from the clipboard. Every failure (missing binary, non-zero exit,
 * timeout, empty output) resolves `undefined`; the caller then asks the user.
 */
export declare function readClipboard(options?: ReadClipboardOptions): Promise<string | undefined>;
