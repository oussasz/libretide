// Who pays to be seen. This is the only advertising in the game: no ad network, no tracker, no window over the sea.
// A sponsor stands on the first screen and on a banner at the ports, and leaves by itself after its last day.
//   { n: 'Name', url: 'https://...', say: 'Up to eight words.', img: 'assets/sponsors/name.webp', until: '2027-03-31' }
// Put the picture in assets/sponsors (webp, about 400 by 200, see-through background). "img" may be left out.
export const SPONSORS = [];
export const sponsors = (t = Date.now()) => SPONSORS.filter((s) => s?.n && (!s.until || Date.parse(`${s.until}T23:59:59Z`) >= t));
