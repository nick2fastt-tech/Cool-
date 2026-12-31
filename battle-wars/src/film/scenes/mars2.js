// Somebody on Mars has seen the fireworks.
import { Stage, V3, bump, clamp, lerp, smoothstep } from '../stage.js';
import { A, B } from '../actor.js';
import { Powers } from '../power.js';
import buildNowhere, { gy } from '../sets/nowhere.js';
import { saucer } from '../sets/sleigh.js';
import * as G from '../gang.js';
import * as Tm from '../things.js';
import { bind } from './hq1.js';
import * as T from '../two.js';
const PI = Math.PI, S_ = Math.sin;
export default async function (film) {
  const st = await Stage.open(film, 'mars2', { mood: 'sunrise', keyAz: 0.6, front: 0, room: null }), W = await buildNowhere(film, { mars: true }); film.useEnv(film.capture(V3(...W.env))); st.fog = W.fog; st.floor = 'snow'; st.look = { ...W.look, exposure: 1.08 };
  const { say, cam, sfx } = bind(st), fx = new Powers(film, st, { max: 5000, smoke: 500 }), add = T.add(film), qz = st.cast('quozz', 0.1, 0.9, 0), bl = st.cast('blip', 0.86, 1.62, -0.12), gang = G.troop(film, st, [[-0.9, 0.2, 0.15], [-1.7, -0.6, 0.25], [1.5, -0.3, -0.2], [2.3, -1.1, -0.3], [-2.5, -1.4, 0.3]]); for (const q of gang) q.unarmed?.push([-9, 1e9]);
  const big = add(saucer(3.4, { crew: false, lights: 26, seg: 96, under: true })), sm = [0, 1].map(() => add(saucer(1.4, { crew: false, lights: 14, seg: 60 }))); st.on((t) => { big.position.set(-5.4, gy(-5.4, -12) + 3.4 + 0.12 * S_(t * 0.9), -12); big.rotation.set(0, t * 0.35, 0); sm.forEach((s, i) => { s.position.set([6.4, 9.6][i], [5.2, 6.6][i] + 0.2 * S_(t * 1.2 + i), [-15, -20][i]); s.rotation.set(0, t * 0.6, 0); }); });
  // a call from far away: a little snow on the picture, one light that blinks
  st.amb(0, 'wind', 400, 0.3).music(0, 'quozz_march'); sfx(0, 'radio_on', { g: 0.7 }); const HI = { ...A.up, p: [0.3, 0.42, 0.2], g: 'open' }; qz.rest = ['hip', 'hip']; qz.relax(-1, 'hip', 'salute', { f: 30 }).look(-1, 'cam', 0.95).face(-1, 'happy').arms(1.5, 'hip', 'open', { f: 5 }); bl.rest = ['down', 'down']; bl.relax(-1, 'down', HI, { f: 30 }).look(-1, 'cam', 0.95).face(-1, 'excited').waving(0, 9, 'R'); gang.forEach((q, i) => { q.look(-1, 'cam', 0.9).face(-1, 'happy').arms(0.2 + 0.1 * i, 'up', 'up', { f: 5 }); for (let k = 0; k < 5; k++) q.hop(0.4 + 0.13 * i + 1.25 * k, 0.15, 0.36); });
  cam(-0.1, [0.42, 1.1, 4.1], [0.35, 1.08, 0.4], 46, { deep: true, ap: 2, focus: 'quozz', nearOK: false, hand: 0.016, to: { p: [0.4, 1.1, 3.75] } }); st.T = 0.35; say('ny15', { shot: false, look: 'cam', solo: true, g: null, fx: 'radio', face: ['excited', 'happy', 'surprised'], after: 'innocent', gap: 0.2 }); const e = st.L.ny15.t1; bl.hop?.(e - 1.2, 0.2, 0.36);
  // they have fireworks, too. Theirs go sideways.
  const f0 = e + 0.1; [[-3.4, 5.6, -16], [2.6, 6.8, -19], [5.2, 4.4, -14], [-0.6, 7.6, -22]].forEach((p, i) => { T.firework(fx, f0 + 0.34 * i, V3(...p), [[0.6, 2.2, 0.8], [2.2, 0.6, 1.8], [2.4, 1.7, 0.4], [0.5, 1.6, 2.4]][i], { n: 150, r: 3.6, seed: i + 2 }); sfx(f0 + 0.34 * i, 'crash_far', { g: 0.7 }); }); qz.look(f0 + 0.3, V3(1, 6, -8), 0.6).face(f0 + 0.3, 'surprised'); gang.forEach((q) => q.arms(f0 + 0.4, 'openHi', 'openHi', { f: 6 })); sfx(f0 + 0.5, 'crowd_cheer', { g: 0.35 }); bl.face(f0 + 0.4, 'innocent'); const E = f0 + 2.3; st.fade(E - 0.3, 0.3, 'white'); st.end(E); void PI; return st;
}
