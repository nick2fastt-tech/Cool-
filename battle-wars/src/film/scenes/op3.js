// The song opening: the night before Santa Day, and one small hero who cannot sleep.
import { Stage, V3, bump, lerp, smoothstep } from '../stage.js';
import { A } from '../actor.js';
import buildHQ from '../sets/hq.js';
import { Snow } from '../snow.js';
import { Powers } from '../power.js';
import * as Tm from '../things.js';
import { CUT } from './op1.js';
const PI = Math.PI, S_ = Math.sin;
export default async function (film) {
  const st = await Stage.open(film, 'op3', { mood: 'moon', front: PI, keyAz: PI - 0.75, room: null }), D = (CUT[3] - CUT[2]) / 24; await buildHQ(film, { mess: 'full', light: 'night' }); film.useEnv(film.capture(V3(0.3, 1.5, -2.6))); st.look = { exposure: 1.12, bloom: 0.1 }; const fx = new Powers(film, st);
  const eric = st.cast('eric', 0.12, -4.2, PI), flare = st.cast('flare', 1.15, -0.62, -0.05), box = Tm.mysteryBox(); film.scene.add(box);
  flare.sit(-8, 0.5, { now: true, back: 0.46, lean: -0.34, L: { ...A.low, p: [0.3, -0.2, 0.14], f: [0.2, -0.6, 0.7], n: [0, 0.8, 0.4], g: 'relaxed' }, R: { ...A.clasp, p: [0.1, -0.12, 0.23] } }); flare.pose(-7.9, { sp: [0.02, 0, 0.05], ch: [0.06, 0, 0.05], nk: [0.02, 0, 0.16] }, { f: 30 }).face(-8, 'asleep').noBlink(-9, 12); flare.deaf = true;
  // hugging the present, breath on the glass, looking for a sleigh
  const HUG = { p: [0.02, -0.02, 0.35], f: [-0.85, 0.12, 0.45], n: [0, 0, -1], sw: 0.35, sh: 0.02, g: 'relaxed' }, H2 = { ...HUG, p: [0.03, -0.12, 0.36] }; eric.rest = [HUG, H2]; eric.busyL = eric.busyR = 1; eric.arms(-8, HUG, H2, { f: 30 }).face(-8, 'warm').look(-8, V3(1.6, 3.1, -9), 0.8).face(1.15, 'surprised').look(1.05, V3(-1.9, 3.7, -9), 0.85).face(1.75, 'excited'); eric.pose(1.1, { sp: [-0.04, 0, 0], ch: [-0.05, 0, 0] }, { f: 4 }); for (const k of [2.0, 2.4035]) eric.hop(k, 0.05, 0.3);
  st.on((t) => { const p = eric.handPos('L').lerp(eric.handPos('R'), 0.5), y = eric.placeAt(t)[3]; box.position.set(p.x, p.y - 0.02 + 0.004 * S_(t * 42), p.z + 0.13); box.rotation.set(0, y + PI + 0.1 + 0.012 * S_(t * 37), 0); });
  new Snow(film, st, { n: 900, box: [5, 4, 3.2], y0: -9, size: 0.011, wind: [0.24, 0, 0.02] });
  // a wish goes by
  const s0 = 0.95, at = (t) => { const k = (t - s0) / 0.8; return V3(lerp(3.4, -4.8, k), lerp(4.1, 3.1, k), -10); }; fx.on(s0, s0 + 1.3, (t) => { for (let i = 0; i < 26; i++) { const q = t - i * 0.012; if (q < s0 || q > s0 + 0.8) continue; fx.pts.add(at(q), 0.05 * (1 - i / 26), [1.4, 1.6, 2.2], 0.9 * (1 - i / 26)); } fx.light(V3(lerp(1.4, -1.8, (t - s0) / 0.8), 2.4, -5.8), 0xbfd8ff, 1.5 * bump(t, s0, s0 + 0.8, 0.25), 3.2); }); st.sfx(s0, 'sparkle', { g: 0.3 }); st.sfx(0, 'hum_box', { g: 0.2, d: D });
  st.cam(0, [0.24, 1.66, -6.95], [0.1, 1.3, -4.2], 35, { ap: 8, focus: [0.12, 1.2, -4.25], nearOK: false, room: null, free: true, who: 'eric', show: ['eric', 'flare'], ease: 'smooth', to: { p: [0.14, 1.5, -6.2], q: [0.1, 1.27, -4.2] } }); void smoothstep;
  st.end(D); return st;
}
