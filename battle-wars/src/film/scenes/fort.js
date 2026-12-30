// Out past the moon, where no map goes: a dark little world, and a light in its tallest mountain.
import * as THREE from 'three';
import { Stage, V3, clamp, lerp, smoothstep } from '../stage.js';
import { Powers } from '../power.js';
import { buildSpace, earth, theMoon } from '../sets/space.js';
import { planetBall } from '../sets/nowhere.js';
import { pod } from '../sets/prison.js';
import { bind } from './hq1.js';
import { hash } from '../../util.js';
import * as T from '../two.js';
const S_ = Math.sin, C_ = Math.cos;
export default async function (film) {
  const st = await Stage.open(film, 'fort', { mood: 'moon', keyAz: 0.7, front: 0, room: null }), W = buildSpace(film); film.useEnv(film.capture(V3(0, 0, 0))); st.fog = null; st.look = { exposure: 1.15, bloom: 0.12 }; void W;
  const { cam, sfx } = bind(st), fx = new Powers(film, st, { max: 3200, smoke: 700 }), add = T.add(film), D = 13.5; film.far = 2600;
  const e = add(earth(26)), m = add(theMoon(7)); e.position.set(-34, 9, -96); m.position.set(16, 6, -70);
  // the world that is not on any map: dark, cracked, with one violet light
  const NP = V3(0, -6, -330), draw = (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a2a58'); g.addColorStop(0.5, '#5a3f86'); g.addColorStop(1, '#2a1c44'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { const x = hash(i) * w, y = hash(i * 3 + 1) * h, r = 4 + 34 * hash(i * 7) ** 2; c.fillStyle = `rgba(20,10,40,${0.1 + 0.25 * hash(i * 5)})`; c.beginPath(); c.ellipse(x, y, r * 1.6, r, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(190,150,230,0.16)'; c.lineWidth = 2; c.stroke(); } c.strokeStyle = '#c060ff'; c.shadowColor = '#c060ff'; c.shadowBlur = 14; for (let i = 0; i < 12; i++) { let x = hash(i * 11) * w, y = h * (0.25 + 0.5 * hash(i * 13)); c.lineWidth = 2.4; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (hash(i * 17 + k) - 0.4) * 46; y += (hash(i * 19 + k) - 0.5) * 40; c.lineTo(x, y); } c.stroke(); } c.shadowBlur = 0; }, p = add(planetBall(40, draw, { ring: true, glow: 1.15 })); p.position.copy(NP);
  const rocks = Array.from({ length: 26 }, (_, i) => { const g = new THREE.IcosahedronGeometry(0.5 + 1.7 * hash(i * 3), 2), q = g.attributes.position; for (let k = 0; k < q.count; k++) { const v = V3(q.getX(k), q.getY(k), q.getZ(k)), f = 0.72 + 0.5 * hash(Math.round(v.x * 9) + Math.round(v.y * 13) * 7 + Math.round(v.z * 11) * 3 + i); q.setXYZ(k, v.x * f * 1.3, v.y * f, v.z * f); } g.computeVertexNormals(); const o = add(T.prop_((s) => s.add(g, T.rock_(0x7a6a98)))); o.position.set((hash(i * 5) - 0.5) * 66, (hash(i * 7) - 0.5) * 34 - 2, -150 - 140 * hash(i * 11)); if (Math.abs(o.position.x) < 7) o.position.x += 13; return o; });
  st.on((t) => { e.rotation.y = 0.3 + t * 0.012; m.rotation.y = t * 0.02; p.rotation.set(0.25, t * 0.02, 0.18); rocks.forEach((o, i) => { o.rotation.set(t * 0.12 * (1 + hash(i)), t * 0.17 + i, i); }); });
  // his little ship brings the cage home: a dark dart with a violet tail
  const sh = add(pod()), at = (t) => V3(lerp(3.4, 0.6, smoothstep(0, 9, t)) + 1.2 * S_(t * 0.7), 1.2 + 0.7 * S_(t * 0.9 + 1), -14 - 21.5 * t); sh.scale.setScalar(1.15); st.on((t) => { sh.position.copy(at(t)); sh.rotation.set(-1.2, 0.2 * S_(t), 0.25 * S_(t * 0.7)); sh.updateMatrixWorld(true); }); T.trail(fx, 0, D + 1, (t) => at(t).add(V3(0, 0.4, 1.6)), { col: T.VIO, n: 150, life: 0.5, r: 0.16, w: 0.45, i: 3 });
  st.fade(0, 0.9, 'black', -1).music(0.1, 'mystery_star').amb(0, 'wind', 400, 0.18); sfx(0.3, 'ship_go', { g: 0.7 }); sfx(6.5, 'hum_low', { g: 0.8 }); sfx(8.6, 'thunder_far', { g: 0.5 });
  st.shot(0, { type: 'cam', p: [0, 3, 6], q: [0, 1, -20], fov: 48, deep: true, ap: 0.8, nearOK: false, ease: 'linear', path: (t, e_, S) => { const a = at(t), k = smoothstep(1.5, 8, t); S.pos.set(lerp(-3.5, 0.5, k), lerp(3.4, 1.8, k), lerp(7, a.z + 17, smoothstep(0, 3.2, t))); S.look.set(lerp(a.x - 6, NP.x, k), lerp(a.y + 1.5, -3, k), a.z - lerp(6, 60, k)); S.focus = 18; } });
  // over the mountain: the light in the top
  const t2 = 9.0; fx.on(t2 - 3, 1e6, (t) => { const q = V3(5, 8, -291), k = smoothstep(t2 - 3, t2, t); fx.pts.add(q, 9 + S_(t * 3), T.VIO, 0.35 * k); fx.pts.add(q, 3, [1.6, 0.9, 2], 0.9 * k); }); void C_; void clamp;
  st.fade(D - 1.0, 0.95); st.end(D); return st;
}
