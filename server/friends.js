// Who sent the game a coin. Ko-fi tells this server about each one (its "webhook"), and the game says thank you by itself.
// Kept: the public name, the sum and the day. Never the email, the message or the address, and no name at all when the giver asked for none.
import { createHash, timingSafeEqual } from 'node:crypto';
import { rude, tidy } from './words.js';

const sha = (s) => createHash('sha256').update(String(s)).digest();
export class Friends {
  constructor(db, { token = '', goal = 0, currency = 'USD' } = {}, log = () => {}) {
    this.db = db; this.token = token; this.goal = goal; this.cur = currency; this.log = log;
    db.d.exec('CREATE TABLE IF NOT EXISTS gifts (id TEXT PRIMARY KEY, at INTEGER NOT NULL, name TEXT NOT NULL DEFAULT \'\', cents INTEGER NOT NULL, cur TEXT NOT NULL)');
  }
  take(d) { // one message from Ko-fi. It may come twice: the second changes nothing.
    if (!this.token || typeof d.verification_token !== 'string' || !timingSafeEqual(sha(d.verification_token), sha(this.token))) throw { s: 403, m: 'Not from there.' };
    const id = String(d.message_id || '').slice(0, 80), cents = Math.round(parseFloat(d.amount) * 100), cur = /^[A-Z]{3}$/.test(d.currency) ? d.currency : this.cur; if (!id || !(cents > 0 && cents < 1e8)) throw { s: 400, m: 'Not readable.' };
    let name = d.is_public === true ? tidy(d.from_name, 24) : ''; if (rude(name)) name = '';
    this.db.run('INSERT OR IGNORE INTO gifts VALUES (?,?,?,?,?)', id, Date.now(), name, cents, cur); this.log('a coin came in');
  }
  get names() { return this.db.all('SELECT name FROM gifts WHERE name <> \'\' GROUP BY name ORDER BY MAX(at) DESC LIMIT 60').map((r) => r.name); }
  get part() { // how much of this month's goal is there, 0 to 1. Nothing when there is no goal.
    if (!this.token || !this.goal) return null; const t = new Date(), c = this.db.one('SELECT COALESCE(SUM(cents),0) c FROM gifts WHERE cur = ? AND at >= ?', this.cur, Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1)).c; return Math.min(1, c / 100 / this.goal);
  }
}
