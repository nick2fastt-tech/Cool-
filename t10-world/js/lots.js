// The ground between the houses around Ash Street, as it lies there: paved lots with parked cars, trees and wild bushes in the back yards.
import { rng, clamp, hash } from './util.js';
const A = n => [...Array(Math.max(0, n | 0)).keys()], C0 = [300, -40], RD = 250;
/** ground that is paved: corners x, z */
const PAVED = [
  [[326.6, -31], [335.4, -28], [326.6, -5.4], [318.6, -8.6]],
  [[340.6, -17.6], [347.4, -15.2], [344.4, -3], [337.6, -5.2]], [[336.4, -2.6], [351.6, 3.6], [345.6, 34], [324, 33]],
  [[371.6, -17.4], [383.4, -13.2], [376.6, 13.4], [366, 10]],
  [[417.4, -8.6], [424, -6], [418, 8], [411, 5]]];
/** the middle of Ash Street */
const ROAD = [[190, -97], [230, -80], [291, -54], [352, -31], [409, -10], [476, 17]];
const U = Math.atan2(-.354, .935), V = U - Math.PI / 2;
/** cars that stand there: kind, x, z, way, colour */
const CARS = [['sedan', 329.4, -18.6, V, '#8e9398'], ['suv', 325.4, -14.8, V + Math.PI, '#23262b'], ['hatch', 323.6, -9.4, V, '#6d1f24'], ['sedan', 339.6, 9.6, V + .08, '#7e1c22'], ['suv', 331.8, 19.4, V + Math.PI, '#d9dbdc'], ['pickup', 346.6, 13.6, V, '#1d3557'], ['sedan', 343.4, 24.4, U, '#c9cccf'], ['van', 329, 27.8, U + Math.PI, '#eceded'], ['suv', 378.4, -3.4, V, '#33363b'], ['sedan', 372.4, -5.6, V + Math.PI, '#a9adb1'], ['sedan', 376.4, 5.2, V, '#59606a'], ['hatch', 370.8, 3.8, V, '#284a3a']];
/** places where the trees stand close, almost a small wood: x, z, radius */
const WOOD = [[278, -20, 9], [300, -9, 9], [366, 20, 10], [379, 25, 8], [370, -64, 9], [382, -57, 9], [373, -52, 7], [401, -55, 7], [392, -42, 7], [414, -46, 8], [440, -14, 13], [452, -28, 12], [397, -31, 6], [330, 36, 6], [340, 40, 8], [438, -36, 10]];
const hit = (P, x, z) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) k = !k; return k; };
/** right after the map is read: paints the lots into it and plants the trees */
export function plots(W) {
  const w = W.w, T = W.T, [x0, x1, y0, y1] = w.b, sx = w.tw / (x1 - x0), sz = w.th / (y1 - y0), at = (x, z) => W.type(x, z);
  for (const P of PAVED) { const X = P.map(p => p[0]), Z = P.map(p => p[1]); for (let v = Math.floor((y1 + Math.min(...Z)) * sz); v <= (y1 + Math.max(...Z)) * sz; v++) for (let u = Math.floor((Math.min(...X) - x0) * sx); u <= (Math.max(...X) - x0) * sx; u++) { const i = v * w.tw + u; if ((T[i] === 0 || T[i] === 6) && hit(P, x0 + (u + .5) / sx, (v + .5) / sz - y1)) T[i] = 7; } }
  // small paved front yards along Ash Street, a few green ones between them
  for (const [i, [a, z]] of ROAD.slice(0, -1).entries()) { const [e, g] = ROAD[i + 1], L = Math.hypot(e - a, g - z), dx = (e - a) / L, dz = (g - z) / L; for (let q = 0; q < L; q += .5) for (const k of [-1, 1]) { if (hash(Math.floor((a + dx * q) / 9.5), k + 3) < .26) continue; for (let d = 5.5; d < 13; d += .5) { const x = a + dx * q - dz * d * k, y = z + dz * q + dx * d * k, u = Math.floor((x - x0) * sx), v = Math.floor((y1 + y) * sz), j = v * w.tw + u; if (T[j] === 0) T[j] = 7; } } }
  const r = rng(7741), old = new Set(), key = (x, z, s) => Math.floor(x / s) + ',' + Math.floor(z / s); for (const q of w.trees) if (q) { const x = q[0] / 10, z = -q[1] / 10; if (Math.hypot(x - C0[0], z - C0[1]) < RD + 20) old.add(key(x, z, 6)); }
  const free = (x, z, d) => { for (const [a, e] of [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d], [d * .7, d * .7], [-d * .7, d * .7], [d * .7, -d * .7], [-d * .7, -d * .7]]) { const t = at(x + a, z + e); if (t !== 0 && t !== 6) return false; } return true; }, put = (x, z, d, s) => { if (old.has(key(x, z, 6)) || !free(x, z, d)) return; old.add(key(x, z, 6)); const k = r(); w.trees.push([Math.round(x * 10), Math.round(-z * 10), k < .42 ? 0 : k < .66 ? 1 : k < .95 ? 2 : 3, Math.round(s * (.8 + r() * .45))]); };
  for (const [x, z, R] of WOOD) for (const _ of A(R * R / 12)) { const a = r() * 6.283, d = Math.sqrt(r()) * R; put(x + Math.cos(a) * d, z + Math.sin(a) * d, 1.6, 92); }
  for (let x = C0[0] - RD; x < C0[0] + RD; x += 9) for (let z = C0[1] - RD; z < C0[1] + RD; z += 9) { const X = x + r() * 8, Z = z + r() * 8, D = Math.hypot(X - C0[0], Z - C0[1]); if (D < RD && r() < .5 * clamp(1.6 - D / RD, 0, 1) + .12) put(X, Z, 2.6, 80); }
}
/** the cars on the lots */
export function stand(G) { let i = 0; for (const [t, x, z, ry, color] of CARS) { const id = 'lt' + i++; if (G.items.all.has(id) || G.edit?.base?.[id]?.gone) continue; G.items.place(id, t, x, z, ry, color); } }
