import { clamp, lerp, rng, toon } from './gfx.js';
import { bake, inked as inkedMesh, texture } from './things.js';

/* A jointed wooden stand-in drawn for this site. Centimetres, facing +Z, its left is +X. */
const BONES = {
  root: [null, 0, 70, 0], hips: ['root', 0, 0, 0], spine0: ['root', 0, 2, 0], spine1: ['spine0', 0, 11, 0], spine2: ['spine1', 0, 12, -1], neck: ['spine2', 0, 19, -3], head: ['neck', 0, 12, 1],
  clavL: ['spine2', 4, 13, -3], upperArmL: ['clavL', 13, 0, 0], lowerArmL: ['upperArmL', 27, 0, 0], handL: ['lowerArmL', 22, 0, 0],
  clavR: ['spine2', -4, 13, -3], upperArmR: ['clavR', -13, 0, 0], lowerArmR: ['upperArmR', -27, 0, 0], handR: ['lowerArmR', -22, 0, 0],
  upperLegL: ['hips', 9, -6, 0], lowerLegL: ['upperLegL', 44, 0, 0], upperLegR: ['hips', -9, -6, 0], lowerLegR: ['upperLegR', -44, 0, 0],
};
const ARM1 = 27, ARM2 = 22, LEG1 = 44, LEG2 = 39;
/* wrist to the middle of the closed fist: along the hand, and towards the palm */
const GRIP_U = 6.4, GRIP_N = 2.4;
/* ankle above and behind the ball of the foot */
export const ANKLE = [9.5, 9];

function woodTile(base, dark, light) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const x = c.getContext('2d'), r = rng(base.length + base.charCodeAt(2));
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  const cut = (px, py, l, w, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + w, py + l * 0.4, px, py + l); x.quadraticCurveTo(px - w, py + l * 0.4, px, py); x.fill(); };
  for (let i = 0; i < 9; i++) cut(r() * 256, r() * 200 - 30, 60 + r() * 120, 2 + r() * 3.5, dark);
  for (let i = 0; i < 5; i++) cut(r() * 256, r() * 200 - 30, 50 + r() * 110, 3 + r() * 6, light);
  return c;
}

export function makeFighter(T) {
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const J = {}, body = new T.Group();
  for (const [n, [p, x, y, z]] of Object.entries(BONES)) { const o = new T.Object3D(); o.name = n; o.position.set(x, y, z); J[n] = o; (p ? J[p] : body).add(o); }

  /* one sheet, four quarters, so each joint draws in one call */
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 512;
  const sx = sheet.getContext('2d');
  sx.drawImage(woodTile('#dccba2', '#8a6a42', '#f7efd8'), 0, 0); sx.drawImage(woodTile('#24453f', '#0b1a18', '#3f756a'), 256, 0);
  sx.fillStyle = '#2b2a33'; sx.fillRect(0, 256, 256, 256); sx.fillStyle = '#e65a16'; sx.fillRect(256, 256, 256, 256);
  const skin = toon(T, { map: texture(T, sheet), side: T.DoubleSide });
  const wood = [0, 0.5], dark = [0.5, 0.5], joint = [0, 0], orange = [0.5, 0];
  const inked = (g, cell, w) => {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, cell[0] + 0.02 + (((uv.getX(i) % 1) + 1) % 1) * 0.46, cell[1] + 0.02 + clamp(uv.getY(i)) * 0.46);
    return inkedMesh(T, g, skin, w);
  };
  const lathe = (pts, mat, o = 0.95) => inked(new T.LatheGeometry(new T.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], 0)), false, 'centripetal').getPoints(18).map((p) => new T.Vector2(Math.max(0.01, p.x), p.y)), 18), mat, o);
  const ball = (r, mat = joint) => inked(new T.SphereGeometry(r, 16, 12), mat, 0.9);
  const put = (parent, m, pos = [0, 0, 0], rot = [0, 0, 0]) => { m.position.set(...pos); m.rotation.set(...rot); (typeof parent === 'string' ? J[parent] : parent).add(m); return m; };

  const hands = {};
  for (const s of ['L', 'R']) {
    const k = s === 'L' ? 1 : -1, along = [0, 0, (-k * Math.PI) / 2];
    put(`upperArm${s}`, ball(6.2));
    put(`upperArm${s}`, lathe([[0.01, 2], [5.2, 3.4], [6.4, 9], [5.2, 17.5], [3.8, 23.5], [0.01, 24]], wood), [0, 0, 0], along);
    put(`lowerArm${s}`, ball(4.4));
    put(`lowerArm${s}`, lathe([[0.01, 1.6], [4.6, 2.6], [6.4, 7], [5.8, 12.5], [4, 19], [0.01, 19.6]], dark), [0, 0, 0], along);
    put(`lowerArm${s}`, lathe([[0.01, 15.4], [5.2, 15.6], [4.9, 18.4], [0.01, 18.6]], orange, 0.8), [0, 0, 0], along);

    /* closed fist: four fingers and a thumb round an axis that runs through its middle */
    const fist = new T.Group(), open = new T.Group();
    const cap = (r, l) => new T.CapsuleGeometry(r, l, 4, 8);
    put(fist, ball(3.2));
    put(fist, inked(new T.RoundedBoxGeometry(8.4, 9.4, 4.2, 3, 1.7), wood, 0.8), [k * 5, 0, -1.4]);
    for (let i = 0; i < 4; i++) {
      const g = new T.TorusGeometry(3.3, 1.5, 7, 12, Math.PI * 1.32).rotateX(Math.PI / 2).rotateY(k > 0 ? Math.PI * 0.62 : Math.PI * 0.38 - Math.PI * 1.32 + Math.PI);
      put(fist, inked(g, wood, 0.65), [k * GRIP_U, -3.7 + i * 2.45, GRIP_N]);
    }
    put(fist, inked(cap(1.5, 4.4), wood, 0.65), [k * 4.6, 4.7, 3.6], [0.9, 0, k * -0.8]);
    put(open, ball(3.2));
    put(open, inked(new T.RoundedBoxGeometry(8.6, 8.8, 3, 3, 1.3), wood, 0.8), [k * 5.2, 0, 0]);
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * 0.13;
      put(open, inked(cap(1.2, 4), wood, 0.6), [k * 11.4, (i - 1.5) * 2.35, 0.4], [0, 0, k * (-Math.PI / 2 + a)]);
      put(open, inked(cap(1.1, 2.6), wood, 0.6), [k * 15.4, (i - 1.5) * 2.8, 1.7], [0, k * -0.5, k * (-Math.PI / 2 + a)]);
    }
    put(open, inked(cap(1.35, 4.6), wood, 0.6), [k * 5.4, 6.4, 1.8], [0.5, 0, k * -0.75]);
    J[`hand${s}`].add(fist, open);
    hands[s] = { fist, open };

    put(`upperLeg${s}`, ball(7.2));
    put(`upperLeg${s}`, lathe([[0.01, 2], [8, 4], [9.4, 13], [7.6, 27], [5.4, 38], [0.01, 39]], wood, 1), [0, 0, 0], along);
    put(`lowerLeg${s}`, ball(5.7));
    put(`lowerLeg${s}`, lathe([[0.01, 1], [5.2, 3], [7.6, 11], [6.4, 22], [4.2, 33], [0.01, 34]], dark, 1), [0, 0, 0], along);
    put(`lowerLeg${s}`, lathe([[0.01, 26], [6.2, 26.3], [5.6, 30], [0.01, 30.2]], orange, 0.8), [0, 0, 0], along);
    /* shoe: origin at the ankle, ball of the foot at z 9.5, sole at y -9 */
    const foot = J[`foot${s}`] = new T.Object3D();
    const side = new T.Shape();
    side.moveTo(-5.6, -7.4); side.lineTo(9, -7.4); side.quadraticCurveTo(15.4, -7.4, 15, -4.8); side.quadraticCurveTo(14, -2.2, 7.6, 0.2); side.quadraticCurveTo(4.4, 1.6, 3.6, 4.6); side.lineTo(-4.4, 4.6); side.quadraticCurveTo(-7.4, -1, -5.6, -7.4);
    foot.add(inked(new T.ExtrudeGeometry(side, { depth: 5.4, bevelEnabled: true, bevelSize: 1.6, bevelThickness: 1.9, bevelSegments: 3, curveSegments: 7 }).translate(0, 0, -2.7).rotateY(-Math.PI / 2), dark, 0.95), ball(4.3));
    body.add(foot);
    /* hip plates */
    const plate = new T.CylinderGeometry(12.5, 18, 25, 12, 1, true, -0.95, 1.9);
    const py = V(-k, 0, 0), pz = V(0, 0.45, -0.9).normalize();
    plate.applyMatrix4(new T.Matrix4().makeBasis(V().crossVectors(py, pz), py, pz));
    const pm = inked(plate, dark, 0.9);
    const rim = new T.Mesh(plate.clone().scale(1.07, 0.985, 0.985), new T.MeshBasicNodeMaterial({ color: 0x0b0a08, side: T.DoubleSide }));
    pm.remove(pm.children[1]);
    pm.add(rim);
    put(`upperLeg${s}`, pm, [k * 10, 0, 0]);
  }
  put('hips', inked(new T.SphereGeometry(13, 20, 14).scale(1.12, 0.78, 0.86), dark, 1), [0, -2, 0]);
  put('spine0', lathe([[0.01, -2], [9.4, 0], [8.2, 7], [9, 13], [0.01, 14]], wood, 1));
  put('spine0', lathe([[0.01, -1.4], [11, -1], [11.6, 2.4], [10.6, 5.6], [0.01, 6]], orange, 0.9));
  put('spine2', inked(new T.SphereGeometry(15, 22, 16).scale(1.2, 1.02, 0.78), wood, 1.05), [0, 6, 0]);
  put('spine2', inked(new T.SphereGeometry(15.6, 22, 10, 0, Math.PI * 2, 0, 1.02).scale(1.21, 1, 0.82), dark, 1), [0, 6.5, 0]);
  put('neck', lathe([[0.01, -4], [4.4, -3], [3.8, 5], [0.01, 6]], joint, 0.8));
  put('neck', inked(new T.TorusGeometry(7.2, 3.1, 12, 24).rotateX(Math.PI / 2).scale(1, 0.95, 0.9), orange, 0.9), [0, -1, 0]);
  const head = new T.Group();
  head.add(inked(new T.TorusGeometry(10.6, 4.5, 18, 36), wood, 1.05), inked(new T.TorusGeometry(6.8, 1.25, 10, 30), orange, 0.5));
  J.head.add(head);
  head.position.set(0, 10.5, 0);

  /* scarf */
  const SEG = 11, scarfG = new T.BufferGeometry(), sp = new Float32Array(SEG * 2 * 3), si = [];
  for (let i = 0; i < SEG - 1; i++) { const a = i * 2; si.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  scarfG.setAttribute('position', new T.BufferAttribute(sp, 3).setUsage(T.DynamicDrawUsage));
  scarfG.setIndex(si);
  const scarf = new T.Mesh(scarfG, new T.MeshBasicNodeMaterial({ color: 0xe65a16, side: T.DoubleSide }));
  const scarf2 = new T.Mesh(scarfG.clone(), new T.MeshBasicNodeMaterial({ color: 0x0b0a08, side: T.DoubleSide }));
  scarf.frustumCulled = scarf2.frustumCulled = false;
  scarf.castShadow = true;
  const pts = Array.from({ length: SEG }, () => ({ p: V(0, -999, 0), o: V() }));

  for (const s of ['L', 'R']) { bake(T, hands[s].fist); bake(T, hands[s].open); }
  const parts = [...Object.values(J), head, hands.L.fist, hands.L.open, hands.R.fist, hands.R.open];
  for (const j of Object.values(J)) bake(T, j, parts);
  bake(T, head);
  body.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });

  /* ---- solving, all in the body's own space ---- */
  const inv = new T.Matrix4(), m4 = new T.Matrix4(), qa = new T.Quaternion(), qb = new T.Quaternion(), qc = new T.Quaternion();
  const UP = V(0, 1, 0), xa = V(), ya = V(), za = V(), S = V(), W = V(), E = V(), D = V(), P = V(), H = V(), N = V(), A = V(), F = V(), t1 = V(), t2 = V(), t3 = V();
  const toBody = (o, out) => out.setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv);
  function setBasis(j, x, y, z) {
    m4.makeBasis(x, y, z);
    qa.setFromRotationMatrix(m4);
    j.parent.getWorldQuaternion(qb); body.getWorldQuaternion(qc);
    j.quaternion.copy(qb.invert().multiply(qc).multiply(qa));
    j.updateMatrixWorld(true);
  }
  function orient(j, dir, side, hint) {
    xa.copy(dir).normalize().multiplyScalar(side);
    za.crossVectors(xa, hint).normalize(); ya.crossVectors(za, xa);
    setBasis(j, xa, ya, za);
  }
  /* elbow or knee for a two-bone chain; returns the reached end in W */
  function bend(l1, l2, pole) {
    D.copy(W).sub(S);
    const d = clamp(D.length(), Math.abs(l1 - l2) + 4, l1 + l2 - 0.35);
    D.normalize();
    const a = (l1 * l1 + d * d - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    P.copy(pole).addScaledVector(D, -pole.dot(D));
    if (P.lengthSq() < 1e-4) P.set(0, 0, 1);
    P.normalize();
    E.copy(S).addScaledVector(D, a).addScaledVector(P, h);
    W.copy(S).addScaledVector(D, d);
  }

  /** Puts a hand so that `axis` runs through its closed fist at `at`. Without an axis the fist continues the forearm, `cock` bends it up and `open` is how far the wrist stays short of `at`. Returns the point it reached. */
  function arm(s, at, axis, lift, out, cock = 0, pole = null, open = 0) {
    const k = s === 'L' ? 1 : -1, clav = J[`clav${s}`];
    clav.quaternion.identity(); clav.updateMatrixWorld(true);
    /* the shoulder goes with the reach */
    toBody(clav, S);
    D.copy(at).sub(S);
    const far = clamp((D.length() - 26) / 40);
    J.spine2.getWorldQuaternion(qb); body.getWorldQuaternion(qc);
    qb.premultiply(qc.clone().invert());
    t1.set(k, 0.06, 0).applyQuaternion(qb);
    D.normalize();
    t1.addScaledVector(D, 0.2 + far * 0.38);
    t2.set(0, 0, 1).applyQuaternion(qb);
    orient(clav, t1, k, t2);
    toBody(J[`upperArm${s}`], S);

    /* elbow down and out; `lift` raises it. `pole` [x, y, z, share]: a direction of its own */
    t3.set(k * (0.5 + lift * 0.6), -0.9 + lift * 1.25, -0.55 + lift * 0.1).applyQuaternion(qb);
    if (pole) t3.normalize().lerp(t1.set(pole[0], pole[1], pole[2]).normalize(), pole[3]);
    H.copy(at).sub(S).normalize();
    for (let i = 0; i < 4; i++) {
      if (axis) {
        const d = clamp(H.dot(axis), -1, 1), ang = clamp(Math.acos(d), 0.98, Math.PI - 0.98);
        N.copy(H).addScaledVector(axis, -d);
        if (N.lengthSq() < 0.02) N.copy(t3).multiplyScalar(-1).addScaledVector(axis, t3.dot(axis));
        N.normalize();
        H.copy(axis).multiplyScalar(Math.cos(ang)).addScaledVector(N, Math.sin(ang));
        ya.copy(axis).addScaledVector(H, -axis.dot(H)).normalize();
        xa.copy(H).multiplyScalar(k); za.crossVectors(xa, ya);
        W.copy(at).addScaledVector(H, -GRIP_U).addScaledVector(za, -GRIP_N);
      } else W.copy(at).addScaledVector(H, -open);
      bend(ARM1, ARM2, t3);
      if (i < 3) H.copy(W).sub(E).normalize();
    }
    const hint = t2.copy(P);
    orient(J[`upperArm${s}`], t1.copy(E).sub(S), k, hint);
    orient(J[`lowerArm${s}`], t1.copy(W).sub(E), k, hint);
    if (axis) {
      ya.copy(axis).addScaledVector(H, -axis.dot(H)).normalize();
      xa.copy(H).multiplyScalar(k); za.crossVectors(xa, ya);
      setBasis(J[`hand${s}`], xa, ya, za);
      out.copy(W).addScaledVector(H, GRIP_U).addScaledVector(za, GRIP_N);
    } else {
      F.copy(W).sub(E).normalize();
      /* a gauntlet is held level: the wrist gives up to 32 degrees rather than hang */
      const slope = Math.asin(clamp(F.y, -1, 1)), rise = Math.max(slope, Math.min(0, slope + 0.56)) + cock, h = Math.hypot(F.x, F.z) || 1;
      F.set((F.x / h) * Math.cos(rise), Math.sin(rise), (F.z / h) * Math.cos(rise));
      /* palm turned in, thumb up */
      ya.set(0, 1, -0.9); ya.addScaledVector(F, -ya.dot(F));
      ya.normalize(); xa.copy(F).multiplyScalar(k); za.crossVectors(xa, ya);
      setBasis(J[`hand${s}`], xa, ya, za);
      out.copy(W).addScaledVector(F, open);
    }
    return out;
  }

  const fw = V(), an = V();
  /** foot: ball {x,y,z}, yaw, heel (minimum lift of the heel, radians), all in body space */
  function leg(s, foot) {
    const k = s === 'L' ? 1 : -1;
    toBody(J[`upperLeg${s}`], S);
    fw.set(Math.sin(foot.yaw), 0, Math.cos(foot.yaw));
    let heel = foot.heel;
    for (let i = 0; ; i++) {
      const c = Math.cos(heel), n = Math.sin(heel);
      an.set(foot.x, foot.y, foot.z).addScaledVector(fw, -ANKLE[0] * c + ANKLE[1] * n).addScaledVector(UP, ANKLE[1] * c + ANKLE[0] * n);
      if (an.distanceTo(S) < LEG1 + LEG2 - 0.6 || heel >= 1.15 || i > 16) break;
      heel += 0.07;
    }
    W.copy(an);
    J.hips.getWorldQuaternion(qb); body.getWorldQuaternion(qc);
    t2.set(0, 0, 1).applyQuaternion(qb.premultiply(qc.clone().invert())).setY(0).normalize();
    t3.copy(fw).multiplyScalar(0.7).addScaledVector(t2, 0.35);
    t3.x += Math.cos(foot.yaw) * k * 0.12; t3.z += -Math.sin(foot.yaw) * k * 0.12;
    bend(LEG1, LEG2, t3);
    const gap = an.distanceTo(W), hint = t2.copy(P);
    orient(J[`upperLeg${s}`], t1.copy(E).sub(S), k, hint);
    orient(J[`lowerLeg${s}`], t1.copy(W).sub(E), k, hint);
    const f = J[`foot${s}`];
    f.position.copy(W);
    f.rotation.set(heel, foot.yaw, 0, 'YXZ');
    f.updateMatrixWorld(true);
    return gap;
  }

  /** c: channels (radians, cm). hold: how this arm is held. feet: {L, R} in body space. */
  const R = { grip: new T.Matrix4(), main: V(), off: V(), mainAt: V(), offAt: V(), short: 0 };
  const aim = V(), up = V(), sidev = V(), gp = V(), ax = V(), org = V(), free = V();
  function solve(c, hold, feet) {
    J.root.position.set(c.px, c.py, c.pz);
    J.root.rotation.set(c.hp, c.hy, c.hr, 'YXZ');
    for (const [n, a] of [['spine0', 0.3], ['spine1', 0.36], ['spine2', 0.34]]) J[n].rotation.set(c.sp * a, c.st * a, c.sb * a, 'YXZ');
    const look = clamp(c.hd - c.hy - c.st, -1.35, 1.35), nod = -(c.sp + c.hp) * 0.82 + c.hq;
    J.neck.rotation.set(nod * 0.5, look * 0.45, 0, 'YXZ');
    J.head.rotation.set(nod * 0.5, look * 0.55, 0, 'YXZ');
    body.updateMatrixWorld(true);
    inv.copy(body.matrixWorld).invert();

    /* legs first: if a planted foot is out of reach the pelvis comes down, never the foot */
    for (let i = 0; i < 5; i++) {
      const g = Math.max(feet.L.plant ? leg('L', feet.L) : 0, feet.R.plant ? leg('R', feet.R) : 0);
      if (g < 0.2) break;
      J.root.position.y -= Math.min(3, g * 1.3);
      J.root.updateMatrixWorld(true);
    }
    leg('L', feet.L); leg('R', feet.R);

    const main = hold.main, off = main === 'R' ? 'L' : 'R';
    const ce = Math.cos(c.we), se = Math.sin(c.we), ca = Math.cos(c.wa), sa = Math.sin(c.wa);
    aim.set(sa * ce, se, ca * ce); up.set(-sa * se, ce, -ca * se); sidev.crossVectors(up, aim);
    up.multiplyScalar(Math.cos(c.wr)).addScaledVector(sidev, Math.sin(c.wr));
    if (hold.aim === 'y') { ya.copy(aim); za.copy(up); } else { za.copy(aim); ya.copy(up); }
    xa.crossVectors(ya, za);
    R.grip.makeBasis(xa, ya, za);
    /* hands are carried by the pelvis */
    const drop = (c.py - 84) * 0.85;
    R.main.set(Math.sin(c.ga) * c.gr + c.px, c.gh + drop, Math.cos(c.ga) * c.gr + c.pz);
    t1.set(Math.sin(c.la) * c.lr + c.px, c.lh + drop, Math.cos(c.la) * c.lr + c.pz);
    free.copy(t1);
    if (hold.bare) {
      arm(main, R.main, null, c.ge, R.mainAt, c.gv);
      R.off.copy(free);
      arm(off, R.off, null, c.le, R.offAt);
      R.short = 0;
    } else {
      gp.set(...hold.grip).applyMatrix4(R.grip);
      ax.set(...hold.axis).applyMatrix4(R.grip);
      arm(main, R.main, hold.empty ? null : ax, c.ge, R.mainAt, 0, null, hold.empty ? GRIP_U : 0);
      R.short = R.mainAt.distanceTo(R.main);
      org.copy(R.mainAt).sub(gp);
      R.grip.setPosition(org);
      if (c.on > 0.01) {
        const o = hold.off(c);
        gp.set(...o.at).applyMatrix4(R.grip);
        ax.set(...o.axis).transformDirection(R.grip);
        if (o.slide) gp.addScaledVector(ax, clamp(t1.copy(free).sub(gp).dot(ax), o.slide[0], o.slide[1]));
        R.off.copy(gp).lerp(free, 1 - c.on);
        arm(off, R.off, ax, c.le, R.offAt, 0, hold.elbow?.(c));
        /* a sliding hand gives way along the shaft before it lets go */
        if (o.slide && c.on > 0.99) for (let i = 0; i < 6 && R.offAt.distanceTo(R.off) > 0.4; i++) {
          const d = t1.copy(R.offAt).sub(R.off).dot(ax);
          R.off.addScaledVector(ax, Math.abs(d) > 0.3 ? d * 1.2 : -Math.sign(R.off.clone().sub(R.mainAt).dot(ax)) * 2.5);
          arm(off, R.off, ax, c.le, R.offAt);
        }
      } else { R.off.copy(free); arm(off, R.off, null, c.le, R.offAt, 0, hold.elbow?.(c)); }
    }
    const grips = { [main]: !hold.bare && !hold.empty, [off]: !hold.bare && c.on > 0.5 };
    for (const s of ['L', 'R']) { const f = grips[s] || (s === main ? hold.fistMain : hold.fistOff); hands[s].fist.visible = !hold.bare && !!f; hands[s].open.visible = !hold.bare && !f; }
    body.updateMatrixWorld(true);
    return R;
  }

  const back = V(), nk = V(), step = V(), off3 = V();
  function cloth(dt, wind, now) {
    J.neck.getWorldPosition(nk);
    back.set(0, 0, -1).applyQuaternion(J.spine2.getWorldQuaternion(qa)).setY(0).normalize();
    nk.addScaledVector(back, 8);
    if (pts[1].p.distanceTo(nk) > 200) pts.forEach((q, i) => { q.p.copy(nk).addScaledVector(back, i * 7); q.p.y -= i * 2; q.o.copy(q.p); });
    pts[0].p.copy(nk);
    const h = dt / 2;
    for (let s = 0; s < 2; s++) {
      for (let i = 1; i < SEG; i++) {
        const q = pts[i];
        step.copy(q.p).sub(q.o).multiplyScalar(0.93);
        q.o.copy(q.p);
        q.p.add(step);
        q.p.y -= 300 * h * h;
        q.p.addScaledVector(wind, h * h * (1 + Math.sin(now * 5.9 + i * 0.9) * 0.9));
        if (q.p.y < 4) q.p.y = 4;
      }
      for (let k = 0; k < 4; k++) for (let i = 1; i < SEG; i++) {
        const a = pts[i - 1].p, b = pts[i].p;
        off3.copy(b).sub(a);
        const d = off3.length() || 1, e = (d - 7.2) / d;
        if (i > 1) { a.addScaledVector(off3, e * 0.5); b.addScaledVector(off3, -e * 0.5); } else b.addScaledVector(off3, -e);
      }
    }
    const sp2 = scarf2.geometry.attributes.position.array;
    for (let i = 0; i < SEG; i++) {
      const w = 2.8 + (i / SEG) * 4.6, cut = i === SEG - 1 ? 5 : 0, q = off3.copy(pts[i].p);
      q.y += Math.sin(now * 13 - i * 0.85) * i * 0.6; q.x += back.z * Math.cos(now * 9 - i * 0.7) * i * 0.5; q.z -= back.x * Math.cos(now * 9 - i * 0.7) * i * 0.5;
      sp.set([q.x, q.y + w, q.z, q.x, q.y - w - cut, q.z], i * 6);
      const e = i === SEG - 1 ? 2.6 : 0;
      sp2.set([q.x + back.x * e, q.y + w + 1.3, q.z - 0.7 + back.z * e, q.x + back.x * e, q.y - w - cut - 1.3 - e, q.z - 0.7 + back.z * e], i * 6);
    }
    scarf.geometry.attributes.position.needsUpdate = true; scarf2.geometry.attributes.position.needsUpdate = true;
  }
  void lerp;
  return { body, J, head, hands, scarf, scarf2, solve, cloth, result: R };
}
