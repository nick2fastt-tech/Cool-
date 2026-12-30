// The title: the name of the show comes out of the storm in the colours of the heroes, then the dark breaks through under it.
import * as THREE from 'three';
import { Stage, V3, bump, clamp, lerp, smoothstep } from '../stage.js';
import { Powers, COL } from '../power.js';
import { buildSky } from '../sets/sky.js';
import { letters } from '../title.js';
import { crystals } from '../beast2.js';
import { plain, picture } from '../mats.js';
import { spring } from '../../hd/hero.js';
import { bind } from './hq1.js';
import { hash } from '../../util.js';
import * as T from '../two.js';
const PI = Math.PI, S = Math.sin, C = Math.cos;
export default async function (film) {
  const st = await Stage.open(film, 'title2', { mood: 'moon', keyAz: 0.6, front: 0, room: null }); const W = await buildSky(film, 'bleak', { clouds: true, cloudY: -7 }); st.fog = W?.fog; film.useEnv(film.capture(V3(0, 3, 6))); st.look = { exposure: 1.2, bloom: 0.14, streak: 0.09 };
  const { cam, sfx } = bind(st), fx = new Powers(film, st, { max: 5200, smoke: 1100 });
  const steel = { face: picture(32, 256, (c, w, h) => { const g = c.createLinearGradient(0, h, 0, 0); g.addColorStop(0, '#8a5a10'); g.addColorStop(0.3, '#ffb41e'); g.addColorStop(0.44, '#fff3b0'); g.addColorStop(0.5, '#e09a18'); g.addColorStop(0.8, '#ffe07a'); g.addColorStop(1, '#fff0b8'); c.fillStyle = g; c.fillRect(0, 0, w, h); }, { glow: 1.15 }), side: plain(0x141838, { rough: 0.25, metal: 0.6, coat: 1 }), depth: 0.42 }, dark = { face: plain(0xf0d8ff, { rough: 0.12, coat: 1, glow: 1.35, glowC: 0xc060ff }), side: plain(0x2a0a4a, { rough: 0.2, coat: 1, glow: 0.6, glowC: 0x8020e0 }), depth: 0.16 };
  const big = letters('BATTLE WARS', 2.55, steel), s1 = letters("SOUL STEALER'S", 1.12, dark), s2 = letters('ANNIHILATION', 1.5, dark), G = new THREE.Group(); G.add(big, s1, s2); film.scene.add(G);
  const cr = [[-7.4, -1.2, -0.9, 1.5, 0.35], [7.5, -1.1, -1.0, 1.6, -0.35], [-5.3, -1.9, -0.6, 1.1, 0.18], [5.5, -1.9, -0.6, 1.15, -0.2], [-2.4, -2.3, -1.0, 0.9, 0.05], [2.6, -2.3, -1.0, 0.95, -0.08], [0.2, -2.6, -1.3, 1.1, 0]].map(([x, y, z, k, r], i) => { const o = crystals(i + 3, k * 1.25); o.position.set(x, y, z); o.rotation.z = r; film.scene.add(o); return o; });
  const t2 = 8.4, D = 17.2, hues = [T.POW.aaron, T.POW.flare, T.POW.eric, T.POW.leon, T.POW.greg];
  st.fade(0, 0.6, 'black', -1).music(0.05, 'title').amb(0, 'wind', 400, 0.3); cam(0, [-3.0, 0.6, 14.2], [0, 1.9, 0], 38, { deep: true, ap: 0.6, ease: 'out', to: { p: [0.2, 1.2, 11.9], q: [0, 0.95, 0] } });
  // five lights race in and light the letters
  hues.forEach((col, k) => { const a = (t) => { const x = clamp((t - 0.2 - k * 0.16) / 3.0), q = k * 1.26 + x * 7.5, r = 9.5 * (1 - x) ** 1.2 + 0.3; return V3(lerp(0, -5.6 + k * 2.8, x ** 3) + C(q) * r, 2.2 + S(q * 1.3) * r * 0.42 * (1 - x * 0.6), S(q) * r * 0.7 + 1.2); }; T.trail(fx, 0.2 + k * 0.16, 3.2 + k * 0.16, a, { col, n: 110, life: 0.55, r: 0.17, w: 0.2, i: 3 }); fx.flash(3.2 + k * 0.16, V3(-5.6 + k * 2.8, 2.4, 1), col, 5, 6, 0.5).spark(3.2 + k * 0.16, V3(-5.6 + k * 2.8, 2.2, 0.8), { col, n: 40, v: 5, life: 0.8, r: 0.06, g: 3 }); sfx(0.2 + k * 0.16, 'whoosh_s', { g: 0.4 }); });
  st.on((t) => { big.userData.list.forEach((p, i) => { const s = spring(t - 2.7 - i * 0.075, 1.5, 0.55), h = bump(t, t2, t2 + 0.4, 0.1); p.position.y = lerp(-9, 1.75, s) + 0.04 * S(t * 1.1 + i * 0.6); p.rotation.set(lerp(-1.4, 0, s), 0.04 * S(t * 0.8 + i), 0.05 * h * S(i * 5 + t * 40)); p.scale.setScalar(t < 2.6 ? 0.001 : 1 + 0.05 * h); });
    [[s1, 0.42, t2 + 0.05, 0.035], [s2, -1.32, t2 + 0.75, 0.04]].forEach(([w, y, t0, d]) => w.userData.list.forEach((p, i) => { const s = spring(t - t0 - i * d, 2.6, 0.55); p.position.y = y + 0.015 * S(t * 1.3 + i * 0.4); p.position.z = lerp(5, 0, clamp(s)); p.scale.setScalar(Math.max(0.001, s)); })); cr.forEach((o, i) => { const s = spring(t - t2 - 0.02 * i, 2.2, 0.6); o.visible = s > 0.01; o.scale.setScalar(Math.max(0.001, s)); o.updateMatrixWorld(true); }); });
  // the dark breaks through
  fx.boom(t2, V3(0, -0.6, 0.6), { k: 2.4, col: T.VIO, sn: 30, smoke: [0.12, 0.05, 0.2], sfx: 'title_hit' }).boom(t2 + 0.75, V3(0, -1.4, 0.8), { k: 1.5, col: T.MAG, sn: 20, smoke: [0.12, 0.05, 0.2] }); for (const [d, x] of [[0, -5], [0.12, 4.4], [0.3, -1.6], [0.8, 6], [0.95, -6.4], [1.6, 1.2], [3.4, -4], [5.2, 5]]) fx.bolt(t2 + d, t2 + d + 0.3, V3(x - 1.5, 12, -2), V3(x, 0.8, -0.3), { col: [1.5, 0.5, 1.9], w: 0.09, amp: 0.1, spread: 1.2 }); sfx(t2 - 0.5, 'whoosh', { g: 0.8 }); sfx(t2, 'thunder', { g: 0.9 }); sfx(t2 + 0.75, 'mega_hit', { g: 0.7 }); sfx(t2 + 3.4, 'thunder_far', { g: 0.6 }); sfx(0.4, 'title_rise', { g: 0.9 });
  T.smoke(fx, [[-8, -4, -3, 2.2], [-3, -4.5, -4, 2.4], [3, -4.5, -4, 2.4], [8, -4, -3, 2.2]], { n: 16, h: 9, a: 0.5, wind: [0.8, 0, 0], on: (t) => smoothstep(0, 1, t) }); T.embers(st, fx, 170, { box: [20, 11, 12], col: [1.5, 0.5, 1.9], t0: t2 }); T.embers(st, fx, 130, { box: [20, 11, 12], t1: t2 });
  st.on((t, Q) => { const k = smoothstep(t2, t2 + 0.2, t); (Q.pl ??= []).push({ p: V3(0, -0.8, 3.2), c: 0xb040ff, i: 6 * k * (0.85 + 0.15 * S(t * 7)), r: 10 }, { p: V3(-6, 4, 5), c: 0xffb060, i: 3.4 * smoothstep(3, 4, t), r: 12 }); }); st.fade(D - 1.0, 0.95); st.end(D); void COL; return st;
}
