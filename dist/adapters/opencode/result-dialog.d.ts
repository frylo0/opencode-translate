import type { TranslationResult } from "../../application/ports.js";
/**
 * Google Translate, stacked vertically: the dimmed source as plain text, the
 * translation right below it in the one accented panel. The source is inset to
 * line up with the result's text and capped to a few lines, so it reads as a
 * hint rather than a second pane.
 */
export declare function ResultDialog(props: {
    readonly result: TranslationResult;
}): any;
