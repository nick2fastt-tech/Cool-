// Open space: stars all around, the Earth with its clouds and city lights, the moon, and a far band of coloured dust.
import * as THREE from 'three';
import { prop } from '../setb.js';
import { surface, plain, picture } from '../mats.js';
import * as Pr from '../props.js';
import { L } from '../engine.js';
import { skyDome } from './sky.js';
import { addM, glow } from './sleigh.js';
import { rng, noise1 } from '../../util.js';
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), P = Math.PI, S = Math.sin, C = Math.cos;
const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }, sm = (t) => t * t * (3 - 2 * t), mx = (a, b, t) => a + (b - a) * t;
const n3 = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = sm(x - i), b = sm(y - j), c = sm(z - k); return mx(mx(mx(h3(i, j, k), h3(i + 1, j, k), a), mx(h3(i, j + 1, k), h3(i + 1, j + 1, k), a), b), mx(mx(h3(i, j, k + 1), h3(i + 1, j, k + 1), a), mx(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), a), b), c); };
const fbm = (x, y, z, n) => { let v = 0, a = 0.5; for (let i = 0; i < n; i++) { v += a * n3(x, y, z); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.9; a *= 0.5; } return v; };
// the Earth, r metres big, with a thin blue edge of air
export function earth(r = 100) {
  const g = new THREE.Group(), a = prop((s) => { s.add(Pr.ball(r, 96, 64), surface('card', { size: 0, color: 0x2a5aa8, draw: (c, w, h) => { const im = c.getImageData(0, 0, w, h), d = im.data, cr = (a, b, t) => a.map((q, i) => mx(q, b[i], Math.max(0, Math.min(1, t)))); for (let y = 0; y < h; y++) { const th = (y + 0.5) / h * P, sy = C(th), sr = S(th); for (let x = 0; x < w; x++) { const f = (x + 0.5) / w * P * 2, X = sr * C(f), Z = sr * S(f), i = (y * w + x) * 4, l = fbm(X * 1.7 + 5.2, sy * 1.7 + 1.3, Z * 1.7 + 2.4, 5), m = fbm(X * 5 + 1, sy * 5, Z * 5, 3), cl = fbm(X * 2.4 + 1.6 * m + 9, sy * 4.2 + 3, Z * 2.4 - 1.6 * m, 5), po = Math.abs(sy) + 0.12 * (m - 0.5); let q; if (l > 0.515) { q = cr([66, 128, 62], [198, 170, 108], (m - 0.4) * 3.4 * (1 - Math.abs(Math.abs(sy) - 0.3) * 2)); q = cr(q, [120, 104, 84], (l - 0.6) * 9); } else q = cr([28, 96, 178], [10, 44, 118], (0.515 - l) * 9); if (po > 0.93) q = cr(q, [238, 244, 252], (po - 0.93) * 26); const k = Math.max(0, Math.min(1, (cl - 0.5) * 5.5)); for (let j = 0; j < 3; j++) d[i + j] = mx(q[j], 250, k * 0.95); d[i + 3] = 255; } } c.putImageData(im, 0, 0); } }), [0, 0, 0]); }, { layer: L.MID, cast: false }); g.add(a);
  const m = addM('uniform vec3 uC; void main(){ float e = 1.0 - abs(dot(normalize(vN), normalize(vV))); float f = pow(e, 3.2) * (1.0 - smoothstep(0.9, 1.0, e)) ; gl_FragColor = vec4(uC * f * uA, 0.0); }', { uC: { value: new THREE.Color(0.35, 0.75, 1.9) } }), at = new THREE.Mesh(Pr.ball(r * 1.045, 80, 50), m); at.layers.set(L.FX); at.frustumCulled = false; g.add(at); g.userData = { ball: a, air: at }; return g;
}
export const theMoon = (r = 26) => prop((s) => { s.add(Pr.ball(r, 60, 40), surface('rock', { color: 0xc8c8d4, size: 0, seed: 9, dark: '70,74,96', light: '255,255,255' })); }, { layer: L.MID, cast: false });
// a sky without a floor; streaks: thin lines of light that rush past while the sleigh flies
export function buildSpace(film, o = {}) {
  film.far = 1600; const G = new THREE.Group(), a = skyDome(G, 'space', { k: 1.0 }), b = skyDome(G, 'space', { k: 1.0 }); b.scale.y = -1; b.material.transparent = false; b.visible = true; b.traverse((m) => { if (m !== b) return; m.material = m.material.clone(); m.material.side = THREE.FrontSide; }); b.scale.setScalar(1); b.rotation.x = P; b.material.visible = false; void a;
  const dust = prop((s) => { const m = picture(2048, 1024, (c, w, h) => { c.fillStyle = '#02030b'; c.fillRect(0, 0, w, h); const R = rng(o.seed ?? 5); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 210; i++) { const x = R() * w, y = h * 0.5 + 140 * S(x / w * P * 2 + 1) + (R() - 0.5) * (R() - 0.5) * 840, r = 60 + R() * 220, col = [[70, 40, 160], [30, 80, 190], [170, 50, 130], [24, 120, 150]][Math.floor(R() * 4)]; for (const ox of [0, w, -w]) { const g = c.createRadialGradient(x + ox, y, 0, x + ox, y, r); g.addColorStop(0, `rgba(${col},0.12)`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x + ox - r, y - r, r * 2, r * 2); } } for (let i = 0; i < 1500; i++) { const x = R() * w, y = h * 0.5 + 140 * S(x / w * P * 2 + 1) + (R() - 0.5) * (R() - 0.3) * 600; c.fillStyle = `rgba(210,220,255,${0.12 + 0.3 * R()})`; c.beginPath(); c.arc(x, y, 0.7, 0, 7); c.fill(); } }, { glow: 0.95, side: THREE.BackSide }), g = Pr.ball(890, 60, 40); s.add(g, m); }, { layer: L.SET, cast: false }); dust.rotation.set(0.5, 0.8, 0.35); dust.traverse((m) => { m.renderOrder = -11; m.userData.soft = true; }); a.material.visible = false; G.add(dust); film.scene.add(G);
  return { G, stars: [a, b], dust, env: [0, 0, 0], fog: { c: 0x05081c, k: 0, d: 0.0, h: 0, y: 0 } };
}
export default async function build(film) { const W = buildSpace(film); const e = earth(100); e.position.set(-60, -70, -260); e.rotation.set(0.4, 2.2, 0.2); film.scene.add(e); const m = theMoon(16); m.position.set(120, 40, -330); film.scene.add(m); return { ...W, look: { exposure: 1.1, bloom: 0.1 } }; }
export function look(st, c) { c(0, [0, 1, 9], [-10, -6, -50], 54); c(1, [3, 1.4, 6], [0, 1, 0], 44); c(2, [0, 1, 9], [30, 8, -80], 50); c(3, [0, 2, -8], [0, 1, 4], 60); }
void V3; void C; void plain; void glow;
