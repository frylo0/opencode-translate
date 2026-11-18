import { type Accessor } from "solid-js";
import type { TranslationUi } from "../../application/ports.js";
import { type Target } from "../../domain/language.js";
import type { TuiContext } from "./context.js";
export interface TranslationUiHandle {
    readonly ui: TranslationUi;
    /** Chip state, read by the prompt-footer slot. */
    readonly pending: Accessor<Target | undefined>;
}
export declare function createTranslationUi(context: TuiContext): TranslationUiHandle;
