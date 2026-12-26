// The little round chart in the corner. Up is always where the camera looks.
import { CLASSES, TOWER, FAC_COLOR } from './data.js';
import { pcol } from './ui.js';
const R = 640, TAU = Math.PI * 2, LAND = ['#b7a56c', '#e3e6e2', '#6e4b40', '#858b6d', '#aaa873'];

export class MiniMap {
  constructor(ui, c) { this.ui = ui; this.c = c; this.g = c.getContext('2d'); this.t = 0; }
  poly(W, o) { return (o.poly ||= Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * TAU, e = W.edge(o, o.x + Math.sin(a), o.z + Math.cos(a)); return [o.x + Math.sin(a) * e, o.z + Math.cos(a) * e]; })); }
  draw(S, V, m, goal) {
    const now = performance.now(); if (now - this.t < 40 || !this.c.clientWidth) return; this.t = now;
    const D = Math.min(devicePixelRatio || 1, 2), w = Math.round(this.c.clientWidth * D), g = this.g; if (this.c.width !== w) this.c.width = this.c.height = w;
    const h = w / 2, k = h / R, sn = Math.sin(V.yaw), cs = Math.cos(V.yaw), P = (x, z) => { const a = x - m.x, b = z - m.z; return [h + (b * sn - a * cs) * k, h - (a * sn + b * cs) * k]; };
    const bg = g.createRadialGradient(h, h, h * 0.1, h, h, h); bg.addColorStop(0, '#1d5566'); bg.addColorStop(0.75, '#123b4a'); bg.addColorStop(1, '#0a2430'); g.fillStyle = bg; g.fillRect(0, 0, w, w); g.lineJoin = 'round';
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
    for (const p of S.players) { if (p.sid === m.id || p.ab) continue; const s = S.ships.get(p.sid), q = s?.vis ? s : p; if (Math.hypot(q.x - m.x, q.z - m.z) < R * 0.95 && s) hull(q.x, q.z, s.rot, 8 * D, pcol(p.c)); else rim(q.x, q.z, pcol(p.c)); }
    { const a = V.cam.fov * 0.0087 * Math.min(1.6, V.w / V.hh), f = g.createRadialGradient(h, h, 0, h, h, h * 0.8); f.addColorStop(0, 'rgba(255,255,255,.2)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(h, h); g.arc(h, h, h * 0.8, -Math.PI / 2 - a, -Math.PI / 2 + a); g.fill(); } // what the camera sees
    hull(m.x, m.z, m.rot, 9 * D, '#fff6df');
    const n = (t, x, z, c) => { const l = h - 9 * D, a = (z * sn - x * cs) * l, b = -(x * sn + z * cs) * l; g.font = `700 ${11 * D}px Georgia,serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3 * D; g.strokeStyle = 'rgba(6,18,24,.85)'; g.strokeText(t, h + a, h + b); g.fillStyle = c; g.fillText(t, h + a, h + b); }; n('N', 0, -1, '#ffcb5c'); n('E', 1, 0, '#c9d6d2'); n('S', 0, 1, '#c9d6d2'); n('W', -1, 0, '#c9d6d2');
  }
}
