// Flags: painted once per faction, flown on every masthead.
import * as T from '../../vendor/three.module.min.js';
import { FAC_COLOR } from '../data.js';
import { paint, plain, unpack } from '../banner.js';
let FG; export function flagGeo() { if (!FG) FG = new T.PlaneGeometry(3.4, 2, 14, 3).translate(1.7, 0, 0).rotateY(-Math.PI / 2); return FG.clone(); } // flies along +z
export function waveFlag(m, t, dirY, k = 1) { const p = m.geometry.attributes.position, b = m.userData.b || (m.userData.b = p.array.slice()); for (let i = 0; i < p.count; i++) { const z = b[i * 3 + 2]; p.array[i * 3] = (Math.sin(t * 7 * k - z * 2.1 + b[i * 3 + 1] * 0.6) * 0.13 + Math.sin(t * 11 * k - z * 4.3) * 0.035) * z; p.array[i * 3 + 1] = b[i * 3 + 1] - z * z * 0.04; } p.needsUpdate = true; m.geometry.computeVertexNormals(); m.rotation.y = dirY; }
const MM = new Map();
export function flagMat(fac, color, draw) {
  if (fac === 0 && draw) return drawnMat(draw) || flagMat(0, color); const key = fac + '|' + (fac <= 0 ? color : ''); if (MM.has(key)) return MM.get(key); const c = document.createElement('canvas'); c.width = 256; c.height = 150; const g = c.getContext('2d'), F = (k, x, y, w, h) => { g.fillStyle = k; g.fillRect(x, y, w, h); }, skull = (k) => { g.save(); g.translate(128, 66); g.strokeStyle = g.fillStyle = k; g.lineWidth = 9; g.lineCap = 'round'; for (const s of [1, -1]) { g.beginPath(); g.moveTo(-44 * s, 18); g.lineTo(44 * s, 58); g.stroke(); } g.beginPath(); g.ellipse(0, 0, 27, 29, 0, 0, 7); g.fill(); g.fillRect(-14, 20, 28, 18); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.ellipse(-10, 2, 7, 8, 0, 0, 7); g.ellipse(10, 2, 7, 8, 0, 0, 7); g.ellipse(0, 16, 3, 5, 0, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#0b0a0a'; g.fillRect(-128, -66, 256, 150); g.restore(); };
  if (fac === -1) F('#e9e4d6', 0, 0, 256, 150); if (fac === 0) plain(g, color);
  if (fac === 1) { F('#e8e0cc', 0, 0, 256, 150); F('#2f6b4f', 0, 0, 256, 48); F('#2f6b4f', 0, 102, 256, 48); } if (fac === 2) { F('#1c2f55', 0, 0, 256, 150); F('#e6e2d6', 100, 0, 30, 150); F('#e6e2d6', 0, 60, 256, 30); F('#8d2a26', 108, 0, 14, 150); F('#8d2a26', 0, 68, 256, 14); }
  if (fac === 3) skull('#d9d2c2'); if (fac === 4) { F('#1c2b28', 0, 0, 256, 150); g.globalAlpha = 0.6; F('#6fbfae', 0, 60, 256, 24); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 22; i++) { g.beginPath(); g.ellipse(120 + Math.random() * 136, Math.random() * 150, 5 + Math.random() * 14, 4 + Math.random() * 8, 0, 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over'; }
  worn(g); return cloth(c, key);
}
function worn(g) { // salt, sun and frayed edges
  g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,240,210'},.05)`; g.fillRect(Math.random() * 256, Math.random() * 150, 2 + Math.random() * 50, 1 + Math.random() * 3); } g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 22; i++) g.fillRect(248 - Math.random() * 8, i * 7, 20, Math.random() * 6); g.globalCompositeOperation = 'source-over';
}
function cloth(c, key) {
  const x = new T.CanvasTexture(c); x.colorSpace = T.SRGBColorSpace; x.anisotropy = 4; const m = new T.MeshStandardMaterial({ map: x, side: T.DoubleSide, roughness: 0.95, alphaTest: 0.5 }); if (key) MM.set(key, m); return m;
}
const BM = new Map();
export function bannerMat(s) { // a sponsor's name, painted on canvas and hung at a port
  if (BM.has(s.n)) return BM.get(s.n); const c = document.createElement('canvas'); c.width = 1024; c.height = 376; const g = c.getContext('2d'), m = cloth(c), draw = (pic) => {
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#ddd0b2'; g.fillRect(0, 0, 1024, 376); g.strokeStyle = '#4a3322'; g.lineWidth = 7; g.strokeRect(24, 24, 976, 328); let x = 512, w = 900; if (pic) { const k = Math.min(300 / pic.width, 250 / pic.height); g.drawImage(pic, 210 - (pic.width * k) / 2, 188 - (pic.height * k) / 2, pic.width * k, pic.height * k); x = 680; w = 580; }
    g.fillStyle = '#33231a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 150px Georgia, serif'; g.font = `700 ${Math.min(150, (150 * w) / g.measureText(s.n).width) | 0}px Georgia, serif`; g.fillText(s.n, x, 172); g.font = 'italic 40px Georgia, serif'; g.fillText('sponsor of this harbour', x, 300, w);
    g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${Math.random() < 0.6 ? '60,40,20' : '255,244,220'},.05)`; g.fillRect(Math.random() * 1024, Math.random() * 376, 4 + Math.random() * 160, 1 + Math.random() * 5); } m.map.needsUpdate = true;
  }; draw(); if (s.img) { const i = new Image(); i.onload = () => draw(i); i.src = s.img; } BM.set(s.n, m); return m;
}
const DM = new Map();
function drawnMat(t) { // what a captain drew
  let m = DM.get(t); if (m !== undefined) return m; const d = unpack(t); if (!d) { DM.set(t, null); return null; } if (DM.size > 80) for (const [k, o] of DM) { if (DM.size < 60) break; DM.delete(k); o?.map.dispose(); o?.dispose(); }
  const c = document.createElement('canvas'); c.width = 512; c.height = 300; const g = c.getContext('2d'); g.scale(2, 2); paint(g, d); worn(g); m = cloth(c); DM.set(t, m); return m;
}
void FAC_COLOR;
