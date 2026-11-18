/** The host's custom-dialog widths, in columns. */
export const DIALOG_SIZES = { medium: 60, large: 88, xlarge: 116 } as const

export type DialogSizeName = keyof typeof DIALOG_SIZES

/** The translation card is narrow on purpose; it reads like Google Translate. */
export const DIALOG_SIZE: DialogSizeName = "medium"

/**
 * The host renders custom dialogs inside a frame whose width depends only on
 * `size`, at most the terminal width minus two. The frame adds no horizontal
 * padding of its own, so the dialog content owns its inset and every
 * measurement here starts from that frame width.
 */
export const DIALOG_PADDING_X = 2

/**
 * The source is plain text, but it is inset so its first column lines up with
 * the result's text rather than with the result's border.
 */
export const SOURCE_PADDING_X = 3

/**
 * First text column, measured from the frame edge: the source reaches it with
 * `SOURCE_PADDING_X`, the result with its border (1) and inner padding (2).
 * Both text blocks therefore share one width.
 */
export const TEXT_INSET_X = DIALOG_PADDING_X + SOURCE_PADDING_X

/** Frame top padding, title row, and the content's bottom padding. */
export const FRAME_ROWS = 3

export const ROW_GAP = 1

/** The result panel's border (2) plus vertical padding (2) around its text. */
export const PANEL_CHROME_ROWS = 4

/** The source is a hint, not a second reading pane. */
export const SOURCE_MAX_LINES = 3

export const MIN_TEXT_WIDTH = 8
export const MIN_TEXT_LINES = 1

export interface PanelPlan {
  /** Text rows the panel shows; the scrollbox scrolls anything beyond it. */
  readonly lines: number
  /** The text does not fit and its panel needs focus to scroll. */
  readonly scrolls: boolean
}

export interface DialogPlan {
  readonly textWidth: number
  readonly source?: PanelPlan
  readonly result: PanelPlan
}

export interface DialogMetrics {
  readonly rendererWidth: number
  readonly rendererHeight: number
  readonly showSource: boolean
  readonly source: string
  readonly translation: string
}

/**
 * Word wrapping can only add lines, so character counting gives a lower bound
 * that is exact for any text without a word boundary in the middle of a line.
 */
export function countWrappedLines(text: string, width: number): number {
  const safeWidth = Math.max(1, width)
  let lines = 0
  for (const line of text.split("\n")) {
    lines += Math.max(1, Math.ceil(line.length / safeWidth))
  }
  return Math.max(1, lines)
}

function bound(lines: number, cap: number): PanelPlan {
  const limit = Math.max(MIN_TEXT_LINES, cap)
  return { lines: Math.min(lines, limit), scrolls: lines > limit }
}

/**
 * Size the dialog once, before rendering. Both blocks share the result's text
 * column, and the result keeps the lion's share of the rows: the source is
 * capped at {@link SOURCE_MAX_LINES} so it stays a dimmed hint above the answer.
 */
export function planDialog(metrics: DialogMetrics): DialogPlan {
  const frame = Math.max(
    MIN_TEXT_WIDTH + TEXT_INSET_X * 2,
    Math.min(DIALOG_SIZES[DIALOG_SIZE], metrics.rendererWidth - 2),
  )
  const textWidth = Math.max(MIN_TEXT_WIDTH, frame - TEXT_INSET_X * 2)
  const gaps = metrics.showSource ? ROW_GAP * 2 : ROW_GAP
  const budget = Math.max(
    MIN_TEXT_LINES,
    metrics.rendererHeight - FRAME_ROWS - PANEL_CHROME_ROWS - gaps,
  )

  const resultLines = countWrappedLines(metrics.translation, textWidth)

  if (!metrics.showSource) {
    return { textWidth, result: bound(resultLines, budget) }
  }

  const sourceLines = countWrappedLines(metrics.source, textWidth)
  const sourceCap = Math.min(SOURCE_MAX_LINES, Math.max(MIN_TEXT_LINES, Math.floor(budget / 3)))
  const source = bound(sourceLines, sourceCap)
  const resultCap = Math.max(MIN_TEXT_LINES, budget - source.lines)

  return { textWidth, source, result: bound(resultLines, resultCap) }
}
