// Writes public/third-party-notices.txt. Run it again after a dependency of the site or of the WASM builds changes.
// Needs npm install and cargo-about (on PATH or named by CARGO_ABOUT).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8').replaceAll('\r\n', '\n').trim();
const version = (pkg) => JSON.parse(read(`node_modules/${pkg}/package.json`)).version;

const builds = [
  ['wasm/sts2/source', 'crates/aiplay/Cargo.toml', '--no-default-features', '--features', 'native'],
  ['wasm/pqpnavi/source', 'crates/pqpnavi-wasm/Cargo.toml'],
];
// One entry per distinct licence text, with every crate that carries it.
const licences = new Map();
// cargo-about will not print to a pipe under PowerShell, so it writes a file.
const tmp = mkdtempSync(path.join(tmpdir(), 'notices-'));
for (const [cwd, manifest, ...features] of builds) {
  const json = path.join(tmp, 'about.json');
  execFileSync(
    process.env.CARGO_ABOUT ?? 'cargo-about',
    ['generate', '--locked', '--format', 'json', '-o', json, '-c', path.join(root, 'wasm', 'about.toml'), '--manifest-path', manifest, ...features],
    { cwd: path.join(root, cwd), stdio: 'inherit' },
  );
  for (const l of JSON.parse(readFileSync(json, 'utf8')).licenses) {
    if (l.id.startsWith('AGPL')) continue; // the site's own crates
    const text = l.text.replaceAll('\r\n', '\n').trim();
    const key = text.replace(/\s+/g, ' ');
    const entry = licences.get(key) ?? { id: l.id, text, crates: new Map() };
    for (const { crate } of l.used_by) entry.crates.set(`${crate.name} ${crate.version}`, crate.repository ?? `https://crates.io/crates/${crate.name}/${crate.version}`);
    licences.set(key, entry);
  }
}

rmSync(tmp, { recursive: true });

const rule = '='.repeat(100);
const part = (title, ...body) => [rule, title, rule, ...body].join('\n\n');

const out = [
  'Third-party material on mod.pqp.me\n\nThe site is AGPL-3.0-or-later (LICENSE in https://github.com/moooohung/mod.pqp.me). What follows comes from others and keeps its own licence.',
  part(`three.js ${version('three')} (in the JavaScript bundle), MIT`, read('node_modules/three/LICENSE')),
  part(`Vite ${version('vite')} (its module preload helper, in the JavaScript bundle), MIT`, read('node_modules/vite/LICENSE.md').split('# Licenses of bundled dependencies')[0].trim()),
  part(`IBM Plex Sans KR ${version('@ibm/plex-sans-kr')} (cut to the characters of the pages and served under the name Mod Sans KR), SIL Open Font License 1.1`, read('public/assets/fonts/OFL.txt')),
  part(
    'Rust crates of the two WASM files (some only take part in the build)',
    'They are also linked with the Rust standard library, MIT OR Apache-2.0, Copyright (c) The Rust Project Contributors.\n' +
      'burn-optim 0.22.1 is used as a changed copy, in wasm/sts2/source/vendor. The source of an MPL-2.0 crate is at the address next to it.',
  ),
  ...[...licences.values()].map((l) =>
    part(`${l.id}: ${l.crates.size} crate(s)`, [...l.crates].map(([name, url]) => `${name}  ${url}`).join('\n'), l.text),
  ),
  part(
    'Korean voice clips (voices/pqpnavi-ko)',
    'Speech made with Fish Audio (model Drama 3, voice "하윤 Hayoon", a designed voice published by Fish Official).\n' +
      'The three chimes (61440 to 61442) are tones made for this site. None of these files comes from KakaoNavi.',
  ),
  part(
    'Games and their names',
    'Card names in data/sts2-names.json are from Slay the Spire 2 by Mega Crit.\n' +
      'The weapon models (assets/models) are original work (new geometry, UVs and paint), made as fan work after the designs\n' +
      'of Hades and Hades II by Supergiant Games.\n' +
      'No images, music or sounds of any game are part of this site.\n' +
      'Slay the Spire, Hades, Grand Theft Auto and KakaoNavi belong to their owners; this site is not affiliated with them.',
  ),
].join('\n\n');

writeFileSync(path.join(root, 'public', 'third-party-notices.txt'), `${out}\n`);
console.log(`public/third-party-notices.txt: ${licences.size} crate licence texts`);
