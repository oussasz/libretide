// Ships that run into each other: weight, turning, damage, and no ghosts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, newWorld } from '../src/sim.js';
import { clash, CLASSES, hullBeam } from '../src/data.js';

const mk = (cls, x, z, rot, v = 0) => ({ cls, x, z, rot, vx: Math.sin(rot) * v, vz: Math.cos(rot) * v, w: 0 });
const go = (a, b, n = 90) => { let hit = 0; for (let k = 0; k < n; k++) { for (const s of [a, b]) { s.x += s.vx / 30; s.z += s.vz / 30; s.rot += s.w / 30; } const h = clash(a, b); if (h) hit = Math.max(hit, h.v); } return hit; };
const deep = (a, b) => { let m = 0; const c = CLASSES[b.cls], q = CLASSES[a.cls]; for (let i = 0; i <= 20; i++) for (const o of [-1, 1]) { const t = i / 20 - 0.5, lx = o * hullBeam(q, t), lz = t * q.len, x = a.x + Math.cos(a.rot) * lx + Math.sin(a.rot) * lz - b.x, z = a.z - Math.sin(a.rot) * lx + Math.cos(a.rot) * lz - b.z, u = Math.cos(b.rot) * x - Math.sin(b.rot) * z, v = (Math.sin(b.rot) * x + Math.cos(b.rot) * z) / c.len; if (Math.abs(v) < 0.5) m = Math.max(m, Math.min(hullBeam(c, v) - Math.abs(u), (0.5 - Math.abs(v)) * c.len)); } return m; };

test('a light ship is thrown aside by a heavy one, not the other way round', () => {
  const s = mk(0, 0, 0, 0), g = mk(3, -30, 0, Math.PI / 2, 9); assert.ok(go(s, g, 120) > 7); assert.ok(s.x > 6, `sloop moved ${s.x}`); assert.ok(Math.hypot(g.vx, g.vz) > 6, 'the galleon hardly notices');
});
test('a blow at the bow turns her, a blow amidships does not', () => {
  const a = mk(1, 0, 0, 0), b = mk(1, -18, 7.5, Math.PI / 2, 8); go(a, b, 60); assert.ok(a.rot > 0.12, `bow pushed away: ${a.rot}`);
  const c = mk(1, 0, 0, 0), d = mk(1, -18, 0, Math.PI / 2, 8); go(c, d, 60); assert.ok(Math.abs(c.rot) < Math.abs(a.rot) * 0.4, `nearly straight: ${c.rot} against ${a.rot}`);
});
test('hulls never slide through each other, whatever the angle', () => {
  for (const [p, q] of [[0, 0], [0, 6], [1, 5], [2, 3], [6, 6]]) for (let k = 0; k < 12; k++) { const r = k * 0.5236, a = mk(p, 0, 0, 0, 3), b = mk(q, Math.sin(r) * 48, Math.cos(r) * 48, r + Math.PI, 11); let w = 0; for (let i = 0; i < 180; i++) { go(a, b, 1); w = Math.max(w, deep(a, b), deep(b, a)); } assert.ok(w < 1.6, `${p} and ${q} at ${k * 30}: ${w.toFixed(2)} m deep`); }
});
test('in the game: a hard crash costs both hulls, a soft touch costs nothing', () => {
  const at = (v) => { const g = newWorld('t', 7); g.step = 5; const sim = new Sim(g), s = sim.addPlayer('a', 'Ana', 0).ship, L = []; let q; for (let i = 0; !q; i++) { const a = i * 2.4, r = 700 + i * 7, x = Math.sin(a) * r, z = Math.cos(a) * r; if (sim.world.shore(x, z).d > 60) q = { x, z }; } const emit = sim.emit.bind(sim); sim.emit = (e) => { if (e.k === 'crash') L.push(e); emit(e); };
    Object.assign(s, { ...q, px: q.x, pz: q.z, rot: 0, vx: 0, vz: v, hull: 999, max: 999, safe: 0 }); const o = sim.makeShip({ cls: 1, fac: 1, x: q.x, z: q.z + 13.5, rot: Math.PI / 2 }), h = o.hull; for (let k = 0; k < 40; k++) sim.step(); return [999 - s.hull, h - o.hull, L.length]; };
  const [a, b, n] = at(11); assert.ok(a > 5 && b > 5 && n >= 1, `hard: ${a} ${b} ${n}`); const [c, d] = at(1.5); assert.ok(c < 1 && d < 1, `soft: ${c} ${d}`);
});
