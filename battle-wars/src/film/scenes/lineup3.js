// to look at the big new things of the second film
import { Stage, V3 } from '../stage.js';
import buildPole from '../sets/pole.js';
import { Powers } from '../power.js';
import { Behemoth, Horse, Door, track, bomber, crystalBomb, crystals } from '../beast2.js';
export default async function (film) {
  const st = await Stage.open(film, 'lineup3', { mood: 'night', keyAz: 0.6, front: 0, room: null }), W = await buildPole(film); film.useEnv(film.capture(V3(0, 1.8, 2))); st.fog = W.fog; st.look = { exposure: 1.12, bloom: 0.12 };
  const fx = new Powers(film, st, { max: 4200, smoke: 900 }), a = st.cast('leon', 2.5, 8, 0.1, { suit: 2 }), f = st.cast('fred', 7, 7, 0.4), b = new Behemoth(film, st, fx), h = new Horse(film, st, fx), d = new Door(film, st, fx, 'blue'), d2 = new Door(film, st, fx, 'red'); void a; void f;
  const tr = track([[-10, 0.9, -6], [-7, 1.0, -9], [-3, 1.0, -7], [-4, 1.2, -2], [-1.5, 1.5, 1.5], [-0.8, 2.6, 3.2], [-0.2, 2.9, 4.6]]); b.act(-9, (t) => ({ at: (s) => tr.at(s), s: tr.len, jaw: t < 1 ? 0.15 : 0.8, legs: 'stand', look: V3(2.4, 1.4, 9) }));
  h.act(-9, (t) => ({ p: V3(5.4, 0, 6.6), yaw: 0.5, run: t > 4 && t < 5 ? 1 : 0, ph: t * 9, rear: t > 5 ? 0.9 : 0 })); d.open(-2, 20, [8.4, 1.5, 5.4], 1.35, { yaw: 0.4 }); d2.open(-2, 20, [-8, 2, 3], 1.8, { yaw: 0.6 });
  const pl = bomber(); pl.position.set(0, 7.2, -9); pl.rotation.set(0.35, 0.5, 0.1); film.scene.add(pl); const cb = crystalBomb(); cb.position.set(4, 1.2, 9); film.scene.add(cb); const cy = crystals(2, 1); cy.position.set(0.6, 0, 8.6); film.scene.add(cy);
  const o = { deep: true, ap: 2, nearOK: false, room: null }; st.cam(0, [2, 2.6, 15], [-1.5, 1.9, 2], 46, o); st.cam(1, [2.0, 2.2, 7.4], [-0.3, 2.7, 4.4], 36, { ...o, hide: ['leon'] }); st.cam(2, [-9, 4.5, 6], [-3, 1.2, -2], 48, o); st.cam(3, [7.2, 1.7, 11.5], [6, 1.15, 6.6], 38, o); st.cam(4, [8.8, 1.6, 9.8], [5.8, 1.1, 6.6], 40, o); st.cam(5, [8.0, 1.9, 11.0], [5.8, 1.4, 6.6], 44, o); st.cam(6, [0, 4.5, 12], [0, 7, -9], 50, o); st.cam(7, [3.6, 1.6, 12], [2.6, 1, 8.6], 40, o); st.end(8); return st;
}
