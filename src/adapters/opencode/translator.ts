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
  /** Test seam: waits between attempts that let the server warm its model catalog. */
  readonly wait?: (milliseconds: number) => Promise<void>
}

/**
 * `experimental.generate.text` resolves models against the global config
 * location, which OpenCode boots lazily. The first call into a cold server can
 * therefore report a model that exists as missing; once the location finishes
 * booting, the same call succeeds. These delays cover that warm-up.
 */
const MODEL_WARMUP_DELAYS_MS = [100, 200, 400, 800, 1_600, 3_200, 4_000] as const

const defaultWait = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds))

const MODEL_NOT_FOUND_NAMES = new Set([
  "ModelNotFoundError",
  "NoSuchModelError",
  "AI_NoSuchModelError",
])

/** A missing model, whether the promise client or an AI SDK provider reports it. */
function isModelNotFound(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false
  const record = error as Record<string, unknown>
  const name = record.name ?? record._tag
  if (typeof name === "string" && MODEL_NOT_FOUND_NAMES.has(name)) return true
  return typeof record.message === "string" && /(?:model not found|no such model)/i.test(record.message)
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

async function generateText(
  deps: TranslatorDeps,
  prompt: string,
  model: ModelRef | undefined,
): Promise<GenerateTextResponse | undefined> {
  const generate = () =>
    deps.client.experimental.generate.text(model ? { prompt, model } : { prompt })
  const wait = deps.wait ?? defaultWait

  for (let attempt = 0; ; attempt++) {
    try {
      return await generate()
    } catch (error) {
      const delay = MODEL_WARMUP_DELAYS_MS[attempt]
      if (delay === undefined || !isModelNotFound(error)) throw error
      await wait(delay)
    }
  }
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
        const response = await generateText(deps, prompt, model)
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
