// After the credits: a night flight through Battle City, and up and away to the north.
import { Stage, V3, lerp, smoothstep } from '../stage.js';
import buildRoofs from '../sets/roofs.js';
import { SKIES } from '../sets/sky.js';
import { Snow } from '../snow.js';
import { bind } from './hq1.js';
const S_ = Math.sin, C_ = Math.cos;
export default async function (film) {
  const st = await Stage.open(film, 'city', { mood: 'street', keyAz: -0.6, front: 0, room: null }), H = await buildRoofs(film); film.useEnv(film.capture(V3(0, 34, -160))); st.fog = H.fog; st.look = { exposure: 1.14, bloom: 0.11 };
  const { cam, sfx } = bind(st), O = { deep: true, ap: 1, nearOK: false, room: null, hand: 0.02 }, P = (s) => V3(2.4 * S_(0.75 * s + 0.4), 33 + 1.3 * S_(1.1 * s), -262 + 34 * s); new Snow(film, st, { n: 900, size: 0.012, box: [16, 10, 16], wind: [0, 0, -6] });
  st.fade(0, 0.35, 'black', -1).music(0.05, 'flight_city').amb(0, 'wind', 400, 0.5); sfx(0.1, 'whoosh', { g: 0.8 }); for (const t of [1.6, 2.9, 4.3, 5.6]) sfx(t, 'whoosh_s', { g: 0.45 });
  cam(0, [0, 33, -262], [0, 33, -200], 60, { ...O, focus: 40, path: (t, e, S) => { const s = 0.05 + t * 1.02; S.pos.copy(P(s)); S.look.copy(P(s + 0.85)); S.roll = 0.2 * C_(0.75 * s + 0.75); S.focus = 40; } });
  const c1 = 6.5, D = 12.4, mD = V3(...SKIES.xmas.moon).normalize(); sfx(c1, 'whoosh', { g: 0.7 }); sfx(c1 + 3.2, 'star_hum', { g: 0.3 });
  cam(c1, [-22, 40, -62], [-22, 42, 0], 56, { ...O, focus: 60, path: (t, e, S) => { const x = t - c1, k = smoothstep(1.4, 5.6, x); S.pos.set(-22 + 2.2 * S_(x * 0.7), 41.5 + 1.2 * S_(x * 0.9 + 1) + 2.4 * k * x, -64 + 17 * x - 1.2 * k * x * x); const a = S.pos.clone().add(V3(1.6 * C_(x * 0.7), 0.5, 20)), m = S.pos.clone().addScaledVector(mD, 20); S.look.copy(a).lerp(m, k * 0.86); S.roll = 0.1 * C_(x * 0.7) * (1 - k); S.focus = 60; } });
  st.fade(D - 0.45, 0.45, 'black'); st.end(D); void lerp; return st;
}
