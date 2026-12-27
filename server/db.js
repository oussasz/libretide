// Accounts, servers and saves, in one SQLite file. No password is ever stored, only its scrypt hash.
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gzipSync, gunzipSync } from 'node:zlib';

const scrypt = promisify(scryptCb), sha = (s) => createHash('sha256').update(s).digest('hex'), now = () => Date.now();
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const code = (n) => Array.from(randomBytes(n), (b) => ABC[b % 32]).join('');
const hash = async (p, salt = randomBytes(16)) => `${salt.toString('hex')}:${(await scrypt(p, salt, 32)).toString('hex')}`;
const same = async (p, h) => { const [s, k] = (h || `${'0'.repeat(32)}:${'0'.repeat(64)}`).split(':'); return timingSafeEqual(await scrypt(p, Buffer.from(s, 'hex'), 32), Buffer.from(k, 'hex')) && !!h; };

export class Db {
  constructor(file) {
    const d = (this.d = new DatabaseSync(file));
    d.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;
      CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, login TEXT UNIQUE, pass TEXT, recover TEXT, color INTEGER NOT NULL DEFAULT 0, flag TEXT NOT NULL DEFAULT '', av INTEGER NOT NULL DEFAULT 0, skin INTEGER NOT NULL DEFAULT 0, build INTEGER NOT NULL DEFAULT 0, draw TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, seen INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS tokens (hash TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS worlds (id TEXT PRIMARY KEY, name TEXT NOT NULL, flag TEXT NOT NULL, about TEXT NOT NULL DEFAULT '', owner TEXT REFERENCES users(id) ON DELETE SET NULL, open INTEGER NOT NULL DEFAULT 1, max INTEGER NOT NULL, created INTEGER NOT NULL, active INTEGER NOT NULL, season INTEGER NOT NULL DEFAULT 1, meta TEXT NOT NULL, save BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS favs (user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, world TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE, PRIMARY KEY (user, world));
      CREATE TABLE IF NOT EXISTS visits (user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, world TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE, at INTEGER NOT NULL, fame INTEGER NOT NULL DEFAULT 0, sunk INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user, world));
      CREATE TABLE IF NOT EXISTS bans (user TEXT NOT NULL, world TEXT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY (user, world));
      CREATE TABLE IF NOT EXISTS reports (at INTEGER NOT NULL, user TEXT, world TEXT NOT NULL, why TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS worlds_active ON worlds (open, active DESC); CREATE INDEX IF NOT EXISTS visits_user ON visits (user, at DESC);`);
    // A column added after the first release goes here too, so that old files get it.
    for (const [t, c, how] of [['users', 'av', 'INTEGER NOT NULL DEFAULT 0'], ['users', 'skin', 'INTEGER NOT NULL DEFAULT 0'], ['users', 'build', 'INTEGER NOT NULL DEFAULT 0'], ['users', 'draw', "TEXT NOT NULL DEFAULT ''"]]) if (!d.prepare(`PRAGMA table_info(${t})`).all().some((x) => x.name === c)) d.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${how}`);
    this.q = {}; this.dead = 0;
  }
  p(sql) { return (this.q[sql] ||= this.d.prepare(sql)); }
  one(sql, ...a) { return this.p(sql).get(...a); }
  all(sql, ...a) { return this.p(sql).all(...a); }
  run(sql, ...a) { return this.p(sql).run(...a); }

  // ---------------------------------------------------------------- people
  token(user) { const t = randomBytes(24).toString('base64url'); this.run('INSERT INTO tokens VALUES (?,?,?)', sha(t), user, now()); this.run('DELETE FROM tokens WHERE user = ? AND hash NOT IN (SELECT hash FROM tokens WHERE user = ? ORDER BY created DESC LIMIT 12)', user, user); return t; }
  who(t) { return typeof t === 'string' && t.length < 80 ? this.one('SELECT u.* FROM tokens t JOIN users u ON u.id = t.user WHERE t.hash = ?', sha(t)) : undefined; }
  logout(t) { this.run('DELETE FROM tokens WHERE hash = ?', sha(t)); }
  guest(v) { const id = randomBytes(9).toString('base64url'); this.run('INSERT INTO users (id,name,color,flag,av,skin,build,draw,created,seen) VALUES (?,?,?,?,?,?,?,?,?,?)', id, v.name, v.color, v.flag, v.av, v.skin, v.build, v.draw || '', now(), now()); return id; }
  taken(name, but) { const u = this.one('SELECT id FROM users WHERE login = ?', name.toLowerCase()); return !!u && u.id !== but; }
  async signup(id, name, pass) { const r = code(12), h = await hash(pass), rh = await hash(r); if (this.taken(name, id)) return null; this.run('UPDATE users SET name = ?, login = ?, pass = ?, recover = ? WHERE id = ?', name, name.toLowerCase(), h, rh, id); return r; }
  async login(name, pass) { const u = this.one('SELECT * FROM users WHERE login = ?', name.toLowerCase()); return (await same(pass, u?.pass)) ? u : null; }
  async recover(name, rec, pass) { const u = this.one('SELECT * FROM users WHERE login = ?', name.toLowerCase()); if (!(await same(rec, u?.recover))) return null; const r = code(12), h = await hash(pass), rh = await hash(r); this.run('UPDATE users SET pass = ?, recover = ? WHERE id = ?', h, rh, u.id); this.run('DELETE FROM tokens WHERE user = ?', u.id); return { u, r }; }
  edit(id, v) { for (const k of ['name', 'color', 'flag', 'av', 'skin', 'build', 'draw']) if (v[k] !== undefined) this.run(`UPDATE users SET ${k} = ? WHERE id = ?`, v[k], id); }
  forget(id) { this.run('DELETE FROM users WHERE id = ?', id); }
  stats(id) { return this.one('SELECT COALESCE(SUM(fame),0) fame, COALESCE(SUM(sunk),0) sunk, COUNT(*) seas FROM visits WHERE user = ?', id); }
  top(n = 50) { return this.all('SELECT u.name n, u.flag fl, u.av av, u.color c, SUM(v.fame) f, SUM(v.sunk) k, COUNT(*) seas FROM visits v JOIN users u ON u.id = v.user WHERE u.login IS NOT NULL GROUP BY u.id HAVING SUM(v.fame) > 0 ORDER BY f DESC LIMIT ?', n); }

  // ---------------------------------------------------------------- servers
  make(w, save) { this.run('INSERT INTO worlds (id,name,flag,about,owner,open,max,created,active,meta,save) VALUES (?,?,?,?,?,?,?,?,?,?,?)', w.id, w.name, w.flag, w.about, w.owner, w.open, w.max, now(), now(), JSON.stringify(w.meta), gzipSync(JSON.stringify(save))); }
  row(id) { return this.one('SELECT w.id,w.name,w.flag,w.about,w.owner,w.open,w.max,w.created,w.active,w.season,w.meta,u.name host FROM worlds w LEFT JOIN users u ON u.id = w.owner WHERE w.id = ?', id); }
  load(id) { const r = this.one('SELECT save FROM worlds WHERE id = ?', id); return r && JSON.parse(gunzipSync(r.save)); }
  keep(id, save, meta) { this.run('UPDATE worlds SET save = ?, meta = ?, active = ? WHERE id = ?', gzipSync(JSON.stringify(save), { level: 3 }), JSON.stringify(meta), now(), id); }
  set(id, v) { for (const k of ['name', 'flag', 'about', 'open', 'max', 'season']) if (v[k] !== undefined) this.run(`UPDATE worlds SET ${k} = ? WHERE id = ?`, v[k], id); }
  sink(id) { this.run('DELETE FROM worlds WHERE id = ?', id); }
  list(me) {
    const f = 'SELECT w.id,w.name,w.flag,w.about,w.owner,w.open,w.max,w.created,w.active,w.season,w.meta,u.name host FROM worlds w LEFT JOIN users u ON u.id = w.owner';
    const L = new Map(this.all(`${f} WHERE w.open = 1 ORDER BY w.active DESC LIMIT 300`).map((w) => [w.id, w]));
    if (me) for (const w of [...this.all(`${f} WHERE w.owner = ?`, me), ...this.all(`${f} JOIN visits v ON v.world = w.id AND v.user = ? ORDER BY v.at DESC LIMIT 20`, me), ...this.all(`${f} JOIN favs v ON v.world = w.id AND v.user = ? LIMIT 100`, me)]) L.set(w.id, w);
    return [...L.values()];
  }
  mine(me) { return { fav: this.all('SELECT world FROM favs WHERE user = ?', me).map((r) => r.world), seen: this.all('SELECT world, at, fame FROM visits WHERE user = ? ORDER BY at DESC LIMIT 20', me) }; }
  owned(me) { return this.one('SELECT COUNT(*) n FROM worlds WHERE owner = ?', me).n; }
  fav(me, w, on) { this.run(on ? 'INSERT OR IGNORE INTO favs VALUES (?,?)' : 'DELETE FROM favs WHERE user = ? AND world = ?', me, w); }
  visit(me, w, fame, sunk) { this.run('INSERT INTO visits VALUES (?,?,?,?,?) ON CONFLICT (user, world) DO UPDATE SET at = excluded.at, fame = MAX(fame, excluded.fame), sunk = MAX(sunk, excluded.sunk)', me, w, now(), fame, sunk); }
  banned(me, w) { return !!this.one('SELECT 1 FROM bans WHERE user = ? AND world = ?', me, w); }
  ban(me, w, on = 1) { this.run(on ? 'INSERT OR REPLACE INTO bans VALUES (?,?,?)' : 'DELETE FROM bans WHERE user = ? AND world = ?', ...(on ? [me, w, now()] : [me, w])); }
  report(me, w, why) { this.run('INSERT INTO reports VALUES (?,?,?,?)', now(), me, w, why); }
  sweep() { // guests who never came back, and seas nobody has sailed for two months
    const D = 864e5; this.run('DELETE FROM users WHERE login IS NULL AND seen < ?', now() - 45 * D); this.run('DELETE FROM worlds WHERE active < ? AND owner IS NOT NULL AND id NOT IN (SELECT world FROM favs)', now() - 60 * D); this.run('DELETE FROM tokens WHERE created < ?', now() - 200 * D);
  }
  close() { this.d.close(); }
}
