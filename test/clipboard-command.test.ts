import { describe, expect, it } from "vitest"
import { resolveClipboardCommand } from "../src/adapters/infrastructure/clipboard-command.js"

describe("resolveClipboardCommand", () => {
  it("prefers Wayland on Linux when both display variables are set", () => {
    expect(
      resolveClipboardCommand({
        platform: "linux",
        env: { WAYLAND_DISPLAY: "wayland-0", DISPLAY: ":1" },
      }),
    ).toEqual(["wl-paste", "--no-newline", "--type", "text"])
  })

  it("uses xclip on X11", () => {
    expect(resolveClipboardCommand({ platform: "linux", env: { DISPLAY: ":1" } })).toEqual([
      "xclip",
      "-selection",
      "clipboard",
      "-o",
    ])
  })

  it("has no command on a headless Linux session", () => {
    expect(resolveClipboardCommand({ platform: "linux", env: {} })).toBeUndefined()
  })

  it("uses pbpaste on macOS", () => {
    expect(resolveClipboardCommand({ platform: "darwin", env: {} })).toEqual(["pbpaste"])
  })

  it("uses PowerShell on Windows", () => {
    expect(resolveClipboardCommand({ platform: "win32", env: {} })).toEqual([
      "powershell",
      "-NoProfile",
      "-Command",
      "Get-Clipboard",
    ])
  })

  it("has no command on unsupported platforms", () => {
    expect(resolveClipboardCommand({ platform: "freebsd", env: {} })).toBeUndefined()
  })
})
