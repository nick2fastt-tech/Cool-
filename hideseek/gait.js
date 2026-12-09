'use strict';
/* ---------------------------------------------------------------- walking and running along a path (two points, or a
   polyline such as the arc round the sign): a smooth speed profile, footfalls from a cadence that rises with speed,
   planted feet during contact and an arcing swing between contacts. The footfall list also drives the footstep sounds.
   Standing about (turning on the spot, shuffling round the pole) uses the foot planner further down. */
function pathOf(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const D = cum[cum.length - 1];
  const at = s => {
    s = clamp(s, 0, D); let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
    const k = (s - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]);
    return [lerp(pts[i - 1][0], pts[i][0], k), lerp(pts[i - 1][1], pts[i][1], k)];
  };
  // heading along the path from a table every ~4 units, unwrapped so it never jumps by 2 pi
  const n = Math.max(2, Math.ceil(D / 4)), tab = [];
  for (let i = 0; i <= n; i++) {
    const s = D * i / n, a = at(s - 8), b = at(s + 8);
    let th = Math.atan2(b[1] - a[1], b[0] - a[0]);
    if (i) { while (th - tab[i - 1] > Math.PI) th -= 2 * Math.PI; while (th - tab[i - 1] < -Math.PI) th += 2 * Math.PI; }
    tab.push(th);
  }
  const th = s => { const u = clamp(s / D, 0, 1) * n, i = Math.min(n - 1, Math.floor(u)); return lerp(tab[i], tab[i + 1], u - i); };
  const near = ref => { const k = Math.round((ref - tab[0]) / (2 * Math.PI)); for (let i = 0; i <= n; i++) tab[i] += 2 * Math.PI * k; };   // pick the 2 pi branch nearest ref
  return { D, at, th, near };
}
function buildWalk(o) {
  const PA = pathOf(o.path || [o.p0, o.p1]); o.p0 = o.p0 || o.path[0];
  if (o.thRef !== undefined) PA.near(o.thRef);
  const D = PA.D, T = D / o.vmax + (o.ta + o.td) / 2;
  const speed = u => u <= 0 || u >= T ? 0 : u < o.ta ? o.vmax * smooth(u / o.ta) : u > T - o.td ? o.vmax * smooth((T - u) / o.td) : o.vmax;
  const world = (s, lat) => { const p = PA.at(s), r = headingFrame(PA.th(s)).r; return [p[0] + r[0] * lat, p[1] + r[2] * lat]; };
  const dt = 1 / 1000, ss = [], vs = [], ph = [], steps = [];
  const feet = [o.first, o.first === 'R' ? 'L' : 'R'];
  let s = 0, phi = o.phi0 || 0, k = 1;
  for (let i = 0; i * dt < T + 0.8; i++) {
    const u = i * dt, v = speed(u);
    ss.push(s); vs.push(v); ph.push(phi);
    s += v * dt;
    if (u < T - 0.06) {
      phi += o.cad(v) * dt;
      if (phi >= k) {
        const foot = feet[(k - 1) % 2], sg = foot === 'R' ? 1 : -1;
        steps.push({ t: o.t0 + u, foot, s: Math.min(D - 4, s + o.reach(v)), lat: sg * o.halfW, v, d: o.duty(v) / o.cad(v), last: false });
        k++;
      }
    }
  }
  // closing step: the trailing foot comes up beside the other one
  const lastFoot = steps.length ? steps[steps.length - 1].foot : feet[1], cl = lastFoot === 'R' ? 'L' : 'R';
  steps.push({ t: o.t0 + T + 0.02, foot: cl, s: D, lat: (cl === 'R' ? 1 : -1) * o.standW, v: 0, d: 99, last: true });
  if (steps.length > 1) { const p = steps[steps.length - 2]; p.lat = (p.foot === 'R' ? 1 : -1) * o.standW; }
  for (const st of steps) { const w = world(st.s, st.lat); st.x = w[0]; st.z = w[1]; }
  const R = { o, PA, th: PA.th(0), th1: PA.th(D), D, T, steps, ss, vs, ph, dt, t1: o.t0 + T };
  R.contacts = { R: [], L: [] };
  for (const sd of ['R', 'L']) R.contacts[sd].push({ tOn: -1e9, tOff: 1e9, x: o.feet0[sd][0], z: o.feet0[sd][1], v: 0, init: true });
  for (const st of steps) R.contacts[st.foot].push({ tOn: st.t, tOff: st.t + st.d, x: st.x, z: st.z, v: st.v, last: st.last });
  // the initial stance: the first foot lifts at t0, the other pushes off just before the first landing
  R.contacts[feet[0]][0].tOff = o.t0 + (o.lift0 || 0.02);
  R.contacts[feet[1]][0].tOff = steps.length > 1 ? steps[0].t - 0.03 : o.t0 + 0.3;
  R.end = PA.at(D);
  return R;
}
function walkIdx(R, t) { return clamp(Math.floor((t - R.o.t0) / R.dt), 0, R.ss.length - 1); }
const walkS = (R, t) => t <= R.o.t0 ? 0 : R.ss[walkIdx(R, t)];
const walkV = (R, t) => t <= R.o.t0 ? 0 : R.vs[walkIdx(R, t)];
const walkPhi = (R, t) => t <= R.o.t0 ? (R.o.phi0 || 0) : R.ph[walkIdx(R, t)];
const walkPos = (R, t) => R.PA.at(walkS(R, t));
const walkTh = (R, t) => R.PA.th(walkS(R, t));
const walkAcc = (R, t) => (walkV(R, t + 0.02) - walkV(R, t - 0.02)) / 0.04;

// foot position at time t: planted on its contact, or swinging toward the next one
function walkFoot(R, sd, t) {
  const cs = R.contacts[sd];
  let i = 0; while (i + 1 < cs.length && cs[i + 1].tOn <= t) i++;
  const c0 = cs[i], c1 = cs[i + 1];
  if (t <= c0.tOff || !c1) return { p: [c0.x, 0, c0.z], planted: true };
  const s01 = clamp((t - c0.tOff) / Math.max(0.03, c1.tOn - c0.tOff));
  const vx = Math.max(c1.v, walkV(R, c0.tOff)), lift = R.o.lift(vx) * (c1.last ? 0.5 : 1);
  const hx = E.inOut(s01), hy = Math.sin(Math.PI * Math.pow(s01, 0.72));
  return { p: [lerp(c0.x, c1.x, hx), lift * hy, lerp(c0.z, c1.z, s01)], planted: false };
}
// where the feet are once a walk has ended (both planted)
const walkEndFeet = R => ({ R: walkFoot(R, 'R', R.t1 + 1).p, L: walkFoot(R, 'L', R.t1 + 1).p });
// arm swing for each side: +1 = that hand forward (opposite to the same-side leg)
function walkArm(R, t, sd) {
  const ofs = R.o.first === sd ? 1 : 0;
  return -Math.cos(Math.PI * (walkPhi(R, t) - ofs));
}
// feet standing at a spot: local [right, forward] offsets in the heading frame
function standFeet(x, z, th, lp) {
  const fr = headingFrame(th);
  return { R: [x + fr.r[0] * lp.R[0] + fr.f[0] * lp.R[1], 0, z + fr.r[2] * lp.R[0] + fr.f[2] * lp.R[1]],
           L: [x + fr.r[0] * lp.L[0] + fr.f[0] * lp.L[1], 0, z + fr.r[2] * lp.L[0] + fr.f[2] * lp.L[1]] };
}
const footXZ = p => [p[0], p[2]];

/* ---------------------------------------------------------------- standing about: the feet stay planted, and one at a
   time steps to where it ought to be once the body has moved or turned far enough away from it.
   o: {t0, t1, start: {R, L} planted feet, target: t -> {R, L} ideal feet, thr (units), dur (s per step), gap (s between
   step starts), lift}. Simulated once at 240 Hz; at(s, t) samples it (linear in between). */
function planFeet(o) {
  const dt = 1 / 240, n = Math.ceil((o.t1 - o.t0) / dt) + 1, F = { R: [], L: [] }, steps = [];
  const cur = { R: o.start.R.slice(), L: o.start.L.slice() };
  let step = null, last = -1e9, lastFoot = null;
  for (let i = 0; i < n; i++) {
    const t = o.t0 + i * dt;
    if (step && t >= step.t1) { cur[step.s] = step.to; step = null; }
    if (!step && t - last >= o.gap && t < o.t1 - o.dur) {
      const tg = o.target(t + o.dur), err = s => Math.hypot(tg[s][0] - cur[s][0], tg[s][2] - cur[s][2]);
      let s = err('R') >= err('L') ? 'R' : 'L';
      const other = s === 'R' ? 'L' : 'R';
      if (s === lastFoot && err(other) > o.thr) s = other;            // take turns when both are off
      if (err(s) > o.thr) {
        step = { s, t0: t, t1: t + o.dur, from: cur[s].slice(), to: [tg[s][0], 0, tg[s][2]] };
        steps.push({ t: t + o.dur * 0.9, foot: s, x: tg[s][0], z: tg[s][2], d: err(s) });
        last = t; lastFoot = s;
      }
    }
    for (const s of ['R', 'L']) {
      if (step && step.s === s) {
        const u = (t - step.t0) / o.dur, h = E.inOut(u), hl = Math.min(1, err2(step) / 30);
        F[s].push([lerp(step.from[0], step.to[0], h), o.lift * hl * Math.sin(Math.PI * Math.pow(u, 0.8)), lerp(step.from[2], step.to[2], h)]);
      } else F[s].push(cur[s].slice());
    }
  }
  function err2(st) { return Math.hypot(st.to[0] - st.from[0], st.to[2] - st.from[2]) + 12; }
  const at = (s, t) => { const u = clamp((t - o.t0) / dt, 0, n - 1), i = Math.min(n - 2, Math.floor(u)), a = F[s][i], b = F[s][i + 1], k = u - i; return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; };
  return { o, steps, at, end: { R: cur.R.slice(), L: cur.L.slice() } };
}
