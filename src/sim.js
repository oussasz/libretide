// The authoritative world. Runs in the host's browser (and in the node tests). No DOM, no Three.
import { World, CAPITALS, WORLD_R, EDGE, clamp, damp, lerp, wrap, TAU, dist, weather, smooth, biomeAt, mulberry } from './core.js';
import { FAC, CLASSES, TOWER, MODULES, slotCount, fits, slotPos, defaultFit, starterFit, shipStats, stepShip, clash, hullBeam, goodsPrice, PRICES, SHIP_NAMES, YARD, PERKS, TUNES, TUNE_MAX, tuneCost, levelOf, levelAt, COLORS, STARTERS, SKIN_LVL, lookFrom, drawFrom } from './data.js';
import * as Realm from './realm.js';

export const STEP = 1 / 30;
export const VB = 60;
const G = 14, OPEN = WORLD_R - 260;
const val = (cls) => CLASSES[cls].p, big = (cls) => CLASSES[cls].g;
const rnd = Math.random, pick = (a) => a[(rnd() * a.length) | 0], ri = (a, b) => a + ((rnd() * (b - a + 1)) | 0);
export const MON = { kraken: 0, serpent: 1, shark: 2, whale: 3 };
const MHP = [950, 760, 200, 260], MR = [15, 8, 5, 8];
const WAVES_BY_TIER = [null, [[0], [0, 0], [1]], [[0, 0], [1, 0], [1, 1]], [[1, 0], [1, 1], [2, 1]], [[1, 5], [2, 5], [3, 1]], [[2, 5], [3, 2], [6, 2]]];
const HIRE = [140, 320, 760, 1700, 0, 520, 3600];
export const EVN = { hoard: ['The Golden Heron', 'The Sun Queen', 'Santa Fortuna', 'The Gilded Lion'], beast: ['Old Hunger', 'The Pale One', 'Grandmother', 'The Deep Bell'], race: ['The Gull Run', 'The Widow Mile', 'The Devil’s Bend', 'The Trade Wind Cup'], salvage: ['The Broken Fleet', 'A sunken treasury'], crown: ['The Drowned Crown'] };

export function newWorld(name, seed = (Math.random() * 2 ** 31) | 0) {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code = ''; for (let i = 0; i < 6; i++) code += A[(Math.random() * A.length) | 0];
  return { v: 1, id: code, name, seed, t: 60, step: 0, cnt: 0, shards: {}, own: CAPITALS.map((c) => c.fac), fort: CAPITALS.map(() => 0), dep: {}, found: [0], players: {}, savedAt: Date.now() };
}

export class Sim {
  constructor(save) {
    this.g = save; this.world = new World(save.seed);
    this.ships = new Map(); this.mons = new Map(); this.items = new Map(); this.balls = [];
    this.players = new Map(); this.ev = []; this.nid = 1; this.nb = 1; this.war = null; this.raid = null;
    this.raidT = 420; this.slow = 0; this.evT = 45; this.slams = []; this.evn = null; this.lastEv = ''; this.asks = []; this.duels = [];
    while (save.own.length < CAPITALS.length) { save.own.push(CAPITALS[save.own.length].fac); save.fort.push(0); } // charts grow, old saves come along
    Realm.open(this);
  }
  get t() { return this.g.t; }
  id() { do { this.nid = (this.nid % 65000) + 1; } while (this.ships.has(this.nid) || this.mons.has(this.nid) || this.items.has(this.nid)); return this.nid; }
  emit(e) { this.ev.push(e); }
  toast(pid, key, a = {}, tone = '') { this.emit({ k: 'toast', to: pid, key, a, tone }); }
  env(x, z) { const w = weather(x, z, this.t, this.g.seed, this.g.step); w.mael = this.mael; return w; }
  get mael() { return this.g.step === 6 || this.g.step === 7 ? 1 : 0; }

  // ---------------------------------------------------------------- players
  addPlayer(pid, name, color, look) {
    let r = this.g.players[pid];
    const fresh = !r;
    if (!r) r = this.g.players[pid] = { rep: [0, 0, 0, 0, 0], quests: [], maps: [], port: 0, s: null };
    r.fame ??= 0; r.perks ??= {}; r.tune ??= {}; r.lm ??= []; r.sunk ??= 0; r.skin ??= 0;
    r.name = String(name || 'Captain').slice(0, 18); r.color = color | 0; { const used = new Set([...this.players.values()].map((q) => q.r.color)); const N = COLORS.length; r.color = ((r.color % N) + N) % N; for (let i = 0; i < N && used.has(r.color); i++) r.color = (r.color + 1) % N; } // everyone aboard this sea has a colour of their own
    if (look) { const L = lookFrom(look); r.flag = L.flag; r.draw = L.draw; r.av = L.av; r.build = L.build; if (levelOf(r.fame) >= SKIN_LVL[L.skin]) r.skin = L.skin; }
    if (!r.s) r.s = this.starter(this.g.step >= 3, r.build);
    const p = { pid, r, inp: { turn: 0, sail: 0, ax: 0, az: 0, fire: 0, mort: 0, rep: 0, run: 0 }, ammo: 0, act: null, ship: null, foot: null, aboard: null, foe: 0, starve: 0 };
    this.players.set(pid, p);
    const mate = fresh ? [...this.players.values()].find((q) => q !== p && q.ship && !q.ship.dead)?.ship : null;
    this.launch(p, this.clear(r.pos || (mate ? { x: mate.x, z: mate.z, rot: mate.rot } : this.portSpawn(fresh && this.g.step === 0 ? -1 : r.port))));
    if (fresh && this.g.step === 0 && this.players.size === 1) this.strewWreck(p.ship);
    for (const e of r.escorts || []) this.addEscort(p, e);
    this.toast(null, 'joined', { n: r.name });
    if (fresh) this.emit({ k: 'dlg', to: pid, id: this.g.step === 0 ? 'intro' : 'late' });
    return p;
  }
  starter(rich, b = 0) { return { cls: 0, fit: starterFit(b), broken: [], hull: rich ? 140 : 110, rig: 1, crew: 6, inv: { food: 32, water: 30, wood: 14, shot: 60, gold: rich ? 200 : 60, goods: 0, ...STARTERS[b]?.inv }, spare: {} }; }
  clear(q) { // open water with nobody in it, as near as possible
    for (let r = 0; r < 260; r += 13) for (let i = 0; i < (r ? 12 : 1); i++) { const a = q.rot + Math.PI / 2 + i * 0.5236, x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r; if (this.world.shore(x, z).d > 12 && ![...this.ships.values()].some((s) => !s.dead && Math.hypot(s.x - x, s.z - z) < 25)) return { ...q, x, z }; }
    return q;
  }
  portSpawn(cap) {
    if (cap < 0) return { x: CAPITALS[0].x + 60, z: CAPITALS[0].z + 420, rot: Math.PI };
    const o = this.world.ports[cap], d = this.world.dock(o), s = Math.sin(d.a), c = Math.cos(d.a), j = (rnd() - 0.5) * 46;
    return { x: d.x + s * 26 + c * j, z: d.z + c * 26 - s * j, rot: d.a };
  }
  launch(p, pos) {
    const s = p.r.s, e = this.makeShip({ cls: s.cls, fac: 0, name: p.r.name, color: p.r.color, fit: s.fit, broken: s.broken, up: this.upOf(p), skin: p.r.skin, draw: p.r.draw, av: p.r.av, x: pos.x, z: pos.z, rot: pos.rot || 0 });
    s.inv.stone ??= 0; e.pid = p.pid; e.inv = s.inv; e.spare = s.spare; e.hull = clamp(s.hull, 20, e.max); e.rig = s.rig ?? 1; e.crew = s.crew; e.helm = e.gunner = p.pid; e.aboard = [p.pid]; e.safe = 6;
    p.ship = e; p.aboard = null; p.inp.sail = 0;
    return e;
  }
  stow(p) { // write the live ship back into the save
    const e = p.own || (p.aboard ? null : p.ship); if (!e) return;
    Object.assign(p.r.s, { cls: e.cls, fit: e.fit, broken: e.broken, hull: e.hull, rig: e.rig, crew: e.crew, inv: e.inv, spare: e.spare });
    p.r.pos = { x: e.x, z: e.z, rot: e.rot };
    p.r.escorts = [...this.ships.values()].filter((s) => s.owner === p.pid && !s.mate && !s.dead).map((s) => ({ cls: s.cls, name: s.name, hull: s.hull, fit: s.fit }));
  }
  upOf(p) { return { ...p.r.perks, ...p.r.tune }; }
  removePlayer(pid) {
    const p = this.players.get(pid); if (!p) return; Realm.leaveLand(this, p);
    for (const q of [...this.players.values()]) { if (q.mv && (q === p || q.mv.cap === pid)) this.cancelMove(q); if (q.aboard && (q === p || q.aboard === pid)) this.unboard(q); }
    this.asks = this.asks.filter((a) => a.from !== pid && a.to !== pid); this.duels = this.duels.filter((d) => d.a !== pid && d.b !== pid); if (this.evn?.by === pid) this.dropCrown(p.ship);
    this.stow(p);
    for (const s of [...this.ships.values()]) if (s.pid === pid || s.owner === pid) this.dropShip(s);
    this.players.delete(pid); this.toast(null, 'left', { n: p.r.name });
  }
  save() {
    for (const p of this.players.values()) this.stow(p);
    Realm.tidy(this); for (const k in this.g.dep) if (this.g.dep[k] < this.t) delete this.g.dep[k];
    this.g.savedAt = Date.now(); return this.g;
  }
  setInput(pid, i) {
    const p = this.players.get(pid); if (!p || !i) return; const n = (v, a, b) => clamp(+v || 0, a, b);
    p.inp = { turn: n(i.turn, -1, 1), sail: Math.round(n(i.sail, -1, 3)), ax: n(i.ax, -4000, 4000), az: n(i.az, -4000, 4000), fire: i.fire ? 1 : 0, mort: i.mort ? 1 : 0, rep: i.rep ? 1 : 0, run: i.run ? 1 : 0, anc: i.anc ? 1 : 0, wx: n(i.wx, -1, 1), wz: n(i.wz, -1, 1), j: n(i.j, 0, 1e6) | 0 };
  }

  // ---------------------------------------------------------------- asking, coming alongside, sharing one ship
  ask(p, q, k) { // k: join = may I come aboard, bring = come aboard my ship, duel
    if (!q || q === p || p.aboard || q.aboard || p.mv || q.mv || p.foot || q.foot || !p.ship || !q.ship || p.ship.dead || q.ship.dead) return; const no = (key, a) => this.toast(p.pid, key, a, 'bad');
    if (dist(p.ship, q.ship) > (k === 'duel' ? 260 : 130)) return no('toofar', { n: q.r.name });
    const guest = k === 'bring' ? q : p; if (k !== 'duel' && guest.ship.aboard.length > 1) return no('crewfirst', { n: guest.r.name });
    const back = this.asks.find((a) => a.from === q.pid && a.to === p.pid && (k === 'duel') === (a.k === 'duel')); if (back) return this.answer(p, q.pid, true); // both want it
    if (this.asks.some((a) => a.from === p.pid && a.to === q.pid)) return; this.asks = this.asks.filter((a) => a.from !== p.pid);
    this.asks.push({ from: p.pid, to: q.pid, k, t: 25 }); this.emit({ k: 'ask', to: q.pid, q: k, n: p.r.name }); this.toast(p.pid, 'asked' + k, { n: q.r.name });
  }
  answer(p, from, yes) {
    const a = this.asks.find((q) => q.to === p.pid && (!from || q.from === from)); if (!a) return; this.asks = this.asks.filter((q) => q !== a); const o = this.players.get(a.from); if (!o) return;
    if (!yes) { this.toast(o.pid, 'refusedyou', { n: p.r.name }, 'bad'); return; }
    if (a.k === 'duel') return this.startDuel(o, p);
    this.startMove(a.k === 'join' ? o : p, a.k === 'join' ? p : o, 'in');
  }
  startMove(p, cap, k) {
    const s = k === 'in' ? p.ship : p.own, h = cap?.ship; if (!s || !h || s.dead || h.dead || p.mv || cap.mv || p.foot || cap.foot || (k === 'in' && (p.aboard || cap.aboard || dist(s, h) > 260))) return false;
    const c = Math.cos(h.rot), n = Math.sin(h.rot), off = (CLASSES[s.cls].beam + CLASSES[h.cls].beam) * 0.5 + 0.55; let side = (s.x - h.x) * c - (s.z - h.z) * n >= 0 ? 1 : -1;
    if (this.world.shore(h.x + c * off * side, h.z - n * off * side).d < CLASSES[s.cls].beam * 0.6) side = -side;
    p.act = null; p.mv = { k, cap: cap.pid, side, off, ph: 0, st: 0, t: 0, T: 4.2 }; s.auto = p.pid; s.tie = h.id;
    for (const q of [p, cap]) this.toast(q.pid, k === 'in' ? 'alongside' : 'return', { n: p.r.name, c: cap.r.name }, 'good'); return true;
  }
  cancelMove(p, why) {
    const mv = p.mv; if (!mv) return; p.mv = null; const s = mv.k === 'in' ? p.ship : p.own; if (s) { s.auto = 0; s.tie = 0; } this.emit({ k: 'uncross', id: s?.id || 0 });
    if (why) { this.toast(p.pid, why, {}, 'bad'); if (this.players.has(mv.cap)) this.toast(mv.cap, why, {}, 'bad'); }
  }
  stepMove(s, dt) { // the ship that comes alongside, steered by the rules, not by a hand
    const p = this.players.get(s.auto), mv = p?.mv, h = mv && this.players.get(mv.cap)?.ship; if (!mv) { s.auto = 0; s.tie = 0; return; }
    if (!h || h.dead || s.dead) return this.cancelMove(p, 'parted'); mv.t += dt;
    const c = Math.cos(h.rot), n = Math.sin(h.rot), wide = mv.ph ? 0 : mv.st ? 0 : 9, X = mv.side * (mv.off + wide), tx = h.x + c * X, tz = h.z - n * X, dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz);
    if (!mv.ph) {
      const v = Math.min(d > 60 ? 30 : 17, d * 1.1 + 0.6), k = Math.min(1, dt * 2.6), hx = h.vx, hz = h.vz; s.vx += ((dx / (d || 1)) * v + hx - s.vx) * k; s.vz += ((dz / (d || 1)) * v + hz - s.vz) * k;
      const want = d > 26 ? Math.atan2(dx, dz) : h.rot, w = clamp(wrap(want - s.rot) * 2, -1.25, 1.25); s.w += (w - s.w) * Math.min(1, dt * 4); s.rot = wrap(s.rot + s.w * dt); s.sail = d > 40 ? 2 : d > 16 ? 1 : 0; s.turn = clamp(-s.w, -1, 1);
      s.x += s.vx * dt; s.z += s.vz * dt; const q = this.world.shore(s.x, s.z), m = CLASSES[s.cls].beam * 0.5 + 0.5; if (q.d < m && q.o) { const a = Math.atan2(s.x - q.o.x, s.z - q.o.z); s.x += Math.sin(a) * Math.min(2, m - q.d); s.z += Math.cos(a) * Math.min(2, m - q.d); }
      if (!mv.st && d < 3.2 && Math.abs(wrap(h.rot - s.rot)) < 0.3) mv.st = 1; else if (mv.st && d < 0.9 && Math.abs(wrap(h.rot - s.rot)) < 0.08) { mv.ph = 1; mv.t = 0; s.sail = 0; s.turn = 0; this.emit({ k: 'cross', x: h.x, z: h.z, id: s.id, to: undefined, a: mv.k === 'in' ? s.id : h.id, b: mv.k === 'in' ? h.id : s.id, s: mv.k === 'in' ? -mv.side : mv.side, c: p.r.color, T: mv.T, n: p.r.name }); }
      if (mv.t > (mv.k === 'in' ? 32 : 45)) return mv.k === 'in' ? this.cancelMove(p, 'cannot') : this.finishMove(p);
    } else { const k = Math.min(1, dt * 6); s.x += dx * k; s.z += dz * k; s.rot = wrap(s.rot + wrap(h.rot - s.rot) * k); s.vx = h.vx; s.vz = h.vz; s.w = 0; if (mv.t > mv.T) this.finishMove(p); }
  }
  finishMove(p) {
    const mv = p.mv, cap = this.players.get(mv.cap), s = mv.k === 'in' ? p.ship : p.own; p.mv = null; s.auto = 0; s.tie = 0;
    if (mv.k === 'out') return this.unboard(p);
    s.pid = ''; s.owner = p.pid; s.mate = 1; s.helm = s.gunner = ''; s.aboard = null; s.angry = new Set(); s.ai = { m: 'follow', tx: s.x, tz: s.z, foe: 0, t: 0, scan: 1, side: 1, skill: 0.6 }; // the mate has her now, and she follows
    const h = cap.ship; p.own = s; p.aboard = cap.pid; p.ship = h; h.aboard.push(p.pid); if (h.gunner === cap.pid) h.gunner = p.pid; p.inp.sail = 0; p.inp.turn = 0;
    this.meta(s); this.meta(h); this.toast(null, 'crewed', { n: p.r.name, c: cap.r.name }, 'good'); this.emit({ k: 'aboard', to: p.pid });
  }
  leaveCrew(p) { // her own ship is sailing near; call it in
    if (!p.aboard || p.mv || p.foot) return; const cap = this.players.get(p.aboard); if (!p.own || p.own.dead || !this.startMove(p, cap, 'out')) this.unboard(p);
  }
  unboard(p) { // back at her own wheel, wherever that is
    const h = p.ship, s = p.own; if (h?.aboard) { h.aboard = h.aboard.filter((x) => x !== p.pid); if (h.helm === p.pid) h.helm = h.pid; if (h.gunner === p.pid) h.gunner = h.pid; if (this.ships.has(h.id)) this.meta(h); }
    p.aboard = null; p.own = null; p.act = null; p.foe = 0;
    if (!s || s.dead || !this.ships.has(s.id)) { this.launch(p, this.portSpawn(p.r.port)); return; }
    s.pid = p.pid; s.owner = ''; s.mate = 0; s.ai = undefined; s.angry = undefined; s.helm = s.gunner = p.pid; s.aboard = [p.pid]; s.auto = 0; s.tie = 0; s.safe = 2; s.fast = 1; p.ship = s; p.inp.sail = 0; this.meta(s); this.emit({ k: 'aboard', to: p.pid });
  }
  held(s) { for (const q of this.players.values()) if (q.mv && q.mv.cap === s.pid) { const o = q.mv.k === 'in' ? q.ship : q.own; if (o && dist(o, s) < 90) return true; } return false; }

  // ---------------------------------------------------------------- duels, fame, level
  startDuel(a, b) { if (this.duelOf(a.pid) || this.duelOf(b.pid)) return; this.duels.push({ a: a.pid, b: b.pid, t: 0 }); for (const p of [a, b]) { p.ship.safe = 4; p.ship.hull = p.ship.max; p.ship.rig = 1; } this.toast(null, 'duel', { n: a.r.name, c: b.r.name }, 'war'); this.emit({ k: 'duel', on: 1, a: a.pid, b: b.pid }); }
  duelOf(pid) { return this.duels.find((d) => d.a === pid || d.b === pid); }
  stepDuels(dt) {
    for (const d of [...this.duels]) {
      const a = this.players.get(d.a), b = this.players.get(d.b); d.t += dt; const end = (w, l) => { this.duels = this.duels.filter((q) => q !== d); for (const p of [a, b]) if (p?.ship) { p.ship.safe = 4; p.ship.hull = Math.max(p.ship.hull, p.ship.max * 0.6); } if (w) { this.fame(w.pid, 50); w.r.wins = (w.r.wins || 0) + 1; this.toast(null, 'duelwon', { n: w.r.name, c: l.r.name }, 'good'); } else this.toast(null, 'dueldraw', {}); this.emit({ k: 'duel', on: 0, a: d.a, b: d.b, w: w?.pid || '' }); };
      if (!a?.ship || !b?.ship || a.aboard || b.aboard) { end(); continue; } if (a.ship.hull < a.ship.max * 0.16 || a.ship.dead) end(b, a); else if (b.ship.hull < b.ship.max * 0.16 || b.ship.dead) end(a, b); else if (d.t > 260 || dist(a.ship, b.ship) > 520) end();
    }
  }
  root(s) { const id = s.pid || s.owner, p = id && this.players.get(id); return p ? p.aboard || id : ''; }
  rivals(o, s) { const a = this.root(o), b = this.root(s); if (!a || !b || a === b) return false; if (this.duels.some((d) => (d.a === a && d.b === b) || (d.a === b && d.b === a))) return true; const c = this.evn?.t === 'crown' && this.evn.by; return !!c && (c === a || c === b); }
  fame(pid, n) {
    const p = this.players.get(pid); if (!p || !(n > 0)) return; const l = levelOf(p.r.fame); p.r.fame = Math.round((p.r.fame + n) * 10) / 10; const m = levelOf(p.r.fame);
    if (n >= 3) this.emit({ k: 'fame', to: pid, n: Math.round(n) }); if (m > l) { this.emit({ k: 'lvl', to: pid, l: m }); if (this.players.size > 1) this.toast(null, 'level', { n: p.r.name, l: m }, 'good'); }
  }
  points(p) { const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), n = sum(p.r.perks); return Math.min(levelOf(p.r.fame) - 1, sum(PERKS)) - n; }
  reup(p) { const s = p.own || (p.aboard ? null : p.ship); if (!s) return; const k = s.hull / s.max; s.up = this.upOf(p); s.st = this.stats(s); s.max = Math.round(CLASSES[s.cls].hp * s.st.hp); s.hull = Math.min(s.max, s.max * k); this.meta(s); }
  board9() { // everyone who ever sailed here, best first, and whoever is here now
    const L = Object.entries(this.g.players).map(([pid, r]) => ({ pid, n: r.name, c: r.color, fl: r.flag || '', av: r.av, f: Math.round(r.fame || 0), k: r.sunk || 0, on: this.players.has(pid) ? 1 : 0 })).sort((a, b) => b.f - a.f || b.on - a.on); return L.filter((b, i) => i < 9 || b.on);
  }

  // ---------------------------------------------------------------- something is always going on
  evState() { const e = this.evn; return e && { t: e.t, n: e.n, x: Math.round(e.x), z: Math.round(e.z), until: e.until, sc: e.sc, by: e.by || '', g: e.g, left: e.left, id: e.id, hp: e.hp }; }
  open(c, a, b, m = 30) { for (let n = 0; n < 40; n++) { const q = rnd() * TAU, d = a + rnd() * (b - a), x = c.x + Math.sin(q) * d, z = c.z + Math.cos(q) * d, r = Math.hypot(x, z); if (r < OPEN && r > 480 && this.world.shore(x, z).d > m) return { x, z }; } return null; }
  score(pid, n) { const e = this.evn; if (!e || !pid) return; const p = this.players.get(pid), id = p?.aboard || pid; e.sc[id] = Math.round(((e.sc[id] || 0) + n) * 10) / 10; }
  startEvent(kind) {
    const P = [...this.players.values()].filter((p) => p.ship && !p.aboard && !p.ship.dead); if (!P.length) return; const p = pick(P), c = p.ship, np = P.length, K = ['salvage', 'race', 'hoard', 'crown', 'beast'].filter((k) => k !== this.lastEv && !(k === 'beast' && this.g.step < 4) && !(k === 'hoard' && this.g.step < 3)), t = kind || pick(K);
    const e = { id: ri(1, 1e6), t, n: pick(EVN[t]), sc: {}, x: 0, z: 0, until: this.t + 300, np }, at = this.open(c, 260, 430, 45); if (!at) return; e.x = at.x; e.z = at.z;
    if (t === 'salvage') { e.ids = []; for (let i = 0; i < 8 + np * 2; i++) { const q = this.open(at, 6, 95, 8); if (q) e.ids.push(this.item('chest', q.x, q.z, { loot: { gold: ri(25, 50) }, life: 320 }).id); } e.left = e.ids.length; e.until = this.t + 240; }
    if (t === 'race') { const g = [at]; let a = Math.atan2(at.x - c.x, at.z - c.z) + (rnd() - 0.5); for (let i = 1; i < 6; i++) { let q = null; for (let n = 0; n < 30 && !q; n++) { const b = a + (rnd() - 0.5) * (1.2 + n * 0.12), d = 150 + rnd() * 90, x = g[i - 1].x + Math.sin(b) * d, z = g[i - 1].z + Math.cos(b) * d; if (this.world.shore(x, z).d > 24 && Math.hypot(x, z) < OPEN && Math.hypot(x, z) > 480) { q = { x, z }; a = b; } } if (!q) break; g.push(q); } if (g.length < 4) return; e.g = g.map((q) => [Math.round(q.x), Math.round(q.z)]); e.until = this.t + 260; }
    if (t === 'hoard') { const cls = this.g.step < 5 ? 2 : 3, s = this.npc({ cls, fac: 1, name: e.n, x: at.x, z: at.z, hpk: 1.15 + 0.35 * (np - 1), tier: 3, skill: 0.55, style: 0, skin: 7 }); s.evt = e.id; s.gold = 0; s.goods = 0; e.sid = s.id; this.newCourse(s); for (let i = 0; i < Math.min(3, np); i++) { const g = this.npc({ cls: this.g.step < 5 ? 0 : 1, fac: 2, x: at.x + 30 * (i ? -1 : 1), z: at.z + 22 * i, tier: 2 }); g.ai.tx = s.ai.tx; g.ai.tz = s.ai.tz; } }
    if (t === 'beast') { const m = this.monster(this.g.step < 6 && rnd() < 0.5 ? MON.serpent : MON.kraken, at.x, at.z, { hpk: 0.8 + 0.4 * (np - 1), life: 0 }); m.evt = e.id; m.life = 400; e.mid = m.id; }
    if (t === 'crown') { e.iid = this.item('crown', at.x, at.z, { loot: {}, life: 400 }).id; e.until = this.t + 300; }
    this.evn = e; this.lastEv = t; this.emit({ k: 'evt', on: 1, t, n: e.n }); this.emit({ k: 'ev', s: this.evState() });
  }
  endEvent(ok, note) {
    const e = this.evn; if (!e) return; this.evn = null; this.evT = 60 + rnd() * 50; const R = Object.entries(e.sc).filter(([id, v]) => v > 0 && this.players.has(id)).sort((a, b) => b[1] - a[1]), sum = R.reduce((a, b) => a + b[1], 0) || 1;
    if (e.t === 'race') R.sort((a, b) => (e.fin?.[a[0]] ?? 1e9) - (e.fin?.[b[0]] ?? 1e9) || b[1] - a[1]);
    if (ok) R.forEach(([id, v], i) => {
      const p = this.players.get(id), k = { salvage: i ? 0.35 : 1, race: e.fin?.[id] ? (i ? 0.5 : 1) : 0, crown: i ? 0.2 : 1, hoard: 0.4 + v / sum, beast: 0.4 + v / sum }[e.t]; if (!k) return;
      const g = Math.round({ salvage: 120, race: 260, crown: 420, hoard: 700, beast: 480 }[e.t] * k), f = Math.round({ salvage: 40, race: 70, crown: 80, hoard: 70, beast: 90 }[e.t] * k);
      for (const q of this.players.values()) if (q === p || q.aboard === id) this.fame(q.pid, f); this.give(p.ship, { gold: g }, 1); this.emit({ k: 'coin', to: id }); if (!i) p.r.wins = (p.r.wins || 0) + 1; for (const q of p.ship.aboard || [id]) this.toast(q, 'prizewon', { g, f }, 'good');
    });
    const w = ok && R[0] && this.players.get(R[0][0]); this.emit({ k: 'evt', on: 2, t: e.t, n: e.n, ok: ok ? 1 : 0, w: w ? w.r.name : '', wp: w ? w.pid : '', note: note || '' }); this.emit({ k: 'ev', s: null });
    for (const id of e.ids || []) { const i = this.items.get(id); if (i) this.dropItem(i); } if (e.iid && this.items.has(e.iid)) this.dropItem(this.items.get(e.iid)); const s = this.ships.get(e.sid); if (s) s.evt = 0; for (const o of this.ships.values()) if (o.hunt) o.hunt = 0;
  }
  dropCrown(s) { const e = this.evn; if (!e || e.t !== 'crown' || !e.by) return; const a = rnd() * TAU, r = s ? CLASSES[s.cls].len * 0.9 + 12 : 0; e.by = ''; e.dmg = 0; e.free = this.t + 1.5; const i = this.item('crown', (s?.x || e.x) + Math.sin(a) * r, (s?.z || e.z) + Math.cos(a) * r, { loot: {}, life: 400 }); if (this.world.shore(i.x, i.z).d < 8 && s) { i.x = s.x; i.z = s.z; } e.iid = i.id; e.x = i.x; e.z = i.z; this.toast(null, 'crownfell', {}, 'war'); this.emit({ k: 'ev', s: this.evState() }); }
  stepEvent(dt) {
    const e = this.evn; if (!e) { if (this.war || this.raid?.on || this.g.step < 2 || this.g.step === 6 || this.g.step === 7) return; if ((this.evT -= dt) <= 0) { this.evT = 20; this.startEvent(); } return; }
    const P = [...this.players.values()].filter((p) => p.ship && !p.aboard && !p.ship.dead); if (this.t > e.until) return this.endEvent(e.t === 'crown' || e.t === 'salvage' || e.t === 'race', 'time');
    if (e.t === 'salvage') { const n = e.ids.filter((id) => this.items.has(id)).length; if (n !== e.left) { e.left = n; this.emit({ k: 'ev', s: this.evState() }); } if (!n) this.endEvent(true); }
    if (e.t === 'hoard') { const s = this.ships.get(e.sid); if (!s || s.dead) return this.endEvent(!!s || Object.keys(e.sc).length > 0); e.x = s.x; e.z = s.z; e.hp = Math.round((s.hull / s.max) * 100); if (s.white) { this.sink(s, null, true); } }
    if (e.t === 'beast') { const m = this.mons.get(e.mid); if (!m) return this.endEvent(!!e.killed); e.x = m.x; e.z = m.z; e.hp = Math.round((m.hp / m.max) * 100); }
    if (e.t === 'race') for (const p of P) { const i = e.sc[p.pid] || 0; if (i >= e.g.length) continue; const g = e.g[i]; if (Math.hypot(p.ship.x - g[0], p.ship.z - g[1]) < 24) { e.sc[p.pid] = i + 1; this.emit({ k: 'gate', to: p.pid, i: i + 1, n: e.g.length }); if (i + 1 === e.g.length) { (e.fin ||= {})[p.pid] = this.t; this.toast(null, 'finish', { n: p.r.name, i: Object.keys(e.fin).length }, 'good'); if (P.every((q) => e.fin[q.pid])) { this.endEvent(true); return; } e.until = Math.min(e.until, this.t + 40); } this.emit({ k: 'ev', s: this.evState() }); } }
    if (e.t === 'crown') {
      const b = e.by && this.players.get(e.by), s = b?.ship;
      if (b && s && !s.dead) { e.x = s.x; e.z = s.z; e.sc[e.by] = Math.round(((e.sc[e.by] || 0) + dt) * 10) / 10; e.ft = (e.ft || 0) + dt; if (e.ft > 4) { e.ft = 0; this.fame(e.by, 2); }
        if ((e.hunt = (e.hunt ?? 6) - dt) < 0 && P.length < 3) { e.hunt = 45; for (let i = 0; i < 2; i++) { const q = this.open(s, 720, 860, 16); if (q) { const o = this.npc({ rush: 1, cls: i ? 0 : clamp(big(s.cls), 0, 2), fac: 3, x: q.x, z: q.z, tier: 2, skill: 0.5 }); o.hunt = s.id; o.angry.add(e.by); o.ai.foe = s.id; o.ai.m = 'fight'; } } this.toast(e.by, 'hunted', {}, 'bad'); }
        if (e.sc[e.by] >= 90) this.endEvent(true);
      } else if (e.by) this.dropCrown(s); else { const i = this.items.get(e.iid); if (!i) return this.endEvent(false); e.x = i.x; e.z = i.z; }
    }
  }
  seat(p, which) { // take the wheel or the guns; whoever held it gets the other
    const s = p.ship; if (!s || s.aboard.length < 2) return;
    const other = which === 'helm' ? 'gunner' : 'helm', prev = s[which];
    if (prev === p.pid) return;
    if (s[other] === p.pid) s[other] = prev;
    s[which] = p.pid; this.meta(s);
  }

  // ---------------------------------------------------------------- entities
  makeShip(o) {
    const c = CLASSES[o.cls], fit = o.fit || (o.cls === TOWER ? [] : defaultFit(o.cls, rnd, o.style || 0));
    const s = { id: this.id(), up: o.up || null, skin: o.skin || 0, draw: o.draw || '', av: o.av, stam: 1, fast: 1, cls: o.cls, fac: o.fac, name: o.name || (this.makers?.length && o.fac && rnd() < 0.2 ? pick(this.makers) : pick(SHIP_NAMES)), color: o.color ?? -1, x: o.x, z: o.z, rot: o.rot ?? rnd() * TAU, vx: 0, vz: 0, w: 0, turn: 0, sail: 0,
      max: Math.round(c.hp * (o.hpk || 1)), rig: 1, crew: Math.round(c.crew * 0.75), fit, broken: o.broken || [], rl: [0, 0, 0, 0], ml: 0, ax: 0, az: 0, dead: 0, boss: o.boss || '', slow: 1, tier: o.tier || 0, bump: 0 };
    s.px = s.x; s.pz = s.z; s.prot = s.rot; s.st = this.stats(s); if (o.up) s.max = Math.round(c.hp * s.st.hp); s.hull = s.max;
    this.ships.set(s.id, s); this.meta(s); return s;
  }
  stats(s) {
    if (s.cls === TOWER) return { speed: 0, turn: 0, pull: 0, guns: [[], [], [], []], reload: [4, 0, 0, 0], armor: [[0, 0, 0], [0, 0, 0]], mortars: [], cap: 0, crew: 8, work: 0, ram: 0, dmg: 1, range: 1 };
    const st = shipStats(s.cls, s.fit, s.broken, s.up); if (s.boss) st.speed *= 1.05; return st;
  }
  metaOf(s) { return { id: s.id, cls: s.cls, fac: s.fac, name: s.name, color: s.color, fit: s.fit, broken: s.broken, pid: s.pid || '', owner: s.owner || '', boss: s.boss, max: s.max, helm: s.helm || '', gunner: s.gunner || '', aboard: s.aboard || null, up: s.up, skin: s.skin, fl: s.draw || undefined, av: s.av, mate: s.mate || 0, evt: s.evt ? 1 : 0, war: s.war !== undefined || s.raid ? 1 : 0 }; }
  meta(s) { this.emit({ k: 's+', m: this.metaOf(s) }); }
  dropShip(s) { this.ships.delete(s.id); this.emit({ k: 's-', id: s.id }); }
  refit(s) { s.st = this.stats(s); if (s.inv) this.capInv(s); s.crew = Math.min(s.crew, s.st.crew); this.meta(s); }
  capInv(s) { for (const k of ['food', 'water', 'wood', 'shot', 'goods', 'stone']) s.inv[k] = Math.min(s.inv[k] || 0, s.st.cap); }

  npc(o) {
    const s = this.makeShip(o); s.ai = { m: o.mode || 'patrol', tx: s.x, tz: s.z, foe: 0, t: rnd(), scan: rnd(), side: 1, skill: o.skill ?? 0.4 + 0.1 * (o.tier || 0) };
    s.aggr = rnd() < 0.55; s.angry = new Set(); s.food = ri(10, 30); s.gold = ri(30, 65) * (1 + val(o.cls) * 1.4) | 0; s.goods = o.fac === FAC.MERCHANT ? (ri(8, 20) * (1 + val(o.cls))) | 0 : ri(0, 5);
    if (o.rush) s.rush = 1; if (o.war !== undefined) s.war = o.war; if (o.raid) s.raid = 1; if (o.war !== undefined || o.raid || o.boss) this.meta(s);
    return s;
  }
  addEscort(p, e) {
    const a = rnd() * TAU, s = this.npc({ cls: e.cls, fac: 0, name: e.name, color: p.r.color, fit: e.fit, x: p.ship.x + Math.sin(a) * 34, z: p.ship.z + Math.cos(a) * 34, rot: p.ship.rot, mode: 'follow', skill: 0.65 });
    if (this.world.shore(s.x, s.z).d < 6) { s.x = p.ship.x; s.z = p.ship.z; }
    s.owner = p.pid; if (e.hull) s.hull = e.hull; this.meta(s); return s;
  }
  monster(type, x, z, o = {}) {
    const m = { id: this.id(), type, x, z, rot: rnd() * TAU, hp: 1, max: MHP[type] * (o.hpk || 1), st: 0, t: 0, tgt: 0, px: x, pz: z, prot: 0, cd: 2, trail: [], boss: o.boss || '', war: o.war, hx: x, hz: z, life: o.life || 0 };
    m.hp = m.max; this.mons.set(m.id, m); this.emit({ k: 'm+', m: this.monMeta(m) }); return m;
  }
  monMeta(m) { return { id: m.id, type: m.type, boss: m.boss, max: m.max }; }
  item(t, x, z, o = {}) {
    const i = { id: this.id(), t, x, z, loot: o.loot || {}, exp: this.t + (o.life || 240) }; this.items.set(i.id, i); this.emit({ k: 'i+', m: { id: i.id, t, x, z } }); return i;
  }
  dropItem(i) { this.items.delete(i.id); this.emit({ k: 'i-', id: i.id }); }
  strewWreck(s) {
    const L = [['crate', { wood: 8 }], ['barrel', { food: 8 }], ['crate', { shot: 12 }], ['barrel', { water: 8 }], ['crate', { wood: 8, gold: 15 }], ['man', { crew: 1 }]];
    L.forEach(([t, loot], i) => { const a = Math.PI + (i - 2.5) * 0.42, d = 38 + i * 13; this.item(t, s.x + Math.sin(a) * d, s.z + Math.cos(a) * d, { loot, life: 1500 }); });
  }
  spill(s, n, bonus = {}) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, d = 3 + rnd() * 12, t = i === 0 && (bonus.gold || bonus.mod) ? 'chest' : rnd() < 0.5 ? 'crate' : rnd() < 0.85 ? 'barrel' : 'man';
      const k = 1 + val(s.cls) * 0.8;
      const loot = t === 'chest' ? bonus : t === 'crate' ? { wood: Math.round(ri(5, 10) * k), shot: Math.round(ri(4, 10) * k) } : t === 'barrel' ? { food: Math.round(ri(5, 9) * k), water: Math.round(ri(4, 9) * k) } : { crew: 1 };
      this.item(t, s.x + Math.sin(a) * d, s.z + Math.cos(a) * d, { loot });
    }
  }

  // ---------------------------------------------------------------- hostility
  rep(pid, f, d) {
    const p = this.players.get(pid); if (!p) return; const r = p.r.rep, a = r[f];
    r[f] = clamp(r[f] + d, -100, 100);
    const lv = (v) => (v < -25 ? -1 : v > 25 ? 1 : 0);
    if (lv(a) !== lv(r[f])) this.toast(pid, 'rep' + lv(r[f]), { f }, lv(r[f]) < 0 ? 'bad' : 'good');
  }
  hostile(a, b) { // would NPC a attack ship b?
    if (a === b || b.dead || b.white || b.safe > 0) return false;
    const pb = b.pid || b.owner;
    if (a.fac === 0) { // escorts and our forts
      if (a.owner) { let p = this.players.get(a.owner); if (p?.aboard) p = this.players.get(p.aboard) || p; return !!p && !pb && (p.foe === b.id || (b.ai && b.ai.foe && (b.ai.foe === a.id || b.ai.foe === p.ship?.id))); }
      return !pb && (b.raid || b.fac === FAC.GHOST);
    }
    if (pb) {
      if (a.fac === FAC.GHOST) return !(this.g.end === 'keep');
      if (a.war !== undefined || a.raid || a.boss || a.angry?.has(pb)) return true;
      const r = this.players.get(pb)?.r.rep[a.fac] ?? 0;
      return r < -25 || (a.fac === FAC.PIRATE && a.aggr && r < 25 && this.g.step >= 2);
    }
    if (b.fac === 0) return !!a.raid;
    if (a.war !== undefined || a.raid) return false;
    if (a.fac === FAC.GHOST || b.fac === FAC.GHOST) return a.fac !== b.fac;
    return (a.fac === FAC.PIRATE) !== (b.fac === FAC.PIRATE);
  }

  foeOf(a, b) { const k = b.safe; b.safe = 0; const h = this.hostile(a, b); b.safe = k; return h; }

  // ---------------------------------------------------------------- guns
  sideFor(s, ax, az) { // which battery bears on the aim point: 0 port 1 starboard 2 bow 3 stern
    const dx = ax - s.x, dz = az - s.z, a = wrap(Math.atan2(dx, dz) - s.rot), A = Math.abs(a);
    if (A < 0.62 && s.st.guns[2].length) return 2; if (A > TAU / 2 - 0.62 && s.st.guns[3].length) return 3;
    return a > 0 ? 0 : 1;
  }
  flame(s, ax, az) { // the dragon's breath: short, wide and hot
    const c = CLASSES[s.cls], sn = Math.sin(s.rot), cs = Math.cos(s.rot), bx = s.x + sn * c.len * 0.5, bz = s.z + cs * c.len * 0.5, off = (x, z) => Math.abs(wrap(Math.atan2(x - bx, z - bz) - s.rot));
    if (s.brt > 0 || s.dead || Math.abs(wrap(Math.atan2(ax - s.x, az - s.z) - s.rot)) > 0.62 || Math.hypot(ax - bx, az - bz) > 42) return; s.brt = 6; const hit = [];
    for (const o of this.ships.values()) {
      if (o === s || o.dead || o.safe > 0 || dist(o, s) > 90 || this.friendlyFire(s, o)) continue; const l = CLASSES[o.cls].len * 0.4, a = Math.sin(o.rot) * l, e = Math.cos(o.rot) * l;
      if (![-1, -0.5, 0, 0.5, 1].some((k) => { const x = o.x + a * k, z = o.z + e * k; return Math.hypot(x - bx, z - bz) < 31 && off(x, z) < 0.6; })) continue;
      hit.push(o.id); o.burn = 7; o.lit = s.id; o.rig = Math.max(0.05, o.rig - 0.1 / (1 + big(o.cls) * 0.3)); this.damage(o, 20 * s.st.dmg, s);
    }
    for (const m of [...this.mons.values()]) if (Math.hypot(m.x - bx, m.z - bz) < 30 + MR[m.type] && off(m.x, m.z) < 0.7) this.hurtMonster(m, 45 * s.st.dmg, s);
    this.emit({ k: 'flame', id: s.id, x: bx, z: bz, o: hit });
  }
  fire(s, ax, az, ammo = 0, err = 0) {
    if (s.cls === TOWER) return this.fireTower(s, ax, az, err); if (s.st.flame) this.flame(s, ax, az);
    const k = this.sideFor(s, ax, az), guns = s.st.guns[k]; if (!guns.length || s.rl[k] > 0) return false;
    if (s.inv) { if (s.inv.shot < guns.length) { if (!s.noShot || this.t - s.noShot > 3) { s.noShot = this.t; for (const q of s.aboard) this.toast(q, 'noshot', {}, 'bad'); } return false; } s.inv.shot -= guns.length; }
    const base = s.rot + [Math.PI / 2, -Math.PI / 2, 0, Math.PI][k], want = wrap(Math.atan2(ax - s.x, az - s.z) - base), arc = k < 2 ? 0.66 : 0.6;
    const ang = base + clamp(want, -arc, arc), D = Math.hypot(ax - s.x, az - s.z), sn = Math.sin(s.rot), cs = Math.cos(s.rot);
    const crewK = clamp(s.crew / Math.max(3, s.st.crew * 0.6), 0.45, 1), duo = s.aboard && s.aboard.length > 1 ? 0.86 : 1;
    s.rl[k] = (s.st.reload[k] / crewK) * duo * (s.ai ? 1.35 : 1);
    const out = []; const order = guns.slice().sort((a, b) => b.z - a.z);
    order.forEach((g, i) => {
      const gx = s.x + g.x * cs + g.z * sn, gz = s.z - g.x * sn + g.z * cs, range = (g.heavy ? 84 : 106) * s.st.range;
      const d = clamp(D, 14, range) * (1 + (rnd() - 0.5) * 0.07) + (rnd() - 0.5) * err;
      const tx = s.x + Math.sin(ang) * d + (gx - s.x) * 0.55 + (rnd() - 0.5) * (2 + err), tz = s.z + Math.cos(ang) * d + (gz - s.z) * 0.55 + (rnd() - 0.5) * (2 + err);
      out.push(this.ball(s, gx, 2.2 + big(s.cls) * 0.5, gz, tx, tz, VB, ammo, (g.heavy ? 18 : 10) * s.st.dmg, i * 0.055 + rnd() * 0.03, g.heavy ? 1 : 0));
    });
    this.emit({ k: 'fire', id: s.id, x: s.x, z: s.z, am: ammo, b: out }); return true;
  }
  fireTower(s, ax, az, err) {
    if (s.rl[0] > 0) return false; s.rl[0] = 4.2; const out = [];
    for (let i = 0; i < 2; i++) out.push(this.ball(s, s.x, 9, s.z, ax + (rnd() - 0.5) * (3 + err), az + (rnd() - 0.5) * (3 + err), VB, 0, 11, i * 0.12, 0));
    this.emit({ k: 'fire', id: s.id, x: s.x, z: s.z, am: 0, b: out }); return true;
  }
  mortar(s, ax, az) {
    if (!s.st.mortars.length || s.ml > 0) return; if (s.inv) { if (s.inv.shot < 3) return; s.inv.shot -= 3; }
    const D = Math.hypot(ax - s.x, az - s.z), d = clamp(D, 34, 135), a = Math.atan2(ax - s.x, az - s.z); s.ml = 7.5; const out = [];
    s.st.mortars.forEach((g, i) => { if (g.rk) { const sn = Math.sin(s.rot), cs = Math.cos(s.rot), w = 7 + d * 0.13; for (let k = 0; k < 6; k++) out.push(this.ball(s, s.x + g.z * sn, 4, s.z + g.z * cs, s.x + Math.sin(a) * d + (rnd() - 0.5) * w, s.z + Math.cos(a) * d + (rnd() - 0.5) * w, 52, 3, 8 * s.st.dmg, i * 0.25 + k * 0.13, 3)); return; } const sn = Math.sin(s.rot), cs = Math.cos(s.rot); out.push(this.ball(s, s.x + g.x * cs + g.z * sn, 3, s.z - g.x * sn + g.z * cs, s.x + Math.sin(a) * d + (rnd() - 0.5) * 5, s.z + Math.cos(a) * d + (rnd() - 0.5) * 5, 34, 3, 34 * s.st.dmg, i * 0.25, 2)); });
    this.emit({ k: 'fire', id: s.id, x: s.x, z: s.z, am: 3, b: out });
  }
  ball(s, x, y, z, tx, tz, v, am, dmg, delay, big) {
    const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz) || 1, T = d / v, id = (this.nb = (this.nb % 60000) + 1);
    const b = { id, x, y, z, vx: dx / T, vz: dz / T, vy: G * T * 0.5 - y / T, ow: s.id, am, dmg, delay, big, t: 0 }; this.balls.push(b);
    const r = (n) => Math.round(n * 100) / 100; return [id, r(x), r(y), r(z), r(b.vx), r(b.vy), r(b.vz), r(delay), big];
  }
  stepBalls(dt) {
    const B = this.balls; let n = 0;
    for (let i = 0; i < B.length; i++) {
      const b = B[i]; let keep = true;
      if (b.delay > 0) b.delay -= dt;
      else {
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.vy -= G * dt; b.t += dt;
        if (b.am === 3) { if (b.y < 0) { this.blast(b); keep = false; } } else if (b.y < -0.6) keep = false;
        else keep = !this.hitTest(b);
        if (keep && b.y < 4 && this.world.shore(b.x, b.z).d < -9) { this.emit({ k: 'gnd', id: b.id, x: b.x, y: b.y, z: b.z }); if (b.am === 3) this.blast(b); keep = false; }
      }
      if (keep) B[n++] = b;
    }
    B.length = n;
  }
  friendlyFire(o, s) { if (o && this.root(o) && this.root(s)) return !this.rivals(o, s) || !!s.mate; return o && (o.id === s.id || (o.owner && (o.owner === s.pid || o.owner === s.owner)) || (o.pid && o.pid === s.owner) || (o.ai && s.ai && o.fac === s.fac)); }
  hitTest(b) {
    const o = this.ships.get(b.ow);
    for (const s of this.ships.values()) {
      if (s.id === b.ow || s.dead) continue; const c = CLASSES[s.cls], dx = b.x - s.x, dz = b.z - s.z;
      if (dx * dx + dz * dz > c.len * c.len * 0.3) continue;
      const sn = Math.sin(s.rot), cs = Math.cos(s.rot), lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      if (Math.abs(lz) > c.len * 0.5 || b.y > (s.cls === TOWER ? 10 : 3.6 + big(s.cls) * 0.9)) continue;
      if (Math.abs(lx) > (s.cls === TOWER ? 5 : hullBeam(c, lz / c.len) + 0.7)) continue;
      if (this.friendlyFire(o, s)) continue;
      this.damage(s, b.dmg, o, { am: b.am, lx, lz });
      this.emit({ k: 'hit', id: b.id, x: b.x, y: b.y, z: b.z, s: s.id, am: b.am, big: b.big }); return true;
    }
    for (const m of this.mons.values()) {
      if (m.st === 0 && m.type !== MON.whale) continue; if (b.y > 7) continue;
      const R = MR[m.type]; let hit = (b.x - m.x) ** 2 + (b.z - m.z) ** 2 < R * R;
      if (!hit && m.type === MON.serpent) for (let i = 3; i < m.trail.length && !hit; i += 3) hit = (b.x - m.trail[i].x) ** 2 + (b.z - m.trail[i].z) ** 2 < 20;
      if (hit) { this.hurtMonster(m, b.dmg, o); this.emit({ k: 'hit', id: b.id, x: b.x, y: b.y, z: b.z, s: m.id, am: b.am, big: b.big }); return true; }
    }
    return false;
  }
  blast(b) {
    const o = this.ships.get(b.ow); this.emit({ k: 'boom', id: b.id, x: b.x, z: b.z, q: b.big === 3 ? 1 : undefined });
    for (const s of this.ships.values()) { if (s.dead || this.friendlyFire(o, s)) continue; const d = dist(s, b); if (d < (b.big === 3 ? 6 : 13) + CLASSES[s.cls].len * 0.2) this.damage(s, b.dmg * (d < 7 ? 1 : 0.55), o, { am: 3, lx: 0, lz: 0 }); }
    for (const m of this.mons.values()) if (m.st && dist(m, b) < MR[m.type] + 8) this.hurtMonster(m, b.dmg, o);
  }
  damage(s, dmg, by, h = null) {
    if (s.dead || s.safe > 0) return; const c = CLASSES[s.cls], human = by && (by.pid || by.owner);
    if (s.pid && !(by && by.pid)) dmg *= 0.62;
    if (by && by.owner && !s.pid) dmg *= 0.7;
    if (h && s.cls !== TOWER) {
      const side = h.lx > 0 ? 0 : 1, zone = clamp(Math.round((0.27 - h.lz / c.len) / 0.285), 0, 2), ar = h.lx ? s.st.armor[side][zone] : 0;
      if (ar) { dmg *= Math.max(0.35, Math.pow(0.55, ar)); }
      if (h.am === 1) { s.rig = Math.max(0.05, s.rig - 0.05 / (1 + big(s.cls) * 0.35)); dmg *= 0.3; }
      else if (h.am === 2) { if (rnd() < 0.5) s.crew = Math.max(s.pid ? 1 : 0, s.crew - 1); dmg *= 0.25; }
      else if (h.lx && rnd() < 0.13 * (dmg / 10)) this.breakNear(s, h.lx, h.lz);
    }
    if (s.auto && s.pid) dmg *= 0.3;
    s.hull -= dmg; s.hurt = this.t; if (s.mate) s.hull = Math.max(s.hull, s.max * 0.2); const rv = by && by !== s && this.rivals(by, s);
    if (rv) { if (this.duelOf(this.root(s))) s.hull = Math.max(s.hull, 1); if (this.evn?.by === this.root(s) && (this.evn.dmg = (this.evn.dmg || 0) + dmg) > Math.min(90, s.max * 0.22)) this.dropCrown(s); }
    if (s.evt && human) this.score(by.pid || by.owner, dmg);
    if (by && by.id !== s.id) {
      s.last = by.id;
      const pid = by.pid || by.owner;
      if (pid && s.fac !== 0) {
        const p = this.players.get(pid); if (p && by.pid) p.foe = s.id;
        if (s.angry && !s.angry.has(pid)) { s.angry.add(pid); if (s.fac !== FAC.GHOST && s.war === undefined && !s.raid && !s.boss) this.rep(pid, s.fac, -5); for (const q of this.ships.values()) if (q.ai && q.fac === s.fac && dist(q, s) < 170) q.angry.add(pid); }
        if (s.cls === TOWER && s.cap !== undefined && !this.war) this.startWar(p, s.cap);
      }
      if (s.ai) { if (!s.ai.foe || rnd() < 0.2) s.ai.foe = by.id; s.ai.m = s.owner ? 'follow' : s.fac === FAC.MERCHANT && s.war === undefined && big(s.cls) < 2 ? 'flee' : 'fight'; }
      if (s.pid) { const p = this.players.get(s.pid); if (p && !p.foe && by.ai) p.foe = by.id; }
    }
    if (s.ai && !s.owner && !s.boss && !s.evt && s.cls !== TOWER && s.fac !== FAC.GHOST && human && !s.white && s.hull > 0 && s.hull < s.max * 0.25 && !s.rolled) {
      s.rolled = 1; if (rnd() < 0.6) { s.white = this.t + 80; s.ai.m = 'still'; this.emit({ k: 'white', id: s.id, x: s.x, z: s.z }); this.warCheck(); }
    }
    if (s.hull <= 0) this.sink(s, by);
  }
  breakNear(s, lx, lz) {
    let b = -1, bd = 1e9; const n = slotCount(s.cls);
    for (let i = 0; i < n; i++) { if (!s.fit[i] || s.broken[i]) continue; const p = slotPos(s.cls, i), d = Math.hypot(p.x - lx, p.z - lz); if (d < bd) { bd = d; b = i; } }
    if (b < 0 || bd > 5) return; s.broken[b] = 1; s.st = this.stats(s); this.meta(s);
    if (s.pid) for (const q of s.aboard) this.toast(q, 'broke', { m: s.fit[b] }, 'bad');
  }
  sink(s, by, quiet) {
    if (s.dead) return; s.dead = this.t; s.hull = 0; const pid = by && (by.pid || by.owner);
    this.emit({ k: 'sink', id: s.id, x: s.x, z: s.z });
    if (s.pid) {
      const loot = { gold: Math.floor(s.inv.gold * 0.2), goods: s.inv.goods }; if (loot.gold + loot.goods > 0) this.item('chest', s.x, s.z, { loot, life: 900 });
      this.toast(null, 'lost', { n: s.name }, 'bad'); s.respawn = this.t + 5; if (this.evn?.by === s.pid) this.dropCrown(s); return;
    }
    if (!quiet) this.spill(s, 2 + Math.round(val(s.cls)), { gold: s.gold || 40, goods: s.goods || 0, ...(rnd() < 0.2 + val(s.cls) * 0.12 || s.boss ? { mod: pick(['cannon', 'cannon', 'armor', 'heavy', 'chaser', 'mast', 'workshop']) } : {}), ...(rnd() < 0.18 ? { map: 1 } : {}) });
    if (pid) this.credit(pid, s, 1);
    this.warCheck();
  }
  near(x, z, R) { return [...this.players.values()].filter((p) => p.ship && !p.ship.dead && Math.hypot(p.ship.x - x, p.ship.z - z) < R); }
  credit(pid, s, k) {
    const D = { 1: [0, -12, -4, 5, 0], 2: [0, -3, -14, 9, 0], 3: [0, 7, 8, -9, 0], 4: [0, 4, 4, 4, 0] }[s.fac];
    if (D && s.war === undefined && !s.raid) for (const f of [1, 2, 3]) this.rep(pid, f, D[f] * k); else if (s.raid) { this.rep(pid, 1, 3); }
    { const p = this.players.get(pid), n = (8 + 11 * val(s.cls)) * (s.boss ? 5 : 1) * Math.min(1, k); if (p && s.cls !== TOWER) { p.r.sunk = (p.r.sunk || 0) + 1; this.fame(pid, n); for (const q of this.players.values()) if (q !== p && q.ship && (q.ship === p.ship || dist(q.ship, s) < 200)) this.fame(q.pid, n * (q.ship === p.ship ? 1 : 0.4)); } else if (p) this.fame(pid, 10); }
    for (const p of this.near(s.x, s.z, 420)) for (const q of p.r.quests) if (q.t === 'bounty' && q.sid === s.id) this.questDone(p, q);
    if (this.g.step === 3) this.advance(4, s);
    if (s.boss) this.bossDown(s.boss, s);
  }

  // ---------------------------------------------------------------- ship upkeep
  stepPlayerShip(s, dt) {
    const cap = this.players.get(s.pid), h = this.players.get(s.helm) || cap, g = this.players.get(s.gunner) || cap;
    if (!cap) return;
    if (s.dead) {
      if (this.t > s.respawn) {
        for (const q of [...this.players.values()]) { if (q.mv?.cap === s.pid) this.cancelMove(q, 'parted'); if (q.aboard === s.pid) this.unboard(q); }
        const inv = s.inv; const r = cap.r.s; Object.assign(r, { cls: s.cls, fit: s.fit, broken: [], rig: 1, hull: s.max * 0.8, crew: Math.max(4, Math.round(CLASSES[s.cls].crew * 0.4)), spare: s.spare });
        r.inv = { food: Math.max(22, inv.food * 0.5 | 0), water: Math.max(22, inv.water * 0.5 | 0), wood: Math.max(8, inv.wood * 0.5 | 0), shot: Math.max(30, inv.shot * 0.5 | 0), gold: Math.ceil(inv.gold * 0.8), goods: 0 };
        this.dropShip(s); this.launch(cap, this.portSpawn(cap.r.port)); if (!cap.foot) this.emit({ k: 'dlg', to: cap.pid, id: 'reborn' });
      }
      return;
    }
    const off = Realm.ashore(this, s); if (off) s.safe = Math.max(s.safe, 1.2); // someone is ashore: she waits at anchor and nobody bothers her
    const held = this.held(s); s.held = held ? 1 : 0; if (s.auto) { s.fast = 1; } else if (held) { s.turn = 0; s.sail = 0; s.vx *= 1 - dt * 1.6; s.vz *= 1 - dt * 1.6; s.fast = 1; } else if (off) { s.turn = 0; s.sail = 0; s.fast = 1; } else { s.turn = h.inp.turn; s.sail = h.inp.anc ? 0 : h.inp.sail; this.press(s, h.inp.run, dt); } { const k = (h.inp.anc || off) && !held && !s.auto ? 1 : 0; if (k !== (s.ank || 0)) { s.ank = k; this.emit({ k: 'anchor', x: s.x, z: s.z, id: s.id, on: k }); } } s.ax = g.inp.ax; s.az = g.inp.az; const I = s.inv;
    if (s.safe > 0) { s.safe -= dt; if (g.inp.fire && !off) s.safe = 0; }
    if (off) { s.fixing = 0; return; }
    if (g.inp.fire) this.fire(s, s.ax, s.az, g.ammo);
    if (g.inp.mort) this.mortar(s, s.ax, s.az);
    // field repairs: hold R, wood becomes hull, then rigging, then broken gear
    const hands = s.aboard.reduce((n, q) => n + (this.players.get(q)?.inp.rep ? 1 : 0), 0);
    s.fixing = 0;
    const auto = s.st.work && this.t - (s.hurt || 0) > 8 ? 0.35 * s.st.work : 0;
    if ((hands || auto) && (s.hull < s.max || s.rig < 1 || s.broken.some(Boolean))) {
      if (I.wood >= 1) {
        s.fixing = 1; s.fx = (s.fx || 0) + dt * (hands * 1.9 + auto) * s.st.mend * (0.6 + 0.4 * clamp(s.crew / s.st.crew, 0, 1));
        while (s.fx > 1 && I.wood >= 1) {
          s.fx -= 1; I.wood--;
          if (s.hull < s.max) s.hull = Math.min(s.max, s.hull + 7); else if (s.rig < 1) s.rig = Math.min(1, s.rig + 0.08);
          else { s.fb = (s.fb || 0) + 1; if (s.fb >= 3) { s.fb = 0; const i = s.broken.findIndex(Boolean); if (i >= 0) { s.broken[i] = 0; this.refit(s); } } }
        }
      } else if (hands && !(s.nw > this.t)) { s.nw = this.t + 4; for (const q of s.aboard) this.toast(q, 'nowood', {}, 'bad'); }
    }
    // mouths to feed
    const e = this.env(s.x, s.z);
    I.food = Math.max(0, I.food - (s.crew * dt) / 230); I.water = Math.max(0, I.water - (s.crew * dt) / 195);
    if (e.rain > 0.2) I.water = Math.min(s.st.cap, I.water + dt * 0.7 * e.rain);
    if (I.food <= 0 || I.water <= 0) {
      cap.starve += dt * (I.food <= 0 && I.water <= 0 ? 1.7 : 1);
      if (cap.starve > 45) { cap.starve = 0; if (s.crew > 1) { s.crew--; for (const q of s.aboard) this.toast(q, I.water <= 0 ? 'thirst' : 'hunger', {}, 'bad'); } else { s.hull -= s.max * 0.2; if (s.hull <= 0) this.sink(s, null); } }
    } else cap.starve = Math.max(0, cap.starve - dt * 2);
    // pick up what floats
    for (const i of this.items.values()) if (i.t !== 'fish' && (i.x - s.x) ** 2 + (i.z - s.z) ** 2 < (7 + CLASSES[s.cls].len * 0.42) ** 2) this.pickup(s, i);
  }
  press(s, run, dt) { // a burst when the crew hauls together, a long stride when the sea is clear
    const go = run && s.sail > 0 && s.stam > (s.running ? 0 : 0.18); s.running = go ? 1 : 0; s.stam = clamp(s.stam + (go ? -dt / (5.5 * s.st.wind) : dt / 10), 0, 1);
    s.clear = s.alarm || s.sail < 3 || this.t - (s.hurt || -99) < 9 ? 0 : (s.clear || 0) + dt; const want = 1 + (go ? 0.4 : 0) + 0.4 * smooth(4, 12, s.clear) * (go ? 0.5 : 1); s.fast += (want - s.fast) * Math.min(1, dt * (want > s.fast ? 1.8 : 1.2));
  }
  give(s, loot, plain) {
    const I = s.inv, got = {};
    for (const k in loot) {
      const v = loot[k];
      if (k === 'crew') { const a = Math.min(v, s.st.crew - s.crew); if (a > 0) { s.crew += a; got.crew = a; } }
      else if (k === 'gold') { const g = plain ? v : Math.round(v * (s.st.purse || 1)); I.gold += g; got.gold = g; }
      else if (k === 'mod') { s.spare[v] = (s.spare[v] || 0) + 1; got.mod = v; }
      else if (k === 'map') { const p = this.players.get(s.pid); if (p) { const m = this.treasureMap(p); if (m) got.map = m.name; } }
      else { const a = Math.min(v, Math.floor(s.st.cap - I[k])); if (a > 0) { I[k] += a; got[k] = a; } }
    }
    return got;
  }
  pickup(s, i) {
    if (i.t === 'crown') { const e = this.evn; if (!e || e.t !== 'crown' || this.t < (e.free || 0)) return; e.by = s.pid; e.dmg = 0; e.iid = 0; this.dropItem(i); this.toast(null, 'crowned', { n: this.players.get(s.pid).r.name }, 'war'); this.emit({ k: 'crowned', x: s.x, z: s.z, id: s.id }); this.emit({ k: 'ev', s: this.evState() }); return; }
    if (this.evn?.ids?.includes(i.id)) this.score(s.pid, 1);
    const got = this.give(s, i.loot); this.dropItem(i);
    for (const q of s.aboard) this.emit({ k: 'loot', to: q, x: i.x, z: i.z, got });
    if (this.g.step === 0) { this.g.cnt++; if (this.g.cnt >= 3) this.advance(1); else this.story(); }
  }
  treasureMap(p) {
    const s = p.ship, L = this.world.islands.filter((o) => !o.rock && o.cap === undefined && !p.r.maps.includes(o.id)).sort((a, b) => dist(a, s) - dist(b, s)).slice(2, 14);
    if (!L.length || p.r.maps.length >= 4) return null; const o = pick(L); p.r.maps.push(o.id); return o;
  }

  // ---------------------------------------------------------------- NPC captains
  stepAI(s, dt) {
    const A = s.ai; A.t -= dt; A.scan -= dt;
    if (s.white) { s.sail = 0; s.turn = 0; if (this.t > s.white) this.sink(s, null, true); return; }
    let foe = A.foe && this.ships.get(A.foe);
    if (foe && (foe.dead || foe.white || dist(foe, s) > (s.war !== undefined || s.raid || s.hunt ? 960 : 260))) { foe = null; A.foe = 0; }
    if (A.scan <= 0) {
      A.scan = 0.8 + rnd() * 0.5; let bd = s.war !== undefined || s.boss || s.hunt ? 900 : s.raid ? 900 : 165, best = null;
      for (const o of this.ships.values()) { if (!this.hostile(s, o)) continue; const d = dist(o, s) * (o.id === A.foe ? 0.7 : 1); if (d < bd) { bd = d; best = o; } }
      if (best) { A.foe = best.id; foe = best; } else if (foe && !this.hostile(s, foe) && s.owner) { A.foe = 0; foe = null; }
      if (s.owner && this.players.get(s.owner)) { const p = this.players.get(s.owner); const f = this.ships.get(p.foe); if (p.foe && (!f || f.dead || f.white)) p.foe = 0; }
      if (foe) A.m = s.cls === TOWER ? 'still' : !s.owner && s.fac === FAC.MERCHANT && s.war === undefined && !s.raid && (big(s.cls) < 2 || s.hull < s.max * 0.5) ? 'flee' : 'fight';
      else if (A.m === 'fight' || A.m === 'flee') A.m = s.owner ? 'follow' : 'patrol';
    }
    if (foe) this.aiGuns(s, foe, A);
    if (s.cls === TOWER) return;
    if (s.rush) { let d = 1e9; for (const p of this.players.values()) if (p.ship) d = Math.min(d, dist(p.ship, s)); s.fast = d > 240 ? 2.3 : 1; if (d < 240) s.rush = 0; } // reinforcements hurry in from beyond the haze
    if (A.t > 0) return; A.t = 0.16 + rnd() * 0.08;
    let want = s.rot, sail = 2;
    if (A.m === 'fight' && foe) {
      const d = dist(s, foe), b = Math.atan2(foe.x + foe.vx * 1.4 - s.x, foe.z + foe.vz * 1.4 - s.z), k = s.st.guns[0].length + s.st.guns[1].length;
      if (d > 82 || !k) { want = b; sail = 3; }
      else {
        const l = wrap(b + Math.PI / 2 - s.rot), r = wrap(b - Math.PI / 2 - s.rot); if (Math.abs(Math.abs(l) - Math.abs(r)) > 0.5) A.side = Math.abs(l) < Math.abs(r) ? 1 : -1;
        const off = clamp(1.57 + (46 - d) * 0.022, 0.8, 2.3); want = b + A.side * off; sail = d > 60 ? 3 : 2;
      }
    } else if (A.m === 'flee' && foe) { want = Math.atan2(s.x - foe.x, s.z - foe.z); sail = 3; }
    else if (A.m === 'follow') {
      const p = this.players.get(s.owner)?.ship; if (!p) return; const off = (s.id % 3) - 1 || (s.id % 2 ? 2 : -2);
      const gx = p.x - Math.sin(p.rot) * 24 + Math.cos(p.rot) * off * 17, gz = p.z - Math.cos(p.rot) * 24 - Math.sin(p.rot) * off * 17, d = Math.hypot(gx - s.x, gz - s.z);
      want = d > 14 ? Math.atan2(gx - s.x, gz - s.z) : p.rot; sail = d > 40 ? 3 : d > 14 ? 2 : Math.min(2, Math.max(0, p.sail)); s.fast = Math.max(p.fast || 1, 1) * (d > 45 ? 1.35 : d > 22 ? 1.12 : 1); if (d > 1000 && !p.dead) { s.x = gx; s.z = gz; s.px = gx; s.pz = gz; }
    } else {
      if (Math.hypot(A.tx - s.x, A.tz - s.z) < 60 || rnd() < 0.002) this.newCourse(s);
      want = Math.atan2(A.tx - s.x, A.tz - s.z); sail = s.war !== undefined || s.raid ? 3 : 2;
    }
    // feel ahead for land and other hulls
    const look = 26 + Math.hypot(s.vx, s.vz) * 2.1 + CLASSES[s.cls].len * 0.5; let bestA = want, bs = 1e9;
    for (const o of [0, 0.35, -0.35, 0.75, -0.75, 1.25, -1.25, 1.9, -1.9]) {
      const a = want + o; let c = Math.abs(o) * 14; const m = CLASSES[s.cls].beam + 4;
      for (const f of [0.35, 0.7, 1]) { const x = s.x + Math.sin(a) * look * f, z = s.z + Math.cos(a) * look * f, sd = this.world.shore(x, z).d; if (sd < m) c += (m - sd) * 6 + 40 * (1.2 - f); if (this.g.step < 8 && x * x + z * z < 160000 && !s.boss) c += 60; if (x * x + z * z > (EDGE - 60) ** 2) c += 60; }
      if (c < bs) { bs = c; bestA = a; } if (!o && c < 1) break;
    }
    for (const o of this.ships.values()) if (o !== s && !o.dead && o.cls !== TOWER) { const d = dist(o, s), m = (CLASSES[o.cls].len + CLASSES[s.cls].len) * 0.55 + 5; if (d < m) { bestA += clamp(wrap(Math.atan2(s.x - o.x, s.z - o.z) - bestA), -1, 1) * (1 - d / m) * 1.3; } }
    s.turn = clamp(-wrap(bestA - s.rot) * 2.2, -1, 1); s.sail = bs > 60 ? Math.min(sail, 1) : sail;
  }
  newCourse(s) {
    const A = s.ai, P = this.near(s.x, s.z, 900)[0]?.ship; let n = 0;
    if (s.raid && this.raid) { const c = CAPITALS[this.raid.tid]; A.tx = c.x + (rnd() - 0.5) * 220; A.tz = c.z + (rnd() - 0.5) * 220; return; }
    if (s.war !== undefined) { const c = CAPITALS[s.war]; A.tx = c.x + (rnd() - 0.5) * 300; A.tz = c.z + (rnd() - 0.5) * 300; return; }
    do { const a = rnd() * TAU, d = 160 + rnd() * 360, c = P && rnd() < 0.5 ? P : s; A.tx = c.x + Math.sin(a) * d; A.tz = c.z + Math.cos(a) * d; } while (n++ < 8 && (this.world.shore(A.tx, A.tz).d < 25 || Math.hypot(A.tx, A.tz) > OPEN || Math.hypot(A.tx, A.tz) < 440));
  }
  aiGuns(s, foe, A) {
    const d = dist(s, foe); if (d > (s.cls === TOWER ? 110 : 98)) { A.aim = 0.6; return; } A.aim = (A.aim || 0.6) - STEP; if (A.aim > 0) return;
    const T = d / VB, err = (3 + d * 0.09) * (1.7 - A.skill), ax = foe.x + foe.vx * T, az = foe.z + foe.vz * T;
    s.ax = ax; s.az = az;
    if (s.cls === TOWER) { if (this.fire(s, ax, az, 0, err)) A.aim = rnd() * 1.5; return; }
    if (s.st.flame && d < 40 + CLASSES[s.cls].len * 0.5) this.flame(s, foe.x, foe.z);
    if (s.st.mortars.length && d > 36) this.mortar(s, ax + (rnd() - 0.5) * err * 2, az + (rnd() - 0.5) * err * 2);
    const k = this.sideFor(s, ax, az), a = wrap(Math.atan2(ax - s.x, az - s.z) - (s.rot + [Math.PI / 2, -Math.PI / 2, 0, Math.PI][k]));
    if (Math.abs(a) < 0.6 && s.rl[k] <= 0) { this.fire(s, ax, az, s.owner ? 0 : d < 34 && rnd() < 0.3 ? 2 : rnd() < 0.18 ? 1 : 0, err); A.aim = 0.2 + rnd() * 0.9; }
  }

  // ---------------------------------------------------------------- monsters
  hurtMonster(m, d, by) {
    m.hp -= d; const pid = by && (by.pid || by.owner); if (pid) { m.by = pid; if (m.evt) this.score(pid, d); const s = this.players.get(pid)?.ship; if (s) m.tgt = s.id; }
    if (m.type === MON.whale) { m.st = 2; m.t = 0; }
    if (m.hp > 0) return; if (m.evt && this.evn?.id === m.evt) this.evn.killed = 1; this.fame(pid, [120, 90, 28, 16][m.type]); this.mons.delete(m.id); this.emit({ k: 'm-', id: m.id, x: m.x, z: m.z, dead: 1 });
    const loot = [{ gold: 420, mod: 'heavy' }, { gold: 320, mod: 'mortar' }, { gold: 60, food: 25 }, { food: 60, gold: 90 }][m.type];
    this.item('chest', m.x, m.z, { loot }); for (let i = 0; i < 3; i++) this.item('barrel', m.x + (rnd() - 0.5) * 22, m.z + (rnd() - 0.5) * 22, { loot: { food: 12 } });
    for (const p of this.near(m.x, m.z, 350)) for (const q of p.r.quests) if (q.t === 'hunt' && q.mt === m.type) this.questDone(p, q);
    if (m.boss) this.bossDown(m.boss, m); this.warCheck();
  }
  ram(m) { // a hull and a beast in the same place: both feel it, and most beasts think again
    for (const s of this.ships.values()) {
      if (s.dead || s.cls === TOWER) continue; const c = CLASSES[s.cls], dx = m.x - s.x, dz = m.z - s.z, R = [6.5, 2.4, 1.1, 4][m.type]; if (dx * dx + dz * dz > (c.len * 0.5 + R + 2) ** 2) continue;
      const sn = Math.sin(s.rot), cs = Math.cos(s.rot), z = dx * sn + dz * cs, x = dx * cs - dz * sn, hz = c.len * 0.47 + R, hx = c.beam * 0.45 + R, e = (x / hx) ** 2 + (z / hz) ** 2; if (e >= 1) continue;
      const q = x < 0 ? -1 : 1, out = Math.min(0.5, (1 - Math.sqrt(e)) * hx); m.x += cs * q * out; m.z -= sn * q * out; // slide off along her side
      const v = Math.hypot(s.vx - Math.sin(m.rot) * 2, s.vz - Math.cos(m.rot) * 2); if (this.t < (m.bump || 0) || v < 3.5) continue; m.bump = this.t + 1.5;
      const bow = z > c.len * 0.2, iron = bow && s.st.ram ? 3 : 1, slow = [0.35, 0.55, 0.88, 0.45][m.type]; s.vx *= slow; s.vz *= slow; s.w += (rnd() - 0.5) * [0.9, 0.7, 0.2, 0.8][m.type];
      this.emit({ k: 'ram', x: m.x - cs * q * R * 0.6, z: m.z + sn * q * R * 0.6, s: s.id, id: m.id, t: m.type, v: Math.round(v) });
      if (m.type) { m.flee = this.t + [0, 4, 9, 14][m.type]; m.fa = Math.atan2(m.x - s.x, m.z - s.z) + (rnd() - 0.5) * 0.6; m.st = 0; m.t = 0; m.cd = 3 + rnd() * 3; if (m.type === MON.shark && !m.war && (m.shy = (m.shy || 0) + 1) > 1) { m.life = Math.min(m.life || 99, 12); m.flee = this.t + 60; } }
      this.damage(s, v * [1.1, 0.9, 0.25, 0.8][m.type] / iron, null); this.hurtMonster(m, v * (2.6 + c.g) * iron * (bow ? 1 : 0.45), s); if (!this.mons.has(m.id)) return true;
    }
  }
  stepMonster(m, dt) {
    m.px = m.x; m.pz = m.z; m.prot = m.rot; m.t += dt; m.cd -= dt; if (this.ram(m)) return;
    let T = this.ships.get(m.tgt);
    if (!T || T.dead || dist(T, m) > 330) { T = null; m.tgt = 0; let b = m.type === MON.shark ? 90 : 230; for (const s of this.ships.values()) if (!s.dead && s.pid && !(s.safe > 0)) { const d = dist(s, m); if (d < b) { b = d; T = s; m.tgt = s.id; } } }
    if (m.life && !m.boss && (m.life -= dt) <= 0 && !T) { this.mons.delete(m.id); this.emit({ k: 'm-', id: m.id }); return; }
    let want = m.rot, sp = 3, tr = 1;
    if (m.type === MON.whale) { sp = m.st === 2 ? 8 : 3; tr = 0.4; if (m.st === 2 && m.t > 14) m.st = 0; if (m.cd < 0) { m.cd = 5 + rnd() * 6; m.wa = m.rot + (rnd() - 0.5) * 1.6; } want = m.wa ?? m.rot; }
    else if (m.flee > this.t) { m.st = 0; want = m.fa; sp = [7, 15, 17][m.type]; tr = 2.6; }
    else if (!T) { m.st = 0; if (m.cd < 0) { m.cd = 5; m.wa = Math.atan2(m.hx - m.x, m.hz - m.z) + (rnd() - 0.5) * 2; } want = m.wa ?? m.rot; sp = 4; }
    else if (m.type === MON.kraken) {
      const d = dist(T, m); want = Math.atan2(T.x - m.x, T.z - m.z); m.st = d < 75 ? 1 : 0; sp = m.st ? (d > 24 ? 4.5 : 0) : 10; tr = 2;
      if (m.st && m.cd < 0) {
        m.cd = (m.hp < m.max * 0.45 ? 1.5 : 2.5) + rnd() * 0.7;
        const c = [...this.ships.values()].filter((s) => !s.dead && dist(s, m) < 62 && (s.pid || s.owner || s.fac !== m.fac)); const v = c.length ? pick(c) : T;
        const L = 1.35, x = v.x + v.vx * L * 0.8, z = v.z + v.vz * L * 0.8; this.slams.push({ x, z, t: L, r: 8.5, d: 34, m: m.id }); this.emit({ k: 'slam', x, z, t: L, id: m.id });
      }
    } else { // serpent and shark: circle, then charge
      const d = dist(T, m), big = m.type === MON.serpent; tr = big ? 1.5 : 2.2;
      if (m.st !== 2) { m.st = 1; const R = big ? 52 : 26, a = Math.atan2(m.x - T.x, m.z - T.z) + 0.55; want = Math.atan2(T.x + Math.sin(a) * R - m.x, T.z + Math.cos(a) * R - m.z); sp = big ? 13 : 12; if (m.cd < 0 && d < R * 1.7) { m.st = 2; m.t = 0; m.hit = 0; this.emit({ k: 'charge', id: m.id, x: m.x, z: m.z }); } }
      else { sp = big ? 19 : 17; if (m.t < (big ? 2.6 : 2) && d > (big ? 7 : 5)) want = Math.atan2(T.x + T.vx * 0.5 - m.x, T.z + T.vz * 0.5 - m.z); else tr = 0.3; if (m.t > (big ? 4.2 : 3)) { m.st = 1; m.cd = 4 + rnd() * 3; } if (!m.hit) for (const s of this.ships.values()) if (!s.dead && dist(s, m) < (big ? 8 : 5) + CLASSES[s.cls].len * 0.22) { m.hit = 1; this.damage(s, big ? 46 : 18, null); s.w += (rnd() - 0.5) * 1.2; this.emit({ k: 'bite', x: m.x, z: m.z, s: s.id }); break; } }
    }
    // stay in the water
    const q = this.world.shore(m.x + Math.sin(want) * 20, m.z + Math.cos(want) * 20); if (q.d < 14 && q.o) { const a = Math.atan2(m.x - q.o.x, m.z - q.o.z); want = lerp(want, want + wrap(a - want), 0.8); tr = 3; }
    const q2 = this.world.shore(m.x, m.z); if (q2.d < 8 && q2.o) { const a = Math.atan2(m.x - q2.o.x, m.z - q2.o.z); m.x += Math.sin(a) * dt * 20; m.z += Math.cos(a) * dt * 20; }
    m.rot = wrap(m.rot + clamp(wrap(want - m.rot), -tr * dt, tr * dt)); m.x += Math.sin(m.rot) * sp * dt; m.z += Math.cos(m.rot) * sp * dt;
    if (m.type === MON.serpent) { const l = m.trail[0]; if (!l || Math.hypot(l.x - m.x, l.z - m.z) > 2) { m.trail.unshift({ x: m.x, z: m.z }); if (m.trail.length > 26) m.trail.pop(); } }
  }

  // ---------------------------------------------------------------- living world
  populate() {
    const P = [...this.players.values()].filter((p) => p.ship && !p.aboard); if (!P.length) return;
    const far = (o, R) => P.every((p) => Math.hypot(p.ship.x - o.x, p.ship.z - o.z) > R);
    for (const s of [...this.ships.values()]) {
      if (s.pid || s.owner || (s.evt && !s.dead)) continue;
      if (s.dead) { if (this.t - s.dead > 7) this.dropShip(s); continue; }
      if (s.cls === TOWER) { if (far(s, 1050) && this.war?.tid !== s.cap) this.dropShip(s); continue; }
      if (s.war !== undefined || s.raid || s.boss) continue;
      if (far(s, s.quest ? 1e9 : 1180)) this.dropShip(s);
    }
    for (const m of [...this.mons.values()]) if (!m.boss && !m.evt && far(m, 700)) { this.mons.delete(m.id); this.emit({ k: 'm-', id: m.id }); }
    for (const i of [...this.items.values()]) if (this.t > i.exp || (i.t === 'fish' && far(i, 700))) this.dropItem(i);
    for (const p of P) {
      const s = p.ship, within = [...this.ships.values()].filter((o) => o.ai && !o.owner && o.cls !== TOWER && !o.dead && dist(o, s) < 1000).length;
      const spot = (a, b, m = 24) => { for (let n = 0; n < 14; n++) { const q = rnd() * TAU, d = a + rnd() * (b - a), x = s.x + Math.sin(q) * d, z = s.z + Math.cos(q) * d; if (this.world.shore(x, z).d > m && far({ x, z }, a * 0.92) && Math.hypot(x, z) < OPEN && Math.hypot(x, z) > 470) return { x, z }; } return null; };
      const calm = this.g.step < 2, first = !p.met && within < 6; // a new arrival finds the sea already busy; after that ships come out of the haze
      if (within < (calm ? 4 : 10) && !this.war) {
        const q = first ? spot(330, 900) : spot(900, 1040); if (q) {
          const zi = this.world.zone(q.x, q.z), own = this.g.own[zi] ?? 4, tier = this.world.tier[zi] ?? 3, r = rnd();
          let f = own === 0 ? (r < 0.6 ? 1 : r < 0.8 ? 2 : 3) : r < 0.55 ? own : r < 0.75 ? 1 : r < 0.88 ? 3 : 2; if (f === 0) f = 1; if (f === 4 && this.g.end === 'break') f = 1; if (calm) f = 1;
          let cls = clamp(Math.floor(rnd() * (1.3 + tier * 0.6)), 0, 3); if (cls === 1 && f === 3 && rnd() < 0.6) cls = 5; if (cls === 3 && tier >= 4 && rnd() < 0.3) cls = 6; if (tier >= 3 && !calm && !first) { const u = rnd(); if (f === 3 && u < 0.14) cls = 7; if (f === 2 && u < 0.16) cls = 8; if (f === 4 && tier >= 4 && u < 0.12) cls = 9; } const lead = this.npc({ cls, fac: f, x: q.x, z: q.z, tier, style: ri(0, 2) }); this.newCourse(lead); if (!first && rnd() < 0.7) for (let n = 0; n < 6; n++) { const a = rnd() * TAU, d = 130 + rnd() * 220, x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d; if (this.world.shore(x, z).d > 25 && Math.hypot(x, z) > 440) { lead.ai.tx = x; lead.ai.tz = z; break; } }
          if (f === 1 && cls >= 1 && rnd() < 0.4) { const e = this.npc({ cls: Math.max(0, big(cls) - 1), fac: 2, x: q.x + 26, z: q.z + 10, tier }); e.ai.tx = lead.ai.tx; e.ai.tz = lead.ai.tz; }
        }
      }
      if (!first) p.met = 1;
      let fish = 0, junk = 0; for (const i of this.items.values()) if (dist(i, s) < 520) { if (i.t === 'fish') fish++; else junk++; }
      if (fish < 3) { const q = spot(120, 460, 14); if (q) this.item('fish', q.x, q.z, { life: 500, loot: { food: ri(12, 20) } }); }
      if (junk < 9) { const q = spot(110, 420, 10); if (q) { const r = rnd(); this.item(r < 0.45 ? 'crate' : r < 0.85 ? 'barrel' : r < 0.94 ? 'man' : 'bottle', q.x, q.z, { life: 420, loot: r < 0.45 ? { wood: ri(4, 9), shot: ri(3, 8) } : r < 0.85 ? { food: ri(4, 8), water: ri(4, 8) } : r < 0.94 ? { crew: 1 } : { map: 1 } }); } }
      if (rnd() < 0.05 && ![...this.mons.values()].some((m) => dist(m, s) < 700)) {
        const q = spot(190, 340, 40), deep = biomeAt(s.x, s.z, this.g.seed); if (q) { const r = rnd(); this.monster(r < 0.45 ? 3 : this.g.step < 4 ? 3 : r < 0.8 ? 2 : r < 0.93 ? 1 : deep === 4 || r > 0.97 ? 0 : 2, q.x, q.z, { life: 260 }); }
      }
      // forts wake up when someone comes near
      CAPITALS.forEach((c, i) => { if (Math.hypot(c.x - s.x, c.z - s.z) < 980 && !(this.war?.tid === i)) this.wakeFort(i); });
    }
  }
  wakeFort(i) {
    for (const s of this.ships.values()) if (s.cap === i) return;
    const own = this.g.own[i], n = own === 0 ? this.g.fort[i] : Math.min(4, 1 + Math.ceil(this.world.tier[i] / 2)); if (!n) return;
    const o = this.world.ports[i];
    for (let k = 0; k < n; k++) {
      const a = o.a + [0.5, -0.5, 1.15, -1.15][k], x0 = Math.sin(a), z0 = Math.cos(a), e = this.world.edge(o, o.x + x0, o.z + z0) - 5;
      const s = this.npc({ cls: TOWER, fac: own, x: o.x + x0 * e, z: o.z + z0 * e, rot: a, hpk: 1 + this.world.tier[i] * 0.2, mode: 'still' }); s.cap = i; if (this.war?.tid === i && own) { s.war = i; this.meta(s); }
    }
  }

  // ---------------------------------------------------------------- war for the borders
  canAttack(i) { return i >= 0 && this.g.step >= 5 && this.g.own[i] !== 0 && this.world.neighbours[i].some((j) => this.g.own[j] === 0); }
  startWar(p, i) {
    if (this.war || !this.canAttack(i)) return; const own = this.g.own[i];
    this.wakeFort(i); this.war = { tid: i, fac: own, stage: 0, t: 7, n: 3 + (CAPITALS[i].boss && !this.g.shards[CAPITALS[i].boss] ? 1 : 0), away: 0 };
    for (const s of this.ships.values()) if (s.cap === i) { s.war = i; this.meta(s); }
    if (p && own < 4) this.rep(p.pid, own, -18);
    this.emit({ k: 'war', on: 1, tid: i }); this.toast(null, 'war', { c: i }, 'war'); this.story();
  }
  foes() { const n = []; for (const s of this.ships.values()) if (s.war === this.war?.tid && !s.dead && !s.white) n.push(s); for (const m of this.mons.values()) if (m.war === this.war?.tid) n.push(m); return n; }
  spawnWave() {
    const W = this.war, i = W.tid, c = CAPITALS[i], tier = clamp(this.world.tier[i], 1, 5), P = this.near(c.x, c.z, 700), np = Math.max(1, P.length); W.stage++; W.t = 0; W.live = 1;
    const L = P[0]?.ship || c, base = Math.atan2(L.x - c.x, L.z - c.z), boss = c.boss && !this.g.shards[c.boss] && W.stage === 4;
    const at = (k, d = 520) => { for (let n = 0; n < 24; n++) { const a = base + Math.PI * 0.5 * (k % 2 ? 1 : -1) + (rnd() - 0.5) * 1.6, x = c.x + Math.sin(a) * (d + n * 3), z = c.z + Math.cos(a) * (d + n * 3); if (this.world.shore(x, z).d > 24) return { x, z }; } return { x: c.x + Math.sin(base) * d, z: c.z + Math.cos(base) * d }; };
    if (boss) {
      const hk = 1 + 0.45 * (np - 1), q = at(0, 300);
      if (c.boss === 'mist') this.npc({ cls: 2, fac: 4, name: 'The Widow', x: q.x, z: q.z, hpk: 1.9 * hk, war: i, boss: 'mist', skill: 0.95, tier: 5 });
      if (c.boss === 'fire') this.npc({ cls: 3, fac: 3, name: 'The Ember', x: q.x, z: q.z, hpk: 1.45 * hk, war: i, boss: 'fire', skill: 0.95, tier: 5, style: 2 });
      if (c.boss === 'ice') this.monster(MON.serpent, q.x, q.z, { hpk: hk, boss: 'ice', war: i });
      if (c.boss === 'deep') this.monster(MON.kraken, q.x, q.z, { hpk: hk, boss: 'deep', war: i });
    } else {
      const list = WAVES_BY_TIER[tier][W.stage - 1].slice(); for (let k = 1; k < np; k++) list.push(Math.max(0, list[0] - 1));
      list.forEach((cls, k) => { const q = at(k); this.npc({ cls, fac: W.fac, x: q.x, z: q.z, tier, war: i, style: k % 3, skill: 0.4 + tier * 0.1, rush: 1 }); });
    }
    this.emit({ k: 'war', on: 2, tid: i, stage: W.stage, boss: boss ? c.boss : '' }); this.story();
  }
  warCheck() { this.wc = true; }
  stepWar(dt) {
    const W = this.war;
    if (W) {
      const c = CAPITALS[W.tid], P = this.near(c.x, c.z, 620); W.away = P.length ? 0 : W.away + dt;
      if (W.away > 40) { this.toast(null, 'warlost', { c: W.tid }, 'bad'); return this.endWar(); }
      if (W.live) {
        if (this.wc || rnd() < 0.02) {
          this.wc = false; const f = this.foes(), last = W.stage >= W.n, n = last ? f.length : f.filter((s) => s.cls !== TOWER).length;
          if (W.left !== n) { W.left = n; this.story(); }
          if (!n) { if (last) return this.winWar(); W.live = 0; W.t = 40; this.toast(null, 'lull', {}, 'good'); this.emit({ k: 'war', on: 3, tid: W.tid }); this.story(); }
        }
      } else { W.t -= dt; if (W.t <= 0) this.spawnWave(); }
      return;
    }
    // counter-attacks on what we own
    const R = this.raid;
    if (!R) {
      this.raidT -= dt; if (this.raidT > 0) return; this.raidT = 420 + rnd() * 300;
      const L = CAPITALS.map((_, i) => i).filter((i) => i && this.g.own[i] === 0 && this.world.neighbours[i].some((j) => this.g.own[j] !== 0)); if (!L.length) return;
      const tid = pick(L), n = this.world.neighbours[tid].filter((j) => this.g.own[j] !== 0); this.raid = { tid, fac: this.g.own[pick(n)], t: 260, on: 0 };
      this.toast(null, 'raid', { c: tid, f: this.raid.fac }, 'war'); this.emit({ k: 'war', on: 1, tid }); this.story(); return;
    }
    R.t -= dt; const c = CAPITALS[R.tid];
    if (!R.on && this.near(c.x, c.z, 560).length) {
      R.on = 1; const tier = clamp(this.world.tier[R.tid], 1, 5), list = WAVES_BY_TIER[tier][1].concat(this.players.size > 1 ? [0] : []); this.wakeFort(R.tid); const a0 = rnd() * TAU;
      list.forEach((cls, k) => { for (let n = 0; n < 20; n++) { const a = a0 + k * 0.2 + n * 0.3, x = c.x + Math.sin(a) * 620, z = c.z + Math.cos(a) * 620; if (this.world.shore(x, z).d > 20) { const s = this.npc({ cls, fac: R.fac, x, z, tier, raid: 1, rush: 1 }); this.newCourse(s); break; } } });
    }
    if (R.on && ![...this.ships.values()].some((s) => s.raid && !s.dead && !s.white)) { for (const p of this.players.values()) if (p.ship?.inv) { this.give(p.ship, { gold: 160 }); if (dist(p.ship, c) < 800) this.fame(p.pid, 60); } this.toast(null, 'raidwon', { c: R.tid }, 'good'); this.raid = null; this.story(); this.emit({ k: 'war', on: 0, tid: R.tid }); return; }
    if (R.t <= 0) {
      const hold = rnd() < this.g.fort[R.tid] * 0.3; this.toast(null, hold ? 'raidheld' : 'raidlost', { c: R.tid, f: R.fac }, hold ? 'good' : 'bad');
      if (!hold) { this.g.own[R.tid] = R.fac; this.g.fort[R.tid] = 0; this.clearFort(R.tid); }
      for (const s of this.ships.values()) if (s.raid) { s.raid = 0; s.ai.m = 'patrol'; this.meta(s); } this.emit({ k: 'war', on: 0, tid: R.tid }); this.raid = null; this.story();
    }
  }
  clearFort(i) { for (const s of [...this.ships.values()]) if (s.cap === i && !s.dead) this.dropShip(s); }
  winWar() {
    const i = this.war.tid, tier = this.world.tier[i]; this.g.own[i] = 0; this.g.fort[i] = 1;
    for (const p of this.players.values()) if (p.ship) this.fame(p.pid, dist(p.ship, CAPITALS[i]) < 900 ? 110 + 30 * tier : 30);
    for (const p of this.players.values()) if (p.ship && !p.aboard) { const near = dist(p.ship, CAPITALS[i]) < 900; this.give(p.ship, { gold: near ? 160 + 110 * tier : 60 }); if (near) p.r.port = i; }
    this.toast(null, 'warwon', { c: i }, 'good'); this.endWar(); this.wakeFort(i);
    this.emit({ k: 'war', on: 4, tid: i }); this.g.first = this.g.first || (this.emit({ k: 'dlg', to: null, id: 'border' }), 1);
  }
  endWar() { const i = this.war.tid; this.war = null; this.clearFort(i); for (const s of this.ships.values()) if (s.war === i && s.cls !== TOWER) { if (s.boss) { s.dead = this.t; continue; } s.war = undefined; s.ai.m = 'patrol'; s.ai.foe = 0; this.newCourse(s); this.meta(s); } for (const m of [...this.mons.values()]) if (m.war === i) { this.mons.delete(m.id); this.emit({ k: 'm-', id: m.id }); } this.emit({ k: 'war', on: 0, tid: i }); this.story(); }

  // ---------------------------------------------------------------- story
  story() { this.emit({ k: 'story', s: this.storyState() }); }
  storyState() {
    const W = this.war, R = this.raid;
    return { step: this.g.step, cnt: this.g.cnt, shards: this.g.shards, own: this.g.own, fort: this.g.fort, found: this.g.found, end: this.g.end || '', war: W && { tid: W.tid, stage: W.stage, n: W.n, live: W.live ? 1 : 0, until: W.live ? 0 : this.t + W.t, left: W.left ?? 0 }, raid: R && { tid: R.tid, fac: R.fac, until: this.t + R.t } };
  }
  advance(step) {
    if (this.g.step >= step) return; this.g.step = step; this.g.cnt = 0; this.emit({ k: 'dlg', to: null, id: 's' + step }); this.story();
    if (step === 1) for (const p of this.players.values()) if (p.ship) this.give(p.ship, { wood: 6 });
  }
  bossDown(b, at) {
    if (b === 'final') { this.advance(7); return; }
    if (this.g.shards[b]) return; this.g.shards[b] = 1; this.emit({ k: 'dlg', to: null, id: 'shard_' + b }); this.emit({ k: 'shard', x: at.x, z: at.z });
    if (Object.keys(this.g.shards).length >= 4) setTimeout(() => this.advance(6), 0); this.story();
  }
  stepStory() {
    if (this.g.step === 6) {
      const P = this.near(0, 0, 250); let boss = null; for (const s of this.ships.values()) if (s.boss === 'final') boss = s;
      if (P.length && !boss) { const hk = 1.7 * (1 + 0.45 * (P.length - 1)), a = rnd() * TAU; const s = this.npc({ cls: 3, fac: 4, name: 'The Drowned Admiral', x: Math.sin(a) * 150, z: Math.cos(a) * 150, hpk: hk, boss: 'final', skill: 1.05, tier: 5, style: 2 }); s.adds = 0; this.emit({ k: 'dlg', to: null, id: 'final' }); this.emit({ k: 'war', on: 2, tid: -1, boss: 'final' }); }
      if (boss && !boss.dead) {
        const k = boss.hull / boss.max, want = k < 0.33 ? 2 : k < 0.66 ? 1 : 0;
        if (boss.adds < want) { boss.adds = want; for (let i = 0; i < 2; i++) { const a = rnd() * TAU; const g = this.npc({ cls: want - 1, fac: 4, x: boss.x + Math.sin(a) * 60, z: boss.z + Math.cos(a) * 60, tier: 4 }); g.boss = ''; } if (want === 2) this.monster(MON.kraken, boss.x + 50, boss.z, { hpk: 0.45, life: 200 }); this.emit({ k: 'dlg', to: null, id: 'final' + want }); }
        if (!this.near(0, 0, 520).length) this.dropShip(boss);
      }
    }
  }

  // ---------------------------------------------------------------- what E does right now
  portAt(s) { const q = this.world.shore(s.x, s.z); if (q.o && q.o.cap !== undefined && q.d < 60) return q.o.cap; return -1; }
  portOpen(p, i) { const f = this.g.own[i]; return f === 0 || (f !== FAC.GHOST && p.r.rep[f] >= -25 && !(this.war?.tid === i)); }
  prompt(p) {
    if (p.foot) return Realm.prompt(this, p);
    const s = p.ship; if (!s || s.dead) return null; const sp = Math.hypot(s.vx, s.vz);
    if (p.mv) return p.mv.ph ? null : { k: 'stop' };
    if (p.aboard) return { k: 'leave' };
    if (s.held) return null;
    for (const o of this.ships.values()) if (!o.pid && !o.dead && o.ai && !o.owner && o.cls !== TOWER) { const d = dist(o, s) - CLASSES[o.cls].len * 0.4; if (d < 24 && (o.white || (o.hull < o.max * 0.45 && !o.boss && !o.evt && o.crew < s.crew * 1.3 && this.hostile(o, s)))) return { k: 'board', id: o.id, n: o.name, w: o.white ? 1 : 0, slow: sp > 9 }; }
    const cap = this.portAt(s);
    if (cap >= 0) {
      if (this.portOpen(p, cap)) return { k: 'port', id: cap };
      if (!this.war && this.canAttack(cap)) return { k: 'attack', id: cap };
      return { k: 'closed', id: cap, why: this.war ? 'war' : this.g.step < 5 ? 'story' : 'far' };
    }
    const q = this.world.shore(s.x, s.z);
    if (q.o && !q.o.rock && q.d < 24) {
      if (q.o.lm && !p.r.lm.includes(q.o.id)) return { k: 'search', id: q.o.id, lm: q.o.lm, slow: sp > 8 };
      if (p.r.maps.includes(q.o.id) || p.r.quests.some((x) => x.t === 'dig' && x.isl === q.o.id)) return { k: 'dig', id: q.o.id, slow: sp > 8 };
      if (!(this.g.dep[q.o.id] > this.t)) return { k: 'gather', id: q.o.id, b: q.o.biome, slow: sp > 8 };
    }
    for (const i of this.items.values()) if (i.t === 'fish' && dist(i, s) < 19) return { k: 'fish', id: i.id, slow: sp > 9 };
    for (const o of this.ships.values()) if (o !== s && !o.dead && dist(o, s) < (o.pid ? 95 : 50)) {
      if (o.pid) return { k: 'crew', id: o.id, n: o.name, pid: o.pid, sent: this.asks.some((a) => a.from === p.pid && a.to === o.pid) ? 1 : 0, duel: this.duelOf(p.pid) ? 1 : 0 };
      if (o.ai && !o.owner && o.cls !== TOWER && o.war === undefined && !o.raid && !o.boss && !o.evt && !this.hostile(o, s)) return { k: 'hail', id: o.id, n: o.name, f: o.fac, c: o.cls, hire: this.hireCost(o, p), goods: o.goods | 0 };
    }
    // a border we could push
    if (!this.war) { const z = this.world.zone(s.x, s.z), c = CAPITALS[z]; if (c && this.canAttack(z) && Math.hypot(c.x - s.x, c.z - s.z) < 190) return { k: 'attack', id: z }; }
    return null;
  }
  hireCost(o, p) { return Math.round(HIRE[o.cls] * (1 - clamp(p.r.rep[o.fac], -50, 60) / 200)); }
  act(p) {
    if (p.foot) return Realm.act(this, p);
    const s = p.ship, P = this.prompt(p); if (!P || p.act || P.slow) return;
    if (P.k === 'attack') return this.startWar(p, P.id);
    if (P.k === 'leave') return this.leaveCrew(p); if (P.k === 'stop') return this.cancelMove(p, 'parted');
    const T = { gather: 3.2, dig: 4.5, fish: 2.4, search: 4 }[P.k]; if (T) { p.act = { k: P.k, id: P.id, t: 0, T, x: s.x, z: s.z }; }
  }
  stepAct(p, dt) {
    if (p.foot) { if (p.act) Realm.stepAct(this, p, dt); return; } const a = p.act, s = p.ship; if (!a) return; if (!s || s.dead || Math.hypot(s.x - a.x, s.z - a.z) > 30) { p.act = null; return; }
    a.t += dt * (0.8 + 0.4 * clamp(s.crew / 10, 0, 1)); if (a.t < a.T) return; p.act = null; let loot = null; const o = this.world.islands[a.id];
    if (a.k === 'gather') { if (this.g.dep[a.id] > this.t) return; this.g.dep[a.id] = this.t + 540; const k = 0.7 + o.r / 45; loot = [{ wood: 14, food: 15, water: 16 }, { wood: 4, food: 9, water: 24 }, { wood: 5, food: 5, shot: 22 }, { wood: 20, food: 8, water: 11 }, { wood: 11, food: 11, water: 11 }][o.biome]; loot = Object.fromEntries(Object.entries(loot).map(([q, v]) => [q, Math.round(v * k)])); if (rnd() < 0.14) loot.crew = 1; if (this.g.step === 1) this.advance(2); }
    if (a.k === 'search') { if (p.r.lm.includes(a.id)) return; const t = this.world.tier[this.world.zone(o.x, o.z)] || 1; for (const q of this.players.values()) if (q.ship === s && !q.r.lm.includes(a.id)) { q.r.lm.push(a.id); this.fame(q.pid, 20 + 4 * t); } loot = { gold: 50 + 35 * t + ri(0, 40), ...{ lighthouse: { map: 1 }, wreck: { mod: pick(['heavy', 'cannon', 'mast']), wood: 14 }, temple: { gold: 140 + 60 * t }, arch: { food: 14, water: 14 }, fort: { mod: pick(['heavy', 'armor', 'mortar', 'chaser']), shot: 24 } }[o.lm] }; this.emit({ k: 'mark', to: p.pid, id: a.id }); }
    if (a.k === 'dig') { this.fame(p.pid, 35); p.r.maps = p.r.maps.filter((x) => x !== a.id); const t = this.world.tier[this.world.zone(o.x, o.z)] || 1; loot = { gold: 130 + 70 * t + ri(0, 60), mod: pick(['heavy', 'armor', 'mortar', 'workshop', 'mast', 'ram']) }; for (const q of p.r.quests) if (q.t === 'dig' && q.isl === a.id) this.questDone(p, q); }
    if (a.k === 'fish') { const i = this.items.get(a.id); if (!i) return; loot = i.loot; this.dropItem(i); }
    const got = this.give(s, loot); this.emit({ k: 'loot', to: p.pid, x: s.x, z: s.z, got });
  }

  // ---------------------------------------------------------------- commands from the menus
  calm(p) { const s = p.ship; if (this.t - (s.hurt || -99) < 6) return false; for (const o of this.ships.values()) if (o.ai && !o.dead && !o.white && dist(o, s) < 200 && this.hostile(o, s) && !(this.war && !this.war.live && o.cls === TOWER)) return false; return Math.hypot(s.vx, s.vz) < 5; }
  cmd(pid, m) {
    const p = this.players.get(pid), s = p?.ship; if (!s || !Array.isArray(m)) return; const [c, a, b, d] = m;
    if (c === 'chat') { const t = String(a || '').slice(0, 140).trim(); if (t) this.emit({ k: 'chat', n: p.r.name, c: p.r.color, t }); return; }
    if (c === 'ping') { if (isFinite(a) && isFinite(b)) this.emit({ k: 'ping', n: p.r.name, c: p.r.color, x: +a, z: +b }); return; }
    if (s.dead) return; const has = (T, k) => typeof k === 'string' && Object.hasOwn(T, k); // names come from strangers: only what is really on the list
    if (c === 'ammo') { p.ammo = clamp(a | 0, 0, 2); return; }
    if (Realm.cmd(this, p, m)) return;
    if (c === 'act') return this.act(p);
    if (c === 'seat' && !p.foot) return this.seat(p, a === 'helm' ? 'helm' : 'gunner');
    if (c === 'crew') return this.ask(p, this.players.get(a), 'join');
    if (c === 'bring') return this.ask(p, this.players.get(a), 'bring');
    if (c === 'duel') return this.ask(p, this.players.get(a), 'duel');
    if (c === 'yes' || c === 'no') return this.answer(p, a, c === 'yes');
    if (c === 'leave') { if (p.aboard) this.leaveCrew(p); return; }
    if (c === 'perk') { if (has(PERKS, a) && this.points(p) > 0 && (p.r.perks[a] || 0) < PERKS[a]) { p.r.perks[a] = (p.r.perks[a] || 0) + 1; this.reup(p); this.emit({ k: 'clank', to: pid }); } return; }
    if (c === 'flag') { if (this.t - (p.sewn ?? -9) < 2) return; p.sewn = this.t; p.r.draw = drawFrom(a); const q = p.own || (p.aboard ? null : s); if (q) { q.draw = p.r.draw; this.meta(q); } return; }
    if (c === 'skin') { const n = a | 0; if (n >= 0 && n < SKIN_LVL.length && levelOf(p.r.fame) >= SKIN_LVL[n]) { p.r.skin = n; const q = p.own || (p.aboard ? null : s); if (q) { q.skin = n; this.meta(q); } } return; }
    if (c === 'fit' && !p.foot) return this.cmdFit(p, a | 0, b);
    if (c === 'end') { if (this.g.step === 7) { this.g.end = a === 'keep' ? 'keep' : 'break'; this.advance(8); this.emit({ k: 'dlg', to: null, id: 'end_' + this.g.end }); if (this.g.end === 'break') for (const o of this.ships.values()) if (o.fac === 4) o.dead ||= this.t; this.g.own.forEach((f, i) => { if (f === 4 && this.g.end === 'break') this.g.own[i] = 0; }); this.story(); } return; }
    if (p.aboard || p.mv || s.held || p.foot) return; // only the captain trades
    if (c === 'board') return this.board(p, this.ships.get(a), b);
    if (c === 'hail') return this.hail(p, this.ships.get(a), b);
    if (c === 'dismiss') { const o = this.ships.get(a); if (o && o.owner === pid && !o.mate) { o.owner = ''; o.fac = 1; o.ai.m = 'patrol'; this.meta(o); } return; }
    // everything below happens in port
    const cap = this.portAt(s), I = s.inv; if (cap < 0 || !this.portOpen(p, cap)) return; p.r.port = cap;
    const pay = (g, w = 0) => { if (I.gold < g) { this.toast(pid, 'poor', {}, 'bad'); return false; } if (I.wood < w) { this.toast(pid, 'nowood', {}, 'bad'); return false; } I.gold -= g; I.wood -= w; this.emit({ k: 'coin', to: pid }); return true; };
    if (c === 'war') return this.startWar(p, cap);
    if (c === 'dock') { if (this.g.step === 2 && cap === 0) this.advance(3); else if (this.g.step === 4 && cap === 0) this.advance(5); this.offers(p, cap); return; }
    if (c === 'buy' && has(PRICES, a)) { const n = clamp(Math.min(b | 0, Math.floor(s.st.cap - I[a])), 0, 500), k = PRICES[a]; const m2 = Math.min(n, Math.floor(I.gold / k)); if (m2 > 0 && pay(m2 * k)) I[a] += m2; return; }
    if (c === 'goods') { const pr = goodsPrice(cap, this.t); if (a === 'buy') { const n = Math.min(b | 0, Math.floor(I.gold / pr), Math.floor(s.st.cap - I.goods)); if (n > 0 && pay(n * pr)) I.goods += n; } else { const n = Math.min(b | 0, I.goods); if (n > 0) { I.goods -= n; I.gold += Math.round(n * pr * 0.94); this.emit({ k: 'coin', to: pid }); } } return; }
    if (c === 'recruit') { const n = Math.min(clamp(a | 0, 1, 40), s.st.crew - s.crew, Math.floor(I.gold / 12)); if (n > 0 && pay(n * 12)) s.crew += n; return; }
    if (c === 'mend') { const br = s.broken.filter(Boolean).length, cost = Math.ceil((s.max - s.hull) * 0.25 + (1 - s.rig) * 30 + br * 10); if (cost && pay(Math.min(cost, Math.max(I.gold, 0)))) { s.hull = s.max; s.rig = 1; s.broken = []; this.refit(s); } return; }
    if (c === 'mod' && has(MODULES, a)) { if (levelOf(p.r.fame) < (MODULES[a].lvl || 1)) return; if (pay(MODULES[a].gold, MODULES[a].wood)) s.spare[a] = (s.spare[a] || 0) + 1; return; }
    if (c === 'sell' && has(MODULES, a) && s.spare[a] > 0) { s.spare[a]--; I.gold += Math.round(MODULES[a].gold * 0.5); this.emit({ k: 'coin', to: pid }); return; }
    if (c === 'tune' && has(TUNES, a)) { const l = p.r.tune[a] || 0; if (l >= TUNE_MAX) return; const [g, w] = tuneCost(a, l); if (pay(g, w)) { p.r.tune[a] = l + 1; this.reup(p); this.emit({ k: 'clank', to: pid }); } return; }
    if (c === 'ship') { const n = a | 0; if (!YARD.includes(n) || n === s.cls || levelOf(p.r.fame) < (CLASSES[n].lvl || 1)) return; const cost = Math.max(0, CLASSES[n].price - Math.round(CLASSES[s.cls].price * 0.6)); if (!pay(cost)) return; s.fit.forEach((m2) => { if (m2) s.spare[m2] = (s.spare[m2] || 0) + 1; }); if (n === 7 && !s.spare.dragon) s.spare.dragon = 1; s.cls = n; s.fit = new Array(slotCount(n)).fill(0); s.broken = []; s.rig = 1; this.autoFit(s); this.refit(s); s.max = Math.round(CLASSES[n].hp * s.st.hp); s.hull = s.max; this.meta(s); return; }
    if (c === 'fort') { if (this.g.own[cap] === 0 && cap && this.g.fort[cap] < 3 && pay(220 * (1 + this.g.fort[cap]), 20)) { this.g.fort[cap]++; this.clearFort(cap); this.wakeFort(cap); this.story(); } return; }
    if (c === 'quest') { const q = p.offers?.[a | 0]; if (q && !q.taken && p.r.quests.length < 3) { q.taken = 1; this.takeQuest(p, q); } return; }
    void d;
  }
  autoFit(s) { const n = slotCount(s.cls); for (const m of ['cannon', 'heavy', 'mast', 'hold', 'quarters', 'mortar', 'workshop', 'chaser', 'ram', 'armor', 'dragon', 'rockets', 'engine']) for (let i = 0; i < n && s.spare[m] > 0; i++) { if (s.fit[i] || !fits(s.cls, i, m)) continue; if (m === 'cannon' || m === 'heavy' || m === 'armor') { const o = i % 3 === 0 ? i + 2 : i - 2; if (i % 3 === 2) continue; s.fit[i] = m; s.spare[m]--; if (s.spare[m] > 0 && !s.fit[o]) { s.fit[o] = m; s.spare[m]--; } } else { s.fit[i] = m; s.spare[m]--; } } }
  cmdFit(p, i, mod) {
    const s = p.ship; if (i < 0 || i >= slotCount(s.cls)) return; if (this.portAt(s) < 0 && !this.calm(p)) { this.toast(p.pid, 'nofit', {}, 'bad'); return; }
    if (mod && (typeof mod !== 'string' || !Object.hasOwn(MODULES, mod) || !fits(s.cls, i, mod) || !(s.spare[mod] > 0))) return;
    if (s.fit[i] && !s.broken[i]) s.spare[s.fit[i]] = (s.spare[s.fit[i]] || 0) + 1; else if (s.fit[i] && s.broken[i]) { if (s.inv.wood < 3) { this.toast(p.pid, 'nowood', {}, 'bad'); return; } s.inv.wood -= 3; s.spare[s.fit[i]] = (s.spare[s.fit[i]] || 0) + 1; }
    s.fit[i] = mod || 0; s.broken[i] = 0; if (mod) s.spare[mod]--; this.refit(s); for (const q of s.aboard) this.emit({ k: 'clank', to: q });
  }
  board(p, o, how) {
    const s = p.ship; if (!o || o.dead || o.pid || dist(o, s) > 24 + CLASSES[o.cls].len * 0.6 + 4) return; const P = this.prompt(p); if (P?.k !== 'board' || P.id !== o.id || P.slow) return;
    if (!o.white) { const lose = Math.min(s.crew - 1, Math.round(o.crew * (0.2 + rnd() * 0.3))); s.crew -= lose; if (lose) this.toast(p.pid, 'fought', { n: lose }, 'bad'); }
    this.emit({ k: 'board', x: o.x, z: o.z }); let got = {};
    if (how === 'spare') { this.rep(p.pid, o.fac, 14); got = this.give(s, { gold: Math.round(o.gold * 0.4), food: 6 }); o.white = 0; o.hull = Math.max(o.hull, o.max * 0.4); o.angry.clear(); if (o.war !== undefined) this.sink(o, null, true); else { o.ai.m = 'patrol'; o.ai.foe = 0; } if (this.g.step === 3) this.advance(4); this.warCheck(); }
    else if (how === 'press') { got = this.give(s, { crew: clamp(Math.round(o.crew * 0.5), 1, 8), gold: Math.round(o.gold * 0.7), food: 10, water: 8 }); this.credit(p.pid, o, 0.8); this.sink(o, null, true); }
    else if (how === 'take') { if (s.crew < 4 || this.escorts(p.pid).length >= 3) { this.toast(p.pid, 'noprize', {}, 'bad'); return; } s.crew -= 2; this.credit(p.pid, o, 1); o.white = 0; o.war = undefined; o.raid = 0; o.fac = 0; o.owner = p.pid; o.color = p.r.color; o.hull = Math.max(o.hull, o.max * 0.45); o.angry.clear(); o.ai = { ...o.ai, m: 'follow', foe: 0, skill: 0.65 }; if (p.foe === o.id) p.foe = 0; this.meta(o); this.toast(p.pid, 'prize', { n: o.name }, 'good'); this.warCheck(); return; }
    else { got = this.give(s, { gold: Math.round(o.gold * 1.4), goods: o.goods, food: o.food, shot: ri(8, 20), wood: ri(6, 14), ...(rnd() < 0.3 ? { mod: pick(['cannon', 'heavy', 'armor', 'chaser', 'mast']) } : {}), ...(rnd() < 0.25 ? { map: 1 } : {}) }); this.credit(p.pid, o, 1.2); this.sink(o, null, true); }
    if (p.foe === o.id) p.foe = 0; this.emit({ k: 'loot', to: p.pid, x: s.x, z: s.z, got });
  }
  escorts(pid) { return [...this.ships.values()].filter((o) => o.owner === pid && !o.mate && !o.dead); }
  hail(p, o, how) {
    const s = p.ship; if (!o || o.dead || o.pid || o.owner || dist(o, s) > 70 || this.hostile(o, s)) return; const I = s.inv;
    if (how === 'hire') { const c = this.hireCost(o, p); if (this.escorts(p.pid).length >= 3) return this.toast(p.pid, 'noprize', {}, 'bad'); if (I.gold < c) return this.toast(p.pid, 'poor', {}, 'bad'); I.gold -= c; o.owner = p.pid; o.fac = 0; o.color = p.r.color; o.ai.m = 'follow'; o.ai.foe = 0; o.ai.skill = 0.65; this.meta(o); this.toast(p.pid, 'hired', { n: o.name }, 'good'); }
    if (how === 'gift') { if (I.gold < 40) return this.toast(p.pid, 'poor', {}, 'bad'); I.gold -= 40; this.rep(p.pid, o.fac, 9); this.toast(p.pid, 'thanks', { n: o.name }, 'good'); if (rnd() < 0.35) this.give(s, { map: 1 }); }
    if (how === 'trade') { const n = Math.min(10, o.food, Math.floor(I.gold / 3), Math.floor(s.st.cap - I.food)); if (n > 0) { I.gold -= n * 3; I.food += n; o.food -= n; I.water = Math.min(s.st.cap, I.water + 8); this.emit({ k: 'coin', to: p.pid }); this.rep(p.pid, o.fac, 1); } else this.toast(p.pid, 'empty', {}); }
    if (how === 'news') { if (o.told) return this.toast(p.pid, 'empty', {}); o.told = 1; const L = this.world.islands.filter((q) => !q.rock && !this.g.found.includes(q.id)).sort((a, b) => dist(a, s) - dist(b, s)); if (L[0]) { this.find(L[0], p); } }
    if (how === 'threat') { const mine = s.max * 0.6 + s.crew * 6 + this.escorts(p.pid).length * 120, his = o.max * 0.6 + o.crew * 6; this.rep(p.pid, o.fac, -8); if (rnd() < clamp(mine / (his + 1) - 0.55, 0.05, 0.9)) { const got = this.give(s, { gold: o.gold, goods: Math.round(o.goods * 0.6) }); o.gold = 0; o.goods = 0; o.angry.add(p.pid); o.ai.m = 'flee'; o.ai.foe = s.id; this.emit({ k: 'loot', to: p.pid, x: s.x, z: s.z, got }); } else { o.angry.add(p.pid); o.ai.foe = s.id; o.ai.m = 'fight'; this.toast(p.pid, 'refused', { n: o.name }, 'bad'); } }
  }

  // ---------------------------------------------------------------- contracts
  offers(p, cap) {
    if (p.offerCap === cap && p.offerT > this.t - 300) return; p.offerCap = cap; p.offerT = this.t; const c = CAPITALS[cap], R = mulberry(((this.t / 300) | 0) * 31 + cap), t = Math.max(1, this.world.tier[cap]);
    const isl = this.world.islands.filter((o) => !o.rock && o.cap === undefined).sort((a, b) => dist(a, c) - dist(b, c)).slice(1, 10), ports = CAPITALS.map((_, i) => i).filter((i) => i !== cap && this.g.own[i] !== 4 && Math.hypot(CAPITALS[i].x - c.x, CAPITALS[i].z - c.z) < 1700);
    const L = [{ t: 'bounty', cls: clamp(Math.floor(R() * (1 + t * 0.6)), 0, 3), n: SHIP_NAMES[(R() * SHIP_NAMES.length) | 0] }, { t: 'haul', to: ports[(R() * ports.length) | 0] ?? 0, n: 10 + ((R() * 3) | 0) * 5 }, R() < 0.5 && this.g.step >= 4 ? { t: 'hunt', mt: R() < 0.7 ? 2 : 1 } : { t: 'dig', isl: isl[(R() * isl.length) | 0].id }];
    for (const q of L) q.g = q.t === 'bounty' ? 130 + q.cls * 190 + t * 20 : q.t === 'haul' ? Math.round(60 + Math.hypot(CAPITALS[q.to].x - c.x, CAPITALS[q.to].z - c.z) * 0.13) : q.t === 'hunt' ? (q.mt === 2 ? 170 : 520) : 90 + t * 25;
    p.offers = L;
  }
  takeQuest(p, o) {
    const q = { ...o }; delete q.taken; q.id = ri(1, 1e6); const s = p.ship;
    if (q.t === 'bounty') { for (let n = 0; n < 40; n++) { const a = rnd() * TAU, d = 330 + rnd() * 260, x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d; if (this.world.shore(x, z).d > 28 && Math.hypot(x, z) > 520 && Math.hypot(x, z) < OPEN) { q.x = x; q.z = z; break; } } if (q.x === undefined) return; }
    if (q.t === 'hunt') { const a = rnd() * TAU; const e = this.open(s, 320, 460, 40) || { x: s.x + Math.sin(a) * 300, z: s.z + Math.cos(a) * 300 }; q.x = e.x; q.z = e.z; }
    p.r.quests.push(q);
  }
  stepQuests(p) {
    const s = p.ship; if (!s || s.dead || p.aboard) return;
    for (const q of [...p.r.quests]) {
      if (q.t === 'bounty' && !this.ships.has(q.sid) && Math.hypot(q.x - s.x, q.z - s.z) < 420) { const o = this.npc({ cls: q.cls, fac: 3, name: q.n, x: q.x, z: q.z, hpk: 1.25, tier: q.cls + 2, skill: 0.7 }); o.quest = 1; o.angry.add(p.pid); q.sid = o.id; }
      if (q.t === 'bounty') { const o = this.ships.get(q.sid); if (o) { q.x = o.x; q.z = o.z; } }
      if (q.t === 'hunt' && Math.hypot(q.x - s.x, q.z - s.z) < 190 && ![...this.mons.values()].some((m) => m.type === q.mt && dist(m, s) < 500)) this.monster(q.mt, q.x, q.z, { life: 900 });
      if (q.t === 'haul' && this.portAt(s) === q.to) this.questDone(p, q);
    }
  }
  questDone(p, q) {
    if (!p.r.quests.includes(q)) return; p.r.quests = p.r.quests.filter((x) => x !== q); this.fame(p.pid, 25 + q.g * 0.05); if (p.ship) this.give(p.ship, { gold: q.g }); this.toast(p.pid, 'quest', { g: q.g }, 'good'); this.emit({ k: 'coin', to: p.pid });
    for (const o of this.near(p.ship.x, p.ship.z, 350)) if (o !== p && !o.aboard) { this.give(o.ship, { gold: Math.round(q.g / 2) }); this.toast(o.pid, 'quest', { g: Math.round(q.g / 2) }, 'good'); }
  }
  find(o, p) { if (this.g.found.includes(o.id)) return; this.g.found.push(o.id); this.emit({ k: 'found', id: o.id, n: p.r.name }); this.story(); this.fame(p.pid, 4); if (p.ship && o.cap === undefined) this.give(p.ship, { gold: 15 }, 1); }

  // ---------------------------------------------------------------- main step
  step(dt = STEP) {
    if (!this.players.size) return; this.g.t += dt; const env = {};
    for (const s of this.ships.values()) {
      s.px = s.x; s.pz = s.z; s.prot = s.rot; for (let i = 0; i < 4; i++) if (s.rl[i] > 0) s.rl[i] -= dt; if (s.ml > 0) s.ml -= dt; if (s.brt > 0) s.brt -= dt; if (s.burn > 0 && !s.dead) { s.burn -= dt; this.damage(s, 2.2 * dt, this.ships.get(s.lit) || null); } if (s.bump > 0) s.bump -= dt; s.slow = Math.min(1, s.slow + dt * 0.3);
      if (s.pid) this.stepPlayerShip(s, dt); else if (!s.dead && s.ai && !s.auto) this.stepAI(s, dt); if (s.auto && this.ships.has(s.id)) { this.stepMove(s, dt); if (s.auto || s.tie) continue; }
      if (s.dead) { s.vx *= 1 - dt; s.vz *= 1 - dt; s.x += s.vx * dt; s.z += s.vz * dt; continue; } if (s.cls === TOWER || !this.ships.has(s.id)) continue;
      const k = ((s.x / 60) | 0) + '_' + ((s.z / 60) | 0), e = env[k] || (env[k] = this.env(s.x, s.z));
      const hit = stepShip(s, s, s.st, e, this.world, dt);
      if (hit > 5 && s.bump <= 0) { s.bump = 1.2; this.emit({ k: 'crash', x: s.x, z: s.z, s: s.id }); if (!s.ai) this.damage(s, (hit - 4) * 1.8, null); }
      if (s.ai && s.hull < s.max && this.t - (s.hurt || 0) > 25 && !s.white) s.hull = Math.min(s.max, s.hull + dt * 2);
    }
    this.collide(); this.stepBalls(dt); for (const m of [...this.mons.values()]) this.stepMonster(m, dt);
    for (const q of this.slams) if ((q.t -= dt) <= 0) for (const s of this.ships.values()) if (!s.dead && s.cls !== TOWER && dist(s, q) < q.r + CLASSES[s.cls].len * 0.18 && !s.auto) { this.damage(s, q.d, null); s.slow = 0.35; s.w += (rnd() - 0.5) * 0.8; this.emit({ k: 'bite', x: q.x, z: q.z, s: s.id }); }
    this.slams = this.slams.filter((q) => q.t > 0);
    for (const p of this.players.values()) { if (p.foot) Realm.stepWalk(this, p, dt); this.stepAct(p, dt); } Realm.stepTowers(this, dt);
    for (const a of this.asks) if ((a.t -= dt) <= 0) this.toast(a.from, 'noanswer', { n: this.players.get(a.to)?.r.name || '' }, 'bad'); if (this.asks.some((a) => a.t <= 0)) this.asks = this.asks.filter((a) => a.t > 0);
    this.stepWar(dt); if (this.duels.length) this.stepDuels(dt);
    if ((this.slow += dt) > 0.5) {
      this.slow = 0; Realm.slow(this, 0.5); this.populate(); this.stepStory(); this.stepEvent(0.5);
      for (const p of this.players.values()) { this.stepQuests(p); const s = p.ship; if (!s || s.dead) continue; s.alarm = 0; for (const o of this.ships.values()) if (o.ai && !o.dead && !o.white && dist(o, s) < 210 && this.hostile(o, s)) { s.alarm = 1; break; } if (!s.alarm) for (const o of this.mons.values()) if (o.st && o.type < 3 && dist(o, s) < 160) { s.alarm = 1; break; } const q = this.world.shore(s.x, s.z); if (q.o && !q.o.rock && q.d < 70) this.find(q.o, p); const z = this.world.zone(s.x, s.z); if (z !== p.zone) { p.zone = z; this.emit({ k: 'zone', to: p.pid, z }); } }
      this.inc = (this.inc || 0) + 0.5; if (this.inc >= 60) { this.inc = 0; let g = 0; this.g.own.forEach((f, i) => { if (f === 0 && i) g += 5 + 3 * this.world.tier[i]; }); if (g) for (const p of this.players.values()) if (p.ship && !p.aboard && !p.ship.dead) { p.ship.inv.gold += g; this.toast(p.pid, 'income', { g }); } }
    }
  }
  collide() {
    const L = [...this.ships.values()].filter((s) => !s.dead && s.cls !== TOWER);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j]; if (Math.abs(a.x - b.x) > 46 || Math.abs(a.z - b.z) > 46 || a.tie === b.id || b.tie === a.id || (a.auto && b.auto)) continue; const h = clash(a, b); if (!h) continue;
      if (h.v < 2.2) { if (h.vt > 2 && this.t > (a.rub || 0) && this.t > (b.rub || 0)) { a.rub = b.rub = this.t + 0.6; this.emit({ k: 'scrape', x: h.x, z: h.z, s: a.id, o: b.id }); } continue; } // side to side: wood grinds, nobody is hurt
      if (a.bump > 0 || b.bump > 0) continue; a.bump = b.bump = 1.2; this.emit({ k: 'crash', x: h.x, z: h.z, s: a.id, o: b.id, v: Math.round(h.v * 10) / 10 });
      if (a.owner && (a.owner === b.pid || a.owner === b.owner) || (b.owner && b.owner === a.pid) || (this.root(a) && this.root(b) && !this.rivals(a, b))) continue;
      const F = Math.min(95, h.v * h.v * 0.32 + h.v * 0.7), bow = (f) => f > 0.34, ra = bow(h.fa) && a.st.ram, rb = bow(h.fb) && b.st.ram, k = (own, other, mine, theirs) => (theirs ? 3.4 : mine ? 0.12 : 1) * (bow(own) && !bow(other) ? 0.55 : 1.15); // the bow is the strongest part of a ship
      const da = F * 2 * h.share * k(h.fa, h.fb, ra, rb), db = F * 2 * (1 - h.share) * k(h.fb, h.fa, rb, ra); if (h.v > 7) for (const s of [a, b]) s.rig = Math.max(0.2, s.rig - (h.v - 6) * 0.012); // masts whip, lines part
      this.damage(b, db, a); if (this.ships.has(a.id)) this.damage(a, da, b);
    }
  }

  // What one player needs to know about themselves and their ship
  priv(p) {
    const s = p.ship, I = s.inv || {}, r1 = (v) => Math.round(v * 10) / 10; const cap = this.players.get(s.pid) || p;
    const lv = levelOf(p.r.fame), q = this.asks.find((a) => a.to === p.pid), qf = q && this.players.get(q.from), d = this.duelOf(p.pid);
    return {
      fame: Math.round(p.r.fame), lvl: lv, lo: levelAt(lv), hi: levelAt(lv + 1), pts: this.points(p), perks: p.r.perks, tune: p.r.tune, skin: p.r.skin, lm: p.r.lm, auto: s.auto || s.held ? 1 : 0, mv: p.mv ? p.mv.k + p.mv.ph : '', own: p.own?.id || 0, fast: Math.round(s.fast * 100) / 100, stam: Math.round(s.stam * 50) / 50, alarm: s.alarm || 0,
      ask: qf ? { from: q.from, n: qf.r.name, c: qf.r.color, k: q.k, t: Math.ceil(q.t) } : null, duel: d ? (d.a === p.pid ? d.b : d.a) : '',
      sid: s.id, dead: s.dead ? 1 : 0, hull: Math.round(s.hull), max: s.max, rig: Math.round(s.rig * 100), crew: s.crew, mcrew: s.st.crew, cap: s.st.cap,
      ...Realm.priv(this, p), stone: I.stone || 0,
      food: Math.ceil(I.food), water: Math.ceil(I.water), wood: I.wood, shot: I.shot, gold: I.gold, goods: I.goods, spare: s.spare, rl: s.rl.map((v) => r1(Math.max(0, v))), ml: r1(Math.max(0, s.ml)), br: s.st.flame ? Math.ceil(Math.max(0, s.brt || 0)) : -1, ammo: p.ammo,
      rep: p.r.rep, quests: p.r.quests, maps: p.r.maps, prompt: this.prompt(p), act: p.act && { k: p.act.k, p: Math.round((p.act.t / p.act.T) * 100) / 100, id: p.act.id }, offers: p.offers || null, port: this.portAt(s), foe: cap.foe || 0, fixing: s.fixing || 0, aboard: p.aboard || '', helm: s.helm === p.pid ? 1 : 0, gunner: s.gunner === p.pid ? 1 : 0,
      esc: this.escorts(p.pid).map((e) => ({ id: e.id, n: e.name, c: e.cls, h: Math.round((e.hull / e.max) * 100) })), calm: this.calm(p) ? 1 : 0, safe: s.safe > 0 ? 1 : 0,
    };
  }
}
