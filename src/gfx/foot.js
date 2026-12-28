// Captains ashore: which movement is played, where the body is, and the camera behind the shoulder.
import * as T from '../../vendor/three.module.min.js';
import { lookOf, POSE, STRIDE } from './people.js';
import { clamp, damp, lerp, smooth, wrap } from '../core.js';
import { COLORS } from '../data.js';
import { U } from './mats.js';
import { FT, T_ROLL, DECKH, deckPath, deckTime, hullGap } from '../land.js';

const UP = new T.Vector3(0, 1, 0), ONE = new T.Vector3(1.04, 1.04, 1.04);
export class Foot {
  constructor() { this.m = new T.Matrix4(); this.q = new T.Quaternion(); this.q2 = new T.Quaternion(); this.v = new T.Vector3(); this.p = new T.Vector3(); this.e = new T.Euler(0, 0, 0, 'YXZ'); this.away = new Set(); this.orb = { y: Math.PI, p: 0.24, z: 1 }; this.d = 4.4; this.at = new T.Vector3(); }
  // before the ships are drawn: whose wheel stands empty
  empty(S) { this.away.clear(); for (const w of S.walk?.values() || []) { const s = S.ships.get(w.sid); if (w.vis && s && (s.pid === w.pid || s.owner === w.pid)) this.away.add(s.id); } return this.away; }
  draw(S, P, t, dt, V) {
    for (const w of S.walk?.values() || []) {
      if (!w.vis) continue; const g = (w.g ||= { ph: 0, y: w.y, rot: w.rot, ox: 0, oy: 0, oz: 0, lean: 0 }); w.look ||= lookOf(w.id * 31, 0, true, COLORS[w.c] || COLORS[0], w.av); w.look.calm = 1; const sp = Math.hypot(w.vx, w.vz), st = w.st; let mode = POSE.IDLE, ph = g.ph, wk = 0, x = w.x, y = w.y, z = w.z; const wave = () => V.fx.hf(w.x, w.z);
      if (g.st !== st) { g.was = g.st; g.st = st; }
      if (st === FT.LEAVE || st === FT.BOARD) { // on the ship's own planks, that roll with her
        const s = S.ships.get(w.sid), v = s && V.ships.V.get(s.id); if (v && s.cls !== undefined) { const T1 = w.T || deckTime(s.cls, st), k = clamp(w.t / T1, 0, 1); w.sd ||= Math.sign(Math.sin(w.rot - s.rot)) || 1; if (st === FT.BOARD && g.y0 === undefined) { g.y0 = w.y; const a = Math.sin(s.rot), b = Math.cos(s.rot); g.sd = (w.x - s.x) * b - (w.z - s.z) * a >= 0 ? 1 : -1; } if (st === FT.LEAVE) g.sd ??= (() => { const a = Math.sin(s.rot), b = Math.cos(s.rot), u = (w.x - s.x) * b - (w.z - s.z) * a; return Math.abs(u) > 0.15 ? Math.sign(u) : undefined; })(); const L = deckPath(s.cls, st, k, g.sd || 1, g.y0 || 0); this.p.set(L[0], L[1], L[2]).applyMatrix4(v.tilt.matrixWorld); const f = st === FT.BOARD ? smooth(0, 0.2, k) : 1; g.ox = lerp(g.ox, this.p.x - x, f); g.oy = lerp(g.oy, this.p.y - y, f); g.oz = lerp(g.oz, this.p.z - z, f); if (st === FT.LEAVE) { mode = k > 0.76 ? POSE.JUMP : POSE.RUN; ph = k > 0.76 ? (k - 0.76) * 0.6 : (g.ph += dt * 1.25); } else if (k < 0.54) { mode = POSE.CLIMB; ph = g.ph += dt * 0.75; } else { ph = g.ph += dt * 2 * STRIDE; wk = 1; } }
      } else {
        g.y0 = undefined; g.sd = undefined; const f = Math.exp(-dt * 5); g.ox *= f; g.oy *= f; g.oz *= f;
        if (st === FT.WALK) { if (sp > 5.4) { mode = POSE.SPRINT; ph = g.ph += (dt * sp) / 4.2; } else if (sp > 2.7) { mode = POSE.RUN; ph = g.ph += (dt * sp) / 3; } else if (sp > 0.35) { ph = g.ph += sp * dt * STRIDE; wk = clamp(sp / 1.4, 0.5, 1.3); } }
        else if (st === FT.AIR) { mode = POSE.JUMP; ph = g.was === FT.LEAVE ? 0.15 + Math.min(0.5, w.t * 0.6) : 0.12 + Math.min(0.5, w.t * 0.75); }
        else if (st === FT.ROLL) { mode = POSE.ROLL; ph = w.t / T_ROLL; }
        else if (st === FT.CLIMB) { mode = POSE.CLIMB; ph = g.ph += dt * (Math.abs(w.vy) + sp * 0.8) * 0.42; x -= Math.sin(w.rot) * -0.08; z -= Math.cos(w.rot) * -0.08; }
        else if (st === FT.PULL) { mode = (w.T || 0.5) > 0.5 ? POSE.CLIMB : POSE.JUMP; ph = mode === POSE.JUMP ? 0.2 + clamp(w.t / 0.5, 0, 1) * 0.25 : (g.ph += dt * 1.1); }
        else if (st === FT.SWIM) { mode = POSE.SWIM; ph = g.ph += (dt / P.secs('swim')) * (sp > 0.4 ? 0.7 + sp * 0.18 : 0.4); y = wave() + 0.1; if ((g.sp = (g.sp || 0) - dt * Math.max(0.3, sp)) < 0) { g.sp = 1.5; V.fx.stroke(x + Math.sin(w.rot) * 0.8, z + Math.cos(w.rot) * 0.8); } }
        else if (st === FT.WORK) { if (w.act < 2) { mode = POSE.CHOP; ph = g.ph += dt / P.secs('chop'); if (g.w0 === undefined) g.ph = g.w0 = 0; } else mode = POSE.FIX; } if (st !== FT.WORK) g.w0 = undefined;
      }
      if (g.ph > 1e4) g.ph = 0; const r0 = g.rot; g.rot = wrap(g.rot + wrap(w.rot - g.rot) * (1 - Math.exp(-dt * 16))); g.lean = damp(g.lean, st === FT.WALK && sp > 2.7 ? clamp((-wrap(g.rot - r0) / Math.max(dt, 0.004)) * 0.05, -0.22, 0.22) : 0, 8, dt); g.y = Math.abs(y - g.y) > 1.5 || st !== FT.WALK ? y : damp(g.y, y, 22, dt);
      this.e.set(0, g.rot, g.lean); w.rx = x + g.ox; w.ry = g.y + g.oy; w.rz = z + g.oz; P.add(this.m.compose(this.v.set(w.rx, w.ry + 0.02, w.rz), this.q.setFromEuler(this.e), ONE), mode, ph, wk, w.look); w.step = mode === POSE.RUN || mode === POSE.SPRINT ? Math.floor(g.ph * 2) : wk ? Math.floor(g.ph / Math.PI) : -1; w.mode = mode;
    }
  }
  // behind the shoulder. It never goes through a hill, a wall or the sea
  cam(S, w, dt, V, cut) {
    const O = this.orb, L = S.land, sp = Math.hypot(w.vx, w.vz), swim = w.st === FT.SWIM, x = w.rx ?? w.x, y = w.ry ?? w.y, z = w.rz ?? w.z, A = this.at; if (cut || Math.hypot(A.x - x, A.z - z) > 14) A.set(x, y, z); A.x = damp(A.x, x, 18, dt); A.z = damp(A.z, z, 18, dt); A.y = damp(A.y, y, w.st === FT.AIR ? 7 : 10, dt);
    this.run = damp(this.run || 0, sp > 5.4 ? 1 : 0, 3, dt); const sy = Math.sin(O.y), cy = Math.cos(O.y), cp = Math.cos(O.p), h = swim ? 0.75 : 1.62, want = (4.3 + this.run * 0.6 + (w.st === FT.CLIMB ? 0.9 : 0)) * O.z, side = 0.42 * Math.min(1, O.z), px = A.x - cy * side, pz = A.z + sy * side, py = A.y + h, dx = -sy * cp, dy = Math.sin(O.p), dz = -cy * cp; let d = want; const near = []; for (const s of S.ships.values()) if (s.vis !== false && Math.abs(s.x - px) + Math.abs(s.z - pz) < 60) near.push(s);
    if (L) for (let i = 1; i <= 14; i++) { const k = (i / 14) * want, X = px + dx * k, Z = pz + dz * k, Y = py + dy * k, o = S.world.shore(X, Z).o, g = Math.max(o ? L.top(o, X, Z) + 0.32 : -9, V.fx.hf(X, Z) + 0.3); if (Y < g || near.some((s) => Y < DECKH[s.cls] + 0.6 && hullGap(s, X, Z) < 0.35)) { d = Math.max(0.7, k - want / 14); break; } }
    this.d = cut ? d : damp(this.d, d, d < this.d ? 22 : 3, dt); const k = this.d; this.p.set(px + dx * k, py + dy * k, pz + dz * k); this.q2.setFromEuler(this.e.set(-O.p + 0.03, O.y + Math.PI, 0)); this.fov = 58 + this.run * 7; U.uSee.value.set(x, y + 1.1, z, 1); return this;
  }
}
void UP;
