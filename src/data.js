import { clamp, lerp, smooth, wrap, EDGE } from './core.js';

// Factions
export const FAC = { CREW: 0, MERCHANT: 1, NAVY: 2, PIRATE: 3, GHOST: 4 };
export const FAC_COLOR = ['#e8b04a', '#5fae8b', '#5b8fd6', '#c9473d', '#9fe8d6'];

// rows = gun rows along the hull. Slots: rows*3 (left, middle, right), then bow, then stern.
// g = how big she is drawn (0-3), p = how much she is worth in a fight
export const CLASSES = [
  { id: 'sloop', len: 15, beam: 5.2, hp: 140, speed: 13, turn: 1.12, rows: 3, crew: 8, cap: 60, load: 20, price: 0, g: 0, p: 0 },
  { id: 'brig', len: 21, beam: 6.8, hp: 260, speed: 12.4, turn: 0.94, rows: 4, crew: 14, cap: 100, load: 30, price: 650, g: 1, p: 1 },
  { id: 'frigate', len: 29, beam: 8.6, hp: 430, speed: 12, turn: 0.76, rows: 5, crew: 24, cap: 150, load: 42, price: 1900, g: 2, p: 2 },
  { id: 'galleon', len: 37, beam: 11.2, hp: 700, speed: 10.4, turn: 0.6, rows: 6, crew: 38, cap: 240, load: 60, price: 4800, g: 3, p: 3 },
  { id: 'tower', len: 9, beam: 9, hp: 260, speed: 0, turn: 0, rows: 0, crew: 6, cap: 0, load: 1, price: 0, g: 0, p: 0 },
  { id: 'corsair', len: 25, beam: 6.9, hp: 270, speed: 15, turn: 1.0, rows: 4, crew: 16, cap: 80, load: 30, price: 1200, g: 1, p: 1.5 },
  { id: 'manowar', len: 45, beam: 12.8, hp: 1050, speed: 10.2, turn: 0.52, rows: 8, crew: 56, cap: 280, load: 82, price: 9500, g: 3, p: 4.2 },
  // the strange ones. lvl = the captain's level a yard asks for
  { id: 'turtle', len: 30, beam: 9.6, hp: 640, speed: 9.8, turn: 0.72, rows: 5, crew: 26, cap: 140, load: 58, price: 5200, g: 2, p: 3.2, lvl: 8 },
  { id: 'steamer', len: 34, beam: 8.4, hp: 520, speed: 11.8, turn: 0.66, rows: 5, crew: 26, cap: 160, load: 54, price: 7200, g: 2, p: 3.4, lvl: 12, steam: 1 },
  { id: 'leviathan', len: 52, beam: 13.6, hp: 1350, speed: 9.8, turn: 0.48, rows: 8, crew: 60, cap: 300, load: 94, price: 16000, g: 3, p: 5, lvl: 18, bone: 1 },
];
export const YARD = [1, 5, 2, 3, 6, 7, 8, 9]; // what a shipyard sells, small to large
export const TOWER = 4;

// where: s = sides, m = middle, e = bow or stern, b = bow only
export const MODULES = {
  cannon: { w: 2, where: 's', gold: 60, wood: 4 },
  heavy: { w: 4, where: 's', gold: 170, wood: 8 },
  armor: { w: 3, where: 's', gold: 90, wood: 16 },
  mast: { w: 2, where: 'm', gold: 80, wood: 14 },
  hold: { w: 2, where: 'm', gold: 50, wood: 12 },
  quarters: { w: 1, where: 'm', gold: 70, wood: 10 },
  mortar: { w: 5, where: 'm', gold: 320, wood: 10 },
  workshop: { w: 2, where: 'm', gold: 160, wood: 12 },
  chaser: { w: 1, where: 'e', gold: 80, wood: 4 },
  ram: { w: 3, where: 'b', gold: 110, wood: 14 },
  dragon: { w: 3, where: 'b', gold: 650, wood: 14, lvl: 6 },
  rockets: { w: 4, where: 'm', gold: 540, wood: 12, lvl: 9 },
  engine: { w: 6, where: 'm', gold: 900, wood: 20, lvl: 11 },
};
export const slotCount = (cls) => CLASSES[cls].rows * 3 + 2;
export function slotKind(cls, i) { const n = CLASSES[cls].rows * 3; return i === n ? 'b' : i === n + 1 ? 'e' : i % 3 === 1 ? 'm' : 's'; }
export function fits(cls, i, mod) {
  const k = slotKind(cls, i), w = MODULES[mod]?.where;
  return !!w && (w === k || (w === 'e' && k === 'b'));
}
// Slot position in ship space (x+ = port side, z+ = bow)
export function slotPos(cls, i) {
  const c = CLASSES[cls], n = c.rows * 3;
  if (i === n) return { x: 0, z: c.len * 0.42, side: 0 };
  if (i === n + 1) return { x: 0, z: -c.len * 0.42, side: 0 };
  const row = (i / 3) | 0, col = 1 - (i % 3), z = lerp(0.27, -0.3, c.rows > 1 ? row / (c.rows - 1) : 0.5) * c.len;
  return { x: col * hullBeam(c, z / c.len) * 0.8, z, side: col };
}
// Half-beam of the deck at t (-0.5 stern .. 0.5 bow)
export const hullBeam = (c, t) => c.beam * 0.5 * (t > 0.08 ? Math.pow(Math.max(0, 1 - Math.pow((t - 0.08) / 0.42, 2.1)), 0.72) : 1 - 0.3 * Math.pow(smooth(0, 1, (0.08 - t) / 0.58), 1.4));

export function defaultFit(cls, rnd = Math.random, style = 0) {
  const c = CLASSES[cls], f = new Array(slotCount(cls)).fill(0);
  for (let r = 0; r < c.rows; r++) {
    const m = style === 2 && r % 2 ? 'armor' : style === 1 && r % 2 ? 0 : c.g >= 2 && (r === ((c.rows / 2) | 0) || (cls === 6 && r % 3 === 1)) ? 'heavy' : 'cannon';
    f[r * 3] = m; f[r * 3 + 2] = m;
  }
  const mid = cls === 7 || cls === 8 ? ['mast', 'mast', 'quarters', 'hold', 'workshop'] : ['mast', cls ? 'mast' : 'hold', c.g > 1 ? 'mast' : 'quarters', 'hold', 'quarters', 'hold', 'workshop', 'hold'];
  for (let r = 0; r < c.rows; r++) f[r * 3 + 1] = mid[r] || 0;
  if (style === 2 && c.g > 1) f[c.rows * 3 - 2] = 'mortar';
  if (rnd() < 0.5) f[c.rows * 3] = 'chaser'; if (cls === 7) f[c.rows * 3] = 'dragon'; if (cls === 9) f[c.rows * 3] = 'ram';
  return f;
}
// The four ways to fit out a first ship. All of them are the same sloop, with the same worth spent differently.
export const STARTERS = [
  { id: 'rover', fit: ['cannon', 'mast', 'cannon', 0, 0, 0, 'cannon', 'hold', 'cannon', 0, 0] },
  { id: 'fighter', fit: ['cannon', 'mast', 'cannon', 'cannon', 0, 'cannon', 'cannon', 0, 'cannon', 0, 0], inv: { gold: 20, shot: 80 } },
  { id: 'runner', fit: ['cannon', 'mast', 'cannon', 0, 'mast', 0, 0, 0, 0, 0, 'chaser'], inv: { gold: 70 } },
  { id: 'trader', fit: ['cannon', 'mast', 'cannon', 0, 'hold', 0, 0, 'hold', 0, 0, 0], inv: { gold: 90, goods: 10, food: 45, water: 45 } },
];
export const starterFit = (i = 0) => (STARTERS[i] || STARTERS[0]).fit.slice();
export const SKIN_LVL = [1, 1, 1, 1, 1, 5, 9, 99, 12, 15, 19, 24]; // 7 belongs to the treasure ship and to nobody else
// Portraits, and how that captain looks at the wheel: skin, coat, hat (0 none, 1 bandana, 2 straw, 3 tricorne), beard. Pictures: assets/a/N.webp
export const FACES = [
  ['#b07850', '#4a1f1c', 1, 1], ['#b98058', '#2b3566', 1, 0], ['#d3a17e', '#23262b', 3, 1], ['#d9a988', '#5a3a22', 3, 0], ['#5e3b28', '#6b2a22', 1, 1], ['#54331f', '#22365e', 3, 0], ['#d0a07a', '#1d1f2a', 0, 0], ['#c7946c', '#3a4148', 0, 0],
  ['#dcae90', '#5b5348', 0, 1], ['#8a5a3c', '#cfc8b6', 1, 1], ['#c08a62', '#1f2f55', 1, 1], ['#c98f6c', '#17171a', 3, 0], ['#cf9c78', '#3b3a36', 0, 1], ['#dbab8c', '#8a7448', 2, 0], ['#d3a68a', '#2f4a30', 0, 0], ['#8f5f40', '#4a3a2c', 0, 0],
];
export const N_FACE = 32;
// what a client says about its looks, made safe
// A flag a captain drew: letters and digits only, so it is safe wherever it goes. What they mean is in src/banner.js.
export const DRAW_MAX = 1400;
export const drawFrom = (v) => (typeof v === 'string' && v.length <= DRAW_MAX && /^1[A-Za-z0-9_-]{4,}$/.test(v) ? v : '');
export const lookFrom = (o = {}) => { const n = (v, m) => (Number.isInteger(v) && v >= 0 && v < m ? v : 0); return { flag: typeof o.flag === 'string' && /^[a-z]{2}$/.test(o.flag) ? o.flag : '', av: n(o.av, N_FACE), skin: n(o.skin, SKIN_LVL.length), build: n(o.build, STARTERS.length), draw: drawFrom(o.draw) }; };

// What a captain learns (one point a level) and what a yard can do to a hull. Both last for good.
export const PERKS = { guns: 3, eye: 3, helm: 3, wind: 3, hands: 3, purse: 3 };
export const TUNES = { hull: [240, 20], iron: [320, 12], sails: [260, 16], rudder: [180, 12] };
export const tuneCost = (k, l) => [Math.round(TUNES[k][0] * (1 + l * 1.15 + l * l * 0.35)), TUNES[k][1] * (l + 1)];
export const TUNE_MAX = 5;
export const levelOf = (f) => Math.min(30, 1 + Math.floor(Math.pow(Math.max(0, f) / 45, 0.62)));
export const levelAt = (l) => Math.ceil(45 * Math.pow(l - 1, 1 / 0.62)); // fame needed to be level l
export const RANKS = ['Deckhand', 'Sailor', 'Mate', 'Captain', 'Raider', 'Corsair', 'Commodore', 'Admiral', 'Sea Lord', 'Legend'];
export const rankOf = (l) => RANKS[Math.min(RANKS.length - 1, ((l - 1) / 3) | 0)];

// All ship numbers come from what is bolted where. broken = array of slot flags, up = perks and yard work.
export function shipStats(cls, fit, broken = [], up = null) {
  const c = CLASSES[cls], U = (k) => up?.[k] || 0;
  let W = 0, mx = 0, mz = 0, iz = 0, masts = 0, hold = 0, crew = 0, work = 0, ram = 0, steam = c.steam || 0, flame = 0;
  const guns = [[], [], [], []]; // port, starboard, bow, stern
  const armor = [[0, 0, 0], [0, 0, 0]], mortars = [];
  fit.forEach((m, i) => {
    if (!m) return;
    const M = MODULES[m], p = slotPos(cls, i), row = (i / 3) | 0;
    W += M.w; mx += M.w * (p.side || 0); mz += M.w * (p.z / c.len); iz += M.w * Math.pow((p.z / c.len) * 2, 2);
    if (broken[i]) return;
    if (m === 'cannon' || m === 'heavy') guns[p.side > 0 ? 0 : 1].push({ i, x: p.x, z: p.z, heavy: m === 'heavy' });
    else if (m === 'chaser') guns[slotKind(cls, i) === 'b' ? 2 : 3].push({ i, x: 0, z: p.z, heavy: false });
    else if (m === 'mortar') mortars.push({ i, x: p.x, z: p.z });
    else if (m === 'armor') armor[p.side > 0 ? 0 : 1][clamp(Math.round((row / Math.max(1, c.rows - 1)) * 2), 0, 2)] += 1;
    else if (m === 'mast') masts++;
    else if (m === 'hold') hold++;
    else if (m === 'quarters') crew++;
    else if (m === 'workshop') work++;
    else if (m === 'ram') ram++;
    else if (m === 'dragon') flame = 1;
    else if (m === 'rockets') mortars.push({ i, x: p.x, z: p.z, rk: 1 });
    else if (m === 'engine') steam = 1;
  });
  const load = W / c.load, list = W ? mx / Math.max(6, W) : 0, trim = W ? mz / Math.max(6, W) : 0;
  const need = [1, 2, 3, 3, 0, 2, 3, 2, 2, 3][cls];
  const sail = masts >= need ? 1 + (masts - need) * 0.1 : 0.45 + 0.55 * (masts / Math.max(1, need));
  const reload = (g) => (g.length ? (1 - 0.09 * U('guns')) * (2.7 + (g.filter((q) => q.heavy).length / g.length) * 1.5) : 0);
  return {
    W, load, list, trim, masts, guns, armor, mortars, work, ram, steam, flame,
    speed: c.speed * (steam ? Math.max(sail, 0.9) * 1.06 : sail) * (1.06 - 0.3 * smooth(0.35, 1.25, load)) * (1 - 0.18 * Math.abs(list) - 0.15 * Math.abs(trim)) * (1 + 0.045 * U('sails')),
    turn: c.turn * (1.12 - 0.42 * clamp(iz / Math.max(8, c.load * 0.55), 0, 1)) * (1 - 0.12 * Math.max(0, load - 0.8)) * (1 + 0.08 * U('rudder') + 0.08 * U('helm')),
    dmg: 1 + 0.1 * U('iron'), range: 1 + 0.08 * U('eye'), hp: 1 + 0.14 * U('hull'), wind: 1 + 0.25 * U('wind'), mend: 1 + 0.35 * U('hands'), purse: 1 + 0.2 * U('purse'),
    pull: list * 0.16, // the ship drifts towards her heavy side
    cap: Math.round(c.cap * (1 + hold * 0.4) * (1 + 0.1 * U('hands'))), crew: c.crew + crew * Math.round(c.crew * 0.35),
    reload: guns.map(reload),
  };
}

// Hull physics, shared by host, guest prediction and NPCs. inp: {turn, sail}
// s.fast: what the wind and the crew add on top (a burst of speed, or a long clear run)
const SAIL = [0, 0.42, 0.74, 1], PO = { x: 0, z: 0, p: 0 };
export function stepShip(s, inp, st, env, world, dt) {
  const sn = Math.sin(s.rot), cs = Math.cos(s.rot);
  let f = s.vx * sn + s.vz * cs, l = s.vx * cs - s.vz * sn;
  const steam = st.steam, wind = (steam ? 1.02 : 0) || 0.86 + 0.24 * Math.cos(wrap(env.windA - s.rot)) * (0.6 + env.wind * 0.4);
  let top = s.ch > 0.4 ? 0 : inp.sail < 0 ? -3.2 : st.speed * SAIL[inp.sail] * wind * (steam ? 0.75 + 0.25 * s.rig : 0.45 + 0.55 * s.rig) * (s.slow || 1) * (s.fast || 1);
  f += (top - f) * dt * (top > f ? 0.55 + ((s.fast || 1) - 1) * 1.2 : inp.sail < 0 ? 0.9 : inp.sail === 0 ? 0.55 : 0.6);
  l *= Math.exp(-1.9 * dt);
  s.ch = clamp((s.ch || 0) + (inp.ank ? dt / 2.4 : -dt / 3.6), 0, 1); // the anchor: 1 is on the bottom, 0 is home
  if (s.ch > 0.55) { const k = smooth(0.55, 1, s.ch); f *= Math.exp(-2.2 * k * dt); l *= Math.exp(-2.2 * k * dt); s.w += clamp(wrap(env.windA + Math.PI - s.rot), -1, 1) * 0.05 * k * dt; } // she swings slowly, bow to the wind
  const eff = 0.45 + 0.55 * clamp(Math.abs(f) / (st.speed * 0.45 + 0.1), 0, 1);
  const tw = -inp.turn * st.turn * eff + st.pull * clamp(f / 9, 0, 1);
  s.w += (tw - s.w) * dt * 3.6;
  s.rot = wrap(s.rot + s.w * dt);
  { const e = Math.hypot(s.x, s.z) - EDGE; if (e > 0) s.rot = wrap(s.rot + clamp(wrap(Math.atan2(-s.x, -s.z) - s.rot), -1, 1) * Math.min(1, e / 70) * 0.9 * dt); } // at the end of the chart the wind turns her round; she is never pushed sideways
  const a = Math.sin(s.rot), b = Math.cos(s.rot);
  s.vx = f * a + l * b; s.vz = f * b - l * a;
  // currents: the maelstrom, and the edge of the world
  const r = Math.hypot(s.x, s.z);
  let cx = 0, cz = 0;
  if (env.mael > 0 && r < 330 && r > 1) {
    const k = env.mael * smooth(330, 60, r); const ux = s.x / r, uz = s.z / r;
    cx += (-uz * 9 - ux * 3.6) * k; cz += (ux * 9 - uz * 3.6) * k;
  }
  if (r > EDGE + 150) { const k = (r - EDGE - 150) * 0.2; cx -= (s.x / r) * k; cz -= (s.z / r) * k; }
  s.x += (s.vx + cx) * dt; s.z += (s.vz + cz) * dt;
  // coast
  const c = CLASSES[s.cls]; let hit = 0;
  for (let i = -1; i <= 1; i++) {
    const px = s.x + a * c.len * 0.4 * i, pz = s.z + b * c.len * 0.4 * i, q = world.shore(px, pz), m = i ? 2.2 : c.beam * 0.5 + 1;
    if (q.d < m && q.o) {
      let nx = px - q.o.x, nz = pz - q.o.z; const n = Math.hypot(nx, nz) || 1; nx /= n; nz /= n;
      const push = Math.min(m - q.d, 3); s.x += nx * push * 0.6; s.z += nz * push * 0.6;
      const vn = s.vx * nx + s.vz * nz;
      if (vn < 0) { hit = Math.max(hit, -vn); s.vx -= vn * nx; s.vz -= vn * nz; s.vx *= 1 - dt * 1.5; s.vz *= 1 - dt * 1.5; }
      if (i) s.w += (nx * b - nz * a) * i * dt * 1.6; // swing off the rocks
    }
  }
  // piers and moored boats
  for (let i = -2; i <= 2; i++) {
    const t = i * 0.235, px = s.x + a * c.len * t, pz = s.z + b * c.len * t;
    if (!world.pier(px, pz, Math.abs(i) === 2 ? c.beam * 0.16 : c.beam * 0.44, PO)) continue;
    const p = Math.min(PO.p, 2.4); s.x += PO.x * p * 0.7; s.z += PO.z * p * 0.7; const vn = s.vx * PO.x + s.vz * PO.z;
    if (vn < 0) { hit = Math.max(hit, -vn); s.vx -= vn * PO.x * 1.15; s.vz -= vn * PO.z * 1.15; s.vx *= 1 - dt * 2; s.vz *= 1 - dt * 2; }
    if (i) s.w += (PO.x * b - PO.z * a) * Math.sign(i) * dt * 1.5;
  }
  return hit;
}

export const AMMO = ['ball', 'chain', 'grape'];
export const GOODS_BASE = 26;
export const goodsPrice = (cap, t) => Math.round(GOODS_BASE * (0.62 + 0.38 * Math.sin(cap * 2.7 + 1) + 0.18 * Math.sin(t / 240 + cap * 1.9) + 0.4));
export const PRICES = { food: 2, water: 1, wood: 4, shot: 2 };

export const SHIP_NAMES = ['Viper', 'Saint Lucy', 'Corsair', 'Audacity', 'Gypsy Rose', 'El Bahri', 'Red Fox', 'Black Rose', 'San Rafael', 'Thunderer', 'Fortune', 'Jackal', 'Clear Night', 'Baraka', 'Blackbird', 'Old Devil', 'Sultana', 'Cormorant', 'Fair Dawn', 'Falcon'];

export const COLORS = ['#e0a63c', '#4fa3b8', '#c4503f', '#7fa650', '#b58ad0', '#e08d5a', '#e6e0d2', '#5f7fd0', '#d06f9a', '#8fd0a8', '#a8552f', '#d8d35a', '#6fc7d9', '#8c6fe0', '#e3a0a0', '#4d8a6a', '#c98bbf', '#9aa7b5', '#f0c890', '#b04a78']; // captains' colours: flags, names, charts

// Two hulls in the same place. Each outline is tested against the other; the shove acts where they touch,
// so a light ship is thrown aside by a heavy one, a blow at the bow or stern turns her, and sides grind.
const heft = (c) => c.len * c.beam * (1 + c.g * 0.35);
export function clash(a, b) {
  const A = CLASSES[a.cls], B = CLASSES[b.cls], reach = (A.len + B.len) * 0.5, dx = a.x - b.x, dz = a.z - b.z; if (dx * dx + dz * dz > reach * reach) return null;
  let W = 0, D = 0, px = 0, pz = 0, nx = 0, nz = 0;
  for (let k = 0; k < 2; k++) {
    const p = k ? b : a, P = k ? B : A, q = k ? a : b, Q = k ? A : B, ps = Math.sin(p.rot), pc = Math.cos(p.rot), qs = Math.sin(q.rot), qc = Math.cos(q.rot), sg = k ? -1 : 1;
    for (let i = 0; i <= 14; i++) for (const o of [-1, 1]) {
      const t = i / 14 - 0.5, lx = o * hullBeam(P, t), lz = t * P.len, x = p.x + pc * lx + ps * lz, z = p.z - ps * lx + pc * lz, ex = x - q.x, ez = z - q.z, u = qc * ex - qs * ez, v = qs * ex + qc * ez, f = v / Q.len; if (f <= -0.5 || f >= 0.5) continue;
      const h = hullBeam(Q, f), side = h - Math.abs(u); if (side <= 0) continue; let mx = u < 0 ? -1 : 1, mz = (hullBeam(Q, f - 0.02) - hullBeam(Q, f + 0.02)) / (0.04 * Q.len), l = Math.hypot(mx, mz), d = side / l; mx /= l; mz /= l;
      const back = v + Q.len * 0.5; if (back < d) { d = back; mx = 0; mz = -1; } // through the stern
      W += d; D = Math.max(D, d); px += x * d; pz += z * d; nx += sg * (qc * mx + qs * mz) * d; nz += sg * (-qs * mx + qc * mz) * d;
    }
  }
  if (!W) return null; px /= W; pz /= W; const n = Math.hypot(nx, nz); if (n < 1e-6) { const d = Math.hypot(dx, dz) || 1; nx = dx / d; nz = dz / d; } else { nx /= n; nz /= n; }
  const ma = heft(A), mb = heft(B), ia = (ma * (A.len * A.len + A.beam * A.beam)) / 12, ib = (mb * (B.len * B.len + B.beam * B.beam)) / 12, ax = px - a.x, az = pz - a.z, bx = px - b.x, bz = pz - b.z, share = mb / (ma + mb), out = Math.min(D, 1.5) * 0.6;
  a.x += nx * out * share; a.z += nz * out * share; b.x -= nx * out * (1 - share); b.z -= nz * out * (1 - share);
  const rx = a.vx + a.w * az - b.vx - b.w * bz, rz = a.vz - a.w * ax - b.vz + b.w * bx, vn = rx * nx + rz * nz, tx = -nz, tz = nx, vt = rx * tx + rz * tz;
  if (vn < 0) {
    const arm = (x, z, p, q) => z * p - x * q, ca = arm(ax, az, nx, nz), cb = arm(bx, bz, nx, nz), j = (-1.15 * vn) / (1 / ma + 1 / mb + (ca * ca) / ia + (cb * cb) / ib), da = arm(ax, az, tx, tz), db = arm(bx, bz, tx, tz), g = clamp(-vt / (1 / ma + 1 / mb + (da * da) / ia + (db * db) / ib), -0.3 * j, 0.3 * j);
    a.vx += (nx * j + tx * g) / ma; a.vz += (nz * j + tz * g) / ma; a.w = clamp(a.w + (ca * j + da * g) / ia, -1.4, 1.4); b.vx -= (nx * j + tx * g) / mb; b.vz -= (nz * j + tz * g) / mb; b.w = clamp(b.w - (cb * j + db * g) / ib, -1.4, 1.4);
  }
  return { x: px, z: pz, nx, nz, v: Math.max(0, -vn), vt: Math.abs(vt), share, fa: (ax * Math.sin(a.rot) + az * Math.cos(a.rot)) / A.len, fb: (bx * Math.sin(b.rot) + bz * Math.cos(b.rot)) / B.len };
}
