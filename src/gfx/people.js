// Real human figures: 1.75 m tall, jointed, posed on the GPU. One draw call for every sailor on screen.
import { FACES } from '../data.js';
import * as T from '../../vendor/three.module.min.js';
import { U, dress } from './mats.js';
import { mulberry } from '../core.js';

export const POSE = { IDLE: 0, STEER: 1, HAUL: 2, LOAD: 3, CROSS: 4, CHEER: 5, FIX: 6, AIM: 7 };
// bones: 0 pelvis 1 chest 2 head | 3,4 upper arm | 5,6 forearm | 7,8 thigh | 9,10 shin.  part: 0 skin 1 shirt 2 trousers 3 leather 4 hair 5 hat/coat.  tag: 0 all, 1 bandana, 2 straw hat, 3 tricorne + coat, 4 beard
function figure() {
  const P = [], N = [], B = [], ix = [];
  const shell = (rings, bone, part, tag = 0, n = 9, cx = 0, cz = 0) => { // rings: [y, rx, rz, dx, dz]
    const b0 = P.length / 3; rings.forEach((r, i) => { const a = rings[Math.max(0, i - 1)], c = rings[Math.min(rings.length - 1, i + 1)], sl = (a[1] - c[1]) / (Math.abs(c[0] - a[0]) + 1e-4) * Math.sign(c[0] - a[0] || 1); for (let j = 0; j < n; j++) { const t = (j / n) * Math.PI * 2, x = Math.cos(t), z = Math.sin(t); P.push(cx + (r[3] || 0) + x * r[1], r[0], cz + (r[4] || 0) + z * r[2]); const l = Math.hypot(x / (r[1] + 0.01), z / (r[2] + 0.01)) || 1, nx = x / (r[1] + 0.01) / l, nz = z / (r[2] + 0.01) / l, h = Math.hypot(1, sl); N.push(nx / h, sl / h, nz / h); B.push(bone, part, tag); } });
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = b0 + i * n + j, b = b0 + i * n + ((j + 1) % n), c = a + n, d = b + n; rings[1][0] > rings[0][0] ? ix.push(a, c, b, b, c, d) : ix.push(a, b, c, b, d, c); }
  };
  const E = (y, rx, ry, rz, k = 5) => Array.from({ length: k + 1 }, (_, i) => { const a = (i / k - 0.5) * Math.PI; return [y + Math.sin(a) * ry, Math.max(0.004, Math.cos(a) * rx), Math.max(0.004, Math.cos(a) * rz)]; });
  shell([[0.86, 0.13, 0.11], [0.92, 0.165, 0.125], [1.0, 0.155, 0.115]], 0, 2, 0, 10); shell([[0.985, 0.162, 0.122], [1.03, 0.16, 0.12]], 0, 3, 0, 10);
  shell([[1.0, 0.158, 0.118], [1.1, 0.155, 0.115], [1.22, 0.175, 0.125], [1.33, 0.195, 0.125], [1.41, 0.185, 0.105], [1.455, 0.11, 0.08], [1.48, 0.06, 0.06]], 1, 1, 0, 12);
  shell([[1.44, 0.058, 0.06], [1.56, 0.052, 0.056, 0, 0.01]], 2, 0, 0, 7); shell(E(1.645, 0.077, 0.115, 0.097, 7), 2, 0, 0, 10, 0, 0.012); shell(E(1.632, 0.016, 0.024, 0.03, 3), 2, 0, 0, 5, 0, 0.115);
  shell(E(1.672, 0.084, 0.1, 0.098, 6), 2, 4, 0, 10, 0, -0.012); shell(E(1.575, 0.062, 0.06, 0.05, 4), 2, 4, 4, 8, 0, 0.068);
  shell([[1.69, 0.09, 0.108], [1.74, 0.086, 0.102], [1.775, 0.04, 0.05], [1.782, 0.005, 0.005]], 2, 5, 1, 10, 0, -0.004); shell([[1.7, 0.19, 0.2], [1.712, 0.18, 0.19], [1.72, 0.088, 0.1], [1.79, 0.08, 0.09], [1.8, 0.005, 0.005]], 2, 5, 2, 12);
  { const b0 = P.length / 3, n = 15; for (const [y, r, up] of [[1.71, 0.09, 0], [1.72, 0.21, 0.07], [1.72, 0.085, 0.09]]) for (let j = 0; j < n; j++) { const t = (j / n) * Math.PI * 2 + Math.PI / 2, k = 0.62 + 0.38 * Math.abs(Math.cos(t * 1.5 - Math.PI * 0.75)), q = r === 0.21 ? k : 1; P.push(Math.cos(t) * r * q, y + up * (r === 0.21 ? 1.6 * (1 - k) + 0.1 : 1), Math.sin(t) * r * q); N.push(Math.cos(t) * 0.4, 0.9, Math.sin(t) * 0.4); B.push(2, 5, 3); } for (let i = 0; i < 2; i++) for (let j = 0; j < n; j++) { const a = b0 + i * n + j, b = b0 + i * n + ((j + 1) % n); ix.push(a, a + n, b, b, a + n, b + n); } }
  shell([[1.8, 0.004, 0.004], [1.795, 0.07, 0.08], [1.72, 0.088, 0.1]].reverse(), 2, 5, 3, 10);
  shell([[0.56, 0.27, 0.235, 0, -0.03], [0.78, 0.215, 0.18, 0, -0.015], [1.02, 0.168, 0.13]], 0, 5, 3, 12); shell([[1.0, 0.172, 0.132], [1.22, 0.192, 0.14], [1.36, 0.208, 0.138], [1.43, 0.18, 0.115], [1.5, 0.082, 0.085]], 1, 5, 3, 12);
  for (const s of [1, -1]) { const i = s > 0 ? 0 : 1; shell([[1.44, 0.03, 0.035], [1.41, 0.062, 0.06], [1.32, 0.06, 0.058], [1.2, 0.053, 0.052], [1.1, 0.05, 0.05]].map((r) => [...r, s * (0.03 * (1.44 - r[0]) / 0.3), 0]), 3 + i, 1, 0, 8, s * 0.205); shell([[1.13, 0.047, 0.047], [1.05, 0.045, 0.045], [0.98, 0.043, 0.043]], 5 + i, 1, 0, 8, s * 0.236); shell([[0.99, 0.036, 0.036], [0.88, 0.028, 0.026]], 5 + i, 0, 0, 7, s * 0.24); shell(E(0.825, 0.026, 0.075, 0.042, 4), 5 + i, 0, 0, 7, s * 0.242, 0.01);
    shell([[0.95, 0.075, 0.09], [0.88, 0.094, 0.1], [0.7, 0.08, 0.085], [0.54, 0.064, 0.066], [0.47, 0.058, 0.06]], 7 + i, 2, 0, 9, s * 0.092); shell([[0.52, 0.058, 0.06], [0.4, 0.06, 0.064], [0.3, 0.056, 0.058]], 9 + i, 2, 0, 8, s * 0.096); shell([[0.36, 0.064, 0.068], [0.2, 0.052, 0.056], [0.1, 0.05, 0.058], [0.02, 0.05, 0.062]], 9 + i, 3, 0, 8, s * 0.098); shell([[0.0, 0.048, 0.13, 0, 0.055], [0.05, 0.05, 0.13, 0, 0.055], [0.095, 0.038, 0.07, 0, 0.02]], 9 + i, 3, 0, 8, s * 0.1); }
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('bn', new T.Float32BufferAttribute(B, 3)); g.setIndex(ix); return g;
}
const PARS = `attribute vec3 bn; attribute vec4 iA; attribute vec3 iS, iP, iK; attribute vec2 iX; varying vec3 vTone; vec3 gN;
void rx_(inout vec3 p, inout vec3 n, vec3 o, float a) { float c = cos(a), s = sin(a); p -= o; p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z); p += o; n.yz = vec2(c * n.y - s * n.z, s * n.y + c * n.z); }
void rz_(inout vec3 p, inout vec3 n, vec3 o, float a) { float c = cos(a), s = sin(a); p -= o; p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y); p += o; n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y); }
void ry_(inout vec3 p, inout vec3 n, float a) { float c = cos(a), s = sin(a); p.xz = vec2(c * p.x + s * p.z, -s * p.x + c * p.z); n.xz = vec2(c * n.x + s * n.z, -s * n.x + c * n.z); }
void pose_(inout vec3 p, inout vec3 n) {
  float b = bn.x, tag = bn.z, m = iA.x, ph = iA.y, w = iA.z, sd = iA.w, sg = mod(b, 2.0) > 0.5 ? 1.0 : -1.0, t = uT + sd * 17.0; if (b > 2.5 && b < 4.5) sg = b < 3.5 ? 1.0 : -1.0;
  if (tag > 0.5 && !(abs(tag - iX.x) < 0.5 || (tag > 3.5 && iX.y > 0.5))) { p = vec3(0.0, 1.6, 0.0); }
  float f = sin(ph + (sg > 0.0 ? 0.0 : 3.1416)), hip = -f * 0.55 * w, knee = w * (0.15 + 0.85 * max(0.0, sin(ph + (sg > 0.0 ? 0.0 : 3.1416) - 1.9))), sh = f * 0.5 * w, el = -0.22 - 0.35 * w, az = 0.1, lean = 0.07 * w + 0.012 * sin(t * 1.3), nod = 0.05 * sin(t * 0.37), look = 0.55 * sin(t * 0.23) * (1.0 - w) * step(m, 0.5), drop = 0.0, br = sin(t * 1.7) * 0.012;
  float k = 1.0 - w;
  if (m > 0.5 && m < 1.5) { float q = 0.16 * sin(t * 0.9) * sg; sh = -1.05 + q; el = -0.55 - q; az = -0.05; lean = 0.08; }
  else if (m > 1.5 && m < 2.5) { float q = sin(t * 2.3); sh = -1.25 - 0.3 * q + sg * 0.12; el = -0.75 + 0.55 * q; lean = -0.12 - 0.2 * q; az = -0.1; hip = sg * 0.28 - 0.2; knee = 0.35 + 0.1 * q; drop = 0.05; }
  else if (m > 2.5 && m < 3.5) { float q = sin(t * 2.6); lean = 0.5 + 0.2 * q; sh = -1.15 - 0.35 * q; el = -0.5 + 0.35 * q; hip = sg * 0.35 - 0.12; knee = 0.42; drop = 0.07; az = -0.06; nod = -0.25; }
  else if (m > 3.5 && m < 4.5) { sh = -0.5; el = -1.75; az = -0.22; }
  else if (m > 4.5 && m < 5.5) { float q = sin(t * 6.0 + sg); sh = -2.75 + 0.25 * q; el = -0.25; az = 0.25; drop = -0.03 * max(0.0, q); }
  else if (m > 5.5 && m < 6.5) { float q = sg > 0.0 ? pow(0.5 + 0.5 * sin(t * 8.0), 2.0) : 0.2; lean = 0.55; sh = -1.2 - q * 0.7; el = -0.9 + q * 0.3; hip = sg > 0.0 ? -1.35 : 0.15; knee = sg > 0.0 ? 1.4 : 1.55; drop = 0.42; nod = 0.1; }
  else if (m > 6.5) { sh = sg > 0.0 ? -1.5 : -1.2; el = sg > 0.0 ? -0.05 : -0.6; az = -0.05; }
  if (b > 8.5) { rx_(p, n, vec3(sg * 0.096, 0.5, 0.0), knee); rx_(p, n, vec3(sg * 0.092, 0.92, 0.0), hip); }
  else if (b > 6.5) rx_(p, n, vec3(sg * 0.092, 0.92, 0.0), hip);
  else if (b > 0.5) { if (b > 4.5) rx_(p, n, vec3(sg * 0.236, 1.12, 0.0), el); if (b > 2.5) { rz_(p, n, vec3(sg * 0.2, 1.4, 0.0), sg * az); rx_(p, n, vec3(sg * 0.2, 1.4, 0.0), sh); p.y += br; } else if (b > 1.5) { p -= vec3(0.0, 1.5, 0.0); ry_(p, n, look); p += vec3(0.0, 1.5, 0.0); rx_(p, n, vec3(0.0, 1.5, 0.0), nod); p.y += br; } else p.y += br * smoothstep(1.0, 1.35, p.y); p.x += w * 0.012 * f; rx_(p, n, vec3(0.0, 0.98, 0.0), lean); }
  p.y += abs(cos(ph)) * 0.035 * w - drop - 0.02 * w; }
`;
export class People {
  constructor(scene, max = 360) {
    const g = (this.g = figure()), A = (k, n) => { const a = new T.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.A = A('iA', 4); this.S = A('iS', 3); this.P = A('iP', 3); this.K = A('iK', 3); this.X = A('iX', 2); this.max = max; this.n = 0;
    const tone = 'vTone = bn.y < .5 ? iK : bn.y < 1.5 ? iS : bn.y < 2.5 ? iP : bn.y < 3.5 ? vec3(.05, .032, .022) : bn.y < 4.5 ? mix(vec3(.035, .022, .015), vec3(.3, .27, .24), step(.8, fract(iA.w * 7.3))) : (iX.x > 2.5 ? (bn.x > 1.5 ? vec3(.02, .02, .024) : iS) : iX.x > 1.5 ? vec3(.46, .34, .17) : iP * .6 + iS * .5);';
    const m = dress(new T.MeshStandardMaterial({ roughness: 0.9, side: T.DoubleSide }), { vpars: PARS, norm: 'vec3 pP_ = position; pose_(pP_, objectNormal);', vert: `transformed = pP_; ${tone}`, fpars: 'varying vec3 vTone;', frag: 'diffuseColor.rgb = vTone;', key: 'ppl' });
    this.m = new T.InstancedMesh(g, m, max); this.m.frustumCulled = false; this.m.castShadow = this.m.receiveShadow = true; this.m.count = 0; const d = new T.MeshDepthMaterial({ side: T.DoubleSide }); d.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = 'uniform float uT;\n' + PARS + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vec3 nn_ = normal; pose_(transformed, nn_);'); }; this.m.customDepthMaterial = d; scene.add(this.m);
  }
  begin() { this.n = 0; }
  add(M4, mode, phase, walk, look) { const n = this.n; if (n >= this.max) return; this.n++; this.m.setMatrixAt(n, M4); this.A.setXYZW(n, mode, phase, walk, look.sd); this.S.setXYZ(n, look.s.r, look.s.g, look.s.b); this.P.setXYZ(n, look.p.r, look.p.g, look.p.b); this.K.setXYZ(n, look.k.r, look.k.g, look.k.b); this.X.setXY(n, look.hat, look.beard); }
  end() { this.m.count = this.n; this.m.instanceMatrix.needsUpdate = true; for (const a of [this.A, this.S, this.P, this.K, this.X]) a.needsUpdate = true; }
}
const C = (h) => new T.Color(h), SH = ['#cfc3a8', '#a89a80', '#6d3a30', '#3f5562', '#8a7448', '#5a6450', '#d9d2c2', '#4d3a34'].map(C), PA = ['#3b3f45', '#5b4a37', '#2d3a47', '#7a6d57', '#46372c'].map(C), SK = ['#c98f6c', '#b07850', '#8a5a3c', '#5e3b28', '#d3a17e'].map(C);
export function lookOf(seed, fac, captain, color, av) { const R = mulberry(seed * 977 + 13), pick = (a) => a[(R() * a.length) | 0], o = { sd: R(), s: pick(SH), p: pick(PA), k: pick(SK), hat: captain ? 3 : R() < 0.42 ? 1 : R() < 0.3 ? 2 : 0, beard: R() < 0.5 ? 1 : 0 }; if (captain) o.s = C(color || '#26303c').lerp(C('#15181d'), 0.62); if (captain && FACES[av]) { const [k, s, h, b] = FACES[av]; o.k = C(k); o.s = C(s); o.hat = h; o.beard = b; } if (fac === 2) { o.s = captain ? C('#1c2c4c') : R() < 0.6 ? C('#d8d6cd') : C('#23365a'); o.p = C('#d5d0c2'); } if (fac === 4) { o.k = C('#7fa79a'); o.s = C('#3a5650'); o.p = C('#2c423e'); } return o; }
