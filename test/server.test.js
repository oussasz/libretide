import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from '../server/node_modules/ws/wrapper.mjs';
import { start } from '../server/index.js';
import { PROTO, decodeSnap } from '../src/wire.js';

const up = async (env = {}) => {
  const s = await start({ PORT: '0', DATA: ':memory:', QUIET: '1', LIMITS: '0', GRACE_MS: '150', MAX_PER_IP: '99', HOUSE: '0', ...env }), base = `http://127.0.0.1:${s.port}`;
  const api = async (m, p, b, t, h = {}) => { const r = await fetch(`${base}/api${p}`, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}), ...h }, ...(b ? { body: JSON.stringify(b) } : {}) }); return { s: r.status, ...(await r.json()) }; };
  const join = (room, token, v = PROTO) => new Promise((ok) => {
    const w = new WebSocket(`${base.replace('http', 'ws')}/ws`), c = { w, got: [], snaps: 0, send: (m) => w.send(JSON.stringify(m)), bye: null }; w.binaryType = 'arraybuffer'; w.on('open', () => c.send({ k: 'hello', v, room, token }));
    w.on('message', (m, bin) => { if (bin) { c.snaps++; c.last = m; return; } const d = JSON.parse(m); c.got.push(d); if (d.k === 'welcome') { c.hi = d; ok(c); } if (d.k === 'bye') { c.bye = d.why; ok(c); } }); w.on('error', () => {}); w.on('close', () => { c.shut = 1; ok(c); });
  });
  const acc = async (name) => { const g = await api('POST', '/guest', { name: 'Guest' }), r = await api('POST', '/signup', { name, pass: 'correct horse' }, g.token); assert.equal(r.s, 200, r.error); return r; };
  return { ...s, api, join, acc, base };
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SEA = { name: 'Bay of Algiers', flag: 'dz', about: 'Everyone welcome', max: 20, open: 1 };

test('an account keeps the guest it grew from, and only the right password opens it', async () => {
  const s = await up(); try {
    const g = await s.api('POST', '/guest', { name: 'Ana', flag: 'dz' }), r = await s.api('POST', '/signup', { name: 'Ana', pass: 'correct horse' }, g.token); assert.equal(r.me.id, g.me.id); assert.equal(r.me.flag, 'dz'); assert.equal(r.recovery.length, 12);
    assert.equal((await s.api('POST', '/login', { name: 'ANA', pass: 'wrong horse' })).s, 403); assert.equal((await s.api('POST', '/login', { name: 'nobody', pass: 'correct horse' })).s, 403);
    const l = await s.api('POST', '/login', { name: 'ANA', pass: 'correct horse' }); assert.equal(l.me.id, g.me.id); assert.equal((await s.api('POST', '/signup', { name: 'ana', pass: 'another one' })).s, 409); assert.equal((await s.api('POST', '/signup', { name: 'Bo', pass: 'another one' })).s, 400);
    const q = await s.api('POST', '/recover', { name: 'Ana', code: r.recovery.toLowerCase(), pass: 'a new password' }); assert.equal(q.s, 200); assert.equal((await s.api('GET', '/me', null, l.token)).s, 401, 'old sessions end'); assert.equal((await s.api('POST', '/recover', { name: 'Ana', code: r.recovery, pass: 'a new password' })).s, 403, 'a code works once');
    assert.equal((await s.api('POST', '/guest', { name: 'Ana' })).me.name === 'Ana', false, 'nobody else wears an account name');
    assert.ok(!JSON.stringify(s.db.all('SELECT * FROM users')).includes('correct horse'));
  } finally { await s.stop(); }
});

test('servers: made by accounts, checked, listed, changed only by their owner', async () => {
  const s = await up(); try {
    const a = await s.acc('Ana'), b = await s.acc('Ben'), g = await s.api('POST', '/guest', { name: 'Cy' });
    assert.equal((await s.api('POST', '/seas', SEA, g.token)).s, 403); for (const bad of [{ flag: 'zz' }, { flag: 'constructor' }, { name: 'x' }, { max: 21 }, { max: 1 }, { name: 'n1gg3r bay' }]) assert.equal((await s.api('POST', '/seas', { ...SEA, ...bad }, a.token)).s, 400, JSON.stringify(bad));
    const m = await s.api('POST', '/seas', SEA, a.token); assert.equal(m.s, 200); const id = m.sea.id; assert.equal(m.sea.host, 'Ana'); assert.equal(m.sea.flag, 'dz');
    let L = (await s.api('GET', '/seas')).seas; assert.equal(L.length, 1); assert.equal(L[0].players, 0); assert.equal(L[0].own.length > 5, true);
    assert.equal((await s.api('PATCH', `/seas/${id}`, { name: 'Stolen' }, b.token)).s, 403); assert.equal((await s.api('DELETE', `/seas/${id}`, null, b.token)).s, 403); assert.equal((await s.api('PATCH', `/seas/${id}`, { open: 0 }, a.token)).sea.open, false);
    assert.equal((await s.api('GET', '/seas')).seas.length, 0, 'private seas are not listed'); assert.equal((await s.api('GET', '/seas', null, a.token)).seas.length, 1); assert.equal((await s.api('GET', `/seas/${id}`)).sea.name, 'Bay of Algiers', 'but the code opens them');
    assert.equal((await s.api('POST', `/seas/${id}/fav`, { on: 1 }, b.token)).s, 200); assert.deepEqual((await s.api('GET', '/seas', null, b.token)).fav, [id]);
    await s.api('POST', '/seas', SEA, a.token); await s.api('POST', '/seas', SEA, a.token); assert.equal((await s.api('POST', '/seas', SEA, a.token)).s, 400, 'three each'); assert.equal((await s.api('DELETE', `/seas/${id}`, null, a.token)).s, 200); assert.equal((await s.api('GET', `/seas/${id}`)).s, 404);
  } finally { await s.stop(); }
});

test('twenty captains share a sea and the twenty-first is told it is full', async () => {
  const s = await up(); try {
    const a = await s.acc('Ana'), id = (await s.api('POST', '/seas', SEA, a.token)).sea.id, T = [a]; for (let i = 0; i < 20; i++) T.push(await s.api('POST', '/guest', { name: `Cap ${i}` }));
    const C = []; for (const t of T.slice(0, 20)) C.push(await s.join(id, t.token)); assert.ok(C.every((c) => c.hi)); assert.equal((await s.join(id, T[20].token)).bye, 'full');
    for (const c of C) c.send({ k: 'in', i: { turn: 1, sail: 3, ax: 1, az: 1 } }); await wait(900); assert.ok(C.every((c) => c.snaps > 4), 'everybody gets the picture'); const sn = decodeSnap(C[0].last); assert.ok(sn.S.length > 0);
    const pl = C[3].got.filter((d) => d.k === 'pl').at(-1); assert.equal(pl.l.length, 20); assert.equal(new Set(pl.l.map((p) => p.c)).size, 20, 'twenty different colours'); const v = (await s.api('GET', '/seas')).seas[0]; assert.equal(v.players, 20); assert.equal(v.on.length, 20);
    C[5].w.close(); await wait(400); assert.equal((await s.api('GET', '/seas')).seas[0].players, 19, 'only who is at sea now is counted'); assert.equal((await s.join(id, T[20].token)).hi?.k, 'welcome', 'a free place can be taken');
  } finally { await s.stop(); }
});

test('doors that stay shut: old pages, strangers, banned captains, other sites', async () => {
  const s = await up(); try {
    const a = await s.acc('Ana'), id = (await s.api('POST', '/seas', SEA, a.token)).sea.id, g = await s.api('POST', '/guest', { name: 'Rude' });
    assert.equal((await s.join(id, g.token, 1)).bye, 'old'); assert.equal((await s.join(id, 'nope')).bye, 'auth'); assert.equal((await s.join('AAAAAA', g.token)).bye, 'gone'); assert.equal((await s.join('__proto__', g.token)).bye, 'gone');
    const c = await s.join(id, g.token); assert.equal((await s.api('POST', `/seas/${id}/kick`, { pid: a.me.id, ban: 1 }, g.token)).s, 403); await s.api('POST', `/seas/${id}/kick`, { pid: g.me.id, ban: 1 }, a.token); await wait(80); assert.equal(c.bye, 'banned'); assert.equal((await s.join(id, g.token)).bye, 'banned');
    assert.equal((await s.api('GET', '/seas', null, null, { origin: 'https://evil.example' })).s, 403); for (const p of ['/server/index.js', '/server/data/harbour.db', '/.env.local', '/package.json', '/src/../server/db.js', '/src/%2e%2e/server/db.js', '/.git/config']) assert.equal((await fetch(s.base + p)).status, 404, p); assert.equal((await fetch(`${s.base}/`)).status, 200);
  } finally { await s.stop(); }
});

test('nonsense from a client never stops the sea', async () => {
  const s = await up(); try {
    const a = await s.acc('Ana'), id = (await s.api('POST', '/seas', SEA, a.token)).sea.id, c = await s.join(id, a.token), before = c.hi.me.gold; assert.ok(before >= 0);
    const K = ['chat', 'ammo', 'fit', 'mod', 'buy', 'sell', 'goods', 'recruit', 'ship', 'quest', 'board', 'hail', 'war', 'fort', 'tune', 'perk', 'skin', 'mend', 'yes', 'no', 'end', 'dismiss', 'act', 'ping', 'duel', 'bring', 'swap', 'nothing'], V = [null, -1, 1e9, 0.5, 'constructor', '__proto__', 'toString', '', 'food', -500];
    for (const k of K) for (const v of V) for (const u of [null, -5, 'constructor']) { c.send({ k: 'cmd', c: [k, v, u] }); }
    c.w.send('{'); c.w.send('null'); c.w.send('[]'); c.send({ k: 'in' }); c.send({ k: 'in', i: { turn: 'x', sail: 1e99, ax: null, az: {} } }); c.send({ k: 'cmd', c: 'x' }); c.send({ k: 'cmd', c: [{}] }); await wait(500);
    const r = s.rooms.get(id); assert.ok(r, 'the sea still runs'); const n = c.snaps; await wait(300); assert.ok(c.snaps > n); const p = r.sim.players.get(a.me.id).ship; for (const k of ['x', 'z', 'hull']) assert.ok(Number.isFinite(p[k]), `${k} ${p[k]}`); for (const k in p.inv) assert.ok(Number.isFinite(p.inv[k]) && p.inv[k] >= 0, `${k} ${p.inv[k]}`); assert.ok(p.inv.gold <= before + 50, 'no free gold');
  } finally { await s.stop(); }
});

test('the sea and its captains are still there after a restart', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sea-')); try {
    let s = await up({ DATA: dir }); const a = await s.acc('Ana'), id = (await s.api('POST', '/seas', SEA, a.token)).sea.id; await s.join(id, a.token); s.rooms.get(id).sim.players.get(a.me.id).ship.inv.gold = 777; s.rooms.get(id).g.players[a.me.id].fame = 210; await wait(100); await s.stop();
    s = await up({ DATA: dir }); const c = await s.join(id, a.token); assert.equal(c.hi.me.gold, 777); assert.equal(c.hi.fresh, false); const m = (await s.api('GET', '/me', null, a.token)); assert.equal(m.me.fame, 210); assert.equal((await s.api('GET', '/top')).top[0].n, 'Ana');
    const q = await s.api('POST', `/seas/${id}/season`, {}, a.token); assert.equal(q.sea.season, 2); assert.notEqual(q.sea.seed, c.hi.seed); const d = await s.join(id, a.token); assert.equal(Math.round(d.hi.me.fame), 210, 'fame outlives the map'); await s.stop();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('house servers are there from the start, and belong to nobody', async (t) => {
  const s = await start({ PORT: '0', DATA: ':memory:', QUIET: '1', LIMITS: '0' }); t.after(() => s.stop());
  const b = `http://127.0.0.1:${s.port}/api`, { seas } = await (await fetch(b + '/seas')).json(); assert.equal(seas.length, 3); assert.ok(seas.every((w) => w.open && w.max === 20 && w.host === 'everyone' && !w.mine));
  const g = await (await fetch(b + '/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Anne', av: 31, skin: 2, build: 1, flag: 'dz', draw: '1ABCD' }) })).json(); assert.deepEqual([g.me.av, g.me.skin, g.me.build, g.me.flag, g.me.draw], [31, 2, 1, 'dz', '1ABCD']);
  const bad = await (await fetch(b + '/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Bad', av: 999, skin: -1, build: 'x', flag: '../x' }) })).json(); assert.deepEqual([bad.me.av, bad.me.skin, bad.me.build, bad.me.flag], [0, 0, 0, '']);
  const r = await fetch(b + '/seas/OPEN01', { method: 'DELETE', headers: { authorization: 'Bearer ' + g.token } }); assert.equal(r.status, 403);
});
test('every file of the game is served, whole', async (t) => {
  const s = await start({ PORT: '0', DATA: ':memory:', QUIET: '1', LIMITS: '0' }); t.after(() => s.stop());
  const top = new URL('..', import.meta.url), all = ['index.html', 'style.css', ...['src', 'vendor', 'assets'].flatMap((d) => readdirSync(new URL(d, top), { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.name.endsWith('LICENSE')).map((e) => relative(fileURLToPath(top), join(e.parentPath, e.name))))];
  for (const f of all) { const r = await fetch(`http://127.0.0.1:${s.port}/${f}`), b = await r.arrayBuffer(); assert.equal(r.status, 200, f); assert.equal(b.byteLength, statSync(new URL(f, top)).size, f); }
});
test('the people who built it come from GitHub, through this server only', async () => {
  const { Makers } = await import('../server/makers.js'), png = Buffer.from('89504e47', 'hex'), asked = []; let list = [{ login: 'ana', type: 'User', contributions: 3 }, { login: 'ben-2', type: 'User', contributions: 9 }, { login: 'dependabot[bot]', type: 'Bot', contributions: 50 }, { login: '"><script>', type: 'User', contributions: 1 }], down = false;
  const get = async (u) => { asked.push(u); if (down) throw new Error('no line'); if (u.includes('/contributors')) return new Response(list ? JSON.stringify(list) : '{}', { status: list ? 200 : 404 }); return u.includes('ana') ? new Response('<svg/>', { headers: { 'content-type': 'image/svg+xml' } }) : new Response(png, { headers: { 'content-type': 'image/png' } }); };
  const m = new Makers('some/game', undefined, get); await m.read(); assert.deepEqual(m.list, [{ n: 'ben-2', c: 9 }, { n: 'ana', c: 3 }], 'people only, most work first'); assert.deepEqual([...m.faces.keys()], ['ben-2'], 'only real pictures are kept'); assert.match(m.svg(), /ben-2/); assert.doesNotMatch(m.svg(), /script/);
  down = true; await m.read(); assert.equal(m.list.length, 2, 'the last list stays when GitHub is away'); down = false; list = null; const p = new Makers('some/game', undefined, get); await p.read(); assert.deepEqual(p.names, ['some'], 'a closed repository shows who started it');
  const n = asked.length; await new Makers('', undefined, get).read(); await new Makers('../../etc', undefined, get).read(); assert.equal(asked.length, n, 'no repository, no question');
  const s = await up(); try { assert.deepEqual((await s.api('GET', '/makers')).makers, []); assert.equal((await fetch(`${s.base}/api/face/nobody`)).status, 404); const r = await fetch(`${s.base}/api/makers.svg`); assert.equal(r.headers.get('content-type'), 'image/svg+xml'); } finally { await s.stop(); }
});

test('a coin from Ko-fi is thanked once, and nothing private is kept', async () => {
  const s = await up({ KOFI_TOKEN: 'secret-1', FUND_GOAL: '20' }), send = (d) => fetch(`${s.base}/api/kofi`, { method: 'POST', body: new URLSearchParams({ data: JSON.stringify({ verification_token: 'secret-1', message_id: 'm1', type: 'Donation', is_public: true, from_name: 'Jo', message: 'x'.repeat(5000), amount: '5.00', currency: 'USD', email: 'jo@example.com', ...d }) }) }).then((r) => r.status);
  try {
    assert.equal(await send({ verification_token: 'wrong' }), 403); assert.equal(await send({ verification_token: undefined }), 403); assert.equal(await send({ amount: 'lots' }), 400); assert.equal(await send({ amount: '-5' }), 400); assert.deepEqual((await s.api('GET', '/friends')).friends, []);
    assert.equal(await send(), 200); assert.equal(await send(), 200); assert.equal(await send({ message_id: 'm2', from_name: 'Hidden', is_public: false }), 200); assert.equal(await send({ message_id: 'm3', from_name: 'hitler', currency: 'EUR' }), 200);
    const f = await s.api('GET', '/friends'); assert.deepEqual(f.friends, ['Jo']); assert.equal(f.part, 0.5, 'two gifts of five towards twenty'); assert.doesNotMatch(JSON.stringify(s.db.all('SELECT * FROM gifts')), /example|xxx|Hidden|hitler/);
  } finally { await s.stop(); }
  const t = await up(); try { assert.equal((await fetch(`${t.base}/api/kofi`, { method: 'POST', body: new URLSearchParams({ data: '{"verification_token":""}' }) })).status, 403, 'closed until there is a token'); assert.equal((await t.api('GET', '/friends')).part, null); } finally { await t.stop(); }
});

test('a sponsor leaves after its last day', async () => {
  const { SPONSORS, sponsors } = await import('../src/sponsors.js'), n = SPONSORS.length; SPONSORS.push({ n: 'Test', until: '2027-01-31' });
  try { assert.ok(sponsors(Date.parse('2027-01-31T20:00:00Z')).some((s) => s.n === 'Test')); assert.ok(!sponsors(Date.parse('2027-02-01T01:00:00Z')).some((s) => s.n === 'Test')); } finally { SPONSORS.length = n; }
});
