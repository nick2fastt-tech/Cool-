// Light for the actors, placed around the camera the way a film crew does it: a big soft main light from one side, a gentle
// fill from the other, and two lights from behind that draw a bright edge around hair and shoulders.
import * as THREE from 'three';
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const MOOD = {
  warm: { key: 0xffdcb4, k: 1.75, fill: 0xa8bcff, f: 0.42, rimL: 0x9cc0ff, l: 1.5, rimR: 0xffc48a, r: 1.7, env: 1.0 },
  day: { key: 0xfff0dc, k: 1.7, fill: 0xb4ccff, f: 0.5, rimL: 0xc4dcff, l: 1.7, rimR: 0xffd8a8, r: 1.5, env: 1.0 },
  night: { key: 0xffd2a0, k: 1.55, fill: 0x7f9cff, f: 0.36, rimL: 0x78a4ff, l: 2.0, rimR: 0xffb46a, r: 1.7, env: 1.0 },
  cold: { key: 0xcfe2ff, k: 1.45, fill: 0x6a84ff, f: 0.38, rimL: 0x7ac0ff, l: 2.2, rimR: 0xc79aff, r: 1.6, env: 1.0 },
  moon: { key: 0xb8ccff, k: 1.25, fill: 0x5a70d8, f: 0.34, rimL: 0x9cc4ff, l: 2.3, rimR: 0xffb070, r: 1.1, env: 1.0 },
  street: { key: 0xffcf98, k: 1.5, fill: 0x6f8cff, f: 0.42, rimL: 0x86aaff, l: 2.1, rimR: 0xffb060, r: 2.0, env: 1.0 },
  dusk: { key: 0xffc79c, k: 1.5, fill: 0x8a7ae0, f: 0.48, rimL: 0xffa060, l: 2.3, rimR: 0xff8a5a, r: 2.1, env: 1.0 },
  sunrise: { key: 0xffcf9c, k: 1.5, fill: 0x7a92ff, f: 0.5, rimL: 0x9cc0ff, l: 2.1, rimR: 0xffa468, r: 2.1, env: 1.0 },
  alien: { key: 0xe4ffd8, k: 1.4, fill: 0x8a6cff, f: 0.4, rimL: 0x5affa0, l: 2.0, rimR: 0xb480ff, r: 1.9, env: 1.0 },
  beam: { key: 0xc8ffd0, k: 1.35, fill: 0x6a78ff, f: 0.45, rimL: 0x60ffa0, l: 2.6, rimR: 0x9affc0, r: 2.4, env: 0.85 },
  fire: { key: 0xffc080, k: 1.9, fill: 0x6a84ff, f: 0.35, rimL: 0xff8a3a, l: 2.0, rimR: 0xffa050, r: 2.2, env: 1.0 },
};
// S: shot state with pos and look; side: which side of the picture the main light is on (1 right, -1 left)
export function rig(S, mood = 'warm', o = {}) {
  const m = { ...(typeof mood === 'string' ? MOOD[mood] : mood), ...o }, sd = o.side ?? 1, f = V3().subVectors(S.pos, S.look).setY(0); if (f.lengthSq() < 1e-6) f.set(0, 0, 1); f.normalize(); const r = V3(f.z, 0, -f.x), v = (a, b, y) => V3().addScaledVector(f, a).addScaledVector(r, b * sd).setY(y).normalize().toArray(), up = o.up ?? 0.52;
  S.key = { dir: v(o.front ?? 0.78, o.wrap ?? 0.62, up), color: m.key, i: m.k, soft: o.soft ?? 0.09 }; S.fill = { dir: v(0.85, -0.6, -0.08), color: m.fill, i: m.f }; const L = { dir: v(-0.8, -0.75, 0.5), color: m.rimL, i: m.l }, R = { dir: v(-0.75, 0.8, 0.42), color: m.rimR, i: m.r }; S.rimL = L; S.rimR = R; S.env = m.env; return S;
}
