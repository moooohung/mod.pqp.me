/// <reference lib="webworker" />

const POLICY_REMOTE_URL = 'https://sts.pqp.me/api/aiplay/policy/latest';
const POLICY_LOCAL_URL = '/data/sts2-policy.safetensors';
const NAMES_URL = '/data/sts2-names.json';
const WASM_JS_URL = '/wasm/sts2/sts2_aiplay.js';
const WASM_BIN_URL = '/wasm/sts2/sts2_aiplay_bg.wasm';

interface WasmModule {
  default: (options: { module_or_path: Uint8Array }) => Promise<unknown>;
  NativeAiPlay: new (weights: Uint8Array) => NativeAiPlayHandle;
}

interface NativeAiPlayHandle {
  meta(): string;
  start(seed: bigint, options: string): string;
  advance(max: number): string;
  finish(): string;
  currentState(): string;
  chooseSlot(slot: number): string;
  free(): void;
}

type WorkerRequest =
  | { type: 'init'; useRemotePolicy?: boolean }
  | { type: 'start'; seed: string; character: string; ascension: number }
  | { type: 'currentState' }
  | { type: 'chooseSlot'; slot: number }
  | { type: 'advance'; max: number }
  | { type: 'finish' };

let engine: NativeAiPlayHandle | null = null;
let names: unknown = null;
let loadedBytes = 0;

async function fetchWithProgress(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok || !res.body) {
    throw new Error(`${url} HTTP ${res.status}`);
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    length += value.byteLength;
    loadedBytes += value.byteLength;
    self.postMessage({ type: 'progress', loaded: loadedBytes });
  }
  const merged = new Uint8Array(length);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged;
}

async function handleInit(useRemotePolicy: boolean): Promise<void> {
  if (engine) {
    self.postMessage({ type: 'ready', meta: JSON.parse(engine.meta()), names, policySource: 'cached' });
    return;
  }

  loadedBytes = 0;
  names = JSON.parse(new TextDecoder().decode(await fetchWithProgress(NAMES_URL)));
  const wasmBytes = await fetchWithProgress(WASM_BIN_URL);

  let weightsBytes: Uint8Array;
  let policySource: 'remote' | 'local' = 'local';
  if (useRemotePolicy) {
    try {
      weightsBytes = await fetchWithProgress(POLICY_REMOTE_URL);
      policySource = 'remote';
    } catch {
      weightsBytes = await fetchWithProgress(POLICY_LOCAL_URL);
    }
  } else {
    weightsBytes = await fetchWithProgress(POLICY_LOCAL_URL);
  }

  self.postMessage({ type: 'compile' });
  const mod = (await import(/* @vite-ignore */ WASM_JS_URL)) as WasmModule;
  await mod.default({ module_or_path: wasmBytes });
  engine = new mod.NativeAiPlay(weightsBytes);

  console.info(`[sts2] wasm ${wasmBytes.byteLength} B, policy ${weightsBytes.byteLength} B (${policySource})`);
  self.postMessage({ type: 'ready', meta: JSON.parse(engine.meta()), names, policySource });
}

self.onmessage = async (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data;
  try {
    switch (msg.type) {
      case 'init': {
        await handleInit(Boolean(msg.useRemotePolicy));
        break;
      }
      case 'start': {
        if (!engine) throw new Error('Engine not initialized');
        const options = JSON.stringify({
          character: msg.character,
          ascension: msg.ascension,
          frames: true,
        });
        const header = JSON.parse(engine.start(BigInt(msg.seed), options));
        const state = JSON.parse(engine.currentState());
        self.postMessage({ type: 'started', header, state });
        break;
      }
      case 'currentState': {
        if (!engine) throw new Error('Engine not initialized');
        const state = JSON.parse(engine.currentState());
        self.postMessage({ type: 'state', state });
        break;
      }
      case 'chooseSlot': {
        if (!engine) throw new Error('Engine not initialized');
        const step = JSON.parse(engine.chooseSlot(msg.slot));
        const state = JSON.parse(engine.currentState());
        self.postMessage({ type: 'stepped', step, state });
        break;
      }
      case 'advance': {
        if (!engine) throw new Error('Engine not initialized');
        const adv = JSON.parse(engine.advance(msg.max));
        const state = JSON.parse(engine.currentState());
        self.postMessage({ type: 'advanced', adv, state });
        break;
      }
      case 'finish': {
        if (!engine) throw new Error('Engine not initialized');
        const result = JSON.parse(engine.finish());
        self.postMessage({ type: 'finished', result });
        break;
      }
    }
  } catch (err) {
    self.postMessage({
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
