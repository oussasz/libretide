// The paper chart: borders, islands found so far, friends, courses.
import { CAPITALS, clamp, WORLD_R } from './core.js';
import { FAC_COLOR } from './data.js';
import { pcol } from './ui.js';
import { LMN } from './text.js';
const SERIF = '"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif';

export class Chart {
  constructor(ui, root) {
    this.ui = ui; this.c = document.createElement('canvas'); this.c.id = 'map'; this.c.hidden = true; root.append(this.c); this.on = false; this.z = 1; this.px = 0; this.pz = 0; const c = this.c; let d = null;
    c.addEventListener('pointerdown', (e) => { d = { x: e.clientX, y: e.clientY, px: this.px, pz: this.pz, m: 0 }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => { if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.hypot(dx, dy) > 5) d.m = 1; if (d.m) { this.px = d.px - dx / this.k; this.pz = d.pz - dy / this.k; this.say('map_move', 0.5, 0.75); } });
    c.addEventListener('pointercancel', () => { d = null; });
    c.addEventListener('pointerup', (e) => { if (d && !d.m) { const w = this.toWorld(e.clientX, e.clientY), u = this.ui; if (u.way && Math.hypot(u.way.x - w.x, u.way.z - w.z) * this.k < 14) u.way = null; else u.way = w; this.say('quill', 0.6); } d = null; });
    c.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); const z = this.z, a = this.toWorld(e.clientX, e.clientY); this.z = clamp(this.z * Math.exp(-e.deltaY * 0.0014), 1, 6); this.scale(); const b = this.toWorld(e.clientX, e.clientY); this.px += a.x - b.x; this.pz += a.z - b.z; if (z !== this.z) this.say('map_move', 0.35, 0.6); }, { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  bind(S) { this.S = S; this.base = null; this.show(0, 1); }
  say(n, v, gap) { this.ui.app.audio.play(n, { v, gap }); }
  scale() { this.k = Math.min(innerHeight / (WORLD_R * 2.34), innerWidth / (WORLD_R * 2.5)) * this.z; const m = WORLD_R * 1.25 * (1 - 1 / this.z); this.px = clamp(this.px, -m - 600, m + 600); this.pz = clamp(this.pz, -m, m); }
  toWorld(x, y) { return { x: (x - innerWidth / 2) / this.k + this.px, z: (y - innerHeight / 2) / this.k + this.pz }; }
  show(v, now) { // drawn out and unrolled, then rolled up again
    v = !!v; if (v !== this.on && !now) this.say(v ? 'map_open' : 'map_close', v ? 0.8 : 0.6); if (v && !this.on) this.t = performance.now(); if (now) this.a = 0; this.on = v; this.c.style.pointerEvents = v ? '' : 'none';
    if (v) { this.c.hidden = false; this.z = 1; this.px = this.pz = 0; this.scale(); this.ui.close(); } else if (now || !this.a) this.c.hidden = true;
  }

  bake(st) { // waters and borders, painted once per change of hands
    const N = 440, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), I = g.createImageData(N, N), W = this.S.world;
    const Z = (this.zones ||= (() => { const q = new Int8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = ((i + 0.5) / N - 0.5) * WORLD_R * 2, z = ((j + 0.5) / N - 0.5) * WORLD_R * 2; q[j * N + i] = x * x + z * z > WORLD_R * WORLD_R ? -2 : W.zone(x, z); } return q; })());
    const T = FAC_COLOR.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
    for (let q = 0; q < N * N; q++) {
      const z = Z[q]; let col = [214, 196, 158], a = 0;
      if (z >= 0) { const o = st.own[z], e = [q - 1, q + 1, q - N, q + N, q - 2, q + 2, q - N * 2, q + N * 2].some((p) => Z[p] !== undefined && Z[p] !== z && (Z[p] < 0 || st.own[Z[p]] !== o)), s = !e && [q - 1, q - N].some((p) => Z[p] !== z); col = T[o]; a = e ? 175 : s ? 46 : o === 0 ? 70 : 30; } else if (z === -1) { col = [20, 34, 44]; a = 90; }
      I.data.set([...col, a], q * 4);
    }
    g.putImageData(I, 0, 0); const f = document.createElement('canvas'); f.width = f.height = N; const h = f.getContext('2d'); h.filter = 'blur(1.6px)'; h.drawImage(c, 0, 0); this.base = f; // colour washes bleed a little this.key = JSON.stringify(st.own);
  }

  draw(m, goal) {
    const now = performance.now(), dt = Math.min(0.05, (now - (this.t || now)) / 1000); this.t = now; if (!this.on && !this.a) return;
    this.a = clamp((this.a || 0) + (this.on ? dt / 0.62 : -dt / 0.3), 0, 1); if (!this.a) { this.c.hidden = true; return; }
    const S = this.S, st = S.story, c = this.c, D = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    if (this.seed !== S.seed) { this.seed = S.seed; this.zones = null; this.base = null; } if (!this.base || this.key !== JSON.stringify(st.own)) this.bake(st);
    if (c.width !== Math.floor(W * D) || c.height !== Math.floor(H * D)) { c.width = W * D; c.height = H * D; }
    this.scale(); const g = c.getContext('2d'), k = this.k, X = (x) => (x - this.px) * k + W / 2, Y = (z) => (z - this.pz) * k + H / 2; g.setTransform(D, 0, 0, D, 0, 0);
    if (!this.img) { this.img = new Image(); this.img.src = 'assets/t/parchment.webp'; this.tab = new Image(); this.tab.src = 'assets/t/deck.webp'; }
    const e = 1 - Math.pow(1 - this.a, 3), ink = clamp(this.a * 2.2 - 1.1, 0, 1), SH = WORLD_R * 2.28, SW = SH * 1.5247, px = X(-SW / 2), py = Y(-SH / 2), pw = SW * k, ph = SH * k, sx = Math.min(SW * 0.405, ((W / 2 - 122) / k) * this.z);
    // the captain's table by lamplight
    g.clearRect(0, 0, W, H); g.globalAlpha = Math.min(1, this.a * 2.5); g.fillStyle = '#1a110a'; g.fillRect(0, 0, W, H);
    if (this.tab.complete && this.tab.width) { const pt = (this.wood ||= g.createPattern(this.tab, 'repeat')), q = (k * WORLD_R * 1.15) / this.tab.width; pt.setTransform(new DOMMatrix([q, 0, 0, q, X(0), Y(0)])); g.fillStyle = pt; g.globalAlpha *= 0.55; g.fillRect(0, 0, W, H); g.globalAlpha = Math.min(1, this.a * 2.5); }
    const lamp = g.createRadialGradient(W * 0.46, H * 0.42, H * 0.2, W / 2, H / 2, Math.hypot(W, H) * 0.56), fl = 0.03 * Math.sin(now / 130) * Math.sin(now / 410); lamp.addColorStop(0, `rgba(255,190,110,${0.12 + fl})`); lamp.addColorStop(0.55, 'rgba(20,10,4,.25)'); lamp.addColorStop(1, 'rgba(8,4,2,.82)'); g.fillStyle = lamp; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    // the sheet, unrolled from the middle
    const half = Math.max(16, (pw / 2) * e), L = px + pw / 2 - half, Rr = px + pw / 2 + half; g.save(); if (e < 1) { g.beginPath(); g.rect(L, -9, Rr - L, H + 18); g.clip(); }
    if (this.img.complete && this.img.width) { if (e === 1) { g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 26; g.shadowOffsetY = 8 * D; } g.drawImage(this.img, px, py, pw, ph); g.shadowColor = 'transparent'; g.shadowBlur = g.shadowOffsetY = 0; } else { g.fillStyle = '#d9c193'; g.fillRect(px, py, pw, ph); }
    g.globalAlpha = ink; g.textAlign = 'center';
    // winds and the frame of the chart, in iron gall ink
    g.save(); g.beginPath(); g.rect(px + pw * 0.045, py + ph * 0.05, pw * 0.91, ph * 0.9); g.clip(); g.lineWidth = 1; for (let a = 0; a < 32; a++) { const t = (a / 32) * Math.PI * 2; g.strokeStyle = a % 4 ? 'rgba(70,44,20,.10)' : 'rgba(120,40,24,.2)'; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(Math.sin(t) * SW), Y(Math.cos(t) * SW)); g.stroke(); } g.restore();
    this.rose(g, X(-sx), Y(SH * 0.335), SH * 0.082 * k); this.notes(g, X(sx), Y(SH * 0.27), SH * k / 900, st);
    { const u = SH * k / 900; g.fillStyle = '#3b2410'; g.font = `600 ${34 * u}px ${SERIF}`; g.fillText('The Black', X(-sx), Y(-SH * 0.37)); g.fillText('Tide', X(-sx), Y(-SH * 0.33)); g.font = `italic ${15 * u}px ${SERIF}`; g.fillText('a true chart of', X(-sx), Y(-SH * 0.298)); g.fillText('its waters', X(-sx), Y(-SH * 0.278)); }
    g.globalCompositeOperation = 'multiply'; g.drawImage(this.base, X(-WORLD_R), Y(-WORLD_R), WORLD_R * 2 * k, WORLD_R * 2 * k); g.globalCompositeOperation = 'source-over';
    g.strokeStyle = 'rgba(59,36,16,.75)'; g.lineWidth = 1.6; g.beginPath(); g.arc(X(0), Y(0), WORLD_R * k, 0, 7); g.stroke(); g.lineWidth = 0.8; g.beginPath(); g.arc(X(0), Y(0), WORLD_R * 1.018 * k, 0, 7); g.stroke(); g.lineWidth = WORLD_R * 0.012 * k; g.setLineDash([WORLD_R * k * Math.PI / 72, WORLD_R * k * Math.PI / 72]); g.beginPath(); g.arc(X(0), Y(0), WORLD_R * 1.009 * k, 0, 7); g.stroke(); g.setLineDash([]);
    if (st.step < 8) { g.strokeStyle = 'rgba(20,30,40,.55)'; g.beginPath(); for (let a = 0; a < 26; a += 0.15) { const r = 330 * (1 - a / 27); g.lineTo(X(Math.sin(a) * r), Y(Math.cos(a) * r)); } g.stroke(); }
    // land
    const F = new Set(st.found);
    for (const o of S.world.islands) {
      if (o.rock || !(F.has(o.id) || o.cap !== undefined)) continue;
      const P = (o.poly ||= Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * 6.2832, e = S.world.edge(o, o.x + Math.sin(a), o.z + Math.cos(a)); return [o.x + Math.sin(a) * e, o.z + Math.cos(a) * e]; }));
      g.beginPath(); for (const p of P) g.lineTo(X(p[0]), Y(p[1])); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = 'rgba(50,80,84,.13)'; g.lineWidth = Math.min(16, 5 + 90 * k); g.stroke(); g.strokeStyle = 'rgba(50,80,84,.2)'; g.lineWidth = Math.min(8, 3 + 40 * k); g.stroke(); g.fillStyle = F.has(o.id) ? ['#a9a467', '#ece6d2', '#8a6350', '#97976f', '#aaa676'][o.biome] : 'rgba(90,70,45,.35)'; g.fill(); g.strokeStyle = '#3b2714'; g.lineWidth = 1.2; g.stroke();
      if (o.cap === undefined && this.z > 1.9) { g.font = `italic 12px ${SERIF}`; g.fillStyle = '#4a3520'; g.fillText(o.name, X(o.x), Y(o.z + o.r) + 13); }
    }
    CAPITALS.forEach((q, i) => {
      const x = X(q.x), y = Y(q.z), own = st.own[i], b = Y(q.z + q.r); g.fillStyle = own === 0 ? '#a8741a' : FAC_COLOR[own]; g.strokeStyle = '#2a1a0c'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 17); g.stroke(); g.beginPath(); g.moveTo(x, y - 17); g.lineTo(x + 13, y - 13); g.lineTo(x, y - 8); g.closePath(); g.fill(); g.stroke();
      g.font = `600 ${this.z > 1.6 ? 15 : 13}px ${SERIF}`; g.fillStyle = '#24160a'; g.fillText(q.name, x, b + 14); if (st.fort[i] && own === 0) g.fillText('▲'.repeat(st.fort[i]), x, b + 27);
      if (q.boss && !st.shards[q.boss] && st.step >= 5) { g.fillStyle = '#7a1f14'; g.font = `italic 12px ${SERIF}`; g.fillText('a shard lies here', x, b + 28); }
    });
    for (const o of S.world.islands) if (o.lm && F.has(o.id)) { const done = S.me.lm.includes(o.id), x = X(o.x), y = Y(o.z); g.fillStyle = done ? 'rgba(60,40,20,.4)' : '#8a3a12'; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 5, y); g.lineTo(x, y + 7); g.lineTo(x - 5, y); g.closePath(); g.fill(); if (this.z > 1.9) { g.font = `italic 12px ${SERIF}`; g.fillText(done ? `${LMN[o.lm].replace('the ', '')}, searched` : LMN[o.lm].replace('the ', ''), x, y - 11); } }
    // what we are after
    const mark = (x, z, col, t) => { g.strokeStyle = col; g.lineWidth = 3; const a = X(x), b = Y(z); g.beginPath(); g.moveTo(a - 6, b - 6); g.lineTo(a + 6, b + 6); g.moveTo(a + 6, b - 6); g.lineTo(a - 6, b + 6); g.stroke(); if (t) { g.font = `italic 12px ${SERIF}`; g.fillStyle = col; g.fillText(t, a, b - 11); } };
    for (const i of S.me.maps) { const o = S.world.islands[i]; mark(o.x, o.z, '#9c2415', 'treasure'); }
    for (const q of S.me.quests) { const p = q.x !== undefined ? q : q.t === 'dig' ? S.world.islands[q.isl] : CAPITALS[q.to]; mark(p.x, p.z, '#5b3a86', this.ui.qtext(q)[0]); }
    if (goal?.x !== undefined) { g.strokeStyle = '#9c2415'; g.lineWidth = 2; g.beginPath(); g.arc(X(goal.x), Y(goal.z), 15 + Math.sin(performance.now() / 300) * 2, 0, 7); g.stroke(); }
    { const v = S.evn, p = v && this.ui.evAt(v); if (v) { g.strokeStyle = '#0d5f73'; g.lineWidth = 2; if (v.g) { g.setLineDash([3, 4]); g.beginPath(); for (const q of v.g) g.lineTo(X(q[0]), Y(q[1])); g.stroke(); g.setLineDash([]); } if (p) { g.beginPath(); g.arc(X(p.x), Y(p.z), 13 + Math.sin(performance.now() / 250) * 3, 0, 7); g.stroke(); g.fillStyle = '#0d5f73'; g.font = `600 13px ${SERIF}`; g.fillText(v.n, X(p.x), Y(p.z) - 20); } } }
    const w = this.ui.way; if (w && m) { g.setLineDash([7, 6]); g.strokeStyle = '#24160a'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(X(m.x), Y(m.z)); g.lineTo(X(w.x), Y(w.z)); g.stroke(); g.setLineDash([]); mark(w.x, w.z, '#24160a'); }
    for (const p of S.players) {
      const s = S.ships.get(p.sid), me = p.sid === S.me.sid; if (p.ab && !me) continue; const x = X(me && m ? m.x : p.x), y = Y(me && m ? m.z : p.z), r = me && m ? m.rot : s?.rot ?? 0;
      g.save(); g.translate(x, y); g.rotate(Math.PI - r); g.fillStyle = pcol(p.c); g.strokeStyle = '#1c1108'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11); g.quadraticCurveTo(8, 0, 5, 9); g.lineTo(-5, 9); g.quadraticCurveTo(-8, 0, 0, -11); g.stroke(); g.fill(); g.restore(); g.font = `600 13px ${SERIF}`; g.fillStyle = '#1c1108'; g.fillText(me ? 'You' : p.n, x, me ? y - 16 : y + 25);
    }
    g.restore();
    if (e < 1) for (const [x, q] of [[L, 1], [Rr, -1]]) { const w = 15 + 20 * (1 - e), G = g.createLinearGradient(x - w, 0, x + w, 0); G.addColorStop(0, '#6a4a22'); G.addColorStop(0.3, '#e7cf9d'); G.addColorStop(0.55, '#c9a869'); G.addColorStop(1, '#4a3114'); g.fillStyle = G; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 24; g.shadowOffsetX = q * 10; g.fillRect(x - w, py + 4, w * 2, ph - 8); g.shadowColor = 'transparent'; g.shadowBlur = g.shadowOffsetX = 0; }
    g.globalAlpha = ink; g.textAlign = 'center'; g.font = `italic 14px ${SERIF}`; g.lineWidth = 4; g.strokeStyle = 'rgba(20,12,6,.7)'; const hint = 'Click to set a course. Drag to move, wheel to look closer.'; g.strokeText(hint, W / 2, H - 14); g.fillStyle = '#f0dfb8'; g.fillText(hint, W / 2, H - 14); g.globalAlpha = 1;
  }

  rose(g, x, y, r) {
    g.save(); g.translate(x, y); g.strokeStyle = '#3b2410'; g.lineWidth = Math.max(1, r * 0.018); for (const q of [0.62, 0.68]) { g.beginPath(); g.arc(0, 0, r * q, 0, 7); g.stroke(); }
    for (const [n, off, len, wd] of [[8, Math.PI / 8, 0.6, 0.09], [4, Math.PI / 4, 0.78, 0.15], [4, 0, 1, 0.19]]) for (let i = 0; i < n; i++) { g.save(); g.rotate(off + (i / n) * Math.PI * 2); for (const q of [-1, 1]) { g.beginPath(); g.moveTo(0, -r * len); g.lineTo(q * r * wd, -r * wd); g.lineTo(0, 0); g.closePath(); g.fillStyle = q > 0 ? '#3b2410' : '#e2c891'; g.fill(); g.stroke(); } g.restore(); }
    g.fillStyle = '#8a2a16'; g.font = `600 ${r * 0.26}px ${SERIF}`; g.fillText('N', 0, -r * 1.08); g.restore();
  }

  notes(g, x, y, u, st) { // what the marks mean
    const T = [['#9c2415', 'treasure'], ['#8a3a12', 'ruin to search'], ['#0d5f73', 'event'], ['#a8741a', 'your ports']]; g.save(); g.translate(x, y); g.scale(u, u); g.fillStyle = '#3b2410'; g.font = `600 17px ${SERIF}`; g.fillText('Marks', 0, 0); g.textAlign = 'left'; g.font = `italic 15px ${SERIF}`; g.lineWidth = 2.4;
    T.forEach(([c, t], i) => { const b = 26 + i * 24; g.strokeStyle = g.fillStyle = c; g.beginPath(); if (i === 0) { g.moveTo(-60, b - 5); g.lineTo(-50, b + 5); g.moveTo(-50, b - 5); g.lineTo(-60, b + 5); g.stroke(); } else if (i === 1) { g.moveTo(-55, b - 7); g.lineTo(-50, b); g.lineTo(-55, b + 7); g.lineTo(-60, b); g.fill(); } else if (i === 2) { g.arc(-55, b, 6, 0, 7); g.stroke(); } else { g.moveTo(-59, b - 8); g.lineTo(-46, b - 4); g.lineTo(-59, b + 1); g.fill(); g.fillRect(-60, b - 8, 2, 16); } g.fillStyle = '#3b2410'; g.fillText(t, -38, b + 5); });
    g.textAlign = 'center'; g.fillText(`${st.own.filter((o) => o === 0).length} of ${st.own.length} ports`, 0, 26 + T.length * 24 + 12); g.restore();
  }
}
