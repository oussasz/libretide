// Islands: sand, jungle, cliffs, harbour towns. Built when the camera comes near, dropped when it leaves.
import * as T from '../../vendor/three.module.min.js';
import { Mesher } from './mesher.js';
import { M, TEX, dress } from './mats.js';
import { flagGeo, waveFlag, flagMat } from './flags.js';
import { lookOf, POSE } from './people.js';
import { clamp, noise, smooth, fbm } from '../core.js';
export { flagGeo, waveFlag };

// sand, ground, rock tints; g = ground picture (0 undergrowth, 1 sand-like: snow or ash)
const PAL = [
  { s: [0.7, 0.66, 0.58], g: [0.52, 0.5, 0.42], r: [1.05, 1, 0.94], k: 0 }, { s: [0.62, 0.7, 0.78], g: [1.5, 1.68, 1.95], r: [0.95, 1.05, 1.2], k: 1 }, { s: [0.13, 0.12, 0.125], g: [0.17, 0.15, 0.145], r: [0.4, 0.36, 0.36], k: 1 }, { s: [0.36, 0.36, 0.29], g: [0.44, 0.42, 0.34], r: [0.72, 0.78, 0.72], k: 0 }, { s: [0.58, 0.56, 0.5], g: [0.44, 0.46, 0.4], r: [0.8, 0.84, 0.9], k: 0 },
];
const TM = [];
const ground = (b) => TM[b] ||= dress(new T.MeshStandardMaterial({ roughness: 0.95 }), {
  key: 'gnd', wet: 1, uniforms: { tSand: { value: TEX.sand }, tGr: { value: TEX.grass }, tRo: { value: TEX.rock }, uS: { value: new T.Vector3(...PAL[b].s) }, uG: { value: new T.Vector3(...PAL[b].g) }, uR: { value: new T.Vector3(...PAL[b].r) }, uK: { value: PAL[b].k } },
  vpars: 'attribute vec4 sp; varying vec4 vSp; varying vec3 vNw;', vert: 'vSp = sp; vNw = normal;', fpars: 'varying vec4 vSp; varying vec3 vNw; uniform sampler2D tSand, tGr, tRo; uniform vec3 uS, uG, uR; uniform float uK;',
  frag: `vec2 p_ = vWp.xz; vec3 sa_ = texture2D(tSand, p_ / 8.3).rgb, sb_ = mix(sa_, texture2D(tSand, p_ / 31.0).rgb, 0.4) * uS; vec3 ga_ = mix(texture2D(tGr, p_ / 12.0).rgb, texture2D(tGr, mat2(0.8, 0.6, -0.6, 0.8) * p_ / 29.0).rgb, 0.45); vec3 gg_ = mix(ga_, vec3(dot(mix(sa_, sb_, 0.3), vec3(0.4))), uK) * uG;
    vec3 aw_ = pow(abs(vNw), vec3(3.0)); aw_ /= aw_.x + aw_.y + aw_.z; vec3 ro_ = (texture2D(tRo, vWp.zy / 9.0).rgb * aw_.x + texture2D(tRo, vWp.xz / 9.0).rgb * aw_.y + texture2D(tRo, vWp.xy / 9.0).rgb * aw_.z); float lr_ = dot(ro_, vec3(0.7)), lg_ = dot(ga_, vec3(0.9)); ro_ *= uR;
    float kr_ = smoothstep(0.32, 0.68, vSp.z + (0.35 - lr_) * 0.5), kg_ = smoothstep(0.3, 0.7, vSp.y + (lg_ - 0.12) * 0.9); diffuseColor.rgb = mix(mix(sb_, gg_, kg_), ro_, kr_); diffuseColor.rgb *= vSp.x;`,
  rough: 'totalEmissiveRadiance += vec3(5.0, 1.15, 0.12) * vSp.w * (0.35 + 0.9 * smoothstep(0.16, 0.05, lr_));',
});

function terrain(w, o) {
  const cs = o.rock ? clamp(o.r / 7, 0.7, 1.6) : clamp(o.r / 26, 1.5, 3), R = o.r * 1.16 + 12, n = Math.ceil((R * 2) / cs), m = n + 1, P = new Float32Array(m * m * 3), Sp = new Float32Array(m * m * 4), E = new Float32Array(m * m), ix = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const q = j * m + i, x = o.x - R + i * cs, z = o.z - R + j * cs, e = (E[q] = w.edge(o, x, z) - Math.hypot(x - o.x, z - o.z)); let h = w.height(o, x, z); if (e > 0 && o.cap === undefined) h += (fbm(x / 7, z / 7, o.seed + 2) - 0.5) * Math.min(e * 0.35, o.rock ? o.r * 0.32 : 2.2); P[q * 3] = x - o.x; P[q * 3 + 1] = h; P[q * 3 + 2] = z - o.z; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * m + i, b = a + 1, c = a + m, d = c + 1; if (Math.max(E[a], E[b], E[c], E[d]) < -17) continue; (i + j) & 1 ? ix.push(a, c, b, b, c, d) : ix.push(a, c, d, a, d, b); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals(); const N = g.attributes.normal.array;
  for (let q = 0; q < m * m; q++) { const x = P[q * 3], h = P[q * 3 + 1], z = P[q * 3 + 2], ny = N[q * 3 + 1], v = noise(x / 9 + 50, z / 9, o.seed + 3), d = Math.hypot(x, z) / o.r; let gr = smooth(1.3 + v * 1.6, 2.6 + v * 1.8, h), ro = smooth(0.86, 0.68, ny + (v - 0.5) * 0.12), lava = 0, ao = 0.86 + v * 0.22; if (o.rock) { ro = o.biome === 1 ? 0 : 1; gr = o.biome === 1 ? 1 : 0; if (o.biome === 1) { gr = smooth(-0.6, 0.6, h); ro = smooth(0.7, 0.4, ny) * 0.7; } } if (o.cap === 5 && d < 0.2) { lava = smooth(0.17, 0.1, d) + smooth(0.62, 0.75, noise(x / 3, z / 3, 4)) * 0.3; ro = 1; } if (h < -0.5 && !o.rock) { gr = 0; ro *= 0.3; } Sp[q * 4] = ao; Sp[q * 4 + 1] = gr; Sp[q * 4 + 2] = ro; Sp[q * 4 + 3] = lava; }
  g.setAttribute('sp', new T.BufferAttribute(Sp, 4)); return g;
}

const up = [0, 1, 0];
function card(g, c, ax, ay, w, h, sw, n) { // a leaf picture: c = foot, ay = direction to the tip, ax = across
  const a = [c[0] - ax[0] * w, c[1] - ax[1] * w, c[2] - ax[2] * w], b = [c[0] + ax[0] * w, c[1] + ax[1] * w, c[2] + ax[2] * w], d = [ay[0] * h, ay[1] * h, ay[2] * h], C = [b[0] + d[0], b[1] + d[1], b[2] + d[2]], D = [a[0] + d[0], a[1] + d[1], a[2] + d[2]]; g.put(a, n, [0, 0], sw * 0.4); g.put(b, n, [1, 0], sw * 0.4); g.put(C, n, [1, 1], sw); g.put(a, n, [0, 0], sw * 0.4); g.put(C, n, [1, 1], sw); g.put(D, n, [0, 1], sw);
}
const trunk = (g, pts, r, hex, j = 0.2) => { g.use('wood').tint(hex, j, 2); g.tube(pts, r, 6, 1.4, false); };
function palm(g, h) {
  const R = g.R, b = (R() - 0.5) * h * 0.55, c = (R() - 0.5) * h * 0.55; trunk(g, [[0, -0.5, 0], [b * 0.12, h * 0.33, c * 0.12], [b * 0.45, h * 0.68, c * 0.45], [b, h, c]], [0.26, 0.18, 0.15, 0.13], '#7d6a50'); g.use('palm'); const n = 11 + ((R() * 4) | 0), a0 = R() * 6;
  for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283 * 1.62, s = Math.sin(a), q = Math.cos(a), L = h * (0.46 + R() * 0.16), W = L * 0.36, lift = 0.75 - (i / n) * 1.05, S = 4, P = []; for (let k = 0; k <= S; k++) { const e = k / S, r = L * (e - e * e * 0.12), y = h + 0.1 + L * (lift * e * 0.55 - e * e * (0.5 + (i / n) * 0.35)); P.push([b + s * r, y, c + q * r, e]); } g.k.setRGB(0.7 + R() * 0.35, 0.72 + R() * 0.2, 0.45 + R() * 0.25);
    for (let k = 0; k < S; k++) { const A = P[k], B = P[k + 1]; for (const e of [1, -1]) { const o = (p, d) => [p[0] + q * W * e * d, p[1] - W * 0.38 * d, p[2] - s * W * e * d], nn = [s * 0.25 + q * e * 0.35, 0.85, q * 0.25 - s * e * 0.35], u = 0.5 + e * 0.5, V = [[o(A, 0), [0.5, A[3]], A[3]], [o(A, 1), [u, A[3]], A[3]], [o(B, 1), [u, B[3]], B[3]], [o(B, 0), [0.5, B[3]], B[3]]]; for (const t of e > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) g.put(V[t][0], nn, V[t][1], 0.25 + V[t][2] * 0.9); } } }
}
function leafy(g, h, k = [1, 1, 1], n = 20, r = 0.42) {
  const R = g.R; trunk(g, [[0, -0.6, 0], [(R() - 0.5) * 0.4, h * 0.3, (R() - 0.5) * 0.4], [(R() - 0.5) * 0.7, h * 0.62, (R() - 0.5) * 0.7]], [0.3, 0.22, 0.14], '#6b5a46'); g.use('leaf'); const rr = h * r, cy = h * 0.68;
  for (let i = 0; i < n; i++) { const a = i * 2.4 + R() * 0.5, v = 1 - (i / n) * 1.25, q = Math.sqrt(Math.max(0, 1 - v * v)), N = [Math.sin(a) * q, v, Math.cos(a) * q], c = [N[0] * rr * 0.72, cy + N[1] * rr * 0.62, N[2] * rr * 0.72], s = rr * (0.62 + R() * 0.3), t = R() * 6.3, m = [N[0] * 0.6 + (R() - 0.5) * 0.7, Math.max(0.35, N[1] + 0.35), N[2] * 0.6 + (R() - 0.5) * 0.7], l = Math.hypot(...m); m.forEach((x, j) => (m[j] = x / l)); let ax = [Math.cos(t), 0, Math.sin(t)]; const d = ax[0] * m[0] + ax[2] * m[2]; ax = [ax[0] - m[0] * d, -m[1] * d, ax[2] - m[2] * d]; const al = Math.hypot(...ax); ax = ax.map((x) => x / al); const ay = [m[1] * ax[2] - m[2] * ax[1], m[2] * ax[0] - m[0] * ax[2], m[0] * ax[1] - m[1] * ax[0]], sh = 0.3 + 0.42 * clamp(v * 0.6 + 0.5, 0, 1); g.k.setRGB(k[0] * sh * (0.85 + R() * 0.4), k[1] * sh * (0.9 + R() * 0.2), k[2] * sh * (0.7 + R() * 0.4)); card(g, c.map((x, j) => x - ay[j] * s), ax, ay, s, s * 2, 0.35, N); }
}
function bush(g, r, k) { const R = g.R; g.use('leaf'); for (let i = 0; i < 5; i++) { const a = i * 2.4, q = i ? 0.55 : 0, x = Math.sin(a) * r * q, z = Math.cos(a) * r * q, t = R() * 6, s = r * (0.7 + R() * 0.3), ax = [Math.cos(t), (R() - 0.5) * 0.3, Math.sin(t)], ay = [-Math.sin(t), 0.25, Math.cos(t)], sh = 0.42 + R() * 0.25; g.k.setRGB(k[0] * sh, k[1] * sh, k[2] * sh); card(g, [x - ay[0] * s, r * 0.35 + (i ? 0 : r * 0.3) - ay[1] * s, z - ay[2] * s], ax, ay, s, s * 2, 0.12, [x / r * 0.6, 0.8, z / r * 0.6]); } }
function spruce(g, h, k = [1, 1, 1]) { const R = g.R; trunk(g, [[0, -0.6, 0], [0, h * 0.95, 0]], [0.24, 0.04], '#4a3a2e'); g.use('spruce'); for (let l = 0; l < 7; l++) { const e = l / 6, y = h * (0.14 + e * 0.76), L = h * (0.36 - e * 0.28), n = 8 - Math.round(e * 3), a0 = R() * 6; for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283, s = Math.sin(a), c = Math.cos(a), sh = 0.7 + e * 0.4 + R() * 0.15; g.k.setRGB(k[0] * sh, k[1] * sh, k[2] * sh); card(g, [0, y, 0], [c, 0, -s], [s * 0.93, -0.32 + e * 0.35, c * 0.93], L * 0.5, L * 1.05, 0.12, [s * 0.5, 0.85, c * 0.5]); } } }
function dead(g, h, hex = '#3a332e') { const R = g.R; trunk(g, [[0, -0.5, 0], [(R() - 0.5) * 0.5, h * 0.45, (R() - 0.5) * 0.5], [(R() - 0.5) * h * 0.25, h, (R() - 0.5) * h * 0.25]], [0.28, 0.17, 0.03], hex, 0.3); for (let i = 0; i < 6; i++) { const a = R() * 6.3, y = h * (0.3 + R() * 0.5), l = h * (0.2 + R() * 0.25), s = Math.sin(a), c = Math.cos(a); g.tube([[0, y, 0], [s * l * 0.5, y + l * 0.25, c * l * 0.5], [s * l, y + l * (0.4 + R() * 0.4), c * l]], [0.1, 0.06, 0.015], 4, 1.4, false); } }
function boulder(g, r, k) { const s = (g.R() * 1e4) | 0, sy = 0.65 + g.R() * 0.5; g.use('rock'); g.k.setRGB(...k); g.grid(11, 7, (u, w) => { const a = -u * 6.2832, b = (w - 0.5) * Math.PI, c = Math.cos(b), x = Math.cos(a) * c, y = Math.sin(b), z = Math.sin(a) * c, q0 = noise(x * 1.7 + 9, z * 1.7 + y * 2.1 + 9, s), n = 0.42 + 0.95 * Math.round(q0 * 5) / 5 * 0.55 + 0.5 * q0; return [x * r * n, y * r * n * sy, z * r * n]; }, (u, w) => [u * r * 1.2, w * r * 0.7]); }

function plants(g, w, o) {
  const B = o.biome, R = g.R, cap = o.cap !== undefined, D = cap && w.dock(o), P = PAL[B], n = o.rock ? 0 : Math.min(250, Math.round(o.r * o.r * 0.085 * [1, 0.7, 0.4, 0.8, 1][B])), rk = P.r;
  for (let i = 0, k = 0; k < n && i < n * 6; i++) {
    const a = R() * 6.283, d = Math.sqrt(R()) * o.r * 1.1, x = o.x + Math.sin(a) * d, z = o.z + Math.cos(a) * d, h = w.height(o, x, z), nn = noise(x / 16, z / 16, o.seed + 6); if (h < 1.1 || (h > 1.9 && nn < 0.36)) continue;
    if (cap && Math.hypot(x - D.tx, z - D.tz) < 27) continue; if (o.cap === 5 && d < o.r * 0.34) continue;
    k++; g.at(x - o.x, h - 0.1, z - o.z, R() * 6.3, 0.8 + R() * 0.55); const q = R();
    if (B === 0) h < 3.2 ? (q < 0.75 ? palm(g, 6.5 + R() * 3) : bush(g, 1.3, [1, 1, 0.8])) : q < 0.5 ? leafy(g, 6.5) : q < 0.72 ? palm(g, 7.5 + R() * 2.5) : q < 0.93 ? bush(g, 1.7, [0.9, 1, 0.8]) : boulder(g, 1.2, rk);
    else if (B === 1) q < 0.82 ? spruce(g, 7.5) : boulder(g, 1.5, [1.1, 1.2, 1.35]); else if (B === 2) q < 0.55 ? dead(g, 5.5, '#1f1a18') : boulder(g, 1.6, [0.2, 0.18, 0.18]);
    else if (B === 3) q < 0.42 ? leafy(g, 7, [0.62, 0.66, 0.5], 16) : q < 0.68 ? dead(g, 6.5, '#4c463c') : q < 0.88 ? bush(g, 1.4, [0.6, 0.66, 0.45]) : boulder(g, 1.4, rk); else q < 0.6 ? leafy(g, 7, [0.75, 0.85, 0.7]) : q < 0.8 ? bush(g, 1.5, [0.75, 0.85, 0.65]) : boulder(g, 1.5, rk);
  }
  for (let i = 0, m = o.rock ? 4 : 12; i < m; i++) { const a = R() * 6.283, x = Math.sin(a), z = Math.cos(a), e = w.edge(o, o.x + x * 9, o.z + z * 9) + R() * 3.4 - 0.4; if (cap && Math.hypot(o.x + x * e - D.x, o.z + z * e - D.z) < 24) continue; g.at(x * e, -0.75, z * e, R() * 6, 0.6 + R() * 0.8); boulder(g, 1.7, B === 1 ? [1.1, 1.2, 1.35] : rk); }
  g.at();
}

function house(g, W, H, Q, wall, roof, k) {
  g.use('stone'); g.k.setRGB(...wall); g.box(0, -1, 0, W, H + 1, Q, 3.2); const r = W * 0.46, o = 0.5; for (const s of [1, -1]) g.tri([-W / 2 * s, H, (Q / 2) * s], [(W / 2) * s, H, (Q / 2) * s], [0, H + r * 0.93, (Q / 2) * s], [[0, 0], [W / 3.2, 0], [W / 6.4, r / 3.2]]);
  g.use('roof'); g.k.setRGB(...roof); const e = [W / 2 + o, H - (o * r) / (W / 2)], L = Q / 2 + 0.45, U = Q / 2.6, V = Math.hypot(W / 2 + o, r + 0.3) / 2.6; for (const s of [1, -1]) { const A = [e[0] * s, e[1], L * s], B = [e[0] * s, e[1], -L * s], C = [0, H + r, -L * s], D = [0, H + r, L * s]; g.quad(A, B, C, D, [0, 0, U, V]); g.quad([A[0], A[1] - 0.14, A[2]], D.map((v, j) => v - (j === 1 ? 0.14 : 0)), C.map((v, j) => v - (j === 1 ? 0.14 : 0)), [B[0], B[1] - 0.14, B[2]]); g.quad([e[0] * s, e[1] - 0.14, L * s], [e[0] * s, e[1] - 0.14, -L * s], B, A, [0, 0, U, 0.05]); } g.tube([[0, H + r + 0.02, -L], [0, H + r + 0.02, L]], 0.13, 6, 1.2);
  g.use('wood').tint('#5a4330', 0, 2); for (const s of [1, -1]) g.box((W / 2 + 0.02) * s, -0.2, Q / 2 - 0.1, 0.18, H + 0.1, 0.2).box((W / 2 + 0.02) * s, -0.2, -Q / 2 + 0.1, 0.18, H + 0.1, 0.2); g.box(0, 0, Q / 2 + 0.03, 1.05, 2, 0.12); g.use('stone'); g.k.setRGB(...wall.map((v) => v * 0.8)); g.box(W * 0.24, H, Q * 0.22, 0.7, r + 0.9, 0.7);
  const win = (x, y, z, w, h, d) => { g.use('glass', '#1d1710').box(x, y, z, w, h, d); g.use('wood').tint('#6b5138', 0, 2.4); g.box(x, y - 0.1, z, w + 0.08, 0.1, d + 0.12).box(x, y + h, z, w + 0.08, 0.1, d + 0.12); }; for (const s of [-1, 1]) for (const f of k === 2 ? [0, 1] : [0]) for (const q of [-0.3, 0, 0.3]) if (Q > 5.5 || q) win(s * (W / 2 + 0.02), 0.9 + f * 2.5, q * Q, 0.08, 1, 0.7); if (k === 2) for (const q of [-0.28, 0.28]) win(q * W, 3.4, Q / 2 + 0.02, 0.7, 1, 0.08);
}
function town(g, w, o) { // laid out along the pier: -z local = inland
  const D = w.dock(o), R = g.R, B = o.biome, glow = [], folk = [], wall = [[1.9, 1.8, 1.6], [1.1, 1.15, 1.25], [0.7, 0.62, 0.6], [1.0, 0.98, 0.85], [1.5, 1.42, 1.25]][B], roof = [[1.1, 1, 0.95], [0.55, 0.62, 0.75], [0.6, 0.45, 0.42], [0.62, 0.62, 0.52], [0.9, 0.82, 0.78]][B], wood = B === 2 ? '#4d3c36' : '#84694c';
  const cx = D.sx - o.x, cz = D.sz - o.z, sn = Math.sin(D.a), cs = Math.cos(D.a), put = (lx, lz) => [cx + cs * lx + sn * lz, cz - sn * lx + cs * lz], ht = (p) => w.height(o, p[0] + o.x, p[1] + o.z), wd = (x, z, y, a, m = POSE.IDLE, path) => folk.push({ p: put(x, z), y, a: a + D.a, m, look: lookOf(o.seed + folk.length * 7, 1), path: path?.map(([u, v]) => put(u, v)), u: R() * 9 });
  g.at(cx, 0, cz, D.a); g.use('wood').tint(wood, 0.3, 2); for (let i = -12; i < 27; i++) g.tint(wood, 0.35, 2).box((R() - 0.5) * 0.14, 1.27 + R() * 0.03, i * 0.52, 3.6, 0.13, 0.47); for (let i = 0; i < 22; i++) g.tint(wood, 0.35, 2).box(i * 0.52 - 5.5, 1.27 + R() * 0.03, 13.7 + (R() - 0.5) * 0.14, 0.47, 0.13, 3.4); g.tint(wood, 0, 1.3); for (const x of [-1.5, 1.5]) g.box(x, 1.05, 4, 0.22, 0.22, 20);
  for (const [x, z] of [[-1.75, 1], [1.75, 1], [-1.75, 5], [1.75, 5], [-1.75, 9.4], [1.75, 9.4], [-5.6, 12.2], [5.8, 12.2], [-5.6, 15.2], [0, 15.3], [5.8, 15.2]]) { g.use('wood').tint('#54422f', 0.3, 2).bar([x, -5, z], [x + (R() - 0.5) * 0.15, 2.2, z], 0.2, 0.17, 8); g.use('rope').tint('#8d7753', 0, 1).ring(x, 1.75, z, 0.2, 0.05, 9, 4).ring(x, 1.84, z, 0.2, 0.05, 9, 4); }
  for (const [x, z] of [[-5.4, 14.9], [5.5, 14.9], [1.6, 2.6]]) { g.use('iron', '#22201d').bar([x, 1.3, z], [x, 4, z], 0.055, 0.04, 6).tube([[x, 4, z], [x, 4.25, z], [x + 0.25, 4.3, z]], 0.035, 5); g.use('glass', '#e8b46a').box(x + 0.25, 3.75, z, 0.28, 0.42, 0.28); g.use('iron', '#22201d').lathe(x + 0.25, 4.17, z, [[0.24, 0], [0.03, 0.16]], 6); const p = put(x, z); glow.push({ x: o.x + p[0], y: 4.2, z: o.z + p[1] }); }
  const cask = (x, y, z) => { g.use('wood').tint('#8a6238', 0.2, 2.2).lathe(x, y, z, [[0.001, 0], [0.34, 0], [0.44, 0.5], [0.34, 1], [0.001, 1]], 11); g.use('iron', '#2a2826').ring(x, y + 0.2, z, 0.4, 0.025, 11, 4).ring(x, y + 0.8, z, 0.4, 0.025, 11, 4); }, box = (x, y, z, s) => { g.use('wood').tint('#a5814f', 0.3, 2).box(x, y, z, s, s * 0.9, s); g.tint('#6b4d2c', 0, 2); for (const q of [1, -1]) g.box(x + q * s * 0.47, y, z, s * 0.1, s * 0.92, s * 1.03).box(x, y, z + q * s * 0.47, s * 1.03, s * 0.92, s * 0.1); };
  for (const [x, z] of [[-3.6, 14.2], [-4.4, 13.3], [3.9, 13.1], [4.7, 13.7], [1.15, 5.2]]) R() < 0.5 ? box(x, 1.4, z, 0.95) : cask(x, 1.4, z); box(-3.5, 2.26, 14.2, 0.7); g.use('rope').tint('#77694f', 0, 1); for (let i = 0; i < 5; i++) g.ring(2.6, 1.45 + i * 0.07, 14.6, 0.42 - (i & 1) * 0.06, 0.055, 12, 4);
  for (const [x, z, a] of [[-3.6, 7, 0.1], [3.7, 5.5, -0.12]]) { g.at(cx, 0, cz, D.a); const q = put(x, z); g.at(q[0], 0.05, q[1], D.a + a); g.use('wood').tint('#6f5337', 0.2, 2); for (const s of [1, -1]) for (const inn of [0, 1]) g.grid(10, 4, (u, v) => { const t = ((s > 0) !== !!inn ? 0.5 - u : u - 0.5) * 2, b = 0.72 * Math.pow(1 - t * t * 0.94, 0.7) * (0.35 + 0.65 * Math.sqrt(v)); return [s * b * (inn ? 0.93 : 1), v * 0.62 - 0.12 + t * t * 0.18 + inn * 0.03, t * 1.9]; }, (u, v) => [v * 0.5, u * 2]); for (const e of [-0.8, 0, 0.8]) g.box(0, 0.34, e, 1.15, 0.05, 0.26); g.at(cx, 0, cz, D.a); }
  const L = [[-6, -7, 0], [6.5, -8, 0], [-13.5, -11, 1], [13.5, -12, 1], [-1, -18.5, 2], [-8.5, -21, 0], [9, -21, 0], [17.5, -20, 1], [-18, -20, 1], [2, -29, 0], [-11, -31, 1]];
  L.forEach(([x, z, k], i) => { if (o.r < 68 && i > 6) return; const p = put(x, z), h = ht(p); if (h < 0.7) return; const a = D.a + (R() - 0.5) * 0.4 + (i % 2 ? Math.PI / 2 : 0); g.at(p[0], h - 0.1, p[1], a); const v = 0.85 + R() * 0.3; house(g, [4.8, 4.2, 6.6][k], [3, 2.6, 5.2][k], [6.6, 5.2, 9][k], wall.map((q) => q * v), roof.map((q) => q * (0.8 + R() * 0.35)), k); if (R() < 0.6) cask([3.2, 2.9, 4.2][k], 0, 1.2); if (R() < 0.5) box([3.3, 3, 4.3][k], 0, -0.6, 0.9); if (k === 2) glow.push({ x: o.x + p[0], y: h + 3, z: o.z + p[1] }); });
  { const p = put(-10, -2.5), h = Math.max(1, ht(p)); g.at(p[0], h - 1, p[1], D.a); g.use('stone'); g.k.setRGB(...wall); g.lathe(0, 0, 0, [[2.1, 0], [1.75, 3], [1.4, 9.4], [1.9, 9.7], [1.9, 10], [0.01, 10]], 18, 3); g.use('iron', '#22201d').ring(0, 10.8, 0, 1.8, 0.035, 18, 4); for (let i = 0; i < 9; i++) { const a = i * 0.698; g.bar([Math.cos(a) * 1.8, 10, Math.sin(a) * 1.8], [Math.cos(a) * 1.8, 10.8, Math.sin(a) * 1.8], 0.03, 0.03, 4); } g.use('glass', '#e8c07a').lathe(0, 10, 0, [[0.9, 0], [0.9, 1.7]], 10); g.use('iron', '#3a2a24').lathe(0, 11.7, 0, [[1.25, 0], [0.7, 0.7], [0.06, 1.1], [0.02, 1.9]], 12); glow.push({ x: o.x + p[0], y: h + 9.6, z: o.z + p[1], big: 1 }); }
  const f = put(0, -4.5), fh = Math.max(1, ht(f)); g.at(f[0], fh, f[1]); g.use('wood').tint('#8a7050', 0, 2).bar([0, -1, 0], [0, 13, 0], 0.15, 0.07, 8); g.at();
  wd(-0.6, 13.4, 1.42, 0.3, POSE.CROSS); wd(3.1, 14.2, 1.42, -1.9); wd(-2.6, 13.2, 1.42, 1.2, POSE.FIX); wd(0, 0, 1.42, 0, 0, [[0.4, -5], [-0.5, 4], [0.6, 12.8], [-1.6, 13.8]]); wd(0, 0, 1.42, 0, 0, [[-0.7, 12], [0.8, 6], [-0.4, -4]]); for (const [x, z] of [[-2.6, -8], [2.8, -13], [-4.5, -14], [6, -14.5]]) { const p = put(x, z), h = ht(p); if (h > 0.6) wd(x, z, h, R() * 6, R() < 0.5 ? POSE.IDLE : POSE.CROSS); }
  return { glow, folk, flag: [f[0], fh + 11.8, f[1]] };
}

export class Isles {
  constructor(scene) { this.scene = scene; this.live = new Map(); }
  setWorld(w) { for (const v of this.live.values()) this.kill(v); this.live.clear(); this.w = w; }
  kill(v) { this.scene.remove(v.grp); v.grp.traverse((m) => m.geometry?.dispose()); }
  update(x, z, R, night, all) {
    let b = null, bd = R; for (const o of this.w.islands) { const d = Math.hypot(o.x - x, o.z - z) - o.r, v = this.live.get(o.id); if (!v && d < R) { if (all) this.live.set(o.id, this.make(o)); else if (d < bd) { bd = d; b = o; } } else if (v && d > R + 160) { this.kill(v); this.live.delete(o.id); } } if (b) this.live.set(b.id, this.make(b));
  }
  make(o) {
    const g = new Mesher(o.seed + 9); let q = null; plants(g, this.w, o); if (o.cap !== undefined) q = town(g, this.w, o); const grp = g.group({ under: ['rock', 'wood'] }), v = { o, grp, glow: q?.glow || [], folk: q?.folk || [] }; grp.position.set(o.x, 0, o.z);
    const t = new T.Mesh(terrain(this.w, o), ground(o.biome)); t.receiveShadow = t.castShadow = true; t.layers.enable(1); grp.add(t);
    if (q) { v.flag = new T.Mesh(flagGeo(), flagMat(1, '#e8b04a')); v.flag.castShadow = true; v.flag.position.set(...q.flag); v.flag.scale.setScalar(1.5); grp.add(v.flag); }
    this.scene.add(grp); return v;
  }
  people(P, t, cam) { // townsfolk
    const M4 = (this.M4 ||= new T.Matrix4()), Q = (this.Q ||= new T.Quaternion()), V = (this.V3 ||= new T.Vector3()), S = (this.S ||= new T.Vector3(1.04, 1.04, 1.04)); if (cam.h > 135) return;
    for (const v of this.live.values()) for (const f of v.folk) { let [x, z] = f.p, a = f.a, w = 0, ph = 0; if (Math.hypot(v.o.x + x - cam.x, v.o.z + z - cam.z) > cam.h * 1.7) continue; if (f.path) { const n = f.path.length, u = (t * 0.1 + f.u) % (n * 2 - 2), k = Math.floor(u), i = k < n - 1 ? k : 2 * n - 2 - k, j = k < n - 1 ? i + 1 : i - 1, e = Math.min(1, (u - k) * 1.35), A = f.path[i], B = f.path[j]; x = A[0] + (B[0] - A[0]) * e; z = A[1] + (B[1] - A[1]) * e; a = Math.atan2(B[0] - A[0], B[1] - A[1]); w = e < 1 ? 0.8 : 0; ph = e * Math.hypot(B[0] - A[0], B[1] - A[1]) * 4.3; } P.add(M4.compose(V.set(v.o.x + x, f.y, v.o.z + z), Q.setFromAxisAngle(up3, a), S), f.m, ph, w, f.look); }
  }
}
const up3 = new T.Vector3(0, 1, 0); void up; void M;
