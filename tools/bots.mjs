// Fills servers with captains who sail and shoot, to see how much a machine can carry.
// node tools/bots.mjs http://localhost:5180 20 30        (address, captains per server, seconds; start the server with LIMITS=0)
import { WebSocket } from '../server/node_modules/ws/wrapper.mjs';
import { PROTO } from '../src/wire.js';
const [base = 'http://localhost:5180', per = 20, secs = 30] = process.argv.slice(2), sleep = (t) => new Promise((r) => setTimeout(r, t));
const get = async (m, p, b) => (await fetch(base + '/api' + p, { method: m, headers: { 'content-type': 'application/json' }, body: b && JSON.stringify(b) })).json();
const { seas } = await get('GET', '/seas'); let bytes = 0, snaps = 0, late = 0, inn = 0; const why = {}, all = [];
for (const s of seas.filter((w) => w.open)) for (let i = 0; i < Math.min(per, s.max); i++) {
  const { token } = await get('POST', '/guest', { name: 'Bot ' + (all.length + 1), color: i, av: all.length % 32, skin: i % 5, build: i % 4, flag: ['dz', 'fr', 'br', 'jp', 'tr'][i % 5] }), w = new WebSocket(base.replace(/^http/, 'ws') + '/ws'); all.push(w); let last = 0;
  w.on('open', () => w.send(JSON.stringify({ k: 'hello', v: PROTO, room: s.id, token }))); w.on('error', () => {});
  w.on('message', (d, bin) => { bytes += d.length; if (bin) { const t = performance.now(); snaps++; if (last && t - last > 200) late++; last = t; return; } const m = JSON.parse(d); if (m.k === 'welcome') { inn++; let a = Math.random() * 6; w.t = setInterval(() => { a += Math.random() - 0.5; w.send(JSON.stringify({ k: 'in', i: { turn: Math.sin(a), sail: 3, ax: Math.sin(a) * 80, az: Math.cos(a) * 80, fire: Math.random() < 0.5 ? 1 : 0, mort: 0, rep: 0, run: 0 } })); }, 60); } if (m.k === 'bye') why[m.why] = (why[m.why] || 0) + 1; });
}
await sleep(2000); bytes = snaps = late = 0; await sleep(secs * 1000);
console.log(JSON.stringify({ captains: inn, turnedAway: why, kbPerCaptain: +(bytes / inn / secs / 1024).toFixed(1), snapsPerSecond: +(snaps / inn / secs).toFixed(1), lateSnaps: late, megabitTotal: +((bytes * 8) / secs / 1e6).toFixed(1) }));
for (const w of all) { clearInterval(w.t); w.close(); } await sleep(200); process.exit(0);
