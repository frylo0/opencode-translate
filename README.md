# opencode-translate

Translate text with the model the current OpenCode session is already using.
Select text, press a shortcut, and read the translation in a modal. Nothing is
written to the conversation.

A TUI plugin for OpenCode 2.3 and newer.

## Behavior

| Shortcut | Target |
| --- | --- |
| `alt+t` | Russian |
| `alt+shift+t` | English |

1. The renderer selection is tried first.
2. Then the platform clipboard (1s timeout).
3. Then an input dialog asks for the text.

A `→ RU` / `→ EN` chip appears in the prompt footer while the model works. The
result opens in a centered modal: the source above as dimmed plain text, the
translation below in a single accent-bordered block. `esc` closes it. Text that
does not fit scrolls, and the result block keeps keyboard focus.

Translation is stateless: it calls `experimental.generate.text` with the
session's selected model, so no message is added to the session. If that
experimental route is unavailable and a session is open, it falls back to
`session.generate`.

OpenCode resolves `experimental.generate.text` against a lazily booted model
catalog. The first call on a cold server can therefore report the currently
selected model as missing; the plugin retries briefly instead of showing that
error.

Pressing a shortcut while a translation is running is ignored, so two dialogs
can never race.

## Install

Add the package to `~/.config/opencode/cli.json`:

```jsonc
{
  "plugins": [
    {
      "package": "./plugins/opencode-translate",
      "options": {
        "source": "auto",
        "maxChars": 8000
      }
    }
  ]
}
```

TUI-only plugins belong in `cli.json`, not `opencode.jsonc`.

The default bindings are built into the commands. Override them by command id:

```jsonc
{
  "keybinds": {
    "opencode-translate.to-russian": "alt+t",
    "opencode-translate.to-english": "alt+shift+t"
  }
}
```

## Options

| Option | Default | Meaning |
| --- | --- | --- |
| `source` | `"auto"` | `auto`, `selection`, `clipboard`, or `prompt` |
| `maxChars` | `8000` | Longer input is cut and marked in the dialog |
| `clipboardCommand` | auto | Clipboard reader as an argv array |
| `showSource` | `true` | Show the dimmed source above the translation |

`auto` reads selection → clipboard → prompt. A named mode prefers that source
and still falls back to the prompt, so a shortcut never silently does nothing.

Auto clipboard command:

| Platform | Command |
| --- | --- |
| Linux Wayland (`WAYLAND_DISPLAY`) | `wl-paste --no-newline --type text` |
| Linux X11 (`DISPLAY`) | `xclip -selection clipboard -o` |
| macOS | `pbpaste` |
| Windows | `powershell -NoProfile -Command Get-Clipboard` |

If the helper is missing, exits non-zero, or hangs, the input dialog opens.

## Development

```sh
npm install
npm test          # vitest
npm run lint      # eslint
npm run typecheck # tsc
npm run build     # vite + declaration files
npm run check     # typecheck + lint + test + build
```

OpenCode loads the built `dist/tui.js` through the `./tui` package export, so
run `npm run build` after changing source. The build externalizes
`@opencode/plugin`, `@opentui/solid` and `solid-js`, which the host provides at
runtime.

### Architecture

Hexagonal, with dependencies pointing inward:

```text
src/
  domain/          pure language, prompt, source and option rules
  application/     use case and ports (source, translator, UI)
  adapters/
    opencode/      composition root, JSX dialog, chip, client translator
    infrastructure/clipboard command and process reader
  tui.tsx          TUI entrypoint
test/              unit tests for every layer
```

The domain has no imports outside `src/domain`; the use case depends only on
ports; adapters implement the ports and are wired once in
`adapters/opencode/plugin.tsx`.
