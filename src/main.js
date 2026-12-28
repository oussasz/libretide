// Boot, title screen, input, and the loop.
import { clamp, dist, lerp, wrap, smooth, CAPITALS } from './core.js';
import { CLASSES, TOWER, rankOf } from './data.js';
import { newWorld, VB } from './sim.js';
import { HostSession, GuestSession, store } from './net.js';
import { Demo } from './demo.js';
import { loadTextures } from './gfx/mats.js';
import { View, CAMS } from './gfx/scene.js';
import { Audio2 } from './audio.js';
import { UI, COLORS, esc } from './ui.js';
import { Harbour, why } from './harbour.js';
import { NAME } from './config.js';
import { aboutHtml, helpHtml, keepHtml } from './about.js';
import { homeHtml } from './home.js';
import { Ashore } from './ashore.js';
import { N_FACE } from './data.js';
import { TOAST, EVT, FACN, MOD, BIO, cap } from './text.js';

const Q = new URLSearchParams(location.search), $ = (id) => document.getElementById(id), rid = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
const read = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return d; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

class App {
  constructor() {
    this.set = read('bt.set', { music: 0.6, sfx: 0.8, voice: 1, cam: 0, zm: [1, 1, 1, 1, 1], assist: 1 }); if (!CAMS[this.set.cam]) this.set.cam = 0; if (this.set.zm?.length !== CAMS.length) this.set.zm = [1, 1, 1, 1, 1]; this.meI = read('bt.me', { pid: '', name: '', color: 0 }); if (!this.meI.pid || !this.meI.name) { const N = ['Barnaby', 'Salty Ines', 'Black Rowan', 'Marlow', 'Redfern', 'Old Juno', 'Calico Wren', 'Grim Tobias', 'Isla Storm', 'Flint', 'Mad Percy', 'Coral', 'Hawkins', 'Sable', 'Briggs', 'Tempest']; this.meI.pid ||= rid(); this.meI.name ||= N[(Math.random() * N.length) | 0]; this.meI.color ||= (Math.random() * 8) | 0; this.saveMe(); } if (this.meI.av === undefined) { Object.assign(this.meI, { av: (Math.random() * N_FACE * 0.5) | 0, skin: 0, build: 0 }); this.saveMe(); } if (Q.has('pid')) this.meI = { ...this.meI, pid: Q.get('pid'), name: Q.get('name') || this.meI.name, tmp: 1 };
    this.S = null; this.sail = 0; this.keys = new Set(); this.mouse = { x: innerWidth / 2, y: innerHeight / 2, l: 0, r: 0 }; this.heat = 0; this.audio = new Audio2(this.set); this.ui = new UI(this); this.shore = new Ashore(this); this.join = (Q.get('w') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); this.scr = this.join ? 'join' : 'home'; this.err = ''; this.H = new Harbour(this); document.title = NAME; this.input();
  }
  zoomBy(k) { const i = this.set.cam, c = CAMS[i]; this.set.zm[i] = clamp(this.set.zm[i] * k, c.min, c.max); clearTimeout(this.zt); this.zt = setTimeout(() => this.saveSet(), 600); }
  view(i, quiet) { this.set.cam = (i + CAMS.length) % CAMS.length; this.saveSet(); if (!quiet) this.ui.camera(CAMS[this.set.cam]); }
  saveSet() { write('bt.set', this.set); }
  saveMe() { if (!this.meI.tmp) write('bt.me', { pid: this.meI.pid, name: this.meI.name, color: this.meI.color, flag: this.meI.flag || '', draw: this.meI.draw || '', av: this.meI.av, skin: this.meI.skin, build: this.meI.build }); }
  async boot() {
    const b = document.querySelector('#load b'); let gl = null; try { gl = document.createElement('canvas').getContext('webgl2'); } catch { /* none */ }
    if (!gl) { $('load').innerHTML = `<h1>${NAME}</h1><p>This browser cannot draw the sea. Turn on hardware acceleration, or open the game in Chrome, Edge or Firefox.</p>`; return; }
    await loadTextures((k) => { b.style.width = `${Math.round(k * 100)}%`; }); this.V = new View($('c')); this.V.onThunder = () => { this.audio.play('thunder', { v: 0.7, delay: 0.3 + Math.random() }); }; this.demo(); this.last = performance.now(); requestAnimationFrame((t) => this.frame(t)); setTimeout(() => { $('load').classList.add('out'); setTimeout(() => $('load').remove(), 800); }, 350); this.H.start();
  }
  demo() { this.D = new Demo({ day: 470, x: 330, z: 1905 }); this.D.on(() => {}); this.V.setSession(this.D); this.V.side = 0; document.body.classList.remove('play'); this.D.wear(this.info()); this.title(); }

  // ------------------------------------------------------------ title
  title() {
    let t = $('title'); if (!t) { t = document.createElement('div'); t.id = 'title'; $('ui').append(t); t.addEventListener('input', (e) => { if (e.target.id === 'nm') { this.meI.name = e.target.value.slice(0, 18); this.saveMe(); } else this.H.input(e); }); t.addEventListener('submit', (e) => { e.preventDefault(); this.H.submit(); }); t.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { if (this.scr === 'home') this.menuDo('h', ['quick']); else if (this.scr === 'join') this.menuDo('join', []); } }); }
    const L = (this.list = store.list()), m = this.meI, H = this.H, acc = H.me?.account, me = acc ? `<div class="who">${H.chip()}<span class="dim">${H.me.fame} fame</span></div>` : `<div class="who"><input id="nm" maxlength="18" placeholder="Your name, Captain" aria-label="Your name" value="${esc(m.name)}"><div class="cols">${COLORS.slice(0, 6).map((c, i) => `<button style="background-color:${c}" class="${m.color === i ? 'on' : ''}" data-a="col|${i}" aria-label="Flag colour ${i + 1}"></button>`).join('')}</div></div>`;
    const where = (w) => (w.step < 5 ? 'just begun' : w.step < 8 ? `${w.own} ports` : 'legend'); let h = '';
    if (this.busy) h = `<p class="sub">${this.busy}</p>`;
    else if (this.scr === 'join') h = `<p class="sub">${this.join && L.some((w) => w.id === this.join) ? 'Your ship is where you left her.' : 'A friend is waiting for you out there.'}</p>${me}<div class="col">${this.join.length === 6 && Q.has('w') ? (L.some((w) => w.id === this.join) && !this.offer ? `<button class="pri" data-a="go|${this.join}">Continue <small>${this.join}</small></button>` : `<button class="pri" data-a="join">Join the sea <small>${this.join}</small></button>`) : '<div class="join"><input id="cd" maxlength="6" placeholder="Code" aria-label="Code"><button class="pri" data-a="join">Join</button></div>'}${this.offer ? '<button data-a="revive">Your friend is away. Open their world from your last save.</button>' : ''}<button data-a="home">Back</button></div>`;
    else if (this.scr === 'seas') h = H.seasHtml(); else if (this.scr === 'form') h = H.formHtml();
    else if (this.scr === 'alone') h = `<p class="sub">The whole story, the wars and the beasts, for you alone. Nobody can come in, Esc stops the sea, and it is kept on this computer. You can let friends in later.</p>${me}<div class="col">${L[0] ? `<button class="pri" data-a="go">Continue <small>${esc(L[0].name)}</small></button><button data-a="new">New voyage</button>` : '<button class="pri" data-a="new">Set sail alone</button>'}${L.length > 1 ? '<button data-a="scr|worlds">All voyages</button>' : ''}<button data-a="home">Back</button></div>`;
    else if (this.scr === 'worlds') h = `<div class="list">${L.map((w) => `<div class="row"><div class="tx"><b>${esc(w.name)}</b><span>${w.n > 1 ? `${w.n} captains, ` : ''}${where(w)}, ${this.ago(w.at)}</span></div><div class="bs"><button data-a="go|${w.id}">Sail</button><button data-a="del|${w.id}">${this.sure === w.id ? 'Delete for good?' : 'Delete'}</button></div></div>`).join('') || '<p class="dim">No voyages yet.</p>'}</div><div class="col"><button data-a="scr|alone">Back</button></div>`;
    else if (this.scr === 'opts') h = `${this.ui.settings()}${this.ui.keys()}<div class="col" style="margin-top:18px"><button data-a="home">Back</button></div>`;
    else if (this.scr === 'about') h = aboutHtml(H.makers); else if (this.scr === 'help') h = helpHtml(H); else if (this.scr === 'keep') h = keepHtml();
    else h = homeHtml(this, H);
    const wide = this.scr === 'seas' && !this.busy, front = this.scr === 'home' && !this.busy; t.className = front ? 'front' : wide ? 'wide' : ['form', 'about', 'help', 'keep'].includes(this.scr) && !this.busy ? 'form' : ''; this.ui.root.classList.toggle('front', front); if (front) { t.innerHTML = h; return; } t.innerHTML = `<div>${wide || t.className ? '' : `<h1>${NAME}</h1>`}${h}${t.className ? '' : `<p class="err" role="alert">${this.err}</p>`}${matchMedia('(hover: none) and (pointer: coarse)').matches ? '<p class="dim">You need a keyboard and a mouse to play.</p>' : ''}</div>`; if (wide) { H.th = H.sh = ''; H.fill(); }
  }
  ago(t) { const m = (Date.now() - t) / 6e4; return m < 2 ? 'just now' : m < 60 ? `${m | 0} min ago` : m < 1440 ? `${(m / 60) | 0} h ago` : `${(m / 1440) | 0} days ago`; }
  async menuDo(n, a) {
    if (n === 'h') { if (!this.busy || this.S) { this.audio.start(); this.H.do(a[0], a.slice(1)); } return; } if (this.busy && n !== 'stay' && n !== 'home') return; this.err = ''; this.audio.start(); if (n !== 'del') this.sure = '';
    if (n === 'guide') { this.ui.how(); return; } if (n === 'col') { this.meI.color = a[0]; this.saveMe(); this.title(); } else if (n === 'home' || n === 'scr') { this.scr = a[0] || 'home'; this.offer = null; this.title(); }
    else if (n === 'new') this.host({ ...newWorld(`${(this.meI.name || 'Captain').trim()}'s voyage`), solo: 1 }); else if (n === 'go') this.resume(a[0] === undefined ? this.list[0].id : String(a[0]));
    else if (n === 'del') { const id = String(a[0]); if (this.sure === id) { store.del(id); this.sure = ''; } else this.sure = id; this.title(); }
    else if (n === 'join') { const c = ($('cd')?.value || this.join).toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 6) { this.err = 'A code has six letters or digits.'; this.title(); return; } this.join = c; this.connect(c); }
    else if (n === 'revive') { const g = store.get(this.offer); if (g) this.host(g); } else if (n === 'stay') { const g = this.S?.backup || store.get(this.S?.code); if (g) { this.S.close(); this.ui.modal.hidden = true; this.host(g); } }
  }
  info() { return { pid: this.meI.pid, name: (this.meI.name || 'Captain').trim() || 'Captain', color: this.meI.color, flag: this.meI.flag || '', draw: this.meI.draw || '', av: this.meI.av | 0, skin: this.meI.skin | 0, build: this.meI.build | 0 }; }
  host(g) { this.begin(this.crew(new HostSession(g, this.info()))); }
  crew(S) { S.sim.makers = [...this.H.makers.map((m) => m.n), ...this.H.friends]; return S; } // whoever built the game, or paid for its server, sails in it
  async resume(id) { // a shared world may already be open on a friend's machine
    const g = store.get(id); if (!g) { this.err = 'That save is damaged.'; this.title(); return; } const alone = !g.shared && Object.keys(g.players).length < 2; // even then it may be open in another tab
    this.busy = alone ? 'Setting sail...' : 'Looking for your friends at sea...'; this.title(); try { const s = new GuestSession(id, this.info()); await s.connect(alone ? 330 : 6000); this.busy = ''; this.begin(s); } catch (e) { this.busy = ''; if (e.message === 'self') { this.err = 'This sea is already open in another tab.'; this.title(); } else this.host(g); }
  }
  async connect(c) {
    this.busy = 'Looking for that sea...'; this.title(); if (await this.H.find(c)) { this.busy = ''; return this.H.join(c); } try { const s = new GuestSession(c, this.info()); await s.connect(14000); this.busy = ''; this.begin(s); }
    catch (e) { this.busy = ''; const m = e.message; this.err = m === 'full' ? 'That world already has nine captains.' : m === 'self' ? 'You already have this world open in another tab.' : m === 'nohost' ? 'Nobody is hosting that world right now. Check the code, or ask your friend to open the game.' : 'Could not reach your friend. Some networks block direct connections. Try again, or let the other one host.'; this.offer = store.get(c) ? c : null; if (this.offer && m === 'self') this.offer = null; this.scr = 'join'; this.title(); }
  }
  begin(S) {
    $('title')?.remove(); this.S = S; this.sail = this.cruise = this.anc = 0; this.D = null; this.V.focus = null; this.V.side = 0; this.press = 0; this.V.setSession(S); this.ui.bind(S); this.foe = 0; this.lowT = 0; this.stormy = 0; this.scr = 'home'; S.on((e) => this.event(e)); document.body.classList.add('play'); if (!this.set.how) setTimeout(() => { if (this.S === S && this.ui.modal.hidden) this.ui.how(); }, 900); history.replaceState(null, '', `${location.pathname}?w=${S.code}${this.meI.tmp ? `&pid=${this.meI.pid}&name=${encodeURIComponent(this.meI.name)}` : ''}`); if (!this.audio.ctx) this.audio.start();
  }
  pause(v) { if (this.S?.host) this.S.paused = v; }
  leave() { const S = this.S; this.pause(false); S.close(); this.S = null; this.ui.unbind(); this.pn = false; document.body.classList.remove('side'); Q.delete('w'); this.join = ''; this.scr = 'home'; history.replaceState(null, '', location.pathname + (this.meI.tmp ? `?pid=${this.meI.pid}&name=${encodeURIComponent(this.meI.name)}` : '')); this.demo(); }

  // ------------------------------------------------------------ input
  input() {
    const c = $('c'), M = this.mouse; addEventListener('pointermove', (e) => { M.x = e.clientX; M.y = e.clientY; M.off = e.target.closest?.('button, #mini') ? 1 : 0; }); document.documentElement.addEventListener('pointerleave', () => { M.off = 1; }); c.addEventListener('pointerdown', (e) => { document.activeElement?.blur?.(); if (!this.S) return; if (e.button === 0) M.l = 1; if (e.button === 2) M.r = 1; if (e.button === 1) { e.preventDefault(); const p = this.V.pick(e.clientX, e.clientY); if (p) this.S.cmd('ping', Math.round(p.x), Math.round(p.z)); } });
    addEventListener('pointerup', (e) => { if (e.button === 0) M.l = 0; if (e.button === 2) M.r = 0; }); c.addEventListener('contextmenu', (e) => e.preventDefault()); c.addEventListener('wheel', (e) => { e.preventDefault(); if (this.S) this.zoomBy(Math.exp(clamp(e.deltaY, -240, 240) * 0.0011)); }, { passive: false });
    addEventListener('blur', () => { this.keys.clear(); M.l = M.r = 0; });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('keydown', (e) => {
      const S = this.S, u = this.ui; if (!S && e.code === 'Escape' && !this.busy) { if (!u.shut() && this.scr !== 'home') this.menuDo('home', []); return; } if (!S || e.target.tagName === 'INPUT' && e.target.type !== 'range' || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault(); if (e.repeat) return; const pr = S.me?.prompt;
      if (k === 'Escape') { if (this.shore.esc()) return; if (u.map.on) u.map.show(0); else if (u.panel) u.close(); else if (!u.modal.hidden) u.shut(); else { u.menu(); this.pause(true); } return; }
      if (!u.modal.hidden) { if (u.modal.className === 'how' && (k === 'Enter' || k === 'Space')) u.do('how', []); return; } this.keys.add(k); if (this.shore.key(k, e)) return;
      if (k === 'KeyW' || k === 'ArrowUp' || k === 'KeyS' || k === 'ArrowDown') { this.cruise = 0; if (k === 'KeyW' || k === 'ArrowUp') this.anchor(0); } else if (k === 'KeyZ') this.anchor(!this.anc);
      else if (k === 'KeyV') this.view(this.set.cam + (e.shiftKey ? -1 : 1)); else if (k === 'KeyX') { this.cruise = this.cruise || S.me?.auto || !S.me?.helm ? 0 : 1; }
      else if (k === 'KeyY' && S.me?.ask) S.cmd('yes', S.me.ask.from); else if (k === 'KeyN' && S.me?.ask) S.cmd('no', S.me.ask.from);
      else if (k === 'KeyG' && pr?.k === 'crew' && !pr.duel) S.cmd('duel', pr.pid); else if (k === 'KeyB' && pr?.k === 'crew') S.cmd('bring', pr.pid);
      else if (k === 'KeyE') { if (u.panel) u.close(); else if (u.map.on) u.map.show(0); else if (pr && !pr.slow) { if (pr.k === 'port') { S.cmd('dock'); u.openPanel('port'); this.audio.play('bell', { v: 0.35 }); if (!u.line) u.bark('p_hello', 200); } else if (pr.k === 'board' || pr.k === 'hail') { u.openPanel(pr.k, pr); if (pr.k === 'hail') u.bark('n_ahoy', 15); } else if (pr.k === 'crew') { if (!pr.sent) S.cmd('crew', pr.pid); } else if (pr.k !== 'closed') S.cmd('act'); } }
      else if (k === 'KeyM') u.map.show(!u.map.on); else if (k === 'KeyC' || k === 'Tab') { if (u.panel?.k === 'ship') u.close(); else { u.map.show(0); u.openPanel('ship'); } } else if (k === 'Enter') { u.chat(1); this.keys.clear(); } else if (k === 'Space' && u.line) u.nextLine(true);
      else if (/^Digit[123]$/.test(k)) S.cmd('ammo', +k[5] - 1); else if (k === 'KeyF' && S.me && !(S.me.helm && S.me.gunner)) { S.cmd('seat', S.me.helm ? 'gunner' : 'helm'); if (!S.me.helm) u.bark('wheel', 5); }
    });
  }
  anchor(on) { if (!S0(this.S) || on === !!this.anc) return; this.anc = on ? 1 : 0; if (on) this.cruise = 0; }
  setSail(n) { // she sails while W is held (or X keeps her going); let go and she slows down by herself
     if (this.S?.me?.auto || (this.S?.me && !this.S.me.helm)) return; if (n !== this.sail) { this.sail = n; this.audio.play('sail', { v: 0.35, gap: 0.3 }); } }

  // ------------------------------------------------------------ the world talks
  event(e) {
    const S = this.S, A = this.audio, u = this.ui, m = S?.my, me = S?.me; if (!S) return; this.V.fx.event(e, S, this.V.ships); const near = e.x !== undefined && m && Math.hypot(e.x - m.x, e.z - m.z);
    switch (e.k) {
      case 'ask': A.play('bell', { v: 0.7, rate: 1.25 }); break;
      case 'cross': this.V.ships.cross(e); A.play('hammer', { x: e.x, z: e.z, v: 0.5, rate: 0.8 }); setTimeout(() => A.play('board', { x: e.x, z: e.z, v: 0.7 }), 1100); break;
      case 'aboard': this.sail = this.cruise = this.anc = 0; A.play('bell', { v: 0.4, rate: 0.85 }); break;
      case 'fame': u.pop(`+${e.n} fame`); break;
      case 'lvl': A.play('bell', { v: 0.8 }); setTimeout(() => A.play('coin', { v: 0.6 }), 260); u.banner(`Level ${e.l}`, `${rankOf(e.l)}. A skill point is yours.`, 'good'); break;
      case 'evt': if (e.on === 1) { A.play('horn', { v: 0.7, rate: 1.12 }); u.banner(e.n, EVT[e.t][1], 'war'); } else { A.play(e.ok ? 'bell' : 'horn', { v: 0.7, rate: e.ok ? 1 : 0.7 }); u.banner(e.ok && e.w ? (e.wp === S.pid ? 'You win' : `${e.w} wins`) : `${e.n} is gone`, e.ok && e.w ? e.n : 'Too slow this time', e.ok && e.w ? 'good' : ''); } break;
      case 'gate': A.play('coin', { v: 0.7, rate: 1.2 }); if (e.i < e.n) u.pop(`Gate ${e.i} of ${e.n}`); break;
      case 'crowned': A.play('kraken', { v: 0.4, rate: 1.3 }); break;
      case 'duel': A.play('horn', { v: 0.6, rate: e.on ? 1.2 : 0.9 }); if (e.on && (e.a === S.pid || e.b === S.pid)) { u.banner('Duel', 'First to break the other one', 'war'); this.heat = 30; } else if (!e.on && e.w === S.pid) u.banner('You win the duel', '', 'good'); break;
      case 'fire': { const mine = m && e.id === m.id; if (e.am === 3) A.play('cannon2', { x: e.x, z: e.z, v: 1, rate: 0.65 }); else e.b.slice(0, 6).forEach((b, i) => A.play(i % 2 ? 'cannon1' : 'cannon2', { x: e.x, z: e.z, v: mine ? 0.62 : 0.8, delay: b[7], gap: 0 })); if (near < 200) this.heat = 14; if (mine) { this.shots = (this.shots || 0) + 1; if (this.shots % 5 === 1) u.bark(e.b.length > 2 ? 'broadside' : 'fire', 22); } break; }
      case 'hit': A.play('hit', { x: e.x, z: e.z, v: e.s === m?.id ? 1 : 0.75 }); if (e.s === m?.id) { this.heat = 16; if (me && me.hull < me.max * 0.33) u.bark('hull', 40); else if (me && me.hull < me.max * 0.65) u.bark('taking', 60); } else if (me && e.s === me.foe && near < 110) u.bark('hit', 30); break;
      case 'gnd': A.play('hit', { x: e.x, z: e.z, v: 0.3, rate: 0.7 }); break; case 'boom': A.play('boom', { x: e.x, z: e.z, v: e.q ? 0.5 : 1, rate: e.q ? 1.35 : 1 }); break; case 'flame': A.play('boom', { x: e.x, z: e.z, v: 0.7, rate: 0.55 }); A.play('sail', { x: e.x, z: e.z, v: 0.9, rate: 0.5 }); break;
      case 'spout': A.play('splash', { x: e.x, z: e.z, v: 0.42 }); break; case 'slammed': A.play('splash', { x: e.x, z: e.z, v: 1, rate: 0.7 }); A.play('crash', { x: e.x, z: e.z, v: 0.4, rate: 0.8 }); break;
      case 'slam': if (near < 90) { A.play('kraken', { x: e.x, z: e.z, v: 0.5, gap: 5 }); this.heat = 16; this.boss = 20; } break; case 'charge': { const t = S.mons.get(e.id)?.type; A.play(t === 1 ? 'serpent' : 'splash', { x: e.x, z: e.z, v: 0.8 }); if (near < 150) this.heat = 14; break; }
      case 'anchor': A.play(e.on ? 'chain' : 'haul', { x: e.x, z: e.z, v: 0.75 }); break;
      case 'ram': A.play('hit', { x: e.x, z: e.z, v: 1, rate: 0.7 }); A.play('splash', { x: e.x, z: e.z, v: 0.9 }); A.play(['kraken', 'serpent', 'crash', 'whale'][e.t], { x: e.x, z: e.z, v: 0.6, delay: 0.15 }); if (near < 150) this.heat = 12; break;
      case 'bite': A.play('crash', { x: e.x, z: e.z, v: 1 }); break; case 'crash': { const k = clamp((e.v || 5) / 12, 0.25, 1); A.play('crash', { x: e.x, z: e.z, v: 0.4 + k * 0.6, rate: 1.1 - k * 0.3 }); A.play('hit', { x: e.x, z: e.z, v: k * 0.8, rate: 0.55, delay: 0.05 }); if (k > 0.5) A.play('splash', { x: e.x, z: e.z, v: 0.6, delay: 0.2 }); break; } case 'scrape': A.play('crash', { x: e.x, z: e.z, v: 0.22, rate: 0.5, gap: 0.5 }); break; case 'board': A.play('board', { x: e.x, z: e.z, v: 0.9 }); break;
      case 'sink': A.play('sink', { x: e.x, z: e.z, v: 1 }); A.play('boom', { x: e.x, z: e.z, v: 0.9 }); if (e.id !== m?.id && near < 180) u.bark('sinking', 12); if (e.id === m?.id) { this.sail = this.cruise = this.anc = 0; u.banner('Lost with all sails', 'The tide will bring you back', 'war'); } break;
      case 'white': if (near < 160) { u.bark('yield', 12); setTimeout(() => A.say('b_n_mercy', null, true), 2600); } break;
      case 'loot': { const L = Object.entries(e.got).filter(([, v]) => v), g = e.got; A.play(g.gold || g.mod ? 'coin' : 'loot', { v: 0.6 }); if (L.length) u.toast(L.map(([k, v]) => (k === 'mod' ? MOD[v][0] : k === 'map' ? `Treasure map: ${v}` : k === 'crew' ? `${v} hand${v > 1 ? 's' : ''} joined` : `+${v} ${k}`)).join('   '), 'good'); else u.toast('No room for it', 'bad', 3); if (g.map) u.bark('map', 10); else if (g.gold > 100) u.bark('gold', 60); else if (g.crew) u.bark('man', 40); break; }
      case 'coin': A.play('coin', { v: 0.55 }); if (u.panel?.k === 'port') u.bark('p_deal', 90); break; case 'clank': A.play('hammer', { v: 0.6 }); break; case 'shard': A.play('bell', { v: 0.8, rate: 0.6 }); u.banner('A shard of the Tide Compass', '', 'good'); break;
      case 'war': if (e.on === 1) { A.play('horn', { v: 0.8 }); } else if (e.on === 2) { A.play('horn', { v: 0.9, rate: e.boss ? 0.75 : 1 }); if (e.tid >= 0) u.banner(e.boss ? 'They send their captain' : `Wave ${e.stage}`, cap(e.tid), 'war'); else u.banner('The Drowned Admiral', '', 'war'); this.heat = 20; if (e.boss) this.boss = 60; if (e.tid >= 0) u.bark('wave', 10); } else if (e.on === 3) u.bark('breather', 10); else if (e.on === 4) { A.play('bell', { v: 0.8 }); u.banner(`${cap(e.tid)} is yours`, 'A new border on the chart', 'good'); } break;
      case 'cut': { const p = this.V.isles.fell(e); if (p && e.w === 'chop') setTimeout(() => A.play('treefall', { x: e.x, z: e.z, v: 0.8 }), 250); break; }
      case 'step': if (e.q === 'splash') { A.play('splash', { x: e.x, z: e.z, v: 0.5, rate: 1.2 }); this.V.fx.splash(e.x, e.z, 0.7); } break;
      case 'claimed': A.play('bell', { v: 0.8 }); if (e.by === S.pid) u.banner('This island is yours', 'Gather wood and stone, then build', 'good'); else u.toast(`${e.n} raised a flag on an island`); break;
      case 'built': for (let i = 0; i < 6; i++) setTimeout(() => A.play('hammer', { x: e.x, z: e.z, v: 0.45, rate: 0.9 + Math.random() * 0.3 }), i * 1300); break;
      case 'm+': break; case 'm-': if (e.dead && near < 250) A.play(e.type === 1 ? 'serpent' : 'kraken', { x: e.x, z: e.z, v: 0.7, rate: 0.75 }); break;
      case 'under': if (e.x === undefined || near < 200) { A.play('whale', { v: 0.7, rate: 0.7 }); u.bark('under', 120); } break; case 'nudge': A.play('hit', { x: e.x, z: e.z, v: 0.7, rate: 0.6 }); A.play('splash', { x: e.x, z: e.z, v: 0.8 }); if (near < 60) this.V.fx.kick(e.x, e.z, 0.45); break; case 'breach': A.play('splash', { x: e.x, z: e.z, v: 1, rate: 0.75 }); break;
      case 'dlg': u.dialog(e.id); break; case 'found': { const o = S.world.islands[e.id]; if (near === undefined || true) { if (m && Math.hypot(o.x - m.x, o.z - m.z) < o.r + 130) { u.banner(o.name, o.cap !== undefined ? FACN[S.story.own[o.cap]] : BIO[o.biome]); u.bark('land', 90); } } break; }
      case 'zone': if (e.z >= 0 && S.time > 70 && !S.story.war) { const o = S.story.own[e.z]; u.banner(`Waters of ${cap(e.z)}`, o === 0 ? 'Yours' : FACN[o]); if (o && S.story.step >= 5) u.bark('border', 200); } break;
      case 'chat': u.say(e.n, e.c, e.t); A.play('coin', { v: 0.12 }); break; case 'ping': (u.pings ||= []).push({ ...e, t: performance.now() + 7000 }); A.play('bell', { v: 0.25 }); break;
      case 'toast': { const f = TOAST[e.key]; if (f) u.toast(f(e.a || {}), e.tone, e.tone === 'war' ? 8 : 5); if (e.key === 'poor') u.bark('p_coin', 30); if (e.key === 'raid') { A.play('horn', { v: 0.7 }); u.bark('raid', 20); } if (e.key === 'raidlost') u.bark('lostborder', 20); if (e.key === 'hired') u.bark('n_join', 5); if (e.key === 'refused') u.bark('n_angry', 5); break; }
      case 'lost': this.lost(); break; default:
    }
  }
  lost() {
    const S = this.S; if (S.net) { const w = S.why; this.ui.box('lost', w ? `<h2>Back in port</h2><p class="dim" style="margin-bottom:18px">${why(w)}</p><div class="col">${w === 'idle' || w === 'closed' || w === 'twice' ? `<button class="pri" data-a="h|join|${S.code}">Sail again</button>` : ''}<button data-a="quit">Main menu</button></div>` : '<h2>The line broke</h2><p class="dim" style="margin-bottom:18px">Finding your ship again...</p><div class="col"><button data-a="quit">Main menu</button></div>'); if (!w) this.H.again(S); return; }
    const g = this.S.backup || store.get(this.S.code); this.ui.box('lost', `<h2>The host has left</h2><p class="dim" style="margin-bottom:18px">${g ? 'Their world is saved on your side too. You can keep sailing, and they can come back to you with the same code.' : 'Their world is safe with them. Join again when they are back.'}</p><div class="col">${g ? '<button class="pri" data-a="stay">Keep sailing</button>' : ''}<button data-a="quit">Main menu</button></div>`);
  }
  watch(dt, S, me, m) { // the mate keeps an eye on things
    const u = this.ui; this.heat = Math.max(0, this.heat - dt); this.boss = Math.max(0, (this.boss || 0) - dt); if ((this.wt = (this.wt || 0) - dt) > 0) return; this.wt = 1;
    if (me.foe && me.foe !== this.foe) { const f = S.ships.get(me.foe); if (f?.vis && dist(f, m) < 240) { u.bark('enemy', 60); this.heat = 14; } } this.foe = me.foe; const w = S.wx?.storm || 0; if (w > 0.45 && !this.stormy) { this.stormy = 1; u.bark('storm', 240); } if (w < 0.2) this.stormy = 0;
    for (const q of S.mons.values()) if (q.vis && q.st && dist(q, m) < 120 && q.type < 2) { u.bark(q.type ? 'serpent' : 'kraken', 90); this.boss = 6; this.heat = 8; if (!q.roar) { q.roar = 1; this.audio.play(q.type ? 'serpent' : 'kraken', { v: 0.9 }); } } if (me.prompt?.k === 'fish') u.bark('fish', 300);
    if ((this.lowT -= 1) < 0 && S.story.step > 0) { const l = me.water < 9 ? 'water' : me.food < 9 ? 'food' : me.shot < 9 ? 'shot' : ''; if (l) { u.bark(l, 100); this.lowT = 30; } }
  }

  // ------------------------------------------------------------ loop
  aim(S, m, me, w) {
    if (!me.gunner || m.dead || !w || this.ui.open || !m.st) { this.V.setAim(null); return; } const st = m.st, dx = w.x - m.x, dz = w.z - m.z, D = Math.hypot(dx, dz), a = wrap(Math.atan2(dx, dz) - m.rot), A = Math.abs(a), mort = this.mouse.r && st.mortars.length;
    if (mort) { const d = clamp(D, 34, 135), h = Math.atan2(dx, dz); this.V.setAim({ x: m.x, z: m.z, base: 0, arc: 1, range: 1, ready: me.ml > 0 ? 0.5 : 1, tx: m.x + Math.sin(h) * d, tz: m.z + Math.cos(h) * d, free: 1, big: 3.4 }); return; }
    const k = A < 0.62 && st.guns[2].length ? 2 : A > Math.PI - 0.62 && st.guns[3].length ? 3 : a > 0 ? 0 : 1, G = st.guns[k]; if (!G.length) { this.V.setAim(null); return; } const base = m.rot + [Math.PI / 2, -Math.PI / 2, 0, Math.PI][k], arc = k < 2 ? 0.66 : 0.6, range = (G.every((g) => g.heavy) ? 84 : 106) * (st.range || 1), h = base + clamp(wrap(Math.atan2(dx, dz) - base), -arc, arc), d = clamp(D, 14, range), full = st.reload[k] || 1; this.V.setAim({ x: m.x, z: m.z, base, arc, range, ready: clamp(1 - me.rl[k] / full, 0, 1), tx: m.x + Math.sin(h) * d, tz: m.z + Math.cos(h) * d, cone: this.cone, lock: this.lock ? 1 : 0 });
  }
  assist(S, m, me, w) { // the gunner finishes the thought: point near a ship and the guns lead it
    this.lock = null; if (!this.set.assist || !me.gunner || !m.st || !w || this.ui.open || this.mouse.r) return w; const V = this.V, M = this.mouse, R = 124 * (m.st.range || 1); let b = null, bd = 1, o = this.po ||= {};
    const look = (t, h, r) => { const D = dist(t, m); if (D > R || t.dead || t.white || t.vis === false) return; V.project(t.x, h, t.z, o); if (!o.on) return; const x = o.x, y = o.y; V.project(t.x, h + r, t.z, o); const px = Math.max(52, Math.abs(o.y - y) * 1.5), d = Math.hypot(M.x - x, (M.y - y) * 1.15) / px; if (d < bd) { bd = d; b = t; } };
    const foe = (s) => s.id !== m.id && !(s.aboard || s.mate || (s.owner && S.players.some((p) => p.pid === s.owner))) || (s.pid && (s.pid === me.duel || (S.evn?.t === 'crown' && S.evn.by && (S.evn.by === s.pid || S.evn.by === S.pid))));
    for (const s of S.ships.values()) if (foe(s)) look(s, 4, CLASSES[s.cls].len * 0.45); for (const q of S.mons.values()) if (q.type < 3) look(q, 2, 6); if (!b) return w;
    this.lock = b; let T = dist(b, m) / VB, x = b.x, z = b.z; for (let i = 0; i < 2; i++) { x = b.x + (b.vx || 0) * T; z = b.z + (b.vz || 0) * T; T = Math.hypot(x - m.x, z - m.z) / VB; } return { x, y: 0, z };
  }
  frame(now) {
    requestAnimationFrame((t) => this.frame(t)); const raw = now - this.last, dt = clamp(raw / 1000, 0.001, 0.05); this.last = now; const S = this.S || this.D, V = this.V, K = this.keys, A = this.audio; let w = null, mode = 'menu';
    if (this.S) {
      const u = this.ui, I = S.input, busy = !u.modal.hidden || document.activeElement === u.ci; I.turn = busy ? 0 : (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0); { const up = K.has('KeyW') || K.has('ArrowUp'), dn = K.has('KeyS') || K.has('ArrowDown'); const go = up !== dn && !busy ? (up ? 1 : -1) : this.cruise ? 1 : 0; this.press = go === this.going ? (this.press || 0) + dt : 0; this.going = go; this.setSail(go < 0 ? -1 : go ? (this.cruise || this.press > 1.6 ? 3 : 2) : 0); } I.sail = this.sail; I.anc = this.anc; I.run = !busy && (K.has('ShiftLeft') || K.has('ShiftRight') || (K.has('Space') && !u.line)) ? 1 : 0; I.rep = !busy && K.has('KeyR') ? 1 : 0; w = V.pick(this.mouse.x, this.mouse.y); if (S.my && S.me && !S.mine) w = this.assist(S, S.my, S.me, w); if (w) { I.ax = Math.round(w.x * 10) / 10; I.az = Math.round(w.z * 10) / 10; } I.fire = this.mouse.l && !u.open ? 1 : 0; I.mort = this.mouse.r && !u.open ? 1 : 0;
      if (this.shore.input(I, K, dt, busy)) { this.sail = this.anc = 0; w = null; }
      S.update(); if (this.S !== S) return; this.shore.sound(); const m = S.my, me = S.me; if (m && me) { let foe = this.mouse.l || this.heat > 4 ? 1 : 0; if (!foe) for (const s of S.ships.values()) if (s.vis && !s.dead && (s.id === me.foe || s.war) && dist(s, m) < 150) foe = 1; this.cone = lerp(this.cone || 0, foe, 1 - Math.exp(-dt * 4)); V.talk = !!this.ui.line; this.aim(S, m, S.mine ? { gunner: 0 } : me, w); if (me.dead || me.auto) this.sail = 0; this.watch(dt, S, me, m); } const boss = this.boss > 0 || [...S.ships.values()].some((s) => s.boss && s.vis && !s.dead && m && dist(s, m) < 260); mode = boss ? 'boss' : this.heat > 0 || S.story?.war?.live ? 'battle' : 'sail'; V.view = this.set.cam; V.zoom = this.set.zm[this.set.cam]; const still = u.open || busy || this.mouse.off; V.look.hold = this.mouse.l || this.mouse.r || this.cone > 0.4 ? 1 : 0; V.look.x = still ? 0 : (this.mouse.x / innerWidth) * 2 - 1; V.look.y = still ? 0 : (this.mouse.y / innerHeight) * 2 - 1; V.look.back = !busy && K.has('KeyQ') ? 1 : 0; const pn = !!u.panel && u.panel.k !== 'hail' && u.panel.k !== 'board'; V.shift = pn ? 0.2 : 0; if (pn !== this.pn) { this.pn = pn; document.body.classList.toggle('side', pn); }
    } else { S.update(); const s = S.ships.get(1); V.focus = { x: s.x, z: s.z, cine: 1, d: 41, p: 0.15, fov: 40, y: this.scr === 'home' ? 2.4 : 6, yaw: s.rot + 2.5 + Math.sin(now * 0.00005) * 0.5 }; V.shift = this.scr === 'home' ? 0.05 : -0.42; }
    if (!document.hidden) V.adapt(raw); /* before drawing: a new size wipes the picture */ V.frame(S, dt, w && !this.ui.open ? w : null); if (this.S) this.ui.update(dt, V);
    const c = V.c, sh = S.world.shore(c.x, c.z).d; A.ears = c; A.update(dt, { mode, storm: V.wx?.storm || 0, fog: V.wx?.fog || 0, shore: smooth(80, 5, sh) });
  }
}
const S0 = (S) => S?.me && !S.me.auto && S.me.helm && !S.me.dead;
void CAPITALS; void TOWER; const app = (window.app = new App()); app.boot();
