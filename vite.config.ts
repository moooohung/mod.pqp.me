import { existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { designPages } from './build/pages';

const sts2Bytes = [
  'public/data/sts2-names.json',
  'public/wasm/sts2/sts2_aiplay_bg.wasm',
  'public/data/sts2-policy.safetensors',
].reduce((sum, file) => sum + statSync(file).size, 0);

// Recorded voice clips that exist now; the page requests no others.
const clipDir = 'public/voices/pqpnavi-ko';
const voiceClips = existsSync(clipDir)
  ? readdirSync(clipDir).flatMap((name) => /^(\d+)\.mp3$/.exec(name)?.[1] ?? []).map(Number)
  : [];

const page = (name: string) => fileURLToPath(new URL(`${name}.html`, import.meta.url));

export default defineConfig({
  base: '/',
  plugins: [designPages()],
  define: {
    __STS2_BYTES__: JSON.stringify(sts2Bytes),
    __VOICE_CLIPS__: JSON.stringify(voiceClips),
  },
  // The design draws with three's WebGPU renderer, which falls back to WebGL2 by itself.
  resolve: { alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },
  build: {
    target: 'es2023',
    outDir: 'dist',
    // Only content-hashed files go here: deploy/mod.pqp.me.caddy has this folder cached for a year.
    assetsDir: 'hashed',
    emptyOutDir: true,
    rollupOptions: { input: { index: page('index'), cards: page('cards'), navi: page('navi'), arms: page('arms') } },
  },
  worker: {
    format: 'es',
  },
});
