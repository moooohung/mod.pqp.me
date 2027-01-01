const query = new URLSearchParams(location.search);
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function script(src) {
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => { s.remove(); ok(); };
    s.onerror = () => no(new Error(src));
    document.head.append(s);
  });
}

let three;
export function loadThree() {
  if (query.has('fail')) return Promise.reject(new Error('fail'));
  three ??= import('./three.entry.js');
  return three;
}

const weapons = new Map();
/** Loads one weapon as an ink-outlined group, centred, face to +Z, long axis up. */
export function loadWeapon(T, id) {
  if (!weapons.has(id)) weapons.set(id, buildWeapon(T, id));
  return weapons.get(id);
}

async function buildWeapon(T, id) {
  await script(`/assets/models/${id}.js`);
  const bytes = Uint8Array.from(atob(globalThis.__M[id]), (c) => c.charCodeAt(0));
  delete globalThis.__M[id];
  const gltf = await new T.GLTFLoader().parseAsync(bytes.buffer, '');
  gltf.scene.updateMatrixWorld(true);
  let mesh;
  gltf.scene.traverse((o) => { if (o.isMesh) mesh = o; });
  const g = mesh.geometry;
  const pos = new Float32Array(g.attributes.position.count * 3);
  const v = new T.Vector3();
  for (let i = 0; i < pos.length / 3; i++) v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(mesh.matrixWorld).toArray(pos, i * 3);
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  const map = mesh.material.map;
  map.anisotropy = 8;
  const mat = new T.MeshBasicNodeMaterial({ map });
  const group = new T.Group();
  const cord = g.attributes._string;
  if (cord) { const keep = [], ix = g.index.array; for (let i = 0; i < ix.length; i += 3) if (cord.getX(ix[i]) < 0.5) keep.push(ix[i], ix[i + 1], ix[i + 2]); g.setIndex(keep); g.deleteAttribute('_string'); }
  const m = new T.Mesh(g, mat);
  m.castShadow = true;
  const o = outline(T, g, 1.15);
  group.add(m, o);
  group.userData = { box: g.boundingBox.clone(), mesh: m, outline: o };
  if (cord) string(T, group);
  return group;
}

/* The bow keeps its own limbs; the string is two lines from tip to nock, so it can be drawn. */
function string(T, group) {
  const { mesh, outline: o } = group.userData, tl = T.tsl, bend = tl.uniform(0), TIP = 81.8;
  const p = tl.positionLocal, q = tl.abs(p.y).div(TIP).clamp(0, 1.1), a = q.mul(q);
  const at = p.add(tl.vec3(0, tl.sign(p.y).mul(a).mul(bend).mul(-0.3), a.mul(bend).negate()));
  mesh.material.positionNode = at;
  o.material = new T.MeshBasicNodeMaterial({ color: 0x0b0a08, side: T.BackSide }); o.material.positionNode = at;
  const halves = [1, -1].map((k) => { const h = new T.Group(); for (const [r, color, side] of [[0.42, 0xe9f6ef, T.FrontSide], [1, 0x0b0a08, T.BackSide]]) h.add(new T.Mesh(new T.CylinderGeometry(r, r, 1, 6).translate(0, 0.5, 0), new T.MeshBasicNodeMaterial({ color, side }))); group.add(h); return [k, h]; });
  const up = new T.Vector3(0, 1, 0), d = new T.Vector3();
  group.userData.draw = (z) => {
    const b = Math.max(0, -50 - z) * 0.2;
    bend.value = b;
    for (const [k, h] of halves) { h.position.set(0, 0, z); d.set(0, k * (TIP - b * 0.3), -50 - b - z); h.scale.set(1, d.length(), 1); h.quaternion.setFromUnitVectors(up, d.normalize()); }
  };
  group.userData.draw(-50);
}

const inks = new Map();
const ink = (T, color) => { if (!inks.has(color)) inks.set(color, new T.MeshBasicNodeMaterial({ color, side: T.BackSide })); return inks.get(color); };
/** Inverted hull. Normals are averaged by position so hard edges stay closed. */
export function outline(T, geometry, width, color = 0x0b0a08) {
  const p = geometry.attributes.position;
  const n = geometry.attributes.normal ?? (geometry.computeVertexNormals(), geometry.attributes.normal);
  const sums = new Map();
  const key = (i) => `${p.getX(i).toFixed(2)},${p.getY(i).toFixed(2)},${p.getZ(i).toFixed(2)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    const s = sums.get(k) ?? [0, 0, 0];
    s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i);
    sums.set(k, s);
  }
  const arr = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const s = sums.get(key(i));
    const l = Math.hypot(...s) || 1;
    arr[i * 3] = p.getX(i) + (s[0] / l) * width;
    arr[i * 3 + 1] = p.getY(i) + (s[1] / l) * width;
    arr[i * 3 + 2] = p.getZ(i) + (s[2] / l) * width;
  }
  const hull = new T.BufferGeometry();
  hull.setAttribute('position', new T.BufferAttribute(arr, 3));
  if (geometry.index) hull.setIndex(geometry.index);
  const mesh = new T.Mesh(hull, ink(T, color));
  mesh.castShadow = false;
  return mesh;
}

export async function makeRenderer(T, canvas, { alpha = false, shadows = true, tone = T.NoToneMapping, exposure = 1 } = {}) {
  const r = new T.WebGPURenderer({ canvas, alpha, antialias: true, forceWebGL: query.has('gl') });
  await r.init();
  r.toneMapping = tone;
  r.toneMappingExposure = exposure;
  r.shadowMap.enabled = shadows;
  r.shadowMap.type = T.PCFShadowMap;
  return r;
}

export const phone = () => innerWidth < 720;

/** Frame loop that sleeps off-screen and lowers resolution when frames run late. */
export function runLoop(renderer, host, { resize, frame, cap }) {
  let visible = true, last = 0, raf = 0, slow = 0, count = 0, scale = 1, ms = 16, was = 0, stuck = false;
  const max = () => Math.min(devicePixelRatio || 1, cap ?? (phone() ? 2 : 2)) * scale;
  const fit = () => {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(max());
    renderer.setSize(w, h, false);
    resize(w, h);
  };
  const tick = (t) => {
    raf = requestAnimationFrame(tick);
    if (!api.view.length || api.paused) return;
    /* after a pause the frame's own time stamp can be older than `last` */
    const dt = clamp((t - last) / 1000, 0, 0.05);
    const raw = t - last;
    last = t;
    frame(dt, t / 1000);
    renderer.render(...api.view);
    if (raw < 200 && ++count > 20) {
      slow += raw > 24 ? 1 : -0.5;
      slow = Math.max(0, slow);
      ms += (raw - ms) * 0.06;
      if (slow > 40) {
        slow = 0; count = 0;
        /* when fewer pixels did not help, the limit is elsewhere: give them back */
        if (was && ms > was * 0.92) { scale = Math.min(1, scale / 0.8); stuck = true; fit(); } else if (!stuck && scale > 0.6) { was = ms; scale *= 0.8; fit(); }
      }
    }
  };
  const sync = () => {
    cancelAnimationFrame(raf);
    if (visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); }
  };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(host);
  document.addEventListener('visibilitychange', sync);
  new ResizeObserver(fit).observe(host);
  /* debug: advance by hand, one exact step at a time */
  let clock = 0;
  const api = { view: [], paused: false, step(dt) { clock += dt; frame(dt, clock); renderer.render(...api.view); }, start(scene, camera) { api.view = [scene, camera]; fit(); sync(); }, get scale() { return scale; } };
  return api;
}

let ramp;
export function toon(T, opts) {
  if (!ramp) {
    ramp = new T.DataTexture(new Uint8Array([120, 120, 205, 255]), 4, 1, T.RedFormat);
    ramp.minFilter = ramp.magFilter = T.NearestFilter;
    ramp.needsUpdate = true;
  }
  return new T.MeshToonNodeMaterial({ gradientMap: ramp, ...opts });
}

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const spring = (x = 0, k = 120, c = 14) => ({
  x, v: 0, to: x,
  step(dt) { this.v += ((this.to - this.x) * k - this.v * c) * dt; this.x += this.v * dt; return this.x; },
});
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
