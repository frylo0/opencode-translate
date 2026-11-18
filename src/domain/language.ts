/**
 * Target languages are explicit: the user picks one with a shortcut, so there
 * is no detection and no per-call configuration.
 */
export const TARGETS = {
  ru: {
    badge: "RU",
    name: "Russian",
    title: "Translate to Russian",
  },
  en: {
    badge: "EN",
    name: "English",
    title: "Translate to English",
  },
} as const

export type Target = keyof typeof TARGETS

export const TARGET_IDS = Object.keys(TARGETS) as readonly Target[]

export function isTarget(value: unknown): value is Target {
  return typeof value === "string" && Object.hasOwn(TARGETS, value)
}

export function targetBadge(target: Target): string {
  return TARGETS[target].badge
}

export function targetName(target: Target): string {
  return TARGETS[target].name
}
