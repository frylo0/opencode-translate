export const SOURCE_MODES = ["auto", "selection", "clipboard", "prompt"] as const

export type SourceMode = (typeof SOURCE_MODES)[number]

export const DEFAULT_MAX_CHARS = 8000
export const DEFAULT_TIMEOUT_MS = 1000

export interface Options {
  /** Which source to try first; the input dialog is always the last resort. */
  readonly source: SourceMode
  /** Sources longer than this are cut and marked. */
  readonly maxChars: number
  /** Overrides the platform clipboard command. */
  readonly clipboardCommand?: readonly string[]
  /** Show the source above the result. */
  readonly showSource: boolean
}

export const DEFAULT_OPTIONS: Options = {
  source: "auto",
  maxChars: DEFAULT_MAX_CHARS,
  showSource: true,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isSourceMode(value: unknown): value is SourceMode {
  return SOURCE_MODES.some((mode) => mode === value)
}

function normalizeCommand(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined
  if (!value.every((part) => typeof part === "string" && part.length > 0)) return undefined
  return [...value]
}

function normalizeMaxChars(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_MAX_CHARS
  const maxChars = Math.floor(value)
  return maxChars >= 1 ? maxChars : DEFAULT_MAX_CHARS
}

/** Plugin options are untyped JSON; normalize them once at the composition root. */
export function normalizeOptions(raw: unknown): Options {
  const input = isRecord(raw) ? raw : {}
  const clipboardCommand = normalizeCommand(input.clipboardCommand)
  return {
    source: isSourceMode(input.source) ? input.source : DEFAULT_OPTIONS.source,
    maxChars: normalizeMaxChars(input.maxChars),
    showSource: typeof input.showSource === "boolean" ? input.showSource : DEFAULT_OPTIONS.showSource,
    ...(clipboardCommand ? { clipboardCommand } : {}),
  }
}
