// Solid decks: what stands where on a ship, and how her people find their way between it all.
// Ship space: x+ port, z+ bow. No Three.js here, so the tests can run it.
import { CLASSES, slotCount, slotKind, slotPos, hullBeam } from '../data.js';
import { clamp, damp, lerpAngle, wrap } from '../core.js';

export const BODY = 0.56, SLIM = 0.34; // room between two people: walking, and squeezing past with a shoulder first
const FEET = 0.2;
export const STEP = 0.18; // one tread of the ladder to the quarterdeck
export const fold = (c) => [0.6, 0.8, 1, 1.15][c.g]; // what stands amidships is built to the size of the ship
export const gunAt = (cls, p) => { const c = CLASSES[cls], hb = hullBeam(c, p.z / c.len); return p.side ? { x: p.side * (hb - 0.5), z: p.z } : p.z > 0 || !c.g ? { x: 0, z: p.z - (p.z < 0 ? 0.7 : 0) } : { x: hb * 0.45, z: -c.len * 0.5 + 0.75 }; };
export const gunSize = (cls, m) => { const g = CLASSES[cls].g; return (m === 'heavy' ? 1.35 : m === 'chaser' ? 0.95 : 1.05) * (g ? 0.97 + g * 0.05 : 0.84); };
export const paddleZ = (cls) => { const r = ((CLASSES[cls].rows - 1) / 2) | 0; return (slotPos(cls, r * 3).z + slotPos(cls, r * 3 + 3).z) / 2; }; // paddle wheels turn between two gun ports
export const wheelAt = (cls) => { const c = CLASSES[cls]; return c.g ? -c.len * 0.355 - 0.95 : -c.len * 0.35 - 0.1; };
export const ladderAt = (cls) => Math.max(0.9, hullBeam(CLASSES[cls], -0.3) - 0.5 - [0, 1.3, 1.45, 1.5][CLASSES[cls].g] - 0.42);

// a map of free and taken floor. qd: how high the quarterdeck stands, clut: [x, z, radius] of loose things
export function deckMap(cls, fit, broken, qd, clut = []) {
  const c = CLASSES[cls], u = 0.13 + c.g * 0.03, X0 = c.beam * 0.5, Z0 = c.len * 0.5, nx = Math.ceil((X0 * 2) / u), nz = Math.ceil((Z0 * 2) / u), b = new Uint8Array(nx * nz), zq = -c.len * 0.355, lx = ladderAt(cls), n = Math.ceil(qd / 0.26), foot = zq + 0.1 + n * STEP;
  const box = (x, z, w, d, r = FEET) => { for (let j = Math.max(0, Math.floor((z - d - r + Z0) / u)); j < nz && j * u - Z0 < z + d + r; j++) for (let i = Math.max(0, Math.floor((x - w - r + X0) / u)); i < nx && i * u - X0 < x + w + r; i++) { const a = Math.max(0, Math.abs((i + 0.5) * u - X0 - x) - w), e = Math.max(0, Math.abs((j + 0.5) * u - Z0 - z) - d); if (a * a + e * e < r * r) b[j * nx + i] = 1; } }, M = { cls, u, nx, nz, X0, Z0, b, zq, lx, foot, qd, hatch: [] };
  for (let j = 0; j < nz; j++) { const z = (j + 0.5) * u - Z0, e = hullBeam(c, z / c.len) - 0.17 - FEET - 0.04; for (let i = 0; i < nx; i++) if (Math.abs((i + 0.5) * u - X0) > e || z < -Z0 + 0.5 || z > Z0 * 0.86) b[j * nx + i] = 1; }
  if (qd) { const w = Math.max(0.1, (lx - 0.44)), e = lx + 0.44; box(0, zq, w, 0.07); for (const q of [1, -1]) { box(q * (e + 3), zq, 3, 0.07); for (const k of [-0.44, 0.44]) box(q * (lx + k), (zq + foot) / 2 - 0.12, 0.01, Math.max(0.05, (foot - zq) / 2 - 0.16)); } }
  const hz = wheelAt(cls); box(0, hz, 0.64, 0.05); if (c.g) box(0, hz + 0.46, 0.3, 0.15);
  for (let i = 0; i < slotCount(cls); i++) {
    const m = fit[i], p = slotPos(cls, i), k = slotKind(cls, i), f = fold(c), out = broken?.[i];
    if (!m) { if (k === 'm') M.hatch.push(p.z); continue; }
    if (m === 'mast') box(0, p.z, 0.02, 0.02, 0.24 + c.g * 0.05 + FEET); else if (out) box(p.x * 0.9, p.z, 0.4, 0.5, 0.05);
    else if (m === 'cannon' || m === 'heavy' || m === 'chaser') { const g = gunAt(cls, p), s = gunSize(cls, m), r = p.side ? 1 : 0; r ? box(g.x - p.side * 0.25 * s, g.z, 0.68 * s, 0.38 * s) : box(g.x, g.z - Math.sign(p.z) * 0.25 * s, 0.38 * s, 0.68 * s); }
    else if (m === 'hold') box(0, p.z, 0.92 * f, 0.84 * f); else if (m === 'quarters') box(0, p.z, 1.05 * f, 0.95 * f); else if (m === 'mortar' || m === 'rockets') box(0, p.z, 0.95 * f, 0.95 * f); else if (m === 'engine') box(0, p.z, 1.0 * f, 1.05 * f); else if (m === 'workshop') { box(0, p.z, 0.9 * f, 0.42 * f); for (const a of [1, -1]) for (const e of [1, -1]) box(a * 1.05 * f, p.z + e * 0.95 * f, 0.03, 0.03, 0.14); }
  }
  if (c.steam) box(0, paddleZ(cls), 0.62, 0.62);
  for (const [x, z, r] of clut) box(x, z, 0.01, 0.01, r + FEET * 0.7);
  M.seen = new Int32Array(nx * nz).fill(-1); M.from = new Int32Array(nx * nz); M.q = new Int32Array(nx * nz); return M;
}
const cell = (M, x, z) => clamp(Math.floor((z + M.Z0) / M.u), 0, M.nz - 1) * M.nx + clamp(Math.floor((x + M.X0) / M.u), 0, M.nx - 1);
const at = (M, k) => [((k % M.nx) + 0.5) * M.u - M.X0, (((k / M.nx) | 0) + 0.5) * M.u - M.Z0];
export const free = (M, x, z) => !M.b[cell(M, x, z)];
// how much higher than the plain deck the floor is here: the ladder, and hatch gratings
export function rise(M, x, z) {
  if (M.qd && z > M.zq && z < M.foot && Math.abs(Math.abs(x) - M.lx) < 0.5) return M.qd * clamp((M.foot - z) / (M.foot - M.zq - 0.05), 0, 1);
  for (const h of M.hatch) { const e = Math.max(Math.abs(x), Math.abs(z - h)); if (e < 0.95) return 0.18 * clamp((0.95 - e) / 0.18, 0, 1); } return 0;
}
// nearest free floor to a wish that nobody else (taken: [x, z]...) has claimed
export function spot(M, x, z, taken = [], room = 0.74) {
  let best = null, bd = 1e9; const R = Math.ceil(3.4 / M.u), ci = Math.floor((x + M.X0) / M.u), cj = Math.floor((z + M.Z0) / M.u);
  for (let j = Math.max(0, cj - R); j <= Math.min(M.nz - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(M.nx - 1, ci + R); i++) { const k = j * M.nx + i; if (M.b[k]) continue; const [a, e] = at(M, k), d = (a - x) ** 2 + (e - z) ** 2; if (d >= bd || taken.some((q) => (q[0] - a) ** 2 + (q[1] - e) ** 2 < room * room)) continue; bd = d; best = [a, e]; }
  return best;
}
const clear = (M, a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (M.u * 0.5)); for (let i = 1; i < n; i++) if (!free(M, a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false; return true; };
// a way across the deck, corners cut. When there is none, it ends at the closest place that can be reached.
export function way(M, x, z, tx, tz, busy = []) {
  const { nx, nz, b, seen, from, q } = M, id = (M.run = (M.run || 0) + 1), t = cell(M, tx, tz), [gx, gz] = at(M, t); let s = cell(M, x, z), h = 0, e = 0, best, bd = 1e9; if (b[s]) { const f = spot(M, x, z); if (!f) return []; s = cell(M, ...f); }
  const no = new Set(); for (const [a, c] of busy) { const r = Math.ceil(0.42 / M.u), k = cell(M, a, c); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) no.add(k + j * nx + i); }
  q[e++] = s; seen[s] = id; from[s] = -1; best = s;
  while (h < e) { const k = q[h++], i = k % nx, j = (k / nx) | 0, d = (((i + 0.5) * M.u - M.X0) - gx) ** 2 + (((j + 0.5) * M.u - M.Z0) - gz) ** 2; if (d < bd) { bd = d; best = k; if (k === t) break; }
    for (let m = 0; m < 8; m++) { const a = i + [1, -1, 0, 0, 1, 1, -1, -1][m], c = j + [0, 0, 1, -1, 1, -1, 1, -1][m]; if (a < 0 || c < 0 || a >= nx || c >= nz) continue; const o = c * nx + a; if (seen[o] === id || b[o] || no.has(o) || (m > 3 && (b[j * nx + a] || b[c * nx + i]))) continue; seen[o] = id; from[o] = k; q[e++] = o; } }
  const P = []; for (let k = best; k >= 0; k = from[k]) P.push(at(M, k)); P.reverse(); const L = []; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 60); while (j > i + 1 && !clear(M, P[i], P[j])) j--; L.push(P[j]); i = j; } return L;
}

// One moment on deck. W: people {x, z, a}, wish: where each wants to be [x, z, facing, hurry], guest: someone crossing over
export function walk(M, W, wish, dt, guest) {
  const n = wish.length, step = Math.min(dt, 0.05); let paths = 2;
  for (let i = 0; i < n; i++) {
    const w = W[i], g = wish[i], key = Math.round(g[0] * 5) + ',' + Math.round(g[1] * 5); if (g[4]) { w.x = g[0]; w.z = g[1]; w.a = g[2]; w.go = [w.x, w.z]; w.v = 0; w.key = key; w.L = null; continue; } // the helm does not wander
    if (w.key !== key) { const T = []; for (let j = 0; j < n; j++) if (j !== i && W[j].go) T.push(W[j].go); const f = spot(M, g[0], g[1], T) || [w.x ?? 0, w.z ?? 0]; w.key = key; w.go = f; w.L = null; w.wait = 0; w.tried = 0; if (w.x === undefined) { w.x = f[0]; w.z = f[1]; w.a = g[2]; } }
    if (!free(M, w.x, w.z)) { const f = spot(M, w.x, w.z); if (f) { const k = Math.min(1, dt * 6); w.x += (f[0] - w.x) * k; w.z += (f[1] - w.z) * k; } }
    let D = Math.hypot(w.go[0] - w.x, w.go[1] - w.z), sp = 0, dx = 0, dz = 0;
    if (D > 0.16 && !w.L && paths > 0) { paths--; w.L = way(M, w.x, w.z, w.go[0], w.go[1], w.tried ? W.filter((o, j) => j < n && o !== w && !(o.v > 0.2)).map((o) => [o.x, o.z]) : []); if (!w.L.length) w.go = [w.x, w.z]; else { const l = w.L.at(-1); if (Math.hypot(l[0] - w.go[0], l[1] - w.go[1]) > 0.3) w.go = l; } }
    while (w.L?.length && Math.hypot(w.L[0][0] - w.x, w.L[0][1] - w.z) < (w.L.length > 1 ? 0.14 : 0.08)) w.L.shift();
    if (w.L && !w.L.length) w.L = null;
    if (w.L && D > 0.1) { const q = w.L[0], d = Math.hypot(q[0] - w.x, q[1] - w.z) || 1; dx = (q[0] - w.x) / d; dz = (q[1] - w.z) / d; sp = Math.min(g[3], 0.35 + D * 1.6);
      for (let j = 0; j < n; j++) { if (j === i) continue; const o = W[j], ex = o.x - w.x, ez = o.z - w.z, e = Math.hypot(ex, ez); if (e > 1.25 || e < 1e-4) continue; const f = (ex * dx + ez * dz) / e; if (f < 0.35) continue; const s = ex * dz - ez * dx > 0.02 ? 1 : -1, k = (1.25 - e) * 1.1 * f, sx = -dz * s, sz = dx * s; if (free(M, w.x + (dx + sx * k) * 0.25, w.z + (dz + sz * k) * 0.25)) { dx += sx * k; dz += sz * k; } if (o.v > 0.2 && (o.vx || 0) * dx + (o.vz || 0) * dz > 0) sp = Math.min(sp, Math.max(0.15, o.v * 0.9 + (e - 0.7))); else sp *= clamp((e - 0.3) / 0.6, 0.35, 1); } // keep behind, or go round
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    w.v = damp(w.v || 0, sp, sp ? 5 : 12, dt); if (w.v < 0.03) w.v = 0; w.vx = dx * w.v; w.vz = dz * w.v; w.ox = w.x; w.oz = w.z;
    const mx = w.vx * step, mz = w.vz * step; if (free(M, w.x + mx, w.z + mz)) { w.x += mx; w.z += mz; } else if (free(M, w.x + mx, w.z)) w.x += mx; else if (free(M, w.x, w.z + mz)) w.z += mz;
  }
  const push = (w, x, z) => { if (free(M, w.x + x, w.z + z)) { w.x += x; w.z += z; return; } if (free(M, w.x + x, w.z)) w.x += x; else if (free(M, w.x, w.z + z)) w.z += z; };
  for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) { const a = W[i]; if (guest) { const d = Math.hypot(a.x - guest[0], a.z - guest[1]) || 0.01; if (d < 0.6 && !wish[i][4]) push(a, ((a.x - guest[0]) / d) * (0.6 - d), ((a.z - guest[1]) / d) * (0.6 - d)); }
    for (let j = i + 1; j < n; j++) { const o = W[j]; let x = a.x - o.x, z = a.z - o.z, d = Math.hypot(x, z); const R = Math.max(SLIM, BODY - Math.max(a.sq || 0, o.sq || 0) * (BODY - SLIM)); if (d >= R) continue; if (d < 1e-3) { x = i & 1 ? 1 : -1; z = 0.3; d = 1.04; } const k = Math.min(R - Math.min(d, R), 0.2), ma = wish[i][4] ? 0 : a.v > 0.1 ? 1 : 0.35, mo = wish[j][4] ? 0 : o.v > 0.1 ? 1 : 0.35, m = ma + mo || 1; push(a, (x / d) * k * (ma / m), (z / d) * k * (ma / m)); push(o, (-x / d) * k * (mo / m), (-z / d) * k * (mo / m)); } }
  for (let i = 0; i < n; i++) {
    const w = W[i], g = wish[i]; if (g[4]) continue; const real = Math.hypot(w.x - w.ox, w.z - w.oz) / step, want = w.L && w.v > 0.2;
    w.wait = want && real < w.v * 0.45 ? (w.wait || 0) + dt : Math.max(0, (w.wait || 0) - dt * 2); w.sq = damp(w.sq || 0, w.wait > 0.35 ? 1 : 0, w.wait > 0.35 ? 4 : 1.6, dt);
    if (w.wait > 1.6 && w.tried < 1) { w.tried = 1; w.L = null; w.wait = 0.5; } else if (w.wait > 3.2) { w.go = [w.x, w.z]; w.L = null; w.wait = 0; w.tried = 0; } // someone is in the way for good: stay here
    else if (!w.L && !w.v && Math.hypot(w.go[0] - w.x, w.go[1] - w.z) > 0.45) w.go = [w.x, w.z];
    w.mv = w.v > 0.3 && real > 0.12; w.real = damp(w.real || 0, w.mv ? Math.min(real, w.v) : 0, 10, dt); w.a = lerpAngle(w.a ?? g[2], w.mv ? Math.atan2(w.vx, w.vz) + (w.sq > 0.4 ? 0.8 : 0) : g[2], Math.min(1, dt * (w.mv ? 6 : 3.5))); void wrap;
  }
}
