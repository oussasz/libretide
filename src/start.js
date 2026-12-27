// The first thing that runs. Libretide needs a keyboard, a mouse and a real graphics card, so a phone or a tablet
// gets a short page that says so, and downloads nothing else.
import { NAME } from './config.js';

export const handheld = ({ ua = '', touch = 0, fine = true }) => /Android|iPhone|iPad|iPod|Mobile|Silk|Opera Mini/i.test(ua) || (/Macintosh/.test(ua) && touch > 1) || (!fine && touch > 0); // an iPad says it is a Mac

function ashore() {
  document.title = `${NAME} · for computers`;
  const link = location.href, guest = new URLSearchParams(location.search).has('s') || new URLSearchParams(location.search).has('w'), p = document.createElement('main'); p.id = 'ashore';
  p.innerHTML = `<img src="assets/i/logo.webp" alt="" width="150" height="150"><h1>${NAME}</h1><h2>Made for computers</h2><p>You steer with a keyboard and aim with a mouse, so for now this sea can only be sailed on a computer.</p><p>${guest ? 'Your friend\'s invitation still works. Open this same link on your computer.' : 'Open this page on your computer. It is free and there is nothing to install.'}</p><button class="pri">Send the link to my computer</button><small role="status"></small>`;
  const b = p.querySelector('button'), say = p.querySelector('small'); if (!navigator.share) b.textContent = 'Copy the link';
  b.onclick = async () => { try { if (navigator.share) await navigator.share({ title: NAME, url: link }); else { await navigator.clipboard.writeText(link); say.textContent = 'Copied. Send it to yourself.'; } } catch (e) { if (e.name !== 'AbortError') say.textContent = link; } };
  document.getElementById('load').remove(); document.body.append(p);
}
if (typeof document !== 'undefined') {
  if (handheld({ ua: navigator.userAgent, touch: navigator.maxTouchPoints, fine: matchMedia('(any-pointer: fine)').matches })) ashore();
  else import('./main.js');
}
