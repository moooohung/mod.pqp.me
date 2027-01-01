/* tslint:disable */
/* eslint-disable */

export class PqpNaviGuide {
    free(): void;
    [Symbol.dispose](): void;
    clearDlc(): void;
    loadDlc(bytes: Uint8Array | number[]): string;
    constructor(city_kmh: number, highway_kmh: number);
    phraseMp3(id: number): Uint8Array | undefined;
    reset(): void;
    step(snapshot_json: string): string;
}

export function allEvents(): string;

export function hasCamera(pos_x: number, pos_y: number): boolean;

export function isHighway(name: string): boolean;

/**
 * The maneuvers the guide announces on a route, in route order, for the sign that shows the next one.
 */
export function routeManeuvers(route_json: string): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_pqpnaviguide_free: (a: number, b: number) => void;
    readonly allEvents: () => [number, number];
    readonly hasCamera: (a: number, b: number) => number;
    readonly isHighway: (a: number, b: number) => number;
    readonly pqpnaviguide_clearDlc: (a: number) => void;
    readonly pqpnaviguide_loadDlc: (a: number, b: number, c: number) => [number, number, number, number];
    readonly pqpnaviguide_new: (a: number, b: number) => number;
    readonly pqpnaviguide_phraseMp3: (a: number, b: number) => [number, number];
    readonly pqpnaviguide_reset: (a: number) => void;
    readonly pqpnaviguide_step: (a: number, b: number, c: number) => [number, number, number, number];
    readonly routeManeuvers: (a: number, b: number) => [number, number, number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __externref_table_dealloc: (a: number) => void;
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
