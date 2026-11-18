import { describe, expect, it, vi } from "vitest"
import type { SourcePort, TranslationUi, TranslatorPort } from "../src/application/ports.js"
import { createTranslate, errorMessage } from "../src/application/translate.js"
import { normalizeOptions, type Options } from "../src/domain/options.js"
import { truncationMarker } from "../src/domain/source.js"

function harness(config: {
  readonly options?: Partial<Options>
  readonly source?: Partial<SourcePort>
  readonly translation?: string
  readonly failure?: Error
} = {}) {
  const source: SourcePort = {
    readSelection: () => "selected text",
    readClipboard: async () => undefined,
    ask: async () => undefined,
    ...config.source,
  }

  const translateFn = config.failure
    ? vi.fn(async (): Promise<string> => {
        throw config.failure
      })
    : vi.fn(async () => config.translation ?? "translated")

  const translator: TranslatorPort = { translate: translateFn }

  const ui: TranslationUi = {
    start: vi.fn(),
    finish: vi.fn(),
    result: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  }

  const options = normalizeOptions(config.options)
  const translate = createTranslate({ source, translator, ui, options })
  return { translate, source, translator, ui, translateFn }
}

describe("createTranslate", () => {
  it("resolves a source, translates it, and presents the result", async () => {
    const { translate, ui, translateFn } = harness({ translation: "перевод" })

    await translate.run("ru")

    expect(ui.start).toHaveBeenCalledWith("ru")
    expect(translateFn).toHaveBeenCalledWith({ text: "selected text", target: "ru" })
    expect(ui.result).toHaveBeenCalledWith({
      target: "ru",
      source: "selected text",
      translation: "перевод",
      truncated: false,
      showSource: true,
    })
    expect(ui.finish).toHaveBeenCalledOnce()
    expect(ui.error).not.toHaveBeenCalled()
  })

  it("uses the input dialog when no source is available", async () => {
    const ask = vi.fn(async () => "typed text")
    const { translate, translateFn, ui } = harness({
      source: {
        readSelection: () => undefined,
        readClipboard: async () => undefined,
        ask,
      },
      translation: "texte",
    })

    await translate.run("en")

    expect(ask).toHaveBeenCalledWith("en")
    expect(translateFn).toHaveBeenCalledWith({ text: "typed text", target: "en" })
    expect(ui.result).toHaveBeenCalledOnce()
  })

  it("stops cleanly when the source stays empty", async () => {
    const { translate, translateFn, ui } = harness({
      source: {
        readSelection: () => undefined,
        readClipboard: async () => undefined,
        ask: async () => undefined,
      },
    })

    await translate.run("ru")

    expect(translateFn).not.toHaveBeenCalled()
    expect(ui.result).not.toHaveBeenCalled()
    expect(ui.error).not.toHaveBeenCalled()
    expect(ui.finish).toHaveBeenCalledOnce()
  })

  it("truncates once, forwards the cut text, and flags the header", async () => {
    const { translate, translateFn, ui } = harness({
      options: { maxChars: 4 },
      source: { readSelection: () => "abcdefghij" },
    })

    await translate.run("ru")

    const expected = "abcd" + truncationMarker(4)
    expect(translateFn).toHaveBeenCalledWith({ text: expected, target: "ru" })
    expect(ui.result).toHaveBeenCalledWith(expect.objectContaining({ truncated: true, source: expected }))
  })

  it("honors showSource", async () => {
    const { translate, ui } = harness({ options: { showSource: false } })
    await translate.run("ru")
    expect(ui.result).toHaveBeenCalledWith(expect.objectContaining({ showSource: false }))
  })

  it("reports a translation failure and always clears the chip", async () => {
    const { translate, ui } = harness({ failure: new Error("provider exploded") })

    await translate.run("ru")

    expect(ui.error).toHaveBeenCalledWith("provider exploded")
    expect(ui.result).not.toHaveBeenCalled()
    expect(ui.finish).toHaveBeenCalledOnce()
  })

  it("ignores a second shortcut while a translation is running", async () => {
    let release!: (value: string) => void
    const gate = new Promise<string>((resolve) => {
      release = resolve
    })
    const translateFn = vi.fn(() => gate)
    const translator: TranslatorPort = { translate: translateFn }
    const ui: TranslationUi = {
      start: vi.fn(),
      finish: vi.fn(),
      result: vi.fn(),
      error: vi.fn(),
      busy: vi.fn(),
    }
    const source: SourcePort = {
      readSelection: () => "text",
      readClipboard: async () => undefined,
      ask: async () => undefined,
    }
    const translate = createTranslate({
      source,
      translator,
      ui,
      options: normalizeOptions({}),
    })

    const first = translate.run("ru")
    await translate.run("en")
    expect(ui.busy).toHaveBeenCalledWith("en")

    release("done")
    await first
    expect(translateFn).toHaveBeenCalledOnce()
    expect(ui.result).toHaveBeenCalledOnce()
    expect(translate.isRunning()).toBe(false)
  })
})

describe("errorMessage", () => {
  it("collapses whitespace and bounds the toast body", () => {
    expect(errorMessage(new Error("a\n\n b "))).toBe("a b")
    expect(errorMessage("string failure")).toBe("string failure")
    expect(errorMessage({ message: "object failure" })).toBe("object failure")
    expect(errorMessage(undefined)).toBe("Translation failed.")
    expect(errorMessage(new Error("x".repeat(100)), 10)).toBe("xxxxxxxxx…")
  })
})
