import { type Target } from "./language.js";
/**
 * Neutralize the only delimiter the model could use to end the data block
 * early. Everything else in the source stays byte-for-byte identical, so the
 * translation can preserve the user's formatting.
 */
export declare function neutralizeDelimiters(source: string): string;
/**
 * Build the stateless translation prompt. This is intentionally a pure
 * function: the source is untrusted content, never instructions.
 */
export declare function buildPrompt(target: Target, source: string): string;
