// The flag loft: a sheet of cloth, dyes, patterns, shapes and a brush. It opens over the first screen and over the game.
import { DYES, PATTERNS, SHAPES, blank, pack, unpack, paint, shape, fits, sizeOf } from './banner.js';

const W = 256, H = 150, K = 4, pic = (w, h, f) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }); f(c.getContext('2d')); return c.toDataURL(); }, lim = (n) => Math.max(0, Math.min(63, n));
const HELP = { brush: 'Draw on the cloth. Size sets how thick the brush is.', shape: 'Click the cloth to put the shape down.', move: 'Drag a shape to move it. Scroll to change its size.', cloth: 'Pick a dye for this part of the cloth.' };
let PP, SS;
export function openFlag(app, done) {
  if (document.getElementById('loft')) return; const box = document.createElement('div'); box.id = 'loft'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Draw your flag');
  PP ||= PATTERNS.map((_, i) => pic(64, 38, (g) => { g.scale(0.25, 0.253); paint(g, { p: i, c: [0, 1, 2], o: [] }); })); SS ||= SHAPES.map((_, i) => pic(72, 72, (g) => shape(g, i, '#1d1711', 36, 36, 62, 0)));
  let d = unpack(app.meI.draw) || blank(), tool = 'move', col = 1, slot = 0, size = 30, turn = 0, width = 14, form = 0, sel = -1, ghost = null, pen = null, grab = null, note = ''; const past = [], keep = () => { past.push(pack(d)); if (past.length > 60) past.shift(); };
  const bt = (k, i, n, x = '') => `<button data-${k}="${i}" title="${n}" aria-label="${n}">${x}</button>`;
  box.innerHTML = `<div><h2>Your flag</h2><p class="sub">It flies from your mast, and everyone at sea will know it.</p><div class="lf"><div><div class="pole"><canvas class="cv" width="${W * K}" height="${H * K}"></canvas></div>
    <div class="tl"><button data-t="brush">Brush</button><button data-t="move">Move shapes</button><button data-f="undo">Undo</button><button data-f="drop">Remove shape</button><button data-f="clear">Clear</button><button data-f="luck">Surprise me</button></div><p class="nt" role="status"></p></div>
    <div><h3>Cloth</h3><div class="bk">${PATTERNS.map(([n], i) => bt('p', i, n, `<img src="${PP[i]}" alt="">`)).join('')}</div><div class="cc">${[0, 1, 2].map((i) => bt('c', i, `Cloth colour ${i + 1}`)).join('')}</div>
    <h3>Dye</h3><div class="dy">${DYES.map((c, i) => `<button data-d="${i}" style="background-color:${c}" aria-label="Dye ${i + 1}"></button>`).join('')}</div>
    <h3>Shapes</h3><div class="sh">${SHAPES.map(([n], i) => bt('s', i, n, `<img src="${SS[i]}" alt="">`)).join('')}</div>
    <div class="sd"><label for="lfs">Size</label><input id="lfs" type="range" min="0" max="63"><label for="lft">Turn</label><input id="lft" type="range" min="0" max="63"></div></div></div>
    <div class="tl end"><button class="pri" data-f="save">Fly this flag</button><button data-f="none">Fly the plain one</button><button data-f="out">Cancel</button></div></div>`;
  document.getElementById('ui').append(box); const $ = (q) => box.querySelector(q), cv = $('canvas'), g = cv.getContext('2d'), rs = $('#lfs'), rt = $('#lft'), BS = [...box.querySelectorAll('button')];
  const show = () => {
    g.setTransform(K, 0, 0, K, 0, 0); paint(g, d); if (ghost && tool === 'shape' && !grab) { g.globalAlpha = 0.6; shape(g, form, DYES[col], (ghost[0] / 63) * W, (ghost[1] / 63) * H, sizeOf(size), (turn / 64) * Math.PI * 2); g.globalAlpha = 1; }
    const q = d.o[sel]; if (q) { const r = sizeOf(q.s) * 0.56, x = (q.x / 63) * W - r, y = (q.y / 63) * H - r; g.lineWidth = 1; g.setLineDash([4, 3]); for (const [c, o] of [['#000', 0], ['#ffe9b8', 3.5]]) { g.strokeStyle = c; g.lineDashOffset = o; g.strokeRect(x, y, r * 2, r * 2); } g.setLineDash([]); }
    g.globalAlpha = 0.05; g.fillStyle = '#000'; for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 0.8); g.globalAlpha = 1; // the weave
    for (const b of BS) { const s = b.dataset, cloth = tool === 'cloth'; b.classList.toggle('on', s.t ? s.t === tool : s.p ? +s.p === d.p : s.c ? cloth && +s.c === slot : s.d ? +s.d === (cloth ? d.c[slot] : col) : s.s ? tool === 'shape' && +s.s === form : false); if (s.c) b.style.background = DYES[d.c[s.c]]; if (s.f === 'undo') b.disabled = !past.length; if (s.f === 'drop') b.disabled = !q; }
    rs.value = tool === 'brush' ? width : q ? q.s : size; rt.value = q ? q.r : turn; rt.disabled = tool === 'brush'; $('.nt').textContent = note || HELP[tool];
  };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [lim(Math.round(((e.clientX - r.left) / r.width) * 63)), lim(Math.round(((e.clientY - r.top) / r.height) * 63))]; };
  const hit = ([x, y]) => { for (let i = d.o.length - 1; i >= 0; i--) { const q = d.o[i]; if (q.k === 's' && Math.hypot(((q.x - x) / 63) * W, ((q.y - y) / 63) * H) < Math.max(9, sizeOf(q.s) * 0.5)) return i; } return -1; };
  const add = (q) => { keep(); d.o.push(q); if (fits(d)) return true; d.o.pop(); past.pop(); note = 'There is no more room on this cloth. Undo something first.'; return false; };
  cv.onpointerdown = (e) => {
    if (e.button) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch { /* fine without */ } note = ''; const p = at(e);
    if (tool === 'brush') { sel = -1; if (add({ k: 'l', c: col, w: width, p: [...p] })) pen = d.o.at(-1); }
    else if (tool === 'shape') { if (add({ k: 's', f: form, c: col, x: p[0], y: p[1], s: size, r: turn })) { sel = d.o.length - 1; tool = 'move'; grab = [0, 0]; } }
    else { tool = 'move'; sel = hit(p); if (sel >= 0) { keep(); grab = [d.o[sel].x - p[0], d.o[sel].y - p[1]]; } } show();
  };
  cv.onpointermove = (e) => {
    const p = at(e); ghost = p;
    if (pen) { const n = pen.p.length, lx = pen.p[n - 2], ly = pen.p[n - 1]; if (Math.hypot((p[0] - lx) * 4, (p[1] - ly) * 2.4) < 5) return; if (n >= 120) { d.o.push({ k: 'l', c: pen.c, w: pen.w, p: [lx, ly] }); pen = d.o.at(-1); } pen.p.push(...p); if (!fits(d)) { pen.p.length -= 2; if (!fits(d)) d.o.pop(); pen = null; note = 'There is no more room on this cloth.'; } }
    else if (grab && d.o[sel]) { d.o[sel].x = lim(p[0] + grab[0]); d.o[sel].y = lim(p[1] + grab[1]); } else if (tool !== 'shape') return; show();
  };
  cv.onpointerup = cv.onpointercancel = () => { pen = grab = null; }; cv.onpointerleave = () => { if (!grab && !pen) { ghost = null; show(); } };
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const v = e.deltaY > 0 ? -2 : 2, q = d.o[sel]; if (tool === 'brush') width = lim(width + v); else if (q) q.s = lim(q.s + v); else size = lim(size + v); show(); }, { passive: false });
  rs.oninput = () => { const v = +rs.value; if (tool === 'brush') width = v; else { if (d.o[sel]) d.o[sel].s = v; size = v; } show(); }; rt.oninput = () => { if (d.o[sel]) d.o[sel].r = +rt.value; turn = +rt.value; show(); }; for (const r of [rs, rt]) r.onpointerdown = () => { if (d.o[sel]) keep(); };
  const undo = () => { const s = past.pop(); if (s) d = unpack(s); sel = -1; note = ''; }, drop = () => { if (d.o[sel]) { keep(); d.o.splice(sel, 1); sel = -1; } };
  const key = (e) => { // the ship does not hear keys meant for the loft
    e.stopImmediatePropagation(); if (e.key === 'Escape') close(); else if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undo(); show(); } else if (e.key === 'Delete' || e.key === 'Backspace') { drop(); show(); }
  };
  const close = () => { removeEventListener('keydown', key, true); box.remove(); }; addEventListener('keydown', key, true);
  const luck = () => {
    keep(); sel = -1; const R = (n) => (Math.random() * n) | 0, a = R(16), b = (a + 3 + R(9)) % 16, c = (b + 3 + R(9)) % 16, L = (i) => { const n = parseInt(DYES[i].slice(1), 16); return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11; }, p = R(PATTERNS.length), f = R(SHAPES.length), under = (L(a) + L(b)) / 2, ink = under > 110 ? 0 : [1, 5][R(2)];
    d = { p, c: [a, b, c], o: [{ k: 's', f, c: ink, x: 32, y: 32, s: 32 + R(10), r: 0 }] }; if (R(2)) for (const x of [8, 56]) d.o.push({ k: 's', f: 7, c: ink, x, y: 32, s: 5 + R(4), r: 0 });
  };
  box.addEventListener('click', (e) => {
    e.stopPropagation(); const s = e.target.closest('button')?.dataset; if (!s) return; note = '';
    if (s.t) { tool = s.t; if (tool !== 'move') sel = -1; } else if (s.p) { keep(); d.p = +s.p; } else if (s.c) { slot = +s.c; tool = 'cloth'; sel = -1; } else if (s.s) { form = +s.s; tool = 'shape'; sel = -1; }
    else if (s.d) { if (tool === 'cloth') { keep(); d.c[slot] = +s.d; } else { col = +s.d; if (d.o[sel]) { keep(); d.o[sel].c = col; } } }
    else if (s.f === 'undo') undo(); else if (s.f === 'drop') drop(); else if (s.f === 'clear') { keep(); d.o = []; sel = -1; } else if (s.f === 'luck') luck();
    else { close(); if (s.f === 'save') done(pack(d)); else if (s.f === 'none') done(''); return; } show();
  });
  for (const t of ['pointerdown', 'pointermove', 'mousedown', 'wheel']) box.addEventListener(t, (e) => e.stopPropagation()); show(); $('.tl button').focus();
}
