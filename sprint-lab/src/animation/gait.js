// The running model. Given where we are in the stride, how fast the athlete is
// moving and their technique, it returns the position of every joint.
//
// It is a pure function of (technique, gait, phase): one clock drives every
// limb, so arms, legs, hips and head can never fall out of time.
//
//   phase 0         left foot touches down
//   phase 0..duty   left foot planted on the moving ground (solved with IK)
//   phase duty..1   left leg swings through (smooth joint-angle curves)
//   the right leg runs half a cycle behind
import { REST } from '../character/rig.js';
import { clamp, clampedSpline, mix, RAD, smooth, swingWave, TAU, track, wrap } from './curves.js';
import { ankleOf, MAX_REACH, solveLeg } from './ik.js';

const GRAVITY = 9.81;
const BALL_HEIGHT = REST.ball[1];
const ANKLE_FROM_BALL = [REST.ankle[1] - REST.ball[1], REST.ankle[2] - REST.ball[2]]; // [up, forward]
const HEEL_FROM_BALL = 0.17;
const HEEL_BEHIND_ANKLE = 0.062;
const TOE_LENGTH = 0.07;
const TOE_BEND = 46;

/** Effort levels: 0 standing, 1 jogging, 2 sprinting. Values between blend. */
export function gaitAt(P, level, speed = null, accel = 0, rhythm = null) {
  let cadence = track([[0, 1.7], [0.35, 2.3], [1, 2.75], [2, P.cadence]], level);
  let duty = track([[0, 0.74], [0.35, 0.56], [1, 0.34], [2, P.duty]], level);
  const topSpeed = (P.contact * P.cadence) / (2 * P.duty);
  // Speed is whatever the planted foot covers during its time on the ground.
  let v = (track([[0, 0], [0.35, 0.56], [1, 0.73], [2, P.contact]], level) * cadence) / (2 * duty);
  let touchdown = track([[0, REST.ball[2]], [0.35, 0.33], [1, 0.325], [2, P.touchdown]], level);
  if (speed !== null) {
    // Racing: speed is set by effort, and stride length and rhythm follow it.
    v = speed;
    cadence = P.cadence * (0.74 + 0.26 * smooth(0, 6.5, v));
    duty = P.duty + 0.4 * Math.exp(-v / 2.1);
    touchdown = mix(P.touchdown, 0.13, smooth(0, 1, accel));
    if (rhythm !== null) {
      // Steps come when the runner taps. A slow rhythm at speed means longer,
      // floating strides: the foot can only stay down as far as the leg reaches.
      cadence = Math.max(rhythm, 1.6, (2 * MIN_DUTY * v) / MAX_CONTACT);
      duty = clamp(Math.min(duty, (MAX_CONTACT * cadence) / (2 * Math.max(v, 0.1))), MIN_DUTY, 0.6);
    }
  }
  const period = 2 / cadence;
  const contact = v * period * duty;
  return { level, speed: v, cadence, duty, period, touchdown, toeOff: touchdown - contact, contact, accel, topSpeed };
}

const swayPhase = (g) => g.duty / 2; // middle of the left foot's contact

export function pelvisAt(P, g, phase, idle = 0) {
  const L = g.level;
  const run = smooth(0, 0.6, L);
  const wave = Math.cos((phase - swayPhase(g)) * TAU);
  const amount = track([[0, 0], [0.35, 0.5], [1, 0.72], [2, 1]], L);

  const turn = -P.hipTurn * amount * Math.cos((phase - 0.93) * TAU);
  const drop = P.hipDrop * amount * wave + idle * 2.2;
  const tilt = track([[0, 3], [1, 5 + P.pelvisTilt * 0.3], [2, P.pelvisTilt + 3]], L) + g.accel * 14 + run * 2.2 * Math.cos((phase - g.duty) * 2 * TAU);

  // Vertical travel: a ballistic arc while airborne, a spring while planted.
  const step = wrap(phase * 2) / 2;
  const air = Math.max(0, 0.5 - g.duty) * g.period;
  const land = Math.min(g.duty, 0.5) * g.period;
  let bounce = 0;
  if (air > 0) {
    if (step < g.duty) bounce = -((GRAVITY * air) / 2) * (land / Math.PI) * Math.sin((Math.PI * step) / g.duty);
    else {
      const t = (step - g.duty) * g.period;
      bounce = (GRAVITY / 2) * t * (air - t);
    }
  }
  return {
    x: P.hipSway * amount * wave + idle * 0.016,
    bounce: bounce * P.hipBounce * track([[1, 0.78], [2, 1]], L),
    z: -0.02 * smooth(0, 2, L) - 0.05 * g.accel,
    turn: turn * RAD,
    drop: drop * RAD,
    tilt: tilt * RAD,
  };
}

/** Hip joint position for a pelvis whose centre is at height y. */
export function hipJoint(pel, y, side) {
  const m = side === 'left' ? 1 : -1;
  const ox = REST.hip[0] * m, oy = REST.hip[1] - REST.pelvis[1], oz = REST.hip[2] - REST.pelvis[2];
  // pelvis rotation = turn(Y) * drop(Z) * tilt(X)
  const ct = Math.cos(pel.tilt), st = Math.sin(pel.tilt);
  const y1 = oy * ct - oz * st, z1 = oy * st + oz * ct;
  const cd = Math.cos(pel.drop), sd = Math.sin(pel.drop);
  const x2 = ox * cd - y1 * sd, y2 = ox * sd + y1 * cd;
  const cy = Math.cos(pel.turn), sy = Math.sin(pel.turn);
  return [pel.x + x2 * cy + z1 * sy, y + y2, pel.z - x2 * sy + z1 * cy];
}

/** The planted foot. s runs 0..1 from touchdown to toe-off. */
export function plantedFoot(P, g, s, side) {
  const L = g.level;
  const m = side === 'left' ? 1 : -1;
  const active = smooth(0, 0.5, L);
  const land = track([[0, 0], [0.35, -5], [1, -3], [1.6, 4], [2, P.landPitch]], L) * (1 - g.accel) + g.accel * 20;
  const push = track([[0, 0], [0.35, 38], [1, 50], [2, P.pushPitch]], L);
  const from = track([[1, 0.4], [2, P.rollStart]], L);
  const roll = clamp((s - from) / (1 - from));
  const pitch = land * (1 - smooth(0, 0.4, s)) * active + push * roll ** 1.7 * (1 + 0.8 * (1 - roll)) * active;

  // Toes stay flat and bend; past their limit the foot tips over the toe.
  const toe = clamp(pitch, 0, TOE_BEND);
  const over = Math.max(0, pitch - TOE_BEND) * RAD;
  const heelStrike = Math.max(0, -pitch) * RAD;
  const ballY = BALL_HEIGHT + TOE_LENGTH * Math.sin(over) + HEEL_FROM_BALL * Math.sin(heelStrike);
  const stagger = (1 - smooth(0, 0.5, L)) * (m > 0 ? 0.035 : -0.05);
  const ballZ = g.touchdown - g.contact * s + stagger + TOE_LENGTH * (1 - Math.cos(over));
  const r = pitch * RAD;
  const [up, fwd] = ANKLE_FROM_BALL;
  const lane = track([[0, 0.125], [0.35, 0.09], [1, 0.066], [2, 0.05]], L) + g.accel * 0.04;
  return {
    pitch: r,
    toe: toe * RAD,
    ball: [lane * m, ballY, ballZ],
    ankle: [lane * m, ballY + up * Math.cos(r) - fwd * Math.sin(r), ballZ + up * Math.sin(r) + fwd * Math.cos(r)],
  };
}

/** Pelvis height that lets both ends of the contact be reached comfortably. */
export function hipHeight(P, g, idle = 0) {
  const L = g.level;
  const need = (s, reach) => {
    const phase = s * g.duty;
    const pel = pelvisAt(P, g, phase, idle);
    const foot = plantedFoot(P, g, s, 'left').ankle;
    const hip = hipJoint(pel, 0, 'left');
    const dx = foot[0] - hip[0], dz = foot[2] - hip[2];
    const r = MAX_REACH * reach;
    return foot[1] + Math.sqrt(Math.max(0.12, r * r - dx * dx - dz * dz)) - hip[1] - pel.bounce;
  };
  const land = track([[0, 0.997], [0.35, 0.978], [1, 0.966], [2, 0.968]], L) - g.accel * 0.14;
  const push = track([[0, 0.997], [0.35, 0.985], [1, 0.985], [2, 0.972]], L);
  const a = need(0, land), b = need(1, push);
  // Smooth minimum: no jolt when the limiting end swaps.
  const h = Math.max(0.03 - Math.abs(a - b), 0) / 0.03;
  return Math.min(a, b) - h * h * 0.0075;
}

function stanceAngles(P, g, height, s, side, idle) {
  const phase = s * g.duty + (side === 'left' ? 0 : 0.5);
  const pel = pelvisAt(P, g, phase, idle);
  const foot = plantedFoot(P, g, s, side);
  const leg = solveLeg(hipJoint(pel, height + pel.bounce, side), foot.ankle);
  // Ankle angle is measured against the shin.
  return { ...leg, ankle: foot.pitch + leg.flex - leg.knee, toe: foot.toe, pitch: foot.pitch };
}

const MIN_DUTY = 0.115;
const MAX_CONTACT = 0.9; // metres of ground one planted foot can cover

/** Follows v up to `from`, then eases into a ceiling `room` above it, as flesh does when a joint closes. */
const softCap = (v, from, room) => (v <= from ? v : from + room * Math.tanh((v - from) / room));

/** Joint angles of one leg. `own` is that leg's own phase (0 = its touchdown). */
export function legAt(P, g, height, own, side, idle = 0, wander = 0) {
  const { duty } = g;
  if (own < duty) return { ...stanceAngles(P, g, height, own / duty, side, idle), planted: true, sideRoll: 0 };

  const L = g.level;
  const E = 0.012;
  const off = stanceAngles(P, g, height, 1, side, idle), offB = stanceAngles(P, g, height, 1 - E, side, idle);
  const on = stanceAngles(P, g, height, 0, side, idle), onB = stanceAngles(P, g, height, E, side, idle);
  const slope = (a, b, k) => (b[k] - a[k]) / (E * duty);

  // Uneven knees: the right leg drives lower and later, and both waver a little.
  const uneven = P.kneeUneven;
  const scale = 1 - (side === 'right' ? uneven * 0.85 : 0) + uneven * 0.3 * wander;
  const late = (side === 'right' ? uneven * 0.22 : 0) + uneven * 0.05 * wander;

  const a = g.accel;
  const lift = track([[0, 10], [0.35, 25], [1, 25 + P.lift * 0.3], [2, P.lift]], L) * scale * (1 - 0.08 * a);
  const fold = track([[0, 15], [0.35, 48], [1, 42 + P.fold * 0.44], [2, P.fold]], L) * (0.75 + 0.25 * scale) * (1 - 0.24 * a);
  const kneeTop = track([[0, 10], [0.35, 40], [1, P.kneeAtTop * 0.74], [2, P.kneeAtTop]], L) * (0.6 + 0.4 * scale);
  const foldAt = clamp(track([[1, P.foldAt + 0.02], [2, P.foldAt]], L), 0.24, 0.5);
  const topAt = clamp(P.topAt + late, foldAt + 0.17, 0.82);
  const reachAt = mix(topAt, 1, 0.56);
  // The thigh's position at tightest fold follows from where it has to get to,
  // and by when, so no combination of settings can make it lurch.
  const share = track([[0, 0.3], [1, 0.3], [2, P.driveShare]], L) + 1.1 * (foldAt / topAt - 0.55) + a * 0.12;
  const flexFold = mix(off.flex / RAD, lift, clamp(share, 0.12, 0.7));
  const toes = track([[0, 0], [1, P.toesUp * 0.6], [2, P.toesUp]], L);

  const at = (u) => duty + u * (1 - duty);
  // The second key is the follow-through: the leg sheds its push-off speed there.
  const x = [duty, at(0.08), at(foldAt), at(topAt), at(reachAt), 1];
  const deg = 1 / RAD;
  const flexKeys = [off.flex * deg, off.flex * deg - 3.5, flexFold, lift, mix(lift, on.flex * deg, 0.42), on.flex * deg];
  const kneeKeys = [off.knee * deg, off.knee * deg + 7, fold, kneeTop, mix(kneeTop, on.knee * deg, 0.7), on.knee * deg];
  const ankleKeys = [off.ankle * deg, off.ankle * deg + 3, 12 + toes * 0.4, toes, mix(toes, on.ankle * deg, 0.45), on.ankle * deg];
  const curve = (keys, k) => clampedSpline(x, keys, slope(offB, off, k) * deg, slope(on, onB, k) * deg, own) * RAD;

  const u = (own - duty) / (1 - duty);
  const mid = (off.abd + on.abd) / 2 + (side === 'left' ? 1 : -1) * 1.5 * RAD * smooth(0, 1, L);
  let out = {
    flex: curve(flexKeys, 'flex'),
    knee: Math.max(1.5 * RAD, softCap(curve(kneeKeys, 'knee'), 132 * RAD, 16 * RAD)),
    ankle: curve(ankleKeys, 'ankle'),
    abd: clampedSpline([duty, at(0.5), 1], [off.abd, mid, on.abd], slope(offB, off, 'abd'), slope(on, onB, 'abd'), own),
    toe: off.toe * (1 - smooth(0, 0.22, u)) + on.toe * smooth(0.75, 1, u),
    sideRoll: Math.sin(Math.PI * u) ** 2,
  };

  // Close to standing the foot barely leaves the ground: settle onto it.
  const lifted = smooth(0, 0.3, L);
  if (lifted < 1) {
    const phase = own + (side === 'left' ? 0 : 0.5);
    const pel = pelvisAt(P, g, phase, idle);
    const foot = plantedFoot(P, g, 1 - smooth(0, 1, u), side);
    const pitch = foot.pitch * (1 - smooth(0, 1, u));
    const g0 = solveLeg(hipJoint(pel, height + pel.bounce, side), foot.ankle);
    const rest = { ...g0, ankle: pitch + g0.flex - g0.knee, toe: foot.toe, sideRoll: 0 };
    out = Object.fromEntries(Object.keys(out).map((k) => [k, mix(rest[k], out[k], lifted)]));
  }
  out.pitch = out.knee - out.flex + out.ankle;
  out.planted = false;
  return clearGround(out, P, g, height, own, side, idle);
}

/** If a swinging foot would scuff the track, fold the leg just enough to clear it. */
function clearGround(leg, P, g, height, own, side, idle) {
  const pel = pelvisAt(P, g, own + (side === 'left' ? 0 : 0.5), idle);
  const hip = hipJoint(pel, height + pel.bounce, side);
  const ankle = ankleOf(hip, leg);
  const c = Math.cos(leg.pitch), s = Math.sin(leg.pitch);
  const [up, fwd] = ANKLE_FROM_BALL;
  const ball = ankle[1] - up * c + fwd * s - BALL_HEIGHT;
  const heel = ankle[1] - REST.ankle[1] * c + HEEL_BEHIND_ANKLE * s;
  const toe = ball - TOE_LENGTH * Math.sin(leg.pitch - leg.toe);
  const low = Math.min(ball, heel, toe);
  if (low >= 0) return leg;
  ankle[1] -= low;
  const solved = solveLeg(hip, ankle);
  return { ...leg, ...solved, ankle: leg.pitch + solved.flex - solved.knee };
}

/** Joint angles of one arm, in time with the opposite leg. */
export function armAt(P, g, legPhase, side, wander = 0) {
  const L = g.level;
  const m = side === 'left' ? 1 : -1;
  // Peak forward reach coincides with the opposite knee's highest point.
  const top = g.duty + P.topAt * (1 - g.duty);
  const slip = P.armOffBeat * (side === 'left' ? 1 : -0.45) + P.armOffBeat * 0.35 * wander;
  const phase = legPhase + 0.5 - top - P.armLag - slip;
  const wave = swingWave(phase, P.armWhip);
  const pure = Math.cos(phase * TAU);
  const uneven = 1 - P.armOffBeat * (side === 'left' ? 1.6 : 0);
  const swing = track([[0, 0], [0.35, 11], [1, P.armSwing * 0.52], [2, P.armSwing]], L) * uneven * (1 + 0.14 * g.accel);
  const centre = track([[0, 3], [0.35, 1], [1, -4 + P.armCentre * 0.3], [2, P.armCentre]], L);
  const flex = centre + swing * wave;
  const energy = track([[0, 0], [0.35, 0.3], [1, 0.55], [2, 1]], L);
  const bend = track([[0, 15], [0.35, 52], [1, mix(88, P.elbow, 0.75)], [2, P.elbow]], L);
  // The elbow closes as the hand comes up and opens as it drives past the hip.
  const passing = 1 - pure * pure;
  const elbow = clamp(bend + energy * (P.elbowFront * pure - P.elbowOpen * passing * (0.6 - 0.4 * Math.sin(phase * TAU)) - 4), 4, 128);
  const back = clamp(-pure);
  return {
    flex: flex * RAD,
    elbow: elbow * RAD,
    out: (track([[0, 9], [1, 10], [2, P.elbowOut]], L) + energy * 7 * back) * RAD,
    across: track([[0, 6], [1, 16], [2, P.armAcross]], L) * (0.55 + 0.45 * pure) * RAD,
    twist: track([[0, 12], [1, 20], [2, 14 + P.armAcross * 0.6]], L) * mix(1, 0.62 + 0.38 * pure, energy) * RAD,
    curl: track([[0, 0.12], [1, 0.3], [2, P.handCurl]], L),
    wrist: (energy * -7 * Math.cos((phase - 0.09) * TAU) - 4) * RAD,
    collar: { lift: (energy * (P.shoulderLift + 3 * clamp(wave))) * RAD, reach: energy * 7 * wave * RAD },
    m,
  };
}

/** Trunk, neck and head. */
export function trunkAt(P, g, phase, idle = 0, breath = 0) {
  const L = g.level;
  const amount = track([[0, 0], [0.35, 0.4], [1, 0.62], [2, 1]], L);
  const lean = track([[0, 0.5], [0.35, 2], [1, 3 + P.lean * 0.3], [2, P.lean]], L) + g.accel * 32;
  // The spine can only wind so far, so big settings ease into a limit.
  const counter = 34 * Math.tanh((P.torsoLink * (0.62 * P.hipTurn + P.chestTurn)) / 34) * amount;
  const wave = Math.cos((phase - swayPhase(g)) * TAU);
  const beat = Math.cos((phase - g.duty * 0.55) * 2 * TAU);
  const late = Math.cos((phase - g.duty * 0.55 - 0.07) * 2 * TAU);
  const loose = P.headWobble;
  const chest = {
    lean: (lean + amount * P.torsoLink * 1.7 * beat + breath * 0.7) * RAD,
    turn: counter * Math.cos((phase - 0.95) * TAU) * RAD,
    side: (-P.torsoLink * P.hipDrop * 0.55 * amount * wave - idle * 1.6) * RAD,
  };
  const head = {
    // Steady gaze plus whatever share of the body's motion leaks through.
    pitch: (lean * P.headLean + P.headTilt * mix(0.8, 1, clamp(L)) + g.accel * 8 + amount * (loose * 7 * late + P.headBob * 130 * late)) * RAD,
    turn: (P.headTurn * amount * Math.cos((phase - 0.02) * TAU) + loose * 0.6 * (chest.turn / RAD)) * RAD,
    side: (loose * amount * 5.5 * Math.cos((phase - swayPhase(g) - 0.06) * TAU) + loose * (chest.side / RAD)) * RAD,
    lift: -P.headBob * amount * 0.5 * beat,
  };
  return { chest, head };
}
