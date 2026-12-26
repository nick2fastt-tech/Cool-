// The song opening, first picture: from the moon down to the roofs of Battle City. Nobody talks until the song is done.
import { Stage, V3, lerp, smoothstep } from '../stage.js';
import { buildSky } from '../sets/sky.js';
import { Snow } from '../snow.js';
export const CUT = [0, 131, 442, 519, 987]; // frame numbers where the four parts of the opening begin and end (on the beat)
export default async function (film) {
  const st = await Stage.open(film, 'op1', { mood: 'moon' }), D = (CUT[1] - CUT[0]) / 24, w = buildSky(film, 'night', { city: { k: 0.95, glow: 3.1, roofs: true }, clouds: false, cityY: -120, moonR: 74, fog: 0.0042 }); film.useEnv(film.capture(V3(0, -20, 0))); st.fog = w.fog; st.look = { exposure: 1.05, bloom: 0.1 };
  new Snow(film, st, { n: 1700, y0: -999, k: 0.8, size: 0.01, box: [18, 11, 18], wind: [0.5, 0, 0.2] }); st.on((t) => w.set(0, 0, null, -120));
  st.fade(0, 1.6, 'black', -1); const yaw0 = Math.atan2(-0.42, 0.78);
  st.shot(0, { type: 'cam', p: [0, -30, -70], q: [0, -30, 0], fov: 44, deep: true, ap: 5, focus: 60, path: (t) => { const e = smoothstep(0.2, 1.06, t / D), y = lerp(yaw0 * 0.62, 0, e), p = lerp(0.3, -0.36, e), pos = V3(lerp(-6, 0, e), lerp(-34, -76, e), lerp(-120, 0, t / D)); return { pos, look: pos.clone().add(V3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)).multiplyScalar(10)) }; } });
  st.end(D); return st;
}
