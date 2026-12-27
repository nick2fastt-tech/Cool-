// The "set" position in the starting blocks, solved with IK for all four limbs.
import { Quaternion, Vector3 } from 'three';
import { ARM_REST_ANGLE, LENGTHS, REST } from '../character/rig.js';
import { RAD } from './curves.js';
import { hipJoint } from './gait.js';
import { solveLeg } from './ik.js';

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const rot = (axis, a) => new Quaternion().setFromAxisAngle(axis, a);
const mul = (...q) => q.reduce((acc, r) => acc.multiply(r), new Quaternion());
const half = (a, b, t = 0.5) => new Quaternion().slerpQuaternions(a, b, t);

/** Foot plates: where each foot sits, and its angle. */
export const PLATES = {
  left: { z: -0.12, x: 0.1, tilt: 52 },
  right: { z: -0.47, x: -0.1, tilt: 62 },
};
const WRIST = 0.185; // height of the wrists with the fingertips down
const PELVIS = { x: 0, y: 0.81, z: -0.17 };

/** The set pose for a given leg length. Leans in until straight arms reach the track. */
export function blocksPose(legs = 1) {
  const reach = WRIST + (LENGTHS.upperArm + LENGTHS.forearm) * 0.985;
  let low = 90, high = 150, pose;
  for (let i = 0; i < 9; i++) {
    const lean = (low + high) / 2;
    pose = setPose(legs, lean * RAD);
    if (pose.shoulder > reach) low = lean; else high = lean;
  }
  return pose;
}

function setPose(legs, LEAN) {
  const W = {};
  const pel = { x: PELVIS.x, z: PELVIS.z, turn: 0, drop: 0, tilt: 84 * RAD };
  W.pelvis = rot(X, pel.tilt);
  W.chest = rot(X, LEAN);
  W.spine = half(W.pelvis, W.chest);
  W.head = rot(X, LEAN - 21 * RAD);
  W.neck = half(W.chest, W.head, 0.5);

  // Where the chain of the spine carries the shoulders.
  const hang0 = REST.pelvis[1] - REST.hip[1];
  const position = [PELVIS.x, (PELVIS.y - hang0) * legs + hang0, PELVIS.z * legs];
  const at = new Vector3(...position);
  let height = 0, hands = 0;
  const link = (q, from, to) => at.add(new Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).applyQuaternion(q));
  link(W.pelvis, REST.pelvis, REST.spine);
  link(W.spine, REST.spine, REST.chest);
  const chest = at.clone();

  for (const side of ['left', 'right']) {
    const m = side === 'left' ? 1 : -1;
    const p = PLATES[side];
    const r = p.tilt * RAD;
    const up = REST.ankle[1] - REST.ball[1], fwd = REST.ankle[2] - REST.ball[2];
    const ball = [p.x, 0.045, p.z];
    const ankle = [ball[0], ball[1] + up * Math.cos(r) - fwd * Math.sin(r), ball[2] + up * Math.sin(r) + fwd * Math.cos(r)];
    const leg = solveLeg(hipJoint(pel, PELVIS.y, side), ankle);
    const plane = rot(Z, leg.abd);
    W[`${side}Thigh`] = mul(plane, rot(X, -leg.flex));
    W[`${side}LowerLeg`] = mul(plane, rot(X, leg.knee - leg.flex));
    W[`${side}Foot`] = rot(X, r);
    W[`${side}Toes`] = rot(X, r - 34 * RAD);
    W[`${side}Hip`] = half(W.pelvis, W[`${side}Thigh`]);
    W[`${side}Knee`] = half(W[`${side}Thigh`], W[`${side}LowerLeg`]);
    W[`${side}Ankle`] = half(W[`${side}LowerLeg`], W[`${side}Foot`]);

    // Arms: straight down to the line, just wider than the shoulders.
    const collar = W.chest.clone();
    const shoulder = chest.clone()
      .add(new Vector3(m * REST.clavicle[0], REST.clavicle[1] - REST.chest[1], REST.clavicle[2] - REST.chest[2]).applyQuaternion(W.chest))
      .add(new Vector3(m * (REST.shoulder[0] - REST.clavicle[0]), REST.shoulder[1] - REST.clavicle[1], REST.shoulder[2] - REST.clavicle[2]).applyQuaternion(collar));
    height = shoulder.y;
    hands = shoulder.z + 0.03;
    const wrist = new Vector3(m * 0.235, WRIST, shoulder.z + 0.015);
    const to = wrist.clone().sub(shoulder);
    const A = LENGTHS.upperArm, B = LENGTHS.forearm;
    const d = Math.min(to.length(), (A + B) * 0.998);
    const elbow = Math.PI - Math.acos((A * A + B * B - d * d) / (2 * A * B));
    const lead = Math.acos((A * A + d * d - B * B) / (2 * A * d));
    const pitch = Math.atan2(to.z, Math.hypot(to.x, to.y)) - lead;
    const out = Math.atan2(to.x, -to.y);
    const hang = rot(Z, -m * ARM_REST_ANGLE);
    const plate = mul(rot(Z, out), rot(X, -pitch));
    const fore = mul(plate, rot(X, -elbow));
    // Hands turn out and bridge on the fingertips.
    const hand = mul(rot(Y, m * 62 * RAD), rot(Z, m * 14 * RAD));
    W[`${side}Clavicle`] = collar;
    W[`${side}UpperArm`] = mul(plate, hang);
    W[`${side}Forearm`] = mul(fore, half(new Quaternion(), rot(Y, m * 62 * RAD), 0.6), hang);
    W[`${side}Hand`] = mul(hand, hang);
    W[`${side}Fingers`] = mul(hand, rot(Z, m * 0.62), hang);
    W[`${side}Fingertips`] = mul(hand, rot(Z, m * 0.9), hang);
    W[`${side}Shoulder`] = half(collar, W[`${side}UpperArm`]);
    W[`${side}Elbow`] = half(W[`${side}UpperArm`], W[`${side}Forearm`]);
  }
  return { W, position, shoulder: height, hands };
}
