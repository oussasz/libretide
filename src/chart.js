// The paper chart: borders, islands found so far, friends, courses.
import { CAPITALS, clamp, WORLD_R } from './core.js';
import { FAC_COLOR } from './data.js';
import { pcol } from './ui.js';
const SERIF = '"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif';

export class Chart {
  constructor(ui, root) {
    this.ui = ui; this.c = document.createElement('canvas'); this.c.id = 'map'; this.c.hidden = true; root.append(this.c); this.on = false; this.z = 1; this.px = 0; this.pz = 0; const c = this.c; let d = null;
    c.addEventListener('pointerdown', (e) => { d = { x: e.clientX, y: e.clientY, px: this.px, pz: this.pz, m: 0 }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.hypot(dx, dy) > 5) d.m = 1; if (d.m) { this.px = d.px - dx / this.k; this.pz = d.pz - dy / this.k; } });
    c.addEventListener('pointerup', (e) => { if (d && !d.m) { const w = this.toWorld(e.clientX, e.clientY), u = this.ui; if (u.way && Math.hypot(u.way.x - w.x, u.way.z - w.z) * this.k < 14) u.way = null; else u.way = w; } d = null; });
    c.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); const a = this.toWorld(e.clientX, e.clientY); this.z = clamp(this.z * Math.exp(-e.deltaY * 0.0014), 1, 6); this.scale(); const b = this.toWorld(e.clientX, e.clientY); this.px += a.x - b.x; this.pz += a.z - b.z; }, { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  bind(S) { this.S = S; this.base = null; this.show(0); }
  scale() { this.k = (Math.min(innerWidth, innerHeight) / (WORLD_R * 2.06)) * this.z; const m = WORLD_R * (1 - 1 / this.z); this.px = clamp(this.px, -m - 600, m + 600); this.pz = clamp(this.pz, -m, m); }
  toWorld(x, y) { return { x: (x - innerWidth / 2) / this.k + this.px, z: (y - innerHeight / 2) / this.k + this.pz }; }
  show(v) { this.on = !!v; this.c.hidden = !v; if (v) { this.z = 1; this.px = this.pz = 0; this.scale(); this.ui.close(); } }

  bake(st) { // waters and borders, painted once per change of hands
    const N = 260, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), I = g.createImageData(N, N), W = this.S.world;
    const Z = (this.zones ||= (() => { const q = new Int8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = ((i + 0.5) / N - 0.5) * WORLD_R * 2, z = ((j + 0.5) / N - 0.5) * WORLD_R * 2; q[j * N + i] = x * x + z * z > WORLD_R * WORLD_R ? -2 : W.zone(x, z); } return q; })());
    const T = FAC_COLOR.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
    for (let q = 0; q < N * N; q++) {
      const z = Z[q]; let col = [214, 196, 158], a = 0;
      if (z >= 0) { const o = st.own[z], e = [q - 1, q + 1, q - N, q + N].some((p) => Z[p] !== undefined && Z[p] !== z && (Z[p] < 0 || st.own[Z[p]] !== o)), s = !e && [q - 1, q - N].some((p) => Z[p] !== z); col = T[o]; a = e ? 190 : s ? 70 : o === 0 ? 74 : 40; } else if (z === -1) { col = [20, 34, 44]; a = 90; }
      I.data.set([...col, a], q * 4);
    }
    g.putImageData(I, 0, 0); this.base = c; this.key = JSON.stringify(st.own);
  }

  draw(m, goal) {
    if (!this.on) return; const S = this.S, st = S.story, c = this.c, D = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    if (this.seed !== S.seed) { this.seed = S.seed; this.zones = null; this.base = null; } if (!this.base || this.key !== JSON.stringify(st.own)) this.bake(st);
    if (c.width !== Math.floor(W * D) || c.height !== Math.floor(H * D)) { c.width = W * D; c.height = H * D; }
    this.scale(); const g = c.getContext('2d'), k = this.k, X = (x) => (x - this.px) * k + W / 2, Y = (z) => (z - this.pz) * k + H / 2; g.setTransform(D, 0, 0, D, 0, 0);
    // paper
    const bg = g.createRadialGradient(W / 2, H / 2, H * 0.1, W / 2, H / 2, W * 0.75); bg.addColorStop(0, '#d9c79f'); bg.addColorStop(0.6, '#c6b083'); bg.addColorStop(1, '#6f5a3a'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (!this.tex) { this.tex = new Image(); this.tex.src = 'assets/t/sand.webp'; }
    if (this.tex.complete && this.tex.width) { g.globalAlpha = 0.3; g.globalCompositeOperation = 'multiply'; g.fillStyle = g.createPattern(this.tex, 'repeat'); g.fillRect(0, 0, W, H); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    g.strokeStyle = 'rgba(60,40,20,.16)'; g.lineWidth = 1; for (let a = 0; a < 16; a++) { const t = (a / 16) * Math.PI * 2; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(Math.sin(t) * WORLD_R), Y(Math.cos(t) * WORLD_R)); g.stroke(); }
    g.globalCompositeOperation = 'multiply'; g.drawImage(this.base, X(-WORLD_R), Y(-WORLD_R), WORLD_R * 2 * k, WORLD_R * 2 * k); g.globalCompositeOperation = 'source-over';
    g.strokeStyle = 'rgba(60,40,20,.6)'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(0), Y(0), WORLD_R * k, 0, 7); g.stroke();
    if (st.step < 8) { g.strokeStyle = 'rgba(20,30,40,.55)'; g.beginPath(); for (let a = 0; a < 26; a += 0.15) { const r = 330 * (1 - a / 27); g.lineTo(X(Math.sin(a) * r), Y(Math.cos(a) * r)); } g.stroke(); }
    // land
    g.textAlign = 'center'; const F = new Set(st.found);
    for (const o of S.world.islands) {
      if (o.rock || !(F.has(o.id) || o.cap !== undefined)) continue;
      const P = (o.poly ||= Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * 6.2832, e = S.world.edge(o, o.x + Math.sin(a), o.z + Math.cos(a)); return [o.x + Math.sin(a) * e, o.z + Math.cos(a) * e]; }));
      g.beginPath(); for (const p of P) g.lineTo(X(p[0]), Y(p[1])); g.closePath(); g.fillStyle = F.has(o.id) ? ['#8d9a5e', '#e6e6df', '#6b4a3e', '#7f8a6c', '#93a070'][o.biome] : 'rgba(90,70,45,.35)'; g.fill(); g.strokeStyle = '#3b2714'; g.lineWidth = 1.2; g.stroke();
      if (o.cap === undefined && this.z > 1.9) { g.font = `italic 12px ${SERIF}`; g.fillStyle = '#4a3520'; g.fillText(o.name, X(o.x), Y(o.z + o.r) + 13); }
    }
    CAPITALS.forEach((q, i) => {
      const x = X(q.x), y = Y(q.z), own = st.own[i], b = Y(q.z + q.r); g.fillStyle = own === 0 ? '#a8741a' : FAC_COLOR[own]; g.strokeStyle = '#2a1a0c'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 17); g.stroke(); g.beginPath(); g.moveTo(x, y - 17); g.lineTo(x + 13, y - 13); g.lineTo(x, y - 8); g.closePath(); g.fill(); g.stroke();
      g.font = `600 ${this.z > 1.6 ? 15 : 13}px ${SERIF}`; g.fillStyle = '#24160a'; g.fillText(q.name, x, b + 14); if (st.fort[i] && own === 0) g.fillText('▲'.repeat(st.fort[i]), x, b + 27);
      if (q.boss && !st.shards[q.boss] && st.step >= 5) { g.fillStyle = '#7a1f14'; g.font = `italic 12px ${SERIF}`; g.fillText('a shard lies here', x, b + 28); }
    });
    // what we are after
    const mark = (x, z, col, t) => { g.strokeStyle = col; g.lineWidth = 3; const a = X(x), b = Y(z); g.beginPath(); g.moveTo(a - 6, b - 6); g.lineTo(a + 6, b + 6); g.moveTo(a + 6, b - 6); g.lineTo(a - 6, b + 6); g.stroke(); if (t) { g.font = `italic 12px ${SERIF}`; g.fillStyle = col; g.fillText(t, a, b - 11); } };
    for (const i of S.me.maps) { const o = S.world.islands[i]; mark(o.x, o.z, '#9c2415', 'treasure'); }
    for (const q of S.me.quests) { const p = q.x !== undefined ? q : q.t === 'dig' ? S.world.islands[q.isl] : CAPITALS[q.to]; mark(p.x, p.z, '#5b3a86', this.ui.qtext(q)[0]); }
    if (goal?.x !== undefined) { g.strokeStyle = '#9c2415'; g.lineWidth = 2; g.beginPath(); g.arc(X(goal.x), Y(goal.z), 15 + Math.sin(performance.now() / 300) * 2, 0, 7); g.stroke(); }
    const w = this.ui.way; if (w && m) { g.setLineDash([7, 6]); g.strokeStyle = '#24160a'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(X(m.x), Y(m.z)); g.lineTo(X(w.x), Y(w.z)); g.stroke(); g.setLineDash([]); mark(w.x, w.z, '#24160a'); }
    for (const p of S.players) {
      const s = S.ships.get(p.sid), me = p.sid === S.me.sid; if (p.ab && !me) continue; const x = X(me && m ? m.x : p.x), y = Y(me && m ? m.z : p.z), r = me && m ? m.rot : s?.rot ?? 0;
      g.save(); g.translate(x, y); g.rotate(Math.PI - r); g.fillStyle = pcol(p.c); g.strokeStyle = '#1c1108'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11); g.quadraticCurveTo(8, 0, 5, 9); g.lineTo(-5, 9); g.quadraticCurveTo(-8, 0, 0, -11); g.stroke(); g.fill(); g.restore(); g.font = `600 13px ${SERIF}`; g.fillStyle = '#1c1108'; g.fillText(me ? 'You' : p.n, x, y - 16);
    }
    g.fillStyle = 'rgba(36,22,10,.8)'; g.font = `italic 14px ${SERIF}`; g.fillText('Click to set a course. Wheel to look closer.', W / 2, H - 18);
  }
}
