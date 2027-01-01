import { hash, BONE } from './lino.js';
import { rng, toon } from './gfx.js';
import { bake, inked, texture } from './things.js';

/* Enemies without a drawing of their own: old household things that have woken up.
   The id picks body, glaze, face and limbs, so an enemy always looks the same; its health sets its size. */
const BODIES = {
  jar: { pts: [[0.02, 0], [0.5, 0.02], [0.68, 0.2], [0.9, 0.72], [0.86, 1.12], [0.62, 1.46], [0.57, 1.55], [0.66, 1.62], [0.6, 1.66], [0.02, 1.62]], face: 0.88, hat: 'lid' },
  gourd: { pts: [[0.02, 0], [0.55, 0.03], [0.86, 0.42], [0.8, 0.82], [0.46, 1.14], [0.42, 1.22], [0.57, 1.46], [0.5, 1.74], [0.2, 1.92], [0.02, 1.94]], face: 0.54, hat: 'stem' },
  bell: { pts: [[0.02, 0.12], [0.84, 0.1], [0.96, 0.12], [0.92, 0.24], [0.8, 0.44], [0.75, 0.92], [0.63, 1.34], [0.36, 1.58], [0.02, 1.64]], face: 0.86, hat: 'loop' },
  lantern: { pts: [[0.02, 0.05], [0.46, 0.05], [0.5, 0.12], [0.74, 0.34], [0.78, 0.86], [0.74, 1.38], [0.5, 1.6], [0.46, 1.66], [0.02, 1.66]], face: 0.88, hat: 'cap' },
  mortar: { pts: [[0.02, 0], [0.74, 0.02], [0.72, 0.18], [0.5, 0.36], [0.56, 0.54], [0.84, 0.92], [0.9, 1.34], [0.8, 1.42], [0.68, 1.32], [0.5, 1.12], [0.02, 1.06]], face: 0.98, hat: 'pestle' },
  drum: { pts: [[0.02, -0.62], [0.78, -0.6], [0.8, -0.54], [0.93, 0], [0.8, 0.54], [0.78, 0.6], [0.02, 0.62]], face: 0.94, flat: 0.64, hat: 'none' },
};
const KIND = Object.keys(BODIES);
/* base, shade, light, pattern, limbs */
const GLAZE = [
  ['#80472a', '#2a1711', '#ad6a40', '#f0dcb4', 0xb5443f], ['#3a4d80', '#141c38', '#7189bd', '#f6f0e1', 0xe0a040], ['#d39a25', '#7a4d10', '#f0ca6a', '#3a2612', 0x6b2f22],
  ['#9b3a32', '#451210', '#cc6e5e', '#f0dcb4', 0x2f5a52], ['#5d5866', '#26232b', '#918b9b', '#e2dccb', 0xa8322a], ['#ece3cc', '#8f7c5a', '#fffaf0', '#2f5fa8', 0x7a4a34], ['#2f6e62', '#102c27', '#62a392', '#f0dcb4', 0xd2784a],
];

function skin(T, r, [base, shade, light, mark], lantern) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 1024, 512);
  const cut = (px, py, len, w, a, col) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = col; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * 0.4, w, len, 0); x.quadraticCurveTo(len * 0.4, -w, 0, 0); x.fill(); x.restore(); };
  if (lantern) { x.fillStyle = '#a8322a'; x.fillRect(0, 0, 1024, 170); x.fillStyle = '#2f5fa8'; x.fillRect(0, 372, 1024, 140); x.fillStyle = '#f2d9a0'; x.fillRect(0, 170, 1024, 202); x.fillStyle = '#5a2f1f'; for (let i = 0; i < 1024; i += 64) x.fillRect(i, 0, 7, 512); return texture(T, c); }
  for (let i = 0; i < 230; i++) cut(r() * 1024, 14 + r() * 480, 30 + r() * 70, 1.6 + r() * 2.8, (r() - 0.5) * 0.14, r() > 0.42 ? shade : light);
  /* v runs from the foot (bottom) to the lip; the band keeps clear of the face */
  const band = (y, kind) => {
    x.fillStyle = shade; x.fillRect(0, y - 26, 1024, 52); x.strokeStyle = x.fillStyle = mark; x.lineWidth = 5; x.lineCap = 'round';
    for (const q of [-26, 26]) { x.beginPath(); x.moveTo(0, y + q); x.lineTo(1024, y + q); x.stroke(); }
    x.lineWidth = 7;
    if (kind === 0) { x.beginPath(); for (let i = 0; i <= 1024; i += 8) x.lineTo(i, y + Math.sin((i / 1024) * 6.2832 * 16) * 11); x.stroke(); }
    if (kind === 1) for (let i = 0; i < 32; i++) { x.beginPath(); x.moveTo(i * 32, y + 17); x.lineTo(i * 32 + 16, y - 17); x.lineTo(i * 32 + 32, y + 17); x.fill(); }
    if (kind === 2) for (let i = 0; i < 24; i++) { x.beginPath(); x.arc(i * 42.7 + 21, y, 10, 0, 7); x.fill(); }
    if (kind === 3) for (let i = 0; i < 20; i++) { const q = i * 51.2; x.beginPath(); x.moveTo(q + 4, y + 14); x.lineTo(q + 4, y - 14); x.lineTo(q + 38, y - 14); x.lineTo(q + 38, y + 8); x.lineTo(q + 20, y + 8); x.lineTo(q + 20, y - 2); x.stroke(); }
    if (kind === 4) for (let i = 0; i < 26; i++) cut(i * 39.4, y + 13, 34, 9, -0.6, mark);
  };
  band(110, Math.floor(r() * 5)); band(452, Math.floor(r() * 5));
  return texture(T, c);
}

export function makeVessel(T, id, { kind } = {}) {
  const h = hash(id), r = rng(h), g = new T.Group();
  const what = BODIES[kind] ? kind : KIND[h % KIND.length], B = BODIES[what], tone = GLAZE[(h >>> 5) % GLAZE.length];
  const limb = toon(T, { color: tone[4] }), bone = toon(T, { color: BONE }), dark = new T.MeshBasicNodeMaterial({ color: 0x0b0a08 }), clay = toon(T, { map: skin(T, r, tone, what === 'lantern'), side: T.DoubleSide }), plain = toon(T, { color: tone[0] }), wood = toon(T, { color: 0x7a5232 });
  const V = (x, y, z = 0) => new T.Vector3(x, y, z);
  const legs = B.flat ? 2 : h % 3, up = [0.16, 0.46, 0.3][legs];
  const core = new T.Group(); core.position.y = up; g.add(core);

  const line = new T.CatmullRomCurve3(B.pts.map((p) => V(p[0], p[1])), false, 'centripetal').getPoints(44);
  const lathe = new T.LatheGeometry(line.map((p) => new T.Vector2(Math.max(0.001, p.x), p.y)), 44).rotateY(Math.PI);
  if (B.flat) lathe.rotateX(Math.PI / 2).translate(0, B.face, 0);
  core.add(inked(T, lathe, B.flat ? toon(T, { map: skin(T, r, GLAZE[(h >>> 5) % 4], false), side: T.DoubleSide }) : clay, 0.034));
  if (B.flat) {
    const hide = new T.Mesh(new T.CircleGeometry(0.76, 40), toon(T, { color: 0xeadfc2 })); hide.position.set(0, B.face, B.flat - 0.005); core.add(hide);
    const rim = inked(T, new T.TorusGeometry(0.77, 0.06, 8, 40), limb, 0.02); rim.position.set(0, B.face, B.flat - 0.02); core.add(rim);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, n = inked(T, new T.SphereGeometry(0.045, 8, 6), bone, 0.014); n.position.set(Math.cos(a) * 0.86, B.face + Math.sin(a) * 0.86, B.flat - 0.16); core.add(n); }
  }
  /* the outer wall: a mortar has an inner one at the same height */
  const radius = (y) => { const at = line.filter((p) => Math.abs(p.y - y) < 0.06); return at.length ? Math.max(...at.map((p) => p.x)) : line.reduce((a, p) => (Math.abs(p.y - y) < Math.abs(a.y - y) ? p : a)).x; };
  /* a spot on the skin: x along it, y up, out of it */
  const spot = (x, y, out) => { if (B.flat) return [V(x, y, B.flat + out), 0]; const q = radius(y), a = x / q; return [V(Math.sin(a) * (q + out), y, Math.cos(a) * (q + out)), a]; };
  const set = (m, x, y, out) => { const [p, a] = spot(x, y, out); m.position.copy(p); m.rotation.y = a; core.add(m); return m; };

  /* face */
  const F = B.face, n = [2, 2, 1, 3][(h >>> 9) % 4], eyes = [], slant = (r() - 0.3) * 0.5;
  const spread = { 1: [[0, 0.1, 0.29]], 2: [[-0.27, 0.1, 0.2 + r() * 0.05], [0.27, 0.1, 0.2 + r() * 0.05]], 3: [[-0.34, 0.04, 0.16], [0.34, 0.04, 0.16], [0, 0.24, 0.2]] }[n];
  for (const [x, y, q] of spread) {
    const e = new T.Group();
    const ball = inked(T, new T.SphereGeometry(q, 20, 14).scale(1, 1.06, 0.52), bone, 0.026);
    const pupil = new T.Mesh(new T.SphereGeometry(q * 0.46, 14, 10).scale(h & 4 ? 0.55 : 0.95, 1.2, 0.5), dark); pupil.position.set(-x * 0.12, -q * 0.12, q * 0.45);
    const lid = inked(T, new T.SphereGeometry(q * 1.1, 20, 8, 0, Math.PI * 2, 0, Math.PI * (0.3 + r() * 0.1)).scale(1, 1, 0.62), B.flat || what === 'lantern' ? limb : plain, 0.022); lid.rotation.z = (x < 0 ? -1 : 1) * slant - (n === 1 ? slant * 0.5 : 0);
    e.add(ball, pupil, lid); set(e, x, F + y, B.flat ? 0.07 : 0);
    eyes.push({ pupil, x: pupil.position.x, y: pupil.position.y, q });
  }
  const M = F - 0.24, wide = 0.34 + r() * 0.12, mouth = (h >>> 12) % 3, bow = [-0.05, 0.12, 0.05][mouth], deep = [0.15, 0.2, 0.26][mouth];
  {
    const pos = [], idx = [], N = 22;
    for (let i = 0; i <= N; i++) { const k = (i / N) * 2 - 1, x = k * wide, open = deep * Math.sqrt(Math.max(0, 1 - k * k)) * 0.5, mid = M + (k * k - 0.4) * bow; for (const s of [1, -1]) pos.push(...spot(x, mid + s * open, 0.016)[0].toArray()); if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setIndex(idx); q.computeVertexNormals();
    core.add(new T.Mesh(q, Object.assign(dark.clone(), { side: T.DoubleSide })));
    const teeth = mouth === 2 ? 2 : 5 + (h % 3);
    for (let i = 0; i < teeth; i++) { const k = ((i + 0.5) / teeth) * 2 - 1, kk = mouth === 2 ? k * 0.5 : k * 0.86, open = deep * Math.sqrt(1 - kk * kk) * 0.5, mid = M + (kk * kk - 0.4) * bow, up1 = mouth === 1 ? 1 : i % 2 ? -1 : 1; const w = mouth === 2 ? 0.065 : (wide / teeth) * 0.86, tl = mouth === 2 ? 0.17 : deep * 0.62; const cone = inked(T, mouth === 1 ? new T.BoxGeometry(w * 1.5, tl, 0.05) : new T.ConeGeometry(w, tl, 4).rotateX(Math.PI), bone, 0.012); set(cone, kk * wide, mid + up1 * (open - tl * 0.42), 0.02); if (up1 < 0) cone.rotation.set(0, -cone.rotation.y, Math.PI); }
    if (mouth === 2) { const tongue = inked(T, new T.SphereGeometry(0.12, 14, 10).scale(1, 0.8, 0.5), toon(T, { color: 0xc4564e }), 0.016); set(tongue, 0, M - deep * 0.32, 0.0); }
  }

  /* what it stands on */
  if (legs === 0) for (const s of [-1, 1]) { const q = inked(T, new T.SphereGeometry(0.23, 16, 10).scale(1, 0.62, 1.4), limb, 0.026); q.position.set(s * 0.36, 0.13, 0.14); q.rotation.y = s * 0.2; g.add(q); }
  if (legs === 1) for (const s of [-1, 1]) {
    const shin = inked(T, new T.CylinderGeometry(0.07, 0.09, up + 0.1, 8), limb, 0.022); shin.position.set(s * 0.3, up / 2 + 0.06, 0); g.add(shin);
    for (const a of [-0.6, 0, 0.6]) { const toe = inked(T, new T.ConeGeometry(0.075, 0.36, 7).rotateX(Math.PI / 2).translate(0, 0, 0.14), limb, 0.02); toe.position.set(s * 0.3, 0.07, 0); toe.rotation.y = a + s * 0.12; g.add(toe); }
  }
  if (legs === 2) for (const [x, z] of [[-0.42, 0.3], [0.42, 0.3], [-0.36, -0.34], [0.36, -0.34]]) { const q = inked(T, new T.CylinderGeometry(0.15, 0.1, up + 0.16, 10), wood, 0.024); q.position.set(x, (up + 0.16) / 2, z); q.rotation.set(z * -0.3, 0, x * 0.3); g.add(q); }

  /* arms */
  const arms = [], hold = (h >>> 15) % 3;
  if (hold) for (const s of [-1, 1]) {
    const a = new T.Group(), y0 = F - 0.06, q = B.flat ? 0.86 : radius(y0);
    const bend = hold === 1 ? [[0, 0], [0.26, -0.16], [0.46, 0.06], [0.44, 0.36]] : [[0, 0], [0.2, 0.1], [0.42, -0.06], [0.5, -0.34]];
    const curve = new T.CatmullRomCurve3(bend.map(([x, y], i) => V(x * s, y, i * 0.06)));
    a.add(inked(T, new T.TubeGeometry(curve, 14, 0.075, 8), limb, 0.024));
    const end = V(bend[3][0] * s, bend[3][1], 0.18), fist = inked(T, new T.SphereGeometry(0.15, 16, 12).scale(1, 0.94, 0.8), limb, 0.024); fist.position.copy(end); a.add(fist);
    for (const w of [-0.6, 0, 0.6]) { const claw = inked(T, new T.ConeGeometry(0.05, 0.2, 6).translate(0, 0.2, 0), bone, 0.016); claw.position.copy(end); claw.rotation.set(0.3, 0, (hold === 1 ? 0 : Math.PI) - w); a.add(claw); }
    a.position.set(s * (q - 0.03), y0, 0.05); core.add(a); arms.push({ a, s });
  }

  /* on top */
  const hat = new T.Group(); let top = Math.max(...B.pts.map((p) => p[1]));
  if (B.hat === 'lid') { const lid = new T.LatheGeometry([[0.01, 0.2], [0.3, 0.18], [0.62, 0.08], [0.74, 0], [0.72, -0.05], [0.01, -0.02]].map((p) => new T.Vector2(...p)), 32); hat.add(inked(T, lid, toon(T, { color: tone[4], side: T.DoubleSide }), 0.028)); const knob = inked(T, new T.SphereGeometry(0.12, 14, 10).scale(1, 0.8, 1), bone, 0.022); knob.position.y = 0.26; hat.add(knob); hat.position.set(0.03, 1.72, 0); hat.rotation.z = -0.13; top = 2.05; }
  if (B.hat === 'stem') { const stem = inked(T, new T.TubeGeometry(new T.CatmullRomCurve3([V(0, 0), V(0.03, 0.14), V(0.16, 0.24), V(0.3, 0.2)]), 10, 0.05, 7), wood, 0.02); const s = new T.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.34, 0.24, 0.62, 0.02); s.quadraticCurveTo(0.32, -0.2, 0, 0); const leaf = inked(T, new T.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 8 }), toon(T, { color: 0x5f7a34 }), 0.02); leaf.position.set(0.02, 0.12, 0); leaf.rotation.set(0.5, 0.4, 0.42); const leaf2 = leaf.clone(); leaf2.rotation.set(0.5, 2.7, 0.3); hat.add(stem, leaf, leaf2); hat.position.y = 1.92; top = 2.42; }
  if (B.hat === 'loop') { const loop = inked(T, new T.TorusGeometry(0.17, 0.06, 10, 22), limb, 0.024); loop.position.y = 0.14; hat.add(loop); hat.position.y = 1.62; for (const y of [0.4, 1.22]) for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + 0.26, q = radius(y); if (y < 1 && Math.cos(a) > 0.55) continue; const nub = inked(T, new T.SphereGeometry(0.062, 8, 6), limb, 0.016); nub.position.set(Math.sin(a) * q, y, Math.cos(a) * q); core.add(nub); } top = 2.08; }
  if (B.hat === 'cap') { for (const [y, s] of [[1.74, 1], [0, -1]]) { const q = inked(T, new T.CylinderGeometry(s > 0 ? 0.3 : 0.5, s > 0 ? 0.66 : 0.4, 0.2, 8), wood, 0.028); q.position.y = y; core.add(q); } const ring = inked(T, new T.TorusGeometry(0.12, 0.035, 8, 18), wood, 0.02); ring.position.y = 0.12; hat.add(ring); hat.position.y = 1.84; for (const s of [-1, 1]) { const t1 = inked(T, new T.CylinderGeometry(0.035, 0.08, 0.42, 7), limb, 0.018); t1.position.set(s * 0.62, 1.44, 0.18); core.add(t1); } top = 2.2; }
  if (B.hat === 'pestle') { const q = inked(T, new T.CapsuleGeometry(0.16, 1.05, 6, 14), wood, 0.028); q.position.y = 0.42; const band = inked(T, new T.TorusGeometry(0.17, 0.035, 8, 20).rotateX(Math.PI / 2), limb, 0.016); band.position.y = 0.62; hat.add(q, band); hat.position.set(0.1, 1.2, -0.05); hat.rotation.z = -0.36; top = 2.35; }
  if (B.flat) top = 2;
  core.add(hat);
  for (const { a } of arms) bake(T, a);
  bake(T, hat);
  const keep = [hat, ...arms.map((q) => q.a), ...eyes.map((e) => e.pupil)];
  bake(T, g, [core, ...keep]); bake(T, core, keep);
  g.userData = { core, hat, tilt: hat.rotation.z, eyes, arms, rest: up, size: [hold ? 2.5 : 1.95, top + up] };
  return g;
}
