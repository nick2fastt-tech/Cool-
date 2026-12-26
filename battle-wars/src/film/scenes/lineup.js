// a line-up to look at new people
import { Stage, V3 } from '../stage.js';
import { A } from '../actor.js';
import buildPole from '../sets/pole.js';
export default async function (film) {
  const st = await Stage.open(film, 'lineup', { mood: 'night', keyAz: 0.6, front: 0, room: null }), W = await buildPole(film); film.useEnv(film.capture(V3(0, 1.8, 2))); st.fog = W.fog; st.look = { exposure: 1.12, bloom: 0.1 };
  const s = st.cast('soul', 0, 3, 0.15), g0 = st.cast('g0', -1.25, 2.6, 0.3), g1 = st.cast('g1', 1.3, 2.6, -0.3), p = st.cast('pip', -2.3, 3.4, 0.3), e1 = st.cast('e1', 2.3, 3.4, -0.2), e2 = st.cast('e2', 3.0, 3.1, -0.4);
  s.face(-9, 'crazy').arms(-9, { ...A.open, p: [0.42, 0.1, 0.3], g: 'open' }, { ...A.openHi, p: [0.4, 0.4, 0.2] }, { f: 30 }); g0.face(-9, 'mad'); g1.face(-9, 'crazy'); p.face(-9, 'excited'); e1.face(-9, 'happy'); e2.face(-9, 'grin'); st.on((t, S) => S.pl.push({ p: V3(0, 3.2, 5.5), c: 0xffe0d0, i: 1.3, r: 9 }));
  const o = { deep: true, ap: 2, nearOK: false, room: null }; st.cam(0, [0.2, 1.7, 8.6], [0.2, 1.15, 3], 34, o); st.cam(1, [0.5, 1.9, 4.6], [0, 1.82, 3], 34, o); st.cam(2, [-1.7, 1.5, 5.0], [-1.8, 1.2, 3], 40, o); st.cam(3, [2.7, 1.2, 5.2], [2.4, 0.95, 3.2], 34, o); st.cam(4, [0, 2.2, -1.6], [0, 1.4, 3], 40, o); st.end(5); return st;
}
