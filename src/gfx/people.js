// Real people: one human body, moved by recorded human movement (assets/crew.bin, made by tools/crew.mjs), skinned on the GPU. Two draw calls for every sailor on screen.
import { FACES } from '../data.js';
import * as T from '../../vendor/three.module.min.js';
import { U, CREW, dress } from './mats.js';
import { mulberry } from '../core.js';

export const POSE = { IDLE: 0, STEER: 1, HAUL: 2, LOAD: 3, CROSS: 4, CHEER: 5, FIX: 6, AIM: 7, RUN: 8, SPRINT: 9, JUMP: 10, ROLL: 11, CLIMB: 12, SWIM: 13, CHOP: 14 };
export const STRIDE = (Math.PI * 2) / 1.44; // how far the walk goes for each metre
const OUTFIT = [64, 1, 2, 4 | 8], PROP = { hammer: 10, lift: 14, mop: 11, drink: 12, haul: 13, coil: 13, aim: 15, chop: 16 };
// moves that follow the feet, not the clock: for these the phase counts from 0 to 1. The ones marked 2 are played once and held
const MOVE = { run: 1, sprint: 1, jump: 2, roll: 2, climb: 1, swim: 1, chop: 1 };
// what a man with nothing to do does: mostly stands there
const FREE = ['idle', 'idle2', 'talk', 'idle', 'coil', 'mop', 'idle2', 'drink', 'idle', 'laugh', 'talk', 'mop'];

// ---------------------------------------------------------------- the file: a JSON header, then plain numbers
let D = null; // { lods, clips, rows, tex }
function load() {
  const buf = CREW.buf, n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), b0 = 4 + n, get = (K, [o, l]) => new K(buf, b0 + o, l);
  const V3 = T.Vector3, Q4 = T.Quaternion, J = h.bones.map((j) => new V3(...j)), par = h.par, NB = 20, A = get(Int16Array, h.anim), clips = {}, out = [];
  const rest = J.map((j, b) => (b ? j.clone().sub(J[par[b]]) : j.clone())), dir = (a, b) => J[b].clone().sub(J[a]).normalize(), len = (a, b) => J[b].distanceTo(J[a]);
  const read = (r) => ({ q: J.map((_, b) => new Q4(...[0, 1, 2, 3].map((c) => A[r * 80 + b * 4 + c] / 32767)).normalize()), p: new V3(A[r * 80 + 76] / 8000, A[r * 80 + 77] / 8000, A[r * 80 + 78] / 8000) });
  const fk = (f) => { const R = [], X = []; for (let b = 0; b < 19; b++) { if (!b) { R[0] = f.q[0].clone(); X[0] = f.p.clone(); } else { R[b] = R[par[b]].clone().multiply(f.q[b]); X[b] = rest[b].clone().applyQuaternion(R[par[b]]).add(X[par[b]]); } } return { R, X }; };
  const reach = (f, side, to, pole) => { // put a hand (0 left, 1 right) on a point, elbow towards pole
    const s = fk(f), [c, a, e, w] = [5 + side, 7 + side, 9 + side, 11 + side], l1 = len(a, e), l2 = len(e, w), S = s.X[a], d = to.clone().sub(S), L = Math.min(d.length(), (l1 + l2) * 0.995), u = d.normalize(), k = (l1 * l1 + L * L - l2 * l2) / (2 * L), hgt = Math.sqrt(Math.max(0, l1 * l1 - k * k)), v = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
    const E = S.clone().addScaledVector(u, k).addScaledVector(v, hgt), W = S.clone().addScaledVector(u, L), aim = (R0, from, d2) => new Q4().setFromUnitVectors(from.clone().applyQuaternion(R0), d2).multiply(R0), Ra = aim(s.R[c], dir(a, e), E.clone().sub(S).normalize()), Rf = aim(Ra, dir(e, w), W.clone().sub(E).normalize());
    f.q[a] = s.R[c].clone().invert().multiply(Ra); f.q[e] = Ra.clone().invert().multiply(Rf); f.q[w].identity();
  };
  const M = new T.Matrix4(), I = new T.Vector3(1, 1, 1), up = new V3(0, 1, 0), fwd = new V3(0, 0, 1);
  const bake = (name, frames) => {
    clips[name] = { r: out.length, n: frames.length };
    for (const f of frames) {
      const s = fk(f), row = new Float32Array(NB * 12), put = (b) => { const e = M.elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) row[b * 12 + r * 4 + c] = e[c * 4 + r]; };
      for (let b = 0; b < 19; b++) { M.compose(s.X[b], s.R[b], I); M.multiply(new T.Matrix4().makeTranslation(-J[b].x, -J[b].y, -J[b].z)); put(b); }
      // the twentieth bone carries whatever is in the hands
      const hand = (k) => s.X[11 + k].clone().add(new V3(k ? -0.03 : 0.03, -0.075, 0.015).applyQuaternion(s.R[11 + k])), Rh = hand(1), Lh = hand(0), line = (a, d, l) => M.compose(a, new Q4().setFromUnitVectors(up, d.clone().normalize()), new V3(1, l, 1));
      if (name === 'mop') { const hi = Rh.y > Lh.y ? Rh : Lh, lo = hi === Rh ? Lh : Rh, d = lo.clone().sub(hi).normalize(); if (d.y > -0.5) d.setY(-0.5).normalize(); line(hi, d, Math.min(1.9, (hi.y - 0.04) / -d.y)); }
      else if (name === 'chop') line(Rh, Lh.clone().sub(Rh).multiplyScalar(-1), 1);
      else if (name === 'coil') line(Rh, Lh.clone().sub(Rh), Math.max(0.05, Rh.distanceTo(Lh)));
      else if (name === 'haul') line(Rh.clone().add(new V3(0, -0.06, -0.1)), new V3(0, 0.5, 0.86), 2.6);
      else { const ax = fwd.clone().applyQuaternion(s.R[12]); if (name === 'aim') ax.set(-0.05, -0.12, 1); line(Rh, ax, 1); }
      put(19); out.push(row);
    }
  };
  let r = 0; const raw = {}; for (const c of h.clips) { raw[c.n] = Array.from({ length: c.f }, (_, i) => read(r + i)); r += c.f; }
  for (const f of raw.climb || []) { const x = fk(f).X; for (const k of [0, 1]) reach(f, k, x[11 + k].clone().add(new V3(k ? -0.06 : 0.06, 0.12 + 0.42 * (x[11 + k].y - 0.75), 0.02)), new V3(k ? -1 : 1, -0.6, -0.3)); } // a wall is climbed with the arms up
  for (const n in raw) bake(n, raw[n]);
  const made = (name, from, fn) => bake(name, raw[from].map((f, i, L) => { const g = { q: f.q.map((q) => q.clone()), p: f.p.clone() }; fn(g, (i / L.length) * Math.PI * 2); return g; }));
  const v = (x, y, z) => new V3(x, y, z);
  { const up2 = v(0, 0.5, 0.86).normalize(), at = v(0, 1.02, 0.3); made('haul', 'coil', (f, a) => { const k = a * 4, b = 0.5 - 0.5 * Math.cos(k), lean = -0.1 - 0.2 * b, tilt = new Q4().setFromAxisAngle(v(1, 0, 0), lean); f.q[0].premultiply(tilt); f.p.z -= 0.02 + 0.1 * b; f.p.y -= 0.035 + 0.03 * b; for (const [t, d] of [[13, -0.34], [14, 0.3]]) f.q[t].premultiply(new Q4().setFromAxisAngle(v(1, 0, 0), d - lean)); f.q[15].multiply(new Q4().setFromAxisAngle(v(1, 0, 0), 0.32)); f.q[16].multiply(new Q4().setFromAxisAngle(v(1, 0, 0), 0.12)); const g = at.clone().add(v(f.p.x, 0, f.p.z)); reach(f, 0, g.clone().addScaledVector(up2, 0.2 - 0.17 * b).add(v(0.03, 0, 0)), v(1, -0.9, -0.2)); reach(f, 1, g.clone().addScaledVector(up2, 0.02 - 0.17 * b).add(v(-0.03, 0, 0)), v(-1, -0.9, -0.2)); }); }
  const still = (f, k) => { const g = raw.idle[0], e = new T.Euler().setFromQuaternion(g.q[0], 'YXZ'), h = new Q4().setFromEuler(new T.Euler(e.x, 0, e.z, 'YXZ')); f.q.forEach((q, b) => { const r = b ? g.q[b] : h; if (b) q.copy(r.clone().slerp(q, k)); else q.copy(h); }); f.p.lerpVectors(g.p, f.p, k * 0.6); f.p.x = 0; f.p.z = 0; }; // a man who keeps to his post
  made('steer', 'idle', (f, a) => { still(f, 0.22); const t = 0.16 * Math.sin(a) + 0.1 * Math.sin(a * 2 + 1); reach(f, 0, v(0.43 * Math.cos(0.45 + t), 0.98 + 0.43 * Math.sin(0.45 + t), 0.37), v(0.5, -1, -0.3)); reach(f, 1, v(-0.43 * Math.cos(0.45 - t), 0.98 + 0.43 * Math.sin(0.45 - t), 0.37), v(-0.5, -1, -0.3)); });
  made('back', 'idle', (f) => { still(f, 0.45); const h0 = f.p.y; reach(f, 0, v(f.p.x + 0.05, h0 + 0.04, f.p.z - 0.17), v(1, 0, -0.7)); reach(f, 1, v(f.p.x - 0.03, h0 + 0.08, f.p.z - 0.19), v(-1, 0, -0.7)); });
  made('aim', 'idle', (f, a) => { still(f, 0.3); reach(f, 1, v(-0.24, 1.2 + 0.02 * Math.sin(a * 2), 0.46), v(-0.6, -1, 0)); reach(f, 0, v(0.3, f.p.y + 0.06, 0.1), v(1, -0.2, -0.8)); });
  const data = new Float32Array(out.length * NB * 12); out.forEach((o, i) => data.set(o, i * NB * 12)); const tex = new T.DataTexture(data, NB * 3, out.length, T.RGBAFormat, T.FloatType); tex.needsUpdate = true;
  const lods = h.lod.map((L) => { const q = [Int16Array, Int8Array, Uint8Array, Uint8Array, Uint8Array, Uint16Array].map((K, i) => get(K, L[i])); return props(q); });
  D = { lods, clips, tex };
}
// what they carry, added to the body as extra pieces that follow the twentieth bone
function props([P, N, B, W, C, X]) {
  P = [...P]; N = [...N]; B = [...B]; W = [...W]; C = [...C]; X = [...X];
  const tube = (part, rings, n = 6, ox = 0, oz = 0) => { const b0 = P.length / 3; for (const [y, r, c] of rings) for (let j = 0; j < n; j++) { const a = (j / n) * 6.2832; P.push(...[ox + Math.cos(a) * r, y, oz + Math.sin(a) * r].map((q) => Math.round(q * 15000))); N.push(Math.round(Math.cos(a) * 120), 0, Math.round(Math.sin(a) * 120), 0); B.push(19, 0, 0, part); W.push(255, 0, 0, 0); C.push(Math.round(c * 255), 0, 0, 0); } for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = b0 + i * n + j, b = b0 + i * n + ((j + 1) % n); X.push(a, a + n, b, b, a + n, b + n); } };
  tube(10, [[-0.08, 0.001, 0.6], [-0.08, 0.014, 0.6], [0.2, 0.013, 0.6], [0.2, 0.001, 0.6]]); tube(10, [[0.19, 0.001, 0.1], [0.19, 0.026, 0.1], [0.245, 0.026, 0.1], [0.245, 0.001, 0.1]], 6, 0.03); tube(10, [[0.195, 0.001, 0.1], [0.195, 0.018, 0.1], [0.24, 0.018, 0.1], [0.24, 0.001, 0.1]], 6, -0.03);
  tube(11, [[-0.12, 0.001, 0.6], [-0.12, 0.015, 0.6], [0.93, 0.015, 0.6]]); tube(11, [[0.9, 0.02, 0.9], [0.94, 0.06, 0.8], [1.0, 0.11, 0.55], [1.0, 0.001, 0.5]], 8);
  tube(12, [[-0.1, 0.001, 0.2], [-0.1, 0.035, 0.2], [0.05, 0.036, 0.22], [0.09, 0.013, 0.2], [0.16, 0.013, 0.3], [0.16, 0.001, 0.3]], 7);
  tube(13, [[0, 0.013, 0.7], [0.25, 0.013, 0.6], [0.5, 0.013, 0.7], [0.75, 0.013, 0.6], [1, 0.013, 0.7]], 5);
  tube(14, [[-0.07, 0.001, 0.12], [-0.05, 0.05, 0.12], [0, 0.07, 0.14], [0.05, 0.05, 0.16], [0.07, 0.001, 0.16]], 8);
  tube(15, [[-0.25, 0.001, 0.6], [-0.25, 0.013, 0.6], [0.55, 0.011, 0.6]]); tube(15, [[0.53, 0.017, 1], [0.58, 0.014, 1], [0.6, 0.001, 1]], 5);
  tube(16, [[-0.42, 0.001, 0.6], [-0.42, 0.017, 0.6], [0.42, 0.015, 0.6], [0.42, 0.001, 0.6]]); { const b0 = P.length / 3; for (const y of [0.33, 0.4]) for (const [x, e] of [[-0.016, -0.03], [0.016, -0.03], [0.016, 0.03], [0, 0.115], [-0.016, 0.03]]) { P.push(...[x, y + (e > 0.1 ? (y > 0.35 ? 0.025 : -0.04) : 0), e].map((q) => Math.round(q * 15000))); N.push(x < 0 ? -110 : x > 0 ? 110 : 0, y > 0.35 ? 60 : -60, 0, 0); B.push(19, 0, 0, 16); W.push(255, 0, 0, 0); C.push(e > 0.1 ? 90 : 40, 255, 0, 0); } for (let j = 0; j < 5; j++) { const a = b0 + j, b = b0 + ((j + 1) % 5); X.push(a, a + 5, b, b, a + 5, b + 5); } for (const k of [0, 5]) for (let j = 1; j < 4; j++) X.push(b0 + k, b0 + k + (k ? j + 1 : j), b0 + k + (k ? j : j + 1)); }
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Int16Array(P), 3, true)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(N), 4, true)); g.setAttribute('aB', new T.BufferAttribute(new Uint8Array(B), 4)); g.setAttribute('aW', new T.BufferAttribute(new Uint8Array(W), 4)); g.setAttribute('aC', new T.BufferAttribute(new Uint8Array(C), 4, true)); g.setIndex(X); return g;
}

const PARS = `attribute vec4 aB, aW, aC, iA, iB; attribute vec3 iS, iP, iK; attribute vec4 iX; uniform highp sampler2D tBone; varying vec4 vTone; varying vec3 vObj; varying float vRgh;
void bone_(float b, float w, float row, inout vec4 x, inout vec4 y, inout vec4 z) { int c = int(b + 0.5) * 3, r = int(row + 0.5); x += w * texelFetch(tBone, ivec2(c, r), 0); y += w * texelFetch(tBone, ivec2(c + 1, r), 0); z += w * texelFetch(tBone, ivec2(c + 2, r), 0); }
bool has_(float m, float b) { return mod(floor(m / b), 2.0) > 0.5; }
void pose_(inout vec3 p, inout vec3 n) {
  p *= 32767.0 / 15000.0; float part = aB.w, tag = aW.w, m = iX.x; vObj = p; bool on = part > 9.5 ? abs(part - iX.y) < 0.5 : tag < 0.5; for (int i = 0; i < 8; i++) { float b = exp2(float(i)); if (has_(tag, b) && has_(m, b)) on = true; }
  if (!on) { p = vec3(0.0, 1.0, 0.0); return; }
  if ((part > 0.5 && part < 1.5) && (has_(m, 8.0) || has_(m, 32.0))) p -= n * (has_(m, 8.0) ? 0.036 : 0.026) * max(smoothstep(1.62, 1.5, p.y), smoothstep(0.09, 0.14, abs(p.x)));
  vec4 x = vec4(0.0), y = x, z = x; vec3 w3 = aW.xyz / 255.0; w3 /= w3.x + w3.y + w3.z;
  for (int i = 0; i < 3; i++) { float w = w3[i], b = aB[i]; if (w < 0.01) continue; float k = w * iB.w; bone_(b, k * (1.0 - iA.z), iA.x, x, y, z); bone_(b, k * iA.z, iA.y, x, y, z); k = w - k; if (k > 0.002) { bone_(b, k * (1.0 - iB.z), iB.x, x, y, z); bone_(b, k * iB.z, iB.y, x, y, z); } }
  vec4 q = vec4(p, 1.0); p = vec3(dot(x, q), dot(y, q), dot(z, q)); n = normalize(vec3(dot(x.xyz, n), dot(y.xyz, n), dot(z.xyz, n)));
  float s = 0.955 + 0.085 * fract(iA.w * 13.7); p *= vec3(s * iX.z, s, s * iX.z); }
vec4 tone_() { float t = aB.w, c = aC.x, g = aC.y, m = iX.x, r = fract(iA.w * 7.3); vec3 o; float st = 0.0; vRgh = 0.95;
  if (t < 0.5) { o = mix(iK, iK * vec3(0.86, 0.5, 0.48), g * 0.7); vRgh = 0.62; }
  else if (t < 1.5) { o = has_(m, 8.0) ? mix(vec3(0.55, 0.51, 0.43), iS, smoothstep(0.1, 0.135, abs(vObj.x))) : iS; st = !has_(m, 8.0) && r > 0.66 ? 1.0 : 0.0; }
  else if (t < 2.5) o = iP; else if (t < 3.5) { o = vec3(0.075, 0.046, 0.03); vRgh = 0.5; }
  else if (t < 4.5) o = r > 0.82 ? vec3(0.33, 0.3, 0.27) : r > 0.5 ? vec3(0.09, 0.05, 0.028) : vec3(0.028, 0.02, 0.016);
  else if (t < 5.5) o = has_(m, 4.0) ? mix(vec3(0.022, 0.022, 0.027), vec3(0.42, 0.3, 0.12), g) : has_(m, 2.0) ? vec3(0.5, 0.37, 0.19) : mix(vec3(0.32, 0.05, 0.04), iP, step(0.5, r));
  else if (t < 6.5) o = has_(m, 8.0) ? iS : iP * 0.55 + vec3(0.03, 0.018, 0.01);
  else if (t < 7.5) o = r < 0.35 ? vec3(0.3, 0.045, 0.035) : r < 0.6 ? vec3(0.35, 0.23, 0.08) : vec3(0.09, 0.055, 0.035);
  else if (t < 8.5) { o = vec3(0.8, 0.78, 0.74); vRgh = 0.2; }
  else if (t < 11.5) o = vec3(0.42, 0.29, 0.16); else if (t < 12.5) { o = vec3(0.12, 0.3, 0.14); vRgh = 0.15; } else if (t < 13.5) o = vec3(0.5, 0.41, 0.27); else if (t < 14.5) { o = vec3(0.2); vRgh = 0.5; } else if (t > 15.5) { o = g > 0.5 ? vec3(0.6) : vec3(0.42, 0.29, 0.16); vRgh = g > 0.5 ? 0.35 : 0.9; } else o = c > 0.95 ? vec3(3.0, 0.9, 0.2) : vec3(0.42, 0.29, 0.16);
  return vec4(o * c, st); }
`;
const FPARS = `float h3_(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float n3_(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0); return mix(mix(mix(h3_(i), h3_(i + e.yxx), f.x), mix(h3_(i + e.xyx), h3_(i + e.yyx), f.x), f.y), mix(mix(h3_(i + e.xxy), h3_(i + e.yxy), f.x), mix(h3_(i + e.xyy), h3_(i + e.yyy), f.x), f.y), f.z); }
`; // cloth: creases, wear, dust from the road
const BUMP = `if (vRgh > 0.9) { float h = foldA_ * 0.03 + foldB_ * 0.007; vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), r1 = cross(b, normal), r2 = cross(normal, a); float dt = dot(a, r1); normal = normalize(abs(dt) * normal - sign(dt) * (dFdx(h) * r1 + dFdy(h) * r2) * 0.8); }`;
const FRAG = `float foldA_ = 0.0, foldB_ = 0.0; { vec3 q = vObj; float w = fract(sin(dot(floor(q * 240.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453), g = sin(q.x * 21.0 + q.y * 13.0) * sin(q.y * 17.0 - q.z * 23.0); vec3 o = vTone.rgb; if (vTone.w > 0.5) o = mix(o, vec3(0.09, 0.12, 0.2), smoothstep(0.42, 0.5, abs(fract(q.y * 17.0) - 0.5))); if (vRgh > 0.9) { foldA_ = n3_(q * vec3(15.0, 4.5, 15.0) + q.yzx * 2.0); foldB_ = n3_(q * vec3(46.0, 24.0, 46.0)); float wear = n3_(q * 7.0 + 9.0), near = clamp(3.0 / length(vViewPosition) - 0.2, 0.0, 1.0); o *= 0.72 + 0.5 * foldA_; o = mix(o, vec3(dot(o, vec3(0.33))) * 1.25 + 0.012, 0.3 + 0.3 * smoothstep(0.45, 0.85, wear)); o = mix(o, vec3(0.2, 0.16, 0.11), 0.42 * smoothstep(0.75, 0.2, q.y + 0.25 * foldB_)); o *= 1.0 - near * 0.2 * (0.5 + 0.5 * sin(q.y * 1500.0) * sin((q.x + q.z) * 1500.0)); } diffuseColor.rgb = o * (0.93 + 0.1 * w) * (0.95 + 0.09 * g); }`;
const NEAR = 60; // sailors close by get the full body
export class People {
  constructor(scene, max = 360) {
    if (!D) load(); this.eye = new T.Vector3(); this.L = D.lods.map((g, i) => {
      const n = i ? max : NEAR, A = (k, s) => { const a = new T.InstancedBufferAttribute(new Float32Array(n * s), s).setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a; }, a = { A: A('iA', 4), B: A('iB', 4), S: A('iS', 3), P: A('iP', 3), K: A('iK', 3), X: A('iX', 4) }, un = { tBone: { value: D.tex } };
      const m = new T.InstancedMesh(g, dress(new T.MeshStandardMaterial({ roughness: 0.9, side: T.DoubleSide }), { uniforms: un, vpars: PARS, norm: 'vec3 pP_ = position; pose_(pP_, objectNormal);', vert: 'transformed = pP_; vTone = tone_();', fpars: 'varying vec4 vTone; varying vec3 vObj; varying float vRgh;\n' + FPARS, frag: FRAG, bump: BUMP, rough: 'roughnessFactor = vRgh;', key: 'ppl' }), n); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0;
      const d = new T.MeshDepthMaterial({ side: T.DoubleSide }); d.onBeforeCompile = (s) => { Object.assign(s.uniforms, U, un); s.vertexShader = PARS + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vec3 nn_ = normal.xyz; pose_(transformed, nn_);'); }; m.customDepthMaterial = d; scene.add(m); return { m, a, n: 0, max: n };
    });
  }
  begin() { for (const l of this.L) l.n = 0; this.now = performance.now() / 1000; }
  // which recording fits what he is doing; walk is how fast his feet go
  clip(mode, walk, look) {
    if (walk > 0.3 && mode < 8) return 'walk';
    if (mode) return ['', 'steer', 'haul', 'lift', 'back', 'wave', 'hammer', 'aim', 'run', 'sprint', 'jump', 'roll', 'climb', 'swim', 'chop'][mode];
    if (look.calm) return ((this.now + look.sd * 137) / 17) % 3 < 1 ? 'idle2' : 'idle'; return FREE[(((this.now + look.sd * 137) / 23 + look.sd * 91) | 0) % FREE.length];
  }
  secs(name) { return D.clips[name].n / 20; }
  row(o, name, phase, sd, k, out) { const c = D.clips[name], mv = MOVE[name]; if (mv === 2) { const a = Math.min(0.999, Math.max(0, phase)) * (c.n - 1), i = Math.floor(a); out.setXYZW(k, c.r + i, c.r + i + 1, a - i, o); return; } const f = mv ? phase * c.n : name === 'walk' ? (phase / (Math.PI * 2)) * c.n : (this.now + sd * 71) * 20 * (0.94 + 0.12 * sd), a = ((f % c.n) + c.n) % c.n, i = Math.floor(a); out.setXYZW(k, c.r + i, c.r + ((i + 1) % c.n), a - i, o); }
  add(M4, mode, phase, walk, look) {
    const e = M4.elements, near = Math.hypot(e[12] - this.eye.x, e[13] - this.eye.y, e[14] - this.eye.z) < 34, l = near && this.L[0].n < NEAR ? this.L[0] : this.L[1], n = l.n; if (n >= l.max) return; l.n++;
    const c = this.clip(mode, walk, look); if (look.c !== c) { look.o = look.c || c; look.oph = phase; look.c = c; look.t0 = look.o === c ? -9 : this.now; }
    const T1 = MOVE[c] || MOVE[look.o] ? 0.17 : c === 'walk' || look.o === 'walk' ? 0.32 : 0.6, u = Math.min(1, (this.now - look.t0) / T1), mix = u * u * (3 - 2 * u), { a, m } = l;
    this.row(look.sd, c, phase, look.sd, n, a.A); this.row(mix, look.o, look.oph, look.sd, n, a.B); m.setMatrixAt(n, M4); a.S.setXYZ(n, look.s.r, look.s.g, look.s.b); a.P.setXYZ(n, look.p.r, look.p.g, look.p.b); a.K.setXYZ(n, look.k.r, look.k.g, look.k.b);
    a.X.setXYZW(n, OUTFIT[look.hat] | (look.beard ? 16 : 0) | (look.vest && look.hat !== 3 ? 32 : 0), PROP[c] && mix > 0.5 ? PROP[c] : 0, look.w || 1, 0);
  }
  end() { for (const { m, a, n } of this.L) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; for (const k in a) a[k].needsUpdate = true; } }
}
const C = (h) => new T.Color(h), SH = ['#cfc3a8', '#a89a80', '#6d3a30', '#3f5562', '#8a7448', '#5a6450', '#d9d2c2', '#4d3a34'].map(C), PA = ['#3b3f45', '#5b4a37', '#2d3a47', '#7a6d57', '#46372c'].map(C), SK = ['#c98f6c', '#b07850', '#8a5a3c', '#5e3b28', '#d3a17e'].map(C);
export function lookOf(seed, fac, captain, color, av) { const R = mulberry(seed * 977 + 13), pick = (a) => a[(R() * a.length) | 0], o = { sd: R(), s: pick(SH), p: pick(PA), k: pick(SK), hat: captain ? 3 : R() < 0.42 ? 1 : R() < 0.3 ? 2 : 0, beard: R() < 0.5 ? 1 : 0 }; o.vest = R() < 0.35 ? 1 : 0; o.w = 0.97 + R() * 0.13; if (captain) o.s = C(color || '#26303c').lerp(C('#15181d'), 0.62); if (captain && FACES[av]) { const [k, s, h, b] = FACES[av]; o.k = C(k); o.s = C(s); o.hat = h; o.beard = b; } if (fac === 2) { o.s = captain ? C('#1c2c4c') : R() < 0.6 ? C('#d8d6cd') : C('#23365a'); o.p = C('#d5d0c2'); } if (fac === 4) { o.k = C('#7fa79a'); o.s = C('#3a5650'); o.p = C('#2c423e'); } return o; }
