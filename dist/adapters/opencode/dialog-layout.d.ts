/** The host's custom-dialog widths, in columns. */
export declare const DIALOG_SIZES: {
    readonly medium: 60;
    readonly large: 88;
    readonly xlarge: 116;
};
export type DialogSizeName = keyof typeof DIALOG_SIZES;
/** The translation card is narrow on purpose; it reads like Google Translate. */
export declare const DIALOG_SIZE: DialogSizeName;
/**
 * The host renders custom dialogs inside a frame whose width depends only on
 * `size`, at most the terminal width minus two. The frame adds no horizontal
 * padding of its own, so the dialog content owns its inset and every
 * measurement here starts from that frame width.
 */
export declare const DIALOG_PADDING_X = 2;
/**
 * The source is plain text, but it is inset so its first column lines up with
 * the result's text rather than with the result's border.
 */
export declare const SOURCE_PADDING_X = 3;
/**
 * First text column, measured from the frame edge: the source reaches it with
 * `SOURCE_PADDING_X`, the result with its border (1) and inner padding (2).
 * Both text blocks therefore share one width.
 */
export declare const TEXT_INSET_X: number;
/** Frame top padding, title row, and the content's bottom padding. */
export declare const FRAME_ROWS = 3;
export declare const ROW_GAP = 1;
/** The result panel's border (2) plus vertical padding (2) around its text. */
export declare const PANEL_CHROME_ROWS = 4;
/** The source is a hint, not a second reading pane. */
export declare const SOURCE_MAX_LINES = 3;
export declare const MIN_TEXT_WIDTH = 8;
export declare const MIN_TEXT_LINES = 1;
export interface PanelPlan {
    /** Text rows the panel shows; the scrollbox scrolls anything beyond it. */
    readonly lines: number;
    /** The text does not fit and its panel needs focus to scroll. */
    readonly scrolls: boolean;
}
export interface DialogPlan {
    readonly textWidth: number;
    readonly source?: PanelPlan;
    readonly result: PanelPlan;
}
export interface DialogMetrics {
    readonly rendererWidth: number;
    readonly rendererHeight: number;
    readonly showSource: boolean;
    readonly source: string;
    readonly translation: string;
}
/**
 * Word wrapping can only add lines, so character counting gives a lower bound
 * that is exact for any text without a word boundary in the middle of a line.
 */
export declare function countWrappedLines(text: string, width: number): number;
/**
 * Size the dialog once, before rendering. Both blocks share the result's text
 * column, and the result keeps the lion's share of the rows: the source is
 * capped at {@link SOURCE_MAX_LINES} so it stays a dimmed hint above the answer.
 */
export declare function planDialog(metrics: DialogMetrics): DialogPlan;
