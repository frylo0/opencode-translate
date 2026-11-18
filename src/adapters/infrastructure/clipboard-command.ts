export interface PlatformEnv {
  readonly platform?: NodeJS.Platform
  readonly env?: Readonly<Record<string, string | undefined>>
}

/**
 * Auto-detect the platform clipboard reader. Wayland wins over X11 because
 * both variables are usually set on a Wayland session.
 *
 * Returning `undefined` is not an error: the use case falls through to the
 * input dialog.
 */
export function resolveClipboardCommand(info: PlatformEnv = {}): readonly string[] | undefined {
  const platform = info.platform ?? process.platform
  const env = info.env ?? process.env

  switch (platform) {
    case "darwin":
      return ["pbpaste"]
    case "win32":
      return ["powershell", "-NoProfile", "-Command", "Get-Clipboard"]
    case "linux":
      if (env.WAYLAND_DISPLAY) return ["wl-paste", "--no-newline", "--type", "text"]
      if (env.DISPLAY) return ["xclip", "-selection", "clipboard", "-o"]
      return undefined
    default:
      return undefined
  }
}
