// Fetches the pinned upstream sources of the WASM packages into wasm/<package>/source.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

const sources = {
  sts2: {
    repo: 'https://github.com/moooohung/sts2-pqp-ai-guide.git',
    commit: '6ffe8ac5599f0a5d9381f3bc53586792412a32b9',
    patch: 'engine.patch',
    copies: [['engine', '.']],
  },
  pqpnavi: {
    repo: 'https://github.com/moooohung/pqpnavi.git',
    commit: '0238674bfbc1f36d59434fc0c78387b7bdfb1e70',
    patch: 'pqpnavi.patch',
    copies: [['LICENSE', 'LICENSE'], ['crates/navpack', 'crates/navpack'], ['crates/pqpnavi-core', 'crates/pqpnavi-core']],
  },
};

/** The source folder appears only when it is complete, so an interrupted fetch starts over. */
export function ensureSource(name) {
  const { repo, commit, patch, copies } = sources[name];
  const src = path.join(root, name, 'source');
  if (existsSync(src)) return;
  const upstream = path.join(root, 'target', `${name}-upstream`);
  const part = `${src}.part`;
  for (const dir of [upstream, part]) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
  }
  const git = (...args) => execFileSync('git', args, { cwd: upstream, stdio: 'inherit' });
  git('init', '-q');
  git('-c', 'core.autocrlf=false', 'fetch', '-q', '--depth', '1', repo, commit);
  git('-c', 'core.autocrlf=false', 'checkout', '-q', '--detach', commit);
  git('apply', path.join(root, name, patch));
  for (const [from, to] of copies) cpSync(path.join(upstream, from), path.join(part, to), { recursive: true });
  renameSync(part, src);
  rmSync(upstream, { recursive: true, force: true });
}
