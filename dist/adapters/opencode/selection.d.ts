export interface SelectionLike {
    getSelectedText?: () => string;
}
export interface RendererSelection {
    getSelection?: () => SelectionLike | null | undefined;
}
/**
 * Best-effort renderer selection. The host clears selections on most keys, so
 * this usually returns `undefined` by the time a command runs; it is kept
 * because it is free and works in modes where the selection survives.
 */
export declare function readRendererSelection(renderer: RendererSelection | undefined): string | undefined;
