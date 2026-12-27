// Closed-form two-bone leg solver.
//
// The leg lives in a plane that swings sideways about the hip (abduction) and
// folds inside that plane (flexion, knee). Solving for exactly these three
// angles means stance (IK) and swing (curves) speak the same language, so the
// hand-over between them is seamless.
import { LENGTHS } from '../character/rig.js';

const { thigh: A, shank: B } = LENGTHS;
export const MAX_REACH = (A + B) * 0.9995;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * @param {number[]} hip   hip joint position
 * @param {number[]} ankle ankle target
 * @returns {{flex:number, abd:number, knee:number}} radians; flex + is forward
 */
export function solveLeg(hip, ankle) {
  const dx = ankle[0] - hip[0], dy = ankle[1] - hip[1], dz = ankle[2] - hip[2];
  const abd = Math.atan2(dx, -dy);
  const down = Math.hypot(dx, dy);
  const d = clamp(Math.hypot(down, dz), Math.abs(A - B) + 0.01, MAX_REACH);
  const toAnkle = Math.atan2(dz, down);
  const atHip = Math.acos(clamp((A * A + d * d - B * B) / (2 * A * d), -1, 1));
  const atKnee = Math.acos(clamp((A * A + B * B - d * d) / (2 * A * B), -1, 1));
  return { flex: toAnkle + atHip, abd, knee: Math.PI - atKnee };
}

/** Where the ankle ends up for given joint angles (forward kinematics). */
export function ankleOf(hip, { flex, abd, knee }) {
  const down = A * Math.cos(flex) + B * Math.cos(flex - knee);
  const fwd = A * Math.sin(flex) + B * Math.sin(flex - knee);
  return [hip[0] + down * Math.sin(abd), hip[1] - down * Math.cos(abd), hip[2] + fwd];
}
