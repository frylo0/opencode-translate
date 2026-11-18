import { afterEach, describe, expect, it, vi } from "vitest"
import { readClipboard, type ClipboardProcess } from "../src/adapters/infrastructure/clipboard.js"

class FakeProcess implements ClipboardProcess {
  private dataListener: ((chunk: Buffer | string) => void) | undefined
  private closeListener: ((code: number | null) => void) | undefined
  private errorListener: ((error: Error) => void) | undefined

  readonly kill = vi.fn()

  readonly stdout = {
    on: (_event: "data", listener: (chunk: Buffer | string) => void): unknown => {
      this.dataListener = listener
      return this
    },
  }

  once(event: "error", listener: (error: Error) => void): unknown
  once(event: "close", listener: (code: number | null) => void): unknown
  once(
    event: "error" | "close",
    listener: ((error: Error) => void) | ((code: number | null) => void),
  ): unknown {
    if (event === "error") this.errorListener = listener as (error: Error) => void
    else this.closeListener = listener as (code: number | null) => void
    return this
  }

  data(value: string | Buffer): void {
    this.dataListener?.(value)
  }

  close(code: number | null): void {
    this.closeListener?.(code)
  }

  error(error: Error): void {
    this.errorListener?.(error)
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe("readClipboard", () => {
  it("returns stdout on a clean exit", async () => {
    const fake = new FakeProcess()
    const pending = readClipboard({ command: ["reader"], spawn: () => fake })
    fake.data("hello\n")
    fake.close(0)
    await expect(pending).resolves.toBe("hello\n")
  })

  it("decodes UTF-8 split across chunks", async () => {
    const fake = new FakeProcess()
    const pending = readClipboard({ command: ["reader"], spawn: () => fake })
    fake.data(Buffer.from([0xc3]))
    fake.data(Buffer.from([0xa9]))
    fake.close(0)
    await expect(pending).resolves.toBe("é")
  })

  it("returns undefined on a non-zero exit", async () => {
    const fake = new FakeProcess()
    const pending = readClipboard({ command: ["reader"], spawn: () => fake })
    fake.data("stale")
    fake.close(1)
    await expect(pending).resolves.toBeUndefined()
  })

  it("returns undefined when the process cannot start", async () => {
    const fake = new FakeProcess()
    const pending = readClipboard({ command: ["reader"], spawn: () => fake })
    fake.error(new Error("ENOENT"))
    await expect(pending).resolves.toBeUndefined()
  })

  it("returns undefined when spawn itself throws", async () => {
    const pending = readClipboard({
      command: ["reader"],
      spawn: () => {
        throw new Error("boom")
      },
    })
    await expect(pending).resolves.toBeUndefined()
  })

  it("kills a hanging command after the timeout", async () => {
    vi.useFakeTimers()
    const fake = new FakeProcess()
    const pending = readClipboard({
      command: ["reader"],
      timeoutMs: 50,
      spawn: () => fake,
    })

    await vi.advanceTimersByTimeAsync(50)
    await expect(pending).resolves.toBeUndefined()
    expect(fake.kill).toHaveBeenCalledWith("SIGKILL")
  })

  it("does not spawn when no command is available", async () => {
    const spawn = vi.fn()
    await expect(
      readClipboard({ platform: "linux", env: {}, spawn }),
    ).resolves.toBeUndefined()
    expect(spawn).not.toHaveBeenCalled()
  })

  it("does not spawn for an empty explicit command", async () => {
    const spawn = vi.fn()
    await expect(readClipboard({ command: [], spawn })).resolves.toBeUndefined()
    expect(spawn).not.toHaveBeenCalled()
  })
})
