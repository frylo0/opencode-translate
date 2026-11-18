import type { Target } from "../domain/language.js";
/** Everything the use case needs from the outside world. */
export interface SourcePort {
    /** Renderer selection, when the host still has one. */
    readSelection(): string | undefined;
    /** Platform clipboard. */
    readClipboard(): Promise<string | undefined>;
    /** Modal input, the last resort. */
    ask(target: Target): Promise<string | undefined>;
}
export interface TranslationRequest {
    readonly text: string;
    readonly target: Target;
}
export interface TranslatorPort {
    translate(request: TranslationRequest): Promise<string>;
}
export interface TranslationResult {
    readonly target: Target;
    readonly source: string;
    readonly translation: string;
    readonly truncated: boolean;
    readonly showSource: boolean;
}
export interface TranslationUi {
    /** Show the `→ RU` / `→ EN` chip. */
    start(target: Target): void;
    /** Remove the chip; called on every path, including failures. */
    finish(): void;
    /** Present the finished translation. */
    result(result: TranslationResult): void;
    error(message: string): void;
    /** A second shortcut arrived while a translation was running. */
    busy(target: Target): void;
}
