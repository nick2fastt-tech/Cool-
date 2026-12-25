// Try-out room for props in the sky: ?k=sleigh&cams=x,y,z,tx,ty,tz,fov|...
import * as THREE from 'three';
import { rig } from '../rig.js';
import { buildSky, SKIES } from '../sets/sky.js';
import * as SL from '../sets/sleigh.js';
import { person } from '../cast.js';
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export default async function (film, o) {
  const w = buildSky(film, o.sky ?? 'predawn', { city: o.city ? {} : null, cloudY: +(o.cy ?? -22), clouds: o.nocl ? false : true, cityY: +(o.cty ?? -120) }); w.set(0); film.useEnv(film.capture(V3(0, 3, 0))); const items = (o.k ?? 'sleigh').split(','); let sl = null, act = [];
  for (const k of items) { const t = performance.now(); if (k === 'sleigh') { sl = SL.buildSleigh(); film.scene.add(sl); } if (k === 'saucer') { const s = SL.saucer(1); s.position.set(+(o.sx ?? 5), 2, 0); film.scene.add(s); } if (k === 'mother') { const s = SL.saucer(16, { crew: false, lights: 40, tile: 0.4, seg: 128 }); s.position.set(0, 34, 0); film.scene.add(s); const b = SL.beam(2.4, 4.6, 28, 0x40ff80); b.position.set(0, 29, 0); film.scene.add(b); b.userData.set(0, 1); } if (k === 'castle') { const s = SL.castle(); s.position.set(0, 0, +(o.cz ?? 90)); film.scene.add(s); } if (k === 'star') { const s = SL.midnightStar(0.3); s.position.set(0, 1.4, 0); s.userData.set(0, 1); film.scene.add(s); } let n = 0; film.scene.traverse((m) => { if (m.isMesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 * (m.count ?? 1); }); console.log('#', k, Math.round(performance.now() - t), 'ms, total triangles', Math.round(n)); }
  if (o.crew) { for (const [id, x, r] of [['juniper', SL.SEAT.x, 0], ['santa', -0.42, 0]]) { const a = person(id); a.join(film); a.take(-9, [x, SL.SEAT.y, SL.SEAT.rows[r], 0]); a.sit(-9, SL.SEAT.h, { now: true, back: 0.12 }); a.look(-9, 'cam', 0.6); a.wind = (t) => V3(0, 0.01, -0.07); act.push(a); } }
  const cams = (o.cams ?? '4,2.4,6,0,1.1,0,40').split('|').map((c) => c.split(',').map(Number));
  return { dur: cams.length, update(tj, fresh) { const c = cams[Math.min(cams.length - 1, Math.max(0, Math.floor(tj + 0.01)))]; sl?.userData.api.set(tj, 1, 1, true); const S = { pos: V3(c[0], c[1], c[2]), look: V3(c[3], c[4], c[5]), fov: c[6] ?? 45, focus: V3(c[0], c[1], c[2]).distanceTo(V3(c[3], c[4], c[5])), ap: 4, deep: !!o.deep, at: V3(0, 1, 0), shadow: 3.6, env: 1, bloom: 0.09, exposure: +(o.ex ?? 1), fog: w.fog }; rig(S, o.mood ?? 'moon', { side: +(o.side ?? 1), up: 0.5 }); for (const h of act) { h.cam = S.pos; h.frame(tj, fresh, tj); h.P.setLod(1); } S.track = () => []; return S; } };
}
