import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim, newWorld, STEP, VB } from '../src/sim.js';
import { World, CAPITALS } from '../src/core.js';
import { shipStats, starterFit, slotCount, CLASSES, defaultFit } from '../src/data.js';

const mk = (step = 0) => { const g = newWorld('t'); g.step = step; const s = new Sim(g); const p = s.addPlayer('a', 'Ana', 0); return { g, s, p }; };
const run = (s, sec) => { for (let i = 0; i < sec / STEP; i++) s.step(); };
const finite = (s) => { for (const o of s.ships.values()) assert.ok([o.x, o.z, o.rot, o.vx, o.vz, o.hull].every(Number.isFinite), 'finite ' + o.name); };

test('worlds: every seed has clear docks, reachable borders', () => {
  for (let k = 0; k < 12; k++) {
    const w = new World(k * 7919 + 3);
    assert.ok(w.islands.filter((o) => !o.rock).length > 60);
    CAPITALS.forEach((c, i) => { const d = w.dock(w.ports[i]); assert.ok(w.shore(d.x, d.z).d > 5, 'dock ' + i); assert.ok(w.neighbours[i].length >= 2); if (i) assert.ok(w.tier[i] > 0); });
  }
});
test('layout matters: weight slows, one-sided guns make her pull', () => {
  const a = shipStats(0, starterFit()), f = starterFit(); f[0] = f[6] = 0; const b = shipStats(0, f);
  assert.equal(a.guns[0].length, 2); assert.equal(Math.abs(a.pull) < 1e-9, true); assert.ok(b.pull !== 0); assert.equal(b.guns[0].length, 0);
  const h = new Array(slotCount(0)).fill('heavy').map((m, i) => (i < 9 && i % 3 !== 1 ? m : 0)); assert.ok(shipStats(0, h).speed < a.speed);
});
test('ten quiet minutes: nothing breaks, NPCs stay off the land', () => {
  const { s, p } = mk(4); s.setInput('a', { sail: 2, turn: 0.1 }); let stuck = 0, n = 0;
  for (let i = 0; i < 600; i++) { run(s, 1); p.ship.inv.food = p.ship.inv.water = 50; p.ship.hull = p.ship.max; for (const o of s.ships.values()) if (o.ai && o.cls < 4 && !o.dead) { n++; if (s.world.shore(o.x, o.z).d < 1) stuck++; } }
  finite(s); assert.ok(n > 500); assert.ok(stuck / n < 0.03, `stuck ${stuck}/${n}`); assert.ok(s.ships.size < 60, 'ships ' + s.ships.size);
});
test('broadside sinks a ship and leaves loot', () => {
  const { s, p } = mk(3); const e = s.npc({ cls: 0, fac: 3, x: p.ship.x + 40, z: p.ship.z, rot: p.ship.rot }); p.ship.inv.shot = 60; p.ship.max = p.ship.hull = 9999;
  for (let i = 0; i < 90 && !e.dead && !e.white; i++) { const T = Math.hypot(e.x - p.ship.x, e.z - p.ship.z) / VB; s.setInput('a', { sail: 0, ax: e.x + e.vx * T, az: e.z + e.vz * T, fire: 1 }); p.ship.inv.shot = 60; if (p.ship.broken.some(Boolean)) { p.ship.broken = []; s.refit(p.ship); } p.ship.rot = Math.PI / 2 + Math.atan2(e.x - p.ship.x, e.z - p.ship.z); run(s, 0.5); }
  assert.ok(e.dead || e.white); if (e.dead) assert.ok(s.items.size > 0);
});
test('starving loses hands, not the game', () => {
  const { s, p } = mk(4); p.ship.inv.food = 0; p.ship.inv.water = 0; const c = p.ship.crew; run(s, 60); assert.ok(p.ship.crew < c);
});
test('leave and come back: same ship, same place, same gold', () => {
  const { s, p, g } = mk(5); p.ship.inv.gold = 777; p.ship.spare.heavy = 2; run(s, 2); s.addPlayer('b', 'Bo', 1); const { x, z } = p.ship; s.removePlayer('a');
  const s2 = new Sim(JSON.parse(JSON.stringify(s.save()))); const q = s2.addPlayer('a', 'Ana', 0);
  assert.equal(q.ship.inv.gold, 777); assert.equal(q.ship.spare.heavy, 2); assert.ok(Math.hypot(q.ship.x - x, q.ship.z - z) < 1); void g;
});
const pair = (seed = 5) => { const { s, p } = mk(seed); const b = s.addPlayer('b', 'Bo', 1); const q = s.open(CAPITALS[0], 200, 300, 60); Object.assign(p.ship, { x: q.x, z: q.z }); Object.assign(b.ship, { x: q.x + 45, z: q.z + 20 }); return { s, p, b }; };
const calm = (s, sec) => { for (let t = 0; t < sec; t++) { run(s, 1); for (const o of [...s.ships.values()]) if (o.ai && !o.owner) s.dropShip(o); for (const m of [...s.mons.values()]) { s.mons.delete(m.id); } } };
test('nobody boards without a yes', () => {
  const { s, p, b } = pair(); s.cmd('b', ['crew', 'a']); calm(s, 3); assert.equal(b.aboard, null); assert.notEqual(b.ship, p.ship); assert.equal(s.priv(p).ask.from, 'b');
  s.cmd('a', ['no', 'b']); calm(s, 3); assert.equal(s.priv(p).ask, null); assert.equal(b.aboard, null);
  s.cmd('b', ['crew', 'a']); s.cmd('b', ['yes', 'b']); calm(s, 2); assert.equal(b.aboard, null, 'only the captain can say yes'); calm(s, 26); assert.equal(s.asks.length, 0); assert.equal(b.aboard, null);
});
test('two on one ship: come alongside, cross, sail together, go back', () => {
  const { s, p, b } = pair(); const own = b.ship, gold = own.inv.gold; own.inv.gold = gold + 77; s.cmd('b', ['crew', 'a']); s.cmd('a', ['yes', 'b']);
  let most = 0, px = own.x, pz = own.z, crossed = 0; for (let i = 0; i < 40 / STEP && !b.aboard; i++) { s.step(); most = Math.max(most, Math.hypot(own.x - px, own.z - pz)); px = own.x; pz = own.z; for (const e of s.ev) if (e.k === 'cross') crossed++; s.ev = []; }
  assert.ok(most < 1.6, 'she sails there, she never jumps: ' + most); assert.equal(crossed, 1); assert.equal(b.ship, p.ship); assert.equal(p.ship.gunner, 'b'); assert.ok(s.ships.has(own.id) && !own.dead, 'her own ship is still there'); assert.equal(s.escorts('b').length, 0);
  s.setInput('a', { sail: 3 }); calm(s, 25); assert.ok(Math.hypot(own.x - p.ship.x, own.z - p.ship.z) < 140, 'she follows'); assert.equal(s.save().players.b.s.inv.gold, own.inv.gold);
  s.cmd('b', ['leave']); for (let i = 0; i < 60 && b.aboard; i++) calm(s, 1); assert.equal(b.ship, own); assert.equal(own.pid, 'b'); assert.equal(own.inv.gold >= gold, true); assert.equal(p.ship.helm, 'a'); assert.equal([...s.ships.values()].filter((o) => o.pid === 'b').length, 1); finite(s);
});
test('a friend who drops out while aboard keeps their ship', () => {
  const { s, p, b } = pair(); s.cmd('a', ['bring', 'b']); s.cmd('b', ['yes', 'a']); for (let i = 0; i < 40 && !b.aboard; i++) calm(s, 1); assert.equal(b.aboard, 'a'); s.removePlayer('b'); assert.equal(s.ships.size >= 1, true); assert.deepEqual(p.ship.aboard, ['a']); const c = s.addPlayer('b', 'Bo', 1); assert.ok(c.ship && c.ship !== p.ship); run(s, 2); finite(s);
  s.cmd('a', ['bring', 'b']); s.cmd('b', ['yes', 'a']); run(s, 2); s.sink(p.ship, null); run(s, 8); assert.equal(c.aboard, null); assert.equal(c.ship.auto, 0);
});
test('piers are solid, from every side', () => {
  for (const cap of [0, 3, 15]) for (const from of [-1, 1, 0]) {
    const { s, p } = mk(5), D = s.world.dock(s.world.ports[cap]), S = Math.sin(D.a), C = Math.cos(D.a), at = (u, v) => ({ x: D.sx + C * u + S * v, z: D.sz - S * u + C * v });
    const a = from ? at(from * 45, 14) : at(0, 60); Object.assign(p.ship, a, { rot: from ? D.a - (from * Math.PI) / 2 : D.a + Math.PI, vx: 0, vz: 0 }); s.setInput('a', { sail: 3 }); let deep = 0; const o = {};
    for (let i = 0; i < 15 / STEP; i++) { s.step(); p.ship.hull = p.ship.max; const v = (p.ship.x - D.sx) * S + (p.ship.z - D.sz) * C, u = (p.ship.x - D.sx) * C - (p.ship.z - D.sz) * S; if (Math.abs(u) < 1.9 && v < 13.5 && v > 0) deep++; } assert.equal(deep, 0, `cap ${cap} side ${from}`); void o;
  }
});
test('every event starts, can be won, and pays', () => {
  for (const t of ['salvage', 'race', 'hoard', 'beast', 'crown']) {
    const { s, p } = mk(5); s.startEvent(t); assert.equal(s.evn?.t, t, 'starts ' + t); const f = p.r.fame, e = s.evn; let out = null;
    for (let i = 0; i < 200 / STEP && s.evn === e; i++) { p.ship.hull = p.ship.max; p.ship.inv.food = p.ship.inv.water = 40; if (t === 'race') { const g = e.g[e.sc.a || 0]; if (g) { p.ship.x = g[0]; p.ship.z = g[1]; } } if (t === 'salvage') { const q = e.ids.map((id) => s.items.get(id)).find(Boolean); if (q) { p.ship.x = q.x; p.ship.z = q.z; } } if (t === 'hoard' && i === 30) { const o = s.ships.get(e.sid); s.damage(o, 9999, p.ship, 'ball'); } if (t === 'beast' && i === 30) s.hurtMonster(s.mons.get(e.mid), 99999, p.ship); if (t === 'crown' && e.iid) { const q = s.items.get(e.iid); if (q) { p.ship.x = q.x; p.ship.z = q.z; } } s.step(); for (const q of s.ev) if (q.k === 'evt' && q.on === 2) out = q; s.ev = []; }
    assert.ok(out, 'ends ' + t); assert.equal(out.ok, 1, 'won ' + t); assert.ok(p.r.fame > f + 20, `${t} fame ${p.r.fame}`);
  }
});
test('duels: a friend can hurt a friend only then', () => {
  const { s, p, b } = pair(); s.damage(b.ship, 20, p.ship, 'ball'); assert.equal(s.friendlyFire(p.ship, b.ship), true); s.cmd('a', ['duel', 'b']); s.cmd('b', ['yes', 'a']); assert.equal(s.friendlyFire(p.ship, b.ship), false);
  calm(s, 5); for (let i = 0; i < 40 && s.duels.length; i++) { s.damage(b.ship, 20, p.ship, 'ball'); run(s, 0.2); } assert.equal(s.duels.length, 0); assert.equal(p.r.wins, 1); assert.ok(!b.ship.dead, 'the loser stays afloat');
});
test('fame, perks and yard work make a real difference', () => {
  const { s, p } = mk(5); s.fame('a', 400); const n = s.points(p); assert.ok(n >= 3); const r = p.ship.st.reloads?.[0], sp = p.ship.st.speed; s.cmd('a', ['perk', 'guns']); assert.equal(s.points(p), n - 1); assert.equal(p.ship.up.guns, 1); void r;
  const d = s.world.dock(s.world.ports[0]); Object.assign(p.ship, { x: d.x, z: d.z }); p.ship.inv.gold = 20000; p.ship.inv.wood = 99; run(s, 0.1); s.cmd('a', ['tune', 'sails']); assert.equal(p.r.tune.sails, 1); assert.ok(p.ship.st.speed > sp); s.cmd('a', ['tune', 'hull']); assert.ok(p.ship.max > CLASSES[0].hp); s.cmd('a', ['ship', 6]); assert.equal(p.ship.cls, 6); assert.ok(p.ship.max > CLASSES[6].hp); finite(s);
});
test('an old world still opens', () => {
  const g = newWorld('old'); g.step = 5; g.own = g.own.slice(0, 14); g.fort = g.fort.slice(0, 14); const s = new Sim(g); const p = s.addPlayer('a', 'Ana', 0); assert.equal(s.g.own.length, CAPITALS.length); run(s, 20); assert.ok(p.ship); finite(s);
});
test('a border war can be fought and won, then raided', () => {
  const { s, p, g } = mk(5); const tid = s.world.neighbours[0].find((i) => !CAPITALS[i].boss), c = CAPITALS[tid], d = s.world.dock(s.world.ports[tid]);
  p.ship.x = d.x; p.ship.z = d.z; p.r.rep[g.own[tid]] = -50; s.cmd('a', ['act']); assert.ok(s.war, 'war'); p.ship.max = p.ship.hull = 1e9; p.ship.inv.food = p.ship.inv.water = 1e6;
  for (let i = 0; i < 400 && s.war; i++) { run(s, 1); if (s.war?.live) for (const f of s.foes()) if (f.hull) s.damage(f, 1e6, p.ship); }
  assert.equal(g.own[tid], 0); void c; s.raidT = 0; run(s, 0.2); assert.ok(s.raid);
});
test('each boss gives its shard, four shards open the maelstrom, the ending resolves', async () => {
  const { s, p, g } = mk(5);
  for (const b of ['mist', 'fire', 'ice', 'deep']) {
    const tid = CAPITALS.findIndex((c) => c.boss === b), c = CAPITALS[tid]; g.own[s.world.neighbours[tid][0]] = 0; const d = s.world.dock(s.world.ports[tid]);
    p.ship.x = d.x + Math.sin(d.a) * 30; p.ship.z = d.z + Math.cos(d.a) * 30; p.ship.max = p.ship.hull = 1e9; p.ship.inv.food = p.ship.inv.water = 1e6; s.startWar(p, tid); assert.ok(s.war, b);
    for (let i = 0; i < 500 && s.war; i++) { run(s, 1); p.ship.x = d.x + Math.sin(d.a) * 30; p.ship.z = d.z + Math.cos(d.a) * 30; if (s.war?.live) for (const f of s.foes()) f.type !== undefined ? s.hurtMonster(f, 1e6, p.ship) : s.damage(f, 1e6, p.ship); }
    assert.equal(g.shards[b], 1, b); void c;
  }
  await new Promise((r) => setTimeout(r, 5)); assert.equal(g.step, 6);
  p.ship.x = 100; p.ship.z = 100; run(s, 1); const boss = [...s.ships.values()].find((o) => o.boss === 'final'); assert.ok(boss); s.damage(boss, 1e6, p.ship); assert.equal(g.step, 7);
  s.cmd('a', ['end', 'break']); assert.equal(g.step, 8); run(s, 5); finite(s);
});
test('monsters chase and hurt', () => {
  for (const t of [0, 1, 2]) { const g = newWorld('t', 7); g.step = 5; const s = new Sim(g), p = s.addPlayer('a', 'Ana', 0); /* a fixed sea: with a random one an island can lie on this spot */ p.ship.x = 900; p.ship.z = 900; p.ship.safe = 0; p.ship.max = p.ship.hull = 5000; s.monster(t, 960, 900); run(s, 40); assert.ok(p.ship.hull < 5000, 'type ' + t); finite(s); }
});
test('port: buy, refit, sail off in a brig', () => {
  const { s, p } = mk(5); const q = s.portSpawn(0); p.ship.x = q.x; p.ship.z = q.z; p.ship.inv.gold = 5000; p.ship.inv.wood = 60; s.cmd('a', ['dock']); assert.equal(p.offers.length, 3);
  s.cmd('a', ['mod', 'heavy']); assert.equal(p.ship.spare.heavy, 1); s.cmd('a', ['fit', 3, 'heavy']); assert.equal(p.ship.fit[3], 'heavy'); s.cmd('a', ['ship', 1]); assert.equal(p.ship.cls, 1); assert.equal(p.ship.max, CLASSES[1].hp);
  s.cmd('a', ['quest', 0]); assert.equal(p.r.quests.length, 1); s.cmd('a', ['buy', 'food', 9999]); assert.ok(p.ship.inv.food <= p.ship.st.cap); s.priv(p);
});

test('a friend who joins starts beside the others, never on top of them', () => {
  const sim = new Sim(newWorld('x', 7)); const a = sim.addPlayer('a', 'A', 0), b = sim.addPlayer('b', 'B', 1), c = sim.addPlayer('c', 'C', 2);
  for (const [p, q] of [[a, b], [a, c], [b, c]]) { const d = Math.hypot(p.ship.x - q.ship.x, p.ship.z - q.ship.z); assert.ok(d >= 25 && d < 90, `distance ${d}`); }
});

test('strange ships: earned by level, a boiler ignores the wind, fire burns, rockets fly', () => {
  const st = (c, f, rig = 1) => shipStats(c, f, [], {}), fit = defaultFit(2, () => 0.9), steam = fit.slice(); steam[10] = 'engine';
  assert.equal(st(2, fit).steam, 0); assert.equal(st(2, steam).steam, 1); assert.equal(st(8, defaultFit(8)).steam, 1); assert.equal(st(7, defaultFit(7)).flame, 1); assert.equal(st(2, Object.assign(fit.slice(), { 10: 'rockets' })).mortars[0].rk, 1);
  const { s: sim, p } = mk(3); const s = p.ship; p.r.fame = 0; p.r.gold = 99999; s.inv.gold = 99999; s.inv.wood = 60; sim.portAt = () => 0;
  sim.cmd(p.pid, ['ship', 8]); assert.equal(s.cls, 0, 'level 1 may not buy a steamer'); sim.cmd(p.pid, ['mod', 'dragon']); assert.ok(!s.spare.dragon); sim.cmd(p.pid, ['skin', 7]); assert.notEqual(s.skin, 7, 'the treasure ship keeps her paint');
  p.r.fame = 60000; sim.cmd(p.pid, ['mod', 'dragon']); assert.equal(s.spare.dragon, 1); sim.cmd(p.pid, ['ship', 7]); assert.equal(s.cls, 7);
  s.fit = defaultFit(7); sim.refit(s); s.safe = 0; s.rot = 0; s.crew = 20; s.inv.shot = 200; const foe = sim.npc({ cls: 1, fac: 3, x: s.x, z: s.z + 36 }); foe.safe = 0; const h0 = foe.hull;
  sim.fire(s, foe.x, foe.z); assert.ok(foe.burn > 0 && foe.hull < h0, 'it burns'); const h1 = foe.hull; s.brt = 6; sim.flame(s, foe.x, foe.z); assert.equal(foe.hull, h1, 'the dragon needs a breath'); 
  s.brt = 0; const h2 = foe.hull; foe.x = s.x; foe.z = s.z - 36; sim.flame(s, foe.x, foe.z); assert.equal(foe.hull, h2, 'nothing burns behind her');
  s.fit[4] = 'rockets'; sim.refit(s); sim.balls.length = 0; sim.mortar(s, s.x + 70, s.z); assert.equal(sim.balls.length, 6); assert.ok(sim.balls.every((b) => b.big === 3));
});
