import { describe, expect, it } from "vitest"
import {
  DIALOG_SIZE,
  DIALOG_SIZES,
  MIN_TEXT_WIDTH,
  SOURCE_MAX_LINES,
  countWrappedLines,
  planDialog,
} from "../src/adapters/opencode/dialog-layout.js"

const base = {
  rendererWidth: 120,
  rendererHeight: 40,
  showSource: true,
  source: "Everything is uncommitted",
  translation: "Всё не закоммичено",
}

describe("countWrappedLines", () => {
  it("counts at least one line per logical line", () => {
    expect(countWrappedLines("", 10)).toBe(1)
    expect(countWrappedLines("short", 10)).toBe(1)
    expect(countWrappedLines("a\n\nb", 10)).toBe(3)
  })

  it("wraps by character at the given width", () => {
    expect(countWrappedLines("x".repeat(10), 10)).toBe(1)
    expect(countWrappedLines("x".repeat(11), 10)).toBe(2)
    expect(countWrappedLines("x".repeat(25), 10)).toBe(3)
    expect(countWrappedLines(`a\n${"x".repeat(15)}`, 10)).toBe(3)
  })
})

describe("planDialog", () => {
  it("uses one text column for the medium card", () => {
    const plan = planDialog(base)
    expect(DIALOG_SIZE).toBe("medium")
    expect(plan.textWidth).toBe(DIALOG_SIZES.medium - 2 * 5)
    expect(plan.source).toEqual({ lines: 1, scrolls: false })
    expect(plan.result).toEqual({ lines: 1, scrolls: false })
  })

  it("gives the result the rest of the budget", () => {
    const plan = planDialog({ ...base, translation: "y".repeat(50 * 10) })
    // 40 rows - (frame 3 + panel 4 + two gaps) = 31 rows of text.
    expect(plan.source).toEqual({ lines: 1, scrolls: false })
    expect(plan.result).toEqual({ lines: 10, scrolls: false })
  })

  it("caps a long result and marks it as scrolling", () => {
    const plan = planDialog({ ...base, translation: "y".repeat(50 * 200) })
    expect(plan.result).toEqual({ lines: 30, scrolls: true })
  })

  it("caps the source so the result keeps the screen", () => {
    const plan = planDialog({
      ...base,
      source: "s".repeat(50 * 200),
      translation: "y".repeat(50 * 200),
    })
    expect(plan.source).toEqual({ lines: SOURCE_MAX_LINES, scrolls: true })
    expect(plan.result).toEqual({ lines: 28, scrolls: true })
  })

  it("drops the source and its gap when hidden", () => {
    const plan = planDialog({ ...base, showSource: false, translation: "y".repeat(50 * 100) })
    expect(plan.source).toBeUndefined()
    expect(plan.result).toEqual({ lines: 32, scrolls: true })
  })

  it("never goes below a readable width on tiny terminals", () => {
    const plan = planDialog({ ...base, rendererWidth: 20, rendererHeight: 6 })
    expect(plan.textWidth).toBe(MIN_TEXT_WIDTH)
    expect(plan.source).toEqual({ lines: 1, scrolls: true })
    expect(plan.result).toEqual({ lines: 1, scrolls: true })
  })
})
