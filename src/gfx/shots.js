// A small photo studio. Shop pictures are taken from the real models, so a new part or ship gets its picture for free.
import * as T from '../../vendor/three.module.min.js';
import { partModel, shipModel } from './ships.js';
import { workModel } from './works.js';

const N = 176, curve = (x) => { x *= 0.95; x = Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14))); return 255 * (x < 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055); };
export class Studio {
  constructor(gl, env) { this.gl = gl; this.env = env; this.got = new Map(); this.todo = []; }
  // the picture for a key: "m:cannon" is a part, "a:1" is ammunition, "s:2:5" is ship class 2 in paint 5
  url(key) { const u = this.got.get(key); if (u === undefined) { this.got.set(key, ''); this.todo.push(key); } return u || ''; }
  img(key, c = '') { const u = this.url(key); return `<img class="ph ${c}" data-pic="${key}" alt="" ${u ? `src="${u}"` : 'style="opacity:0"'}>`; }
  tick() { // one a frame, and only when somebody is waiting for it
    const key = this.todo.shift(); if (!key) return; let u = ''; try { u = this.take(key); } catch (e) { console.warn('no picture for', key, e); } this.got.set(key, u); if (u) for (const i of document.querySelectorAll('img[data-pic]')) if (i.dataset.pic === key) { i.src = u; i.style.opacity = 1; }
  }
  set() {
    const s = (this.scene = new T.Scene()); s.environment = this.env; s.environmentIntensity = 0.55; const L = (c, i, x, y, z) => { const l = new T.DirectionalLight(c, i); l.position.set(x, y, z); s.add(l); }; L('#fff0d8', 3.4, -4, 7, 6); L('#9fc4e0', 1.1, 6, 2, -5); L('#ffd9a0', 0.7, 5, 1, 6);
    this.cam = new T.PerspectiveCamera(24, 1, 0.1, 400); this.rt = new T.WebGLRenderTarget(N * 2, N * 2, { type: T.HalfFloatType }); this.buf = new Uint16Array(N * N * 16);
  }
  take(key) {
    if (!this.scene) this.set(); const [k, a, b] = key.split(':'), gl = this.gl, S = this.scene, m = k === 's' ? shipModel(+a, +b || 0) : k === 'b' ? workModel(+a) : partModel(k === 'a' ? 'a' + a : a), G = new T.Group(); G.add(m.g); S.add(G); G.updateMatrixWorld(true);
    const B = new T.Box3(), t = new T.Box3(), C = new T.Vector3(), q = new T.Vector3(); G.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); B.union(t.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } }); B.getCenter(C);
    const yaw = m.yaw ?? 0.7, up = m.up ?? 0.42, D = new T.Vector3(Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up)), cam = this.cam, tan = Math.tan((cam.fov * Math.PI) / 360); let d = 1; // step back until every corner fits
    cam.position.copy(C).add(D); cam.lookAt(C); cam.updateMatrixWorld(); const X = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), Y = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    G.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position, step = Math.max(1, (p.count / 300) | 0); for (let i = 0; i < p.count; i += step) { q.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).sub(C); d = Math.max(d, q.dot(D) + Math.max(Math.abs(q.dot(X)), Math.abs(q.dot(Y))) / tan); } });
    cam.position.copy(C).addScaledVector(D, d * (m.far || 1.04)); cam.updateMatrixWorld(); cam.near = d * 0.05; cam.far = d * 4; cam.updateProjectionMatrix();
    const old = gl.getRenderTarget(), cc = gl.getClearColor(new T.Color()), ca = gl.getClearAlpha(); gl.setRenderTarget(this.rt); gl.setClearColor(0, 0); gl.clear(); gl.render(S, cam); gl.readRenderTargetPixels(this.rt, 0, 0, N * 2, N * 2, this.buf); gl.setRenderTarget(old); gl.setClearColor(cc, ca);
    S.remove(G); m.end?.(); const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), I = g.createImageData(N, N), H = T.DataUtils.fromHalfFloat, W = N * 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let r = 0, e = 0, l = 0, al = 0; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = ((W - 1 - (y * 2 + v)) * W + x * 2 + u) * 4, w = Math.min(1, H(this.buf[i + 3])); if (w <= 0) continue; r += curve(H(this.buf[i])); e += curve(H(this.buf[i + 1])); l += curve(H(this.buf[i + 2])); al += w; } if (!al) continue; const o = (y * N + x) * 4; I.data[o] = r / al; I.data[o + 1] = e / al; I.data[o + 2] = l / al; I.data[o + 3] = al * 63.75; }
    g.putImageData(I, 0, 0); return c.toDataURL('image/webp', 0.9);
  }
}
