// to look at the places of the second film: Q=set=<name>
import { Stage, V3 } from '../stage.js';
import { Powers } from '../power.js';
export default async function (film) {
  const q = new URLSearchParams(location.search).get('set') ?? 'ruin', st = await Stage.open(film, 'lineup4', { mood: { ruin: 'fire', day: 'day', nowhere: 'dusk', prison: 'alien', harbor: 'street', mars: 'sunrise', space: 'moon' }[q] ?? 'night', keyAz: 0.6, front: 0, room: null }), fx = new Powers(film, st, { max: 4200, smoke: 900 }); let W; const o = { deep: true, ap: 2, nearOK: false, room: null, focus: 12 }, c = (i, p, l, f) => st.cam(i, p, l, f, o);
  if (q === 'ruin' || q === 'day') { const m = await import('../sets/street.js'); W = await m.buildStreet(film, q === 'ruin' ? { light: 'ruin' } : { light: 'day', tree: true }); c(0, [0, 2.4, 14], [0, 3.6, -20], 52); c(1, [2.6, 2.0, -18], [-1.5, 5.4, -44], 50); c(2, [1.5, 1.7, -24], [-3.4, 2.4, 6], 48); c(3, [0, 9, 20], [0, 2, -14], 50); film.useEnv(film.capture(V3(0, 2, -18))); st.look = q === 'ruin' ? { exposure: 1.25, bloom: 0.13 } : { exposure: 1.0, bloom: 0.07 }; for (const [x, y, z, k] of W.fires) fx.fire(-1, 99, V3(x, y, z), k * 1.25, { ph: x * 3 }); st.cast('aaron', 0.4, -10, 0.2, { suit: 2 }); }
  else { const m = await import(`../sets/${q === 'mars' ? 'nowhere' : q}.js`); W = await m.default(film, { mars: q === 'mars' }); m.look(st, c, W); film.useEnv(film.capture(V3(...(W.env ?? [0, 2, 0])))); st.look = W.look ?? { exposure: 1.1, bloom: 0.1 }; st.cast('aaron', 0.4, 0, 0.2, { suit: 2 }); }
  st.fog = W.fog; st.end(4); return st;
}
