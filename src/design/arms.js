import { STROKE, cover, hold } from './lib/frame.js';
import { clamp, damp, lerp, loadThree, loadWeapon, makeRenderer, phone, reduced, rng, runLoop, spring, toon } from './lib/gfx.js';
import { ARMS } from './lib/arms.js';
import { makeFighter } from './lib/fighter.js';
import { makePuppet } from './lib/puppet.js';
import { bake, inked, texture } from './lib/things.js';
import { POST, makeGap, samples } from './lib/contact.js';
import { onLang, t as say } from './lib/i18n.js';

const root = document.querySelector('.arena');
const $ = (s) => root.querySelector(s);
const cov = cover(root, STROKE.arms);
const query = new URLSearchParams(location.search);

function stoneTexture(T, size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d'), r = rng(8), k = size / 1024;
  x.scale(k, k); x.translate(512, 512);
  const disc = (rad, col) => { x.fillStyle = col; x.beginPath(); x.arc(0, 0, rad, 0, 7); x.fill(); };
  const ringLine = (rad, w, col) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.arc(0, 0, rad, 0, 7); x.stroke(); };
  disc(512, '#0b1513'); disc(505, '#5f8a7e'); disc(478, '#0b1513'); disc(472, '#335e55');
  const slab = (r0, r1, n, tones, off) => {
    for (let i = 0; i < n; i++) {
      const a0 = ((i + off) / n) * Math.PI * 2 + 0.012, a1 = ((i + 1 + off) / n) * Math.PI * 2 - 0.012;
      x.fillStyle = tones[Math.floor(r() * tones.length)];
      x.beginPath(); x.arc(0, 0, r1 - 3, a0, a1); x.arc(0, 0, r0 + 3, a1, a0, true); x.fill();
      x.strokeStyle = '#8fc2b2'; x.lineWidth = 2.5; x.beginPath(); x.arc(0, 0, r1 - 6, a0 + 0.02, a0 + (a1 - a0) * (0.25 + r() * 0.5)); x.stroke();
    }
  };
  disc(472, '#0b1513'); slab(366, 472, 20, ['#2e554d', '#335e55', '#2a4d46', '#3a675d'], 0);
  slab(206, 280, 12, ['#2b5048', '#315a51', '#274942'], 0.5); slab(96, 206, 8, ['#2f5850', '#28493f', '#345f56'], 0.2);
  /* moon phases */
  x.fillStyle = '#132a26'; x.beginPath(); x.arc(0, 0, 366, 0, 7); x.arc(0, 0, 280, 0, 7, true); x.fill();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    x.save(); x.rotate(a); x.translate(323, 0); x.rotate(Math.PI / 2);
    x.fillStyle = '#cfeee2'; x.beginPath(); x.arc(0, 0, 32, 0, 7); x.fill();
    if (i) { const d = [0, 58, 34, 16, 0, -16, -34, -58][i]; x.fillStyle = '#132a26'; x.beginPath(); x.arc(d, 0, 32.5, 0, 7); if (i !== 0) x.fill(); if (i === 4) ringLineAt(x); }
    x.restore();
    x.save(); x.rotate(a + Math.PI / 8); x.translate(323, 0); x.fillStyle = '#5f8a7e'; x.beginPath(); x.moveTo(0, -11); x.lineTo(6, 0); x.lineTo(0, 11); x.lineTo(-6, 0); x.fill(); x.restore();
  }
  function ringLineAt(q) { q.strokeStyle = '#5f8a7e'; q.lineWidth = 3; q.beginPath(); q.arc(0, 0, 31, 0, 7); q.stroke(); }
  for (const [rad, w, col] of [[366, 5, '#0b1513'], [280, 5, '#0b1513'], [360, 2.5, '#5f8a7e'], [286, 2.5, '#5f8a7e']]) ringLine(rad, w, col);
  disc(96, '#0b1513'); disc(90, '#3f7365'); disc(74, '#0b1513'); disc(70, '#cfeee2');
  x.fillStyle = '#0b1513'; x.beginPath(); x.arc(22, -10, 60, 0, 7); x.fill();
  /* ink cracks and nicks */
  x.strokeStyle = '#0b1513'; x.lineCap = 'round';
  for (let i = 0; i < 17; i++) {
    const a = r() * 6.28, q = 120 + r() * 340; let px = Math.cos(a) * q, py = Math.sin(a) * q, d = r() * 6.28;
    if (q > 276 && q < 372) continue;
    let w = 5 + r() * 3;
    for (let j = 0; j < 6; j++) { const l = 10 + r() * 18, nx = px + Math.cos(d) * l, ny = py + Math.sin(d) * l; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny; d += (r() - 0.5) * 1.6; w *= 0.68; }
  }
  return texture(T, c);
}

async function start() {
  const T = await loadThree();
  cov.set(0.4);
  await loadWeapon(T, 'sword');
  cov.set(0.7);
  const canvas = $('canvas'), small = phone();
  const renderer = await makeRenderer(T, canvas, { alpha: true });
  renderer.setClearColor(0, 0);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 20, 4000);
  const tl = T.tsl, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

  const sun = new T.DirectionalLight(0xe8fff4, 2.5);
  sun.position.set(-260, 520, -60);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -400, right: 400, top: 400, bottom: -400, near: 100, far: 1200 });
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.normalBias = 1.2;
  const fill = new T.DirectionalLight(0xffd9b8, 1.35);
  fill.position.set(200, 160, 420);
  scene.add(sun, fill, new T.HemisphereLight(0xbfe8dc, 0x20423b, 1.5));

  /* stage */
  const R = 330;
  const top = new T.Mesh(new T.CircleGeometry(R, 72).rotateX(-Math.PI / 2), new T.MeshLambertNodeMaterial({ map: stoneTexture(T, small ? 1024 : 2048) }));
  top.receiveShadow = true;
  const side = new T.Mesh(new T.CylinderGeometry(R + 1, R - 36, 64, 72, 1, true).translate(0, -32, 0), toon(T, { color: 0x1d3c35 }));
  const lip = new T.Mesh(new T.TorusGeometry(R, 3.4, 8, 90).rotateX(Math.PI / 2), new T.MeshBasicNodeMaterial({ color: 0x0b1513 }));
  scene.add(top, side, lip);
  const rr = rng(31), rock = toon(T, { color: 0x2f564d });
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * 6.28 + rr() * 0.3, q = R + 60 + rr() * 150, s = 14 + rr() * 30;
    const g = new T.DodecahedronGeometry(s, 0).scale(1.2, 0.7, 1);
    const m = inked(T, g, rock, 1.8);
    m.position.set(Math.cos(a) * q, -40 - rr() * 70, Math.sin(a) * q); m.rotation.set(rr(), rr() * 6, rr()); 
    m.name = 'rock'; scene.add(m);
  }
  const rocks = scene.children.filter((o) => o.name === 'rock');
  /* three drifting clumps are enough */
  const clumps = [0, 1, 2].map((k) => { const g = new T.Group(); rocks.filter((_, i) => i % 3 === k).forEach((r) => g.add(r)); scene.add(bake(T, g)); return g; });

  /* moon and broken gate behind */
  const moonC = document.createElement('canvas');
  moonC.width = moonC.height = small ? 512 : 1024;
  {
    const x = moonC.getContext('2d'), k = moonC.width / 512, r = rng(6);
    x.scale(k, k); x.translate(256, 256);
    x.fillStyle = '#0b1513'; x.beginPath(); x.arc(0, 0, 254, 0, 7); x.fill();
    x.fillStyle = '#cfeee2'; x.beginPath(); x.arc(0, 0, 246, 0, 7); x.fill(); x.clip();
    x.fillStyle = '#9fd0c1'; x.beginPath(); x.arc(0, 0, 260, 0, 7); x.arc(-46, -34, 244, 0, 7, true); x.fill();
    for (let i = 0; i < 26; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * 225, s = 6 + r() ** 2 * 40, px = Math.cos(a) * q, py = Math.sin(a) * q; x.fillStyle = '#8ec0b1'; x.beginPath(); x.ellipse(px, py, s, s * 0.9, 0, 0, 7); x.fill(); x.fillStyle = '#b9dfd2'; x.beginPath(); x.ellipse(px + s * 0.18, py + s * 0.18, s * 0.82, s * 0.74, 0, 0, 7); x.fill(); }
  }
  const moon = new T.Mesh(new T.CircleGeometry(330, 72), new T.MeshBasicNodeMaterial({ map: texture(T, moonC), transparent: true }));
  moon.position.set(0, -20, -1250);
  scene.add(moon);
  const gate = new T.Group();
  scene.add(gate);
  const pillar = toon(T, { color: 0x25463f });
  for (const [px, pz, h, tilt] of [[-560, -560, 330, 0.04], [-400, -760, 210, -0.05], [545, -590, 250, -0.06], [390, -780, 360, 0.03]]) {
    const g = new T.Group();
    const shaft = new T.CylinderGeometry(34, 40, h, 14, 5);
    const p = shaft.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > h / 2 - 1) p.setY(i, p.getY(i) + Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 2 + px) * 22 - 12);
    shaft.computeVertexNormals();
    g.add(inked(T, shaft, pillar, 3));
    for (const y of [-h / 2 + 14, -h / 2 + 40]) { const b = inked(T, new T.CylinderGeometry(50 - (y > -h / 2 + 20 ? 6 : 0), 54, 24, 14), pillar, 3); b.position.y = y; g.add(b); }
    g.position.set(px, h / 2 - 190, pz); g.rotation.z = tilt;
    gate.add(g);
  }

  bake(T, gate);

  /* training posts */
  const strawC = document.createElement('canvas'); strawC.width = 512; strawC.height = 256;
  { const x = strawC.getContext('2d'), r = rng(12); x.fillStyle = '#c99a4a'; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 230; i++) { x.fillStyle = ['#8a5f27', '#e7c57c', '#a97732', '#3a2612'][Math.floor(r() * 3.35)]; const px = r() * 512, py = r() * 240 - 30, l = 50 + r() * 120, w = 1.5 + r() * 3; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + w, py + l * 0.5, px + (r() - 0.5) * 8, py + l); x.quadraticCurveTo(px - w, py + l * 0.5, px, py); x.fill(); } }
  const straw = toon(T, { map: texture(T, strawC) }), rope = toon(T, { color: 0x7c2f26 }), wood = toon(T, { color: 0x6b4a33 }), pale = toon(T, { color: 0xf1ead6 });
  const makePost = () => {
    const g = new T.Group(), sway = new T.Group();
    const base = inked(T, new T.CylinderGeometry(30, 36, 14, 12), rock, 1.4); base.position.y = 7;
    const prof = POST.profile.map((p) => V(p[0], p[1], 0));
    const b = inked(T, new T.LatheGeometry(new T.CatmullRomCurve3(prof, false, 'centripetal').getPoints(26).map((p) => new T.Vector2(Math.max(0.01, p.x), p.y)), 20), straw, 1.4);
    b.position.y = POST.y; sway.add(b);
    for (const [y, q] of [[42, 22.5], [88, 25.5]]) { const t = inked(T, new T.TorusGeometry(q, 3, 8, 26).rotateX(Math.PI / 2), rope, 0.9); t.position.y = y + 14; sway.add(t); }
    const bar = inked(T, new T.CylinderGeometry(4, 4, 104, 8).rotateZ(Math.PI / 2), wood, 1.2); bar.position.y = 82; sway.add(bar);
    for (const s of [-1, 1]) { const w = inked(T, new T.CylinderGeometry(8.5, 10.5, 24, 12).rotateZ(Math.PI / 2 + s * 0.05), straw, 1.1); w.position.set(s * 44, 82, 0); sway.add(w); }
    const plate = inked(T, new T.CylinderGeometry(17, 17, 5, 26).rotateX(Math.PI / 2), pale, 1.1); plate.position.set(0, 74, 26); sway.add(plate);
    const cres = new T.Shape(); cres.absarc(0, 0, 11.5, 0.6, Math.PI * 2 - 0.6, false); cres.absarc(4.4, 0, 8.6, Math.PI * 2 - 0.9, 0.9, true);
    const cm = new T.Mesh(new T.ShapeGeometry(cres, 20), new T.MeshBasicNodeMaterial({ color: 0xc23b22 })); cm.position.set(0, 74, 28.8); sway.add(cm);
    bake(T, sway); g.add(bake(T, base), sway); g.scale.setScalar(0.84); scene.add(g);
    return { g, sway, x: spring(0, 90, 5), z: spring(0, 90, 5) };
  };
  const spots = small ? [[88, 20], [6, -165], [-112, -78]] : [[120, 24], [20, -190], [-190, -120], [215, -120]];
  const posts = spots.map(([x, z]) => { const p = makePost(); p.g.position.set(x, 0, z); p.g.rotation.y = Math.atan2(-x, 200 - z) * 0.7; return p; });


  const man = makeFighter(T), pup = makePuppet(man);
  scene.add(man.body, man.scarf, man.scarf2);
  const held = new T.Group(), heldL = new T.Group();
  held.matrixAutoUpdate = heldL.matrixAutoUpdate = false;
  scene.add(held, heldL);

  /* ---- effects ---- */
  const TE = tl.color(0x2fe3b0), WH = tl.color(0xf4fffb), VI = tl.color(0x6a4fd8), INK = tl.color(0x06100e);
  const fxs = [];
  const live = (o) => { fxs.push(o); return o; };
  const inkFx = (build) => { const m = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide }); const u = { k: tl.uniform(0), seed: tl.uniform(1) }; const { color, alpha } = build(u); m.colorNode = color; m.opacityNode = alpha; return { m, u }; };
  /* Trails are drawn from where the weapon has really been: x = age (0 is the weapon now), y = hilt to tip. */
  const NT = 56, strip = () => {
    const g = new T.BufferGeometry(), idx = [], uv = [];
    for (let i = 0; i <= NT; i++) { uv.push(i / NT, 0, i / NT, 1); if (i < NT) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array((NT + 1) * 6), 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return g;
  };
  const trail = (build, order) => {
    const { m, u } = inkFx(build), mesh = new T.Mesh(strip(), m);
    mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false; scene.add(mesh);
    return { mesh, u, hist: [], win: 0, arr: mesh.geometry.attributes.position.array };
  };
  /* k = 1 while the swing is fast, falls to 0 as it slows */
  const blade = trail(({ k, seed }) => {
    const x = tl.uv().x, y = tl.uv().y;
    const n = tl.mx_noise_float(tl.vec3(x.mul(6), y.mul(17), seed)).mul(0.5).add(0.5);
    const w = tl.pow(tl.clamp(tl.float(1).sub(x), 0, 1), 0.62).mul(tl.mix(0.45, 1, k));
    const d = y.sub(tl.float(1).sub(w)).div(tl.max(w, 0.001));
    const a = tl.step(0, d).mul(tl.step(x, 0.995)).mul(tl.step(n.mul(0.7).mul(x).add(tl.float(1).sub(k).mul(0.2)), d.mul(0.9).add(0.12)));
    const body = tl.mix(VI, TE, tl.smoothstep(0.14, 0.44, d.add(n.sub(0.5).mul(0.3)).add(tl.float(0.35).sub(x.mul(0.7)))));
    const c = tl.mix(body, WH, tl.step(0.6, d.sub(n.sub(0.5).mul(0.34)).sub(x.mul(0.34))));
    const edge = tl.max(tl.step(d, 0.1), tl.max(tl.step(0.962, d), tl.step(0.93, x)));
    return { color: tl.mix(c, INK, edge), alpha: a };
  }, 5);
  const tips = [0, 1, 2].map(() => trail(({ k, seed }) => {
    const x = tl.uv().x, y = tl.abs(tl.uv().y.sub(0.5)).mul(2);
    const n = tl.mx_noise_float(tl.vec3(x.mul(5), tl.uv().y.mul(8), seed)).mul(0.5).add(0.5);
    const w = tl.pow(tl.clamp(tl.float(1).sub(x), 0, 1), 0.8).mul(tl.smoothstep(-0.02, 0.12, x)).mul(n.mul(0.5).add(0.7)).mul(tl.mix(0.4, 1, k));
    const d = y.div(tl.max(w, 0.001));
    const c = tl.mix(tl.mix(WH, TE, tl.step(0.44, d.add(x.mul(0.2)))), INK, tl.step(0.76, d));
    return { color: c, alpha: tl.step(d, 1).mul(tl.step(x, 0.99)) };
  }, 5));
  /* ring on the floor */
  const rings = Array.from({ length: 4 }, () => {
    const { m, u } = inkFx(({ k, seed }) => {
      /* the noise runs round the circle itself: an angle would tear where it starts over */
      const p = tl.uv().sub(0.5).mul(2), q = p.length(), a = p.div(tl.max(q, 0.001)).mul(3.2);
      const n = tl.mx_noise_float(tl.vec3(a, q.mul(7).sub(k.mul(3)).add(seed.mul(13)))).mul(0.5).add(0.5);
      const R1 = tl.smoothstep(0, 0.4, k).mul(0.9).add(0.06), w = tl.float(0.42).mul(tl.float(1).sub(k)).add(0.02);
      const d = R1.sub(q).div(w).add(n.sub(0.5).mul(0.7));
      const c = tl.mix(tl.mix(WH, TE, tl.step(0.24, d)), VI, tl.step(0.62, d));
      const edge = tl.max(tl.step(d, 0.07), tl.step(0.86, d));
      return { color: tl.mix(c, INK, edge), alpha: tl.step(0, d).mul(tl.step(d, 1)).mul(tl.step(k, 0.98)) };
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m); mesh.renderOrder = 4; mesh.visible = false; scene.add(mesh);
    return { mesh, u, busy: false };
  });
  /* standing moon circle for the cast */
  const circleM = inkFx(({ k }) => {
    const p = tl.uv().sub(0.5).mul(2), q = p.length(), a = tl.atan(p.y, p.x);
    const line = (r0, w) => tl.step(tl.abs(q.sub(r0)), w);
    const tick = tl.step(0.72, tl.sin(a.mul(24).add(k.mul(9)))).mul(tl.step(0.8, q)).mul(tl.step(q, 0.87));
    const cres = tl.step(p.sub(tl.vec2(0, 0)).length(), 0.42).mul(tl.step(0.36, p.sub(tl.vec2(0.17, 0.08)).length()));
    const open = tl.smoothstep(0, 0.12, k).mul(tl.smoothstep(1, 0.86, k));
    const on = tl.max(tl.max(line(0.94, 0.022), line(0.76, 0.012)), tl.max(tick, cres));
    return { color: tl.mix(TE, WH, cres), alpha: tl.max(on.mul(0.95), tl.step(q, 0.94).mul(0.2)).mul(tl.step(q, open.mul(0.98))) };
  });
  const circle = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), circleM.m); circle.renderOrder = 3; circle.visible = false; scene.add(circle);
  /* impact: ink star facing the camera */
  const starShape = (n, a, b, seed) => { const q = rng(seed), s = new T.Shape(); for (let i = 0; i < n * 2; i++) { const t = (i / n) * Math.PI, d = (i % 2 ? b : a) * (0.75 + q() * 0.5); (i ? s.lineTo : s.moveTo).call(s, Math.cos(t) * d, Math.sin(t) * d); } s.closePath(); return new T.ShapeGeometry(s); };
  const stars = Array.from({ length: 7 }, (_, i) => { const g = new T.Group(); [[0x06100e, 1], [0x2fe3b0, 0.8], [0xf4fffb, 0.52]].forEach(([c, k], j) => { const m = new T.Mesh(starShape(9, k, k * 0.4, i * 5 + j), new T.MeshBasicNodeMaterial({ color: c, depthTest: false, transparent: true })); m.renderOrder = 8 + j; g.add(m); }); g.visible = false; scene.add(g); return { mesh: g, busy: false }; });
  const take = (pool) => pool.find((p) => !p.busy) ?? pool[0];
  const play = (p, dur, step) => { p.busy = true; p.mesh.visible = true; if (p.u) p.u.seed.value = Math.random() * 40; live({ t: 0, dur, step(k, dt) { if (p.u) p.u.k.value = k; step?.(k, dt); }, end() { p.busy = false; p.mesh.visible = false; } }); };

  /* arrow, tracer, bomb */
  const boltG = new T.ConeGeometry(4.4, 46, 5).rotateX(Math.PI / 2).translate(0, 0, 12), boltM = new T.MeshBasicNodeMaterial({ color: 0xf4fffb });
  const bolts = Array.from({ length: 12 }, () => { const g = new T.Group(); const a = new T.Mesh(boltG, boltM), b = new T.Mesh(new T.ConeGeometry(8, 58, 5).rotateX(Math.PI / 2).translate(0, 0, 12), new T.MeshBasicNodeMaterial({ color: 0x06100e, side: T.BackSide })), t = new T.Mesh(new T.ConeGeometry(5.4, 120, 6).rotateX(-Math.PI / 2).translate(0, 0, -70), new T.MeshBasicNodeMaterial({ color: 0x2fe3b0 })), t2 = new T.Mesh(new T.ConeGeometry(8.4, 132, 6).rotateX(-Math.PI / 2).translate(0, 0, -72), new T.MeshBasicNodeMaterial({ color: 0x06100e, side: T.BackSide })); g.add(a, b, t, t2); g.visible = false; scene.add(g); return { mesh: g, busy: false }; });
  const bombM = inked(T, new T.SphereGeometry(12, 20, 14), toon(T, { color: 0xcfeee2 }), 1.6); bombM.visible = false; scene.add(bombM);

  /* a shaft on the string */
  const shaft = new T.Group();
  {
    const dark = new T.MeshBasicNodeMaterial({ color: 0x06100e, side: T.BackSide }), light = new T.MeshBasicNodeMaterial({ color: 0xf4fffb }), teal = new T.MeshBasicNodeMaterial({ color: 0x2fe3b0, side: T.DoubleSide }), ink2 = new T.MeshBasicNodeMaterial({ color: 0x06100e, side: T.DoubleSide });
    const rod = (r, l, z, m) => { const q = new T.Mesh(new T.CylinderGeometry(r, r, l, 6).rotateX(Math.PI / 2).translate(0, 0, z), m); shaft.add(q); };
    rod(1.1, 84, 42, light); rod(2, 86, 42, dark);
    const point = (r, l, m) => shaft.add(new T.Mesh(new T.ConeGeometry(r, l, 4).rotateX(Math.PI / 2).translate(0, 0, 90), m));
    point(4.2, 17, light); point(6.2, 22, dark);
    const vane = new T.Shape(); vane.moveTo(2, 0.8); vane.lineTo(-3, 5.2); vane.lineTo(9, 4.6); vane.lineTo(18, 0.8);
    for (const a of [0.5, 2.6, 4.7]) for (const [k, m] of [[1, teal], [1.28, dark]]) { const g = new T.ShapeGeometry(vane).translate(-7, 0, 0).scale(k, k, 1).translate(9, 0, 0).rotateY(-Math.PI / 2).rotateZ(a); shaft.add(new T.Mesh(k > 1 ? g.translate(0.25, 0.1, 0) : g, k > 1 ? ink2 : m)); }
  }

  /* something for the fist to close on behind the shield */
  const grip = () => {
    const g = new T.Group(), hide = toon(T, { color: 0xa8431a }), iron = toon(T, { color: 0x3a3d4a });
    g.add(inked(T, new T.CapsuleGeometry(1.7, 25, 4, 10), hide, 0.6));
    for (const y of [-14, 14]) { const s = inked(T, new T.CylinderGeometry(1.9, 2.9, 7, 10).rotateX(Math.PI / 2), iron, 0.6); s.position.set(0, y, 3); g.add(s); }
    return bake(T, g);
  };

  /* ---- state ---- */
  const hero = { p: V(), combo: 0, comboT: 0, queued: null, away: false };
  pup.at.x = small ? -48 : -80; pup.at.z = small ? 46 : 42; pup.at.yaw = pup.at.yawTo = Math.PI / 2;
  let arm = 'sword', parts = [], skin = [], stop = 0;
  const load = async (id) => (id === 'fist' ? Promise.all([loadWeapon(T, 'fistr'), loadWeapon(T, 'fistl')]) : [await loadWeapon(T, id)]);
  let wanted = 'sword';
  async function pick(id) {
    wanted = id;
    [...$('.rack').children].forEach((b) => { b.ariaChecked = b.dataset.arm === id; });
    const n = $('.name'); n.textContent = say(id); n.classList.remove('in'); void n.offsetWidth; n.classList.add('in');
    const w = await load(id);
    if (wanted !== id) return;
    arm = id; pup.setArm(id); hero.combo = 0; hero.queued = null; hero.away = false; pup.empty = false;
    for (const q of [blade, ...tips]) { q.hist.length = 0; q.win = 0; }

    held.clear(); heldL.clear(); held.add(w[0]); w[0].position.set(0, 0, 0); w[0].rotation.set(0, 0, 0); if (w[1]) heldL.add(w[1]); if (id === 'bow') held.add(shaft); if (id === 'shield' && !w[0].userData.bar) { w[0].userData.bar = grip(); w[0].add(w[0].userData.bar); }
    parts = w; skin = w.map((q) => (q.userData.skin ??= [12, 4].map((n) => samples(T, q.userData.mesh.geometry, n).map((s) => s.multiplyScalar(pup.move.size ?? 1)))));
    flash.v = 5;
  }
  const flash = spring(0, 160, 16);
  $('.rack').innerHTML = ARMS.map((a, i) => `<button type="button" role="radio" data-arm="${a.id}" aria-label="${say(a.id)}" style="--i:${i}"><span></span></button>`).join('');
  $('.rack').onclick = (e) => { const b = e.target.closest('button'); if (b) pick(b.dataset.arm); };
  onLang(() => { $('.name').textContent = say(wanted); for (const b of $('.rack').children) b.ariaLabel = say(b.dataset.arm); });

  const keys = {}, stick = V();
  const K = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
  const DO = { KeyJ: 'attack', KeyK: 'special', KeyL: 'cast', Space: 'dash' };
  let firing = false;
  const btn = (k) => $(`[data-do="${k}"]`);
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('.rack, .bar, .get, .foot') && e.code === 'Space') return;
    if (K[e.code]) { keys[e.code] = 1; e.preventDefault(); root.classList.add('moved'); }
    if (DO[e.code]) { e.preventDefault(); if (!e.repeat) { btn(DO[e.code]).classList.add('lit'); input(DO[e.code]); if (DO[e.code] === 'attack') firing = true; } }
    if (/^Digit[1-6]$/.test(e.code)) pick(ARMS[+e.code[5] - 1].id);
  });
  addEventListener('keyup', (e) => { delete keys[e.code]; if (DO[e.code]) { btn(DO[e.code]).classList.remove('lit'); if (DO[e.code] === 'attack') firing = false; } });
  addEventListener('blur', () => { for (const k in keys) delete keys[k]; firing = false; });
  root.querySelectorAll('.moves button').forEach((b) => hold(b, () => { input(b.dataset.do); if (b.dataset.do === 'attack') firing = true; }, () => { if (b.dataset.do === 'attack') firing = false; }));
  canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0) { input('attack'); firing = true; } });
  addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') firing = false; });
  const pad = $('.stick'), nub = pad.firstElementChild;
  const steer = (e) => { const r = pad.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2, l = Math.hypot(dx, dy), m = Math.min(l, 44), k = l ? m / l : 0; nub.style.transform = `translate(${dx * k}px, ${dy * k}px)`; stick.set((dx * k) / 44, 0, (dy * k) / 44); };
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); steer(e); });
  pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) steer(e); });
  const letGo = () => { stick.set(0, 0, 0); nub.style.transform = ''; };
  pad.addEventListener('pointerup', letGo); pad.addEventListener('pointercancel', letGo);

  const fwd = V();
  const face = () => fwd.set(Math.sin(pup.at.yawTo), 0, Math.cos(pup.at.yawTo));
  /* the post in front comes before one that is a little closer behind */
  const near = () => posts.map((p) => { const x = p.g.position.x - hero.p.x, z = p.g.position.z - hero.p.z, d = Math.hypot(x, z) || 1, c = (x * Math.sin(pup.at.yawTo) + z * Math.cos(pup.at.yawTo)) / d; return [p, d, d * (1.4 - 0.4 * c)]; }).sort((a, b) => a[2] - b[2])[0];
  function input(kind) {
    const A = pup.act;
    if (kind === 'dash') { if (!A || !A.a.streak) begin('dash'); return; }
    if (A && A.t < A.a.chain) { hero.queued = kind; return; }
    begin(kind);
  }
  function begin(kind) {
    hero.queued = null;
    if (hero.away && kind !== 'cast' && kind !== 'dash') return;
    const m = pup.move;
    if (kind === 'dash') {
      const w = wish();
      if (w.lengthSq() > 0.05) pup.at.yawTo = Math.atan2(w.x, w.z);
      pup.play(m.dash, 1);
      return;
    }
    let a;
    const [p, d] = near(), travel = (q) => Math.max(0, ...q.flat.map(([, o]) => o.adv ?? 0)), from = (q) => q.approach ?? m.approach;
    /* a post that only the opening lunge can reach gets the opening lunge */
    const first = m.attack[0], lunge = d > m.opener && d < from(first) + travel(first) * 1.25 + 24;
    if (kind === 'attack') { if (lunge) hero.combo = 0; a = m.attack[hero.combo % m.attack.length]; hero.combo++; hero.comboT = 1.2; } else if (kind === 'special') { a = m.special; hero.combo = 0; } else a = m.cast;
    if (d < 420) pup.at.yawTo = Math.atan2(p.g.position.x - hero.p.x, p.g.position.z - hero.p.z);
    const reach = travel(a), gap = d - from(a);
    pup.play(a, reach && d < 420 ? clamp(gap / reach, 0, 1.25) : 1, a.coil && d < 420 ? Math.max(-(a.room ?? 46), Math.min(0, gap)) : 0);
  }

  /* ---- where the weapon is, and where it has been ---- */
  const wm = new T.Matrix4(), wl = new T.Matrix4(), el = V(), hd = V(), gx = V(), gy = V(), gz = V(), a3 = V(), b3 = V(), c3 = V();
  let clock = 0, buzz = 0;
  function weapon() {
    if (arm === 'fist') {
      for (const [s, M] of [['R', wm], ['L', wl]]) {
        const h = man.J[`hand${s}`].matrixWorld;
        gx.setFromMatrixColumn(h, 0).multiplyScalar(s === 'L' ? 1 : -1); gz.setFromMatrixColumn(h, 1);
        gy.copy(gx).normalize(); gz.normalize(); gx.crossVectors(gy, gz);
        M.makeBasis(gx, gy, gz).setPosition(hd.setFromMatrixPosition(h));
      }
    } else wm.multiplyMatrices(man.body.matrixWorld, man.result.grip);
  }
  const flight = { m: new T.Matrix4(), on: false };
  const inside = (w, t) => !!w && t >= w[0] && t <= w[1];
  function record(dt) {
    clock += dt;
    const A = pup.act, t = A?.t ?? 0, m = pup.move;
    const step = (q, want, W, put) => {
      q.win = want ? Math.min(W, q.win + dt) : Math.max(0, q.win - dt * 1.7);
      if (q.win <= 0) { q.hist.length = 0; return; }
      if (!q.hist.length) q.u.seed.value = Math.random() * 40;
      const s = q.hist.length > 95 ? q.hist.pop() : { a: V(), b: V() };
      s.t = clock; put(s); q.hist.unshift(s);
    };
    step(blade, m.edge && inside(A?.a.trail, t), 0.125, (s) => { s.a.set(...m.edge[0]).applyMatrix4(wm); s.b.set(...m.edge[1]).applyMatrix4(wm); s.a.y = Math.max(2, s.a.y); s.b.y = Math.max(2, s.b.y); });
    const dashing = inside(A?.a.streak, t), thrust = inside(A?.a.thrust, t);
    tips.forEach((q, i) => {
      const own = m.tip?.at[i];
      step(q, dashing || (own && (thrust || flight.on)), flight.on ? 0.16 : dashing ? 0.15 : 0.1, (s) => {
        if (dashing || !own) { q.wide = [13, 19, 12][i]; s.a.set([-9, 3, 8][i], [40, 84, 118][i], -4).applyMatrix4(man.J.root.matrixWorld); s.a.y = [40, 80, 112][i]; } else { q.wide = m.tip.wide; s.a.set(...own).applyMatrix4(flight.on ? flight.m : A?.a.hand === 'L' ? wl : wm); }
      });
    });
  }
  const at = (h, t, k, out) => { let i = 0; while (i < h.length - 2 && h[i + 1].t > t) i++; const p = h[i], q = h[i + 1] ?? p, w = p.t === q.t ? 0 : clamp((p.t - t) / (p.t - q.t)); return out.lerpVectors(p[k], q[k], w); };
  function drawTrails() {
    const line = (q, k) => { let l = 0; const h = q.hist; for (let i = 1; i < h.length && h[i].t > clock - q.win; i++) l += h[i][k].distanceTo(h[i - 1][k]); return l; };
    const show = (q, len, min, full) => { q.mesh.visible = len > min; q.u.k.value = clamp((len - min) / full); q.mesh.geometry.attributes.position.needsUpdate = true; return q.mesh.visible; };
    if (show(blade, line(blade, 'b'), 14, 110)) for (let i = 0; i <= NT; i++) { const t = clock - (blade.win * i) / NT; at(blade.hist, t, 'a', a3).toArray(blade.arr, i * 6); at(blade.hist, t, 'b', b3).toArray(blade.arr, i * 6 + 3); }
    for (const q of tips) {
      if (!show(q, line(q, 'a'), 12, 60)) continue;
      for (let i = 0; i <= NT; i++) {
        const t = clock - (q.win * i) / NT;
        at(q.hist, t, 'a', a3); at(q.hist, t - 0.012, 'a', b3).sub(at(q.hist, Math.min(clock, t + 0.012), 'a', c3));
        c3.copy(camera.position).sub(a3).cross(b3);
        if (c3.lengthSq() > 1) gx.copy(c3.normalize());
        b3.copy(a3).addScaledVector(gx, q.wide).toArray(q.arr, i * 6); b3.copy(a3).addScaledVector(gx, -q.wide).toArray(q.arr, i * 6 + 3);
      }
    }
  }

  /* ---- contact: a blow counts where and when the weapon meets the straw ---- */
  const v = V(), gapAt = makeGap(T), toPost = new T.Matrix4(), q3 = V(), n3 = V(), spot = V(), push = V(), was = new T.Matrix4();
  let struck = null;
  /** distance from the points carried by M to a post; `spot` is the place on the straw */
  function room(p, pts, M) {
    const W = p.sway.matrixWorld;
    toPost.copy(W).invert().multiply(M);
    let d = Infinity;
    /* a few points while it is far off, all of them for the touch; last time's nearest first, so most of the others need no exact measure */
    const [xx, xy, xz, , yx, yy, yz, , zx, zy, zz, , ox, oy, oz] = toPost.elements;
    const look = (s) => {
      const x = xx * s.x + yx * s.y + zx * s.z + ox, y = xy * s.x + yy * s.y + zy * s.z + oy, z = xz * s.x + yz * s.y + zz * s.z + oz;
      if (Math.hypot(x, z) - 29 > d && Math.hypot(Math.max(0, Math.abs(x) - 56), y - POST.bar, z) - 10 > d) return;
      const e = gapAt(q3.set(x, y, z), n3);
      if (e < d) { d = e; spot.copy(n3); struck = s; }
    };
    pts[0].forEach(look);
    if (d > 18) return (d - 8) * p.g.scale.x;
    pts[1].forEach(look);
    spot.applyMatrix4(W);
    return d * p.g.scale.x;
  }
  /** the place on the straw nearest to a point */
  const facing = (p, x, y, z) => { gapAt(q3.set(x, y, z).applyMatrix4(toPost.copy(p.sway.matrixWorld).invert()), n3); return spot.copy(n3).applyMatrix4(p.sway.matrixWorld); };
  /** Looks for this blow's contact after a step of d seconds. Returns how long the next step may be. */
  function strike(d) {
    const A = pup.act, B = A?.a.blow;
    if (!B || !inside(A.a.trail ?? A.a.thrust, A.t)) return 1;
    const M = A.a.hand === 'L' ? wl : wm, pts = skin[A.a.hand === 'L' ? 1 : 0], far = A.far ??= new Map();
    let next = 1;
    for (const p of posts) {
      const old = far.get(p);
      if (old === true || p.g.position.distanceTo(hero.p) > 330) continue;
      const e = room(p, pts, M) + (pup.move.dig ?? 0);
      /* a thrust that starts inside the straw touches it already */
      if ((old > 0 || (old === undefined && A.a.thrust)) && e < 0.15) {
        far.set(p, true);
        push.copy(struck).applyMatrix4(M).sub(q3.copy(struck).applyMatrix4(was));
        damage(p, B.n, B.big, push, spot, B.big ? 0.09 : 0.05, B.star);
      } else { far.set(p, e); if (e > 0 && old > e) next = Math.min(next, Math.max(0.0002, (0.9 * d * e) / (old - e))); }
    }
    was.copy(M);
    return next;
  }
  const hits = query.has('debug') ? [] : null;
  /** dir: which way the post is pushed. spark: where on the straw. */
  function damage(p, n, big, dir, spark, hold = 0, size = big ? 50 : 34) {
    hits?.push([n, spark.x, spark.y, spark.z, gapAt(q3.copy(spark).applyMatrix4(toPost.copy(p.sway.matrixWorld).invert()), n3) * p.g.scale.x]);
    if (hold && !reduced.matches) stop = Math.max(stop, hold);
    p.held = true;
    const dx = dir.x, dz = dir.z, l = Math.hypot(dx, dz) || 1;
    const f = (big ? 4.6 : 2.8) * (reduced.matches ? 0.3 : 1);
    const c = Math.cos(-p.g.rotation.y), s = Math.sin(-p.g.rotation.y), lx = (dx * c + dz * s) / l, lz = (-dx * s + dz * c) / l;
    p.z.v -= lx * f; p.x.v += lz * f;
    const st = take(stars), a = Math.random() * 6;
    /* it stays on the straw while the post swings */
    const local = spark.clone().applyMatrix4(toPost.copy(p.sway.matrixWorld).invert());
    const show = (k) => { st.mesh.position.copy(local).applyMatrix4(p.sway.matrixWorld); st.mesh.quaternion.copy(camera.quaternion); st.mesh.rotateZ(a); st.mesh.scale.setScalar(size * (0.4 + 0.75 * Math.min(1, k * 4)) * (1 - Math.max(0, k - 0.6) * 1.7)); };
    play(st, size < 30 ? 0.19 : 0.24, show); show(0.05);
    v.set(p.g.position.x, 128, p.g.position.z).project(camera);
    const e = document.createElement('span');
    e.className = `dmg${big ? ' big' : ''}`; e.innerHTML = `<b>${n}</b>`;
    e.style.transform = `translate(${((v.x + 1) / 2) * canvas.clientWidth + (Math.random() - 0.5) * 34}px, ${((1 - v.y) / 2) * canvas.clientHeight}px)`;
    root.append(e); setTimeout(() => e.remove(), 760);
    if (big) shake.v += 60;
  }
  const shake = spring(0, 420, 14);
  const point = (o, out) => out.set(...o).applyMatrix4(wm);
  const FX = {
    burst({ at: o, r }) { const q = take(rings); point(o, q.mesh.position).y = 3; q.mesh.scale.setScalar(r); play(q, 0.42); if (!reduced.matches) shake.v += 50; },
    nova({ r, n, big, at: o }) { const q = take(rings); if (o) point(o, q.mesh.position).y = 3; else q.mesh.position.set(hero.p.x, 3, hero.p.z); q.mesh.scale.setScalar(r); const c = q.mesh.position, hit = new Set();
      /* a post is hit when the ring gets to it */
      play(q, 0.62, (k) => { const s = clamp(k / 0.4), front = r * (s * s * (3 - 2 * s) * 0.9 + 0.06); for (const p of posts) if (!hit.has(p) && Math.hypot(p.g.position.x - c.x, p.g.position.z - c.z) < Math.min(r + 20, front + 30)) { hit.add(p); damage(p, n, big, push.copy(p.g.position).sub(c), facing(p, c.x, 24, c.z), o ? 0.05 : 0); } }); },
    charge({ dur }) { const q = take(rings); q.mesh.position.set(hero.p.x, 3, hero.p.z); play(q, dur, (k) => q.mesh.scale.setScalar(78 * (1 - k * 0.6))); },
    /* a bolt leaves from the real nock or muzzle and flies level with the straw */
    bolt(from, { n, big, star }, spread = 0, size = 0.72) {
      const b = take(bolts); face();
      const [aim, far] = near(), to = aim.g.position, yaw = (far < 420 ? Math.atan2(to.x - from.x, to.z - from.z) : pup.at.yawTo) + spread, d = V(Math.sin(yaw), 0, Math.cos(yaw)), pos = from.clone(), hit = new Set();
      const fall = Math.max(-1.2, (78 - from.y) / clamp(Math.hypot(to.x - from.x, to.z - from.z) - 18, 24, 420));
      b.mesh.rotation.set(-Math.atan(fall), yaw, 0, 'YXZ'); b.mesh.scale.setScalar(size); b.mesh.position.copy(pos);
      const tail = b.mesh.children.slice(2), ray = V(d.x, fall, d.z).normalize(), tip = 35 * size; let gone = 0;
      for (const q of tail) q.scale.z = 0.01;
      play(b, 0.4, (_k, dt) => { gone += 1700 * dt; for (const q of tail) q.scale.z = Math.min(1, gone / (130 * size)); let go = 1700 * dt, met = null;
        /* walk the point forward until it is there or touches straw */
        for (const p of posts) { if (hit.has(p)) continue; let s = 0; while (s < go) { const e = gapAt(q3.copy(pos).addScaledVector(ray, tip + s).applyMatrix4(toPost.copy(p.sway.matrixWorld).invert()), n3) * p.g.scale.x; if (e < 0.2) { go = s; met = p; break; } s += e; } }
        pos.addScaledVector(ray, go); b.mesh.position.copy(pos);
        if (met) { hit.add(met); damage(met, n, big, d, spot.copy(pos).addScaledVector(ray, tip), 0, star); } });
    },
    arrow(o) { buzz = 1; FX.bolt(point([0, 0, 30], V()), o, 0, 1.15); },
    fan(o) { buzz = 1; const s = point([0, 0, 30], V()); for (let i = -4; i <= 4; i++) FX.bolt(s, o, i * 0.13); },
    shot(o) { pup.kick(0.028, 1.5, 1.35); const s = point([0, 50, 18], V()); FX.bolt(s, o, (Math.random() - 0.5) * 0.04); const st = take(stars); st.mesh.position.copy(s); play(st, 0.07, () => { st.mesh.quaternion.copy(camera.quaternion); st.mesh.scale.setScalar(24); }); },
    throw({ n }) {
      face(); const dir = fwd.clone(), a = V().setFromMatrixPosition(wm), far = clamp(near()[1] + 40, 150, 320), hit = new Set();
      const q0 = new T.Quaternion().setFromRotationMatrix(wm), q1 = new T.Quaternion(), q2 = new T.Quaternion(), e = new T.Euler(), one = V(1, 1, 1), pos = V(), home = V();
      hero.away = pup.empty = true;
      const w = parts[0]; let turn = 0;
      scene.add(w); w.matrixAutoUpdate = false; flight.on = true;
      const DUR = 0.72, OUT = 0.44;
      /* sampled as finely as a hand, so its trail stays on it */
      live({ t: 0, dur: DUR, fine: true, step(k, dt) {
        turn += dt * 24;
        const out = k < OUT ? 1 - (1 - k / OUT) ** 2 : 1 - ((k - OUT) / (1 - OUT)) ** 2;
        home.setFromMatrixPosition(wm);
        pos.copy(k < OUT ? a : home).addScaledVector(dir, far * out); pos.y = lerp(pos.y, 78, Math.sin(Math.PI * k));
        pos.x -= dir.z * Math.sin(k * Math.PI) * 44; pos.z += dir.x * Math.sin(k * Math.PI) * 44;
        q1.setFromEuler(e.set(Math.PI / 2 - 0.22, 0, 0)).multiply(q2.setFromAxisAngle(V(0, 0, 1), turn));
        if (k < 0.12) q1.slerp(q0, 1 - k / 0.12);
        if (k > 0.82) q1.slerp(q2.setFromRotationMatrix(wm), (k - 0.82) / 0.18);
        flight.m.compose(pos, q1, one); w.matrix.copy(flight.m); w.matrixWorldNeedsUpdate = true;
        for (const p of posts) { const id = `${posts.indexOf(p)}${k < OUT}`; if (!hit.has(id) && Math.hypot(p.g.position.x - pos.x, p.g.position.z - pos.z) < 120 && room(p, skin[0], flight.m) < 0.5) { hit.add(id); damage(p, n, false, push.copy(p.g.position).sub(pos), spot, 0.04); } }
      }, end() { flight.on = false; w.matrixAutoUpdate = true; w.position.set(0, 0, 0); w.rotation.set(0, 0, 0); if (arm === 'shield') { held.add(w); hero.away = pup.empty = false; } else w.removeFromParent(); } });
    },
    bomb({ n }) {
      pup.kick(0.06, 2.1, 1.2); face(); const a = point([0, 56, 18], V()), [p, d] = near(), to = d < 420 ? p.g.position.clone() : hero.p.clone().addScaledVector(fwd, 230);
      const st = take(stars); st.mesh.position.copy(a); play(st, 0.12, (k) => { st.mesh.quaternion.copy(camera.quaternion); st.mesh.scale.setScalar(44 * (1 - k * 0.5)); });
      bombM.visible = true; shake.v += 40;
      let burst = false, from = 0;
      const place = (k) => { bombM.position.lerpVectors(a, to, k); bombM.position.y = lerp(a.y, 14, k) + Math.sin(k * Math.PI) * 120; };
      const boom = () => {
        burst = true;
        const q = take(rings); q.mesh.position.set(to.x, 4, to.z); q.mesh.scale.setScalar(150); play(q, 0.6);
        const c = bombM.position.clone();
        for (const o of posts) if (o.g.position.distanceTo(to) < 165) damage(o, n, true, o === p ? fwd : push.copy(o.g.position).sub(to), facing(o, c.x, Math.max(40, c.y), c.z));
      };
      live({ t: 0, dur: 0.56, step(k) {
        for (let i = 1; i <= 8 && !burst; i++) { place(lerp(from, k, i / 8)); const c = bombM.position; if (posts.some((o) => gapAt(q3.copy(c).applyMatrix4(toPost.copy(o.sway.matrixWorld).invert()), n3) * o.g.scale.x < 13)) boom(); }
        from = k; if (burst) this.t = this.dur;
      }, end() { bombM.visible = false; if (!burst) boom(); } });
    },
    circle() {
      const [p, d] = near(), to = d < 420 ? p.g.position : hero.p.clone().addScaledVector(face(), 150);
      circle.visible = true; circle.position.set(to.x, 2.4, to.z); circle.scale.setScalar(125);
      let tick = 0;
      live({ t: 0, dur: 2.4, step(k, dt) { circleM.u.k.value = k; circle.rotation.y += dt * 0.7; tick += dt; if (tick > 0.48) { tick = 0; for (const o of posts) if (o.g.position.distanceTo(circle.position) < 130) { const r = Math.random() * 6.3, c = o.g.position; damage(o, 5, false, push.set(-Math.sin(r), 0, -Math.cos(r)), facing(o, c.x + Math.sin(r) * 60, 50 + Math.random() * 45, c.z + Math.cos(r) * 60)); } } }, end() { circle.visible = false; } });
    },
  };

  const w3 = V();
  function wish() { let x = stick.x, z = stick.z; for (const k in keys) if (K[k]) { x += K[k][0]; z += K[k][1]; } w3.set(x, 0, z); if (w3.lengthSq() > 1) w3.normalize(); return w3; }
  const wind = V(), camAt = V(0, 58, -10), camPos = V();
  let tall = false, dist = 900;
  const hq = new T.Quaternion(), hv = V();
  /* the ring head keeps turning towards the viewer */
  function lookHead(dt) {
    const o = man.J.head;
    o.getWorldQuaternion(hq).invert();
    hv.copy(camera.position).sub(o.getWorldPosition(v)).applyQuaternion(hq).normalize();
    /* an archer looks along the arrow */
    const aim = pup.act?.a.sight;
    man.head.rotation.y = damp(man.head.rotation.y, aim ? 0 : clamp(Math.atan2(hv.x, hv.z), -1.25, 1.25), aim ? 24 : 12, dt);
  }
  const speed = +(query.get('slow') ?? 1);
  function confine() {
    const { at } = pup, lim = R - 34, l = Math.hypot(at.x, at.z);
    if (l > lim) { at.x *= lim / l; at.z *= lim / l; }
    for (const p of posts) { const dx = at.x - p.g.position.x, dz = at.z - p.g.position.z, d = Math.hypot(dx, dz) || 1; if (d < 58) { at.x += (dx / d) * (58 - d); at.z += (dz / d) * (58 - d); } }
    hero.p.set(at.x, 0, at.z);
  }
  /* bow: the string follows the drawing hand and rings after the shot */
  function strung(dt) {
    const A = pup.act, on = pup.c.on > 0.6;
    buzz = on ? 0 : buzz * Math.exp(-9 * dt);
    const z = on ? -50 - Math.max(0, pup.c.dr) : -50 - Math.sin(clock * 95) * 5 * buzz;
    parts[0].userData.draw(z);
    shaft.position.set(0, 0, z); shaft.visible = A?.a.nocked ? A.t < A.a.nocked && pup.c.on > 0.9 : on;
  }

  const loop = runLoop(renderer, canvas, {
    cap: small ? 1.75 : 2,
    resize(w, h) { tall = w < h; camera.aspect = w / h; camera.fov = 30; dist = tall ? 1230 : Math.max(700, 1000 / camera.aspect); camera.updateProjectionMatrix(); },
    frame(raw, t) {
      const dt = raw * speed, m = wish(), still = m.lengthSq() < 0.02;
      hero.comboT -= dt; if (hero.comboT < 0 && !pup.act) hero.combo = 0;
      /* a hit holds the blow for an instant */
      const md = Math.max(0, dt - stop); stop = Math.max(0, stop - dt);
      const A0 = pup.act;
      if (A0) { if (A0.t >= A0.a.chain) { if (hero.queued || firing) begin(hero.queued ?? 'attack'); else if (!still) pup.stop(); } } else if (firing || hero.queued) begin(hero.queued ?? 'attack');
      const vel = V();
      if (!pup.act && !still) { vel.copy(m).multiplyScalar(255); pup.at.yawTo = Math.atan2(m.x, m.z); }
      const busy = pup.act && (pup.act.a.trail || pup.act.a.thrust || pup.act.a.streak), n = Math.min(12, busy || flight.on ? Math.max(small ? 4 : 7, Math.ceil(md / 0.004)) : Math.ceil(md / 0.017));
      for (let i = 0, left = md, next = 1; left > 1e-5 && i < 40 && !stop; i++) {
        const d = Math.min(left, md / n, next);
        left -= d;
        pup.update(d, vel); confine(); weapon();
        const A = pup.act;
        if (A) while (A.fired < A.a.fx.length && A.t >= A.a.fx[A.fired][0]) { const [, f, o] = A.a.fx[A.fired++]; FX[f](o); }
        for (let j = fxs.length - 1; j >= 0; j--) if (fxs[j].fine) { const f = fxs[j]; f.t += d; if (f.t >= f.dur) { fxs.splice(j, 1); f.end(); } else f.step(f.t / f.dur, d); }
        next = strike(d);
        record(d);
      }
      held.matrix.copy(wm).scale(v.setScalar(Math.max(0.1, 1 + flash.step(dt) * 0.6) * (pup.move.size ?? 1))); held.matrixWorldNeedsUpdate = true;
      if (arm === 'fist') { heldL.matrix.copy(wl).scale(v); heldL.matrixWorldNeedsUpdate = true; }
      if (arm === 'bow') strung(md);
      lookHead(dt); face();
      wind.copy(vel).multiplyScalar(-1.1).addScaledVector(fwd, -110); wind.x += 70 + Math.sin(t * 1.7) * 60; wind.y = 40;
      if (md > 0) man.cloth(Math.max(0.004, md), wind, t);
      for (let i = fxs.length - 1; i >= 0; i--) { const f = fxs[i]; if (f.fine) continue; f.t += dt; if (f.t >= f.dur) { fxs.splice(i, 1); f.end?.(); } else f.step(Math.max(0, f.t / f.dur), dt); }
      for (const p of posts) { if (p.held) { p.held = false; continue; } p.sway.rotation.x = clamp(p.x.step(dt), -0.7, 0.7); p.sway.rotation.z = clamp(p.z.step(dt), -0.7, 0.7); }
      if (!reduced.matches) clumps.forEach((r, i) => { r.position.y = Math.sin(t * 0.8 + i * 2.1) * 7; });

      camAt.x = damp(camAt.x, clamp(hero.p.x * 0.35 + (tall ? hero.p.x * 0.35 : 0), -140, 140), 4, dt);
      camAt.z = damp(camAt.z, hero.p.z * 0.3 - 10, 4, dt);
      const a = tall ? 0.5 : 0.43, j = reduced.matches ? 0 : shake.step(dt);
      camPos.set(camAt.x, camAt.y + Math.sin(a) * dist + j, camAt.z + Math.cos(a) * dist);
      camera.position.copy(camPos); camera.lookAt(camAt.x, camAt.y + (tall ? 34 : -8), camAt.z); camera.updateMatrixWorld();
      drawTrails();
      moon.position.set(camAt.x * 0.8, tall ? 190 : -20, -1250);
    },
  });
  await pick(ARMS.some((a) => a.id === query.get('arm')) ? query.get('arm') : 'sword');
  for (const p of [blade, ...tips, ...rings, ...bolts, ...stars]) p.mesh.visible = true;
  circle.visible = bombM.visible = true;
  loop.start(scene, camera);
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  for (const p of [blade, ...tips, ...rings, ...bolts, ...stars]) p.mesh.visible = false;
  circle.visible = bombM.visible = false;
  cov.done();
  if (query.has('debug')) globalThis.__arms = { hero, man, pup, input, begin, pick, camera, renderer, posts, T, loop, blade, tips, held, heldL, wm, wl, keys, hits, rings, stars, get stop() { return stop; } };
}
if (query.get('state') !== 'error') start().catch((e) => { if (query.has('debug')) console.error(e.stack); cov.fail(e); });