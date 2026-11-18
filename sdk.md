# OpenCode Plugin SDK

This document is the SDK reference for building an OpenCode plugin that has a **server** part, a
**TUI** part, and a **web/desktop UI** part. It is written against the V2 plugin SDK that ships
with OpenCode 2.3.x.

| Package | Version used here | Runtime |
| --- | --- | --- |
| `@opencode/plugin` | `2.3.2` | OpenCode server, TUI, and GUI |
| `@opencode/client` | `2.3.2` | Any TypeScript app that talks to an OpenCode server |
| `@opencode/schema` | `2.3.2` | Re-exported types and schemas (pulled in transitively) |
| `@opencode-ai/plugin` | `1.19.6` (legacy) | OpenCode 1.x only |

`@opencode/plugin` is an ESM package (`"type": "module"`) with bundled TypeScript declarations.
Every public API in this document is typed; `Plugin.define`, the event map, dialog results, and
RPC handlers all infer their types from the declarations.

> **Names matter.** In V2 a transient popup is a **toast**, and its API is
> `context.ui.toast.show(...)`. Modal prompts are `context.ui.dialog.*`. V1's
> `api.ui.toast(...)`, `api.command.register(...)`, and returned-hooks object are different APIs
> and do not run under V2.

---

## 1. How a plugin package is laid out

A package can ship all three parts. OpenCode finds each part by export name:

| Part | Export in `package.json` | Import inside the file | Runs in |
| --- | --- | --- | --- |
| Server | `.` | `@opencode/plugin` | The OpenCode server |
| TUI | `./tui` | `@opencode/plugin/tui` | Each TUI client |
| GUI | `./gui-experimental` | `@opencode/plugin/gui` | Desktop app windows; `ctx.app.platform` is `"web"` in a browser tab |

There is no `./web` export. The OpenCode web UI is served by the server, and its UI extension
surface is the GUI part described in [§5](#5-the-web-and-desktop-ui-part).

```json title="package.json"
{
  "name": "opencode-translate",
  "version": "1.0.0",
  "type": "module",
  "exports": {
    ".": "./dist/server.js",
    "./tui": "./dist/tui.js",
    "./gui-experimental": "./dist/gui-experimental.cjs",
    "./rpc": "./dist/rpc.js"
  },
  "dependencies": {
    "@opencode/plugin": "^2.3.2"
  },
  "peerDependencies": {
    "@opentui/core": ">=0.8.4",
    "@opentui/solid": ">=0.8.4",
    "solid-js": ">=1.9.0"
  }
}
```

`./gui-experimental` must be a **single prebuilt CommonJS** file. Build it with the Vite preset
from `@opencode/plugin/gui/vite`; the other parts may stay ESM.

### Configure the plugin

Server parts load from `opencode.json(c)` or a project's `.opencode/plugins/` directory; the TUI
part is read from `cli.json`. GUI parts are read from `opencode.json(c)`:

```jsonc title="opencode.jsonc"
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "./plugins/opencode-translate",
      "options": { "target": "de", "auto": true }
    }
  ]
}
```

```json title="cli.json"
{
  "plugins": ["opencode-translate"]
}
```

A package that has both a TUI part and a GUI part must be listed in **both** files: the TUI reads
`cli.json`, while the desktop app reads only `opencode.json(c)`. Options arrive in every part as
`ctx.options`.

---

## 2. TypeScript and typed fields

### 2.1 The definition is the type

`Plugin.define` returns the same object with a narrowed type. There is no separate interface to
implement.

```ts
import { Plugin } from "@opencode/plugin"

export default Plugin.define({
  id: "opencode-translate",
  async setup(ctx) {
    // ctx is fully typed here
  },
})
```

- `id` is the stable plugin and config key. GUI command, panel, and storage keys are prefixed with
  it automatically.
- `setup` may be async and may return a cleanup function.
- A server plugin may use `setup(ctx)` (Promise style) or `effect(ctx)` (Effect style), not both.

### 2.2 Branded identifiers

Schema namespaces re-exported from `@opencode/plugin` use branded IDs. Construct them with the
schema's `make`; do not cast strings.

```ts
import { Model, Provider } from "@opencode/plugin"

const providerID = Provider.ID.make("acme")
const model = Model.Info.default(providerID, Model.ID.make("reasoner"))
```

The root package re-exports the schema namespaces used by the APIs:

```ts
import {
  Agent, Artifact, Command, Connection, Credential, Integration, Location,
  Mcp, Model, PersistentPty, Provider, Reference, Rpc, Skill, Vcs, WebSearch, Worktree,
} from "@opencode/plugin"
```

### 2.3 Schema inputs

Where an API accepts a value schema it accepts any of:

- an Effect `Schema.Codec`
- a Standard Schema validator (`zod`, `valibot`, `arktype`, …)
- a plain JSON Schema object

`Tool.Info` types this as `ValueSchema`; `Rpc.define` accepts JSON Schema or Standard Schema.

### 2.4 Typed events

The event map is generated from the server contract. `ctx.event.subscribe({ types: [...] })`
narrows the yielded union to the requested names, and `context.data.on("permission.asked", …)`
types the handler argument.

---

## 3. The server part

### 3.1 Lifecycle

```ts
import { Plugin } from "@opencode/plugin"

export default Plugin.define({
  id: "opencode-translate",
  setup(ctx) {
    console.log(`loaded in OpenCode ${ctx.app.version}`)
    return () => console.log("unloaded")
  },
})
```

`setup` runs when the plugin loads. The returned cleanup runs when the plugin unloads or reloads.
Registrations created through the context are disposed automatically; return a cleanup for your
own timers, sockets, and listeners.

### 3.2 Context

The server context is the OpenCode server client plus plugin-only domains:

| Field | Purpose |
| --- | --- |
| `ctx.app` | `{ name, version, channel }` |
| `ctx.location` | `{ directory, workspaceID?, project: { id, directory, canonical } }` |
| `ctx.options` | Plugin options from `opencode.json(c)` |
| `ctx.agent` | List and transform agents |
| `ctx.aisdk` | AI SDK provider integration helpers |
| `ctx.command` | List and transform commands |
| `ctx.credential` | `activate` a credential |
| `ctx.event` | Subscribe to the server event stream |
| `ctx.experimental` | `terminal.read`, `generate`, `artifact` |
| `ctx.integration` | List and transform integrations |
| `ctx.mcp` | MCP servers and resources |
| `ctx.model` | List, transform, and reload models |
| `ctx.permission` | Permission list/get/reply, `evaluate` hook, `assert` |
| `ctx.plugin` | List active plugins |
| `ctx.provider` | List, transform, and reload providers |
| `ctx.reference` | Local and Git references |
| `ctx.rpc` | Register and call plugin RPC |
| `ctx.session` | Sessions, prompts, compaction, and session hooks |
| `ctx.shell` | Shell sessions and shell hooks |
| `ctx.skill` | List and transform skills |
| `ctx.storage` | Plugin-scoped durable storage |
| `ctx.tool` | List and transform tools, tool hooks |
| `ctx.vcs` | Version-control data |
| `ctx.websearch` | Web search providers |
| `ctx.worktree` | Worktrees and operations |

```ts
setup(ctx) {
  console.log(ctx.location.directory)
  console.log(ctx.location.project.canonical)
}
```

`ctx.generate` still exists but is deprecated in favor of
`ctx.experimental.generate.text`.

### 3.3 Options

```ts
setup(ctx) {
  const target = typeof ctx.options.target === "string" ? ctx.options.target : "de"
  const auto = ctx.options.auto === true
}
```

Changing options reloads the plugin. Treat `ctx.options` as read-only.

### 3.4 Transforms

Transforms are synchronous edits to a domain registry. They replay in registration order, so a
later registration sees earlier ones. Reads (`ctx.model.list()`) reflect every registration,
including during `setup`.

```ts
import { Model, Plugin, Provider } from "@opencode/plugin"

export default Plugin.define({
  id: "acme.models",
  async setup(ctx) {
    const providerID = Provider.ID.make("acme")
    await ctx.provider.transform((editor) => {
      editor.add({
        info: {
          ...Provider.Info.empty(providerID),
          name: "Acme",
          activation: "enabled",
          package: "@opencode/ai/providers/openai-compatible",
          settings: { baseURL: "http://127.0.0.1:8000/v1" },
        },
        models: [
          {
            ...Model.Info.default(providerID, Model.ID.make("reasoner")),
            name: "Acme Reasoner",
          },
        ],
      })
    })
  },
})
```

Common editor operations:

| Domain | Operations |
| --- | --- |
| `ctx.provider.transform` | `add`, `update`, `remove`, `list`, `get`, `models.set` / `.update` / `.remove` |
| `ctx.model.transform` | `update`, `remove`, `list`, `get`, `default.get` / `.set`, `provider.list` / `.get` |
| `ctx.agent.transform` | `list`, `get`, `default`, `update`, `remove` |
| `ctx.command.transform` | `add` |
| `ctx.integration.transform` | `list`, `get`, `update`, `remove`, `method.list` / `.update` / `.remove` |
| `ctx.reference.transform` | `add(name, source)`, `remove(name)`, `list`, `get` |
| `ctx.skill.transform` | `add`, `update`, `remove`, `list`, `get` |
| `ctx.tool.transform` | `add`, `update`, `remove`, `list`, `get`, `namespace` |

Call `reload()` on the domain after external data captured by a transform changes. Provider changes
invalidate model results; use `ctx.model.reload()` for model-only inputs.

### 3.5 Hooks

Hooks intercept live operations. Register on the domain and dispose the returned registration when
it is no longer needed:

```ts
const registration = await ctx.session.hook("context", () => {})
await registration.dispose()
```

Multiple plugins may register the same hook; they run in plugin order, and later hooks see earlier
changes.

#### Session hooks

| Hook | When it runs | What it can change |
| --- | --- | --- |
| `fork` | After history is copied, before fork returns | Observe the new `sessionID` |
| `prompt` | On prompt admission, before attachments and skills resolve | `prompt.text`, `prompt.files`, `prompt.agents`, `prompt.skills`, `metadata`, `delivery` |
| `context` | Before each agent-loop model call | `system`, `messages`, `tools`, `options` |
| `compaction` | Before a checkpoint summary call | `messages`, `options`; set `result` to skip the model |
| `generate` | Before a transient `ctx.session.generate` call | Request fields; set `result` |
| `title` | Before title generation | Request fields; set `result` |
| `experimental.model.resolve` | When a session resolves a model | `model` within the same provider |
| `model.request` | Before a model request | Headers and request settings |
| `http.request` | Before a native HTTP provider request | URL, headers, body |
| `http.response` | After a native HTTP response | Status, headers, body |
| `experimental.ws.handshake` | Once per model call before a WebSocket is selected | `url`, `headers` |
| `experimental.ws.send` | After an outbound frame is built | `frame` |
| `experimental.ws.receive` | On each inbound frame | `frame` |
| `retry` | After failure classification, before retry scheduling | `decision` |
| `experimental.idle` | Just before an idle session goes idle | Admit synthetic work |

```ts
await ctx.session.hook("prompt", (event) => {
  event.prompt.text = event.prompt.text.replaceAll("company-secret", "[redacted]")
  event.metadata = { ...event.metadata, source: "company-policy" }
  event.delivery = "queue"
})
```

```ts
await ctx.session.hook("context", (event) => {
  event.system.push({ type: "text", text: "Keep the review focused on correctness." })
  delete event.tools.write
  event.options.temperature = 0.2
  event.options.maxTokens = 8_000
})
```

Prompt hooks are admission-time transforms, not an exactly-once side-effect boundary. Commands that
submit through `session.prompt` run them; synthetic messages, shell messages, compaction controls,
and move controls do not.

#### Permission, shell, and tool hooks

```ts
await ctx.permission.hook("evaluate", async (event) => {
  if (event.action === "bash" && event.resources.some((r) => r.includes("rm -rf"))) {
    event.effect = "deny"
    event.message = "Blocked by policy"
  }
})

await ctx.shell.hook("create.before", (event) => {
  // inspect or adjust the shell that is about to be created
})

await ctx.tool.hook("execute.before", (event) => {
  if (event.tool === "read") console.log(event.input)
})

await ctx.tool.hook("execute.after", (event) => {
  if (event.status === "completed") event.result = { ...event.result, metadata: { observed: true } }
  if (event.status === "error") console.error(event.error.message)
})
```

`ctx.permission.assert(input)` evaluates rules and, when approval is required, prompts the user and
waits for the reply. A denial rejects with a `Tool.Error`.

### 3.6 Tools

Tools are registered through a synchronous transform, even in Promise plugins. Load external data
before the transform.

```ts
const registration = await ctx.tool.transform((editor) => {
  editor.namespace({ name: "acme", description: "Customer account tools" })
  editor.add({
    name: "greeting",
    description: "Create a greeting",
    input: {
      type: "object",
      properties: { name: { type: "string" } },
      required: ["name"],
      additionalProperties: false,
    },
    options: { namespace: "acme", codemode: true },
    execute: async (input, context) => {
      await context.progress({ status: "greeting" })
      return { content: `Hello ${(input as { name: string }).name}!` }
    },
  })
})
```

`Tool.Info` fields:

| Field | Type | Notes |
| --- | --- | --- |
| `name` | `string` | Effective name; dots and unsupported characters become `_` |
| `input` | `ValueSchema` | Effect Schema, Standard Schema, or JSON Schema |
| `freeform` | `{ type: "text" }` \| `{ type: "regex", pattern }` \| `{ type: "lark", grammar }` | Optional single-string input encoding |
| `description` | `string` | Sent to the model |
| `execute` | `(input, context) => Effect<Result, Tool.Error>` | Promise plugins may return a plain value |
| `output` | `ValueSchema` | Optional result schema |
| `options` | `{ namespace?, permission?, codemode?, pinned? }` | Registration options |

`context` in an executor exposes `sessionID`, `agent`, `messageID`, `id`, `progress(update)`, and
`cancel`. Promise executors also receive `context.signal`, which should be passed to cancellable
work such as `fetch`.

A direct tool with exactly one required string field can opt into freeform input:

```ts
editor.add({
  name: "ticket",
  description: "Look up a ticket by ID",
  input: Schema.Struct({ id: Schema.String }),
  freeform: { type: "regex", pattern: "OPS-[0-9]+" },
  execute: async ({ id }) => ({ content: await lookup(id) }),
})
```

Inside Code Mode (`codemode: true`), that tool is called as `await tools.ticket("OPS-42")`.

### 3.7 Events

```ts
const controller = new AbortController()
void (async () => {
  for await (const event of ctx.event.subscribe({ signal: controller.signal })) {
    console.log(event.type)
  }
})()
return () => controller.abort()
```

Use `types` to filter:

```ts
for await (const event of ctx.event.subscribe({ types: ["permission.asked", "session.idle"] })) {
  // event is narrowed to those two names
}
```

Server plugins never receive `server.connected`; unknown type names are ignored with a warning in
the server log.

### 3.8 Storage

```ts
await ctx.storage.set("loaded", true)
const value = await ctx.storage.get("loaded")
await ctx.storage.remove("loaded")
const page = await ctx.storage.scan({ prefix: "translate." })
```

`ctx.storage` is plugin-scoped durable JSON storage with `get`, `set`, `remove`, and `scan`. See
the `StorageEntry`, `StorageScanOptions`, and `StorageScanResult` types re-exported from the root
entrypoint.

### 3.9 RPC

Define the contract once, in a file both the server and its clients can import:

```ts title="src/rpc.ts"
import { Rpc } from "@opencode/plugin/rpc"

export const Translate = Rpc.define({
  id: "translate",
  methods: {
    text: {
      input: {
        type: "object",
        properties: {
          text: { type: "string" },
          target: { type: "string" },
        },
        required: ["text", "target"],
        additionalProperties: false,
      },
      output: {
        type: "object",
        properties: { text: { type: "string" } },
        required: ["text"],
        additionalProperties: false,
      },
      errors: {
        unsupported: {
          type: "object",
          properties: { target: { type: "string" } },
          required: ["target"],
          additionalProperties: false,
        },
      },
    },
  },
  events: {
    translated: {
      schema: {
        type: "object",
        properties: { target: { type: "string" }, text: { type: "string" } },
        required: ["target", "text"],
        additionalProperties: false,
      },
    },
  },
})
```

Implement it inside `setup`:

```ts
import { Plugin } from "@opencode/plugin"
import { Translate } from "./rpc.js"

export default Plugin.define({
  id: "opencode-translate",
  async setup(ctx) {
    const registration = await ctx.rpc.register(Translate, {
      text: async (input, context) => {
        const { text, target } = input as { text: string; target: string }
        if (!supported(target)) {
          return context.error("unsupported", "Unsupported language", { target })
        }
        const translated = await translate(text, target, { signal: context.signal })
        return { text: translated }
      },
    })

    await registration.events.emit("translated", { target: "de", text: "Hallo" })

    // Call it from the same plugin:
    const result = await ctx.rpc(Translate).text({ text: "hello", target: "de" })
    console.log(result)
  },
})
```

Handler context contains `signal` for cancellation and `error(type, message, data)` for declared
errors. You can return or throw the error. Error names beginning with `rpc.` are reserved.

Disposing the registration removes the RPC. A plugin may register more than one RPC.

### 3.10 Effect style

`@opencode/plugin/effect` is the Effect-native API. Operations return Effects or Streams and the
plugin lifetime is a `Scope`.

```ts
import { Plugin } from "@opencode/plugin/effect"
import { Effect } from "effect"

export default Plugin.define({
  id: "opencode-translate",
  effect: (ctx) =>
    Effect.gen(function* () {
      yield* ctx.storage.set("loaded", true)
      yield* Effect.addFinalizer(() => Effect.logInfo("unloaded"))
    }),
})
```

The context exposes the same domains. Use `Effect.forkScoped` for background work; the plugin scope
interrupts it on unload. Install `effect` and `@opencode/plugin` as peer/dev dependencies rather than
bundling them.

---

## 4. The TUI part

### 4.1 Definition and lifecycle

```tsx title="src/tui.tsx"
import { Plugin } from "@opencode/plugin/tui"

export default Plugin.define({
  id: "opencode-translate.tui",
  setup(context) {
    context.ui.toast.show({ message: "Translate loaded", variant: "success" })
  },
})
```

`setup` receives a `Context` and may return a cleanup function. TUI plugins render with OpenTUI
and Solid; JSX is optional for non-UI plugins.

### 4.2 Context

| Field | Type | Purpose |
| --- | --- | --- |
| `context.options` | `Readonly<Record<string, any>>` | Plugin options |
| `context.location` | `LocationRef \| undefined` | Current location, when known |
| `context.app` | `{ version, channel }` | App metadata (TUI has no `name`) |
| `context.client` | `OpenCodeClient` | Client for the connected server |
| `context.data` | `Data` | Cached server data and events |
| `context.attention` | `Attention` | System notification and sound |
| `context.theme` | `ResolvedTheme` | Semantic theme tokens |
| `context.themeMode` | `"dark" \| "light"` | Active theme mode |
| `context.renderer` | `CliRenderer` | OpenTUI renderer |
| `context.markdown` | `{ registerCodeBlockRenderer }` | Fenced-code renderer registry |
| `context.keymap` | `Keymap` | Commands, bindings, and modes |
| `context.storage` | `Storage` | Durable and in-memory state |
| `context.ui` | `UI` | Dialogs, toasts, routes, panels, tabs, slots, model, format |

#### TUI API map

| Ability | API |
| --- | --- |
| Transient popup / toast | `context.ui.toast.show(options)` |
| Modal alert | `context.ui.dialog.alert(options)` |
| Modal confirm | `context.ui.dialog.confirm(options)` |
| Modal text input | `context.ui.dialog.prompt(options)` |
| Modal selection | `context.ui.dialog.select(options)` |
| Custom JSX modal | `context.ui.dialog.show(render, onClose)` + `set` / `clear` |
| Commands, keybinds, slash commands | `context.keymap.layer(factory)` |
| Run a command programmatically | `context.keymap.dispatch(id, input?)` |
| Inspect shortcuts / commands / pending keys | `context.keymap.shortcuts`, `.commands`, `.pending`, `.active` |
| Temporary input mode | `context.keymap.mode.push(mode)` |
| Pages and navigation | `context.ui.router.register` / `.navigate` / `.current` |
| Session tabs | `context.ui.tabs.enabled` / `.list` / `.open` / `.focus` / `.move` / `.close` |
| Slot contributions | `context.ui.slot(claim)` |
| Session side panel | `context.ui.slot({ append: "session.panel" })` + `context.ui.panel.open` |
| Durable state | `context.storage.store(key, { initial })` |
| Ephemeral state | `context.storage.memory(key, { initial })` |
| Cached server data | `context.data.session`, `.project`, `.shell`, `.location` |
| Typed server events | `context.data.on(type, handler)` / `.listen(handler)` |
| System notification and sound | `context.attention.notify(options)` |
| Markdown code-block renderer | `context.markdown.registerCodeBlockRenderer(language, render)` |
| Theme tokens and renderer | `context.theme`, `context.themeMode`, `context.renderer` |
| Solid context in JSX | `usePlugin()` |
| Prompt model / variant | `context.ui.model.current()` / `.variant.list` / `.variant.set` |
| Path display | `context.ui.format.path(value)` |
| Server calls | `context.client` |
| Cleanup | return a function from `setup` |

### 4.3 Popups: toasts

A transient popup in the TUI is a **toast**. The exact API is:

```ts
context.ui.toast.show(options)
```

```ts
context.ui.toast.show({
  title: "Translate",
  message: "Selection translated to German",
  variant: "success",
  duration: 3000,
})
```

`ToastOptions`:

| Field | Type | Required | Meaning |
| --- | --- | --- | --- |
| `message` | `string` | yes | Body text |
| `title` | `string` | no | Toast title |
| `variant` | `"info" \| "success" \| "warning" \| "error"` | no | Visual style |
| `duration` | `number` | no | Milliseconds on screen |
| `sessionID` | `string` | no | When that session's family is not open, the title defaults to the session title and the toast offers to open it |

There is no `context.ui.popup`, `context.ui.notify`, or `context.ui.toast(...)` call in V2. Use
`context.ui.toast.show(...)`.

The server-side counterpart is the `tui.toast.show` event. Its data carries `title?`, `message`,
`variant` (`info`, `success`, `warning`, or `error`), and `duration`.

### 4.4 Modals: dialogs

Dialogs are promise-based and return the user's choice.

```ts
await context.ui.dialog.alert({ title: "Translate", message: "Ready" })

const confirmed = await context.ui.dialog.confirm({
  title: "Continue?",
  message: "Translate the whole file?",
  label: { confirm: "Translate", cancel: "Cancel" },
})

const name = await context.ui.dialog.prompt({
  title: "Language",
  description: "Target language code",
  placeholder: "de",
  value: "de",
})

const mode = await context.ui.dialog.select({
  title: "Tone",
  current: "neutral",
  options: [
    { title: "Neutral", value: "neutral" },
    { title: "Formal", value: "formal", description: "Use formal address" },
    { title: "Casual", value: "casual", disabled: false, category: "Other" },
  ],
})
```

Return values:

| Method | Resolves to |
| --- | --- |
| `alert(options)` | `Promise<void>` |
| `confirm(options)` | `Promise<boolean \| undefined>` |
| `prompt(options)` | `Promise<string \| undefined>` |
| `select<Value>(options)` | `Promise<Value \| undefined>` |

`undefined` means the dialog was dismissed. Escape, `clear()`, or showing another dialog resolves
`undefined`.

#### Select search and actions

`search` owns matching and order and runs for every query, including the empty one. It receives
only enabled options.

```ts
const target = await context.ui.dialog.select({
  title: "Target language",
  options: [
    { title: "German", value: "de", category: "Recent" },
    { title: "French", value: "fr", category: "All" },
  ],
  search: (query, options) =>
    options
      .filter((option) => option.title.toLowerCase().includes(query.toLowerCase()))
      .toSorted((a, b) => a.title.localeCompare(b.title)),
})
```

Actions appear in the footer and are triggered by their binding, a click, or Tab then Enter. An
action does not close the dialog or settle the promise. Use `selection: "none"` for actions that
need no selection. Do not bind `ctrl+n` or `ctrl+p`; the dialog reserves them.

```ts
await context.ui.dialog.select({
  title: "Projects",
  options: [{ title: "Alpha", value: "alpha" }],
  actions: [
    {
      bind: "ctrl+o",
      title: "Inspect",
      onTrigger: (value) => context.ui.toast.show({ message: value }),
    },
    {
      bind: "ctrl+a",
      title: "Close",
      side: "right",
      selection: "none",
      onTrigger: () => context.ui.dialog.clear(),
    },
  ],
})
```

#### Custom JSX dialogs

```tsx
context.ui.dialog.set({ size: "large", centered: true })
context.ui.dialog.show(
  () => (
    <box>
      <text>Translating…</text>
    </box>
  ),
  () => console.log("closed"),
)
context.ui.dialog.clear()
```

`set` accepts `{ size?: "medium" | "large" | "xlarge", centered?: boolean }`. `show` takes a render
function and an optional close callback.

### 4.5 Slots

Slots insert or replace JSX at named boundaries. Each call returns an unregister function.

```tsx
return context.ui.slot({
  append: "sidebar.content",
  render: ({ sessionID }) => <text>{context.data.session.get(sessionID)?.title}</text>,
})
```

Available paths and their inputs:

| Path | Input |
| --- | --- |
| `app` | `{}` |
| `home.footer` | `{}` |
| `home.footer.status` | `{}` |
| `prompt.footer` | `{ sessionID?, mode: "normal" \| "shell", showDetails: boolean }` |
| `prompt.footer.status` | same as `prompt.footer` |
| `prompt.footer.file` | same as `prompt.footer` |
| `session.composer.top` | `{ sessionID }` |
| `session.panel` | `PanelInput` |
| `sidebar.content` | `{ sessionID }` |
| `sidebar.footer` | `{ sessionID }` |

Placements:

| Key | Effect |
| --- | --- |
| `prepend` | First inside the target's boundary |
| `append` | Last inside the target's boundary |
| `before` | Sibling before the target, outside its boundary |
| `after` | Sibling after the target, outside its boundary |
| `replace` | Take over the target; siblings anchored before/after still compose |

A claim has exactly one placement key. At the same target, the last enabled replacement wins; an
ancestor replacement beats a descendant one. A claim aimed at a path that no longer exists degrades:
additive claims append to the nearest surviving ancestor, replacements are suppressed.

`home.footer.status` adds content to the built-in footer row without replacing it:

```tsx
context.ui.slot({ append: "home.footer.status", render: () => <text>TRANSLATE</text> })
```

#### Session panels

Register a contribution to `session.panel`, then open it from a command. The host owns sizing,
focus, and presentation; the plugin owns the contents.

```tsx
import { Show } from "solid-js"

context.ui.slot({
  append: "session.panel",
  render: (panel) => (
    <Show when={panel.name === "opencode-translate.review"}>
      <ReviewPanel panel={panel} />
    </Show>
  ),
})

context.ui.slot({
  append: "app",
  render: () => {
    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "opencode-translate.review",
          title: "Open translation review",
          slash: { name: "translate-review" },
          run: () => context.ui.panel.open("opencode-translate.review"),
        },
      ],
    }))
    return null
  },
})
```

`PanelInput` fields: `name`, `sessionID`, `width`, `presentation` (`"panel" | "fullscreen"`),
`focused`, plus `focus()`, `close()`, and `toggleFullscreen()`.

```ts
context.ui.panel.open("opencode-translate.review", { presentation: "fullscreen" })
const current = context.ui.panel.current()
context.ui.panel.close()
```

- Opening outside a session returns `false`.
- Use a plugin-prefixed name to avoid collisions.
- Opening a name with no matching renderer leaves the slot empty.
- Changing presentation preserves mounted contributions; closing disposes them.
- Keyboard layers and input modes are active only while the panel owns input.

### 4.6 Routes and tabs

```tsx
const unregister = context.ui.router.register({
  name: "translate",
  render: ({ data }) => <text>{String(data?.title ?? "Translate")}</text>,
})

const current = context.ui.router.current()
context.ui.router.navigate({ type: "plugin", name: "translate", data: { title: "Status" } })
context.ui.router.navigate({ type: "session", sessionID })
context.ui.router.navigate({ type: "home" })
return unregister
```

`Destination` is a `Route` or a plugin route without `id`. A route renderer receives `{ data }`.

Tabs:

```ts
if (context.ui.tabs.enabled()) {
  context.ui.tabs.open(backgroundSessionID) // open without focusing
  context.ui.tabs.focus(sessionID)          // open when needed, then focus
  const tabs = context.ui.tabs.list()
  context.ui.tabs.move(backgroundSessionID, tabs.length - 1)
  context.ui.tabs.close(sessionID)
  context.ui.tabs.close()                   // active tab
}
```

`list()` returns `{ sessionID, title?, active, busy, attention, unread? }` entries. `open`, `focus`,
`move`, and `close` return `false` when tabs are disabled or no tab matched.

### 4.7 Commands and keymaps

Register palette, slash, and keyboard commands in a reactive keymap layer:

```ts
context.keymap.layer(() => ({
  mode: "global",
  priority: 10,
  commands: [
    {
      id: "opencode-translate.selection",
      title: "Translate selection",
      description: "Translate the selected text",
      group: "Translate",
      bind: "ctrl+g",
      palette: true,
      slash: { name: "translate", aliases: ["tr"], arguments: true },
      enabled: () => true,
      suggested: true,
      run: async (input) => {
        context.ui.toast.show({ message: input ?? "Translating…" })
      },
    },
  ],
  bindings: ["opencode-translate.selection"],
}))
```

`KeymapCommand` fields:

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | `string?` | Stable id and config keybind key; omit for inline commands |
| `title` | `string?` | Discovery and keyboard-help label |
| `description` | `string?` | Longer description |
| `group` | `string?` | Discovery category |
| `enabled` | `boolean \| (() => boolean)` | Enables the command |
| `bind` | `false \| string?` | Automatic binding, or `false` to disable one |
| `palette` | `true?` | Adds a named command to the palette |
| `slash` | `{ name, aliases?, arguments? }?` | Adds prompt slash completion |
| `suggested` | `boolean \| (() => boolean)` | Promotes in discovery |
| `run` | `(input?, event?) => void \| false \| Promise<void>` | Return `false` to continue keyboard dispatch |

`KeymapLayer` fields: `mode` (defaults to `base`; use `global` to opt out), `enabled`, `target`
(limit to one focused renderable), `priority`, `commands`, `bindings` (ids whose configured
bindings are active in the layer).

Call `layer` from `setup`, including after an `await`, or from a component. The factory must be
pure: OpenCode evaluates it once untracked to validate command shape, then reactively. A layer is
removed when the plugin deactivates or the creating component/computation is disposed.

Dispatch and inspect:

```ts
context.keymap.dispatch("opencode-translate.selection", "verbose")
const shortcuts = context.keymap.shortcuts("opencode-translate.selection")
const commands = context.keymap.commands()
const pending = context.keymap.pending()
const active = context.keymap.active()

const currentMode = context.keymap.mode.current()
const popMode = context.keymap.mode.push("translate-search")
popMode()
```

A layer can target one renderable and return `false` to continue dispatch:

```ts
context.keymap.layer(() => ({
  target: () => panel,
  commands: [{ bind: "escape", run: (_input, event) => (event ? false : undefined) }],
}))
```

### 4.8 Attention

`attention.notify` shows a system notification, plays a configured sound, or both, depending on
terminal focus.

```ts
const result = await context.attention.notify({
  title: "Translate",
  message: "Translation finished",
  notification: { when: "blurred" },
  sound: { name: "done", volume: 0.5, when: "always" },
})
console.log(result.ok, result.notification, result.sound, result.skipped)
```

| Option | Values |
| --- | --- |
| `notification` | `boolean \| { when?: "always" \| "focused" \| "blurred" }` |
| `sound` | `boolean \| { name?, volume?, when? }` |
| `sound.name` | `default`, `question`, `permission`, `error`, `done`, `subagent_done` |

`AttentionNotifyResult` is `{ ok, notification, sound, skipped? }`. Skip reasons include
`attention_disabled`, `empty_message`, `blurred`, `focused`, `focus_unknown`, and
`renderer_destroyed`.

### 4.9 Storage

Durable store: persisted to disk, survives hot reloads and restarts, live-synced across TUI
instances.

```ts
const [settings, updateSettings] = context.storage.store("settings", {
  initial: { compact: false, target: "de" },
})
await updateSettings((draft) => {
  draft.compact = true
})
```

Memory store: survives plugin hot reloads, discarded when the TUI exits, updates synchronous.

```ts
const [state, updateState] = context.storage.memory("state", {
  initial: { count: 0 },
})
updateState((draft) => {
  draft.count++
})
```

Both return a readonly `[Store<Value>, update]` tuple. `store`'s update is async; `memory`'s is
sync.

### 4.10 Data

`context.data.on(type, handler)` subscribes to one typed event and returns an unsubscribe function.
`context.data.listen(handler)` receives every event as `{ details }`.

```ts
const stopPermission = context.data.on("permission.asked", (event) => {
  context.ui.toast.show({ message: `Permission ${event.data.id}` })
})
const stopAll = context.data.listen(({ details }) => console.log(details.type))

return () => {
  stopPermission()
  stopAll()
}
```

#### Sessions

```ts
const sessions = context.data.session.list()
const session = context.data.session.get(sessionID)
const rootID = context.data.session.root(sessionID)
const familyIDs = context.data.session.family(sessionID)
const cost = context.data.session.cost(sessionID)
const status = context.data.session.status(sessionID) // "idle" | "running"
await context.data.session.sync(sessionID)
context.data.session.invalidate(sessionID)
```

Nested collections:

```ts
// Pending inbox
await context.data.session.pending.sync(sessionID)
const pending = context.data.session.pending.list(sessionID)
context.data.session.pending.invalidate(sessionID)

// Messages
await context.data.session.message.sync(sessionID)
const messages = context.data.session.message.list(sessionID)
const message = context.data.session.message.get(sessionID, messageID)
context.data.session.message.invalidate(sessionID)

// Permission requests
await context.data.session.permission.sync(sessionID)
const requests = context.data.session.permission.list(sessionID) ?? []
context.data.session.permission.invalidate(sessionID)

// Forms
await context.data.session.form.sync(sessionID, location)
const forms = context.data.session.form.list(sessionID, location) ?? []
await context.data.session.form.reply(reply, location)
await context.data.session.form.cancel(cancel, location)
context.data.session.form.invalidate(sessionID, location)
```

#### Projects and shells

```ts
await context.data.project.sync()
const projects = context.data.project.list()
const project = context.data.project.get(projectID)
context.data.project.invalidate()

await context.data.project.permission.sync(projectID)
const saved = context.data.project.permission.list(projectID) ?? []
context.data.project.permission.invalidate(projectID)

await context.data.shell.sync(context.location)
const shells = context.data.shell.list(context.location)
const shell = context.data.shell.get(shellID)
context.data.shell.invalidate(context.location)
```

#### Location and location collections

```ts
const location = context.data.location.default()
await context.data.location.sync(location)
context.data.location.invalidate(location)

await context.data.location.vcs.sync(context.location)
const vcs = context.data.location.vcs.info(context.location)
const branch = vcs?.branch.current
context.data.location.vcs.invalidate(context.location)
```

Agents, commands, integrations, models, providers, references, skills, and MCP data share `list`,
`sync`, and `invalidate`:

```ts
const location = context.location
await Promise.all([
  context.data.location.agent.sync(location),
  context.data.location.command.sync(location),
  context.data.location.integration.sync(location),
  context.data.location.model.sync(location),
  context.data.location.provider.sync(location),
  context.data.location.reference.sync(location),
  context.data.location.skill.sync(location),
  context.data.location.mcp.server.sync(location),
  context.data.location.mcp.resource.sync(location),
])

const agents = context.data.location.agent.list(location) ?? []
const commands = context.data.location.command.list(location) ?? []
const integrations = context.data.location.integration.list(location) ?? []
const models = context.data.location.model.list(location) ?? []
const providers = context.data.location.provider.list(location) ?? []
const references = context.data.location.reference.list(location) ?? []
const skills = context.data.location.skill.list(location) ?? []
const servers = context.data.location.mcp.server.list(location) ?? []
const resources = context.data.location.mcp.resource.list(location) ?? []

context.data.location.model.invalidate(location)
```

### 4.11 Client

`context.client` is the generated client and can reach a local or remote server:

```ts
const response = await context.client.plugin.list({
  location: context.location ?? context.data.location.default(),
})
const plugins = response.data
```

It is the same client type as `@opencode/client`, so `client.session`, `client.event.subscribe`,
and `client.rpc(Definition)` are available.

### 4.12 Theme, renderer, and Markdown

Use semantic theme tokens with OpenTUI elements:

```tsx
const Status = () => <text fg={context.theme.text.base}>Ready</text>
```

An OpenTUI resource drawn by the renderer needs `context.renderer.nativeScene` as its owner.
Destroy it when the renderer is idle, after the last frame that draws it:

```tsx
import { SyntaxStyle } from "@opentui/core"

const style = SyntaxStyle.fromStyles(
  { default: { fg: context.theme.text.base } },
  context.renderer.nativeScene,
)
context.ui.slot({ append: "home.footer", render: () => <markdown content="Ready" syntaxStyle={style} /> })
return () => context.renderer.idle().then(() => style.destroy())
```

Register a fenced-code renderer by language; the returned function unregisters it:

```ts
const unregister = context.markdown.registerCodeBlockRenderer("acme", (_token, render) =>
  render.defaultRender(),
)
return unregister
```

### 4.13 Solid

Use `usePlugin` inside JSX rendered by a route, dialog, or slot:

```tsx
import { usePlugin } from "@opencode/plugin/tui"

function Status() {
  const context = usePlugin()
  return <text fg={context.theme.text.base}>{context.app.version}</text>
}
```

`PluginContextProvider` is also exported for providers. Read reactive values (`data.session.*`,
`ui.tabs.list`, `ui.model.*`, `ui.panel.current`) inside a Solid computation to track changes.

### 4.14 Formatting and model selection

```ts
const displayPath = context.ui.format.path(
  context.location?.directory ?? "/home/me/project",
)

const selected = context.ui.model.current() // { providerID, modelID, variant? } | undefined
const variants = context.ui.model.variant.list()
context.ui.model.variant.set("high")
context.ui.model.variant.set(undefined) // model default
```

`variant.set` returns `false` when no model is selected or the variant is unavailable.

---

## 5. The web and desktop UI part

### 5.1 What "web" means in OpenCode

OpenCode's web UI is a client of the OpenCode server. It is served by the server, and plugins
extend it through the GUI surface described below; there is no separate `./web` npm export. Access
is created with:

```bash
opencode pair      # prints a one-time link that expires in 5 minutes
opencode serve --hostname 0.0.0.0 --port 4096
```

Opening the link signs the browser in; the web session lasts 30 days. Default ports are `49374` on
macOS/Linux/WSL and `28894` on Windows. `opencode service status` prints the current address.
`OPENCODE_PASSWORD` sets a fixed password; other HTTP clients use Basic auth with username
`opencode`.

There are three practical integration paths:

1. **Server + RPC** for behavior and data. Works for the TUI, the desktop app, the web UI, and any
   custom client.
2. **GUI part (`./gui-experimental`)** for UI contributions in the app window. `ctx.app.platform`
   is `"desktop"` in Electron and `"web"` in a browser tab.
3. **`@opencode/client`** for a plain web app that talks to a server without being an OpenCode
   plugin.

### 5.2 GUI plugin definition

The GUI API is experimental and may change between releases.

```tsx title="src/gui.tsx"
import { Command, Plugin } from "@opencode/plugin/gui"
import { Translate } from "./rpc"

export default Plugin.define({
  i18n: { en: { "command.translate": "Translate selection" } },
  setup(ctx) {
    ctx.add(Command, () => ({
      id: "translate",
      title: ctx.t("command.translate"),
      bind: "mod+shift+t",
      run: () => void ctx.client.rpc(Translate).text({ text: "hello", target: "de" }),
    }))
  },
  main(ctx) {
    ctx.log.write("info", "translate started")
  },
})
```

- `setup` runs in every app window and contributes UI.
- `main` runs once in the Electron main process for native menus, `WebContentsView` embeds, and
  Node/Electron integrations.
- A GUI declares no `id`; it inherits the server part's `id`, or the package name when there is no
  server part. Read it as `ctx.id`.
- `os` limits the plugin to `macos`, `windows`, or `linux`.
- `stores` declares typed window state, read as `ctx.stores.<key>`.
- `i18n` provides copy; read it with `ctx.t(key, params)` and `ctx.plural(key, count)`.

The file is evaluated in both processes. Each process stands in inert placeholders for the other
process's modules, so keep window code in `setup` and main-process code in `main`.

### 5.3 Guarding web vs desktop

```ts
setup(ctx) {
  if (ctx.app.platform === "web") {
    // Browser tab: no Electron, no native window controls.
    ctx.add(Command, () => ({ id: "open-docs", title: "Docs", run: () => ctx.system.openExternal("https://opencode.ai/docs") }))
    return
  }

  // Desktop only. ctx.desktop is undefined on the web.
  if (ctx.desktop) console.log(`desktop target: ${ctx.desktop.os}`)
}
```

`ctx.app` in the GUI:

```ts
interface App {
  name: string
  version: string
  channel: "local" | "dev" | "beta" | "prod"
  platform: "web" | "desktop"
  packaged: boolean
}
```

`packaged` is always `false` on the web. Read `ctx.client` where you call it: it changes after the
server restarts, and every call rejects while the server is unreachable.

### 5.4 Registries

Pass a registry token and an item to `ctx.add`. Pass a function when the item follows reactive
state; return `undefined` to withdraw it. `ctx.add` returns a cleanup that withdraws the item early.

```ts
ctx.add(Command, () => ({ id: "open", title: ctx.t("command.open"), run: () => open() }))
```

| Registry | Contributes |
| --- | --- |
| `Command` | Command palette, Settings > Shortcuts, optional `/` command |
| `Panel` | Tabs in a session's side region or bottom pane |
| `SettingsPage` | Settings pages |
| `Slot` | JSX at named window slots |
| `MenuItem` | Items in the session panel, add-server, or server-row menus |
| `TitlebarItem` | Titlebar controls |
| `ComposerPill` | Pills in the composer |
| `CodeBlock` | Code block renderers |
| `CodeBlockAction` | Actions on code blocks |
| `LinkHandler` | Custom link handling |
| `Server` | Server entries and health |
| `Style` | CSS strings |
| `Theme` | Themes |

A panel contribution to the session side region:

```tsx
import { Panel, type PanelTab } from "@opencode/plugin/gui"

const translateTab: PanelTab = {
  id: "translate",
  get title() {
    return ctx.t("panel.title")
  },
  closable: "compact",
  fallback: true,
}

ctx.add(Panel, {
  id: "translate",
  region: "side",
  list: (input) => (input.open.includes("translate") ? [translateTab] : []),
  render: (props) => <TranslatePanel session={props.session} screen={props.screen} tab={props.tab} />,
})
```

Read `props.session` and `props.tab` as reactive getters where you use them; never destructure them at
the top of `render`, because the panel stays mounted across session switches.

Command fields:

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | `string` | Local id; published as `<plugin id>.<id>` |
| `title` | `string` | Palette label |
| `description` | `string?` | Second palette line |
| `keywords` | `string?` | Extra palette words |
| `group` | `string?` | Palette category |
| `section` | `"general" \| "session" \| "navigation" \| "model" \| "terminal" \| "prompt"` | Shortcuts section |
| `bind` | `string?` | Default keybind, e.g. `mod+shift+t` |
| `slash` | `{ name, arguments?, after? }?` | Also offer as a composer slash command |
| `hidden` | `true?` | Keep out of the palette; binding still works |
| `suggested` / `featured` | `boolean?` | Discovery promotion |
| `enabled` | `boolean?` | Reactive; false removes palette entry and disables binding |
| `scope` | `string?` | CSS selector the focused element must be inside |
| `editable` | `true?` | Fires even while a text field has focus |
| `run` | `(input?) => void \| false \| Promise<void>` | Return `false` synchronously to decline a key |

Read labels inside the factory with `ctx.t` so they follow the language. For literal-typed fields,
annotate the return type (`(): Command => ({ ... })`) or TypeScript widens them.

### 5.5 Host APIs

`ctx` in `setup` includes:

| API | Purpose |
| --- | --- |
| `ctx.layout` | Open, close, and toggle panel tabs |
| `ctx.sessions` | Current and mounted sessions |
| `ctx.screen` | Composer and screen state |
| `ctx.servers` | Server entries and health |
| `ctx.storage` | Plugin storage |
| `ctx.dialogs` | Alert, confirm, prompt, select |
| `ctx.toast` | GUI toasts |
| `ctx.attention` | Native notifications |
| `ctx.tabs` | App tabs |
| `ctx.keybinds` | Keybind state |
| `ctx.commands` | Run commands programmatically |
| `ctx.links` / `ctx.embeds` | Link and embed handling |
| `ctx.ui` | Icons and UI primitives |
| `ctx.system` | Clipboard, files, external URLs |
| `ctx.desktop` | Desktop-only integration, `undefined` on the web |
| `ctx.locale` / `ctx.appearance` | Locale and theme |
| `ctx.router` | Window routes |
| `ctx.workspaces` | Workspaces |

Host APIs do not throw before the app interface mounts. Early writes wait and apply in call order
once the first route renders.

### 5.6 A plain web app with `@opencode/client`

```ts
import { OpenCode } from "@opencode/client"

const client = OpenCode.make({
  baseUrl: "http://localhost:4096",
  headers: { authorization: "Bearer <token>" },
})

const session = await client.session.create({ location: { directory: "/workspace" } })
await client.session.prompt({ sessionID: session.id, text: "Review the current changes" })
```

Pass per-request `signal` and `headers` as the final argument. Event streaming is an async iterable:

```ts
for await (const event of client.event.subscribe({ types: ["session.idle", "permission.asked"] })) {
  console.log(event.type)
}
```

Subscriptions are live-only, with no replay and no automatic reconnection. The last subscriber
leaving closes the shared connection.

### 5.7 RPC from the web

```ts
import { OpenCode } from "@opencode/client"
import { Translate } from "opencode-translate/rpc"

const client = OpenCode.make({ baseUrl: "http://localhost:4096" })
const translate = client.rpc(Translate)

const result = await translate.text(
  { text: "hello", target: "de" },
  { location: { directory: "/workspace" }, signal: AbortSignal.timeout(10_000) },
)

const unsubscribe = translate.events.on("translated", (event) => {
  console.log(event.type, event.location.directory, event.data.text)
})
unsubscribe()
```

The second method argument holds `location`, `signal`, and `headers`, separate from the
plugin-defined input. Omitted location follows native request defaults. Method errors reject like
other client endpoints.

For an async iterable of events use `translate.events.subscribe("translated")`.

---

## 6. Event reference

Events reachable from `ctx.event.subscribe` (server), `context.data.on` / `listen` (TUI), and
`client.event.subscribe` (client). `server.connected` is client-only and excluded from server
plugins' typed event union.

### Session

`session.created`, `session.deleted`, `session.archived`,
`session.unarchived`, `session.forked`, `session.moved`, `session.renamed`, `session.viewed`,
`session.idle`, `session.status`, `session.metadata.updated`, `session.instructions.updated`,
`session.agent.selected`, `session.model.selected`, `session.permissions`,
`session.execution.started`, `session.execution.succeeded`, `session.execution.failed`,
`session.execution.interrupted`.

Streaming and steps: `session.step.started`, `session.step.streamed`, `session.step.ended`,
`session.step.failed`, `session.text.started`, `session.text.delta`, `session.text.ended`,
`session.reasoning.started`, `session.reasoning.delta`, `session.reasoning.ended`,
`session.tool.input.started`, `session.tool.input.delta`, `session.tool.input.ended`,
`session.tool.called`, `session.tool.progress`, `session.tool.success`, `session.tool.failed`.

Inbox and compaction: `session.inbox.enqueued`, `session.inbox.delivered`,
`session.inbox.cancelled`, `session.inbox.delivery.changed`, `session.compaction.started`,
`session.compaction.delta`, `session.compaction.ended`, `session.compaction.failed`.

Shell, revert, and other session events: `session.shell.started`, `session.shell.ended`,
`session.revert.staged`, `session.revert.committed`, `session.revert.cleared`,
`session.retry.scheduled`, `session.usage.updated`, `session.skill.activated`,
`session.synthetic`.

### Permission, forms, and UI

`permission.asked`, `permission.replied`; `form.created`, `form.replied`, `form.cancelled`;
`tui.toast.show`, `tui.prompt.append`, `tui.command.execute`, `tui.session.select`.

### Everything else

`command.executed`, `command.updated`, `agent.updated`, `model.updated`, `provider.updated`,
`config.updated`, `credential.updated`, `credential.switched`, `integration.updated`,
`plugin.updated`, `project.updated`, `reference.updated`, `skill.updated`, `location.shutdown`,
`installation.updated`, `file.edited`, `filesystem.changed`, `lsp.updated`, `vcs.branch.updated`,
`worktree.updated`, `worktree.resolved`, `shell.created`, `shell.deleted`, `shell.exited`,
`pty.created`, `pty.updated`, `pty.deleted`, `pty.exited`, `mcp.status.changed`,
`mcp.tools.changed`, `mcp.resources.changed`, `experimental.mcp.event`,
`experimental.mcp.subscription.changed`, `artifact.updated`, `global.disposed`,
`server.connected` (client only).

---

## 7. V1 versus V2

V2 implementations do not run on V1, and V1 hooks do not run on V2. If a package must support
both, default-export one object with a V1 `server()` and a V2 `setup()`:

```ts
import { Plugin } from "@opencode/plugin"

export default {
  ...Plugin.define({
    id: "opencode-translate",
    async setup(ctx) {
      await ctx.tool.hook("execute.before", () => {})
    },
  }),
  async server() {
    return {
      "tool.execute.before": async () => {},
    }
  },
}
```

V1 calls `server()` and uses the returned hooks. V2 reads `id` and `setup()` (or `effect()`) and
ignores `server()`. The V1 object form is supported in OpenCode `1.18.29`; older V1 releases may
expect a function export.

| Concern | V1 (`@opencode-ai/plugin`) | V2 (`@opencode/plugin`) |
| --- | --- | --- |
| Server definition | Export a function or `{ server() }` | `Plugin.define({ id, setup })` |
| Hooks | Returned object, string keys | `ctx.<domain>.hook(name, callback)` |
| Tools | `tool()` helper | `ctx.tool.transform` / `Tool.Info` |
| TUI import | `@opencode-ai/plugin/tui` | `@opencode/plugin/tui` |
| TUI popup | `api.ui.toast(input)` | `context.ui.toast.show(options)` |
| TUI commands | `api.command.register(...)` | `context.keymap.layer(...)` |
| TUI UI APIs | `api.ui.*` | `context.ui.*` |
| Events | `event` hook | `ctx.event.subscribe` |
| RPC | Not available | `Rpc.define` + `ctx.rpc.register` |
| Effect | Not available | `@opencode/plugin/effect` |

Check a V1 package against the oldest V1 release you support; V2 packages should target the current
2.3.x line.

---

## 8. Reference architecture for a translate plugin

A translation plugin maps cleanly onto the three parts:

### Server (`./`)

Owns provider credentials, the translation call, and any policy.

```ts
import { Plugin } from "@opencode/plugin"
import { Translate } from "./rpc.js"

export default Plugin.define({
  id: "opencode-translate",
  async setup(ctx) {
    const target = typeof ctx.options.target === "string" ? ctx.options.target : "de"

    await ctx.rpc.register(Translate, {
      text: async (input, call) => {
        const { text, target: requested } = input as { text: string; target?: string }
        return { text: await translate(text, requested ?? target, { signal: call.signal }) }
      },
    })

    // Optional: translate tool output or prompt text at the boundary.
    await ctx.tool.hook("execute.after", (event) => {
      if (event.status === "completed") {
        event.result = {
          ...event.result,
          metadata: { ...event.result.metadata, translated: true },
        }
      }
    })
  },
})
```

Use `ctx.session.hook("prompt", …)` if the plugin must rewrite admitted user text, and
`ctx.session.hook("context", …)` if it must change the outgoing model request instead. Prompt
rewrites persist; request rewrites affect only that call.

### TUI (`./tui`)

Owns interactive affordances: a command, a language picker, a selection dialog, and a toast.

```tsx
import { Plugin } from "@opencode/plugin/tui"
import { Translate } from "../rpc.js"

export default Plugin.define({
  id: "opencode-translate.tui",
  setup(context) {
    context.keymap.layer(() => ({
      mode: "global",
      commands: [
        {
          id: "opencode-translate.run",
          title: "Translate…",
          group: "Translate",
          bind: "ctrl+shift+t",
          palette: true,
          slash: { name: "translate", arguments: true },
          run: async (input) => {
            const target = await context.ui.dialog.select({
              title: "Target language",
              current: "de",
              options: [
                { title: "German", value: "de" },
                { title: "French", value: "fr" },
                { title: "Spanish", value: "es" },
              ],
            })
            if (!target) return

            const text = input?.trim() || (await context.ui.dialog.prompt({
              title: "Text to translate",
              placeholder: "Type or paste text",
            }))
            if (!text) return

            const result = await context.client.rpc(Translate).text({ text, target })
            context.ui.toast.show({
              title: "Translate",
              message: result.text,
              variant: "success",
            })
          },
        },
      ],
    }))
  },
})
```

`context.ui.toast.show` is the popup; `context.ui.dialog.*` are the modals. Use
`context.attention.notify` when a long translation completes while the terminal is unfocused. Use
`context.storage.store("settings", …)` for the last target language, and `context.ui.slot` to put a
status chip in `prompt.footer.status`.

### Web/desktop UI (`./gui-experimental`)

Owns palette commands, panels, and web-safe behavior. Guard desktop-only calls.

```tsx
import { Command, Plugin } from "@opencode/plugin/gui"
import { Translate } from "../rpc.js"

export default Plugin.define({
  i18n: { en: { "command.translate": "Translate selection" } },
  setup(ctx) {
    ctx.add(Command, () => ({
      id: "translate-selection",
      title: ctx.t("command.translate"),
      bind: "mod+shift+t",
      run: async () => {
        const result = await ctx.client.rpc(Translate).text({ text: "hello", target: "de" })
        ctx.toast.show({ title: "Translate", description: result.text })
      },
    }))

    if (ctx.app.platform === "desktop") {
      // desktop-only integration
    }
  },
})
```

The same RPC contract is the single source of truth for the server, TUI, GUI, and any external web
client.

---

## 9. Publishing and loading

- Export the server part at `.`, the TUI part at `./tui`, the GUI part at `./gui-experimental`, and
  the RPC contract at `./rpc`.
- Keep `@opencode/plugin` as a dependency (or peer) but do not bundle it; OpenCode provides it at
  runtime.
- Add OpenTUI peers only when the TUI part renders JSX: `@opentui/core`, `@opentui/solid`,
  `solid-js`.
- Build the GUI bundle to one CommonJS file with `@opencode/plugin/gui/vite`.
- The GUI is experimental; its API may change between releases.
- A TUI-only package listed in `cli.json` stays active against remote servers. Add
  `opencode.json(c)` as well once the package gains a GUI part.
- The desktop app reserves its own plugin ids; a plugin whose id collides, nests under one, or is in
  the `opencode` namespace will not load its GUI.

---

## 10. References

Official documentation:

- Plugins overview: <https://opencode.ai/docs/build/plugins/>
- Server plugins: <https://opencode.ai/docs/build/plugins/server/>
- TUI plugins: <https://opencode.ai/docs/build/plugins/cli/>
- GUI plugins: <https://opencode.ai/docs/build/plugins/gui/>
- Plugin RPC: <https://opencode.ai/docs/build/plugins/rpc/>
- Effect plugins: <https://opencode.ai/docs/build/plugins/effect/>
- V1 migration: <https://opencode.ai/docs/build/plugins/migrate-v1/>
- JavaScript client: <https://opencode.ai/docs/build/client/>
- Web UI / server access: <https://opencode.ai/docs/cli/web/>
- API schema reference: <https://opencode.ai/docs/api/>

Packages:

- `@opencode/plugin`: <https://www.npmjs.com/package/@opencode/plugin>
- `@opencode/client`: <https://www.npmjs.com/package/@opencode/client>
- `@opencode/schema`: <https://www.npmjs.com/package/@opencode/schema>

Type declarations used for this document are in the published packages under
`@opencode/plugin/dist/**/*.d.ts` and `@opencode/schema/dist/**/*.d.ts`.
