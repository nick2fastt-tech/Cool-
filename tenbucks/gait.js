'use strict';
/* ---------------------------------------------------------------- running: a simulated speed profile, footfalls from a
   cadence that rises with speed, planted feet during contact and an arcing swing between contacts. Everything runs
   along +x (heading 0), so a character's right side is -z. The footfall list also drives the footstep sounds. */
function buildRun(o) {
  const dt = 1 / 1000, steps = [], xs = [], vs = [], ph = [];
  const speed = t => {
    if (t < o.t0) return 0;
    let v = o.vmax * (1 - Math.exp(-(t - o.t0) / o.tau));
    if (o.tBrake != null && t > o.tBrake) v *= 1 - smooth(clamp((t - o.tBrake) / o.brakeDur));
    return v;
  };
  const feet = [o.first, o.first === 'R' ? 'L' : 'R'];
  let xEnd = o.x0;   // where the body comes to rest (the closing step lands there)
  for (let t = o.t0; t < DUR + 0.6; t += dt) xEnd += speed(t) * dt;
  let x = o.x0, phi = o.phi0 || 0, k = 1, done = false;
  for (let i = 0, t = o.t0; t < DUR + 0.6; i++, t = o.t0 + i * dt) {
    const v = speed(t);
    xs.push(x); vs.push(v); ph.push(phi);
    x += v * dt;
    if (done) continue;
    phi += o.cad(v) * dt;
    if (phi >= k) {
      const foot = feet[(k - 1) % 2], sg = foot === 'R' ? 1 : -1, lane = o.lane(t);
      const st = { k, t, foot, x: x + o.reach(v), z: lane - sg * o.halfW, v, d: o.duty(v) / o.cad(v), last: false };
      if (o.tBrake != null && t > o.tBrake + 0.1 && v < o.vStop) {   // closing step: beside the other foot, then stand
        st.x = xEnd + o.closeF; st.z = lane - sg * o.standW; st.last = true; st.d = 99; done = true;
      }
      steps.push(st); k++;
    }
  }
  const R = { o, steps, xs, vs, ph, dt };
  // contacts per foot (the standing start counts as the first contact)
  R.contacts = { R: [], L: [] };
  for (const s of ['R', 'L']) R.contacts[s].push({ tOn: -1e9, tOff: 0, x: o.feet0[s][0], z: o.feet0[s][1], v: 0, init: true });
  for (const st of steps) R.contacts[st.foot].push({ tOn: st.t, tOff: st.t + st.d, x: st.x, z: st.z, v: st.v, last: st.last });
  const first = R.contacts[o.first][0], other = R.contacts[feet[1]][0];
  first.tOff = o.t0 + (o.lift0 || 0);
  // the planted foot pushes off just before the first landing (or once the body has moved well past it)
  let tPush = steps.length ? steps[0].t - 0.025 : 1e9;
  for (let i = 0; i < xs.length; i++) if (xs[i] - other.x > (o.pushDist || 95)) { tPush = Math.min(tPush, o.t0 + i * dt); break; }
  other.tOff = tPush;
  R.xStop = xs[xs.length - 1];
  return R;
}
function runIdx(R, t) { return clamp(Math.floor((t - R.o.t0) / R.dt), 0, R.xs.length - 1); }
const runX = (R, t) => t <= R.o.t0 ? R.o.x0 : R.xs[runIdx(R, t)] + R.vs[runIdx(R, t)] * ((t - R.o.t0) % R.dt);
const runV = (R, t) => t <= R.o.t0 ? 0 : R.vs[runIdx(R, t)];
const runPhi = (R, t) => t <= R.o.t0 ? (R.o.phi0 || 0) : R.ph[runIdx(R, t)];
function runAcc(R, t) { return (runV(R, t + 0.02) - runV(R, t - 0.02)) / 0.04; }

// foot position at time t: planted on its contact, or swinging toward the next one
function runFoot(R, s, t) {
  const cs = R.contacts[s];
  let i = 0; while (i + 1 < cs.length && cs[i + 1].tOn <= t) i++;
  const c0 = cs[i], c1 = cs[i + 1];
  if (t <= c0.tOff || !c1) return { p: [c0.x, 0, c0.z], planted: true, c: c0 };
  const s01 = clamp((t - c0.tOff) / Math.max(0.03, c1.tOn - c0.tOff));
  const vx = Math.max(c1.v, runV(R, c0.tOff)), lift = R.o.lift(vx) * (c1.last ? 0.45 : 1);
  const hx = E.inOut(s01), hy = Math.sin(Math.PI * Math.pow(s01, 0.72));
  return { p: [lerp(c0.x, c1.x, hx), lift * hy, lerp(c0.z, c1.z, s01)], planted: false, s01, c: c0 };
}
// arm swing value for each side: +1 = that hand forward, -1 = back (opposite to the same-side leg)
function runArm(R, t, s) {
  const ofs = R.o.first === s ? 1 : 0;   // the first moving foot lands on odd phases (that side's arm is back then)
  return -Math.cos(Math.PI * (runPhi(R, t) - ofs));
}
