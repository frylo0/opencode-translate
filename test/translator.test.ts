import { describe, expect, it } from "vitest"
import {
  createTranslator,
  extractTranslationText,
  isUnavailableEndpoint,
  toModelRef,
  type GenerateTextRequest,
  type GenerateTextResponse,
  type ModelSelection,
  type RouteLike,
  type TranslationClient,
} from "../src/adapters/opencode/translator.js"

interface HarnessOptions {
  readonly reply?: GenerateTextResponse
  readonly fail?: Error
  /** Failures raised before the first successful generation, in order. */
  readonly failures?: readonly Error[]
  readonly sessionReply?: GenerateTextResponse
  readonly model?: ModelSelection
  readonly route?: RouteLike
}

function harness(options: HarnessOptions = {}) {
  const calls: GenerateTextRequest[] = []
  const sessionCalls: Array<{ readonly sessionID: string; readonly prompt: string }> = []
  const waits: number[] = []
  const failures = [...(options.failures ?? [])]

  const client: TranslationClient = {
    experimental: {
      generate: {
        text: async (input) => {
          calls.push(input)
          const failure = failures.shift()
          if (failure) throw failure
          if (options.fail) throw options.fail
          return options.reply ?? { text: "translated" }
        },
      },
    },
    session: {
      generate: async (input) => {
        sessionCalls.push(input)
        return options.sessionReply ?? { text: "from session" }
      },
    },
  }

  const translator = createTranslator({
    client,
    currentModel: () => options.model,
    currentRoute: () => options.route ?? { type: "home" },
    wait: async (milliseconds) => {
      waits.push(milliseconds)
    },
  })

  return { translator, calls, sessionCalls, waits }
}

function modelNotFound(modelID = "m"): Error {
  return Object.assign(new Error(`Model not found: p/${modelID}`), {
    name: "ModelNotFoundError",
    _tag: "ModelNotFoundError",
    providerID: "p",
    modelID,
  })
}

describe("toModelRef", () => {
  it("maps the TUI's modelID to the API's id", () => {
    expect(toModelRef({ providerID: "p", modelID: "m", variant: "high" })).toEqual({
      id: "m",
      providerID: "p",
      variant: "high",
    })
  })

  it("omits an absent variant and an absent selection", () => {
    expect(toModelRef({ providerID: "p", modelID: "m" })).toEqual({ id: "m", providerID: "p" })
    expect(toModelRef(undefined)).toBeUndefined()
  })
})

describe("isUnavailableEndpoint", () => {
  it("recognizes a missing route", () => {
    expect(isUnavailableEndpoint(Object.assign(new Error("missing"), { status: 404 }))).toBe(true)
    expect(isUnavailableEndpoint(new Error("POST /api/experimental/generate/text returned 404"))).toBe(true)
  })

  it("does not treat other failures as a missing route", () => {
    expect(isUnavailableEndpoint(Object.assign(new Error("provider down"), { status: 503 }))).toBe(false)
    expect(isUnavailableEndpoint(new Error("model not found"))).toBe(false)
    expect(isUnavailableEndpoint("network error")).toBe(false)
  })
})

describe("extractTranslationText", () => {
  it("accepts both response shapes", () => {
    expect(extractTranslationText({ text: "a" })).toBe("a")
    expect(extractTranslationText({ data: { text: "b" } })).toBe("b")
  })

  it("rejects an empty or missing translation", () => {
    expect(() => extractTranslationText(undefined)).toThrow("returned no text")
    expect(() => extractTranslationText({})).toThrow("returned no text")
    expect(() => extractTranslationText({ text: "  \n" })).toThrow("returned no text")
  })
})

describe("createTranslator", () => {
  it("sends the target language and the session's model", async () => {
    const { translator, calls } = harness({
      model: { providerID: "polza", modelID: "deepseek", variant: "high" },
    })

    await translator.translate({ text: "hola", target: "ru" })

    expect(calls).toHaveLength(1)
    expect(calls[0]?.prompt).toContain("into Russian")
    expect(calls[0]?.prompt).toContain("<source_text>\nhola\n</source_text>")
    expect(calls[0]?.model).toEqual({ id: "deepseek", providerID: "polza", variant: "high" })
  })

  it("omits the model when nothing is selected", async () => {
    const { translator, calls } = harness()
    await translator.translate({ text: "hola", target: "en" })
    expect(calls[0]).not.toHaveProperty("model")
    expect(calls[0]?.prompt).toContain("into English")
  })

  it("returns the stateless result", async () => {
    const { translator, sessionCalls } = harness({ reply: { data: { text: "hola" } } })
    await expect(translator.translate({ text: "hello", target: "en" })).resolves.toBe("hola")
    expect(sessionCalls).toHaveLength(0)
  })

  it("falls back to session generation when the route is unavailable", async () => {
    const fail = Object.assign(new Error("not found"), { status: 404 })
    const { translator, sessionCalls } = harness({
      fail,
      route: { type: "session", sessionID: "ses_1" },
      sessionReply: { text: "fallback" },
    })

    await expect(translator.translate({ text: "hola", target: "ru" })).resolves.toBe("fallback")
    expect(sessionCalls).toHaveLength(1)
    expect(sessionCalls[0]?.sessionID).toBe("ses_1")
    expect(sessionCalls[0]?.prompt).toContain("into Russian")
  })

  it("rethrows the original error when no session can take the fallback", async () => {
    const fail = Object.assign(new Error("not found"), { status: 404 })
    const { translator, sessionCalls } = harness({ fail, route: { type: "home" } })

    await expect(translator.translate({ text: "hola", target: "ru" })).rejects.toBe(fail)
    expect(sessionCalls).toHaveLength(0)
  })

  it("does not fall back for an ordinary failure", async () => {
    const fail = Object.assign(new Error("provider down"), { status: 503 })
    const { translator, sessionCalls } = harness({
      fail,
      route: { type: "session", sessionID: "ses_1" },
    })

    await expect(translator.translate({ text: "hola", target: "ru" })).rejects.toBe(fail)
    expect(sessionCalls).toHaveLength(0)
  })

  it("retries while the server warms the model catalog", async () => {
    const noSuchModel = Object.assign(new Error("No such languageModel: m"), {
      name: "AI_NoSuchModelError",
    })
    const { translator, calls, waits } = harness({
      failures: [modelNotFound("m"), noSuchModel],
      reply: { text: "warm" },
      model: { providerID: "p", modelID: "m" },
    })

    await expect(translator.translate({ text: "hola", target: "ru" })).resolves.toBe("warm")
    expect(calls).toHaveLength(3)
    expect(waits).toEqual([100, 200])
    expect(calls[2]?.model).toEqual({ id: "m", providerID: "p" })
  })

  it("gives up after the warm-up window", async () => {
    const failures = Array.from({ length: 8 }, () => modelNotFound("m"))
    const { translator, calls, waits } = harness({
      failures,
      model: { providerID: "p", modelID: "m" },
    })

    await expect(translator.translate({ text: "hola", target: "ru" })).rejects.toMatchObject({
      name: "ModelNotFoundError",
    })
    expect(calls).toHaveLength(8)
    expect(waits).toEqual([100, 200, 400, 800, 1_600, 3_200, 4_000])
  })

  it("does not retry failures other than a missing model", async () => {
    const fail = Object.assign(new Error("provider down"), { name: "ProviderRequestError" })
    const { translator, calls, waits } = harness({
      failures: [fail],
      model: { providerID: "p", modelID: "m" },
    })

    await expect(translator.translate({ text: "hola", target: "ru" })).rejects.toBe(fail)
    expect(calls).toHaveLength(1)
    expect(waits).toEqual([])
  })
})
