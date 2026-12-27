// The strange ships: an iron shell with a dragon at the bow, paddle wheels and a boiler, a hull grown out of bones.
// g: the Mesher the hull is being built with. o: { cls, c, L, look, at (hullAt), y (deckY), fit, broken, tip }
import { Mesher } from './mesher.js';
import { M } from './mats.js';
import { paddleZ } from './deck.js';
import { slotPos, slotCount, hullBeam } from '../data.js';
import { TAU, lerp, smooth, mulberry } from '../core.js';

const BONE = '#e2cfa4';
const rows = (cls, rowsN) => Array.from({ length: rowsN }, (_, r) => slotPos(cls, r * 3).z);

export function strange(g, o) {
  const { cls, c, look } = o, id = c.id, kit = look.kit, stacks = []; let wheels = null;
  if (id === 'turtle') shell(g, o);
  if (id === 'leviathan') { ribs(g, o, 1); skull(g, o, 1); } else if (kit === 'bone') { ribs(g, o, 0); if (!o.fit.includes('dragon') && !o.fit.includes('ram')) skull(g, o, 0.42); }
  if (kit === 'weed') weed(g, o); if (kit === 'iron' || c.steam) belt(g, o); if (kit === 'sun') sun(g, o);
  if (c.steam || o.fit.includes('engine')) { wheels = paddles(g, o); if (c.steam) stacks.push(funnel(g, 0, o.y(cls, paddleZ(cls)), paddleZ(cls), 7.4, 0.5)); }
  for (let i = 0; i < slotCount(cls); i++) if (o.fit[i] === 'engine' && !o.broken?.[i]) { const p = slotPos(cls, i), f = [0.6, 0.8, 1, 1.15][c.g]; stacks.push([0, o.y(cls, p.z) + 5.5 * Math.max(f, 0.8), p.z - 0.55 * f]); }
  return { stacks, wheels };
}

// ---- turtle ship: hexagon-like iron plates over both sides, spikes on every one, open down the middle for masts and crew
function shell(g, o) {
  const { c, L, at, cls } = o, R = mulberry(4), top = 0.37, end = -0.345, n = Math.round(L * 0.52), rw = 4;
  const P = (t, u) => { const b = at(cls, t, 7), close = smooth(top - 0.12, top, t), x = b[0] + 0.12, y = b[1]; return [lerp(x, x * lerp(0.42, 0.06, close), u), y + (0.12 + 2.15 * Math.sin(Math.min(1, u * 1.05) * Math.PI * 0.5)) * (1 - close * 0.28) * (0.8 + c.beam * 0.022), b[2]]; };
  for (const q of [1, -1]) {
    const F = (a) => [q * a[0], a[1], a[2]];
    for (let r = 0; r < rw; r++) for (let i = 0; i < n; i++) {
      const w = (top - end) / n, t0 = end + (i + (r & 1 ? 0.5 : 0)) * w, t1 = Math.min(top, t0 + w * 0.97), u0 = r / rw, u1 = (r + 1.12) / rw, k = 0.035 + (i & 1) * 0.02; if (t0 >= top) continue;
      const a = P(t0, u0), b = P(t1, u0), d = P(t1, Math.min(1, u1)), e = P(t0, Math.min(1, u1)); a[0] += 0.07; b[0] += 0.07; a[1] += k; b[1] += k; g.use('iron').tint(R() < 0.16 ? '#6a4a36' : '#50565a', 0.3);
      q > 0 ? g.quad(F(a), F(e), F(d), F(b)) : g.quad(F(a), F(b), F(d), F(e)); g.use('wood').tint('#4b3320', 0, 1.6); q > 0 ? g.quad(F(a), F(b), F(d), F(e)) : g.quad(F(a), F(e), F(d), F(b));
      const m = P((t0 + t1) / 2, (u0 + Math.min(1, u1)) / 2), m2 = P((t0 + t1) / 2, (u0 + Math.min(1, u1)) / 2 + 0.03), dx = m[1] - m2[1], dy = m2[0] - m[0], l = Math.hypot(dx, dy) || 1, h = 0.62; // straight out of the plate
      g.use('iron', '#8b8f90').bar([q * m[0], m[1], m[2]], [q * (m[0] - (dx / l) * h), m[1] - (dy / l) * h, m[2] + 0.05], 0.085, 0.004, 6); g.tint('#2b2d2f').ball(q * m[0], m[1] + 0.02, m[2], 0.13, 0.07, 0.13, 7, 3);
    }
    g.use('wood').tint('#5d3a20', 0, 2).tube(Array.from({ length: 19 }, (_, i) => F(P(lerp(end, top, i / 18), 1))), 0.13, 6); g.use('iron', '#2f3336').tube(Array.from({ length: 19 }, (_, i) => { const p = F(P(lerp(end, top, i / 18), 0)); return [p[0] + q * 0.08, p[1], p[2]]; }), 0.12, 6);
    for (const t of rows(cls, c.rows).map((z) => (z + 2.1) / L).concat(end)) if (t < top - 0.06) { const f = P(t, 1), z = f[2]; g.use('wood').tint('#5d3a20', 0, 2).bar([q * f[0], o.y(cls, z), z], [q * f[0], f[1], z], 0.09, 0.08, 6); } // posts that carry it
  }
}

// ---- bones
function ribs(g, o, big) {
  const { c, L, at, cls } = o, Z = rows(cls, c.rows), zs = Z.slice(1).map((z, i) => (z + Z[i]) / 2); if (big) zs.unshift(Z[0] + 2.2); zs.push(Z.at(-1) - (Z[0] - Z[1] || 4) / 2); g.use('stone');
  for (const z of zs) for (const q of [1, -1]) {
    const t = z / L, r = (0.17 + c.g * 0.05) * (big ? 1.25 : 0.62), w = Math.sin((t + 0.55) * Math.PI) * 0.5 + 0.6, P = [2.7, 3.6, 4.6, 5.6, 6.5, 7].map((s) => { const p = at(cls, t, s, 0.1 + r * 0.5); return [q * p[0], p[1], p[2]]; }), e = P.at(-1), H = big ? 4.4 * w : 0.95, X = Math.abs(e[0]);
    if (big) P.push([q * (X + 0.25), e[1] + H * 0.3, e[2] - 0.1], [q * X * 0.97, e[1] + H * 0.62, e[2] - 0.25], [q * X * 0.8, e[1] + H * 0.87, e[2] - 0.45], [q * X * 0.55, e[1] + H, e[2] - 0.7]); else P.push([q * (X + 0.02), e[1] + H * 0.55, e[2] - 0.1], [q * (X - 0.2), e[1] + H, e[2] - 0.25]);
    g.tint(BONE, 0.16, 1.5); g.tube(P, P.map((_, i) => r * (1.08 - 0.82 * Math.pow(i / (P.length - 1), 2.2)) * (i === 4 || i === 5 ? 1.18 : 1)), 9, 7);
  }
  if (big) for (const q of [1, -1]) for (let i = 0; i < 26; i++) { const t = -0.34 + i * 0.03, p = at(cls, t, 7); g.tint(BONE, 0.2, 1.4).ball(q * (p[0] - 0.05), p[1] + 0.14, p[2], 0.19, 0.17, L * 0.0135, 7, 5).bar([q * (p[0] - 0.05), p[1] + 0.2, p[2]], [q * (p[0] + 0.12), p[1] + 0.62, p[2] - 0.3], 0.07, 0.015, 5); } // a backbone along each rail
}
function skull(g, o, k) { // the beast's own head under the bowsprit
  const { L, at, cls } = o, p = at(cls, 0.498, 5.2), S = (0.85 + o.c.g * 0.25) * k * (k < 1 ? 1.2 : 1), X = 0, Y = p[1] + 0.1 * S, Z = p[2] + 0.2 * S, B = (x, y, z, a, b, d) => g.ball(X + x * S, Y + y * S, Z + z * S, a * S, b * S, d * S, 14, 9);
  g.use('stone').tint(BONE, 0, 1.5); B(0, 0.3, 0, 1.05, 0.95, 1.25); B(0, 0, 1.5, 0.66, 0.5, 1.35); B(0, 0.42, 1.0, 0.34, 0.3, 1.2); g.tint(BONE, 0, 1.4); for (const q of [1, -1]) {
    B(q * 0.62, 0.05, 0.75, 0.3, 0.26, 0.62); g.tube([[q * 0.8, -0.35, -0.6], [q * 0.85, -0.95, 0.1], [q * 0.6, -1.15, 1.3], [q * 0.12, -1.1, 2.5]].map(([x, y, z]) => [x * S, Y + y * S, Z + z * S]), [0.3 * S, 0.27 * S, 0.21 * S, 0.12 * S], 8); // jaw
    g.tint('#b8a67e', 0, 1.3).tube([[0.72, 0.85, -0.4], [1.3, 1.45, -1.0], [1.75, 1.75, -2.1], [1.85, 2.3, -3.2]].map(([x, y, z]) => [q * x * S, Y + y * S, Z + z * S]), [0.3 * S, 0.24 * S, 0.15 * S, 0.02 * S], 8); // horns
    g.tint('#eee3c4', 0, 1.5); for (let i = 0; i < 7; i++) { const z = 1.0 + i * 0.25, x = q * (0.6 - i * 0.055); g.bar([x * S, Y - 0.22 * S, Z + z * S], [x * S * 0.98, Y - (i === 5 ? 0.95 : 0.62) * S, Z + (z + 0.06) * S], 0.085 * S, 0.008, 5); g.bar([x * S * 0.9, Y - 1.05 * S, Z + (z - 0.02) * S], [x * S * 0.92, Y - 0.72 * S, Z + z * S], 0.07 * S, 0.008, 5); }
    g.use('wood', '#0a0705'); B(q * 0.62, 0.42, 0.68, 0.36, 0.3, 0.36); B(q * 0.2, 0.22, 2.52, 0.12, 0.16, 0.32); g.use('glass', '#7a2a12'); B(q * 0.74, 0.42, 0.86, 0.15, 0.15, 0.15); g.use('stone').tint(BONE, 0, 1.45);
  } void L;
}

// ---- the dragon's head: carved wood, gilded, with an iron throat
export function dragon(g, o) {
  const { L, at, cls } = o, k = 0.85 + o.c.g * 0.2, p = at(cls, 0.498, 6.1), Y = p[1] + 0.25, Z = Math.max(p[2], L * 0.5) - 0.2, V = (x, y, z) => [x * k, Y + y * k, Z + z * k], T = (P, r, n = 9) => g.tube(P.map((q) => V(...q)), r.map((q) => q * k), n), B = (x, y, z, a, b, d) => g.ball(...V(x, y, z), a * k, b * k, d * k, 12, 8);
  g.use('wood').tint('#46604a', 0, 1.5); T([[0, -1.4, -1.3], [0, -0.7, -0.4], [0, 0.15, 0.25], [0, 0.55, 1.0], [0, 0.6, 1.6]], [0.62, 0.6, 0.52, 0.46, 0.5]); B(0, 0.72, 1.9, 0.56, 0.46, 0.75); B(0, 0.62, 2.75, 0.4, 0.24, 0.72); g.tint('#364d3b', 0, 1.5); T([[0, 0.25, 1.6], [0, 0.02, 2.3], [0, 0.0, 3.25]], [0.4, 0.33, 0.2]);
  g.use('brass', '#a37a34'); for (let i = 0; i < 9; i++) { const f = i / 8, y = lerp(-0.6, 1.2, Math.pow(f, 0.7)), z = lerp(-1.1, 1.7, f); g.bar(V(0, y + 0.1, z), V(0, y + 0.62, z - 0.34), 0.13 * k, 0.01, 5); } // the crest
  for (const q of [1, -1]) {
    T([[q * 0.36, 1.0, 1.6], [q * 0.62, 1.5, 1.1], [q * 0.7, 1.65, 0.4], [q * 0.92, 2.05, -0.1]], [0.12, 0.1, 0.07, 0.01], 7); T([[q * 0.38, 0.55, 3.1], [q * 0.8, 0.4, 3.3], [q * 1.0, 0.75, 2.8], [q * 1.25, 0.6, 2.3]], [0.05, 0.045, 0.035, 0.01], 5); T([[q * 0.42, 0.3, 1.7], [q * 0.8, 0.15, 1.2], [q * 0.95, 0.35, 0.6]], [0.2, 0.12, 0.01], 6); B(q * 0.2, 0.86, 3.25, 0.13, 0.11, 0.16);
    g.use('glass', '#ff9a3a'); B(q * 0.42, 0.98, 2.22, 0.14, 0.13, 0.17); g.use('brass', '#a37a34'); B(q * 0.4, 1.13, 2.15, 0.19, 0.08, 0.28);
    g.use('rope').tint('#efe4c6'); for (let i = 0; i < 6; i++) { const z = 2.3 + i * 0.19, x = q * (0.33 - i * 0.03); g.bar(V(x, 0.5, z), V(x, i === 4 ? 0.12 : 0.26, z + 0.03), 0.05 * k, 0.005, 4).bar(V(x * 0.85, 0.16, z - 0.03), V(x * 0.85, 0.36, z), 0.045 * k, 0.005, 4); } g.use('brass', '#a37a34');
  }
  g.use('iron', '#1c1b1a'); T([[0, 0.34, 1.7], [0, 0.32, 2.9]], [0.2, 0.17], 9); g.use('wood', '#8a1f14'); T([[0, 0.24, 2.3], [0, 0.2, 3.0], [0, 0.3, 3.5]], [0.13, 0.1, 0.02], 6);
}

// ---- steam
function funnel(g, x, y, z, h, r) {
  g.use('iron', '#2b2d30').tube([[x, y, z], [x, y + h * 0.55, z], [x, y + h, z]], [r * 1.08, r, r * 0.96], 16, 1.5, false).tint('#0b0b0b').tube([[x, y + h * 0.9, z], [x, y + h - 0.02, z]], [r * 0.8, r * 0.8], 14); g.tint('#4a4d50'); for (const e of [0.02, 0.3, 0.6, 0.86]) g.ring(x, y + h * e, z, r * 1.06, 0.045, 18, 5);
  g.use('brass', '#b98a3a').ring(x, y + h - 0.02, z, r * 1.02, 0.09, 18, 6).ring(x, y + h * 0.74, z, r * 1.03, 0.07, 18, 5).bar([x + r + 0.16, y, z], [x + r + 0.16, y + h * 0.8, z], 0.06, 0.06, 6).lathe(x + r + 0.16, y + h * 0.8, z, [[0.06, 0], [0.16, 0.1], [0.16, 0.24], [0.02, 0.32]], 8);
  g.use('rope').tint('#2c241a'); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.bar([x + a * r, y + h * 0.84, z + b * 0.1], [x + a * 2.1, y + 0.1, z + b * 2.0], 0.018, 0.018, 3); return [x, y + h, z];
}
export function engine(g, y, z) { // the boiler as a part: about two metres square
  g.use('wood').tint('#5b402a', 0, 2).box(0, y, z, 1.9, 0.14, 2.0); g.use('iron', '#3a3e42').tube([[0, y + 0.78, z - 0.9], [0, y + 0.78, z - 0.84], [0, y + 0.78, z + 0.7], [0, y + 0.78, z + 0.8]], [0.5, 0.62, 0.62, 0.5], 18); g.tint('#575c60'); for (const e of [-0.72, -0.2, 0.3, 0.68]) { g.ring(0, y + 0.78, z + e, 0.635, 0.045, 20, 5, 'z'); for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; g.ball(Math.cos(a) * 0.68, y + 0.78 + Math.sin(a) * 0.68, z + e, 0.03, 0.03, 0.03, 5, 3); } }
  g.use('iron', '#26282a').box(0, y + 0.42, z + 0.82, 0.56, 0.46, 0.1); g.use('glass', '#ff7a2a').box(0, y + 0.5, z + 0.88, 0.36, 0.26, 0.04); g.use('iron', '#26282a'); for (const q of [-0.1, 0, 0.1]) g.box(q, y + 0.48, z + 0.91, 0.03, 0.3, 0.03); for (const q of [1, -1]) g.box(q * 0.5, y + 0.1, z, 0.16, 0.36, 1.5);
  g.use('brass', '#b98a3a').lathe(0, y + 1.34, z + 0.25, [[0.26, 0], [0.26, 0.12], [0.2, 0.34], [0.02, 0.44]], 14).tube([[0.1, y + 1.6, z + 0.25], [0.6, y + 1.7, z + 0.2], [0.82, y + 1.2, z], [0.82, y + 0.2, z]], 0.06, 7).tube([[-0.2, y + 1.3, z + 0.6], [-0.75, y + 1.35, z + 0.6], [-0.82, y + 0.8, z + 0.5], [-0.82, y + 0.2, z + 0.5]], 0.05, 7); g.at(0, y + 1.02, z + 0.86).ring(0, 0, 0, 0.14, 0.03, 14, 5, 'z').at(); g.use('rope').tint('#f1ead8').ball(0, y + 1.02, z + 0.84, 0.13, 0.13, 0.03, 12, 5); g.use('brass', '#b98a3a').ring(-0.95, y + 1.05, z + 0.1, 0.17, 0.025, 12, 4, 'x');
  funnel(g, 0, y + 1.1, z - 0.55, 4.4, 0.3);
}
const wheelR = (c) => 1.55 + c.g * 0.42;
function paddles(g, o) { // boxes over the wheels, and where the wheels sit
  const { c, L, at, cls, look } = o, z = paddleZ(cls), R = wheelR(c), W = 0.85 + c.g * 0.2, h = at(cls, z / L, 5.4), X = hullBeam(c, z / L) * 1.045 + W * 0.5 + 0.12, y = 0.62, out = [];
  for (const q of [1, -1]) {
    const arc = (r, x) => (u) => { const a = u * Math.PI; return [q * x, y + 0.1 + Math.sin(a) * r, z - Math.cos(a) * r]; }, a0 = arc(R + 0.2, X - W * 0.56), a1 = arc(R + 0.2, X + W * 0.56), N = 16; g.use('wood').tint(look.trim, 0, 2.6);
    for (let i = 0; i < N; i++) { const A = a0(i / N), B = a1(i / N), C = a1((i + 1) / N), D = a0((i + 1) / N); g.quad(A, B, C, D); g.quad(A, D, C, B); }
    for (let i = 0; i < N; i++) { const u = i / N, v = (i + 1) / N, I = arc(R * 0.42, X + W * 0.56), A = a1(u), B = a1(v); if (i % 4 === 3) continue; g.tint(look.trim, 0.2, 2.2); g.quad(A, B, I(v), I(u)); g.quad(A, I(u), I(v), B); } // a fan of slats, open between
    g.use('brass', '#a8792f').tube(Array.from({ length: 17 }, (_, i) => a1(i / 16)), 0.075, 6).tube(Array.from({ length: 17 }, (_, i) => arc(R * 0.42, X + W * 0.57)(i / 16)), 0.05, 5); g.ball(q * (X + W * 0.6), y + 0.12, z, 0.12, 0.3, 0.3, 12, 6);
    g.use('wood').tint(look.trim, 0, 3).box(q * X, y + R + 0.26, z, W * 1.2, 0.09, R * 1.1).box(q * (X - 0.05), y + 0.02, z + R + 0.2, W * 1.3, 0.18, 0.24).box(q * (X - 0.05), y + 0.02, z - R - 0.2, W * 1.3, 0.18, 0.24); g.use('iron', '#26282a').bar([q * (h[0] - 0.3), y, z], [q * (X + W * 0.6), y, z], 0.11, 0.11, 8); out.push([q * X, y, z]);
  }
  return { at: out, R, W };
}
const WG = new Map();
export function wheelMesh(T, { R, W }) { // one paddle wheel, turning about x
  const key = R + ',' + W; let b = WG.get(key); if (!b) { const g = new Mesher(6), n = 10; g.use('iron', '#33363a'); for (const q of [1, -1]) { g.ring(q * W * 0.42, 0, 0, R * 0.93, 0.055, 24, 5, 'x').ring(q * W * 0.42, 0, 0, R * 0.55, 0.04, 20, 5, 'x').ring(q * W * 0.42, 0, 0, 0.2, 0.09, 12, 5, 'x'); for (let i = 0; i < n; i++) { const a = (i * TAU) / n; g.bar([q * W * 0.42, 0, 0], [q * W * 0.42, Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95], 0.045, 0.04, 5); } } g.use('wood').tint('#7a2f20', 0, 2); for (let i = 0; i < n; i++) g.at(0, 0, 0, 0, 1, (i * TAU) / n).box(0, R * 0.7, 0, W * 0.96, R * 0.3, 0.07); g.at(); WG.set(key, (b = g.build())); }
  const G = new T.Group(); for (const k in b) { const m = new T.Mesh(b[k], M[k]); m.castShadow = m.receiveShadow = true; m.layers.enable(1); G.add(m); } return G;
}

// ---- rockets: six in a leaning rack
export function rockets(g, y, z) {
  g.use('wood').tint('#5b402a', 0, 2).box(0, y, z, 1.9, 0.12, 1.7); for (const q of [1, -1]) g.bar([q * 0.88, y, z - 0.7], [q * 0.88, y + 1.75, z + 0.2], 0.07, 0.06, 6).bar([q * 0.88, y, z + 0.75], [q * 0.88, y + 1.3, z + 0.02], 0.06, 0.06, 6); g.bar([-0.95, y + 1.55, z + 0.1], [0.95, y + 1.55, z + 0.1], 0.06, 0.06, 6).bar([-0.95, y + 0.5, z - 0.44], [0.95, y + 0.5, z - 0.44], 0.06, 0.06, 6);
  for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.31, D = [0, 0.86, 0.51], P = (s, u = 0.13) => [x, y + 0.42 + D[1] * s + D[2] * u, z - 0.5 + D[2] * s - D[1] * u]; g.use('wood').tint('#a5814f', 0.1, 2).bar(P(-0.45, -0.02), P(2.0, -0.02), 0.028, 0.022, 5); g.use('rope').tint(i & 1 ? '#a3281c' : '#b23c22', 0.1).bar(P(0.35), P(1.35), 0.115, 0.115, 10); g.use('brass', '#b98a3a').bar(P(1.35), P(1.75), 0.135, 0.01, 10).bar(P(0.42), P(0.5), 0.122, 0.122, 10).bar(P(1.18), P(1.26), 0.122, 0.122, 10); g.use('rope').tint('#d9cba4').tube([P(0.36), P(0.18, 0.2), P(0.05, 0.12)], 0.018, 4); }
  g.use('wood').tint('#8a6238', 0, 2).box(0.55, y + 0.12, z + 0.45, 0.6, 0.42, 0.45); g.use('iron', '#2a2826').box(0.55, y + 0.26, z + 0.45, 0.63, 0.05, 0.48);
}

// ---- what a coat of paint can bring with it. Looks only.
function belt(g, o) { // riveted iron along both sides
  const { L, at, cls } = o, n = Math.round(L / 1.7); for (const q of [1, -1]) for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { const t0 = -0.49 + ((i + r * 0.5) / n) * 0.95, t1 = Math.min(0.47, t0 + (0.95 / n) * 0.97), s0 = r ? 4.05 : 3.0, s1 = r ? 4.95 : 4.02, V = (t, s) => { const p = at(cls, t, s, 0.055); return [q * p[0], p[1], p[2]]; }, a = V(t0, s0), b = V(t1, s0), c = V(t1, s1), d = V(t0, s1); g.use('iron').tint(o.look.kit === 'iron' ? '#6d7377' : '#4d5256', 0.25); q > 0 ? g.quad(a, d, c, b) : g.quad(a, b, c, d); g.tint('#8c8a84'); for (const [u, w] of [[a, 1], [b, -1], [c, -1], [d, 1]]) g.ball(u[0] + q * 0.01, u[1] + (u === a || u === b ? 0.1 : -0.1), u[2] + w * 0.12, 0.04, 0.04, 0.04, 5, 3); }
}
function weed(g, o) { // barnacles, and weed hanging from the wales
  const { L, at, cls } = o, R = mulberry(12), n = Math.round(L * 4.5); for (const q of [1, -1]) { for (let i = 0; i < n; i++) { const p = at(cls, R() * 0.92 - 0.47, 2 + R() * R() * 3.4, 0.02), r = 0.05 + R() * 0.11; g.use('rope').tint(R() < 0.5 ? '#b9b7a2' : '#8f9a86', 0.3).lathe(q * p[0], p[1], p[2], [[r, -r * 0.3], [r * 0.85, r * 0.4], [r * 0.45, r * 0.8], [r * 0.3, r * 0.45]], 6); }
    for (let i = 0; i < n * 0.45; i++) { const t = R() * 0.9 - 0.46, s = R() < 0.6 ? 4.9 : 6.9, p = at(cls, t, s, 0.09), l = 0.5 + R() * 1.5, a = [q * p[0], p[1], p[2]]; g.use('rope').tint(['#2f4a2a', '#4a5a2c', '#1f3a30'][(R() * 3) | 0], 0.3).tube([a, [a[0] + q * 0.06, a[1] - l * 0.5, a[2] + (R() - 0.5) * 0.2], [a[0] + q * 0.03 - q * l * 0.05, a[1] - l, a[2] + (R() - 0.5) * 0.4]], [0.05, 0.07, 0.012], 4); } }
}
function sun(g, o) { // gilded rails, and a sun over the stern windows
  const { at, cls, c } = o; for (const q of [1, -1]) for (const [s, r] of [[7, 0.07], [4.9, 0.08], [6.1, 0.06]]) g.use('brass', '#d3a042').tube(Array.from({ length: 25 }, (_, i) => { const p = at(cls, -0.5 + i / 24, s, 0.09); return [q * p[0], p[1] + (s === 7 ? 0.09 : 0), p[2]]; }), r, 5);
  const p = at(cls, -0.5, 7), k = 0.42 + c.g * 0.13, y = p[1] + k * 0.55, z = p[2] - 0.16; g.use('brass', '#e0b050').ball(0, y, z, k, k, k * 0.3, 18, 8); for (let i = 0; i < 16; i++) { const a = (i * TAU) / 16, l = k * (i & 1 ? 1.55 : 2.05); g.bar([Math.cos(a) * k * 0.9, y + Math.sin(a) * k * 0.9, z], [Math.cos(a) * l, y + Math.sin(a) * l, z], k * 0.15, 0.008, 5); }
}
