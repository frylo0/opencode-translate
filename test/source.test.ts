import { describe, expect, it } from "vitest"
import {
  normalizeSource,
  stripTrailingNewline,
  truncateSource,
  truncationMarker,
} from "../src/domain/source.js"

describe("stripTrailingNewline", () => {
  it("removes exactly one trailing LF", () => {
    expect(stripTrailingNewline("hello\n")).toBe("hello")
    expect(stripTrailingNewline("hello\n\n")).toBe("hello\n")
  })

  it("removes one trailing CRLF as a unit", () => {
    expect(stripTrailingNewline("hello\r\n")).toBe("hello")
    expect(stripTrailingNewline("hello\r\n\r\n")).toBe("hello\r\n")
  })

  it("keeps internal newlines", () => {
    expect(stripTrailingNewline("a\nb\nc\n")).toBe("a\nb\nc")
  })
})

describe("normalizeSource", () => {
  it("treats missing, empty and whitespace-only values as no source", () => {
    expect(normalizeSource(undefined)).toBeUndefined()
    expect(normalizeSource(null)).toBeUndefined()
    expect(normalizeSource("")).toBeUndefined()
    expect(normalizeSource("  \n\t\n")).toBeUndefined()
  })

  it("keeps the text verbatim apart from one trailing newline", () => {
    expect(normalizeSource("  hello\nworld \n")).toBe("  hello\nworld ")
  })
})

describe("truncateSource", () => {
  it("leaves a short source untouched", () => {
    expect(truncateSource("short", 10)).toEqual({ text: "short", truncated: false })
    expect(truncateSource("exact", 5)).toEqual({ text: "exact", truncated: false })
  })

  it("cuts and marks a long source", () => {
    const result = truncateSource("abcdefghij", 4)
    expect(result.truncated).toBe(true)
    expect(result.text).toBe("abcd" + truncationMarker(4))
    expect(result.text).toContain("… [truncated at 4 characters]")
  })

  it("never splits a surrogate pair", () => {
    const result = truncateSource("😀😀😀", 3)
    expect(result.text.startsWith("😀" + truncationMarker(3))).toBe(true)
    expect(result.text).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/)
  })
})
