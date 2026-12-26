// The sea: wave grid, ripples, reflections, foam, wakes, and a window to what swims below.
import * as T from '../../vendor/three.module.min.js';
import { WAVES, WAVE_N, wavePhases, clamp, mulberry, CAPITALS, noise } from '../core.js';
import { TEX, U } from './mats.js';

const SPAN = 660, N = 250, SHW = 9800;
export const NG = 14;

// Wind ripples: a tile built from many small real-looking waves. rg = slope, b = height
function rippleTex() {
  const S = 512, R = mulberry(5), H = new Float32Array(S * S), X = new Float32Array(S * S), Y = new Float32Array(S * S), sn = Float32Array.from({ length: S }, (_, i) => Math.sin((i / S) * Math.PI * 2)), cs = Float32Array.from({ length: S }, (_, i) => Math.cos((i / S) * Math.PI * 2));
  for (let w = 0; w < 58; w++) { const k = 3 + Math.pow(R(), 1.7) * 44, a = 0.5 + (R() + R() + R() - 1.5) * 1.5, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), kk = Math.hypot(kx, ky) || 1, A = 1 / Math.pow(kk, 1.18), ph = (R() * S) | 0; for (let y = 0; y < S; y++) { let q = (((ky * y + ph) % S) + S) % S; const o = y * S; for (let x = 0; x < S; x++) { H[o + x] += A * sn[q]; X[o + x] += A * kx * cs[q]; Y[o + x] += A * ky * cs[q]; q += kx; if (q >= S) q -= S; else if (q < 0) q += S; } } }
  let m = 0, h = 0; for (let i = 0; i < S * S; i += 7) { m += X[i] * X[i] + Y[i] * Y[i]; h += H[i] * H[i]; } m = Math.sqrt(m / (S * S / 7)); h = Math.sqrt(h / (S * S / 7)); const d = new Uint8Array(S * S * 4); for (let i = 0; i < S * S; i++) { d[i * 4] = clamp((X[i] / m) * 0.17 + 0.5, 0, 1) * 255; d[i * 4 + 1] = clamp((Y[i] / m) * 0.17 + 0.5, 0, 1) * 255; d[i * 4 + 2] = clamp((H[i] / h) * 0.17 + 0.5, 0, 1) * 255; d[i * 4 + 3] = 255; }
  const t = new T.DataTexture(d, S, S, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// r: soft noise, gb: slope of a finer noise, a: foam lace (distance to cell edges). Tiles.
export function noiseTex() {
  const S = 256, d = new Uint8Array(S * S * 4), R = mulberry(77), lat = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = R(); return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y); let f = x - xi, g = y - yi; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const q = (i, j) => a[(((j % n) + n) % n) * n + (((i % n) + n) % n)]; return (q(xi, yi) * (1 - f) + q(xi + 1, yi) * f) * (1 - g) + (q(xi, yi + 1) * (1 - f) + q(xi + 1, yi + 1) * f) * g; }; };
  const A = [lat(4), lat(8), lat(16), lat(32)], B = [lat(10), lat(20), lat(40)], C = 14, pts = Array.from({ length: C * C }, () => [R(), R()]);
  const f1 = (u, v) => A[0](u * 4, v * 4) * 0.5 + A[1](u * 8, v * 8) * 0.27 + A[2](u * 16, v * 16) * 0.15 + A[3](u * 32, v * 32) * 0.08;
  const f2 = (u, v) => B[0](u * 10, v * 10) * 0.5 + B[1](u * 20, v * 20) * 0.32 + B[2](u * 40, v * 40) * 0.18;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, k = (y * S + x) * 4, e = 1 / S, h = f2(u, v);
    let a = 9, b = 9; const cx = Math.floor(u * C), cy = Math.floor(v * C);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const p = pts[((cy + j + C) % C) * C + ((cx + i + C) % C)], q = Math.hypot(cx + i + p[0] - u * C, cy + j + p[1] - v * C); if (q < a) { b = a; a = q; } else if (q < b) b = q; }
    d[k] = clamp((f1(u, v) - 0.5) * 1.7 + 0.5, 0, 1) * 255; d[k + 1] = clamp((f2(u + e, v) - h) * 7 + 0.5, 0, 1) * 255; d[k + 2] = clamp((f2(u, v + e) - h) * 7 + 0.5, 0, 1) * 255; d[k + 3] = clamp(1 - (b - a) * 1.5, 0, 1) * 255;
  }
  const t = new T.DataTexture(d, S, S, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

// Signed distance to every coast, baked once. -20..44 units in one byte.
function shoreTex(world) {
  const S = 3072, k = S / SHW, D = new Uint8Array(S * S).fill(255);
  for (const o of world.islands) {
    const R = o.r * 1.15 + 46, x0 = Math.max(0, Math.floor((o.x - R + SHW / 2) * k)), x1 = Math.min(S - 1, Math.ceil((o.x + R + SHW / 2) * k)), z0 = Math.max(0, Math.floor((o.z - R + SHW / 2) * k)), z1 = Math.min(S - 1, Math.ceil((o.z + R + SHW / 2) * k));
    const n = 256, E = new Float32Array(n + 1); for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; E[i] = world.edge(o, o.x + Math.cos(a) * 9, o.z + Math.sin(a) * 9); }
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const x = (i + 0.5) / k - SHW / 2 - o.x, z = (j + 0.5) / k - SHW / 2 - o.z, d = Math.hypot(x, z); if (d > R) continue;
      let q = (Math.atan2(z, x) / (Math.PI * 2)) * n; if (q < 0) q += n; const qi = q | 0, e = E[qi] + (E[qi + 1] - E[qi]) * (q - qi), b = clamp((d - e + 20) * 4, 0, 255), at = j * S + i; if (b < D[at]) D[at] = b;
    }
  }
  const t = new T.DataTexture(D, S, S, T.RedFormat); t.magFilter = t.minFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
// Distance to the nearest sea border
function borderTex(world) {
  const S = 900, D = new Uint8Array(S * S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = ((i + 0.5) / S - 0.5) * SHW, z = ((j + 0.5) / S - 0.5) * SHW, X = x + (noise(x / 260, z / 260, world.seed + 70) - 0.5) * 240, Z = z + (noise(x / 260, z / 260, world.seed + 71) - 0.5) * 240;
    let a = 1e12, b = 1e12, ia = 0, ib = 0; for (let q = 0; q < CAPITALS.length; q++) { const c = CAPITALS[q], d = (c.x - X) ** 2 + (c.z - Z) ** 2; if (d < a) { b = a; ib = ia; a = d; ia = q; } else if (d < b) { b = d; ib = q; } }
    let e = (b - a) / (2 * Math.hypot(CAPITALS[ia].x - CAPITALS[ib].x, CAPITALS[ia].z - CAPITALS[ib].z)); const r = Math.hypot(X, Z); e = Math.min(r < 420 ? 420 - r : Math.min(e, r - 420), 60); if (r > 4500) e = 60; D[j * S + i] = clamp(e * 4.25, 0, 255);
  }
  const t = new T.DataTexture(D, S, S, T.RedFormat); t.magFilter = t.minFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

const COMMON = `
uniform float uT, uStorm, uMael; uniform vec3 uW[${WAVE_N}]; uniform float uP[${WAVE_N}]; uniform sampler2D tShore;
float shoreD(vec2 p) { return texture2D(tShore, p / ${SHW}.0 + 0.5).r * 63.75 - 20.0; }
float maelD(vec2 p) { float d = dot(p, p); return uMael * (26.0 * exp(-d / 5200.0) + 5.0 * exp(-d / 26000.0)); }
`;
const VS = `
#include <common>
#include <shadowmap_pars_vertex>
${COMMON}
varying vec3 vWp; varying float vAmp; varying float vH;
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  vec2 p = (modelMatrix * vec4(position, 1.0)).xz; float sd = shoreD(p), am = mix(0.22, 1.0, smoothstep(-2.0, 42.0, sd)), h = 0.0;
  for (int i = 0; i < ${WAVE_N}; i++) h += uW[i].z * sin(dot(uW[i].xy, p) - uP[i]);
  h *= am; vH = h; vAmp = am; transformed.y += h - maelD(p);
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
}`;
const FS = `
#include <common>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${COMMON}
uniform sampler2D tNoise, tWake, tBorder, tRip, tFoam, tUnder; uniform vec2 uRes, uWind; uniform vec3 uWakeC, uDeep, uCrest, uSky, uZen, uSun, uAmb, uSunDir; uniform float uSumA, uRain, uNight, uFlash;
uniform vec4 uG[${NG}]; uniform vec3 uGC[${NG}]; uniform vec3 uTint, uHaze; uniform float uBorder, uHz;
varying vec3 vWp; varying float vAmp; varying float vH;
vec3 sky(vec3 r, vec2 p) { float y = max(r.y, 0.03); vec3 c = mix(uSky, uZen, pow(y, 0.55)); float k = texture2D(tNoise, r.xz / (y + 0.25) * 0.16 + p * 0.0004 + uT * 0.0012).r; return mix(c, uSky * 1.25 + uSun * 0.12, smoothstep(0.42 - uStorm * 0.3, 0.8, k) * 0.75); }
struct Tx { vec4 n3, n1; vec2 r1, r2, r3; float fA, fB; };
Tx look(vec2 q) { Tx t; t.n3 = texture2D(tNoise, q * 0.0043 + uT * 0.002); t.n1 = texture2D(tNoise, q * 0.0125 + vec2(uT * 0.012, uT * 0.007));
  t.r1 = texture2D(tRip, q / 47.0 + vec2(0.012, 0.008) * uT).rg - 0.5; t.r2 = texture2D(tRip, mat2(0.8, 0.6, -0.6, 0.8) * q / 17.3 + vec2(-0.02, 0.017) * uT).rg - 0.5; t.r3 = texture2D(tRip, mat2(0.6, -0.8, 0.8, 0.6) * q / 6.1 + vec2(0.05, 0.041) * uT).rg - 0.5;
  t.fA = texture2D(tFoam, q * 0.117 + (t.r2 * 0.03) + vec2(uT * 0.006, -uT * 0.004)).r; t.fB = texture2D(tFoam, mat2(0.6, 0.8, -0.8, 0.6) * q * 0.043 + t.r1 * 0.05 - uT * 0.003).r; return t; }
vec2 turn(vec2 p, float a) { float c = cos(a), d = sin(a); return mat2(c, d, -d, c) * p; }
void main() {
  vec2 p = vWp.xz; float sd = shoreD(p); vec2 s = vec2(0.0);
  for (int i = 0; i < ${WAVE_N}; i++) { float a = dot(uW[i].xy, p) - uP[i]; s += uW[i].xy * uW[i].z * cos(a); }
  s *= vAmp;
  float r = length(p), mael = uMael * smoothstep(330.0, 60.0, r);
  vec2 q = p; Tx tx;
  if (mael > 0.0) { // spinning water: two short-lived turns that hand over to each other, so nothing ever stretches
    float a0 = mael * 110.0 / (r + 24.0), w = mael * (0.1 + 15.0 / (r + 26.0)) * 6.0, h1 = fract(uT / 6.0), h2 = fract(uT / 6.0 + 0.5), k = abs(h1 * 2.0 - 1.0);
    Tx A = look(turn(p, a0 + w * (h1 - 0.5))), B = look(turn(p, a0 + w * (h2 - 0.5)) + 71.0);
    tx.n3 = mix(A.n3, B.n3, k); tx.n1 = mix(A.n1, B.n1, k); tx.r1 = mix(A.r1, B.r1, k); tx.r2 = mix(A.r2, B.r2, k); tx.r3 = mix(A.r3, B.r3, k); tx.fA = mix(A.fA, B.fA, k); tx.fB = mix(A.fB, B.fB, k);
  } else tx = look(q);
  vec4 n3 = tx.n3, n1 = tx.n1;
  float gust = smoothstep(0.25, 0.75, n3.r) * 0.75 + 0.45; // cat's paws: patches of wind on the water
  vec2 r1 = tx.r1, r2 = tx.r2, r3 = tx.r3;
  float ds = distance(cameraPosition, vWp), nr = 1.0 / (1.0 + ds * ds * 0.00003); r1 *= mix(0.45, 1.0, nr); r2 *= nr; r3 *= nr; // fine ripples melt together far away
  s += (r1 * 0.42 + (r2 * 0.46 + r3 * 0.42) * gust) * (0.62 + uStorm * 0.75);
  vec2 wu = (p - uWakeC.xy) / uWakeC.z + 0.5; float wk = 0.0, wm = step(0.004, wu.x) * step(wu.x, 0.996) * step(0.004, wu.y) * step(wu.y, 0.996);
  if (wm > 0.0) { float e = 0.0022; vec4 w = texture2D(tWake, wu); wk = w.r; s += vec2(w.g - texture2D(tWake, wu + vec2(e, 0.0)).g, w.g - texture2D(tWake, wu + vec2(0.0, e)).g) * 1.7; }
  if (uRain > 0.01) { for (int k = 0; k < 2; k++) { vec2 c = p * (0.5 + 0.37 * float(k)) + float(k) * 7.3, i = floor(c), f = fract(c) - 0.5; float h = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5), t = fract(uT * 1.4 + h * 7.0), d = length(f - (vec2(fract(h * 17.0), fract(h * 31.0)) - 0.5) * 0.5); s += normalize(f + 0.001) * smoothstep(0.05, 0.0, abs(d - t * 0.4)) * (1.0 - t) * uRain * 0.3; } }
  s *= mix(0.22, 1.0, 1.0 / (1.0 + ds * ds * 0.000012)); // far water settles into a calm sheet instead of glitter
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y)), V = normalize(cameraPosition - vWp);
  float cr = clamp(vH / uSumA * 0.62 + 0.5, 0.0, 1.0), sh = mix(1.0, getShadowMask(), 0.8), cl = smoothstep(0.38, 0.66, n3.r + uStorm * 0.12), sl = mix(1.0, 0.62, cl * (0.4 + uStorm * 0.4));
  float nl = max(dot(n, uSunDir), 0.0), soft = n1.r;
  vec3 lit = uAmb + uSun * sl * sh * 0.8 + uFlash * 0.6;
  // what lies below, bent by the surface
  vec3 col = texture2D(tUnder, clamp(gl_FragCoord.xy / uRes + n.xz * vec2(0.035, 0.05), 0.001, 0.999)).rgb * (0.72 + 0.42 * nl) * mix(0.72, 1.0, sh);
  // light scattered inside the wave
  float back = pow(clamp(dot(V.xz, -uSunDir.xz) * 0.5 + 0.5, 0.0, 1.0), 2.0); col += uCrest * (uAmb * 0.35 + uSun * sl * sh * 0.65) * (smoothstep(0.42, 1.1, cr + length(s) * 0.35) * (0.22 + 0.3 * back) + 0.05);
  float fr = 0.02 + 0.98 * pow(1.0 - max(dot(n, V), 0.0), 5.0); vec3 R = reflect(-V, n); col = mix(col, sky(R, p) * (1.0 + uFlash * 3.0), fr);
  vec3 H = normalize(uSunDir + V); float nh = max(dot(n, H), 0.0); col += uSun * sl * sh * (pow(nh, 2600.0) * 7.0 + pow(nh, 420.0) * 0.2 + pow(nh, 40.0) * 0.018);
  vec3 gl = vec3(0.0);
  for (int i = 0; i < ${NG}; i++) { vec4 g = uG[i]; if (g.w <= 0.0) continue; vec3 L = g.xyz - vWp; float d2 = dot(L, L); if (d2 > g.w * g.w * 9.0) continue; float at = max(0.0, 1.0 - d2 / (g.w * g.w * 9.0)); at *= at; vec3 l = normalize(L); float h2 = max(dot(n, normalize(l + V)), 0.0); gl += uGC[i] * at * (0.10 / (0.12 + d2 / (g.w * g.w)) * (0.25 + 0.75 * max(dot(n, l), 0.0)) * 0.3 + pow(h2, 90.0) * 1.1 + pow(h2, 500.0) * 3.0); }
  gl *= vec3(1.0, 0.6, 0.42); col += gl * 0.42;
  // foam: real foam texture, torn open by how much is there
  float fA = tx.fA, fB = tx.fB, ft = fA * 0.62 + fB * 0.5;
  float crest = smoothstep(0.83 - uStorm * 0.24, 1.15, cr + (soft - 0.5) * 0.4 + (r1.x + r1.y) * 0.25) * (0.2 + uStorm * 0.7);
  float surf = smoothstep(8.0, 0.0, sd) * (0.34 + 0.4 * sin(sd * 0.9 + uT * 1.05 + soft * 8.0)) + smoothstep(2.4, 0.2, sd) * 0.6;
  vec2 wd = normalize(uWind + 0.001); vec2 st = vec2(dot(q, wd) * 0.013, dot(q, vec2(-wd.y, wd.x)) * 0.1); float streak = texture2D(tFoam, st + r1 * 0.03).r * smoothstep(0.35, 0.9, uStorm) * 0.42 * smoothstep(0.3, 0.95, soft) * smoothstep(0.35, 0.8, ft) * (1.0 - mael);
  float sw = mael * smoothstep(0.1, 0.9, 0.5 + 0.5 * sin(atan(p.y, p.x) * 3.0 + 13.0 * log(r + 14.0) + uT * 0.9 + soft * 3.0)) * 0.7;
  float f = clamp(max(max(crest, surf), max(wk * 1.12, sw)), 0.0, 1.0), th = 1.02 - f, fo = max(smoothstep(th * 0.92, th * 0.92 + 0.46, ft) * smoothstep(0.03, 0.22, f), streak);
  col = mix(col, (uCrest * 0.8 + vec3(0.02, 0.09, 0.09)) * lit, clamp(f * 0.42 + fo * 0.2, 0.0, 0.5));
  col = mix(col, vec3(0.80, 0.85, 0.86) * lit * (0.72 + 0.28 * nl) + gl * 0.5, clamp(fo, 0.0, 1.0) * (0.55 + 0.4 * f));
  col *= 1.0 - uMael * 0.93 * smoothstep(74.0, 12.0, r);
  if (uBorder > 0.0) { float b = texture2D(tBorder, p / ${SHW}.0 + 0.5).r * 60.0; col = mix(col, uTint * (0.25 + lit * 0.4), smoothstep(1.0, 0.4, b) * step(0.5, fract((p.x + p.y) * 0.09)) * uBorder * 0.5); }
  float hz = ds * uHz; col = mix(uHaze, col, exp(-hz * hz));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const WK = 420, WS = 840;
class Wake { // foam that ships leave behind; scrolls with the camera
  constructor() {
    const o = { type: T.HalfFloatType, format: T.RGBAFormat, depthBuffer: false, magFilter: T.LinearFilter, minFilter: T.LinearFilter };
    this.a = new T.WebGLRenderTarget(WS, WS, o); this.b = new T.WebGLRenderTarget(WS, WS, o); this.cx = this.cz = 1e9; this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.acc = 0;
    this.fade = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, o: { value: new T.Vector2() }, k: { value: new T.Vector2(1, 1) } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform sampler2D t; uniform vec2 o, k; varying vec2 v; void main(){ vec2 u = v + o, e = vec2(${(1 / WS).toFixed(7)}, 0.); if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) { gl_FragColor = vec4(0.); return; } vec4 c = texture2D(t, u), b = (texture2D(t, u + e.xy) + texture2D(t, u - e.xy) + texture2D(t, u + e.yx) + texture2D(t, u - e.yx)) * .25; c = mix(c, b, .07); gl_FragColor = vec4(max(c.r * k.x - .0007, 0.), c.g * k.y, 0., 1.); }` }));
    const M = (this.max = 260), g = (this.g = new T.InstancedBufferGeometry()); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new T.InstancedBufferAttribute(new Float32Array(M * 4), 4); this.B = new T.InstancedBufferAttribute(new Float32Array(M * 3), 3); g.setAttribute('a', this.A); g.setAttribute('b', this.B); this.n = 0;
    this.dabs = new T.Mesh(g, new T.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { c: { value: new T.Vector3() } },
      vertexShader: 'attribute vec4 a; attribute vec3 b; uniform vec3 c; varying vec2 v; varying vec3 w; void main(){ v = position.xy; w = vec3(b.x, b.z, 0.); float s = sin(b.y), q = cos(b.y); vec2 p = position.xy * a.zw; p = vec2(p.x * q + p.y * s, -p.x * s + p.y * q) + a.xy; gl_Position = vec4((p - c.xy) / c.z * 2., 0., 1.); }',
      fragmentShader: 'varying vec2 v; varying vec3 w; void main(){ float d = length(v), k = smoothstep(1., .25, d); if (w.y > .5) k = smoothstep(.28, .0, abs(d - .72)); gl_FragColor = vec4(k * w.x, k * w.x, 0., 1.); }' }));
    this.dabs.frustumCulled = this.fade.frustumCulled = false;
  }
  dab(x, z, w, l, rot, a, ring = 0) { if (this.n >= this.max || Math.abs(x - this.cx) > WK * 0.55 || Math.abs(z - this.cz) > WK * 0.55) return; this.A.setXYZW(this.n, x, z, w, l); this.B.setXYZ(this.n, a, rot, ring); this.n++; }
  render(gl, x, z, dt) {
    this.acc += dt; if (this.acc < 1 / 62) return; const T0 = Math.min(this.acc, 0.1); this.acc = 0;
    const tx = WK / WS, nx = Math.round(x / tx) * tx, nz = Math.round(z / tx) * tx, F = this.fade.material.uniforms; const far = Math.abs(nx - this.cx) > WK;
    F.t.value = this.a.texture; F.o.value.set(far ? 9 : (nx - this.cx) / WK, far ? 9 : (nz - this.cz) / WK); F.k.value.set(Math.exp(-T0 * 0.2), Math.exp(-T0 * 1.5)); this.cx = nx; this.cz = nz;
    this.dabs.material.uniforms.c.value.set(nx, nz, WK); this.A.needsUpdate = this.B.needsUpdate = true; this.g.instanceCount = this.n;
    const ac = gl.autoClear, sh = gl.shadowMap.autoUpdate; gl.autoClear = false; gl.shadowMap.autoUpdate = false; gl.setRenderTarget(this.b); gl.render(this.fade, this.cam); if (this.n) gl.render(this.dabs, this.cam); gl.setRenderTarget(null); gl.autoClear = ac; gl.shadowMap.autoUpdate = sh; this.n = 0;
    [this.a, this.b] = [this.b, this.a];
  }
}

export class Ocean {
  constructor(tNoise) {
    const g = new T.PlaneGeometry(SPAN, SPAN, N, N).rotateX(-Math.PI / 2); { const p = g.attributes.position, h = SPAN / 2, w = (v) => { const a = Math.max(0, Math.abs(v) / h - 0.68) / 0.32; return v + Math.sign(v) * a * a * a * 1250; }; for (let i = 0; i < p.count; i++) { p.setX(i, w(p.getX(i))); p.setZ(i, w(p.getZ(i))); } } /* fine water near, a stretched sheet out to the horizon */ this.wake = new Wake(); this.ph = new Float32Array(WAVE_N);
    const V3 = () => new T.Vector3(), C = () => new T.Color(); this.under = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, magFilter: T.LinearFilter, minFilter: T.LinearFilter });
    this.u = { ...T.UniformsUtils.clone(T.UniformsLib.lights), uT: { value: 0 }, uStorm: { value: 0 }, uMael: { value: 0 }, uW: { value: WAVES.map((w) => new T.Vector3(w.x * w.k, w.z * w.k, w.a)) }, uP: { value: this.ph }, tShore: { value: null }, tBorder: { value: null }, tNoise: { value: tNoise }, tRip: { value: rippleTex() }, tFoam: { value: TEX.foam }, tUnder: { value: this.under.texture }, uRes: { value: new T.Vector2(1, 1) }, uWind: U.uWind, tWake: { value: null }, uWakeC: { value: V3() }, uDeep: { value: C() }, uCrest: { value: C() }, uSky: { value: C() }, uZen: { value: C() }, uSun: { value: C() }, uAmb: { value: C() }, uSunDir: { value: V3() }, uSumA: { value: 1 }, uRain: { value: 0 }, uNight: { value: 0 }, uFlash: { value: 0 }, uG: { value: Array.from({ length: NG }, () => new T.Vector4()) }, uGC: { value: Array.from({ length: NG }, C) }, uTint: { value: new T.Color(1, 0.85, 0.6) }, uBorder: { value: 1 }, uHaze: { value: C() }, uHz: { value: 0 } };
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, lights: true })); this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  size(w, h) { this.u.uRes.value.set(w, h); this.under.setSize(Math.max(2, Math.round(w * 0.55)), Math.max(2, Math.round(h * 0.55))); }
  setWorld(w) { this.u.tShore.value?.dispose(); this.u.tBorder.value?.dispose(); this.u.tShore.value = shoreTex(w); this.u.tBorder.value = borderTex(w); this.world = w; }
  update(gl, t, dt, x, z, sea, mael) {
    const u = this.u; u.uT.value = t % 4096; u.uStorm.value = sea; u.uMael.value = mael; wavePhases(t, this.ph); let s = 0; this.sea = sea; this.mael = mael;
    for (let i = 0; i < WAVE_N; i++) { const a = WAVES[i].a + WAVES[i].b * sea; u.uW.value[i].z = a; s += a; } u.uSumA.value = s * 0.72;
    const c = SPAN / N; this.mesh.position.set(Math.round(x / c) * c, 0, Math.round(z / c) * c);
    this.wake.render(gl, x, z, dt); u.tWake.value = this.wake.a.texture; u.uWakeC.value.set(this.wake.cx, this.wake.cz, WK);
  }
}
