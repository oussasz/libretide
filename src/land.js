// The ground under your feet: how high it is, what grows on it, what stands on it, and how a person runs, jumps, climbs and swims over it.
// No browser in here. The server walks every captain with this file, and each page walks its own captain with it too, so both agree.
import { clamp, lerp, smooth, fbm, noise, mulberry, wrap, TAU } from './core.js';
import { hullBeam, CLASSES } from './data.js';

export const FT = { WALK: 0, AIR: 1, CLIMB: 2, SWIM: 3, ROLL: 4, PULL: 5, WORK: 6, LEAVE: 7, BOARD: 8 };
export const DECKH = [1.4, 1.75, 2.15, 2.75, 0, 1.6, 3.1, 2, 1.95, 3.15]; // how high the deck lies, ship by ship
export const T_ROLL = 0.85, FALL = 15;
export const PL = { PALM: 0, LEAFY: 1, BUSH: 2, SPRUCE: 3, DEAD: 4, BOULDER: 5 };

// ---------------------------------------------------------------- what can be built. Saves hold positions in this list: append only.
// w, d: footprint. slope: how uneven the ground may be. time: seconds to build
export const BUILD = [
  { id: 'dock', wood: 30, stone: 0, w: 4, d: 17, sea: 1, time: 9 },
  { id: 'house', wood: 20, stone: 8, w: 5.6, d: 7.4, slope: 4.8, time: 8 },
  { id: 'farm', wood: 14, stone: 0, w: 9, d: 11, slope: 5.8, time: 6 },
  { id: 'store', wood: 26, stone: 12, w: 7, d: 9.4, slope: 5.2, time: 9 },
  { id: 'tower', wood: 18, stone: 36, w: 5.6, d: 5.6, slope: 4.2, time: 12 },
];
export const TOP_LVL = 3, MAX_BUILD = 40;
export const buildCost = (k, lvl = 0) => { const B = BUILD[k], q = lvl ? 0.6 + lvl * 0.7 : 1; return { wood: Math.round(B.wood * q), stone: Math.round(B.stone * q + lvl * 6) }; };
export const RANKS = [[0, 'Camp'], [3, 'Hamlet'], [7, 'Village'], [14, 'Town'], [24, 'Stronghold']];
export const rankIsle = (b) => { const n = b.reduce((s, q) => s + q.l, 0); let r = 0; RANKS.forEach(([k], i) => { if (n >= k) r = i; }); return r; };
export const RICH = ['wood', 'stone', 'food', 'gold'];
export const richOf = (o) => RICH[Math.floor(mulberry(o.seed * 3 + 77)() * 4)];
const stories = (b) => (b.l > 1 ? 5.2 : 3);

const cos = Math.cos, sin = Math.sin, hyp = Math.hypot;
// from the world into something's own axes, and back
const inn = (b, x, z) => { const s = sin(b.a), c = cos(b.a), X = x - b.x, Z = z - b.z; return [X * c - Z * s, X * s + Z * c]; };
const out = (b, u, v) => { const s = sin(b.a), c = cos(b.a); return [b.x + u * c + v * s, b.z - u * s + v * c]; };

export function lmSpot(w, o) { // where on the island the landmark stands, and which way it faces
  const R = mulberry(o.seed * 7 + 5), a = R() * 6.283, sn = sin(a), cs = cos(a); if (o.lm === 'wreck' || o.lm === 'arch') { const e = w.edge(o, o.x + sn * 9, o.z + cs * 9) - (o.lm === 'wreck' ? 2 : 5); return { x: sn * e, z: cs * e, a: a + (o.lm === 'wreck' ? 1.1 : 0), r: 11, y: o.lm === 'wreck' ? 0 : -1.5 }; }
  let b = { x: 0, z: 0, h: -9 }; for (let i = 0; i < 30; i++) { const q = R() * 6.283, d = R() * o.r * 0.6, x = sin(q) * d, z = cos(q) * d, h = w.height(o, o.x + x, o.z + z) - d * 0.03; if (h > b.h) b = { x, z, h }; } return { x: b.x, z: b.z, a: Math.atan2(b.x, b.z) + 0.3, r: o.lm === 'lighthouse' ? 7 : 13, y: Math.max(1, w.height(o, o.x + b.x, o.z + b.z)) };
}

export class Land {
  constructor(world) { this.w = world; this.G = new Map(); this.P = new Map(); this.S = {}; } // S: what people did to each island { cut, b }
  // the same net of points the picture is drawn from, so feet touch what eyes see
  grid(o) {
    let g = this.G.get(o.id); if (g) return g; const w = this.w, cs = o.rock ? clamp(o.r / 7, 0.7, 1.6) : clamp(o.r / 26, 1.5, 3), R = o.r * 1.16 + 12, n = Math.ceil((R * 2) / cs), m = n + 1, H = new Float32Array(m * m), E = new Float32Array(m * m);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const q = j * m + i, x = o.x - R + i * cs, z = o.z - R + j * cs, e = (E[q] = w.edge(o, x, z) - hyp(x - o.x, z - o.z)); let h = w.height(o, x, z); if (e > 0 && o.cap === undefined) h += (fbm(x / 7, z / 7, o.seed + 2) - 0.5) * Math.min(e * 0.35, o.rock ? o.r * 0.32 : 2.2); H[q] = h; }
    g = { cs, R, n, m, H, E }; this.G.set(o.id, g); return g;
  }
  ground(o, x, z) {
    const g = this.grid(o), u = (x - o.x + g.R) / g.cs, v = (z - o.z + g.R) / g.cs; if (!(u >= 0 && v >= 0 && u < g.n && v < g.n)) return -15;
    const i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, k = j * g.m + i, H = g.H, a = H[k], b = H[k + 1], c = H[k + g.m], d = H[k + g.m + 1];
    if ((i + j) & 1) return p + q < 1 ? a + (b - a) * p + (c - a) * q : d + (c - d) * (1 - p) + (b - d) * (1 - q); return q > p ? a + (c - a) * q + (d - c) * p : a + (b - a) * p + (d - b) * q;
  }
  // everything that grows or lies on an island, always in the same order: saves remember what was cut by its place in this list
  plants(o) {
    let L = this.P.get(o.id); if (L) return L; L = { l: [], g: new Map() }; this.P.set(o.id, L); const w = this.w, R = mulberry(o.seed + 9), B = o.biome, cap = o.cap !== undefined, D = cap && w.dock(o), n = o.rock ? 0 : Math.min(250, Math.round(o.r * o.r * 0.085 * [1, 0.7, 0.4, 0.8, 1][B])); if (o.lm) o.at ||= lmSpot(w, o);
    const add = (k, x, y, z, a, s, h, c) => { const p = { i: L.l.length, k, x: o.x + x, z: o.z + z, y, a, s, h, c, seed: (R() * 1e9) | 0, sy: 0.65 + R() * 0.5, r: k === PL.BOULDER ? h * s * 0.92 : k === PL.BUSH ? 0 : 0.27 * s }; L.l.push(p); const m = k === PL.BOULDER ? p.r : 0.6; for (let gx = Math.floor((p.x - m) / 5); gx <= Math.floor((p.x + m) / 5); gx++) for (let gz = Math.floor((p.z - m) / 5); gz <= Math.floor((p.z + m) / 5); gz++) { const q = gx * 4096 + gz; if (!L.g.has(q)) L.g.set(q, []); L.g.get(q).push(p); } };
    for (let i = 0, k = 0; k < n && i < n * 6; i++) {
      const a = R() * TAU, d = Math.sqrt(R()) * o.r * 1.1, x = sin(a) * d, z = cos(a) * d, h = this.ground(o, o.x + x, o.z + z), nn = noise((o.x + x) / 16, (o.z + z) / 16, o.seed + 6), q = R(), t = R() * 6.3, s = 0.8 + R() * 0.55, e = R(); if (h < 1.1 || (h > 1.9 && nn < 0.36)) continue;
      if (cap && hyp(o.x + x - D.tx, o.z + z - D.tz) < 27) continue; if (o.at && hyp(x - o.at.x, z - o.at.z) < o.at.r) continue; if (o.cap === 5 && d < o.r * 0.34) continue; k++; const A = (kind, hh, c = 0) => add(kind, x, h - 0.1, z, t, s, hh, c);
      if (B === 0) h < 3.2 ? (q < 0.75 ? A(0, 6.5 + e * 3) : A(2, 1.3, 1)) : q < 0.5 ? A(1, 6.5) : q < 0.72 ? A(0, 7.5 + e * 2.5) : q < 0.9 ? A(2, 1.7, 2) : A(5, 1.2);
      else if (B === 1) q < 0.82 ? A(3, 7.5) : A(5, 1.5, 1); else if (B === 2) q < 0.55 ? A(4, 5.5) : A(5, 1.6, 2);
      else if (B === 3) q < 0.42 ? A(1, 7, 3) : q < 0.68 ? A(4, 6.5, 3) : q < 0.86 ? A(2, 1.4, 3) : A(5, 1.4); else q < 0.6 ? A(1, 7, 4) : q < 0.78 ? A(2, 1.5, 4) : A(5, 1.5);
    }
    for (let i = 0, m = o.rock ? 4 : 12; i < m; i++) { const a = R() * TAU, x = sin(a), z = cos(a), e = w.edge(o, o.x + x * 9, o.z + z * 9) + R() * 3.4 - 0.4, t = R() * 6, s = 0.6 + R() * 0.8; if (cap && hyp(o.x + x * e - D.x, o.z + z * e - D.z) < 24) continue; add(PL.BOULDER, x * e, -0.75, z * e, t, s, 1.7, B === 1 ? 1 : 0); }
    return L;
  }
  around(o, x, z) { return this.plants(o).g.get(Math.floor(x / 5) * 4096 + Math.floor(z / 5)) || []; }
  gone(o, i) { return this.S[o.id]?.cut?.[i]; }
  // the highest thing you could stand on at this spot
  top(o, x, z) {
    if (!o) return -15; let h = this.ground(o, x, z); const L = this.around(o, x, z), I = this.S[o.id];
    for (const p of L) if (p.k === PL.BOULDER && !I?.cut?.[p.i]) { const d = hyp(x - p.x, z - p.z) / p.r; if (d < 1) h = Math.max(h, p.y + p.r * p.sy * Math.sqrt(1 - d * d)); }
    if (o.lm) h = Math.max(h, this.mark(o, x, z)); if (I?.b) for (const b of I.b) h = Math.max(h, topOf(b, x, z)); return h;
  }
  mark(o, x, z) { // the old places can be climbed too
    const P = (o.at ||= lmSpot(this.w, o)), X = x - o.x - P.x, Z = z - o.z - P.z; if (X * X + Z * Z > 260) return -99; const [u, v] = inn({ x: 0, z: 0, a: P.a }, X, Z), d = hyp(u, v);
    if (o.lm === 'lighthouse') return d < 1.1 ? P.y + 20 : d < 2.25 ? P.y + 16.5 : d < 3.5 ? P.y + 0.7 : -99;
    if (o.lm === 'temple') { for (let i = 2; i >= 0; i--) if (Math.abs(u) < 7.5 - i * 0.85 && Math.abs(v) < 9.5 - i * 0.85) return P.y + i * 0.55 + (i === 2 && Math.abs(u) < 1.3 && Math.abs(v + 5.4) < 1 ? 1.3 : 0); return -99; }
    if (o.lm === 'fort') { let h = -99; for (const [a, b, t, r] of [[-7, -6, 7.9, 2.7], [7, -6, 5.1, 2.7], [-7, 6, 5.9, 2.5], [7, 6, 2.9, 2.5]]) if (hyp(u - a, v - b) < r) h = P.y + t; if (h > -99) return h; const e = 0.75; if (Math.abs(v + 6) < e && Math.abs(u) < 7) return P.y + 3.5; if (Math.abs(u + 7) < e && Math.abs(v) < 6) return P.y + 3.5; if (Math.abs(u - 7) < e && Math.abs(v) < 6) return P.y + 2.1; if (Math.abs(v - 6) < e && Math.abs(u) < 7) return u < -2.2 ? P.y + 3.1 : u > 2.4 ? P.y + 1.7 : -99; return -99; }
    if (o.lm === 'arch') return Math.min(hyp(u - 9.5, v), hyp(u + 9.5, v)) < 3 ? P.y + 7 : -99; return -99;
  }
  posts(o, x, z, f) { // what you walk around, not over: trunks and columns
    const I = this.S[o.id]; for (const p of this.around(o, x, z)) if (p.r && p.k !== PL.BOULDER && !I?.cut?.[p.i]) f(p.x, p.z, p.r);
    if (o.lm === 'temple') { const P = o.at, B = { x: o.x + P.x, z: o.z + P.z, a: P.a }; if (hyp(x - B.x, z - B.z) < 13) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const q = out(B, s * 4.4, -6.4 + i * 3.2); f(q[0], q[1], 0.75); } }
  }
  // ---------------------------------------------------------------- building
  spot(o, k, x, z, a) { // where exactly it would stand
    const B = BUILD[k]; if (B.sea) { const t = Math.atan2(x - o.x, z - o.z), e = this.w.edge(o, x, z); return { k, x: o.x + sin(t) * e, z: o.z + cos(t) * e, a: t, y: 1.4 }; }
    let h = -99; for (const [u, v] of around9(B)) { const q = out({ x, z, a }, u, v); h = Math.max(h, this.ground(o, q[0], q[1])); } return { k, x, z, a, y: h - 0.12 };
  }
  why(o, k, x, z, a) { // '' when it may stand there, or what is wrong
    const B = BUILD[k], q = this.spot(o, k, x, z, a), I = this.S[o.id]; if (hyp(x - o.x, z - o.z) > o.r * 1.25 + 12) return 'far'; if (B.sea && hyp(x - q.x, z - q.z) > 9) return 'shore';
    let lo = 99, hi = -99; const P = around9(B).map(([u, v]) => out(q, u, v + (B.sea ? 4.5 : 0))); if (!B.sea) { for (const p of P) { const h = this.ground(o, p[0], p[1]); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (lo < 0.75) return 'wet'; if (hi - lo > B.slope) return 'steep'; }
    if (o.lm) { const L = (o.at ||= lmSpot(this.w, o)); if (P.some((p) => hyp(p[0] - o.x - L.x, p[1] - o.z - L.z) < L.r - 1)) return 'full'; }
    if (I?.f && hyp(I.f[0] - q.x, I.f[1] - q.z) < Math.max(B.w, B.sea ? 0 : B.d) / 2 + 0.6) return 'full';
    for (const b of I?.b || []) if (P.some((p) => inside(b, p[0], p[1], 0.5)) || around9(BUILD[b.k]).some(([u, v]) => { const p = out(b, u, v + (BUILD[b.k].sea ? 4.5 : 0)); return inside(q, p[0], p[1], 0.5); })) return 'full'; return '';
  }
  covers(q, x, z, m) { return inside(q, x, z, m); }
  under(o, q) { return this.plants(o).l.filter((p) => !this.gone(o, p.i) && inside(q, p.x, p.z, 0.4 + (p.k === PL.BOULDER ? p.r * 0.7 : 0.3))); } // what has to go first
}
const around9 = (B) => [-0.5, 0, 0.5].flatMap((u) => [-0.5, 0, 0.5].map((v) => [u * B.w, v * B.d]));
const inside = (b, x, z, m) => { const [u, v] = inn(b, x, z), B = BUILD[b.k]; return Math.abs(u) < B.w / 2 + m && Math.abs(v - (B.sea ? 4.5 : 0)) < B.d / 2 + m; };
export const STEPS = { 1: [0.95, 3.4, 4.75], 3: [1.6, 4.3, 5.4], 4: [0.85, 2.2, 3.7] }, STEP = [0.36, 0.23]; // stone steps from the door down to the ground: half width, where the landing starts and ends; one step's depth and height
export function topOf(b, x, z) {
  const [u, v] = inn(b, x, z), a = Math.abs(u), c = Math.abs(v), T = STEPS[b.k]; if (T && a < T[0] && v > T[1] + 0.2 && v < T[2] + 8.6) return b.y + 0.1 - Math.max(0, Math.ceil((v - T[2]) / STEP[0])) * STEP[1];
  if (b.k === 0) return (a < 1.8 && v > -4 && v < 13) || (a < 4 && v > 10 && v < 13) ? 1.4 : -99;
  if (b.k === 1) return a < 2.7 && c < 3.6 ? b.y + stories(b) + 2.2 * (1 - a / 2.4) : -99;
  if (b.k === 3) return a < 3.4 && c < 4.6 ? b.y + 3.4 + 2.8 * (1 - a / 3) : -99;
  if (b.k === 4) return u * u + v * v < 7.3 ? b.y + 6.6 + b.l * 0.8 : -99; return -99;
}

// ---------------------------------------------------------------- one person
export const walker = (id, pid, x, y, z, rot) => ({ id, pid, x, y, z, rot, vx: 0, vy: 0, vz: 0, st: FT.WALK, t: 0, jn: -1, jb: 0, px: x, py: y, pz: z, prot: rot });
const go = (w, st) => { w.st = st; w.t = 0; };
function facing(L, o, w, y, dx, dz) { // which way the wall is
  let nx = 0, nz = 0; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, s = sin(a), c = cos(a); if (L.top(o, w.x + s * 0.62, w.z + c * 0.62) > y + 0.5) { nx += s; nz += c; } } const l = hyp(nx, nz); if (l < 0.3) return [dx, dz]; return [nx / l, nz / l];
}
function pull(L, o, w, nx, nz) { // over the edge: hands, then knees, then up
  let d = 0.7, h = L.top(o, w.x + nx * d, w.z + nz * d); const h2 = L.top(o, w.x + nx * 1.05, w.z + nz * 1.05); if (h2 > h && h2 - w.y < 2.1) { d = 1.05; h = h2; } w.a0 = [w.x, w.y, w.z]; w.a1 = [w.x + nx * d, h, w.z + nz * d]; w.T = clamp(0.24 + (h - w.y) * 0.24, 0.3, 0.78); w.v0 = Math.min(5, hyp(w.vx, w.vz)); w.nx = nx; w.nz = nz; w.rot = Math.atan2(nx, nz); go(w, FT.PULL);
}
function climb(L, o, w, dx, dz) { const [nx, nz] = facing(L, o, w, w.y, dx, dz); w.nx = nx; w.nz = nz; w.rot = Math.atan2(nx, nz); w.vx = w.vz = w.vy = 0; go(w, FT.CLIMB); }

// i: { wx, wz: where to, in the world; run; j: how many times jump was pressed }. L: Land. hulls: ships near by, to swim around
export function stepWalker(w, i, L, dt, hulls) {
  const o = L.w.shore(w.x, w.z).o; w.t += dt; w.jb = Math.max(0, w.jb - dt); if ((i.j | 0) !== w.jn) { if (w.jn >= 0) w.jb = 0.2; w.jn = i.j | 0; }
  let ix = i.wx || 0, iz = i.wz || 0; const m0 = hyp(ix, iz); if (m0 > 1) { ix /= m0; iz /= m0; } const m = Math.min(1, m0), run = i.run && m > 0.3, H = (x, z) => L.top(o, x, z);
  if (w.st === FT.LEAVE || w.st === FT.BOARD) return; // the ship's rules move them
  if (w.st === FT.WORK) { w.vx = w.vz = 0; if (m < 0.3 && !w.jb) return; go(w, FT.WALK); }
  if (w.st === FT.PULL) {
    const k = clamp(w.t / w.T, 0, 1), A = w.a0, B = w.a1; if (!A) { go(w, FT.WALK); return; } const f = smooth(0.3, 1, k); w.x = lerp(A[0], B[0], f); w.z = lerp(A[2], B[2], f); w.y = lerp(A[1], B[1], smooth(0, 0.72, k)); w.vy = 0;
    if (k >= 1) { const v = m > 0.3 ? Math.max(2, w.v0) : 0; w.vx = w.nx * v; w.vz = w.nz * v; w.a0 = null; go(w, FT.WALK); } return;
  }
  if (w.st === FT.CLIMB) {
    const c = ix * w.nx + iz * w.nz, s = ix * w.nz - iz * w.nx, k = run ? 1.4 : 1; if (w.jb > 0) { w.jb = 0; w.vx = -w.nx * 4; w.vz = -w.nz * 4; w.vy = 5.2; w.rot = Math.atan2(-w.nx, -w.nz); go(w, FT.AIR); return; }
    w.vy = c * 2.1 * k; w.y += w.vy * dt; const sx = w.x + w.nz * s * 1.5 * dt, sz = w.z - w.nx * s * 1.5 * dt; w.vx = w.nz * s * 1.5; w.vz = -w.nx * s * 1.5; if (Math.abs(s) > 0.2 && H(sx + w.nx * 0.6, sz + w.nz * 0.6) > w.y + 0.8 && H(sx, sz) < w.y + 0.4) { w.x = sx; w.z = sz; }
    const up = Math.max(H(w.x + w.nx * 0.5, w.z + w.nz * 0.5), H(w.x + w.nx * 0.75, w.z + w.nz * 0.75)), g = H(w.x, w.z); if (g < -0.6 && w.y < 0) { w.y = 0; if (c < -0.2) go(w, FT.SWIM); return; }
    if (w.y <= g) { w.y = g; if (c < -0.2) { go(w, FT.WALK); return; } } if (up < w.y + 0.25) { go(w, FT.AIR); return; } if (c > 0.2 && up < w.y + 1.25) pull(L, o, w, w.nx, w.nz); else if (w.t > 0.3 && up > w.y + 1.25) { const n = facing(L, o, w, w.y, w.nx, w.nz); w.nx = lerp(w.nx, n[0], 0.15); w.nz = lerp(w.nz, n[1], 0.15); const l = hyp(w.nx, w.nz) || 1; w.nx /= l; w.nz /= l; w.rot = Math.atan2(w.nx, w.nz); } return;
  }
  const air = w.st === FT.AIR, swim = w.st === FT.SWIM; let sp = swim ? (run ? 3.7 : 2.3) : run ? 7 : 4.1; const g0 = H(w.x, w.z);
  if (w.st === FT.ROLL) { sp = 4.4; const s = sin(w.rot), c = cos(w.rot); ix = s; iz = c; if (w.t > T_ROLL) go(w, FT.WALK); }
  else if (!air && !swim && m > 0.05) { const up = (H(w.x + ix * 0.6, w.z + iz * 0.6) - w.y) / 0.6; if (up < 0.95) sp *= clamp(1 - Math.max(0, up - 0.2) * 0.6, 0.5, 1); if (g0 < -0.2) sp *= lerp(1, 0.5, clamp(-g0, 0, 1)); }
  const K = air ? 1.6 : swim ? 3 : run ? 7 : 10, mm = w.st === FT.ROLL ? 1 : m, q = 1 - Math.exp(-K * dt), l = hyp(ix, iz) || 1; if (!air || mm > 0.1) { w.vx += ((ix / l) * mm * sp - w.vx) * q; w.vz += ((iz / l) * mm * sp - w.vz) * q; }
  const v = hyp(w.vx, w.vz), dx = v > 0.05 ? w.vx / v : 0, dz = v > 0.05 ? w.vz / v : 0; if (m > 0.1 && w.st !== FT.ROLL && !air) w.rot = wrap(w.rot + wrap(Math.atan2(ix, iz) - w.rot) * (1 - Math.exp(-(swim ? 5 : 12) * dt)));
  if (w.st === FT.WALK && w.jb > 0) { // jump, or take hold of the wall in front
    const fx = m > 0.2 ? ix / l : sin(w.rot), fz = m > 0.2 ? iz / l : cos(w.rot); let r = -9; for (const d of [0.4, 0.7, 0.95]) r = Math.max(r, H(w.x + fx * d, w.z + fz * d) - w.y); w.jb = 0; if (r > 0.55) { r < 1.7 ? pull(L, o, w, fx, fz) : climb(L, o, w, fx, fz); return; } w.vy = 5.9; const f = run ? 7.4 : 4.4; if (m > 0.2) { w.vx = fx * f; w.vz = fz * f; } w.y += 0.02; go(w, FT.AIR); return;
  }
  // what is in the way
  let X = w.x + w.vx * dt, Z = w.z + w.vz * dt; const foot = air ? w.y + 0.3 : w.y + 0.52, lim = swim ? 0.35 : foot;
  if (v > 0.05) {
    const a = H(w.x + dx * 0.36, w.z + dz * 0.36); if (a > lim && a > g0 + 0.2) {
      const top = Math.max(a, H(w.x + dx * 0.62, w.z + dz * 0.62)), r = top - w.y, push = m > 0.3 && ix * dx + iz * dz > 0.3; if (w.st === FT.ROLL) go(w, FT.WALK);
      if (push && r < (air || swim ? 2.05 : 1.35)) { const n = facing(L, o, w, w.y, dx, dz); if (n[0] * dx + n[1] * dz > 0.45) { pull(L, o, w, dx, dz); return; } } else if (push && (run || air || swim)) { const n = facing(L, o, w, w.y, dx, dz); if (n[0] * dx + n[1] * dz > 0.6) { climb(L, o, w, dx, dz); return; } }
      const ok = (x, z) => H(x + Math.sign(x - w.x) * 0.34, z + Math.sign(z - w.z) * 0.34) <= lim || H(x, z) <= g0 + 0.2; if (ok(X, w.z)) { Z = w.z; w.vz *= 0.5; } else if (ok(w.x, Z)) { X = w.x; w.vx *= 0.5; } else { X = w.x; Z = w.z; w.vx *= 0.3; w.vz *= 0.3; }
    }
  }
  if (o) L.posts(o, X, Z, (px, pz, r) => { const ex = X - px, ez = Z - pz, d = hyp(ex, ez), R = r + 0.3; if (d < R) { const k = R / (d || 1e-3); X = px + (d ? ex : 1) * k; Z = pz + ez * k; } });
  if (hulls && w.y < 1.5) for (const s of hulls) { const S = { x: s.x, z: s.z, a: s.rot }, [u, n] = inn(S, X, Z), c = CLASSES[s.cls]; if (!c?.len || Math.abs(n) > c.len * 0.49) continue; const b = hullBeam(c, n / c.len) + 0.45; if (Math.abs(u) < b) [X, Z] = out(S, (u < 0 ? -1 : 1) * b, n); }
  w.x = X; w.z = Z; const g = H(X, Z);
  if (air) {
    w.vy -= FALL * dt; w.y += w.vy * dt; if (g < -1.05 ? w.y <= 0 : w.y <= g) { const hard = -w.vy; w.vy = 0; if (g < -1.05) { w.y = 0; w.hit = hard; go(w, FT.SWIM); w.vx *= 0.4; w.vz *= 0.4; } else { w.y = g; w.hit = hard; if (hard > 9.5 && v > 1.5) go(w, FT.ROLL); else { go(w, FT.WALK); if (hard > 9.5) w.vx = w.vz = 0; } } } return;
  }
  if (swim) { w.y += (0 - w.y) * Math.min(1, dt * 8); if (g > -0.9) go(w, FT.WALK); return; }
  if (g < 0 && g > -1.05 && w.y < 0.15) { w.vy = 0; w.y += (g - w.y) * Math.min(1, dt * 7); return; } // wading
  if (g < w.y - 0.7) { w.vy = run && w.st === FT.WALK ? 4 : 0; go(w, FT.AIR); return; } // a runner jumps off the edge by himself
  if (g < -1.05) { go(w, FT.SWIM); return; } w.vy = 0; w.y = g > w.y + 1.1 ? g : w.y + (g - w.y) * Math.min(1, dt * 20);
}

// ---------------------------------------------------------------- off the ship and back: along the deck, over the rail. Never a jump through the air from nowhere
export const wheelZ = (cls) => { const c = CLASSES[cls]; return c.g ? -c.len * 0.355 - 0.95 : -c.len * 0.35 - 0.1; };
export function deckPath(cls, st, k, sd, y0 = 0) { // k from 0 to 1. Gives x, y, z and heading in the ship's own axes
  const c = CLASSES[cls], D = DECKH[cls], z0 = wheelZ(cls) - 0.45, z1 = z0 + c.len * 0.17, b = hullBeam(c, z1 / c.len);
  if (st === FT.LEAVE) { const q = smooth(0, 0.8, k), up = smooth(0.72, 1, k), x = lerp(0, sd * (b - 0.35), q) + sd * 0.45 * up, z = lerp(z0, z1, Math.min(1, q * 1.15)); return [x, D + 0.82 * up, z, k < 0.6 ? Math.atan2(sd * b, z1 - z0) : lerp(Math.atan2(sd * b, z1 - z0), (sd * Math.PI) / 2, smooth(0.6, 0.85, k))]; }
  if (k < 0.5) { const u = k / 0.5; return [sd * (b + 0.42), lerp(y0, D + 0.55, u), z1, (-sd * Math.PI) / 2]; } const u = (k - 0.5) / 0.5, o = smooth(0, 0.3, u), w = smooth(0.2, 1, u); return [lerp(sd * (b + 0.42 - 0.9 * o), 0, w), D + lerp(0.55, 0, smooth(0.12, 0.42, u)), lerp(z1, z0, w), Math.atan2(-sd * b, u < 0.3 ? 0 : z0 - z1)];
}
export const deckTime = (cls, st) => (st === FT.LEAVE ? 0.75 + CLASSES[cls].len * 0.022 : 1.3 + DECKH[cls] * 0.35 + CLASSES[cls].len * 0.025);
export function stepDeck(w, s, dt) { // true when it is over
  w.t += dt; w.T ||= deckTime(s.cls, w.st); const k = clamp(w.t / w.T, 0, 1), [u, y, v, a] = deckPath(s.cls, w.st, k, w.sd, w.y0), [X, Z] = out({ x: s.x, z: s.z, a: s.rot }, u, v); w.x = X; w.y = y; w.z = Z; w.rot = wrap(s.rot + a); if (k < 1) return false;
  if (w.st === FT.LEAVE) { const q = s.rot + (w.sd * Math.PI) / 2; w.vx = sin(q) * 5.4 + (s.vx || 0); w.vz = cos(q) * 5.4 + (s.vz || 0); w.vy = 4.2; w.rot = wrap(q); w.jn = -1; go(w, FT.AIR); } return true;
}
export const hullGap = (s, x, z) => { const [u, n] = inn({ x: s.x, z: s.z, a: s.rot }, x, z), c = CLASSES[s.cls], t = clamp(n / c.len, -0.46, 0.46); return hyp(Math.max(0, Math.abs(u) - hullBeam(c, t)), n - t * c.len); };
export const sideOf = (s, x, z) => (inn({ x: s.x, z: s.z, a: s.rot }, x, z)[0] >= 0 ? 1 : -1);
