// Signed-distance primitives used to sculpt the athlete.
export const len = Math.hypot;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Smooth union, subtraction and intersection (polynomial, radius k). */
export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ssub = (a, cut, k) => smax(a, -cut, k);

export const sphere = (x, y, z, c, r) => len(x - c[0], y - c[1], z - c[2]) - r;

/** Ellipsoid (first-order distance), optionally tilted about X, Y or Z. */
export const ellipsoid = (x, y, z, c, r, rot) => {
  let px = x - c[0], py = y - c[1], pz = z - c[2];
  if (rot) {
    const [ax = 0, ay = 0, az = 0] = rot;
    if (az) { const s = Math.sin(-az), k = Math.cos(az); [px, py] = [px * k - py * s, px * s + py * k]; }
    if (ay) { const s = Math.sin(-ay), k = Math.cos(ay); [px, pz] = [px * k + pz * s, -px * s + pz * k]; }
    if (ax) { const s = Math.sin(-ax), k = Math.cos(ax); [py, pz] = [py * k - pz * s, py * s + pz * k]; }
  }
  const k0 = len(px / r[0], py / r[1], pz / r[2]);
  const k1 = len(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
  return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1;
};

/** Capsule whose radius tapers from r1 at a to r2 at b. */
export const cone = (x, y, z, a, b, r1, r2) => {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  const pax = x - a[0], pay = y - a[1], paz = z - a[2];
  const yy = pax * bax + pay * bay + paz * baz;
  const zz = yy - l2;
  const qx = pax * l2 - bax * yy, qy = pay * l2 - bay * yy, qz = paz * l2 - baz * yy;
  const x2 = qx * qx + qy * qy + qz * qz;
  const y2 = yy * yy * l2;
  const z2 = zz * zz * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
};

export const roundBox = (x, y, z, c, h, r) => {
  const qx = Math.abs(x - c[0]) - h[0] + r, qy = Math.abs(y - c[1]) - h[1] + r, qz = Math.abs(z - c[2]) - h[2] + r;
  return len(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};
