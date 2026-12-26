// The sky you see once the camera comes down to the water: haze, clouds, sun, moon and stars.
import * as T from '../../vendor/three.module.min.js';

export class Sky {
  constructor(scene, tNoise, u) { // u: the ocean's light, so sea and sky always agree
    this.u = { uSky: u.uSky, uZen: u.uZen, uSun: u.uSun, uSunDir: u.uSunDir, uHaze: u.uHaze, uNight: u.uNight, uStorm: u.uStorm, uFlash: u.uFlash, uT: u.uT, tNoise: { value: tNoise } };
    this.m = new T.Mesh(new T.SphereGeometry(1, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, depthTest: false, uniforms: this.u, vertexShader: 'varying vec3 r; void main(){ r = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 100., 1.); }', fragmentShader: `
      uniform vec3 uSky, uZen, uSun, uSunDir, uHaze; uniform float uNight, uStorm, uFlash, uT; uniform sampler2D tNoise; varying vec3 r;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(r); float y = max(d.y, 0.0), s = max(dot(d, uSunDir), 0.0); vec3 c = mix(uSky, uZen, pow(y, 0.55));
        vec2 q = d.xz / (y + 0.16); float n = texture2D(tNoise, q * 0.055 + uT * vec2(0.0009, 0.0005)).r * 0.62 + texture2D(tNoise, q * 0.17 - uT * vec2(0.0006, 0.0011)).r * 0.38, m = texture2D(tNoise, q * 0.055 + uSunDir.xz * 0.035 + uT * vec2(0.0009, 0.0005)).r;
        float k = smoothstep(0.5 - uStorm * 0.34, 0.74 - uStorm * 0.1, n) * smoothstep(0.015, 0.2, y); vec3 cl = uSky * (0.95 + 0.25 * (1.0 - uStorm)) + uSun * (0.16 + 0.5 * clamp(n - m + 0.12, 0.0, 0.5) + 0.3 * pow(s, 10.0)) * (1.0 - uStorm * 0.6);
        if (uNight > 0.02) { vec2 g = vec2(atan(d.x, d.z) * 74.0, d.y * 92.0), i = floor(g), f = fract(g) - 0.5; float h = h2(i), t = 0.7 + 0.3 * sin(uT * 2.0 + h * 90.0); c += vec3(0.8, 0.9, 1.0) * smoothstep(0.12, 0.0, length(f - (vec2(h2(i + 3.1), h2(i + 7.7)) - 0.5) * 0.7)) * step(0.86, h) * uNight * t * smoothstep(0.05, 0.3, y) * 0.75 * (1.0 - uStorm); }
        c += uSun * (pow(s, 6.0) * 0.07 + pow(s, 60.0) * 0.16) * (1.0 - uStorm * 0.8); float disc = mix(smoothstep(0.99935, 0.9997, s) * 9.0, smoothstep(0.9991, 0.9993, s) * (0.8 + 0.5 * n) * 2.6, uNight); c += uSun * disc * (1.0 - uStorm);
        c = mix(c, cl, k * 0.88); c = mix(uHaze, c, smoothstep(-0.005, 0.17, d.y)) * (1.0 + uFlash * 2.5); gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); this.m.frustumCulled = false; this.m.renderOrder = -10; scene.add(this.m);
  }
}
// The same film curve the renderer uses, for the fog colour (three adds fog after tone mapping)
const I = [0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777], O = [1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602];
export function film(o, c, e) {
  const k = e / 0.6, v = [c.r * k, c.g * k, c.b * k], m = (M, a) => [0, 3, 6].map((i) => M[i] * a[0] + M[i + 1] * a[1] + M[i + 2] * a[2]), f = m(O, m(I, v).map((x) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081))); const q = (x) => Math.min(1, Math.max(0, x)); return o.setRGB(q(f[0]), q(f[1]), q(f[2]));
}
