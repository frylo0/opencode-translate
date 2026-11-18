/**
 * Target languages are explicit: the user picks one with a shortcut, so there
 * is no detection and no per-call configuration.
 */
export declare const TARGETS: {
    readonly ru: {
        readonly badge: "RU";
        readonly name: "Russian";
        readonly title: "Translate to Russian";
    };
    readonly en: {
        readonly badge: "EN";
        readonly name: "English";
        readonly title: "Translate to English";
    };
};
export type Target = keyof typeof TARGETS;
export declare const TARGET_IDS: readonly Target[];
export declare function isTarget(value: unknown): value is Target;
export declare function targetBadge(target: Target): string;
export declare function targetName(target: Target): string;
