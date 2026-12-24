import type { InitOptions, EasyQA as Instance } from "./types.js";
export type * from "./types.js";
/** Version of the SDK. */
export declare const VERSION: string;
/**
 * Starts EasyQA and returns the running instance. Never throws; a second call returns the first instance.
 *
 * ```ts
 * const qa = init({ key: "eqa_ik_...", game: "LastPost", build: "0.4.3" });
 * ```
 */
export declare const init: (options: InitOptions) => Instance;
/** The same as `init`, for code that reads `EasyQA.init(...)` like the script tag does. */
export declare const EasyQA: {
    readonly init: (options: InitOptions) => Instance;
};
/** The running SDK. */
export type EasyQA = Instance;
