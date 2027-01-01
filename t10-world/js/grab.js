// Caught: one of the dead gets hold of an arm of somebody who runs away, or many of them hold on from all sides and the one behind tears the stomach open.
import { V3, THREE, clamp, angDiff, damp } from './util.js';
import { spots, spotAt, inBody } from './bite.js';
import { claw } from './wounds.js';
import { pose } from './undead.js';
const R = Math.random, rr = (a, z) => a + (z - a) * R(), pick = a => a[R() * a.length | 0], st = (x, a, b) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, D2 = Math.PI / 180, near3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const A = V3(), N = V3(), W = V3(), F = V3(), O = { x: 0, z: 0, ry: 0 };
/** you and the others have different names for the same things */
const face = (U, v) => v === U.G.player ? v.face : v.ry, size = (U, v) => v === U.G.player ? v.scale : v.s;
/** upper arm, lower arm and hand. 1 left, -1 right */
const ARMS = { 1: [7, 8, 9], [-1]: [11, 12, 13] }, SIDE = { L: 1, R: -1, l: 1, r: -1 };
export const CLIP = { L: ['zpull', 1], R: ['zpull', 1], B: ['zhug', 1], l: ['zeat2', .52], r: ['zeat2', .45] };
const bone = (b, i, S) => { const o = b.of, k = i * 3; return Math.hypot(o[k], o[k + 1], o[k + 2]) * b.k * S; };
const off = (b, i) => b.off && b.off[i] >= 0;
/** how many of the dead are here for this one */
export function many(U, t) { let k = 0; for (const n of U.G.crowd.list) if (n.meal === t && n.state === 'zombie' && !n.crawl && Math.hypot(n.p.x - t.p.x, n.p.z - t.p.z) < 3.6) k++; return k; }
/** where the one with this role stands: L and R at the end of an arm, B behind the back, l and r on their knees at a leg */
export function place(U, v, g, role, z, o = O) {
  const f = face(U, v), S = size(U, v), fx = Math.sin(f), fz = Math.cos(f), k = z.s; if (role === 'B') { const d = .31 * (S + k) / 2; o.x = v.p.x - fx * d; o.z = v.p.z - fz * d; o.ry = f; return o; }
  const q = SIDE[role]; if (role === 'L' || role === 'R') { const b = v.body, [, l, h] = ARMS[q], r = (bone(b, l, S) + bone(b, h, S)) * .955, a = f + (g.mode === 'mob' ? 95 : 112) * D2 * q, dx = Math.sin(a), dz = Math.cos(a), w = g.sh?.[q] || [q * .17 * S, 0], sx = v.p.x + fz * w[0] + fx * w[1], sz = v.p.z - fx * w[0] + fz * w[1], D = Math.sqrt(Math.max(.05, r * r - .045 * S * S)) + .17 * k; o.x = sx + dx * D; o.z = sz + dz * D; o.ry = Math.atan2(-dx, -dz); return o; }
  const a = f + 56 * D2 * q, d = .50 * (S + k) / 2; o.x = v.p.x + Math.sin(a) * d; o.z = v.p.z + Math.cos(a) * d; o.ry = a + Math.PI; return o;
}
/** where a zombie holds the wrist of somebody */
function wrist(U, v, z, s, o) {
  const b = v.body, S = size(U, v), q = SIDE[s.role], k = z.s, zb = z.body, fx = Math.sin(z.ry), fz = Math.cos(z.ry), i = z.bi, sh = v.p.y + (b.jp[22] - b.floor) * b.k * S - .03 * S, mh = z.p.y + ((zb.mo ? zb.mo[1] : zb.jp[16]) - zb.floor) * zb.k * k - .23 * k; let back = 0, up = 0;
  if (i) { if (i.ph === 2) { const e = st(i.t / i.T, 0, .8); back = -.025 * e; up = .012 * Math.sin(i.t * 24) * e; } else if (i.ph === 3) up = .035 * (1 - st(i.t, 0, .2)); } const t = U.t, w = Math.sin(t * 7.3 + z.nr) * .011 + Math.sin(t * 11.9 + z.nr * 2) * .007, d = .17 * k + back + w; return o.set(z.p.x + fx * d + fz * q * .145 * k, Math.min(sh, mh) + up + w * .5, z.p.z + fz * d - fx * q * .145 * k);
}
/** called by the body of the one who is held, right before it is drawn: where both wrists are now */
function hands(U, v, b) {
  const H = b.haul, m = U.meals.get(v), dt = U.dt || .016; b.body.updateWorldMatrix(true, false); const e = b.body.matrixWorld.elements; let on = 0;
  for (const k of ['l', 'r']) { const role = k === 'l' ? 'L' : 'R'; let s = null, z = null; if (m?.g) for (const [n, q] of m.l) if (q.role === role && n.eat) { z = n; s = q; } const w = H['w' + k] = clamp((H['w' + k] || 0) + (s ? dt * 6 : -dt * 4)), u = w * w * (3 - 2 * w); if (s) { wrist(U, v, z, s, W); const p = inBody(b, W.set(W.x - e[12], W.y - e[13], W.z - e[14])); H[k] = [p[0], p[1], p[2], u]; } else if (H[k]) H[k][3] = u; if (w > 0) on = 1; }
  if (!on && !m?.g) b.haul = null;
}
/** a bit of skin for the mouth of the one with this role */
export function spotFor(U, v, z, role, last) {
  const b = v.body, L = spots(b); if (!L) return null; const S = pose(b, U.t), q = SIDE[role], f = face(U, v), k = z.s, zb = z.body, d0 = (role === 'B' ? .20 : .16) * k, M = V3(z.p.x + Math.sin(z.ry) * d0, z.p.y + (role === 'l' || role === 'r' ? .80 * k : ((zb.mo ? zb.mo[1] : zb.jp[16]) - zb.floor) * zb.k * k * (role === 'B' ? .93 : .90)), z.p.z + Math.cos(z.ry) * d0); let be = null, bs = 1e9;
  for (const a of L) {
    if (off(b, a.b)) continue; const s = a.p[0] > 0 ? 1 : -1; if (role === 'B' ? a.r !== 'neck' && a.r !== 'shoulder' || z.nr % 2 !== (s > 0 ? 1 : 0) : s !== q || (role === 'l' || role === 'r' ? a.r !== 'thigh' : a.r !== 'forearm' && a.r !== 'arm')) continue; spotAt(b, S, a, A, N); /* the closer to where its mouth is and the more the skin looks to it, the better */ const dx = M.x - A.x, dy = M.y - A.y, dz = M.z - A.z, d = Math.hypot(dx, dy, dz) || 1, t = (N.x * dx + N.y * dy + N.z * dz) / d; let c = R() * .20 + (last && near3(last.p, a.p) < .035 ? .3 : 0) + d * 1.7 - t * .55;
    if (role === 'B') c += -(N.x * -Math.sin(f) + N.z * -Math.cos(f)) * .3 - N.y * .2 + (a.r === 'neck' ? -.12 : Math.abs(a.p[0]) > .15 ? .5 : 0); else if (role !== 'l' && role !== 'r' && N.y < -.25) c += 1;
    if (c < bs) { bs = c; be = a; }
  } return be;
}
/** which skin the one with this role may bite */
export const may = (role, r) => role === 'B' ? r === 'neck' || r === 'shoulder' : role === 'l' || role === 'r' ? r === 'thigh' : r === 'forearm' || r === 'arm';
function begin(U, t, n) {
  const f = face(U, t), a = Math.atan2(n.p.x - t.p.x, n.p.z - t.p.z), b = t.body; let q = Math.sin(a - f) > 0 ? 1 : -1; if (b.hold) q = 1; if (off(b, ARMS[q][1])) q = -q; const g = { mode: 'arm', q, t: 0, str: 0, ry: a - q * 112 * D2, yank: .6, vx: 0, vz: 0, v: 0 }; if (many(U, t) >= 5) mob(U, t, g); return g;
}
/** too many: now they come from all sides */
function mob(U, t, g) {
  g.mode = 'mob'; g.ry = face(U, t); g.yank = 0; const G = U.G, m = U.meals.get(t); const Z = G.crowd.list.filter(n => n.meal === t && n.state === 'zombie' && !n.crawl && !m?.l.get(n)?.role && Math.hypot(n.p.x - t.p.x, n.p.z - t.p.z) < 3.6), best = a => { let bs = 99, k = -1; Z.forEach((n, i) => { const e = Math.abs(angDiff(a, Math.atan2(n.p.x - t.p.x, n.p.z - t.p.z))) + Math.hypot(n.p.x - t.p.x, n.p.z - t.p.z) * .25; if (e < bs) { bs = e; k = i; } }); return k < 0 ? null : Z.splice(k, 1)[0]; }, H = new Set(m ? [...m.l.values()].map(s => s.role) : []), be = H.has('B') ? null : best(g.ry + Math.PI); g.re = {};
  /* the one who is closest to your back gets it. are both arms still free, you are torn around until your back is there */
  if (be) { g.re.B = be; if (!H.has('L') && !H.has('R')) g.ry = Math.atan2(t.p.x - be.p.x, t.p.z - be.p.z); } for (const r of ['L', 'R']) if (!H.has(r) && !off(t.body, ARMS[SIDE[r]][1])) g.re[r] = best(g.ry + 95 * D2 * SIDE[r]);
   if (m) for (const [z, s] of [...m.l]) if (!s.role) { U.drop(z); m.l.delete(z); z.sq = 0; } if (t === G.player) { if (G.guns.cur) G.guns.bare(); if (G.hands.it) G.hands.put(); }
}
/** the way to a place at somebody who stands: around the others, not through them */
export function around(n, s, t) {
  const an = Math.atan2(n.p.x - t.p.x, n.p.z - t.p.z), d = angDiff(an, Math.atan2(s.x - t.p.x, s.z - t.p.z)), e = Math.abs(d), R = 1.42 * (n.s + (t.s || 1)) / 2; if (e < .6) return null; if (e < 2.4 || !s.way) s.way = d > 0 ? 1 : -1; const a = an + s.way * Math.min(.75, d * s.way < 0 ? 6.283 - e : e); return [t.p.x + Math.sin(a) * R, t.p.z + Math.cos(a) * R];
}
/** a place for one more. null: it finds one like always, false: there is none */
export function role(U, n, t, m) {
  const S = size(U, t), b = t.body; if (S > 1.35 || S < .75 || t.t?.cr || !b.of || !b.mo) return null; if (n.crawl || n.s > 1.35 || n.s < .75 || n.t.cr) return m.g?.mode === 'mob' ? false : null; if (!m.g && off(b, 8) && off(b, 12)) return null; const g = m.g ||= begin(U, t, n); if (g.mode === 'arm' && many(U, t) >= 5) mob(U, t, g);
  /* how far it is: around the others when the place is on another side */
  const far = (z, o) => { const x = z.p.x - t.p.x, y = z.p.z - t.p.z, e = Math.abs(angDiff(Math.atan2(x, y), Math.atan2(o.x - t.p.x, o.z - t.p.z))); return e < .6 ? Math.hypot(z.p.x - o.x, z.p.z - o.z) : (e - .6) * 1.42 + Math.abs(Math.hypot(x, y) - 1.42) + .9; }; let be = null, bs = 1e9;
  for (const r of g.mode === 'mob' ? ['B', 'L', 'R', 'l', 'r'] : [g.q > 0 ? 'L' : 'R']) {
    let h = null; for (const [z, s] of m.l) if (s.role === r) h = z; if (h && (h.eat || g.mode !== 'mob') || r === 'L' && off(b, 8) || r === 'R' && off(b, 12) || r === 'l' && off(b, 14) || r === 'r' && off(b, 18)) continue; const z = g.t < 1.2 ? g.re?.[r] : null; if (!h && z && z !== n && z.meal === t && z.state === 'zombie' && !z.gone) continue;
    const k = far(n, place(U, t, g, r, n)); if (h && k + .7 > far(h, place(U, t, g, r, h))) continue; /* somebody who stands much closer takes the place over */ const c = k + (z === n ? -5 : r === 'B' ? -.7 : r === 'l' || r === 'r' ? 1.7 : 0); if (c < bs) { bs = c; be = r; }
  }
  if (be) for (const [z, s] of [...m.l]) if (s.role === be && z !== n) { U.drop(z); m.l.delete(z); z.sq = .4; }
  if (!be) return g.mode === 'mob' ? false : null; const a = spotFor(U, t, n, be); if (!a) return null; const o = place(U, t, g, be, n); return { a, x: o.x, z: o.z, ry: o.ry, up: true, near7: R() < .5, role: be };
}
/** it has somebody */
export function seize(U, n, t) {
  const G = U.G, P = G.player, me = t === P, m = U.meals.get(t) || { l: new Map(), t: 0 }; U.meals.set(t, m); const s = role(U, n, t, m); if (!s) return false; U.take(n, t, m, s); n.eat = true; n.bi = null; n.lu = null; n.body.overlay(null); const g = m.g; if (me) { P.hp = 1; P.grab = g; g.px = P.p.x; g.pz = P.p.z; g.vx = P.v.x * .62; g.vz = P.v.z * .62; P.act = null; P.shake = Math.max(P.shake, .5); P.pose = null; }
  U.sound(n, 'snarl'); G.audio?.voice(t, g.mode === 'mob' ? 'scream' : 'ow'); t.body.flinch?.(V3(n.p.x - t.p.x, 0, n.p.z - t.p.z).normalize(), .8); return true;
}
/** eyes wide open with fear, pressed together when it hurts, and a mouth that screams */
function scared(b, dt, t) { const f = b.pain ||= { v: .6, e: 0, j: 0 }; if (b.t.cr) return; f.v = Math.max(0, f.v - dt * .75); const k = st(f.v, .15, .75), e = -.32 + 1.12 * k * (.86 + .14 * Math.sin(t * 23)), j = .035 + .30 * k * (.8 + .2 * Math.sin(t * 17)) + .035 * Math.max(0, Math.sin(t * 5.2)); f.e += (e - f.e) * Math.min(1, dt * 14); f.j += (j - f.j) * Math.min(1, dt * 12); b.lid(clamp(f.e, -.35, .95)); b.jaw(f.j); b.face(-.55 - .45 * k); }
const calmFace = (b, j = 0) => { if (!b?.pain) return; b.pain = null; b.jaw(j); b.face(0); };
export const ouch = b => { if (b.pain) b.pain.v = 1; };
/** how somebody moves who is held */
export function struggle(U, v, dt) {
  const m = U.meals.get(v), g = m?.g, b = v.body; if (!g) return false; g.t += dt; if (g.mode === 'arm' && many(U, v) >= 5) mob(U, v, g); b.overlay(null);
  if (g.yank > 0) { if (g.yank === .6) b.play(g.q > 0 ? 'yankL' : 'yankR', .07, 1, true); g.yank = Math.max(0, g.yank - dt); } else if (g.mode === 'mob') b.play(g.open ? 'mob2' : 'mob', g.open ? .6 : .3, 1.05); else b.play(g.q > 0 ? 'armL' : 'armR', .14, 1 + .25 * g.str); b.haul ||= { go: B => hands(U, v, B) }; scared(b, dt, U.t);
  /* where both shoulders are on average: how far away somebody stands who holds a wrist */
  if (b.of && b.jp) { const S = pose(b, U.t), k = b.k * size(U, v), e = 1 - Math.exp(-dt * (g.sh ? 1.6 : 99)), L = g.sh ||= {}; for (const q of [1, -1]) { const i = ARMS[q][0] * 3, w = L[q] ||= [q * .17, 0]; w[0] += (S.p[i] * k - w[0]) * e; w[1] += (S.p[i + 2] * k - w[1]) * e; } } return true;
}
/** you are held: every frame instead of walking */
export function caught(U, P, dt) {
  const G = U.G, m = U.meals.get(P), g = m?.g, b = P.body, M = P.move; if (!g || P.god || P.fly || P.invisible || P.car || P.bus || P.seat || Math.hypot(P.p.x - g.px, P.p.z - g.pz) > 1.5 || !U.on || U.safe) { letgo(U, P); return false; }
  let z0 = null, k = 0; for (const [z, s] of m.l) if (s.role && z.eat && z.state === 'zombie') { k++; if (s.role === 'L' || s.role === 'R') z0 ||= z; } g.no = k ? 0 : (g.no || 0) + dt; if (g.no > .5) { letgo(U, P); return false; } if (g.win) { release(U, P); return false; }
  let mx = M.x, my = M.y, ml = Math.hypot(mx, my), ax = 0, az = 0, aw = 0; if (ml > 1) { mx /= ml; my /= ml; ml = 1; } const sn = Math.sin(P.cy), cs = Math.cos(P.cy), dx = sn * my + cs * mx, dz = -cs * my + sn * mx, big = g.mode === 'mob'; if (z0) { ax = P.p.x - z0.p.x; az = P.p.z - z0.p.z; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; aw = ml > .3 ? Math.max(0, dx * ax + dz * az) : 0; } if (M.up) { M.up = false; tap(U); }
  g.str = clamp(g.str + dt * (aw > .2 ? (big ? .05 : .22) * aw : big ? -.12 : -.09)); g.v = damp(g.v, big || g.yank > 0 ? 0 : aw * .62 * (.45 + .55 * Math.sin(g.t * 7.4)), 8, dt); const e = Math.exp(-dt * 7); g.vx *= e; g.vz *= e;
  const q = V3(P.p.x + (ax * g.v + g.vx) * dt, P.p.y, P.p.z + (az * g.v + g.vz) * dt); if (!P.ghost) G.phys.push(q, .27 * P.scale, P.h); P.p.x = g.px = q.x; P.p.z = g.pz = q.z; P.p.y = damp(P.p.y, G.phys.ground(P.p.x, P.p.z, P.p.y + .1, .5), 14, dt); P.v.set(0, 0, 0); P.air = 0; P.act = null; P.hurtT = Math.max(P.hurtT || 0, 4); P.face += angDiff(P.face, g.ry) * (1 - Math.exp(-dt * (g.yank > 0 ? 10 : 4))); P.ry = P.face; struggle(U, P, dt);
  /* so many that nothing helps: the view goes around to the front */
  /* through your own eyes: your head is torn around to whoever has your arm. with many, you look down at your own stomach */
  if (P.first && !g.cam) { if (P.soft && Math.abs(P.soft[0]) > .002) g.cam = 1; else { const low = big && g.t > 2.2, w = Math.min(1, g.t * 1.6), a = low ? Math.PI - P.face : z0 ? Math.atan2(z0.p.x - P.p.x, P.p.z - z0.p.z) : P.cy, k = 1 - Math.exp(-dt * 6.5 * w); P.cy += angDiff(P.cy, a) * k; P.cp += ((low ? .95 + .10 * Math.sin(g.t * 5) : .16 + .06 * Math.sin(g.t * 7)) - P.cp) * k * .7; } }
  if (big && !P.first && !g.cam) { if (P.soft && Math.abs(P.soft[0]) > .002) g.cam = 1; else { const w = P.face + 38 * D2 * (g.q || 1), a = Math.atan2(-Math.sin(w), Math.cos(w)); P.cy += angDiff(P.cy, a) * (1 - Math.exp(-dt * 1.9)); P.cp = damp(P.cp, .10, 1.9, dt); } }
  const r = b.root; r.position.copy(P.p); r.rotation.set(0, P.face, 0); r.scale.setScalar(P.scale); r.hill(G.world, P.p, dt); b.update(dt); P.camera(dt); if (g.win || g.str >= 1) release(U, P); return true;
}
/** you hit the one that holds you */
export function tap(U) {
  const G = U.G, P = G.player, m = U.meals.get(P), g = m?.g; if (!g) return; let z = null; for (const [n, s] of m.l) if (n.eat && (!z || s.role === 'L' || s.role === 'R')) z = n; if (!z) return; const big = g.mode === 'mob', d = V3(z.p.x - P.p.x, 0, z.p.z - P.p.z).normalize(); if (g.last && U.t - g.last < .07) return; g.last = U.t; g.str = Math.min(1, g.str + (big ? g.open ? .02 : .075 : .17) * rr(.8, 1.25)); if (g.str >= 1) g.win = 1; z.body.flinch?.(d, .9); P.body.flinch?.(d, .5); G.audio?.punch(z.p); P.shake = Math.max(P.shake, .16); if (R() < .3) U.sound(z, 'growl');
}
/** free again: a push, and they stumble back */
export function release(U, v) {
  const G = U.G, P = G.player, me = v === P, m = U.meals.get(v); if (!m) return; let x = 0, z_ = 0; for (const [z, s] of [...m.l]) { const dx = z.p.x - v.p.x, dz = z.p.z - v.p.z, l = Math.hypot(dx, dz) || 1; x += z.p.x; z_ += z.p.z; U.drop(z); m.l.delete(z); z.meal = null; z.lc = rr(1.5, 3); z.skip = { v, t: U.t + 5 }; z.zt = rr(.8, 1.5); if (s.up) { /* the nails go over the skin once more */ if (R() < .65) claw(G, z, v, rr(.05, .07)); G.crowd.stagger(z, dx / l, dz / l, rr(.9, 1.15)); if (m.g?.mode === 'arm' && R() < .22) G.crowd.throwP(z, V3(dx / l * 1.6, .5, dz / l * 1.6), { quiet: 1 }); } }
  const k = Math.max(1, m.t0 || 1); letgo(U, v); G.audio?.thud(.6, v.p); if (me) { P.freeT = 3.2; P.zip = 1.8; P.shake = Math.max(P.shake, .3); P.do('punch', .3); } else { v.state = 'walk'; v.path = null; G.crowd.flee(v, V3(v.p.x + Math.sin(v.ry + Math.PI), 0, v.p.z + Math.cos(v.ry + Math.PI)), 14); } return k;
}
/** nobody holds any more */
export function letgo(U, v) { const P = U.G.player, m = U.meals.get(v); calmFace(v.body); if (v === P) { P.grab = null; if (!P.dead) for (const k of ['s', 'ry', 'hp', 'd']) delete P[k]; } if (!m) return; for (const [z] of [...m.l]) { U.drop(z); m.l.delete(z); if (z.meal === v) z.meal = null; z.zt = rr(.3, .9); } m.g = null; }
/** life is over while they still hold on: the body hangs between them, then it goes down */
export function hang(U, v) {
  const m = U.meals.get(v), g = m?.g, r = v.rag, P = U.G.player; calmFace(v.body, .07); if (v === P) { P.grab = null; P.hp = 0; } if (!g) return; m.g = null; if (!r) return; m.hang = U.t + (g.mode === 'mob' ? rr(1.1, 1.6) : rr(.5, .8)); m.g0 = g; r.tone = Math.min(r.tone, .16); for (const [z, s] of m.l) { if (!z.eat) continue; if (s.role === 'L' || s.role === 'R') s.pl = r.tug(s.role === 'L' ? 4 : 6, [0, 0, 0], 175, 5); else if (s.role === 'B') s.pl = r.tug(1, [0, .06, 0], 260, 4); }
}
/** every frame */
export function tick(U, dt) {
  U.dt = dt; const G = U.G, P = G.player; if (P.freeT > 0) P.freeT -= dt;
  /* you only matter to them when you run close by, or when there are many */
  const ok = U.ok = U.on && !U.safe && !P.god && !P.invisible && !P.fly && !P.car && !P.bus && !P.rail && !P.seat && !P.dead && !(P.down > 0) && !P.swim && !P.ghost; if (!ok) U.hunt = 0; else { const sp = Math.hypot(P.v.x, P.v.z); let near = 0, close = 0; for (const n of G.crowd.list) { if (n.state !== 'zombie' || n.crawl || Math.abs(n.p.y - P.p.y) > 1.6) continue; const d = Math.hypot(n.p.x - P.p.x, n.p.z - P.p.z); if (d < 7.5) { near++; if (sp > 3 && !n.eat && n.meal !== P && n.zt > .1) { n.zt = rr(.01, .1); n.stare = 0; } } if (d < 5.5 && !n.eat) close++; } if (sp > 3 && near && !P.rag) U.hunt = 5; U.gather = close >= 5 ? (U.gather || 0) + dt : 0; if (U.gather > 1.2) U.hunt = Math.max(U.hunt || 0, 3); if (U.hunt > 0) U.hunt -= dt; }
  for (const [v, m] of U.meals) { if (m.hang) { const r = v.rag; if (U.t > m.hang || !r || r !== v.body.rag) { for (const [z, s] of [...m.l]) { if (s.pl) r?.loose?.(s.pl); m.l.delete(z); U.drop(z); z.sq = rr(.2, .6); if (s.role === 'l' || s.role === 'r') z.kn = U.t + 2.6; } m.hang = 0; } else for (const [z, s] of m.l) if (s.pl) { if (s.role === 'B') s.pl.to(W.set(z.p.x + Math.sin(z.ry) * .28, z.p.y + 1.02 * z.s, z.p.z + Math.cos(z.ry) * .28)); else s.pl.to(wrist(U, v, z, s, W)); } } if (m.g && v !== P && v.state !== 'held') { if (v.state === 'fall' || v.state === 'dead') { if (!m.hang) m.g = null; } else letgo(U, v); } }
  U.ropes ||= new Guts(G); U.ropes.update(dt, U);
}
/** runs after somebody and throws itself forward. true: still on its way */
export function chase(U, n, t, d, dt, go, sp) {
  const G = U.G, C = G.crowd, me = t === G.player, b = n.body, v = t.v || F, vx = me ? v.x : Math.sin(t.ry) * (t.sp || 0), vz = me ? v.z : Math.cos(t.ry) * (t.sp || 0), tv = Math.hypot(vx, vz), S = (n.s + size(U, t)) / 2, dy = Math.abs(t.p.y - n.p.y), get = () => { n.lu = null; if (me && P_free(t)) return false; if (!me) U.hold(n, t); return seize(U, n, t); };
  if (n.lu) {
    const l = n.lu, a = Math.atan2(t.p.x + vx * .16 - n.p.x, t.p.z + vz * .16 - n.p.z), w = Math.abs(angDiff(n.ry, a)); l.t += dt; b.overlay(null); if (l.ok && l.t < .5) l.v = clamp((d - .72) / Math.max(.12, .56 - l.t) + Math.max(0, (vx * (t.p.x - n.p.x) + vz * (t.p.z - n.p.z)) / (d || 1)), 1.7, 5.6); n.sp = l.t < .14 ? .7 : l.t < .56 ? l.v : Math.max(.2, l.v * (1 - (l.t - .56) / .4)); n.ry += angDiff(n.ry, a) * (1 - Math.exp(-dt * (l.t < .5 ? 11 : 1))); C.move(n, n.p.x + Math.sin(n.ry) * 3, n.p.z + Math.cos(n.ry) * 3, n.sp, dt, 6); if (l.t > .16 && l.t < .85 && d < .98 * S && dy < 1 && w < 1.15 && l.ok && get()) return false; if (!l.ok && !l.f && l.t > .60) { /* nothing but air: half of them fall on their face */ l.f = 1; if (R() < .5) { n.lu = null; n.lc = rr(1.1, 2.3); C.throwP(n, V3(Math.sin(n.ry) * n.sp * .7, .1, Math.cos(n.ry) * n.sp * .7), { quiet: 1 }); return true; } } if (l.t > 1.12) { n.lu = null; n.lc = rr(1.1, 2.3); } return true;
  }
  if (n.lc > 0) n.lc -= dt; const a = Math.atan2(t.p.x - n.p.x, t.p.z - n.p.z), w = Math.abs(angDiff(n.ry, a)); if (d < .80 * S && dy < 1 && w < 1.3 && get()) return false;
  if (!n.crawl && !(n.lc > 0) && !n.eat && d < 2.7 && d > .7 && dy < .8 && w < 1.35 && (tv > 1.1 || me) && !(me && P_free(t))) { const dx = (t.p.x - n.p.x) / d, dz = (t.p.z - n.p.z) / d, ok = R() < (me ? .8 : .7); n.lu = { t: 0, v: clamp((d - .72) / .42 + Math.max(0, vx * dx + vz * dz), 1.7, 5.4) * (ok ? 1 : .72), ok }; b.overlay(null); b.play('zlunge', .10, 1, true); U.sound(n, 'snarl'); return true; }
  /* whoever runs in panic trips now and then */ if (!me && t.state === 'flee' && d < 8 && !t.crawl && !t.legs && t.s < 1.4 && R() < dt * .03 && tv > 2) { C.throwP(t, V3(vx * .75, .35, vz * .75), { quiet: 1 }); return true; }
  if (d > .55 * S) { const s = sp * (d < 9 ? tv > 2 ? 1.9 : 1.4 : 1.15); if (n.crawl || d > 9) go(t.p.x, t.p.z, s); else { C.move(n, t.p.x + vx * .3, t.p.z + vz * .3, s, dt, 4.5); C.gait(n, s); } } else { n.sp = 0; C.land(n, dt); } b.overlay(!n.crawl && d < 6 ? 'zreach' : null, 1); return true;
}
const P_free = P => P.freeT > 0 || P.rag || P.down > 0;
// ------------------------------------------------------------ the one behind: both hands go to the stomach
export function belly(U, n, t, s, dt) {
  const G = U.G, P = G.player, me = t === P, vb = t.body, m = U.meals.get(t); let q = s.bl; if (!q) { const L = spots(vb)?.filter(a => a.r === 'belly' && a.n[2] > .3); if (!L?.length) return; const J = vb.jp, y = J[4] + (J[7] - J[4]) * .75, f = x => L.reduce((b, a) => { const c = Math.abs(a.p[0] - x) + Math.abs(a.p[1] - y) * .8 - a.n[2] * .05; return !b || c < b[0] ? [c, a] : b; }, null)[1]; q = s.bl = { ph: 0, t: 0, l: f(.055), r: f(-.055), m: f(0), sp: 0, out: .03, n: 0, k: 0 }; }
  q.t += dt; const hurt = (k, c) => { ouch(vb); if (me) { if (!P.dead) P.hurt(k * .8, V3(Math.sin(P.face), .3, Math.cos(P.face)), { at: A.clone() }); } else if (t.hp > 0) { t.hp -= k * 1.15; t.lost = (t.lost || 0) + k * .4; if (c) t.bleed = Math.max(t.bleed || 0, .05); if (t.hp <= 0 && !t.rag) U.fell(t, V3(0, 0, 0)); } }, at = a => spotAt(vb, pose(vb, U.t), a, A, N);
  if (q.ph === 0) { q.sp = 0; q.out = .035 - .02 * st(q.t, .3, .9); if (q.t > 1.0) { q.ph = 1; q.t = 0; } }
  else if (q.ph === 1) { const e = st(q.t, 0, 1.3), w = Math.sin(q.t * 27); q.sp = .022 * e + .010 * w * e; q.out = .012 + .026 * e + .008 * Math.sin(q.t * 19); if ((q.k -= dt) < 0) { q.k = rr(.3, .45); const a = pick([q.l, q.r]); at(a); U.hole(vb, a.p, .038, .7, 'belly'); G.fx.blood(A.clone(), N.clone(), 8, .7, t); U.sound(n, R() < .5 ? 'scratch' : 'tear'); hurt(.025); if (R() < .7) G.audio?.voice(t, 'scream'); } if (q.t > 1.35) { q.ph = 2; q.t = 0; q.hit = 0; } }
  else if (q.ph === 2) {
    q.sp = q.t < .15 ? .03 + .035 * st(q.t, 0, .15) : .065 + .12 * st(q.t, .15, .30); q.out = q.t < .15 ? .04 + .03 * st(q.t, 0, .15) : .07 + .07 * st(q.t, .15, .30);
    if (!q.hit && q.t > .15) {
      q.hit = 1; if (m?.g) m.g.open = 1; at(q.m); const p = A.clone(), d = N.clone(), B_ = s => p.clone().addScaledVector(d, .03).add(V3(d.z * s, 0, -d.x * s)); U.sound(n, 'tear'); G.fx.task(.08, null, () => U.sound(n, 'tear')); G.audio?.voice(t, 'scream'); for (const a of [q.m, q.l, q.r]) U.hole(vb, a.p, .085, 1, 'belly'); G.gore.inner(t, q.m, 'guts'); G.gore.inner(t, q.m, 'guts'); G.gore.open(t, q.m, 1, 16, d); const e = d.clone(); e.y += .25; G.fx.blood(p, e, 34, 1.5, t); G.fx.blood(p, V3(d.x + d.z * .7, .1, d.z - d.x * .7), 16, 1.1, t); G.fx.blood(p, V3(d.x - d.z * .7, .1, d.z + d.x * .7), 16, 1.1, t);
      for (let i = 0; i < 4; i++) G.gore.chunk(i % 2 ? 'gut' : 'meat', B_(rr(-.06, .06)), V3(d.x * rr(.6, 1.8) + rr(-.7, .7), rr(.2, 1.5), d.z * rr(.6, 1.8) + rr(-.7, .7)), rr(.8, 1.4)); U.ropes?.add(t, q.m, .05); U.ropes?.add(t, q.l, .02); vb.setBlood(clamp(vb.blood + .22, 0, .7)); if (me) P.shake = Math.max(P.shake, .8); (t.ate ||= {}).belly = Math.max(t.ate.belly || 0, 3); hurt(.32, 1); G.fx.task(1.1, null, () => G.fx.pool(t.p.x + rr(-.15, .15), t.p.z + rr(-.15, .15), .8, t.p.y + .2)); if (!me && t.hp > 0) U.bite(t);
    } if (q.t > .62) { q.ph = 3; q.t = 0; q.T = rr(.8, 1.15); q.hit = 0; }
  } else { const u = q.t / q.T; q.sp = u < .4 ? .185 - .17 * st(u, 0, .4) : .015 + .10 * st(u, .5, .9); q.out = u < .4 ? .14 - .18 * st(u, 0, .4) : -.04 + .21 * st(u, .5, .85) + .006 * Math.sin(q.t * 31); if (!q.hit && u > .6) { q.hit = 1; q.n++; at(q.m); const p = A.clone(), d = N.clone(); U.sound(n, 'tear'); G.fx.blood(p, V3(d.x, .3, d.z), 14, 1, t); G.gore.chunk('gut', p.clone().addScaledVector(d, .05), V3(d.x * 1.1 + rr(-.5, .5), rr(.4, 1.1), d.z * 1.1 + rr(-.5, .5)), rr(1, 1.5)); G.gore.inner(t, q.m, 'guts'); if (q.n < 3) U.ropes?.add(t, pick([q.l, q.r]), .03); hurt(.09, 1); } if (u > 1) { q.t = 0; q.T = rr(.75, 1.2); q.hit = 0; } }
}
/** where the two hands of the one behind are. gives back two points of the world */
export function claws(U, n, s, S, l, r) { const q = s.bl, vb = n.bi.v.body, f = face(U, n.bi.v), k = n.s, lx = Math.cos(f), lz = -Math.sin(f); if (!q) return false; for (const [o, a, g] of [[l, q.l, 1], [r, q.r, -1]]) { spotAt(vb, S, a, o, N); const e = (.060 + q.sp) * g * k; o.addScaledVector(N, (q.out + .035) * k); o.x += lx * e; o.z += lz * e; o.y += (q.ph === 3 ? .03 : -.005) * k; } return true; }
/** the skin of the stomach goes with the claws until it tears */
export function stretch(U, v, s, l) { const q = s.bl; if (!q || q.ph > 2 || q.ph === 0) return; const back = q.ph === 2 && q.t > .15 ? Math.exp(-(q.t - .15) * 9) * Math.cos((q.t - .15) * 30) : 1, b = v.body, f = face(U, v), S = pose(b, U.t); for (const [a, g] of [[q.l, 1], [q.r, -1]]) { spotAt(b, S, a, A, N); const o = Math.min(.075, q.out + .01) * back, e = Math.min(.06, q.sp + .008) * g * back; W.set(N.x * o + Math.cos(f) * e, N.y * o, N.z * o - Math.sin(f) * e); l.push({ a: [a.p[0], a.p[1], a.p[2], .085 / b.k], o: inBody(b, W) }); } }
// ------------------------------------------------------------ what hangs out of an open stomach: a chain of points with weight
class Guts {
  constructor(G) { this.G = G; this.l = []; const g = new THREE.CylinderGeometry(1, 1, 1, 7, 2), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = Math.abs(y) < .2 ? 1.12 : .94; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); const v = Math.abs(y) < .2 ? 1 : .62; c.set([.21 * v, .030 * v, .026 * v], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); this.m = new THREE.InstancedMesh(g, G.gore.cm.material, 90); this.m.frustumCulled = false; this.m.count = 0; this.m.visible = false; G.scene.add(this.m); }
  /** a: the place on the skin where it comes out */
  add(v, a, off = 0) { if (this.G.gore.off) return; if (this.l.length > 6) this.l.shift(); const n = 7 + (R() * 4 | 0), p = []; spotAt(v.body, pose(v.body, this.G.undead.t), a, A, N); for (let i = 0; i < n; i++) p.push({ x: A.x + N.x * i * .012 + rr(-.01, .01), y: A.y - i * .01, z: A.z + N.z * i * .012 + rr(-.01, .01), a: A.x, b: A.y, c: A.z }); const s = rr(.034, .042); for (const o of p) { o.a = o.x - N.x * .02 * R(); o.b = o.y; o.c = o.z - N.z * .02 * R(); } this.l.push({ v, a, p, s, w: rr(.0105, .0135), t: 0, off }); }
  update(dt, U) {
    const L = this.l, G = this.G; if (!L.length) { if (this.m.visible) this.m.visible = false; return; } let c = 0; const h = Math.min(dt, .033);
    for (let i = L.length - 1; i >= 0; i--) { const r = L[i], v = r.v, b = v.body; r.t += dt; if (v.gone || !v.inn || !b?.body || r.t > 120) { L.splice(i, 1); continue; } if ((v.d || 0) > 24 || !b.root.visible) continue; spotAt(b, pose(b, U.t), r.a, A, N); const p = r.p, gy = r.gy === undefined || (r.f = (r.f || 0) + 1) % 8 === 0 ? r.gy = G.phys.ground(A.x, A.z, v.p.y + .3, .3) : r.gy, k = Math.exp(-h * 1.6);
      if (r.t < 3 || Math.hypot(A.x - r.ax, A.y - r.ay, A.z - r.az) > .002 || r.mv > .0006) { let mv = 0; for (let j = 0; j < p.length; j++) { const o = p[j]; if (!j) { o.x = A.x - N.x * .012; o.y = A.y - N.y * .012 - r.off; o.z = A.z - N.z * .012; continue; } const vx = (o.x - o.a) * k, vy = (o.y - o.b) * k, vz = (o.z - o.c) * k; o.a = o.x; o.b = o.y; o.c = o.z; o.x += vx; o.y += vy - 9.8 * h * h; o.z += vz; mv += Math.abs(vx) + Math.abs(vy) + Math.abs(vz); }
        for (let q = 0; q < 5; q++) for (let j = 1; j < p.length; j++) { const a = p[j - 1], o = p[j]; let dx = o.x - a.x, dy = o.y - a.y, dz = o.z - a.z; const d = Math.hypot(dx, dy, dz) || 1e-6, e = (d - r.s) / d; if (j === 1) { o.x -= dx * e; o.y -= dy * e; o.z -= dz * e; } else { const w = e * .5; o.x -= dx * w; o.y -= dy * w; o.z -= dz * w; a.x += dx * w; a.y += dy * w; a.z += dz * w; } /* not through the body it hangs on */ const u = (o.x - A.x) * N.x + (o.y - A.y) * N.y + (o.z - A.z) * N.z, need = r.w * 1.1 + .004; if (u < need && j < 7 && Math.hypot(o.x - A.x, o.y - A.y, o.z - A.z) < .36) { const s = (need - u) * .6; o.x += N.x * s; o.y += N.y * s; o.z += N.z * s; } if (o.y < gy + r.w) { o.y = gy + r.w; o.a += (o.x - o.a) * .5; o.c += (o.z - o.c) * .5; } } r.mv = mv / p.length; r.ax = A.x; r.ay = A.y; r.az = A.z; }
      for (let j = 1; j < p.length && c < 90; j++) { const a = p[j - 1], o = p[j], dx = o.x - a.x, dy = o.y - a.y, dz = o.z - a.z, l = Math.hypot(dx, dy, dz); if (l < 1e-4) continue; const w = r.w * (1 + .16 * Math.sin(j * 2.3 + i)); MX.compose(W.set((a.x + o.x) / 2, (a.y + o.y) / 2, (a.z + o.z) / 2), QX.setFromUnitVectors(UP, F.set(dx / l, dy / l, dz / l)), SX.set(w, l * 1.22, w)); this.m.setMatrixAt(c++, MX); } }
    this.m.count = c; this.m.visible = c > 0; if (c) this.m.instanceMatrix.needsUpdate = true;
  }
}
const MX = new THREE.Matrix4(), QX = new THREE.Quaternion(), SX = V3(), UP = V3(0, 1, 0);
