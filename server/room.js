// One sea with captains in it. The rules live in src/sim.js; this only keeps time, talks and saves.
import { DRAW_MAX } from '../src/data.js';
import { Sim, STEP } from '../src/sim.js';
import { encodeSnap, welcome, captains, newsFor } from '../src/wire.js';
import { clean } from './words.js';

const J = JSON.stringify;
export const metaOf = (g) => ({ seed: g.seed, step: g.step, own: g.own, t: Math.round(g.t), n: Object.keys(g.players).length, top: Object.values(g.players).filter((r) => r.fame >= 1).sort((a, b) => b.fame - a.fame).slice(0, 5).map((r) => ({ n: r.name, c: r.color, fl: r.flag || '', av: r.av, f: Math.round(r.fame) })) });

export class Room {
  constructor(db, w, save, cfg) { this.db = db; this.w = w; this.cfg = cfg; this.id = w.id; this.g = save; this.links = new Map(); this.acc = 0; this.snapT = Math.random() * 0.08; this.meT = this.plT = 0; this.saveT = Math.random() * 20; this.empty = 0; this.prune(); this.sim = new Sim(save); this.players = []; }
  prune() { // a public sea meets many strangers: forget those who only looked in
    const P = this.g.players, now = Date.now(), L = Object.entries(P); for (const [id, r] of L) if (now - (r.at ||= now) > 864e5 * (r.fame > 30 ? 60 : 5)) delete P[id];
    for (const [id] of Object.entries(P).sort((a, b) => b[1].at - a[1].at).slice(400)) delete P[id];
  }
  get n() { return this.links.size; }
  get info() { const w = this.w; return { id: w.id, name: w.name, flag: w.flag, max: w.max, owner: w.owner, open: w.open, season: w.season }; }
  live() { return { ...metaOf(this.g), n: this.n, on: [...this.links.values()].map((l) => ({ pid: l.pid, n: l.u.name, fl: l.u.flag, av: l.u.av, c: this.sim.players.get(l.pid)?.r.color ?? 0, f: Math.round(this.sim.players.get(l.pid)?.r.fame || 0) })), ev: this.sim.evn ? { t: this.sim.evn.t, n: this.sim.evn.n } : null, war: this.sim.war ? this.sim.war.tid : null }; }

  join(l) { // l: { u, pid, send(string or buffer), end(why) }
    const old = this.links.get(l.pid); if (old) { clearTimeout(old.late); this.links.delete(l.pid); if (!old.gone) old.end('twice'); }
    const S = this.sim, fresh = !this.g.players[l.pid]?.seen; if (!S.players.has(l.pid)) S.addPlayer(l.pid, l.u.name, l.u.color, l.u); const r = this.g.players[l.pid]; r.at = Date.now(); r.seen = 1; l.skin = r.skin;
    this.flush(); this.links.set(l.pid, l); this.empty = 0; l.moved = Date.now(); l.send(J(welcome(S, l.pid, { name: this.w.name, info: this.info, fresh }))); this.plT = 1; this.db.visit(l.pid, this.id, Math.round(r.fame || 0), r.sunk || 0);
  }
  drop(l, now) { // a lost line keeps the ship in the water for a moment, so nobody escapes a fight by closing the page
    if (this.links.get(l.pid) !== l || (l.gone && !now)) return; const out = () => { if (this.links.get(l.pid) !== l) return; this.links.delete(l.pid); const r = this.g.players[l.pid]; this.sim.removePlayer(l.pid); if (r) { if (r.skin !== l.skin) this.db.edit(l.pid, { skin: r.skin }); r.at = Date.now(); this.db.visit(l.pid, this.id, Math.round(r.fame || 0), r.sunk || 0); } };
    clearTimeout(l.late); l.gone = 1; this.sim.setInput(l.pid, {}); if (now) out(); else l.late = setTimeout(out, this.cfg.grace);
  }
  kick(pid, why) { const l = this.links.get(pid); if (l) { l.end(why); this.drop(l, 1); } }
  recv(l, d) {
    if (d.k === 'in') { const i = d.i; if (!i || typeof i !== 'object') return; const s = `${i.turn}${i.sail}${i.fire}${Math.round(i.ax / 4)}${Math.round(i.az / 4)}${i.wx}${i.wz}${i.j}`; if (s !== l.last) { l.last = s; l.moved = Date.now(); } this.sim.setInput(l.pid, i); }
    else if (d.k === 'cmd') {
      if (!Array.isArray(d.c) || d.c.length > 5 || !d.c.every((v) => v === null || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= (d.c[0] === 'flag' ? DRAW_MAX : 140)))) return; l.moved = Date.now();
      if (d.c[0] === 'chat') { const t = Date.now(); l.talk = Math.min(4, (l.talk ?? 4) + (t - (l.talkAt || t)) / 1500); l.talkAt = t; if (l.talk < 1) return; l.talk--; d.c[1] = clean(String(d.c[1])); }
      this.sim.cmd(l.pid, d.c);
    }
  }
  flush() { const S = this.sim, E = S.ev; if (!E.length) return; S.ev = []; for (const l of this.links.values()) { if (l.gone) continue; const L = newsFor(E, l.pid, S.players.get(l.pid)?.foot || S.players.get(l.pid)?.ship); if (L.length) l.send(J({ k: 'ev', l: L })); } }
  pump(dt) {
    const S = this.sim; if (!this.links.size) { this.empty += dt; return; } this.acc = Math.min(this.acc + dt, 0.5); let n = 0;
    while (this.acc >= STEP && n++ < 6) { this.acc -= STEP; S.step(STEP); } const T = n * STEP; if (!n) return; this.snapT += T; this.meT += T; this.plT += T; this.saveT += T; this.flush();
    const L = [...this.links.values()].filter((l) => !l.gone && S.players.get(l.pid)?.ship);
    if (this.snapT > 0.08) { this.snapT = 0; for (const l of L) if (!l.slow?.()) l.send(encodeSnap(S, S.players.get(l.pid))); }
    if (this.meT > 0.15) { this.meT = 0; for (const l of L) { const j = J({ k: 'me', d: S.priv(S.players.get(l.pid)) }); if (j !== l.lastMe) { l.lastMe = j; l.send(j); } } }
    if (this.plT > 0.5) { this.plT = 0; const j = J({ k: 'pl', l: captains(S), b: S.board9(), e: S.evState() }), t = Date.now(); for (const l of L) { l.send(j); if (t - l.moved > this.cfg.idle) this.kick(l.pid, 'idle'); } }
    if (this.saveT > 30) this.save();
  }
  tell() { const j = J({ k: 'info', info: this.info }); for (const l of this.links.values()) if (!l.gone) l.send(j); }
  save() { this.saveT = 0; this.db.keep(this.id, this.sim.save(), metaOf(this.g)); for (const l of this.links.values()) { const r = this.g.players[l.pid]; if (r) { r.at = Date.now(); this.db.visit(l.pid, this.id, Math.round(r.fame || 0), r.sunk || 0); } } }
  close(why) { for (const l of [...this.links.values()]) this.kick(l.pid, why); this.save(); }
}
