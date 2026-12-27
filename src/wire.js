// What travels between a world and the captains in it. Used by the browser and by the server.
import { wrap, clamp } from './core.js';

export const PROTO = 4; // raise it when an old page can no longer talk to a new server
export const SEE = 980; // ships and beasts are sent from this far, where the haze still hides them
export const NEAR = 480; // sounds, hits and splashes
export const POS = new Set(['fire', 'hit', 'gnd', 'boom', 'crash', 'slam', 'bite', 'charge', 'white', 'board', 'shard', 'cross', 'crowned', 'ram', 'anchor', 'scrape', 'flame']);

// everything a captain needs to see the world for the first time
export const welcome = (sim, pid, x) => ({ k: 'welcome', seed: sim.g.seed, t: sim.t, story: sim.storyState(), ships: [...sim.ships.values()].map((s) => sim.metaOf(s)), mons: [...sim.mons.values()].map((o) => sim.monMeta(o)), items: [...sim.items.values()].map((i) => ({ id: i.id, t: i.t, x: i.x, z: i.z })), me: sim.priv(sim.players.get(pid)), ...x });
export const captains = (sim) => [...sim.players.values()].map((p) => ({ pid: p.pid, n: p.r.name, c: p.r.color, fl: p.r.flag || '', av: p.r.av, x: Math.round(p.ship.x), z: Math.round(p.ship.z), sid: p.ship.id, cls: p.ship.cls, ab: p.aboard || '' }));
// the part of the news one captain is allowed to hear
export const newsFor = (E, pid, s) => E.filter((e) => (!e.to || e.to === pid) && !(s && POS.has(e.k) && Math.hypot(e.x - s.x, e.z - s.z) > NEAR));

// ---------------------------------------------------------------- snapshot codec
export function encodeSnap(sim, me) {
  const S = [], M = [], c = me.ship;
  for (const s of sim.ships.values()) if (s === c || Math.hypot(s.x - c.x, s.z - c.z) < SEE) S.push(s);
  for (const m of sim.mons.values()) if (Math.hypot(m.x - c.x, m.z - c.z) < SEE) M.push(m);
  const b = new ArrayBuffer(13 + S.length * 17 + M.length * 11), d = new DataView(b); let o = 0;
  d.setUint8(o, 1); d.setFloat64(1, sim.t); d.setUint16(9, S.length); d.setUint16(11, M.length); o = 13;
  for (const s of S) {
    const sn = Math.sin(s.rot), cs = Math.cos(s.rot), f = s.vx * sn + s.vz * cs, l = s.vx * cs - s.vz * sn;
    d.setUint16(o, s.id); d.setInt16(o + 2, s.x * 6); d.setInt16(o + 4, s.z * 6); d.setInt16(o + 6, wrap(s.rot) * 10000); d.setInt8(o + 8, clamp(f * 3.5, -127, 127)); d.setInt8(o + 9, clamp(l * 3.5, -127, 127)); d.setInt8(o + 10, clamp(s.w * 60, -127, 127));
    d.setInt8(o + 11, s.sail); d.setUint8(o + 12, (s.white ? 1 : 0) | (s.dead ? 2 : 0) | (s.fixing ? 4 : 0) | (s.safe > 0 ? 8 : 0) | (s.ank ? 16 : 0)); d.setUint8(o + 13, clamp(Math.ceil((s.hull / s.max) * 250), 0, 250)); d.setUint8(o + 14, s.rig * 250); d.setUint8(o + 15, Math.min(255, s.crew)); d.setInt8(o + 16, s.turn * 100); o += 17;
  }
  for (const m of M) { d.setUint16(o, m.id); d.setInt16(o + 2, m.x * 6); d.setInt16(o + 4, m.z * 6); d.setInt16(o + 6, wrap(m.rot) * 10000); d.setUint8(o + 8, m.st); d.setUint8(o + 9, clamp((m.hp / m.max) * 250, 0, 250)); d.setUint8(o + 10, 0); o += 11; }
  return b;
}
export function decodeSnap(b) {
  const d = new DataView(b), r = { t: d.getFloat64(1), S: [], M: [] }, ns = d.getUint16(9), nm = d.getUint16(11); let o = 13;
  for (let i = 0; i < ns; i++, o += 17) {
    const rot = d.getInt16(o + 6) / 10000, f = d.getInt8(o + 8) / 3.5, l = d.getInt8(o + 9) / 3.5, sn = Math.sin(rot), cs = Math.cos(rot), fl = d.getUint8(o + 12);
    r.S.push({ id: d.getUint16(o), x: d.getInt16(o + 2) / 6, z: d.getInt16(o + 4) / 6, rot, vx: f * sn + l * cs, vz: f * cs - l * sn, w: d.getInt8(o + 10) / 60, sail: d.getInt8(o + 11), white: fl & 1, dead: fl & 2, fixing: fl & 4, safe: fl & 8, ank: fl & 16, hull: d.getUint8(o + 13) / 250, rig: d.getUint8(o + 14) / 250, crew: d.getUint8(o + 15), turn: d.getInt8(o + 16) / 100 });
  }
  for (let i = 0; i < nm; i++, o += 11) r.M.push({ id: d.getUint16(o), x: d.getInt16(o + 2) / 6, z: d.getInt16(o + 4) / 6, rot: d.getInt16(o + 6) / 10000, st: d.getUint8(o + 8), hp: d.getUint8(o + 9) / 250 });
  return r;
}
