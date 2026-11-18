import type { SourceMode } from "../domain/options.js"
import { normalizeSource } from "../domain/source.js"
import type { Target } from "../domain/language.js"
import type { SourcePort } from "./ports.js"

/**
 * Read failures are part of normal operation: xclip may be missing, a
 * selection may be gone. A failed source falls through to the next one.
 */
async function attempt(read: () => string | undefined | Promise<string | undefined>): Promise<string | undefined> {
  try {
    return normalizeSource(await read())
  } catch {
    return undefined
  }
}

/**
 * Resolution order:
 * - `auto`: selection → clipboard → prompt
 * - `selection`: selection → prompt
 * - `clipboard`: clipboard → prompt
 * - `prompt`: prompt only
 *
 * The prompt is always the final fallback, so a shortcut never silently does
 * nothing.
 */
export async function resolveSource(
  source: SourcePort,
  mode: SourceMode,
  target: Target,
): Promise<string | undefined> {
  if (mode === "auto" || mode === "selection") {
    const selection = await attempt(() => source.readSelection())
    if (selection) return selection
  }

  if (mode === "auto" || mode === "clipboard") {
    const clipboard = await attempt(() => source.readClipboard())
    if (clipboard) return clipboard
  }

  return normalizeSource(await source.ask(target))
}
