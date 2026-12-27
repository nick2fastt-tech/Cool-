// Turns a signed-distance field into an even, quad-based triangle mesh.
// Naive surface nets, then vertices are relaxed along the surface and snapped
// back onto it, so muscles stay crisp and triangles stay regular.

export function surfaceNets(field, min, max, step, { relax = 3 } = {}) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / step) + 1);
  const [nx, ny, nz] = n;
  const id = (i, j, k) => i + nx * (j + ny * k);
  const val = new Float32Array(nx * ny * nz).fill(1);
  // Skip empty space in blocks; the field never changes faster than distance.
  const B = 4;
  const reach = B * step * Math.sqrt(3) * 0.5 * 1.7;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = field(min[0] + (i + B / 2) * step, min[1] + (j + B / 2) * step, min[2] + (k + B / 2) * step);
    const far = Math.abs(c) > reach;
    for (let kk = k; kk < Math.min(k + B, nz); kk++) for (let jj = j; jj < Math.min(j + B, ny); jj++) for (let ii = i; ii < Math.min(i + B, nx); ii++) {
      val[id(ii, jj, kk)] = far ? c : field(min[0] + ii * step, min[1] + jj * step, min[2] + kk * step);
    }
  }
  const vert = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const tri = [];
  const corner = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const EDGES = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = id(i, j, k);
    let mask = 0;
    for (let c = 0; c < 8; c++) if (val[o + corner[c]] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (const [a, b] of EDGES) {
      const va = val[o + corner[a]], vb = val[o + corner[b]];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t;
      sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
      sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
      cnt++;
    }
    vert[o] = pos.length;
    pos.push([min[0] + (i + sx / cnt) * step, min[1] + (j + sy / cnt) * step, min[2] + (k + sz / cnt) * step]);
  }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) tri.push([a, b, c], [a, c, d]);
    else tri.push([a, c, b], [a, d, c]);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = id(i, j, k), v = val[o] < 0;
    if (v !== val[o + 1] < 0) quad(vert[o], vert[o - nx], vert[o - nx - nx * ny], vert[o - nx * ny], v);
    if (v !== val[o + nx] < 0) quad(vert[o], vert[o - nx * ny], vert[o - 1 - nx * ny], vert[o - 1], v);
    if (v !== val[o + nx * ny] < 0) quad(vert[o], vert[o - 1], vert[o - 1 - nx], vert[o - nx], v);
  }

  const nbr = neighbours(pos.length, tri);
  const normals = pos.map((p) => gradient(field, p));
  const snap = (p) => {
    for (let s = 0; s < 3; s++) {
      const d = field(p[0], p[1], p[2]);
      const g = gradient(field, p);
      p[0] -= g[0] * d * 0.9; p[1] -= g[1] * d * 0.9; p[2] -= g[2] * d * 0.9;
    }
  };
  pos.forEach(snap);
  for (let r = 0; r < relax; r++) {
    const next = pos.map((p, i) => {
      const N = nbr[i];
      if (N.length < 3) return p;
      const m = [0, 0, 0];
      for (const q of N) { m[0] += pos[q][0]; m[1] += pos[q][1]; m[2] += pos[q][2]; }
      const d = [m[0] / N.length - p[0], m[1] / N.length - p[1], m[2] / N.length - p[2]];
      const g = normals[i];
      const dn = d[0] * g[0] + d[1] * g[1] + d[2] * g[2];
      return [p[0] + (d[0] - g[0] * dn) * 0.6, p[1] + (d[1] - g[1] * dn) * 0.6, p[2] + (d[2] - g[2] * dn) * 0.6];
    });
    next.forEach((p, i) => { snap(p); pos[i] = p; normals[i] = gradient(field, p); });
  }
  return { pos, tri, normals, nbr };
}

export function neighbours(count, tri) {
  const sets = Array.from({ length: count }, () => new Set());
  for (const [a, b, c] of tri) { sets[a].add(b).add(c); sets[b].add(a).add(c); sets[c].add(a).add(b); }
  return sets.map((s) => [...s]);
}

export function gradient(field, [x, y, z], e = 0.0012) {
  const g = [
    field(x + e, y, z) - field(x - e, y, z),
    field(x, y + e, z) - field(x, y - e, z),
    field(x, y, z + e) - field(x, y, z - e),
  ];
  const l = Math.hypot(...g) || 1;
  return [g[0] / l, g[1] / l, g[2] / l];
}
