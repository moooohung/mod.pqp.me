import { outline, rng, toon } from './gfx.js';

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

export function texture(T, c) {
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Points along a polyline whose corners are rounded with radius r. */
export function roundPath(pts, r, step = 0.25) {
  const out = [];
  const push = (x, y) => out.push([x, y]);
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[i - 1], b = pts[i + 1];
    if (!a || !b) { push(...p); continue; }
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const rr = Math.min(r, la / 2, lb / 2);
    const s = [p[0] + ((a[0] - p[0]) / la) * rr, p[1] + ((a[1] - p[1]) / la) * rr];
    const e = [p[0] + ((b[0] - p[0]) / lb) * rr, p[1] + ((b[1] - p[1]) / lb) * rr];
    for (let k = 0; k <= 14; k++) {
      const t = k / 14, u = 1 - t;
      push(u * u * s[0] + 2 * u * t * p[0] + t * t * e[0], u * u * s[1] + 2 * u * t * p[1] + t * t * e[1]);
    }
  }
  const dense = [out[0]];
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1], b = out[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(d / step));
    if (d < 1e-4) continue;
    for (let k = 1; k <= n; k++) dense.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return dense;
}

const normalAt = (p, i) => {
  const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
};

export function offsetPath(p, d) {
  return p.map((q, i) => { const n = normalAt(p, i); return [q[0] + n[0] * d, q[1] + n[1] * d]; });
}

/** Flat strip on the XZ plane (path y maps to -z). u runs along it in metres. */
export function ribbon(T, p, width, y = 0) {
  const pos = [], uv = [], idx = [];
  let len = 0;
  p.forEach((q, i) => {
    if (i) len += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]);
    const n = normalAt(p, i);
    pos.push(q[0] + (n[0] * width) / 2, y, -(q[1] + (n[1] * width) / 2), q[0] - (n[0] * width) / 2, y, -(q[1] - (n[1] * width) / 2));
    uv.push(len, 1, len, 0);
    if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}

/** Slab in the outline of a fat stroke with rounded corners at its ends. */
export function strokeSlab(T, p, width, height, end = 0.35) {
  const l = offsetPath(p, width / 2), r = offsetPath(p, -width / 2).reverse();
  const s = new T.Shape();
  const all = [...l, ...r], n = l.length;
  const toward = (a, b, d) => { const k = d / Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  const corner = (c, from, to) => { s.lineTo(...toward(c, from, end)); s.quadraticCurveTo(...c, ...toward(c, to, end)); };
  s.moveTo(...toward(all[0], l[Math.min(3, n - 1)], end));
  const skip = (q, c) => Math.hypot(q[0] - c[0], q[1] - c[1]) < end;
  for (let i = 1; i < n - 1; i++) if (!skip(l[i], l[0]) && !skip(l[i], l[n - 1])) s.lineTo(...l[i]);
  corner(l[n - 1], l[n - 5], r[0]);
  corner(r[0], l[n - 1], r[4]);
  for (let i = 1; i < n - 1; i++) if (!skip(r[i], r[0]) && !skip(r[i], r[n - 1])) s.lineTo(...r[i]);
  corner(r[n - 1], r[n - 5], l[0]);
  corner(l[0], r[n - 1], l[4]);
  const g = new T.ExtrudeGeometry(s, { depth: height - 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3, curveSegments: 8 });
  g.rotateX(-Math.PI / 2);
  return g;
}

/** A small boxy hatchback, 4 m long, facing +Z, wheels on y = 0. */
export function makeCar(T, { paint = 0xf6f0e1, unlit = false, lite = false } = {}) {
  const car = new T.Group();
  const M = (o) => (unlit ? new T.MeshLambertNodeMaterial(o) : new T.MeshStandardNodeMaterial({ roughness: 0.38, metalness: 0.05, ...o }));
  const body = M({ color: paint }), dark = M({ color: 0x1b1a1f, roughness: 0.7 }), glass = M({ color: 0x23262f, roughness: 0.12, metalness: 0.4 });
  const profile = (pts, width, bevel, mat, r = 0.12) => {
    const s = new T.Shape();
    const P = pts.map((p) => new T.Vector2(...p));
    P.forEach((p, i) => {
      const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], rr = pts[i][2] ?? r;
      const from = p.clone().lerp(a, Math.min(0.45, rr / p.distanceTo(a))), to = p.clone().lerp(b, Math.min(0.45, rr / p.distanceTo(b)));
      if (i) s.lineTo(from.x, from.y); else s.moveTo(from.x, from.y);
      s.quadraticCurveTo(p.x, p.y, to.x, to.y);
    });
    const g = new T.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: lite ? 1 : 4, curveSegments: lite ? 2 : 6 });
    g.translate(0, 0, -(width - bevel * 2) / 2);
    g.rotateY(-Math.PI / 2);
    const m = new T.Mesh(T.toCreasedNormals(g, 0.75), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    car.add(m);
    return m;
  };
  profile([[-1.98, 0.34], [1.98, 0.34], [2.02, 0.78, 0.2], [1.24, 0.98, 0.3], [-1.9, 1.02, 0.16]], 1.78, 0.1, body);
  profile([[-1.86, 0.98, 0.05], [1.2, 0.94, 0.05], [0.44, 1.5, 0.22], [-1.5, 1.52, 0.2]], 1.5, 0.12, body);
  profile([[-1.66, 1.03, 0.04], [0.98, 1.0, 0.04], [0.38, 1.4, 0.1], [-1.42, 1.41, 0.12]], 1.53, 0.005, glass);
  for (const x of [-0.45]) {
    const p = new T.Mesh(new T.BoxGeometry(1.56, 0.46, 0.09), body);
    p.position.set(0, 1.2, x);
    car.add(p);
  }
  const wind = new T.Mesh(new T.PlaneGeometry(1.24, 0.72), glass);
  wind.position.set(0, 1.325, 0.9); wind.rotation.x = -0.935;
  const back = new T.Mesh(new T.PlaneGeometry(1.22, 0.4), glass);
  back.position.set(0, 1.325, -1.79); back.rotation.set(-0.588, Math.PI, 0, 'YXZ');
  car.add(wind, back);
  const wheel = new T.CylinderGeometry(0.34, 0.34, 0.24, lite ? 10 : 20).rotateZ(Math.PI / 2);
  const hub = new T.CylinderGeometry(0.17, 0.17, 0.26, lite ? 6 : 10).rotateZ(Math.PI / 2);
  const hubMat = M({ color: 0xcfcabb });
  const wheels = [];
  for (const [x, z] of [[-0.8, 1.22], [0.8, 1.22], [-0.8, -1.36], [0.8, -1.36]]) {
    const w = new T.Group();
    const tyre = new T.Mesh(wheel, dark);
    tyre.castShadow = true;
    w.add(tyre, new T.Mesh(hub, hubMat));
    w.position.set(x, 0.34, z);
    car.add(w);
    wheels.push(w);
  }
  const lamp = (color, w, h, x, y, z) => {
    const m = new T.Mesh(lite ? new T.BoxGeometry(w, h, 0.06) : new T.RoundedBoxGeometry(w, h, 0.06, 2, 0.028), new T.MeshBasicNodeMaterial({ color }));
    m.position.set(x, y, z);
    car.add(m);
    return m;
  };
  const front = [lamp(0xfff3cf, 0.36, 0.13, -0.62, 0.74, 2.08), lamp(0xfff3cf, 0.36, 0.13, 0.62, 0.74, 2.08)];
  const tail = [lamp(0xff3b1f, 1.5, 0.08, 0, 0.86, -2.03)];
  const blink = [lamp(0xffa21f, 0.14, 0.1, -0.76, 0.7, -2.05), lamp(0xffa21f, 0.14, 0.1, 0.76, 0.7, -2.05)];
  const plate = lamp(0xf1ede0, 0.5, 0.13, 0, 0.56, -2.07);
  const box = (w, h, d, y, z) => { const m = new T.Mesh(lite ? new T.BoxGeometry(w, h, d) : new T.RoundedBoxGeometry(w, h, d, 2, 0.05), dark); m.position.set(0, y, z); car.add(m); };
  box(1.34, 0.2, 4.0, 0.32, 0);
  box(1.68, 0.3, 0.5, 0.27, -1.82);
  box(1.68, 0.24, 0.4, 0.3, 1.88);
  car.userData = { wheels, front, tail, blink, plate, body };
  return car;
}

function jarTexture(T) {
  const c = canvas(1024, 512), x = c.getContext('2d'), r = rng(11);
  x.fillStyle = '#5a2f1f'; x.fillRect(0, 0, 1024, 512);
  x.fillStyle = '#7c4427'; x.fillRect(0, 250, 1024, 262);
  const cut = (px, py, len, w, a, col) => {
    x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = col; x.beginPath();
    x.moveTo(0, 0); x.quadraticCurveTo(len * 0.4, w, len, 0); x.quadraticCurveTo(len * 0.4, -w, 0, 0); x.fill(); x.restore();
  };
  for (let i = 0; i < 260; i++) cut(r() * 1024, 20 + r() * 470, 30 + r() * 70, 2 + r() * 3, (r() - 0.5) * 0.12, r() > 0.45 ? '#2a1711' : '#a5623a');
  x.lineWidth = 9; x.strokeStyle = '#f0dcb4'; x.lineCap = 'round';
  for (const y of [236, 262]) {
    x.beginPath();
    for (let i = 0; i <= 1024; i += 8) x.lineTo(i, y + Math.sin((i / 1024) * Math.PI * 2 * 12) * 15);
    x.stroke();
  }
  x.lineWidth = 5;
  for (const y of [196, 306]) { x.beginPath(); x.moveTo(0, y); x.lineTo(1024, y); x.stroke(); }
  return texture(T, c);
}

const inked = (T, g, mat, w) => {
  const s = new T.Group();
  const m = new T.Mesh(g, mat);
  m.castShadow = true;
  s.add(m, outline(T, g, w));
  s.userData.mesh = m;
  return s;
};

/** Joins every mesh under `root` that shares a material, leaving the objects in `keep` movable. */
export function bake(T, root, keep = []) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), sets = new Map(), gone = [], stop = new Set(keep);
  const walk = (o) => {
    if (stop.has(o) && o !== root) return;
    if (o.isMesh && !o.isInstancedMesh) {
      const k = `${o.material.uuid}${o.castShadow}${o.renderOrder}`;
      if (!sets.has(k)) sets.set(k, { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, order: o.renderOrder, gs: [] });
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(inv.clone().multiply(o.matrixWorld));
      const n = g.attributes.position.count;
      for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
      if (!g.attributes.normal) g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3));
      if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2));
      g.morphAttributes = {};
      sets.get(k).gs.push(g);
      gone.push(o);
    }
    o.children.forEach(walk);
  };
  walk(root);
  for (const o of gone) o.removeFromParent();
  for (const s of sets.values()) {
    const m = new T.Mesh(T.mergeGeometries(s.gs), s.mat);
    m.castShadow = s.cast; m.receiveShadow = s.recv; m.renderOrder = s.order;
    root.add(m);
  }
  return root;
}

/** Hermit crab living in an onggi jar. Faces +Z, feet on y = 0, about 2.6 wide. */
export function makeJarCrab(T) {
  const crab = new T.Group(), parts = {};
  const shell = toon(T, { color: 0xb5443f }), pale = toon(T, { color: 0xe79a72 }), bone = toon(T, { color: 0xf6f0e1 });
  const inkM = new T.MeshBasicNodeMaterial({ color: 0x0b0a08 });

  const pts = [[0.02, 0], [0.5, 0.02], [0.72, 0.3], [0.96, 0.85], [0.98, 1.2], [0.78, 1.62], [0.6, 1.78], [0.64, 1.9], [0.56, 1.95], [0.5, 1.8], [0.4, 1.4]]
    .map((p) => new T.Vector2(...p));
  const jarG = new T.LatheGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(p.x, p.y, 0)), false, 'centripetal').getPoints(40).map((p) => new T.Vector2(Math.max(0.001, p.x), p.y)), 40);
  const jar = new T.Group();
  jar.add(inked(T, jarG, toon(T, { map: jarTexture(T), side: T.DoubleSide }), 0.035));
  const dark = new T.Mesh(new T.CircleGeometry(0.52, 24), inkM);
  dark.rotation.x = -Math.PI / 2; dark.position.y = 1.72;
  jar.add(dark);
  jar.position.set(0, 0.95, -1.05);
  jar.rotation.x = 0.98;
  crab.add(jar);
  parts.jar = jar;

  const body = inked(T, new T.SphereGeometry(0.5, 24, 16).scale(1.05, 0.72, 0.8), shell, 0.03);
  body.position.set(0, 0.86, 0.5);
  crab.add(body);

  parts.eyes = [-1, 1].map((s) => {
    const e = new T.Group();
    const stalk = inked(T, new T.CapsuleGeometry(0.07, 0.42, 4, 10), pale, 0.025);
    stalk.position.y = 0.24;
    const ball = inked(T, new T.SphereGeometry(0.2, 18, 14), bone, 0.028);
    ball.position.y = 0.6;
    const pupil = new T.Mesh(new T.SphereGeometry(0.1, 14, 10).scale(1, 1.25, 0.5), inkM);
    pupil.position.set(0, 0.6, 0.17);
    const lid = inked(T, new T.SphereGeometry(0.215, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.36), shell, 0.02);
    lid.position.y = 0.6; lid.rotation.x = 0.15; lid.rotation.z = s * 0.42;
    e.add(stalk, ball, pupil, lid);
    e.position.set(s * 0.24, 1.02, 0.62);
    e.rotation.set(0.12, 0, -s * 0.22);
    crab.add(e);
    return e;
  });

  const claw = (s, k) => {
    const g = new T.Group();
    const arm = inked(T, new T.CapsuleGeometry(0.14, 0.42, 4, 10), shell, 0.028);
    arm.rotation.z = s * 1.05; arm.position.set(s * 0.24, 0.1, 0);
    const hand = new T.Group();
    hand.position.set(s * 0.56, 0.28, 0.12);
    const palm = inked(T, new T.SphereGeometry(0.34, 20, 14).scale(0.95, 1.12, 0.66), shell, 0.03);
    const tip = (side, len, w) => {
      const sh = new T.Shape();
      sh.moveTo(0, 0);
      sh.quadraticCurveTo(side * w * 1.7, len * 0.42, side * w * 0.12, len);
      sh.quadraticCurveTo(side * w * 0.35, len * 0.5, -side * w * 0.55, len * 0.14);
      sh.closePath();
      const geo = new T.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 14 });
      geo.translate(0, 0, -0.07);
      return inked(T, geo, side === s ? shell : pale, 0.028);
    };
    const fixed = tip(s, 0.86, 0.4), move = tip(-s, 0.72, 0.32);
    fixed.position.set(s * 0.08, 0.2, 0); move.position.set(-s * 0.12, 0.22, 0);
    hand.add(palm, fixed, move);
    hand.scale.setScalar(k);
    g.add(arm, hand);
    g.position.set(s * 0.42, 0.72, 0.78);
    crab.add(g);
    g.userData = { move, s, hand };
    return g;
  };
  parts.claws = [claw(1, 1.12), claw(-1, 0.72)];

  parts.legs = [];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const c = new T.CatmullRomCurve3([[0, 0, 0], [0.38, 0.34, 0], [0.72, 0.2, 0], [0.98, -0.62, 0]].map((p) => new T.Vector3(p[0] * s, p[1], p[2])));
    const geo = new T.TubeGeometry(c, 14, 0.1, 8);
    const p = geo.attributes.position, w = new T.Vector3();
    for (let q = 0; q < p.count; q++) {
      const ring = Math.floor(q / 9), t = ring / 14, m = c.getPoint(t), k = t > 0.55 ? 1 - ((t - 0.55) / 0.45) * 0.9 : 1;
      w.fromBufferAttribute(p, q).sub(m).multiplyScalar(k).add(m).toArray(p.array, q * 3);
    }
    geo.computeVertexNormals();
    const leg = inked(T, geo, shell, 0.026);
    leg.position.set(s * 0.34, 0.66, 0.42 - i * 0.24);
    leg.rotation.y = s * (-0.45 + i * 0.5);
    crab.add(leg);
    parts.legs.push(leg);
  }
  crab.userData = parts;
  parts.claws.forEach((c) => { bake(T, c.userData.move); bake(T, c, [c.userData.move]); });
  parts.eyes.forEach((e) => { e.children[3].name = 'lid'; e.children[2].name = 'pupil'; });
  bake(T, crab, [...parts.eyes, ...parts.claws]);
  return crab;
}

/** Chestnut burr with one eye. Rests on y = 0, about 1.7 wide. */
export function makeBurr(T) {
  const g = new T.Group(), r = rng(5);
  const husk = toon(T, { color: 0x7d8a3a }), nut = toon(T, { color: 0x6b2f22 }), bone = toon(T, { color: 0xf6f0e1 });
  const ink = new T.MeshBasicNodeMaterial({ color: 0x0b0a08 });
  const core = new T.Group();
  core.position.y = 0.86;
  core.add(inked(T, new T.SphereGeometry(0.6, 28, 20), husk, 0.03));
  const N = 210, spike = new T.ConeGeometry(0.052, 0.4, 5).translate(0, 0.2, 0);
  const a = new T.InstancedMesh(spike, husk, N), b = new T.InstancedMesh(new T.ConeGeometry(0.086, 0.48, 5).translate(0, 0.19, 0), new T.MeshBasicNodeMaterial({ color: 0x0b0a08, side: T.BackSide }), N);
  const o = new T.Object3D(), up = new T.Vector3(0, 1, 0), d = new T.Vector3();
  let k = 0;
  for (let i = 0; i < 270 && k < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / 270, th = i * 2.39996, q = Math.sqrt(1 - y * y);
    d.set(Math.cos(th) * q, y, Math.sin(th) * q);
    if (d.z > 0.6 && Math.abs(d.y - 0.02) < 0.62) continue;
    o.position.copy(d).multiplyScalar(0.56);
    d.x += (r() - 0.5) * 0.3; d.y += (r() - 0.5) * 0.3; d.normalize();
    o.quaternion.setFromUnitVectors(up, d);
    o.scale.setScalar(0.8 + r() * 0.5);
    o.updateMatrix();
    a.setMatrixAt(k, o.matrix); b.setMatrixAt(k, o.matrix); k++;
  }
  a.count = b.count = k;
  a.castShadow = true;
  core.add(a, b);
  const face = inked(T, new T.SphereGeometry(0.5, 28, 20).scale(1, 0.92, 0.6), nut, 0.03);
  face.position.z = 0.4;
  const eye = inked(T, new T.SphereGeometry(0.235, 22, 16).scale(1, 1, 0.5), bone, 0.024);
  eye.position.set(0, 0.08, 0.68);
  const pupil = new T.Mesh(new T.SphereGeometry(0.1, 14, 10).scale(0.8, 1.3, 0.4), ink);
  pupil.position.set(0, 0.07, 0.79);
  const lid = inked(T, new T.SphereGeometry(0.255, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.34).scale(1, 1, 0.6), nut, 0.02);
  lid.position.set(0, 0.09, 0.69); lid.rotation.z = 0.2;
  core.add(face, eye, pupil, lid);
  const teeth = new T.Shape();
  teeth.moveTo(-0.24, 0); for (let i = 0; i <= 6; i++) teeth.lineTo(-0.24 + i * 0.08, i % 2 ? -0.11 : 0.01);
  teeth.closePath();
  const mouth = new T.Mesh(new T.ShapeGeometry(teeth), new T.MeshBasicNodeMaterial({ color: 0xf6f0e1 }));
  mouth.position.set(0, -0.24, 0.72); mouth.rotation.x = 0.35;
  core.add(mouth);
  g.add(core);
  for (const s of [-1, 1]) {
    const foot = inked(T, new T.SphereGeometry(0.2, 16, 10).scale(1, 0.55, 1.35), nut, 0.026);
    foot.position.set(s * 0.3, 0.1, 0.16);
    g.add(foot);
  }
  bake(T, g, [core]); bake(T, core, [pupil]);
  g.userData = { core, pupil };
  return g;
}

export { inked };
