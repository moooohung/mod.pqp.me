/* tslint:disable */
/* eslint-disable */

/**
 * One worker's policy and its current episode. The episode keeps the policy it started with.
 */
export class NativeAiPlay {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Plays up to `max` decisions: `{frames,maps,decisions,done,fault}` (frames only when requested).
     */
    advance(max: number): string;
    /**
     * Applies a human-selected legal candidate slot and advances one decision.
     */
    chooseSlot(slot: number): string;
    /**
     * Current decision state with AI probability for every legal slot.
     */
    currentState(): string;
    /**
     * Ends the episode: a completed game gives its C2 rows/META and the replay end row;
     * a fault (simulator-unsupported scene or decision cap) is never trainable.
     */
    finish(): string;
    inputSnapshot(): string;
    meta(): string;
    constructor(weights: Uint8Array | number[]);
    /**
     * Headless farm episode: start, play to the end, finish.
     */
    playEpisode(seed: bigint, options: string): string;
    /**
     * Read-only production parity probe: all legal slots, not just the sampled action.
     */
    policyOutput(): string;
    sampleParty(seed: bigint): string;
    /**
     * Starts a solo game; returns the replay header (without maps) as JSON.
     */
    start(seed: bigint, options: string): string;
}

/**
 * Low-level worker-owned simulator. Policy statistics must come from the
 * sampler, not from the simulator; the C2 facade is intentionally not claimed.
 */
export class ReplaySession {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Returns false without advancing on invalid caller input.
     */
    advance(action: number, behavior_logp: number, value: number): boolean;
    done(): boolean;
    fault(): string;
    legal_actions(): Uint32Array;
    constructor(seed: bigint);
    observation(): Uint8Array;
    reward(): number;
}

/**
 * Package provenance shown on the page and written to the package manifest.
 */
export function buildInfo(): string;

/**
 * A recorded human run (gzipped or plain `sts2-human-run-v2`) as dashboard replay data:
 * `{header,maps,frames,end,complete,failure}` (sts2_human_replay::view::replay).
 */
export function humanReplay(recording: Uint8Array | number[]): string;

/**
 * Diagnostic first-legal policy (logp=0, V=0), NOT checkpoint self-play.
 * Includes every observation byte, selected action, reward bits and refusal.
 * Bounded independently of episode length; cannot enter a training queue.
 */
export function parity_probe(seed: bigint, steps: number): Uint8Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_nativeaiplay_free: (a: number, b: number) => void;
    readonly __wbg_replaysession_free: (a: number, b: number) => void;
    readonly buildInfo: () => [number, number];
    readonly humanReplay: (a: number, b: number) => [number, number];
    readonly nativeaiplay_advance: (a: number, b: number) => [number, number, number, number];
    readonly nativeaiplay_chooseSlot: (a: number, b: number) => [number, number, number, number];
    readonly nativeaiplay_currentState: (a: number) => [number, number, number, number];
    readonly nativeaiplay_finish: (a: number) => [number, number, number, number];
    readonly nativeaiplay_inputSnapshot: (a: number) => [number, number, number, number];
    readonly nativeaiplay_meta: (a: number) => [number, number];
    readonly nativeaiplay_new: (a: number, b: number) => [number, number, number];
    readonly nativeaiplay_playEpisode: (a: number, b: bigint, c: number, d: number) => [number, number, number, number];
    readonly nativeaiplay_policyOutput: (a: number) => [number, number, number, number];
    readonly nativeaiplay_sampleParty: (a: number, b: bigint) => [number, number, number, number];
    readonly nativeaiplay_start: (a: number, b: bigint, c: number, d: number) => [number, number, number, number];
    readonly parity_probe: (a: bigint, b: number) => [number, number];
    readonly replaysession_advance: (a: number, b: number, c: number, d: number) => number;
    readonly replaysession_done: (a: number) => number;
    readonly replaysession_fault: (a: number) => [number, number];
    readonly replaysession_legal_actions: (a: number) => [number, number];
    readonly replaysession_new: (a: bigint) => number;
    readonly replaysession_observation: (a: number) => [number, number];
    readonly replaysession_reward: (a: number) => number;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
