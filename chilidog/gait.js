'use strict';
/* ---------------------------------------------------------------- walking and running along a straight line between two
   points: a smooth speed profile, footfalls from a cadence that rises with speed, planted feet during contact and an
   arcing swing between contacts. The footfall list also drives the footstep sounds. */
function buildWalk(o) {
  const dx = o.p1[0] - o.p0[0], dz = o.p1[1] - o.p0[1], D = Math.hypot(dx, dz), dir = [dx / D, dz / D];
  const th = Math.atan2(dir[1], dir[0]), fr = headingFrame(th);
  const T = D / o.vmax + (o.ta + o.td) / 2;
  const speed = u => u <= 0 || u >= T ? 0 : u < o.ta ? o.vmax * smooth(u / o.ta) : u > T - o.td ? o.vmax * smooth((T - u) / o.td) : o.vmax;
  const world = (s, lat) => [o.p0[0] + dir[0] * s + fr.r[0] * lat, o.p0[1] + dir[1] * s + fr.r[2] * lat];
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
  const R = { o, th, dir, D, T, steps, ss, vs, ph, dt, t1: o.t0 + T };
  R.contacts = { R: [], L: [] };
  for (const sd of ['R', 'L']) R.contacts[sd].push({ tOn: -1e9, tOff: 1e9, x: o.feet0[sd][0], z: o.feet0[sd][1], v: 0, init: true });
  for (const st of steps) R.contacts[st.foot].push({ tOn: st.t, tOff: st.t + st.d, x: st.x, z: st.z, v: st.v, last: st.last });
  // the initial stance: the first foot lifts at t0, the other pushes off just before the first landing
  R.contacts[feet[0]][0].tOff = o.t0 + (o.lift0 || 0.02);
  R.contacts[feet[1]][0].tOff = steps.length > 1 ? steps[0].t - 0.03 : o.t0 + 0.3;
  R.end = world(D, 0);
  return R;
}
function walkIdx(R, t) { return clamp(Math.floor((t - R.o.t0) / R.dt), 0, R.ss.length - 1); }
const walkS = (R, t) => t <= R.o.t0 ? 0 : R.ss[walkIdx(R, t)];
const walkV = (R, t) => t <= R.o.t0 ? 0 : R.vs[walkIdx(R, t)];
const walkPhi = (R, t) => t <= R.o.t0 ? (R.o.phi0 || 0) : R.ph[walkIdx(R, t)];
const walkPos = (R, t) => { const s = walkS(R, t); return [R.o.p0[0] + R.dir[0] * s, R.o.p0[1] + R.dir[1] * s]; };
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
