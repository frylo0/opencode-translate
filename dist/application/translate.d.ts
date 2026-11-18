import type { Target } from "../domain/language.js";
import type { Options } from "../domain/options.js";
import type { SourcePort, TranslationUi, TranslatorPort } from "./ports.js";
/** Errors become toast bodies, so collapse them into one bounded line. */
export declare function errorMessage(error: unknown, maxLength?: number): string;
export interface TranslateDeps {
    readonly source: SourcePort;
    readonly translator: TranslatorPort;
    readonly ui: TranslationUi;
    readonly options: Options;
}
export interface Translate {
    run(target: Target): Promise<void>;
    isRunning(): boolean;
}
/**
 * One in-flight translation at a time. A second shortcut is rejected before it
 * can race a dialog against the first.
 */
export declare function createTranslate(deps: TranslateDeps): Translate;
