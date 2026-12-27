// Ramming beasts, the anchor, and the edge of the world.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim.js';
import { EDGE } from '../src/core.js';
import { newWorld } from '../src/sim.js';

const start = () => { const g = newWorld('t', 7); g.step = 5; const sim = new Sim(g), s = sim.addPlayer('a', 'Ana', 0).ship; let q; for (let i = 0; i < 4000 && !q; i++) { const x = (Math.random() - 0.5) * 5000, z = (Math.random() - 0.5) * 5000; if (sim.world.shore(x, z).d > 60 && Math.hypot(x, z) > 700) q = { x, z }; } Object.assign(s, { x: q.x, z: q.z, px: q.x, pz: q.z, rot: 0, vx: 0, vz: 0, hull: 9999, max: 9999, safe: 0 }); return { sim, s }; };

test('ramming a shark hurts it, slows the ship a little, and the shark swims off', () => {
  const { sim, s } = start(); s.vz = 11; const m = sim.monster(2, s.x, s.z + 7, {}); const hp = m.hp, h = s.hull;
  for (let k = 0; k < 60 && m.hp === hp; k++) { s.vx = 0; s.vz = 11; sim.step(); }
  assert.ok(m.hp < hp, 'the shark felt it'); assert.ok(s.hull < h, 'so did the hull'); assert.ok(m.flee > sim.t, 'and it runs');
});
test('an anchored ship stops, and a lifted anchor lets her go', () => {
  const { sim, s } = start(), p = sim.players.get('a'); s.vz = 10; Object.assign(p.inp, { anc: 1, sail: 3 }); for (let k = 0; k < 300; k++) sim.step();
  assert.ok(Math.hypot(s.vx, s.vz) < 0.6, 'she lies still'); assert.equal(s.ank, 1); Object.assign(p.inp, { anc: 0, sail: 3 }); for (let k = 0; k < 300; k++) sim.step(); assert.ok(Math.hypot(s.vx, s.vz) > 4, 'and sails again');
});
test('without a hand on the sails she slows down and stops', () => {
  const { sim, s } = start(), p = sim.players.get('a'); p.inp.sail = 0; s.vz = 12; for (let k = 0; k < 360; k++) sim.step(); assert.ok(Math.hypot(s.vx, s.vz) < 0.8);
});
test('the edge of the world turns a ship round and never pushes her sideways', () => {
  const { sim, s } = start(), p = sim.players.get('a'); s.x = s.px = 0; s.z = s.pz = EDGE + 5; s.rot = 0.6; p.inp.sail = 3; let slip = 0;
  for (let k = 0; k < 900; k++) { const x = s.x, z = s.z; sim.step(); const mx = s.x - x, mz = s.z - z; slip = Math.max(slip, Math.abs(mx * Math.cos(s.rot) - mz * Math.sin(s.rot)) * 30); }
  assert.ok(Math.hypot(s.x, s.z) < EDGE + 150, 'she stays on the chart'); assert.ok(slip < 3.5, `slip ${slip}`);
});
