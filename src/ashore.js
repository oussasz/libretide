// Being on foot, on the page's side: keys and mouse while ashore, the island strip, choosing where a building goes.
import { clamp, wrap, dist } from './core.js';
import { FT, BUILD, TOP_LVL, buildCost, RANKS } from './land.js';
import { WORKN, SITE, RICHN, LMN } from './text.js';
import { key, ico, esc } from './ui.js';

const $ = (id) => document.getElementById(id), SMALL = ['gather', 'dig', 'search', 'fish'], r2 = (v) => Math.round(v * 100) / 100;
export class Ashore {
  constructor(app) {
    this.app = app; this.j = 0; this.build = -1; this.turn = 0; this.idle = 9; this.sig = {}; this.steps = new Map(); const c = $('c');
    c.addEventListener('pointerdown', (e) => { const S = app.S; if (!S?.mine) return; if (!this.locked && e.button === 0) { this.grab(); if (this.build < 0) return; } if (e.button === 2 && this.build >= 0) { this.stopBuild(); return; } if (e.button === 0) { if (this.build >= 0) this.place(); else if (this.locked) this.act(); } });
    document.addEventListener('pointermove', (e) => { const S = app.S; if (!S?.mine || (!this.locked && !(e.buttons & 2))) return; const O = app.V.foot.orb; O.y = wrap(O.y - e.movementX * 0.0026); O.p = clamp(O.p + e.movementY * 0.0021, -0.42, 1.2); this.idle = 0; });
    c.addEventListener('wheel', (e) => { if (!app.S?.mine) return; e.stopImmediatePropagation(); e.preventDefault(); if (this.build >= 0) this.turn += Math.sign(e.deltaY) * (Math.PI / 12); else app.V.foot.orb.z = clamp(app.V.foot.orb.z * Math.exp(clamp(e.deltaY, -240, 240) * 0.0011), 0.55, 2.6); }, { passive: false, capture: true });
  }
  get locked() { return document.pointerLockElement === $('c'); }
  grab() { try { const p = $('c').requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* the edges of the screen turn the view instead */ } }
  free() { if (this.locked) document.exitPointerLock(); }
  act() { const p = this.app.S.me?.prompt; if (p && ['chop', 'mine', 'pick'].includes(p.k)) this.app.S.cmd('act'); }
  stopBuild() { this.build = -1; this.app.V.ghost(null); this.sig.b = undefined; }
  esc() { if (this.build < 0) return false; this.stopBuild(); return true; }
  // true when the key was meant for the island
  key(k, e) {
    const S = this.app.S, u = this.app.ui, me = S.me, L = me?.land, pr = me?.prompt; if (!me) return false;
    if (!S.mine) {
      if (!L || u.panel || u.map.on || (k !== 'KeyE' && k !== 'KeyT')) return false; const old = pr && !SMALL.includes(pr.k); if (k === (old ? 'KeyT' : 'KeyE')) { if (!L.slow) { S.cmd('land'); this.grab(); } return true; }
      if (k === 'KeyT' && pr && !pr.slow) { S.cmd('act'); return true; } return false;
    }
    const I = me.isle; if (/^Digit[1-9]$/.test(k)) { if (this.build >= 0 && BUILD[+k[5] - 1]) this.pick(+k[5] - 1); return true; }
    switch (k) {
      case 'Space': this.j++; return true;
      case 'KeyE': if (u.map.on) return false; if (u.panel) u.close(); else if (this.build >= 0) this.place(); else if (pr) S.cmd('act'); return true;
      case 'KeyG': if (I?.claim >= 0) S.cmd('claim'); return true;
      case 'KeyB': if (this.build >= 0) this.stopBuild(); else if (I?.st) { u.close(); this.pick(1); } else if (I) u.toast(I.by ? `This island belongs to ${I.n}` : `Raise your flag first: press ${key('KeyG')}`); return true;
      case 'KeyT': if (u.panel) u.close(); else if (I?.st) { this.stopBuild(); u.openPanel('isle'); } return true;
      case 'KeyR': if (this.build >= 0) this.turn += e.shiftKey ? -Math.PI / 12 : Math.PI / 12; return true;
      case 'KeyV': { const O = this.app.V.foot.orb; O.z = O.z < 0.9 ? 1 : O.z < 1.4 ? 1.8 : 0.7; return true; }
      case 'KeyX': case 'KeyZ': case 'KeyF': case 'KeyQ': return true; default: return false;
    }
  }
  pick(i) { this.build = i; this.sig.b = undefined; }
  spot() { // a few steps ahead, its door towards you
    const S = this.app.S, w = S.mine, B = BUILD[this.build], y = this.app.V.foot.orb.y, d = B.sea ? 5 : B.d / 2 + 2.8, x = w.x + Math.sin(y) * d, z = w.z + Math.cos(y) * d, a = wrap(y + Math.PI + this.turn), o = S.world.shore(w.x, w.z).o; return o ? { o, x, z, a, q: S.land.spot(o, this.build, x, z, a), why: S.land.why(o, this.build, x, z, a) } : null;
  }
  has(k) { const me = this.app.S.me; return (me.isle?.st?.[k] || 0) + (me[k] || 0); }
  can(i, l = 0) { const c = buildCost(i, l); return this.has('wood') >= c.wood && this.has('stone') >= c.stone; }
  place() { const s = this.spot(), u = this.app.ui; if (!s) return; if (s.why) { u.toast(SITE[s.why], 'bad', 3); return; } if (!this.can(this.build)) { u.toast('Not enough wood or stone. Cut trees and break rocks.', 'bad', 3); return; } this.app.S.cmd('build', this.build, r2(s.x), r2(s.z), r2(s.a)); this.stopBuild(); }

  // ---------------------------------------------------------------- every frame
  input(I, K, dt, busy) {
    const S = this.app.S, V = this.app.V, w = S.mine, u = this.app.ui, O = V.foot.orb;
    if (!w) { if (this.was) { this.was = 0; this.stopBuild(); this.free(); document.body.classList.remove('ashore'); if (u.panel?.k === 'isle') u.close(); } I.wx = I.wz = 0; return false; }
    if (!this.was) { this.was = 1; document.body.classList.add('ashore'); this.app.sail = this.app.cruise = 0; } if (u.open || busy || u.map.on) this.free();
    const on = (...k) => k.some((q) => K.has(q)), f = busy ? 0 : on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), s = busy ? 0 : on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), wall = w.st === FT.CLIMB, y = wall ? w.rot : O.y, sn = Math.sin(y), cs = Math.cos(y), l = Math.hypot(f, s) || 1;
    I.wx = r2((sn * f - cs * s) / l); I.wz = r2((cs * f + sn * s) / l); I.run = !busy && on('ShiftLeft', 'ShiftRight') ? 1 : 0; I.j = this.j; I.turn = I.sail = I.anc = I.fire = I.mort = I.rep = 0;
    this.idle += dt; if (!this.locked && !u.open && !busy && !this.app.mouse.off) { const x = (this.app.mouse.x / innerWidth) * 2 - 1, e = clamp((Math.abs(x) - 0.55) / 0.4, 0, 1); if (e > 0) { O.y = wrap(O.y - Math.sign(x) * e * e * 2.6 * dt); this.idle = 0; } }
    if (w.st === FT.LEAVE || this.face) { const o = S.world.shore(w.x, w.z).o; if (w.st === FT.LEAVE) this.face = 1; else if (this.idle < 0.1 || f || s || w.st === FT.WALK) this.face = 0; if (o && this.idle > 0.1) { O.y = wrap(O.y + wrap(Math.atan2(o.x - w.x, o.z - w.z) - O.y) * Math.min(1, dt * 2.6)); O.p += (0.2 - O.p) * Math.min(1, dt * 2); } } // jumping off, the view turns to the land by itself
    if (this.idle > 1.4 && (f || s) && !wall && this.build < 0) { const d = wrap(w.rot - O.y); if (Math.abs(d) < 2.3) O.y = wrap(O.y + d * Math.min(1, dt * 0.9)); } // the view drifts round behind him
    if (this.build >= 0 && !u.panel) { const p = this.spot(); V.ghost(p && { k: this.build, o: p.o, q: p.q, ok: !p.why && this.can(this.build) }); this.bad = p?.why || ''; } return true;
  }
  sound() { // feet, axes, picks
    const S = this.app.S, A = this.app.audio; for (const w of S.walk.values()) {
      if (!w.vis || w.step === undefined) continue; const m = this.steps.get(w.id) || {}, at = { x: w.x, z: w.z };
      if (w.step >= 0 && w.step !== m.s && m.s !== undefined) { const o = S.world.shore(w.x, w.z).o, h = o ? S.land.ground(o, w.x, w.z) : 0, deck = w.st === FT.LEAVE || w.st === FT.BOARD || w.y > h + 0.5, wet = !deck && w.y < 0; A.play(wet ? 'splash' : deck ? 'step_wood' : h < 2.2 ? 'step_sand' : 'step_grass', { ...at, v: wet ? 0.12 : w.mode === 9 ? 0.5 : 0.34, gap: 0.12, rate: wet ? 1.6 : 1 }); } m.s = w.step;
      if (w.st === FT.WORK && w.act < 2) { const n = Math.floor(w.t / 1.1 - 0.55); if (n >= 0 && n !== m.c) { m.c = n; A.play(w.act ? 'pick' : 'axe', { ...at, v: 0.7 }); this.app.V.fx.knock(w, w.act); } }
      else if (w.st === FT.WORK && w.act === 3) { const n = Math.floor(w.t / 0.6); if (n !== m.c) { m.c = n; A.play('hammer', { ...at, v: 0.5 }); } } else m.c = undefined; this.steps.set(w.id, m);
    } if (this.steps.size > 60) this.steps.clear();
  }

  // ---------------------------------------------------------------- what is written on the screen
  prompt(me) { // what E does right now
    const p = me.prompt, a = me.act, S = this.app.S, K = (k, t) => `<kbd>${key(k)}</kbd><span>${t}</span>`, B = (k, t) => `<kbd class="b">${k}</kbd><span>${t}</span>`; if (a) return `<i style="transform:scaleX(${a.p})"></i><span>${{ chop: 'Cutting the tree', mine: 'Breaking the rock', pick: 'Picking fruit', look: 'Searching the place', digup: 'Digging' }[a.k] || ''}</span>`; if (this.app.ui.panel) return '';
    if (this.build >= 0) return this.bad ? `<span class="dim">${SITE[this.bad]}</span>` : (this.can(this.build) ? K('KeyE', 'Build it here') : '<span class="dim">Not enough wood or stone</span>') + B(key('KeyR'), 'Turn') + B(key('KeyB'), 'Put away'); if (S.mine.st === FT.CLIMB) return K('KeyW', 'Climb') + B('Space', 'Let go');
    if (p) return K('KeyE', { chop: 'Cut the tree', mine: 'Break the rock', pick: 'Pick fruit', aboard: 'Climb aboard', look: `Search ${LMN[p.lm]}`, digup: 'Dig for the treasure' }[p.k] || ''); const I = me.isle; return I?.claim >= 0 ? K('KeyG', I.claim ? `Raise your flag here for ${I.claim} gold` : 'Raise your flag. The island becomes yours') : '';
  }
  sea(me) { // still aboard, land in reach
    const L = me.land, p = me.prompt; if (!L) return null; const old = p && !SMALL.includes(p.k); return { old, go: L.slow ? '<span class="dim">Slow down to go ashore</span>' : `<kbd class="${old ? 'b' : ''}">${key(old ? 'KeyT' : 'KeyE')}</kbd><span>Go ashore</span>`, t: p && !old && !p.slow ? `<kbd class="b">${key('KeyT')}</kbd><span>${{ gather: 'Send the boat', dig: 'Send men to dig', search: 'Send men to search', fish: 'Cast the nets' }[p.k]}</span>` : '' };
  }
  strip(me) { // whose island, what lies in its store, what can be built
    const u = this.app.ui, e = $('hud').querySelector('#isle'), I = this.app.S.mine && me.isle, pc = (k) => (k === 'stone' ? u.shot('b:9', 'ic2') : ico(k));
    const h = I ? `<b>${I.by ? `${esc(I.n)}’s ${RANKS[I.rank][1].toLowerCase()}` : 'Nobody’s island'}</b><small>rich in ${RICHN[I.rich]}</small>${I.st ? ['wood', 'stone', 'food', 'gold'].map((k) => `<span title="${k}">${pc(k)}${I.st[k]}</span>`).join('') + `<small>of ${I.room}</small><button data-a="ash|build"><kbd>${key('KeyB')}</kbd>Build</button><button data-a="ash|book"><kbd>${key('KeyT')}</kbd>Island</button>` : ''}` : '';
    if (this.sig.i !== h) { this.sig.i = h; e.innerHTML = h; e.hidden = !h; } const b = $('hud').querySelector('#works'), q = this.build < 0 ? '' : `${this.build}|${BUILD.map((_, i) => +this.can(i))}`; if (this.sig.b === q) return; this.sig.b = q; b.hidden = !q;
    if (q) b.innerHTML = BUILD.map((B, i) => { const c = buildCost(i); return `<button data-a="ash|pick|${i}" class="${i === this.build ? 'on' : ''} ${this.can(i) ? '' : 'no'}">${u.shot('b:' + i)}<b>${WORKN[B.id][0]}</b><small>${ico('wood')}${c.wood}${c.stone ? pc('stone') + c.stone : ''}</small><kbd>${i + 1}</kbd></button>`; }).join('');
  }
  do(a) { if (a[0] === 'build') this.key('KeyB', {}); else if (a[0] === 'book') this.key('KeyT', {}); else if (a[0] === 'pick') this.pick(+a[1]); else if (a[0] === 'quit' || a[0] === 'raze') { const k = a[0] + (a[1] || ''); if (this.sure !== k) { this.sure = k; clearTimeout(this.sureT); this.sureT = setTimeout(() => { this.sure = ''; }, 4000); return; } this.sure = ''; this.app.S.cmd(a[0], ...(a[1] ? [+a[1]] : [])); if (a[0] === 'quit') this.app.ui.close(); } } // no going back: asks twice
  near() { const S = this.app.S; return !!S.my && dist(S.my, S.mine || S.my) < 130; }
  panel(me) { // the island's book
    const u = this.app.ui, S = this.app.S, I = me.isle, L = I && S.land.S[I.id]; if (!I?.st || !L) return ''; const near = this.near(), pic = (k) => (k === 'stone' ? u.shot('b:9') : ico(k, 'big')), row = (k, n) => u.row(n, `${I.st[k]} in the store, ${me[k] || 0} aboard`, u.bt('To ship', `c|haul|${k}|50`, !near || !I.st[k]) + u.bt('To store', `c|haul|${k}|-50`, !near || !me[k] || I.st[k] >= I.room), pic(k));
    return `<header><div><h2>Your ${RANKS[I.rank][1].toLowerCase()}</h2><p>Rich in ${RICHN[I.rich]}. The store takes ${I.room} of each.</p></div></header>${near ? '' : '<p class="dim">Bring your ship closer to load her.</p>'}${row('wood', 'Wood')}${row('stone', 'Stone')}${row('food', 'Food')}${row('gold', 'Gold')}<h3>Buildings</h3>${L.b.length ? `<div class="built">${L.b.map((b, i) => { const B = BUILD[b.k], c = buildCost(b.k, b.l), T = WORKN[B.id], busy = b.at > S.time; return u.row(`${T[0]} ${u.pips(b.l, TOP_LVL)}`, busy ? 'Being built' : T[1], (b.l < TOP_LVL ? u.bt(`Improve ${ico('wood')}${c.wood}${u.shot('b:9', 'ic2')}${c.stone}`, `c|raise|${i}`, busy || !this.can(b.k, b.l), 'pri') : '<em>Finished</em>') + u.bt(this.sure === 'raze' + i ? 'Sure? Half comes back' : 'Take down', `ash|raze|${i}`, 0, this.sure === 'raze' + i ? 'bad' : ''), u.shot('b:' + b.k)); }).join('')}</div>` : `<p class="dim">Nothing yet. Press ${key('KeyB')} to build.</p>`}<h3>Leave it</h3>${u.row('Take down your flag', 'Anyone may claim the island after that', u.bt(this.sure === 'quit' ? 'Sure? You lose it all' : 'Give it up', 'ash|quit', 0, 'bad'))}`;
  }
  panelSig(me) { const S = this.app.S, I = me.isle; return I ? [this.sure, I.st, I.room, S.isV[I.id], me.stone, S.land.S[I.id]?.b.map((b) => b.at > S.time), this.near()] : 0; }
}
