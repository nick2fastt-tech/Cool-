// Skin weights as a pure function of rest position. Because no mesh smoothing
// is involved, separate meshes (body, head, hands, shorts, shoes) that share a
// boundary always deform identically there and never open a seam.
import { JOINT_INDEX, REST } from '../src/character/rig.js';
import { arm, neck, toArm, torso } from './athlete-sdf.mjs';
import { smin, smoothstep } from './sdf.mjs';

/** Partition of unity along a chain: stops = [[joint, start, end], ...]. */
function chain(value, first, stops) {
  const out = [];
  let rest = 1;
  let current = first;
  for (const [name, a, b] of stops) {
    const s = smoothstep(a, b, value);
    out.push([current, rest * (1 - s)]);
    rest *= s;
    current = name;
  }
  out.push([current, rest]);
  return out;
}

export function armness(x, y, z) {
  const [, u] = toArm(x, y, z);
  if (y < 1.16 && x < 0.27) return 0; // hips and waist, not the arm
  if (u > 0.3) return 1;
  const t = smin(torso(x, y, z), neck(x, y, z), 0.03);
  return smoothstep(-0.034, 0.034, t - arm(x, y, z)) * smoothstep(-0.09, -0.02, u);
}

function armChain(u) {
  return chain(u, 'Clavicle', [
    ['Shoulder', -0.075, 0.015],
    ['UpperArm', 0.03, 0.13],
    ['Elbow', REST_U.elbow - 0.055, REST_U.elbow - 0.004],
    ['Forearm', REST_U.elbow + 0.004, REST_U.elbow + 0.055],
    ['Hand', REST_U.wrist - 0.024, REST_U.wrist + 0.02],
    ['Fingers', REST_U.knuckle - 0.008, REST_U.knuckle + 0.008],
    ['Fingertips', REST_U.mid - 0.006, REST_U.mid + 0.006],
  ]);
}
const REST_U = { elbow: 0.3, wrist: 0.562, knuckle: 0.655, mid: 0.695 };

function legChain(x, y, z) {
  // The hip crease runs from the crotch up and out to the hip bone.
  const crease = 0.868 + 0.72 * Math.min(x, 0.17) - (z < 0 ? 0.25 * z : 0);
  const s = crease - y;
  if (s > 0.1) {
    return chain(-y, 'Thigh', [
      ['Knee', -(REST.knee[1] + 0.062), -(REST.knee[1] + 0.003)],
      ['LowerLeg', -(REST.knee[1] - 0.003), -(REST.knee[1] - 0.062)],
      ['Ankle', -(REST.ankle[1] + 0.045), -(REST.ankle[1] + 0.008)],
      ['Foot', -(REST.ankle[1] - 0.0), -(REST.ankle[1] - 0.03)],
    ]);
  }
  return chain(s, 'pelvis', [
    ['Hip', -0.075, 0.002],
    ['Thigh', 0.0, 0.08],
  ]);
}

function torsoChain(x, y, z) {
  const list = chain(y, 'pelvis', [
    ['spine', 1.02, 1.13],
    ['chest', 1.16, 1.31],
    ['neck', 1.478, 1.535],
  ]);
  const tilt = y + 0.42 * z;
  const h = smoothstep(1.562, 1.612, tilt) * smoothstep(1.53, 1.56, y);
  const neckW = list.pop()[1];
  list.push(['neck', neckW * (1 - h)], ['head', neckW * h]);
  // Collarbone and trapezius ride with the shoulder.
  const c = smoothstep(0.03, 0.15, x) * smoothstep(1.3, 1.43, y) * 0.75;
  const chest = list.find((e) => e[0] === 'chest');
  list.push(['Clavicle', chest[1] * c]);
  chest[1] *= 1 - c;
  return list;
}

/** Returns [[jointIndex, weight] x4], normalised. */
export function skinWeights(px, y, z, kind = 'body') {
  const side = px >= 0 ? 'left' : 'right';
  const x = Math.abs(px);
  const acc = new Map();
  const add = (list, w, s = side) => {
    for (const [name, v] of list) {
      if (v * w < 1e-4) continue;
      const key = JOINT_INDEX[name] ?? JOINT_INDEX[s + name];
      acc.set(key, (acc.get(key) || 0) + v * w);
    }
  };
  if (kind === 'shoe') {
    const toes = smoothstep(REST.ball[2] - 0.03, REST.ball[2] + 0.03, z);
    // The collar follows the shin a little so it never cuts into the ankle.
    const collar = smoothstep(0.078, 0.115, y) * smoothstep(0.05, 0.0, z);
    add([['Toes', toes], ['Ankle', (1 - toes) * collar], ['Foot', (1 - toes) * (1 - collar)]], 1);
  } else {
    const a = kind === 'body' && (y > 0.95 || x > 0.32) ? armness(x, y, z) : 0;
    if (a > 0) add(armChain(toArm(x, y, z)[1]), a);
    if (a < 1) {
      if (y < 1.13) {
        const legs = legChain(x, y, z);
        // Blend across the midline so the seat and crotch stay one surface.
        const other = y > 0.8 ? 0.5 * smoothstep(0.03, 0, x) : 0;
        const t = smoothstep(1.02, 1.13, y);
        add(legs, (1 - a) * (1 - other) * (1 - t));
        if (other) add(legs, (1 - a) * other * (1 - t), side === 'left' ? 'right' : 'left');
        add([['spine', 1]], (1 - a) * t);
      } else add(torsoChain(x, y, z), 1 - a);
    }
  }
  const top = [...acc.entries()].sort((p, q) => q[1] - p[1]).slice(0, 4);
  const sum = top.reduce((s, e) => s + e[1], 0);
  while (top.length < 4) top.push([0, 0]);
  return top.map(([j, w]) => [j, w / sum]);
}
