// The sea behind the title: two ships under way, no simulation needed.
import { World, weather, wavePhases, smooth, clamp } from './core.js';
import { defaultFit, shipStats, STARTERS } from './data.js';
export class Demo {
  constructor(o = {}) {
    this.world = new World(o.seed ?? 21); this.seed = this.world.seed; this.ships = new Map(); this.mons = new Map(); this.items = new Map(); this.time = 0; this.dayOff = o.day ?? 520; this.mael = o.mael || 0; this.story = null; this.x0 = o.x ?? 330; this.z0 = o.z ?? 1905; this.o = o; this.t0 = performance.now();
    const add = (id, cls, fac, dx, dz, color, style = 0) => { const fit = defaultFit(cls, () => 0.2, style); this.ships.set(id, { id, cls, fac, color, name: '', fit, broken: [], st: shipStats(cls, fit), dx, dz, x: 0, z: 0, rot: 0, vx: 0, vz: 0, w: 0, sail: 3, turn: 0, hull: 1, rig: 1, crew: 30, ver: 1, vis: true }); };
    add(1, o.cls ?? 0, o.fac ?? 0, 0, 0, 0); add(2, 2, 0, -46, 44, 1); if (o.more) { add(3, 1, 3, 40, 10); add(4, 3, 2, -10, -50); add(5, 2, 4, 70, -40); add(6, 0, 1, 60, 40); }
  }
  wear(l) { const s = this.ships.get(1); s.fit = STARTERS[l.build]?.fit || s.fit; s.st = shipStats(0, s.fit); s.skin = l.skin; s.fl = l.draw; s.av = l.av; s.color = l.color; s.ver++; } // the captain's own ship
  get my() { return null; }
  get lead() { return this.ships.get(1); }
  fire() {} on() {}
  env(x, z) { const w = weather(x, z, this.time, this.seed, 8); if (this.o.storm !== undefined) { w.storm = this.o.storm; w.rain = smooth(0.3, 0.7, w.storm) * (1 - w.w[1]); } else { w.storm = Math.min(w.storm, 0.12); w.fog *= 0.4; w.rain = 0; } w.windA = -1.9; return w; }
  update() {
    const t = (this.time = (this.o.freeze ?? 0) + (performance.now() - this.t0) / 1000), a = t * 0.011;
    for (const s of this.ships.values()) { const r = 150, c = (q) => [this.x0 + Math.sin(q) * r, this.z0 + Math.cos(q) * r * 0.55], p = c(a + s.id * 0.02), n = c(a + s.id * 0.02 + 0.01); s.rot = Math.atan2(n[0] - p[0], n[1] - p[1]) + Math.sin(t * 0.21 + s.id) * 0.04; s.x = p[0] + s.dx; s.z = p[1] + s.dz; s.vx = Math.sin(s.rot) * 11; s.vz = Math.cos(s.rot) * 11; }
  }
}
void wavePhases; void clamp;
