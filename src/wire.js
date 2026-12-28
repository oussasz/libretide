// What travels between a world and the captains in it. Used by the browser and by the server.
import { wrap, clamp } from './core.js';
import { views, walkMeta } from './realm.js';

export const PROTO = 5; // raise it when an old page can no longer talk to a new server
export const SEE = 980; // ships and beasts are sent from this far, where the haze still hides them
export const FEET = 520; // people ashore
export const NEAR = 480; // sounds, hits and splashes
export const POS = new Set(['fire', 'hit', 'gnd', 'boom', 'crash', 'slam', 'bite', 'charge', 'white', 'board', 'shard', 'cross', 'crowned', 'ram', 'anchor', 'scrape', 'flame', 'step', 'built']);

// everything a captain needs to see the world for the first time
export const welcome = (sim, pid, x) => ({ k: 'welcome', seed: sim.g.seed, t: sim.t, story: sim.storyState(), ships: [...sim.ships.values()].map((s) => sim.metaOf(s)), mons: [...sim.mons.values()].map((o) => sim.monMeta(o)), items: [...sim.items.values()].map((i) => ({ id: i.id, t: i.t, x: i.x, z: i.z })), isl: views(sim), walk: [...sim.players.values()].filter((p) => p.foot).map(walkMeta), me: sim.priv(sim.players.get(pid)), ...x });
export const captains = (sim) => [...sim.players.values()].map((p) => ({ pid: p.pid, n: p.r.name, c: p.r.color, fl: p.r.flag || '', av: p.r.av, x: Math.round(p.ship.x), z: Math.round(p.ship.z), sid: p.ship.id, cls: p.ship.cls, ab: p.aboard || '' }));
// the part of the news one captain is allowed to hear
export const newsFor = (E, pid, s) => E.filter((e) => (!e.to || e.to === pid) && !(s && POS.has(e.k) && Math.hypot(e.x - s.x, e.z - s.z) > NEAR));

// ---------------------------------------------------------------- snapshot codec
export function encodeSnap(sim, me) {
  const S = [], M = [], W = [], c = me.foot || me.ship, own = me.ship; for (const p of sim.players.values()) if (p.foot && Math.hypot(p.foot.x - c.x, p.foot.z - c.z) < FEET) W.push(p.foot);
  for (const s of sim.ships.values()) if (s === own || Math.hypot(s.x - c.x, s.z - c.z) < SEE) S.push(s);
  for (const m of sim.mons.values()) if (Math.hypot(m.x - c.x, m.z - c.z) < SEE) M.push(m);
  const b = new ArrayBuffer(14 + S.length * 17 + M.length * 11 + W.length * 20), d = new DataView(b); let o = 0;
  d.setUint8(o, 1); d.setFloat64(1, sim.t); d.setUint16(9, S.length); d.setUint16(11, M.length); o = 13;
  for (const s of S) {
    const sn = Math.sin(s.rot), cs = Math.cos(s.rot), f = s.vx * sn + s.vz * cs, l = s.vx * cs - s.vz * sn;
    d.setUint16(o, s.id); d.setInt16(o + 2, s.x * 6); d.setInt16(o + 4, s.z * 6); d.setInt16(o + 6, wrap(s.rot) * 10000); d.setInt8(o + 8, clamp(f * 3.5, -127, 127)); d.setInt8(o + 9, clamp(l * 3.5, -127, 127)); d.setInt8(o + 10, clamp(s.w * 60, -127, 127));
    d.setInt8(o + 11, s.sail); d.setUint8(o + 12, (s.white ? 1 : 0) | (s.dead ? 2 : 0) | (s.fixing ? 4 : 0) | (s.safe > 0 ? 8 : 0) | (s.ank ? 16 : 0)); d.setUint8(o + 13, clamp(Math.ceil((s.hull / s.max) * 250), 0, 250)); d.setUint8(o + 14, s.rig * 250); d.setUint8(o + 15, Math.min(255, s.crew)); d.setInt8(o + 16, s.turn * 100); o += 17;
  }
  for (const m of M) { d.setUint16(o, m.id); d.setInt16(o + 2, m.x * 6); d.setInt16(o + 4, m.z * 6); d.setInt16(o + 6, wrap(m.rot) * 10000); d.setUint8(o + 8, m.st); d.setUint8(o + 9, clamp((m.hp / m.max) * 250, 0, 250)); d.setUint8(o + 10, 0); o += 11; }
  d.setUint8(o++, W.length); for (const w of W) { d.setUint16(o, w.id); d.setFloat32(o + 2, w.x); d.setFloat32(o + 6, w.z); d.setInt16(o + 10, clamp(w.y * 200, -32000, 32000)); d.setInt16(o + 12, wrap(w.rot) * 10000); d.setUint8(o + 14, w.st); d.setInt8(o + 15, clamp(w.vx * 12, -127, 127)); d.setInt8(o + 16, clamp(w.vz * 12, -127, 127)); d.setInt8(o + 17, clamp(w.vy * 8, -127, 127)); d.setUint8(o + 18, Math.min(255, w.t * 50)); d.setUint8(o + 19, w.act | 0); o += 20; }
  return b;
}
export function decodeSnap(b) {
  const d = new DataView(b), r = { t: d.getFloat64(1), S: [], M: [], W: [] }, ns = d.getUint16(9), nm = d.getUint16(11); let o = 13;
  for (let i = 0; i < ns; i++, o += 17) {
    const rot = d.getInt16(o + 6) / 10000, f = d.getInt8(o + 8) / 3.5, l = d.getInt8(o + 9) / 3.5, sn = Math.sin(rot), cs = Math.cos(rot), fl = d.getUint8(o + 12);
    r.S.push({ id: d.getUint16(o), x: d.getInt16(o + 2) / 6, z: d.getInt16(o + 4) / 6, rot, vx: f * sn + l * cs, vz: f * cs - l * sn, w: d.getInt8(o + 10) / 60, sail: d.getInt8(o + 11), white: fl & 1, dead: fl & 2, fixing: fl & 4, safe: fl & 8, ank: fl & 16, hull: d.getUint8(o + 13) / 250, rig: d.getUint8(o + 14) / 250, crew: d.getUint8(o + 15), turn: d.getInt8(o + 16) / 100 });
  }
  for (let i = 0; i < nm; i++, o += 11) r.M.push({ id: d.getUint16(o), x: d.getInt16(o + 2) / 6, z: d.getInt16(o + 4) / 6, rot: d.getInt16(o + 6) / 10000, st: d.getUint8(o + 8), hp: d.getUint8(o + 9) / 250 });
  const nw = d.getUint8(o++); for (let i = 0; i < nw; i++, o += 20) r.W.push({ id: d.getUint16(o), x: d.getFloat32(o + 2), z: d.getFloat32(o + 6), y: d.getInt16(o + 10) / 200, rot: d.getInt16(o + 12) / 10000, st: d.getUint8(o + 14), vx: d.getInt8(o + 15) / 12, vz: d.getInt8(o + 16) / 12, vy: d.getInt8(o + 17) / 8, t: d.getUint8(o + 18) / 50, act: d.getUint8(o + 19) });
  return r;
}
