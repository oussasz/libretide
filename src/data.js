import { clamp, lerp, smooth, wrap } from './core.js';

// Factions
export const FAC = { CREW: 0, MERCHANT: 1, NAVY: 2, PIRATE: 3, GHOST: 4 };
export const FAC_COLOR = ['#e8b04a', '#5fae8b', '#5b8fd6', '#c9473d', '#9fe8d6'];

// rows = gun rows along the hull. Slots: rows*3 (left, middle, right), then bow, then stern.
export const CLASSES = [
  { id: 'sloop', len: 15, beam: 5.2, hp: 130, speed: 16.5, turn: 0.86, rows: 3, crew: 8, cap: 60, load: 20, price: 0 },
  { id: 'brig', len: 21, beam: 6.8, hp: 240, speed: 16, turn: 0.7, rows: 4, crew: 14, cap: 100, load: 30, price: 650 },
  { id: 'frigate', len: 29, beam: 8.6, hp: 400, speed: 15.5, turn: 0.56, rows: 5, crew: 24, cap: 150, load: 42, price: 1900 },
  { id: 'galleon', len: 37, beam: 11.2, hp: 660, speed: 13.5, turn: 0.43, rows: 6, crew: 38, cap: 240, load: 60, price: 4800 },
  { id: 'tower', len: 9, beam: 9, hp: 260, speed: 0, turn: 0, rows: 0, crew: 6, cap: 0, load: 1, price: 0 },
];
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
    const m = style === 2 && r % 2 ? 'armor' : style === 1 && r % 2 ? 0 : cls >= 2 && r === ((c.rows / 2) | 0) ? 'heavy' : 'cannon';
    f[r * 3] = m; f[r * 3 + 2] = m;
  }
  const mid = ['mast', cls ? 'mast' : 'hold', cls > 1 ? 'mast' : 'quarters', 'hold', 'quarters', 'hold'];
  for (let r = 0; r < c.rows; r++) f[r * 3 + 1] = mid[r] || 0;
  if (style === 2 && cls > 1) f[c.rows * 3 - 2] = 'mortar';
  if (rnd() < 0.5) f[c.rows * 3] = 'chaser';
  return f;
}
export function starterFit() { return ['cannon', 'mast', 'cannon', 0, 0, 0, 'cannon', 'hold', 'cannon', 0, 0]; }

// All ship numbers come from what is bolted where. broken = array of slot flags.
export function shipStats(cls, fit, broken = []) {
  const c = CLASSES[cls];
  let W = 0, mx = 0, mz = 0, iz = 0, masts = 0, hold = 0, crew = 0, work = 0, ram = 0;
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
  });
  const load = W / c.load, list = W ? mx / Math.max(6, W) : 0, trim = W ? mz / Math.max(6, W) : 0;
  const need = [1, 2, 3, 3, 0][cls];
  const sail = masts >= need ? 1 + (masts - need) * 0.1 : 0.45 + 0.55 * (masts / Math.max(1, need));
  const reload = (g) => (g.length ? 3.1 + (g.filter((q) => q.heavy).length / g.length) * 1.7 : 0);
  return {
    W, load, list, trim, masts, guns, armor, mortars, work, ram,
    speed: c.speed * sail * (1.06 - 0.3 * smooth(0.35, 1.25, load)) * (1 - 0.18 * Math.abs(list) - 0.15 * Math.abs(trim)),
    turn: c.turn * (1.12 - 0.42 * clamp(iz / Math.max(8, c.load * 0.55), 0, 1)) * (1 - 0.12 * Math.max(0, load - 0.8)),
    pull: list * 0.16, // the ship drifts towards her heavy side
    cap: Math.round(c.cap * (1 + hold * 0.4)), crew: c.crew + crew * Math.round(c.crew * 0.35),
    reload: guns.map(reload),
  };
}

// Hull physics, shared by host, guest prediction and NPCs. inp: {turn, sail}
const SAIL = [0, 0.42, 0.74, 1];
export function stepShip(s, inp, st, env, world, dt) {
  const sn = Math.sin(s.rot), cs = Math.cos(s.rot);
  let f = s.vx * sn + s.vz * cs, l = s.vx * cs - s.vz * sn;
  const wind = 0.86 + 0.24 * Math.cos(wrap(env.windA - s.rot)) * (0.6 + env.wind * 0.4);
  let top = inp.sail < 0 ? -3.2 : st.speed * SAIL[inp.sail] * wind * (0.45 + 0.55 * s.rig) * (s.slow || 1);
  f += (top - f) * dt * (top > f ? 0.42 : 0.5 + (inp.sail <= 0 ? 0.35 : 0));
  l *= Math.exp(-1.5 * dt);
  const eff = 0.3 + 0.7 * clamp(Math.abs(f) / (st.speed * 0.45 + 0.1), 0, 1);
  const tw = -inp.turn * st.turn * eff + st.pull * clamp(f / 14, 0, 1);
  s.w += (tw - s.w) * dt * 2.4;
  s.rot = wrap(s.rot + s.w * dt);
  const a = Math.sin(s.rot), b = Math.cos(s.rot);
  s.vx = f * a + l * b; s.vz = f * b - l * a;
  // currents: the maelstrom, and the edge of the world
  const r = Math.hypot(s.x, s.z);
  let cx = 0, cz = 0;
  if (env.mael > 0 && r < 330 && r > 1) {
    const k = env.mael * smooth(330, 60, r); const ux = s.x / r, uz = s.z / r;
    cx += (-uz * 9 - ux * 3.6) * k; cz += (ux * 9 - uz * 3.6) * k;
  }
  if (r > 2820) { const k = (r - 2820) * 0.12; cx -= (s.x / r) * k; cz -= (s.z / r) * k; }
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
  return hit;
}

export const AMMO = ['ball', 'chain', 'grape'];
export const GOODS_BASE = 26;
export const goodsPrice = (cap, t) => Math.round(GOODS_BASE * (0.62 + 0.38 * Math.sin(cap * 2.7 + 1) + 0.18 * Math.sin(t / 240 + cap * 1.9) + 0.4));
export const PRICES = { food: 2, water: 1, wood: 4, shot: 2 };

export const SHIP_NAMES = ['Viper', 'Saint Lucy', 'Corsair', 'Audacity', 'Gypsy Rose', 'El Bahri', 'Red Fox', 'Black Rose', 'San Rafael', 'Thunderer', 'Fortune', 'Jackal', 'Clear Night', 'Baraka', 'Blackbird', 'Old Devil', 'Sultana', 'Cormorant', 'Fair Dawn', 'Falcon'];
