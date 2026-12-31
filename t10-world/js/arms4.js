// A second pair of arms: each lower arm does what the upper arm of the other side does, mirrored.
import { THREE } from './util.js';
const SRC = [11, 12, 13, 7, 8, 9], q = new Float32Array(4), l = new Float32Array(4), W = new Float32Array(24), T = new Float32Array(18);
const mul = (a, i, b, j, o, k) => { const x = a[i], y = a[i + 1], z = a[i + 2], w = a[i + 3], X = b[j], Y = b[j + 1], Z = b[j + 2], V = b[j + 3]; o[k] = w * X + x * V + y * Z - z * Y; o[k + 1] = w * Y - x * Z + y * V + z * X; o[k + 2] = w * Z + x * Y - y * X + z * V; o[k + 3] = w * V - x * X - y * Y - z * Z; };
const turn = (a, i, x, y, z, o, k) => { const X = a[i], Y = a[i + 1], Z = a[i + 2], V = a[i + 3], cx = 2 * (Y * z - Z * y), cy = 2 * (Z * x - X * z), cz = 2 * (X * y - Y * x); o[k] += x + V * cx + Y * cz - Z * cy; o[k + 1] += y + V * cy + Z * cx - X * cz; o[k + 2] += z + V * cz + X * cy - Y * cx; };
/** D from o on: six bones as rows of a matrix. Q, P: where all bones are, jp: where they rest, x: the six extra joints */
export function arms4(D, o, Q, P, jp, x) {
  for (let i = 0; i < 6; i++, o += 12) {
    const s = SRC[i] * 4, k = i * 4, t = i * 3; q[0] = -Q[12]; q[1] = -Q[13]; q[2] = -Q[14]; q[3] = Q[15]; mul(q, 0, Q, s, l, 0); l[1] = -l[1]; l[2] = -l[2]; mul(Q, 12, l, 0, W, k);
    if (i % 3 === 0) { T[t] = P[9]; T[t + 1] = P[10]; T[t + 2] = P[11]; turn(Q, 12, x[i][0] - jp[9], x[i][1] - jp[10], x[i][2] - jp[11], T, t); } else { const a = x[i - 1], b = x[i]; T[t] = T[t - 3]; T[t + 1] = T[t - 2]; T[t + 2] = T[t - 1]; turn(W, k - 4, b[0] - a[0], b[1] - a[1], b[2] - a[2], T, t); }
    const X = W[k], Y = W[k + 1], Z = W[k + 2], V = W[k + 3], r0 = 1 - 2 * (Y * Y + Z * Z), r1 = 2 * (X * Y - V * Z), r2 = 2 * (X * Z + V * Y), r3 = 2 * (X * Y + V * Z), r4 = 1 - 2 * (X * X + Z * Z), r5 = 2 * (Y * Z - V * X), r6 = 2 * (X * Z - V * Y), r7 = 2 * (Y * Z + V * X), r8 = 1 - 2 * (X * X + Y * Y), a = x[i][0], b = x[i][1], c = x[i][2];
    D[o] = r0; D[o + 1] = r1; D[o + 2] = r2; D[o + 3] = T[t] - r0 * a - r1 * b - r2 * c; D[o + 4] = r3; D[o + 5] = r4; D[o + 6] = r5; D[o + 7] = T[t + 1] - r3 * a - r4 * b - r5 * c; D[o + 8] = r6; D[o + 9] = r7; D[o + 10] = r8; D[o + 11] = T[t + 2] - r6 * a - r7 * b - r8 * c;
  }
}
/** the same for a body with real bones: a skeleton with six more */
export function skel4(b, x, jp) {
  const M = (q, a) => q.set(a.x, -a.y, -a.z, a.w), e = x.map((p, i) => { const n = new THREE.Bone(), f = i % 3 ? x[i - 1] : [jp[9], jp[10], jp[11]]; n.position.set(p[0] - f[0], p[1] - f[1], p[2] - f[2]); return n; }), Q = new THREE.Quaternion();
  e.forEach((n, i) => (i % 3 ? e[i - 1] : b.bones[3]).add(n)); const s = new THREE.Skeleton([...b.bones, ...e], [...b.skel.boneInverses, ...x.map(p => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]))]), up = s.update.bind(s);
  s.update = () => { for (const k of [0, 3]) { const c = b.bones[k ? 6 : 10], a = SRC[k]; M(e[k].quaternion, Q.multiplyQuaternions(c.quaternion, b.bones[a].quaternion)); M(e[k + 1].quaternion, b.bones[a + 1].quaternion); M(e[k + 2].quaternion, b.bones[a + 2].quaternion); e[k].updateMatrixWorld(true); } up(); }; s.x4 = e; return s;
}
