import { clamp, damp, lerp } from './gfx.js';
import { CHANNELS, MOVES } from './moves.js';

const D = Math.PI / 180;
/* hips go first, the free hand and the head come after */
const LAG = { hy: -0.016, hp: -0.012, px: -0.016, pz: -0.016, py: -0.012, st: -0.006, la: 0.022, lr: 0.022, lh: 0.022 };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (k) => k * k * (3 - 2 * k);

/** Monotone cubic through the keys: no overshoot, rests on every turning point. */
function track(ts, vs, v0) {
  const n = ts.length, h = [], s = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h[i] = ts[i + 1] - ts[i]; s[i] = (vs[i + 1] - vs[i]) / h[i]; }
  for (let i = 1; i < n - 1; i++) if (s[i - 1] * s[i] > 0) { const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / s[i - 1] + b / s[i]); }
  m[0] = v0;
  return (t) => {
    if (t >= ts[n - 1]) return vs[n - 1];
    let i = 0;
    while (t > ts[i + 1]) i++;
    const k = clamp((t - ts[i]) / h[i]), a = k * k, b = a * k;
    return (2 * b - 3 * a + 1) * vs[i] + (b - 2 * a + k) * h[i] * m[i] + (3 * a - 2 * b) * vs[i + 1] + (b - a) * h[i] * m[i + 1];
  };
}

/** Moves the fighter: hand-keyed acts, feet that stay where they were put, a run that lands every step. */
export function makePuppet(man) {
  const c = {}, speed = {}, goal = {};
  const at = { x: 0, z: 0, yaw: 0, yawTo: 0, turn: 16 };
  const feet = { L: null, R: null };
  for (const s of ['L', 'R']) feet[s] = { x: 0, y: 0, z: 0, yaw: 0, heel: 0, plant: true, sw: null };
  let move = MOVES.sword, act = null, phase = 0, going = 0, runs = false, clock = 0;
  /* recoil lies on top of whatever is played, so a new shot never has to wait for the last one to settle */
  const kicks = [], shown = {};
  function kick(tau, body, gun) { kicks.unshift({ t: 0, tau, body, gun }); if (kicks.length > 3) kicks.pop(); }
  /* gun first, then shoulder, chest, hips, head */
  function recoil() {
    const k = (late, of = 'body') => { let s = 0; for (const q of kicks) { const a = q.t / q.tau - late; if (a > 0) s += q[of] * a * Math.exp(1 - a); } return s; };
    const gun = k(0, 'gun'), rise = k(0.35, 'gun'), arm = k(0.2), chest = k(0.5), hip = k(0.8), head = k(1.4);
    Object.assign(shown, c);
    const x = Math.sin(c.ga) * c.gr - Math.sin(c.wa) * 11 * gun, z = Math.cos(c.ga) * c.gr - Math.cos(c.wa) * 11 * gun;
    shown.ga = Math.atan2(x, z); shown.gr = Math.hypot(x, z); shown.gh += 2 * rise; shown.we += 0.19 * rise; shown.ge += 0.25 * arm;
    shown.st -= 0.2 * arm; shown.sp -= 0.24 * chest; shown.hy -= 0.08 * hip; shown.hp -= 0.06 * hip; shown.pz -= 5 * hip; shown.py -= 2 * hip; shown.hq += 0.2 * head;
    return shown;
  }

  const ry = () => at.yaw + (c.spin ?? 0);
  const world = (x, z, yaw = 0, r = ry()) => ({ x: at.x + x * Math.cos(r) + z * Math.sin(r), z: at.z - x * Math.sin(r) + z * Math.cos(r), yaw: r + yaw });

  function setArm(id) {
    const first = c.py === undefined;
    move = MOVES[id]; act = null; kicks.length = 0;
    if (first) { Object.assign(c, move.rest); for (const k of CHANNELS) speed[k] = 0; plantAll(); }
    c.on = 0; c.dr = 0; c.wa = move.rest.wa; c.we = move.rest.we; c.wr = move.rest.wr;
  }
  function plantAll() { for (const s of ['L', 'R']) { const [x, z, y] = move.feet[s]; Object.assign(feet[s], world(x, z, y * D), { y: 0, heel: 0, plant: true, sw: null }); } }

  function lift(s, to, dur, high, kick = 0.5) {
    const f = feet[s];
    f.sw = { t: 0, dur: Math.max(0.05, dur), x: f.x, y: f.y, z: f.z, yaw: f.yaw, heel: f.heel, to, high, kick };
    f.plant = false;
  }

  /** scale: how far the act really travels compared to how it was keyed. back: room made first, while the blow is drawn (cm, below 0) */
  function play(a, scale = 1, back = 0) {
    const tr = {};
    c.spin -= Math.round(c.spin / (Math.PI * 2)) * Math.PI * 2;
    for (const k of CHANNELS) {
      const ts = [0], vs = [k === 'adv' ? 0 : c[k]];
      for (const [t, o] of a.flat) {
        if (!(k in o)) continue;
        let v = o[k];
        if (k === 'wr') { const T = move.round ?? Math.PI * 2; v += Math.round((vs.at(-1) - v) / T) * T; }
        ts.push(Math.max(ts.at(-1) + 0.012, t + (LAG[k] ?? 0))); vs.push(v);
      }
      if (k !== 'adv' && k !== 'spin') {
        let v = move.rest[k];
        if (k === 'wr') { const T = move.round ?? Math.PI * 2; v += Math.round((vs.at(-1) - v) / T) * T; }
        ts.push(ts.length > 1 ? Math.max(a.dur, ts.at(-1) + 0.05) : Math.min(0.3, a.dur)); vs.push(v);
      }
      if (ts.length < 2) { ts.push(0.1); vs.push(vs[0]); }
      const s0 = (vs[1] - vs[0]) / (ts[1] - ts[0]);
      /* keep the momentum the last act left, but never let it throw the curve */
      const v0 = k === 'adv' || k === 'spin' ? 0 : speed[k] * s0 > 0 ? clamp(speed[k], -3 * Math.abs(s0), 3 * Math.abs(s0)) : speed[k] * 0.25;
      tr[k] = track(ts, vs, v0);
    }
    act = { a, t: 0, tr, scale, back, done: new Set(), fired: 0, trav: 0 };
    runs = false;
    return act;
  }

  /* how far the leg is asked to reach past what it can */
  function strain(s) {
    const r = ry(), f = feet[s], k = s === 'L' ? 9 : -9, x = c.px + k * Math.cos(c.hy), z = c.pz - k * Math.sin(c.hy);
    const hx = at.x + x * Math.cos(r) + z * Math.sin(r), hz = at.z - x * Math.sin(r) + z * Math.cos(r), h = c.py - 19;
    return Math.hypot(f.x - hx, f.z - hz) - Math.sqrt(Math.max(0, 6700 - h * h)) - 3;
  }
  function begin([s, t0, t1, x, z, y, high], dt) {
    const A = act, end = A.tr.adv(t1), spinEnd = A.tr.spin(t1);
    lift(s, () => { const rest = (end - A.tr.adv(Math.min(A.t, t1))) * A.scale + (A.back ? A.back * (1 - smooth(clamp(A.t / A.a.coil))) : 0), r = at.yawTo + spinEnd, w = world(x, z, y * D, r); w.x += Math.sin(at.yawTo) * rest; w.z += Math.cos(at.yawTo) * rest; return w; }, t1 - Math.max(Math.min(t0, A.t), A.t - dt), high, A.a.free ? 0.9 : 0.55);
  }
  function steps(dt) {
    const A = act;
    if (A) {
      const { a } = A;
      for (const q of a.steps) {
        if (A.done.has(q)) continue;
        /* a foot that would have to stretch goes a little sooner than keyed */
        if (A.t >= q[1] || (q[1] - A.t < 0.2 && feet[q[0]].plant && strain(q[0]) > 1)) { A.done.add(q); begin(q, dt); }
      }
      for (const s of ['L', 'R']) if (feet[s].plant && strain(s) > 5 && !a.turn) { const [x, z, y] = move.feet[s]; lift(s, () => world(x, z, y * D, at.yawTo), 0.16, 4); }
      if (a.follow && A.t >= a.follow[1] && A.t < a.follow[2]) {
        const [s, t0, , x, z, y, h] = a.follow, f = feet[s], w = world(x, z, y * D), k = smooth(clamp((A.t - t0) / 0.1));
        f.sw = null; f.plant = false;
        f.x = lerp(f.x, w.x, k); f.z = lerp(f.z, w.z, k); f.y = lerp(f.y, h, k); f.yaw += wrap(w.yaw - f.yaw) * k; f.heel = lerp(f.heel, 0.75, k);
      }
      if (a.turn && A.t >= a.turn[1] && A.t < a.turn[2]) { const f = feet[a.turn[0]]; if (f.plant) { f.yaw = ry() + (f.rel ??= wrap(f.yaw - ry())); f.heel = damp(f.heel, 0.4, 20, dt); } } else feet.L.rel = feet.R.rel = undefined;
    }
    /* anything left out of place is put right, one foot at a time */
    if (!runs && (!A || A.t > A.a.chain)) {
      const e = ['L', 'R'].map((s) => { const [x, z, y] = move.feet[s], w = world(x, z, y * D, at.yawTo + (c.spin ?? 0)), f = feet[s]; return { s, d: Math.hypot(w.x - f.x, w.z - f.z), a: Math.abs(wrap(w.yaw - f.yaw)) }; });
      if (feet.L.plant && feet.R.plant) {
        const w = e.map((q) => q.d / 8 + q.a / 0.45), i = w[0] > w[1] ? 0 : 1;
        if (e[i].d > 8 || e[i].a > 0.45) { const s = e[i].s, [x, z, y] = move.feet[s]; lift(s, () => world(x, z, y * D, at.yawTo + (c.spin ?? 0)), 0.17, 4 + Math.min(6, e[i].d * 0.08)); }
      }
    }
  }

  const T = 0.6, DOWN = 0.36;
  function stride(dt, v) {
    const sp = Math.hypot(v.x, v.z);
    const wants = !act && sp > 40;
    if (wants && !runs) { const b = (s) => (feet[s].x - at.x) * v.x + (feet[s].z - at.z) * v.z; phase = b('L') < b('R') ? DOWN : DOWN + 0.5; }
    if (!wants && runs) for (const s of ['L', 'R']) { const f = feet[s]; if (f.sw) { const [x, z, y] = move.feet[s]; f.sw = { ...f.sw, t: 0, x: f.x, y: f.y, z: f.z, yaw: f.yaw, heel: f.heel, dur: 0.14, high: 1, to: () => world(x, z, y * D, at.yawTo) }; } }
    runs = wants;
    if (!runs) return;
    phase = (phase + dt / T) % 1;
    for (const s of ['L', 'R']) {
      const f = feet[s], q = (phase + (s === 'R' ? 0.5 : 0)) % 1;
      if (q < DOWN || !f.plant) continue;
      const left = (1 - q) * T, end = clock + left, k = s === 'L' ? 1 : -1;
      lift(s, () => { const r = Math.atan2(v.x, v.z), rem = Math.max(0, end - clock) + (T * DOWN) / 2; return { x: at.x + v.x * rem + Math.cos(r) * k * 6, z: at.z + v.z * rem - Math.sin(r) * k * 6, yaw: r + k * 0.06 }; }, left, 15, 1.25);
    }
  }

  function swing(dt) {
    for (const s of ['L', 'R']) {
      const f = feet[s], w = f.sw;
      if (w) {
        w.t += dt;
        const k = clamp(w.t / w.dur), e = smooth(k), to = w.to();
        f.x = lerp(w.x, to.x, e); f.z = lerp(w.z, to.z, e);
        f.yaw = w.yaw + wrap(to.yaw - w.yaw) * e;
        f.y = w.y * (1 - e) + w.high * Math.sin(Math.PI * k);
        f.heel = lerp(w.heel, 0, smooth(clamp(k * 1.15))) + w.kick * Math.sin(Math.PI * clamp(k * 1.35)) - 0.22 * Math.sin(Math.PI * clamp((k - 0.62) / 0.38));
        if (k >= 1) { f.sw = null; f.plant = true; f.y = 0; f.heel = 0; }
      }
    }
  }

  const local = { L: {}, R: {} };
  const v0 = { x: 0, z: 0 };
  /** One small step of time. vel: wished ground speed (cm/s) while nothing is played. */
  function update(dt, vel = v0) {
    clock += dt;
    for (const q of kicks) q.t += dt;
    while (kicks.length && kicks.at(-1).t > kicks.at(-1).tau * 9) kicks.pop();
    at.yaw += wrap(at.yawTo - at.yaw) * (1 - Math.exp(-(act ? 30 : at.turn) * dt));
    if (act) {
      const A = act;
      A.t += dt;
      const adv = A.tr.adv(A.t) * A.scale + (A.back ? A.back * smooth(clamp(A.t / A.a.coil)) : 0);
      at.x += Math.sin(at.yawTo) * (adv - A.trav); at.z += Math.cos(at.yawTo) * (adv - A.trav);
      A.trav = adv;
      for (const k of CHANNELS) if (k !== 'adv') { const v = A.tr[k](A.t); speed[k] = dt > 1e-5 ? (v - c[k]) / dt : 0; c[k] = v; }
      going = damp(going, 0, 14, dt);
    } else {
      at.x += vel.x * dt; at.z += vel.z * dt;
      going = damp(going, runs ? 1 : 0, 13, dt);
      const { rest, running, main } = move, g = going, w = Math.cos(phase * Math.PI * 2), b = Math.sin(clock * 2.3);
      for (const k of CHANNELS) goal[k] = lerp(rest[k], running[k], g);
      goal.py = lerp(rest.py - 0.8 + b * 0.9, 80 - 3.4 * Math.cos((phase - DOWN / 2) * Math.PI * 4), g); goal.pz = lerp(rest.pz, 5, g);
      goal.hy = lerp(rest.hy, -w * 0.2, g); goal.st = lerp(rest.st, w * 0.42, g);
      goal.hp = lerp(rest.hp, 0.17, g); goal.sp = lerp(rest.sp + b * 0.018, 0.24, g);
      goal.gh += b * 0.9 * (1 - g); goal.lh += Math.sin(clock * 2.3 - 0.5) * 1.1 * (1 - g);
      const reach = (side, a, r, h) => { const k = side === 'L' ? 1 : -1, z = -w * k * 27, x = 23; goal[a] = lerp(rest[a], Math.atan2(k * x, z), g); goal[r] = lerp(rest[r], Math.hypot(x, z), g); goal[h] = lerp(rest[h], 97 + Math.max(0, z) * 0.55, g); };
      if (move.hold.bare) reach(main, 'ga', 'gr', 'gh');
      if (move.hold.bare || running.on < 0.5) reach(main === 'R' ? 'L' : 'R', 'la', 'lr', 'lh');
      if (!move.hold.bare) { goal.gh += Math.cos((phase - DOWN / 2) * Math.PI * 4 + 0.7) * 2.2 * g; goal.we += Math.sin(phase * Math.PI * 4) * 0.05 * g; }
      const T0 = move.round ?? Math.PI * 2;
      goal.wr += Math.round((c.wr - goal.wr) / T0) * T0;
      const turns = Math.round(c.spin / (Math.PI * 2)) * Math.PI * 2;
      c.spin -= turns;
      for (const k of CHANNELS) { const v = damp(c[k], goal[k], g > 0.5 ? 20 : k[0] === 'w' ? 10 : 13, dt); speed[k] = dt > 1e-5 ? (v - c[k]) / dt : 0; c[k] = v; }
    }
    stride(dt, vel);
    steps(dt);
    swing(dt);
    if (act && act.t >= act.a.dur) { act = null; }
    pose();
  }

  function pose() {
    const r = ry(), cs = Math.cos(r), sn = Math.sin(r);
    man.body.position.set(at.x, 0, at.z); man.body.rotation.set(0, r, 0);
    for (const s of ['L', 'R']) {
      const f = feet[s], o = local[s], x = f.x - at.x, z = f.z - at.z;
      o.x = x * cs - z * sn; o.z = x * sn + z * cs; o.y = f.y;
      o.yaw = wrap(f.yaw - r) + (f.plant ? c[`t${s}`] : 0); o.heel = Math.max(f.heel, f.plant ? c[`h${s}`] : f.heel); o.plant = f.plant;
    }
    return man.solve(kicks.length ? recoil() : c, api.empty || act?.a.open ? { ...move.hold, empty: api.empty, fistOff: !act?.a.open && move.hold.fistOff } : move.hold, local);
  }

  const api = { c, at, feet, setArm, play, kick, update, pose, plantAll, empty: false, stop() { act = null; }, get act() { return act; }, get move() { return move; }, get runs() { return runs; }, get going() { return going; } };
  return api;
}
