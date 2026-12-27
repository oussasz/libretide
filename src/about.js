// "Make it yours": the game is open, so whoever plays it can add to it. "Support": how to help it sail. Also what is kept about people, and who made what.
import { CONTACT, NAME, PROFILE, REPO, SERVER, SHARE, SITE, SUPPORT, TWITTER, VERSION } from './config.js';
import { logo } from './logos.js';
import { sponsors } from './sponsors.js';
import { esc, ico } from './ui.js';

const out = (url, cls, body, label = '') => (url ? `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener"${label ? ` aria-label="${label}" title="${label}"` : ''}>${body}</a>` : '');
const PAY = [['kofi', 'Buy us a coffee', 'On Ko-fi, once or every month'], ['paypal', 'PayPal', 'Straight to the team'], ['liberapay', 'Liberapay', 'A little every week'], ['githubsponsors', 'GitHub Sponsors', 'Give a little every month'], ['opencollective', 'Open Collective', 'See where every coin goes']];

export const links = () => out(REPO, 'btn icn', logo('github'), 'Source code on GitHub') + out(TWITTER, 'btn icn', logo('x'), 'Follow us on X') + `<button class="sup" data-a="scr|help">${ico('purse')}Support us</button>`;
export const share = (url, text, copy = true) => `<div class="shr">${SHARE.map(([k, n, f]) => out(f(url, text), 'btn icn', logo(k), `Share on ${n}`)).join('')}${copy ? `<button class="btn" data-a="copy|${esc(url)}">${logo('link')} Copy link</button>` : ''}</div>`;
const mug = (m) => (m.pic ? `<img class="mug" src="${esc(`${SERVER}/api/face/${encodeURIComponent(m.n)}`)}" alt="" loading="lazy">` : `<i class="mug">${esc(m.n[0].toUpperCase())}</i>`);
export const foot = (L) => `${L.length ? `<button class="mkr" data-a="scr|about"><span>${L.slice(0, 7).map(mug).join('')}${'<i class="mug you">+</i>'.repeat(Math.max(1, 4 - L.length))}</span><em>${L.length > 1 ? `Built by ${L.length} people.` : 'This crew has room for you.'} <b>Add your name</b></em></button>` : ''}<p class="ft"><button class="ln" data-a="scr|about">Make it yours</button><button class="ln" data-a="scr|keep">Privacy and credits</button><span>Version ${VERSION}</span></p>`;
const wall = (L) => `<ul class="wall">${L.map((m) => `<li>${out(PROFILE + encodeURIComponent(m.n), '', `${mug(m)}<b>${esc(m.n)}</b><small>${m.c ? `${m.c} change${m.c > 1 ? 's' : ''}` : 'on the crew'}</small>`)}</li>`).join('')}<li><div><i class="mug you">+</i><b>You</b><small>your first change</small></div></li></ul>`;
const back = '<div class="col"><button class="pri" data-a="home">Back</button></div></div>';
const pic = (f, t) => `<figure><img src="assets/shots/${f}.webp" alt="" width="640" height="360" loading="lazy"><figcaption>${t}</figcaption></figure>`;

export function aboutHtml(L) {
  const it = (p, t, s) => `<li>${p}<div><b>${t}</b><p>${s}</p></div></li>`;
  return `<div class="abt"><h2>Make it yours</h2><p class="sub">There is no limit here. ${NAME} belongs to nobody, so you can turn it into whatever you imagine: the code is free for everyone to read, change and share.</p>
  <div class="pics">${pic('dragon', 'A ship that breathes fire')}${pic('storm', 'Something under the waves')}${pic('deck', 'Real people on deck')}${pic('port', 'A harbour of your own')}${pic('reef', 'Life below the keel')}${pic('battle', 'And what comes next is up to you')}</div>
  <h3>Dream bigger than ships</h3><p>None of these exist yet. Any of them could be yours, and so could an idea nobody has had.</p>
  <ul class="mk">${it(ico('guns', 'big'), 'A new way to play', 'Two fleets and one winner, a league of races, a hunt in the fog, a game with no fighting at all.')}${it(ico('crew', 'big'), 'Life off the ship', 'Step ashore, walk the island, cross swords, open a tavern.')}${it(ico('chart', 'big'), 'A new map', 'A frozen sea, a river through the jungle, a city on the water, a whole other world.')}${it(ico('eye', 'big'), 'What nobody thought of', 'There is no list to choose from. If it would be fun, it can be here.')}</ul>
  <h3>The people who build it</h3><p>This list comes from GitHub by itself. The day your first change goes in, your picture is here, and ships that carry your name sail the seas.</p>${wall(L)}
  <h3>How it works</h3><ol><li>Take a copy of the game and run it on your computer. It starts with one command.</li><li>Change it. You can ask an AI helper to do it with you: a file made for it explains the game.</li><li>Send your change. We play it, and when it is good it sails for everyone, with your name on it. Or keep it, and run your own version for your friends.</li></ol>
  <p>${REPO ? out(REPO, 'btn', `${logo('github')} Start on GitHub`) : 'The code opens to everybody very soon. This page will carry the link.'}</p>${back}`;
}
const coins = (cls = 'btn') => PAY.filter(([k]) => SUPPORT[k]).map(([k, n, s], i) => out(SUPPORT[k], i ? 'btn' : cls, `${logo(k)} ${n}`, s)).join('');
const bar = (p) => (p === null || p === undefined ? '' : `<div class="fund"><u><i style="width:${Math.round(p * 100)}%"></i></u><small>${p >= 1 ? 'This month is paid. Thank you!' : !p ? 'Be the first to help this month.' : `${Math.round(p * 100)}% of this month\'s server`}</small></div>`);
const thanks = (L) => (L.length ? `<p class="thx">Thank you, ${L.slice(0, 40).map((n) => `<b>${esc(n)}</b>`).join(', ')}.</p>` : '');
export const coin = () => coins('btn gold'); // the buttons alone, for the menu at sea. Nothing when there is nowhere to send a coin.
export const fund = (H) => (coins() ? `<section class="fnd"><h3>Keep her afloat</h3>${bar(H.part)}<div class="shr">${coin()}</div>${thanks(H.friends.slice(0, 5))}</section>` : '');
export const paid = () => { const L = sponsors(); return L.length ? `<section class="spn"><h3>Sailing with us <small>sponsor</small></h3>${L.slice(0, 3).map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener sponsored">${s.img ? `<img src="${esc(s.img)}" alt="">` : ''}<span><b>${esc(s.n)}</b>${esc(s.say || '')}</span></a>`).join('')}</section>` : ''; };
export function helpHtml(H) {
  const row = (i, t, s, a = '') => `<li>${i}<div><b>${t}</b><p>${s}</p>${a}</div></li>`, desk = CONTACT || SUPPORT.kofi || TWITTER;
  return `<div class="abt"><h2>Support our team</h2><p class="sub">${NAME} is free, and nothing you can pay for makes a ship stronger. It sails because people help.</p>
  <ul class="hlp">${coins() ? row(ico('purse', 'big'), 'Send a coin', 'It pays for the game server first, then for a bigger one, so more captains fit at sea. If you leave your name, it goes on the list here and on a ship out there.', `${bar(H.part)}<div class="shr">${coin()}</div>${thanks(H.friends)}`) : ''}
  ${row(ico('crew', 'big'), 'Bring a friend', 'It costs nothing and helps the most. An empty sea is a sad sea.', share(SITE, `${NAME}, a free pirate sea in the browser. Bring a ship.`))}
  ${row(ico('hands', 'big'), 'Build with us', 'A new mode, a new map, a drawing, a story, or a word about what felt wrong. Your name goes on the wall.', `<div class="shr">${out(REPO, 'btn', `${logo('github')} Star it on GitHub`)}<button class="btn" data-a="scr|about">See how</button>${out(TWITTER, 'btn', `${logo('x')} Follow us`)}</div>`)}
  ${desk ? row(ico('chart', 'big'), 'Put your name on the harbours', 'Do you make something players would like? Your banner hangs at every port and your name stands on the first screen. No pop-ups, nobody is followed, and we choose with care.', `<div class="shr">${out(desk, 'btn', 'Become a sponsor')}</div>`) : ''}</ul>${back}`;
}
export const keepHtml = () => `<div class="abt"><h2>Privacy and credits</h2>
  <h3>What we keep about you</h3><p>Your captain: name, looks, flag, fame, servers, and your password in a form nobody can read. We never ask for an email. There are no ad networks and no trackers. If you send us a coin and leave your name public, we keep that name, the sum and the day, to say thank you. The game does not store your address. When you play alone, everything stays in this browser. If you open that sea to a friend, the free PeerJS service introduces your two computers to each other. Share buttons open the other site only when you press them.</p>
  <h3>Thanks</h3><p>Pictures, music and voices were made for this game with ElevenLabs. The people on deck stand on MakeHuman bodies and move like real people recorded by the Carnegie Mellon motion capture lab. Three.js draws, PeerJS connects, flag-icons gave us the flags and Simple Icons the marks on the share buttons.</p>${back}`;
