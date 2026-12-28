// The first screen: your captain and your ship in the middle, the open seas around them.
import { NAME } from './config.js';
import { links, foot, fund, paid } from './about.js';
import { STARTERS, SKIN_LVL, N_FACE, shipStats, levelOf, rankOf } from './data.js';
import { flagSrc, FLAGS } from './flags.js';
import { NEWS } from './news.js';
import { SKINN, STARTN } from './text.js';
import { esc, face, ico } from './ui.js';
import { flagUrl } from './banner.js';

export function topBar(H) {
  return `<header class="hm-top"><div class="brand"><img src="assets/i/logo.webp" alt=""><h1>${NAME}</h1></div><div class="tools">${links()}<button data-a="guide">${ico('chart')}How to play</button><button data-a="scr|opts">${ico('hands')}Settings</button>${H.me?.account ? '' : '<button data-a="h|login">Log in</button>'}</div></header>`;
}
function card(H, m) { // who you are
  const u = H.me, acc = u?.account, f = u?.fame || 0, l = levelOf(f);
  return `<section class="cap"><button class="pic" data-a="h|faces" aria-label="Change your captain">${face(m.av, m.color, 'xl')}<span>Change</span></button><div>${acc ? `<b class="cn">${esc(u.name)}</b>` : `<input id="nm" maxlength="18" placeholder="Your name, Captain" aria-label="Your name" value="${esc(m.name)}">`}<p>${m.flag ? `<img class="fl" src="${flagSrc(m.flag)}" alt="${esc(FLAGS[m.flag] || '')}">` : ''}${rankOf(l)}, level ${l}</p>${acc ? `<p class="dim">${f} fame, ${u.sunk} sunk</p>` : '<p class="dim"><button class="ln" data-a="h|sign">Make an account</button> to keep it</p>'}</div><button class="mast" data-a="h|draw" title="Draw the flag on your mast"><img src="${flagUrl(m.draw, m.color)}" alt="Your flag"><span>Draw your flag</span></button></section>`;
}
function yard(H, m) { // the ship in the picture is this one
  const lvl = levelOf(H.me?.fame || 0), b = STARTERS[m.build] ? m.build : 0, q = shipStats(0, STARTERS[b].fit), hold = STARTERS[b].fit.filter((x) => x === 'hold').length, bar = (n, v) => `<span>${n}<u><i style="width:${Math.round(Math.min(1, v) * 100)}%"></i></u></span>`;
  return `<section class="yard"><div class="pick" role="group" aria-label="First ship">${STARTERS.map((s, i) => `<button data-a="h|ship|${i}" class="${i === b ? 'on' : ''}" aria-pressed="${i === b}">${STARTN[i][0]}</button>`).join('')}</div><p>${STARTN[b][1]}</p><div class="sb">${bar('Guns', (q.guns[0].length + q.guns[1].length + q.guns[2].length + q.guns[3].length) / 6)}${bar('Speed', q.speed / 25)}${bar('Turning', q.turn / 1.3)}${bar('Hold', 0.3 + hold * 0.35)}</div><div class="pt" role="group" aria-label="Paint">${SKINN.map((n, i) => { if (!n) return ''; const lock = lvl < SKIN_LVL[i]; return `<button data-a="h|paint|${i}" class="s${i} ${m.skin === i ? 'on' : ''}" ${lock ? 'disabled' : ''} title="${n}${lock ? `, from level ${SKIN_LVL[i]}` : ''}" aria-label="${n}"><i></i></button>`; }).join('')}<small>${SKINN[m.skin] || SKINN[0]}</small></div></section>`;
}
function right(H) {
  const F = fund(H), P = paid(), L = H.seas.filter((s) => s.open).sort((a, b) => b.players - a.players || b.active - a.active).slice(0, F ? 3 : 4), T = (H.tops || []).slice(0, F ? 3 : 5), n = 3 - !!F - !!P - !!(F && P && T.length); // everything fits on one screen
  return `<aside class="hm-r"><section><h3>Open now <button class="ln" data-a="h|go">All servers</button></h3>${L.length ? `<ul class="sv">${L.map((s) => `<li><button data-a="h|join|${s.id}" ${s.players >= s.max ? 'disabled' : ''}><img class="fl" src="${flagSrc(s.flag)}" alt="${esc(FLAGS[s.flag] || '')}"><b>${esc(s.name)}</b><em>${s.players}/${s.max}</em></button></li>`).join('')}</ul>` : `<p class="dim">${H.state === 'down' ? 'The server does not answer right now. You can still play alone, and let friends in with a code.' : H.state === 'new' ? 'Looking out to sea...' : 'Nobody has opened a server yet. Be the first.'}</p>`}</section>
    ${T.length ? `<section><h3>Best captains <button class="ln" data-a="h|tops">See all</button></h3><ul class="tp">${T.map((c, i) => `<li><span>${i + 1}</span>${face(c.av, c.c)}${c.fl ? `<img class="fl" src="${flagSrc(c.fl)}" alt="">` : ''}<b>${esc(c.n)}</b><em>${c.f}</em></li>`).join('')}</ul></section>` : ''}
    ${F}${P}${n ? `<section><h3>News</h3><ul class="nw">${NEWS.slice(0, n).map(([d, t, s]) => `<li><b>${esc(t)}</b><p>${esc(s)}</p><small>${esc(d)}</small></li>`).join('')}</ul></section>` : ''}</aside>`;
}
export function homeHtml(A, H) {
  const w = H.last(), n = H.online, at = n ? `<small>${n} at sea</small>` : '';
  const go = H.state === 'down' ? '<button class="pri play" data-a="scr|alone">Set sail</button><button data-a="scr|join">Join with a code</button><button data-a="h|again">Look for servers again</button>' : `${w ? `<button class="pri play" data-a="h|join|${w.id}">Continue<small>${esc(w.name)}</small></button><button data-a="h|quick">Quick play</button>` : `<button class="pri play" data-a="h|quick">Set sail${at}</button>`}<button data-a="scr|alone">Play alone</button><button data-a="h|go">Find a server${w ? at : ''}</button><button data-a="h|make">Create a server</button><button data-a="scr|join">Join with a code</button>`;
  return `<div class="hm">${topBar(H)}<div class="hm-l">${card(H, A.meI)}<div class="col">${go}</div><p class="err" role="alert">${esc(A.err || H.err)}</p><p class="say">Nobody owns the sea. ${NAME} is free, and open to everyone who wants to build it.</p>${foot(H.makers)}</div>${yard(H, A.meI)}${right(H)}</div>`;
}
export function facesHtml(m, colours, flags) {
  return `<div class="fcs"><h2>Your captain</h2><p class="sub">This is who your friends see on the list, and who stands at your wheel.</p><div class="fg">${Array.from({ length: N_FACE }, (_, i) => `<button data-a="h|face|${i}" class="${m.av === i ? 'on' : ''}" aria-label="Portrait ${i + 1}" aria-pressed="${m.av === i}"><img src="assets/a/${i}.webp" alt="" loading="lazy"></button>`).join('')}</div><div class="two2"><div class="f"><span>Your colour</span>${colours}</div><div class="f"><span>Your country, shown beside your name</span>${flags}</div></div><div class="col"><button data-a="h|draw">Draw the flag on your mast</button><button class="pri" data-a="h|out">Done</button></div></div>`;
}
