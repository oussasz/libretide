// Who built the game: read from GitHub now and then, kept here, and shown to players by this server.
// A player's browser never talks to GitHub, so nobody is followed around.
import { rude } from './words.js';

const TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']), LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/, MAX = 60;
export class Makers {
  constructor(repo, log = () => {}, get = fetch) { this.repo = /^[\w.-]+\/[\w.-]+$/.test(repo || '') ? repo : ''; this.log = log; this.get = get; this.list = []; this.faces = new Map(); }
  get names() { return this.list.map((m) => m.n); }
  ask(url, accept) { return this.get(url, { headers: { accept, 'user-agent': 'game-server' }, signal: AbortSignal.timeout(12000) }); }
  async read() {
    if (!this.repo) return; let L = null;
    try { const r = await this.ask(`https://api.github.com/repos/${this.repo}/contributors?per_page=100`, 'application/vnd.github+json'); if (r.ok) L = await r.json(); else if (r.status !== 404) return this.log('makers: GitHub said', r.status); } catch (e) { return this.log('makers:', e.message); } // keep the last list
    L = Array.isArray(L) ? L.filter((m) => m?.type === 'User' && LOGIN.test(m.login) && !rude(m.login)).map((m) => ({ n: m.login, c: m.contributions | 0 })).sort((a, b) => b.c - a.c).slice(0, MAX) : [];
    if (!L.length && !this.list.length) L = [{ n: this.repo.split('/')[0], c: 0 }]; // a private or empty repository still has somebody who started it
    if (!L.length) return; for (const m of L) if (!this.faces.has(m.n)) await this.face(m.n); const on = new Set(L.map((m) => m.n)); for (const n of this.faces.keys()) if (!on.has(n)) this.faces.delete(n); this.list = L;
  }
  async face(n) {
    try {
      const r = await this.ask(`https://github.com/${n}.png?size=96`, 'image/*'), type = (r.headers.get('content-type') || '').split(';')[0]; if (!r.ok || !TYPES.has(type)) return;
      const data = Buffer.from(await r.arrayBuffer()); if (data.length < 2e5) this.faces.set(n, { type, data });
    } catch (e) { this.log('makers:', e.message); }
  }
  svg() { // one picture of everybody, for the README
    const W = 12, L = this.list, w = Math.max(1, Math.min(W, L.length)) * 72, h = Math.max(1, Math.ceil(L.length / W)) * 72;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><clipPath id="c"><circle cx="32" cy="32" r="32"/></clipPath>${L.map((m, i) => { const f = this.faces.get(m.n); return `<g transform="translate(${(i % W) * 72 + 4} ${((i / W) | 0) * 72 + 4})"><title>${m.n}</title><circle cx="32" cy="32" r="32" fill="#1b4152"/>${f ? `<image width="64" height="64" clip-path="url(#c)" href="data:${f.type};base64,${f.data.toString('base64')}"/>` : `<text x="32" y="42" font-family="Georgia, serif" font-size="28" fill="#e2b25a" text-anchor="middle">${m.n[0].toUpperCase()}</text>`}</g>`; }).join('')}</svg>`;
  }
}
