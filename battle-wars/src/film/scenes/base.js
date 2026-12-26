// After the credits: the headquarters at night. Snow, lights, and nobody in a hurry.
import { Stage, V3 } from '../stage.js';
import { A } from '../actor.js';
import { Snow } from '../snow.js';
import { buildStreet } from '../sets/street.js';
import { bind } from './hq1.js';
const PI = Math.PI;
export default async function (film) {
  const st = await Stage.open(film, 'base', { mood: 'street', keyAz: 0.8, front: 0, room: null }), W = await buildStreet(film, { light: 'eve' }); film.useEnv(film.capture(V3(0, 2, -18))); st.fog = W.fog; st.look = { exposure: 1.1, bloom: 0.1 };
  const { cam, sfx } = bind(st), O = { deep: true, nearOK: false, hand: 0.01 }; new Snow(film, st, { lamps: W.lamps, n: 1700, skip: (x) => Math.abs(x) > 6.7 });
  // people on their way home
  const a = st.cast('s6', 1.05, -15.5, PI, { y: 0.04 }), b = st.cast('s0', 0.3, -15.2, PI, { y: 0.04 }), c = st.cast('s3', -2.1, -27, 0, { y: 0.04 }), kid = st.cast('kid', 2.55, -24.9, PI + 0.35, { y: 0.04 });
  a.face(-9, 'happy').go(-0.5, [1.0, -30, PI], { speed: 1.05 }); b.face(-9, 'happy').go(-0.5, [0.25, -30, PI], { speed: 1.05 }); c.face(-9, 'happy').go(-0.5, [-2.3, -8, 0], { speed: 1.15 }); kid.face(-9, 'excited').look(-9, V3(0, 14, -44), 0.9);
  st.fade(0, 1.3, 'black', -1).music(0.2, 'gentle').amb(0, 'wind', 400, 0.3); sfx(0.6, 'button_hum', { g: 0.3 }); sfx(6.4, 'sleigh_bells', { g: 0.2 });
  cam(0, [1.5, 13.7, -38.4], [0, 14.3, -43.85], 34, { ...O, ap: 2, focus: [0, 14.3, -43.8], ease: 'smooth', to: { p: [2.6, 9.2, -20.5], q: [0, 8.6, -43], fov: 44 } });
  const t1 = 5.7; kid.hop(t1 + 0.7, 0.13, 0.36).hop(t1 + 1.25, 0.13, 0.36); kid.arms(t1 + 0.5, 'up', 'up', { f: 4 }); kid.waving?.(t1 + 1.7, t1 + 4.2, 'R');
  cam(t1, [4.9, 1.35, -19.6], [0.5, 4.6, -40], 52, { ...O, ap: 2.5, focus: [2.5, 1.4, -25], to: { p: [4.1, 1.5, -21.6], q: [0.2, 6.4, -41] } });
  const e = 10.2; st.fade(e - 0.4, 0.4, 'black'); st.end(e); void A; return st;
}
