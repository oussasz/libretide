// People on deck are solid: they never stand in each other, in a gun, in a mast or over the side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deckMap, walk, way, spot, free, wheelAt, SLIM } from '../src/gfx/deck.js';
import { CLASSES, TOWER, defaultFit, starterFit, hullBeam } from '../src/data.js';
import { mulberry } from '../src/core.js';

const QD = [0, 1.0, 1.45, 2.1, 0, 0.85, 2.5, 1.2, 1.1, 2.6];
test('nobody walks through anybody or anything', () => {
  for (const cls of CLASSES.keys()) {
    if (cls === TOWER) continue; const c = CLASSES[cls], R = mulberry(cls + 5), fit = cls ? defaultFit(cls) : starterFit(), M = deckMap(cls, fit, [], QD[cls]), n = Math.min(c.crew, 6 + c.g * 5, 23), W = Array.from({ length: n }, () => ({})), go = [], hist = []; let close = 0, bad = 0, all = 0, moved = 0;
    for (let k = 0; k < 60 * 90; k++) {
      const wish = Array.from({ length: n }, (_, i) => { if (!i) return [0, wheelAt(cls) - 0.4, 0, 1, true]; if (!go[i] || R() < 1 / 500) go[i] = [(R() * 2 - 1) * hullBeam(c, 0) * 0.7, (R() * 0.7 - 0.38) * c.len]; return [...go[i], 0, 1.4]; });
      walk(M, W, wish, 1 / 60); if (k < 60) { hist.length = 0; continue; }
      for (let i = 0; i < n; i++) { const a = W[i]; assert.ok(Number.isFinite(a.x + a.z)); if (i && !free(M, a.x, a.z)) bad++; all++; if (hist[i]) { const d = Math.hypot(a.x - hist[i][0], a.z - hist[i][1]); moved += d; assert.ok(d < 0.16, `${c.id} jumps ${d}`); } hist[i] = [a.x, a.z]; for (let j = i + 1; j < n; j++) if (Math.hypot(a.x - W[j].x, a.z - W[j].z) < SLIM - 0.06) close++; }
    }
    assert.ok(bad / all < 0.002, `${c.id}: inside things ${bad}/${all}`); assert.ok(close / all < 0.002, `${c.id}: inside people ${close}/${all}`); assert.ok(moved / n > 8, `${c.id}: they do walk (${moved / n})`);
  }
});
test('from the helm the whole deck can be reached, by the ladder', () => {
  for (const cls of [1, 2, 3, 5, 6, 7, 8, 9]) { const M = deckMap(cls, defaultFit(cls), [], QD[cls]), a = spot(M, 0, wheelAt(cls) - 0.4), b = spot(M, 0, CLASSES[cls].len * 0.3), L = way(M, ...a, ...b); assert.ok(L.length && Math.hypot(L.at(-1)[0] - b[0], L.at(-1)[1] - b[1]) < 0.4, CLASSES[cls].id); }
});
