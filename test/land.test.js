// People ashore: getting off the ship, walking, climbing, claiming, gathering, building.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, newWorld, STEP } from '../src/sim.js';
import { World } from '../src/core.js';
import { Land, FT, BUILD, walker, stepWalker, buildCost, topOf, DECKH } from '../src/land.js';
import { DECK } from './deckh.js';
import { encodeSnap, decodeSnap, welcome } from '../src/wire.js';

const run = (s, sec, f) => { for (let i = 0; i < sec / STEP; i++) { f?.(i); s.step(); } };
const isleOf = (s) => s.world.islands.find((o) => !o.rock && o.cap === undefined && !o.lm && o.biome === 0 && o.r > 45);
function mk(names = ['a']) {
  const g = newWorld('t', 77); g.step = 5; const s = new Sim(g), P = names.map((n, i) => s.addPlayer(n, n.toUpperCase(), i)), o = isleOf(s);
  P.forEach((p, i) => { const a = 0.6 + i * 0.35, e = s.world.edge(o, o.x + Math.sin(a), o.z + Math.cos(a)) + 14; Object.assign(p.ship, { x: o.x + Math.sin(a) * e, z: o.z + Math.cos(a) * e, rot: a + Math.PI / 2, vx: 0, vz: 0 }); p.r.s.inv.stone = 0; }); s.populate = () => {}; for (const q of [...s.ships.values()]) if (q.ai) s.dropShip(q); return { g, s, P, o };
}
function walkTo(s, p, x, z, sec = 60, near = 1.5) { let j = 1; for (let i = 0; i < sec / STEP; i++) { const w = p.foot; if (!w) return false; const d = Math.hypot(x - w.x, z - w.z); if (d < near) { s.setInput(p.pid, {}); return true; } if (i % 40 === 39) j++; s.setInput(p.pid, { wx: (x - w.x) / d, wz: (z - w.z) / d, run: d > 6 ? 1 : 0, j }); s.step(); } s.setInput(p.pid, {}); return false; }
function flat(s, o, k) { for (let i = 0; i < 4000; i++) { const a = i * 2.4, d = Math.sqrt(i / 4000) * o.r * 0.9, x = o.x + Math.sin(a) * d, z = o.z + Math.cos(a) * d; if (!s.land.why(o, k, x, z, 1)) return [x, z]; } return null; }
const put = (p, s, o, x, z) => Object.assign(p.foot, { x, z, y: s.land.top(o, x, z), st: FT.WALK, t: 0, vx: 0, vy: 0, vz: 0 });

test('the deck people run over is the deck that is drawn', () => { assert.ok(DECKH.every((h, i) => i === 4 || Math.abs(h - DECK[i]) < 0.12)); });
test('walking: no island throws anyone through the ground or off the world', () => {
  const w = new World(5), L = new Land(w), C = {}; let r = 7; const R = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (const o of w.islands.filter((q) => q.cap === undefined).slice(0, 90)) { const a = R() * 6.28, e = w.edge(o, o.x + Math.sin(a), o.z + Math.cos(a)) + 8, p = walker(1, 'a', o.x + Math.sin(a) * e, 0, o.z + Math.cos(a) * e, a + Math.PI); p.st = FT.SWIM; let t = a + Math.PI, j = 0; for (let i = 0; i < 900; i++) { if (i % 90 === 0) { if (i > 200) t = R() * 6.28; if (R() < 0.4) j++; } stepWalker(p, { wx: Math.sin(t), wz: Math.cos(t), run: i % 200 < 120, j }, L, STEP); C[p.st] = 1; assert.ok(Number.isFinite(p.x + p.y + p.z + p.vx + p.rot)); assert.ok(p.y < 90 && p.y > -6); if (p.st === FT.WALK) assert.ok(p.y > L.top(w.shore(p.x, p.z).o, p.x, p.z) - 1.2, 'under the ground'); } }
  for (const k of [FT.WALK, FT.AIR, FT.CLIMB, FT.SWIM, FT.PULL]) assert.ok(C[k], 'never saw state ' + k);
});
test('from the wheel to the beach and back, without a jump cut', () => {
  const { s, P: [p] } = mk(), sh = p.ship; assert.ok(s.priv(p).land); s.cmd('a', ['land']); assert.ok(p.foot); const o = isleOf(s), seen = new Set(); let far = 0;
  run(s, 25, () => { const w = p.foot, x = w.x, y = w.y, z = w.z; seen.add(w.st); const d = Math.hypot(o.x - w.x, o.z - w.z); s.setInput('a', { wx: (o.x - w.x) / d, wz: (o.z - w.z) / d, run: 1, sail: 3, turn: 1 }); void x; void y; void z; far = Math.max(far, Math.hypot(w.x - w.px, w.y - w.py, w.z - w.pz)); });
  assert.ok(far < 0.65, 'he jumped ' + far); assert.ok(seen.has(FT.LEAVE) && seen.has(FT.AIR) && seen.has(FT.WALK)); assert.ok(s.world.shore(p.foot.x, p.foot.z).d < 0, 'he is on land'); assert.ok(Math.hypot(sh.vx, sh.vz) < 0.8, 'the ship waits'); assert.ok(sh.ank && sh.safe > 0);
  s.cmd('a', ['board', 1, 'loot']); s.cmd('a', ['buy', 'food', 5]); s.setInput('a', {}); Object.assign(p.foot, { x: sh.x + Math.sin(sh.rot + 1.57) * 4, z: sh.z + Math.cos(sh.rot + 1.57) * 4, y: 0, st: FT.SWIM }); s.step(); assert.equal(s.priv(p).prompt?.k, 'aboard'); s.cmd('a', ['act']); run(s, 4); assert.equal(p.foot, null); s.setInput('a', { sail: 3 }); run(s, 3); assert.ok(Math.hypot(sh.vx, sh.vz) > 1);
});
test('claim, gather, build, raise, and nobody else can', () => {
  const { g, s, P: [p, q], o } = mk(['a', 'b']); for (const c of ['a', 'b']) s.cmd(c, ['land']); run(s, 2.5); const at = flat(s, o, 1); assert.ok(at, 'no room for a house'); put(p, s, o, at[0] + 5, at[1]); put(q, s, o, at[0] - 5, at[1]);
  s.cmd('a', ['build', 1, at[0], at[1], 1]); assert.ok(!g.isl[o.id]?.b.length, 'not his yet'); s.cmd('a', ['claim']); const I = g.isl[o.id]; assert.equal(I.by, 'a'); s.cmd('b', ['claim']); assert.equal(I.by, 'a'); s.step();
  const t = s.land.plants(o).l.find((v) => (v.k === 0 || v.k === 1) && !s.land.why(o, 4, v.x, v.z, 0) === false && Math.abs(s.land.ground(o, v.x + 1, v.z) - s.land.ground(o, v.x, v.z)) < 0.5) || s.land.plants(o).l.find((v) => v.k < 2); put(p, s, o, t.x + 1, t.z); p.foot.rot = -Math.PI / 2; assert.equal(s.priv(p).prompt?.k, 'chop'); s.cmd('a', ['act']); run(s, 3.4); assert.ok(I.st.wood > 3, 'wood ' + I.st.wood); assert.equal(Object.keys(I.cut).length, 1);
  I.st.wood = I.st.stone = 80; put(p, s, o, at[0] + 6, at[1]); const c = buildCost(1); s.cmd('b', ['build', 1, at[0], at[1], 1]); assert.equal(I.b.length, 0); s.cmd('a', ['build', 1, at[0], at[1], 1]); assert.equal(I.b.length, 1, 'built'); assert.equal(I.st.wood, 80 - c.wood); s.cmd('a', ['build', 1, at[0], at[1], 1]); assert.equal(I.b.length, 1, 'not twice in one place');
  s.cmd('a', ['raise', 0]); assert.equal(I.b[0].l, 1, 'still being built'); run(s, 9); s.cmd('b', ['raise', 0]); s.cmd('b', ['raze', 0]); assert.equal(I.b.length, 1); s.cmd('a', ['raise', 0]); assert.equal(I.b[0].l, 2);
  assert.ok(topOf(I.b[0], I.b[0].x, I.b[0].z) > I.b[0].y + 5, 'a roof to stand on'); run(s, 75); assert.ok(I.st.gold > 0, 'rent'); const wood = p.ship.inv.wood; s.cmd('a', ['haul', 'wood', 5]); assert.equal(p.ship.inv.wood, wood + 5); s.cmd('a', ['haul', 'wood', -5]); assert.equal(p.ship.inv.wood, wood);
  for (const bad of [['build', 9, 0, 0, 0], ['build', 1, NaN, 0, 0], ['build', 1.5, at[0], at[1], 0], ['build', '__proto__', at[0], at[1], 0], ['build', 1, 'x', {}, []], ['raise', -1], ['raise', 'a'], ['raze', 99], ['haul', '__proto__', 5], ['haul', 'wood', 1e99], ['haul', 'by', 1], ['haul', 'wood', null], ['claim', {}], ['land'], ['land', 4]]) s.cmd('a', bad); assert.ok(Object.values(I.st).every((v) => Number.isFinite(v) && v >= 0) && Object.values(p.ship.inv).every((v) => Number.isFinite(v) && v >= 0));
  s.setInput('a', { wx: 'x', wz: 1e9, j: -4, run: 1 }); run(s, 1); assert.ok(Number.isFinite(p.foot.x)); s.setInput('a', {}); put(p, s, o, at[0] + 6, at[1]); const n = I.b.length; s.cmd('a', ['raze', 0]); assert.equal(I.b.length, n - 1);
});
test('a dock stands in the water and mends your ship; a tower guards it', () => {
  const { g, s, P: [p], o } = mk(); s.cmd('a', ['land']); run(s, 2.5); const sh = p.ship, a = Math.atan2(sh.x - o.x, sh.z - o.z); let at = null; for (let i = 0; i < 40 && !at; i++) { const t = a + (i % 2 ? 1 : -1) * i * 0.02, e = s.world.edge(o, o.x + Math.sin(t), o.z + Math.cos(t)) - 1, x = o.x + Math.sin(t) * e, z = o.z + Math.cos(t) * e; if (!s.land.why(o, 0, x, z, t)) at = [x, z, t]; } assert.ok(at);
  const e = s.world.edge(o, at[0], at[1]) - 6; put(p, s, o, o.x + Math.sin(at[2]) * e, o.z + Math.cos(at[2]) * e); s.cmd('a', ['claim']); const I = g.isl[o.id]; assert.ok(I?.by); I.st.wood = I.st.stone = 80; s.step(); p.foot.st = FT.WALK; s.cmd('a', ['build', 0, ...at]); assert.equal(I.b.length, 1); sh.hull = 50; run(s, 40); assert.ok(sh.hull > 60, 'hull ' + sh.hull);
  const q = flat(s, o, 4); I.b.push({ k: 4, x: q[0], z: q[1], a: 0, y: s.land.spot(o, 4, q[0], q[1], 0).y, l: 1, at: 0 }); const foe = s.npc({ cls: 0, fac: 3, x: sh.x + 40, z: sh.z, mode: 'still' }); foe.angry.add('a'); let shots = 0; const E = s.emit.bind(s); s.emit = (v) => { if (v.k === 'fire' && v.id === 0) shots++; E(v); }; run(s, 14); assert.ok(shots >= 2, 'shots ' + shots); assert.ok(foe.hull < foe.max || foe.dead, 'the tower hits');
});
test('islands are kept, old saves open, and everyone is told', () => {
  const { g, s, P: [p, q], o } = mk(['a', 'b']); s.cmd('a', ['land']); run(s, 3); s.setInput('a', {}); put(p, s, o, o.x, o.z); s.cmd('a', ['claim']); assert.ok(g.isl[o.id].by); s.step(); const d = decodeSnap(encodeSnap(s, q)); assert.equal(d.W.length, 1); assert.ok(Math.abs(d.W[0].x - p.foot.x) < 0.01 && Math.abs(d.W[0].y - p.foot.y) < 0.02); const W = JSON.parse(JSON.stringify(welcome(s, 'b', {}))); assert.equal(W.isl[o.id].by, 'a'); assert.equal(W.isl[o.id].st, undefined, 'the store is nobody else’s business'); assert.equal(W.walk[0].pid, 'a');
  s.removePlayer('a'); const back = new Sim(JSON.parse(JSON.stringify(s.save()))); assert.equal(back.g.isl[o.id].by, 'a'); assert.ok(!back.addPlayer('a', 'A', 0).foot);
  const old = newWorld('o', 77); old.players.a = JSON.parse(JSON.stringify(g.players.a)); delete old.players.a.s.inv.stone; delete old.isl; const S2 = new Sim(old), a2 = S2.addPlayer('a', 'A', 0); assert.equal(a2.ship.inv.stone, 0); run(S2, 2); assert.ok(S2.priv(a2).sid);
});
