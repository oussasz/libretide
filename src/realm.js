// Captains ashore: getting off the ship, claiming an island, gathering, building. The rules only; walking itself is in land.js.
import { clamp, dist, TAU } from './core.js';
import { FT, PL, BUILD, TOP_LVL, MAX_BUILD, Land, walker, stepWalker, stepDeck, hullGap, sideOf, buildCost, rankIsle, richOf } from './land.js';

const rnd = Math.random, REGROW = 900, KEEP = 1e12;
export const REACH = 34, MAX_ISLES = 3; // how near the shore the ship must lie; how many islands one captain may hold
const EMPTY = () => ({ by: '', n: '', c: 0, fl: '', f: null, b: [], cut: {}, st: { wood: 0, stone: 0, food: 0, gold: 0 } });
export const claimCost = (n) => n * 300;
export const roomIn = (I) => 80 + I.b.reduce((a, b) => a + (b.k === 3 ? 120 * b.l : 0), 0);
const ours = (S, p, o) => { const I = S.g.isl[o.id]; return I?.by === p.pid ? I : null; };
const holds = (S, pid) => Object.keys(S.g.isl).filter((k) => S.g.isl[k].by === pid);

export function open(S) { S.g.isl ??= {}; for (const k in S.g.isl) { const I = S.g.isl[k]; for (const q in EMPTY()) I[q] ??= EMPTY()[q]; } S.land = new Land(S.world); S.land.S = S.g.isl; S.walkT = 0; }
export const view = (I) => ({ by: I.by, n: I.n, c: I.c, fl: I.fl, f: I.f, b: I.b, cut: I.cut }); // what everyone may know: not what lies in the store
export const views = (S) => Object.fromEntries(Object.entries(S.g.isl).map(([k, I]) => [k, view(I)]));
const tell = (S, id) => S.emit({ k: 'isl', id: +id, s: view(S.g.isl[id]) });
export const walkMeta = (p) => ({ id: p.foot.id, pid: p.pid, n: p.r.name, c: p.r.color, av: p.r.av, sid: p.ship?.id || 0 });
const isle = (S, o) => (S.g.isl[o.id] ||= EMPTY());

// ---------------------------------------------------------------- the ship and the shore
export const ashore = (S, s) => !!s.aboard && s.aboard.some((q) => S.players.get(q)?.foot);
export function canLand(S, p) {
  const s = p.ship; if (!s || s.dead || p.foot || p.mv || s.held || s.auto || p.act) return null; const q = S.world.shore(s.x, s.z), o = q.o; if (!o || o.rock || o.cap !== undefined || q.d > REACH) return null;
  return { id: o.id, slow: Math.hypot(s.vx, s.vz) > 6 ? 1 : 0, by: S.g.isl[o.id]?.by || '' };
}
function land(S, p) {
  const L = canLand(S, p); if (!L || L.slow) return; const s = p.ship, o = S.world.islands[L.id]; if (S.duelOf(p.pid)) return;
  const w = (p.foot = walker(S.id(), p.pid, s.x, 1, s.z, s.rot)); w.st = FT.LEAVE; w.sd = sideOf(s, o.x, o.z); w.y0 = 0; stepDeck(w, s, 0); w.px = w.x; w.py = w.y; w.pz = w.z; w.prot = w.rot; p.inp.wx = p.inp.wz = 0; S.emit({ k: 'w+', m: walkMeta(p) });
}
export function leaveLand(S, p) { if (!p.foot) return; S.emit({ k: 'w-', id: p.foot.id }); p.foot = null; p.act = null; }
function fetchShip(S, p) { // a ship that drifted off, or was lost, comes back to the island her captain stands on
  const s = p.ship, w = p.foot; if (!s || s.dead || w.st === FT.BOARD || w.st === FT.LEAVE || s.pid !== p.pid || dist(s, w) < 150) return; const { o } = S.world.shore(w.x, w.z); if (!o) return; const a = Math.atan2(w.x - o.x, w.z - o.z);
  for (let i = 0; i < 16; i++) { const t = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.39, e = S.world.edge(o, o.x + Math.sin(t), o.z + Math.cos(t)) + 22, x = o.x + Math.sin(t) * e, z = o.z + Math.cos(t) * e; if (S.world.shore(x, z).d > 12 && ![...S.ships.values()].some((q) => q !== s && !q.dead && Math.hypot(q.x - x, q.z - z) < 30)) { s.x = s.px = x; s.z = s.pz = z; s.rot = s.prot = t + TAU / 4; s.vx = s.vz = s.w = 0; S.toast(p.pid, 'shipback', {}, 'good'); return; } }
}

export function stepWalk(S, p, dt) {
  const w = p.foot, s = p.ship; w.px = w.x; w.py = w.y; w.pz = w.z; w.prot = w.rot;
  if (w.st === FT.LEAVE || w.st === FT.BOARD) { if (!s || s.dead) { w.st = FT.AIR; w.t = 0; return; } const b = w.st === FT.BOARD; if (stepDeck(w, s, dt) && b) leaveLand(S, p); else if (!b && w.st === FT.AIR) S.emit({ k: 'step', q: 'leap', x: w.x, z: w.z, id: w.id }); return; }
  const near = [...S.ships.values()].filter((q) => !q.dead && Math.abs(q.x - w.x) < 40 && Math.abs(q.z - w.z) < 40), was = w.st; stepWalker(w, p.inp, S.land, dt, near); if (p.act && w.st !== FT.WORK) p.act = null;
  if (was !== FT.SWIM && w.st === FT.SWIM && w.hit > 2) S.emit({ k: 'step', q: 'splash', x: w.x, z: w.z, id: w.id }); w.hit = 0;
}

// ---------------------------------------------------------------- what is in front of you
export function prompt(S, p) {
  const w = p.foot, s = p.ship; if (!w || w.st === FT.LEAVE || w.st === FT.BOARD || p.act) return null; const { o, d } = S.world.shore(w.x, w.z);
  if (s && !s.dead && s.aboard?.includes(p.pid) && hullGap(s, w.x, w.z) < (w.st === FT.SWIM ? 3.2 : 1.8) && w.y < 2.4 && w.st !== FT.CLIMB) return { k: 'aboard' };
  if (!o || d > 6 || (w.st !== FT.WALK && w.st !== FT.WORK)) return null; if (o.lm && !p.r.lm.includes(o.id) && o.at && Math.hypot(w.x - o.x - o.at.x, w.z - o.z - o.at.z) < o.at.r) return { k: 'look', id: o.id, lm: o.lm };
  if ((p.r.maps.includes(o.id) || p.r.quests.some((x) => x.t === 'dig' && x.isl === o.id)) && Math.hypot(w.x - o.x, w.z - o.z) < o.r * 0.55) return { k: 'digup', id: o.id };
  const fx = Math.sin(w.rot), fz = Math.cos(w.rot), I = S.g.isl[o.id]; let best = null, bd = 9;
  for (const q of new Set([...S.land.around(o, w.x, w.z), ...S.land.around(o, w.x + fx * 1.6, w.z + fz * 1.6)])) { if (I?.cut[q.i]) continue; const x = q.x - w.x, z = q.z - w.z, l = Math.hypot(x, z), g = l - q.r - (q.k === PL.BUSH ? 0.5 : 0); if (g > 1.5 || (l > 0.6 && (x * fx + z * fz) / l < 0.2)) continue; if (Math.abs(q.y - w.y) > 2.4) continue; const v = g - (q.k === PL.BUSH ? 0 : 0.4); if (v < bd) { bd = v; best = q; } }
  if (best) return { k: best.k === PL.BOULDER ? 'mine' : best.k === PL.BUSH ? 'pick' : 'chop', id: best.i }; return null;
}
const TIME = { chop: 3.1, mine: 3.6, pick: 1.4, look: 3, digup: 4 };
export function act(S, p) {
  const P = prompt(S, p), w = p.foot; if (!P || p.act) return; const s = p.ship;
  if (P.k === 'aboard') { w.sd = sideOf(s, w.x, w.z); w.y0 = clamp(w.y, -0.3, 1.5); w.st = FT.BOARD; w.t = 0; w.T = 0; w.vx = w.vy = w.vz = 0; return; }
  const T = TIME[P.k]; if (!T) return; const { o } = S.world.shore(w.x, w.z), t = ['chop', 'mine', 'pick'].includes(P.k) && S.land.plants(o).l[P.id]; if (t) w.rot = Math.atan2(t.x - w.x, t.z - w.z); w.st = FT.WORK; w.act = { chop: 0, mine: 1, pick: 2, look: 2, digup: 1 }[P.k]; w.t = 0; w.vx = w.vz = w.vy = 0; p.act = { k: P.k, id: P.id, o: o.id, t: 0, T, x: w.x, z: w.z };
}
function gain(S, p, o, L) { // to the island's own store, or into the ship's hold when the land is not yours
  const I = ours(S, p, o), got = {}; if (I) { const cap = roomIn(I); for (const k in L) { const n = Math.min(L[k], Math.max(0, cap - I.st[k])); if (n > 0) { I.st[k] += n; got[k] = n; } } } else if (p.ship) Object.assign(got, S.give(p.ship, L, 1)); return got;
}
export function stepAct(S, p, dt) {
  const a = p.act, w = p.foot; a.t += dt; if (a.t < a.T) return; p.act = null; w.st = FT.WALK; w.t = 0; const o = S.world.islands[a.o];
  if (a.k === 'look' || a.k === 'digup') { p.act = { k: a.k === 'look' ? 'search' : 'dig', id: a.id, t: 1e3, T: 1, x: p.ship.x, z: p.ship.z }; const f = p.foot; p.foot = null; S.stepAct(p, 0); p.foot = f; p.act = null; return; }
  const I = isle(S, o), q = S.land.plants(o).l[a.id]; if (!q || I.cut[a.id]) return; I.cut[a.id] = S.t + REGROW; const rich = richOf(o), n = (v, k) => Math.round(v * q.s * (rich === k ? 1.7 : 1)), L = a.k === 'mine' ? { stone: n(8, 'stone') } : a.k === 'pick' ? { food: n(5, 'food') } : { wood: n(q.k === PL.DEAD ? 6 : 9, 'wood') };
  S.emit({ k: 'cut', id: o.id, i: a.id, t: I.cut[a.id], a: w.rot, x: q.x, z: q.z, w: a.k }); S.emit({ k: 'loot', to: p.pid, x: w.x, z: w.z, got: gain(S, p, o, L) }); if (S.g.step === 1) S.advance(2);
}

// ---------------------------------------------------------------- what a captain can say
function near(S, p) { const w = p.foot; if (!w || w.st > FT.AIR && w.st !== FT.WORK) return null; const { o, d } = S.world.shore(w.x, w.z); return o && d < 3 && !o.rock && o.cap === undefined ? o : null; }
function pay(S, p, I, c) { // the store first, then the hold
  const H = p.ship?.inv || {}, all = (k) => I.st[k] + (H[k] || 0); for (const k in c) if (all(k) < c[k]) { S.toast(p.pid, k === 'gold' ? 'poor' : k === 'stone' ? 'nostone' : 'nowood', {}, 'bad'); return false; }
  for (const k in c) { const a = Math.min(I.st[k], c[k]); I.st[k] -= a; if (c[k] > a) H[k] -= c[k] - a; } return true;
}
const num = (v) => typeof v === 'number' && Number.isFinite(v);
export function cmd(S, p, [c, a, b, d, e]) { // true when the word was for us
  if (c === 'land') { land(S, p); return true; }
  if (!['claim', 'build', 'raise', 'raze', 'haul', 'quit'].includes(c)) return false; const o = near(S, p); if (!o || p.act) return true; const w = p.foot, pid = p.pid, I0 = S.g.isl[o.id];
  if (c === 'claim') {
    if (I0?.by) return true; const n = holds(S, pid).length; if (n >= MAX_ISLES) { S.toast(pid, 'maxisles', { n }, 'bad'); return true; } if (S.land.ground(o, w.x, w.z) < 0.9) { S.toast(pid, 'wet', {}, 'bad'); return true; } const g = claimCost(n); if (g && (p.ship?.inv.gold ?? 0) < g) { S.toast(pid, 'poor', {}, 'bad'); return true; } if (g) p.ship.inv.gold -= g;
    const I = isle(S, o), fx = w.x + Math.sin(w.rot) * 1.1, fz = w.z + Math.cos(w.rot) * 1.1; I.by = pid; I.n = p.r.name; I.c = p.r.color; I.fl = p.r.draw || ''; I.f = [r2(fx), r2(fz)]; w.st = FT.WORK; w.act = 3; w.t = 0; tell(S, o.id); S.emit({ k: 'claimed', id: o.id, by: pid, n: I.n, x: fx, z: fz }); S.fame(pid, 30); return true;
  }
  const I = ours(S, p, o); if (!I) return true;
  if (c === 'build') {
    const B = BUILD[a]; if (!Number.isInteger(a) || !B || !num(b) || !num(d) || !num(e) || Math.hypot(b - w.x, d - w.z) > 22) return true; if (I.b.length >= MAX_BUILD) { S.toast(pid, 'manybuilt', {}, 'bad'); return true; }
    const ang = Math.atan2(Math.sin(e), Math.cos(e)), y = S.land.why(o, a, b, d, ang); if (y) { S.toast(pid, 'site_' + y, {}, 'bad'); return true; } const q = S.land.spot(o, a, b, d, ang); if ([...S.players.values()].some((v) => v.foot && S.land.covers(q, v.foot.x, v.foot.z, 0.35))) { S.toast(pid, 'site_man', {}, 'bad'); return true; } if (!pay(S, p, I, buildCost(a))) return true;
    for (const t of S.land.under(o, q)) I.cut[t.i] = KEEP; I.b.push({ k: a, x: r2(q.x), z: r2(q.z), a: r2(q.a), y: r2(q.y), l: 1, at: r2(S.t + B.time) }); w.rot = Math.atan2(q.x - w.x, q.z - w.z); w.st = FT.WORK; w.act = 3; w.t = 0; tell(S, o.id); S.emit({ k: 'built', x: q.x, z: q.z, id: o.id, i: I.b.length - 1 }); S.fame(pid, 6); return true;
  }
  const t = Number.isInteger(a) && a >= 0 ? I.b[a] : null;
  if (c === 'raise') { if (!t || t.l >= TOP_LVL || t.at > S.t || !pay(S, p, I, buildCost(t.k, t.l))) return true; t.l++; t.at = r2(S.t + BUILD[t.k].time); tell(S, o.id); S.emit({ k: 'built', x: t.x, z: t.z, id: o.id, i: a }); S.fame(pid, 6); return true; }
  if (c === 'raze') { if (!t) return true; const back = buildCost(t.k), cap = roomIn(I); for (const k in back) I.st[k] = Math.min(Math.max(cap, I.st[k]), I.st[k] + Math.floor(back[k] / 2)); I.b.splice(a, 1); for (const q of S.land.plants(o).l) if (I.cut[q.i] === KEEP && !I.b.some((v) => S.land.covers(v, q.x, q.z, 1.2))) I.cut[q.i] = S.t + REGROW; tell(S, o.id); return true; }
  if (c === 'haul') { // between the store and the hold: a = what, b = how much, + to the ship, - to the island
    const s = p.ship; if (!s || s.dead || dist(s, w) > 130 || typeof a !== 'string' || !Object.hasOwn(I.st, a) || !num(b)) return true; const n = Math.trunc(clamp(b, -9999, 9999)), H = s.inv, room = a === 'gold' ? 1e9 : Math.floor(s.st.cap - H[a]), k = n > 0 ? Math.min(n, Math.floor(I.st[a]), Math.max(0, room)) : -Math.min(-n, Math.floor(H[a]), Math.max(0, Math.floor(roomIn(I) - I.st[a]))); if (!k) return true; I.st[a] -= k; H[a] += k; S.emit({ k: 'clank', to: pid }); return true;
  }
  if (c === 'quit') { I.by = ''; I.n = ''; I.fl = ''; I.f = null; tell(S, o.id); return true; } return true;
}
const r2 = (v) => Math.round(v * 100) / 100;

// ---------------------------------------------------------------- every half second
export function slow(S, dt) {
  for (const p of S.players.values()) if (p.foot) { fetchShip(S, p); if (p.foot.y < -10 || !Number.isFinite(p.foot.x + p.foot.y + p.foot.z)) { const s = p.ship; Object.assign(p.foot, { x: s.x, y: 0, z: s.z, vx: 0, vy: 0, vz: 0, st: FT.SWIM }); } }
  if ((S.islT = (S.islT || 0) + dt) < 10) return; const T = S.islT / 60; S.islT = 0;
  for (const id in S.g.isl) {
    const I = S.g.isl[id]; let back = 0; for (const i in I.cut) if (I.cut[i] < S.t) { delete I.cut[i]; back = 1; } if (back) tell(S, id); if (!I.by) { if (!I.b.length && !Object.keys(I.cut).length) delete S.g.isl[id]; continue; }
    const rich = richOf(S.world.islands[id]), cap = roomIn(I), up = (k, v) => { if (I.st[k] < cap) I.st[k] = r2(Math.min(cap, I.st[k] + v * T)); }; for (const b of I.b) if (b.at < S.t) { if (b.k === 2) up('food', 5 * b.l * (rich === 'food' ? 1.7 : 1)); if (b.k === 1) up('gold', 3 * b.l * (rich === 'gold' ? 1.7 : 1)); }
    for (const b of I.b) if (b.k === 0 && b.at < S.t) for (const p of S.players.values()) { const s = p.own || p.ship; if (p.pid !== I.by || !s || s.dead || s.pid !== p.pid || dist(s, b) > 42 || S.t - (s.hurt || -99) < 6) continue; s.hull = Math.min(s.max, s.hull + s.max * 0.12 * b.l * T * 6); s.inv.water = Math.min(s.st.cap, s.inv.water + 10 * b.l * T * 6); } // your own dock mends and waters your ship
  }
}
export function stepTowers(S, dt) { // cannon towers keep an eye on the sea for the captain who built them
  if ((S.towT = (S.towT || 0) - dt) > 0) return; S.towT = 0.5;
  for (const id in S.g.isl) { const I = S.g.isl[id], p = I.by && S.players.get(I.by), s = p && (p.own || p.ship); if (!s || s.dead) continue; const o = S.world.islands[id]; if (dist(s, o) > o.r + 260) continue;
    for (const b of I.b) { if (b.k !== 4 || b.at > S.t || (b.rt || 0) > S.t) continue; let t = null, bd = 118; for (const q of S.ships.values()) if (q.ai && !q.dead && !q.white && !q.owner) { const d = dist(q, b); if (d < bd && S.foeOf(q, s)) { bd = d; t = q; } } if (!t) continue; Object.defineProperty(b, 'rt', { value: S.t + 4.6 - b.l * 0.7, writable: true, configurable: true, enumerable: false }); const v = bd / 60, y = b.y + 7.6 + b.l * 0.8, B = [S.ball(s, b.x, y, b.z, t.x + t.vx * v + (rnd() - 0.5) * 4, t.z + t.vz * v + (rnd() - 0.5) * 4, 60, 0, 9 + b.l * 4, 0, 1)]; S.emit({ k: 'fire', id: 0, x: b.x, z: b.z, am: 0, b: B }); } }
}
export const tidy = (S) => { for (const id in S.g.isl) { const I = S.g.isl[id]; if (!I.by && !I.b.length && !Object.keys(I.cut).length) delete S.g.isl[id]; } };

export function priv(S, p) { // what the page needs to draw its buttons
  const w = p.foot, L = w ? null : canLand(S, p), out = { land: L, foot: w ? w.id : 0, isle: null }; if (!w) return out; const { o, d } = S.world.shore(w.x, w.z); if (!o || d > 25 || o.rock || o.cap !== undefined) return out; const I = S.g.isl[o.id], mine = I?.by === p.pid, n = holds(S, p.pid).length;
  out.isle = { id: o.id, by: I?.by || '', n: I?.n || '', rich: richOf(o), claim: !I?.by && n < MAX_ISLES ? claimCost(n) : -1, rank: I ? rankIsle(I.b) : 0 }; if (mine) { out.isle.st = Object.fromEntries(Object.entries(I.st).map(([k, v]) => [k, Math.floor(v)])); out.isle.room = roomIn(I); } return out;
}
