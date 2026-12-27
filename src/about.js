// "Make it yours": the game is open, so whoever plays it can add to it. Also what is kept about people, and who made what.
import { NAME, REPO, SUPPORT, TWITTER, VERSION } from './config.js';
import { ico } from './ui.js';

const out = (url, cls, body, label = '') => (url ? `<a class="${cls}" href="${url}" target="_blank" rel="noopener"${label ? ` aria-label="${label}" title="${label}"` : ''}>${body}</a>` : '');
const GITHUB = '<svg viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>';
const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.66l-5.21-6.82-5.97 6.82H1.68l7.73-8.84L1.25 2.25h6.83l4.71 6.23zm-1.16 17.52h1.83L7.08 4.13H5.12z"/></svg>';

export const links = () => out(REPO, 'btn icn', GITHUB, 'Source code on GitHub') + out(TWITTER, 'btn icn', X, 'Follow us on X') + out(SUPPORT, 'btn sup', `${ico('purse')}Support our team`);
export const foot = () => `<p class="ft"><button class="ln" data-a="scr|about">Make it yours</button><button class="ln" data-a="scr|about">Privacy and credits</button><span>Version ${VERSION}</span></p>`;

export function aboutHtml(shot) {
  const it = (pic, t, s) => `<li>${pic}<div><b>${t}</b><p>${s}</p></div></li>`;
  return `<div class="abt"><h2>Make it yours</h2><p class="sub">Nobody owns this sea. If you can imagine it, you can put it in ${NAME}: the code is free for everyone to read, change and share.</p>
  <ul class="mk">${it(shot('s:9:0'), 'A ship', 'One of ours is made of bones. Yours can be stranger.')}${it(shot('m:dragon'), 'A weapon', 'Decide what it does, how much it weighs and what it costs.')}${it(ico('anchor', 'big'), 'A place or a beast', 'An island with a secret, or something that lives below.')}${it(ico('chart', 'big'), 'A rule', 'A new race, a new war, a new reason to leave the harbour.')}</ul>
  <h3>How it works</h3><ol><li>Take a copy of the game and run it on your computer. It starts with one command.</li><li>Change it. You can ask an AI helper to do it with you: the rules it must follow are in a file made for it.</li><li>Send your change. We play it, and when it is good it sails for everyone, with your name on it.</li></ol>
  <p>${REPO ? `<a class="btn" href="${REPO}" target="_blank" rel="noopener">${GITHUB} Start on GitHub</a>` : 'The code opens to everybody very soon. This page will carry the link.'}</p>
  <h3>What we keep about you</h3><p>Your captain: name, looks, flag, fame, servers, and your password in a form nobody can read. We never ask for an email. There are no ads and no trackers, and the game does not store your address. A sea you play on this computer stays in this browser. When a friend joins it, the free PeerJS service introduces your two computers to each other.</p>
  <h3>Thanks</h3><p>Pictures, music and voices were made for this game with ElevenLabs. The people on deck stand on MakeHuman bodies and move like real people recorded by the Carnegie Mellon motion capture lab. Three.js draws, PeerJS connects, and flag-icons gave us the flags.</p>
  <div class="col"><button class="pri" data-a="home">Back</button></div></div>`;
}
