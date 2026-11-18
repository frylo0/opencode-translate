import type { SourceMode } from "../domain/options.js";
import type { Target } from "../domain/language.js";
import type { SourcePort } from "./ports.js";
/**
 * Resolution order:
 * - `auto`: selection → clipboard → prompt
 * - `selection`: selection → prompt
 * - `clipboard`: clipboard → prompt
 * - `prompt`: prompt only
 *
 * The prompt is always the final fallback, so a shortcut never silently does
 * nothing.
 */
export declare function resolveSource(source: SourcePort, mode: SourceMode, target: Target): Promise<string | undefined>;
