import './lib/frame.js';
import { clamp, damp, loadThree, loadWeapon, makeRenderer, phone, reduced, runLoop, spring } from './lib/gfx.js';
import { BONE, CARDS, INK, cardArt } from './lib/lino.js';
import { bake, makeCar, makeJarCrab, offsetPath, ribbon, strokeSlab, texture } from './lib/things.js';
import { onLang, t as say } from './lib/i18n.js';
import { ARMS, holdUpright } from './lib/arms.js';

const word = document.querySelector('.word');
const query = new URLSearchParams(location.search);
const canvas = word.querySelector('canvas');
const moons = word.querySelector('.moons');
const sign = word.querySelector('.sign');

/* Table units. Screen height of a table depth d is d * sin(PITCH). */
const PITCH = 1.08, FOV = 14;
const WIDE = { W: 19.9, mo: [-4.85, 0], deu: [5.0, 0] };
const TALL = { W: 9.2, mo: [0, -7.07], deu: [0.25, 5.78] };

const PLAY = [['guard', 0.12], ['strike', 0.46], ['ember', 0.27], ['volley', 0.15]];

function cardFace(T, id, img) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 880;
  const x = c.getContext('2d'), k = CARDS[id];
  x.fillStyle = BONE; x.fillRect(0, 0, 512, 880);
  x.fillStyle = INK; x.fillRect(24, 24, 464, 832);
  x.drawImage(img, 52, 0, 416, 720, 40, 40, 432, 640);
  x.fillStyle = BONE; x.fillRect(40, 668, 432, 172);
  x.fillStyle = INK; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 92px "Mod Sans KR"'; const w = Math.min(400, x.measureText(k.name).width);
  /* the crab sits over the near end of the first card's name */
  /* the poster stands in for both languages, so it carries no names */
  if (!query.has('poster')) x.fillText(k.name, id === 'guard' ? Math.min(326, 458 - w / 2) : 256, 760, 400);
  return texture(T, c);
}

const image = (svg) => new Promise((ok, no) => {
  const i = new Image();
  i.onload = () => ok(i); i.onerror = no;
  i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
});

function roundRect(T, w, h, r) {
  const s = new T.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

async function start() {
  const T = await loadThree();
  await Promise.all([document.fonts.load('700 20px "Mod Sans KR"', '타격'), document.fonts.ready]);
  const renderer = await makeRenderer(T, canvas, { alpha: true });
  renderer.setClearColor(0, 0);
  const scene = new T.Scene();
  const tall = phone();
  const L = tall ? TALL : WIDE;
  const aspect = tall ? 0.405 : 1.72;
  const camera = new T.PerspectiveCamera(FOV, 1, 1, 200);
  const dist = L.W / aspect / 2 / Math.tan((FOV * Math.PI) / 360);
  camera.position.set(0, Math.sin(PITCH) * dist, Math.cos(PITCH) * dist);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();

  const sun = new T.DirectionalLight(0xfff1dc, 2.7);
  sun.position.set(-7, 15, 5);
  sun.castShadow = true;
  const S = tall ? 13.5 : 12;
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 40 });
  sun.shadow.mapSize.setScalar(tall ? 1536 : 2048);
  sun.shadow.radius = 2.2;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, new T.HemisphereLight(0xfffaf0, 0xb8a58c, 1.25));
  const table = new T.Mesh(new T.PlaneGeometry(80, 80), new T.ShadowNodeMaterial({ color: 0x3a2412, opacity: 0.3, transparent: true }));
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(table);

  const mo = new T.Group(), deu = new T.Group();
  mo.position.set(L.mo[0], 0, L.mo[1]);
  deu.position.set(L.deu[0], 0, L.deu[1]);
  scene.add(mo, deu);

  /* ㅁ : four cards around a jar crab */
  const CW = 2.4, CH = 4.2, off = (CH - CW) / 2 + CW / 2 + 0.05;
  const SQ = -2.55;
  const face = new T.ShapeGeometry(roundRect(T, CW, CH, 0.2), 6);
  const uv = face.attributes.uv, fp = face.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, fp.getX(i) / CW + 0.5, fp.getY(i) / CH + 0.5);
  const slab = new T.ExtrudeGeometry(roundRect(T, CW - 0.04, CH - 0.04, 0.2), { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
  const cardMats = new T.MeshLambertNodeMaterial({ color: 0xe9e0c8 });
  const cards = [];
  const place = [[-(CW / 2) - 0.02, -off + 0.02], [off - 0.02, -(CW / 2) - 0.02], [CW / 2 + 0.02, off - 0.02], [-off + 0.02, CW / 2 + 0.02]];
  const imgs = await Promise.all(PLAY.map(([id]) => image(cardArt(id))));
  PLAY.forEach(([id, p], i) => {
    const g = new T.Group();
    const f = new T.Mesh(face, new T.MeshLambertNodeMaterial({ map: cardFace(T, id, imgs[i]) }));
    f.position.z = 0.085; f.receiveShadow = true;
    const b = new T.Mesh(slab, cardMats);
    b.castShadow = true;
    g.add(b, f);
    const holder = new T.Group();
    holder.rotation.x = -Math.PI / 2;
    const spin = [Math.PI / 2, 0, Math.PI / 2, 0][i];
    g.rotation.z = spin;
    holder.add(g);
    holder.position.set(place[i][0], 0.05 + i * 0.012, SQ + place[i][1]);
    mo.add(holder);
    const card = { holder, g, id, p, base: holder.position.clone(), lift: spring(0, 180, 16), slam: 0, spin };
    f.userData.card = b.userData.card = card;
    cards.push(card);
    card.face = f;
  });
  onLang(() => cards.forEach((c, i) => { c.face.material.map.dispose(); c.face.material.map = cardFace(T, c.id, imgs[i]); c.face.material.needsUpdate = true; }));
  const crab = makeJarCrab(T);
  crab.scale.setScalar(0.74);
  crab.position.set(0, 0.05, SQ + 0.42);
  crab.rotation.x = -0.5;
  mo.add(crab);
  crab.userData.eyes.forEach((e) => { e.children[3].rotation.x = -0.75; e.children[2].position.set(0, 0.68, 0.16); });
  const crabHit = spring(0, 260, 11);

  /* probability chips stand upright whatever way a card lies */
  PLAY.forEach(([, p], i) => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 144;
    const x = c.getContext('2d');
    x.fillStyle = '#d4481a'; x.fillRect(0, 0, 256, 144);
    x.fillStyle = '#fff8f2'; x.font = '700 108px "Mod Sans KR"'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(`${Math.round(p * 100)}%`, 128, 78);
    const k = 0.95 + p * 1.5;
    const m = new T.Mesh(new T.PlaneGeometry(1.0 * k, 0.5625 * k), new T.MeshBasicNodeMaterial({ map: texture(T, c) }));
    const h = cards[i].holder;
    const corner = [[-CH / 2 + 0.62, CW / 2 - 0.36], [CW / 2 - 0.66, CH / 2 - 0.5], [0.34, -CW / 2 + 0.4], [-CW / 2 + 0.6, -CH / 2 + 1.42]][i];
    m.position.set(corner[0], corner[1], 0.12);
    h.add(m);
  });

  /* ㅗ : a moon-inlaid ledge and a weapon standing over it */
  const BAR = tall ? 5.85 : 4.75, VOICE = tall ? 5.32 : 4.75;
  const ledge = new T.Mesh(new T.RoundedBoxGeometry(8.1, 0.5, 1.5, 4, 0.14), new T.MeshStandardNodeMaterial({ color: 0x1d2a28, roughness: 0.75 }));
  ledge.position.set(0, 0.25, BAR);
  ledge.castShadow = ledge.receiveShadow = true;
  mo.add(ledge);
  const discs = ARMS.map((a, i) => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#0b1513'; x.beginPath(); x.arc(64, 64, 62, 0, 7); x.fill();
    x.fillStyle = '#cfeee2'; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.fill();
    x.fillStyle = '#0b1513'; x.beginPath(); x.arc(64 + [-24, -48, -74, 0, 74, 24][i], 64, 50, 0, 7); if (i !== 3) x.fill();
    const m = new T.Mesh(new T.CircleGeometry(0.46, 40), new T.MeshBasicNodeMaterial({ map: texture(T, c), transparent: true }));
    m.rotation.x = -Math.PI / 2;
    m.position.set((i - 2.5) * 1.27, 0.505, BAR);
    mo.add(m);
    const b = document.createElement('button');
    b.type = 'button'; b.role = 'radio'; b.dataset.ta = a.id; b.ariaLabel = say(a.id);
    b.onclick = () => pick(i);
    moons.append(b);
    return m;
  });
  const ring = new T.Mesh(new T.RingGeometry(0.5, 0.6, 48), new T.MeshBasicNodeMaterial({ color: 0xff5a1f }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.51, BAR);
  mo.add(ring);

  const stand = new T.Group();
  stand.quaternion.copy(camera.quaternion);
  stand.position.set(0, 1.72, BAR - 1.12);
  mo.add(stand);
  const yaw = new T.Group();
  stand.add(yaw);
  let armIndex = -1, current = null, swap = 1;
  const turn = spring(0, 60, 9), tilt = spring(0, 60, 9);
  async function pick(i) {
    if (i === armIndex) return;
    armIndex = i;
    [...moons.children].forEach((b, k) => { b.ariaChecked = k === i; });
    const g = await holdUpright(T, loadWeapon, ARMS[i].id, 4.3);
    if (armIndex !== i) return;
    if (current) yaw.remove(current);
    /* on a phone the long shadow would lie across the name beside it */
    if (tall) g.traverse((o) => { o.castShadow = false; });
    current = g; yaw.add(g);
    swap = reduced.matches ? 1 : 0; spin.v = reduced.matches ? 0 : 14;
  }
  const spin = { a: 0, v: 0, held: false };

  /* ㄷ : a road with a car going round it */
  const RW = 1.95, top = 4.5, low = -0.35, x0 = -3.25, x1 = 3.4;
  /* true quarter circles, so a lane keeps its distance to the kerb all the way round */
  const BEND = 1.5, lane = 0.33;
  const uShape = (end) => {
    const o = [], flat = (a, b) => { const n = Math.round(Math.abs(b[0] - a[0] + b[1] - a[1]) / 0.12); for (let i = 0; i < n; i++) o.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); };
    const arc = (cx, cy, a) => { for (let i = 0; i < 20; i++) { const q = a + (i / 20) * (Math.PI / 2); o.push([cx + Math.cos(q) * BEND, cy + Math.sin(q) * BEND]); } };
    flat([end, top], [x0 + BEND, top]); arc(x0 + BEND, top - BEND, Math.PI / 2); flat([x0, top - BEND], [x0, low + BEND]); arc(x0 + BEND, low + BEND, Math.PI); flat([x0 + BEND, low], [end, low]); o.push([end, low]);
    return o;
  };
  const centre = uShape(x1);
  const kerb = new T.Mesh(strokeSlab(T, centre, RW, 0.32, 0.3), new T.MeshStandardNodeMaterial({ color: 0x2b2350, roughness: 0.8 }));
  const inner = uShape(x1 - 0.1);
  const road = new T.Mesh(ribbon(T, inner, RW - 0.3, 0.335), new T.MeshStandardNodeMaterial({ color: 0x17132b, roughness: 0.9 }));
  kerb.castShadow = kerb.receiveShadow = road.receiveShadow = true;
  deu.add(kerb, road);
  const dash = new T.MeshBasicNodeMaterial({ color: 0xf6f0e1 });
  const dashes = new T.Group();
  for (let i = 3; i < inner.length - 4; i += 5) dashes.add(new T.Mesh(ribbon(T, inner.slice(i, i + 3), 0.055, 0.342), dash));
  deu.add(bake(T, dashes));
  const go = offsetPath(inner, -lane), back = offsetPath(inner, lane).reverse();
  const cap = (a, b) => { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, s = Math.atan2(a[1] - my, a[0] - mx), o = []; for (let k = 1; k < 10; k++) { const t = s + (k / 10) * Math.PI; o.push([mx + Math.cos(t) * lane, my + Math.sin(t) * lane]); } return o; };
  const trim = (p, n) => p.slice(n, p.length - n);
  const A = trim(go, 9), B = trim(back, 9);
  const loop = [...A, ...cap(A[A.length - 1], B[0]), ...B, ...cap(B[B.length - 1], A[0])];
  const cum = [0];
  for (let i = 1; i <= loop.length; i++) { const p = loop[i % loop.length], q = loop[i - 1]; cum.push(cum[i - 1] + Math.hypot(p[0] - q[0], p[1] - q[1])); }
  const total = cum[loop.length];
  const at = (s) => {
    s = ((s % total) + total) % total;
    let lo = 0, hi = loop.length;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const t = (s - cum[lo]) / (cum[lo + 1] - cum[lo]), p = loop[lo], q = loop[(lo + 1) % loop.length];
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  };
  const routeMat = new T.MeshBasicNodeMaterial({ color: 0xff5a1f });
  const route = new T.Mesh(ribbon(T, [...loop, ...loop], 0.17, 0.345), routeMat);
  route.frustumCulled = false;
  deu.add(route);
  const indexAt = (s) => { let i = 0; while (i < loop.length && cum[i] < s) i++; return i; };
  const car = makeCar(T, { paint: 0xf6f0e1 });
  bake(T, car, [...car.userData.wheels, ...car.userData.blink]);
  car.scale.setScalar(0.3);
  deu.add(car);

  /* corner points on the loop, where the voice speaks */
  const corners = [];
  for (let i = 0; i < loop.length; i++) {
    const h = (k) => { const a = loop[(i + k) % loop.length], b = loop[(i + k + 1) % loop.length]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
    const d = Math.atan2(Math.sin(h(8) - h(0)), Math.cos(h(8) - h(0)));
    if (Math.abs(d) > 0.55 && (!corners.length || cum[i] - corners.at(-1).s > 2.2) && Math.hypot(loop[i][0] - x0, 0) < 2.6) corners.push({ s: cum[i] + 0.55, right: d < 0 });
  }

  /* ㅡ : the voice */
  const N = 15, bars = [], barM = new T.MeshLambertNodeMaterial({ color: 0xe04c1a });
  const barG = new T.RoundedBoxGeometry(0.44, 0.42, 1, 4, 0.16);
  for (let i = 0; i < N; i++) {
    const m = new T.Mesh(barG, barM);
    m.position.set((i - (N - 1) / 2) * 0.515 + (tall ? -0.25 : 0.05), 0.21, VOICE);
    m.castShadow = true;
    deu.add(m);
    bars.push(m);
  }

  /* pointer */
  const ray = new T.Raycaster(), ndc = new T.Vector2(9, 9), ptr = { x: 0, y: 0, in: false };
  let hover = null, down = null;
  const aim = (e) => {
    const b = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    ptr.x = ndc.x; ptr.y = ndc.y; ptr.in = true;
    ray.setFromCamera(ndc, camera);
  };
  const what = () => {
    const armHit = current && ray.intersectObject(stand, true)[0];
    const c = ray.intersectObjects(cards.map((k) => k.g), true)[0]?.object.userData.card;
    const onRoad = ray.intersectObjects([kerb, car], true)[0];
    if (armHit) return { arm: true };
    if (c) return { card: c };
    return onRoad ? { road: true } : null;
  };
  canvas.addEventListener('pointermove', (e) => {
    aim(e);
    if (down?.arm) { const dx = e.clientX - down.x; down.x = e.clientX; spin.a += dx * 0.012; spin.v = dx * 0.012 * 60; return; }
    if (e.pointerType === 'mouse') { hover = what(); canvas.classList.toggle('tap', !!(hover?.card || hover?.road)); }
  });
  canvas.addEventListener('pointerleave', () => { hover = null; ptr.in = false; });
  canvas.addEventListener('pointerdown', (e) => {
    aim(e);
    down = what();
    if (!down) return;
    down.x = down.x0 = e.clientX;
    if (down.arm) { spin.held = true; canvas.setPointerCapture(e.pointerId); canvas.classList.add('grab'); }
  });
  const release = (e) => {
    spin.held = false; canvas.classList.remove('grab');
    if (down?.card && e.type === 'pointerup') slam(down.card);
    if (down?.road && e.type === 'pointerup') boost = 1;
    if (down?.arm && Math.abs(e.clientX - down.x0) < 4) spin.v = 14;
    down = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  let boost = 0;

  const v3 = new T.Vector3();
  function pop(text) {
    v3.set(0, 1.4, SQ).applyMatrix4(mo.matrixWorld).project(camera);
    const el = document.createElement('span');
    const w = word.getBoundingClientRect(), c = canvas.getBoundingClientRect();
    el.className = 'pop'; el.textContent = text;
    el.style.left = `${c.left - w.left + ((v3.x + 1) / 2) * c.width}px`;
    el.style.top = `${c.top - w.top + ((1 - v3.y) / 2) * c.height}px`;
    word.append(el);
    setTimeout(() => el.remove(), 850);
  }
  function slam(c) {
    if (c.slam > 0) return;
    c.slam = 0.0001;
  }

  let s = total * 0.07, speak = 0, shown = '';
  const num = sign.querySelector('span');
  const loopApi = runLoop(renderer, canvas, {
    resize(w, h) {
      const a = w / h, base = Math.tan((FOV * Math.PI) / 360);
      camera.aspect = a;
      camera.fov = (2 * Math.atan(a >= aspect ? base : (base * aspect) / a) * 180) / Math.PI;
      camera.updateProjectionMatrix();
    },
    frame(dt, t) {
      const still = reduced.matches;
      /* cards */
      cards.forEach((c, i) => {
        c.lift.to = hover?.card === c ? 1 : 0;
        const l = c.lift.step(dt);
        let k = 0;
        if (c.slam) {
          c.slam += dt / 0.62;
          if (c.slam >= 1) c.slam = 0;
          k = c.slam < 0.4 ? (c.slam / 0.4) ** 2 : 1 - (c.slam - 0.4) / 0.6;
          if (c.slam >= 0.4 && !c.done) { c.done = true; crabHit.v -= 9; pop(CARDS[c.id].kind === 'def' ? '+5' : `−${CARDS[c.id].n}`); }
          if (!c.slam) c.done = false;
        }
        const up = Math.sin(clamp(k) * Math.PI) * 1.4 + l * 0.35;
        c.holder.position.set(c.base.x * (1 - k * 0.52), c.base.y + up + k * 0.2, SQ + (c.base.z - SQ) * (1 - k * 0.52));
        c.holder.rotation.y = l * (i % 2 ? -0.05 : 0.05);
      });
      const h = crabHit.step(dt);
      crab.position.y = 0.05 + Math.max(0, -h) * 0.5;
      crab.scale.set(0.74 * (1 - h * 0.12), 0.74 * (1 + h * 0.18), 0.74);
      const u = crab.userData, tt = still ? 0 : t;
      u.eyes.forEach((e, i) => { e.rotation.z = (i ? -1 : 1) * 0.22 + Math.sin(tt * 1.7 + i) * 0.05 - ptr.x * 0.18; e.rotation.x = 0.12 - ptr.y * 0.2; });
      u.claws.forEach((c, i) => { c.rotation.x = Math.sin(tt * 1.3 + i * 2) * 0.1; c.userData.move.rotation.z = c.userData.s * -0.12 * (1 + Math.sin(tt * 2.1 + i)); });

      /* weapon */
      swap = Math.min(1, swap + dt / 0.5);
      if (!spin.held) {
        spin.a += spin.v * dt;
        spin.v *= Math.exp(-2.6 * dt);
        if (Math.abs(spin.v) < 1.2) spin.a = damp(spin.a, Math.round(spin.a / (Math.PI * 2)) * Math.PI * 2, 5, dt);
      }
      turn.to = ptr.in ? clamp((ndc.x + 0.45) * 1.1, -1, 1) * 0.75 : Math.sin(tt * 0.7) * 0.42;
      tilt.to = ptr.in ? -ndc.y * 0.22 : 0;
      yaw.rotation.set(tilt.step(dt), spin.a + turn.step(dt), 0);
      const e = 1 - (1 - swap) ** 3;
      yaw.scale.setScalar(0.4 + 0.6 * e);
      yaw.position.y = (1 - e) * 1.2 + Math.sin(tt * 1.4) * 0.05;
      ring.position.x = damp(ring.position.x, (armIndex - 2.5) * 1.27, 14, dt);
      ring.rotation.z += dt;

      /* road */
      boost = Math.max(0, boost - dt * 0.5);
      if (!still || boost) s += dt * (1.55 + boost * 4);
      const p = at(s), q = at(s + 0.35), r0 = at(s - 0.35);
      car.position.set(p[0], 0.345, -p[1]);
      car.rotation.y = Math.atan2(q[0] - r0[0], -(q[1] - r0[1]));
      car.userData.wheels.forEach((w) => { w.rotation.x += dt * 9; });
      const cur = ((s % total) + total) % total;
      const from = indexAt(cur + 0.5), to = indexAt((cur + 7.5) % total) + (cur + 7.5 > total ? loop.length : 0);
      route.geometry.setDrawRange(from * 6, Math.max(0, to - from) * 6);
      let next = null, gap = 1e9;
      for (const c of corners) { const d = (c.s - cur + total) % total; if (d < gap) { gap = d; next = c; } }
      const m = Math.round((gap * 38) / 10) * 10;
      const text = `${m}${next?.right}`;
      if (text !== shown) { shown = text; num.textContent = m; sign.classList.toggle('right', !!next?.right); }
      const on = gap < 3.6 && gap > 0.5;
      speak = damp(speak, on ? 1 : 0, 9, dt);
      const bl = on && Math.sin(t * 11) > 0;
      car.userData.blink[0].material.color.set(bl && next.right ? 0xffb020 : 0x6b3a10);
      car.userData.blink[1].material.color.set(bl && !next.right ? 0xffb020 : 0x6b3a10);
      bars.forEach((b, i) => {
        const n = (i - (N - 1) / 2) / (N / 2);
        const wv = Math.abs(Math.sin(tt * 9 + i * 1.7) * Math.sin(tt * 5.3 + i * 0.6)) * (1 - n * n * 0.6);
        b.scale.z = (tall ? 0.72 : 0.8) + speak * wv * (tall ? 0.85 : 1.35);
      });
    },
  });
  loopApi.view = [scene, camera];
  await pick(0);
  loopApi.start(scene, camera);
  requestAnimationFrame(() => requestAnimationFrame(() => word.classList.add('live')));
  if (new URLSearchParams(location.search).has('debug')) globalThis.__home = { T, scene, camera, mo, deu, cards, pick, BAR, SQ, canvas };
}

if (!new URLSearchParams(location.search).has('still')) {
  const idle = globalThis.requestIdleCallback ?? ((f) => setTimeout(f, 200));
  idle(() => start().catch((e) => { console.info('3D off:', e?.message ?? e); word.classList.add('flat'); }));
}
