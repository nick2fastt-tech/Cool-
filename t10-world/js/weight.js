// Weight: loose arms and heads that swing, bodies that bump into each other, stumble over the dead, get shoved, and beat against walls and doors.
import { V3, clamp, angDiff } from './util.js';
import { joints } from './guns.js';
import { spotAt, spots } from './bite.js';
const R = Math.random, S = Math.sin, abs = Math.abs, rr = (a, z) => a + (z - a) * R(), st = (x, a, b) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, J = new Float32Array(66);
// ------------------------------------------------------------------ springs in a body
/** how stiff [1/s²] and how much it calms down [1/s]: back, head, left arm, right arm. how far each can go: forward, side */
const K = [90, 130, 34, 34], C = [5.2, 5.6, 1.9, 1.9], G_ = [-1.5, -2.6, 2.7, 2.7], LIM = [[.42, .34], [.62, .5], [1.15, .8], [1.15, .8]];
const fresh = b => { const p = b.root.position; return { a: new Float32Array(16), t: 0, tw: 0, x: p.x, z: p.z, vx: 0, vz: 0, ry: b.root.rotation.y, yr: 0, ph: R(), keep: 0, e: 1, n: 0 }; };
/** a blow goes through a body. d: which way it pushes (world), k: how hard, at: where it hits (world). a shoulder turns, a head snaps back */
export function knock(b, d, k = 1, at) {
  const D = b.dg ||= fresh(b), r = b.root, A = r.rotation.y, c = Math.cos(A), s = S(A), x = d.x * c - d.z * s, z = d.x * s + d.z * c, sc = r.scale.y || 1, l = Math.max(1, Math.hypot(x, z)), X = x / l * k, Z = z / l * k, a = D.a; let hy = .74, off = R() * .16 - .08; if (at) { const ox = at.x - r.position.x, oz = at.z - r.position.z; hy = (at.y - r.position.y) / ((b.t?.height || 1.75) * sc); off = clamp((ox * c - oz * s) / sc, -.3, .3); }
  const hi = st(hy, .82, .90), lo = 1 - st(hy, .40, .55), m = (1 - hi) * (1 - lo * .7), w = lo > .5 ? -.8 : 1; a[2] += Z * 3.6 * m * w; a[3] -= X * 3.6 * m; a[6] += Z * (10 * hi - 3.4 * m); a[7] -= X * (10 * hi - 3.4 * m); a[10] += Z * 4 * m; a[14] += Z * 4 * m; a[11] += abs(Z) * 1.6 * m + X * 2 * m; a[15] += -abs(Z) * 1.6 * m + X * 2 * m; if (off > .08) a[10] -= Z * 6 * m; else if (off < -.08) a[14] -= Z * 6 * m; D.tw -= off * Z * 34 * m * (hi > .5 ? 0 : 1); D.e = 1;
}
const q_ = (Q, i, x, y, z) => { x *= .5; y *= .5; z *= .5; const w = 1 / Math.sqrt(1 + x * x + y * y + z * z); x *= w; y *= w; z *= w; const j = i * 4, a = Q[j], b = Q[j + 1], c = Q[j + 2], d = Q[j + 3]; Q[j] = w * a + x * d + y * c - z * b; Q[j + 1] = w * b - x * c + y * d + z * a; Q[j + 2] = w * c + x * b - y * a + z * d; Q[j + 3] = w * d - x * a - y * b - z * c; };
/** every frame, on top of the movement: whoever speeds up, stops or turns has arms and a head that come later */
export function sway(b, Q, dt) {
  const D = b.dg, r = b.root, p = r.position, a = D.a; if (dt > 0) {
    const h = Math.min(dt, .05), vx = (p.x - D.x) / dt, vz = (p.z - D.z) / dt, yr = angDiff(D.ry, r.rotation.y) / dt; D.x = p.x; D.z = p.z; D.ry = r.rotation.y; let X = 0, Z = 0, Y = 0; if (vx * vx + vz * vz < 81 && abs(yr) < 9) { const e = 1 - Math.exp(-dt * 14), ax = (vx - D.vx) * e, az = (vz - D.vz) * e, c = Math.cos(D.ry), s = S(D.ry); D.vx += ax; D.vz += az; X = clamp((ax * c - az * s) / dt, -12, 12); Z = clamp((ax * s + az * c) / dt, -12, 12); Y = (yr - D.yr) * e; D.yr += Y; } else { D.vx = D.vz = D.yr = 0; }
    /* every step goes through the loose ones */ if (D.keep) { const sp = Math.hypot(D.vx, D.vz); D.ph += dt * sp * 1.55; if (D.ph > 1) { D.ph -= 1; D.n ^= 1; const k = (D.keep) * clamp(.35 + sp * .5, .3, 1.3), q = D.n ? 1 : -1; a[2] += .34 * k; a[3] += q * .30 * k; a[6] += 1.25 * k; a[7] -= q * .95 * k; a[10] += rr(-.6, 1.1) * k; a[14] += rr(-.6, 1.1) * k; } }
    const n = h > .02 ? 2 : 1, g = h / n; let e = 0; for (let k = 0; k < n; k++) { for (let i = 0; i < 4; i++) { const o = i * 4, f = i < 2 ? 1 : -1; a[o + 2] += (-K[i] * a[o] - C[i] * a[o + 2] + G_[i] * Z) * g; a[o + 3] += (-K[i] * a[o + 1] - C[i] * a[o + 3] + (i < 2 ? -G_[i] : -G_[i]) * X) * g; a[o] = clamp(a[o] + a[o + 2] * g, -LIM[i][0], LIM[i][0]); a[o + 1] = clamp(a[o + 1] + a[o + 3] * g, i === 2 ? -.12 : -LIM[i][1], i === 3 ? .12 : LIM[i][1]); } D.tw += (-60 * D.t - 5 * D.tw) * g - Y * .55 / n; D.t = clamp(D.t + D.tw * g, -.55, .55); }
    for (let i = 0; i < 16; i++) e += a[i] * a[i]; e += D.t * D.t + D.tw * D.tw; if (e < 2e-4 && !D.keep) { b.dg = null; return; }
  }
  q_(Q, 1, a[0] * .25, D.t * .22, a[1] * .25); q_(Q, 2, a[0] * .35, D.t * .36, a[1] * .35); q_(Q, 3, a[0] * .40, D.t * .42, a[1] * .40); q_(Q, 4, a[4] * .4, -D.t * .3, a[5] * .4); q_(Q, 5, a[4] * .6, -D.t * .4, a[5] * .6); q_(Q, 7, a[8], 0, a[9]); q_(Q, 11, a[12], 0, a[13]); q_(Q, 8, Math.min(.05, a[8] * .55), 0, 0); q_(Q, 12, Math.min(.05, a[12] * .55), 0, 0);
}
// ------------------------------------------------------------------ bodies meet
const SEG = [[0, 5, .17], [14, 16, .10], [18, 20, .10], [7, 9, .06], [11, 13, .06]], D0 = V3(), WALK = new Set(['zombie', 'flee', 'walk', 'fight', 'follow', 'goto']);
const upright = n => !n.rag && !n.gone && !n.hidden && !n.bus && !n.driver && n.hp > 0 && n.s < 2.6 && n.s > .3;
/** the closest place of a line between two joints */
const near = (x, z, i, j) => { const a = J[i * 3], b = J[i * 3 + 2], u = J[j * 3] - a, v = J[j * 3 + 2] - b, t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v || 1)); return [a + u * t, b + v * t]; };
/** after everybody has walked */
export function bodies(U, dt) {
  const G = U.G, C_ = G.crowd, P = G.player, L = C_.list, t = U.t; let lie = U.lie_ ||= []; lie.length = 0;
  for (const n of L) { if (n.bk_ > 1 && n.hp > 0) continue; const b = n.body; if (n.d < 25 && (n.state === 'dead' || n.state === 'fall') && !n.hidden && n.s < 2.6 && (n.rag || n.state === 'dead')) lie.push(n); /* the dead are loose, whoever gets hit too */ if (n.zombie && n.d < 17 && !b.t.cr && !n.rag && n.state === 'zombie' && !n.eat) { const D = b.dg ||= fresh(b); D.keep = .7 + (n.nr % 7) * .1; } else if (b.dg?.keep) b.dg.keep = 0; }
  /* you run into somebody */
  const me = !P.car && !P.bus && !P.rail && !P.seat && !P.dead && !P.rag && !P.fly && !P.swim && !P.ghost && !P.grab && !P.invisible && !(P.down > 0) && P.scale < 3; const sp = Math.hypot(P.v.x, P.v.z);
  if (me) for (const n of L) {
    if (n.bk_ > 1 || n.d > 1.4 * Math.max(1, P.scale) || abs(n.p.y - P.p.y) > 1.1) continue; if (n.rag || n.state === 'dead') { kick(G, n, P, sp); continue; } if (!upright(n) || n.state === 'sit' || n.state === 'do' || n.state === 'dying' || n.room && n.state !== 'zombie' && n.state !== 'walk' && n.state !== 'flee' || n.lu || n.t.cr) continue; const ex = n.p.x - P.p.x, ez = n.p.z - P.p.z, d = Math.hypot(ex, ez), r = .235 * (n.s + P.scale); if (d >= r || d < .001) continue;
    const x = ex / d, z = ez / d, v = P.v.x * x + P.v.z * z, m = P.scale ** 3 / (P.scale ** 3 + n.s ** 3), fix = n.state === 'frozen' || n.statue || n.immortal && 0 ? 0 : m, k = (r - d) * Math.min(1, dt * 16); n.p.x += x * k * fix; n.p.z += z * k * fix; P.p.x -= x * k * (1 - fix); P.p.z -= z * k * (1 - fix);
    if (v > .4) { P.v.x -= x * v * (1 - m) * Math.min(1, dt * 12); P.v.z -= z * v * (1 - m) * Math.min(1, dt * 12); }
    if (v > 1.3 && !(n.bm > t)) { n.bm = t + .55; const w = v * 2 * m; D0.set(x, 0, z); knock(n.body, D0, clamp(w * .28, .3, 1.6), { x: P.p.x, y: n.p.y + 1.3 * n.s, z: P.p.z }); knock(P.body, V3(-x, 0, -z), clamp(v * .16, .15, .8)); if (n.d < 20) G.audio?.thud(clamp(w * .07, .1, .5), n.p); if (w > 3 && !fix) ; else if (w > 5.6 && R() < .55 || w > 4.2 && R() < .22) { if (n.zombie) U.off(n); C_.throwP(n, V3(x * w * .42, .25, z * w * .42), n.zombie ? { quiet: 1 } : {}); P.v.multiplyScalar(.62); P.shake = Math.max(P.shake, .22); } else if (w > 2.6) { if (n.zombie) U.off(n); if (C_.stagger(n, x, z, clamp(w * .3, .8, 1.4)) && !n.zombie && !n.brave) G.audio?.voice(n, 'ow'); P.v.multiplyScalar(.8); P.shake = Math.max(P.shake, .10); } }
  }
  /* somebody lies in the way: a step over it, a stumble, sometimes a fall */
  for (const v of lie) { let ok = 0; const b = v.body, eaten = U.meals.has(v); for (const n of L) { if (n === v || !WALK.has(n.state) || n.eat || n.crawl || n.sg || n.meal === v || !upright(n) || !(n.sp > .3) || abs(n.p.x - v.p.x) > 1.5 * v.s || abs(n.p.z - v.p.z) > 1.5 * v.s || abs(n.p.y - v.p.y) > .9) continue; if (!ok) { ok = 1; b.root.updateMatrixWorld(); joints(b, J); }
    const fx = S(n.ry), fz = Math.cos(n.ry), x = n.p.x + fx * .12, z = n.p.z + fz * .12; for (const [i, j, w] of SEG) { const q = near(x, z, i, j), ex = q[0] - x, ez = q[1] - z, d = Math.hypot(ex, ez), r = w + .10 * n.s; if (d > r) continue; if (!(n.tr > t)) { n.tr = t + rr(3, 8); const c = R(), f = n.zombie ? 1 : n.state === 'flee' ? .8 : .35; if (c < .13 * f) { if (n.zombie) U.off(n); C_.throwP(n, V3(fx * (.8 + n.sp * .6), .1, fz * (.8 + n.sp * .6)), n.zombie ? { quiet: 1 } : {}); } else if (c < .62 * f) C_.stagger(n, fx, fz, .9); v.rag?.knock(V3(q[0], v.p.y + .1, q[1]), fx * 9, 3, fz * 9); break; } if (!eaten && !n.sg && i === 0 && d > .001) { const k = (r - d) / d * Math.min(1, dt * 5); n.p.x -= ex * k; n.p.z -= ez * k; } } } }
}
/** feet push what lies there */
function kick(G, n, P, sp) { const r = n.rag; if (!r?.b || sp < .4) return; const x = P.p.x, z = P.p.z, y = P.p.y, ux = P.v.x / sp, uz = P.v.z / sp; for (const b of r.b) { const ex = b.x - x, ez = b.z - z, d = Math.hypot(ex, ez); if (d > .30 * P.scale || b.y - y > .5 || b.y < y - .3) continue; const v = b.vx * ux + b.vz * uz, w = Math.min(sp, 3.2) * .55; if (v >= w) continue; const j = Math.min(b.m, 9) * (w - v) * .5; G.rigid.wake(r); b.push(ux * j + ex * 2, j * .12, uz * j + ez * 2, b.x, b.y, b.z); } if (!(P.kt > G.crowd.t)) { P.kt = G.crowd.t + .5; if (sp > 2.6) P.v.multiplyScalar(.86); } }
/** two of the dead push each other. x, z: from a to b */
export function rub(U, a, b, x, z, over) {
  const t = U.t; if (a.d > 20 || a.bm > t || b.bm > t) return; const vx = S(a.ry) * (a.sp || 0) - S(b.ry) * (b.sp || 0), vz = Math.cos(a.ry) * (a.sp || 0) - Math.cos(b.ry) * (b.sp || 0), v = vx * x + vz * z; if (v < .25 && over < .05) return; a.bm = t + rr(.5, 1.1); b.bm = t + rr(.5, 1.1); const k = clamp(.25 + v * .5, .25, 1.1); if (!b.eat) knock(b.body, V3(x, 0, z), k); if (!a.eat) knock(a.body, V3(-x, 0, -z), k * .8);
  for (const [n, q] of [[a, -1], [b, 1]]) if (!n.eat && !n.wk && !n.lu && !n.sg && R() < .035 + v * .10) U.G.crowd.stagger(n, x * q, z * q, .9);
}
// ------------------------------------------------------------------ a wall in the way
/** it wants somebody and something is between: it beats against it, then it feels its way along. true: busy with that */
export function pound(U, n, q, dt, go, sp) {
  const G = U.G, b = n.body; if (n.pd > 0) {
    n.pd -= dt; n.sp = 0; G.crowd.land(n, dt); b.overlay(null); b.play('zpound', .25, 1); const bg_ = n.bang && U.t - n.bang.u < 9 && n.bang.at ? n.bang : null; if (q || bg_) n.ry += angDiff(n.ry, bg_ ? bg_.ry : Math.atan2(q.p.x - n.p.x, q.p.z - n.p.z)) * (1 - Math.exp(-dt * 2)); const f = (b.anim.at + .33) % .65, o = n.pf ?? f; n.pf = f; if (f < o) { const x = n.p.x + S(n.ry) * .55 * n.s, z = n.p.z + Math.cos(n.ry) * .55 * n.s; if (n.d < 30) { const bg = n.bang && U.t - (n.bang.u ?? U.t) < 9 ? n.bang : null; U.sound(n, bg ? bg.g ? 'glass' : 'door' : 'slap'); if (n.d < 9 && R() < .5) G.fx.dust(V3(x, n.p.y + 1.35 * n.s, z), 2, .16); } knock(b, V3(-S(n.ry), 0, -Math.cos(n.ry)), .3); const h = G.phys.ray(V3(n.p.x, n.p.y + 1.1 * n.s, n.p.z), V3(S(n.ry), 0, Math.cos(n.ry)), 1.1, n); if (h?.kind === 'thing' && h.e && G.solids?.can(h.e)) shove(G, h.e, S(n.ry), Math.cos(n.ry), n, 2.2); if (h?.kind === 'car' && h.e && R() < .2) h.e.alarm = 4; if (n.body.mb > .2 && R() < .3 && h?.kind === 'wall') G.fx.mark(h.x + h.nx * .012, h.y + rr(0, .3), h.z + h.nz * .012, V3(h.nx, 0, h.nz), rr(.10, .18), 0, { rot: R() * 6 }); }
    if (n.pd <= 0) { n.along = n.bang && U.t - (n.bang.u ?? U.t) < 9 ? rr(.1, .5) : rr(1.4, 3); n.wd = R() < .5 ? 1 : -1; n.wa = n.ry; n.stuck = 0; } return true;
  }
  if (n.along > 0) { n.along -= dt; const a = n.wa + 1.42 * n.wd; b.overlay(null); go(n.p.x + S(a) * 3, n.p.z + Math.cos(a) * 3, sp); if (n.stuck > .5) { n.wd *= -1; n.stuck = 0; } return true; }
  if (n.stuck > .85 && n.wall > 0 && n.d < 45) { if (!n.crawl && (q || R() < .3)) { n.pd = rr(1.9, 4.2) * (q ? 1 : .6); n.pf = 1; } else { n.along = rr(2, 5); n.wd = R() < .5 ? 1 : -1; n.wa = n.ry; n.stuck = 0; } return true; } return false;
}
/** light things move when somebody walks against them */
export function shove(G, e, x, z, n, f = 1) { const O = G.solids; if (e.stat) { if ((e.lib?.phys?.m ?? 99) < 9 && Math.random() < .05) G.rooms.real(e); return; } if (!O?.can(e)) return; const a = O.body(e), b = a.b[0], M = 60 * n.s ** 3; if (b.m > M * 1.4) return; const v = clamp((n.sp || .8) * M / b.m, .3, 1) * f, c = b.vx * x + b.vz * z; if (c > v) return; const j = b.m * (v - c) * .7; G.rigid.wake(a); e.awake = true; a.by = n; a.byT = O.t + .5; b.push(x * j, j * .05, z * j, b.x - x * b.hx * .5, clamp(n.p.y + .95 * n.s, b.y - a.r * .3, b.y + a.r * .35), b.z - z * b.hz * .5); }
// ------------------------------------------------------------------ teeth that hold on to something
/** which piece of a loose body a bone belongs to, and how strong one of the dead pulls at it [N], how far [m] */
const PART_ = [0, 1, 1, 1, 2, 2, 1, 3, 4, 4, 1, 5, 6, 6, 7, 8, 9, 9, 10, 11, 12, 12], FORCE = [150, 190, 85, 85, 85, 85, 85, 150, 120, 70, 150, 120, 70], FAR = [.05, .06, .11, .15, .17, .15, .17, .10, .15, .15, .10, .15, .15], A_ = V3(), N_ = V3(), W_ = V3();
/** the teeth are in: from now on the piece goes with the head */
export function bitten(U, n, t, s, i, S_) {
  const L = U.tg_ ||= new Map(), r = t.rag; if (!r?.b || s.up || i.sh || L.has(n) || L.size > 2 || n.d > 14 || n.s > 1.4 || n.s < .6) return; const part = PART_[s.a.b], b = r.b[part]; if (!b) return; spotAt(t.body, S_, s.a, A_, N_); const x = A_.x - b.x, y = A_.y - b.y, z = A_.z - b.z, R_ = b.r; if (x * x + y * y + z * z > .2) return;
  W_.set(n.p.x - A_.x, 0, n.p.z - A_.z).normalize().multiplyScalar(.5); W_.y = 1; W_.addScaledVector(N_, .5).normalize(); const p = r.tug(part, [R_[0] * x + R_[3] * y + R_[6] * z, R_[1] * x + R_[4] * y + R_[7] * z, R_[2] * x + R_[5] * y + R_[8] * z], FORCE[part] * r.K ** 3, 4.5); p.to(A_); L.set(n, { r, p, i, part, x: A_.x, y: A_.y, z: A_.z, dx: W_.x, dy: W_.y, dz: W_.z, w: rr(17, 25) });
}
/** every frame: the pull gets stronger, with jerks to the side, until the piece tears off */
export function tugs(U) {
  if (!U.tg_?.size) return; for (const [n, q] of U.tg_) { const i = q.i; if (n.gone || !n.eat || n.bi !== i || i.ph !== 2 || i.v?.rag !== q.r) { q.r.loose(q.p); U.tg_.delete(n); continue; } const e = st(i.t / i.T, 0, .75), k = FAR[q.part] * e * n.s, j = Math.sin(i.t * q.w) * .035 * e * n.s, c = Math.cos(n.ry), s = S(n.ry); q.p.to(W_.set(q.x + q.dx * k + c * j, q.y + q.dy * k + abs(j) * .4, q.z + q.dz * k - s * j)); q.r.tw = U.t + .7; }
}
