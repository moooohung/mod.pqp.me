// Rebuilds public/data/sts2-names.json: Korean and English names (titles only, no
// descriptions or art) from an installed copy of the game.
// Usage: node scripts/extract-names.mjs <SlayTheSpire2.pck> <engine crates/sim/src/run/events/native_identity.rs>
import { closeSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';

const [pck, identity] = process.argv.slice(2);
if (!pck || !identity) throw new Error('usage: node scripts/extract-names.mjs <SlayTheSpire2.pck> <native_identity.rs>');

const fd = openSync(pck, 'r');
let pos = 0;
function read(length, at = pos) {
  const buf = Buffer.alloc(length);
  readSync(fd, buf, 0, length, at);
  pos = at + length;
  return buf;
}

const header = read(112, 0);
const base = Number(header.readBigUInt64LE(24));
const directory = Number(header.readBigUInt64LE(32));
const count = read(4, directory).readUInt32LE(0);
const files = new Map();
for (let i = 0; i < count; i++) {
  const nameLength = read(4).readUInt32LE(0);
  const name = read(nameLength).toString('utf8').replace(/\0+$/, '');
  const entry = read(16);
  pos += 20; // md5 + flags
  files.set(name, [Number(entry.readBigUInt64LE(0)), Number(entry.readBigUInt64LE(8))]);
}

function table(lang, file) {
  const [offset, length] = files.get(`localization/${lang}/${file}.json`);
  return JSON.parse(read(length, base + offset).toString('utf8').replace(/^\uFEFF/, ''));
}

const plain = (text) => text.replace(/\[[^\]]*\]/g, '').replace(/\s*#C\{Count\}/g, '').trim();

function collect(file, pattern, out = {}) {
  const en = table('eng', file);
  const ko = table('kor', file);
  for (const key of Object.keys(en).sort()) {
    const match = pattern.exec(key);
    if (!match) continue;
    const id = match.slice(1).join('.');
    out[id] ??= { en: plain(en[key]), ko: plain(ko[key] ?? en[key]) };
  }
  return out;
}

const title = /^([A-Z0-9_]+)\.title$/;
const name = /^([A-Z0-9_]+)\.name$/;
const eventOption = /^([A-Z0-9_]+)\.pages\.[A-Z0-9_]+\.options\.([A-Z0-9_]+)\.title$/;

const out = {
  cards: collect('cards', title),
  monsters: collect('monsters', name),
  potions: collect('potions', title),
  relics: collect('relics', title),
  powers: collect('powers', title),
  events: collect('events', title),
  ancients: collect('ancients', title),
  characters: collect('characters', title),
  intents: collect('intents', title),
  restOptions: collect('rest_site_ui', /^OPTION_([A-Z0-9_]+)\.name$/),
};

// The simulator has its own option ids; native_identity.rs pairs each with the
// game's C# handler name, which ends in the option's localization key.
const options = collect('events', eventOption);
const snake = (text) =>
  text.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/([A-Z])([A-Z][a-z])/g, '$1_$2').toUpperCase();
out.eventOptions = {};
for (const [, event, id, handler] of readFileSync(identity, 'utf8').matchAll(/\((\w+), "([^"]+)", (\w+)\)/g)) {
  const eventId = snake(event);
  const words = snake(handler.startsWith(event) ? handler.slice(event.length) : handler).split('_');
  const suffixes = words.map((_, i) => words.slice(i).join('_'));
  const hit = [...suffixes, id.toUpperCase()].map((s) => options[`${eventId}.${s}`]).find(Boolean);
  if (hit) out.eventOptions[`${eventId}.${id}`] = hit;
  else console.log('no option title', `${eventId}.${id}`);
}
// Menus the simulator builds itself: ids that equal the game's key, and the
// options the simulator repeats across pages under one id.
for (const [key, entry] of Object.entries(options)) {
  const [eventId, option] = key.split('.');
  out.eventOptions[`${eventId}.${option.toLowerCase()}`] ??= entry;
}
out.eventOptions['COLOSSAL_FLOWER.extract'] = options['COLOSSAL_FLOWER.EXTRACT_CURRENT_PRIZE_1'];
out.eventOptions['COLOSSAL_FLOWER.reach_deeper'] = options['COLOSSAL_FLOWER.REACH_DEEPER_1'];
out.eventOptions['SLIPPERY_BRIDGE.hold_on'] = options['SLIPPERY_BRIDGE.HOLD_ON_0'];

closeSync(fd);
const dst = new URL('../public/data/sts2-names.json', import.meta.url);
writeFileSync(dst, JSON.stringify(out));
for (const [category, entries] of Object.entries(out)) {
  console.log(category, Object.keys(entries).length);
}
