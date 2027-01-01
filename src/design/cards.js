import { getStrings } from '../i18n';
import { createLabeler } from '../trials/sts2Names';
import CARD_DATA from '../generated/sts2-cards.json';
import { STROKE, cover } from './lib/frame.js';
import { clamp, damp, loadThree, makeRenderer, reduced, runLoop, spring, toon } from './lib/gfx.js';
import { CARDS, HEROES, RED, TEAL, backdrop, burst, cardArt, flask, glyph, hash, heroArt, icon, wellArt } from './lib/lino.js';
import { inked } from './lib/things.js';
import { makeVessel } from './lib/vessel.js';
import { lang, onLang, t as say } from './lib/i18n.js';

const root = document.querySelector('.fight');
const $ = (s) => root.querySelector(s);
const cov = cover(root, STROKE.cards);
const query = new URLSearchParams(location.search);
const wait = (ms) => new Promise((ok) => setTimeout(ok, reduced.matches ? Math.min(ms, 260) : ms));
const flat = () => innerHeight <= 500 && innerWidth >= 600;
const small = () => root.clientWidth <= 900 || flat();
const upright = () => root.clientWidth < root.clientHeight && root.clientWidth <= 760;

const CHARACTER = { ironclad: 'IRONCLAD', silent: 'SILENT', regent: 'REGENT', necro: 'NECROBINDER', defect: 'DEFECT' };
const COLOR = { atk: RED, all: RED, def: TEAL, draw: TEAL, pow: CARDS.ember.color };
const GLYPH = { atk: 'sword', all: 'sword', def: 'shield', draw: 'cards', pow: 'up' };
const TYPES = ['SKILL', 'POWER', 'STATUS', 'CURSE'];
const FLASKS = ['#c8452e', '#2c7a78', '#d39a25'];
const MAP_KIND = { MONSTER: 'fight', ELITE: 'elite', BOSS: 'boss', SHOP: 'shop', REST_SITE: 'rest', TREASURE: 'chest', UNKNOWN: 'event', ANCIENT: 'event' };
const ENDS = new Set(['end_turn', 'confirm_choice', 'skip']);
const PASSES = new Set(['skip', 'skip_rewards', 'skip_potion', 'skip_relic']);

/* ---- the engine: the mod's simulator and policy, in a worker ---- */
const worker = new Worker(new URL('../trials/sts2Worker.ts', import.meta.url), { type: 'module' });
let pending = null;
const settle = (key, value) => { const p = pending; pending = null; p?.[key](value); };
worker.onmessage = ({ data }) => {
  if (data.type === 'progress') cov.set(0.04 + 0.7 * Math.min(1, data.loaded / __STS2_BYTES__));
  else if (data.type === 'error') settle('reject', new Error(data.message));
  else if (data.type !== 'compile') settle('resolve', data);
};
worker.onerror = (e) => settle('reject', new Error(e.message || 'the engine worker stopped'));
const rpc = (message) => new Promise((resolve, reject) => { pending = { resolve, reject }; worker.postMessage(message); });

let names = null, labeler = null, state = null, st = null;
let busy = true, ai = false, picked = null, hero = HEROES[0], seed = query.get('seed'), maps = new Map();
const missing = new Set();
function relabel() {
  labeler = createLabeler(names, lang(), getStrings(lang()).sts2, (what) => { if (!missing.has(what)) { missing.add(what); console.warn(`[sts2] no name for ${what}`); } });
}
const noteMaps = (found) => { for (const [act, nodes] of Object.entries(found ?? {})) maps.set(Number(act), nodes); };

/* a card as the view draws it: `art` picks the drawing, the numbers are the simulator's */
function face(id, up, cost, damage, block) {
  const data = CARD_DATA[id] ?? CARD_DATA[id.replace(/_(CARD|STATUS)$/, '')];
  const type = data?.[0] ?? 'SKILL';
  const kind = type === 'ATTACK' ? (data[1] === 'ALL_ENEMIES' ? 'all' : 'atk') : type === 'POWER' ? 'pow' : block > 0 ? 'def' : 'draw';
  const art = id.startsWith('STRIKE_') ? 'strike' : id.startsWith('DEFEND_') ? 'guard' : id === 'BASH' ? 'bash' : id;
  CARDS[art] ??= { kind, color: COLOR[kind] };
  return { id, up, type, kind, art, color: COLOR[kind], cost: data?.[2] === 'X' ? 'X' : cost == null || cost < 0 ? '' : cost, num: kind === 'atk' || kind === 'all' ? damage : kind === 'def' ? block : null };
}
const listed = (id, up) => { const d = CARD_DATA[id] ?? CARD_DATA[id.replace(/_(CARD|STATUS)$/, '')], at = up ? 5 : 2; return face(id, up, d?.[at], d?.[at + 1], d?.[at + 2]); };
const label = (c) => (c.pot ? labeler.potion(c.id) : labeler.card(c.id, c.up));
const rules = (c) => (c.pot ? say('potions') : c.num > 0 ? say(`d_${c.kind}`, c.num) : c.kind === 'atk' || c.kind === 'all' ? say('attack') : say(`t_${TYPES.includes(c.type) ? c.type : 'SKILL'}`));

/* ---- the simulator's state as the view reads it ---- */
const NOTHING = { hand: [], potions: [], foes: [], acts: [], hp: 0, max: 1, block: 0, energy: 0, men: 3, combat: '', over: '' };
function build(s, prev = NOTHING) {
  const fr = s.frame ?? {};
  const combat = s.phase === 'COMBAT' && fr.foes ? `${s.act}-${fr.fl}-${fr.combat_id}` : '';
  const had = new Set(prev.hand.map((c) => c.key));
  const hand = (fr.hand ?? []).map((h, i) => { const key = `c${fr.hand_instances?.[i]?.instance_id ?? `i${i}`}`; return { ...face(h[0], h[1] > 0, h[2], h[4], h[5]), key, fresh: !had.has(key) }; });
  const potions = (fr.pv ?? []).flatMap((id, i) => (id ? [{ key: `p${i}`, id, pot: true, color: FLASKS[hash(id) % FLASKS.length] }] : []));
  const named = combat ? labeler.foeNames(fr.foes.map((f) => f[0])) : [];
  const foes = combat ? fr.foes.map(([id, hp, max, block, intents, damage, hits, dead], i) => ({ id, key: `f${combat}-${fr.foe_ids[i]}`, hp, max, block, intents, damage, hits, dead: !!dead || hp <= 0, name: named[i] })) : [];
  const out = { combat, hand, potions, foes, hp: fr.hp ?? prev.hp, max: fr.mhp ?? prev.max, block: fr.blk ?? 0, energy: fr.en ?? 0, men: fr.men ?? prev.men, over: '' };
  const acts = combat ? fightActs(s.actions, out) : null;
  out.view = acts ? 'fight' : viewOf(s);
  out.acts = acts ?? [];
  return out;
}

/* Every legal move of a fight, on the card, flask or button that makes it. Null: the choice needs a screen of its own. */
function fightActs(actions, of) {
  const out = [], flasks = new Map();
  let at = 0;
  for (const { slot, prob, action: d } of actions) {
    const foe = d.target?.kind === 'enemy' ? `f${of.combat}-${d.target.id}` : null;
    const put = (key, end) => out.push({ key, foe, slot, p: prob, end });
    if (d.kind === 'discard_potion') continue;
    if (d.kind === 'play_card') { if (!of.hand[d.hand_index]) return null; put(of.hand[d.hand_index].key); }
    else if (d.kind === 'use_potion') {
      const id = `${d.potion_id}|${foe}`, n = flasks.get(id) ?? 0, flask = of.potions.filter((p) => p.id === d.potion_id)[n];
      flasks.set(id, n + 1);
      if (flask) put(flask.key);
    } else if (ENDS.has(d.kind)) put('end', d.kind);
    else if (d.kind === 'choose' && d.card_id) {
      while (at < of.hand.length && (of.hand[at].id !== d.card_id || of.hand[at].up !== !!d.upgraded)) at++;
      if (at >= of.hand.length) return null;
      put(of.hand[at++].key);
    } else return null;
  }
  return out;
}

/* Legal moves that read the same are one option. Throwing a potion away is offered only when nothing else is. */
function choices() {
  const open = state.actions.filter((a) => a.action.kind !== 'discard_potion');
  const groups = new Map();
  for (const { slot, prob, action: d } of open.length ? open : state.actions) {
    const k = [d.kind, d.card_id, d.upgraded, d.card_ids, d.relic_id, d.potion_id, d.option_id, d.coord, d.price, d.target?.id].join('|');
    const g = groups.get(k) ?? { data: d, p: 0, top: -1, slots: [] };
    g.p += prob; g.slots.push(slot);
    if (prob > g.top) { g.top = prob; g.slot = slot; }
    groups.set(k, g);
  }
  return [...groups.values()];
}
const isCard = (d) => d.card_id && d.price === undefined && (d.kind === 'pick_card' || d.kind === 'choose');
function viewOf(s) {
  if (s.actions.some((a) => a.action.kind === 'move') && maps.has(s.act)) return 'map';
  if (s.phase === 'EVENT' && s.actions.some((a) => a.action.kind === 'event_choice')) return 'event';
  const keys = new Map(s.actions.filter((a) => a.action.kind !== 'discard_potion').map(({ action: d }) => [`${d.kind}|${d.card_id}|${d.upgraded}`, d]));
  const all = [...keys.values()], cards = all.filter(isCard), other = all.filter((d) => !isCard(d));
  return cards.length && cards.length <= 3 && other.length === 1 && PASSES.has(other[0].kind) ? 'card' : 'reward';
}

/* ---- view ---- */
const hand = $('.hand'), foesEl = $('.foes'), pots = $('.potions'), peek = $('.peek'), scene = $('.scene');
const foeEl = (key) => foesEl.querySelector(`[data-foe="${key}"]`);
const pct = (p) => (p < 0.01 ? '<1' : String(Math.round(p * 100)));
const cardHtml = (c) => `<span class="cost">${c.cost}</span><span class="art">${cardArt(c.art, 'aria-hidden="true"')}</span><span class="row"><span class="cn">${label(c).replace(/\S+\+$/, '<span>$&</span>')}</span><span class="n">${glyph(GLYPH[c.kind])}${c.num > 0 ? c.num : ''}</span></span>`;
const alive = () => st.foes.filter((f) => !f.dead);
const needs = (c) => st.acts.some((a) => a.key === c.key && a.foe);
const targets = (c) => st.acts.filter((a) => a.key === c.key && a.foe).map((a) => st.foes.find((f) => f.key === a.foe)).filter(Boolean);
const held = (key) => st.hand.find((c) => c.key === key) ?? st.potions.find((c) => c.key === key);
const endWord = () => { const kind = st.acts.find((a) => a.key === 'end')?.end; return kind === 'confirm_choice' ? say('confirm') : kind === 'skip' ? say('r_skip') : say('endTurn'); };

/** Sizes the hand for what is in it: one row on a wide screen, one or two of six on a phone. Every column keeps one scale. */
function fitHand() {
  const n = st.hand.length + 1, W = root.clientWidth, H = root.clientHeight, s = hand.style;
  let rows = 1, cw, ch, rise, gap;
  if (flat()) {
    gap = 4; cw = Math.min(58, (W - 330 - gap * (n - 1)) / n); ch = Math.min(86, cw * 1.9); rise = 24; s.maxWidth = '';
  } else if (small()) {
    rows = n > 6 ? 2 : 1; gap = 4;
    const per = rows > 1 ? Math.max(5, Math.ceil(n / 2)) : 6;
    cw = Math.min(100, (W - 16 - gap * (per - 1)) / per); ch = cw * (rows > 1 ? 1.62 : 1.95); rise = rows > 1 ? clamp(H * 0.055, 26, 50) : clamp(H * (st.foes.length > 2 ? 0.13 : 0.2), 60, 170);
    s.maxWidth = `${cw * per + gap * (per - 1) + 1}px`;
  } else {
    gap = n > 7 ? 8 : 12; cw = Math.min(136, (W - (W < 1240 ? 390 : 440) - gap * (n - 1)) / n); ch = cw * (cw < 104 ? 1.78 : 1.5); rise = clamp((H - 560) * 0.56, 70, 158); s.maxWidth = '';
  }
  s.setProperty('--cw', `${cw}px`); s.setProperty('--ch', `${ch}px`); s.setProperty('--rise', `${rise}px`); s.setProperty('--gap', `${gap}px`);
  hand.classList.toggle('tight', small() || cw < 104); hand.classList.toggle('slim', cw < 56 || flat()); hand.dataset.rows = rows;
  /* space left above the columns and the largest number belongs to the enemies */
  const base = flat() ? 8 : small() ? 84 : 24, top = small() ? 28 : Math.max(24, cw * 0.34) * 1.2 + 6, flasks = st.potions.length > 0, lying = innerWidth <= 1240, crowd = st.foes.length > 1;
  stage.room(!flat() && lying && flasks ? (crowd && !small() ? 78 : 58) : 6, H - base - rows * (ch + rise + top) - (rows - 1) * ch * 0.08, !lying && flasks && crowd ? 660 : 0);
}

function paint() {
  const sums = new Map();
  let top = 0;
  for (const a of st.acts) sums.set(a.key, (sums.get(a.key) ?? 0) + a.p);
  for (const v of sums.values()) top = Math.max(top, v);
  fitHand();
  const old = new Map([...hand.children].map((e) => [e.dataset.key, e]));
  const list = [...st.hand.map((c) => c.key), 'end'];
  for (const [k, e] of old) if (!list.includes(k)) e.remove();
  list.forEach((k, i) => {
    const c = st.hand[i];
    let e = old.get(k);
    if (!e || !e.isConnected) {
      e = document.createElement('div');
      e.dataset.key = k;
      e.className = 'slot';
      if (c) {
        e.innerHTML = `<span class="col"><span class="pc"></span></span><button class="card" type="button" style="--c:${c.color}">${cardHtml(c)}</button>`;
        grab(e.querySelector('.card'), e, c.key);
      } else {
        e.innerHTML = '<span class="col"><span class="pc"></span></span><button class="pass" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12M6 21h12M7.500 3v4l9 10v4M16.500 3v4l-9 10v4"/></svg><span></span></button>';
        e.querySelector('button').onclick = () => { const a = best(st.acts.filter((q) => q.key === 'end')); if (a) move(a); };
      }
    } else if (c) {
      /* numbers change with strength and the like */
      const b = e.querySelector('.card');
      b.style.setProperty('--c', c.color); b.innerHTML = cardHtml(c);
    }
    if (!c) { e.querySelector('.pass span').textContent = endWord(); e.classList.remove('fire'); }
    e.style.setProperty('--i', i);
    e.classList.toggle('new', !!c?.fresh);
    if (c) c.fresh = false;
    const p = sums.get(k);
    e.classList.toggle('no', p === undefined);
    e.classList.toggle('best', p !== undefined && p === top);
    e.style.setProperty('--p', p ?? 0);
    e.querySelector('.pc').innerHTML = p === undefined ? '' : `${pct(p)}<small>%</small>`;
    e.querySelector('button').setAttribute('aria-label', `${c ? `${label(c)}, ${rules(c)}` : endWord()} ${p === undefined ? '' : `${pct(p)}%`}`);
    if (hand.children[i] !== e) hand.insertBefore(e, hand.children[i] ?? null);
  });
  /* potions: the same bar, lying down */
  const was = new Map([...pots.children].map((e) => [e.dataset.key, e]));
  for (const [k, e] of was) if (!st.potions.some((c) => c.key === k && e.dataset.id === c.id)) { e.remove(); was.delete(k); }
  for (const c of st.potions) {
    let e = was.get(c.key);
    if (!e) { e = document.createElement('div'); e.className = 'pot'; e.dataset.key = c.key; e.dataset.id = c.id; e.innerHTML = `<button type="button">${flask(c.color)}</button><u></u><b></b>`; pots.append(e); grab(e.firstElementChild, e, c.key); }
    const p = sums.get(c.key);
    e.classList.toggle('no', p === undefined); e.classList.toggle('best', p !== undefined && p === top);
    e.style.setProperty('--p', p ?? 0); e.querySelector('b').innerHTML = p === undefined ? '' : `${pct(p)}<small>%</small>`;
    e.firstElementChild.setAttribute('aria-label', `${label(c)}, ${rules(c)} ${p === undefined ? '' : `${pct(p)}%`}`);
  }
  for (const f of st.foes) {
    const e = foeEl(f.key);
    e.classList.toggle('dead', f.dead);
    e.style.setProperty('--v', f.hp / f.max);
    e.querySelector('.life b').textContent = `${f.hp} / ${f.max}`;
    e.querySelector('.nm').textContent = f.name.replace(/ (\d+)$/, '\u00a0$1');
    const w = e.querySelector('.will');
    const attack = f.damage > 0, shield = !attack && f.intents.includes('Defend');
    w.className = `will ${attack ? 'atk' : shield ? 'def' : ''}`;
    w.innerHTML = f.intents.length ? `${glyph(attack ? 'sword' : shield ? 'shield' : f.intents.includes('Buff') ? 'up' : 'cards')}${attack ? (f.hits > 1 ? `${f.damage}×${f.hits}` : f.damage) : ''}` : '';
    e.setAttribute('aria-label', `${f.name} ${f.hp} ${f.intents.map((k) => labeler.intent(k)).join(', ')}`);
  }
  stage.names();
  fitNames(hand);
  status();
}
/* a name too long for its card takes a second line, a word too long gets smaller letters instead of a break inside it */
function fitNames(at) {
  const els = [...at.querySelectorAll('.cn')];
  for (const e of els) { e.style.removeProperty('--k'); e.classList.remove('two'); }
  for (const e of els.filter((q) => q.scrollWidth > q.parentElement.clientWidth * 1.15 && /\s/.test(q.textContent))) e.classList.add('two');
  const k = els.map((e) => { const row = e.parentElement; return (getComputedStyle(row).flexDirection === 'column' ? row.clientWidth : row.clientWidth - 9 - e.nextElementSibling.offsetWidth) / e.scrollWidth; });
  els.forEach((e, i) => {
    if (e.classList.contains('two')) {
      const row = e.parentElement, high = row.clientHeight - e.nextElementSibling.offsetHeight - 6;
      for (let s = 1; s > 0.6 && (e.scrollWidth > row.clientWidth || e.offsetHeight > high);) e.style.setProperty('--k', (s -= 0.05).toFixed(2));
    } else if (k[i] < 1) e.style.setProperty('--k', Math.max(0.7, k[i]).toFixed(3));
  });
}
function status() {
  $('.hp b').innerHTML = `${st.hp}<small> / ${st.max}</small>`;
  $('.hp').style.setProperty('--v', st.hp / st.max);
  const bl = $('.me .block');
  bl.classList.toggle('on', st.block > 0);
  bl.innerHTML = `${glyph('shield')}<b>${st.block}</b>`;
  const n = Math.max(st.men, st.energy), en = $('.energy');
  en.style.setProperty('--n', n);
  en.innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < st.energy ? '' : 'off'}"></i>`).join('');
}

/* rules of the card under the pointer, or of the one picked */
function look(c, el) {
  peek.hidden = !c; root.classList.toggle('told', !!c);
  if (!c) return;
  peek.innerHTML = `<b>${c.pot ? flask(c.color) : `<i>${c.cost}</i>`}<span>${label(c)}</span></b><p>${rules(c)}</p>`;
  const R = box(), r = el.getBoundingClientRect(), w = peek.offsetWidth, h = peek.offsetHeight;
  const x = clamp(r.left - R.left + r.width / 2, w / 2 + 8, R.width - w / 2 - 8);
  const y = c.pot ? r.bottom - R.top + 8 : Math.max(8, Math.min(r.top, ...[...hand.querySelectorAll('.pc')].map((q) => q.getBoundingClientRect()).filter((q) => q.width && q.bottom > r.top - box().height * 0.3 && q.bottom < r.bottom && q.right > R.left + x - w / 2 - 6 && q.left < R.left + x + w / 2 + 6).map((q) => q.top)) - R.top - h - 8);
  /* on its side a phone has room for this only above the buttons */
  if (flat() && !c.pot) { peek.style.left = `${R.width - w / 2 - 8}px`; peek.style.top = `${R.height - 112 - h}px`; return; }
  peek.style.left = `${x}px`; peek.style.top = `${y}px`;
}
function aim(c) {
  root.classList.toggle('aim', !!c && needs(c));
  if (!c) { foesEl.querySelectorAll('.over').forEach((e) => e.classList.remove('over')); return; }
  foesEl.querySelectorAll('.odds').forEach((e) => { e.textContent = ''; });
  for (const a of st.acts) if (a.key === c.key && a.foe) foeEl(a.foe).querySelector('.odds').textContent = `${pct(a.p)}%`;
}
const holder = (key) => (key[0] === 'p' ? pots : hand).querySelector(`[data-key="${key}"]`);
function pick(c) {
  picked = c?.key ?? null;
  root.classList.toggle('pickfoe', !!c && needs(c));
  root.querySelectorAll('.slot, .pot').forEach((e) => e.classList.toggle('pick', !!c && e.dataset.key === c.key));
  foesEl.querySelectorAll('.foe').forEach((e) => { e.tabIndex = c ? 0 : -1; });
  if (st) { aim(c); look(c, c && holder(c.key)); }
}
foesEl.addEventListener('click', (e) => {
  const f = e.target.closest('.foe');
  if (f && picked) play(picked, f.dataset.foe);
});
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (!$('.heroes').hidden) heroes(false); else pick(null); });

/* mouse: click or drag. touch: the first tap shows the card, the second plays it */
function grab(b, slot, key) {
  const can = () => !busy && !ai && !st.over && !slot.classList.contains('no');
  let from = null, touch = false;
  const foeAt = (x, y) => targets(held(key)).find((f) => { const r = foeEl(f.key).getBoundingClientRect(); return x > r.left - 14 && x < r.right + 14 && y > r.top - 40 && y < r.bottom + 30; });
  const atk = () => needs(held(key));
  b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !picked && !ai && !busy) { const c = held(key); aim(c); look(c, slot); } });
  b.addEventListener('pointerleave', () => { if (!picked && !from) { aim(null); look(null); } });
  b.addEventListener('focus', () => { if (b.matches(':focus-visible') && !ai && !busy) look(held(key), slot); });
  b.addEventListener('blur', () => { if (!picked) look(null); });
  b.addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse'; if (can()) { from = [e.clientX, e.clientY, false]; b.setPointerCapture(e.pointerId); } });
  b.addEventListener('pointermove', (e) => {
    if (!from) return;
    const dx = e.clientX - from[0], dy = e.clientY - from[1];
    if (!from[2] && Math.hypot(dx, dy) < 8) return;
    from[2] = true;
    if (picked !== key) pick(held(key));
    look(null);
    b.classList.add('drag');
    b.style.transform = `translate(${dx}px, ${dy}px) rotate(${clamp(dx / 40, -8, 8)}deg) scale(.92)`;
    slot.style.zIndex = 9;
    const over = atk() ? foeAt(e.clientX, e.clientY) : null;
    for (const f of st.foes) foeEl(f.key).classList.toggle('over', f === over);
  });
  const drop = (e) => {
    if (!from) return;
    const moved = from[2], up = Math.abs(from[1] - e.clientY);
    from = null;
    b.classList.remove('drag');
    slot.style.zIndex = '';
    if (!moved) return;
    b.dataset.dragged = '1';
    const f = atk() ? foeAt(e.clientX, e.clientY) : null;
    if (e.type === 'pointerup' && can() && (atk() ? f : up > 90)) play(key, f?.key);
    else { b.style.transform = ''; pick(null); }
  };
  b.addEventListener('pointerup', drop);
  b.addEventListener('pointercancel', drop);
  b.addEventListener('click', () => {
    if (b.dataset.dragged) { delete b.dataset.dragged; return; }
    if (!can()) return;
    const foes = targets(held(key)), many = foes.length > 1;
    if (picked === key) { if (touch && !many) play(key, foes[0]?.key); else pick(null); return; }
    if (many || touch) pick(held(key)); else play(key, foes[0]?.key);
  });
}

/* effects */
const box = () => root.getBoundingClientRect();
function mid(el) { const r = el.getBoundingClientRect(), q = box(); return [r.left - q.left + r.width / 2, r.top - q.top + r.height / 2]; }
function add(cls, x, y, html, ms, color) {
  const e = document.createElement('span');
  e.className = cls; e.innerHTML = html; e.style.left = `${x}px`; e.style.top = `${y}px`;
  if (color) e.style.setProperty('--c', color);
  root.append(e);
  setTimeout(() => e.remove(), ms);
}
let sparks = 1;
const stage = { hit() {}, lunge() {}, die() {}, load() {}, room() {}, names() {} };
function ouch(n) {
  const [x, y] = mid($('.hp'));
  add('num', x, y, `−${n}`, 900);
  root.classList.remove('ouch'); void root.offsetWidth; root.classList.add('ouch');
}
/* what a move changed. `after` is null when the fight is over: every enemy left has fallen. */
function effects(prev, after, played) {
  for (const f of prev.foes) {
    if (f.dead) continue;
    const g = after?.foes.find((q) => q.key === f.key);
    const hp = g ? g.hp : 0, lost = f.hp - hp, struck = played?.foe === f.key && (!g || g.block < f.block);
    if (lost > 0 || struck) {
      const [x, y] = mid(foeEl(f.key));
      add('hit', x, y, burst(RED, ++sparks), 420);
      add('num', x, y, lost > 0 ? `−${lost}` : '0', 900);
      stage.hit(f.key);
    }
    if (!g || g.dead) stage.die(f.key);
  }
}
function selfEffects(prev, after) {
  if (after.hp < prev.hp) ouch(prev.hp - after.hp);
  const [x, y] = mid($('.me'));
  if (after.hp > prev.hp) add('num', x, y, `+${after.hp - prev.hp}`, 900, TEAL);
  if (after.block > prev.block) add('num', x, y, `+${after.block - prev.block}`, 900, TEAL);
}

async function fly(a) {
  const c = held(a.key), slot = holder(a.key), el = slot?.querySelector('button');
  if (!el) return;
  aim(null); pick(null);
  slot.classList.add('fire');
  const goal = a.foe ? mid(foeEl(a.foe)) : c.kind === 'all' ? [box().width / 2, box().height * 0.34] : mid($('.me'));
  const start = el.style.transform || 'none', [sx, sy] = mid(el);
  slot.style.zIndex = 9;
  await el.animate([
    { transform: start }, { transform: `translate(${(goal[0] - sx) * 0.4}px, ${(goal[1] - sy) * 0.5 - 60}px) scale(1.04) rotate(${goal[0] > sx ? 7 : -7}deg)`, offset: 0.5 },
    { transform: `translate(${goal[0] - sx}px, ${goal[1] - sy}px) scale(.34) rotate(${goal[0] > sx ? 24 : -24}deg)` },
  ], { duration: reduced.matches ? 1 : 340, easing: 'cubic-bezier(.5, 0, .7, .6)', fill: 'forwards' }).finished;
  slot.remove();
}
async function swing() {
  pick(null);
  holder('end')?.classList.add('fire');
  hand.querySelectorAll('.slot:not([data-key="end"])').forEach((e) => e.remove());
  await wait(260);
  for (const f of alive()) if (f.damage > 0) { stage.lunge(f.key); await wait(200); }
}
const animate = async (a) => { if (!view && a?.key) await (a.end ? swing() : fly(a)); };

/* ---- one move, the visitor's or the AI's ---- */
async function apply(next, played) {
  state = next;
  if (next.done) { await finish(); return; }
  const prev = st, after = build(next, prev);
  if (prev.combat && !view) {
    const over = after.combat !== prev.combat;
    effects(prev, over ? null : after, played);
    selfEffects(prev, after);
    if (over) {
      st = { ...prev, hp: after.hp, block: 0, hand: [], acts: [], foes: prev.foes.map((f) => ({ ...f, hp: 0, dead: true })) };
      paint();
      await wait(900);
    }
  }
  st = after;
  render();
}
const best = (list) => list.reduce((a, b) => (!a || b.p > a.p ? b : a), null);
function play(key, foe) {
  if (busy || ai) return;
  const a = best(st.acts.filter((q) => q.key === key && (!q.foe || q.foe === foe)));
  if (a) move(a);
}
async function move(a) {
  if (busy || ai || st.over) return;
  busy = true;
  try {
    await animate(a);
    const r = await rpc({ type: 'chooseSlot', slot: a.slot });
    noteMaps(r.step.maps);
    await apply(r.state, a);
  } catch (e) { broke(e); }
  if (!st.over) busy = false;
}
function over(word) {
  st = { ...st, over: word, hand: [], acts: [], block: 0 };
  setAi(false); hide(); paint(); busy = false;
  setTimeout(() => { $('.end').hidden = false; $('.end b').textContent = say(word); $('[role=status]').textContent = say(word); }, 700);
}
async function finish() {
  const { result } = await rpc({ type: 'finish' });
  const word = result.end?.end === 'win' ? 'won' : result.end?.end === 'death' ? 'lost' : 'faulted';
  if (word === 'lost' && st.hp > 0) { ouch(st.hp); st = { ...st, hp: 0 }; }
  over(word);
}
function broke(e) { console.error(`[sts2] ${e.message}`); over('faulted'); }

/* ---- choices: rewards, a card, an event, the map ---- */
const opt = (o, i) => `<button class="opt" type="button" data-i="${i}" style="--p:${o.p}"><span class="plate"><span class="tile">${o.art}</span><span class="tx"><b>${o.name}</b>${o.sub ? `<small>${o.sub}</small>` : ''}</span></span><span class="len"><u></u><em>${pct(o.p)}<small>%</small></em></span></button>`;
const mark = (els) => { const top = Math.max(...options.map((o) => o.p)); els.forEach((e) => { const o = options[e.dataset.i]; e.classList.toggle('best', o.p === top); e.setAttribute('aria-label', `${o.name}${o.sub ? `, ${o.sub}` : ''} ${pct(o.p)}%`); }); };
let options = [], view = null;
const refs = () => ({ ev: state.frame?.ev ?? undefined, foes: st.foes.map((f) => f.id), foeIds: state.frame?.foe_ids ?? [] });
function row(o) {
  const d = o.data, what = labeler.subject(d, refs()), kind = labeler.kind(d.kind), price = d.price ? say('r_gold', d.price) : '';
  const mark = d.potion_id ? flask(FLASKS[hash(d.potion_id) % FLASKS.length])
    : icon(d.relic_id ? 'chest' : d.card_id || d.card_ids || d.kind === 'remove_card' || d.kind === 'open_reward' ? 'card' : d.kind === 'collect' ? 'gold' : d.kind === 'rest_option' ? 'rest' : d.kind === 'leave_shop' || d.kind === 'skip_rewards' || d.option_id === 'proceed' ? 'map' : PASSES.has(d.kind) ? 'skip' : d.kind === 'event_choice' ? 'event' : 'card');
  return { ...o, art: mark, name: what || kind, sub: [what && d.kind !== 'event_choice' ? kind : '', price].filter(Boolean).join(' · ') };
}
function choose(i) { const o = options[i]; if (o) move({ slot: o.slot }); }
scene.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b && !ai) choose(+b.dataset.i); });

const VIEW = {
  reward() {
    options = choices().map(row);
    scene.innerHTML = `<div class="list">${options.map(opt).join('')}</div>`;
  },
  card() {
    const all = choices();
    options = [...all.filter((o) => isCard(o.data)), ...all.filter((o) => !isCard(o.data))].map((o) => (isCard(o.data) ? { ...o, face: listed(o.data.card_id, o.data.upgraded), name: labeler.card(o.data.card_id, o.data.upgraded) } : { ...o, name: labeler.kind(o.data.kind) }));
    scene.innerHTML = `<div class="offer">${options.map((o, i) => `<div class="slot" style="--p:${o.p}"><span class="col"><span class="pc">${pct(o.p)}<small>%</small></span></span>${o.face ? `<button class="card" type="button" data-i="${i}" style="--c:${o.face.color}" aria-label="${o.name}, ${rules(o.face)} ${pct(o.p)}%">${cardHtml(o.face)}<span class="rule">${rules(o.face)}</span></button>` : `<button class="pass" type="button" data-i="${i}" aria-label="${o.name} ${pct(o.p)}%">${icon('skip')}<span>${o.name}</span></button>`}</div>`).join('')}</div>`;
    const top = Math.max(...options.map((o) => o.p)); scene.querySelectorAll('.slot').forEach((e, i) => e.classList.toggle('best', options[i].p === top)); fitNames(scene);
  },
  event() {
    options = choices().map(row);
    scene.innerHTML = `<div class="tale"><div class="pic">${wellArt(small() && !flat())}</div><div><h2>${state.frame.ev ? labeler.place(state.frame.ev) : say('m_event')}</h2><div class="list">${options.map(opt).join('')}</div></div></div>`;
  },
  map() {
    const tall = upright(), nodes = maps.get(state.act);
    const moves = choices().filter((o) => o.data.kind === 'move');
    const key = ([col, line]) => `${col},${line}`;
    const by = new Map(nodes.map((n) => [key(n), n]));
    options = moves.map((o) => ({ ...o, id: key(o.data.coord), name: labeler.subject(o.data, refs()) }));
    const can = new Set(options.map((o) => o.id));
    /* where the run stands: the node one floor down that leads to every open move */
    const floor = moves[0].data.coord[1] - 1;
    const here = nodes.find((n) => n[1] === floor && moves.every((m) => n[3].some((c) => key(c) === key(m.data.coord))));
    /* floors along the road: here, the open moves, up to three more */
    const rows = [...(here ? [[here]] : []), options.map((o) => by.get(o.id))], at = rows.length - 1;
    while (rows.length < at + 4) {
      const next = [...new Set(rows.at(-1).flatMap((n) => n[3].map(key)))].map((id) => by.get(id)).filter(Boolean);
      if (!next.length) break;
      rows.push(next);
    }
    scene.innerHTML = `<div class="map${tall ? ' tall' : ''}"><svg aria-hidden="true"></svg></div>`;
    const map = scene.firstElementChild, W = map.clientWidth, H = map.clientHeight, long = tall ? H : W, wide = tall ? W : H;
    /* an open move, another node, the room a number takes along the road, the least room for a bend */
    let [open, other, number, bend] = flat() ? [44, 34, 70, 22] : !small() ? [74, 60, 100, 46] : [56, 44, tall ? 36 : 80, 30];
    open = Math.min(open, (wide - 6 * (rows[at].length - 1)) / rows[at].length);
    other = Math.min(other, ...rows.slice(at + 1).map((r) => (wide - 4 * (r.length - 1)) / r.length));
    const rise = clamp(long * 0.12, 36, 120);
    const size = (n) => (n[2] === 'BOSS' ? other * 1.72 : can.has(key(n)) ? open : other), half = (r) => (r[0] === here ? (tall ? 38 : small() ? 31 : 41) : Math.max(...r.map(size)) / 2);
    const step = (i) => half(rows[i]) + half(rows[i + 1]) + bend + (i === at ? rise + number : 0);
    const used = () => half(rows[0]) + half(rows.at(-1)) + (rows.length - 1 === at ? rise + number : 0) + rows.slice(1).reduce((s, _, i) => s + step(i), 0);
    while (rows.length > at + 1 && used() > long) rows.pop();
    const steps = rows.length - 1, slack = clamp((long - used()) / (steps || 1), 0, 120);
    const place = new Map(), line = [(long - used() - slack * steps) / 2 + half(rows[0])];
    rows.forEach((r, i) => {
      if (i) line.push(line[i - 1] + step(i - 1) + slack);
      r.sort((a, b) => a[0] - b[0]);
      /* each node keeps its lane unless it would touch the next one */
      const s = r[0] === here ? (tall ? 62 : small() ? 76 : 100) : size(r[0]), free = wide - s, n = r.length - 1, gap = Math.min(s + 10, free / (n || 1));
      const lane = r.map((q) => s / 2 + (free * q[0]) / 6), lo = [], hi = [];
      for (let j = 0; j <= n; j++) lo[j] = j ? Math.max(lane[j], lo[j - 1] + gap) : lane[j];
      for (let j = n; j >= 0; j--) hi[j] = j < n ? Math.min(lane[j], hi[j + 1] - gap) : lane[j];
      r.forEach((q, j) => place.set(key(q), [line[i], (Math.min(lo[j], wide - s / 2 - gap * (n - j)) + Math.max(hi[j], s / 2 + gap * j)) / 2]));
    });
    const xy = (a, b) => (tall ? [b, H - a] : [a, b]).map((v) => v.toFixed(1)).join(' ');
    const top = Math.max(...options.map((o) => o.p));
    map.style.cssText = `--d:${open}px;--n:${other}px;--rise:${rise}px`;
    map.insertAdjacentHTML('beforeend', rows.flat().map((n) => { const id = key(n), [x, y] = xy(...place.get(id)).split(' '), i = options.findIndex((o) => o.id === id), kind = MAP_KIND[n[2]] ?? 'event', o = options[i]; return `<${o ? 'button type="button"' : 'span'} class="node ${kind}${o ? ' can' : ''}${o?.p === top ? ' best' : ''}${n === here ? ' here' : ''}" style="left:${x}px;top:${y}px;--p:${o?.p ?? 0}"${o ? ` data-i="${i}" aria-label="${o.name} ${pct(o.p)}%"` : ''}>${o ? `<span class="col"><span class="pc">${pct(o.p)}<small>%</small></span></span>` : ''}${n === here ? heroArt(hero) : icon(kind)}</${o ? 'button' : 'span'}>`; }).join(''));
    /* the road goes on after the number, and bends only where the longest bar would end */
    const edge = map.getBoundingClientRect(), turn = line[at] + half(rows[at]) + rise + number;
    const road = (r, i) => r.flatMap((n) => {
      const [a, c] = place.get(key(n)), from = i === at ? turn : a;
      const roads = n[3].map(key).filter((id) => rows[i + 1].includes(by.get(id))).map((id) => { const [b, d] = place.get(id); return `<path d="M${xy(from, c)}C${xy((from + b) / 2, c)} ${xy((from + b) / 2, d)} ${xy(b, d)}"/>`; });
      if (i !== at || !roads.length) return roads;
      const q = map.querySelector(`[data-i="${options.findIndex((o) => o.id === key(n))}"] .pc`).getBoundingClientRect(), end = tall ? edge.bottom - q.top + 6 : q.right - edge.left + 10;
      return end < turn ? [`<path d="M${xy(turn, c)}L${xy(end, c)}"/>`, ...roads] : roads;
    }).join('');
    const roads = rows.slice(0, -1).map(road);
    map.firstElementChild.innerHTML = `<g class="near">${here ? roads.shift() : ''}</g><g>${roads.join('')}</g>`;
  },
};
function show(name) {
  view = name; pick(null);
  root.dataset.view = name; scene.hidden = false; scene.className = `scene s-${name}`;
  VIEW[name]();
  mark(scene.querySelectorAll('.opt'));
}
function hide() { view = null; scene.hidden = true; root.dataset.view = 'fight'; }
let loaded = '';
function render() {
  const foes = st.foes.map((f) => f.key).join();
  if (st.combat && loaded !== foes) {
    loaded = foes;
    foesEl.innerHTML = st.foes.map((f) => `<button class="foe" type="button" data-foe="${f.key}" tabindex="-1"><span class="odds"></span><span class="will"></span><span class="life"><u></u><b></b></span><span class="nm"></span></button>`).join('');
    stage.load(st.foes);
  }
  if (st.view === 'fight') { hide(); pick(null); paint(); } else { paint(); show(st.view); }
}

/* ---- a run ---- */
async function newRun() {
  setAi(false); busy = true; pick(null); $('.end').hidden = true;
  maps = new Map(); loaded = ''; st = null;
  const chosen = seed ?? String(1 + Math.floor(Math.random() * 1e9));
  seed = null;
  let { state: next } = await rpc({ type: 'start', seed: chosen, character: CHARACTER[hero], ascension: 0 });
  /* the page opens on a fight: the AI makes the choices before the first one */
  for (let i = 0; i < 40 && !next.done && next.phase !== 'COMBAT'; i++) {
    const r = await rpc({ type: 'advance', max: 1 });
    noteMaps(r.adv.maps);
    next = r.state;
  }
  state = next;
  st = build(next);
  hand.replaceChildren(); pots.replaceChildren();
  render();
  busy = false;
}

/* ---- character ---- */
const portrait = $('.face'), sheet = $('.heroes');
const setFace = () => { portrait.innerHTML = heroArt(hero); portrait.setAttribute('aria-label', `${say('hero')}: ${say(`h_${hero}`)}`); };
function heroes(on) {
  sheet.hidden = !on;
  if (!on) { portrait.focus({ preventScroll: true }); return; }
  setAi(false); pick(null);
  sheet.innerHTML = `<div>${HEROES.map((id) => `<button type="button" data-hero="${id}" aria-pressed="${id === hero}">${heroArt(id)}<b>${say(`h_${id}`)}</b></button>`).join('')}</div>`;
  sheet.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
}
portrait.onclick = () => heroes(true);
sheet.addEventListener('click', (e) => { const b = e.target.closest('[data-hero]'); if (b) { hero = b.dataset.hero; setFace(); heroes(false); again(); } else if (e.target === sheet) heroes(false); });
sheet.addEventListener('keydown', (e) => { if (e.key !== 'Tab') return; const b = [...sheet.querySelectorAll('button')], i = b.indexOf(document.activeElement); e.preventDefault(); b[(i + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus(); });

function again() { if (!busy) newRun().catch(broke); }
$('.again').onclick = again;
$('.end button').onclick = again;

function setAi(on) { ai = on && !st?.over; $('.ai').setAttribute('aria-pressed', ai); root.classList.toggle('auto', ai); if (ai) run(); }
let running = false;
async function run() {
  if (running || !ai) return;
  running = true;
  pick(null);
  while (ai && !st?.over) {
    if (busy) { await wait(80); continue; }
    await wait(view ? 900 : 160);
    if (!ai || busy || st.over) continue;
    busy = true;
    try {
      const r = await rpc({ type: 'advance', max: 1 });
      noteMaps(r.adv.maps);
      const slot = r.adv.frames.at(-1)?.a?.slot;
      const a = st.acts.find((q) => q.slot === slot);
      if (view) scene.querySelector(`[data-i="${options.findIndex((o) => o.slots.includes(slot))}"]`)?.classList.add('take');
      else if (a) { const c = held(a.key); if (c) aim(c); if (a.foe) foeEl(a.foe).classList.add('over'); }
      await wait(view ? 260 : 460);
      await animate(a);
      foesEl.querySelectorAll('.over').forEach((e) => e.classList.remove('over'));
      await apply(r.state, a);
    } catch (e) { broke(e); }
    if (!st.over) busy = false;
    await wait(160);
  }
  running = false;
}
$('.ai').onclick = () => { if (st) setAi(!ai); };

onLang(() => {
  if (!st) return;
  relabel();
  if (!st.over) { st = build(state, st); for (const c of st.hand) c.fresh = false; }
  hand.replaceChildren(); pots.replaceChildren(); setFace(); paint();
  if (view) show(view);
  if (st.over) $('.end b').textContent = say(st.over);
});

/* ---- stage ---- */
async function start() {
  const engine = rpc({ type: 'init', useRemotePolicy: false });
  const T = await loadThree();
  const canvas = $('canvas');
  const renderer = await makeRenderer(T, canvas, { alpha: true });
  renderer.setClearColor(0, 0);
  const sc = new T.Scene(), camera = new T.PerspectiveCamera(24, 1, 1, 90);
  const sun = new T.DirectionalLight(0xfff4de, 2.8);
  sun.position.set(-4, 8, 6);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -5, near: 1, far: 30 });
  sun.shadow.mapSize.setScalar(small() ? 1024 : 1536); sun.shadow.normalBias = 0.03;
  sc.add(sun, new T.HemisphereLight(0xffffff, 0x8fa698, 1.3));
  const shadeM = new T.ShadowNodeMaterial({ color: 0x15251d, opacity: 0.42, transparent: true });
  const floor = new T.Mesh(new T.PlaneGeometry(40, 40), shadeM);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  sc.add(floor);
  /* a second step for the back row on a phone */
  const step = inked(T, new T.BoxGeometry(14, 1, 3).translate(0, -0.5, 0), toon(T, { color: 0x86a996 }), 0.05), stepTop = new T.Mesh(new T.PlaneGeometry(14, 3), shadeM);
  step.children[0].castShadow = false; stepTop.rotation.x = -Math.PI / 2; stepTop.receiveShadow = true; step.visible = stepTop.visible = false; sc.add(step, stepTop);
  const ptr = { x: 0, y: 0 };
  root.addEventListener('pointermove', (e) => { const r = box(); ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1; ptr.y = ((e.clientY - r.top) / r.height) * 2 - 1; });

  let list = [], room = [10, 400, 0], W = 1, H = 1, goal = null, now = null, moved = false;
  const kept = new Map();
  const body = (f, i) => {
    const key = `${f.id}${st.foes.slice(0, i).filter((q) => q.id === f.id).length}`;
    if (!kept.has(key)) kept.set(key, makeVessel(T, f.id, { kind: f.id }));
    return kept.get(key);
  };
  stage.load = (foes) => {
    for (const q of list) sc.remove(q.b);
    list = foes.map((f, i) => {
      const b = body(f, i), own = b.userData.size;
      const k = clamp(0.82 + Math.log2(f.max / 26) * 0.2, 0.72, 1.55);
      sc.add(b);
      return { f, b, k, w: own[0] * k, h: own[1] * k, hit: spring(0, 240, 10), go: spring(0, 170, 15), out: f.dead ? 0 : 1, dead: f.dead, x: 0, y: 0, z: 0, face: 0 };
    });
    arrange(true);
  };
  const by = (key) => list.find((q) => q.f.key === key);
  stage.hit = (k) => { by(k).hit.v += 11; };
  stage.lunge = (k) => { by(k).go.v += 16; };
  stage.die = (k) => { by(k).dead = true; };
  /* top and bottom of the free space, and what the potions take of its width */
  stage.room = (a, b, side) => { if (room[0] === a && room[2] === side && Math.abs(room[1] - b) < 2) return; room = [a, b, side]; arrange(false); };

  /* how wide each name is on one line */
  stage.names = () => {
    let other = false;
    for (const q of list) { const e = foeEl(q.f.key)?.querySelector('.nm'); if (!e) continue; e.style.whiteSpace = 'nowrap'; e.style.maxWidth = 'none'; const w = e.offsetWidth; e.removeAttribute('style'); if (w !== q.name) { q.name = w; other = true; } }
    if (other) arrange(false);
  };

  /* Everyone side by side. A tall screen with three or more puts some on a step behind when that draws them larger. */
  function arrange(snap) {
    if (!list.length || W < 2) return;
    const tall = upright(), half = Math.ceil(list.length / 2), low = tall || flat(), ui = tall ? 62 : low ? 66 : 86, freeW = W - (room[2] || (tall ? 16 : flat() ? 260 : W < 1100 ? 60 : 250)), cap = low ? 62 : 92;
    const least = Math.min(low ? 96 : 116, freeW / list.length), wide = (q, u) => Math.max(q.w * 1.06, least / u);
    const between = (r, u) => Math.min(tall ? 0.3 : 1.5, Math.max(0, freeW / u - r.reduce((s, q) => s + wide(q, u), 0)) / (r.length + 1));
    /* the width a name may take, and the room under the feet: a second line when one name needs it */
    const own = (q, r, u) => (r.length > 1 ? wide(q, u) + between(r, u) : freeW / u) * u - 8;
    let foot = low ? 20 : 24;
    const scale = (rows) => {
      let u = Math.min(cap, (room[1] - room[0] - rows.length * (ui + foot)) / rows.reduce((s, r) => s + Math.max(...r.map((q) => q.h)), 0));
      for (const r of rows) for (let i = 0; i < 6; i++) { const need = r.reduce((s, q) => s + wide(q, u), 0) * u; if (need > freeW) u *= Math.max(0.8, freeW / need); }
      return Math.max(20, u);
    };
    let rows, u;
    const split = () => {
      rows = [list]; u = scale(rows);
      if (tall && list.length > 2) { const two = [list.slice(half), list.slice(0, half)], v2 = scale(two); if (v2 > u) { rows = two; u = v2; } }
    };
    split();
    if (rows.some((r) => r.some((q) => q.name > own(q, r, u)))) { foot += low ? 16 : 18; split(); }
    root.style.setProperty('--least', `${rows.length > 1 || list.length < 3 ? 88 : least - 6}px`);
    const slot = (q) => wide(q, u);
    let y = 0;
    rows.forEach((r, j) => {
      const gap = between(r, u);
      let x = -(r.reduce((s, q) => s + slot(q), 0) + gap * (r.length - 1)) / 2;
      r.forEach((q, i) => { const w = slot(q); foeEl(q.f.key)?.style.setProperty('--own', `${own(q, r, u)}px`); q.x = x + w / 2; x += w + gap; q.y = y; q.z = (j ? -1.9 : 0.4) - (r.length > 2 && i % 2 ? 0.5 : 0); q.face = clamp(-q.x * 0.11, -0.34, 0.34); });
      if (!j) y = (Math.max(...r.map((q) => q.h)) * u + ui + foot) / u;
    });
    goal = { u, F: room[1] - foot, back: rows.length > 1 ? rows[1][0].y : 0 };
    moved = true;
    if (snap || !now) { now = { ...goal }; seat(); }
  }
  const v = new T.Vector3();
  const px = (x, y, z) => { v.set(x, y, z).project(camera); return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H]; };
  let cy = 1;
  function seat() {
    const dist = H / (2 * Math.tan((12 * Math.PI) / 180) * now.u);
    for (let i = 0; i < 4; i++) { camera.position.set(0, cy + dist * 0.2, dist); camera.lookAt(0, cy, 0); camera.updateMatrixWorld(); cy -= (px(0, 0, 0.4)[1] - now.F) / now.u; }
    step.visible = stepTop.visible = now.back > 0;
    if (now.back) { step.scale.y = now.back; step.position.set(0, now.back, -2.2); stepTop.position.set(0, now.back + 0.004, -2.2); }
    for (const q of list) {
      const e = foeEl(q.f.key), [x, y] = px(q.x, q.y, q.z + 0.35), [, y1] = px(q.x, q.y + q.h, q.z), [x2] = px(q.x + q.w / 2, q.y, q.z);
      e.style.left = `${x}px`; e.style.top = `${y}px`; e.style.setProperty('--w', `${(x2 - x) * 2}px`); e.style.setProperty('--h', `${y - y1}px`);
    }
    const hz = now.back ? px(0, now.back, -3.7)[1] : px(0, 0, -2.4)[1];
    $('.print').style.setProperty('--hz', `${hz}px`);
  }
  const print = () => { const p = W <= 900; if (print.p === p) return; print.p = p; $('.print').innerHTML = p ? backdrop(400, 1300, 560, '#97b6a5') : backdrop(1440, 1500, 640, '#9ab8a8'); $('.print').style.setProperty('--k', p ? 560 / 400 : 640 / 1440); };

  const loop = runLoop(renderer, canvas, {
    resize(w, h) { W = w; H = h; camera.aspect = w / h; camera.updateProjectionMatrix(); print(); if (st) { fitHand(); fitNames(hand); arrange(true); if (view === 'map') VIEW.map(); if (view === 'card') fitNames(scene); } },
    frame(dt, t) {
      const tt = reduced.matches ? 0 : t;
      if (goal && now && (moved || Math.abs(goal.u - now.u) > 0.05 || Math.abs(goal.F - now.F) > 0.5)) { moved = false; for (const k in goal) now[k] = damp(now[k], goal[k], 11, dt); seat(); }
      canvas.style.visibility = view ? 'hidden' : '';
      list.forEach((q, i) => {
        const { b } = q, h = q.hit.step(dt), g = q.go.step(dt), u = b.userData;
        q.out = damp(q.out, q.dead ? 0 : 1, q.dead ? 7 : 10, dt);
        const s = q.out * q.k, w = 1 + Math.sin(tt * 2.2 + i * 1.3) * 0.014;
        b.scale.set(s * (2 - w) * (1 + h * 0.1), Math.max(0.001, s * w * (1 - h * 0.14)), s);
        b.position.set(q.x, q.y + Math.max(0, g) * 0.4, q.z + g * 1.1 - h * 0.25);
        b.rotation.set(-h * 0.1 + g * 0.16, q.face + ptr.x * 0.16, 0);
        b.visible = q.out > 0.02;
        u.core.rotation.z = Math.sin(tt * 1.5 + i) * 0.045; u.core.position.y = u.rest + Math.abs(Math.sin(tt * 1.5 + i)) * 0.035;
        u.hat.rotation.z = u.tilt + Math.sin(tt * 1.5 + i - 0.6) * 0.05 + h * 0.2;
        u.arms.forEach((a, j) => { a.a.rotation.z = a.s * (Math.sin(tt * 1.7 + i + j * 1.4) * 0.12 + g * 0.5); a.a.rotation.x = -g * 0.9; });
        u.eyes.forEach((e) => { e.pupil.position.x = e.x + ptr.x * e.q * 0.24; e.pupil.position.y = e.y - ptr.y * e.q * 0.16; });
      });
    },
  });
  setFace();
  loop.start(sc, camera);
  ({ names } = await engine);
  relabel();
  cov.set(0.9);
  await newRun();
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  arrange(true);
  cov.done();
  if (query.has('debug')) globalThis.__cards = { renderer, list: () => list, view: () => st, engine: () => state, missing, options: () => options, set(next, found) { noteMaps(found); state = next; st = build(next, st); render(); } };
}
if (query.get('state') !== 'error') start().catch((e) => { if (query.has('debug')) console.error(e.stack); cov.fail(e); });
