// The harbour: serves the game, keeps accounts and seas, and runs every sea that has captains in it.
import { createServer } from 'node:http';
import { createReadStream, statSync, mkdirSync } from 'node:fs';
import { join, normalize, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { newWorld } from '../src/sim.js';
import { FLAGS } from '../src/flags.js';
import { PROTO } from '../src/wire.js';
import { lookFrom } from '../src/data.js';
import { Db, code } from './db.js';
import { Friends } from './friends.js';
import { Makers } from './makers.js';
import { Room, metaOf } from './room.js';
import { rude, tidy } from './words.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), num = (v, d) => (v === undefined || v === '' || !Number.isFinite(+v) ? d : +v);

const HOUSE = [['OPEN01', 'The Open Sea', 'Everyone is welcome. A good place to start.'], ['OPEN02', 'Freeport', 'Everyone is welcome. Trade, race and hunt.'], ['OPEN03', 'Dead Reckoning', 'Everyone is welcome. Expect a fight.']];
export function start(env = process.env) {
  const cfg = {
    port: num(env.PORT, 8787), host: env.HOST || '127.0.0.1', data: env.DATA || join(ROOT, 'server/data'), proxy: env.TRUST_PROXY === '1',
    origins: (env.ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean), // other sites that may use this server. The page it serves itself always may.
    captains: num(env.MAX_CAPTAINS, 60), perIp: num(env.MAX_PER_IP, 12), perOwner: num(env.MAX_SEAS, 3), max: 20, grace: num(env.GRACE_MS, 9000), idle: num(env.IDLE_MS, 20 * 60e3), limits: env.LIMITS !== '0',
  };
  if (cfg.data !== ':memory:') mkdirSync(cfg.data, { recursive: true });
  const db = new Db(cfg.data === ':memory:' ? ':memory:' : join(cfg.data, 'harbour.db')), rooms = new Map(), log = (...a) => { if (env.QUIET !== '1') console.log(new Date().toISOString(), ...a); };
  const makers = new Makers(env.GITHUB_REPO, log); makers.read(); setInterval(() => makers.read(), 3 * 36e5).unref();
  const friends = new Friends(db, { token: env.KOFI_TOKEN, goal: num(env.FUND_GOAL, 0), currency: env.FUND_CURRENCY || 'USD' }, log);
  // Servers that belong to everyone, so the list is never empty.
  if (env.HOUSE !== '0') for (const [id, name, about] of HOUSE) if (!db.row(id)) { const g = newWorld(name); g.id = id; db.make({ id, name, flag: 'un', about, owner: null, open: 1, max: 20, meta: metaOf(g) }, g); }

  // ---------------------------------------------------------------- how often one address may ask
  const buckets = new Map();
  const allow = (key, n, sec) => { if (!cfg.limits) return true; const t = Date.now() / 1000, b = buckets.get(key) || { v: n, t }; b.v = Math.min(n, b.v + ((t - b.t) * n) / sec); b.t = t; b.sec = sec; buckets.set(key, b); if (b.v < 1) return false; b.v--; return true; };
  const ipOf = (q) => (cfg.proxy && String(q.headers['x-forwarded-for'] || '').split(',').at(-1).trim()) || q.socket.remoteAddress || '?';
  const okOrigin = (q) => { const o = q.headers.origin; if (!o) return true; if (cfg.origins.includes(o)) return true; try { return new URL(o).host === q.headers.host; } catch { return false; } };
  const online = () => { let n = 0; for (const r of rooms.values()) n += r.n; return n; };

  // ---------------------------------------------------------------- seas
  const open = (id) => { let r = rooms.get(id); if (r) return r; const w = db.row(id); if (!w) return null; r = new Room(db, w, db.load(id), cfg); r.sim.makers = [...makers.names, ...friends.names]; rooms.set(id, r); return r; };
  const shut = (r, why) => { try { r.close(why); } catch (e) { log('could not save', r.id, e); } rooms.delete(r.id); };
  const view = (w, me) => { const r = rooms.get(w.id), m = r ? r.live() : { n: 0, on: [], ev: null, war: null, ...JSON.parse(w.meta) }; return { id: w.id, name: w.name, flag: w.flag, about: w.about, host: w.host || (w.owner ? '' : 'everyone'), open: !!w.open, max: w.max, created: w.created, active: r?.n ? Date.now() : w.active, season: w.season, mine: !!me && w.owner === me, players: m.n && r ? m.n : 0, known: r ? Object.keys(r.g.players).length : m.n, on: r ? m.on : [], step: m.step, own: m.own, seed: m.seed, t: m.t, top: m.top, ev: m.ev || null, war: m.war ?? null }; };
  const fields = (b, part) => { // what an owner may write on the board
    const v = {}, no = (m) => { throw { s: 400, m }; };
    if (b.name !== undefined || !part) { v.name = tidy(b.name, 28); if (v.name.length < 3) no('Give your server a name of at least three letters.'); if (rude(v.name)) no('Pick a kinder name.'); }
    if (b.about !== undefined || !part) { v.about = tidy(b.about, 160); if (rude(v.about)) no('Pick kinder words.'); }
    if (b.flag !== undefined || !part) { v.flag = String(b.flag); if (!Object.hasOwn(FLAGS, v.flag)) no('Choose a flag for your server.'); }
    if (b.max !== undefined || !part) { v.max = b.max | 0; if (v.max < 2 || v.max > cfg.max) no(`A server holds 2 to ${cfg.max} captains.`); }
    if (b.open !== undefined || !part) v.open = b.open ? 1 : 0;
    return v;
  };
  const person = (b, me) => { const v = {}; if (b.name !== undefined) { v.name = tidy(b.name, 18); if (v.name.length < 2 || rude(v.name)) throw { s: 400, m: 'Pick another name.' }; if (db.taken(v.name, me)) throw { s: 409, m: 'That name belongs to someone. Log in, or pick another.' }; } if (b.color !== undefined) v.color = Math.max(0, Math.min(19, b.color | 0)); const L = lookFrom(b); if (b.flag !== undefined) v.flag = Object.hasOwn(FLAGS, L.flag) ? L.flag : ''; for (const k of ['av', 'skin', 'build', 'draw']) if (b[k] !== undefined) v[k] = L[k]; return v; };
  const pub = (u) => ({ id: u.id, name: u.name, color: u.color, flag: u.flag, av: u.av, skin: u.skin, build: u.build, draw: u.draw, account: !!u.login, created: u.created, ...db.stats(u.id) });
  const pass = (p) => { if (typeof p !== 'string' || p.length < 8 || p.length > 100) throw { s: 400, m: 'A password needs at least eight characters.' }; return p; };

  // ---------------------------------------------------------------- the desk
  const need = (u, account) => { if (!u) throw { s: 401, m: 'Log in again.' }; if (account && !u.login) throw { s: 403, m: 'Make an account first. It keeps your servers yours.' }; return u; };
  const mineOf = (id, u) => { const w = db.row(id); if (!w) throw { s: 404, m: 'That server is gone.' }; if (w.owner !== need(u).id) throw { s: 403, m: 'Only its owner can do that.' }; return w; };
  const often = (key, n, sec) => { if (!allow(key, n, sec)) throw { s: 429, m: 'Too many tries. Wait a moment.' }; };
  const API = {
    'GET /health': () => ({ ok: 1, v: PROTO, captains: online(), room: cfg.captains, seas: rooms.size }),
    'POST /guest': ({ b, ip }) => { often('g' + ip, 30, 3600); let v; const w = person({ ...b, name: undefined }); try { v = person({ name: b.name || 'Captain' }); } catch { v = { name: `Captain ${code(3)}` }; } const id = db.guest({ color: 0, flag: '', av: 0, skin: 0, build: 0, ...w, ...v }); return { token: db.token(id), me: pub(db.one('SELECT * FROM users WHERE id = ?', id)) }; },
    'GET /me': ({ u }) => { need(u); db.run('UPDATE users SET seen = ? WHERE id = ?', Date.now(), u.id); return { me: pub(u), ...db.mine(u.id) }; },
    'PATCH /me': ({ u, b }) => { need(u); if (u.login && b.name !== undefined && String(b.name).toLowerCase() !== u.login) throw { s: 400, m: 'The name of an account stays as it is.' }; db.edit(u.id, person(b, u.id)); return { me: pub(db.one('SELECT * FROM users WHERE id = ?', u.id)) }; },
    'DELETE /me': async ({ u, b, ip }) => { need(u); often('l' + ip, 10, 600); if (u.login && !(await db.login(u.name, String(b.pass || '')))) throw { s: 403, m: 'That is not your password.' }; for (const r of rooms.values()) r.kick(u.id, 'auth'); db.forget(u.id); return { ok: 1 }; },
    'POST /signup': async ({ u, b, ip }) => {
      often('s' + ip, 8, 3600); const name = tidy(b.name, 18); if (!/^[\p{L}\p{N}][\p{L}\p{N} _.'-]{1,16}[\p{L}\p{N}]$/u.test(name)) throw { s: 400, m: 'A name has 3 to 18 letters or digits.' }; if (rude(name)) throw { s: 400, m: 'Pick another name.' }; pass(b.pass); if (u?.login) throw { s: 400, m: 'You already have an account.' }; if (db.taken(name, u?.id)) throw { s: 409, m: 'That name is taken.' };
      const id = u?.id || db.guest({ color: 0, flag: '', av: 0, skin: 0, build: 0, ...person({ ...b, name: undefined }), name }), recovery = await db.signup(id, name, b.pass); if (!recovery) throw { s: 409, m: 'That name is taken.' }; return { token: db.token(id), me: pub(db.one('SELECT * FROM users WHERE id = ?', id)), recovery };
    },
    'POST /login': async ({ b, ip }) => { const name = tidy(b.name, 18); often('l' + ip, 15, 600); often('n' + name.toLowerCase(), 10, 600); const u = await db.login(name, String(b.pass || '').slice(0, 100)); if (!u) throw { s: 403, m: 'Wrong name or password.' }; return { token: db.token(u.id), me: pub(u), ...db.mine(u.id) }; },
    'POST /recover': async ({ b, ip }) => { often('l' + ip, 15, 600); const name = tidy(b.name, 18); often('n' + name.toLowerCase(), 10, 600); const r = await db.recover(name, String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20), pass(b.pass)); if (!r) throw { s: 403, m: 'Wrong name or recovery code.' }; return { token: db.token(r.u.id), me: pub(r.u), recovery: r.r, ...db.mine(r.u.id) }; },
    'POST /logout': ({ t }) => { if (t) db.logout(t); return { ok: 1 }; },
    'GET /makers': () => ({ makers: makers.list.map((m) => ({ ...m, pic: makers.faces.has(m.n) })) }),
    'GET /friends': () => ({ friends: friends.names, part: friends.part }),
    'POST /kofi': ({ b }) => { friends.take(b); return { ok: 1 }; },
    'GET /top': () => ({ top: db.top() }),
    'GET /seas': ({ u }) => ({ seas: db.list(u?.id).map((w) => { const v = view(w, u?.id); v.on = v.on.slice(0, 20).map(({ n, fl, av, c, f }) => ({ n, fl, av, c, f })); return v; }), captains: online(), room: cfg.captains, ...(u ? db.mine(u.id) : { fav: [], seen: [] }) }),
    'POST /seas': ({ u, b, ip }) => { need(u, 1); often('w' + ip, 10, 3600); if (db.owned(u.id) >= cfg.perOwner) throw { s: 400, m: `You can keep ${cfg.perOwner} servers. Delete one to open another.` }; const v = fields(b), g = newWorld(v.name); while (db.row(g.id)) g.id = code(6); db.make({ ...v, id: g.id, owner: u.id, meta: metaOf(g) }, g); log('new sea', g.id); return { sea: view(db.row(g.id), u.id) }; },
    'GET /seas/:id': ({ u, id }) => { const w = db.row(id); if (!w) throw { s: 404, m: 'No server has that code.' }; return { sea: view(w, u?.id) }; },
    'PATCH /seas/:id': ({ u, id, b }) => { const w = mineOf(id, u); db.set(w.id, fields(b, 1)); const r = rooms.get(id); if (r) { r.w = db.row(id); r.tell(); } return { sea: view(db.row(id), u.id) }; },
    'DELETE /seas/:id': ({ u, id }) => { mineOf(id, u); const r = rooms.get(id); if (r) shut(r, 'gone'); db.sink(id); return { ok: 1 }; },
    'POST /seas/:id/season': ({ u, id }) => { // a new map and an empty chart. Captains keep their fame and skills.
      const w = mineOf(id, u); let r = rooms.get(id); if (r) shut(r, 'kicked'); const old = db.load(id), g = newWorld(w.name); g.id = id; for (const [k, p] of Object.entries(old.players)) if (p.fame >= 1) g.players[k] = { rep: [0, 0, 0, 0, 0], quests: [], maps: [], port: 0, s: null, name: p.name, color: p.color, flag: p.flag, av: p.av, build: p.build, fame: p.fame, perks: p.perks, skin: p.skin, sunk: p.sunk, at: p.at };
      db.set(id, { season: w.season + 1 }); db.keep(id, g, metaOf(g)); return { sea: view(db.row(id), u.id) };
    },
    'POST /seas/:id/fav': ({ u, id, b }) => { need(u); if (!db.row(id)) throw { s: 404, m: 'That server is gone.' }; db.fav(u.id, id, !!b.on); return { ok: 1 }; },
    'POST /seas/:id/kick': ({ u, id, b }) => { mineOf(id, u); const p = String(b.pid); if (p === u.id) throw { s: 400, m: 'That is you.' }; db.ban(p, id, b.ban ? 1 : 0); rooms.get(id)?.kick(p, b.ban ? 'banned' : 'kicked'); return { ok: 1 }; },
    'POST /seas/:id/report': ({ u, id, b, ip }) => { need(u); often('r' + ip, 5, 3600); if (!db.row(id)) throw { s: 404, m: 'That server is gone.' }; db.report(u.id, id, tidy(b.why, 300)); log('report on', id); return { ok: 1 }; },
  };
  const read = (q, form) => new Promise((ok, no) => { let s = ''; q.setEncoding('utf8'); q.on('data', (c) => { s += c; if (s.length > (form ? 32768 : 4096)) { no({ s: 413, m: 'Too long.' }); q.destroy(); } }); q.on('end', () => { try { const v = s ? JSON.parse(form ? new URLSearchParams(s).get('data') : s) : {}; ok(v && typeof v === 'object' && !Array.isArray(v) ? v : {}); } catch { no({ s: 400, m: 'Not readable.' }); } }); q.on('error', no); });

  // ---------------------------------------------------------------- the page itself
  const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.bin': 'application/octet-stream', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8' };
  const file = (q, s, path) => {
    const p = path === '/' ? '/index.html' : path, full = normalize(join(ROOT, p)); if (!/^\/(index\.html|style\.css|(src|vendor|assets)\/[\w./-]+)$/.test(p) || p.includes('..') || !TYPE[extname(p)]) { s.writeHead(404, { 'content-type': 'text/plain' }); return s.end('Not here'); }
    let st; try { st = statSync(full); } catch { st = null; } if (!st?.isFile()) { s.writeHead(404, { 'content-type': 'text/plain' }); return s.end('Not here'); }
    const tag = `"${st.size.toString(36)}-${(st.mtimeMs | 0).toString(36)}"`, h = { 'content-type': TYPE[extname(p)], etag: tag, 'cache-control': /^\/(assets|vendor)\//.test(p) ? 'public, max-age=604800, stale-while-revalidate=2592000' : 'no-cache', 'x-content-type-options': 'nosniff', 'accept-ranges': 'bytes' };
    if (q.headers['if-none-match'] === tag) { s.writeHead(304, h); return s.end(); } const m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || ''); let a = 0, b = st.size - 1, c = 200;
    if (m && (m[1] || m[2])) { a = m[1] ? +m[1] : Math.max(0, st.size - +m[2]); b = m[1] && m[2] ? Math.min(b, +m[2]) : b; if (a > b) { s.writeHead(416, { 'content-range': `bytes */${st.size}` }); return s.end(); } c = 206; h['content-range'] = `bytes ${a}-${b}/${st.size}`; }
    h['content-length'] = b - a + 1; s.writeHead(c, h); if (q.method === 'HEAD') return s.end(); createReadStream(full, { start: a, end: b }).on('error', () => s.destroy()).pipe(s);
  };
  const server = createServer(async (q, s) => {
    let path; try { path = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { s.writeHead(400); return s.end(); }
    if (!path.startsWith('/api/')) { if (q.method !== 'GET' && q.method !== 'HEAD') { s.writeHead(405); return s.end(); } return file(q, s, path); }
    const pic = path === '/api/makers.svg' ? { type: 'image/svg+xml', data: makers.svg() } : path.startsWith('/api/face/') && makers.faces.get(path.slice(10));
    if (pic && (q.method === 'GET' || q.method === 'HEAD')) { s.writeHead(200, { 'content-type': pic.type, 'cache-control': 'public, max-age=21600', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; img-src data:; sandbox" }); return s.end(q.method === 'HEAD' ? undefined : pic.data); }
    const h = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', vary: 'origin' }, send = (c, v) => { s.writeHead(c, h); s.end(JSON.stringify(v)); };
    if (!okOrigin(q)) return send(403, { error: 'Not from there.' }); if (q.headers.origin) { h['access-control-allow-origin'] = q.headers.origin; h['access-control-allow-headers'] = 'authorization, content-type'; h['access-control-allow-methods'] = 'GET, POST, PATCH, DELETE'; h['access-control-max-age'] = '86400'; h['timing-allow-origin'] = q.headers.origin; } if (q.method === 'OPTIONS') { s.writeHead(204, h); return s.end(); }
    try {
      const ip = ipOf(q); if (!allow('a' + ip, 240, 60)) throw { s: 429, m: 'Slow down a little.' }; const m = /^\/api(\/seas)\/([A-Z0-9]{6})(\/\w+)?$/.exec(path), f = API[`${q.method} ${m ? `/seas/:id${m[3] || ''}` : path.slice(4)}`]; if (!f) throw { s: 404, m: 'Not here.' };
      const t = /^Bearer (.+)$/.exec(q.headers.authorization || '')?.[1], b = q.method === 'GET' ? {} : await read(q, path === '/api/kofi'); send(200, await f({ u: t ? db.who(t) : undefined, t, b, ip, id: m?.[2] }));
    } catch (e) { if (e?.s) send(e.s, { error: e.m }); else { log('error', path, e); if (!s.headersSent) send(500, { error: 'Something broke on our side.' }); } }
  });
  server.requestTimeout = 15000; server.headersTimeout = 10000;

  // ---------------------------------------------------------------- captains on the line
  const ips = new Map(), wss = new WebSocketServer({ noServer: true, maxPayload: 4096, perMessageDeflate: false });
  server.on('upgrade', (q, sock, head) => {
    const no = (c) => { sock.end(`HTTP/1.1 ${c}\r\nConnection: close\r\n\r\n`); }, ip = ipOf(q); sock.on('error', () => {}); if (new URL(q.url, 'http://x').pathname !== '/ws') return no('404 Not Found'); if (!okOrigin(q)) return no('403 Forbidden'); if ((cfg.limits && (ips.get(ip) || 0) >= cfg.perIp) || !allow('c' + ip, 40, 60)) return no('429 Too Many Requests');
    ips.set(ip, (ips.get(ip) || 0) + 1); let left = 0; const leave = () => { if (left++) return; const n = ips.get(ip) - 1; if (n > 0) ips.set(ip, n); else ips.delete(ip); }; sock.on('close', leave); wss.handleUpgrade(q, sock, head, (w) => wss.emit('connection', w));
  });
  wss.on('connection', (w) => {
    let l = null, r = null, v = 60, at = Date.now(); w.live = 1; w.on('pong', () => { w.live = 1; }); w.on('error', () => {}); const say = (m) => { if (w.readyState === 1) w.send(typeof m === 'string' ? m : Buffer.from(m)); };
    const bye = (why) => { say(JSON.stringify({ k: 'bye', why })); w.close(1000); setTimeout(() => w.terminate(), 1500).unref(); }, late = setTimeout(() => { if (!l) w.terminate(); }, 8000);
    w.on('message', (m, bin) => {
      const t = Date.now(); v = Math.min(60, v + ((t - at) / 1000) * 45); at = t; if (v < 1) return; v--; if (bin) return; let d; try { d = JSON.parse(m); } catch { return; } if (!d || typeof d !== 'object') return;
      try {
        if (l) { if (l.gone) return; if (d.k === 'png') say(JSON.stringify({ k: 'png', t: +d.t || 0 })); else r.recv(l, d); return; } if (d.k !== 'hello') return;
        if (d.v !== PROTO) return bye('old'); const u = db.who(d.token); if (!u) return bye('auth'); const id = String(d.room || ''), row = /^[A-Z0-9]{6}$/.test(id) && db.row(id); if (!row) return bye('gone'); if (db.banned(u.id, id) && row.owner !== u.id) return bye('banned');
        const here = rooms.get(id), again = here?.links.has(u.id); if (!again && online() >= cfg.captains) return bye('busy'); if (!again && here && here.n >= row.max) return bye('full'); r = open(id); clearTimeout(late); for (const o of rooms.values()) if (o !== r) o.kick(u.id, 'twice'); // one ship at a time
        l = { u, pid: u.id, send: say, end: bye, slow: () => w.bufferedAmount > 200000 }; r.join(l); log('aboard', id, r.n);
      } catch (e) { log('error in', r?.id, e); bye(''); }
    });
    w.on('close', () => { clearTimeout(late); if (l) r.drop(l); });
  });

  // ---------------------------------------------------------------- time
  let last = performance.now(), load = 0; const beat = setInterval(() => {
    const t = performance.now(), dt = Math.min(1, (t - last) / 1000); last = t;
    for (const r of rooms.values()) { try { r.pump(dt); } catch (e) { log('sea', r.id, 'broke', e); try { for (const l of [...r.links.values()]) l.end(''); } catch { /* gone */ } rooms.delete(r.id); continue; } if (r.empty > 20) shut(r); } // the last good save stays
    load += (performance.now() - t - load) * 0.02;
  }, 33);
  const slow = setInterval(() => { for (const w of wss.clients) { if (!w.live) { w.terminate(); continue; } w.live = 0; w.ping(); if (w.bufferedAmount > 4e6) w.terminate(); } const t = Date.now() / 1000; for (const [k, b] of buckets) if (t - b.t > b.sec) buckets.delete(k); if (online()) log(`captains ${online()}, seas ${rooms.size}, ${load.toFixed(1)} ms a beat`); }, 30000);
  const day = setInterval(() => { try { db.sweep(); } catch (e) { log('sweep', e); } }, 6 * 36e5); for (const i of [slow, day]) i.unref();
  const stop = () => { clearInterval(beat); clearInterval(slow); clearInterval(day); for (const r of [...rooms.values()]) shut(r, ''); wss.close(); for (const w of wss.clients) setTimeout(() => w.terminate(), 200); server.closeAllConnections?.(); return new Promise((ok) => server.close(() => { db.close(); ok(); })); };
  return new Promise((ok) => server.listen(cfg.port, cfg.host, () => { log(`Open http://${cfg.host === '0.0.0.0' ? 'localhost' : cfg.host}:${server.address().port}`); ok({ port: server.address().port, stop, rooms, db, load: () => load }); }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = await start(); let n = 0; for (const k of ['SIGTERM', 'SIGINT']) process.on(k, async () => { if (n++) return; await s.stop(); process.exit(0); }); }
