export interface TruncatedSource {
    readonly text: string;
    readonly truncated: boolean;
}
/** Marker appended after the cut, so a truncated source is visible in the dialog. */
export declare function truncationMarker(maxChars: number): string;
/**
 * Remove exactly one trailing newline. Clipboard commands usually add one
 * (`pbpaste`, PowerShell), while newlines inside the selection are content and
 * must survive.
 */
export declare function stripTrailingNewline(value: string): string;
/** `undefined` means "no source", which makes the caller fall through to the next source. */
export declare function normalizeSource(value: string | null | undefined): string | undefined;
export declare function truncateSource(source: string, maxChars: number): TruncatedSource;
