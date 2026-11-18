import type { Target } from "../domain/language.js"
import type { Options } from "../domain/options.js"
import { truncateSource } from "../domain/source.js"
import { resolveSource } from "./resolve-source.js"
import type { SourcePort, TranslationUi, TranslatorPort } from "./ports.js"

const MAX_ERROR_LENGTH = 500

function rawMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === "string") return error
  if (typeof error === "object" && error !== null) {
    const message = (error as { readonly message?: unknown }).message
    if (typeof message === "string") return message
  }
  return "Translation failed."
}

/** Errors become toast bodies, so collapse them into one bounded line. */
export function errorMessage(error: unknown, maxLength = MAX_ERROR_LENGTH): string {
  const message = rawMessage(error).replace(/\s+/g, " ").trim() || "Translation failed."
  if (message.length <= maxLength) return message
  return message.slice(0, Math.max(0, maxLength - 1)).trimEnd() + "…"
}

export interface TranslateDeps {
  readonly source: SourcePort
  readonly translator: TranslatorPort
  readonly ui: TranslationUi
  readonly options: Options
}

export interface Translate {
  run(target: Target): Promise<void>
  isRunning(): boolean
}

/**
 * One in-flight translation at a time. A second shortcut is rejected before it
 * can race a dialog against the first.
 */
export function createTranslate(deps: TranslateDeps): Translate {
  let running = false

  return {
    isRunning: () => running,

    async run(target) {
      if (running) {
        deps.ui.busy(target)
        return
      }

      running = true
      deps.ui.start(target)
      try {
        const resolved = await resolveSource(deps.source, deps.options.source, target)
        if (!resolved) return

        const { text, truncated } = truncateSource(resolved, deps.options.maxChars)
        const translation = await deps.translator.translate({ text, target })

        deps.ui.result({
          target,
          source: text,
          translation,
          truncated,
          showSource: deps.options.showSource,
        })
      } catch (error) {
        deps.ui.error(errorMessage(error))
      } finally {
        running = false
        deps.ui.finish()
      }
    },
  }
}
