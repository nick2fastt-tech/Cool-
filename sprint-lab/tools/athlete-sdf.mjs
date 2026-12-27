// The sculpt: a lean, muscular sprinter described as smooth-blended volumes.
// Every function takes a point on the athlete's LEFT half (callers mirror x).
import { ARM_DIR, REST } from '../src/character/rig.js';
import { clamp, cone, ellipsoid, len, mix, roundBox, smax, smin, smoothstep, sphere, ssub } from './sdf.mjs';

const S = REST.shoulder;
const ARM_N = [-ARM_DIR[1], ARM_DIR[0]]; // outward side of the hanging arm

/** World point -> arm space: [across (palm is -), along from shoulder, front]. */
export const toArm = (x, y, z) => {
  const qx = x - S[0], qy = y - S[1];
  return [qx * ARM_N[0] + qy * ARM_N[1], qx * ARM_DIR[0] + qy * ARM_DIR[1], z - S[2]];
};

export function torso(x, y, z) {
  let d = ellipsoid(x, y, z, [0, 1.3, -0.012], [0.142, 0.2, 0.104]); // ribcage
  d = smin(d, cone(x, y, z, [0, 1.435, -0.02], [0.13, 1.44, -0.02], 0.068, 0.056), 0.07); // girdle
  d = smin(d, ellipsoid(x, y, z, [0, 1.1, -0.004], [0.122, 0.17, 0.083]), 0.05); // waist
  d = smin(d, ellipsoid(x, y, z, [0, 0.965, -0.01], [0.15, 0.105, 0.098]), 0.06); // pelvis
  d = smin(d, ellipsoid(x, y, z, [0.112, 0.99, 0.006], [0.05, 0.075, 0.07], [0, 0, 0.12]), 0.04); // hip crest
  d = smin(d, ellipsoid(x, y, z, [0.074, 1.366, 0.055], [0.094, 0.07, 0.04], [-0.06, 0.26, 0.1]), 0.04); // pec
  d = smin(d, ellipsoid(x, y, z, [0.127, 1.275, -0.048], [0.045, 0.145, 0.058], [0, 0, -0.17]), 0.035); // lat
  d = smin(d, ellipsoid(x, y, z, [0.083, 1.375, -0.083], [0.075, 0.085, 0.034], [0, 0, 0.2]), 0.03); // shoulder blade
  d = smin(d, ellipsoid(x, y, z, [0.03, 1.12, -0.07], [0.028, 0.2, 0.024]), 0.03); // spinal erector
  d = smin(d, ellipsoid(x, y, z, [0.04, 1.12, 0.068], [0.036, 0.13, 0.016]), 0.026); // abdominals
  d = smin(d, ellipsoid(x, y, z, [0.09, 1.09, 0.035], [0.036, 0.1, 0.042], [0, 0, -0.1]), 0.03); // oblique
  d = smin(d, ellipsoid(x, y, z, [0.074, 0.908, -0.07], [0.078, 0.088, 0.068]), 0.03); // glute
  d = smin(d, cone(x, y, z, [0.012, 1.55, -0.036], [0.142, 1.468, -0.028], 0.034, 0.03), 0.045); // trapezius
  d = ssub(d, cone(x, y, z, [0, 1.02, -0.108], [0, 1.4, -0.128], 0.006, 0.008), 0.03); // spine groove
  d = ssub(d, cone(x, y, z, [0, 1.3, 0.118], [0, 1.42, 0.095], 0.004, 0.004), 0.016); // sternum
  d = ssub(d, cone(x, y, z, [0, 0.8, -0.145], [0, 0.93, -0.15], 0.012, 0.006), 0.03); // seat
  d = smin(d, cone(x, y, z, [0.02, 1.468, 0.044], [0.15, 1.484, 0.004], 0.0075, 0.009), 0.022); // collarbone
  return d;
}

export function neck(x, y, z) {
  let d = cone(x, y, z, [0, 1.47, -0.024], [0, 1.625, -0.004], 0.058, 0.0535);
  d = smin(d, cone(x, y, z, [0.014, 1.474, 0.036], [0.05, 1.63, -0.02], 0.011, 0.015), 0.016); // sternomastoid
  d = smin(d, sphere(x, y, z, [0, 1.535, 0.03], 0.012), 0.02); // larynx
  return d;
}

export function head(x, y, z) {
  let d = ellipsoid(x, y, z, [0, 1.715, -0.012], [0.0765, 0.0875, 0.0965]); // skull
  d = smin(d, ellipsoid(x, y, z, [0, 1.683, 0.034], [0.0635, 0.078, 0.058]), 0.03); // face
  d = smin(d, cone(x, y, z, [0.05, 1.628, 0.006], [0.014, 1.594, 0.068], 0.018, 0.0165), 0.034); // jaw
  d = smin(d, ellipsoid(x, y, z, [0, 1.588, 0.078], [0.02, 0.014, 0.0145]), 0.018); // chin
  d = smin(d, ellipsoid(x, y, z, [0.046, 1.668, 0.056], [0.019, 0.014, 0.0195], [0, 0.5, 0.2]), 0.034); // cheekbone
  d = smin(d, cone(x, y, z, [0.05, 1.706, 0.064], [0.01, 1.704, 0.0865], 0.0085, 0.0085), 0.016); // brow
  d = ssub(d, ellipsoid(x, y, z, [0.033, 1.686, 0.1], [0.0195, 0.0115, 0.019], [0, 0.25, 0]), 0.012); // eye socket
  d = smin(d, sphere(x, y, z, [0.0325, 1.6855, 0.0675], 0.0166), 0.004); // eye
  d = smin(d, cone(x, y, z, [0, 1.7, 0.088], [0, 1.658, 0.107], 0.0068, 0.0098), 0.012); // nose bridge
  d = smin(d, ellipsoid(x, y, z, [0.0105, 1.6535, 0.0985], [0.0088, 0.0072, 0.0105]), 0.007); // nostril wing
  d = smin(d, ellipsoid(x, y, z, [0, 1.6272, 0.0845], [0.0235, 0.0068, 0.0112]), 0.013); // upper lip
  d = smin(d, ellipsoid(x, y, z, [0, 1.6165, 0.0835], [0.0205, 0.0068, 0.0108]), 0.011); // lower lip
  d = ssub(d, ellipsoid(x, y, z, [0, 1.604, 0.098], [0.017, 0.004, 0.008]), 0.008); // under lip
  // ear
  let ear = ellipsoid(x, y, z, [0.0795, 1.677, -0.012], [0.0078, 0.031, 0.019], [0.15, -0.35, -0.12]);
  ear = ssub(ear, ellipsoid(x, y, z, [0.0885, 1.68, -0.004], [0.006, 0.019, 0.011], [0.15, -0.35, -0.12]), 0.005);
  return smin(d, ear, 0.007);
}

export function arm(x, y, z) {
  const [n, u, f] = toArm(x, y, z);
  // upper arm
  let d = cone(n, u, f, [-0.004, 0.0, 0], [0, 0.28, 0], 0.05, 0.037);
  d = smin(d, ellipsoid(n, u, f, [0.014, 0.05, 0.002], [0.05, 0.096, 0.061], [0, 0, -0.06]), 0.026); // deltoid
  d = smin(d, ellipsoid(n, u, f, [0.0, 0.166, 0.026], [0.036, 0.078, 0.034]), 0.016); // biceps
  d = smin(d, ellipsoid(n, u, f, [0.006, 0.148, -0.03], [0.04, 0.098, 0.034]), 0.018); // triceps
  // elbow and forearm
  d = smin(d, ellipsoid(n, u, f, [0, 0.3, -0.018], [0.024, 0.026, 0.02]), 0.02);
  d = smin(d, cone(n, u, f, [0, 0.3, 0.002], [0, 0.545, 0.002], 0.038, 0.0238), 0.026);
  d = smin(d, ellipsoid(n, u, f, [0.016, 0.365, 0.012], [0.032, 0.08, 0.034]), 0.018); // extensors
  d = smin(d, ellipsoid(n, u, f, [-0.015, 0.37, 0.004], [0.029, 0.086, 0.034]), 0.018); // flexors
  // The wrist is wider than it is thick.
  const w = smoothstep(0.46, 0.55, u);
  d = smin(d, ellipsoid(n, u, f, [0, 0.55, 0.002], [0.018, 0.05, 0.027]), mix(0.004, 0.02, w));
  return d;
}

const FINGERS = [
  // [knuckle along, knuckle front, spread, bone lengths, radius]
  { u: 0.652, f: 0.029, s: 0.07, l: [0.042, 0.026, 0.02], r: 0.0088 },
  { u: 0.657, f: 0.0095, s: 0.015, l: [0.046, 0.029, 0.021], r: 0.0091 },
  { u: 0.652, f: -0.0095, s: -0.04, l: [0.043, 0.027, 0.02], r: 0.0086 },
  { u: 0.642, f: -0.0275, s: -0.1, l: [0.034, 0.021, 0.018], r: 0.0077 },
];
const CURL = [0.3, 0.72, 1.05]; // relaxed runner's hand

export function hand(x, y, z) {
  const [n, u, f] = toArm(x, y, z);
  let d = roundBox(n, u, f, [0.0, 0.61, 0.0], [0.0125, 0.046, 0.037 - 0.006 * clamp((0.61 - u) / 0.05, 0, 1)], 0.0115);
  d = smin(d, ellipsoid(n, u, f, [-0.008, 0.598, 0.026], [0.014, 0.033, 0.016], [0.3, 0, 0]), 0.012); // thumb pad
  d = smin(d, ellipsoid(n, u, f, [-0.007, 0.605, -0.024], [0.012, 0.034, 0.013]), 0.012); // heel of hand
  let fingers = 1;
  for (const g of FINGERS) {
    let a = [0.001, g.u, g.f];
    let r = g.r;
    let one = 1;
    for (let i = 0; i < 3; i++) {
      const c = CURL[i];
      const b = [a[0] - Math.sin(c) * g.l[i], a[1] + Math.cos(c) * g.l[i], a[2] + g.s * g.l[i]];
      one = smin(one, cone(n, u, f, a, b, r, r * 0.93), 0.003);
      a = b;
      r *= 0.93;
    }
    fingers = Math.min(fingers, one);
  }
  d = smin(d, fingers, 0.007);
  let t = cone(n, u, f, [-0.006, 0.588, 0.028], [-0.017, 0.63, 0.046], 0.0125, 0.0105);
  t = smin(t, cone(n, u, f, [-0.017, 0.63, 0.046], [-0.026, 0.66, 0.045], 0.0102, 0.0088), 0.005);
  t = smin(t, cone(n, u, f, [-0.026, 0.66, 0.045], [-0.034, 0.681, 0.038], 0.0088, 0.0078), 0.005);
  return smin(d, t, 0.008);
}

export function leg(x, y, z) {
  let d = cone(x, y, z, [0.092, 0.9, -0.004], [0.1, 0.53, 0.004], 0.078, 0.05);
  d = smin(d, ellipsoid(x, y, z, [0.13, 0.725, 0.008], [0.044, 0.178, 0.058], [0, 0, 0.09]), 0.026); // vastus lateralis
  d = smin(d, ellipsoid(x, y, z, [0.1, 0.735, 0.05], [0.047, 0.172, 0.042], [0.1, 0, 0]), 0.022); // rectus femoris
  d = smin(d, ellipsoid(x, y, z, [0.073, 0.585, 0.034], [0.027, 0.058, 0.029], [0, 0, -0.15]), 0.016); // teardrop
  d = smin(d, ellipsoid(x, y, z, [0.126, 0.6, 0.03], [0.022, 0.07, 0.027], [0, 0, 0.15]), 0.016);
  d = smin(d, ellipsoid(x, y, z, [0.068, 0.8, -0.002], [0.045, 0.12, 0.055]), 0.03); // adductors
  d = smin(d, ellipsoid(x, y, z, [0.118, 0.685, -0.05], [0.037, 0.162, 0.041], [-0.06, 0, 0]), 0.02); // outer hamstring
  d = smin(d, ellipsoid(x, y, z, [0.078, 0.685, -0.052], [0.035, 0.167, 0.04], [-0.06, 0, 0]), 0.018); // inner hamstring
  // knee
  d = smin(d, ellipsoid(x, y, z, [0.1, 0.507, 0.004], [0.047, 0.052, 0.046]), 0.026);
  d = smin(d, ellipsoid(x, y, z, [0.1, 0.512, 0.043], [0.025, 0.031, 0.016]), 0.014); // kneecap
  d = smin(d, ellipsoid(x, y, z, [0.1, 0.448, 0.04], [0.013, 0.028, 0.012]), 0.014);
  // lower leg
  d = smin(d, cone(x, y, z, [0.1, 0.46, 0.002], [0.104, 0.1, -0.014], 0.042, 0.0295), 0.026);
  d = smin(d, ellipsoid(x, y, z, [0.079, 0.378, -0.036], [0.034, 0.09, 0.04], [-0.05, 0, 0.04]), 0.018); // calf, inner
  d = smin(d, ellipsoid(x, y, z, [0.122, 0.391, -0.034], [0.033, 0.084, 0.038], [-0.05, 0, -0.04]), 0.016); // calf, outer
  d = smin(d, ellipsoid(x, y, z, [0.108, 0.33, 0.014], [0.026, 0.12, 0.022]), 0.018); // shin
  d = smin(d, cone(x, y, z, [0.104, 0.2, -0.046], [0.104, 0.06, -0.056], 0.011, 0.013), 0.02); // achilles
  d = smin(d, sphere(x, y, z, [0.079, 0.104, -0.01], 0.0115), 0.014); // ankle bones
  d = smin(d, sphere(x, y, z, [0.129, 0.101, -0.018], 0.0115), 0.014);
  d = smin(d, cone(x, y, z, [0.104, 0.08, -0.014], [0.105, 0.05, 0.03], 0.03, 0.022), 0.02); // hidden inside the shoe
  return d;
}

// Loose running shorts: a shell around hips and thighs, open at waist and hem.
export const SHORTS = { waist: 1.045, hem: 0.735, hemOuter: 0.785, crotch: 0.845 };
export function shortsShell(x, y, z) {
  const hips = smin(torso(x, y, z), leg(x, y, z), 0.028) - 0.0095;
  const t = clamp((0.93 - y) / 0.2, 0, 1.3);
  const cx = mix(0.092, 0.104, t);
  let tube = len(x - cx, (z - 0.001) / 1.06) - mix(0.09, 0.106, t);
  tube = smax(tube, y - 0.99, 0.05);
  tube = smax(tube, 0.0035 - x, 0.006);
  let body = smax(hips, 0.86 - y, 0.02);
  body = smin(body, ellipsoid(x, y, z, [0, 0.965, -0.008], [0.166, 0.115, 0.114]), 0.03);
  let d = smin(body, tube, 0.03);
  d = smin(d, smax(hips, SHORTS.hem - 0.04 - y, 0.004), 0.006);
  if (y < SHORTS.crotch) d = smax(d, 0.0035 - x, 0.004);
  return d;
}
export const shorts = (x, y, z) => Math.max(shortsShell(x, y, z), y - SHORTS.waist, shortsHem(x) - y);
export const shortsHem = (x) => mix(SHORTS.hem, SHORTS.hemOuter, smoothstep(0.11, 0.2, x));

// ---- Footwear. All shoes share one last, centred on the ankle. ----
const outline = (x, z, grow = 0) => {
  let d = len(x - 0.105, (z + 0.05) * 0.95) - 0.031;
  d = smin(d, len((x - 0.107) * 1.05, (z - 0.03) * 0.55) - 0.032, 0.05);
  d = smin(d, len(x - 0.108, (z - 0.108) * 0.8) - 0.045, 0.05);
  d = smin(d, len((x - 0.1) * 1.05, z - 0.16) - 0.031, 0.05);
  return d - grow;
};
const toeSpring = (z) => 0.55 * Math.max(0, z - 0.125) ** 1.5;

function upper(x, y, z, lift) {
  y -= lift;
  let d = ellipsoid(x, y, z, [0.105, 0.045, -0.046], [0.0345, 0.046, 0.037]); // heel cup
  d = smin(d, cone(x, y, z, [0.105, 0.082, -0.016], [0.105, 0.045, 0.035], 0.0375, 0.034), 0.03); // collar, instep
  d = smin(d, ellipsoid(x, y, z, [0.108, 0.026, 0.1], [0.0445, 0.033, 0.062]), 0.034); // forefoot
  d = smin(d, ellipsoid(x, y, z, [0.101, 0.025, 0.155], [0.034, 0.023, 0.038]), 0.03); // toe box
  d = smin(d, ellipsoid(x, y, z, [0.105, 0.056, 0.045], [0.019, 0.018, 0.04], [0.42, 0, 0]), 0.012); // tongue
  return smax(d, y - mix(0.112, 0.094, smoothstep(-0.05, 0.0, z)), 0.006); // collar cut
}
const slab = (d2, y, lo, hi, r) => smax(d2, Math.abs(y - (lo + hi) / 2) - (hi - lo) / 2, r);

export const SHOES = {
  // Thin, stiff plate; almost nothing under the heel.
  spikes(x, y, z) {
    const yy = y - toeSpring(z);
    const sole = slab(outline(x, z, 0.0015), yy, 0, 0.012, 0.007);
    return smin(smax(upper(x, yy, z, 0), 0.006 - yy, 0.004), sole, 0.003);
  },
  // Tall curved forefoot foam under a rigid plate.
  super(x, y, z) {
    const yy = y - toeSpring(z) * 1.25;
    const top = mix(0.02, 0.027, smoothstep(-0.03, 0.09, z));
    const flare = 0.0045 + 0.003 * smoothstep(0.02, 0.1, z);
    const arch = 0.011 * Math.exp(-(((z - 0.018) / 0.03) ** 2));
    const sole = slab(outline(x, z, flare), yy, arch, top, 0.008);
    return smin(smax(upper(x, yy, z, 0.009), 0.012 - yy, 0.004), sole, 0.003);
  },
  // Cushioned daily trainer with a flared heel.
  trainer(x, y, z) {
    const yy = y - toeSpring(z) * 0.9;
    const top = mix(0.036, 0.026, smoothstep(-0.05, 0.12, z));
    const sole = slab(outline(x, z + 0.004, 0.0065), yy, 0, top, 0.01);
    return smin(smax(upper(x, yy, z, 0.011) - 0.0025, 0.012 - yy, 0.004), sole, 0.004);
  },
};

// ---- Hair ----
export const HAIR = {
  hightop(x, y, z) {
    let d = roundBox(x, y, z, [0, 1.772, -0.014], [0.071, 0.05, 0.083], 0.042);
    d = smin(d, head(x, y, z) - 0.004, 0.03);
    return Math.max(d, hairline(x, y, z, 0.004));
  },
  afro(x, y, z) {
    let d = ellipsoid(x, y, z, [0, 1.758, -0.026], [0.122, 0.11, 0.122]);
    const b = 0.0035 * Math.sin(x * 95 + 1) * Math.sin(y * 90) * Math.sin(z * 92 + 2);
    d = smax(d + b, hairline(x, y, z, 0.0), 0.02);
    return d;
  },
  locs(x, y, z) {
    let d = head(x, y, z) - 0.009;
    // Rows of locs falling from the crown to the nape.
    const a = Math.atan2(x, -(z + 0.012));
    const r = len(x, z + 0.012);
    d = Math.max(d - 0.004 * Math.cos(a * 11) * smoothstep(0.01, 0.05, r), hairline(x, y, z, 0.003));
    for (let i = 0; i < 6; i++) {
      const t = 0.09 + i * 0.33;
      const sx = Math.sin(t) * 0.074, sz = -0.012 - Math.cos(t) * 0.094;
      const drop = mix(1.535, 1.605, smoothstep(0.5, 1.9, t));
      d = smin(d, cone(x, y, z, [sx * 0.9, 1.715, sz * 0.93], [sx * 1.06, drop, sz * 1.02 - 0.006], 0.0125, 0.0095), 0.006);
    }
    return d;
  },
};

/** Negative where hair grows: above the forehead, around the ears, to the nape. */
export function hairline(x, y, z, inset = 0) {
  const ax = Math.abs(x);
  const front = 1.752 - 0.004 * smoothstep(0.03, 0.055, ax);
  const back = 1.625;
  const side = mix(1.655, 1.7, smoothstep(-0.03, 0.0, z));
  const temple = mix(side, front, smoothstep(0.022, 0.056, z));
  const line = mix(back, temple, smoothstep(-0.07, -0.02, z));
  return line + inset - y;
}
