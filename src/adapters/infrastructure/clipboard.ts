import { spawn } from "node:child_process"
import { DEFAULT_TIMEOUT_MS } from "../../domain/options.js"
import { resolveClipboardCommand, type PlatformEnv } from "./clipboard-command.js"

/** Minimal child-process surface, so tests can inject a fake without a real process. */
export interface ClipboardProcess {
  readonly stdout: {
    on(event: "data", listener: (chunk: Buffer | string) => void): unknown
  } | null
  once(event: "error", listener: (error: Error) => void): unknown
  once(event: "close", listener: (code: number | null) => void): unknown
  kill(signal?: NodeJS.Signals): unknown
}

export type SpawnClipboard = (
  command: string,
  args: readonly string[],
  options: { readonly stdio: readonly ["ignore", "pipe", "ignore"] },
) => ClipboardProcess

const spawnClipboard: SpawnClipboard = (command, args, options) =>
  spawn(command, [...args], { stdio: [...options.stdio] })

export interface ReadClipboardOptions extends PlatformEnv {
  /** Explicit argv; when omitted, the platform command is auto-detected. */
  readonly command?: readonly string[]
  /** Defaults to 1s; a hanging clipboard helper must not block the shortcut. */
  readonly timeoutMs?: number
  /** Test seam. */
  readonly spawn?: SpawnClipboard
}

/**
 * Read text from the clipboard. Every failure (missing binary, non-zero exit,
 * timeout, empty output) resolves `undefined`; the caller then asks the user.
 */
export async function readClipboard(options: ReadClipboardOptions = {}): Promise<string | undefined> {
  const command =
    options.command ?? resolveClipboardCommand({ platform: options.platform, env: options.env })
  if (!command || command.length === 0) return undefined

  const [binary, ...args] = command
  if (!binary) return undefined

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const spawnProcess = options.spawn ?? spawnClipboard

  return new Promise<string | undefined>((resolve) => {
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined = undefined

    const finish = (value: string | undefined) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      resolve(value)
    }

    let child: ClipboardProcess
    try {
      child = spawnProcess(binary, args, { stdio: ["ignore", "pipe", "ignore"] })
    } catch {
      finish(undefined)
      return
    }

    const chunks: Buffer[] = []
    child.stdout?.on("data", (chunk) => {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk)
    })
    child.once("error", () => finish(undefined))
    child.once("close", (code) => {
      finish(code === 0 ? Buffer.concat(chunks).toString("utf8") : undefined)
    })

    timer = setTimeout(() => {
      try {
        child.kill("SIGKILL")
      } catch {
        // The process may already be gone.
      }
      finish(undefined)
    }, timeoutMs)
  })
}
