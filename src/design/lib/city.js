import { rng } from './gfx.js';
import { ribbon, texture } from './things.js';

/* Same metres as the skeleton's ROUTE_POINTS: x east, y north. World is (x, up, -y). */
export const ROUTE = [[0, 0], [0, 780], [520, 780], [520, 1400], [1180, 1400]];
export const ROADS = [
  { axis: 'y', at: 0, from: -160, to: 1040, w: 14.4, name: '모드로' },
  { axis: 'x', at: 780, from: -330, to: 860, w: 14.4, name: '나비로' },
  { axis: 'y', at: 520, from: 520, to: 1660, w: 14.4, name: '야호대로' },
  { axis: 'x', at: 1400, from: 190, to: 1420, w: 14.4, name: '피큐피로' },
  { axis: 'x', at: 260, from: -330, to: 330, w: 10.6 },
  { axis: 'x', at: 520, from: -330, to: 330, w: 10.6 },
  { axis: 'y', at: 260, from: 560, to: 1000, w: 10.6 },
  { axis: 'x', at: 1090, from: 190, to: 860, w: 10.6 },
  { axis: 'y', at: 850, from: 1180, to: 1620, w: 10.6 },
  { axis: 'y', at: 1180, from: 1180, to: 1620, w: 10.6 },
];
const inRoad = (r, a, b, pad) => {
  const [u, v] = r.axis === 'y' ? [a, b] : [b, a];
  return Math.abs(u - r.at) < r.w / 2 + pad && v > r.from - pad && v < r.to + pad;
};
export const onRoad = (x, y, pad = 0) => ROADS.some((r) => inRoad(r, x, y, pad));

export function buildCity(T, scene, { small }) {
  const { vec2, vec3, float, positionLocal, positionWorld, normalLocal, cameraPosition, attribute, hash, floor, fract, mix, smoothstep, step, abs, max, dot, normalize, pow, exp, fwidth, clamp, select, uniform, uv, time, color, length, instancedBufferAttribute, texture: tex, sin, mx_noise_float } = T.tsl;
  void vec2; void length; void sin;
  const r = rng(77);
  const C = (h) => color(h);
  const SUN = new T.Vector3(0.6, 0.075, -0.8).normalize();
  const sunN = vec3(SUN.x, SUN.y, SUN.z);

  const sky = (d) => {
    const flat = normalize(vec3(d.x, 0, d.z).add(vec3(1e-4, 0, 0)));
    const a = dot(flat, normalize(vec3(SUN.x, 0, SUN.z))).mul(0.5).add(0.5);
    const horizon = mix(C(0x5d4186), C(0xff9c5e), pow(a, 3.2));
    const mid = mix(C(0x3b2d6b), C(0xb4567f), pow(a, 2.2));
    const h = max(d.y, 0);
    const c = mix(mix(horizon, mid, smoothstep(0, 0.2, h)), C(0x1d1b45), smoothstep(0.1, 0.68, h));
    return c.add(C(0xffb36b).mul(pow(max(dot(d, sunN), 0), 24).mul(0.5)));
  };
  const viewDir = normalize(positionWorld.sub(cameraPosition));
  const far = positionWorld.sub(cameraPosition).length();
  const FOG = small ? 380 : 470;
  const haze = (c, k = 1) => mix(c, sky(vec3(viewDir.x, max(viewDir.y, 0).mul(0.6), viewDir.z)), smoothstep(60, FOG, far).pow(1.25).mul(k));
  const basic = (node, o = {}) => { const m = new T.MeshBasicNodeMaterial(o); m.colorNode = node; return m; };

  /* sky */
  const dome = new T.Mesh(new T.SphereGeometry(1500, 32, 20), basic((() => {
    const d = normalize(positionLocal);
    const n = mx_noise_float(vec3(d.x.mul(3).div(d.y.add(0.12)), d.z.mul(3).div(d.y.add(0.12)), float(2)).mul(vec3(0.35, 1.1, 1)));
    const cloud = smoothstep(0.12, 0.62, n).mul(smoothstep(0.02, 0.14, d.y)).mul(smoothstep(0.75, 0.3, d.y));
    return mix(sky(d), sky(d).mul(1.15).add(C(0xff8f6a).mul(0.16)), cloud);
  })(), { side: T.BackSide, depthWrite: false }));
  dome.renderOrder = -10;
  scene.add(dome);

  /* hills and a mast */
  const hills = new T.Group();
  for (const [rad, hgt, dark, seed] of [[1150, 120, 0.72, 3], [900, 70, 0.52, 9]]) {
    const q = rng(seed), pos = [], idx = [], N = 260, ph = [q() * 6, q() * 6, q() * 6];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const h = hgt * (0.55 + 0.25 * Math.sin(a * 5 + ph[0]) + 0.2 * Math.sin(a * 11 + ph[1]) + 0.12 * Math.sin(a * 23 + ph[2]));
      pos.push(Math.cos(a) * rad, -30, Math.sin(a) * rad, Math.cos(a) * rad, Math.max(10, h), Math.sin(a) * rad);
      if (i < N) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    hills.add(new T.Mesh(g, basic(mix(sky(vec3(viewDir.x, 0, viewDir.z)), C(0x2a2250), dark), { side: T.DoubleSide, depthWrite: true })));
  }
  scene.add(hills);

  /* ground */
  const ground = new T.Mesh(new T.PlaneGeometry(3400, 3400), basic(haze(mix(C(0x2c2547), C(0x3a3158), hash(floor(positionWorld.x.div(1.5)).add(floor(positionWorld.z.div(1.5)).mul(91))).mul(smoothstep(50, 12, far))))));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);

  const asphalt = (() => {
    const fres = pow(float(1).sub(max(viewDir.y.negate(), 0)), 9);
    const speck = hash(floor(positionWorld.x.mul(7)).add(floor(positionWorld.z.mul(7)).mul(311))).sub(0.5).mul(0.035).mul(smoothstep(26, 4, far));
    return haze(mix(C(0x37304e).add(speck), sky(vec3(viewDir.x, abs(viewDir.y), viewDir.z)), fres.mul(0.62)));
  })();
  const roadMat = basic(asphalt);
  ROADS.forEach((road, i) => {
    const L = road.to - road.from, m = new T.Mesh(new T.PlaneGeometry(1, 1), roadMat);
    m.rotation.x = -Math.PI / 2;
    const mid = (road.from + road.to) / 2;
    if (road.axis === 'y') { m.scale.set(road.w, L, 1); m.position.set(road.at, 0.002 * i, -mid); } else { m.scale.set(L, road.w, 1); m.position.set(mid, 0.002 * i, -road.at); }
    scene.add(m);
  });

  /* flat paint: one instanced quad per mark */
  const marks = [];
  const mark = (x, y, w, l, c) => marks.push([x, y, w, l, c]);
  const cross = (road, v) => ROADS.some((o) => o !== road && o.axis !== road.axis && Math.abs(v - o.at) < o.w / 2 + 5.5 && road.at > o.from - 8 && road.at < o.to + 8);
  const put = (road, u, v, w, l, c) => (road.axis === 'y' ? mark(road.at + u, v, w, l, c) : mark(v, road.at + u, l, w, c));
  for (const road of ROADS) {
    const wide = road.w > 12;
    for (let v = road.from; v < road.to; v += 4) {
      if (cross(road, v + 2)) continue;
      put(road, -0.16, v + 2, 0.12, 4.02, 1); put(road, 0.16, v + 2, 0.12, 4.02, 1);
      for (const s of [-1, 1]) put(road, s * (road.w / 2 - 0.45), v + 2, 0.13, 4.02, 0);
      if (wide && v % 12 === 0) for (const s of [-1, 1]) put(road, s * 3.5, v + 3, 0.15, 5, 0);
    }
    for (const o of ROADS) {
      if (o.axis === road.axis || road.at < o.from || road.at > o.to || o.at < road.from || o.at > road.to) continue;
      for (const s of [-1, 1]) {
        for (let u = -road.w / 2 + 0.7; u < road.w / 2 - 0.4; u += 0.95) put(road, u + 0.1, o.at + s * (o.w / 2 + 3.2), 0.5, 3.4, 0);
        put(road, -s * road.w * 0.25, o.at + s * (o.w / 2 + 6.6), road.w / 2 - 0.9, 0.4, 0);
      }
    }
  }
  const o3 = new T.Object3D();
  const instanced = (g, m, list, set) => {
    const im = new T.InstancedMesh(g, m, list.length);
    list.forEach((it, i) => { o3.position.set(0, 0, 0); o3.rotation.set(0, 0, 0); o3.scale.set(1, 1, 1); set(o3, it, i); o3.updateMatrix(); im.setMatrixAt(i, o3.matrix); });
    im.frustumCulled = false;
    scene.add(im);
    return im;
  };
  for (const [k, hex] of [[0, 0xd9d2e6], [1, 0xe6a63a]]) {
    instanced(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), basic(haze(C(hex).mul(0.82))), marks.filter((m) => m[4] === k), (o, m) => { o.position.set(m[0], 0.035, -m[1]); o.scale.set(m[2], 1, m[3]); });
  }
  /* kerbs */
  const kerbs = [];
  for (const road of ROADS) for (const s of [-1, 1]) {
    let a = road.from;
    const cuts = ROADS.filter((o) => o.axis !== road.axis && road.at > o.from && road.at < o.to).map((o) => [o.at - o.w / 2, o.at + o.w / 2]).sort((p, q) => p[0] - q[0]);
    for (const [c0, c1] of [...cuts, [road.to, road.to]]) { if (c0 > a) kerbs.push([road, s, a, c0]); a = Math.max(a, c1); }
  }
  instanced(new T.BoxGeometry(1, 0.16, 1), basic(haze(C(0x8d80a8).mul(max(normalLocal.y, 0.45)))), kerbs, (o, [road, s, a, b]) => {
    const u = road.at + s * (road.w / 2 + 0.14), m = (a + b) / 2;
    if (road.axis === 'y') { o.position.set(u, 0.06, -m); o.scale.set(0.28, 1, b - a); } else { o.position.set(m, 0.06, -u); o.scale.set(b - a, 1, 0.28); }
  });

  /* buildings along every road */
  const blocks = [];
  const clash = (x, y, w, d) => blocks.some((b) => Math.abs(b.x - x) < (b.w + w) / 2 - 0.2 && Math.abs(b.y - y) < (b.d + d) / 2 - 0.2)
    || ROADS.some((q) => { const [u, v, hu, hv] = q.axis === 'y' ? [x, y, w / 2, d / 2] : [y, x, d / 2, w / 2]; return Math.abs(u - q.at) < q.w / 2 + hu + 3.4 && v + hv > q.from && v - hv < q.to; });
  const rows = small ? 2 : 3;
  for (const road of ROADS) for (const s of [-1, 1]) {
    for (let row = 0; row < rows; row++) {
      let v = road.from + r() * 6;
      while (v < road.to) {
        const front = 11 + r() * 15, depth = 14 + r() * 8;
        const u = road.at + s * (road.w / 2 + 4.6 + depth / 2 + row * 27 + (row ? 0 : r() * 1.2));
        const big = road.w > 12 ? 1 : 0.7;
        const h = (row === 0 ? 9 + r() ** 2 * 30 : 20 + r() ** 1.6 * 62) * big;
        const [x, y, w, d] = road.axis === 'y' ? [u, v + front / 2, depth, front] : [v + front / 2, u, front, depth];
        if (r() > 0.05 && !clash(x, y, w, d)) blocks.push({ x, y, w, d, h: Math.round(h / 3.3) * 3.3 + 1.2, seed: r(), road, s, row });
        v += front + (r() > 0.8 ? 3 + r() * 5 : 0.5);
      }
    }
  }
  const box = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const dims = new Float32Array(blocks.length * 3), seeds = new Float32Array(blocks.length);
  blocks.forEach((b, i) => { dims.set([b.w, b.h, b.d], i * 3); seeds[i] = b.seed; });
  box.setAttribute('dims', new T.InstancedBufferAttribute(dims, 3));
  box.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 1));
  const facade = (() => {
    const D = attribute('dims', 'vec3'), S = attribute('seed', 'float').toVarying();
    const p = T.tsl.positionGeometry.mul(D).toVarying(), n = T.tsl.normalGeometry.toVarying();
    const sideX = abs(n.x).greaterThan(0.5);
    const span = select(sideX, D.z, D.x).toVarying();
    const u = select(sideX, p.z, p.x).add(span.mul(0.5)), v = p.y;
    const cw = mix(float(2.5), float(3.7), hash(S.mul(917)));
    const nx = max(floor(span.sub(1.2).div(cw)), 1);
    const uu = u.sub(0.6).div(span.sub(1.2)).mul(nx), vv = v.sub(1.2).div(3.3);
    const inside = step(0, uu).mul(step(uu, nx));
    const face = n.x.mul(3).add(n.z.mul(7)).add(20);
    const cell = floor(uu).add(floor(vv).mul(61)).add(face.mul(997)).add(floor(S.mul(9999)));
    const fx = fract(uu), fy = fract(vv);
    const strip = step(0.68, S);
    const mx = mix(0.2, 0.04, strip), my = mix(0.26, 0.34, strip);
    const win = step(mx, fx).mul(step(fx, float(1).sub(mx))).mul(step(my, fy)).mul(step(fy, 0.84)).mul(inside);
    const k = clamp(max(fwidth(uu), fwidth(vv)).mul(1.5).sub(0.35), 0, 1);
    const rnd = hash(cell), rnd2 = hash(cell.add(4321));
    const lit = step(0.6, rnd);
    const wall = max(float(1).sub(abs(n.y)), 0);
    const sunny = max(dot(vec3(n.x, 0, n.z), vec3(SUN.x, 0, SUN.z)), 0);
    const tint = mix(mix(C(0x4a3d74), C(0x6d5488), hash(S.mul(311))), mix(C(0x7d5a78), C(0x3b3a6b), hash(S.mul(77))), step(0.5, hash(S.mul(53))));
    const bands = float(1).sub(step(fy, 0.1).mul(0.16));
    const skin = tint.mul(sunny.mul(0.9).add(0.46)).mul(mix(vec3(1), vec3(1.45, 0.98, 0.8), sunny)).mul(bands).add(C(0xffb060).mul(exp(v.div(-5)).mul(0.13)));
    const warm = mix(C(0xffb14f), C(0xffe3a8), rnd2);
    const glowC = mix(warm, C(0xbcd8ff), step(0.86, rnd2));
    const curtain = float(0.72).add(step(fx, 0.5).mul(0.2)).mul(step(my, fy).mul(fy.mul(0.5).add(0.6)));
    const glass = mix(skin.mul(0.42), sky(vec3(n.x, 0.12, n.z)).mul(0.5), 0.45);
    const upper = mix(mix(skin, mix(glass, glowC.mul(curtain), lit), win), mix(skin, glowC, 0.2), k);
    const shopU = u.div(5.6), shop = hash(floor(shopU).add(floor(S.mul(777))).add(face.mul(13)));
    const pane = step(0.06, fract(shopU)).mul(step(fract(shopU), 0.94)).mul(step(0.35, v)).mul(step(v, 3.0));
    const shopC = mix(mix(C(0xffca7a), C(0xfff0cf), shop), C(0x8fe0d8), step(0.88, shop)).mul(step(0.24, shop).mul(0.82).add(0.1)).mul(mix(1.05, 0.55, fract(shopU.mul(3))));
    const su = fract(shopU).mul(5.6), item = hash(floor(su.mul(3.4)).add(floor(v.mul(2.6)).mul(17)).add(floor(shopU).mul(131)).add(S.mul(999)));
    const shelf = step(0.16, fract(v.mul(2.6))).mul(step(item, 0.62)).mul(step(1.05, v)).mul(step(v, 2.6)).mul(step(1.7, su)).mul(step(su, 5.0));
    const door = step(0.45, su).mul(step(su, 1.45));
    const inner = shopC.mul(float(1).sub(shelf.mul(item.mul(0.55).add(0.25)))).mul(mix(1, 0.42, step(v, 0.95).mul(float(1).sub(door))));
    const frame = max(max(step(abs(su.sub(1.55)), 0.06), step(abs(su.sub(0.4)), 0.05)), step(abs(v.sub(2.62)), 0.05));
    const near = smoothstep(150, 60, far);
    const ground0 = mix(skin.mul(0.55), mix(shopC.mul(0.72), mix(inner, C(0x2b2030), frame), near), pane);
    const body = mix(ground0, upper, smoothstep(3.55, 3.6, v));
    return haze(mix(C(0x2a2348), body, wall));
  })();
  const im = new T.InstancedMesh(box, basic(facade), blocks.length);
  blocks.forEach((b, i) => { o3.position.set(b.x, 0, -b.y); o3.rotation.set(0, 0, 0); o3.scale.set(b.w, b.h, b.d); o3.updateMatrix(); im.setMatrixAt(i, o3.matrix); });
  im.frustumCulled = false;
  scene.add(im);
  /* roof boxes and water tanks */
  const tops = blocks.filter((b) => b.seed > 0.3);
  instanced(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), basic(haze(C(0x453a6c).mul(max(dot(normalLocal, vec3(SUN.x, 0.4, SUN.z)), 0).mul(0.9).add(0.55)))), tops, (o, b) => { o.position.set(b.x + (b.seed - 0.5) * b.w * 0.4, b.h, -b.y); o.scale.set(3 + b.seed * 3, 2.4 + b.seed * 1.6, 3.6); });

  /* shop signs */
  const names = [['나비약국', '#1c7a4b'], ['피큐분식', '#c8371f'], ['달빛세탁', '#25459c'], ['모드카페', '#3d2a1e'], ['야호책방', '#d9a11f'], ['바다꽃집', '#b0457f'], ['새벽국수', '#e8e1d0'], ['구름안경', '#1c6d80']];
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const x = c.getContext('2d');
  names.forEach(([t, bg], i) => {
    const cx = (i % 2) * 512, cy = Math.floor(i / 2) * 128, light = bg === '#e8e1d0' || bg === '#d9a11f';
    x.fillStyle = bg; x.fillRect(cx, cy, 512, 128);
    x.fillStyle = light ? '#221a12' : '#fff6e2'; x.font = '700 92px "Mod Sans KR"'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(t, cx + 256, cy + 68);
  });
  const signs = [];
  for (const b of blocks) {
    if (b.row) continue;
    const L = b.road.axis === 'y' ? b.d : b.w;
    const n = L > 19 ? 2 : 1;
    for (let i = 0; i < n; i++) if (r() > 0.18) signs.push({ b, off: n === 1 ? (r() - 0.5) * 3 : (i - 0.5) * L * 0.5, id: Math.floor(r() * 8), w: 5.2 + r() * 2 });
  }
  const sg = new T.PlaneGeometry(1, 1), offs = new Float32Array(signs.length * 2);
  signs.forEach((s, i) => offs.set([(s.id % 2) * 0.5, 0.75 - Math.floor(s.id / 2) * 0.25], i * 2));
  sg.setAttribute('cellAt', new T.InstancedBufferAttribute(offs, 2));
  const smap = texture(T, c);
  instanced(sg, basic(haze(tex(smap, uv().mul(T.tsl.vec2(0.5, 0.25)).add(attribute('cellAt', 'vec2'))).rgb.mul(1.12))), signs, (o, { b, off, w }) => {
    const road = b.road, h = w * 0.25;
    if (road.axis === 'y') { o.position.set(b.x - (b.s * b.w) / 2 - b.s * 0.12, 3.95, -(b.y + off)); o.rotation.y = -b.s * Math.PI / 2; } else { o.position.set(b.x + off, 3.95, -(b.y - (b.s * b.d) / 2 - b.s * 0.12)); o.rotation.y = b.s > 0 ? 0 : Math.PI; }
    o.scale.set(w, h, 1);
  });

  /* street lamps, trees */
  const lamps = [], trees = [];
  for (const road of ROADS) for (let v = road.from + 14; v < road.to; v += 30) for (const s of [-1, 1]) {
    const a = road.at + s * (road.w / 2 + 0.9), vv = v + (s > 0 ? 15 : 0);
    const [px, py] = road.axis === 'y' ? [a, vv] : [vv, a];
    if (!onRoad(px, py, 0.4)) lamps.push({ x: px, y: py, road, s });
    for (const dv of [9, 20]) { const [tx, ty] = road.axis === 'y' ? [road.at + s * (road.w / 2 + 2.7), vv + dv] : [vv + dv, road.at + s * (road.w / 2 + 2.7)]; if (!onRoad(tx, ty, 1.6) && r() > (small ? 0.55 : 0.3)) trees.push([tx, ty, 0.66 + r() * 0.36, r()]); }
  }
  const metal = basic(haze(C(0x3a3158)));
  instanced(new T.CylinderGeometry(0.07, 0.11, 7.4, 6).translate(0, 3.7, 0), metal, lamps, (o, l) => o.position.set(l.x, 0, -l.y));
  const armOf = (l) => (l.road.axis === 'y' ? [-l.s, 0] : [0, l.s]);
  instanced(new T.BoxGeometry(2.2, 0.09, 0.09).translate(1.1, 7.35, 0), metal, lamps, (o, l) => { o.position.set(l.x, 0, -l.y); const [ax, az] = armOf(l); o.rotation.y = Math.atan2(-az, ax); });
  instanced(new T.BoxGeometry(0.9, 0.1, 0.3).translate(2.1, 7.28, 0), basic(C(0xffe2ac)), lamps, (o, l) => { o.position.set(l.x, 0, -l.y); const [ax, az] = armOf(l); o.rotation.y = Math.atan2(-az, ax); });
  const pool = basic(C(0xffb765).mul(pow(max(float(1).sub(uv().sub(0.5).length().mul(2)), 0), 2).mul(0.34)).mul(smoothstep(FOG * 0.8, 40, far)), { transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  instanced(new T.PlaneGeometry(17, 17).rotateX(-Math.PI / 2), pool, lamps, (o, l) => { const [ax, az] = armOf(l); o.position.set(l.x + ax * 2.4, 0.05, -l.y + az * 2.4); });

  const glow = (pts, hex, size, k) => {
    const m = new T.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    m.positionNode = instancedBufferAttribute(new T.InstancedBufferAttribute(new Float32Array(pts.flat()), 3));
    const d = uv().sub(0.5).length().mul(2);
    m.colorNode = C(hex).mul(pow(max(float(1).sub(d), 0), 3).mul(k)).mul(smoothstep(FOG * 1.1, 30, positionWorld.sub(cameraPosition).length()));
    m.scaleNode = float(size);
    const s = new T.Sprite(m);
    s.count = pts.length;
    s.frustumCulled = false;
    scene.add(s);
    return s;
  };
  glow(lamps.map((l) => { const [ax, az] = armOf(l); return [l.x + ax * 2.1, 7.2, -l.y + az * 2.1]; }), 0xffb765, 4.4, 0.85);

  const crown = T.mergeGeometries([[0, 0.1, 0, 0.86], [0.62, -0.3, 0.28, 0.5], [-0.58, -0.28, -0.3, 0.54], [0.08, 0.78, -0.08, 0.52], [-0.36, 0.1, 0.62, 0.5], [0.4, 0.3, -0.58, 0.5], [0.6, 0.42, 0.3, 0.42], [-0.62, 0.42, 0.02, 0.44], [0.12, -0.42, 0.66, 0.44], [-0.1, -0.36, -0.68, 0.46]]
    .map(([x, y, z, k]) => T.mergeVertices(new T.IcosahedronGeometry(k, 1).deleteAttribute('uv').deleteAttribute('normal')).translate(x, y * 1.15, z)).map((g) => (g.computeVertexNormals(), g)));
  const leaf = (() => {
    const q = positionWorld.mul(3.1), n = hash(floor(q.x).add(floor(q.y).mul(57)).add(floor(q.z).mul(911)));
    const l = dot(normalLocal, normalize(vec3(SUN.x, 0.55, SUN.z))).add(n.sub(0.5).mul(0.55).mul(smoothstep(90, 20, far)));
    return mix(mix(C(0x1c2b42), C(0x3c5148), step(-0.05, l)), C(0xc08a4c), step(0.52, l)).add(C(0xffb765).mul(max(normalLocal.y.negate(), 0).mul(0.14)));
  })();
  const crowns = instanced(crown, basic(haze(leaf)), trees, (o, t) => { o.position.set(t[0], 3.9 * t[2], -t[1]); o.scale.setScalar(1.5 * t[2]); o.rotation.y = t[3] * 6; });
  instanced(new T.CylinderGeometry(0.1, 0.15, 2.6, 5).translate(0, 1.3, 0), basic(haze(C(0x2c2238))), trees, (o, t) => o.position.set(t[0], 0, -t[1]));

  /* traffic lights and overhead boards at the turns */
  const greens = [];
  const ROMAN = { 모드로: 'Modeu-ro', 나비로: 'Nabi-ro', 야호대로: 'Yaho-daero', 피큐피로: 'Pikyupi-ro' };
  const board = (px, py, dir, turn, next, ahead) => {
    const b = document.createElement('canvas');
    b.width = 1024; b.height = 512;
    const k = b.getContext('2d');
    k.fillStyle = '#1746a2'; k.fillRect(0, 0, 1024, 512);
    k.strokeStyle = '#fff'; k.lineWidth = 10; k.beginPath(); k.roundRect(16, 16, 992, 480, 26); k.stroke();
    k.lineWidth = 34; k.lineCap = 'butt';
    /* the arrow keeps to the near edge, so both road names have the whole board */
    const f = turn === 'right' ? 1 : -1, ox = f > 0 ? 176 : 848;
    k.beginPath(); k.moveTo(ox, 446); k.lineTo(ox, 150); k.moveTo(ox, 330); k.lineTo(ox + f * 150, 330); k.stroke();
    k.fillStyle = '#fff';
    k.beginPath(); k.moveTo(ox - 50, 162); k.lineTo(ox, 78); k.lineTo(ox + 50, 162); k.fill();
    k.beginPath(); k.moveTo(ox + f * 140, 280); k.lineTo(ox + f * 224, 330); k.lineTo(ox + f * 140, 380); k.fill();
    k.textBaseline = 'middle'; k.textAlign = f > 0 ? 'left' : 'right';
    const name = (r, x, y) => {
      const room = (f > 0 ? 984 - x : x - 40);
      for (const [text, size, dy] of [[r, 116, -22], [ROMAN[r], 50, 58]]) { k.font = `700 ${size}px "Mod Sans KR"`; const w = k.measureText(text).width; if (w > room) k.font = `700 ${Math.floor((size * room) / w)}px "Mod Sans KR"`; k.fillText(text, x, y + dy); }
    };
    name(ahead, ox + f * 92, 128); name(next, ox + f * 262, 336);
    const g = new T.Group();
    const face = new T.Mesh(new T.PlaneGeometry(6.4, 3.2), basic(haze(tex(texture(T, b), uv()).rgb.mul(0.94), 0.85)));
    face.position.set(5.6, 6.9, 0);
    const back = new T.Mesh(new T.BoxGeometry(6.5, 3.3, 0.1), metal); back.position.set(5.6, 6.9, -0.08);
    const pole = new T.Mesh(new T.CylinderGeometry(0.16, 0.2, 8.4, 8), metal); pole.position.set(10.4, 4.2, -0.2);
    const bar = new T.Mesh(new T.BoxGeometry(8.4, 0.18, 0.18), metal); bar.position.set(6.3, 7.9, -0.22);
    g.add(back, face, pole, bar);
    g.position.set(px, 0, -py);
    g.rotation.y = -dir;
    scene.add(g);
  };
  board(0, 640, 0, 'right', '나비로', '모드로');
  board(395, 780, Math.PI / 2, 'left', '야호대로', '나비로');
  board(520, 1270, 0, 'right', '피큐피로', '야호대로');
  for (const [jx, jy, dir] of [[0, 260, 0], [0, 520, 0], [0, 780, 0], [260, 780, Math.PI / 2], [520, 780, Math.PI / 2], [520, 1090, 0], [520, 1400, 0], [850, 1400, Math.PI / 2]]) {
    const g = new T.Group();
    const pole = new T.Mesh(new T.CylinderGeometry(0.12, 0.16, 6.6, 8), metal); pole.position.set(8.6, 3.3, 0);
    const bar = new T.Mesh(new T.BoxGeometry(6.4, 0.13, 0.13), metal); bar.position.set(5.4, 6.3, 0);
    const box3 = new T.Mesh(new T.BoxGeometry(2.3, 0.72, 0.4), basic(haze(C(0x17132b)))); box3.position.set(3.4, 6.1, 0.05);
    g.add(pole, bar, box3);
    for (const [i, h] of [[0, 0x51201c], [1, 0x50401c], [2, 0x3dffa8]]) { const l = new T.Mesh(new T.CircleGeometry(0.25, 16), basic(C(h))); l.position.set(2.65 + i * 0.75, 6.1, 0.27); g.add(l); }
    const w = 11.5;
    g.position.set(jx + Math.sin(dir) * w, 0, -(jy + Math.cos(dir) * w)); g.rotation.y = -dir;
    scene.add(g);
    g.updateMatrixWorld();
    greens.push(new T.Vector3(4.15, 6.1, 0.4).applyMatrix4(g.matrixWorld).toArray());
  }
  glow(greens, 0x3dffa8, 2.6, 0.7);

  /* destination */
  const goal = new T.Group();
  const pin = new T.Mesh(new T.LatheGeometry([[0.001, 0], [0.5, 1.3], [1.5, 2.9], [1.75, 3.9], [1.4, 5], [0.8, 5.5], [0.001, 5.65]].map((p) => new T.Vector2(...p)), 28), basic(C(0xff5a1f).mul(max(normalLocal.y, 0).mul(0.35).add(0.75))));
  const hole = new T.Mesh(new T.SphereGeometry(0.75, 20, 14), basic(C(0xfff8f2))); hole.position.set(-1.35, 3.95, 0);
  goal.add(pin, hole);
  goal.position.set(1180, 1.2, -1394.9);
  scene.add(goal);

  /* route on the road */
  const headS = uniform(0);
  const routeMat = (path) => {
    const s = uv().x, w = abs(uv().y.sub(0.5)).mul(2);
    const chev = step(0.5, fract(s.add(w.mul(1.1)).sub(time.mul(4)).div(5)));
    const c0 = mix(C(0xff5a1f), C(0xffa05e), chev.mul(0.55));
    const m = basic(haze(c0, 0.75), { transparent: true, depthWrite: false });
    m.opacityNode = smoothstep(headS.add(2.5), headS.add(9), s).mul(0.94);
    const mesh = new T.Mesh(ribbon(T, path, 1.5, 0.06), m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    scene.add(mesh);
  };

  const treeM = crowns.instanceMatrix.array.slice(), RANGE = small ? 190 : 330;
  crowns.instanceMatrix.setUsage(T.DynamicDrawUsage);
  let lastCull = -1;
  const cull = (px, py, hx, hy, t) => {
    if (t - lastCull < 0.25) return;
    lastCull = t;
    let n = 0;
    trees.forEach((q, i) => {
      const dx = q[0] - px, dy = q[1] - py;
      if (dx * dx + dy * dy > RANGE * RANGE || dx * hx + dy * hy < -22) return;
      crowns.instanceMatrix.array.set(treeM.subarray(i * 16, i * 16 + 16), n++ * 16);
    });
    crowns.count = n;
    crowns.instanceMatrix.needsUpdate = true;
  };

  return { cull, sky, haze, basic, dome, hills, goal, headS, routeMat, glow, SUN };
}

/** One merged, vertex-coloured car for traffic. */
export function bakeCar(T, car) {
  const gs = [], c = new T.Color();
  car.updateMatrixWorld(true);
  car.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(o.matrixWorld);
    c.copy(o.material.color);
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new T.BufferAttribute(a, 3));
    gs.push(g);
  });
  return T.mergeGeometries(gs);
}
