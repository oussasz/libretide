// Sound: positional effects, sea loops, layered music, and one voice at a time.
import { clamp, damp, lerp } from './core.js';
const SFX = ['bell', 'board', 'boom', 'cannon1', 'cannon2', 'coin', 'crash', 'hammer', 'hit', 'horn', 'kraken', 'loot', 'sail', 'serpent', 'sink', 'splash', 'thunder', 'whale', 'map_open', 'map_close', 'map_move', 'quill', 'chain', 'haul', 'step_sand', 'step_grass', 'step_wood', 'axe', 'pick', 'treefall'], LOOPS = ['l_sea', 'l_storm', 'l_shore', 'l_mist'];
export class Audio2 {
  constructor(set) { this.set = set; this.buf = {}; this.loops = {}; this.mus = {}; this.now = 'menu'; this.next = {}; this.vq = []; this.ears = { x: 0, z: 0, h: 74 }; }
  start() { // needs a click first
    if (this.ctx) { this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext()), g = (v) => { const n = c.createGain(); n.gain.value = v; return n; }; this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.connect(c.destination); this.master = g(1); this.master.connect(this.comp); this.sfx = g(1); this.sfx.connect(this.master); this.music = g(0); this.music.connect(this.master); this.voice = g(1); this.voice.connect(this.master); this.duck = 1;
    const load = async (n) => { try { this.buf[n] = await c.decodeAudioData(await (await fetch(`assets/s/${n}.mp3`)).arrayBuffer()); } catch { /* silent */ } };
    SFX.forEach(load); for (const n of LOOPS) load(n).then(() => { if (!this.buf[n]) return; const s = c.createBufferSource(), v = g(0); s.buffer = this.buf[n]; s.loop = true; s.connect(v).connect(this.sfx); s.start(); this.loops[n] = v; });
    for (const n of ['menu', 'sail', 'battle', 'boss']) { const a = new Audio(`assets/m/m_${n}.mp3`); a.loop = true; a.preload = n === 'menu' ? 'auto' : 'none'; const v = g(0); c.createMediaElementSource(a).connect(v).connect(this.music); this.mus[n] = { a, v, k: 0 }; }
  }
  play(n, o = {}) { // {x, z, v, rate}
    const c = this.ctx, b = this.buf[n]; if (!c || !b || document.hidden) return; const t = c.currentTime; if (this.next[n] > t) return; this.next[n] = t + (o.gap ?? 0.05); let v = o.v ?? 1, pan = 0, cut = 0;
    if (o.x !== undefined) { const dx = o.x - this.ears.x, dz = o.z - this.ears.z, d = Math.hypot(dx, dz), yw = this.ears.yaw ?? Math.PI; v *= 1 / (1 + Math.pow(d / 55, 1.7)); if (v < 0.012) return; pan = clamp((dz * Math.sin(yw) - dx * Math.cos(yw)) / 90, -0.85, 0.85); if (d > 90) cut = lerp(5200, 900, clamp((d - 90) / 260, 0, 1)); }
    const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = b; s.playbackRate.value = (o.rate ?? 1) * (0.94 + Math.random() * 0.12); g.gain.value = v; p.pan.value = pan; let q = s; if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; q = s.connect(f); } q.connect(g).connect(p).connect(this.sfx); s.start(t + (o.delay || 0));
  }
  say(file, done, soft) { // soft lines never interrupt anyone
    if (!this.ctx) { if (done) done(0); return false; } if (soft && (this.vo || this.vq.length)) return false; if (!soft && this.vo) { this.vo.onended = null; this.vo.pause(); this.vo = null; }
    const a = (this.vo = new Audio(`assets/v/${file}.mp3`)), end = () => { if (this.vo === a) this.vo = null; done?.(1); }; a.onended = end; a.onerror = () => { if (this.vo === a) this.vo = null; done?.(0); }; try { this.ctx.createMediaElementSource(a).connect(this.voice); } catch { /* plain output */ } a.play().catch(() => a.onerror()); return true;
  }
  hush() { if (this.vo) { this.vo.onended = null; this.vo.pause(); this.vo = null; } }
  update(dt, w) { // w: {mode, storm, shore, fog, night, inside}
    if (!this.ctx) return; const S = this.set, t = this.ctx.currentTime; this.duck = damp(this.duck, this.vo ? 0.34 : 1, 4, dt); this.sfx.gain.setTargetAtTime(S.sfx, t, 0.05); this.music.gain.setTargetAtTime(S.music * 0.5 * this.duck, t, 0.05); this.voice.gain.setTargetAtTime(S.voice * 1.25, t, 0.05); this.master.gain.setTargetAtTime(document.hidden ? 0 : 1, t, 0.1);
    for (const n in this.mus) { const m = this.mus[n], on = n === w.mode ? 1 : 0; m.k = damp(m.k, on, on ? 0.7 : 1.1, dt); m.v.gain.setTargetAtTime(m.k < 0.01 ? 0 : m.k, t, 0.05); if (on && m.a.paused && S.music > 0) m.a.play().catch(() => {}); else if (!on && m.k < 0.01 && !m.a.paused) m.a.pause(); }
    const L = { l_sea: 0.34 * (1 - w.storm * 0.5), l_storm: 0.75 * w.storm, l_shore: 0.4 * w.shore, l_mist: 0.45 * w.fog }; for (const n in this.loops) this.loops[n].gain.setTargetAtTime(L[n], t, 0.4);
  }
}
