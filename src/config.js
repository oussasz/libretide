// The name of the game and where its server lives. Change them here and nowhere else.
export const NAME = 'Libretide';
export const REPO = 'https://github.com/oussasz/libretide'; // the public address of the source. Empty: no link is shown.
export const TWITTER = 'https://x.com/Oussasz'; // the team's page on X. Empty: no link is shown.
export const VERSION = '1.0';
export const SUPPORT = { kofi: 'https://ko-fi.com/oussasz', paypal: '', liberapay: '', githubsponsors: '', opencollective: '' }; // where people can send the team a coffee. An empty one is not shown.
export const CONTACT = ''; // where a sponsor writes to us: an address (https://...) or mailto:. Empty: the Ko-fi page or X is used.
export const SITE = 'https://libretide.online/'; // what people share
export const PROFILE = 'https://github.com/'; // + a contributor's name
// Links that open somebody's own app with a text ready to send. u: address, t: text.
const e = encodeURIComponent; export const SHARE = [
  ['whatsapp', 'WhatsApp', (u, t) => `https://wa.me/?text=${e(`${t} ${u}`)}`],
  ['x', 'X', (u, t) => `https://x.com/intent/post?text=${e(t)}&url=${e(u)}`],
  ['telegram', 'Telegram', (u, t) => `https://t.me/share/url?url=${e(u)}&text=${e(t)}`],
  ['facebook', 'Facebook', (u) => `https://www.facebook.com/sharer/sharer.php?u=${e(u)}`],
  ['reddit', 'Reddit', (u, t) => `https://www.reddit.com/submit?url=${e(u)}&title=${e(t)}`],
];
// Pages on these addresses talk to that server. Any other address (your own machine, your own host) talks to itself.
const HOME = 'https://play.libretide.online';
const SERVERS = { 'libretide.online': HOME, 'www.libretide.online': HOME, 'black-tide-eight.vercel.app': HOME };
const HERE = globalThis.location; export const SERVER = SERVERS[HERE?.hostname] ?? HERE?.origin;
