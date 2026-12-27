// The name of the game and where its server lives. Change them here and nowhere else.
export const NAME = 'Libretide';
export const REPO = ''; // the public address of the source. Empty: no link is shown.
export const TWITTER = ''; // the team's page on X. Empty: no link is shown.
export const VERSION = '1.0';
export const SUPPORT = ''; // where people can send the team a coffee. Empty: no button is shown.
// Pages on these addresses talk to that server. Any other address (your own machine, your own host) talks to itself.
const HOME = 'https://play.libretide.online';
const SERVERS = { 'libretide.online': HOME, 'www.libretide.online': HOME, 'black-tide-eight.vercel.app': HOME };
const HERE = globalThis.location; export const SERVER = SERVERS[HERE?.hostname] ?? HERE?.origin;
