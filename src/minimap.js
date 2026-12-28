// The compass in the corner: a round chart in a brass case. Up is always where the camera looks.
// The case hangs loose: it swings with the ship, shakes with the guns, and can be grabbed with the mouse.
import { CLASSES, TOWER, FAC_COLOR } from './data.js';
import { pcol } from './ui.js';
const TAU = Math.PI * 2, LAND = ['#b7a56c', '#e3e6e2', '#6e4b40', '#858b6d', '#aaa873'];

export class MiniMap {
  constructor(ui, box) {
    this.ui = ui; this.box = box; this.c = box.querySelector('canvas'); this.g = this.c.getContext('2d'); this.t = 0; this.R = 640; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; this.s = {}; for (const k of ['x', 'y', 'rx', 'ry', 'rz', 'n']) this.s[k] = { p: 0, v: 0 }; let d = null; const mid = () => { const b = box.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, b.width / 2]; };
    box.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); const [x, y, r] = mid(), l = Math.hypot(e.clientX - x, e.clientY - y); try { box.setPointerCapture(e.pointerId); } catch { /* fine without */ } d = this.d = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, ring: l > r * 0.72, a: Math.atan2(e.clientY - y, e.clientX - x), z: this.s.rz.p, far: 0, turn: 0 }; box.classList.add('held'); });
    box.addEventListener('pointermove', (e) => { if (!d) return; d.dx = e.clientX - d.x; d.dy = e.clientY - d.y; d.far = Math.max(d.far, Math.hypot(d.dx, d.dy)); if (d.ring) { const [x, y] = mid(), a = Math.atan2(e.clientY - y, e.clientX - x); d.turn += Math.atan2(Math.sin(a - d.a), Math.cos(a - d.a)); d.a = a; } });
    const up = (e) => { if (!d) return; const tap = d.far < 6 && e.type === 'pointerup'; d = this.d = null; box.classList.remove('held'); if (tap) ui.do('map', []); }; box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter') ui.do('map', []); }); box.addEventListener('wheel', (e) => { e.preventDefault(); this.R = Math.min(1500, Math.max(260, this.R * (e.deltaY > 0 ? 1.15 : 0.87))); }, { passive: false });
  }
  swing(V, m, dt) { // loose springs: each one is pulled to where it hangs, overshoots a little and settles
    const S = this.s, d = this.d, v = V.ships.V.get(m.id), sh = this.calm ? 0 : V.fx.shake, go = this.calm ? 0 : 1, soft = (q) => q / (1 + Math.abs(q) / 110), n = Math.max(1, Math.ceil(dt / 0.012)), h = Math.min(dt, 0.1) / n, k = (q, to, K, D) => { q.v += ((to - q.p) * K - q.v * D) * h; q.p += q.v * h; };
    if (sh > 0.05) { const j = sh * sh * 90; S.x.v += (Math.random() - 0.5) * j; S.y.v += (Math.random() - 0.5) * j; S.rz.v += (Math.random() - 0.5) * sh * 1.4; S.n.v += (Math.random() - 0.5) * sh * 3; }
    const yaw = V.yaw, dy = Math.atan2(Math.sin(yaw - (this.yw ?? yaw)), Math.cos(yaw - (this.yw ?? yaw))); this.yw = yaw; S.n.p -= dy * 0.7 * go; S.rz.v += dy * 0.5 * go; // the needle is late when she turns
    for (let i = 0; i < n; i++) { k(S.x, d && !d.ring ? soft(d.dx) : 0, d ? 260 : 70, d ? 26 : 7); k(S.y, d && !d.ring ? soft(d.dy) : 0, d ? 260 : 70, d ? 26 : 7); k(S.rz, d?.ring ? d.z + d.turn : (d ? S.x.v * 0.0006 : 0), d ? 200 : 26, d ? 24 : 3.4); k(S.rx, ((v?.p || 0) * 1.5 - S.y.v * 0.0009) * go, 46, 4.6); k(S.ry, ((v?.roll || 0) * 1.5 + S.x.v * 0.0009) * go, 46, 4.6); k(S.n, 0, 38, 2.4); }
    const f = (q, a) => Math.max(-a, Math.min(a, q.p)); this.box.style.transform = `perspective(620px) translate(${S.x.p.toFixed(2)}px,${S.y.p.toFixed(2)}px) rotateX(${f(S.rx, 0.6).toFixed(4)}rad) rotateY(${f(S.ry, 0.6).toFixed(4)}rad)`; this.box.lastChild.style.transform = `rotate(${S.rz.p.toFixed(4)}rad)`; this.box.children[1].style.transform = `translate(${(-f(S.ry, 0.6) * 60).toFixed(1)}px,${(f(S.rx, 0.6) * 60).toFixed(1)}px)`;
  }
  poly(W, o) { return (o.poly ||= Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * TAU, e = W.edge(o, o.x + Math.sin(a), o.z + Math.cos(a)); return [o.x + Math.sin(a) * e, o.z + Math.cos(a) * e]; })); }
  draw(S, V, m, goal, dt = 0.016) {
    if (!this.c.clientWidth) return; this.swing(V, m, dt); const R = this.R, now = performance.now(); if (now - this.t < 32 || !this.c.clientWidth) return; this.t = now;
    const D = Math.min(devicePixelRatio || 1, 2), w = Math.round(this.c.clientWidth * D), g = this.g; if (this.c.width !== w) this.c.width = this.c.height = w;
    const h = w / 2, k = h / R, sn = Math.sin(V.yaw), cs = Math.cos(V.yaw), P = (x, z) => { const a = x - m.x, b = z - m.z; return [h + (b * sn - a * cs) * k, h - (a * sn + b * cs) * k]; };
    const bg = g.createRadialGradient(h, h, h * 0.1, h, h, h); bg.addColorStop(0, '#3b6f78'); bg.addColorStop(0.7, '#23505c'); bg.addColorStop(1, '#0e2c36'); g.fillStyle = bg; g.fillRect(0, 0, w, w); g.lineJoin = 'round';
    g.strokeStyle = 'rgba(214,232,228,.13)'; g.lineWidth = D; for (const r of [0.33, 0.66]) { g.beginPath(); g.arc(h, h, h * r, 0, TAU); g.stroke(); }
    let make = 2; // new outlines are measured a few at a time
    for (const o of S.world.islands) {
      if (Math.hypot(o.x - m.x, o.z - m.z) > R + o.r * 1.3) continue; if (!o.poly && make-- <= 0) continue;
      g.beginPath(); for (const p of this.poly(S.world, o)) g.lineTo(...P(p[0], p[1])); g.closePath(); g.strokeStyle = 'rgba(120,214,206,.28)'; g.lineWidth = 7 * D; g.stroke(); g.fillStyle = o.rock ? '#7d7768' : LAND[o.biome]; g.fill(); g.strokeStyle = 'rgba(20,14,6,.55)'; g.lineWidth = D; g.stroke();
      if (o.lm && !S.me.lm.includes(o.id)) { const [x, y] = P(o.x, o.z), q = 4.5 * D; g.fillStyle = '#7a2f10'; g.beginPath(); g.moveTo(x, y - q); g.lineTo(x + q * 0.7, y); g.lineTo(x, y + q); g.lineTo(x - q * 0.7, y); g.fill(); }
    }
    S.world.ports.forEach((o, i) => { if (Math.hypot(o.x - m.x, o.z - m.z) > R + 60) return; const [x, y] = P(o.x, o.z), own = S.story.own[i]; g.strokeStyle = '#1a1208'; g.lineWidth = 1.6 * D; g.beginPath(); g.moveTo(x, y + 4 * D); g.lineTo(x, y - 10 * D); g.stroke(); g.fillStyle = own === 0 ? '#f0b63e' : FAC_COLOR[own]; g.beginPath(); g.moveTo(x, y - 10 * D); g.lineTo(x + 10 * D, y - 7 * D); g.lineTo(x, y - 3.5 * D); g.closePath(); g.fill(); g.stroke(); });
    const dot = (x, z, r, col) => { const [a, b] = P(x, z); if (Math.hypot(a - h, b - h) > h) return; g.fillStyle = col; g.beginPath(); g.arc(a, b, r * D, 0, TAU); g.fill(); };
    for (const i of S.items.values()) dot(i.x, i.z, 1.4, 'rgba(255,232,180,.75)'); for (const q of S.mons.values()) if (q.vis !== false && q.type < 3) dot(q.x, q.z, 4, '#ff5b43');
    const hull = (x, z, rot, s, col) => { const [a, b] = P(x, z); g.save(); g.translate(a, b); g.rotate(V.yaw - rot); g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * 0.72, 0, s * 0.42, s * 0.8); g.lineTo(-s * 0.42, s * 0.8); g.quadraticCurveTo(-s * 0.72, 0, 0, -s); g.fillStyle = col; g.fill(); g.strokeStyle = '#0b1418'; g.lineWidth = 1.2 * D; g.stroke(); g.restore(); };
    for (const s of S.ships.values()) if (s.vis !== false && !s.dead && s.id !== m.id && !s.pid && !s.mate) { if (s.cls === TOWER) { dot(s.x, s.z, 2.6, FAC_COLOR[s.fac]); continue; } const bad = s.id === S.me.foe || s.war; hull(s.x, s.z, s.rot, (5 + CLASSES[s.cls].g) * D, s.owner ? '#e9d9a8' : bad ? '#ff5b43' : FAC_COLOR[s.fac]); }
    const rim = (x, z, col, big) => { // things that matter stay on the edge when they are too far away
      let [a, b] = P(x, z), d = Math.hypot(a - h, b - h), lim = h - 8 * D; const far = d > lim; if (far) { a = h + ((a - h) / d) * lim; b = h + ((b - h) / d) * lim; } g.save(); g.translate(a, b); g.fillStyle = col; g.strokeStyle = '#0b1418'; g.lineWidth = 1.3 * D; g.beginPath();
      if (far) { g.rotate(Math.atan2(a - h, h - b)); g.moveTo(0, -6 * D); g.lineTo(5 * D, 5 * D); g.lineTo(-5 * D, 5 * D); g.closePath(); } else g.arc(0, 0, (big ? 4.5 + Math.sin(now / 220) : 4) * D, 0, TAU); g.fill(); g.stroke(); g.restore();
    };
    if (goal?.x !== undefined) rim(goal.x, goal.z, goal.war ? '#ff8560' : '#ffcb5c', 1); const v = S.evn, e = v && this.ui.evAt(v); if (e) rim(e.x, e.z, '#7fe3f5', 1); if (this.ui.way) rim(this.ui.way.x, this.ui.way.z, '#ffffff');
    for (const p of S.players) { if (p.sid === (S.my?.id ?? m.id) || p.ab) continue; const s = S.ships.get(p.sid), q = s?.vis ? s : p; if (Math.hypot(q.x - m.x, q.z - m.z) < R * 0.95 && s) hull(q.x, q.z, s.rot, 8 * D, pcol(p.c)); else rim(q.x, q.z, pcol(p.c)); }
    { const a = V.cam.fov * 0.0087 * Math.min(1.6, V.w / V.hh), f = g.createRadialGradient(h, h, 0, h, h, h * 0.8); f.addColorStop(0, 'rgba(255,255,255,.2)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(h, h); g.arc(h, h, h * 0.8, -Math.PI / 2 - a, -Math.PI / 2 + a); g.fill(); } // what the camera sees
    for (const id in S.land?.S || {}) { const I = S.land.S[id], o = I.by && S.world.islands[id]; if (o) dot(o.x, o.z, 3.4, pcol(I.c)); } for (const w of S.walk?.values() || []) if (w.vis && w !== S.mine) dot(w.x, w.z, 2.6, pcol(w.c));
    if (m === S.mine) { if (S.my) hull(S.my.x, S.my.z, S.my.rot, 8 * D, '#d9c39a'); g.save(); g.translate(h, h); g.rotate(V.yaw - m.rot); g.beginPath(); g.moveTo(0, -8 * D); g.lineTo(5.5 * D, 6 * D); g.lineTo(0, 3 * D); g.lineTo(-5.5 * D, 6 * D); g.closePath(); g.fillStyle = '#fff6df'; g.fill(); g.strokeStyle = '#0b1418'; g.lineWidth = 1.2 * D; g.stroke(); g.restore(); } else hull(m.x, m.z, m.rot, 9 * D, '#fff6df');
    // the card: a real compass rose turns with the world, its needle floats over the chart
    const lab = (t, x, z, c, q) => { const l = h - 10 * D, a = (z * sn - x * cs) * l, b = -(x * sn + z * cs) * l; g.font = `700 ${q * D}px Georgia,serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3 * D; g.strokeStyle = 'rgba(12,20,22,.9)'; g.strokeText(t, h + a, h + b); g.fillStyle = c; g.fillText(t, h + a, h + b); }; lab('N', 0, -1, '#ff9d7a', 14); lab('E', 1, 0, '#e8dcc0', 11); lab('S', 0, 1, '#e8dcc0', 11); lab('W', -1, 0, '#e8dcc0', 11);
    const dir = Math.atan2(-sn, -cs) + this.s.n.p, l = h * 0.74, w2 = 4.2 * D; g.save(); g.translate(h, h); g.rotate(dir); g.globalAlpha = 0.86; g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 4 * D; g.shadowOffsetY = 2 * D;
    for (const [q, A, B] of [[-1, '#c8452f', '#8c2416'], [1, '#d9dcd6', '#8f989a']]) for (const e of [-1, 1]) { g.beginPath(); g.moveTo(0, q * l); g.lineTo(e * w2, q * 14 * D); g.lineTo(0, q * 14 * D); g.closePath(); g.fillStyle = e < 0 ? A : B; g.fill(); }
    g.restore(); void w;
  }
}
