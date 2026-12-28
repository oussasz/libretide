// Everything drawn over the sea: HUD, story, port, workshop.
import { CAPITALS, clamp, dist } from './core.js';
import { CLASSES, MODULES, TOWER, slotCount, slotKind, slotPos, fits, hullBeam, shipStats, goodsPrice, PRICES, FAC_COLOR, COLORS, YARD, PERKS, TUNES, TUNE_MAX, tuneCost, levelOf, rankOf, SKIN_LVL, N_FACE } from './data.js';
import { DLG, WHO, FACN, SHIPN, SHIPD, MOD, MONN, BARK, EVT, PERKN, TUNEN, SKINN, LMN, cap } from './text.js';
import { Chart } from './chart.js';
import { MiniMap } from './minimap.js';
import { NAME } from './config.js';
import { share, coin } from './about.js';
import { flagSrc } from './flags.js';
import { flagUrl } from './banner.js';

export { COLORS };
export const pcol = (c) => COLORS[(c | 0) % COLORS.length];
export const face = (av, c, k = '') => `<img class="av ${k}" src="assets/a/${(av | 0) % N_FACE}.webp" alt="" style="border-color:${pcol(c)}">`;
// pictures of real things, one sheet of 6 by 4: assets/u/things.webp
const PIC = ['food', 'water', 'wood', 'shot', 'gold', 'goods', 'crew', 'hull', 'rig', 'fame', 'anchor', 'chart', 'guns', 'eye', 'helm', 'wind', 'hands', 'purse', 'planks', 'iron', 'sails', 'rudder', 'dig', 'skull'];
export const ico = (n, c = '') => { const i = PIC.indexOf(n); return `<s class="ic ${c}" style="background-position:${(i % 6) * 20}% ${((i / 6) | 0) * 33.334}%" aria-hidden="true"></s>`; };
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const el = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; p?.append(e); return e; };
let KM = null; navigator.keyboard?.getLayoutMap?.().then((m) => (KM = m)).catch(() => {}); // AZERTY players see their own letters
export const key = (c) => (KM?.get(c) || c.replace(/^Key|^Digit/, '')).toUpperCase();
const mmss = (s) => `${Math.max(0, s / 60) | 0}:${String(Math.max(0, s | 0) % 60).padStart(2, '0')}`;
const miles = (d) => (d < 100 ? 'close' : `${(d / 100).toFixed(d < 1000 ? 1 : 0)} mi`);

// split a speech into subtitle-sized pieces, on sentence ends
function cuts(t) { const W = t.split(' '), C = [0]; let n = 0; W.forEach((w, i) => { n += w.length + 1; if (i < W.length - 3 && ((n > 62 && /[.?!]$/.test(w)) || (n > 105 && /,$/.test(w)))) { C.push(i + 1); n = 0; } }); C.push(W.length); return C; }

export class UI {
  constructor(app) {
    this.app = app; this.hud = document.getElementById('hud'); this.root = document.getElementById('ui'); this.tags = []; this.arrows = []; this.panel = null; this.tab = 'supplies'; this.slot = -1; this.q = []; this.barkT = {}; this.way = null; this.hints = {}; this.sig = {};
    this.hud.innerHTML = `<div id="tags"></div><div id="hurt"></div><div id="obj"><b></b><span></span></div><div id="side"><div id="crewl"></div><div id="evn" hidden></div></div><div id="ask" hidden></div><div id="toasts" aria-live="polite"></div><div id="ban"><b></b><span></span></div><div id="chat"><div></div><input maxlength="140" placeholder="Say something" aria-label="Chat" hidden></div>
      <div id="ship"><div class="nm"></div><div class="bar h"><i></i><em></em></div><div class="bar r"><i></i></div><div class="res"></div><div class="lv"></div></div>
      <div id="mid"><div id="hint"></div><div id="prompt" hidden></div><div id="works" hidden></div><div id="isle" hidden></div><div id="sails"></div></div><button id="anc" data-a="anchor" aria-label="Anchor" title="Drop or raise the anchor">${ico('anchor')}<kbd></kbd></button><div id="ammo"></div><div id="mini" role="button" tabindex="0" aria-label="Compass and map. Click for the chart, drag to swing it, scroll to see further"><canvas></canvas><b></b><i></i></div><div id="cam"></div>
      <div id="dlg" hidden><img alt=""><div><b></b><p></p></div></div><div id="bark" hidden></div>`;
    this.$ = (s) => this.hud.querySelector(s); this.pan = el('div', '', this.root); this.pan.id = 'panel'; this.pan.hidden = true; this.map = new Chart(this, this.root); this.mini = new MiniMap(this, this.$('#mini')); this.modal = el('div', '', this.root); this.modal.id = 'modal'; this.modal.hidden = true;
    this.modal.addEventListener('pointerdown', (e) => { if (e.target === this.modal && !e.button) this.shut(); });
    const act = (e) => { const b = e.target.closest?.('[data-a]'); if (!b || b.disabled) return; if (e.type === 'click' ? e.detail !== 0 : e.button) return; const [n, ...a] = b.dataset.a.split('|'); this.do(n, a.map((v) => (/^-?\d+(\.\d+)?$/.test(v) ? +v : v))); };
    for (const r of [this.root, this.hud]) { r.addEventListener('pointerdown', act); r.addEventListener('click', act); r.addEventListener('contextmenu', (e) => e.preventDefault()); }
    this.root.addEventListener('input', (e) => { const k = e.target.dataset?.set; if (k) { this.app.set[k] = e.target.type === 'checkbox' ? +e.target.checked : +e.target.value; this.app.saveSet(); } });
    this.ci = this.$('#chat input'); this.ci.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { const t = this.ci.value.trim(); if (t) this.S.cmd('chat', t); this.chat(0); } if (e.key === 'Escape') this.chat(0); }); this.ci.addEventListener('blur', () => this.chat(0));
    this.$('#dlg').addEventListener('pointerdown', () => this.nextLine(true));
  }
  bind(S) { this.S = S; this.hud.hidden = false; this.q = []; this.line = null; this.$('#dlg').hidden = true; this.$('#toasts').innerHTML = ''; this.$('#chat div').innerHTML = ''; this.way = null; this.pings = null; this.$('#ask').hidden = true; this.close(); this.camera(null); this.map.bind(S); this.sig = {}; this.shownEnd = false; }
  unbind() { this.S = null; this.hud.hidden = true; clearTimeout(this.dt); this.line = null; this.q = []; this.close(); this.map.show(0); this.modal.hidden = true; this.app.audio.hush(); }
  get open() { return !!this.panel || !this.modal.hidden || this.map.on; }

  // ------------------------------------------------------------ actions
  do(n, a) {
    const S = this.S, A = this.app;
    if (n === 'ptab') this.ptab = a[0]; else if (n === 'map') this.map.show(!this.map.on); else if (n === 'anchor') { A.anchor(!A.anc); return; } else if (n === 'how') { this.modal.hidden = true; if (S) { A.set.how = 1; A.saveSet(); A.pause(false); } }
    else if (n === 'ash') A.shore.do(a); else if (n === 'ans') { const q = S.me?.ask; if (q) S.cmd(a[0], q.from); }
    else if (n === 'c') { S.cmd(...a); if (a[0] === 'war' || a[0] === 'board' || (a[0] === 'hail' && a[2] !== 'trade' && a[2] !== 'gift')) this.close(); }
    else if (n === 'tab') { this.tab = a[0]; this.slot = -1; } else if (n === 'slot') this.slot = this.slot === a[0] ? -1 : a[0]; else if (n === 'buyfit') { S.cmd('mod', a[0]); S.cmd('fit', this.slot, a[0]); }
    else if (n === 'x') { this.close(); this.modal.hidden = true; A.pause(false); } else if (n === 'end') { S.cmd('end', a[0]); this.modal.hidden = true; } else if (n === 'invite') this.copy(this.link, 'Invite link copied. Send it to your friends.'); else if (n === 'copy') this.copy(a.join('|')); else if (n === 'letin') { S.share(); this.menu(); this.copy(this.link, 'Your sea is open. The invite link is copied.'); } else if (n === 'quit') A.leave();
    else if (n === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => {}); } else A.menuDo(n, a);
    this.sig.panel = '';
  }
  get link() { return `${location.origin}${location.pathname}?w=${this.S.code}`; }
  async copy(u, said = 'Link copied.') { let ok = false; try { await navigator.clipboard.writeText(u); ok = true; } catch { /* shown instead */ } if (!this.S) { const b = document.querySelector('#title [data-a^=copy]'); if (b) b.lastChild.textContent = ok ? ' Copied' : ` ${u}`; return; } this.toast(ok ? said : u, 'good', ok ? 5 : 20); }
  openPanel(k, d) { this.panel = { k, d }; this.sig.panel = ''; this.slot = -1; this.pan.hidden = false; this.pan.className = k; this.pan.scrollTop = 0; }
  close() { this.panel = null; this.pan.hidden = true; }
  chat(on) { if (on) { this.ci.hidden = false; this.ci.value = ''; this.ci.focus(); } else if (!this.ci.hidden) { this.ci.hidden = true; this.ci.blur(); } this.$('#chat').classList.toggle('on', !!on); }
  say(n, c, t) { const e = el('p', '', this.$('#chat div')); e.innerHTML = `<b style="color:${pcol(c)}">${esc(n)}</b> ${esc(t)}`; while (e.parentNode.children.length > 7) e.parentNode.firstChild.remove(); setTimeout(() => e.classList.add('old'), 14000); }

  // ------------------------------------------------------------ messages
  toast(t, tone = '', s = 5) { const b = this.$('#toasts'), e = el('div', 't ' + tone); e.textContent = t; b.prepend(e); while (b.children.length > 5) b.lastChild.remove(); setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 500); }, s * 1000); }
  banner(a, b = '', tone = '') { const e = this.$('#ban'); e.className = ''; void e.offsetWidth; e.className = 'on ' + tone; e.children[0].textContent = a; e.children[1].textContent = b; }
  dialog(id) { const L = DLG[id]; if (!L) return; for (const [who, f, text] of L) this.q.push([who, f, text]); if (!this.line) this.nextLine(); }
  nextLine(user) {
    const D = this.$('#dlg'), l = this.q.shift(); clearTimeout(this.dt); this.app.audio.hush(); if (!l) { this.line = null; D.hidden = true; return; }
    const [who, f, text] = l, w = text.split(' ').length, me = (this.line = { words: text.split(' '), shown: 0, rate: 3.1, cuts: cuts(text) }); this.$('#bark').hidden = true; D.hidden = false; D.className = who ? 'who' : 'nar'; if (who) D.children[0].src = `assets/p/${who}.webp`; D.querySelector('b').textContent = who ? WHO[who] : ''; D.querySelector('p').textContent = '';
    const fin = (s) => { if (this.line === me) { clearTimeout(this.dt); this.dt = setTimeout(() => this.nextLine(), s); } };
    this.app.audio.say('d_' + f, (ok) => fin(ok ? 900 : (w / 2.7) * 1000 + 800)); const vo = this.app.audio.vo; if (vo) vo.onloadedmetadata = () => { if (vo.duration > 1 && isFinite(vo.duration)) me.rate = w / (vo.duration * 0.93); };
  }
  words() { const l = this.line; if (!l) return; const n = Math.min(l.words.length, Math.ceil(l.shown)); if (n === l.n) return; l.n = n; let i = 0; while (i < l.cuts.length - 2 && n > l.cuts[i + 1]) i++; const a = l.cuts[i], b = l.cuts[i + 1]; this.$('#dlg p').innerHTML = `${esc(l.words.slice(a, n).join(' '))}<u> ${esc(l.words.slice(n, b).join(' '))}</u>`; }
  camera(c) { const e = this.$('#cam'); clearTimeout(this.ct); e.classList.toggle('on', !!c); e.innerHTML = `<kbd>${key('KeyV')}</kbd>${c ? `<b>${c.n}</b> <span>${c.s}</span>` : 'camera'}`; if (c) this.ct = setTimeout(() => this.camera(null), 2800); }
  pop(t) { const e = el('div', 'pop', this.$('#mid')); e.textContent = t; setTimeout(() => e.remove(), 1500); }
  how() {
    const K = [[`${key('KeyW')} ${key('KeyA')} ${key('KeyS')} ${key('KeyD')}`, 'hold to sail and steer'], ['Mouse', 'look, aim, fire'], [key('KeyX'), 'keep sailing'], [key('KeyZ'), 'anchor'], ['Shift', 'burst of speed'], [key('KeyV'), 'change camera'], [key('KeyE'), 'act'], [key('KeyM'), 'chart']];
    this.box('how', `<h2>Be the name they whisper</h2><ol><li><b>Earn fame.</b> Every ship you sink, treasure you dig up and race you win counts. Fame gives levels, and levels make you stronger.</li><li><b>Watch the right side.</b> A treasure ship, a race, a monster or a cursed crown turns up every few minutes. Get there first.</li><li><b>Take the ports.</b> There are ${CAPITALS.length} of them. Win the fight for one and its waters are yours.</li><li><b>Take an island.</b> Stop beside one and press ${key('KeyE')} to go ashore. Plant your flag, gather wood and stone, and build.</li></ol><dl>${K.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><div class="col" style="margin:22px 0 0"><button class="pri" data-a="how">${this.S ? 'Set sail' : 'Got it'}</button></div>`);
  }
  bark(k, gap = 25) {
    const t = performance.now() / 1000; if (this.line || (this.barkT[k] || 0) > t || (this.barkT.any || 0) > t) return;
    if (!this.app.audio.say('b_' + k, () => { this.$('#bark').hidden = true; }, true)) return; this.barkT[k] = t + gap; this.barkT.any = t + 4; const b = this.$('#bark'); if (BARK[k]) { b.textContent = BARK[k]; b.hidden = false; }
  }

  // ------------------------------------------------------------ objective
  goal() {
    const S = this.S, st = S.story, m = S.my, W = S.world; if (!st || !m) return null;
    const at = (i) => ({ x: CAPITALS[i].x, z: CAPITALS[i].z }), near = (L) => { let b = null, d = 1e9; for (const o of L) { const q = dist(o, m); if (q < d) { d = q; b = o; } } return b; };
    if (st.war) { const w = st.war, foe = w.live ? near([...S.ships.values()].filter((o) => o.vis && !o.dead && !o.white && o.war === w.tid && o.cls !== TOWER)) : null, left = Math.max(0, w.until - S.time); return { t: w.tid >= 0 ? `War for ${cap(w.tid)}` : 'The Drowned Admiral', s: w.live ? `Wave ${w.stage} of ${w.n}${w.left ? `, ${w.left} left` : ''}` : w.stage ? `Next wave in ${Math.ceil(left)}s. Refit now.` : `They come in ${Math.ceil(left)}s`, ...(foe ? { x: foe.x, z: foe.z } : w.tid >= 0 ? at(w.tid) : { x: 0, z: 0 }), war: 1 }; }
    if (st.raid) return { t: `Defend ${cap(st.raid.tid)}`, s: `${FACN[st.raid.fac]} take it in ${mmss(st.raid.until - S.time)}`, ...at(st.raid.tid), war: 1 };
    if (st.step === 0) { const i = near([...S.items.values()].filter((q) => q.t !== 'fish')); return { t: 'Haul in the wreckage', s: `${st.cnt} of 3. Sail over it.`, ...(i ? { x: i.x, z: i.z } : {}) }; }
    if (st.step === 1) { const i = near(W.islands.filter((o) => !o.rock && o.cap === undefined)); return { t: 'Find water and timber', s: 'Stop beside any island', x: i.x, z: i.z, r: i.r }; }
    if (st.step === 2) return { t: 'Sail to Port Hope', s: 'Moor at the pier', ...at(0) };
    if (st.step === 3) { const i = near([...S.ships.values()].filter((s) => s.vis && !s.dead && s.id !== m.id && !s.pid && !s.owner && s.cls !== TOWER)); return { t: 'Take a prize', s: 'Fit guns, then beat any ship at sea', ...(i ? { x: i.x, z: i.z } : {}) }; }
    if (st.step === 4) return { t: 'Back to Port Hope', s: 'Finn is waiting', ...at(0) };
    if (st.step === 5) { const n = Object.keys(st.shards).length, i = near(CAPITALS.map((c, q) => ({ ...c, i: q })).filter((c) => st.own[c.i] !== 0 && W.neighbours[c.i].some((j) => st.own[j] === 0))); return { t: 'Take their borders', s: `${n} of 4 shards found`, ...(i ? { x: i.x, z: i.z, n: i.name } : {}) }; }
    if (st.step === 6) { const b = [...S.ships.values()].find((o) => o.boss && o.vis && !o.dead); if (b) return { t: 'Sink the Drowned Admiral', s: '', x: b.x, z: b.z, war: 1 }; } if (st.step === 6) return { t: 'Sail into the Maelstrom', s: 'Bring everything you have', x: 0, z: 0 }; if (st.step === 7) return { t: 'The compass is yours', s: '' };
    const own = st.own.filter((f) => f === 0).length; return own < CAPITALS.length ? { t: 'The sea is yours to rule', s: `${own} of ${CAPITALS.length} ports` } : { t: 'Every border is yours', s: '' };
  }

  // ------------------------------------------------------------ frame
  update(dt, V) {
    const S = this.S, me = S?.me, m = S?.my; if (!S || !me || !S.story) return; const set = (k, v, f) => { if (this.sig[k] !== v) { this.sig[k] = v; f(v); } };
    if (this.line) { const n = performance.now(); this.line.shown += Math.min(0.5, (n - (this.line.at || n)) / 1000) * this.line.rate; this.line.at = n; this.words(); }
    set('ship', `${m?.name}|${m?.cls}|${me.hull}|${me.max}|${me.rig}|${me.aboard}`, () => { this.$('.nm').textContent = me.aboard ? `${m?.name || ''}'s ship` : SHIPN[m?.cls ?? 0]; const k = clamp(me.hull / me.max, 0, 1); this.$('.h i').style.transform = `scaleX(${k})`; this.$('.h').classList.toggle('low', k < 0.35); this.$('.h em').textContent = `${Math.max(0, me.hull)} / ${me.max}`; this.$('.r i').style.transform = `scaleX(${me.rig / 100})`; });
    set('res', [me.crew, me.mcrew, me.food, me.water, me.wood, me.shot, me.gold, me.goods, me.stone].join(), () => { const r = (k, v, low, t) => `<span class="${low ? 'low' : ''}" title="${t}">${ico(k)}${v}</span>`; this.$('.res').innerHTML = r('crew', `${me.crew}<small>/${me.mcrew}</small>`, me.crew < 3, 'Crew') + r('food', me.food, me.food < 9, 'Food') + r('water', me.water, me.water < 9, 'Water') + r('wood', me.wood, me.wood < 3, 'Wood') + r('shot', me.shot, me.shot < 9, 'Shot') + r('gold', me.gold, 0, 'Gold') + (me.stone ? `<span title="Stone">${this.shot('b:9', 'ic3')}${me.stone}</span>` : '') + (me.goods ? r('goods', me.goods, 0, 'Trade goods') : ''); });
    set('lv', [me.fame, me.lvl, me.pts].join(), () => { this.$('.lv').innerHTML = `<b>${me.lvl}</b><span>${rankOf(me.lvl)}</span><u><i style="width:${clamp((me.fame - me.lo) / (me.hi - me.lo || 1), 0, 1) * 100}%"></i></u>${me.pts > 0 ? `<em><kbd>${key('KeyC')}</kbd>${me.pts} to spend</em>` : `<small>${me.fame < me.hi ? `${me.hi - me.fame} to go` : 'top rank'}</small>`}`; });
    const sl = me.helm ? this.app.sail : m?.sail || 0; const an = this.app.anc ? (m?.ch ?? 1) > 0.95 ? 'At anchor' : 'Anchor going down' : (m?.ch || 0) > 0.05 ? 'Raising the anchor' : ''; set('anc', `${an}${me.helm && !me.auto}`, () => { const b = this.$('#anc'); b.hidden = !me.helm || !!me.auto; b.className = this.app.anc ? 'on' : an ? 'mv' : ''; b.lastChild.textContent = key('KeyZ'); });
    set('sail', `${sl}${this.app.cruise}${me.helm}${me.gunner}${me.auto}${an}`, () => { this.$('#sails').innerHTML = `<span>${an ? an : me.auto ? 'Holding' : this.app.cruise && me.helm ? 'Holding course' : sl < 0 ? 'Astern' : ['Sails down', 'Slow', 'Half sail', 'Full sail'][sl]}</span>${[1, 2, 3].map((i) => ico('wind', sl >= i ? 'on' : '')).join('')}${me.helm ? '<i class="st" title="Hold Shift for a burst of speed"><b></b></i>' : ''}${me.helm && me.gunner ? '' : `<em>${me.helm ? 'At the wheel' : me.gunner ? 'On the guns' : 'Aboard'} <kbd>${key('KeyF')}</kbd> swap</em>`}`; });
    { const b = this.$('#sails .st b'); if (b) { const v = Math.round(me.stam * 100), r = me.fast > 1.12; if (b.v !== v + r * 1000) { b.v = v + r * 1000; b.style.transform = `scaleX(${v / 100})`; b.className = r ? 'on' : ''; } } }
    const mt = m?.st?.mortars?.length ? Math.ceil(me.ml) : -1; set('ammo', `${me.ammo}|${mt}|${me.br}|${me.gunner}`, () => { this.$('#ammo').classList.toggle('many', mt >= 0 && me.br >= 0); this.$('#ammo').innerHTML = me.gunner ? ['Round', 'Chain', 'Grape'].map((n, i) => `<span class="${me.ammo === i ? 'on' : ''}" title="${['Breaks hulls', 'Tears sails', 'Clears the deck'][i]}">${this.shot('a:' + i)}<kbd>${i + 1}</kbd><em>${n}</em></span>`).join('') + (mt >= 0 ? `<span class="${mt ? '' : 'on'}"><kbd>Right</kbd>${m.st.mortars.every((q) => q.rk) ? 'Rockets' : 'Mortar'}${mt ? ` ${mt}s` : ''}</span>` : '') + (me.br >= 0 ? `<span class="${me.br ? '' : 'on'}" title="Fire at something close ahead">${this.shot('m:dragon')}Dragon${me.br ? ` ${me.br}s` : ''}</span>` : '') : ''; });
    const g = (this.g0 = this.goal()), gd = g && g.x !== undefined && m ? Math.max(0, dist(g, m) - (g.r || 0)) : 0, gt = g ? [g.s, g.n, g.x !== undefined ? miles(gd) : ''].filter(Boolean).join('  ·  ') : ''; set('obj', `${g?.t}|${gt}`, () => { this.$('#obj b').textContent = g?.t || ''; this.$('#obj span').textContent = gt; this.$('#obj').classList.toggle('war', !!g?.war); });
    this.prompt(me); this.marks(S, V, m, g); if (m) this.mini.draw(S, V, S.mine || m, g, dt); this.request(me); this.event(S, me, m, set);
    set('pl', JSON.stringify([S.board, S.players.map((p) => [p.pid, p.ab]), S.evn?.by]) + S.status, () => {
      const on = new Map(S.players.map((p) => [p.pid, p])), A = S.board.filter((b) => on.has(b.pid) || (b.f > 0 && !S.net)), L = A.slice(0, 9); { const i = A.findIndex((b) => b.pid === S.pid); if (i >= 9) L[8] = A[i]; } const more = A.length - L.length; const top = L[0]?.f > 0 ? L[0].pid : '';
      this.$('#crewl').innerHTML = `<header>Captains${S.net ? ` ${S.players.length}/${S.info?.max || 20}` : ''}<small>fame</small></header><ol>${L.map((b) => { const p = on.get(b.pid), at = p?.ab ? S.players.find((q) => q.pid === p.ab)?.n : ''; return `<li class="${b.pid === S.pid ? 'me' : ''} ${p ? '' : 'off'}">${face(b.av, b.c)}${b.fl ? `<img class="fl" src="${flagSrc(b.fl)}" alt="">` : ''}<b>${esc(b.n)}</b>${b.pid === top && L.length > 1 ? '<svg class="cr" viewBox="0 0 20 16" aria-label="Leader"><path d="M2 14h16l1.5-10-5.5 4L10 1 6 8 .5 4z"/></svg>' : ''}<small>${at ? `with ${esc(at)}` : p ? `lvl ${levelOf(b.f)}` : 'away'}</small><em>${b.f}</em></li>`; }).join('')}</ol>${more > 0 ? `<small class="mo">and ${more} more</small>` : ''}${S.save?.solo ? '' : `<button data-a="invite">Invite friends <b>${S.code}</b></button>`}${S.host && S.status === 'offline' ? '<small>No connection. Friends cannot join right now.</small>' : ''}`;
    });
    if (this.panel) this.drawPanel(me, m); this.map.draw(m, g); this.$('#hurt').style.opacity = me.dead ? 0 : clamp((0.4 - me.hull / me.max) * 2.2, 0, 0.75);
    if (S.story.step === 7 && !this.line && !this.q.length && this.modal.hidden && !this.shownEnd) { this.shownEnd = true; setTimeout(() => this.S === S && S.story.step === 7 && this.endChoice(), 700); }
    this.hint(dt, me, m, S);
  }
  evAt(v) { // where the current event wants you
    if (v.t === 'race') { const g = v.g[v.sc[this.S.pid] || 0]; return g ? { x: g[0], z: g[1] } : null; } if (v.by === this.S.pid) return null;
    if (v.by) { const s = this.S.ships.get(this.S.players.find((p) => p.pid === v.by)?.sid); if (s?.vis) return s; } return v;
  }
  request(me) { // someone wants something from you
    const q = me.ask, e = this.$('#ask'), k = q ? q.from + q.k : '';
    if (this.sig.ask !== k) {
      this.sig.ask = k; e.hidden = !q; if (q) { const T = { join: ['wants to come aboard your ship', 'Let them aboard'], bring: ['invites you aboard their ship', 'Go aboard'], duel: ['challenges you to a duel. Nobody drowns, the winner takes the glory.', 'Fight'] }[q.k]; e.innerHTML = `<p>${face(this.S.players.find((p) => p.pid === q.from)?.av, q.c, 'lg')}<b>${esc(q.n)}</b> ${T[0]}</p><div><button class="pri" data-a="ans|yes"><kbd>${key('KeyY')}</kbd>${T[1]}</button><button data-a="ans|no"><kbd>${key('KeyN')}</kbd>Not now</button></div><u><i></i></u>`; }
    }
    if (q) e.lastChild.firstChild.style.transform = `scaleX(${clamp(q.t / 25, 0, 1)})`;
  }
  event(S, me, m, set) {
    const v = S.evn, box = this.$('#evn'); if (!v) { set('evn', '', () => { box.hidden = true; }); return; }
    const left = Math.max(0, v.until - S.time), T = EVT[v.t], nm = (id) => { const p = S.board.find((q) => q.pid === id) || S.players.find((q) => q.pid === id); return p ? [p.n, p.c] : ['?', 0]; }, R = Object.entries(v.sc).filter(([, q]) => q > 0).sort((a, b) => b[1] - a[1]).slice(0, 4), at = this.evAt(v), d = at && m ? miles(dist(at, m)) : '';
    const u = { salvage: (n) => n, race: (n) => `${n}/${v.g?.length}`, hoard: Math.round, beast: Math.round, crown: (n) => `${Math.floor(n)}s` }[v.t], st = v.t === 'salvage' ? `${v.left} chests left` : v.t === 'race' ? (at ? `Gate ${(v.sc[S.pid] || 0) + 1} of ${v.g.length}` : 'You are home') : v.t === 'crown' ? (v.by ? (v.by === S.pid ? 'You wear it. Run.' : `${esc(nm(v.by)[0])} wears it`) : 'It floats free') : `${v.hp ?? 100}% left`;
    set('evn', JSON.stringify([v.id, st, R, d, left | 0]), () => { box.hidden = false; box.innerHTML = `<header>${T[0]}<small class="${left < 30 ? 'low' : ''}">${mmss(left)}</small></header><b>${esc(v.n)}</b><p>${T[1]}</p><p class="s">${st}${d ? `<span>${d}</span>` : ''}</p>${R.length ? `<ol>${R.map(([id, q]) => { const [n, c] = nm(id); return `<li class="${id === S.pid ? 'me' : ''}"><i style="background:${pcol(c)}"></i><b>${esc(n)}</b><em>${u(q)}</em></li>`; }).join('')}</ol>` : ''}`; });
  }
  prompt(me) {
    const p = me.prompt, a = me.act, A = this.app.shore, L = !a && !this.panel && !me.dead && !this.S.mine ? A.sea(me) : null; let h = ''; A.strip(me);
    if (this.S.mine) h = A.prompt(me); else if (L && !L.old) h = L.go + L.t; else if (a) h = `<i style="transform:scaleX(${a.p})"></i><span>${{ gather: 'The boat is ashore', dig: 'Digging', fish: 'Hauling the nets', search: 'Searching the place' }[a.k]}</span>`;
    else if (p && !this.panel && !me.dead) {
      const T = { leave: () => 'Go back to your own ship', board: () => (p.slow ? `Slow down to board ${esc(p.n)}` : p.w ? `Take ${esc(p.n)}` : `Board ${esc(p.n)}`), port: () => `Moor at ${cap(p.id)}`, attack: () => `Go to war for ${cap(p.id)}`, closed: () => (p.why === 'war' ? 'The port is closed while the guns speak' : p.why === 'story' ? `${cap(p.id)} will not have you. Not yet.` : `Take a border next to ${cap(p.id)} first`), dig: () => (p.slow ? 'Drop sails to dig here' : 'Dig for the treasure'), gather: () => (p.slow ? 'Drop sails to land here' : 'Send a boat ashore'), fish: () => (p.slow ? 'Slow down to fish' : 'Cast the nets'), stop: () => 'Call it off', search: () => (p.slow ? `Slow down to search ${LMN[p.lm]}` : `Search ${LMN[p.lm]}`), crew: () => (p.sent ? `Waiting for ${esc(p.n)} to answer` : `Ask ${esc(p.n)} to let you aboard`), hail: () => `Hail ${esc(p.n)}` }[p.k];
      h = !T ? '' : p.slow || p.k === 'closed' || p.sent ? `<span class="dim">${T()}</span>` : `<kbd>${key('KeyE')}</kbd><span>${T()}</span>${p.k === 'crew' ? `<kbd class="b">${key('KeyB')}</kbd><span>Invite them over</span>${p.duel ? '' : `<kbd class="b">${key('KeyG')}</kbd><span>Duel</span>`}` : ''}`;
    }
    if (L?.old && h) h += L.go;
    if (this.sig.pr !== h) { this.sig.pr = h; const e = this.$('#prompt'); e.hidden = !h; e.innerHTML = h; }
  }
  hint(dt, me, m, S) {
    const H = this.hints, st = S.story.step; let t = ''; if (S.input.turn) H.turn = (H.turn || 0) + dt; if (this.app.sail > 0) H.sail = 1; if (S.input.fire) H.fire = (H.fire || 0) + dt; if (S.input.rep) H.rep = 1; if (this.panel?.k === 'ship') H.ship = 1;
    if (S.input.run) H.run = 1; if (this.app.set.cam !== 0) H.cam = 1;
    if (me.dead) t = 'Your ship is lost. Wait for the tide.'; else if (S.mine) { if (S.input.wx || S.input.wz) H.walk = (H.walk || 0) + dt; if (S.input.j > (H.j0 ??= S.input.j)) H.jump = 1; if (S.input.run && (H.walk || 0) > 1) H.dash = 1; if (me.isle?.st && S.land.S[me.isle.id]?.b.length) H.built = 1; t = (H.walk || 0) < 1.5 ? `<kbd>${key('KeyW')}</kbd> <kbd>${key('KeyA')}</kbd> <kbd>${key('KeyS')}</kbd> <kbd>${key('KeyD')}</kbd> walk, mouse to look around` : !H.dash ? '<kbd>Shift</kbd> run. Run at a wall to climb it' : !H.jump ? '<kbd>Space</kbd> jump' : me.isle?.st && !H.built ? 'Cut trees and break rocks, then build' : ''; } else if (!H.sail && me.helm) t = `Hold <kbd>${key('KeyW')}</kbd> to sail <kbd>${key('KeyS')}</kbd> to stop <kbd>${key('KeyX')}</kbd> to keep sailing by herself`; else if ((H.turn || 0) < 1.2 && me.helm) t = `<kbd>${key('KeyA')}</kbd> <kbd>${key('KeyD')}</kbd> steer`;
    else if (!H.run && me.helm && this.app.sail > 1 && !me.auto) t = '<kbd>Shift</kbd> hold for a burst of speed'; else if (!H.cam && !me.auto && (H.camT = (H.camT || 0) + dt) < 9) t = `<kbd>${key('KeyV')}</kbd> change the camera <kbd>${key('KeyQ')}</kbd> look behind`; else if (me.hull < me.max * 0.6 && me.wood > 0 && !H.rep) t = `Hold <kbd>${key('KeyR')}</kbd> to repair with wood`; else if (st >= 3 && (H.fire || 0) < 0.5 && me.gunner) t = 'Push the mouse to the side of the screen to look that way. Hold the left button to fire.'; else if (st >= 3 && !H.ship) t = `<kbd>${key('KeyC')}</kbd> your ship <kbd>${key('KeyM')}</kbd> the chart`;
    if (this.sig.hint !== t) { this.sig.hint = t; this.$('#hint').innerHTML = t; }
  }
  marks(S, V, m, g) {
    const box = this.$('#tags'), W = innerWidth, H = innerHeight; let n = 0, k = 0;
    const tag = (x, y, z, h, cls, bar) => {
      const p = V.project(x, y, z, (this.pt ||= {})); if (!p.on) return; const e = this.tags[n] || (this.tags[n] = el('div', 'tag', box)); n++; e.style.display = ''; e.style.transform = `translate(${p.x | 0}px,${p.y | 0}px) translate(-50%,-100%)`;
      const s = h + cls + (bar ?? ''); if (e.s !== s) { e.s = s; e.className = 'tag ' + cls; e.innerHTML = h + (bar !== undefined ? `<u><i style="width:${bar}%"></i></u>` : ''); }
    };
    for (const s of S.ships.values()) {
      if (!s.vis || s.dead || s.id === m?.id) continue; const d = m ? dist(s, m) : 0, foe = S.me.foe === s.id || s.war, y = s.cls === TOWER ? 15 : CLASSES[s.cls].len * 0.78 + 2, hurt = s.hull < 0.995, bar = Math.round(s.hull * 50) * 2;
      if (s.pid || s.owner === S.pid || s.mate) { const o = S.players.find((p) => p.pid === s.pid); tag(s.x, y, s.z, `<b style="color:${pcol(o?.c ?? s.color)}">${esc(s.name)}</b>`, '', hurt ? bar : undefined); }
      else if ((d < 170 || (d < 280 && (foe || s.evt))) && (foe || hurt || d < 75 || s.evt)) tag(s.x, y, s.z, s.cls === TOWER ? '' : `<b>${esc(s.name)}</b>${s.white ? '<em>struck her colours</em>' : ''}`, foe ? 'foe' : 'f' + s.fac, hurt || foe ? bar : undefined);
    }
    for (const q of S.mons.values()) if (q.vis && q.st && q.hp < 1) tag(q.x, 13, q.z, `<b>${MONN[q.type]}</b>`, 'foe', Math.round(q.hp * 50) * 2);
    for (const w of S.walk.values()) if (w.vis && w !== S.mine && Math.hypot(w.x - V.tx, w.z - V.tz) < 160) tag(w.rx ?? w.x, (w.ry ?? w.y) + 2.25, w.rz ?? w.z, `<b style="color:${pcol(w.c)}">${esc(w.n)}</b>`, '');
    const arrow = (x, z, col, t) => {
      const p = V.project(x, 0, z, (this.pa ||= {})), cx = W / 2, cy = H / 2, b = S.mine || m || { x: V.tx, z: V.tz }; let dx = p.x - cx, dy = p.y - cy; if (!p.on) { const ex = x - b.x, ez = z - b.z, s = Math.sin(V.yaw), c = Math.cos(V.yaw); dx = ez * s - ex * c; dy = -(ex * s + ez * c); const l = Math.hypot(dx, dy) || 1; dx = (dx / l) * 1e4; dy = (dy / l) * 1e4; }
      const f = Math.max(Math.abs(dx) / (cx - 46), Math.abs(dy) / (cy - 84)), on = f <= 1, e = this.arrows[k] || (this.arrows[k] = el('div', 'arw', box)); k++; e.style.display = ''; if (!on) { dx /= f; dy /= f; }
      e.style.color = col; e.style.transform = `translate(${(cx + dx) | 0}px,${(cy + dy) | 0}px)`; const a = on ? 180 : (Math.atan2(dx, -dy) * 180) / Math.PI; if (e.s !== t) { e.s = t; e.innerHTML = '<svg viewBox="-10 -10 20 20"><path d="M0-8 6 5 0 2-6 5z"/></svg><span></span>'; e.children[1].textContent = t; } e.children[0].style.transform = `${on ? 'translateY(-26px) ' : ''}rotate(${a | 0}deg)`;
    };
    const seen = (q) => { const p = V.project(q.x, 3, q.z, (this.pa ||= {})); return p.on && p.x > 10 && p.x < W - 10 && p.y > 10 && p.y < H - 10; };
    if (m) {
      if (S.mine && dist(S.mine, m) > 45) arrow(m.x, m.z, '#fff6df', 'Your ship');
      if (g && g.x !== undefined) arrow(g.x, g.z, g.war ? '#ff8560' : '#f1c56b', ''); { const v = S.evn, t = v && this.evAt(v); if (t) arrow(t.x, t.z, '#7fd8e8', v.t === 'race' ? `Gate ${(v.sc[S.pid] || 0) + 1}` : v.n); } if (this.way) { arrow(this.way.x, this.way.z, '#e9f1f2', ''); if (dist(this.way, m) < 60) this.way = null; }
      for (const p of S.players) if (p.sid !== m.id && !p.ab) { const s = S.ships.get(p.sid), q = s?.vis ? s : p; const d = dist(q, m); if (d > 260 || (d > 24 && !seen(q))) arrow(q.x, q.z, pcol(p.c), p.n); } { const f = S.me.foe && S.ships.get(S.me.foe); if (f?.vis && !f.dead && !seen(f)) arrow(f.x, f.z, '#ff5b43', ''); } for (const q of S.me.quests) if (q.x !== undefined && dist(q, m) < 700) arrow(q.x, q.z, '#d9a0ff', '');
      if (this.pings) { this.pings = this.pings.filter((p) => p.t > performance.now()); for (const p of this.pings) arrow(p.x, p.z, pcol(p.c), p.n); }
    }
    for (; n < this.tags.length; n++) this.tags[n].style.display = 'none'; for (; k < this.arrows.length; k++) this.arrows[k].style.display = 'none';
  }

  // ------------------------------------------------------------ panels
  drawPanel(me, m) {
    const { k, d } = this.panel; if (k === 'isle' && !me.isle?.st) return this.close(); if (!m || me.dead || (k === 'port' && me.port < 0)) return this.close(); if (k === 'hail' || k === 'board') { const o = this.S.ships.get(d.id); if (!o || o.dead || dist(o, m) > 78) return this.close(); }
    const s = JSON.stringify([k, this.tab, this.slot, me.gold, me.wood, me.food, me.water, me.shot, me.goods, me.crew, me.mcrew, me.cap, me.hull, me.rig, me.spare, me.quests.length, me.offers?.map((o) => o.taken), me.calm, me.port, m.ver, me.esc, this.ptab, me.pts, me.perks, me.tune, me.skin, me.lvl, me.fame, this.S.story.fort, k === 'isle' && this.app.shore.panelSig(me)]); if (s === this.sig.panel) return; this.sig.panel = s;
    const y = this.pan.scrollTop; this.pan.innerHTML = `<button class="x" data-a="x" aria-label="Close">×</button>${this['p_' + k](me, m, d)}`; this.pan.scrollTop = y;
  }
  row(a, b, btn, pic = '') { return `<div class="row">${pic}<div class="tx"><b>${a}</b><span>${b}</span></div><div class="bs">${btn}</div></div>`; }
  shot(k, c) { return this.app.V.shots.img(k, c); } // a photo of the real part or ship
  bt(t, a, dis, c = '') { return `<button class="${c}" data-a="${a}" ${dis ? 'disabled' : ''}>${t}</button>`; }
  gp(n) { return `${ico('gold')}${n}`; }
  p_isle(me) { return this.app.shore.panel(me); }
  p_port(me, m) {
    const c = me.port, own = this.S.story.own[c], T = [['supplies', 'Supplies'], ['workshop', 'Workshop'], ['yard', 'Shipyard'], ['contracts', 'Contracts'], ...(own === 0 && c ? [['fort', 'Fort']] : [])]; if (!T.some(([t]) => t === this.tab)) this.tab = 'supplies';
    return `<header>${c === 0 ? '<img src="assets/p/finn.webp" alt="">' : ''}<div><h2>${cap(c)}</h2><p>${own === 0 ? 'Your waters' : FACN[own]}</p></div><strong>${this.gp(me.gold)}</strong></header><nav>${T.map(([t, n]) => `<button data-a="tab|${t}" class="${t === this.tab ? 'on' : ''}">${n}</button>`).join('')}</nav>${this['t_' + this.tab](me, m, c)}${this.S.story.step >= 5 && own !== 0 && !this.S.story.war && this.S.world.neighbours[c].some((j) => this.S.story.own[j] === 0) ? `<h3>Their border</h3>${this.row(`Take ${cap(c)}`, 'Beat three waves of ships and the port is yours', this.bt('Declare war', 'c|war', 0, 'bad'))}` : ''}`;
  }
  t_supplies(me, m, c) {
    const br = (m.broken || []).filter(Boolean).length, cost = Math.ceil((me.max - me.hull) * 0.25 + (1 - me.rig / 100) * 30 + br * 10), pr = goodsPrice(c, this.S.time);
    const R = (k, n) => { const no = me[k] >= me.cap || me.gold < PRICES[k]; return this.row(n, `${me[k]} of ${me.cap}  ·  ${PRICES[k]} gold each`, this.bt('+10', `c|buy|${k}|10`, no) + this.bt('Fill', `c|buy|${k}|500`, no), ico(k, 'big')); }, nc = me.crew >= me.mcrew || me.gold < 12;
    return (cost > 0 ? this.row('Repair the ship', `Hull ${Math.round((me.hull / me.max) * 100)}%, sails ${me.rig}%${br ? `, ${br} broken` : ''}`, this.bt(this.gp(cost), 'c|mend', me.gold < 1, 'pri'), ico('hull', 'big')) : '') + R('food', 'Food') + R('water', 'Water') + R('wood', 'Wood') + R('shot', 'Shot') + this.row('Crew', `${me.crew} of ${me.mcrew}  ·  12 gold each`, this.bt('+1', 'c|recruit|1', nc) + this.bt('Fill', 'c|recruit|40', nc), ico('crew', 'big'))
      + `<h3>Trade goods</h3>${this.row(`${pr} gold today`, `You carry ${me.goods}. Every port pays a different price.`, this.bt('Buy 10', 'c|goods|buy|10', me.gold < pr || me.goods >= me.cap) + this.bt('Sell all', 'c|goods|sell|999', !me.goods), ico('goods', 'big'))}`;
  }
  hullSvg(m) { const c = CLASSES[m.cls], H = 330, X = 82 / (c.beam / 2), L = [], R = []; for (let i = 0; i <= 30; i++) { const t = 0.5 - i / 30, w = hullBeam(c, t) * X, y = (0.5 - t) * H; L.push(`${(110 - w).toFixed(1)} ${y.toFixed(1)}`); R.unshift(`${(110 + w).toFixed(1)} ${y.toFixed(1)}`); } return `<svg class="hl" viewBox="0 -8 220 346"><path d="M${L.join('L')}L${R.join('L')}Z"/></svg>`; }
  t_workshop(me, m, port) {
    const n = slotCount(m.cls), c = CLASSES[m.cls], st = shipStats(m.cls, m.fit, m.broken, m.up), sp = me.spare, inPort = port !== undefined, can = inPort || me.calm, i = this.slot, gap = 290 / (c.rows + 1), sh = Math.min(42, gap * 0.94 - 2) | 0; let s = '', r = '';
    for (let q = 0; q < n; q++) { const p = slotPos(m.cls, q), f = m.fit[q], x = q >= c.rows * 3 ? 110 : 110 - p.side * 62, y = q === c.rows * 3 ? 22 : q > c.rows * 3 ? 312 : 22 + ((q / 3 | 0) + 1) * gap; s += `<button class="sl ${f ? '' : 'e'} ${m.broken?.[q] ? 'br' : ''} ${i === q ? 'on' : ''}" style="left:${(x / 220) * 100}%;top:${((y + 8) / 346) * 100}%;height:${sh}px" data-a="slot|${q}" aria-label="${f ? MOD[f][0] : 'Empty place'}" title="${f ? MOD[f][0] : 'Empty'}">${f ? this.shot('m:' + f) : ''}</button>`; }
    const bar = (t, v, x = '') => `<div class="st"><span>${t}</span><u><i style="width:${clamp(v, 0, 1) * 100}%"></i></u><em>${x}</em></div>`, bal = st.list;
    if (i >= 0 && i < n) {
      const f = m.fit[i], K = { s: 'Side', m: 'Middle deck', b: 'Bow', e: 'Stern' }[slotKind(m.cls, i)]; r = `<h3>${K}${f ? `: ${MOD[f][0].toLowerCase()}` : ''}</h3>${m.broken?.[i] ? '<p class="warn">Knocked out. Repair the ship to use it again.</p>' : ''}`; let any = 0; if (f) r += this.row('Take it off', m.broken?.[i] ? 'Costs 3 wood' : 'Goes to your store', this.bt('Remove', `c|fit|${i}|0`, !can), this.shot('m:' + f));
      for (const q in MODULES) if (fits(m.cls, i, q) && q !== f) { const have = sp[q] || 0, D = MODULES[q]; if (have) { any = 1; r += this.row(`${MOD[q][0]} <small>×${have}</small>`, MOD[q][1], this.bt('Fit', `c|fit|${i}|${q}`, !can, 'pri'), this.shot('m:' + q)); } else if (inPort) { any = 1; r += this.row(MOD[q][0], MOD[q][1], me.lvl < (D.lvl || 1) ? `<em>level ${D.lvl}</em>` : this.bt(`${this.gp(D.gold)} ${ico('wood')}${D.wood}`, `buyfit|${q}`, me.gold < D.gold || me.wood < D.wood), this.shot('m:' + q)); } }
      if (!any) r += '<p class="dim">Nothing in the store fits here. Buy parts in port, or take them from other ships.</p>';
    } else { const L = Object.keys(sp).filter((q) => sp[q] > 0); r = `<h3>In store</h3>${L.length ? L.map((q) => this.row(`${MOD[q][0]} <small>×${sp[q]}</small>`, MOD[q][1], inPort ? this.bt(`Sell ${this.gp(Math.round(MODULES[q].gold * 0.5))}`, `c|sell|${q}`) : '', this.shot('m:' + q))).join('') : '<p class="dim">Empty.</p>'}`; }
    return `<div class="ws"><div class="hull">${this.hullSvg(m)}${s}</div><div class="sts">${bar('Speed', st.speed / 27)}${bar('Turning', st.turn / 1.4)}${bar('Weight', st.load / 1.3, st.load > 1 ? 'heavy' : '')}<div class="st bal"><span>Balance</span><u><i style="left:${clamp(50 - bal * 90, 4, 96)}%"></i></u><em>${Math.abs(bal) < 0.06 ? 'even' : bal > 0 ? 'leans left' : 'leans right'}</em></div><div class="gn"><b>${st.guns[0].length}</b><span>guns a side</span><b>${st.guns[1].length}</b></div><p class="dim">${can ? 'Pick a place on the ship to change it. Weight on one side pulls her that way.' : 'Stop and lose your enemies to refit at sea.'}</p></div></div>${r}`;
  }
  t_yard(me, m) { return `<h3>Work on your hull</h3>${Object.keys(TUNES).map((k) => { const l = me.tune[k] || 0, [g, w] = tuneCost(k, l); return this.row(`${TUNEN[k][0]} ${this.pips(l, TUNE_MAX)}`, TUNEN[k][1], l >= TUNE_MAX ? '<em>Best there is</em>' : this.bt(`${this.gp(g)} ${ico('wood')}${w}`, `c|tune|${k}`, me.gold < g || me.wood < w, 'pri'), ico({ hull: 'planks' }[k] || k, 'big')); }).join('')}<p class="dim">This stays with you when you change ships.</p><h3>Ships for sale</h3>` + YARD.map((i) => { const c = CLASSES[i], cost = Math.max(0, c.price - Math.round(CLASSES[m.cls].price * 0.6)); return `<div class="card ${m.cls === i ? 'own' : ''}">${this.shot(`s:${i}:${me.skin || 0}`, 'ship')}<div><h3>${SHIPN[i]}</h3><p>${SHIPD[i]}</p><small>Hull ${c.hp}  ·  Room for ${c.rows} guns a side  ·  Speed ${Math.round(c.speed)}</small></div>${m.cls === i ? '<em>Yours</em>' : me.lvl < (c.lvl || 1) ? `<em>level ${c.lvl}</em>` : this.bt(this.gp(cost), `c|ship|${i}`, me.gold < cost, 'pri')}</div>`; }).join('') + '<p class="dim">Your old ship is traded in. Everything bolted to her comes with you.</p>'; }
  qtext(q) { return q.t === 'bounty' ? [`Sink the ${q.n}`, `A pirate ${SHIPN[q.cls].toLowerCase()}`] : q.t === 'haul' ? [`Mail for ${cap(q.to)}`, 'Sail there and moor'] : q.t === 'hunt' ? [`Kill the ${MONN[q.mt].toLowerCase()}`, 'It has taken three boats'] : [`Dig on ${this.S.world.islands[q.isl].name}`, 'Someone buried something']; }
  qpic(q) { return ico({ bounty: 'skull', haul: 'goods', hunt: 'guns' }[q.t] || 'dig', 'big'); }
  t_contracts(me) { const L = (me.offers || []).map((q, i) => this.row(...this.qtext(q), q.taken ? '<em>Taken</em>' : this.bt(this.gp(q.g), `c|quest|${i}`, me.quests.length >= 3, 'pri'), this.qpic(q))).join(''); return `<h3>On the board</h3>${L || '<p class="dim">Nothing today.</p>'}<h3>Yours</h3>${me.quests.map((q) => this.row(...this.qtext(q), this.gp(q.g), this.qpic(q))).join('') || '<p class="dim">None yet. You can carry three.</p>'}`; }
  t_fort(me, m, c) { const l = this.S.story.fort[c], cost = 220 * (1 + l); return this.row('Harbour guns', l ? `${l} of 3 towers. Each one helps hold this port while you are away.` : 'No towers yet', l < 3 ? this.bt(`${this.gp(cost)} ${ico('wood')}20`, 'c|fort', me.gold < cost || me.wood < 20, 'pri') : '<em>Full</em>', this.shot('m:heavy')); }
  pips(l, n) { return `<span class="pips">${Array.from({ length: n }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span>`; }
  p_captain(me, m) {
    return `<div class="fam"><b>${me.lvl}</b><div><strong>${rankOf(me.lvl)}</strong><span>${me.fame} fame, ${me.hi > me.fame ? `${me.hi - me.fame} more for level ${me.lvl + 1}` : 'the highest rank there is'}</span><u><i style="width:${clamp((me.fame - me.lo) / (me.hi - me.lo || 1), 0, 1) * 100}%"></i></u></div></div><h3>Skills${me.pts ? ` <em>${me.pts} to spend</em>` : ''}</h3>${Object.keys(PERKS).map((k) => { const l = me.perks[k] || 0; return this.row(`${PERKN[k][0]} ${this.pips(l, PERKS[k])}`, PERKN[k][1], l >= PERKS[k] ? '<em>Mastered</em>' : this.bt('Learn', `c|perk|${k}`, !me.pts, me.pts ? 'pri' : ''), ico(k, 'big')); }).join('')}
      <h3>Your flag</h3>${this.row('What flies from your mast', 'Draw it by hand. Everyone at sea will know it.', this.bt('Draw it', 'h|draw', 0, 'pri'), `<img class="ph fl2" src="${flagUrl(this.app.meI.draw, this.app.meI.color)}" alt="">`)}<h3>Paint</h3><div class="paint">${SKINN.map((n, i) => { if (!n) return ''; const need = SKIN_LVL[i], ok = me.lvl >= need; return `<button data-a="c|skin|${i}" class="s${i} ${me.skin === i ? 'on' : ''}" ${ok ? '' : 'disabled'}>${this.shot(`s:${m.cls}:${i}`, 'ship')}<b>${n}</b><small>${me.skin === i ? 'yours' : ok ? '' : `level ${need}`}</small></button>`; }).join('')}</div>`;
  }
  p_ship(me, m) {
    return `<header><div><h2>${me.aboard ? `${esc(m.name)}'s ship` : `Your ${SHIPN[m.cls].toLowerCase()}`}</h2><p>The hold takes ${me.cap} of each</p></div><strong>${this.gp(me.gold)}</strong></header><nav>${[['ship', 'Ship'], ['captain', me.pts ? `Captain <em>${me.pts}</em>` : 'Captain']].map(([k, n]) => `<button data-a="ptab|${k}" class="${(this.ptab || 'ship') === k ? 'on' : ''}">${n}</button>`).join('')}</nav>${this.ptab === 'captain' ? this.p_captain(me, m) : `${this.t_workshop(me, m)}${me.esc.length ? `<h3>Your fleet</h3>${me.esc.map((e) => this.row(esc(e.n), `${SHIPN[e.c]}, hull ${e.h}%`, this.bt('Let go', `c|dismiss|${e.id}`))).join('')}` : ''}${me.quests.length ? `<h3>Contracts</h3>${me.quests.map((q) => this.row(...this.qtext(q), this.gp(q.g), this.qpic(q))).join('')}` : ''}<h3>What they think of you</h3>${[1, 2, 3].map((f) => `<div class="st bal"><span>${FACN[f]}</span><u><i style="left:${50 + me.rep[f] * 0.46}%;background:${FAC_COLOR[f]}"></i></u><em>${me.rep[f] < -25 ? 'enemy' : me.rep[f] > 25 ? 'friend' : 'wary'}</em></div>`).join('')}`}`;
  }
  p_board(me, m, d) {
    const o = this.S.ships.get(d.id), a = `c|board|${d.id}|`; return `<header><div><h2>${esc(d.n)}</h2><p>${FACN[o.fac]}, ${SHIPN[o.cls].toLowerCase()}. ${d.w ? 'They have surrendered.' : 'They will fight on deck.'}</p></div></header>${this.row('Take everything', 'Gold, cargo and parts, then she sinks', this.bt('Plunder', a + 'loot', 0, 'pri'))}${this.row('Keep the ship', 'She joins your fleet. Costs 2 crew.', this.bt('Take her', a + 'take', me.crew < 4 || me.esc.length >= 3))}${this.row('Press the crew', 'Half of them sign on with you', this.bt('Press', a + 'press'))}${this.row('Let them go', 'A little gold, and they will remember', this.bt('Spare', a + 'spare'))}`;
  }
  p_hail(me, m, d) {
    const a = `c|hail|${d.id}|`; return `<header><div><h2>${esc(d.n)}</h2><p>${FACN[d.f]}, ${SHIPN[d.c].toLowerCase()}</p></div><strong>${this.gp(me.gold)}</strong></header>${this.row('Hire her guns', 'She sails and fights beside you', this.bt(this.gp(d.hire), a + 'hire', me.gold < d.hire || me.esc.length >= 3, 'pri'))}${this.row('Buy provisions', 'Food and water, 3 gold each', this.bt('Trade', a + 'trade', me.gold < 3))}${this.row('Ask for news', 'They may know an island you do not', this.bt('Ask', a + 'news'))}${this.row('Send a gift', 'Their people will think better of you', this.bt(this.gp(40), a + 'gift', me.gold < 40))}${this.row('Demand their cargo', 'It may work. It may not.', this.bt('Threaten', a + 'threat', 0, 'bad'))}`;
  }

  // ------------------------------------------------------------ full-screen boxes
  shut() { const k = this.modal.className; if (this.modal.hidden || (k !== 'menu' && k !== 'how')) return false; this.do(k === 'menu' ? 'x' : 'how', []); return true; } // the other windows ask something and wait for an answer
  box(cls, html) { this.modal.className = cls; this.modal.innerHTML = `<div>${html}</div>`; this.modal.hidden = false; }
  endChoice() { this.box('end', '<img src="assets/p/admiral.webp" alt=""><h2>The Tide Compass</h2><p>It hums in your hand. Below the hull, ten thousand faces are waiting.</p><div class="two"><button data-a="end|break"><b>Break it</b><span>The drowned rest. Their waters are free.</span></button><button data-a="end|keep"><b>Keep it</b><span>The drowned never attack you again. They serve.</span></button></div>'); }
  settings() { const s = this.app.set, r = (k, n) => `<label class="vol">${n}<input type="range" min="0" max="1" step="0.05" value="${s[k]}" data-set="${k}"></label>`; return r('music', 'Music') + r('sfx', 'Sea and guns') + r('voice', 'Voices') + `<label class="vol">Aim help<input type="checkbox" ${s.assist ? 'checked' : ''} data-set="assist"></label>`; }
  keys() { const K = [[`${key('KeyW')} ${key('KeyS')}`, 'sails'], [`${key('KeyA')} ${key('KeyD')}`, 'steer'], [key('KeyX'), 'keep sailing'], [key('KeyZ'), 'anchor'], ['Mouse', 'aim, left button fires'], ['Right button', 'mortar'], ['Shift', 'burst of speed'], [key('KeyV'), 'change camera'], [key('KeyQ'), 'look behind'], ['1 2 3', 'kind of shot'], [key('KeyE'), 'act, go ashore'], ['Space', 'ashore: jump'], [key('KeyG'), 'ashore: raise your flag'], [key('KeyB'), 'ashore: build'], [key('KeyT'), 'ashore: your island'], [key('KeyR'), 'hold to repair'], [key('KeyC'), 'your ship'], [key('KeyM'), 'chart'], ['Wheel', 'zoom'], ['Middle button', 'point something out'], ['Enter', 'chat']]; return `<dl>${K.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`; }
  menu() { this.box('menu', `<h2>${esc(this.S.save?.name || this.S.info?.name || this.S.worldName || NAME)}</h2><div class="col"><button class="pri" data-a="x">Back to the sea</button>${this.S.save?.solo ? '<button data-a="letin">Let friends in</button>' : '<button data-a="invite">Copy invite link</button>'}<button data-a="full">Full screen</button><button data-a="quit">Save and leave</button></div>${this.S.save?.solo ? '' : share(this.link, `Come aboard! I am sailing in ${NAME}.`, false)}${coin() ? `<p class="cn2">${coin()}</p>` : ''}${this.app.H.owner(this.S)}${this.settings()}${this.keys()}`); }
}
