// Hands that really hold something: two arms, back and head are solved on top of whatever the body is doing.
// b.hold = { w, aim, yaw, pitch, spec, kick, load, ... } -> b.hold.gp / b.hold.gq: where the held thing is, inside the body's own space
import { clamp } from './util.js';
const P = new Float32Array(66), G = new Float32Array(88), N = new Float32Array(88), t0 = [0, 0, 0], t1 = [0, 0, 0], q0 = [0, 0, 0, 1], q1 = [0, 0, 0, 1], q2 = [0, 0, 0, 1], q3 = [0, 0, 0, 1];
const mul = (o, oi, a, ai, b, bi) => { const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3]; o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx; o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz; };
const rot = (o, q, i, x, y, z) => { const X = q[i], Y = q[i + 1], Z = q[i + 2], W = q[i + 3], a = 2 * (Y * z - Z * y), b = 2 * (Z * x - X * z), c = 2 * (X * y - Y * x); o[0] = x + W * a + Y * c - Z * b; o[1] = y + W * b + Z * a - X * c; o[2] = z + W * c + X * b - Y * a; return o; };
const inv = (o, a, i) => { o[0] = -a[i]; o[1] = -a[i + 1]; o[2] = -a[i + 2]; o[3] = a[i + 3]; return o; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = 1 / (Math.hypot(a[0], a[1], a[2]) || 1); return [a[0] * l, a[1] * l, a[2] * l]; }, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const axis = (o, x, y, z, a) => { const s = Math.sin(a / 2); o[0] = x * s; o[1] = y * s; o[2] = z * s; o[3] = Math.cos(a / 2); return o; };
/** turn that brings the frame (a0, b0) onto (a1, b1); both pairs at right angles */
export function frameQ(o, oi, a0, b0, a1, b1) {
  const c0 = cross(a0, b0), c1 = cross(a1, b1), m = (i, j) => a1[i] * a0[j] + b1[i] * b0[j] + c1[i] * c0[j], a = m(0, 0), e = m(1, 1), k = m(2, 2), t = a + e + k; let x, y, z, w;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (m(2, 1) - m(1, 2)) / s; y = (m(0, 2) - m(2, 0)) / s; z = (m(1, 0) - m(0, 1)) / s; } else if (a > e && a > k) { const s = Math.sqrt(1 + a - e - k) * 2; w = (m(2, 1) - m(1, 2)) / s; x = s / 4; y = (m(0, 1) + m(1, 0)) / s; z = (m(0, 2) + m(2, 0)) / s; } else if (e > k) { const s = Math.sqrt(1 + e - a - k) * 2; w = (m(0, 2) - m(2, 0)) / s; x = (m(0, 1) + m(1, 0)) / s; y = s / 4; z = (m(1, 2) + m(2, 1)) / s; } else { const s = Math.sqrt(1 + k - a - e) * 2; w = (m(1, 0) - m(0, 1)) / s; x = (m(0, 2) + m(2, 0)) / s; y = (m(1, 2) + m(2, 1)) / s; z = s / 4; } o[oi] = x; o[oi + 1] = y; o[oi + 2] = z; o[oi + 3] = w;
}
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], CH = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
/** how things are held. a: aiming [forward, right, up] from the eyes, r: carried [forward, right, up], d: where the barrel points while carried, o: elbows out */
export const STANCE = {
  pistol: { a: [.47, .035, -.115], r: [.30, .10, -.47], d: [.80, -.22, -.56], blade: -.08, o: .30, two: 1 },
  one: { a: [.52, .07, -.10], r: [.06, .27, -.70], d: [.55, .05, -.83], blade: -.32, o: .25 },
  rifle: { a: [.235, .105, -.135], r: [.17, .12, -.47], d: [.62, -.52, -.59], blade: -.42, o: .62, two: 1 },
  hip: { a: [.17, .20, -.50], r: [.13, .16, -.60], d: [.80, -.32, -.50], blade: -.40, o: .40, two: 1 },
  tube: { a: [.13, .155, -.115], r: [.12, .16, -.50], d: [.70, -.42, -.58], blade: -.38, o: .55, two: 1 },
  // ap: how far the top of the thing tips back to the face when it is up at the mouth
  food: { a: [.115, .015, -.105], r: [.30, .14, -.42], d: [1, 0, .05], blade: 0, o: .30, ap: .25 }, drink: { a: [.205, .012, -.155], r: [.29, .15, -.44], d: [1, 0, .02], blade: 0, o: .35, ap: 1.05 }, bowl: { a: [.17, .02, -.165], r: [.26, .10, -.40], d: [1, 0, .02], blade: 0, o: .30, ap: .5, two: 1 },
  bat: { a: [.30, .16, -.22], r: [.14, .26, -.62], d: [.72, .05, -.55], blade: -.2, o: .35 }, blade: { a: [.34, .14, -.30], r: [.20, .24, -.60], d: [.80, .02, -.50], blade: -.2, o: .3 },
  toss: { a: [.10, .26, -.02], r: [.16, .24, -.52], d: [1, 0, .1], blade: -.25, o: .5 }, ball: { a: [.34, .13, .10], r: [.27, .13, -.44], d: [1, 0, .02], blade: 0, o: .45, two: 1 }, carry: { a: [.30, .15, -.30], r: [.27, .15, -.55], d: [1, 0, .02], blade: 0, o: .35, two: 1 }, wheel: { a: [.42, .16, -.40], r: [.42, .16, -.40], d: [1, 0, .35], blade: 0, o: .35 }, phone: { a: [.06, .085, -.075], r: [.24, .08, -.32], d: [.8, 0, .6], blade: 0, o: .35 },
};
export function arms(b, Q, px, py, pz) {
  const h = b.hold, S = STANCE[h.st] || STANCE.pistol, of = b.of, par = b.H.par, hand = b.H.meta.grip?.hand[b.t.sex]; if (!hand) return; const w = clamp(h.w), A = clamp(h.aim); N.set(Q); P[0] = px; P[1] = py; P[2] = pz; for (let i = 0; i < 4; i++) G[i] = Q[i];
  const fk = (i, src) => { const p = par[i], g = p * 4, u = p * 3, t = i * 3; mul(G, i * 4, G, g, src, i * 4); rot(t0, G, g, of[t], of[t + 1], of[t + 2]); P[t] = P[u] + t0[0]; P[t + 1] = P[u + 1] + t0[1]; P[t + 2] = P[u + 2] + t0[2]; };
  const give = (i, a) => { inv(q1, G, par[i] * 4); mul(N, i * 4, q1, 0, a, 0); }, R = hand.r, L = hand.l;
  if (w > .003) {
    const ty = clamp(h.yaw || 0, -2.2, 2.2), tp = clamp(h.pitch || 0, -1.45, 1.45), cy = Math.cos(ty), sy = Math.sin(ty), cp = Math.cos(tp), sp = Math.sin(tp), F = [sy * cp, sp, cy * cp], Rt = [-cy, 0, sy], U = cross(Rt, F), F0 = [sy, 0, cy];
    // back: turns to where you aim, leans a little with it
    const bl = (S.blade * A + S.blade * .35 * (1 - A)) * (h.two || S.two ? 1 : .6), ex = [0, .28, .36, .36], pi = [0, .10, .2, .22]; for (let i = 1; i < 4; i++) { fk(i, Q); mul(q2, 0, axis(q0, Rt[0], 0, Rt[2], tp * pi[i] * (.35 + .65 * A) - .05 * A), 0, axis(q3, 0, 1, 0, (ty + bl) * ex[i]), 0); mul(q0, 0, q2, 0, G, i * 4); give(i, q0); fk(i, N); }
    // head looks along
    fk(4, Q); mul(q2, 0, axis(q0, Rt[0], 0, Rt[2], tp * .9), 0, axis(q3, 0, 1, 0, ty), 0); if (S.o > .5 && A) { mul(q0, 0, axis(q3, F[0], F[1], F[2], .10 * A), 0, q2, 0); q2[0] = q0[0]; q2[1] = q0[1]; q2[2] = q0[2]; q2[3] = q0[3]; } { const k = .55, s = G[16] * q2[0] + G[17] * q2[1] + G[18] * q2[2] + G[19] * q2[3] < 0 ? -k : k; let l = 0; for (let i = 0; i < 4; i++) { q0[i] = G[16 + i] * (1 - k) + q2[i] * s; l += q0[i] * q0[i]; } l = 1 / Math.sqrt(l); for (let i = 0; i < 4; i++) q0[i] *= l; } give(4, q0); fk(4, N); give(5, q2); fk(5, N); fk(6, Q); fk(7, Q); fk(10, Q); fk(11, Q);
    const E = [P[15] + U[0] * .045 + F[0] * .09, P[16] + U[1] * .045 + F[1] * .09, P[17] + U[2] * .045 + F[2] * .09];
    // the thing in the hands: between carried and aimed
    const at = (f, r, u, a, c, e) => [E[0] + a[0] * f + Rt[0] * r + c[0] * u, E[1] + a[1] * f + Rt[1] * r + c[1] * u, E[2] + a[2] * f + Rt[2] * r + c[2] * u], K = h.kick || 0, ap = at(S.a[0] + (h.off?.[0] || 0) - K * .055, S.a[1] + (h.off?.[2] || 0), S.a[2] + (h.off?.[1] || 0) + K * .012, F, U), rp = at(S.r[0], S.r[1], S.r[2], F0, [0, 1, 0]), k = A * A * (3 - 2 * A); let gp = mix3(rp, ap, k);
    const rise = K * .16, tip = S.ap || 0, tc = Math.cos(tip), ts = Math.sin(tip) + rise, fa = unit([F[0] * tc + U[0] * ts, F[1] * tc + U[1] * ts, F[2] * tc + U[2] * ts]), fr = [F0[0] * S.d[0] + Rt[0] * S.d[1], S.d[2], F0[2] * S.d[0] + Rt[2] * S.d[1]], gf = unit(mix3(fr, fa, k)), ru = unit(cross(Rt, gf)), up0 = k > .5 ? ru : unit([ru[0] + Rt[0] * -.25 * (1 - k), ru[1] + .1, ru[2] + Rt[2] * -.25 * (1 - k)]), gr = unit(cross(gf, up0)), gu = cross(gr, gf);
    if (h.load > 0) { const m = Math.sin(clamp(h.load) * Math.PI); gp = [gp[0] - gu[0] * .05 * m, gp[1] - .05 * m, gp[2] - gu[2] * .05 * m]; const a = .5 * m, c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < 3; i++) { const g = gu[i], r = gr[i]; gu[i] = g * c - r * s; gr[i] = r * c + g * s; } }
    const loc = p => [gp[0] + gf[0] * p[0] + gu[0] * p[1] + gr[0] * p[2], gp[1] + gf[1] * p[0] + gu[1] * p[1] + gr[1] * p[2], gp[2] + gf[2] * p[0] + gu[2] * p[1] + gr[2] * p[2]], dir = p => [gf[0] * p[0] + gu[0] * p[1] + gr[0] * p[2], gf[1] * p[0] + gu[1] * p[1] + gr[1] * p[2], gf[2] * p[0] + gu[2] * p[1] + gr[2] * p[2]];
    // hand on a grip, then shoulder and elbow follow
    const reach = (hd, c, ax, fw, u, l, m, pole) => {
      { const k = dot(ax, fw); fw = unit([fw[0] - ax[0] * k, fw[1] - ax[1] * k, fw[2] - ax[2] * k]); } frameQ(q2, 0, hd.up, hd.fw, ax, fw); rot(t1, q2, 0, hd.c[0], hd.c[1], hd.c[2]); let W = sub(c, t1); const s = [P[u * 3], P[u * 3 + 1], P[u * 3 + 2]], a0 = [of[l * 3], of[l * 3 + 1], of[l * 3 + 2]], b0 = [of[m * 3], of[m * 3 + 1], of[m * 3 + 2]], L1 = Math.hypot(...a0), L2 = Math.hypot(...b0), D = sub(W, s), d0 = Math.hypot(...D), d = clamp(d0, Math.abs(L1 - L2) + .03, L1 + L2 - .004), n = unit(D); W = [s[0] + n[0] * d, s[1] + n[1] * d, s[2] + n[2] * d];
      const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), H = Math.sqrt(Math.max(1e-5, L1 * L1 - a * a)), pd = dot(pole, n), pp = unit([pole[0] - n[0] * pd, pole[1] - n[1] * pd, pole[2] - n[2] * pd]), e = [s[0] + n[0] * a + pp[0] * H, s[1] + n[1] * a + pp[1] * H, s[2] + n[2] * a + pp[2] * H], d1 = unit(sub(e, s)), d2 = unit(sub(W, e)), n1 = unit(cross(d1, d2)), u0 = unit(a0), f0 = unit(b0), n0 = unit(cross(u0, f0)); frameQ(q0, 0, u0, n0, d1, n1); give(u, q0); fk(u, N); fk(l, N);
      frameQ(q0, 0, f0, n0, d2, n1); inv(q1, q0, 0); mul(q3, 0, q1, 0, q2, 0); let tw = 2 * Math.atan2(q3[0] * f0[0] + q3[1] * f0[1] + q3[2] * f0[2], q3[3]); if (tw > Math.PI) tw -= Math.PI * 2; if (tw < -Math.PI) tw += Math.PI * 2; axis(q3, d2[0], d2[1], d2[2], clamp(tw, -2.2, 2.2) * .55); mul(q1, 0, q3, 0, q0, 0); q0[0] = q1[0]; q0[1] = q1[1]; q0[2] = q1[2]; q0[3] = q1[3]; give(l, q0); fk(l, N); fk(m, N); give(m, q2); fk(m, N);
    };
    const ga = h.ga ?? .26, sa = Math.sin(ga), ca = Math.cos(ga), o = S.o; reach(R, gp, dir([sa, ca, 0]), dir([ca, -sa, 0]), 11, 12, 13, [Rt[0] * (.25 + o * .7) - F0[0] * .25, -1 + o * .35, Rt[2] * (.25 + o * .7) - F0[2] * .25]);
    if (h.left) { const l = h.left, m = h.load > 0 ? Math.sin(clamp(h.load) * Math.PI) : 0, gx = l[0] + ((h.mag?.[0] ?? l[0]) - l[0]) * m, gy = l[1] + ((h.mag?.[1] ?? l[1]) - .10 - l[1]) * m, pist = l[3] === 1 && m < .4; reach(L, loc([gx, gy, l[2] || 0]), h.lh ? dir(h.lh[0]) : pist ? dir([sa, ca, 0]) : dir([.866, .171, -.47]), h.lh ? dir(h.lh[1]) : pist ? dir(unit([ca, -sa, .30])) : dir([.50, -.296, .814]), 7, 8, 9, [-Rt[0] * .45 - F0[0] * .1, -1, -Rt[2] * .45 - F0[2] * .1]); }
    for (const i of [1, 2, 3, 4, 5, 7, 8, 9, 11, 12, 13]) { if ((i === 7 || i === 8 || i === 9) && !h.left) continue; const j = i * 4, d = Q[j] * N[j] + Q[j + 1] * N[j + 1] + Q[j + 2] * N[j + 2] + Q[j + 3] * N[j + 3] < 0 ? -w : w, e = 1 - w; let x = Q[j] * e + N[j] * d, y = Q[j + 1] * e + N[j + 1] * d, z = Q[j + 2] * e + N[j + 2] * d, v = Q[j + 3] * e + N[j + 3] * d; const l = 1 / Math.sqrt(x * x + y * y + z * z + v * v); Q[j] = x * l; Q[j + 1] = y * l; Q[j + 2] = z * l; Q[j + 3] = v * l; }
  }
  // the held thing follows the hand as it ended up
  for (const i of [1, 2, 3, 10, 11, 12, 13]) fk(i, Q); const gp = h.gp ||= new Float32Array(3), gq = h.gq ||= new Float32Array(4), o = h.other ? hand.l : R; if (h.other) for (const i of [6, 7, 8, 9]) fk(i, Q); const m = h.other ? 9 : 13, ga = h.ga ?? .26, sa = Math.sin(ga), ca = Math.cos(ga); rot(t0, G, m * 4, o.c[0], o.c[1], o.c[2]); gp[0] = P[m * 3] + t0[0]; gp[1] = P[m * 3 + 1] + t0[1]; gp[2] = P[m * 3 + 2] + t0[2]; const au = [...rot(t0, G, m * 4, ...o.up)], af = [...rot(t0, G, m * 4, ...o.fw)]; frameQ(gq, 0, [sa, ca, 0], [ca, -sa, 0], au, af); if (h.obj) { h.obj.position.set(gp[0], gp[1], gp[2]); h.obj.quaternion.set(gq[0], gq[1], gq[2], gq[3]); }
}

/** a hit goes through the body: back and head swing away from it and come back. b.jolt = { x, z (world direction), t } */
export function jolt(b, Q, dt) {
  const j = b.jolt; if ((j.t -= dt * 2.7) <= 0) { b.jolt = null; return; } const u = 1 - j.t, k = Math.sin(Math.min(1, u * 3.2) * Math.PI / 2) * j.t * j.t * .62, a = b.root.rotation.y, c = Math.cos(a), s = Math.sin(a), x = j.x * c - j.z * s, z = j.x * s + j.z * c, l = Math.hypot(x, z) || 1; for (const [i, w] of [[1, .3], [2, .45], [3, .5], [5, .75]]) { axis(q0, z / l, 0, -x / l, k * w * Math.min(1.4, l)); mul(q1, 0, q0, 0, Q, i * 4); Q[i * 4] = q1[0]; Q[i * 4 + 1] = q1[1]; Q[i * 4 + 2] = q1[2]; Q[i * 4 + 3] = q1[3]; }
}

/** shortest turn from one direction to another */
const turn = (o, a, b) => { const c = cross(a, b), d = 1 + dot(a, b), l = 1 / (Math.hypot(c[0], c[1], c[2], d) || 1); o[0] = c[0] * l; o[1] = c[1] * l; o[2] = c[2] * l; o[3] = d * l; return o; };
const LEGS = [[14, 15, 16], [18, 19, 20]], DY = [0, 0], g1 = [0, 0, 0, 1], g2 = [0, 0, 0, 1], g3 = [0, 0, 0, 1];
/** both feet stand on the slope: the legs bend, the body keeps its shape and stays upright. gives back how much lower the hips are */
export function feet(b, Q, px, py, pz) {
  const r = b.root, hx = r.hx, hz = r.hz; if (!hx && !hz) { b.hipY = 0; r.lieK = 0; return 0; } const w = clamp((py / (b.hip0 - b.floor) - .42) / .3); r.lieK = 1 - w; if (w <= 0) { b.hipY = 0; return 0; }
  const a = r.rotation.y, c = Math.cos(a), s = Math.sin(a), gx = (hx * c - hz * s) * w, gz = (hx * s + hz * c) * w, of = b.of, par = b.H.par; P[0] = px; P[1] = py; P[2] = pz; for (let i = 0; i < 4; i++) G[i] = Q[i];
  for (let k = 0; k < 2; k++) { for (const i of LEGS[k]) { const p = par[i], g = p * 4, u = p * 3, t = i * 3; mul(G, i * 4, G, g, Q, i * 4); rot(t0, G, g, of[t], of[t + 1], of[t + 2]); P[t] = P[u] + t0[0]; P[t + 1] = P[u + 1] + t0[1]; P[t + 2] = P[u + 2] + t0[2]; } const f = LEGS[k][2] * 3; DY[k] = gx * P[f] + gz * P[f + 2]; }
  const lo = Math.min(DY[0], DY[1]), h = b.hipY = b.hipY === undefined ? lo : b.hipY + (lo - b.hipY) * .3; turn(g3, [0, 1, 0], unit([-gx, 1, -gz]));
  for (let k = 0; k < 2; k++) {
    const [u, l, f] = LEGS[k], H0 = [P[u * 3], P[u * 3 + 1], P[u * 3 + 2]], K0 = [P[l * 3], P[l * 3 + 1], P[l * 3 + 2]], F0 = [P[f * 3], P[f * 3 + 1], P[f * 3 + 2]], H1 = [H0[0], H0[1] + h, H0[2]], T = [F0[0], F0[1] + DY[k], F0[2]], L1 = Math.hypot(of[l * 3], of[l * 3 + 1], of[l * 3 + 2]), L2 = Math.hypot(of[f * 3], of[f * 3 + 1], of[f * 3 + 2]), D = sub(T, H1), d = clamp(Math.hypot(...D), Math.abs(L1 - L2) + .05, L1 + L2 - .002), n = unit(D), a0 = sub(K0, H0);
    rot(t1, G, 0, 0, 0, 1); const po = [a0[0] + t1[0] * .06, a0[1] + t1[1] * .06, a0[2] + t1[2] * .06], q = dot(po, n), pp = unit([po[0] - n[0] * q, po[1] - n[1] * q, po[2] - n[2] * q]), m = (L1 * L1 - L2 * L2 + d * d) / (2 * d), e = Math.sqrt(Math.max(1e-6, L1 * L1 - m * m)), K1 = [H1[0] + n[0] * m + pp[0] * e, H1[1] + n[1] * m + pp[1] * e, H1[2] + n[2] * m + pp[2] * e], T1 = [H1[0] + n[0] * d, H1[1] + n[1] * d, H1[2] + n[2] * d];
    mul(g1, 0, turn(q0, unit(a0), unit(sub(K1, H1))), 0, G, u * 4); mul(g2, 0, turn(q0, unit(sub(F0, K0)), unit(sub(T1, K1))), 0, G, l * 4); mul(q2, 0, g3, 0, G, f * 4); mul(Q, u * 4, inv(q1, G, 0), 0, g1, 0); mul(Q, l * 4, inv(q1, g1, 0), 0, g2, 0); mul(Q, f * 4, inv(q1, g2, 0), 0, q2, 0);
  } return h;
}
