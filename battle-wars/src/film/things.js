// Things people pick up, carry, throw and open.
import * as THREE from 'three';
import { prop, rbox, plane, cyl, lathe, ball, tube, loft } from './setb.js';
import { surface, plain, picture } from './mats.js';
import * as Pr from './props.js';
import { rng, clamp, lerp } from '../util.js';
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), P = Math.PI, S = Math.sin, C = Math.cos;
export const mysteryBox = () => prop((s) => { s.at(0, -0.17, 0, 0, () => { Pr.gift(s, 0.34, 0.3, 0.32, 'star', 0x2a2a8a, 0xffd070, 0xe02030, [0, 0, 0]); for (const [x, y] of [[-0.09, 0.2], [0.09, 0.2], [-0.11, 0.09], [0.11, 0.09]]) s.add(cyl(0.013, 0.013, 0.004, 14), plain(0x05060a, { rough: 1 }), [x, y, 0.1615], [P / 2, 0, 0]); s.box(0.12, 0.07, 0.003, plain(0xfff6e0, { rough: 0.8 }), [0.1, 0.27, 0.172], [0, 0, 0.2], { r: 0.001 }); s.add(plane(0.11, 0.06), picture(256, 140, (c, w, h) => { c.fillStyle = '#fff6e0'; c.fillRect(0, 0, w, h); Pr.text(c, 'TO: ERIC ?', w / 2, h / 2, 74, '#b01820', 'Caveat'); }), [0.1, 0.27, 0.1745], [0, 0, 0.2]); }); });
export const pizzaStack = (n) => prop((s) => { const R = rng(n * 7 + 1); for (let i = 0; i < n; i++) Pr.pizzaBox(s, [(R() - 0.5) * 0.04, -0.03 + i * 0.047, (R() - 0.5) * 0.04], (R() - 0.5) * 0.5); });
export const laundry = (r, c) => prop((s) => { Pr.cloth(s, [0, -r * 0.3, 0], r, c, Math.round(r * 100)); });
// an armful of washing
export const washing = (n = 7, seed = 3) => prop((s) => { const R = rng(seed), C_ = [0x2a62d8, 0xc8402c, 0xe8e0d0, 0x3a9a5a, 0xe0a030, 0x7a3aa8, 0x1e2a5a]; for (let i = 0; i < n; i++) { const a = i * 2.4, r = i ? 0.1 : 0; Pr.cloth(s, [C(a) * r, -0.1 + i * 0.035, S(a) * r * 0.7], 0.13 + 0.05 * R(), C_[i % 7], 20 + i * 3 + seed); } });
export const sock = (c) => prop((s) => { s.at(0, 0, 0, [0, 0, 0], () => Pr.socks(s, [[-0.08, -0.03, 0, c]])); });
export const trashBag = (r) => prop((s) => { const g = new THREE.SphereGeometry(r, 36, 24), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const v = V3().fromBufferAttribute(a, i), th = Math.atan2(v.z, v.x), k = 1 + 0.05 * S(th * 9 + v.y * 16) + 0.03 * S(th * 21); a.setXYZ(i, v.x * k, v.y * 0.9 + (v.y > r * 0.75 ? (v.y - r * 0.75) * 2.2 : 0), v.z * k); } g.computeVertexNormals(); s.add(g, plain(0x14151a, { rough: 0.2, coat: 0.9 }), [0, 0, 0]); s.add(new THREE.TorusGeometry(r * 0.16, 0.012, 8, 18), plain(0xd0202c, { rough: 0.4 }), [0, r * 0.95, 0], [P / 2, 0, 0]); });
// one closet door, hinged at its outer edge; sd 1 opens to the right
export const closetDoor = (sd) => prop((s) => { const w = plain(0xe8e2d6, { rough: 0.45, coat: 0.3 }); s.box(0.045, 2.28, 0.9, w, [0, 1.15, -sd * 0.45], [0, 0, 0], { r: 0.008, te: 0.4 }); for (const [y, h] of [[0.6, 0.86], [1.68, 0.96]]) for (const q of [-1, 1]) s.box(0.012, h, 0.64, w, [q * 0.026, y, -sd * 0.45], [0, 0, 0], { r: 0.006 }); for (const q of [-1, 1]) s.add(ball(0.03, 16, 12), Pr.GOLD(), [q * 0.055, 1.05, -sd * 0.82]); });
export const mug = (c = 0xe86a2a, steam = false) => prop((s) => { Pr.mug(s, [0, -0.045, 0], c); void steam; });
