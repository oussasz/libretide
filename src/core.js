// Shared maths: everything here is deterministic, so host and guests agree without talking.

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const lerpAngle = (a, b, t) => a + wrap(b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, y, s) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  return lerp(
    lerp(hash2(xi, yi, s), hash2(xi + 1, yi, s), fx),
    lerp(hash2(xi, yi + 1, s), hash2(xi + 1, yi + 1, s), fx), fy);
}
export const fbm = (x, y, s = 0) => noise(x, y, s) * 0.57 + noise(x * 2.1, y * 2.1, s + 7) * 0.29 + noise(x * 4.3, y * 4.3, s + 13) * 0.14;

// ---------------------------------------------------------------- waves
// [dirX, dirZ, wavelength, calm amplitude, extra storm amplitude, steepness]
const W = [
  [0.86, 0.51, 92, 0.34, 1.75, 0.55],
  [0.42, 0.91, 61, 0.24, 1.05, 0.6],
  [-0.35, 0.94, 37, 0.15, 0.55, 0.65],
  [0.97, -0.24, 23, 0.1, 0.27, 0.7],
  [0.6, -0.8, 14, 0.055, 0.12, 0.6],
];
export const WAVES = W.map(([x, z, len, a, b, q]) => {
  const k = TAU / len, l = Math.hypot(x, z);
  return { x: x / l, z: z / l, k, w: Math.sqrt(9.8 * k) * 0.62, a, b, q };
});
export const WAVE_N = WAVES.length;

export function wavePhases(t, out) {
  for (let i = 0; i < WAVE_N; i++) out[i] = (WAVES[i].w * t) % TAU;
  return out;
}
export const MAEL_R = 210;
export function maelDip(x, z, m) {
  if (m <= 0) return 0;
  const d2 = x * x + z * z;
  return d2 > 160000 ? 0 : -26 * m * Math.exp(-d2 / 5200) - 5 * m * Math.exp(-d2 / 26000);
}
export function waveHeight(x, z, ph, sea, mael = 0) {
  let h = 0;
  for (let i = 0; i < WAVE_N; i++) {
    const w = WAVES[i];
    h += (w.a + w.b * sea) * Math.sin(w.k * (w.x * x + w.z * z) - ph[i]);
  }
  return h + maelDip(x, z, mael);
}

// ---------------------------------------------------------------- biomes
export const BIOMES = ['tropic', 'ice', 'fire', 'mist', 'deep'];
export function biomeWeights(x, z, seed, out = []) {
  const n = (noise(x / 420, z / 420, seed + 90) - 0.5) * 520, m = (noise(x / 420 + 40, z / 420, seed + 91) - 0.5) * 520;
  const X = x + n, Z = z + m, r = Math.hypot(X, Z) || 1;
  const e = (v) => Math.pow(Math.max(0, v / r), 6);
  const deep = 1 - smooth(620, 900, r);
  let a = e(Z), b = e(-Z), c = e(X), d = e(-X);
  const s = (a + b + c + d) || 1, k = (1 - deep) / s;
  out[0] = a * k; out[1] = b * k; out[2] = c * k; out[3] = d * k; out[4] = deep;
  return out;
}
export function biomeAt(x, z, seed) {
  const w = biomeWeights(x, z, seed);
  let b = 0; for (let i = 1; i < 5; i++) if (w[i] > w[b]) b = i;
  return b;
}

// ---------------------------------------------------------------- weather
export const DAY = 900; // seconds per day
export function weather(x, z, t, seed, story = 0) {
  const w = biomeWeights(x, z, seed);
  const n = noise(x / 900 + t * 0.0035, z / 900 - t * 0.0021, seed + 5) * 0.65 + noise(x / 380 - t * 0.004, z / 380, seed + 6) * 0.35;
  const r = Math.hypot(x, z);
  let storm = smooth(0.6, 0.86, n + w[4] * 0.13 + w[2] * 0.03 - w[3] * 0.18 - (z > 1500 && t < 600 ? 0.4 : 0));
  if (story < 8) storm = Math.max(storm, 1 - smooth(330, 620, r));
  const fog = clamp(w[3] * 0.75 + smooth(0.68, 0.9, noise(x / 700 + 9, z / 700 + t * 0.003, seed + 8)) * 0.5 * (1 - storm), 0, 1);
  const wa = noise(t / 170, 3.3, seed + 11) * TAU * 1.6;
  return {
    storm, fog, rain: smooth(0.3, 0.7, storm) * (1 - w[1]), snow: w[1] * smooth(0.02, 0.5, storm + 0.25),
    ash: w[2] * 0.8, windA: wa, wind: 0.5 + 0.5 * storm + 0.25 * noise(t / 40, 8, seed), w,
  };
}

// ---------------------------------------------------------------- islands
const N1 = ['Salt', 'Raven', 'Three Teeth', 'Moon', 'Gallows', 'Saffron', 'Parrot', 'Widows', 'Bone', 'Amber', 'Gull', 'Shark', 'Lemon', 'Moray', 'Silence', 'Cinnamon', 'Turtle', 'Wreckers', 'Powder', 'Star', 'Otter', 'Wind', 'Oath', 'Rum', 'Siren', 'Foam', 'Owl', 'Rope', 'Ink', 'Viper'];
const N2 = ['Hangman', 'Black Pearl', 'Coral', 'Lantern', 'Tempest', 'Serpent', 'Marlin', 'Doubloon', 'Sextant', 'Kings', 'Queens', 'Ember', 'Frost', 'Drift', 'Anchor', 'Cutlass', 'Pelican', 'Mermaid', 'Storm', 'Thunder', 'Hermit', 'Golden', 'Silver', 'Broken', 'Hidden', 'Forgotten', 'Last', 'First', 'Long', 'Crooked', 'Copper', 'Saint', 'Devils', 'Angels', 'Whale', 'Barnacle', 'Compass', 'Lost', 'Wild', 'Quiet'];
const N0 = ['Isle', 'Cape', 'Cay', 'Point', 'Cove'];

// Capitals. Each one rules a stretch of sea. fac: see FAC in data.js; boss = story shard guardian.
export const CAPITALS = [
  { x: 120, z: 2080, fac: 0, name: 'Port Hope', r: 74 },
  { x: 1430, z: 1750, fac: 1, name: 'Santa Clara', r: 80 },
  { x: -1400, z: 1700, fac: 3, name: 'The Den', r: 72 },
  { x: 60, z: 1130, fac: 1, name: 'Traders Rest', r: 70 },
  { x: 2080, z: 620, fac: 3, name: 'Blackforge', r: 76 },
  { x: 2060, z: -640, fac: 3, name: 'Embermaw', r: 96, boss: 'fire' },
  { x: 1180, z: -160, fac: 2, name: 'Fort Royal', r: 72 },
  { x: 1240, z: -1640, fac: 2, name: 'North Bastion', r: 74 },
  { x: -60, z: -2140, fac: 2, name: 'Icefang', r: 92, boss: 'ice' },
  { x: -1380, z: -1620, fac: 2, name: 'White Bay', r: 70 },
  { x: -1130, z: -60, fac: 4, name: 'The Drowned', r: 66 },
  { x: -2120, z: -340, fac: 4, name: 'Mothermist', r: 88, boss: 'mist' },
  { x: -2040, z: 760, fac: 1, name: 'Reedwharf', r: 68 },
  { x: 80, z: -1080, fac: 2, name: 'Eye of the Deep', r: 62, boss: 'deep' },
  // the outer sea (always append: saves refer to capitals by index)
  { x: 960, z: 3520, fac: 1, name: 'Coral Throne', r: 82 },
  { x: -1250, z: 3480, fac: 3, name: 'Smugglers Rest', r: 72 },
  { x: 3150, z: 2150, fac: 2, name: 'Sunwatch', r: 78 },
  { x: 3820, z: -250, fac: 3, name: 'Cinder Gate', r: 84 },
  { x: 2850, z: -2650, fac: 2, name: 'Frostholm', r: 80 },
  { x: 250, z: -3720, fac: 1, name: 'Last Light', r: 76 },
  { x: -2700, z: -2750, fac: 4, name: 'Hollow Bay', r: 78 },
  { x: -3850, z: -120, fac: 4, name: 'Widowmere', r: 80 },
  { x: -3150, z: 2250, fac: 1, name: 'Lantern Cay', r: 74 },
];
export const OLD_CAPS = 14; // the first fourteen came with the first charts
export const WORLD_R = 4600, EDGE = WORLD_R - 180;
export const LAND = ['lighthouse', 'wreck', 'temple', 'arch', 'fort']; // what stands on the odd island
export const LANDN = ['The lighthouse', 'The wreck', 'The drowned temple', 'The stone arch', 'The broken fort'];

const PIER = [[-2, 2, -8, 14], [-6, 6.2, 11.8, 15.6], [-4.5, -2, 5, 9], [2, 4.6, 3.6, 7.4]]; // deck, head, and the two boats tied to it
export class World {
  constructor(seed) {
    this.seed = seed;
    const R = mulberry(seed);
    this.islands = [];
    this.grid = new Map();
    const port = (c, i) => {
      const a = Math.atan2(-c.x, -c.z) + (R() - 0.5) * 0.9; // dock faces roughly inwards
      this.add({ x: c.x, z: c.z, r: c.r, name: c.name, cap: i, a, h: c.boss === 'fire' ? 46 : c.boss === 'ice' ? 34 : 13 });
    };
    this.ports = []; CAPITALS.slice(0, OLD_CAPS).forEach(port);
    let tries = 0, n = 0; const names = new Set();
    while (n < 74 && tries++ < 6000) {
      const a = R() * TAU, d = 480 + Math.sqrt(R()) * 2350, r = 20 + R() * R() * 46;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (this.islands.some((o) => Math.hypot(o.x - x, o.z - z) < o.r * 1.3 + r * 1.3 + 90)) continue;
      let name; do name = `${N1[(R() * 30) | 0]} ${N0[(R() * 5) | 0]}`; while (names.has(name));
      names.add(name);
      this.add({ x, z, r, name, a: R() * TAU, h: 5 + R() * r * 0.35 });
      n++;
    }
    n = 0; tries = 0;
    while (n < 150 && tries++ < 9000) {
      const a = R() * TAU, d = 520 + Math.sqrt(R()) * 2300, x = Math.cos(a) * d, z = Math.sin(a) * d, b = biomeAt(x, z, seed);
      if (b === 0 && R() > 0.3) continue;
      if (b === 4 && R() > 0.25) continue;
      const r = b === 1 ? 5 + R() * 13 : 4 + R() * 7;
      if (this.islands.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r + r) * 1.3 + (o.rock ? 34 : 60))) continue;
      this.add({ x, z, r, rock: 1, a: 0, h: b === 1 ? r * 0.7 : r * (0.8 + R()) });
      n++;
    }
    // the outer ring
    CAPITALS.slice(OLD_CAPS).forEach((c, i) => port(c, i + OLD_CAPS));
    const free = (x, z, r, gap) => !this.islands.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r + r) * 1.3 + gap);
    for (n = 0, tries = 0; n < 78 && tries++ < 6000;) {
      const a = R() * TAU, d = Math.sqrt(R() * (4330 ** 2 - 2880 ** 2) + 2880 ** 2), r = 24 + R() * R() * 56, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!free(x, z, r, 110)) continue;
      let name, k = 0; do name = `${N2[(R() * N2.length) | 0]} ${N0[(R() * 5) | 0]}`; while (names.has(name) && k++ < 40);
      names.add(name); this.add({ x, z, r, name, a: R() * TAU, h: 6 + R() * r * 0.5 }); n++;
    }
    for (n = 0, tries = 0; n < 130 && tries++ < 8000;) {
      const a = R() * TAU, d = Math.sqrt(R() * (4350 ** 2 - 2850 ** 2) + 2850 ** 2), x = Math.cos(a) * d, z = Math.sin(a) * d, b = biomeAt(x, z, seed); if (b === 0 && R() > 0.3) continue;
      const r = b === 1 ? 6 + R() * 16 : 4 + R() * 9; if (!free(x, z, r, 45)) continue; this.add({ x, z, r, rock: 1, a: 0, h: b === 1 ? r * 0.7 : r * (0.8 + R()) }); n++;
    }
    // landmarks: one island in three has something worth sailing to
    const Q = mulberry(seed + 4242); for (const o of this.islands) if (!o.rock && o.cap === undefined && o.r > 24 && Q() < 0.4) o.lm = LAND[(Q() * LAND.length) | 0];
    this.neighbours = this.computeNeighbours();
  }
  add(o) {
    o.id = this.islands.length; o.seed = (this.seed + o.id * 131) | 0; o.biome = biomeAt(o.x, o.z, this.seed);
    if (o.cap === 5) o.biome = 2; if (o.cap === 8) o.biome = 1; if (o.cap === 11 || o.cap === 10) o.biome = 3; if (o.cap === 0) o.biome = 0;
    this.islands.push(o); if (o.cap !== undefined) this.ports[o.cap] = o;
    const m = o.r * 1.15 + 90;
    for (let gx = Math.floor((o.x - m) / 200); gx <= Math.floor((o.x + m) / 200); gx++)
      for (let gz = Math.floor((o.z - m) / 200); gz <= Math.floor((o.z + m) / 200); gz++) {
        const k = gx * 1000 + gz; if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(o);
      }
  }
  near(x, z) { return this.grid.get(Math.floor(x / 200) * 1000 + Math.floor(z / 200)) || []; }
  edge(o, x, z) { // radius of the coast in the direction of (x,z)
    const d = Math.hypot(x - o.x, z - o.z) || 1, c = (x - o.x) / d, s = (z - o.z) / d, f = o.rock ? 1.1 : 1.7;
    return o.r * (0.68 + 0.46 * fbm(c * f + 20, s * f + 20, o.seed));
  }
  // Signed distance to the nearest coast (negative = on land). Good up to ~90.
  shore(x, z) {
    let best = 90, isl = null; const L = this.near(x, z);
    for (let i = 0; i < L.length; i++) {
      const o = L[i], d = Math.hypot(x - o.x, z - o.z);
      if (d > o.r * 1.15 + best) continue;
      const s = d - this.edge(o, x, z);
      if (s < best) { best = s; isl = o; }
    }
    return { d: best, o: isl };
  }
  height(o, x, z) { // terrain height, relative to one island
    const d = Math.hypot(x - o.x, z - o.z), e = this.edge(o, x, z) - d;
    if (e < 0) return Math.max(-15, e * (o.rock ? 1.1 : 0.42));
    if (o.rock) return e * 0.5 + (e / o.r) * o.h * (0.6 + noise(x / 4, z / 4, o.seed) * 0.8);
    const t = clamp(e / o.r, 0, 1);
    let h = Math.min(e, 7) * 0.22 + Math.max(0, t - 0.12) * o.h * (0.5 + 1.3 * fbm(x / 26, z / 26, o.seed));
    if (o.cap === 5) { const c = d / o.r; h += 26 * smooth(0.5, 0.2, c) - 22 * smooth(0.17, 0.07, c); }
    if (o.cap !== undefined) { // flat ground for the town
      const p = this.dock(o), q = smooth(34, 18, Math.hypot(x - p.tx, z - p.tz));
      h = lerp(h, Math.min(e, 7) * 0.22 + 0.5, q);
    }
    return h;
  }
  dock(o) {
    if (o._dock) return o._dock;
    const s = Math.sin(o.a), c = Math.cos(o.a), e = this.edge(o, o.x + s, o.z + c);
    return (o._dock = { x: o.x + s * (e + 12), z: o.z + c * (e + 12), sx: o.x + s * e, sz: o.z + c * e, tx: o.x + s * (e - 19), tz: o.z + c * (e - 19), a: o.a });
  }
  // Solid timber: the pier and its T-head, in pier space (u across, v seaward). Returns how far a point has to be pushed out.
  pier(x, z, m, out) {
    const L = this.near(x, z);
    for (let i = 0; i < L.length; i++) {
      const o = L[i]; if (o.cap === undefined) continue; const D = this.dock(o), dx = x - D.sx, dz = z - D.sz; if (dx * dx + dz * dz > 900) continue;
      const s = D.ps ??= Math.sin(D.a), c = D.pc ??= Math.cos(D.a), u = dx * c - dz * s, v = dx * s + dz * c;
      let best = 0, nu = 0, nv = 0;
      for (const b of PIER) {
        const qu = clamp(u, b[0], b[1]), qv = clamp(v, b[2], b[3]), eu = u - qu, ev = v - qv, e = Math.hypot(eu, ev); if (e >= m) continue;
        let p, a, h; if (e > 1e-4) { p = m - e; a = eu / e; h = ev / e; } else { const k = [u - b[0], b[1] - u, b[3] - v], j = k.indexOf(Math.min(...k)); p = k[j] + m; a = [-1, 1, 0][j]; h = j === 2 ? 1 : 0; }
        if (p > best) { best = p; nu = a; nv = h; }
      }
      if (best) { out.x = nu * c + nv * s; out.z = -nu * s + nv * c; out.p = best; return true; }
    }
    return false;
  }
  // Which capital rules this water. The borders wobble like a hand-drawn chart.
  zone(x, z) {
    const X = x + (noise(x / 260, z / 260, this.seed + 70) - 0.5) * 240, Z = z + (noise(x / 260, z / 260, this.seed + 71) - 0.5) * 240;
    if (X * X + Z * Z < 176400) return -1;
    let b = 1e12, i = 0;
    for (let k = 0; k < CAPITALS.length; k++) { const c = CAPITALS[k], d = (c.x - X) ** 2 + (c.z - Z) ** 2; if (d < b) { b = d; i = k; } }
    return i;
  }
  computeNeighbours() {
    const s = CAPITALS.map(() => new Set()), S = 90;
    for (let x = -WORLD_R; x < WORLD_R; x += S) for (let z = -WORLD_R; z < WORLD_R; z += S) {
      if (x * x + z * z > WORLD_R * WORLD_R) continue;
      const a = this.zone(x, z), b = this.zone(x + S, z), c = this.zone(x, z + S);
      if (a >= 0 && b >= 0 && a !== b) { s[a].add(b); s[b].add(a); }
      if (a >= 0 && c >= 0 && a !== c) { s[a].add(c); s[c].add(a); }
    }
    const n = s.map((v) => [...v]);
    // Distance in borders from home sets the difficulty.
    this.tier = CAPITALS.map(() => 0); const seen = new Set([0]); let q = [0], d = 0;
    while (q.length) { const nx = []; for (const i of q) { this.tier[i] = d; for (const j of n[i]) if (!seen.has(j)) { seen.add(j); nx.push(j); } } q = nx; d++; }
    return n;
  }
}
