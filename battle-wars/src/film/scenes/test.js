import * as THREE from 'three';
import { Hero } from '../../hd/hero.js';
import { packActor } from '../pack.js';
import { L } from '../engine.js';
import { SetB, rbox, plane, cyl, ball } from '../setb.js';
import { surface, plain } from '../mats.js';
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export default async function (film, o) {
  const s = new SetB('test'); const t0 = performance.now();
  s.add(plane(12, 12, 0.2), surface('planks', { size: 2, coat: 1, color: 0x8a5228 }), [0, 0, 0], [-Math.PI / 2, 0, 0]);
  s.box(12, 4, 0.2, surface('plaster', { size: 2, color: 0x4a6a7a }), [0, 2, -4]); s.box(1.2, 0.9, 0.6, surface('wood', { size: 1, coat: 1 }), [-2.2, 0.45, -2.6], [0, 0.3, 0], { r: 0.03 }); s.add(ball(0.35, 40, 30), plain(0xc01822, { rough: 0.25, coat: 1 }), [2, 0.35, -2]);
  s.add(ball(0.12, 24, 16), plain(0xffffff, { glow: 14, glowC: 0xffb060 }), [-2.2, 1.35, -2.6], [0, 0, 0], 1, { noBlock: true }); s.lamp({ p: [-2.2, 1.35, -2.6], c: 0xffb060, i: 2.2, r: 0.12 }); s.lamp({ type: 1, p: [2.5, 3.6, 0], u: [1, 0, 0], v: [0, 0, 1], c: 0xbfd4ff, i: 5, range: 14 }); s.sky = { u: [0.03, 0.04, 0.07], d: [0.02, 0.02, 0.02], em: 1.5 };
  await s.finish(film.scene); const t1 = performance.now(); console.log('# set', Math.round(t1 - t0), 'ms', JSON.stringify(s.stats));
  film.useEnv(film.capture(V3(0, 1.1, 0))); const ids = (o.who ?? 'aaron,flare,eric,leon,greg').split(','), hs = ids.map((id, i) => { const a = performance.now(), h = new Hero(id), b = performance.now(); h.P = packActor(h.root); film.scene.add(h.root, h.P.holder); h.take(-9, [(i - (ids.length - 1) / 2) * 0.72, 0, (i % 2) * -0.3, 0]); h.face(0.2, 'happy').say(0.5, 2.4, 'We are Battle Wars and this is a test'); console.log('# hero', id, Math.round(b - a), 'ms build', Math.round(performance.now() - b), 'ms pack', h.P.packs.length, 'pieces', h.P.keep.length, 'live'); return h; });
  const lod = +(o.lod ?? 0), S = { pos: V3(0, 1.25, +(o.d ?? 3.6)), look: V3(+(o.x ?? 0), +(o.y ?? 0.95), 0), fov: +(o.fov ?? 30), focus: +(o.d ?? 3.6), ap: 34, at: V3(0, 0.8, 0), shadow: 2.2, key: { dir: [0.75, 0.75, 0.85], color: 0xffd9b0, i: 2.1, soft: 0.06 }, fill: { dir: [-0.8, 0.2, 0.7], color: 0x7f9cff, i: 0.28 }, rimL: { dir: [-0.8, 0.5, -0.9], color: 0x86b0ff, i: 1.8 }, rimR: { dir: [0.9, 0.35, -0.9], color: 0xffb070, i: 1.6 }, env: 1.1, bloom: 0.07 };
  return { dur: 5, update(tj, fresh) { for (const h of hs) { h.cam = S.pos; h.frame(tj, fresh, tj); h.P.setLod(lod); } S.track = () => hs.flatMap((h) => [h.b.J.headC.getWorldPosition(V3()), h.handPos('L'), h.handPos('R')]); return S; } };
}
