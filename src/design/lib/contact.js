/* Where a weapon meets a straw post: signed distance to its body, plate and arms, in the post's own units. */
export const POST = { y: 14, profile: [[0.01, 0], [20, 1], [25, 18], [21, 44], [26, 72], [22, 98], [12, 110], [0.01, 113]], bar: 82, arm: [32, 56, 9.5], plate: { y: 74, r: 17, z: [23.5, 28.5] } };

/** gap(q, near): distance from q to the straw, below 0 inside; `near` gets the closest point of the surface. */
export function makeGap(T) {
  const line = new T.CatmullRomCurve3(POST.profile.map(([r, y]) => new T.Vector3(r, y + POST.y, 0)), false, 'centripetal').getPoints(26);
  const { arm, plate, bar } = POST;
  /* from two signed distances along separate directions */
  const both = (a, b) => (a > 0 || b > 0 ? Math.hypot(Math.max(0, a), Math.max(0, b)) : Math.max(a, b));
  return (q, near) => {
    const r = Math.hypot(q.x, q.z), rx = r > 1e-6 ? q.x / r : 0, rz = r > 1e-6 ? q.z / r : 1;
    let d2 = Infinity, br = 0, by = 0, sign = 1;
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1], ex = b.x - a.x, ey = b.y - a.y, k = Math.min(1, Math.max(0, ((r - a.x) * ex + (q.y - a.y) * ey) / (ex * ex + ey * ey)));
      const px = a.x + ex * k, py = a.y + ey * k, d = (r - px) ** 2 + (q.y - py) ** 2;
      if (d < d2) { d2 = d; br = px; by = py; sign = (r - px) * ey - (q.y - py) * ex < 0 ? -1 : 1; }
    }
    let best = sign * Math.sqrt(d2);
    near.set(rx * br, by, rz * br);
    const side = q.x < 0 ? -1 : 1, ax = Math.min(arm[1], Math.max(arm[0], side * q.x)), along = ax - (arm[0] + arm[1]) / 2;
    /* the bundles are tied a little thicker at one end and tilt up outwards */
    const girth = arm[2] + (side * along) / 12, cy = bar + along * 0.05, dy = q.y - cy, l = Math.hypot(dy, q.z) || 1e-6;
    const end = Math.max(arm[0] - side * q.x, side * q.x - arm[1]), da = both(end, l - girth);
    if (da < best) { best = da; const k = end > 0 ? Math.min(1, girth / l) : girth / l; near.set(side * ax, cy + dy * k, q.z * k); }
    if (q.z > 0) {
      const py = q.y - plate.y, pr = Math.hypot(q.x, py) || 1e-6, u = pr - plate.r, dp = both(u, Math.max(plate.z[0] - q.z, q.z - plate.z[1]));
      if (dp < best) { best = dp; const k = Math.min(1, plate.r / pr); near.set(q.x * k, plate.y + py * k, u > 0 ? Math.min(plate.z[1], q.z) : plate.z[1]); }
    }
    return best;
  };
}

/** The model's own outline as points about `step` apart. */
export function samples(T, geometry, step = 4) {
  const p = geometry.attributes.position, ix = geometry.index?.array, n = ix ? ix.length : p.count, seen = new Map(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let i = 0; i < n; i += 3) for (let k = 0; k < 3; k++) {
    a.fromBufferAttribute(p, ix ? ix[i + k] : i + k); b.fromBufferAttribute(p, ix ? ix[i + ((k + 1) % 3)] : i + ((k + 1) % 3));
    for (let j = 0, m = Math.max(1, Math.ceil(a.distanceTo(b) / step)); j < m; j++) {
      c.lerpVectors(a, b, j / m);
      const id = `${Math.round(c.x / step)},${Math.round(c.y / step)},${Math.round(c.z / step)}`;
      if (!seen.has(id)) seen.set(id, c.clone());
    }
  }
  return [...seen.values()];
}
