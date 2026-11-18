import { buildPrompt } from "../../domain/prompt.js"
import type { TranslationRequest, TranslatorPort } from "../../application/ports.js"

export interface ModelSelection {
  readonly providerID: string
  readonly modelID: string
  readonly variant?: string
}

/** The API calls the model id `id`; the TUI calls it `modelID`. */
export interface ModelRef {
  readonly id: string
  readonly providerID: string
  readonly variant?: string
}

export interface RouteLike {
  readonly type: string
  readonly sessionID?: string
}

export interface GenerateTextRequest {
  readonly prompt: string
  readonly model?: ModelRef
}

export interface GenerateTextResponse {
  readonly text?: string
  readonly data?: {
    readonly text?: string
  }
}

/**
 * Structural subset of the OpenCode client used here. Keeping the port narrow
 * lets tests fake generation without constructing the whole SDK client.
 */
export interface TranslationClient {
  readonly experimental: {
    readonly generate: {
      readonly text: (input: GenerateTextRequest) => Promise<GenerateTextResponse | undefined>
    }
  }
  readonly session?: {
    readonly generate?: (input: {
      readonly sessionID: string
      readonly prompt: string
    }) => Promise<GenerateTextResponse | undefined>
  }
}

export interface TranslatorDeps {
  readonly client: TranslationClient
  readonly currentModel: () => ModelSelection | undefined
  readonly currentRoute: () => RouteLike
}

export function toModelRef(selection: ModelSelection | undefined): ModelRef | undefined {
  if (!selection) return undefined
  return {
    id: selection.modelID,
    providerID: selection.providerID,
    ...(selection.variant ? { variant: selection.variant } : {}),
  }
}

function statusOf(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined
  const record = error as Record<string, unknown>
  const response = typeof record.response === "object" && record.response !== null
    ? (record.response as Record<string, unknown>)
    : undefined
  const status = record.status ?? record.statusCode ?? response?.status
  return typeof status === "number" ? status : undefined
}

/**
 * Only an unavailable generation route should trigger the session fallback.
 * A model error or a network failure must surface as-is.
 */
export function isUnavailableEndpoint(error: unknown): boolean {
  const status = statusOf(error)
  if (status === 404 || status === 405 || status === 501) return true

  const message = error instanceof Error ? error.message : typeof error === "string" ? error : ""
  if (/\b(?:404|405|501)\b/.test(message)) return true
  return /(?:experimental|generate)[^]{0,80}(?:not found|unsupported|not supported|not implemented)/i.test(
    message,
  )
}

/** Accept both the unwrapped client result and a `{ data: { text } }` envelope. */
export function extractTranslationText(response: GenerateTextResponse | undefined): string {
  const text =
    typeof response?.text === "string"
      ? response.text
      : typeof response?.data?.text === "string"
        ? response.data.text
        : undefined

  if (text === undefined || text.trim().length === 0) {
    throw new Error("The translation model returned no text.")
  }
  return text
}

function sessionGenerate(
  deps: TranslatorDeps,
  prompt: string,
): Promise<GenerateTextResponse | undefined> | undefined {
  const route = deps.currentRoute()
  if (route.type !== "session" || !route.sessionID) return undefined
  const generate = deps.client.session?.generate
  return generate?.({ sessionID: route.sessionID, prompt })
}

/**
 * Translate with the model the TUI already has selected. The stateless
 * generation route does not touch session history; `session.generate` is only
 * used when that route is missing.
 */
export function createTranslator(deps: TranslatorDeps): TranslatorPort {
  return {
    async translate({ text, target }: TranslationRequest) {
      const prompt = buildPrompt(target, text)
      const model = toModelRef(deps.currentModel())

      try {
        const response = await deps.client.experimental.generate.text(model ? { prompt, model } : { prompt })
        return extractTranslationText(response)
      } catch (error) {
        if (!isUnavailableEndpoint(error)) throw error
        const fallback = sessionGenerate(deps, prompt)
        if (!fallback) throw error
        return extractTranslationText(await fallback)
      }
    },
  }
}
