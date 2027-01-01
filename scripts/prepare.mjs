// Files made from the sources before dev and build: the page fonts, cut to the characters
// the pages can show, and the card numbers the card page reads.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import fontverter from 'fontverter';
import subsetFont from 'subset-font';
import { ensureSource } from '../wasm/sources.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => readFileSync(root + file, 'utf8');
const json = (file) => JSON.parse(read(file));

// ---- card numbers ----
ensureSource('sts2');
const cards = json('wasm/sts2/source/crates/sim/data/cards.json').cards;
const numbers = {};
for (const [id, { base, up }] of Object.entries(cards)) {
  const u = up ?? base;
  const cost = (c) => (c.x_cost ? 'X' : c.cost);
  numbers[id] = [base.type, base.target, cost(base), base.damage, base.block, cost(u), u.damage, u.block];
}
mkdirSync(root + 'src/generated', { recursive: true });
writeFileSync(root + 'src/generated/sts2-cards.json', JSON.stringify(numbers));

// ---- fonts ----
// The OFL keeps the name "Plex" for unchanged fonts, so the cut ones are "Mod Sans KR".
// Copyright (name ID 0) and licence (13, 14) stay as they are.
function rename(font) {
  const tables = [];
  for (let i = 0; i < font.readUInt16BE(4); i++) {
    const at = 12 + i * 16;
    const offset = font.readUInt32BE(at + 8);
    tables.push({ tag: font.toString('latin1', at, at + 4), data: Buffer.from(font.subarray(offset, offset + font.readUInt32BE(at + 12))) });
  }

  const name = tables.find((t) => t.tag === 'name');
  const old = name.data;
  if (old.readUInt16BE(0) !== 0) throw new Error('name table format');
  const count = old.readUInt16BE(2);
  const head = Buffer.from(old.subarray(0, 6 + count * 12));
  head.writeUInt16BE(head.length, 4);
  const strings = [];
  let used = 0;
  for (let i = 0; i < count; i++) {
    const at = 6 + i * 12;
    const utf16 = old.readUInt16BE(at) !== 1;
    const from = old.readUInt16BE(4) + old.readUInt16BE(at + 10);
    let bytes = Buffer.from(old.subarray(from, from + old.readUInt16BE(at + 8)));
    if (![0, 13, 14].includes(old.readUInt16BE(at + 6))) {
      const text = (utf16 ? Buffer.from(bytes).swap16().toString('utf16le') : bytes.toString('latin1'))
        .replaceAll('IBM Plex Sans KR', 'Mod Sans KR')
        .replaceAll('IBMPlexSansKR', 'ModSansKR');
      if (/plex/i.test(text)) throw new Error(`font name still says Plex: ${text}`);
      bytes = utf16 ? Buffer.from(text, 'utf16le').swap16() : Buffer.from(text, 'latin1');
    }
    head.writeUInt16BE(bytes.length, at + 8);
    head.writeUInt16BE(used, at + 10);
    strings.push(bytes);
    used += bytes.length;
  }
  name.data = Buffer.concat([head, ...strings]);

  const sum = (b) => {
    let s = 0;
    for (let i = 0; i < b.length; i += 4) s = (s + b.readUInt32BE(i)) >>> 0;
    return s;
  };
  const directory = Buffer.from(font.subarray(0, 12 + tables.length * 16));
  let offset = directory.length;
  const bodies = tables.map((t, i) => {
    const body = Buffer.alloc((t.data.length + 3) & ~3);
    t.data.copy(body);
    if (t.tag === 'head') body.writeUInt32BE(0, 8); // checkSumAdjustment, set below
    const at = 12 + i * 16;
    directory.writeUInt32BE(sum(body), at + 4);
    directory.writeUInt32BE(offset, at + 8);
    directory.writeUInt32BE(t.data.length, at + 12);
    offset += body.length;
    return body;
  });
  const out = Buffer.concat([directory, ...bodies]);
  const headAt = directory.readUInt32BE(12 + tables.findIndex((t) => t.tag === 'head') * 16 + 8);
  out.writeUInt32BE((0xb1b0afba - sum(out)) >>> 0, headAt + 8);
  return out;
}

const text = new Set([...Array.from({ length: 0x5f }, (_, i) => String.fromCharCode(0x20 + i)), ...'·−…→←↑↓©%×']);
const take = (s) => { for (const c of s) if (c.codePointAt(0) >= 32) text.add(c); };
for (const dir of ['src', 'build']) {
  for (const file of readdirSync(root + dir, { recursive: true })) {
    if (/\.(html|js|ts|css)$/.test(file)) take(read(`${dir}/${file}`));
  }
}
for (const table of Object.values(json('public/data/sts2-names.json'))) {
  for (const entry of Object.values(table)) take(entry.ko + entry.en);
}
const all = [...text].join('');
mkdirSync(root + 'public/assets/fonts', { recursive: true });
for (const [weight, name] of [[500, 'Medium'], [700, 'Bold']]) {
  const font = readFileSync(`${root}node_modules/@ibm/plex-sans-kr/fonts/complete/woff2/hinted/IBMPlexSansKR-${name}.woff2`);
  const cut = await subsetFont(font, all, { targetFormat: 'truetype', preserveNameIds: [13, 14] });
  const woff2 = await fontverter.convert(rename(cut), 'woff2', 'truetype');
  writeFileSync(`${root}public/assets/fonts/mod-sans-kr-${weight}.woff2`, woff2);
  console.log(`mod-sans-kr-${weight}.woff2: ${all.length} characters, ${woff2.length} bytes`);
}
