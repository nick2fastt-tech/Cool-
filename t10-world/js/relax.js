// At home: people take off their shoes and socks one by one, put them next to the sofa and rest their feet.
import { THREE, V3, clamp, rng, hash } from './util.js';
import { patch } from './mat.js';
import { poseOf } from './ragdoll.js';
import { oneSide } from './feet.js';
const R = Math.random, rr = (a, b) => a + R() * (b - a), UPV = V3(0, 1, 0), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), v0 = V3(), SPOT = [.315, .47], /* two kinds of shoes have a sock built in: the same colour comes out of them */ SOCK = { sneakers: '#e9e9e5', dress: '#1f2024' };
/** movement: how long, when it is off the foot, when it is on the floor, which side, what */
const STEP = { offR: [2.7, 1.42, 2.25, -1, 'shoe'], sockR: [2.4, .95, 1.7, -1, 'sock'], offL: [2.7, 1.42, 2.25, 1, 'shoe'], sockL: [2.4, .95, 1.7, 1, 'sock'] };
/** worn without socks */
export const NOSOCK = /^flats$/;
const HOME = /^(living|bed|kitchen|bath|dining|hall|study|kids|den)$/;
// ------------------------------------------------------------------ a shoe or a sock without a foot in it
const GEO = new Map(), MAT = new Map();
/** drops the pieces that reach higher than a shoe does */
function noSock(I, p, top) { const w = p.wd, u = new Map(), f = x => { while (u.has(x) && u.get(x) !== x) x = u.get(x); return x; }; for (let i = 0; i < I.length; i += 3) { const a = f(w[I[i]]), b = f(w[I[i + 1]]), c = f(w[I[i + 2]]); u.set(a, a); u.set(b, a); u.set(f(c), a); } const hi = new Map(); for (const i of I) { const r = f(w[i]); hi.set(r, Math.max(hi.get(r) ?? -9, p.p[i * 3 + 1])); } const o = []; for (let i = 0; i < I.length; i += 3) if (hi.get(f(w[I[i]])) < top) o.push(I[i], I[i + 1], I[i + 2]); return o; }
function piece(G, t, name, side) {
  const H = G.H, k = name + t.sex + side, col = name === 'socks' ? t.sock || '#ececea' : t.shoeCol || '#ffffff'; let g = GEO.get(k);
  if (!g) { const p = H.part(name, t, {}); if (!p) return null; const J = H.meta.joints[t.sex].base[side > 0 ? 16 : 20], I = noSock(oneSide(p.idx[1], i => p.p[i * 3], side), p, H.meta.joints[t.sex].floor + .16), mp = new Map(), P = [], N = [], U = [], X = []; for (const i of I) { let j = mp.get(i); if (j === undefined) { mp.set(i, j = mp.size); P.push(p.p[i * 3] - J[0], p.p[i * 3 + 1] - J[1], p.p[i * 3 + 2] - J[2]); N.push(p.n[i * 3], p.n[i * 3 + 1], p.n[i * 3 + 2]); U.push(p.uv[i * 2] / 32767, p.uv[i * 2 + 1] / 32767); } X.push(j); }
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(X); g.computeBoundingBox(); g.computeBoundingSphere(); GEO.set(k, g); }
  let m = MAT.get(name + col); if (!m) { m = patch(new THREE.MeshStandardMaterial({ map: H.tx(name, 256), color: col, roughness: .85, side: THREE.DoubleSide }), { key: 'pair', snow: 0, wet: .3 }); MAT.set(name + col, m); }
  const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.userData.sock = name === 'socks'; o.userData.side = side; return o;
}
const list = [];
function add(G, n, name, side) { const m = piece(G, n.t, name, side); if (!m) return null; const k = n.body.k * n.body.root.scale.x; m.userData.k = k; m.scale.setScalar(k); G.scene.add(m); const o = { m, u: n.room || null, n, name, side }; list.push(o); if (list.length > 40) drop(list[0]); return o; }
const drop = o => { const i = list.indexOf(o); if (i >= 0) list.splice(i, 1); o.m.removeFromParent(); };
const onRug = (G, x, z) => G.items.near(x, z, 1.5, e => e.type === 'round rug').some(e => { const c = Math.cos(e.ry), d = Math.sin(e.ry), u = x - e.x, v = z - e.z, s = e.s || 1; return Math.abs(u * c - v * d) < 1.15 * s && Math.abs(u * d + v * c) < .8 * s; });
const floorOf = (n, x, z) => { if (n.room) return n.room.I.y0 + n.room.F.y + (onRug(n.C.G, x, z) ? .009 : 0); const y = n.seat ? n.seat.y - (n.seat.up ?? .46) : n.p.y, g = n.C.G.phys.ground(x, z, y + .3, .5); return Math.abs(g - y) < .5 ? g : y; };
/** where it ends up on the floor */
function rest(n, o, q, p) {
  const r = rng(hash(n.t.seed | 0, o.side * 3 + (o.m.userData.sock ? 7 : 1)) * 1e6 | 0), s = n.body.root.scale.x, sk = o.m.userData.sock, x = o.side * (SPOT[0] + (sk ? .115 : 0)) * s, z = (SPOT[1] + (sk ? -.02 : 0)) * s, c = Math.cos(n.ry), d = Math.sin(n.ry), b = o.m.geometry.boundingBox, k = o.m.userData.k; q.setFromAxisAngle(UPV, n.ry + r.range(-.5, .5)); if (sk) q.multiply(qa.setFromAxisAngle(V3(0, 0, 1), Math.PI / 2 * o.side)); p.set(n.p.x + x * c + z * d, 0, n.p.z - x * d + z * c); p.y = floorOf(n, p.x, p.z) + (sk ? Math.max(-b.min.x, b.max.x) * k * .2 + .004 : -b.min.y * k);
}
const flat = (o, w) => { if (o.m.userData.sock) o.m.scale.set(o.m.userData.k * (1 - .8 * w), o.m.userData.k * (1 - .15 * w), o.m.userData.k); };
/** shoes and socks that were taken off before you came */
export function beside(G, n) { const t = n.t, s = t.shoes0; if (!s || s === 'socks') return; for (const side of [-1, 1]) for (const w of t.shoes || NOSOCK.test(s) ? [s] : [s, 'socks']) { const o = add(G, n, w, side); if (o) { rest(n, o, o.m.quaternion, o.m.position); flat(o, 1); } } }
/** they are put on again, or the person is gone */
export function putBack(n) { for (const o of [...list]) if (o.n === n) drop(o); }
export function tidy(G) { for (const o of [...list]) if (o.u ? o.u.I !== G.rooms.I || !o.u.ppl : Math.hypot(o.m.position.x - G.player.p.x, o.m.position.z - G.player.p.z) > 70) drop(o); }
// ------------------------------------------------------------------ doing it
/** somebody who sits starts to take off shoes and socks. all: socks too. after: seconds until they begin */
export function unwind(n, all = true, after = 0) {
  const t = n.t; if (n.state !== 'sit' || !n.seat || n.seat.lie || t.cr || n.zombie || n.rx) return false; const sh = t.shoes && t.shoes !== 'socks', ns = NOSOCK.test(t.shoes || '') && !t.player, sk = all && !t.player && !ns && (t.shoes !== ''); if (sh) { t.shoes0 = t.shoes; if (SOCK[t.shoes]) t.sock = SOCK[t.shoes]; } const q = [after]; for (const s of ['R', 'L']) { if (sh) q.push('off' + s); if (sk) q.push('sock' + s); } n.rx = { q, i: 0, on: 0, h: null, fall: [], ns }; return true;
}
const world = (n, S, j, v) => { const r = n.body.root, k = n.body.k * r.scale.x; return v.set(S.p[j * 3] * k, S.p[j * 3 + 1] * k, S.p[j * 3 + 2] * k).applyQuaternion(qa.setFromEuler(r.rotation)).add(r.position); };
export function relax(n, dt, G) {
  const X = n.rx, b = n.body, t = n.t; if (!X) return; if (n.state !== 'sit' || !n.seat || n.hp <= 0) return stop(n); const s = X.q[X.i];
  if (s === undefined) { n.seat.clip = 'relax'; n.rx = null; if (n.room) (n.room.bare ||= new Map()).set(n.pid, t.shoes); return; }
  if (typeof s === 'number') { X.w = (X.w || 0) + dt; if (s) n.seat.clip = X.w > s - .5 ? 'situp' : n.seat.clip; if (X.w >= s) X.i++; return; }
  const [T, a, z, side, what] = STEP[s]; n.seat.clip = s; if (b.anim.a?.name !== s) return; const at = b.anim.at;
  if (X.on === 0 && at >= a) { X.on = 1; const name = what === 'shoe' ? t.shoes0 : 'socks', o = add(G, n, name, side); const w1 = what === 'shoe' && !X.ns ? 'socks' : ''; if (side < 0) t.fr = w1; else { t.shoes = w1; if (t.fr === t.shoes) delete t.fr; } n.redress(); if (o) { const S = poseOf(b), j = side > 0 ? 16 : 20; o.p0 = world(n, S, j, V3()); o.q0 = new THREE.Quaternion().setFromEuler(b.root.rotation).multiply(qb.fromArray(S.q, j * 4)).normalize(); o.h0 = world(n, S, side > 0 ? 9 : 13, V3()); o.q1 = new THREE.Quaternion(); o.p1 = V3(); rest(n, o, o.q1, o.p1); o.m.position.copy(o.p0); o.m.quaternion.copy(o.q0); X.h = o; } G.audio?.cloth?.(n.p); }
  const o = X.h; if (o) { const k = clamp((at - a) / (z - a)), w = clamp((k - .45) / .55), e = w * w * (3 - 2 * w), S = poseOf(b); world(n, S, side > 0 ? 9 : 13, v0).sub(o.h0).add(o.p0); o.m.position.lerpVectors(v0, o.p1, e); if (o.m.position.y < o.p1.y) o.m.position.y = o.p1.y; o.m.quaternion.slerpQuaternions(o.q0, o.q1, clamp(k * 1.25 - .15)); flat(o, clamp(k * 1.4)); if (k >= 1) { if (what === 'shoe') G.audio?.thud(.12, o.p1); X.h = null; } }
  if (at >= T - .04) { X.i++; X.on = 0; X.h = null; }
}
/** got up in the middle of it */
export function stop(n) { const X = n.rx, t = n.t; if (!X) return; n.rx = null; if (X.h) { X.h.m.position.copy(X.h.p1); X.h.m.quaternion.copy(X.h.q1); flat(X.h, 1); } if (t.fr !== undefined) { t.shoes = t.fr; delete t.fr; n.redress(); } }
/** what somebody in this room wears on their feet. gives what happens next: 'rest', 'soon' or nothing */
export function atHome(t, st, room, un, pid) {
  if (t.shoes === '' && t.shoes0) return st === 'sit' ? 'rest' : ''; const r = rng(hash(t.seed | 0, 77) * 1e6 | 0), a = r(), was = un.bare?.get(pid), off = w => { if (!t.shoes || t.shoes === 'socks') return; t.shoes0 = t.shoes; if (SOCK[t.shoes]) t.sock = SOCK[t.shoes]; t.shoes = NOSOCK.test(t.shoes0) && !t.player ? '' : w; t.dirt = r() * .14; }; if (st === 'lie') { off(a < .6 ? '' : 'socks'); return ''; } if (!HOME.test(room.k)) return ''; if (was !== undefined) { off(was); return 'rest'; }
  if (st === 'sit') { if (a < .26) { off(''); return 'rest'; } if (a < .42) { off('socks'); return 'rest'; } return a < .86 ? 'soon' : ''; } if (a < .38) off(''); else if (a < .62) off('socks'); return '';
}
