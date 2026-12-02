import type { TranslatorPort } from "../../application/ports.js";
export interface ModelSelection {
    readonly providerID: string;
    readonly modelID: string;
    readonly variant?: string;
}
/** The API calls the model id `id`; the TUI calls it `modelID`. */
export interface ModelRef {
    readonly id: string;
    readonly providerID: string;
    readonly variant?: string;
}
export interface RouteLike {
    readonly type: string;
    readonly sessionID?: string;
}
export interface GenerateTextRequest {
    readonly prompt: string;
    readonly model?: ModelRef;
}
export interface GenerateTextResponse {
    readonly text?: string;
    readonly data?: {
        readonly text?: string;
    };
}
/**
 * Structural subset of the OpenCode client used here. Keeping the port narrow
 * lets tests fake generation without constructing the whole SDK client.
 */
export interface TranslationClient {
    readonly experimental: {
        readonly generate: {
            readonly text: (input: GenerateTextRequest) => Promise<GenerateTextResponse | undefined>;
        };
    };
    readonly session?: {
        readonly generate?: (input: {
            readonly sessionID: string;
            readonly prompt: string;
        }) => Promise<GenerateTextResponse | undefined>;
    };
}
export interface TranslatorDeps {
    readonly client: TranslationClient;
    readonly currentModel: () => ModelSelection | undefined;
    readonly currentRoute: () => RouteLike;
    /** Test seam: waits between attempts that let the server warm its model catalog. */
    readonly wait?: (milliseconds: number) => Promise<void>;
}
export declare function toModelRef(selection: ModelSelection | undefined): ModelRef | undefined;
/**
 * Only an unavailable generation route should trigger the session fallback.
 * A model error or a network failure must surface as-is.
 */
export declare function isUnavailableEndpoint(error: unknown): boolean;
/** Accept both the unwrapped client result and a `{ data: { text } }` envelope. */
export declare function extractTranslationText(response: GenerateTextResponse | undefined): string;
/**
 * Translate with the model the TUI already has selected. The stateless
 * generation route does not touch session history; `session.generate` is only
 * used when that route is missing.
 */
export declare function createTranslator(deps: TranslatorDeps): TranslatorPort;
