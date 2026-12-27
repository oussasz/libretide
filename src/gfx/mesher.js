// Mesh builder with smooth surfaces, real-size texture coordinates and one bucket per material.
import * as T from '../../vendor/three.module.min.js';
import { mulberry } from '../core.js';
import { M } from './mats.js';

const v = new T.Vector3(), q = new T.Quaternion(), e = new T.Euler(), s3 = new T.Vector3(), N3 = new T.Matrix3();
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export class Mesher {
  constructor(seed = 1) { this.B = {}; this.R = mulberry(seed); this.m = new T.Matrix4(); this.k = new T.Color(1, 1, 1); this.sway = 0; this.use('wood'); }
  use(k, hex, j = 0) { this.b = this.B[k] ||= { p: [], n: [], u: [], c: [], s: [] }; if (hex !== undefined) this.tint(hex, j); return this; }
  tint(hex, j = 0, mul = 1) { this.k.set(hex).multiplyScalar(mul * (1 + (this.R() - 0.5) * j)); return this; }
  at(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) { this.m.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), s3.setScalar(s)); return this; }
  put(p, n, u, w, k) { const b = this.b; v.set(p[0], p[1], p[2]).applyMatrix4(this.m); b.p.push(v.x, v.y, v.z); v.set(n[0], n[1], n[2]).applyMatrix3(N3.setFromMatrix4(this.m)).normalize(); b.n.push(v.x, v.y, v.z); b.u.push(u[0], u[1]); const c = k || this.k; b.c.push(c.r, c.g, c.b); b.s.push(w ?? this.sway); }
  quad(a, b, c, d, uv, n) { const N = n || nrm(cross(sub(b, a), sub(d, a))), [x, y, X, Y] = uv || [0, 0, 1, 1]; this.put(a, N, [x, y]); this.put(b, N, [X, y]); this.put(c, N, [X, Y]); this.put(a, N, [x, y]); this.put(c, N, [X, Y]); this.put(d, N, [x, Y]); return this; }
  tri(a, b, c, uv = [[0, 0], [1, 0], [1, 1]]) { const N = nrm(cross(sub(b, a), sub(c, a))); this.put(a, N, uv[0]); this.put(b, N, uv[1]); this.put(c, N, uv[2]); return this; }
  box(x, y, z, w, h, d, t = 2) { // grain runs along the longest side
    const a = x - w / 2, b = x + w / 2, c = y, f = y + h, g = z - d / 2, i = z + d / 2, o = this.R(), F = (A, B, C, D, lu, lv) => { const U = lu / t, V = lv / t; if (lv >= lu) this.quad(A, B, C, D, [o, o, o + U, o + V]); else { const n = nrm(cross(sub(B, A), sub(D, A))); this.put(A, n, [o, o]); this.put(B, n, [o, o + U]); this.put(C, n, [o + V, o + U]); this.put(A, n, [o, o]); this.put(C, n, [o + V, o + U]); this.put(D, n, [o + V, o]); } };
    F([a, f, i], [b, f, i], [b, f, g], [a, f, g], w, d); F([a, c, g], [b, c, g], [b, c, i], [a, c, i], w, d); F([a, c, i], [b, c, i], [b, f, i], [a, f, i], w, h); F([b, c, g], [a, c, g], [a, f, g], [b, f, g], w, h); F([b, c, i], [b, c, g], [b, f, g], [b, f, i], d, h); F([a, c, g], [a, c, i], [a, f, i], [a, f, g], d, h); return this;
  }
  grid(nx, ny, f, uv, dbl) { // smooth sheet; f(i/nx, j/ny) -> point
    const P = [], N = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) P.push(f(i / nx, j / ny)); const at = (i, j) => P[Math.min(ny, Math.max(0, j)) * (nx + 1) + Math.min(nx, Math.max(0, i))];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { let c = cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1))); if (Math.hypot(...c) < 1e-9) { const q = j ? j - 1 : 1; c = cross(sub(at(i + 1, q), at(i - 1, q)), sub(at(i, j + 1), at(i, j - 1))); } N.push(nrm(c)); } // at the tip of a ball the row has no width: look one row in
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const k = (j + b) * (nx + 1) + i + a; this.put(P[k], N[k], uv((i + a) / nx, (j + b) / ny, P[k]), undefined, dbl?.((i + a) / nx, (j + b) / ny)); } return this;
  }
  tube(pts, r, n = 8, t = 1.5, cap = true, close = false) { // round bar along a path
    const m = pts.length, R = (i) => (Array.isArray(r) ? r[i] : r), F = []; let L = 0, up = [0, 1, 0];
    for (let i = 0; i < m; i++) { const d = nrm(sub(pts[close ? (i + 1) % m : Math.min(m - 1, i + 1)], pts[close ? (i + m - 1) % m : Math.max(0, i - 1)])); if (Math.abs(d[1]) > 0.92) up = [0, 0, 1]; const x = nrm(cross(up, d)), y = cross(d, x); if (i) L += Math.hypot(...sub(pts[i], pts[i - 1])); F.push({ x, y, d, l: L / t }); up = y; }
    const P = (i, j) => { const a = (j / n) * Math.PI * 2, f = F[i], c = Math.cos(a), s = Math.sin(a), N = [f.x[0] * c + f.y[0] * s, f.x[1] * c + f.y[1] * s, f.x[2] * c + f.y[2] * s], k = R(i); return [[pts[i][0] + N[0] * k, pts[i][1] + N[1] * k, pts[i][2] + N[2] * k], N, [(j / n) * Math.max(0.25, (R(0) * 6.28) / t), f.l]]; };
    for (let i = 0; i < (close ? m : m - 1); i++) for (let j = 0; j < n; j++) { const a = P(i, j), b = P(i, j + 1), c = P((i + 1) % m, j + 1), d = P((i + 1) % m, j); for (const k of [a, b, c, a, c, d]) this.put(...k); }
    if (cap && !close) for (const [i, s] of [[0, -1], [m - 1, 1]]) { if (R(i) < 0.02) continue; const N = F[i].d.map((k) => k * s); for (let j = 0; j < n; j++) { const a = P(i, j), b = P(i, j + 1); this.put(pts[i], N, [0.5, 0.5]); this.put(s > 0 ? a[0] : b[0], N, [0.5 + R(i) / t, 0.5]); this.put(s > 0 ? b[0] : a[0], N, [0.5, 0.5 + R(i) / t]); } } return this;
  }
  bar(a, b, r0, r1 = r0, n = 8, t) { return this.tube([a, b], [r0, r1], n, t); }
  ring(x, y, z, R, r, n = 14, k = 5, ax = 'y') { return this.tube(Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a) * R, s = Math.sin(a) * R; return ax === 'y' ? [x + c, y, z + s] : ax === 'z' ? [x + c, y + s, z] : [x, y + c, z + s]; }), r, k, 1, false, true); }
  lathe(x, y, z, prof, n = 14, t = 1.5) { const m = prof.length - 1; return this.grid(n, m, (u, w) => { const [r, h] = prof[Math.round(w * m)], a = -u * Math.PI * 2; return [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r]; }, (u, w) => [(u * prof[1][0] * 6.28) / t, prof[Math.round(w * m)][1] / t]); }
  ball(x, y, z, rx, ry = rx, rz = rx, n = 10, m = 7) { return this.grid(n, m, (u, w) => { const a = -u * Math.PI * 2, b = (w - 0.5) * Math.PI, c = Math.cos(b); return [x + Math.cos(a) * c * rx, y + Math.sin(b) * ry, z + Math.sin(a) * c * rz]; }, (u, w) => [u * 2, w]); }
  build() { const o = {}; for (const [k, b] of Object.entries(this.B)) { if (!b.p.length) continue; const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3)); if (/palm|leaf|spruce/.test(k)) g.setAttribute('sway', new T.Float32BufferAttribute(b.s, 1)); o[k] = g; } this.B = {}; return o; }
  group(opt = {}) { const G = new T.Group(); for (const [k, g] of Object.entries(this.build())) { const m = new T.Mesh(g, (opt.swap && opt.swap[k]) || M[k]); m.castShadow = opt.cast !== false && k !== 'glass'; m.receiveShadow = true; m.name = k; if (opt.under?.includes(k)) m.layers.enable(1); G.add(m); } return G; }
}

// A living tube (tentacle, serpent): re-laid along a moving path every frame
export class Limb {
  constructor(seg, n, mat, top, under, uvk = 6) {
    this.seg = seg; this.n = n; const g = (this.g = new T.BufferGeometry()), c = seg * (n + 1), ix = [], uv = [], col = [], A = new T.Color(top), B = new T.Color(under); this.p = new Float32Array(c * 3); this.N = new Float32Array(c * 3);
    for (let i = 0; i < seg; i++) for (let j = 0; j <= n; j++) { uv.push((j / n) * 1.5, (i / seg) * uvk); const k = Math.max(0, -Math.sin((j / n) * Math.PI * 2)), q = k > 0.35 ? (i & 1 ? 1 : 0.72) : 0; const C = A.clone().lerp(B, q); col.push(C.r, C.g, C.b); }
    for (let i = 0; i < seg - 1; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
    g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.BufferAttribute(this.N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(ix); this.mesh = new T.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.layers.enable(1);
  }
  lay(pt, rad) {
    const P = Array.from({ length: this.seg }, (_, i) => pt(i)); let up = [0, 1, 0], o = 0;
    for (let i = 0; i < this.seg; i++) { const d = nrm(sub(P[Math.min(this.seg - 1, i + 1)], P[Math.max(0, i - 1)])); const x = nrm(cross(up, d)), y = cross(d, x), r = rad(i); up = nrm([y[0], y[1] + 0.02, y[2]]); for (let j = 0; j <= this.n; j++) { const a = (j / this.n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nx = x[0] * c + y[0] * s, ny = x[1] * c + y[1] * s, nz = x[2] * c + y[2] * s; this.p[o] = P[i][0] + nx * r; this.p[o + 1] = P[i][1] + ny * r; this.p[o + 2] = P[i][2] + nz * r; this.N[o] = nx; this.N[o + 1] = ny; this.N[o + 2] = nz; o += 3; } }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
}
