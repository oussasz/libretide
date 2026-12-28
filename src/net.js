// Host and guest sessions. Both expose the same view to the renderer and the UI.
import { World, lerp, lerpAngle, clamp, weather } from './core.js';
import { Sim, STEP } from './sim.js';
import { shipStats, stepShip, clash, CLASSES, TOWER } from './data.js';
import { Land, FT, walker, stepWalker } from './land.js';
import { encodeSnap, decodeSnap, welcome, captains, newsFor, PROTO } from './wire.js';

const PREFIX = 'blacktide-v2-';

let peerLib;
const loadPeer = () => peerLib || (peerLib = new Promise((ok, no) => { if (window.Peer) return ok(window.Peer); const s = document.createElement('script'); s.src = 'vendor/peerjs.min.js'; s.onload = () => ok(window.Peer); s.onerror = () => { peerLib = null; no(new Error('peerjs')); }; document.head.append(s); }));

// ---------------------------------------------------------------- saves
export const store = {
  list() { try { return JSON.parse(localStorage.getItem('bt.worlds') || '[]'); } catch { return []; } },
  get(id) { try { return JSON.parse(localStorage.getItem('bt.w.' + id)); } catch { return null; } },
  put(g, role) {
    try {
      const old = this.get(g.id); if (old && role === 'guest' && old.t > g.t) return true;
      localStorage.setItem('bt.w.' + g.id, JSON.stringify(g));
      const L = this.list().filter((w) => w.id !== g.id); L.unshift({ id: g.id, name: g.name, step: g.step, at: Date.now(), n: Object.keys(g.players).length, own: g.own.filter((f) => f === 0).length, role });
      localStorage.setItem('bt.worlds', JSON.stringify(L.slice(0, 12))); return true;
    } catch { return false; }
  },
  del(id) { localStorage.removeItem('bt.w.' + id); localStorage.setItem('bt.worlds', JSON.stringify(this.list().filter((w) => w.id !== id))); },
};

class Session {
  constructor() { this.ships = new Map(); this.mons = new Map(); this.items = new Map(); this.time = 0; this.me = null; this.story = null; this.players = []; this.board = []; this.evn = null; this.listeners = []; this.input = {}; this.status = 'off'; this.walk = new Map(); this.mine = null; this.isV = {}; }
  on(f) { this.listeners.push(f); }
  fire(e) { for (const f of this.listeners) f(e); }
  get mael() { return this.story && (this.story.step === 6 || this.story.step === 7) ? 1 : 0; }
  env(x, z) { const w = weather(x, z, this.time, this.seed, this.story?.step ?? 0); w.mael = this.mael; return w; }
  get my() { return this.me && this.ships.get(this.me.sid); }
  apply(e) { // events that change the view itself
    const v = e.m;
    if (e.k === 's+') { const s = this.ships.get(v.id) || { x: 0, z: 0, rot: 0, vx: 0, vz: 0, w: 0, turn: 0, hull: 1, rig: 1, crew: 1, sail: 0, buf: [], vis: false }; Object.assign(s, v, { ver: (s.ver || 0) + 1 }); s.st = v.cls === TOWER ? null : shipStats(v.cls, v.fit, v.broken, v.up); this.ships.set(v.id, s); }
    else if (e.k === 's-') this.ships.delete(e.id);
    else if (e.k === 'm+') this.mons.set(v.id, { x: 0, z: 0, rot: 0, st: 0, hp: 1, buf: [], ...v });
    else if (e.k === 'm-') this.mons.delete(e.id);
    else if (e.k === 'i+') this.items.set(v.id, v);
    else if (e.k === 'i-') this.items.delete(e.id);
    else if (e.k === 'w+') { const w = { x: 0, y: 0, z: 0, rot: 0, vx: 0, vy: 0, vz: 0, st: FT.LEAVE, t: 0, act: 0, buf: [], vis: false, ...v }; this.walk.set(v.id, w); if (v.pid === this.pid) this.mine = w; }
    else if (e.k === 'w-') { this.walk.delete(e.id); if (this.mine?.id === e.id) { this.mine = null; this.step1 = null; } }
    else if (e.k === 'isl') { if (!this.host) this.land.S[e.id] = e.s; this.isV[e.id] = (this.isV[e.id] || 0) + 1; }
    else if (e.k === 'cut') { if (!this.host) ((this.land.S[e.id] ||= { by: '', b: [], cut: {} }).cut)[e.i] = e.t; this.isV[e.id] = (this.isV[e.id] || 0) + 1; }
    else if (e.k === 'story') this.story = e.s;
    else if (e.k === 'ev') this.evn = e.s;
  }
  handle(e) { if (e.k === 'm-' && !e.x) { const m = this.mons.get(e.id); if (m) { e.x = m.x; e.z = m.z; } } if (e.k === 'sink') { const s = this.ships.get(e.id); if (s) s.sunk = performance.now(); } this.apply(e); this.fire(e); }
}

// ---------------------------------------------------------------- host
export class HostSession extends Session {
  constructor(save, me) {
    super(); this.host = true; this.save = save; this.code = save.id; this.seed = save.seed; this.pid = me.pid; this.links = new Map();
    this.sim = new Sim(save); this.world = this.sim.world; this.land = this.sim.land; this.acc = 0; this.last = performance.now(); this.snapT = this.meT = this.plT = 0; this.saveT = this.bakT = 0;
    this.story = this.sim.storyState(); this.p = this.sim.addPlayer(me.pid, me.name, me.color, me); this.boot = false;
    // a worker keeps the world alive while the tab is hidden
    try { this.tick = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' }))); this.tick.onmessage = () => this.pump(); } catch { this.iv = setInterval(() => this.pump(), 33); }
    this.bye = () => this.persist(); addEventListener('pagehide', this.bye);
    this.listen();
  }
  async listen() {
    try { this.bc = new BroadcastChannel(PREFIX + this.code); this.bc.onmessage = ({ data }) => { if (!data || data.to !== 'host') return; let l = this.links.get('bc' + data.from); if (data.bye) { if (l) this.drop(l); return; } if (!l) { l = { key: 'bc' + data.from, send: (m) => this.bc.postMessage({ to: data.from, m }), close() {} }; this.links.set(l.key, l); } this.recv(l, data.m); }; } catch { /* no channel */ }
    if (this.save.solo) this.status = 'solo'; else this.dial(); // alone means alone: nothing leaves this computer
  }
  share() { this.save.solo = 0; this.persist(); this.dial(); } // from now on the code works
  dial() {
    this.status = 'connecting';
    const open = async () => {
      if (this.closed) return; let Peer; try { Peer = await loadPeer(); } catch { this.status = 'offline'; return; }
      const p = (this.peer = new Peer(PREFIX + this.code)); let ok = false;
      p.on('open', () => { ok = true; this.status = 'online'; this.fire({ k: 'net' }); });
      p.on('connection', (c) => { const l = { key: c.connectionId, send: (m) => { if (c.open) c.send(m); }, close: () => c.close() }; c.on('open', () => this.links.set(l.key, l)); c.on('data', (m) => { if (!this.links.has(l.key)) this.links.set(l.key, l); this.recv(l, m); }); c.on('close', () => this.drop(l)); c.on('error', () => this.drop(l)); });
      p.on('disconnected', () => { if (!this.closed && ok && !p.destroyed) setTimeout(() => { try { p.reconnect(); } catch { /* retried below */ } }, 3000); });
      p.on('error', (e) => { if (e.type === 'peer-unavailable') return; if (!ok || ['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { this.status = 'offline'; this.fire({ k: 'net' }); if (!this.closed) { p.destroy(); clearTimeout(this.rt); this.rt = setTimeout(open, 8000); } } });
    };
    open();
  }
  recv(l, m) {
    l.seen = performance.now(); if (typeof m !== 'string') return; let d; try { d = JSON.parse(m); } catch { return; }
    if (d.k === 'hello') {
      if (l.pid) return; if (this.sim.players.size >= 9) { l.send(JSON.stringify({ k: 'full' })); return; }
      const pid = String(d.pid || '').slice(0, 40); if (!pid) return; const dup = [...this.links.values()].find((o) => o !== l && o.pid === pid); if (dup) this.drop(dup); if (pid === this.pid) { l.send(JSON.stringify({ k: 'self' })); return; }
      this.sim.addPlayer(pid, d.name, d.color, d); this.flush(); l.pid = pid;
      l.send(JSON.stringify(welcome(this.sim, pid, { name: this.save.name, fresh: !this.save.players[pid]?.seen })));
      this.save.players[pid].seen = 1; this.save.shared = 1; l.bak = 1;
    } else if (!l.pid) return;
    else if (d.k === 'in') this.sim.setInput(l.pid, d.i);
    else if (d.k === 'cmd') this.sim.cmd(l.pid, d.c);
    else if (d.k === 'png') l.send(JSON.stringify({ k: 'png', t: d.t }));
  }
  drop(l) { if (!this.links.delete(l.key)) return; if (l.pid) this.sim.removePlayer(l.pid); try { l.close(); } catch { /* gone */ } }
  cmd(...c) { this.sim.cmd(this.pid, c); }
  flush() {
    const E = this.sim.ev; if (!E.length) return; this.sim.ev = [];
    for (const l of this.links.values()) { if (!l.pid) continue; const q = this.sim.players.get(l.pid), s = q?.foot || q?.ship; const L = newsFor(E, l.pid, s); if (L.length) l.send(JSON.stringify({ k: 'ev', l: L })); }
    for (const e of E) if (!e.to || e.to === this.pid) this.handle(e);
  }
  pump() {
    const now = performance.now(); this.acc += Math.min(1.5, (now - this.last) / 1000); this.last = now; if (this.paused && this.links.size === 0) { this.acc = 0; return; }
    if (this.acc < STEP) return; this.sim.setInput(this.pid, this.input); let n = 0; while (this.acc >= STEP && n++ < 45) { this.acc -= STEP; this.sim.step(STEP); this.snapT += STEP; this.meT += STEP; this.plT += STEP; this.saveT += STEP; this.bakT += STEP; }
    this.flush();
    if (this.snapT > 0.08) { this.snapT = 0; for (const l of this.links.values()) { const p = l.pid && this.sim.players.get(l.pid); if (p?.ship) l.send(encodeSnap(this.sim, p)); } }
    if (this.meT > 0.15) { this.meT = 0; this.me = this.sim.priv(this.p); for (const l of this.links.values()) { const p = l.pid && this.sim.players.get(l.pid); if (!p?.ship) continue; const j = JSON.stringify({ k: 'me', d: this.sim.priv(p) }); if (j !== l.lastMe) { l.lastMe = j; l.send(j); } if (l.key.startsWith('bc') && now - l.seen > 15000) this.drop(l); } }
    if (this.plT > 0.5) { this.plT = 0; this.players = captains(this.sim); this.board = this.sim.board9(); this.evn = this.sim.evState(); const j = JSON.stringify({ k: 'pl', l: this.players, b: this.board, e: this.evn }); for (const l of this.links.values()) if (l.pid) l.send(j); }
    if (this.saveT > 12) this.persist();
    if (this.bakT > 60 || [...this.links.values()].some((l) => l.bak === 1)) { this.bakT = 0; const j = JSON.stringify({ k: 'sv', g: this.sim.save() }); for (const l of this.links.values()) if (l.pid) { l.bak = 2; l.send(j); } }
  }
  persist() { this.saveT = 0; if (!this.closed) this.saveOk = store.put(this.sim.save(), 'host'); }
  update() {
    this.pump(); const a = clamp(this.acc / STEP, 0, 1); this.time = this.sim.t - STEP + this.acc; if (!this.me) this.me = this.sim.priv(this.p);
    for (const s of this.sim.ships.values()) { const v = this.ships.get(s.id); if (!v) continue; const jump = Math.abs(s.x - s.px) + Math.abs(s.z - s.pz) > 12; v.x = jump ? s.x : lerp(s.px, s.x, a); v.z = jump ? s.z : lerp(s.pz, s.z, a); v.rot = lerpAngle(s.prot, s.rot, a); v.vx = s.vx; v.vz = s.vz; v.w = s.w; v.sail = s.sail; v.ank = s.ank; v.ch = s.ch; v.turn = s.turn; v.hull = s.hull / s.max; v.rig = s.rig; v.crew = s.crew; v.white = !!s.white; v.dead = !!s.dead; v.fixing = s.fixing; v.safe = s.safe > 0; v.vis = true; }
    for (const m of this.sim.mons.values()) { const v = this.mons.get(m.id); if (!v) continue; v.x = lerp(m.px, m.x, a); v.z = lerp(m.pz, m.z, a); v.rot = lerpAngle(m.prot, m.rot, a); v.st = m.st; v.hp = m.hp / m.max; v.vis = true; }
    for (const p of this.sim.players.values()) { const w = p.foot, v = w && this.walk.get(w.id); if (!v) continue; const j = Math.hypot(w.x - w.px, w.z - w.pz) > 3; v.x = j ? w.x : lerp(w.px, w.x, a); v.y = j ? w.y : lerp(w.py, w.y, a); v.z = j ? w.z : lerp(w.pz, w.z, a); v.rot = lerpAngle(w.prot, w.rot, a); v.vx = w.vx; v.vy = w.vy; v.vz = w.vz; v.st = w.st; v.t = w.t; v.act = w.act | 0; v.T = w.T; v.vis = true; }
  }
  close() { this.persist(); this.closed = true; removeEventListener('pagehide', this.bye); clearTimeout(this.rt); for (const l of [...this.links.values()]) { try { l.send(JSON.stringify({ k: 'sv', g: this.sim.save() })); l.send('{"k":"end"}'); } catch { /* gone */ } } setTimeout(() => { this.bc?.close(); this.peer?.destroy(); }, 200); this.tick?.terminate(); clearInterval(this.iv); }
}

// ---------------------------------------------------------------- guest
export class GuestSession extends Session {
  constructor(code, me) { super(); this.host = false; this.code = code; this.pid = me.pid; this.meInfo = me; this.off = null; this.rtt = 0.1; this.inT = 0; this.pacc = 0; this.last = performance.now(); }
  connect(timeout = 9000) {
    return new Promise((ok, no) => {
      let done = false; const fail = (e) => { if (done) return; done = true; clearTimeout(tm); this.close(); no(e); };
      const tm = setTimeout(() => fail(new Error('timeout')), timeout);
      const hello = JSON.stringify({ k: 'hello', ...this.meInfo });
      const recv = (m) => { if (typeof m === 'string') { const d = JSON.parse(m); if (d.k === 'welcome' && !done) { done = true; clearTimeout(tm); this.welcome(d); ok(this); return; } if (d.k === 'full' || d.k === 'self') return fail(new Error(d.k)); if (this.seed !== undefined) this.recv(d); } else if (this.seed !== undefined) this.snap(m instanceof ArrayBuffer ? m : m.buffer.slice(m.byteOffset, m.byteOffset + m.byteLength)); };
      try { const id = Math.random().toString(36).slice(2); this.bc = new BroadcastChannel(PREFIX + this.code); this.bc.onmessage = ({ data }) => { if (data?.to !== id) return; if (!this.link) { this.link = { send: (m) => this.bc.postMessage({ to: 'host', from: id, m }), close: () => this.bc.postMessage({ to: 'host', from: id, bye: 1 }) }; this.peer?.destroy(); } recv(data.m); }; this.bc.postMessage({ to: 'host', from: id, m: hello }); this.bye = () => this.link?.close(); addEventListener('pagehide', this.bye); } catch { /* no channel */ }
      setTimeout(async () => {
        if (this.link || done) return; let Peer; try { Peer = await loadPeer(); } catch { return; } if (this.link || done) return;
        const p = (this.peer = new Peer());
        p.on('open', () => { const c = p.connect(PREFIX + this.code, { reliable: true, serialization: 'raw' }); c.on('open', () => { if (this.link) return; this.link = { send: (m) => { if (c.open) c.send(m); }, close: () => c.close() }; c.send(hello); }); c.on('data', recv); c.on('close', () => { if (this.seed !== undefined) this.lost(); else fail(new Error('closed')); }); c.on('error', () => fail(new Error('link'))); });
        p.on('error', (e) => { if (e.type === 'peer-unavailable') fail(new Error('nohost')); else if (this.seed === undefined) fail(new Error(e.type)); });
      }, 350);
    });
  }
  welcome(d) {
    this.seed = d.seed; this.worldName = d.name; this.world = new World(d.seed); this.land = new Land(this.world); this.land.S = d.isl || {}; this.story = d.story; this.me = d.me; this.time = d.t; this.off = d.t - performance.now() / 1000; this.status = 'online';
    for (const m of d.ships) this.apply({ k: 's+', m }); for (const m of d.mons) this.apply({ k: 'm+', m }); for (const m of d.items) this.items.set(m.id, m); for (const m of d.walk || []) this.apply({ k: 'w+', m }); this.heard = performance.now(); this.pend = []; if (d.fresh) this.pend.push({ k: 'dlg', id: d.story.step === 0 ? 'intro' : 'late' });
    // looking at another tab: drop the sails, stay aboard
    try { this.tick = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),1500)'], { type: 'text/javascript' }))); this.tick.onmessage = () => { if (this.closed || performance.now() - this.inT < 1200) return; this.link?.send(JSON.stringify({ k: 'in', i: { ...this.input, turn: 0, sail: 0, fire: 0, mort: 0, run: 0, wx: 0, wz: 0 } })); if (performance.now() - this.heard > 20000) this.lost(); }; } catch { /* timers will do */ }
  }
  lost() { if (this.closed) return; this.closed = true; this.tick?.terminate(); this.fire({ k: 'lost' }); }
  recv(d) {
    this.heard = performance.now();
    if (d.k === 'ev') for (const e of d.l) this.handle(e); else if (d.k === 'me') this.me = d.d; else if (d.k === 'pl') { this.players = d.l; this.board = d.b || []; this.evn = d.e; }
    else if (d.k === 'sv') { this.backup = d.g; store.put(d.g, 'guest'); } else if (d.k === 'png') this.rtt = lerp(this.rtt, (performance.now() - d.t) / 1000, 0.3); else if (d.k === 'end') this.lost();
  }
  snap(b) {
    this.heard = performance.now(); const s = decodeSnap(b), now = performance.now() / 1000, o = s.t - now; this.off = this.off === null || Math.abs(o - this.off) > 1 ? o : lerp(this.off, o, o > this.off ? 0.2 : 0.03); this.snapN = (this.snapN || 0) + 1;
    for (const q of s.S) { const v = this.ships.get(q.id); if (!v) continue; q.t = s.t; v.buf.push(q); if (v.buf.length > 12) v.buf.shift(); v.seen = this.snapN; Object.assign(v, { sail: q.sail, turn: q.turn, hull: q.hull, rig: q.rig, crew: q.crew, white: q.white, dead: q.dead, fixing: q.fixing, safe: q.safe, ank: q.ank }); }
    for (const q of s.M) { const v = this.mons.get(q.id); if (!v) continue; q.t = s.t; v.buf.push(q); if (v.buf.length > 12) v.buf.shift(); v.seen = this.snapN; v.st = q.st; v.hp = q.hp; }
    for (const q of s.W) { const v = this.walk.get(q.id); if (!v) continue; q.t0 = q.t; q.t = s.t; v.buf.push(q); if (v.buf.length > 12) v.buf.shift(); v.seen = this.snapN; if (v === this.mine) this.agree(q); }
    const P = this.pred, m = this.my, q = m && m.buf.at(-1);
    if (P && q && q.t === s.t) { const L = this.rtt * 0.5 + 0.03, x = q.x + q.vx * L, z = q.z + q.vz * L; const e = Math.hypot(x - P.x, z - P.z); if (e > 22 || P.cls !== m.cls) this.pred = null; else { const k = e > 6 ? 0.25 : 0.1; P.x = lerp(P.x, x, k); P.z = lerp(P.z, z, k); P.rot = lerpAngle(P.rot, q.rot + q.w * L, k); P.vx = lerp(P.vx, q.vx, 0.12); P.vz = lerp(P.vz, q.vz, 0.12); P.w = lerp(P.w, q.w, 0.1); } }
  }
  // Your own captain moves at once; the server's word arrives a moment later and is compared with where he was back then.
  agree(q) {
    const P = this.step1, now = performance.now() / 1000; if (q.st === FT.LEAVE || q.st === FT.BOARD) { this.step1 = null; return; } if (!P) { this.adopt(q); return; }
    const then = now - this.rtt - 0.04, H = P.H; while (H.length > 1 && H[1][0] <= then) H.shift(); const h = H[0], still = Math.hypot(this.input.wx || 0, this.input.wz || 0) < 0.3; if (!h) return;
    if (q.st === FT.WORK && P.st === FT.WALK && still) { P.st = FT.WORK; P.t = q.t0; P.act = q.act; P.rot = P.prot = q.rot; } else if (q.st !== FT.WORK && P.st === FT.WORK && P.t > 0.5) { P.st = FT.WALK; P.t = 0; }
    const ex = q.x - h[1], ey = q.y - h[2], ez = q.z - h[3], e = Math.hypot(ex, ey, ez); P.bad = q.st !== h[4] || e > 1.6 ? (P.bad || 0) + 1 : 0; if (e > 6 || P.bad > 9) { this.adopt(q); return; }
    if (e > 0.04) { const k = e > 1 ? 0.3 : 0.14, y = P.st === FT.WALK || P.st === FT.SWIM ? 0 : ey * k; P.x += ex * k; P.y += y; P.z += ez * k; P.px += ex * k; P.py += y; P.pz += ez * k; P.ox -= ex * k; P.oy -= y; P.oz -= ez * k; for (const a of H) { a[1] += ex * k; a[2] += y; a[3] += ez * k; } }
  }
  adopt(q) { const v = this.mine, w = walker(q.id, this.pid, q.x, q.y, q.z, q.rot); Object.assign(w, { vx: q.vx, vy: q.vy, vz: q.vz, st: q.st === FT.PULL ? FT.WALK : q.st, t: q.t0, act: q.act, nx: Math.sin(q.rot), nz: Math.cos(q.rot), jn: this.input.j | 0, H: [], ox: v.x - q.x, oy: v.y - q.y, oz: v.z - q.z }); if (Math.hypot(w.ox, w.oy, w.oz) > 12) w.ox = w.oy = w.oz = 0; this.step1 = w; this.wacc = 0; }
  stroll(dt, rt) {
    for (const v of this.walk.values()) { v.vis = v.seen >= this.snapN - 6 && this.sample(v, rt); if (!v.vis) continue; const B = v.buf; let i = B.length - 1; while (i > 0 && B[i - 1].t > rt) i--; const b = B[i], a = B[i - 1]; v.y = a && b.t > rt ? lerp(a.y, b.y, clamp((rt - a.t) / (b.t - a.t || 1), 0, 1)) : b.y; v.vy = b.vy; v.act = b.act; const c = a && b.t > rt + 0.04 && b.st !== a.st ? a : b; v.st = c.st; v.t = c.t0 + Math.max(0, rt - c.t); }
    const w = this.step1, v = this.mine; if (!w || !v) return; this.wacc = Math.min(0.3, this.wacc + dt); const near = [...this.ships.values()].filter((s) => s.vis && !s.dead && Math.abs(s.x - w.x) < 40 && Math.abs(s.z - w.z) < 40);
    while (this.wacc >= STEP) { this.wacc -= STEP; w.px = w.x; w.py = w.y; w.pz = w.z; w.prot = w.rot; stepWalker(w, this.input, this.land, STEP, near); w.H.push([performance.now() / 1000 - this.wacc, w.x, w.y, w.z, w.st]); if (w.H.length > 60) w.H.shift(); }
    const a = this.wacc / STEP, k = Math.exp(-dt * 7); w.ox *= k; w.oy *= k; w.oz *= k; v.x = lerp(w.px, w.x, a) + w.ox; v.y = lerp(w.py, w.y, a) + w.oy; v.z = lerp(w.pz, w.z, a) + w.oz; v.rot = lerpAngle(w.prot, w.rot, a); v.vx = w.vx; v.vy = w.vy; v.vz = w.vz; v.st = w.st; v.t = w.t; v.act = w.act | 0; v.T = w.T; v.vis = true;
  }
  cmd(...c) { this.link?.send(JSON.stringify({ k: 'cmd', c })); }
  sample(v, t) {
    const B = v.buf; if (!B.length) return false; let i = B.length - 1; while (i > 0 && B[i - 1].t > t) i--; const b = B[i], a = B[i - 1];
    if (!a || b.t <= t) { const d = clamp(t - b.t, 0, 0.3); v.x = b.x + (b.vx || 0) * d; v.z = b.z + (b.vz || 0) * d; v.rot = b.rot + (b.w || 0) * d; }
    else { const k = clamp((t - a.t) / (b.t - a.t || 1), 0, 1); v.x = lerp(a.x, b.x, k); v.z = lerp(a.z, b.z, k); v.rot = lerpAngle(a.rot, b.rot, k); }
    v.vx = b.vx || 0; v.vz = b.vz || 0; v.w = b.w || 0; return true;
  }
  update() {
    const now = performance.now(), dt = Math.min(0.2, (now - this.last) / 1000); this.last = now; if (this.pend) { const L = this.pend; this.pend = null; setTimeout(() => L.forEach((e) => this.fire(e)), 60); }
    if (this.closed) return; this.time = now / 1000 + this.off; const rt = this.time - 0.14;
    for (const v of this.ships.values()) v.vis = v.seen >= this.snapN - 6 && this.sample(v, rt); for (const v of this.mons.values()) v.vis = v.seen >= this.snapN - 6 && this.sample(v, rt);
    this.stroll(dt, rt); const m = this.my;
    if (m && !this.mine && this.me.helm && !this.me.auto && !m.dead && m.buf.length && m.st) {
      let P = this.pred; if (!P) { const q = m.buf.at(-1); P = this.pred = { cls: m.cls, x: q.x, z: q.z, rot: q.rot, vx: q.vx, vz: q.vz, w: q.w, rig: 1, slow: 1, px: q.x, pz: q.z, prot: q.rot }; }
      P.rig = m.rig; P.fast = this.me.fast || 1; this.pacc += dt; const e = this.env(P.x, P.z), L = [...this.ships.values()].filter((o) => o !== m && o.vis && !o.dead && o.cls !== TOWER && Math.abs(o.x - P.x) < 50 && Math.abs(o.z - P.z) < 50); // the same shove the server will feel
      while (this.pacc >= STEP) { this.pacc -= STEP; P.px = P.x; P.pz = P.z; P.prot = P.rot; stepShip(P, { turn: this.input.turn || 0, sail: this.input.anc ? 0 : this.input.sail || 0, ank: this.input.anc }, m.st, e, this.world, STEP); for (const o of L) clash(P, { cls: o.cls, x: o.x, z: o.z, rot: o.rot, vx: o.vx || 0, vz: o.vz || 0, w: o.w || 0 }); }
      const a = this.pacc / STEP; m.x = lerp(P.px, P.x, a); m.z = lerp(P.pz, P.z, a); m.rot = lerpAngle(P.prot, P.rot, a); m.vx = P.vx; m.vz = P.vz; m.w = P.w; m.sail = this.input.anc ? 0 : this.input.sail || 0; m.ch = P.ch; m.turn = this.input.turn || 0; m.vis = true;
    } else this.pred = null;
    if (now - this.inT > 45) { this.inT = now; this.link?.send(JSON.stringify({ k: 'in', i: this.input })); if (now - (this.pt || 0) > 2000) { this.pt = now; this.link?.send(JSON.stringify({ k: 'png', t: now })); } }
    if (now - this.heard > 12000) this.lost();
  }
  close() { this.closed = true; this.tick?.terminate(); if (this.bye) removeEventListener('pagehide', this.bye); try { this.link?.close(); } catch { /* gone */ } setTimeout(() => { this.bc?.close(); this.peer?.destroy(); }, 100); }
}

// ---------------------------------------------------------------- a sea on the server
const WHY = { full: 1, gone: 1, banned: 1, busy: 1, old: 1, auth: 1, kicked: 1, idle: 1, twice: 1 };
export class NetSession extends GuestSession {
  constructor(url, code, me, token) { super(code, me); this.net = true; this.url = url; this.token = token; }
  connect(timeout = 10000) {
    return new Promise((ok, no) => {
      let done = false; const w = (this.ws = new WebSocket(this.url)); w.binaryType = 'arraybuffer';
      const fail = (e) => { if (done) return; done = true; clearTimeout(tm); this.close(); no(new Error(e)); }, tm = setTimeout(() => fail('timeout'), timeout);
      this.link = { send: (m) => { if (w.readyState === 1) w.send(m); }, close: () => w.close() };
      w.onopen = () => w.send(JSON.stringify({ k: 'hello', v: PROTO, room: this.code, token: this.token }));
      w.onmessage = ({ data }) => {
        if (typeof data !== 'string') { if (this.seed !== undefined) this.snap(data); return; }
        const d = JSON.parse(data); if (d.k === 'welcome') { done = true; clearTimeout(tm); this.info = d.info; this.welcome(d); ok(this); } else if (d.k === 'bye') { this.why = WHY[d.why] ? d.why : ''; if (!done) fail(this.why || 'closed'); else this.lost(); } else if (d.k === 'info') this.info = d.info; else if (this.seed !== undefined) this.recv(d);
      };
      w.onclose = () => { if (done) this.lost(); else fail('closed'); };
    });
  }
}
