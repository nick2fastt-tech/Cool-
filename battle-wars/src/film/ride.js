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
  const w0 = buildSky(film, o.sky ?? 'night', { cloudY: -26, cityY: -170, ...o }), sl = buildSleigh(), api = sl.userData.api; film.scene.add(sl);
  const R = { w: w0, ws: [[-1e9, w0]], sl, api, spd: [[0, o.speed ?? 36]], roll: [[0, 0]], pitch: [[0, 0]], power: [[0, 1]], thrust: [[0, 1]], alt: [[0, o.cloudY ?? -26]], land: [[0, o.cityY ?? -170]], steer: [[0, 0]], yaw: [[0, 0]], wisp: [[0, 1]], sway: [[0, 1]], star: () => true, odo: (t) => odo(R.spd, t), crew: {} };
  // from time t on the sleigh flies somewhere else
  R.addSky = (t, kind, c = {}) => { const v = buildSky(film, kind, { cloudY: -26, cityY: -170, ...c }); R.ws.push([t, v]); v.show(false); return v; };
  st.fog = w0.fog; const q = new THREE.Quaternion();
  // how the world leans round the sleigh, and where a point of the sky is as seen from the sleigh
  R.tilt = (t) => { const k = keyed(R.sway, t); return [keyed(R.pitch, t) + k * (0.02 * S(t * 0.61 + 2) + 0.012 * S(t * 1.53)), keyed(R.yaw, t), -(keyed(R.roll, t) + k * (0.034 * S(t * 0.83) + 0.018 * S(t * 1.9 + 1)))]; };
  R.out = (v, t) => v.clone().applyEuler(new THREE.Euler(...R.tilt(t)));
  st.on((t, S_, fresh, shot) => {
    let w = w0; if (R.ws.length > 1) { for (const [a, v] of R.ws) if ((shot.t ?? t) >= a - 1e-6) w = v; for (const [, v] of R.ws) v.show(v === w); S_.fog = w.fog; }
    const k = keyed(R.sway, t), r = keyed(R.roll, t) + k * (0.034 * S(t * 0.83) + 0.018 * S(t * 1.9 + 1)), p = keyed(R.pitch, t) + k * (0.02 * S(t * 0.61 + 2) + 0.012 * S(t * 1.53)); w.W.rotation.set(p, keyed(R.yaw, t), -r); w.set(odo(R.spd, t), keyed(R.wisp, t), keyed(R.alt, t), keyed(R.land, t));
    if (shot.ext) { q.setFromEuler(new THREE.Euler(p, 0, -r)); S_.pos.applyQuaternion(q); S_.look.applyQuaternion(q); S_.roll += r; }
    api.set(t, keyed(R.power, t), keyed(R.thrust, t), R.star(t)); api.wheel.rotation.z = keyed(R.steer, t) + k * 0.12 * S(t * 0.83 + 0.4);
  });
  // seat people: row 0 front, x to the side (+ is their left); h: height of the cushion
  R.seat = (id, x, row, c = {}) => { const a = st.cast(id, x, SEAT.rows[row] + (c.dz ?? 0), c.yaw ?? 0, { y: SEAT.y, here: c.here, ...(c.suit ? { suit: c.suit } : {}) }); a.sit(-9, c.h ?? SEAT.h, { now: true, back: c.back ?? 0.14, lean: c.lean ?? -0.05, L: c.L, R: c.R }); if (c.L || c.R) a.rest = [c.L ?? 'knee', c.R ?? 'knee']; a.wind = (t) => { const v = keyed(R.spd, t) / 36; return V3(0, R.lift ? R.lift(t) : 0.006, -0.05 * Math.min(1.8, v)); }; R.crew[id] = a; return a; };
  R.pilot = () => { const g = R.seat('juniper', SEAT.x, 0, { dz: 0.2, h: 0.5, L: 'wheel', R: 'wheel' }); return g; };
  return R;
}
// the sleigh standing (or moving) in a place: at(t) -> [x, y, z, yaw, pitch, roll]
export function park(film, st, at, o = {}) {
  const sl = buildSleigh(), api = sl.userData.api; film.scene.add(sl); (st.fars ??= []).push({ obj: sl, at: () => sl.position.clone().add(V3(0, 0.9, 0)) }); const R = { sl, api, at, power: [[0, 0]], thrust: [[0, 0]], steer: [[0, 0]], star: o.star ?? (() => false), show: o.show ?? (() => true) };
  st.on((t) => { const p = R.at(t); sl.visible = R.show(t); if (!sl.visible) return; sl.position.set(p[0], p[1], p[2]); sl.rotation.set(p[4] ?? 0, p[3] ?? 0, p[5] ?? 0, 'YXZ'); sl.updateMatrixWorld(true); api.set(t, keyed(R.power, t), keyed(R.thrust, t), R.star(t)); api.wheel.rotation.z = keyed(R.steer, t); });
  const e = new THREE.Euler(0, 0, 0, 'YXZ'); R.w = (x, y, z, t = 0) => { const p = R.at(t); e.set(p[4] ?? 0, p[3] ?? 0, p[5] ?? 0); return V3(x, y, z).applyEuler(e).add(V3(p[0], p[1], p[2])); };
  R.sit = (a, t, x, row, c = {}) => { const z = SEAT.rows[row] + (c.dz ?? 0), h = c.h ?? SEAT.h, f0 = a.flyF, p = R.w(x, SEAT.y, z, t); a.place(t, p.x, p.z, R.at(t)[3] ?? 0, p.y); a.fly((q, w) => { if (q < t - 1e-6 || q >= (c.t1 ?? 1e9)) return f0 ? f0(q, w) ?? w : w; const v = R.w(x, SEAT.y, z, q); return [v.x, v.y, v.z, R.at(q)[3] ?? 0]; }); if (c.t1) a.airs?.length; a.sit(t, h, { now: true, back: c.back ?? 0.14, lean: c.lean ?? -0.05, L: c.L, R: c.R }); if (c.L || c.R) a.rest = [c.L ?? 'knee', c.R ?? 'knee']; return a; };
  return R;
}
// where everybody sits in Sleigh One: [x, row, options]
export const CREW = { juniper: [SEAT.x, 0, { dz: 0.2, h: 0.5, L: 'wheel', R: 'wheel' }], greg: [-0.42, 0, { L: 'clasp', R: 'clasp2' }], eric: [0.27, 1, { h: 0.5 }], blip: [-0.11, 1, { h: 0.56, back: 0.05 }], flare: [-0.54, 1, { h: 0.44 }], aaron: [0.55, 2, { h: 0.6 }], leon: [-0.42, 2, { h: 0.55 }] };
export { SEAT, A };
