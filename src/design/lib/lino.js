import { rng } from './gfx.js';
import { t } from './i18n.js';

export const INK = '#16150f';
export const BONE = '#f6f0e1';

const f = (n) => n.toFixed(1);

/** One cut of a lino gouge: pointed at both ends, fat near the start. */
function cut(x, y, a, len, w, bend = 0) {
  const c = Math.cos(a), s = Math.sin(a);
  const ex = x + c * len, ey = y + s * len;
  const mx = x + c * len * 0.42 - s * bend, my = y + s * len * 0.42 + c * bend;
  return `M${f(x)} ${f(y)}Q${f(mx - s * w)} ${f(my + c * w)} ${f(ex)} ${f(ey)}Q${f(mx + s * w)} ${f(my - c * w)} ${f(x)} ${f(y)}Z`;
}

const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`;

/** Rays cut away from a centre, leaving a gap around the subject. */
function rays(r, cx, cy, r0, r1, n, w, from = 0, to = Math.PI * 2) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = from + ((i + 0.5 + (r() - 0.5) * 0.35) / n) * (to - from);
    const s = r0 * (0.94 + r() * 0.2);
    d += cut(cx + Math.cos(a) * s, cy + Math.sin(a) * s, a, (r1 - r0) * (0.62 + r() * 0.5), w * (0.7 + r() * 0.6), (r() - 0.5) * 2);
  }
  return d;
}

/** Rows of short parallel cuts, for the ground and for shade. */
function field(r, x, y, w, h, rows, len, thick, slope = 0) {
  let d = '';
  for (let j = 0; j < rows; j++) {
    let px = x + r() * len;
    const py = y + (h * (j + 0.5)) / rows;
    while (px < x + w) {
      const l = len * (0.5 + r());
      d += cut(px, py + (r() - 0.5) * 3 + slope * (px - x), slope, Math.min(l, x + w - px), thick * (0.6 + r() * 0.7), 1);
      px += l + 5 + r() * 9;
    }
  }
  return d;
}

const art = {
  strike(r, c) {
    const blade = 'M54 138 L143 34 L166 20 L158 45 L70 152 Z';
    return path(rays(r, 118, 78, 52, 128, 34, 3.4), BONE)
      + path(blade, BONE) + path('M54 138 L143 34 L166 20 L62 145 Z', c)
      + path(cut(74, 128, -0.86, 92, 1.8), INK)
      + path('M38 118 Q58 126 66 142 Q78 158 92 168 L84 176 Q62 166 52 152 Q40 140 30 126 Z', BONE)
      + path('M46 148 L58 160 L34 184 L20 170 Z', c) + path(cut(30, 166, 0.78, 16, 1.5) + cut(37, 159, 0.78, 16, 1.5), INK);
  },
  guard(r, c) {
    let rings = '';
    for (const [rad, n] of [[62, 30], [40, 18]]) for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.06;
      rings += cut(100 + Math.cos(a) * rad, 90 + Math.sin(a) * rad, a + Math.PI / 2, (6.28 * rad) / n - 3, 2.3, -1.4);
    }
    return path(rays(r, 100, 90, 84, 132, 38, 3), BONE)
      + `<circle cx="100" cy="90" r="75" fill="${c}"/><circle cx="100" cy="90" r="75" fill="none" stroke="${BONE}" stroke-width="7"/>`
      + path(rings, INK)
      + `<circle cx="100" cy="90" r="22" fill="${BONE}"/>` + path('M100 71 L108 90 L100 109 L92 90 Z', INK)
      + path(cut(58, 48, -0.7, 34, 4, 5), BONE);
  },
  bash(r, c) {
    return path(rays(r, 78, 132, 34, 150, 30, 4.4, -Math.PI * 1.05, 0.15), BONE)
      + path(field(r, 6, 150, 188, 28, 4, 26, 2.2), BONE)
      + path('M112 82 L176 12 L190 24 L124 94 Z', BONE) + path(cut(124, 80, -0.83, 78, 1.8), INK)
      + path('M66 66 L112 50 L146 98 L100 138 L58 118 Z', c)
      + path('M66 66 L78 56 L112 104 L100 138 L58 118 Z', BONE)
      + path(cut(70, 74, 0.96, 50, 2.4) + cut(66, 86, 0.96, 40, 2) + cut(64, 100, 0.9, 26, 1.8), INK)
      + path(cut(110, 62, 0.95, 44, 2.4) + cut(100, 66, 0.95, 40, 1.6), INK);
  },
  volley(r, c) {
    const arrow = (x, y, s, col) => `<g transform="translate(${x} ${y}) rotate(38) scale(${s})">`
      + path('M-78 -3.4 L30 -3.4 L30 3.4 L-78 3.4 Z', BONE) + path('M24 -15 L64 0 L24 15 L33 0 Z', col)
      + path('M-88 -15 L-58 -15 L-44 -3 L-74 -3 Z M-88 15 L-58 15 L-44 3 L-74 3 Z', col) + '</g>';
    let d = '';
    for (let i = 0; i < 30; i++) d += cut(-20 + r() * 210, -10 + r() * 170, 0.663, 24 + r() * 46, 1.8 + r());
    return path(d, BONE) + arrow(76, 48, 0.86, c) + arrow(138, 74, 1, c) + arrow(82, 122, 0.94, c);
  },
  ember(r, c) {
    const flame = 'M100 10 C112 46 152 62 150 112 C149 146 128 168 100 168 C70 168 50 146 51 116 C52 94 66 86 70 62 C82 70 84 80 84 90 C98 72 104 42 100 10 Z';
    const inner = 'M103 74 C110 94 128 102 126 126 C125 144 115 156 100 156 C84 156 75 145 76 129 C77 116 88 112 90 98 C97 102 98 108 98 113 C104 102 106 88 103 74 Z';
    return path(rays(r, 100, 106, 74, 138, 36, 3.6), BONE) + path(flame, c) + path(inner, BONE)
      + path('M101 112 C104 124 113 128 112 139 C111 148 106 152 100 152 C93 152 88 147 89 139 C90 131 99 126 101 112 Z', INK)
      + path(cut(138, 104, 1.6, 40, 2.6, -4) + cut(63, 110, 1.6, 38, 2.4, 4) + cut(108, 40, 1.05, 34, 2.4, 3), INK);
  },
  breath(r, c) {
    let d = '';
    for (let k = 0; k < 3; k++) for (let i = 0; i < 26; i++) {
      const t = i / 26, a = t * 5.2 + k * 2.09, rad = 14 + t * 70;
      d += cut(100 + Math.cos(a) * rad, 90 + Math.sin(a) * rad * 0.9, a + 1.86, 8 + t * 15, 2 + t * 4.2, -1.5);
    }
    return `<circle cx="100" cy="90" r="80" fill="${c}"/>` + path(d, BONE) + path(rays(r, 100, 90, 88, 134, 30, 2.6), BONE);
  },
};

export const RED = '#a8322a', TEAL = '#2c7a78', GOLD = '#d39a25', VIOLET = '#6a4fb0', BLUE = '#2f5fa8';
export const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/* Any card without a drawing of its own gets a cut made for its type, varied by its id. */
const rings = (x, y, rr, col) => rr.map(([q, fill]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${q}" fill="${fill || col}"/>`).join('');
const MOTIF = {
  atk: [
    /* claw marks */ (r, c) => {
      const n = 3 + Math.floor(r() * 2), lean = 1.72 + (r() - 0.5) * 0.3; let d = path(rays(r, 176, 6, 40, 220, 34, 3.4, 1.4, 3.5), BONE);
      for (let i = 0; i < n; i++) { const x = 100 + (i - (n - 1) / 2) * 40, y = 10 + Math.abs(i - 1.2) * 9; d += path(cut(x + 16, y - 8, lean, 168, 23, 12), INK) + path(cut(x + 16, y, lean, 150, 17, 12), BONE) + path(cut(x + 17, y + 8, lean, 130, 10, 12), c); }
      return d;
    },
    /* comet */ (r, c) => {
      const x = 64, y = 122; let d = '';
      for (let i = 0; i < 40; i++) { const a = -0.86 + (r() - 0.5) * 0.62, q = 24 + r() * 14; d += cut(x + Math.cos(a) * q, y + Math.sin(a) * q, a + (r() - 0.5) * 0.12, 60 + r() * 120, 2 + r() * 5, r() * 4 - 2); }
      return path(field(r, 0, 150, 200, 30, 3, 22, 2.2), BONE) + path(d, BONE) + path(cut(x + 6, y - 26, -0.72, 128, 9, 5) + cut(x + 26, y + 2, -0.95, 112, 8, -4), c) + rings(x, y, [[36, INK], [31, BONE], [25, 0]], c) + path(cut(50, 108, 0.9, 30, 4, -7) + cut(60, 102, 0.9, 30, 3, -5), INK);
    },
    /* jaws */ (r, c) => {
      let d = path(rays(r, 100, 92, 12, 110, 30, 3), BONE); const n = 5 + Math.floor(r() * 2), w = 212 / n;
      for (const s of [1, -1]) { let tooth = ''; for (let i = 0; i < n; i++) { const x = -6 + i * w, h = (i % 2 ? 44 : 66) * (0.9 + r() * 0.2), y = s > 0 ? 24 : 156; tooth += `M${f(x + 2)} ${y}L${f(x + w - 2)} ${y}Q${f(x + w * 0.62)} ${f(y + s * h * 0.5)} ${f(x + w / 2)} ${f(y + s * h)}Q${f(x + w * 0.38)} ${f(y + s * h * 0.5)} ${f(x + 2)} ${y}Z`; } d += `<rect x="0" y="${s > 0 ? 0 : 150}" width="200" height="30" fill="${c}"/>` + path(tooth, INK).replace('/>', ` stroke="${INK}" stroke-width="9"/>`) + path(tooth, BONE); }
      return d + path(field(r, 0, 2, 200, 22, 2, 26, 2) + field(r, 0, 158, 200, 22, 2, 26, 2), INK);
    },
    /* axe */ (r, c) => path(rays(r, 112, 66, 58, 150, 34, 3.6), BONE) + `<g transform="rotate(${f(28 + r() * 16)} 100 90)">${path('M94 20 L106 20 L109 176 L91 176 Z', BONE)}${path(cut(100, 30, 1.57, 130, 1.6), INK)}${path('M104 26 Q150 10 166 34 Q176 62 160 92 Q140 78 104 78 Z', c)}${path('M166 34 Q176 62 160 92 Q168 62 156 37 Z', BONE)}${path('M96 34 L62 44 L62 62 L96 70 Z', c)}${path(cut(112, 40, 0.1, 40, 2) + cut(112, 52, 0.12, 44, 2) + cut(112, 64, 0.14, 40, 2), INK)}</g>`,
  ],
  skill: [
    /* tide */ (r, c) => {
      let d = `<rect width="200" height="180" fill="${INK}"/>` + path(rays(r, 100, 60, 34, 150, 30, 3, Math.PI, Math.PI * 2), BONE) + rings(100, 58, [[27, BONE], [21, 0]], c);
      for (let j = 0; j < 5; j++) for (let i = -1; i < 6; i++) { const x = i * 44 + (j % 2 ? 22 : 0), y = 88 + j * 21; d += rings(x, y + 22, [[27, INK], [24, j % 2 ? c : BONE], [17, INK], [13, j % 2 ? BONE : c], [6, INK]], c); }
      return d;
    },
    /* fan */ (r, c) => {
      const n = 9 + Math.floor(r() * 4), a0 = -2.86, a1 = -0.28, P = (a, q) => `${f(100 + Math.cos(a) * q)} ${f(168 + Math.sin(a) * q)}`; let d = path(rays(r, 100, 168, 152, 190, 40, 3, a0, a1), BONE);
      for (let i = 0; i < n; i++) { const s = a0 + ((a1 - a0) * i) / n, e = a0 + ((a1 - a0) * (i + 1)) / n, m = (s + e) / 2; d += path(`M${P(s, 60)}L${P(s, 138)}L${P(m, 146)}L${P(m, 60)}Z`, i % 2 ? c : BONE) + path(`M${P(m, 60)}L${P(m, 146)}L${P(e, 138)}L${P(e, 60)}Z`, i % 2 ? BONE : c) + path(cut(100, 168, m, 62, 2.6), BONE); }
      return d + rings(100, 118, [[17, INK], [12, BONE]], c) + rings(100, 166, [[8, BONE], [4, INK]], c);
    },
    /* knot */ (r, c) => {
      const turn = f(r() * 90), loop = 'M40 90C40 30 90 30 100 90S160 150 160 90S110 30 100 90S40 150 40 90Z';
      return path(rays(r, 100, 90, 78, 140, 40, 3.2), BONE) + `<g transform="rotate(${turn} 100 90)" fill="none" stroke-linecap="round">${[[loop, 30, INK], [loop, 24, BONE], [loop, 14, c]].map(([p, w, k]) => `<path d="${p}" stroke="${k}" stroke-width="${w}"/><path d="${p}" stroke="${k}" stroke-width="${w}" transform="rotate(90 100 90)"/>`).join('')}<path d="${loop}" stroke="${INK}" stroke-width="2.500" stroke-dasharray="7 6"/><path d="${loop}" stroke="${INK}" stroke-width="2.500" stroke-dasharray="7 6" transform="rotate(90 100 90)"/></g>`;
    },
    /* peaks */ (r, c) => {
      const mx = 50 + r() * 100; let d = path(field(r, 0, 4, 200, 70, 7, 46, 2.4), BONE) + rings(mx, 48, [[32, INK], [27, 0], [18, BONE]], c);
      for (const [x, h, w] of [[52 + r() * 14, 84, 74], [150 - r() * 14, 96, 78], [100 + (r() - 0.5) * 26, 122, 66]]) { const y = 184 - h; d += path(`M${f(x - w)} 184L${f(x)} ${y}L${f(x + w)} 184Z`, INK) + path(`M${f(x)} ${y + 6}L${f(x - w * 0.86)} 184L${f(x - w * 0.12)} 184L${f(x + 5)} ${y + h * 0.5}Z`, BONE) + path(cut(x + 8, y + 24, 1.05, h * 0.7, 4, 3) + cut(x + 20, y + 46, 1.05, h * 0.5, 3.4, 3) + cut(x + 4, y + 52, 1.2, h * 0.5, 3, 2), c); }
      return d;
    },
  ],
  pow: [
    /* eye */ (r, c) => path(rays(r, 100, 90, 74, 146, 32 + Math.floor(r() * 14), 4.4), BONE) + path('M14 90Q100 6 186 90Q100 174 14 90Z', BONE) + rings(100, 90, [[42, INK], [37, 0], [18, INK]], c) + path(rays(r, 100, 90, 20, 36, 22, 2.2), BONE) + path(cut(82, 74, -0.6, 18, 5, 3), BONE) + path(cut(30, 88, -0.36, 60, 2.6, 6) + cut(118, 134, -0.45, 52, 2.6, -5), INK),
    /* roots */ (r, c) => {
      let d = ''; const grow = (x, y, a, l, w, k) => { d += cut(x, y, a, l * 1.5, w, (r() - 0.5) * 8); if (!k) return; const e = [x + Math.cos(a) * l, y + Math.sin(a) * l]; for (const s of [-1, 1]) grow(...e, a + s * (0.36 + r() * 0.3), l * 0.74, w * 0.66, k - 1); };
      grow(100, 104, -Math.PI / 2, 34, 9, 4); for (const a of [0.5, 1.1, 1.6, 2.1, 2.7]) grow(100, 100, a, 26, 6, 2);
      let leaf = ''; for (let i = 0; i < 26; i++) { const a = Math.PI + r() * Math.PI, q = 46 + r() * 44; leaf += cut(100 + Math.cos(a) * q, 88 + Math.sin(a) * q * 0.9, r() * 6, 15 + r() * 8, 6); }
      return `<circle cx="100" cy="76" r="76" fill="${c}"/>` + path(d, INK).replace('/>', ` stroke="${INK}" stroke-width="5"/>`) + path(d, BONE) + path(leaf, BONE) + path(field(r, 0, 108, 200, 4, 1, 40, 3), BONE);
    },
    /* star */ (r, c) => {
      const n = 6 + Math.floor(r() * 3), P = (a, q) => `${f(100 + Math.cos(a) * q)} ${f(90 + Math.sin(a) * q)}`; let d = path(rays(r, 100, 90, 80, 146, n * 4, 3.4), BONE), dots = '';
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 - Math.PI / 2, h = Math.PI / n; d += path(`M100 90L${P(a, 80)}L${P(a + h, 32)}Z`, c) + path(`M100 90L${P(a, 80)}L${P(a - h, 32)}Z`, BONE); dots += rings(100 + Math.cos(a + h) * 62, 90 + Math.sin(a + h) * 62, [[7, INK], [5, BONE]], c); }
      return d + dots + rings(100, 90, [[13, INK], [8, BONE]], c);
    },
  ],
};
const TINT = { atk: RED, all: RED, def: TEAL, draw: TEAL, skill: TEAL, pow: GOLD };
const GROUP = { atk: 'atk', all: 'atk', def: 'skill', draw: 'skill', skill: 'skill', pow: 'pow' };

export const CARDS = {
  strike: { cost: 1, n: 6, kind: 'atk' }, guard: { cost: 1, n: 5, kind: 'def' }, bash: { cost: 2, n: 11, kind: 'atk' }, volley: { cost: 1, n: 4, kind: 'all' }, ember: { cost: 0, n: 3, kind: 'atk', color: GOLD }, breath: { cost: 1, n: 2, kind: 'draw' },
  /* no drawing of their own: `cut` names the motif, without it the id picks one */
  rake: { cost: 1, n: 8, kind: 'atk', cut: 0 }, comet: { cost: 2, n: 15, kind: 'atk', cut: 1 }, jaw: { cost: 1, n: 5, kind: 'all', cut: 2 }, axe: { cost: 2, n: 13, kind: 'atk', cut: 3 },
  tide: { cost: 1, n: 8, kind: 'def', cut: 0 }, fan: { cost: 0, n: 1, kind: 'draw', cut: 1 }, knot: { cost: 1, n: 7, kind: 'def', cut: 2 }, peak: { cost: 2, n: 14, kind: 'def', cut: 3 },
  root: { cost: 1, n: 2, kind: 'pow', cut: 1 }, star: { cost: 2, n: 3, kind: 'pow', cut: 2 }, eye: { cost: 1, n: 1, kind: 'pow', cut: 0 },
};
for (const [id, k] of Object.entries(CARDS)) { k.color ??= TINT[k.kind]; Object.defineProperty(k, 'name', { get: () => t(`c_${id}`) }); }

const svg = (w, h, inside, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 4}" height="${h * 4}" preserveAspectRatio="xMidYMid slice" ${extra}><rect width="${w}" height="${h}" fill="${INK}"/>${inside}</svg>`;
export function cardArt(id, extra = '') {
  const k = CARDS[id];
  if (art[id]) return svg(200, 180, art[id](rng(id.length * 7919 + id.charCodeAt(0)), k.color), extra);
  const h = hash(id), set = MOTIF[GROUP[k.kind]];
  /* the id also turns the block over and crops it, so two cards from one motif differ */
  const s = 1 + ((h >>> 11) % 5) * 0.04;
  return svg(200, 180, `<g transform="translate(100 90) scale(${h & 1024 ? -s : s} ${s}) translate(-100 -90)">${set[(k.cut ?? h >>> 7) % set.length](rng(h), k.color)}</g>`, extra);
}

/* Five emblems drawn for this page. */
const flame = 'M100 10 C112 46 152 62 150 112 C149 146 128 168 100 168 C70 168 50 146 51 116 C52 94 66 86 70 62 C82 70 84 80 84 90 C98 72 104 42 100 10 Z', core = 'M103 74 C110 94 128 102 126 126 C125 144 115 156 100 156 C84 156 75 145 76 129 C77 116 88 112 90 98 C97 102 98 108 98 113 C104 102 106 88 103 74 Z';
const HERO = {
  ironclad: (r) => path(rays(r, 100, 120, 92, 240, 40, 5), BONE) + `<g transform="translate(0 6)">${path(flame, RED)}${path(core, BONE)}${path(cut(138, 104, 1.6, 40, 2.6, -4) + cut(63, 110, 1.6, 38, 2.4, 4), INK)}</g>` + path('M14 186H186L176 204Q148 214 128 216V244H152V270H48V244H72V216Q34 214 14 186Z', BONE) + path(field(r, 58, 190, 110, 14, 2, 24, 2) + field(r, 56, 250, 88, 14, 2, 20, 2) + cut(84, 218, 1.57, 24, 2.4) + cut(100, 218, 1.57, 24, 2.4), INK) + path(field(r, -10, 276, 220, 24, 3, 40, 3), RED),
  silent: (r) => { let leaf = ''; for (const s of [-1, 1]) for (let i = 0; i < 6; i++) leaf += cut(100 + s * 12, 236 - i * 33, s > 0 ? -0.62 - i * 0.07 : Math.PI + 0.62 + i * 0.07, 86 - i * 6, 15, s * -9); return path(rays(r, 100, 150, 110, 220, 34, 4), BONE) + path(leaf, TEAL) + path(leaf.replace(/Z/g, 'Z'), 'none').replace('/>', ` stroke="${INK}" stroke-width="2.500"/>`) + path('M100 14L120 60L114 196H86L80 60Z', BONE) + path('M100 14L120 60L114 196H100Z', '#bfe0d2') + path(cut(100, 40, 1.57, 150, 2.4), INK) + path('M62 196H138V210H62Z M92 210H108V262H92Z', BONE) + path('M92 218H108V226H92ZM92 234H108V242H92Z', INK) + rings(100, 272, [[12, BONE], [6, 0]], TEAL); },
  regent: (r) => path(rays(r, 100, 74, 40, 230, 44, 5), BONE) + path('M100 24L113 60L150 62L121 85L132 121L100 100L68 121L79 85L50 62L87 60Z', GOLD) + path('M100 24L113 60L100 78ZM150 62L121 85L100 78ZM132 121L100 100L100 78ZM68 121L79 85L100 78ZM50 62L87 60L100 78Z', BONE) + path('M22 156L58 196L78 142L100 190L122 142L142 196L178 156L164 254H36Z', GOLD) + path('M36 236H164V254H36Z', BONE) + [[22, 150], [78, 136], [122, 136], [178, 150]].map(([x, y]) => rings(x, y, [[10, INK], [8, BONE]], GOLD)).join('') + path(cut(50, 222, 0, 100, 2.6) + field(r, 44, 240, 112, 10, 1, 14, 2) + cut(60, 200, 1.35, 30, 3) + cut(142, 200, 1.8, 30, 3), INK) + rings(100, 218, [[13, INK], [9, RED]], GOLD) + path(field(r, -10, 268, 220, 30, 3, 40, 3), BONE),
  necro: (r) => path(rays(r, 100, 62, 44, 220, 36, 4.4), BONE) + `<g transform="translate(52 6) scale(.48)">${path(flame, VIOLET)}${path(core, BONE)}</g>` + path('M99 84H102V104H99Z', BONE) + path('M78 104Q82 98 100 100Q120 98 122 104V208H78Z', BONE) + path('M78 104V150Q84 158 88 148V132Q94 126 96 140V172Q102 182 106 168V122Q114 112 122 122V104Q100 96 78 104Z', '#cfc3ec') + path(cut(116, 128, 1.57, 74, 3), INK) + path('M22 214Q14 196 32 196Q46 196 48 208H152Q154 196 168 196Q186 196 178 214Q190 226 176 236Q160 242 152 230H48Q40 242 24 236Q10 226 22 214Z', BONE) + path(field(r, 54, 212, 92, 14, 2, 26, 2), INK) + path(field(r, -10, 252, 220, 44, 4, 44, 3.4), VIOLET),
  defect: (r) => { let teeth = ''; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, P = (b, q) => `${f(100 + Math.cos(a + b) * q)} ${f(140 + Math.sin(a + b) * q)}`; teeth += `M${P(-0.2, 74)}L${P(-0.14, 98)}L${P(0.14, 98)}L${P(0.2, 74)}Z`; } return path(rays(r, 100, 140, 104, 240, 40, 4.6), BONE) + path(teeth, BLUE) + rings(100, 140, [[80, BLUE], [66, INK], [60, BONE], [46, INK]], BLUE) + path('M112 92L74 148H96L86 190L128 130H104Z', GOLD) + path(Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * 6.283; return cut(100 + Math.cos(a) * 70, 140 + Math.sin(a) * 70, a + 1.57, 26, 2.6, -2); }).join(''), BONE) + path(field(r, -10, 262, 220, 34, 3, 44, 3.4), BONE); },
};
export const HEROES = Object.keys(HERO);
export const heroArt = (id) => svg(200, 300, HERO[id](rng(hash(id))), 'aria-hidden="true"');

/* Small filled cuts for the map, the rewards and the potions. 48 x 48. */
const ICON = {
  fight: 'M8 6l24 24-4 4L6 12zM40 6L16 30l4 4L42 12zM10 32l6 6-6 6-4-4zM38 32l-6 6 6 6 4-4z',
  elite: 'M6 6Q8 20 14 20Q24 12 34 20Q40 20 42 6Q48 22 38 28Q38 42 24 44Q10 42 10 28Q0 22 6 6ZM16 27l7 4-7 3zM32 27l-7 4 7 3zM18 38h12l-2 3h-8z',
  rest: 'M24 3Q28 13 34 17Q39 24 33 31Q30 34 24 34Q17 34 14 29Q11 22 18 17Q19 22 22 22Q26 14 24 3ZM5 38l32 7 1-4-32-7zM43 38l-32 7-1-4 32-7z',
  shop: 'M22 4h4v5h16l5 17H31l5-13H26v27h9v4H13v-4h9V13H12l5 13H1l5-17h16zM3 29h12q-1 7-6 7t-6-7zM33 29h12q-1 7-6 7t-6-7z',
  event: 'M15 16Q15 4 25 4Q36 4 36 15Q36 22 28 26Q27 27 27 31H20Q19 24 24 21Q29 18 29 15Q29 11 25 11Q22 11 22 16ZM24 36l5 5-5 5-5-5z',
  chest: 'M5 20Q6 7 18 7H30Q42 7 43 20V23H29V19H19V23H5ZM5 26H19V31H29V26H43V42H5ZM22 22H26V28H22Z',
  boss: 'M4 4Q4 16 13 17Q18 13 24 13Q30 13 35 17Q44 16 44 4Q49 18 40 24Q42 38 33 42L30 38L27 45L24 39L21 45L18 38L15 42Q6 38 8 24Q-1 18 4 4ZM13 25L21 29L14 32ZM35 25L27 29L34 32Z',
  gold: 'M24 5A19 19 0 1 0 24 43A19 19 0 1 0 24 5ZM24 11A13 13 0 1 1 24 37A13 13 0 1 1 24 11ZM24 15L32 24L24 33L16 24Z',
  card: 'M12 4H36Q40 4 40 8V40Q40 44 36 44H12Q8 44 8 40V8Q8 4 12 4ZM13 9V28H35V9ZM13 32V35H29V32ZM13 38V40H24V38ZM24 11L31 18.500L24 26L17 18.500Z',
  skip: 'M6 10L22 24L6 38ZM22 10L38 24L22 38ZM39 10H43V38H39Z',
  map: 'M4 10L17 5V38L4 43ZM19 5L30 10V43L19 38ZM32 10L44 5V38L32 43Z',
};
export const icon = (k) => `<svg class="ic" viewBox="0 0 48 48" aria-hidden="true"><path fill-rule="evenodd" d="${ICON[k]}"/></svg>`;
export const flask = (c) => `<svg class="flask" viewBox="0 0 48 56" aria-hidden="true"><path d="M17 3H31V9H29V20Q43 27 43 39Q43 53 24 53Q5 53 5 39Q5 27 19 20V9H17Z" fill="${INK}"/><path d="M22 10H26V23Q39 28 39 39Q39 49 24 49Q9 49 9 39Q9 28 22 23Z" fill="${BONE}"/><path d="M10 37Q17 33 24 37T38 37Q39 48 24 48Q9 48 10 37Z" fill="${c}"/><path d="M14 32Q16 28 20 27" stroke="${INK}" stroke-width="2.200" fill="none"/></svg>`;

/** A well under a tree: the picture beside an event. */
export function wellArt(wide) {
  const r = rng(77); let stones = path('M36 178H164V264H36Z', BONE), joints = '';
  for (let j = 0; j < 4; j++) {
    const y = 180 + j * 21.5; if (j) joints += cut(33, y, 0, 134, 2.6);
    for (let i = 0, x = 36 + (j % 2 ? 13 : 24); x < 158; i++, x += 22 + r() * 6) { joints += cut(x, y - 1, 1.57, 24, 2.4); if ((i + j) % 3 === 1) stones += path(`M${f(x + 1)} ${y + 1}H${f(Math.min(162, x + 22))}V${y + 20}H${f(x + 1)}Z`, '#8fb0a0'); }
  }
  stones += path(joints, INK);
  const box = wide ? [-125, 28, 450, 262] : [0, 0, 200, 300];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" fill="${INK}"/>`
    + path(rays(r, 100, 96, 50, wide ? 380 : 260, wide ? 58 : 42, 5, Math.PI, Math.PI * 2), BONE) + rings(100, 78, [[46, GOLD], [36, BONE]], GOLD)
    + path('M34 112L100 60L166 112L158 122L100 76L42 122Z', RED) + path('M46 118H56V178H46ZM144 118H154V178H144Z', BONE) + path('M50 132H150V138H50Z', BONE) + path('M97 138H103V206H97Z', GOLD) + path('M86 160H114L110 184H90Z', BONE) + path(cut(90, 168, 0, 20, 2), INK)
    + `<ellipse cx="100" cy="176" rx="66" ry="13" fill="${BONE}"/><ellipse cx="100" cy="176" rx="56" ry="9" fill="${INK}"/>` + stones + path(field(r, box[0] - 10, 262, box[2] + 20, 36, 4, 44, 3.4), '#8fb0a0') + '</svg>';
}
/** Printed sheet behind the fight: a carved sun over carved ground. One colour on celadon. */
export function backdrop(w, h, cy, fill, sunR = 192) {
  const r = rng(314);
  const sun = rays(r, w / 2, cy, sunR, Math.hypot(w, 820) * 0.62, 74, 9, Math.PI * 1.02, Math.PI * 1.98);
  const ground = field(r, -40, cy + 16, w + 80, h - cy, Math.round((h - cy) / 30), 150, 5);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${path(sun + ground, fill)}<path d="M-10 ${cy}H${w + 10}" stroke="${fill}" stroke-width="7"/></svg>`;
}

/** Impact print: ink star, coloured core. */
export function burst(color, seed) {
  const r = rng(seed);
  const star = (n, a, b) => Array.from({ length: n * 2 }, (_, i) => { const t = (i / (n * 2)) * Math.PI * 2, q = (i % 2 ? b : a) * (0.82 + r() * 0.36); return `${f(Math.cos(t) * q)} ${f(Math.sin(t) * q)}`; }).join('L');
  return `<svg viewBox="-110 -110 220 220" aria-hidden="true"><path d="M${star(11, 104, 52)}Z" fill="${INK}"/><path d="M${star(11, 84, 40)}Z" fill="${color}"/><path d="M${star(9, 52, 24)}Z" fill="${BONE}"/></svg>`;
}

export const GLYPH = {
  sword: '<path d="M20.500 3.500 9 15M20.500 3.500l-1 5L10.500 17M20.500 3.500l-5 1L7 13M5 13l6 6M7.500 16.500 4 20"/>',
  shield: '<path d="M12 3l7.500 2.700V11c0 5-3.200 8.200-7.500 10-4.300-1.800-7.500-5-7.500-10V5.700z"/>',
  cards: '<path d="M4 7h9v13H4zM8.500 3.500 20 5l-1.700 12.500"/>',
  up: '<path d="M12 3l8 8.500h-4.700V21H8.700v-9.500H4z"/>',
};
export const glyph = (k) => `<svg class="g" viewBox="0 0 24 24" aria-hidden="true">${GLYPH[k]}</svg>`;
