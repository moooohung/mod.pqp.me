/** PqpNavi's guide and .dlc reader, built from the mod's source in wasm/pqpnavi. */

const WASM_JS_URL = '/wasm/pqpnavi/pqpnavi_wasm.js';
const WASM_BIN_URL = '/wasm/pqpnavi/pqpnavi_wasm_bg.wasm';

export interface Say {
  event: string;
  at_m: number | null;
  duration_ms: number;
  remaining_m: number | null;
  node: [number, number, number] | null;
  utterance_ids: number[];
  distance_m: number | null;
}

export interface Maneuver {
  index: number;
  event: string;
  node: [number, number, number];
}

interface Handle {
  reset(): void;
  step(snapshotJson: string): string;
  loadDlc(bytes: Uint8Array): string;
  clearDlc(): void;
  phraseMp3(id: number): Uint8Array | undefined;
}

interface WasmModule {
  default: (options: { module_or_path: ArrayBuffer }) => Promise<unknown>;
  PqpNaviGuide: new (cityKmh: number, highwayKmh: number) => Handle;
  routeManeuvers(routeJson: string): string;
}

export async function loadGuide(cityKmh: number, highwayKmh: number) {
  const res = await fetch(WASM_BIN_URL);
  if (!res.ok) throw new Error(`pqpnavi WASM HTTP ${res.status}`);
  const bin = await res.arrayBuffer();
  const mod = (await import(/* @vite-ignore */ WASM_JS_URL)) as WasmModule;
  await mod.default({ module_or_path: bin });
  const guide = new mod.PqpNaviGuide(cityKmh, highwayKmh);
  return {
    maneuvers: (route: object) => JSON.parse(mod.routeManeuvers(JSON.stringify(route))) as Maneuver[],
    step: (snapshot: object) => (JSON.parse(guide.step(JSON.stringify(snapshot))) as { say: Say | null }).say,
    reset: () => guide.reset(),
    /** Returns the number of phrases in the voice; throws on a file that is not one. */
    loadDlc: (bytes: Uint8Array) => (JSON.parse(guide.loadDlc(bytes)) as { phrase_count: number }).phrase_count,
    clearDlc: () => guide.clearDlc(),
    phraseMp3: (id: number) => guide.phraseMp3(id),
  };
}
