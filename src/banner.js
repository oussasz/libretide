// The flag a captain draws. It travels as one short word: "1", the pattern, three dyes, then what was put on it, in order.
//   s shape dye x y size turn      a shape
//   l dye width n (x y)*n          a line drawn by hand
// Every value is one letter of ABC below (0 to 63). Only ever add to the end of DYES, PATTERNS and SHAPES: flags hold their positions.
import { COLORS, drawFrom, DRAW_MAX } from './data.js';

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', W = 256, H = 150, TAU = Math.PI * 2;
export const DYES = ['#15171a', '#e9e2d0', '#8e2219', '#c2452c', '#d9822b', '#dcae48', '#7f8b3a', '#2f5b3a', '#1f6f6b', '#5f9fb5', '#21426e', '#141f3d', '#58305c', '#b8778a', '#6b4526', '#8b8f8d'];
const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill(); };
export const PATTERNS = [
  ['Plain', () => {}], ['Band', (g, a, b) => rect(g, b, 0, 45, W, 60)], ['Three bands', (g, a, b, c) => { rect(g, b, 0, 50, W, 50); rect(g, c, 0, 100, W, 50); }], ['Three pales', (g, a, b, c) => { rect(g, b, 85.3, 0, 85.4, H); rect(g, c, 170.6, 0, 86, H); }],
  ['Halves', (g, a, b) => rect(g, b, 0, 75, W, 75)], ['Side by side', (g, a, b) => rect(g, b, 128, 0, 128, H)], ['Slant', (g, a, b) => poly(g, b, 0, 0, W, H, 0, H)], ['Quarters', (g, a, b) => { rect(g, b, 128, 0, 128, 75); rect(g, b, 0, 75, 128, 75); }],
  ['Cross', (g, a, b, c) => { rect(g, b, 72, 0, 44, H); rect(g, b, 0, 53, W, 44); rect(g, c, 84, 0, 20, H); rect(g, c, 0, 65, W, 20); }], ['Saltire', (g, a, b) => { for (const s of [1, -1]) { g.save(); g.translate(128, 75); g.scale(1, s); g.rotate(Math.atan2(H, W)); rect(g, b, -170, -14, 340, 28); g.restore(); } }],
  ['Border', (g, a, b) => { rect(g, b, 0, 0, W, 18); rect(g, b, 0, H - 18, W, 18); rect(g, b, 0, 0, 18, H); rect(g, b, W - 18, 0, 18, H); }], ['Wedge', (g, a, b, c) => { rect(g, b, 0, 75, W, 75); poly(g, c, 0, 0, 108, 75, 0, H); }], ['Stripes', (g, a, b) => { for (let i = 1; i < 9; i += 2) rect(g, b, 0, (i * H) / 9, W, H / 9); }],
  ['Checks', (g, a, b) => { for (let i = 0; i < 8; i++) for (let k = 0; k < 5; k++) if ((i + k) & 1) rect(g, b, i * 32, k * 30, 32, 30); }],
];
// Shapes live in a box from -50 to 50. "cut" takes the paint away again, so the cloth shows through.
const P = (d) => new Path2D(d);
const cut = (g, f) => { g.globalCompositeOperation = 'destination-out'; f(); g.globalCompositeOperation = 'source-over'; };
const oval = (g, x, y, a, b, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); g.fill(); }, ring = (g, r, w, y = 0) => { g.lineWidth = w; g.beginPath(); g.arc(0, y, r, 0, TAU); g.stroke(); };
const star = (g, n, r, R = 50) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n - Math.PI / 2, q = i & 1 ? r : R; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); };
const bone = (g, a) => { g.save(); g.rotate(a); g.lineWidth = 9; g.beginPath(); g.moveTo(-40, 0); g.lineTo(40, 0); g.stroke(); for (const s of [-1, 1]) { oval(g, s * 42, -6, 7, 7); oval(g, s * 42, 6, 7, 7); } g.restore(); };
const skull = (g) => { g.fill(P('M0-46C-29-46-41-27-39-5C-38 7-31 12-23 16L-20 38C-12 42 12 42 20 38L23 16C31 12 38 7 39-5C41-27 29-46 0-46Z')); cut(g, () => { oval(g, -16, -5, 10.5, 11.5, 0.2); oval(g, 16, -5, 10.5, 11.5, -0.2); g.fill(P('M0 7L-6 19L6 19Z')); g.lineWidth = 2.6; for (const x of [-9, -3, 3, 9]) g.stroke(P(`M${x} 27V41`)); }); };
const sabre = (g, s) => { g.save(); g.scale(s, 1); g.fill(P('M-46-44C-30-40 4-14 24 16L16 23C-6 0-34-26-46-44Z')); g.lineWidth = 7; g.stroke(P('M20 20L38 42')); g.lineWidth = 4.5; g.stroke(P('M10 27C18 34 34 30 32 10')); g.restore(); };
export const SHAPES = [
  ['Skull', skull],
  ['Skull and bones', (g) => { g.save(); g.translate(0, 14); bone(g, 0.5); bone(g, -0.5); g.restore(); g.save(); g.translate(0, -9); g.scale(0.74, 0.74); cut(g, () => oval(g, 0, -3, 45, 49)); skull(g); g.restore(); }],
  ['Swords', (g) => { sabre(g, 1); sabre(g, -1); }],
  ['Anchor', (g) => { ring(g, 8, 8, -38); g.stroke(P('M0-29V42M-20-18H20')); g.lineWidth = 9; g.stroke(P('M-36 10C-34 32-18 42 0 43C18 42 34 32 36 10')); g.fill(P('M-49 20L-36-4L-24 18ZM49 20L36-4L24 18Z')); }],
  ['Wheel', (g) => { ring(g, 30, 7); oval(g, 0, 0, 9, 9); g.lineWidth = 5; for (let i = 0; i < 4; i++) { g.save(); g.rotate((i * Math.PI) / 4); g.stroke(P('M-48 0H48')); g.restore(); } }],
  ['Crown', (g) => { g.fill(P('M-40 36L-47-22L-22 4L0-38L22 4L47-22L40 36Z')); oval(g, -47, -26, 6, 6); oval(g, 47, -26, 6, 6); oval(g, 0, -42, 7, 7); cut(g, () => g.fillRect(-36, 22, 72, 4.5)); }],
  ['Heart', (g) => g.fill(P('M0 44C-66-2-46-44-21-42C-7-41 0-29 0-22C0-29 7-41 21-42C46-44 66-2 0 44Z'))],
  ['Star', (g) => star(g, 5, 19)], ['Bright star', (g) => star(g, 8, 17)],
  ['Crescent', (g) => g.fill(P('M20-43A46 46 0 1 0 20 43A37 37 0 1 1 20-43Z'))],
  ['Sun', (g) => { star(g, 12, 31); cut(g, () => ring(g, 26, 3)); }],
  ['Disc', (g) => oval(g, 0, 0, 46, 46)], ['Ring', (g) => ring(g, 40, 12)], ['Block', (g) => g.fillRect(-42, -42, 84, 84)], ['Bar', (g) => g.fillRect(-50, -9, 100, 18)],
  ['Triangle', (g) => g.fill(P('M0-42L48 40H-48Z'))], ['Diamond', (g) => g.fill(P('M0-49L36 0L0 49L-36 0Z'))], ['Cross', (g) => { g.fillRect(-9, -48, 18, 96); g.fillRect(-34, -24, 68, 18); }],
  ['Fish', (g) => { g.fill(P('M-48-24L-26-4C-8-30 26-30 48 0C26 30-8 30-26 4L-48 24C-42 8-42-8-48-24Z')); cut(g, () => { oval(g, 28, -5, 4.5, 4.5); g.lineWidth = 3; g.stroke(P('M14-16C8-6 8 6 14 16')); }); }],
  ['Waves', (g) => { g.lineWidth = 9; for (const y of [-20, 4, 28]) g.stroke(P(`M-46 ${y}C-38 ${y - 18} -26 ${y - 18} -16 ${y}C-6 ${y + 14} 6 ${y + 14} 16 ${y}C26 ${y - 18} 38 ${y - 18} 46 ${y}`)); }],
  ['Hourglass', (g) => { g.fillRect(-32, -48, 64, 9); g.fillRect(-32, 39, 64, 9); g.fill(P('M-25-36H25C25-14 6-8 6 0C6 8 25 14 25 36H-25C-25 14-6 8-6 0C-6-8-25-14-25-36Z')); cut(g, () => g.fill(P('M-17-31H17C16-24 12-18 6-14H-6C-12-18-16-24-17-31Z'))); }],
];

const put = (n) => ABC[Math.max(0, Math.min(63, Math.round(n)))];
export const blank = () => ({ p: 0, c: [0, 1, 2], o: [{ k: 's', f: 1, c: 1, x: 32, y: 32, s: 40, r: 0 }] });
export function pack(d) {
  let s = '1' + put(d.p) + d.c.map(put).join('');
  for (const q of d.o) s += q.k === 's' ? 's' + put(q.f) + put(q.c) + put(q.x) + put(q.y) + put(q.s) + put(q.r) : 'l' + put(q.c) + put(q.w) + put(q.p.length / 2) + q.p.map(put).join('');
  return s;
}
export function unpack(t) { // whatever comes in, something that can be drawn comes out
  const s = drawFrom(t); if (!s) return null; const v = (i) => Math.max(0, ABC.indexOf(s[i] ?? 'A')), d = { p: v(1) % PATTERNS.length, c: [2, 3, 4].map((i) => v(i) % DYES.length), o: [] };
  for (let i = 5; i < s.length;) {
    if (s[i] === 's' && i + 6 < s.length) { d.o.push({ k: 's', f: v(i + 1) % SHAPES.length, c: v(i + 2) % DYES.length, x: v(i + 3), y: v(i + 4), s: v(i + 5), r: v(i + 6) }); i += 7; }
    else if (s[i] === 'l' && i + 3 < s.length) { const n = v(i + 3), p = []; if (i + 4 + n * 2 > s.length) break; for (let k = 0; k < n * 2; k++) p.push(v(i + 4 + k)); d.o.push({ k: 'l', c: v(i + 1) % DYES.length, w: v(i + 2), p }); i += 4 + n * 2; }
    else break;
  }
  return d;
}
export const fits = (d) => pack(d).length <= DRAW_MAX;
export const sizeOf = (s) => 12 + s * 3;
let TMP;
export function shape(g, f, c, x, y, size, r) { // drawn apart first, so that holes show the cloth underneath
  const S = TMP || (TMP = Object.assign(document.createElement('canvas'), { width: 512, height: 512 })), t = S.getContext('2d'); t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, 512, 512);
  t.translate(256, 256); t.scale(4.4, 4.4); t.fillStyle = t.strokeStyle = c; t.lineCap = t.lineJoin = 'round'; SHAPES[f][1](t); g.save(); g.translate(x, y); g.rotate(r); const w = (size * 512) / 440; g.drawImage(S, -w / 2, -w / 2, w, w); g.restore();
}
function line(g, q) {
  const p = q.p, X = (i) => (p[i * 2] / 63) * W, Y = (i) => (p[i * 2 + 1] / 63) * H, n = p.length / 2; if (!n) return; g.strokeStyle = DYES[q.c]; g.lineWidth = 2 + q.w * 0.6; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(X(0), Y(0));
  if (n < 3) g.lineTo(X(n - 1) + 0.01, Y(n - 1)); else { for (let i = 1; i < n - 1; i++) g.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2); g.lineTo(X(n - 1), Y(n - 1)); } g.stroke();
}
export function paint(g, d) { // onto a surface of 256 by 150
  rect(g, DYES[d.c[0]], 0, 0, W, H); PATTERNS[d.p][1](g, ...d.c.map((i) => DYES[i]));
  for (const q of d.o) if (q.k === 's') shape(g, q.f, DYES[q.c], (q.x / 63) * W, (q.y / 63) * H, sizeOf(q.s), (q.r / 64) * TAU); else line(g, q);
}
export function plain(g, color) { // the flag of a captain who has not drawn one
  rect(g, '#15171a', 0, 0, W, H); rect(g, color, 0, 44, W, 62); g.fillStyle = '#15171a'; g.beginPath(); g.moveTo(40, 88); g.bezierCurveTo(80, 40, 110, 104, 150, 66); g.bezierCurveTo(176, 44, 200, 70, 216, 60); g.bezierCurveTo(196, 96, 160, 76, 140, 92); g.bezierCurveTo(100, 116, 80, 84, 40, 88); g.fill();
}
const GOT = new Map();
export function flagUrl(draw, color = 0) {
  const k = draw || 'c' + color; if (GOT.has(k)) return GOT.get(k); if (GOT.size > 60) GOT.clear(); const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d'), d = unpack(draw);
  if (d) paint(g, d); else plain(g, COLORS[color] || COLORS[0]); const u = c.toDataURL('image/webp', 0.9); GOT.set(k, u); return u;
}
