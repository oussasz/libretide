// Camera, light, sky colours, and the frame that ties the pieces together.
import * as T from '../../vendor/three.module.min.js';
import { Ocean, noiseTex, NG } from './ocean.js';
import { Isles, waveFlag } from './isles.js';
import { flagMat } from './flags.js';
import { Life } from './life.js';
import { Mesher } from './mesher.js';
import { U, skyEnv } from './mats.js';
import { Ships, DECK } from './ships.js';
import { FX } from './fx.js';
import { clamp, damp, lerp, smooth, wrap, TAU, DAY, MAEL_R } from '../core.js';
import { FAC_COLOR, CLASSES } from '../data.js';

const C = (h) => new T.Color(h), V3 = (x, y, z) => new T.Vector3(x, y, z);
const SEA = [ // deep water, light inside the wave; how quickly the depths close in
  ['#05293a', '#1a7480', 0.105], ['#0b2a38', '#3d7c8c', 0.12], ['#0c1519', '#2a3a3f', 0.17], ['#0f2524', '#3b5f55', 0.18], ['#031a2b', '#10516c', 0.13],
].map(([a, b, c]) => [C(a), C(b), c]);
const SKY = [ // elevation of the sun -> sun colour, power, ambient, power, horizon, zenith
  [-0.3, C('#8fb0e6'), 0.72, C('#34507c'), 0.72, C('#0d1626'), C('#050a16')],
  [0.0, C('#e2814e'), 0.7, C('#4f4f73'), 0.62, C('#b8674f'), C('#2a3556')],
  [0.16, C('#ffa862'), 1.75, C('#66748f'), 0.72, C('#e2a07a'), C('#4a6a92')],
  [0.42, C('#ffdcae'), 2.5, C('#7393ae'), 0.78, C('#b9ccd6'), C('#3f76ad')],
  [1.0, C('#fff0d8'), 2.9, C('#7c9fba'), 0.82, C('#b4cddb'), C('#2f6cab')],
];
const GLOW = [C('#ffa04a'), C('#4fffd6'), C('#ff6a22')];

export class View {
  constructor(canvas) {
    const gl = (this.gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })); gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 0.92; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.shadowMap.autoUpdate = false; gl.setClearColor('#06121b');
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(36, 1, 4, 700); this.H = this.h = 74; this.tx = this.tz = 0; this.dpr = Math.min(devicePixelRatio || 1, 2); this.max = this.dpr; this.ft = 16; this.good = 0; this.cone = 0; this.lookX = this.lookZ = 0; this.t = 0;
    const N = noiseTex(); this.sea = new Ocean(N); this.scene.add(this.sea.mesh); this.isles = new Isles(this.scene); this.ships = new Ships(this.scene); this.fx = new FX(this.scene, N); this.life = new Life(this.scene, N, this.sea.u); this.scene.environment = skyEnv(gl); this.ships.spray = (...a) => this.fx.spray(...a); this.ships.extra = (P, t) => { this.isles.people(P, t, this.c); this.fx.man(P, t); }; this.ucam = this.cam.clone(); this.ucam.layers.set(1);
    this.sun = new T.DirectionalLight('#ffffff', 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.18; this.sun.shadow.radius = 2.2; this.sun.layers.enable(1); this.scene.add(this.sun, this.sun.target); this.hemi = new T.HemisphereLight('#ffffff', '#3b4a50', 2); this.hemi.layers.enable(1); this.scene.add(this.hemi);
    this.pl = Array.from({ length: 4 }, () => { const l = new T.PointLight('#fff', 0, 60, 1.8); this.scene.add(l); return l; });
    this.fogU = { uC: { value: C('#fff') }, uA: { value: 0 }, uT: { value: 0 }, uP: { value: new T.Vector2() }, tN: { value: N } };
    this.fog = new T.Mesh(new T.PlaneGeometry(640, 640).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.fogU, vertexShader: 'varying vec2 p; void main(){ vec4 w = modelMatrix * vec4(position, 1.); p = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `uniform vec3 uC; uniform float uA, uT; uniform vec2 uP; uniform sampler2D tN; varying vec2 p; void main(){ float n = texture2D(tN, p * .0036 + vec2(uT * .004, uT * .0021)).r * .6 + texture2D(tN, p * .0091 - vec2(uT * .006, uT * .003)).r * .4, d = length(p - uP); float a = uA * smoothstep(.34, .78, n + uA * .16) * mix(.22, .92, smoothstep(26., 92., d)); gl_FragColor = vec4(uC, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); this.fog.renderOrder = 7; this.scene.add(this.fog);
    this.mkAim(); this.mkGulls(); this.ray = new T.Raycaster(); this.plane = new T.Plane(V3(0, 1, 0), 0); this.wake = this.sea.wake; this.c = { x: 0, z: 0, h: 74, p: V3(0, 0, 0) }; this.W = { sun: C(0), amb: C(0), L: C(0) }; this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() { const w = innerWidth, h = innerHeight; this.gl.setPixelRatio(this.dpr); this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.w = w; this.hh = h; this.sea.size(Math.floor(w * this.dpr), Math.floor(h * this.dpr)); }
  mkAim() {
    const n = 48, p = [], q = []; for (let i = 0; i < n; i++) { const a = (i / n) * 2 - 1, b = ((i + 1) / n) * 2 - 1; for (const [r0, r1, k] of [[0.2, 1, 0], [0.985, 1, 1]]) { p.push(a, 0, r0, b, 0, r0, b, 0, r1, a, 0, r0, b, 0, r1, a, 0, r1); for (let j = 0; j < 6; j++) q.push(k); } }
    for (const s of [-1, 1]) { p.push(s, 0, 0.2, s * 0.988, 0, 0.2, s * 0.996, 0, 1, s, 0, 0.2, s * 0.996, 0, 1, s, 0, 1); for (let j = 0; j < 6; j++) q.push(1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('k', new T.Float32BufferAttribute(q, 1)); this.aimU = { uB: { value: 0 }, uArc: { value: 0.6 }, uR: { value: 94 }, uC: { value: C('#fff') }, uO: { value: 0 }, uF: { value: 0 }, uK: { value: 1 } };
    this.aim = new T.Mesh(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide, uniforms: this.aimU, vertexShader: 'attribute float k; uniform float uB, uArc, uR; varying float vK, vR; void main(){ float a = uB + position.x * uArc; vK = k; vR = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(sin(a) * position.z * uR, .6, cos(a) * position.z * uR, 1.); }', fragmentShader: 'uniform vec3 uC; uniform float uO, uF, uK; varying float vK, vR; void main(){ float f = step(vR, .2 + .8 * uF); gl_FragColor = vec4(uC, uK * uO * mix(.035 + .05 * f * smoothstep(.2, 1., vR), .34 + .3 * f, vK)); }' })); this.aim.frustumCulled = false; this.aim.renderOrder = 5; this.scene.add(this.aim);
    this.ret = new T.Group(); const M = (this.retM = new T.MeshBasicMaterial({ color: '#fff', transparent: true, depthTest: false, depthWrite: false })); const R = (a, b) => { const m = new T.Mesh(new T.RingGeometry(a, b, 36).rotateX(-Math.PI / 2), M); m.renderOrder = 9; this.ret.add(m); return m; }; R(1.75, 1.98); R(0, 0.24); this.scene.add(this.ret); this.ret.visible = false;
  }
  setAim(o) { // {x,z,base,arc,range,ready,tx,tz}
    const on = !!o; this.aim.visible = on && !o.free && o.cone > 0.02; this.ret.visible = on; if (!on) return; const u = this.aimU; this.aim.position.set(o.x, 0, o.z); u.uB.value = o.base; u.uArc.value = o.arc; u.uR.value = o.range; u.uF.value = o.ready; u.uO.value = damp(u.uO.value, o.ready >= 1 ? 1 : 0.6, 10, 0.016) * 1; u.uK.value = o.cone; u.uC.value.set(o.ready >= 1 ? '#ffe9bd' : '#b9c7cf'); this.ret.position.set(o.tx, this.fx.hf ? this.fx.hf(o.tx, o.tz) + 0.5 : 0.5, o.tz); this.ret.scale.setScalar(o.big || 1); this.retM.color.set(o.free ? '#ff8b5c' : o.ready >= 1 ? '#ffe9bd' : '#8fa0aa'); this.retM.opacity = o.ready >= 1 ? 0.95 : 0.5;
  }
  mkGulls() { const g = new Mesher(1); g.use('hide', '#e6e6e2').ball(0, 0, 0, 0.1, 0.09, 0.36, 7, 5).ball(0, 0.05, 0.34, 0.07, 0.07, 0.1, 6, 4); g.tint('#d9a23a').bar([0, 0.04, 0.42], [0, 0.02, 0.56], 0.025, 0.004, 4); g.tint('#dfe0dd').tri([0.05, 0, -0.3], [0, 0, -0.3], [0.14, 0, -0.62]).tri([-0.05, 0, -0.3], [-0.14, 0, -0.62], [0, 0, -0.3]).tri([0, 0, -0.28], [-0.14, 0, -0.62], [0.14, 0, -0.62]); for (const s of [1, -1]) { const P = [[0.06, 0.17, -0.12], [0.62, 0.24, -0.02], [1.15, 0.08, -0.12], [1.5, -0.14, -0.2]]; P.slice(0, 3).forEach((p, i) => { const q = P[i + 1]; g.tint(i > 1 ? '#22252a' : '#a9b0b4'); g.quad([s * p[0], 0.03, p[1]], [s * q[0], 0.03, q[1]], [s * q[0], 0.03, q[2]], [s * p[0], 0.03, p[2]]); }); }
    const m = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.9 }); m.onBeforeCompile = (s) => { s.uniforms.uT = U.uT; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n { float a_ = abs(position.x), f_ = sin(uT * 6. + instanceMatrix[3].y * 9.) * smoothstep(-.2, .6, sin(uT * .5 + instanceMatrix[3].y * 5.)); transformed.y += f_ * a_ * .5 + a_ * .12 - a_ * a_ * .1; }'); }; this.gulls = new T.InstancedMesh(g.build().hide, m, 16); this.gulls.frustumCulled = false; this.gulls.castShadow = true; this.scene.add(this.gulls); }
  setSession(S) { this.S = S; this.isles.setWorld(S.world); this.sea.setWorld(S.world); this.ships.clear(); this.fx.clear(); this.snap = true; }
  project(x, y, z, o = {}) { const v = this.pv || (this.pv = V3(0, 0, 0)); v.set(x, y, z).project(this.cam); o.x = (v.x * 0.5 + 0.5) * this.w; o.y = (-v.y * 0.5 + 0.5) * this.hh; o.on = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05; return o; }
  pick(mx, my) { this.ray.setFromCamera(new T.Vector2((mx / this.w) * 2 - 1, -(my / this.hh) * 2 + 1), this.cam); const p = V3(0, 0, 0); return this.ray.ray.intersectPlane(this.plane, p) ? p : null; }
  light(S, wx) {
    const p = (((S.time + (S.dayOff ?? 90)) / DAY) % 1 + 1) % 1, a = p < 0.64 ? (p / 0.64) * Math.PI : Math.PI + ((p - 0.64) / 0.36) * Math.PI, el = Math.sin(a) * (p < 0.64 ? 1 : 0.42), W = this.W; let i = 0; while (i < SKY.length - 2 && el > SKY[i + 1][0]) i++; const A = SKY[i], B = SKY[i + 1], k = clamp((el - A[0]) / (B[0] - A[0]), 0, 1), st = wx.storm, b = wx.w;
    const night = (this.night = smooth(0.14, -0.12, el)); this.day = p; W.sun.copy(A[1]).lerp(B[1], k).multiplyScalar(lerp(A[2], B[2], k) * (1 - st * 0.62) * (1 - wx.fog * 0.45)); W.amb.copy(A[3]).lerp(B[3], k).multiplyScalar(lerp(A[4], B[4], k) * (1 - st * 0.28)); W.sky = (W.sky || C(0)).copy(A[5]).lerp(B[5], k); W.zen = (W.zen || C(0)).copy(A[6]).lerp(B[6], k);
    const g = C('#8a9aa3').multiplyScalar(1 - night * 0.82); W.sky.lerp(g, Math.max(st * 0.75, wx.fog * 0.6)); W.zen.lerp(C('#5c6a73').multiplyScalar(1 - night * 0.85), Math.max(st * 0.8, wx.fog * 0.7)); if (b[2] > 0) { W.sun.lerp(C('#ff9a66').multiplyScalar(W.sun.g + 0.1), b[2] * 0.35); W.sky.lerp(C('#6b4540').multiplyScalar(1 - night * 0.6), b[2] * 0.6); }
    const f = (this.fl = Math.max(0, (this.fl || 0) - 0.05)); const day = night < 0.5; const az = day ? lerp(-1.15, 1.15, p / 0.64) : 0.6; const e = day ? clamp(el, 0.36, 0.93) : 0.72, h = Math.sqrt(1 - e * e); W.dir = (W.dir || V3(0, 0, 0)).set(Math.sin(az) * h, e, Math.cos(az) * -h * 0.75 + (day ? 0.18 : 0)).normalize(); const kk = Math.min(1, Math.abs(night - 0.5) * 6); W.sun.multiplyScalar(0.25 + 0.75 * kk);
    this.sun.color.copy(W.sun); this.sun.intensity = Math.PI * (1 + f * 1.5); this.hemi.color.copy(W.amb).lerp(W.sky, 0.25); this.hemi.groundColor.copy(W.amb).multiplyScalar(0.55); this.hemi.intensity = Math.PI * (0.95 + f * 2); W.L.copy(W.sun).multiplyScalar(0.62).add(W.amb); W.L.addScalar(f * 1.2);
    const u = this.sea.u, mix = (j, o) => { o.setRGB(0, 0, 0); for (let q = 0; q < 5; q++) { o.r += SEA[q][j].r * b[q]; o.g += SEA[q][j].g * b[q]; o.b += SEA[q][j].b * b[q]; } return o; }; mix(0, u.uDeep.value).lerp(C('#12222a'), st * 0.5); mix(1, u.uCrest.value).lerp(C('#3c545a'), st * 0.5); u.uSun.value.copy(W.sun); u.uAmb.value.copy(W.amb); u.uSky.value.copy(W.sky); u.uZen.value.copy(W.zen); u.uSunDir.value.copy(W.dir); u.uRain.value = wx.rain; u.uNight.value = night; u.uFlash.value = f;
    let sc = 0; for (let q = 0; q < 5; q++) sc += SEA[q][2] * b[q]; U.uScat.value = sc * (1 + st * 0.7); U.uDeepC.value.copy(u.uDeep.value).multiplyScalar(W.sun.g * 0.42 + W.amb.g * 0.9 + f * 0.5); U.uNight.value = night; U.uSunL.value.copy(W.sun); U.uCau.value = (1 - st * 0.8) * (1 - night * 0.85); this.scene.environmentIntensity = lerp(0.42, 0.1, night) * (1 - st * 0.25);
    this.fogU.uC.value.copy(W.sky).lerp(W.amb, 0.4).multiplyScalar(0.95).lerp(C('#c9d6d0').multiplyScalar(1 - night * 0.75), 0.35); this.fogU.uA.value = Math.max(wx.fog, st * 0.22);
    if (st > 0.55 && Math.random() < 0.0022 * st) { this.fl = 1; this.onThunder?.(); }
  }
  frame(S, dt, aimW) {
    this.t += dt; const t = S.time, m = S.my, c = this.c; let fx = this.focus?.x ?? m?.x ?? 0, fz = this.focus?.z ?? m?.z ?? 0; const jump = this.snap || Math.hypot(fx - this.tx, fz - this.tz) > 160;
    if (m && !this.focus) { let lx = m.vx * 1.15, lz = m.vz * 1.15; if (aimW) { lx += clamp((aimW.x - m.x) * 0.2, -20, 20); lz += clamp((aimW.z - m.z) * 0.2, -20, 20); } this.lookX = damp(this.lookX, lx, 1.8, dt); this.lookZ = damp(this.lookZ, lz, 1.8, dt); fx += this.lookX + (this.shf = damp(this.shf || 0, (this.shift || 0) * this.H * this.cam.aspect * 0.6, 3, dt)); fz += this.lookZ + (this.low = damp(this.low || 0, this.talk ? this.H * 0.17 : 0, 2, dt)); } else { this.lookX = damp(this.lookX, 0, 2, dt); this.lookZ = damp(this.lookZ, 0, 2, dt); }
    this.tx = jump ? fx : damp(this.tx, fx, this.focus ? 1.2 : 9, dt); this.tz = jump ? fz : damp(this.tz, fz, this.focus ? 1.2 : 9, dt); this.h = jump ? this.H : damp(this.h, this.H, 5, dt); this.snap = false; const H = this.h, til = this.tilt ?? 0.74, sh = this.fx.shake * this.fx.shake * 1.7, sx = Math.sin(this.t * 71) * sh, sz = Math.sin(this.t * 83 + 1) * sh;
    this.cam.position.set(this.tx + sx + (this.side || 0) * H, H, this.tz + H * til + sz); this.cam.up.set(0, 1, 0); this.cam.lookAt(this.tx + sx * 0.7, 0, this.tz + sz * 0.7); this.cam.updateMatrixWorld(); c.x = this.tx; c.z = this.tz - H * 0.08; c.h = H; c.p.set(this.tx, H * 0.5, this.tz);
    const wx = S.env(this.tx, this.tz); this.wx = this.wx || { ...wx }; for (const k of ['storm', 'fog', 'rain', 'snow', 'ash', 'wind']) this.wx[k] = jump ? wx[k] : damp(this.wx[k], wx[k], 0.6, dt); this.wx.windA += wrap(wx.windA - this.wx.windA) * Math.min(1, dt * 0.5); this.wx.w = wx.w; this.wx.wind = clamp(this.wx.wind, 0, 1.4); S.wx = this.wx; const sea = (this.seaK = this.wx.storm * 0.92 + 0.08), mael = (this.mk = damp(this.mk || 0, S.mael, 0.5, dt));
    this.light(S, this.wx); U.uT.value = t % 3600; U.uWind.value.set(Math.sin(this.wx.windA), Math.cos(this.wx.windA)).multiplyScalar(this.wx.wind);
    const D = this.W.dir, R = H * 1.02 + 16, sc = this.sun.shadow.camera, tex = (R * 2) / 2048; if (sc.right !== R) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 10; sc.far = 420; sc.updateProjectionMatrix(); } const px = Math.round(c.x / (tex * 8)) * tex * 8, pz = Math.round(c.z / (tex * 8)) * tex * 8; this.sun.target.position.set(px, 0, pz); this.sun.position.set(px + D.x * 200, D.y * 200, pz + D.z * 200); this.sun.target.updateMatrixWorld();
    const wake = this.wake; wake.cx = Math.abs(wake.cx) > 1e8 ? this.tx : wake.cx; wake.cz = Math.abs(wake.cz) > 1e8 ? this.tz : wake.cz;
    this.isles.update(c.x, c.z, H * 1.5 + 60, this.night, jump); this.fx.pre(S, c, sea, mael, this.sea.ph); this.ships.update(S, t, dt, this.sea.ph, sea, mael, c, this.night, wake, m); const G = this.ships.glow; if (this.night > 0.02) for (const v of this.isles.live.values()) for (const g of v.glow) G.push({ ...g, r: g.big ? 34 : 17, c: 0, i: 0.95 * this.night, d: Math.hypot(g.x - c.x, g.z - c.z) }); for (const g of G) if (g.c < 2) g.i *= g.i === undefined ? 1 : lerp(0.3, 1, this.night);
    this.fx.wake = wake; this.fx.update(S, t, dt, c, sea, mael, this.sea.ph, wake, this.wx, this.W.L, G); for (const v of this.isles.live.values()) if (v.flag) { waveFlag(v.flag, t, this.wx.windA); v.flag.material = flagMat(S.story?.own?.[v.o.cap] ?? 1, '#e8b04a'); }
    G.sort((a, b) => a.d - b.d); const u = this.sea.u; for (let i = 0; i < NG; i++) { const g = G[i]; if (g && g.i > 0.02) { u.uG.value[i].set(g.x, g.y, g.z, g.r); if (g.rgb) u.uGC.value[i].setRGB(...g.rgb).multiplyScalar(g.i); else u.uGC.value[i].copy(GLOW[g.c]).multiplyScalar(g.i * 2.4); } else u.uG.value[i].w = 0; }
    for (let i = 0; i < 4; i++) { const l = this.pl[i], g = G[i]; if (g && g.i > 0.02) { l.position.set(g.x, g.y + 2.5, g.z); if (g.rgb) l.color.setRGB(...g.rgb).multiplyScalar(0.3); else l.color.copy(GLOW[g.c]); l.intensity = g.i * g.r * 7; l.distance = g.r * 3.2; } else l.intensity = 0; }
    this.fog.visible = this.fogU.uA.value > 0.02; this.fog.position.set(c.x, 9.5, c.z); this.fogU.uT.value = t % 4000; this.fogU.uP.value.set(m && !this.focus ? m.x : c.x, m && !this.focus ? m.z : c.z);
    { let o = null, b = 170; for (const v of this.isles.live.values()) { const d = Math.hypot(v.o.x - c.x, v.o.z - c.z); if (d < b && !v.o.rock) { b = d; o = v.o; } } const n = this.night > 0.6 || this.wx.storm > 0.6 || !o ? 0 : 12, M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(); for (let i = 0; i < n; i++) { const w = 0.16 + (i % 4) * 0.03, a = t * w * (i & 1 ? 1 : -1) + i * 1.9, r = o.r * (0.7 + (i % 5) * 0.16) + 8; M.compose(V3(o.x + Math.sin(a) * r, 15 + (i % 3) * 4 + Math.sin(t * 0.5 + i) * 2, o.z + Math.cos(a) * r), q.setFromEuler(e.set(0, a + (i & 1 ? 1.57 : -1.57), 0)), V3(1.15, 1.15, 1.15)); this.gulls.setMatrixAt(i, M); } this.gulls.count = n; this.gulls.instanceMatrix.needsUpdate = true; }
    this.life.update(S, t, dt, c, this.fx.hf, this.wx.w, this.fx, m && !m.dead ? m : S.lead, this.night); this.sea.update(this.gl, t, dt, c.x, c.z, sea, mael);
    const gl = this.gl, uc = this.ucam; uc.position.copy(this.cam.position); uc.quaternion.copy(this.cam.quaternion); uc.projectionMatrix.copy(this.cam.projectionMatrix); uc.projectionMatrixInverse.copy(this.cam.projectionMatrixInverse); uc.updateMatrixWorld(); gl.setRenderTarget(this.sea.under); gl.getClearColor(this.cc ||= C(0)); gl.setClearColor(U.uDeepC.value); U.uUnder.value = 1; gl.render(this.scene, uc); U.uUnder.value = 0; gl.setRenderTarget(null); gl.setClearColor(this.cc); gl.shadowMap.needsUpdate = true; gl.render(this.scene, this.cam);
  }
  adapt(ms) { // keep it smooth on weak machines: draw fewer pixels, but only while that helps
    if (ms > 250) return; this.ft = lerp(this.ft, ms, 0.05); if ((this.fc = (this.fc || 0) + 1) < 90) return; this.fc = 0; let d = this.dpr;
    if (this.tried) { const T = this.tried; this.tried = null; if (this.ft > T.ft * 0.94) { d = T.dpr; this.stuck = (this.stuck || 0) + 1; this.hold = 12 * this.stuck; } } // the limit is elsewhere
    else if (this.hold > 0) this.hold--;
    else if (this.ft > 21.5 && d > 0.62) { this.tried = { ft: this.ft, dpr: d }; d = Math.max(0.6, d * 0.8); this.good = 0; }
    else if (this.ft < 17.4 && d < this.max) { if (++this.good > 6) { d = Math.min(this.max, d * 1.12); this.good = 0; } } else this.good = 0;
    if (Math.abs(d - this.dpr) > 0.02) { this.dpr = d; this.resize(); }
  }
}
void MAEL_R; void TAU; void DECK; void CLASSES;
