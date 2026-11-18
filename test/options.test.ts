import { describe, expect, it } from "vitest"
import { DEFAULT_MAX_CHARS, normalizeOptions } from "../src/domain/options.js"

describe("normalizeOptions", () => {
  it("applies defaults to missing or malformed input", () => {
    expect(normalizeOptions(undefined)).toEqual({
      source: "auto",
      maxChars: DEFAULT_MAX_CHARS,
      showSource: true,
    })
    expect(normalizeOptions(null)).toEqual(normalizeOptions({}))
    expect(normalizeOptions("nope")).toEqual(normalizeOptions({}))
  })

  it("accepts every documented source mode", () => {
    for (const source of ["auto", "selection", "clipboard", "prompt"] as const) {
      expect(normalizeOptions({ source }).source).toBe(source)
    }
  })

  it("rejects an unknown source mode", () => {
    expect(normalizeOptions({ source: "keyboard" }).source).toBe("auto")
  })

  it("floors maxChars and rejects invalid values", () => {
    expect(normalizeOptions({ maxChars: 12.9 }).maxChars).toBe(12)
    expect(normalizeOptions({ maxChars: 0 }).maxChars).toBe(DEFAULT_MAX_CHARS)
    expect(normalizeOptions({ maxChars: -5 }).maxChars).toBe(DEFAULT_MAX_CHARS)
    expect(normalizeOptions({ maxChars: Number.NaN }).maxChars).toBe(DEFAULT_MAX_CHARS)
    expect(normalizeOptions({ maxChars: "100" }).maxChars).toBe(DEFAULT_MAX_CHARS)
  })

  it("accepts a non-empty argv override", () => {
    expect(normalizeOptions({ clipboardCommand: ["wl-paste", "--no-newline"] }).clipboardCommand).toEqual(
      ["wl-paste", "--no-newline"],
    )
  })

  it("ignores malformed argv overrides", () => {
    expect(normalizeOptions({ clipboardCommand: [] }).clipboardCommand).toBeUndefined()
    expect(normalizeOptions({ clipboardCommand: ["xclip", 1] }).clipboardCommand).toBeUndefined()
    expect(normalizeOptions({ clipboardCommand: "xclip" }).clipboardCommand).toBeUndefined()
  })

  it("honors showSource", () => {
    expect(normalizeOptions({ showSource: false }).showSource).toBe(false)
    expect(normalizeOptions({ showSource: "no" }).showSource).toBe(true)
  })
})
