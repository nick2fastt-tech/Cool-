// Flying in Sleigh One: the sleigh stays where it is, the world goes past, banks, climbs and falls.
import * as THREE from 'three';
import { buildSky } from './sets/sky.js';
import { buildSleigh, SEAT } from './sets/sleigh.js';
import { A } from './actor.js';
import { clamp } from '../util.js';
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), S = Math.sin;
// value between keys [t, v, 'step'?], eased
export const keyed = (K, t) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) { const a = K[i - 1], b = K[i]; if (t < b[0]) { if (b[2] === 'step') return a[1]; const x = (t - a[0]) / Math.max(1e-6, b[0] - a[0]), e = b[2] === 'lin' ? x : b[2] === 'in' ? x * x : x * x * (3 - 2 * x); return a[1] + (b[1] - a[1]) * e; } } return K[K.length - 1][1]; };
// distance covered: the exact integral of the eased speed
const odo = (K, t) => { let s = 0; if (t <= K[0][0]) return (t - K[0][0]) * K[0][1]; for (let i = 1; i < K.length; i++) { const a = K[i - 1], b = K[i], d = Math.max(1e-6, b[0] - a[0]), x = clamp((t - a[0]) / d); if (b[2] === 'step') s += a[1] * d * x; else s += d * (a[1] * x + (b[1] - a[1]) * (x * x * x - x * x * x * x / 2)); if (t < b[0]) return s; } const l = K[K.length - 1]; return s + (t - l[0]) * l[1]; };
export function ride(film, st, o = {}) {
  const w = buildSky(film, o.sky ?? 'night', { cloudY: -26, cityY: -170, ...o }), sl = buildSleigh(), api = sl.userData.api; film.scene.add(sl);
  const R = { w, sl, api, spd: [[0, o.speed ?? 36]], roll: [[0, 0]], pitch: [[0, 0]], power: [[0, 1]], thrust: [[0, 1]], alt: [[0, o.cloudY ?? -26]], land: [[0, o.cityY ?? -170]], steer: [[0, 0]], yaw: [[0, 0]], wisp: [[0, 1]], sway: [[0, 1]], star: () => true, odo: (t) => odo(R.spd, t), crew: {} };
  st.fog = w.fog; const q = new THREE.Quaternion();
  st.on((t, S_, fresh, shot) => {
    const k = keyed(R.sway, t), r = keyed(R.roll, t) + k * (0.034 * S(t * 0.83) + 0.018 * S(t * 1.9 + 1)), p = keyed(R.pitch, t) + k * (0.02 * S(t * 0.61 + 2) + 0.012 * S(t * 1.53)); w.W.rotation.set(p, keyed(R.yaw, t), -r); w.set(odo(R.spd, t), keyed(R.wisp, t), keyed(R.alt, t), keyed(R.land, t));
    if (shot.ext) { q.setFromEuler(new THREE.Euler(p, 0, -r)); S_.pos.applyQuaternion(q); S_.look.applyQuaternion(q); S_.roll += r; }
    api.set(t, keyed(R.power, t), keyed(R.thrust, t), R.star(t)); api.wheel.rotation.z = keyed(R.steer, t) + k * 0.12 * S(t * 0.83 + 0.4);
  });
  // seat people: row 0 front, x to the side (+ is their left); h: height of the cushion
  R.seat = (id, x, row, c = {}) => { const a = st.cast(id, x, SEAT.rows[row] + (c.dz ?? 0), c.yaw ?? 0, { y: SEAT.y, here: c.here }); a.sit(-9, c.h ?? SEAT.h, { now: true, back: c.back ?? 0.14, lean: c.lean ?? -0.05, L: c.L, R: c.R }); if (c.L || c.R) a.rest = [c.L ?? 'knee', c.R ?? 'knee']; a.wind = (t) => { const v = keyed(R.spd, t) / 36; return V3(0, R.lift ? R.lift(t) : 0.006, -0.05 * Math.min(1.8, v)); }; R.crew[id] = a; return a; };
  R.pilot = () => { const g = R.seat('juniper', SEAT.x, 0, { dz: 0.2, h: 0.5, L: 'wheel', R: 'wheel' }); return g; };
  return R;
}
export { SEAT, A };
