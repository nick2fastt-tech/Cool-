// The song opening: Christmas shopping on main street, one well-aimed snowball, and a kid who has found THE teddy bear.
import * as THREE from 'three';
import { Stage, V3, clamp, lerp, smoothstep, L } from '../stage.js';
import { A, B } from '../actor.js';
import buildStreet, { ROOM } from '../sets/street.js';
import { Snow } from '../snow.js';
import { Powers } from '../power.js';
import * as Pr from '../props.js';
import { prop } from '../setb.js';
import { plain } from '../mats.js';
import { carry } from './hq1.js';
import { CUT } from './op1.js';
const PI = Math.PI;
export default async function (film) {
  const st = await Stage.open(film, 'op2', { mood: 'street', keyAz: 0.8, front: 0, ...ROOM }), D = (CUT[2] - CUT[1]) / 24, B0 = await buildStreet(film, { light: 'eve' }); film.useEnv(film.capture(V3(0, 2, 6))); st.fog = B0.fog; st.look = { exposure: 1.04, bloom: 0.085 }; const { shot, cam, sfx } = { shot: st.shot.bind(st), cam: st.cam.bind(st), sfx: st.sfx.bind(st) }, fx = new Powers(film, st), H = 0.17;
  new Snow(film, st, { lamps: B0.lamps, n: 1500, skip: (x) => Math.abs(x) > 6.7 });
  // people with presents, both ways
  const cs = [[0xc01822, 0xf4ead8, 0xffc04a], [0x1c7a3c, 0xf4ead8, 0xd0202c], [0x2456c0, 0xffffff, 0xe8e8f0], [0x6a2a9a, 0xffd070, 0xffd070]], ks = ['stripe', 'dot', 'star', 'flake'], box = (n, i) => prop((s) => { let y = -0.1; for (let k = 0; k < n; k++) { const b = 0.36 - 0.06 * k; Pr.gift(s, b, b * 0.62, b * 0.9, ks[(i + k) % 4], ...cs[(i * 2 + k) % 4], [0.02 * k, y, 0], 0.25 * k); y += b * 0.62 + 0.045; } });
  const W = [[0, -5.6, 14.0, PI, -5.5, -4, 1.15, 2], [1, 5.7, -2, 0, 5.3, 13, 1.2, 0], [2, 5.2, 8.6, PI, 5.2, -9, 1.0, 2], [3, -4.9, -3, 0, -5.0, 12, 1.25, 1], [4, -5.9, 3.4, PI, -5.8, -12, 1.1, 0], [5, 5.9, -9.0, 0, 5.8, 6, 1.1, 1], [6, 0.2, -9.0, 0.1, 0.4, 8, 1.2, 0], [7, -0.5, -8.6, 0.1, -0.3, 8.4, 1.2, 0]], who = W.map(([i, x, z, y, x1, z1, v, g]) => { const a = st.cast('s' + i, x, z, y, { y: i > 5 ? 0.04 : H, here: false }); a.face(-9, i % 2 ? 'happy' : 'excited'); a.go(-0.6, [x1, z1, y], { speed: v }); a.look(-0.5, V3(x1, 1.7, z1 + (y ? -9 : 9)), 0.5); if (g) { a.arms(-9, { ...A.clasp, p: [0.13, -0.02, 0.27] }, { ...A.clasp2, p: [-0.13, -0.02, 0.27] }, { f: 30 }); a.rest = ['clasp', 'clasp2']; a.busyL = a.busyR = 1; carry(st, box(g, i), a, -9, 99, { dy: 0.1 }); } return a; }); who[6].look(0, who[7].headAt?.(2) ?? V3(0, 1.6, 0), 0.4); who[7].waving(1.2, 3.4, 'L');
  const kid = st.cast('kid', 0.9, 3.2, 0.25, { y: 0.04 }); kid.face(-9, 'excited'); kid.go(0.3, [1.7, 9.6, 0.3], { run: true, speed: 2.6 }); kid.arms(0.5, 'up', 'up', { f: 3 });
  // from the lights down to the street
  cam(0, [1.6, 6.9, 19.6], [0.1, 5.3, 4], 46, { deep: true, ap: 5, ease: 'smooth', focus: [0, 2, 0], to: { p: [0.5, 1.75, 12.6], q: [-0.35, 1.75, -4] }, nearOK: false });
  // ---- the snowball
  const a0 = (CUT[1] + 156 - CUT[1]) / 24, v = who[2]; kid.put(a0 - 0.02, 4.95, 8.35, PI, H); kid.relax(a0 - 0.02); kid.body(a0 - 0.02, 'crouch').face(a0, 'grin').look(a0, V3(5.2, 1.3, 3), 0.9); v.put(a0 - 0.02, 5.25, 5.2, PI, H); v.go(a0, [5.25, 2.2, PI], { speed: 1.0 });
  const ballM = prop((s) => s.add(Pr.ball(0.062, 18, 14), plain(0xf4f8ff, { rough: 0.95, sheen: 0xffffff }), [0, 0, 0])); film.scene.add(ballM); const t1 = a0 + 0.78, t2 = a0 + 1.2; kid.arms(a0 + 0.12, 'down', { ...A.openHi, p: [0.3, 0.4, -0.2] }, { f: 3.2 }).pose(a0 + 0.12, { ...B.up, sp: [-0.12, 0, 0], ch: [-0.1, -0.3, 0], nk: [0, 0, 0] }, { f: 3.2 }); kid.arms(t1 - 0.1, 'down', { ...A.reach, p: [0.05, 0.16, 0.42] }, { f: 5.5 }).pose(t1 - 0.1, { ...B.up, hipR: [0.25, 0, 0], sp: [0.2, 0, 0], ch: [0.12, 0.4, 0] }, { f: 5 }); let from = null; const to = () => { const h = v.headAt(t2); return h.add(V3(0.02, -0.34, 0.17)); };
  st.on((t) => { ballM.visible = t > a0 - 0.02 && t < t2; if (!ballM.visible) return; if (t < t1) { ballM.position.copy(kid.handPos('R')).add(V3(0, 0.02, 0.02)); } else { from ??= kid.headAt(t1).add(V3(-0.05, 0.12, -0.32)); const k = clamp((t - t1) / (t2 - t1)); ballM.position.copy(from).lerp(to(), k); ballM.position.y += 0.34 * 4 * k * (1 - k) * 0.5; } ballM.updateMatrixWorld(true); });
  fx.puff(t2, () => to(), { n: 26, r: 0.13, v: 1.7, up: 0.7, h: 0.06, life: 0.6, col: [0.95, 0.98, 1.1], a: 0.9 }); fx.spark(t2, () => to(), { n: 26, v: 2.4, col: [0.8, 0.85, 1], life: 0.45, r: 0.02 }); sfx(t1, 'whoosh_s'); sfx(t2, 'soft_hit'); v.pose(t2, { ...B.up, hipR: [0.2, 0, 0], sp: [0.12, 0, 0], ch: [0.16, 0, 0], nk: [-0.3, 0, 0] }, { f: 5, z: 0.5 }).pose(t2 + 0.3, B.up, { f: 2.5 }); v.face(t2 + 0.02, 'surprised'); v.turn(t2 + 0.34, 4.9, 9); v.look(t2 + 0.5, V3(4.95, 0.9, 8.4), 0.8); kid.body(t2 + 0.42, 'crouch', { f: 4 }).arms(t2 + 0.4, { ...A.mouth }, { ...A.mouth }, { f: 4 }).face(t2 + 0.3, 'excited').turn(t2 + 0.55, 6.2, 11);
  cam(a0, [6.0, 1.28, 10.35], [5.05, 1.0, 5], 38, { ap: 13, focus: [5.1, 1.1, 6], to: { p: [5.95, 1.1, 10.2], q: [4.98, 0.92, 5.4] }, show: ['kid', 's2'], hide: ['s1'], nearOK: false });
  // ---- the toy shop, seen from the inside
  const b0 = 233 / 24; kid.put(b0 - 0.02, -6.42, 18.96, -PI / 2, H); kid.body(b0 - 0.02, B.up, { f: 30 }).arms(b0 - 0.02, { ...A.push, p: [0.17, 0.06, 0.3] }, { ...A.push, p: [0.17, 0.06, 0.3] }, { f: 30 }); kid.rest = ['push', 'push']; kid.face(b0 - 0.02, 'surprised').face(b0 + 0.9, 'excited').look(b0 - 0.02, V3(-7.44, 1.0, 18.95), 0.95); kid.hop(b0 + 1.55, 0.05, 0.26, 0.3); who[0].put(b0 - 0.1, -3.4, 21.5, PI, 0.04); who[0].go(b0, [-3.6, 15.4, PI], { speed: 1.1 }); for (const a of [who[3], who[4], v]) a.gone(b0 - 0.05, 99);
  const fogG = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), plain(0xffffff, {})); fogG.visible = false; cam(b0, [-8.28, 1.36, 19.62], [-6.5, 1.12, 18.8], 34, { ap: 16, focus: [-6.45, 1.15, 18.96], to: { p: [-8.12, 1.33, 19.5], q: [-6.5, 1.14, 18.82] }, show: ['kid'], nearOK: false, mood: 'warm', free: true });
  st.end(D); void lerp; void smoothstep; void L; void shot; return st;
}
