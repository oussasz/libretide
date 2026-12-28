// Real-world materials: photographed wood, canvas, stone. Everything can also be drawn "from under the water".
import * as T from '../../vendor/three.module.min.js';

export const U = { uT: { value: 0 }, uWind: { value: new T.Vector2(1, 0) }, uUnder: { value: 0 }, uBend: { value: 0 }, uDeepC: { value: new T.Color() }, uAbs: { value: new T.Vector3(0.3, 0.07, 0.05) }, uScat: { value: 0.1 }, uNight: { value: 0 }, uSunL: { value: new T.Color() }, uCau: { value: 1 }, tCau: { value: null }, uSee: { value: new T.Vector4() } };
export const TEX = {}, M = {}, CREW = { buf: null };
const NAMES = ['deck', 'hull', 'sail', 'foam', 'sand', 'grass', 'rock', 'reef', 'palm', 'leaf', 'spruce', 'roof', 'stone', 'smoke', 'burst', 'skin', 'bark'];

export async function loadTextures(tick = () => {}) {
  const L = new T.TextureLoader(); let n = 0; const all = NAMES.length + 1;
  await Promise.all([fetch('assets/crew.bin').then((r) => r.arrayBuffer()).then((b) => { CREW.buf = b; tick(++n / all); }), ...NAMES.map(async (k) => { const t = await L.loadAsync(`assets/t/${k}.webp`); t.colorSpace = k === 'foam' ? T.NoColorSpace : T.SRGBColorSpace; t.wrapS = t.wrapT = /palm|leaf|spruce|smoke|burst/.test(k) ? T.ClampToEdgeWrapping : T.RepeatWrapping; t.anisotropy = 6; TEX[k] = t; tick(++n / all); })]);
  U.tCau.value = TEX.foam; build();
}

// Adds: world position, underwater light loss, caustics, wet timber near the waterline, wind sway.
export function dress(m, o = {}) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    s.vertexShader = `varying vec3 vWp; uniform float uT, uUnder, uBend; uniform vec2 uWind;\n${o.vpars || ''}\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vert || ''}`).replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 q_ = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        q_ = instanceMatrix * q_;
      #endif
      vWp = (modelMatrix * q_).xyz;
      if (uUnder * uBend > 0.0 && vWp.y < 0.0) { // light bends at the surface: from low down, the bottom looks nearer than it is
        float h_ = max(cameraPosition.y, 0.4), D_ = max(distance(vWp.xz, cameraPosition.xz), 0.01), k_ = min(D_, -vWp.y * 1.15) * 0.5, s_ = k_;
        for (int i = 0; i < 7; i++) { k_ *= 0.5; s_ += 1.33 * s_ / length(vec2(s_, vWp.y)) > (D_ - s_) / length(vec2(D_ - s_, h_)) ? -k_ : k_; }
        gl_Position = projectionMatrix * viewMatrix * vec4(vWp.x, mix(vWp.y, max(vWp.y, -h_ * s_ / (D_ - s_)), uBend), vWp.z, 1.0); } }`);
    if (o.norm) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.norm}`);
    s.fragmentShader = `varying vec3 vWp; uniform float uT, uUnder, uScat, uNight, uCau; uniform vec3 uDeepC, uAbs; uniform sampler2D tCau;\n${o.fpars || ''}\n` + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>\n${o.frag || ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.wet ? 'float wet_ = smoothstep(1.5, 0.15, vWp.y); diffuseColor.rgb *= 1.0 - 0.5 * wet_; roughnessFactor = mix(roughnessFactor, 0.22, wet_);' : ''}${o.rough || ''}`)
      .replace('#include <normal_fragment_begin>', o.flat ? '#include <normal_fragment_begin>\n normal = normalize(vNormal); { vec3 v_ = normalize(vViewPosition); normal = normalize(normal + v_ * max(0.0, 0.45 - dot(normal, v_))); } nonPerturbedNormal = normal;' : `#include <normal_fragment_begin>\n${o.bump || ''}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      if (uUnder > 0.5) { if (vWp.y > 1.2) discard; float d_ = max(0.0, -vWp.y);
        float c_ = min(texture2D(tCau, vWp.xz * 0.045 + uT * vec2(0.011, 0.017)).r, texture2D(tCau, vWp.xz * 0.037 - uT * vec2(0.016, 0.009)).r); gl_FragColor.rgb *= 1.0 + c_ * 1.7 * uCau * exp(-d_ * 0.1);
        gl_FragColor.rgb = gl_FragColor.rgb * exp(-uAbs * d_ * 1.5) + uDeepC * (1.0 - exp(-d_ * uScat)); }`);
  };
  m.customProgramCacheKey = () => JSON.stringify([o.vert, o.frag, o.norm, o.wet, o.rough, o.key]);
  return m;
}
const S = (p, o) => dress(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...p }), o);
// leaves in front of the camera, or between it and the captain on foot, thin out
const SEE = 'if (uSee.w > 0.01) { vec3 c_ = vWp - cameraPosition, d_ = uSee.xyz - cameraPosition; float t_ = clamp(dot(c_, d_) / dot(d_, d_), 0.0, 1.0), k_ = min(smoothstep(0.8, 4.2, length(c_)), t_ < 0.96 ? smoothstep(0.3, 1.5, length(c_ - d_ * t_)) : 1.0); if (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))) > mix(1.0, max(0.06, k_), uSee.w)) discard; }';
const SWAY = 'attribute float sway;', SWV = '{ float q = sin(uT * 1.6 + position.x * 0.35 + position.z * 0.27) * 0.5 + 0.7 + 0.3 * sin(uT * 3.9 + position.x * 1.3); transformed.xz += uWind * q * sway * 0.35; transformed.y -= q * sway * 0.06; }';

function build() {
  const b = (t, k) => ({ map: TEX[t], bumpMap: TEX[t], bumpScale: k });
  M.deck = S({ ...b('deck', 2.2), roughness: 0.8 });
  M.hull = S({ ...b('hull', 3), roughness: 0.72 }, { wet: 1 });
  M.wood = S({ ...b('deck', 1.6), roughness: 0.75 }, { wet: 1, key: 'w' });
  M.bark = S({ ...b('bark', 3.5), roughness: 0.95 }, { key: 'bk' });
  M.iron = S({ roughness: 0.46, metalness: 0.75 });
  M.brass = S({ roughness: 0.32, metalness: 0.9 });
  M.rope = S({ roughness: 1 });
  M.stone = S({ ...b('stone', 3) }, { wet: 1 });
  M.roof = S({ ...b('roof', 4) });
  M.rock = S({ ...b('rock', 4) }, { wet: 1 });
  M.glass = S({ roughness: 0.15, metalness: 0.1, emissive: '#ffb45e' }, { frag: 'totalEmissiveRadiance *= 0.04 + uNight * 2.4;', key: 'g' });
  M.glass.onBeforeCompile = ((f) => (s) => { f(s); s.fragmentShader = s.fragmentShader.replace('totalEmissiveRadiance *= 0.04 + uNight * 2.4;', '').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= 0.04 + uNight * 2.4;'); })(M.glass.onBeforeCompile);
  const card = (t) => S({ map: TEX[t], alphaTest: 0.42, side: T.DoubleSide, roughness: 0.7 }, { vpars: SWAY, vert: SWV, key: 'c', flat: 1, fpars: 'uniform vec4 uSee;', frag: SEE });
  M.palm = card('palm'); M.leaf = card('leaf'); M.spruce = card('spruce');
  const sail = (p, k) => dress(new T.MeshStandardMaterial({ vertexColors: true, map: TEX.sail, bumpMap: TEX.sail, bumpScale: 1.5, roughness: 0.95, side: T.DoubleSide, ...p }), { vert: '{ vec3 o_ = modelMatrix[3].xyz; float q = -position.y; transformed.z += (sin(uT * 4.1 + position.x * 5.0 + q * 3.0 + o_.x * 0.7) * 0.03 + sin(uT * 9.0 - position.x * 9.0 + q * 11.0) * 0.012) * q; }', key: k, fpars: 'uniform vec3 uSunL;', frag: 'diffuseColor.rgb *= 1.05; totalEmissiveRadiance += diffuseColor.rgb * uSunL * 0.24;' });
  M.sail = sail({}, 's'); M.gsail = sail({ transparent: true, opacity: 0.8, emissive: '#2f8f80', emissiveIntensity: 0.25 }, 'gs');
  M.skin = S({ ...b('skin', 5), roughness: 0.3 }, { key: 'sk' }); M.hide = S({ roughness: 0.34, side: T.DoubleSide }, { key: 'hd' });
}

// A soft neutral sky so metal and wet wood have something to reflect
export function skyEnv(gl) {
  const s = new T.Scene(), g = new T.SphereGeometry(50, 24, 16), c = [], p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 50, k = new T.Color().setRGB(0.05, 0.09, 0.12); if (y > 0) k.setRGB(0.95, 1.0, 1.05).lerp(new T.Color(0.32, 0.5, 0.72), Math.pow(y, 0.55)); c.push(k.r, k.g, k.b); }
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); s.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide }))); const P = new T.PMREMGenerator(gl), r = P.fromScene(s, 0.02).texture; P.dispose(); return r;
}
