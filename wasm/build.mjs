// Builds both served WASM packages from the sources next to this file.
// Usage: node wasm/build.mjs [output folder] [sts2|pqpnavi ...]
// Needs rustup, Node and wasm-bindgen CLI 0.2.132 (on PATH or named by WASM_BINDGEN).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STS2_REPO = 'https://github.com/moooohung/sts2-pqp-ai-guide.git';
const STS2_COMMIT = '6ffe8ac5599f0a5d9381f3bc53586792412a32b9';
const PQPNAVI_REPO = 'https://github.com/moooohung/pqpnavi.git';
const PQPNAVI_COMMIT = '0238674bfbc1f36d59434fc0c78387b7bdfb1e70';

const BINDGEN_VERSION = '0.2.132';
const BINARYEN = 'version_134.a';
const BINARYEN_SHA256 = 'ef0abc38c2ff255e767709ee8796597bfb728f3eb5715eed9041b6398ac7ed16';

const root = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const out = path.resolve(args[0] ?? path.join(root, '..', 'public', 'wasm'));
const target = path.resolve(process.env.CARGO_TARGET_DIR ?? path.join(root, 'target'));
const cargoHome = path.resolve(process.env.CARGO_HOME ?? path.join(homedir(), '.cargo'));
const bindgen = process.env.WASM_BINDGEN ?? 'wasm-bindgen';

const packages = {
  sts2: {
    cwd: 'sts2/source',
    cargo: ['-p', 'sts2_aiplay', '--lib', '--no-default-features', '--features', 'native'],
    crate: 'sts2_aiplay',
    optimize: true,
  },
  pqpnavi: {
    cwd: 'pqpnavi',
    cargo: ['-p', 'pqpnavi_wasm'],
    crate: 'pqpnavi_wasm',
    optimize: false,
  },
};

const found = execFileSync(bindgen, ['--version'], { encoding: 'utf8' }).trim();
if (found !== `wasm-bindgen ${BINDGEN_VERSION}`) throw new Error(`need wasm-bindgen ${BINDGEN_VERSION}, found "${found}"`);

// Keeps the builder's folders out of the panic messages compiled into the files.
const remap = [[cargoHome, '/cargo'], [root, '/source'], [target, '/target']]
  .map(([from, to]) => `--remap-path-prefix=${from}=${to}`);
const env = { ...process.env, CARGO_TARGET_DIR: target, CARGO_ENCODED_RUSTFLAGS: remap.join('\x1f') };

async function wasmOpt() {
  const tools = path.join(target, 'binaryen');
  const home = path.join(tools, `binaryen-${BINARYEN}`);
  const exe = path.join(home, 'bin', process.platform === 'win32' ? 'wasm-opt.exe' : 'wasm-opt');
  if (existsSync(exe)) return exe;
  if (process.platform !== 'win32') throw new Error('pin this platform\'s Binaryen archive first');
  const name = `binaryen-${BINARYEN}-x86_64-windows.tar.gz`;
  const res = await fetch(`https://github.com/WebAssembly/binaryen/releases/download/${BINARYEN}/${name}`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (hash !== BINARYEN_SHA256) throw new Error(`${name}: SHA-256 ${hash} does not match the pin`);
  mkdirSync(tools, { recursive: true });
  writeFileSync(path.join(tools, name), bytes);
  // Windows' own tar; Git's cannot read a drive letter.
  execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xzf', name], { cwd: tools, stdio: 'inherit' });
  return exe;
}

function ensureSts2Source() {
  const src = path.join(root, 'sts2', 'source');
  if (existsSync(path.join(src, 'Cargo.toml'))) return src;
  const tmp = path.join(target, 'sts2-upstream');
  if (!existsSync(path.join(tmp, '.git'))) {
    mkdirSync(tmp, { recursive: true });
    execFileSync('git', ['init'], { cwd: tmp, stdio: 'inherit' });
    execFileSync('git', ['remote', 'add', 'origin', STS2_REPO], { cwd: tmp, stdio: 'inherit' });
    execFileSync('git', ['fetch', '--depth', '1', 'origin', STS2_COMMIT], { cwd: tmp, stdio: 'inherit' });
    execFileSync('git', ['checkout', '--detach', STS2_COMMIT], { cwd: tmp, stdio: 'inherit' });
  }
  const patch = path.join(root, 'sts2', 'engine.patch');
  execFileSync('git', ['apply', '--check', patch], { cwd: tmp, stdio: 'inherit' });
  execFileSync('git', ['apply', patch], { cwd: tmp, stdio: 'inherit' });
  mkdirSync(path.dirname(src), { recursive: true });
  execFileSync('node', ['-e', 'require("node:fs").cpSync(process.argv[1], process.argv[2], { recursive: true })', path.join(tmp, 'engine'), src], { stdio: 'inherit' });
  return src;
}

function ensurePqpnaviSource() {
  const src = path.join(root, 'pqpnavi', 'source');
  if (existsSync(path.join(src, 'crates', 'pqpnavi-core', 'Cargo.toml'))) return src;
  const tmp = path.join(target, 'pqpnavi-upstream');
  if (!existsSync(path.join(tmp, '.git'))) {
    mkdirSync(tmp, { recursive: true });
    execFileSync('git', ['init'], { cwd: tmp, stdio: 'inherit' });
    execFileSync('git', ['remote', 'add', 'origin', PQPNAVI_REPO], { cwd: tmp, stdio: 'inherit' });
    execFileSync('git', ['fetch', '--depth', '1', 'origin', PQPNAVI_COMMIT], { cwd: tmp, stdio: 'inherit' });
    execFileSync('git', ['checkout', '--detach', PQPNAVI_COMMIT], { cwd: tmp, stdio: 'inherit' });
  }
  const patch = path.join(root, 'pqpnavi', 'pqpnavi.patch');
  execFileSync('git', ['apply', '--check', patch], { cwd: tmp, stdio: 'inherit' });
  execFileSync('git', ['apply', patch], { cwd: tmp, stdio: 'inherit' });
  mkdirSync(path.join(src, 'crates'), { recursive: true });
  execFileSync('node', ['-e', 'const fs=require("node:fs"),p=require("node:path");const[t,s]=process.argv.slice(1);fs.cpSync(p.join(t,"LICENSE"),p.join(s,"LICENSE"));for(const c of["navpack","pqpnavi-core"])fs.cpSync(p.join(t,"crates",c),p.join(s,"crates",c),{recursive:true});', tmp, src], { stdio: 'inherit' });
  return src;
}

const names = args.length > 1 ? args.slice(1) : Object.keys(packages);
for (const name of names) {
  const p = packages[name];
  if (!p) throw new Error(`unknown package ${name}`);
  if (name === 'sts2') ensureSts2Source();
  if (name === 'pqpnavi') ensurePqpnaviSource();
  execFileSync('cargo', ['build', '--release', '--locked', '--target', 'wasm32-unknown-unknown', '-j', '8', ...p.cargo],
    { cwd: path.join(root, p.cwd), env, stdio: 'inherit' });
  const dir = path.join(out, name);
  execFileSync(bindgen, ['--target', 'web', '--out-dir', dir, '--out-name', p.crate,
    path.join(target, 'wasm32-unknown-unknown', 'release', `${p.crate}.wasm`)], { stdio: 'inherit' });
  const wasm = path.join(dir, `${p.crate}_bg.wasm`);
  if (p.optimize) execFileSync(await wasmOpt(), ['-O3', wasm, '-o', wasm], { stdio: 'inherit' });
  console.log(`${name}: ${statSync(wasm).size} bytes, SHA-256 ${createHash('sha256').update(readFileSync(wasm)).digest('hex')}`);
}
