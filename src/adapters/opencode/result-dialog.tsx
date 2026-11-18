import { usePlugin } from "@opencode/plugin/tui"
import { TextAttributes } from "@opentui/core"
import type { TranslationResult } from "../../application/ports.js"
import {
  DIALOG_PADDING_X,
  SOURCE_PADDING_X,
  planDialog,
  type PanelPlan,
} from "./dialog-layout.js"

/**
 * The translation, and the only bordered block in the dialog: an accent border,
 * a raised background and bright text. It also owns keyboard focus, so wheel
 * and arrow keys scroll it when the text does not fit.
 */
function ResultPanel(props: { readonly translation: string; readonly plan: PanelPlan }) {
  const theme = usePlugin().theme.surface("dialog")

  return (
    <box
      flexDirection="column"
      width="100%"
      border
      borderStyle="rounded"
      borderColor={theme.hue.accent[500]}
      backgroundColor={theme.background.raised.high}
      paddingX={2}
      paddingY={1}
    >
      <scrollbox
        height={props.plan.lines}
        focused={props.plan.scrolls}
        verticalScrollbarOptions={{ visible: false }}
        horizontalScrollbarOptions={{ visible: false }}
      >
        <text fg={theme.text.base} wrapMode="word" width="100%">
          {props.translation}
        </text>
      </scrollbox>
    </box>
  )
}

/**
 * Google Translate, stacked vertically: the dimmed source as plain text, the
 * translation right below it in the one accented panel. The source is inset to
 * line up with the result's text and capped to a few lines, so it reads as a
 * hint rather than a second pane.
 */
export function ResultDialog(props: { readonly result: TranslationResult }) {
  const context = usePlugin()
  const theme = context.theme.surface("dialog")
  const plan = planDialog({
    rendererWidth: context.renderer.width,
    rendererHeight: context.renderer.height,
    showSource: props.result.showSource,
    source: props.result.source,
    translation: props.result.translation,
  })

  return (
    <box flexDirection="column" width="100%" gap={1} paddingX={DIALOG_PADDING_X} paddingBottom={1}>
      <box flexDirection="row" justifyContent="space-between" gap={2}>
        <text fg={theme.text.base} attributes={TextAttributes.BOLD}>
          Translate
        </text>
        <text fg={theme.text.faint}>
          {plan.result.scrolls ? "scroll · esc close" : "esc close"}
        </text>
      </box>
      {plan.source ? (
        <box width="100%" paddingX={SOURCE_PADDING_X}>
          <scrollbox
            width="100%"
            height={plan.source.lines}
            verticalScrollbarOptions={{ visible: false }}
            horizontalScrollbarOptions={{ visible: false }}
          >
            <text fg={theme.text.muted} wrapMode="word" width="100%">
              {props.result.source}
            </text>
          </scrollbox>
        </box>
      ) : null}
      <ResultPanel translation={props.result.translation} plan={plan.result} />
    </box>
  )
}
