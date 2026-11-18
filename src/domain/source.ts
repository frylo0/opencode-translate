export interface TruncatedSource {
  readonly text: string
  readonly truncated: boolean
}

/** Marker appended after the cut, so a truncated source is visible in the dialog. */
export function truncationMarker(maxChars: number): string {
  return `\n\n… [truncated at ${maxChars} characters]`
}

/**
 * Remove exactly one trailing newline. Clipboard commands usually add one
 * (`pbpaste`, PowerShell), while newlines inside the selection are content and
 * must survive.
 */
export function stripTrailingNewline(value: string): string {
  if (value.endsWith("\r\n")) return value.slice(0, -2)
  if (value.endsWith("\n")) return value.slice(0, -1)
  return value
}

/** `undefined` means "no source", which makes the caller fall through to the next source. */
export function normalizeSource(value: string | null | undefined): string | undefined {
  if (typeof value !== "string") return undefined
  const text = stripTrailingNewline(value)
  return text.trim().length > 0 ? text : undefined
}

/** Cut on a code-point boundary; never split a surrogate pair. */
function sliceAt(text: string, index: number): string {
  if (index <= 0) return ""
  if (index >= text.length) return text
  const code = text.charCodeAt(index - 1)
  const isHighSurrogate = code >= 0xd800 && code <= 0xdbff
  return text.slice(0, isHighSurrogate ? index - 1 : index)
}

export function truncateSource(source: string, maxChars: number): TruncatedSource {
  if (source.length <= maxChars) return { text: source, truncated: false }
  return {
    text: sliceAt(source, maxChars) + truncationMarker(maxChars),
    truncated: true,
  }
}
