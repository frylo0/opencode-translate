import { describe, expect, it, vi } from "vitest"
import type { SourcePort } from "../src/application/ports.js"
import { resolveSource } from "../src/application/resolve-source.js"

function source(overrides: Partial<SourcePort> = {}): SourcePort {
  return {
    readSelection: () => undefined,
    readClipboard: async () => undefined,
    ask: async () => undefined,
    ...overrides,
  }
}

describe("resolveSource", () => {
  it("prefers a renderer selection in auto mode", async () => {
    const readClipboard = vi.fn(async () => "clipboard")
    const ask = vi.fn(async () => "prompt")
    const result = await resolveSource(
      source({ readSelection: () => "selected", readClipboard, ask }),
      "auto",
      "ru",
    )
    expect(result).toBe("selected")
    expect(readClipboard).not.toHaveBeenCalled()
    expect(ask).not.toHaveBeenCalled()
  })

  it("falls through an empty selection to the clipboard", async () => {
    const ask = vi.fn(async () => "prompt")
    const result = await resolveSource(
      source({ readSelection: () => "  \n", readClipboard: async () => "clipboard\n", ask }),
      "auto",
      "ru",
    )
    expect(result).toBe("clipboard")
    expect(ask).not.toHaveBeenCalled()
  })

  it("falls through to the prompt when both reads are empty", async () => {
    const result = await resolveSource(
      source({ ask: async () => "typed" }),
      "auto",
      "en",
    )
    expect(result).toBe("typed")
  })

  it("treats a whitespace-only prompt answer as no source", async () => {
    const result = await resolveSource(
      source({ ask: async () => " \n " }),
      "prompt",
      "en",
    )
    expect(result).toBeUndefined()
  })

  it("selection mode skips the clipboard but still prompts", async () => {
    const readClipboard = vi.fn(async () => "clipboard")
    const ask = vi.fn(async () => "typed")
    const result = await resolveSource(source({ readClipboard, ask }), "selection", "ru")
    expect(result).toBe("typed")
    expect(readClipboard).not.toHaveBeenCalled()
    expect(ask).toHaveBeenCalledOnce()
  })

  it("clipboard mode skips the selection", async () => {
    const readSelection = vi.fn(() => "selected")
    const result = await resolveSource(
      source({ readSelection, readClipboard: async () => "clipboard" }),
      "clipboard",
      "ru",
    )
    expect(result).toBe("clipboard")
    expect(readSelection).not.toHaveBeenCalled()
  })

  it("prompt mode only opens the dialog", async () => {
    const readSelection = vi.fn(() => "selected")
    const readClipboard = vi.fn(async () => "clipboard")
    const ask = vi.fn(async () => "typed")
    const result = await resolveSource(source({ readSelection, readClipboard, ask }), "prompt", "ru")
    expect(result).toBe("typed")
    expect(readSelection).not.toHaveBeenCalled()
    expect(readClipboard).not.toHaveBeenCalled()
  })

  it("swallows read failures and keeps looking", async () => {
    const result = await resolveSource(
      source({
        readSelection: () => {
          throw new Error("selection exploded")
        },
        readClipboard: async () => {
          throw new Error("clipboard exploded")
        },
        ask: async () => "typed",
      }),
      "auto",
      "ru",
    )
    expect(result).toBe("typed")
  })

  it("propagates a prompt failure", async () => {
    await expect(
      resolveSource(
        source({
          ask: async () => {
            throw new Error("dialog failed")
          },
        }),
        "prompt",
        "ru",
      ),
    ).rejects.toThrow("dialog failed")
  })
})
