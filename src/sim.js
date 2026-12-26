// The authoritative world. Runs in the host's browser (and in the node tests). No DOM, no Three.
import { World, CAPITALS, WORLD_R, clamp, lerp, wrap, TAU, dist, weather, smooth, biomeAt, mulberry } from './core.js';
import { FAC, CLASSES, TOWER, MODULES, slotCount, fits, slotPos, defaultFit, starterFit, shipStats, stepShip, hullBeam, goodsPrice, PRICES, SHIP_NAMES } from './data.js';

export const STEP = 1 / 30;
const G = 14, VB = 46;
const rnd = Math.random, pick = (a) => a[(rnd() * a.length) | 0], ri = (a, b) => a + ((rnd() * (b - a + 1)) | 0);
export const MON = { kraken: 0, serpent: 1, shark: 2, whale: 3 };
const MHP = [950, 760, 200, 260], MR = [15, 8, 5, 8];
const WAVES_BY_TIER = [null, [[0], [0, 0], [1]], [[0, 0], [1, 0], [1, 1]], [[1, 0], [1, 1], [2, 1]], [[1, 1], [2, 1], [3, 1]], [[2, 1], [2, 2], [3, 2]]];

export function newWorld(name) {
  const seed = (Math.random() * 2 ** 31) | 0;
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code = ''; for (let i = 0; i < 6; i++) code += A[(Math.random() * A.length) | 0];
  return { v: 1, id: code, name, seed, t: 60, step: 0, cnt: 0, shards: {}, own: CAPITALS.map((c) => c.fac), fort: CAPITALS.map(() => 0), dep: {}, found: [0], players: {}, savedAt: Date.now() };
}

export class Sim {
  constructor(save) {
    this.g = save; this.world = new World(save.seed);
    this.ships = new Map(); this.mons = new Map(); this.items = new Map(); this.balls = [];
    this.players = new Map(); this.ev = []; this.nid = 1; this.nb = 1; this.war = null; this.raid = null;
    this.raidT = 420; this.slow = 0; this.evT = 100; this.slams = [];
  }
  get t() { return this.g.t; }
  id() { do { this.nid = (this.nid % 65000) + 1; } while (this.ships.has(this.nid) || this.mons.has(this.nid) || this.items.has(this.nid)); return this.nid; }
  emit(e) { this.ev.push(e); }
  toast(pid, key, a = {}, tone = '') { this.emit({ k: 'toast', to: pid, key, a, tone }); }
  env(x, z) { const w = weather(x, z, this.t, this.g.seed, this.g.step); w.mael = this.mael; return w; }
  get mael() { return this.g.step === 6 || this.g.step === 7 ? 1 : 0; }

  // ---------------------------------------------------------------- players
  addPlayer(pid, name, color) {
    let r = this.g.players[pid];
    const fresh = !r;
    if (!r) r = this.g.players[pid] = { rep: [0, 0, 0, 0, 0], quests: [], maps: [], port: 0, s: null };
    r.name = String(name || 'Captain').slice(0, 18); r.color = color | 0;
    if (!r.s) r.s = this.starter(this.g.step >= 3);
    const p = { pid, r, inp: { turn: 0, sail: 0, ax: 0, az: 0, fire: 0, mort: 0, rep: 0 }, ammo: 0, act: null, ship: null, aboard: null, foe: 0, starve: 0 };
    this.players.set(pid, p);
    const mate = fresh ? [...this.players.values()].find((q) => q !== p && q.ship && !q.ship.dead)?.ship : null;
    this.launch(p, this.clear(r.pos || (mate ? { x: mate.x, z: mate.z, rot: mate.rot } : this.portSpawn(fresh && this.g.step === 0 ? -1 : r.port))));
    if (fresh && this.g.step === 0 && this.players.size === 1) this.strewWreck(p.ship);
    for (const e of r.escorts || []) this.addEscort(p, e);
    this.toast(null, 'joined', { n: r.name });
    if (fresh) this.emit({ k: 'dlg', to: pid, id: this.g.step === 0 ? 'intro' : 'late' });
    return p;
  }
  starter(rich) { return { cls: 0, fit: starterFit(), broken: [], hull: rich ? 130 : 95, rig: 1, crew: 5, inv: { food: 32, water: 30, wood: 14, shot: 45, gold: rich ? 120 : 20, goods: 0 }, spare: {} }; }
  clear(q) { // open water with nobody in it, as near as possible
    for (let r = 0; r < 260; r += 13) for (let i = 0; i < (r ? 12 : 1); i++) { const a = q.rot + Math.PI / 2 + i * 0.5236, x = q.x + Math.sin(a) * r, z = q.z + Math.cos(a) * r; if (this.world.shore(x, z).d > 12 && ![...this.ships.values()].some((s) => !s.dead && Math.hypot(s.x - x, s.z - z) < 25)) return { ...q, x, z }; }
    return q;
  }
  portSpawn(cap) {
    if (cap < 0) return { x: CAPITALS[0].x + 60, z: CAPITALS[0].z + 420, rot: Math.PI };
    const o = this.world.islands[cap], d = this.world.dock(o), s = Math.sin(d.a), c = Math.cos(d.a), j = (rnd() - 0.5) * 46;
    return { x: d.x + s * 22 + c * j, z: d.z + c * 22 - s * j, rot: d.a };
  }
  launch(p, pos) {
    const s = p.r.s, e = this.makeShip({ cls: s.cls, fac: 0, name: p.r.name, color: p.r.color, fit: s.fit, broken: s.broken, x: pos.x, z: pos.z, rot: pos.rot || 0 });
    e.pid = p.pid; e.inv = s.inv; e.spare = s.spare; e.hull = clamp(s.hull, 20, e.max); e.rig = s.rig ?? 1; e.crew = s.crew; e.helm = e.gunner = p.pid; e.aboard = [p.pid]; e.safe = 6;
    p.ship = e; p.aboard = null; p.inp.sail = 0;
    return e;
  }
  stow(p) { // write the live ship back into the save
    const e = p.own || (p.aboard ? null : p.ship); if (!e) return;
    Object.assign(p.r.s, { cls: e.cls, fit: e.fit, broken: e.broken, hull: e.hull, rig: e.rig, crew: e.crew, inv: e.inv, spare: e.spare });
    p.r.pos = { x: e.x, z: e.z, rot: e.rot };
    p.r.escorts = [...this.ships.values()].filter((s) => s.owner === p.pid && !s.dead).map((s) => ({ cls: s.cls, name: s.name, hull: s.hull, fit: s.fit }));
  }
  removePlayer(pid) {
    const p = this.players.get(pid); if (!p) return;
    if (p.aboard) this.leaveCrew(p);
    for (const q of [...this.players.values()]) if (q.aboard === pid) this.leaveCrew(q);
    this.stow(p);
    for (const s of [...this.ships.values()]) if (s.pid === pid || s.owner === pid) this.dropShip(s);
    this.players.delete(pid); this.toast(null, 'left', { n: p.r.name });
  }
  save() {
    for (const p of this.players.values()) this.stow(p);
    for (const k in this.g.dep) if (this.g.dep[k] < this.t) delete this.g.dep[k];
    this.g.savedAt = Date.now(); return this.g;
  }
  setInput(pid, i) {
    const p = this.players.get(pid); if (!p || !i) return; const n = (v, a, b) => clamp(+v || 0, a, b);
    p.inp = { turn: n(i.turn, -1, 1), sail: Math.round(n(i.sail, -1, 3)), ax: n(i.ax, -4000, 4000), az: n(i.az, -4000, 4000), fire: i.fire ? 1 : 0, mort: i.mort ? 1 : 0, rep: i.rep ? 1 : 0 };
  }

  // ---------------------------------------------------------------- sharing one ship
  joinCrew(p, cap) {
    if (!cap || cap === p || cap.aboard || p.aboard || !cap.ship || !p.ship || dist(cap.ship, p.ship) > 60) return;
    for (const q of [...this.players.values()]) if (q.aboard === p.pid) this.leaveCrew(q);
    this.stow(p); const s = p.ship; this.dropShip(s);
    p.own = null; p.aboard = cap.pid; p.ship = cap.ship; cap.ship.aboard.push(p.pid); p.act = null;
    if (cap.ship.gunner === cap.pid) cap.ship.gunner = p.pid;
    this.meta(cap.ship); this.toast(null, 'crewed', { n: p.r.name, c: cap.r.name });
  }
  leaveCrew(p) {
    const cap = this.players.get(p.aboard); const s = p.ship; p.aboard = null; if (!s) return;
    s.aboard = s.aboard.filter((x) => x !== p.pid);
    if (s.helm === p.pid) s.helm = s.pid; if (s.gunner === p.pid) s.gunner = s.pid;
    this.meta(s);
    const a = s.rot + Math.PI / 2; let pos = { x: s.x + Math.sin(a) * 26, z: s.z + Math.cos(a) * 26, rot: s.rot };
    if (this.world.shore(pos.x, pos.z).d < 8) pos = { x: s.x - Math.sin(a) * 26, z: s.z - Math.cos(a) * 26, rot: s.rot };
    if (this.world.shore(pos.x, pos.z).d < 8) pos = this.portSpawn(p.r.port);
    this.launch(p, pos); void cap;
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
    const s = { id: this.id(), cls: o.cls, fac: o.fac, name: o.name || pick(SHIP_NAMES), color: o.color ?? -1, x: o.x, z: o.z, rot: o.rot ?? rnd() * TAU, vx: 0, vz: 0, w: 0, turn: 0, sail: 0,
      max: Math.round(c.hp * (o.hpk || 1)), rig: 1, crew: Math.round(c.crew * 0.75), fit, broken: o.broken || [], rl: [0, 0, 0, 0], ml: 0, ax: 0, az: 0, dead: 0, boss: o.boss || '', slow: 1, tier: o.tier || 0, bump: 0 };
    s.hull = s.max; s.px = s.x; s.pz = s.z; s.prot = s.rot; s.st = this.stats(s);
    this.ships.set(s.id, s); this.meta(s); return s;
  }
  stats(s) {
    if (s.cls === TOWER) return { speed: 0, turn: 0, pull: 0, guns: [[], [], [], []], reload: [4, 0, 0, 0], armor: [[0, 0, 0], [0, 0, 0]], mortars: [], cap: 0, crew: 8, work: 0, ram: 0 };
    const st = shipStats(s.cls, s.fit, s.broken); if (s.boss) st.speed *= 1.05; return st;
  }
  metaOf(s) { return { id: s.id, cls: s.cls, fac: s.fac, name: s.name, color: s.color, fit: s.fit, broken: s.broken, pid: s.pid || '', owner: s.owner || '', boss: s.boss, max: s.max, helm: s.helm || '', gunner: s.gunner || '', aboard: s.aboard || null, war: s.war !== undefined || s.raid ? 1 : 0 }; }
  meta(s) { this.emit({ k: 's+', m: this.metaOf(s) }); }
  dropShip(s) { this.ships.delete(s.id); this.emit({ k: 's-', id: s.id }); }
  refit(s) { s.st = this.stats(s); if (s.inv) this.capInv(s); s.crew = Math.min(s.crew, s.st.crew); this.meta(s); }
  capInv(s) { for (const k of ['food', 'water', 'wood', 'shot', 'goods']) s.inv[k] = Math.min(s.inv[k], s.st.cap); }

  npc(o) {
    const s = this.makeShip(o); s.ai = { m: o.mode || 'patrol', tx: s.x, tz: s.z, foe: 0, t: rnd(), scan: rnd(), side: 1, skill: o.skill ?? 0.4 + 0.1 * (o.tier || 0) };
    s.aggr = rnd() < 0.55; s.angry = new Set(); s.food = ri(10, 30); s.gold = ri(20, 50) * (1 + o.cls * 1.3) | 0; s.goods = o.fac === FAC.MERCHANT ? ri(8, 20) * (1 + o.cls) : ri(0, 5);
    if (o.war !== undefined) s.war = o.war; if (o.raid) s.raid = 1; if (o.war !== undefined || o.raid || o.boss) this.meta(s);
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
      const k = 1 + s.cls * 0.8;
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
      if (a.owner) { const p = this.players.get(a.owner); return !!p && !pb && (p.foe === b.id || (b.ai && b.ai.foe && (b.ai.foe === a.id || b.ai.foe === p.ship?.id))); }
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

  // ---------------------------------------------------------------- guns
  sideFor(s, ax, az) { // which battery bears on the aim point: 0 port 1 starboard 2 bow 3 stern
    const dx = ax - s.x, dz = az - s.z, a = wrap(Math.atan2(dx, dz) - s.rot), A = Math.abs(a);
    if (A < 0.62 && s.st.guns[2].length) return 2; if (A > TAU / 2 - 0.62 && s.st.guns[3].length) return 3;
    return a > 0 ? 0 : 1;
  }
  fire(s, ax, az, ammo = 0, err = 0) {
    if (s.cls === TOWER) return this.fireTower(s, ax, az, err);
    const k = this.sideFor(s, ax, az), guns = s.st.guns[k]; if (!guns.length || s.rl[k] > 0) return false;
    if (s.inv) { if (s.inv.shot < guns.length) { if (!s.noShot || this.t - s.noShot > 3) { s.noShot = this.t; for (const q of s.aboard) this.toast(q, 'noshot', {}, 'bad'); } return false; } s.inv.shot -= guns.length; }
    const base = s.rot + [Math.PI / 2, -Math.PI / 2, 0, Math.PI][k], want = wrap(Math.atan2(ax - s.x, az - s.z) - base), arc = k < 2 ? 0.66 : 0.6;
    const ang = base + clamp(want, -arc, arc), D = Math.hypot(ax - s.x, az - s.z), sn = Math.sin(s.rot), cs = Math.cos(s.rot);
    const crewK = clamp(s.crew / Math.max(3, s.st.crew * 0.6), 0.45, 1), duo = s.aboard && s.aboard.length > 1 ? 0.86 : 1;
    s.rl[k] = (s.st.reload[k] / crewK) * duo * (s.ai ? 1.35 : 1);
    const out = []; const order = guns.slice().sort((a, b) => b.z - a.z);
    order.forEach((g, i) => {
      const gx = s.x + g.x * cs + g.z * sn, gz = s.z - g.x * sn + g.z * cs, range = g.heavy ? 74 : 94;
      const d = clamp(D, 14, range) * (1 + (rnd() - 0.5) * 0.07) + (rnd() - 0.5) * err;
      const tx = s.x + Math.sin(ang) * d + (gx - s.x) * 0.55 + (rnd() - 0.5) * (2 + err), tz = s.z + Math.cos(ang) * d + (gz - s.z) * 0.55 + (rnd() - 0.5) * (2 + err);
      out.push(this.ball(s, gx, 2.2 + s.cls * 0.5, gz, tx, tz, VB, ammo, g.heavy ? 18 : 10, i * 0.055 + rnd() * 0.03, g.heavy ? 1 : 0));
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
    s.st.mortars.forEach((g, i) => { const sn = Math.sin(s.rot), cs = Math.cos(s.rot); out.push(this.ball(s, s.x + g.x * cs + g.z * sn, 3, s.z - g.x * sn + g.z * cs, s.x + Math.sin(a) * d + (rnd() - 0.5) * 5, s.z + Math.cos(a) * d + (rnd() - 0.5) * 5, 30, 3, 34, i * 0.25, 2)); });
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
  friendlyFire(o, s) { return o && (o.id === s.id || (o.owner && (o.owner === s.pid || o.owner === s.owner)) || (o.pid && o.pid === s.owner) || (o.ai && s.ai && o.fac === s.fac)); }
  hitTest(b) {
    const o = this.ships.get(b.ow);
    for (const s of this.ships.values()) {
      if (s.id === b.ow || s.dead) continue; const c = CLASSES[s.cls], dx = b.x - s.x, dz = b.z - s.z;
      if (dx * dx + dz * dz > c.len * c.len * 0.3) continue;
      const sn = Math.sin(s.rot), cs = Math.cos(s.rot), lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      if (Math.abs(lz) > c.len * 0.5 || b.y > (s.cls === TOWER ? 10 : 3.6 + s.cls * 0.9)) continue;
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
    const o = this.ships.get(b.ow); this.emit({ k: 'boom', id: b.id, x: b.x, z: b.z });
    for (const s of this.ships.values()) { if (s.dead || this.friendlyFire(o, s)) continue; const d = dist(s, b); if (d < 13 + CLASSES[s.cls].len * 0.2) this.damage(s, b.dmg * (d < 7 ? 1 : 0.55), o, { am: 3, lx: 0, lz: 0 }); }
    for (const m of this.mons.values()) if (m.st && dist(m, b) < MR[m.type] + 8) this.hurtMonster(m, b.dmg, o);
  }
  damage(s, dmg, by, h = null) {
    if (s.dead || s.safe > 0) return; const c = CLASSES[s.cls], human = by && (by.pid || by.owner);
    if (s.pid && !(by && by.pid)) dmg *= 0.62;
    if (by && by.owner && !s.pid) dmg *= 0.7;
    if (h && s.cls !== TOWER) {
      const side = h.lx > 0 ? 0 : 1, zone = clamp(Math.round((0.27 - h.lz / c.len) / 0.285), 0, 2), ar = h.lx ? s.st.armor[side][zone] : 0;
      if (ar) { dmg *= Math.max(0.35, Math.pow(0.55, ar)); }
      if (h.am === 1) { s.rig = Math.max(0.05, s.rig - 0.05 / (1 + s.cls * 0.35)); dmg *= 0.3; }
      else if (h.am === 2) { if (rnd() < 0.5) s.crew = Math.max(s.pid ? 1 : 0, s.crew - 1); dmg *= 0.25; }
      else if (h.lx && rnd() < 0.13 * (dmg / 10)) this.breakNear(s, h.lx, h.lz);
    }
    s.hull -= dmg; s.hurt = this.t;
    if (by && by.id !== s.id) {
      s.last = by.id;
      const pid = by.pid || by.owner;
      if (pid && s.fac !== 0) {
        const p = this.players.get(pid); if (p && by.pid) p.foe = s.id;
        if (s.angry && !s.angry.has(pid)) { s.angry.add(pid); if (s.fac !== FAC.GHOST && s.war === undefined && !s.raid && !s.boss) this.rep(pid, s.fac, -5); for (const q of this.ships.values()) if (q.ai && q.fac === s.fac && dist(q, s) < 170) q.angry.add(pid); }
        if (s.cls === TOWER && s.cap !== undefined && !this.war) this.startWar(p, s.cap);
      }
      if (s.ai) { if (!s.ai.foe || rnd() < 0.2) s.ai.foe = by.id; s.ai.m = s.owner ? 'follow' : s.fac === FAC.MERCHANT && s.war === undefined && s.cls < 2 ? 'flee' : 'fight'; }
      if (s.pid) { const p = this.players.get(s.pid); if (p && !p.foe && by.ai) p.foe = by.id; }
    }
    if (s.ai && !s.owner && !s.boss && s.cls !== TOWER && s.fac !== FAC.GHOST && human && !s.white && s.hull > 0 && s.hull < s.max * 0.25 && !s.rolled) {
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
      const loot = { gold: Math.floor(s.inv.gold * 0.4), goods: s.inv.goods }; if (loot.gold + loot.goods > 0) this.item('chest', s.x, s.z, { loot, life: 900 });
      this.toast(null, 'lost', { n: s.name }, 'bad'); s.respawn = this.t + 5; return;
    }
    if (!quiet) this.spill(s, 2 + s.cls, { gold: s.gold || 40, goods: s.goods || 0, ...(rnd() < 0.2 + s.cls * 0.12 || s.boss ? { mod: pick(['cannon', 'cannon', 'armor', 'heavy', 'chaser', 'mast', 'workshop']) } : {}), ...(rnd() < 0.18 ? { map: 1 } : {}) });
    if (pid) this.credit(pid, s, 1);
    this.warCheck();
  }
  near(x, z, R) { return [...this.players.values()].filter((p) => p.ship && !p.ship.dead && Math.hypot(p.ship.x - x, p.ship.z - z) < R); }
  credit(pid, s, k) {
    const D = { 1: [0, -12, -4, 5, 0], 2: [0, -3, -14, 9, 0], 3: [0, 7, 8, -9, 0], 4: [0, 4, 4, 4, 0] }[s.fac];
    if (D && s.war === undefined && !s.raid) for (const f of [1, 2, 3]) this.rep(pid, f, D[f] * k); else if (s.raid) { this.rep(pid, 1, 3); }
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
        for (const q of [...this.players.values()]) if (q.aboard === s.pid) { q.aboard = null; this.launch(q, this.portSpawn(cap.r.port)); }
        const inv = s.inv; const r = cap.r.s; Object.assign(r, { cls: s.cls, fit: s.fit, broken: [], rig: 1, hull: CLASSES[s.cls].hp * 0.6, crew: Math.max(4, Math.round(CLASSES[s.cls].crew * 0.4)), spare: s.spare });
        r.inv = { food: Math.max(22, inv.food * 0.5 | 0), water: Math.max(22, inv.water * 0.5 | 0), wood: Math.max(8, inv.wood * 0.5 | 0), shot: Math.max(30, inv.shot * 0.5 | 0), gold: Math.ceil(inv.gold * 0.6), goods: 0 };
        this.dropShip(s); this.launch(cap, this.portSpawn(cap.r.port)); this.emit({ k: 'dlg', to: cap.pid, id: 'reborn' });
      }
      return;
    }
    s.turn = h.inp.turn; s.sail = h.inp.sail; s.ax = g.inp.ax; s.az = g.inp.az; const I = s.inv;
    if (s.safe > 0) { s.safe -= dt; if (g.inp.fire) s.safe = 0; }
    if (g.inp.fire) this.fire(s, s.ax, s.az, g.ammo);
    if (g.inp.mort) this.mortar(s, s.ax, s.az);
    // field repairs: hold R, wood becomes hull, then rigging, then broken gear
    const hands = s.aboard.reduce((n, q) => n + (this.players.get(q)?.inp.rep ? 1 : 0), 0);
    s.fixing = 0;
    const auto = s.st.work && this.t - (s.hurt || 0) > 8 ? 0.35 * s.st.work : 0;
    if ((hands || auto) && (s.hull < s.max || s.rig < 1 || s.broken.some(Boolean))) {
      if (I.wood >= 1) {
        s.fixing = 1; s.fx = (s.fx || 0) + dt * (hands * 1.35 + auto) * (0.6 + 0.4 * clamp(s.crew / s.st.crew, 0, 1));
        while (s.fx > 1 && I.wood >= 1) {
          s.fx -= 1; I.wood--;
          if (s.hull < s.max) s.hull = Math.min(s.max, s.hull + 7); else if (s.rig < 1) s.rig = Math.min(1, s.rig + 0.08);
          else { s.fb = (s.fb || 0) + 1; if (s.fb >= 3) { s.fb = 0; const i = s.broken.findIndex(Boolean); if (i >= 0) { s.broken[i] = 0; this.refit(s); } } }
        }
      } else if (hands && !(s.nw > this.t)) { s.nw = this.t + 4; for (const q of s.aboard) this.toast(q, 'nowood', {}, 'bad'); }
    }
    // mouths to feed
    const e = this.env(s.x, s.z);
    I.food = Math.max(0, I.food - (s.crew * dt) / 105); I.water = Math.max(0, I.water - (s.crew * dt) / 88);
    if (e.rain > 0.2) I.water = Math.min(s.st.cap, I.water + dt * 0.7 * e.rain);
    if (I.food <= 0 || I.water <= 0) {
      cap.starve += dt * (I.food <= 0 && I.water <= 0 ? 1.7 : 1);
      if (cap.starve > 45) { cap.starve = 0; if (s.crew > 1) { s.crew--; for (const q of s.aboard) this.toast(q, I.water <= 0 ? 'thirst' : 'hunger', {}, 'bad'); } else { s.hull -= s.max * 0.2; if (s.hull <= 0) this.sink(s, null); } }
    } else cap.starve = Math.max(0, cap.starve - dt * 2);
    // pick up what floats
    for (const i of this.items.values()) if (i.t !== 'fish' && (i.x - s.x) ** 2 + (i.z - s.z) ** 2 < (5 + CLASSES[s.cls].len * 0.4) ** 2) this.pickup(s, i);
  }
  give(s, loot) {
    const I = s.inv, got = {};
    for (const k in loot) {
      const v = loot[k];
      if (k === 'crew') { const a = Math.min(v, s.st.crew - s.crew); if (a > 0) { s.crew += a; got.crew = a; } }
      else if (k === 'gold') { I.gold += v; got.gold = v; }
      else if (k === 'mod') { s.spare[v] = (s.spare[v] || 0) + 1; got.mod = v; }
      else if (k === 'map') { const p = this.players.get(s.pid); if (p) { const m = this.treasureMap(p); if (m) got.map = m.name; } }
      else { const a = Math.min(v, Math.floor(s.st.cap - I[k])); if (a > 0) { I[k] += a; got[k] = a; } }
    }
    return got;
  }
  pickup(s, i) {
    const got = this.give(s, i.loot); this.dropItem(i);
    for (const q of s.aboard) this.emit({ k: 'loot', to: q, x: i.x, z: i.z, got });
    if (this.g.step === 0) { this.g.cnt++; if (this.g.cnt >= 4) this.advance(1); else this.story(); }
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
    if (foe && (foe.dead || foe.white || dist(foe, s) > (s.war !== undefined || s.raid ? 700 : 260))) { foe = null; A.foe = 0; }
    if (A.scan <= 0) {
      A.scan = 0.8 + rnd() * 0.5; let bd = s.war !== undefined || s.boss ? 480 : s.raid ? 600 : 165, best = null;
      for (const o of this.ships.values()) { if (!this.hostile(s, o)) continue; const d = dist(o, s) * (o.id === A.foe ? 0.7 : 1); if (d < bd) { bd = d; best = o; } }
      if (best) { A.foe = best.id; foe = best; } else if (foe && !this.hostile(s, foe) && s.owner) { A.foe = 0; foe = null; }
      if (s.owner && this.players.get(s.owner)) { const p = this.players.get(s.owner); const f = this.ships.get(p.foe); if (p.foe && (!f || f.dead || f.white)) p.foe = 0; }
      if (foe) A.m = s.cls === TOWER ? 'still' : !s.owner && s.fac === FAC.MERCHANT && s.war === undefined && !s.raid && (s.cls < 2 || s.hull < s.max * 0.5) ? 'flee' : 'fight';
      else if (A.m === 'fight' || A.m === 'flee') A.m = s.owner ? 'follow' : 'patrol';
    }
    if (foe) this.aiGuns(s, foe, A);
    if (s.cls === TOWER) return;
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
      want = d > 14 ? Math.atan2(gx - s.x, gz - s.z) : p.rot; sail = d > 40 ? 3 : d > 14 ? 2 : Math.min(2, Math.max(0, p.sail)); if (d > 380 && !p.dead) { s.x = gx; s.z = gz; s.px = gx; s.pz = gz; }
    } else {
      if (Math.hypot(A.tx - s.x, A.tz - s.z) < 60 || rnd() < 0.002) this.newCourse(s);
      want = Math.atan2(A.tx - s.x, A.tz - s.z); sail = s.war !== undefined || s.raid ? 3 : 2;
    }
    // feel ahead for land and other hulls
    const look = 26 + Math.hypot(s.vx, s.vz) * 2.4 + CLASSES[s.cls].len * 0.5; let bestA = want, bs = 1e9;
    for (const o of [0, 0.35, -0.35, 0.75, -0.75, 1.25, -1.25, 1.9, -1.9]) {
      const a = want + o; let c = Math.abs(o) * 14; const m = CLASSES[s.cls].beam + 4;
      for (const f of [0.35, 0.7, 1]) { const x = s.x + Math.sin(a) * look * f, z = s.z + Math.cos(a) * look * f, sd = this.world.shore(x, z).d; if (sd < m) c += (m - sd) * 6 + 40 * (1.2 - f); if (this.g.step < 8 && x * x + z * z < 160000 && !s.boss) c += 60; if (x * x + z * z > 2760 ** 2) c += 60; }
      if (c < bs) { bs = c; bestA = a; } if (!o && c < 1) break;
    }
    for (const o of this.ships.values()) if (o !== s && !o.dead && o.cls !== TOWER) { const d = dist(o, s), m = (CLASSES[o.cls].len + CLASSES[s.cls].len) * 0.55 + 5; if (d < m) { bestA += clamp(wrap(Math.atan2(s.x - o.x, s.z - o.z) - bestA), -1, 1) * (1 - d / m) * 1.3; } }
    s.turn = clamp(-wrap(bestA - s.rot) * 2.2, -1, 1); s.sail = bs > 60 ? Math.min(sail, 1) : sail;
  }
  newCourse(s) {
    const A = s.ai, P = this.near(s.x, s.z, 900)[0]?.ship; let n = 0;
    if (s.raid && this.raid) { const c = CAPITALS[this.raid.tid]; A.tx = c.x + (rnd() - 0.5) * 220; A.tz = c.z + (rnd() - 0.5) * 220; return; }
    if (s.war !== undefined) { const c = CAPITALS[s.war]; A.tx = c.x + (rnd() - 0.5) * 300; A.tz = c.z + (rnd() - 0.5) * 300; return; }
    do { const a = rnd() * TAU, d = 160 + rnd() * 360, c = P && rnd() < 0.5 ? P : s; A.tx = c.x + Math.sin(a) * d; A.tz = c.z + Math.cos(a) * d; } while (n++ < 8 && (this.world.shore(A.tx, A.tz).d < 25 || Math.hypot(A.tx, A.tz) > 2700 || Math.hypot(A.tx, A.tz) < 440));
  }
  aiGuns(s, foe, A) {
    const d = dist(s, foe); if (d > (s.cls === TOWER ? 105 : 90)) { A.aim = 0.6; return; } A.aim = (A.aim || 0.6) - STEP; if (A.aim > 0) return;
    const T = d / VB, err = (3 + d * 0.09) * (1.7 - A.skill), ax = foe.x + foe.vx * T, az = foe.z + foe.vz * T;
    s.ax = ax; s.az = az;
    if (s.cls === TOWER) { if (this.fire(s, ax, az, 0, err)) A.aim = rnd() * 1.5; return; }
    if (s.st.mortars.length && d > 36) this.mortar(s, ax + (rnd() - 0.5) * err * 2, az + (rnd() - 0.5) * err * 2);
    const k = this.sideFor(s, ax, az), a = wrap(Math.atan2(ax - s.x, az - s.z) - (s.rot + [Math.PI / 2, -Math.PI / 2, 0, Math.PI][k]));
    if (Math.abs(a) < 0.6 && s.rl[k] <= 0) { this.fire(s, ax, az, s.owner ? 0 : d < 34 && rnd() < 0.3 ? 2 : rnd() < 0.18 ? 1 : 0, err); A.aim = 0.2 + rnd() * 0.9; }
  }

  // ---------------------------------------------------------------- monsters
  hurtMonster(m, d, by) {
    m.hp -= d; const pid = by && (by.pid || by.owner); if (pid) { m.by = pid; const s = this.players.get(pid)?.ship; if (s) m.tgt = s.id; }
    if (m.type === MON.whale) { m.st = 2; m.t = 0; }
    if (m.hp > 0) return; this.mons.delete(m.id); this.emit({ k: 'm-', id: m.id, x: m.x, z: m.z, dead: 1 });
    const loot = [{ gold: 420, mod: 'heavy' }, { gold: 320, mod: 'mortar' }, { gold: 60, food: 25 }, { food: 60, gold: 90 }][m.type];
    this.item('chest', m.x, m.z, { loot }); for (let i = 0; i < 3; i++) this.item('barrel', m.x + (rnd() - 0.5) * 22, m.z + (rnd() - 0.5) * 22, { loot: { food: 12 } });
    for (const p of this.near(m.x, m.z, 350)) for (const q of p.r.quests) if (q.t === 'hunt' && q.mt === m.type) this.questDone(p, q);
    if (m.boss) this.bossDown(m.boss, m); this.warCheck();
  }
  stepMonster(m, dt) {
    m.px = m.x; m.pz = m.z; m.prot = m.rot; m.t += dt; m.cd -= dt;
    let T = this.ships.get(m.tgt);
    if (!T || T.dead || dist(T, m) > 330) { T = null; m.tgt = 0; let b = m.type === MON.shark ? 90 : 230; for (const s of this.ships.values()) if (!s.dead && s.pid && !(s.safe > 0)) { const d = dist(s, m); if (d < b) { b = d; T = s; m.tgt = s.id; } } }
    if (m.life && !m.boss && (m.life -= dt) <= 0 && !T) { this.mons.delete(m.id); this.emit({ k: 'm-', id: m.id }); return; }
    let want = m.rot, sp = 4, tr = 1;
    if (m.type === MON.whale) { sp = m.st === 2 ? 11 : 4.5; tr = 0.4; if (m.st === 2 && m.t > 14) m.st = 0; if (m.cd < 0) { m.cd = 5 + rnd() * 6; m.wa = m.rot + (rnd() - 0.5) * 1.6; } want = m.wa ?? m.rot; }
    else if (!T) { m.st = 0; if (m.cd < 0) { m.cd = 5; m.wa = Math.atan2(m.hx - m.x, m.hz - m.z) + (rnd() - 0.5) * 2; } want = m.wa ?? m.rot; sp = 6; }
    else if (m.type === MON.kraken) {
      const d = dist(T, m); want = Math.atan2(T.x - m.x, T.z - m.z); m.st = d < 75 ? 1 : 0; sp = m.st ? (d > 24 ? 6.5 : 0) : 15; tr = 2;
      if (m.st && m.cd < 0) {
        m.cd = (m.hp < m.max * 0.45 ? 1.5 : 2.5) + rnd() * 0.7;
        const c = [...this.ships.values()].filter((s) => !s.dead && dist(s, m) < 62 && (s.pid || s.owner || s.fac !== m.fac)); const v = c.length ? pick(c) : T;
        const L = 1.35, x = v.x + v.vx * L * 0.8, z = v.z + v.vz * L * 0.8; this.slams.push({ x, z, t: L, r: 8.5, d: 34, m: m.id }); this.emit({ k: 'slam', x, z, t: L, id: m.id });
      }
    } else { // serpent and shark: circle, then charge
      const d = dist(T, m), big = m.type === MON.serpent; tr = big ? 1.5 : 2.2;
      if (m.st !== 2) { m.st = 1; const R = big ? 52 : 26, a = Math.atan2(m.x - T.x, m.z - T.z) + 0.55; want = Math.atan2(T.x + Math.sin(a) * R - m.x, T.z + Math.cos(a) * R - m.z); sp = big ? 19 : 17; if (m.cd < 0 && d < R * 1.7) { m.st = 2; m.t = 0; m.hit = 0; this.emit({ k: 'charge', id: m.id, x: m.x, z: m.z }); } }
      else { sp = big ? 27 : 23; if (m.t < 1.1 && d > 14) want = Math.atan2(T.x + T.vx * 0.5 - m.x, T.z + T.vz * 0.5 - m.z); else tr = 0.3; if (m.t > (big ? 4.2 : 3)) { m.st = 1; m.cd = 4 + rnd() * 3; } if (!m.hit) for (const s of this.ships.values()) if (!s.dead && dist(s, m) < (big ? 8 : 5) + CLASSES[s.cls].len * 0.22) { m.hit = 1; this.damage(s, big ? 46 : 18, null); s.w += (rnd() - 0.5) * 1.2; this.emit({ k: 'bite', x: m.x, z: m.z, s: s.id }); break; } }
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
      if (s.pid || s.owner) continue;
      if (s.dead) { if (this.t - s.dead > 7) this.dropShip(s); continue; }
      if (s.cls === TOWER) { if (far(s, 800) && this.war?.tid !== s.cap) this.dropShip(s); continue; }
      if (s.war !== undefined || s.raid || s.boss) continue;
      if (far(s, s.quest ? 1e9 : 780)) this.dropShip(s);
    }
    for (const m of [...this.mons.values()]) if (!m.boss && far(m, 700)) { this.mons.delete(m.id); this.emit({ k: 'm-', id: m.id }); }
    for (const i of [...this.items.values()]) if (this.t > i.exp || (i.t === 'fish' && far(i, 700))) this.dropItem(i);
    for (const p of P) {
      const s = p.ship, within = [...this.ships.values()].filter((o) => o.ai && !o.owner && o.cls !== TOWER && !o.dead && dist(o, s) < 720).length;
      const spot = (a, b, m = 24) => { for (let n = 0; n < 14; n++) { const q = rnd() * TAU, d = a + rnd() * (b - a), x = s.x + Math.sin(q) * d, z = s.z + Math.cos(q) * d; if (this.world.shore(x, z).d > m && far({ x, z }, a * 0.92) && Math.hypot(x, z) < 2700 && Math.hypot(x, z) > 470) return { x, z }; } return null; };
      const calm = this.g.step < 2;
      if (within < (calm ? 2 : 6) && !this.war) {
        const q = spot(270, 560); if (q) {
          const zi = this.world.zone(q.x, q.z), own = this.g.own[zi] ?? 4, tier = this.world.tier[zi] ?? 3, r = rnd();
          let f = own === 0 ? (r < 0.6 ? 1 : r < 0.8 ? 2 : 3) : r < 0.55 ? own : r < 0.75 ? 1 : r < 0.88 ? 3 : 2; if (f === 0) f = 1; if (f === 4 && this.g.end === 'break') f = 1; if (calm) f = 1;
          const cls = clamp(Math.floor(rnd() * (1.3 + tier * 0.6)), 0, 3); const lead = this.npc({ cls, fac: f, x: q.x, z: q.z, tier, style: ri(0, 2) }); this.newCourse(lead);
          if (f === 1 && cls >= 1 && rnd() < 0.4) { const e = this.npc({ cls: cls - 1, fac: 2, x: q.x + 26, z: q.z + 10, tier }); e.ai.tx = lead.ai.tx; e.ai.tz = lead.ai.tz; }
        }
      }
      let fish = 0, junk = 0; for (const i of this.items.values()) if (dist(i, s) < 520) { if (i.t === 'fish') fish++; else junk++; }
      if (fish < 3) { const q = spot(120, 460, 14); if (q) this.item('fish', q.x, q.z, { life: 500, loot: { food: ri(12, 20) } }); }
      if (junk < 6) { const q = spot(110, 420, 10); if (q) { const r = rnd(); this.item(r < 0.45 ? 'crate' : r < 0.85 ? 'barrel' : r < 0.94 ? 'man' : 'bottle', q.x, q.z, { life: 420, loot: r < 0.45 ? { wood: ri(4, 9), shot: ri(3, 8) } : r < 0.85 ? { food: ri(4, 8), water: ri(4, 8) } : r < 0.94 ? { crew: 1 } : { map: 1 } }); } }
      if (rnd() < 0.05 && ![...this.mons.values()].some((m) => dist(m, s) < 700)) {
        const q = spot(190, 340, 40), deep = biomeAt(s.x, s.z, this.g.seed); if (q) { const r = rnd(); this.monster(r < 0.45 ? 3 : this.g.step < 4 ? 3 : r < 0.8 ? 2 : r < 0.93 ? 1 : deep === 4 || r > 0.97 ? 0 : 2, q.x, q.z, { life: 260 }); }
      }
      // forts wake up when someone comes near
      CAPITALS.forEach((c, i) => { if (Math.hypot(c.x - s.x, c.z - s.z) < 620 && !(this.war?.tid === i)) this.wakeFort(i); });
    }
  }
  wakeFort(i) {
    for (const s of this.ships.values()) if (s.cap === i) return;
    const own = this.g.own[i], n = own === 0 ? this.g.fort[i] : Math.min(4, 1 + Math.ceil(this.world.tier[i] / 2)); if (!n) return;
    const o = this.world.islands[i];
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
    const at = (k, d = 175) => { for (let n = 0; n < 24; n++) { const a = base + Math.PI * 0.5 * (k % 2 ? 1 : -1) + (rnd() - 0.5) * 1.6, x = c.x + Math.sin(a) * (d + n * 3), z = c.z + Math.cos(a) * (d + n * 3); if (this.world.shore(x, z).d > 24) return { x, z }; } return { x: c.x + Math.sin(base) * 220, z: c.z + Math.cos(base) * 220 }; };
    if (boss) {
      const hk = 1 + 0.45 * (np - 1), q = at(0, 190);
      if (c.boss === 'mist') this.npc({ cls: 2, fac: 4, name: 'The Widow', x: q.x, z: q.z, hpk: 1.9 * hk, war: i, boss: 'mist', skill: 0.95, tier: 5 });
      if (c.boss === 'fire') this.npc({ cls: 3, fac: 3, name: 'The Ember', x: q.x, z: q.z, hpk: 1.45 * hk, war: i, boss: 'fire', skill: 0.95, tier: 5, style: 2 });
      if (c.boss === 'ice') this.monster(MON.serpent, q.x, q.z, { hpk: hk, boss: 'ice', war: i });
      if (c.boss === 'deep') this.monster(MON.kraken, q.x, q.z, { hpk: hk, boss: 'deep', war: i });
    } else {
      const list = WAVES_BY_TIER[tier][W.stage - 1].slice(); for (let k = 1; k < np; k++) list.push(Math.max(0, list[0] - 1));
      list.forEach((cls, k) => { const q = at(k); this.npc({ cls, fac: W.fac, x: q.x, z: q.z, tier, war: i, style: k % 3, skill: 0.4 + tier * 0.1 }); });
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
      list.forEach((cls, k) => { for (let n = 0; n < 20; n++) { const a = a0 + k * 0.2 + n * 0.3, x = c.x + Math.sin(a) * 260, z = c.z + Math.cos(a) * 260; if (this.world.shore(x, z).d > 20) { const s = this.npc({ cls, fac: R.fac, x, z, tier, raid: 1 }); this.newCourse(s); break; } } });
    }
    if (R.on && ![...this.ships.values()].some((s) => s.raid && !s.dead && !s.white)) { for (const p of this.players.values()) if (p.ship?.inv) this.give(p.ship, { gold: 120 }); this.toast(null, 'raidwon', { c: R.tid }, 'good'); this.raid = null; this.story(); this.emit({ k: 'war', on: 0, tid: R.tid }); return; }
    if (R.t <= 0) {
      const hold = rnd() < this.g.fort[R.tid] * 0.3; this.toast(null, hold ? 'raidheld' : 'raidlost', { c: R.tid, f: R.fac }, hold ? 'good' : 'bad');
      if (!hold) { this.g.own[R.tid] = R.fac; this.g.fort[R.tid] = 0; this.clearFort(R.tid); }
      for (const s of this.ships.values()) if (s.raid) { s.raid = 0; s.ai.m = 'patrol'; this.meta(s); } this.emit({ k: 'war', on: 0, tid: R.tid }); this.raid = null; this.story();
    }
  }
  clearFort(i) { for (const s of [...this.ships.values()]) if (s.cap === i && !s.dead) this.dropShip(s); }
  winWar() {
    const i = this.war.tid, tier = this.world.tier[i]; this.g.own[i] = 0; this.g.fort[i] = 1;
    for (const p of this.players.values()) if (p.ship && !p.aboard) { const near = dist(p.ship, CAPITALS[i]) < 900; this.give(p.ship, { gold: near ? 160 + 110 * tier : 60 }); if (near) p.r.port = i; }
    this.toast(null, 'warwon', { c: i }, 'good'); this.endWar(); this.wakeFort(i);
    this.emit({ k: 'war', on: 4, tid: i }); this.g.first = this.g.first || (this.emit({ k: 'dlg', to: null, id: 'border' }), 1);
  }
  endWar() { const i = this.war.tid; this.war = null; this.clearFort(i); for (const s of [...this.ships.values()]) if (s.war === i) this.dropShip(s); for (const m of [...this.mons.values()]) if (m.war === i) { this.mons.delete(m.id); this.emit({ k: 'm-', id: m.id }); } this.emit({ k: 'war', on: 0, tid: i }); this.story(); }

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
  portAt(s) { const q = this.world.shore(s.x, s.z); if (q.o && q.o.cap !== undefined && q.d < 46) return q.o.cap; return -1; }
  portOpen(p, i) { const f = this.g.own[i]; return f === 0 || (f !== FAC.GHOST && p.r.rep[f] >= -25 && !(this.war?.tid === i)); }
  prompt(p) {
    const s = p.ship; if (!s || s.dead) return null; const sp = Math.hypot(s.vx, s.vz);
    if (p.aboard) return { k: 'leave' };
    for (const o of this.ships.values()) if (!o.pid && !o.dead && o.ai && !o.owner && o.cls !== TOWER) { const d = dist(o, s) - CLASSES[o.cls].len * 0.4; if (d < 24 && (o.white || (o.hull < o.max * 0.45 && !o.boss && o.crew < s.crew * 1.3 && this.hostile(o, s)))) return { k: 'board', id: o.id, n: o.name, w: o.white ? 1 : 0, slow: sp > 9 }; }
    const cap = this.portAt(s);
    if (cap >= 0) {
      if (this.portOpen(p, cap)) return { k: 'port', id: cap };
      if (!this.war && this.canAttack(cap)) return { k: 'attack', id: cap };
      return { k: 'closed', id: cap, why: this.war ? 'war' : this.g.step < 5 ? 'story' : 'far' };
    }
    const q = this.world.shore(s.x, s.z);
    if (q.o && !q.o.rock && q.d < 24) {
      if (p.r.maps.includes(q.o.id) || p.r.quests.some((x) => x.t === 'dig' && x.isl === q.o.id)) return { k: 'dig', id: q.o.id, slow: sp > 5 };
      if (!(this.g.dep[q.o.id] > this.t)) return { k: 'gather', id: q.o.id, b: q.o.biome, slow: sp > 5 };
    }
    for (const i of this.items.values()) if (i.t === 'fish' && dist(i, s) < 17) return { k: 'fish', id: i.id, slow: sp > 6 };
    for (const o of this.ships.values()) if (o !== s && !o.dead && dist(o, s) < 50) {
      if (o.pid) return { k: 'crew', id: o.id, n: o.name, pid: o.pid };
      if (o.ai && !o.owner && o.cls !== TOWER && o.war === undefined && !o.raid && !o.boss && !this.hostile(o, s)) return { k: 'hail', id: o.id, n: o.name, f: o.fac, c: o.cls, hire: this.hireCost(o, p), goods: o.goods | 0 };
    }
    // a border we could push
    if (!this.war) { const z = this.world.zone(s.x, s.z), c = CAPITALS[z]; if (c && this.canAttack(z) && Math.hypot(c.x - s.x, c.z - s.z) < 190) return { k: 'attack', id: z }; }
    return null;
  }
  hireCost(o, p) { return Math.round([140, 320, 760, 1700][o.cls] * (1 - clamp(p.r.rep[o.fac], -50, 60) / 200)); }
  act(p) {
    const s = p.ship, P = this.prompt(p); if (!P || p.act || P.slow) return;
    if (P.k === 'attack') return this.startWar(p, P.id);
    if (P.k === 'leave') return this.leaveCrew(p);
    const T = { gather: 5, dig: 6, fish: 3.5 }[P.k]; if (T) { p.act = { k: P.k, id: P.id, t: 0, T, x: s.x, z: s.z }; }
  }
  stepAct(p, dt) {
    const a = p.act, s = p.ship; if (!a) return; if (!s || s.dead || Math.hypot(s.x - a.x, s.z - a.z) > 22) { p.act = null; return; }
    a.t += dt * (0.8 + 0.4 * clamp(s.crew / 10, 0, 1)); if (a.t < a.T) return; p.act = null; let loot = null; const o = this.world.islands[a.id];
    if (a.k === 'gather') { if (this.g.dep[a.id] > this.t) return; this.g.dep[a.id] = this.t + 540; const k = 0.7 + o.r / 45; loot = [{ wood: 14, food: 15, water: 16 }, { wood: 4, food: 9, water: 24 }, { wood: 5, food: 5, shot: 22 }, { wood: 20, food: 8, water: 11 }, { wood: 11, food: 11, water: 11 }][o.biome]; loot = Object.fromEntries(Object.entries(loot).map(([q, v]) => [q, Math.round(v * k)])); if (rnd() < 0.14) loot.crew = 1; if (this.g.step === 1) this.advance(2); }
    if (a.k === 'dig') { p.r.maps = p.r.maps.filter((x) => x !== a.id); const t = this.world.tier[this.world.zone(o.x, o.z)] || 1; loot = { gold: 130 + 70 * t + ri(0, 60), mod: pick(['heavy', 'armor', 'mortar', 'workshop', 'mast', 'ram']) }; for (const q of p.r.quests) if (q.t === 'dig' && q.isl === a.id) this.questDone(p, q); }
    if (a.k === 'fish') { const i = this.items.get(a.id); if (!i) return; loot = i.loot; this.dropItem(i); }
    const got = this.give(s, loot); this.emit({ k: 'loot', to: p.pid, x: s.x, z: s.z, got });
  }

  // ---------------------------------------------------------------- commands from the menus
  calm(p) { const s = p.ship; if (this.t - (s.hurt || -99) < 6) return false; for (const o of this.ships.values()) if (o.ai && !o.dead && !o.white && dist(o, s) < 200 && this.hostile(o, s) && !(this.war && !this.war.live && o.cls === TOWER)) return false; return Math.hypot(s.vx, s.vz) < 5; }
  cmd(pid, m) {
    const p = this.players.get(pid), s = p?.ship; if (!s || !Array.isArray(m)) return; const [c, a, b, d] = m;
    if (c === 'chat') { const t = String(a || '').slice(0, 140).trim(); if (t) this.emit({ k: 'chat', n: p.r.name, c: p.r.color, t }); return; }
    if (c === 'ping') { if (isFinite(a) && isFinite(b)) this.emit({ k: 'ping', n: p.r.name, c: p.r.color, x: +a, z: +b }); return; }
    if (s.dead) return;
    if (c === 'ammo') { p.ammo = clamp(a | 0, 0, 2); return; }
    if (c === 'act') return this.act(p);
    if (c === 'seat') return this.seat(p, a === 'helm' ? 'helm' : 'gunner');
    if (c === 'crew') return this.joinCrew(p, this.players.get(a));
    if (c === 'leave') { if (p.aboard) this.leaveCrew(p); return; }
    if (c === 'fit') return this.cmdFit(p, a | 0, b);
    if (c === 'end') { if (this.g.step === 7) { this.g.end = a === 'keep' ? 'keep' : 'break'; this.advance(8); this.emit({ k: 'dlg', to: null, id: 'end_' + this.g.end }); if (this.g.end === 'break') for (const o of [...this.ships.values()]) if (o.fac === 4) this.dropShip(o); this.g.own.forEach((f, i) => { if (f === 4 && this.g.end === 'break') this.g.own[i] = 0; }); this.story(); } return; }
    if (p.aboard) return; // only the captain trades
    if (c === 'board') return this.board(p, this.ships.get(a), b);
    if (c === 'hail') return this.hail(p, this.ships.get(a), b);
    if (c === 'dismiss') { const o = this.ships.get(a); if (o && o.owner === pid) { o.owner = ''; o.fac = 1; o.ai.m = 'patrol'; this.meta(o); } return; }
    // everything below happens in port
    const cap = this.portAt(s), I = s.inv; if (cap < 0 || !this.portOpen(p, cap)) return; p.r.port = cap;
    const pay = (g, w = 0) => { if (I.gold < g) { this.toast(pid, 'poor', {}, 'bad'); return false; } if (I.wood < w) { this.toast(pid, 'nowood', {}, 'bad'); return false; } I.gold -= g; I.wood -= w; this.emit({ k: 'coin', to: pid }); return true; };
    if (c === 'war') return this.startWar(p, cap);
    if (c === 'dock') { if (this.g.step === 2 && cap === 0) this.advance(3); else if (this.g.step === 4 && cap === 0) this.advance(5); this.offers(p, cap); return; }
    if (c === 'buy' && PRICES[a]) { const n = clamp(Math.min(b | 0, Math.floor(s.st.cap - I[a])), 0, 500), k = PRICES[a]; const m2 = Math.min(n, Math.floor(I.gold / k)); if (m2 > 0 && pay(m2 * k)) I[a] += m2; return; }
    if (c === 'goods') { const pr = goodsPrice(cap, this.t); if (a === 'buy') { const n = Math.min(b | 0, Math.floor(I.gold / pr), Math.floor(s.st.cap - I.goods)); if (n > 0 && pay(n * pr)) I.goods += n; } else { const n = Math.min(b | 0, I.goods); if (n > 0) { I.goods -= n; I.gold += Math.round(n * pr * 0.94); this.emit({ k: 'coin', to: pid }); } } return; }
    if (c === 'recruit') { const n = Math.min(clamp(a | 0, 1, 40), s.st.crew - s.crew, Math.floor(I.gold / 12)); if (n > 0 && pay(n * 12)) s.crew += n; return; }
    if (c === 'mend') { const br = s.broken.filter(Boolean).length, cost = Math.ceil((s.max - s.hull) * 0.25 + (1 - s.rig) * 30 + br * 10); if (cost && pay(Math.min(cost, Math.max(I.gold, 0)))) { s.hull = s.max; s.rig = 1; s.broken = []; this.refit(s); } return; }
    if (c === 'mod' && MODULES[a]) { if (pay(MODULES[a].gold, MODULES[a].wood)) s.spare[a] = (s.spare[a] || 0) + 1; return; }
    if (c === 'sell' && MODULES[a] && s.spare[a] > 0) { s.spare[a]--; I.gold += Math.round(MODULES[a].gold * 0.5); this.emit({ k: 'coin', to: pid }); return; }
    if (c === 'ship') { const n = a | 0; if (n <= 0 || n > 3 || n === s.cls) return; const cost = Math.max(0, CLASSES[n].price - Math.round(CLASSES[s.cls].price * 0.6)); if (!pay(cost)) return; s.fit.forEach((m2) => { if (m2) s.spare[m2] = (s.spare[m2] || 0) + 1; }); s.cls = n; s.fit = new Array(slotCount(n)).fill(0); s.broken = []; s.max = CLASSES[n].hp; s.hull = s.max; s.rig = 1; this.autoFit(s); this.refit(s); return; }
    if (c === 'fort') { if (this.g.own[cap] === 0 && cap && this.g.fort[cap] < 3 && pay(220 * (1 + this.g.fort[cap]), 20)) { this.g.fort[cap]++; this.clearFort(cap); this.wakeFort(cap); this.story(); } return; }
    if (c === 'quest') { const q = p.offers?.[a | 0]; if (q && !q.taken && p.r.quests.length < 3) { q.taken = 1; this.takeQuest(p, q); } return; }
    void d;
  }
  autoFit(s) { const n = slotCount(s.cls); for (const m of ['cannon', 'heavy', 'mast', 'hold', 'quarters', 'mortar', 'workshop', 'chaser', 'ram', 'armor']) for (let i = 0; i < n && s.spare[m] > 0; i++) { if (s.fit[i] || !fits(s.cls, i, m)) continue; if (m === 'cannon' || m === 'heavy' || m === 'armor') { const o = i % 3 === 0 ? i + 2 : i - 2; if (i % 3 === 2) continue; s.fit[i] = m; s.spare[m]--; if (s.spare[m] > 0 && !s.fit[o]) { s.fit[o] = m; s.spare[m]--; } } else { s.fit[i] = m; s.spare[m]--; } } }
  cmdFit(p, i, mod) {
    const s = p.ship; if (i < 0 || i >= slotCount(s.cls)) return; if (this.portAt(s) < 0 && !this.calm(p)) { this.toast(p.pid, 'nofit', {}, 'bad'); return; }
    if (mod && (!MODULES[mod] || !fits(s.cls, i, mod) || !(s.spare[mod] > 0))) return;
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
  escorts(pid) { return [...this.ships.values()].filter((o) => o.owner === pid && !o.dead); }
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
    if (q.t === 'bounty') { for (let n = 0; n < 40; n++) { const a = rnd() * TAU, d = 330 + rnd() * 260, x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d; if (this.world.shore(x, z).d > 28 && Math.hypot(x, z) > 520 && Math.hypot(x, z) < 2650) { q.x = x; q.z = z; break; } } if (q.x === undefined) return; }
    if (q.t === 'hunt') { const a = rnd() * TAU; q.x = clamp(s.x + Math.sin(a) * 420, -2500, 2500); q.z = clamp(s.z + Math.cos(a) * 420, -2500, 2500); }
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
    if (!p.r.quests.includes(q)) return; p.r.quests = p.r.quests.filter((x) => x !== q); if (p.ship) this.give(p.ship, { gold: q.g }); this.toast(p.pid, 'quest', { g: q.g }, 'good'); this.emit({ k: 'coin', to: p.pid });
    for (const o of this.near(p.ship.x, p.ship.z, 350)) if (o !== p && !o.aboard) { this.give(o.ship, { gold: Math.round(q.g / 2) }); this.toast(o.pid, 'quest', { g: Math.round(q.g / 2) }, 'good'); }
  }
  find(o, p) { if (this.g.found.includes(o.id)) return; this.g.found.push(o.id); this.emit({ k: 'found', id: o.id, n: p.r.name }); this.story(); if (p.ship && o.cap === undefined) this.give(p.ship, { gold: 10 }); }

  // ---------------------------------------------------------------- main step
  step(dt = STEP) {
    if (!this.players.size) return; this.g.t += dt; const env = {};
    for (const s of this.ships.values()) {
      s.px = s.x; s.pz = s.z; s.prot = s.rot; for (let i = 0; i < 4; i++) if (s.rl[i] > 0) s.rl[i] -= dt; if (s.ml > 0) s.ml -= dt; if (s.bump > 0) s.bump -= dt; s.slow = Math.min(1, s.slow + dt * 0.3);
      if (s.pid) this.stepPlayerShip(s, dt); else if (!s.dead && s.ai) this.stepAI(s, dt);
      if (s.dead) { s.vx *= 1 - dt; s.vz *= 1 - dt; s.x += s.vx * dt; s.z += s.vz * dt; continue; } if (s.cls === TOWER || !this.ships.has(s.id)) continue;
      const k = ((s.x / 60) | 0) + '_' + ((s.z / 60) | 0), e = env[k] || (env[k] = this.env(s.x, s.z));
      const hit = stepShip(s, s, s.st, e, this.world, dt);
      if (hit > 5 && s.bump <= 0) { s.bump = 1.2; this.emit({ k: 'crash', x: s.x, z: s.z, s: s.id }); if (!s.ai) this.damage(s, (hit - 4) * 1.8, null); }
      if (s.ai && s.hull < s.max && this.t - (s.hurt || 0) > 25 && !s.white) s.hull = Math.min(s.max, s.hull + dt * 2);
    }
    this.collide(dt); this.stepBalls(dt); for (const m of [...this.mons.values()]) this.stepMonster(m, dt);
    for (const q of this.slams) if ((q.t -= dt) <= 0) for (const s of this.ships.values()) if (!s.dead && s.cls !== TOWER && dist(s, q) < q.r + CLASSES[s.cls].len * 0.18) { this.damage(s, q.d, null); s.slow = 0.35; s.w += (rnd() - 0.5) * 0.8; this.emit({ k: 'bite', x: q.x, z: q.z, s: s.id }); }
    this.slams = this.slams.filter((q) => q.t > 0);
    for (const p of this.players.values()) this.stepAct(p, dt);
    this.stepWar(dt);
    if ((this.slow += dt) > 0.5) {
      this.slow = 0; this.populate(); this.stepStory();
      for (const p of this.players.values()) { this.stepQuests(p); const s = p.ship; if (!s || s.dead) continue; const q = this.world.shore(s.x, s.z); if (q.o && !q.o.rock && q.d < 70) this.find(q.o, p); const z = this.world.zone(s.x, s.z); if (z !== p.zone) { p.zone = z; this.emit({ k: 'zone', to: p.pid, z }); } }
      this.inc = (this.inc || 0) + 0.5; if (this.inc >= 60) { this.inc = 0; let g = 0; this.g.own.forEach((f, i) => { if (f === 0 && i) g += 5 + 3 * this.world.tier[i]; }); if (g) for (const p of this.players.values()) if (p.ship && !p.aboard && !p.ship.dead) { p.ship.inv.gold += g; this.toast(p.pid, 'income', { g }); } }
    }
  }
  collide(dt) {
    const L = [...this.ships.values()].filter((s) => !s.dead && s.cls !== TOWER);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], A = CLASSES[a.cls], B = CLASSES[b.cls], R = (A.len + B.len) * 0.5; if (Math.abs(a.x - b.x) > R || Math.abs(a.z - b.z) > R || dist(a, b) > R) continue;
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
        const ax = a.x + Math.sin(a.rot) * A.len * 0.31 * u, az = a.z + Math.cos(a.rot) * A.len * 0.31 * u, bx = b.x + Math.sin(b.rot) * B.len * 0.31 * v, bz = b.z + Math.cos(b.rot) * B.len * 0.31 * v;
        const dx = ax - bx, dz = az - bz, d = Math.hypot(dx, dz) || 0.01, m = (A.beam + B.beam) * 0.5; if (d >= m) continue;
        const nx = dx / d, nz = dz / d, p = m - d, ma = A.hp / (A.hp + B.hp), rv = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        a.x += nx * p * (1 - ma) * 0.5; a.z += nz * p * (1 - ma) * 0.5; b.x -= nx * p * ma * 0.5; b.z -= nz * p * ma * 0.5;
        if (rv < 0) { a.vx -= nx * rv * (1 - ma); a.vz -= nz * rv * (1 - ma); b.vx += nx * rv * ma; b.vz += nz * rv * ma; }
        if (rv < -4.5 && a.bump <= 0 && b.bump <= 0) {
          a.bump = b.bump = 1.4; const F = -rv * 1.5, ra = u === 1 && a.st.ram, rb = v === 1 && b.st.ram; this.emit({ k: 'crash', x: ax, z: az, s: a.id });
          if (a.owner && (a.owner === b.pid || a.owner === b.owner) || (b.owner && b.owner === a.pid) || (a.pid && b.pid)) continue;
          this.damage(b, F * (ra ? 4.5 : 1) * (0.6 + ma), a); this.damage(a, F * (rb ? 4.5 : ra ? 0.1 : 1) * (1.6 - ma), b);
        }
      }
    }
    void dt;
  }

  // What one player needs to know about themselves and their ship
  priv(p) {
    const s = p.ship, I = s.inv || {}, r1 = (v) => Math.round(v * 10) / 10; const cap = this.players.get(s.pid) || p;
    return {
      sid: s.id, dead: s.dead ? 1 : 0, hull: Math.round(s.hull), max: s.max, rig: Math.round(s.rig * 100), crew: s.crew, mcrew: s.st.crew, cap: s.st.cap,
      food: Math.ceil(I.food), water: Math.ceil(I.water), wood: I.wood, shot: I.shot, gold: I.gold, goods: I.goods, spare: s.spare, rl: s.rl.map((v) => r1(Math.max(0, v))), ml: r1(Math.max(0, s.ml)), ammo: p.ammo,
      rep: p.r.rep, quests: p.r.quests, maps: p.r.maps, prompt: this.prompt(p), act: p.act && { k: p.act.k, p: Math.round((p.act.t / p.act.T) * 100) / 100, id: p.act.id }, offers: p.offers || null, port: this.portAt(s), foe: cap.foe || 0, fixing: s.fixing || 0, aboard: p.aboard || '', helm: s.helm === p.pid ? 1 : 0, gunner: s.gunner === p.pid ? 1 : 0,
      esc: this.escorts(p.pid).map((e) => ({ id: e.id, n: e.name, c: e.cls, h: Math.round((e.hull / e.max) * 100) })), calm: this.calm(p) ? 1 : 0, safe: s.safe > 0 ? 1 : 0,
    };
  }
}
