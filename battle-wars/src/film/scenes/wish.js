// After the names: the sky over Battle City wishes everybody a happy new year.
import * as THREE from 'three';
import { Stage, V3, bump, clamp, lerp, smoothstep } from '../stage.js';
import { Powers } from '../power.js';
import buildRoofs from '../sets/roofs.js';
import { letters } from '../title.js';
import { Snow } from '../snow.js';
import { plain, picture } from '../mats.js';
import { spring } from '../../hd/hero.js';
import { bind } from './hq1.js';
import { hash } from '../../util.js';
import * as T from '../two.js';
const PI = Math.PI, S = Math.sin, C = Math.cos;
export default async function (film) {
  const st = await Stage.open(film, 'wish', { mood: 'street', keyAz: -0.6, front: 0, room: null }), W = await buildRoofs(film); film.useEnv(film.capture(V3(0, 34, -160))); st.fog = W.fog; st.look = { exposure: 0.8, bloom: 0.17, streak: 0.08 };
  const { cam, sfx } = bind(st), fx = new Powers(film, st, { max: 24000, smoke: 300 }), O = V3(-22, 42.6, -64), D = 12.6, Y = 3.1; new Snow(film, st, { n: 500, size: 0.012, box: [16, 10, 16], wind: [0, 0, 0] });
  const gold = { face: picture(32, 256, (c, w, h) => { const g = c.createLinearGradient(0, h, 0, 0); g.addColorStop(0, '#a86a10'); g.addColorStop(0.3, '#ffb41e'); g.addColorStop(0.46, '#fff6c0'); g.addColorStop(0.52, '#e8a41c'); g.addColorStop(0.8, '#ffe07a'); g.addColorStop(1, '#fff4c8'); c.fillStyle = g; c.fillRect(0, 0, w, h); }, { glow: 1.75 }), side: plain(0x8a1420, { rough: 0.22, metal: 0.4, coat: 1 }), depth: 0.2 }, ice = { face: plain(0xffffff, { rough: 0.15, coat: 1, glow: 1.7, glowC: 0xd6eeff }), side: plain(0x1a3a9c, { rough: 0.22, metal: 0.4, coat: 1 }), depth: 0.2 };
  const l1 = letters('HAPPY NEW YEAR GUYS!', 1.98, ice), yr = letters('2027', 4.9, gold), G = new THREE.Group(); G.add(l1, yr); film.scene.add(G); const at = O.clone().add(V3(0, 0.9, 16)); G.position.copy(at); G.rotation.y = PI; // it faces the camera
  st.fade(0, 0.5, 'black', -1).music(0.1, 'finale').amb(0, 'wind', 400, 0.25); cam(0, O.clone().add(V3(1.6, -1.1, -2.2)).toArray(), at.clone().add(V3(0.2, 0.9, 0)).toArray(), 44, { deep: true, ap: 0.7, focus: 17, nearOK: false, room: null, hand: 0.006, ease: 'out', to: { p: O.clone().add(V3(0, 0, 0.6)).toArray(), q: at.clone().add(V3(0, 0.75, 0)).toArray() } });
  st.on((t, Q) => { l1.userData.list.forEach((p, i) => { const s = spring(t - 1.0 - i * 0.07, 1.9, 0.55); p.position.y = lerp(-8, 2.5, s) + 0.035 * S(t * 1.5 + i * 0.55); p.rotation.set(lerp(-1.2, 0, s), 0.05 * S(t * 0.9 + i), 0.02 * S(t * 1.3 + i * 0.8)); p.scale.setScalar(t < 1.0 + i * 0.07 ? 0.001 : 1); }); const h = bump(t, Y, Y + 0.5, 0.1);
    yr.userData.list.forEach((p, i) => { const s = spring(t - Y + 0.18 - i * 0.09, 2.4, 0.5); p.position.y = -1.95 + 0.05 * S(t * 1.2 + i * 0.8); p.position.z = lerp(9, 0, clamp(s, 0, 1.2)); p.rotation.set(0, 0.07 * S(t * 0.8 + i * 1.1) + (1 - clamp(s)) * 1.6, 0.03 * h * S(t * 38 + i)); p.scale.setScalar(Math.max(0.001, s) * (1 + 0.04 * Math.max(0, S(t * 5.2 - i * 0.7)) * smoothstep(Y + 0.6, Y + 1.4, t))); });
    (Q.pl ??= []).push({ p: O.clone().add(V3(5, 5, 8)), c: 0xffe0b0, i: 7 * smoothstep(0.8, 1.6, t), r: 22 }, { p: O.clone().add(V3(-6, 1, 7)), c: 0x9ac8ff, i: 5 * smoothstep(0.8, 1.6, t), r: 20 }); });
  // rockets over the roofs: everybody's colour, and the big ones with the year
  const hue = [T.POW.aaron, T.POW.flare, T.POW.eric, T.POW.leon, T.POW.greg, T.POW.prisma, T.POW.juniper], WH = [2.6, 2.5, 2.2];
  const burst = (t0, P0, R, col, o) => { const n = o.n ?? 210, d = o.d ?? 2.6, s = 0.021 * R + 0.13, sd = t0 * 97; fx.on(t0 - 0.85, t0, (t, x) => { const u = x / 0.85, y = P0.y - (1.5 * R + 6) * (1 - u) ** 1.6; for (let i = 0; i < 18; i++) fx.pts.add(V3(P0.x + 0.12 * S(i * 3 + t * 20), y - i * 0.05 * R * (1 - u) - i * 0.06, P0.z), s * (1.1 - i / 20), [2.6, 1.9, 0.9], 0.9 * (1 - i / 18)); });
    fx.on(t0, t0 + d, (t, x) => { const u = x / d, m = smoothstep(0, 0.12, u), f = (1 - u) ** 1.3; fx.pts.add(P0, R * (1.1 + 0.9 * u), [col[0] * 0.5, col[1] * 0.5, col[2] * 0.5], 0.34 * (1 - u) ** 3); if (x < 0.2) fx.pts.add(P0, R * 0.55, WH, 0.9 * (1 - x / 0.2));
      for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + sd, q = Math.sqrt(1 - y * y), core = i % 4 === 3, k = (core ? 0.5 : 0.9 + 0.1 * hash(i * 3 + sd)), c = core ? (o.two ?? WH) : col, tw = u > 0.55 ? (hash(i * 7 + Math.floor(t * 14)) > 0.4 ? 1.3 : 0.2) : 1; for (let j = 0; j < 6; j++) { const z = Math.max(0, x - j * 0.045), e = R * k * (1 - Math.exp(-2.9 * z)), g = 0.1 * R * z * z; fx.pts.add(V3(P0.x + q * S(a) * e, P0.y + y * e - g, P0.z + q * C(a) * e), s * (1 - 0.13 * j) * (1 - 0.45 * u), [lerp(WH[0], c[0] * 1.35, m), lerp(WH[1], c[1] * 1.35, m), lerp(WH[2], c[2] * 1.35, m)], f * tw * (1 - j * 0.15)); } } fx.light(P0, 0xffffff, 6 * (1 - u) ** 2, R * 6); }); };
  const FW = (t, x, y, z, r, c, o = {}) => { burst(t, O.clone().add(V3(x, y, z)), r, c, o); sfx(t, r > 13 ? 'boom' : 'crash_far', { g: r > 13 ? 0.6 : 0.4 }); if (o.w) sfx(t - 0.9, 'whistle', { g: 0.3 }); };
  FW(0.95, 13, 13, 58, 10, hue[0], { w: 1 }); FW(1.5, -17, 15, 64, 11, hue[1]); FW(2.1, 5, 20, 72, 12, hue[2], { w: 1 }); FW(2.6, -26, 9, 60, 9, hue[3]);
  FW(Y + 0.02, 0, 13, 66, 23, [2.2, 1.55, 0.5], { n: 340, two: [2.2, 0.4, 0.4], d: 3.2 }); fx.flash(Y, at.clone().add(V3(0, -0.2, -1)), [2.2, 1.7, 0.8], 6, 14, 0.5); fx.spark(Y, at.clone().add(V3(0, -0.4, -0.6)), { col: [2.2, 1.6, 0.6], n: 150, v: 9, life: 1.5, r: 0.07, g: 5 }); sfx(Y, 'title_hit', { g: 0.8 }); sfx(Y + 0.1, 'crowd_cheer', { g: 0.75 });
  for (let i = 0, t = Y + 0.75; t < D - 1.5; i++, t += 0.3 + 0.14 * hash(i * 7)) { const L_ = i % 2 ? 1 : -1; FW(t, L_ * (9 + 24 * hash(i * 3 + 1)), 7 + 15 * hash(i * 5 + 2), 56 + 26 * hash(i * 11), 9 + 7 * hash(i * 13 + 4), hue[i % 7], { two: i % 3 === 0 ? [2.1, 1.7, 0.8] : undefined, w: i % 3 === 1 }); }
  [[-27, 17, 13], [27, 18, 13], [-11, 24, 12], [12, 23, 12], [0, 27, 15]].forEach(([x, y, q], i) => FW(D - 2.75 + 0.13 * i, x, y, 66 + 3 * i, q, hue[i], { two: [2.2, 1.7, 0.7] }));
  T.embers(st, fx, 150, { box: [22, 11, 12], at, col: [2.0, 1.5, 0.6], t0: Y }); st.chorus('ny21', Y + 0.15, ['aaron', 'flare', 'eric', 'leon', 'greg', 'juniper']);
  st.fade(D - 1.1, 1.05, 'black'); st.end(D); void C; return st;
}
