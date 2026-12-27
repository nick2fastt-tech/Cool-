// The athlete's skeleton: joint names, hierarchy and rest-pose positions.
// Plain data with no Three.js dependency, so the mesh baker, the animator and
// the tests all read the same measurements.
//
// Axes: +Y up, +Z is the direction the athlete runs, +X is the athlete's left.
// Units are metres; the athlete stands 1.80 m tall.

const ARM_REST = (40 * Math.PI) / 180; // arms are modelled 40° away from the body
export const ARM_DIR = [Math.sin(ARM_REST), -Math.cos(ARM_REST), 0];
export const ARM_REST_ANGLE = ARM_REST;

const along = (o, d, len) => [o[0] + d[0] * len, o[1] + d[1] * len, o[2] + d[2] * len];

const SHOULDER = [0.182, 1.452, -0.015];
const ELBOW = along(SHOULDER, ARM_DIR, 0.3);
const WRIST = along(SHOULDER, ARM_DIR, 0.562);
const KNUCKLE = along(SHOULDER, ARM_DIR, 0.655);
const FINGER_MID = along(SHOULDER, ARM_DIR, 0.698);
const HIP = [0.095, 0.93, 0];
const KNEE = [0.1, 0.505, 0.004];
const ANKLE = [0.104, 0.085, -0.016];
const BALL = [0.108, 0.02, 0.112];

export const REST = {
  pelvis: [0, 0.965, -0.005],
  spine: [0, 1.085, -0.012],
  chest: [0, 1.235, -0.018],
  neck: [0, 1.5, -0.025],
  head: [0, 1.6, -0.004],
  clavicle: [0.03, 1.465, 0.0],
  shoulder: SHOULDER,
  elbow: ELBOW,
  wrist: WRIST,
  knuckle: KNUCKLE,
  fingerMid: FINGER_MID,
  hip: HIP,
  knee: KNEE,
  ankle: ANKLE,
  ball: BALL,
};

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const LENGTHS = {
  thigh: dist(HIP, KNEE),
  shank: dist(KNEE, ANKLE),
  leg: dist(HIP, KNEE) + dist(KNEE, ANKLE),
  upperArm: dist(SHOULDER, ELBOW),
  forearm: dist(ELBOW, WRIST),
};

// Joints marked "half" sit exactly on a joint and carry half of its bend.
// Skin around the knee, elbow, shoulder, hip and ankle follows them, which
// keeps the limb's volume when it folds instead of pinching flat.
const limb = (side) => {
  const m = side === 'left' ? 1 : -1;
  const at = (p) => [p[0] * m, p[1], p[2]];
  return {
    arm: [
      [`${side}Clavicle`, 'chest', at(REST.clavicle)],
      [`${side}Shoulder`, `${side}Clavicle`, at(REST.shoulder)], // half
      [`${side}UpperArm`, `${side}Shoulder`, at(REST.shoulder)],
      [`${side}Elbow`, `${side}UpperArm`, at(REST.elbow)], // half
      [`${side}Forearm`, `${side}Elbow`, at(REST.elbow)],
      [`${side}Hand`, `${side}Forearm`, at(REST.wrist)],
      [`${side}Fingers`, `${side}Hand`, at(REST.knuckle)],
      [`${side}Fingertips`, `${side}Fingers`, at(REST.fingerMid)],
    ],
    leg: [
      [`${side}Hip`, 'pelvis', at(REST.hip)], // half
      [`${side}Thigh`, `${side}Hip`, at(REST.hip)],
      [`${side}Knee`, `${side}Thigh`, at(REST.knee)], // half
      [`${side}LowerLeg`, `${side}Knee`, at(REST.knee)],
      [`${side}Ankle`, `${side}LowerLeg`, at(REST.ankle)], // half
      [`${side}Foot`, `${side}Ankle`, at(REST.ankle)],
      [`${side}Toes`, `${side}Foot`, at(REST.ball)],
    ],
  };
};

const L = limb('left');
const R = limb('right');

/** Ordered joint list: { name, parent, rest }. Parents always come first. */
export const JOINTS = [
  ['pelvis', null, REST.pelvis],
  ['spine', 'pelvis', REST.spine],
  ['chest', 'spine', REST.chest],
  ['neck', 'chest', REST.neck],
  ['head', 'neck', REST.head],
  ...L.arm,
  ...R.arm,
  ...L.leg,
  ...R.leg,
].map(([name, parent, rest]) => ({ name, parent, rest }));

export const JOINT_INDEX = Object.fromEntries(JOINTS.map((j, i) => [j.name, i]));
export const SIDES = ['left', 'right'];

/** Where a joint sits once the legs are `legs` times as long. */
export const stretchRest = ([x, y, z], legs) => {
  const k = legs - 1, t = Math.min(1, Math.max(0, (y - 0.1) / 0.3));
  return [x, y + k * Math.min(y, REST.hip[1]), z * (1 + k * (1 - t * t * (3 - 2 * t)))];
};
