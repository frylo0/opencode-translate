import { Plugin } from "@opencode/plugin/tui"
import type { SourcePort } from "../../application/ports.js"
import { createTranslate } from "../../application/translate.js"
import { TARGETS, targetBadge, type Target } from "../../domain/language.js"
import { DEFAULT_TIMEOUT_MS, normalizeOptions } from "../../domain/options.js"
import { readClipboard } from "../infrastructure/clipboard.js"
import { resolveClipboardCommand } from "../infrastructure/clipboard-command.js"
import type { TuiContext } from "./context.js"
import { readRendererSelection } from "./selection.js"
import { createTranslator } from "./translator.js"
import { createTranslationUi } from "./ui.js"

function createSource(context: TuiContext, command: readonly string[] | undefined): SourcePort {
  return {
    readSelection: () => readRendererSelection(context.renderer),
    readClipboard: () => readClipboard({ command, timeoutMs: DEFAULT_TIMEOUT_MS }),
    ask: (target: Target) =>
      context.ui.dialog.prompt({
        title: TARGETS[target].title,
        placeholder: "Paste or type the text to translate",
      }),
  }
}

export default Plugin.define({
  id: "opencode-translate.tui",

  setup(context) {
    const options = normalizeOptions(context.options)
    const clipboardCommand = options.clipboardCommand ?? resolveClipboardCommand()
    const { ui, pending } = createTranslationUi(context)

    const translator = createTranslator({
      client: context.client,
      currentModel: () => context.ui.model.current(),
      currentRoute: () => context.ui.router.current(),
    })

    const translate = createTranslate({
      source: createSource(context, clipboardCommand),
      translator,
      ui,
      options,
    })

    // The slot exists only inside a session; on the home screen the chip has
    // nowhere to render and the dialog appears on its own.
    context.ui.slot({
      append: "prompt.footer.status",
      render: () => {
        const target = pending()
        if (!target || context.ui.router.current().type !== "session") return null
        return <text fg={context.theme.text.muted}>{`→ ${targetBadge(target)}`}</text>
      },
    })

    context.keymap.layer(() => ({
      mode: "global",
      priority: 10,
      commands: [
        {
          id: "opencode-translate.to-russian",
          title: "Translate to Russian",
          group: "Translate",
          bind: "alt+t",
          palette: true,
          run: () => translate.run("ru"),
        },
        {
          id: "opencode-translate.to-english",
          title: "Translate to English",
          group: "Translate",
          bind: "alt+shift+t",
          palette: true,
          run: () => translate.run("en"),
        },
      ],
      bindings: ["opencode-translate.to-russian", "opencode-translate.to-english"],
    }))
  },
})
