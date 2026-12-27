// The harbour: finding a server, making one, and the account that keeps them.
import { SERVER } from './config.js';
import { CAPITALS, World, WORLD_R } from './core.js';
import { FAC_COLOR, COLORS } from './data.js';
import { FLAGS, flagSrc } from './flags.js';
import { NetSession } from './net.js';
import { facesHtml } from './home.js';
import { esc, face, ico } from './ui.js';
import { openFlag } from './flagroom.js';
import { EVT, cap } from './text.js';

const $ = (i) => document.getElementById(i);
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full */ } };
const SILENT = 'The server does not answer. Try again in a moment.';
const WHY = {
  full: 'That server is full. Try again soon, or pick another one.', gone: 'That server is gone. Its owner closed it.', banned: 'The owner of that server does not let you in.', kicked: 'You were sent off that server.',
  busy: 'Every ship we can float is at sea right now. Try again in a few minutes.', old: 'The game has a new version. Reload the page.', auth: 'Log in again to sail.',
  idle: 'You were away for a while, so your ship went back to port. Everything is saved.', twice: 'Your captain came aboard from another window.', timeout: SILENT, closed: SILENT,
};
export const why = (k) => WHY[k] || SILENT;
const flag = (c, big) => `<img class="fl ${big || ''}" src="${flagSrc(c)}" alt="${esc(FLAGS[c] || 'All nations')}" title="${esc(FLAGS[c] || 'All nations')}" loading="lazy">`;
const LOOK = ['color', 'flag', 'av', 'skin', 'build', 'draw'];
const TABS = [['all', 'All servers'], ['fav', 'Favourites'], ['seen', 'Recent'], ['mine', 'My servers'], ['top', 'Best captains']];
// a guess to start from. English browsers say US all over the world, so that one needs a second witness.
const home = () => { try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone, r = { 'Africa/Algiers': 'dz' }[z] || new Intl.Locale(navigator.language).region?.toLowerCase(); return FLAGS[r] && (r !== 'us' || z.startsWith('America/')) ? r : ''; } catch { return ''; } };
const freed = (s) => (s.own || []).filter((f) => f === 0).length;
const s1 = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export class Harbour {
  constructor(app) {
    this.app = app; this.box = app.meI.tmp ? sessionStorage : localStorage; this.token = this.box.getItem('lt.token') || ''; this.me = null;
    this.seas = []; this.favs = new Set(); this.seen = []; this.tab = 'all'; this.q = ''; this.sort = 'players'; this.dir = -1; this.full = read('lt.full', 0); this.empty = read('lt.empty', 0); this.sel = '';
    this.state = 'new'; this.err = ''; this.ping = 0; this.online = 0; this.makers = read('lt.makers', []); this.friends = read('lt.friends', []); this.part = null;
  }
  keep(t) { this.token = t || ''; if (t) this.box.setItem('lt.token', t); else this.box.removeItem('lt.token'); }
  async api(m, p, b) {
    let r; try {
      r = await fetch(`${SERVER}/api${p}`, { method: m, headers: { ...(b ? { 'content-type': 'application/json' } : {}), ...(this.token ? { authorization: `Bearer ${this.token}` } : {}) }, ...(b ? { body: JSON.stringify(b) } : {}), signal: AbortSignal.timeout(9000) });
    } catch { throw new Error(SILENT); }
    const d = await r.json().catch(() => null); if (r.status === 401 && this.token) { this.keep(''); this.me = null; }
    if (!r.ok || !d) throw Object.assign(new Error(d?.error || SILENT), { status: d ? r.status : 0 }); return d;
  }
  take(d) {
    if (d.token) this.keep(d.token); if (d.fav) this.favs = new Set(d.fav); if (d.seen) this.seen = d.seen; if (!d.me) return;
    this.me = d.me; if (d.me.account) { const m = this.app.meI; m.name = d.me.name; for (const k of LOOK) m[k] = d.me[k]; this.app.saveMe(); this.app.D?.wear(this.app.info()); }
  }

  // ------------------------------------------------------------ who you are
  async start() { // one quiet look at the server when the game opens
    if (this.token) try { this.take(await this.api('GET', '/me')); } catch { /* shown when it matters */ } await this.load(); this.redraw(); try { this.makers = (await this.api('GET', '/makers')).makers; write('lt.makers', this.makers); } catch { /* the last list */ } try { const f = await this.api('GET', '/friends'); this.friends = f.friends; this.part = f.part; write('lt.friends', f.friends); } catch { /* the last list */ } try { this.tops = (await this.api('GET', '/top')).top; this.redraw(); } catch { /* not today */ }
  }
  async someone() { // everybody can play. A guest becomes an account later without losing anything.
    const m = this.app.info(), v = { name: m.name }; for (const k of LOOK) v[k] = m[k];
    if (this.token && !this.me) try { this.take(await this.api('GET', '/me')); } catch (e) { if (e.status !== 401) throw e; }
    if (!this.token) return this.take(await this.api('POST', '/guest', v)); const o = this.me; if (o.account) v.name = o.name;
    if (o.name !== v.name || LOOK.some((k) => o[k] !== v[k])) this.take(await this.api('PATCH', '/me', v));
  }

  // ------------------------------------------------------------ the list
  async load() {
    try {
      const d = await this.api('GET', '/seas'); this.seas = d.seas; this.online = d.captains; if (this.token) { this.favs = new Set(d.fav); this.seen = d.seen; } this.state = 'ok';
      const t = performance.now(); await this.api('GET', '/health'); const e = performance.getEntriesByName(`${SERVER}/api/health`).at(-1), p = e?.requestStart ? e.responseStart - e.requestStart : performance.now() - t; performance.clearResourceTimings(); // the browser's own clock: our frames do not count this.ping = this.ping ? this.ping * 0.6 + p * 0.4 : p;
    } catch { this.state = 'down'; }
  }
  poll() { clearInterval(this.pt); this.pt = setInterval(async () => { if (this.app.S || this.app.scr !== 'seas') { clearInterval(this.pt); return; } if (document.hidden) return; await this.load(); if (this.app.scr === 'seas') this.fill(); }, 5000); }
  last() { for (const v of this.seen) { const s = this.seas.find((q) => q.id === v.world); if (s) return s; } return null; }
  rows() {
    const at = new Map(this.seen.map((v, i) => [v.world, i])), q = this.q.trim().toLowerCase();
    let L = this.seas.filter((s) => (this.tab === 'all' ? s.open : this.tab === 'fav' ? this.favs.has(s.id) : this.tab === 'seen' ? at.has(s.id) : s.mine));
    if (q) L = L.filter((s) => `${s.name} ${s.host} ${FLAGS[s.flag] || ''} ${s.about} ${s.id}`.toLowerCase().includes(q));
    if (this.tab === 'all') { if (this.full) L = L.filter((s) => s.players < s.max); if (this.empty) L = L.filter((s) => s.players > 0); }
    if (this.tab === 'seen' && this.sort === 'players') return L.sort((a, b) => at.get(a.id) - at.get(b.id));
    const v = { players: (s) => s.players * 1e6 + Math.min(9e5, s.known), name: (s) => s.name.toLowerCase(), own: freed, created: (s) => s.created }[this.sort];
    return L.sort((a, b) => { const x = v(a), y = v(b); return (x < y ? -1 : x > y ? 1 : 0) * this.dir || b.active - a.active; });
  }
  best() { return this.seas.filter((s) => s.open && s.players < s.max).sort((a, b) => b.players - a.players || (a.host ? 1 : 0) - (b.host ? 1 : 0) || b.active - a.active)[0]; }
  now(s) { return s.war !== null ? `<em class="war">${s.war < 0 ? 'Fighting the Admiral' : `War for ${esc(cap(s.war))}`}</em>` : s.ev ? `<em>${esc(EVT[s.ev.t]?.[0] || '')}</em>` : s.players ? 'Sailing' : 'Quiet'; }
  age(t) { const d = (Date.now() - t) / 864e5; return d < 1 ? 'today' : d < 60 ? s1(d | 0, 'day') : s1((d / 30.4) | 0, 'month'); }
  topHtml() {
    const T = this.top; if (!T) { this.api('GET', '/top').then((d) => { this.top = d.top; }).catch(() => { this.top = []; }).then(() => { this.fill(); setTimeout(() => { this.top = null; }, 60000); }); return '<p class="none">Reading the log books...</p>'; }
    if (!T.length) return '<p class="none">Nobody has a name here yet. Make an account, earn some fame, and be the first.</p>';
    return `<table><thead><tr><th></th><th>Captain</th><th>Fame</th><th>Ships sunk</th><th>Servers</th></tr></thead><tbody>${T.map((c, i) => `<tr class="${this.me?.account && c.n === this.me.name ? 'on' : ''}"><td class="n">${i + 1}</td><td><span class="cp">${face(c.av, c.c)}${c.fl ? flag(c.fl) : ''}<b>${esc(c.n)}</b></span></td><td class="n">${c.f}</td><td class="n">${c.k}</td><td class="n">${c.seas}</td></tr>`).join('')}</tbody></table>`;
  }
  tableHtml() {
    if (this.tab === 'top') return this.topHtml(); const L = this.rows();
    if (!L.length) {
      const N = { all: this.q || this.full || this.empty ? 'No server matches that.' : 'No servers yet. Make the first one.', fav: 'No favourites yet. Press the medal next to a server to keep it here.', seen: 'You have not sailed anywhere yet.', mine: this.me?.account ? 'You have no server yet. Make one: it is free and it is yours.' : 'Make an account and you can run your own servers, for free.' };
      return `<p class="none">${N[this.tab]}</p>`;
    }
    const th = (k, n, c = '') => `<th class="${c}" aria-sort="${this.sort === k ? (this.dir < 0 ? 'descending' : 'ascending') : 'none'}"><button data-a="h|sort|${k}">${n}${this.sort === k ? (this.dir < 0 ? ' ↓' : ' ↑') : ''}</button></th>`;
    const row = (s) => `<tr class="${s.id === this.sel ? 'on' : ''}" data-a="h|sel|${s.id}" data-id="${s.id}"><td><button class="nm" data-a="h|sel|${s.id}">${flag(s.flag)}<span><b>${esc(s.name)}</b>${s.open ? '' : '<em class="lk">private</em>'}<small>${s.host ? `by ${esc(s.host)}` : 'open to everyone'}</small></span></button></td><td class="pc"><b>${s.players}</b>/${s.max}<u><i style="width:${(s.players / s.max) * 100}%" class="${s.players >= s.max ? 'full' : ''}"></i></u></td><td class="w">${this.now(s)}</td><td class="n w">${freed(s)} of ${CAPITALS.length}</td><td class="n w">${this.age(s.created)}</td><td><button class="star ${this.favs.has(s.id) ? 'on' : ''}" data-a="h|fav|${s.id}" aria-label="Favourite" aria-pressed="${this.favs.has(s.id)}">${ico('fame')}</button></td></tr>`;
    return `<table><thead><tr>${th('name', 'Server')}${th('players', 'Captains')}<th class="w">Right now</th>${th('own', 'Ports freed', 'w')}${th('created', 'Age', 'w')}<th></th></tr></thead><tbody>${L.map(row).join('')}</tbody></table>`;
  }
  people(L) { return `<ul>${L.map((p) => `<li>${face(p.av, p.c)}${p.fl ? flag(p.fl) : ''}<b>${esc(p.n)}</b><em>${p.f}</em></li>`).join('')}</ul>`; }
  sideHtml() {
    const s = this.seas.find((q) => q.id === this.sel); if (!s || this.tab === 'top') return ''; const f = s.players >= s.max;
    return `<header>${flag(s.flag, 'big')}<div><h2>${esc(s.name)}</h2><p>${s.host ? `by ${esc(s.host)}, ` : ''}${esc(FLAGS[s.flag] || 'all nations')}</p></div></header>${s.about ? `<p class="ab">${esc(s.about)}</p>` : ''}<button class="pri go" data-a="h|join|${s.id}" ${f ? 'disabled' : ''}>${f ? 'Full right now' : 'Set sail'}</button>
      <canvas id="hmap" width="620" height="300" aria-label="Map of this sea"></canvas><dl><div><dt>Ports freed</dt><dd>${freed(s)} of ${CAPITALS.length}</dd></div><div><dt>Season</dt><dd>${s.season}</dd></div><div><dt>Right now</dt><dd>${this.now(s)}</dd></div><div><dt>Captains so far</dt><dd>${s.known}</dd></div></dl>
      <h3>Aboard now <small>${s.players} of ${s.max}</small></h3>${s.on.length ? this.people(s.on) : '<p class="dim">Nobody. The sea is yours.</p>'}${s.top?.length ? `<h3>Most feared here <small>fame</small></h3>${this.people(s.top)}` : ''}
      <div class="bts"><button data-a="h|link|${s.id}">${this.copied === s.id ? 'Link copied' : 'Copy invite link'}</button>${s.mine ? `<button data-a="h|edit|${s.id}">Change it</button>` : s.host ? `<button data-a="h|report|${s.id}">${this.told === s.id ? 'Thank you' : 'Report'}</button>` : ''}</div>`;
  }
  chart() { // the sea as it stands: islands, ports and who holds them
    const c = $('hmap'), s = this.seas.find((q) => q.id === this.sel); if (!c || !s?.own) return; const M = (this.wc ||= new Map()), W = M.get(s.seed) || new World(s.seed); M.set(s.seed, W); if (M.size > 6) M.delete(M.keys().next().value);
    const g = c.getContext('2d'), k = c.height / (WORLD_R * 2.04), w = 1.75, X = (x) => c.width / 2 + x * k * w, Y = (z) => c.height / 2 + z * k; g.fillStyle = '#d6c49e'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#93805a';
    for (const i of W.islands) { g.beginPath(); g.ellipse(X(i.x), Y(i.z), Math.max(1.5, i.r * k * w), Math.max(1.5, i.r * k), 0, 0, 7); g.fill(); }
    CAPITALS.forEach((p, i) => { g.beginPath(); g.arc(X(p.x), Y(p.z), 8, 0, 7); g.fillStyle = FAC_COLOR[s.own[i]] || '#555'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#2c1d0c'; g.stroke(); });
  }
  seasHtml() {
    const bar = `<div class="srch"><input id="hq" type="search" placeholder="Name, owner or country" aria-label="Search servers" value="${esc(this.q)}"><label><input type="checkbox" id="hfull" ${this.full ? 'checked' : ''}>Hide full</label><label><input type="checkbox" id="hempty" ${this.empty ? 'checked' : ''}>Hide empty</label><span></span><button data-a="h|quick">Quick play</button><button class="pri" data-a="h|make">Create a server</button></div>`;
    const body = this.state === 'down' ? '<p class="none">The server does not answer right now.</p><div class="none"><button data-a="h|again">Try again</button> <button data-a="scr|alone">Play alone</button></div>' : `<nav>${TABS.map(([k, n]) => `<button data-a="h|tab|${k}" class="${this.tab === k ? 'on' : ''}">${n}</button>`).join('')}</nav>${bar}<p class="err" role="alert">${esc(this.err)}</p><div class="split"><div class="tb" id="htb"></div><aside id="hside"></aside></div>`;
    return `<div class="hb"><div class="top"><button data-a="home">Back</button><h2>Servers</h2><span class="st">${this.stat()}</span>${this.chip()}</div>${body}</div>`;
  }
  stat() { return this.state === 'new' ? 'Asking the harbour...' : this.state === 'down' ? '' : `${s1(this.online, 'captain')} at sea, ${Math.round(this.ping)} ms away`; }
  chip() { return this.me?.account ? `<button class="chip" data-a="h|acct">${face(this.me.av, this.me.color)}${this.me.flag ? flag(this.me.flag) : ''}${esc(this.me.name)}</button>` : '<button class="chip" data-a="h|login">Log in</button>'; }
  fill() {
    const t = $('htb'), a = $('hside'); if (!t) { if (this.app.scr === 'seas') this.app.title(); return; } const L = this.tab === 'top' ? [] : this.rows(); if (!L.some((s) => s.id === this.sel)) this.sel = L[0]?.id || '';
    const st = document.querySelector('.hb .st'); if (st) st.textContent = this.stat(); const h = this.tableHtml(), y = t.scrollTop, fo = document.activeElement?.dataset?.a;
    if (h !== this.th || !t.firstChild) { this.th = h; t.innerHTML = h; t.scrollTop = y; if (fo?.startsWith('h|')) t.querySelector(`button[data-a="${fo}"]`)?.focus({ preventScroll: true }); }
    const v = this.sideHtml(), z = a.scrollTop; if (v !== this.sh || !a.firstChild) { this.sh = v; a.innerHTML = v; a.scrollTop = z; this.chart(); } a.hidden = !v;
  }
  redraw() { // news arrived while the title is open: never steal what somebody is typing
    const A = this.app; if (A.S || A.busy || A.scr === 'form') return; const a = document.activeElement, f = a?.id === 'nm' ? a.selectionStart : -1; if (a?.tagName === 'INPUT' && f < 0) return; A.title(); if (f >= 0) { const e = $('nm'); e?.focus(); e?.setSelectionRange(f, f); }
  }

  // ------------------------------------------------------------ forms
  flags(v, id) {
    return `<div class="fp" id="${id}"><button type="button" data-a="h|flags|${id}" class="cur">${v ? flag(v) : ''}<span>${v ? esc(FLAGS[v]) : 'Choose a flag'}</span></button><div hidden><input type="search" placeholder="Search a country" aria-label="Search a country"><div class="gr">${Object.entries(FLAGS).map(([c, n]) => `<button type="button" data-a="h|flag|${id}|${c}" data-n="${esc(n.toLowerCase())}">${flag(c)}<span>${esc(n)}</span></button>`).join('')}</div></div></div>`;
  }
  colours(m) { return `<div class="cols">${COLORS.map((c, i) => `<button type="button" style="background-color:${c}" class="${m.color === i ? 'on' : ''}" data-a="h|col|${i}" aria-label="Colour ${i + 1}"></button>`).join('')}</div>`; }
  formHtml() {
    const F = this.form, err = `<p class="err" role="alert">${esc(this.err)}</p>`, f = (id, n, x, note = '') => `<label class="f"><span>${n}</span><input id="${id}" ${x}>${note ? `<small>${note}</small>` : ''}</label>`;
    const bt = (n, c = '') => `<div class="col"><button class="pri" type="submit">${n}</button>${c}<button type="button" data-a="h|out">Back</button></div>`, name = (v) => f('hn', 'Captain name', `maxlength="18" autocomplete="username" required value="${esc(v ?? '')}"`);
    if (F.k === 'code') return `<h2>Keep this code</h2><p class="sub">It is the only way back in if you forget your password. We never ask for your email, so nobody can send it to you again.</p><p class="rc">${F.code.match(/.{4}/g).join(' ')}</p><div class="col"><button data-a="h|copy">${this.copied === 'code' ? 'Copied' : 'Copy it'}</button><button class="pri" data-a="h|kept">I have kept it</button></div>`;
    if (F.k === 'sign') return `<form id="hform"><h2>Make an account</h2><p class="sub">${F.then === 'make' ? 'Your server needs an owner. ' : ''}Your fame, your servers and your favourites follow you to any computer. No email needed.</p>${name(F.n || this.app.meI.name)}${f('hp', 'Password', 'type="password" minlength="8" maxlength="100" autocomplete="new-password" required', 'At least eight characters')}${err}${bt('Make my account', '<button type="button" data-a="h|login">I already have one</button>')}</form>`;
    if (F.k === 'login') return `<form id="hform"><h2>Log in</h2>${name(F.n)}${f('hp', 'Password', 'type="password" maxlength="100" autocomplete="current-password" required')}${err}${bt('Log in', '<button type="button" data-a="h|sign">Make an account</button><button type="button" data-a="h|lost">I forgot my password</button>')}</form>`;
    if (F.k === 'lost') return `<form id="hform"><h2>Forgot your password</h2><p class="sub">Use the code you kept when you made the account.</p>${name(F.n)}${f('hc', 'Recovery code', 'maxlength="20" autocomplete="off" required')}${f('hp', 'New password', 'type="password" minlength="8" maxlength="100" autocomplete="new-password" required')}${err}${bt('Set the new password')}</form>`;
    if (F.k === 'face') return facesHtml(this.app.meI, this.colours(this.app.meI), this.flags(this.app.meI.flag, 'hme'));
    if (F.k === 'acct') {
      const m = this.me; return `<h2>${esc(m.name)}</h2><p class="sub">${m.fame} fame, ${s1(m.sunk, 'ship')} sunk, ${s1(m.seas, 'server')} sailed.</p>${err}<div class="col"><button data-a="h|faces">Portrait, colour and country</button><button data-a="h|mine">My servers</button><button data-a="h|bye">Log out</button><button data-a="h|del">${F.sure ? 'Keep my account' : 'Delete my account'}</button>${F.sure ? '' : '<button data-a="h|out">Back</button>'}</div>${F.sure ? `<form id="hform">${f('hp', 'Your password, to delete the account for good', 'type="password" autocomplete="current-password" required', 'Your servers stay open, without an owner.')}<div class="col"><button class="bad" type="submit">Delete for good</button></div></form>` : ''}`;
    }
    const s = F.v || F.s || { name: '', about: '', max: 20, open: true }; if (F.flag === undefined) F.flag = F.s ? F.s.flag : this.app.meI.flag || home();
    return `<form id="hform"><h2>${F.s ? 'Change your server' : 'Create a server'}</h2>${F.s ? '' : '<p class="sub">It is free, it is yours, and its world is kept when everybody leaves.</p>'}<div class="f"><span>Flag</span>${this.flags(F.flag, 'hf')}</div>${f('sn', 'Name', `maxlength="28" minlength="3" required placeholder="Bay of Algiers" value="${esc(s.name)}"`)}${f('sa', 'What is it about?', `maxlength="160" placeholder="Friendly, big fights on Fridays" value="${esc(s.about)}"`)}<label class="f"><span>Captains, at most <b id="sml">${s.max}</b></span><input id="sm" type="range" min="2" max="20" value="${s.max}"></label><label class="ck"><input id="so" type="checkbox" ${s.open ? 'checked' : ''}><span>Show it in the list<small>If not, only people with your link can find it.</small></span></label>${err}${bt(F.s ? 'Save' : 'Create and set sail')}</form>${F.s ? `<div class="col"><button data-a="h|season">${F.sure === 'season' ? 'Yes, draw a new map. Everybody keeps their fame.' : 'Start a new season'}</button><button data-a="h|sink" class="bad">${F.sure === 'sink' ? 'Yes, delete this server for good' : 'Delete this server'}</button></div>` : ''}`;
  }
  open(k, x = {}) {
    const A = this.app; this.err = ''; this.wait = 0; this.form = { k, back: A.scr === 'form' ? this.form?.back : A.scr, ...x }; A.scr = 'form'; A.title(); $('title')?.querySelector('form label:not(.ck) input')?.focus();
  }
  out() { const A = this.app; A.scr = this.form?.back || 'home'; this.form = null; this.err = ''; A.title(); if (A.scr === 'seas') this.poll(); }
  hold() { const F = this.form; if (F?.k === 'sea' && $('sn')) F.v = { name: $('sn').value.trim(), about: $('sa').value.trim(), max: +$('sm').value, open: $('so').checked }; return F?.v; } // what is typed survives a redraw
  async submit() {
    const F = this.form, v = (i) => $(i)?.value.trim() ?? '', p = $('hp')?.value; if (this.wait || !F) return; const b = $('hform').querySelector('[type=submit]'), say = (m) => { this.err = m; const q = document.querySelector('#title .err'); if (q) q.textContent = m; }; say(''); this.wait = 1; b.disabled = true;
    try {
      if ($('hn')) F.n = v('hn');
      if (F.k === 'sign') { if (!this.token) await this.someone(); this.take(this.last1 = await this.api('POST', '/signup', { name: F.n, pass: p })); const c = this.last1.recovery; this.last1 = null; await this.load(); this.open('code', { code: c, then: F.then }); }
      else if (F.k === 'login') { this.take(await this.api('POST', '/login', { name: F.n, pass: p })); await this.load(); if (F.then === 'make') this.open('sea'); else this.out(); }
      else if (F.k === 'lost') { const d = await this.api('POST', '/recover', { name: F.n, code: v('hc'), pass: p }); this.take(d); await this.load(); this.open('code', { code: d.recovery }); }
      else if (F.k === 'acct') { await this.api('DELETE', '/me', { pass: p }); this.forget(); }
      else {
        if (!F.flag) throw new Error('Choose a flag for your server.'); const s = { ...this.hold(), flag: F.flag }, d = F.s ? await this.api('PATCH', `/seas/${F.s.id}`, s) : await this.api('POST', '/seas', s); await this.load(); this.sel = d.sea.id; if (F.s) this.out(); else { this.form = null; this.join(d.sea.id); }
      }
    } catch (e) { say(e.message); }
    this.wait = 0; b.disabled = false;
  }
  forget() { this.keep(''); this.me = null; this.favs.clear(); this.seen = []; this.app.meI.name = ''; this.app.saveMe(); this.out(); this.load().then(() => this.redraw()); }

  // ------------------------------------------------------------ going aboard
  async join(id, quiet) {
    const A = this.app; clearInterval(this.pt); if (!quiet) { A.busy = 'Setting sail...'; A.title(); }
    try { await this.someone(); const S = new NetSession(`${SERVER.replace(/^http/, 'ws')}/ws`, id, { ...A.info(), pid: this.me.id }, this.token); await S.connect(); if (quiet && A.S !== quiet) { S.close(); return true; } A.busy = ''; A.begin(S); return true; } catch (e) {
      if (quiet) return e.message; A.busy = ''; this.err = WHY[e.message] || e.message; A.scr = 'seas'; this.sel = id; await this.load(); A.title(); this.poll(); return false;
    }
  }
  async again(S) { // the line broke. The ship stays in the water for a few seconds, so go straight back.
    const A = this.app; for (let i = 0; i < 9; i++) {
      await new Promise((r) => setTimeout(r, 400 + i * 900)); if (A.S !== S) return; const r = await this.join(S.code, S); if (r === true) { A.ui.modal.hidden = true; return; } if (WHY[r] && r !== 'timeout' && r !== 'closed') { S.why = r; break; }
    } if (A.S === S) { S.why ||= 'closed'; A.lost(); }
  }
  async find(code) { try { return (await this.api('GET', `/seas/${code}`)).sea; } catch { return null; } }
  owner(S) { // the captain list an owner gets in the pause menu
    if (!S.net || S.info?.owner !== S.pid) return ''; const L = S.players.filter((p) => p.pid !== S.pid); return `<h3>Your server</h3>${L.length ? L.map((p) => `<div class="row"><div class="tx"><b>${esc(p.n)}</b></div><div class="bs"><button data-a="h|kick|${p.pid}">Send off</button><button class="bad" data-a="h|ban|${p.pid}">Ban</button></div></div>`).join('') : '<p class="dim">You are alone here. Send someone the link.</p>'}`;
  }

  // ------------------------------------------------------------ buttons
  async do(n, a) {
    const A = this.app, id = a[0] === undefined ? '' : String(a[0]), oops = (e) => { this.err = e.message; A.title(); };
    if (n === 'go') { this.err = ''; A.scr = 'seas'; A.title(); await this.load(); if (A.scr === 'seas') { A.title(); this.poll(); } }
    else if (n === 'tab') { this.tab = id; this.err = ''; A.title(); }
    else if (n === 'sort') { if (this.sort === id) this.dir = -this.dir; else { this.sort = id; this.dir = id === 'name' ? 1 : -1; } this.fill(); }
    else if (n === 'sel') { this.sel = id; this.fill(); }
    else if (n === 'again') { this.state = 'new'; A.title(); await this.load(); A.title(); this.poll(); }
    else if (n === 'join') this.join(id);
    else if (n === 'quick') { if (this.state !== 'ok') await this.load(); const s = this.best(); if (s) this.join(s.id); else { this.err = this.state === 'ok' ? 'No server has a free place. Create one.' : ''; A.scr = 'seas'; A.title(); this.poll(); } }
    else if (n === 'fav') { const on = !this.favs.has(id); if (on) this.favs.add(id); else this.favs.delete(id); this.fill(); try { await this.someone(); await this.api('POST', `/seas/${id}/fav`, { on }); } catch (e) { oops(e); } }
    else if (n === 'link') { const u = `${location.origin}${location.pathname}?w=${id}`; try { await navigator.clipboard.writeText(u); this.copied = id; } catch { oops(new Error(u)); } this.fill(); setTimeout(() => { this.copied = ''; if (A.scr === 'seas') this.fill(); }, 2500); }
    else if (n === 'report') { if (this.told !== id) try { await this.someone(); await this.api('POST', `/seas/${id}/report`, { why: 'name or description' }); this.told = id; this.fill(); } catch (e) { oops(e); } }
    else if (n === 'make') { if (this.me?.account) this.open('sea'); else this.open('sign', { then: 'make' }); }
    else if (n === 'edit') this.open('sea', { s: this.seas.find((s) => s.id === id) });
    else if (n === 'sign' || n === 'login' || n === 'lost') this.open(n, { then: this.form?.then, n: $('hn')?.value });
    else if (n === 'acct') this.open('acct');
    else if (n === 'out') this.out();
    else if (n === 'kept') { if (this.form.then === 'make') this.open('sea'); else this.out(); }
    else if (n === 'copy') { try { await navigator.clipboard.writeText(this.form.code); this.copied = 'code'; A.title(); this.copied = ''; } catch { /* it is on the screen */ } }
    else if (n === 'mine') { this.tab = 'mine'; this.form = null; this.do('go', []); }
    else if (n === 'bye') { this.api('POST', '/logout', {}).catch(() => {}); this.forget(); }
    else if (n === 'del') { this.form.sure = !this.form.sure; A.title(); $('hp')?.focus(); }
    else if (n === 'season' || n === 'sink') {
      const F = this.form; if (F.sure !== n) { this.hold(); F.sure = n; A.title(); return; }
      try { if (n === 'sink') await this.api('DELETE', `/seas/${F.s.id}`); else await this.api('POST', `/seas/${F.s.id}/season`, {}); await this.load(); this.out(); } catch (e) { oops(e); }
    } else if (n === 'flags') { const e = $(id).lastElementChild; e.hidden = !e.hidden; if (!e.hidden) e.querySelector('input').focus(); }
    else if (n === 'flag') { const c = String(a[1]), e = $(id); if (id === 'hf') { this.form.flag = c; e.querySelector('.cur').innerHTML = `${flag(c)}<span>${esc(FLAGS[c])}</span>`; e.lastElementChild.hidden = true; } else this.wear({ flag: c }); }
    else if (n === 'col') this.wear({ color: a[0] });
    else if (n === 'draw') openFlag(A, (draw) => { this.wear({ draw }); if (A.S) A.S.cmd('flag', draw); });
    else if (n === 'faces') this.open('face'); else if (n === 'face') this.wear({ av: a[0] }); else if (n === 'ship') this.wear({ build: a[0] }); else if (n === 'paint') this.wear({ skin: a[0] });
    else if (n === 'tops') { this.tab = 'top'; this.do('go', []); }
    else if (n === 'kick' || n === 'ban') { try { await this.api('POST', `/seas/${A.S.code}/kick`, { pid: id, ban: n === 'ban' }); A.ui.toast(n === 'ban' ? 'They will not come back.' : 'Sent off.', 'good'); } catch (e) { A.ui.toast(e.message, 'bad'); } A.ui.modal.hidden = true; }
  }
  wear(v) { const A = this.app; Object.assign(A.meI, v); if (this.me) Object.assign(this.me, v); A.saveMe(); if (!A.S) A.D?.wear(A.info()); if (this.token) { clearTimeout(this.mt); this.wv = { ...this.wv, ...v }; this.mt = setTimeout(() => { this.api('PATCH', '/me', this.wv).catch(() => {}); this.wv = null; }, 500); } if (!A.S) A.title(); }
  input(e) {
    const t = e.target; if (t.id === 'hq') { this.q = t.value; this.fill(); } else if (t.id === 'hfull' || t.id === 'hempty') { const k = t.id.slice(1); this[k] = +t.checked; write(`lt.${k}`, this[k]); this.fill(); } else if (t.id === 'sm') $('sml').textContent = t.value;
    else if (t.closest?.('.fp')) { const q = t.value.trim().toLowerCase(); for (const b of t.nextElementSibling.children) b.hidden = !b.dataset.n.includes(q); }
  }
}
