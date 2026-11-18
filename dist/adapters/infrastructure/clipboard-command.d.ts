export interface PlatformEnv {
    readonly platform?: NodeJS.Platform;
    readonly env?: Readonly<Record<string, string | undefined>>;
}
/**
 * Auto-detect the platform clipboard reader. Wayland wins over X11 because
 * both variables are usually set on a Wayland session.
 *
 * Returning `undefined` is not an error: the use case falls through to the
 * input dialog.
 */
export declare function resolveClipboardCommand(info?: PlatformEnv): readonly string[] | undefined;
