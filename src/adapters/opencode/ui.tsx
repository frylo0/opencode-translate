import { createSignal, type Accessor } from "solid-js"
import type { TranslationUi } from "../../application/ports.js"
import { targetName, type Target } from "../../domain/language.js"
import type { TuiContext } from "./context.js"
import { DIALOG_SIZE } from "./dialog-layout.js"
import { ResultDialog } from "./result-dialog.js"

export interface TranslationUiHandle {
  readonly ui: TranslationUi
  /** Chip state, read by the prompt-footer slot. */
  readonly pending: Accessor<Target | undefined>
}

export function createTranslationUi(context: TuiContext): TranslationUiHandle {
  const [pending, setPending] = createSignal<Target | undefined>(undefined)

  const ui: TranslationUi = {
    start: (target) => setPending(target),
    finish: () => setPending(undefined),
    result: (result) => {
      // The host resets presentation options in `show`, so they must follow it.
      context.ui.dialog.show(() => <ResultDialog result={result} />)
      context.ui.dialog.set({ size: DIALOG_SIZE, centered: true })
    },
    error: (message) => {
      context.ui.toast.show({
        title: "Translate",
        message,
        variant: "error",
        duration: 5000,
      })
    },
    busy: (target) => {
      context.ui.toast.show({
        title: "Translate",
        message: `A translation to ${targetName(target)} is already running.`,
        variant: "info",
        duration: 2000,
      })
    },
  }

  return { ui, pending }
}
