import { STROKE, cover, hold, setSound, sound } from './lib/frame.js';
import { clamp, damp, lerp, loadThree, makeRenderer, phone, reduced, rng, runLoop } from './lib/gfx.js';
import { ROADS, ROUTE, bakeCar, buildCity, onRoad } from './lib/city.js';
import { bake, makeCar, roundPath } from './lib/things.js';
import { lang, onLang, t as word } from './lib/i18n.js';
import { loadGuide } from '../trials/pqpnaviGuide';
import { createVoiceBackend, utteranceText } from '../trials/pqpnaviVoice';

const root = document.querySelector('.navi');
const canvas = root.querySelector('canvas');
const $ = (s) => root.querySelector(s);
const cov = cover(root, STROKE.navi);

/* Drive line: inside the lane that suits each turn. */
const LANE = [5.1, 1.75, 5.1, 5.1];
const DIR = ROUTE.slice(1).map((p, i) => { const q = ROUTE[i], l = Math.hypot(p[0] - q[0], p[1] - q[1]); return [(p[0] - q[0]) / l, (p[1] - q[1]) / l]; });
const right = ([x, y]) => [y, -x];
const line = ROUTE.map((p, i) => {
  const a = Math.max(0, i - 1), b = Math.min(DIR.length - 1, i);
  const ra = right(DIR[a]), rb = right(DIR[b]);
  return a === b ? [p[0] + ra[0] * LANE[a], p[1] + ra[1] * LANE[a]] : [p[0] + ra[0] * LANE[a] + rb[0] * LANE[b], p[1] + ra[1] * LANE[a] + rb[1] * LANE[b]];
});
const path = roundPath(line, 15, 1.5);
const cum = [0];
for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
const total = cum.at(-1);
const at = (s) => {
  s = clamp(s, 0, total - 0.01);
  let lo = 0, hi = path.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  const t = (s - cum[lo]) / (cum[hi] - cum[lo] || 1);
  return [lerp(path[lo][0], path[hi][0], t), lerp(path[lo][1], path[hi][1], t)];
};
const nearest = (x, y, around) => {
  let best = 1e9, bs = 0;
  for (let i = 0; i < path.length; i++) {
    if (around !== undefined && Math.abs(cum[i] - around) > 90) continue;
    const d = Math.hypot(path[i][0] - x, path[i][1] - y);
    if (d < best) { best = d; bs = cum[i]; }
  }
  return [bs, best];
};
/* What the guide is told of this town: the drive's corners and the crossroads between them, with their lights. */
const STOPS = [[0, 0], [0, 260], [0, 520], [0, 780], [260, 780], [520, 780], [520, 1090], [520, 1400], [850, 1400], [1180, 1400]];
const stopS = STOPS.map((p) => nearest(...p)[0]);
const up = ([x, y]) => [x, y, 0];
const routeFrom = (k) => ({
  dest: up(STOPS.at(-1)),
  points: STOPS.slice(k).map(up),
  roads: STOPS.slice(k).map((_, j) => ({ junction: k + j > 0 && k + j < STOPS.length - 1, lanes: 2, highway: false })),
  signals: STOPS.slice(k + 1, -1).map((p, j) => ({ seg: j, at: up(p) })),
});
const guideLoad = { p: null };
const getGuide = () => (guideLoad.p ??= loadGuide(60, 100));
let guide = null, TURNS = [];

/* HUD */
const bars = Array.from({ length: 13 }, () => $('.voice').appendChild(document.createElement('i')));
const voice = createVoiceBackend();
voice.setMuted(!sound.on);
sound.listeners.add((on) => voice.setMuted(!on));
$('.voice').onclick = () => setSound(!sound.on);
const d = (pts) => `M${pts.map((p) => `${p[0]} ${-p[1]}`).join('L')}`;
$('.streets').innerHTML = ROADS.map((r) => `<path d="${d(r.axis === 'y' ? [[r.at, Math.max(-60, r.from)], [r.at, Math.min(1460, r.to)]] : [[Math.max(-90, r.from), r.at], [Math.min(1260, r.to), r.at]])}"/>`).join('');
$('.goal').setAttribute('cx', ROUTE[4][0]); $('.goal').setAttribute('cy', -ROUTE[4][1]);

const car = { x: 0, y: 0, h: 0, v: 0, s: 0, steer: 0, auto: true, lost: false, end: false };
let talk = 0, simMs = 0;
/* The caption is what is being said now. It leaves with the voice, and sooner when the distance in it no longer holds. */
let line2 = null;
const spoken = () => { $('.talk p').textContent = line2 ? utteranceText(line2.utterance_ids, lang()) : ''; };
function hear(say) {
  if (sound.on) void voice.speak({ event: say.event, utterance_ids: say.utterance_ids, text: utteranceText(say.utterance_ids, 'ko') });
  if (!utteranceText(say.utterance_ids, lang())) return;
  line2 = { ...say, s: say.node ? nearest(say.node[0], say.node[1])[0] : car.s }; spoken(); talk = Math.max(1.9, say.duration_ms / 1000); root.dataset.talking = '';
}
/* The guide gets the route from the last point behind the car, as the game trims it. */
function ask() {
  const passed = Math.max(0, stopS.findLastIndex((s, i) => i < STOPS.length - 1 && car.s > s + 20));
  return guide.step({
    time_ms: Math.round(simMs), driving: true, pos: [car.x, car.y, 0], heading_deg: (((-car.h * 180) / Math.PI) % 360 + 360) % 360, speed: car.v,
    route: car.lost ? { kind: 'calculating', dest: up(STOPS.at(-1)) } : { kind: 'ready', ...routeFrom(passed) },
  });
}
function restart() {
  Object.assign(car, { x: line[0][0], y: 8, h: 0, v: 0, s: 8, steer: 0, lost: false, end: false });
  simMs = 0;
  guide.reset(); voice.stop(); line2 = null; talk = 0; spoken(); delete root.dataset.talking;
}
const auto = $('[data-act="auto"]');
const setAuto = (on) => { car.auto = on; auto.setAttribute('aria-pressed', on); };
auto.onclick = () => { if (car.end && guide) restart(); setAuto(!car.auto); };
$('[data-act="again"]').onclick = () => { if (guide) restart(); setAuto(true); };

const keys = {};
const KEY = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
const press = (k, on) => { keys[k] = on; if (on && !car.end) setAuto(false); };
addEventListener('keydown', (e) => { const k = KEY[e.code]; if (k) { e.preventDefault(); press(k, true); } });
addEventListener('keyup', (e) => { const k = KEY[e.code]; if (k) press(k, false); });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
root.querySelectorAll('.drive button').forEach((b) => hold(b, () => press(b.dataset.k, true), () => press(b.dataset.k, false)));

/* voice: the built-in one, or a .dlc the visitor opens. The file is read here and goes nowhere. */
const box = $('.voicebox'), opener = $('[data-act="voice"]'), mine = box.querySelector('.mine'), bad = box.querySelector('.bad');
const showBox = (on) => { box.hidden = !on; opener.setAttribute('aria-expanded', on); if (on) box.querySelector('input:checked').focus({ preventScroll: true }); };
opener.onclick = () => showBox(box.hidden);
box.querySelector('.x').onclick = () => { showBox(false); opener.focus(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) { showBox(false); opener.focus(); } });
let count = 0, own = null;
function useVoice(mineOn) {
  voice.stop();
  if (mineOn && own) { guide.loadDlc(own); voice.setDlcProvider((id) => guide.phraseMp3(id)); } else { guide?.clearDlc(); voice.setDlcProvider(null); }
}
const readVoice = async (file) => {
  if (!/\.dlc$/i.test(file.name) || !file.size) throw new Error('voice');
  const bytes = new Uint8Array(await file.arrayBuffer()), g = await getGuide();
  const n = g.loadDlc(bytes);
  guide = g; own = bytes; voice.setDlcProvider((id) => guide.phraseMp3(id));
  return { name: file.name, count: n };
};
function setMine(v) {
  count = v?.count ?? 0; bad.hidden = true; mine.hidden = !v;
  if (v) { mine.querySelector('b').textContent = v.name; mine.querySelector('small').textContent = count ? word('voiceCount', count.toLocaleString()) : ''; }
  box.querySelector(v ? '[value="mine"]' : '[value="own"]').checked = true;
}
box.querySelector('input[type="file"]').onchange = async (e) => { const [file] = e.target.files; e.target.value = ''; if (!file) return; box.dataset.busy = ''; try { setMine(await readVoice(file)); } catch (err) { console.info('voice file not read:', err?.message ?? err); bad.hidden = false; } delete box.dataset.busy; };
box.querySelectorAll('input[type="radio"]').forEach((r) => { r.onchange = () => useVoice(r.value === 'mine'); });
box.querySelector('.drop').onclick = () => { own = null; useVoice(false); setMine(null); };
onLang(() => { spoken(); if (count) mine.querySelector('small').textContent = word('voiceCount', count.toLocaleString()); });

function drive(dt) {
  const nextTurn = TURNS.find((t) => t.s > car.s - 4) ?? TURNS.at(-1);
  if (car.end) { car.v = Math.max(0, car.v - 9 * dt); if (car.auto) car.s = Math.min(total, car.s + car.v * dt); }
  if (car.auto) {
    if (car.lost) { [car.s] = nearest(car.x, car.y); car.lost = false; }
    const gap = nextTurn.s - car.s;
    const want = car.end ? 0 : clamp(Math.sqrt(Math.max(0, 2 * 3.2 * Math.max(0, gap - 12))) + 7, 7, 16.3);
    car.v += clamp(want - car.v, -8 * dt, 4.6 * dt);
    if (!car.end) car.s += car.v * dt;
    const p = at(car.s), q = at(car.s + 3.5);
    const k = Math.min(1, dt * 4);
    car.x = lerp(car.x, p[0], Math.hypot(p[0] - car.x, p[1] - car.y) > 0.6 ? k : 1); car.y = lerp(car.y, p[1], Math.hypot(p[0] - car.x, p[1] - car.y) > 0.6 ? k : 1);
    if (car.s < total - 4) {
      const want2 = Math.atan2(q[0] - p[0], q[1] - p[1]);
      const dh = Math.atan2(Math.sin(want2 - car.h), Math.cos(want2 - car.h));
      car.steer = damp(car.steer, clamp(dh * 3, -1, 1), 8, dt);
      car.h += dh * Math.min(1, dt * 7);
    }
  } else {
    const st = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    car.steer = damp(car.steer, st, 7, dt);
    car.v += (keys.up ? 7 : keys.down ? -15 : -2.2) * dt;
    car.v = clamp(car.v, 0, 30);
    car.h += car.steer * dt * clamp(car.v / 7, 0, 1) * lerp(1.15, 0.5, clamp(car.v / 28));
    const nx = car.x + Math.sin(car.h) * car.v * dt, ny = car.y + Math.cos(car.h) * car.v * dt;
    if (onRoad(nx, ny, -1.1)) { car.x = nx; car.y = ny; } else if (onRoad(nx, car.y, -1.1)) { car.x = nx; car.v *= 1 - 2.5 * dt; } else if (onRoad(car.x, ny, -1.1)) { car.y = ny; car.v *= 1 - 2.5 * dt; } else car.v *= 1 - 5 * dt;
    const [s, off] = nearest(car.x, car.y, car.lost ? undefined : car.s);
    if (off > 24) car.lost = true;
    if (off < 12) { car.lost = false; car.s = s; }
  }
  const gap = Math.max(0, nextTurn.s - car.s);
  if (!car.end && !car.lost && nextTurn.turn === 'end' && gap < 4) car.end = true;
  if (dt > 0) { simMs += dt * 1000; const say = ask(); if (say) hear(say); }
  return { gap, nextTurn };
}

function hud(dt, t, { gap, nextTurn }) {
  const turn = car.lost ? 'lost' : car.end ? 'end' : nextTurn.turn;
  if (root.dataset.turn !== turn) root.dataset.turn = turn;
  const then = TURNS[TURNS.indexOf(nextTurn) + 1]?.turn ?? '';
  if (root.dataset.then !== then) root.dataset.then = then;
  root.toggleAttribute('data-near', gap < 75 && !car.end);
  const m = car.lost ? '–' : String(gap > 100 ? Math.round(gap / 10) * 10 : Math.round(gap / 5) * 5);
  const put = (el, v) => { if (el.textContent !== v) el.textContent = v; };
  put($('.m'), m); put($('.road'), word(nextTurn.road));
  const kmh = Math.round(car.v * 3.6);
  put($('.kmh'), String(kmh));
  root.toggleAttribute('data-over', kmh > 63);
  const here = [car.x, car.y];
  const i = cum.findIndex((c) => c > car.s);
  if (!hud.t || t - hud.t > 0.12) {
    hud.t = t;
    $('.done').setAttribute('d', d([...path.slice(0, Math.max(1, i)), here]));
    $('.left').setAttribute('d', d([here, ...path.slice(i < 0 ? path.length - 1 : i)]));
    $('.me').setAttribute('transform', `translate(${car.x} ${-car.y}) rotate(${(car.h * 180) / Math.PI})`);
  }
  if (talk > 0) { talk -= dt; if (line2?.distance_m && line2.s - car.s < line2.distance_m * 0.7) talk = 0; if (talk <= 0) delete root.dataset.talking; }
  const loud = talk > 0 && !reduced.matches ? clamp(talk * 3) : 0;
  bars.forEach((b, k) => { b.style.height = `${talk > 0 ? 14 + loud * 32 * Math.abs(Math.sin(t * 9 + k * 1.9) * Math.sin(t * 4.7 + k)) : 10}px`; });
}

async function start() {
  const [T, g] = await Promise.all([loadThree().then((x) => (cov.set(0.35), x)), getGuide()]);
  guide = g;
  TURNS = [...guide.maneuvers(routeFrom(0)).map((m, i) => ({ s: nearest(m.node[0], m.node[1])[0], turn: m.event.includes('left') ? 'left' : 'right', road: `road${i + 1}` })), { s: total - 8, turn: 'end', road: 'arrive' }];
  cov.set(0.45);
  await document.fonts.load('700 20px "Mod Sans KR"', '나비로');
  const renderer = await makeRenderer(T, canvas, { shadows: false });
  cov.set(0.6);
  const small = phone();
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(58, 1, 0.3, 1700);
  const city = buildCity(T, scene, { small });
  city.routeMat(path);
  cov.set(0.8);

  scene.add(new T.HemisphereLight(0xa99be0, 0x6a4a68, 2.9));
  const sun = new T.DirectionalLight(0xffb27a, 3.4);
  sun.position.copy(city.SUN).multiplyScalar(10).setY(4);
  scene.add(sun);
  const me = makeCar(T, { paint: 0xf3ead8 });
  bake(T, me, [...me.userData.wheels, ...me.userData.blink, ...me.userData.tail]);
  const tl = T.tsl;
  const shade = new T.Mesh(new T.PlaneGeometry(3.1, 5.6).rotateX(-Math.PI / 2), Object.assign(new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: 0x0b0818 }), { opacityNode: tl.smoothstep(1, 0.35, tl.uv().sub(0.5).mul(2).length()).mul(0.8) }));
  shade.position.y = 0.07; shade.renderOrder = 3;
  const beam = new T.Mesh(new T.PlaneGeometry(9, 17).rotateX(-Math.PI / 2), Object.assign(new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending }), { colorNode: tl.color(0xffe0a8).mul(tl.smoothstep(0, 0.18, tl.uv().y.oneMinus()).mul(tl.smoothstep(1, 0.1, tl.uv().y.oneMinus())).mul(tl.smoothstep(0.5, 0.05, tl.abs(tl.uv().x.sub(0.5))))).mul(0.26) }));
  beam.position.set(0, 0.075, 10.4); beam.rotation.y = Math.PI; beam.renderOrder = 3;
  me.add(shade, beam);
  scene.add(me);

  /* traffic */
  const r = rng(21), flows = [];
  const lane = (road, sign, off, n, v) => { for (let k = 0; k < n; k++) flows.push({ road, sign, off, v: v * (0.85 + r() * 0.3), p: road.from + r() * (road.to - road.from) }); };
  const N = small ? 5 : 8;
  lane(ROADS[0], -1, -5.1, N, 12); lane(ROADS[0], -1, -1.75, N - 2, 14); lane(ROADS[1], -1, 5.1, N, 12); lane(ROADS[2], -1, -5.1, N, 12); lane(ROADS[2], -1, -1.75, N - 2, 14); lane(ROADS[3], -1, 5.1, N, 12); lane(ROADS[3], -1, 1.75, N - 2, 13);
  lane(ROADS[0], 1, 1.75, 3, 9); lane(ROADS[3], 1, -1.75, 3, 9);
  const paints = [0xd8d2c4, 0x35406b, 0x8a2f35, 0x2b2b33, 0xc48a3a];
  const fleets = paints.map((paint, k) => {
    const g = bakeCar(T, makeCar(T, { paint, lite: true }));
    const n = tl.normalLocal, lit = tl.max(tl.dot(tl.normalWorld, tl.vec3(city.SUN.x, 0.5, city.SUN.z)), 0).mul(0.75).add(0.4);
    void n;
    const vc = tl.attribute('color', 'vec3'), bright = tl.step(0.9, tl.max(vc.r, vc.g));
    const m = new T.MeshBasicNodeMaterial();
    m.colorNode = city.haze(tl.mix(vc.mul(lit).mul(tl.vec3(0.95, 0.82, 0.95)), vc.mul(1.1), bright));
    const list = flows.filter((_, i) => i % paints.length === k);
    const im = new T.InstancedMesh(g, m, list.length);
    im.instanceMatrix.setUsage(T.DynamicDrawUsage);
    im.frustumCulled = false;
    scene.add(im);
    return { im, list };
  });
  const o = new T.Object3D();
  const traffic = (dt) => {
    for (const { im, list } of fleets) {
      list.forEach((f, i) => {
        f.p += f.sign * f.v * dt;
        if (f.p < f.road.from) f.p = f.road.to; if (f.p > f.road.to) f.p = f.road.from;
        const [x, y] = f.road.axis === 'y' ? [f.road.at + f.off, f.p] : [f.p, f.road.at + f.off];
        const hd = f.road.axis === 'y' ? (f.sign > 0 ? 0 : Math.PI) : f.sign * Math.PI / 2;
        o.position.set(x, 0, -y); o.rotation.y = Math.PI - hd;
        const hide = Math.hypot(x - car.x, y - car.y) < 4.2;
        o.scale.setScalar(hide ? 0.001 : 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
    }
  };

  const eye = new T.Vector3(), look = new T.Vector3();
  let ch = 0, first = true;
  const q = new URLSearchParams(location.search);
  const preset = q.has('s');
  restart();
  if (preset) { car.s = +q.get('s'); const p = at(car.s), n = at(car.s + 4); car.x = p[0]; car.y = p[1]; car.h = ch = Math.atan2(n[0] - p[0], n[1] - p[1]); car.v = 13; line2 = null; talk = 0; spoken(); const say = ask(); if (say) hear(say); }
  let tallView = false;
  const loop = runLoop(renderer, canvas, {
    cap: small ? 1.6 : 1.75,
    resize(w, h) { tallView = w < h; camera.aspect = w / h; camera.fov = tallView ? 70 : 54; camera.updateProjectionMatrix(); },
    frame(dt, t) {
      const ready = root.dataset.ready !== undefined;
      const step = ready ? dt : 0;
      const g = drive(step);
      hud(step, t, g);
      traffic(step);
      city.cull(car.x, car.y, Math.sin(ch), Math.cos(ch), t);
      city.headS.value = car.s;
      me.position.set(car.x, 0.02, -car.y);
      me.rotation.set(0, Math.PI - car.h, car.steer * clamp(car.v / 14) * 0.03);
      me.userData.wheels.forEach((w, i) => { w.children.forEach((c) => { c.rotation.x += car.v * step * 2.9; }); if (i < 2) w.rotation.y = -car.steer * 0.38; });
      const braking = (car.auto && g.gap < 40) || keys.down;
      me.userData.tail[0].material.color.set(braking ? 0xff2a10 : 0xa8200f);
      const bl = g.gap < 80 && Math.sin(t * 10) > 0;
      me.userData.blink[0].material.color.set(bl && g.nextTurn.turn === 'right' ? 0xffc040 : 0x7a4210);
      me.userData.blink[1].material.color.set(bl && g.nextTurn.turn === 'left' ? 0xffc040 : 0x7a4210);
      const dh = Math.atan2(Math.sin(car.h - ch), Math.cos(car.h - ch));
      ch += dh * (first ? 1 : 1 - Math.exp(-3.4 * dt)); first = false;
      const back = tallView ? 11.5 : 9.6, up = tallView ? 5.8 : 4.2;
      eye.set(car.x - Math.sin(ch) * back, up, -(car.y - Math.cos(ch) * back));
      look.set(car.x + Math.sin(ch) * 12, tallView ? -1.4 : 0.35, -(car.y + Math.cos(ch) * 12));
      camera.position.copy(eye); camera.lookAt(look);
      city.dome.position.set(eye.x, 0, eye.z); city.hills.position.set(eye.x, 0, eye.z);
      city.goal.rotation.y = -Math.PI / 2 * 0 + (reduced.matches ? 0 : Math.sin(t) * 0.35); city.goal.position.y = 1.2 + (reduced.matches ? 0 : Math.sin(t * 2) * 0.3);
    },
  });
  loop.start(scene, camera);
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  cov.done();
  if (q.has('debug')) globalThis.__navi = { car, renderer, scene, camera, loop };
}
if (new URLSearchParams(location.search).get('state') !== 'error') start().catch(cov.fail);
