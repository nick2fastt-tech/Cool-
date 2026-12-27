// The 400 m oval in world space. The home straight runs along +Z and ends at
// the finish line (z = 0); the infield is on the runner's left (+X).
export const STRAIGHT = 84.39;
export const LANE = 1.22;
export const LANES = 8;
export const CENTRE_X = 36.8; // the bends turn about this line; lane 1 is exactly 400 m
export const INNER = CENTRE_X - LANE / 2; // radius of the inside edge
export const OUTER = INNER + LANE * LANES;

/** 60 m and 100 m start on the straight extension instead of the bend. */
export const usesChute = (metres) => metres <= 110;

/**
 * Where a runner in `lane` is with `d` metres to go, and which way they face.
 * Negative d is past the line. `out` is filled and returned.
 */
export function place(lane, d, chute, out = {}) {
  const r = CENTRE_X + lane * LANE;
  const half = Math.PI * r;
  let a;
  if (d < 0) { // easing down round the next bend
    a = -d / r;
    out.x = CENTRE_X - r * Math.cos(a); out.z = r * Math.sin(a); out.yaw = a; out.bend = 1;
  } else if (d <= STRAIGHT || chute) {
    out.x = -lane * LANE; out.z = -d; out.yaw = 0; out.bend = 0;
  } else if (d <= STRAIGHT + half) {
    a = (d - STRAIGHT) / r;
    out.x = CENTRE_X - r * Math.cos(a); out.z = -STRAIGHT - r * Math.sin(a); out.yaw = -a; out.bend = 1;
  } else if (d <= 2 * STRAIGHT + half) {
    out.x = CENTRE_X + r; out.z = d - 2 * STRAIGHT - half; out.yaw = -Math.PI; out.bend = 0;
  } else {
    a = (d - 2 * STRAIGHT - half) / r;
    out.x = CENTRE_X + r * Math.cos(a); out.z = r * Math.sin(a); out.yaw = -Math.PI - a; out.bend = 1;
  }
  out.radius = r;
  return out;
}
