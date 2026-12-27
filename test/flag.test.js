// The flag a captain draws: safe on the wire, kept in the save, shown to everyone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawFrom, lookFrom, DRAW_MAX } from '../src/data.js';
import { pack, unpack, blank, PATTERNS, SHAPES, DYES } from '../src/banner.js';
import { Sim, newWorld } from '../src/sim.js';

test('only a plain word passes as a flag', () => {
  for (const bad of [null, 5, {}, '', '1', '2ABCDE', '1ABCD"><img>', '1ABCD<script>', '1' + 'A'.repeat(DRAW_MAX)]) assert.equal(drawFrom(bad), '');
  assert.equal(lookFrom({ draw: '1ABCD' }).draw, '1ABCD'); assert.equal(lookFrom({}).draw, '');
});
test('a drawn flag survives the journey', () => {
  const d = blank(); d.p = 6; d.c = [3, 1, 11]; d.o.push({ k: 'l', c: 2, w: 20, p: [1, 2, 30, 31, 63, 0] }, { k: 's', f: 4, c: 5, x: 9, y: 10, s: 11, r: 12 }); const s = pack(d); assert.equal(drawFrom(s), s); assert.deepEqual(unpack(s), d);
});
test('any word that passes can be painted', () => {
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'; for (let i = 0; i < 3000; i++) { let s = '1'; const n = 4 + ((Math.random() * 60) | 0); for (let k = 0; k < n; k++) s += k > 3 && Math.random() < 0.15 ? 'sl'[k & 1] : ABC[(Math.random() * 64) | 0]; const d = unpack(s); assert.ok(PATTERNS[d.p]); for (const c of d.c) assert.ok(DYES[c]); for (const q of d.o) { assert.ok(DYES[q.c]); if (q.k === 's') assert.ok(SHAPES[q.f]); else assert.equal(q.p.length % 2, 0); } }
});
test('it flies from the mast, stays in the save, and cannot be changed too fast', () => {
  const s = new Sim(newWorld('t', 7)); s.addPlayer('a', 'Ana', 0, { draw: pack(blank()) }); const p = s.players.get('a'); assert.equal(s.metaOf(p.ship).fl, pack(blank())); assert.equal(s.g.players.a.draw, pack(blank()));
  s.cmd('a', ['flag', '1BCDE']); assert.equal(s.metaOf(p.ship).fl, '1BCDE'); s.cmd('a', ['flag', '1AAAA']); assert.equal(p.r.draw, '1BCDE'); s.g.t += 3; s.cmd('a', ['flag', '<b>']); assert.equal(p.r.draw, ''); assert.equal(s.metaOf(p.ship).fl, undefined);
});
