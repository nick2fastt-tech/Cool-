// What makes each running style its own technique, independent of the sliders:
// posture, rhythm, ground contact and the shape of each joint's motion.
// Angles in degrees, distances in metres, cadence in steps per second.
import { TYPE_DEFAULTS, categoryById, toValue } from './settings.js';

const STYLES = {
  standard: {
    lean: 9, cadence: 4.5, duty: 0.178, touchdown: 0.352, reach: 0.8,
    landPitch: 9, pushPitch: 62, rollStart: 0.34,
    kneeAtTop: 97, driveShare: 0.36, foldAt: 0.36, toesUp: -8,
    armCentre: -8, elbowFront: 13, elbowOpen: 13, elbowOut: 11, armAcross: 13, armLag: 0.0,
    chestTurn: 4, shoulderLift: 0, pelvisTilt: 7, handCurl: 0.35, headLean: 0.42, bounce: 1,
  },
  power: {
    lean: 14, cadence: 4.55, duty: 0.186, touchdown: 0.34, reach: 0.802,
    landPitch: 14, pushPitch: 70, rollStart: 0.24,
    kneeAtTop: 104, driveShare: 0.41, foldAt: 0.32, toesUp: -17,
    armCentre: -7, elbowFront: 17, elbowOpen: 27, elbowOut: 16, armAcross: 4, armLag: -0.015,
    chestTurn: 7, shoulderLift: 5, pelvisTilt: 10, handCurl: -0.45, headLean: 0.55, bounce: 1.12,
  },
  smooth: {
    lean: 5.5, cadence: 4.3, duty: 0.174, touchdown: 0.368, reach: 0.796,
    landPitch: 4, pushPitch: 55, rollStart: 0.42,
    kneeAtTop: 88, driveShare: 0.29, foldAt: 0.41, toesUp: -2,
    armCentre: -3, elbowFront: 5, elbowOpen: 3, elbowOut: 11, armAcross: 11, armLag: 0.03,
    chestTurn: 2, shoulderLift: -3, pelvisTilt: 4, handCurl: 0.15, headLean: 0.25, bounce: 0.82,
  },
};

const ARM_STYLES = {
  relaxed: { centre: 3, elbowOut: -1, across: 4, whip: -0.12, lift: -2, curl: 0.12, open: -4 },
  balanced: { centre: 0, elbowOut: 0, across: 0, whip: 0, lift: 0, curl: 0, open: 0 },
  aggressive: { centre: -2, elbowOut: 3, across: -4, whip: 0.22, lift: 5, curl: -0.3, open: 9 },
};
const LEG_STYLES = {
  natural: { lift: 0, kneeAtTop: 0, driveShare: 0, toesUp: 0, foldAt: 0 },
  high: { lift: 8, kneeAtTop: 9, driveShare: 0.05, toesUp: -8, foldAt: -0.02 },
  relaxed: { lift: -6, kneeAtTop: -14, driveShare: -0.06, toesUp: 7, foldAt: 0.03 },
};

/** Turns a build's animation settings into one flat set of physical numbers. */
export function resolveTechnique({ type, arms, knees, head, hips }) {
  const t = STYLES[type];
  const a = ARM_STYLES[arms.style];
  const l = LEG_STYLES[knees.style];
  const real = (cat, id, v) => toValue(categoryById[cat].sliders.find((s) => s.id === id), v);
  const sway = real('hips', 'stability', hips.stability) / 100;
  const range = real('hips', 'range', hips.range);
  return {
    lean: t.lean,
    cadence: t.cadence,
    duty: t.duty,
    touchdown: t.touchdown,
    contact: t.reach + real('hips', 'drive', hips.drive) / 100,
    landPitch: t.landPitch,
    pushPitch: t.pushPitch + real('hips', 'drive', hips.drive) * 0.45,
    rollStart: t.rollStart,

    lift: real('knees', 'height', knees.height) + l.lift,
    topAt: real('knees', 'drive', knees.drive) / 100,
    fold: real('knees', 'recovery', knees.recovery),
    foldAt: t.foldAt + l.foldAt - (real('knees', 'recovery', knees.recovery) - 120) * 0.0011,
    kneeAtTop: t.kneeAtTop + l.kneeAtTop,
    driveShare: t.driveShare + l.driveShare, // how far the thigh has come when the heel is tightest
    toesUp: t.toesUp + l.toesUp,
    kneeUneven: real('knees', 'sync', knees.sync) / 100,

    armSwing: real('arms', 'range', arms.range) / 2,
    armWhip: Math.max(0.6, real('arms', 'speed', arms.speed) + a.whip),
    armCentre: t.armCentre + a.centre,
    elbow: real('arms', 'bend', arms.bend),
    elbowFront: t.elbowFront,
    elbowOpen: Math.max(0, t.elbowOpen + a.open),
    elbowOut: t.elbowOut + a.elbowOut,
    armAcross: t.armAcross + a.across,
    armLag: t.armLag,
    armOffBeat: real('arms', 'sync', arms.sync) / 100,
    shoulderLift: t.shoulderLift + a.lift,
    handCurl: t.handCurl + a.curl,

    headTilt: real('head', 'tilt', head.tilt),
    headWobble: real('head', 'stability', head.stability) / 100,
    headTurn: real('head', 'rotation', head.rotation),
    headBob: real('head', 'bob', head.bob) / 1000,
    headLean: t.headLean,

    hipTurn: real('hips', 'rotation', hips.rotation) * (0.5 + 0.5 * range),
    hipSway: 0.05 * sway * (0.4 + 0.6 * range),
    hipDrop: 5.2 * range * (0.55 + sway),
    hipBounce: (0.45 + sway * 1.65) * t.bounce,
    pelvisTilt: t.pelvisTilt + real('hips', 'drive', hips.drive) * 0.5,
    torsoLink: real('hips', 'torso', hips.torso),
    chestTurn: t.chestTurn,
  };
}

export const defaultTechnique = (type) => resolveTechnique({ type, ...TYPE_DEFAULTS[type] });
