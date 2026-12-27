// Sculpts, skins and packs the athlete into src/character/athlete.bin, and a
// lighter copy for the bots into athlete-lite.bin.
// Run with `npm run bake` after changing the sculpt or the skeleton.
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { arm, HAIR, hand, head, leg, neck, SHOES, shorts, SHORTS, shortsHem, shortsShell, toArm, torso } from './athlete-sdf.mjs';
import { clamp, mix, smin, smoothstep } from './sdf.mjs';
import { gradient, surfaceNets } from './surface-nets.mjs';
import { armness, skinWeights } from './weights.mjs';

const body = (px, y, z) => {
  const x = Math.abs(px);
  let d = torso(x, y, z);
  if (y > 1.4) {
    d = smin(d, neck(x, y, z), 0.03);
    if (y > 1.5) d = smin(d, head(x, y, z), 0.014);
  }
  if (y < 1.08) d = smin(d, leg(x, y, z), 0.028);
  if (x > 0.06 && y > 0.75) {
    const [, u] = toArm(x, y, z);
    if (u > -0.2) {
      let a = arm(x, y, z);
      if (u > 0.42) a = smin(a, hand(x, y, z), 0.014);
      d = smin(d, a, mix(0.034, 0.003, smoothstep(0.08, 0.2, u)));
    }
  }
  return d;
};
const sym = (f) => (x, y, z) => f(Math.abs(x), y, z);
const u = (p) => toArm(Math.abs(p[0]), p[1], p[2])[1];

const PARTS = [
  { name: 'body', field: body, box: [[-0.62, 0.035, -0.2], [0.62, 1.6, 0.2]], step: 0.0118, keep: (p) => p[1] < 1.572 && (u(p) < 0.528 || Math.abs(p[0]) < 0.3) },
  { name: 'head', field: body, box: [[-0.115, 1.54, -0.13], [0.115, 1.83, 0.14]], step: 0.0062, keep: (p) => p[1] > 1.563 },
  { name: 'handL', field: body, box: [[0.47, 0.8, -0.09], [0.72, 1.09, 0.09]], step: 0.0052, keep: (p) => u(p) > 0.52 },
  { name: 'handR', field: body, box: [[-0.72, 0.8, -0.09], [-0.47, 1.09, 0.09]], step: 0.0052, keep: (p) => u(p) > 0.52 },
  {
    name: 'shorts', kind: 'shorts', field: sym(shorts), box: [[-0.26, 0.68, -0.2], [0.26, 1.09, 0.2]], step: 0.0105,
// Vertices inside the shell are the flat caps closing waist and hem: open
    // them up, and pull the rim they leave behind out to a clean edge.
    keep: (p) => shortsShell(Math.abs(p[0]), p[1], p[2]) > -0.004,
    rim(p) {
      const s = sym(shortsShell);
      p[1] = p[1] > 0.95 ? SHORTS.waist : shortsHem(Math.abs(p[0]));
      for (let k = 0; k < 6; k++) {
        const g = gradient(s, p), d = s(...p), h = g[0] * g[0] + g[2] * g[2] || 1;
        p[0] -= (g[0] * d) / h * 0.7; p[2] -= (g[2] * d) / h * 0.7;
        if (p[1] < 0.95) p[1] = shortsHem(Math.abs(p[0]));
      }
    },
  },
  ...Object.entries(SHOES).map(([k, f]) => ({ name: `shoe:${k}`, kind: 'shoe', field: sym(f), box: [[-0.19, -0.02, -0.12], [0.19, 0.16, 0.23]], step: 0.0072, keep: (p, n) => !(n[1] > 0.75 && p[1] > 0.088 && p[2] < 0.03) })),
  ...Object.entries(HAIR).map(([k, f]) => ({ name: `hair:${k}`, kind: 'hair', field: sym(f), box: [[-0.15, 1.5, -0.18], [0.15, 1.9, 0.14]], step: k === 'locs' ? 0.0075 : 0.0088, keep: () => true })),
];

/** Grid size of the lighter copy, against the full one. */
const LITE = { body: 1.75, head: 1.75, handL: 1.6, handR: 1.6, shorts: 1.55, shoe: 1.6, hair: 1.8 };
const JOBS = [...PARTS.map((part) => ({ part, k: 1 })), ...PARTS.map((part) => ({ part, k: LITE[part.kind ?? part.name] ?? 1.7 }))];

function bakePart({ part, k: coarse }) {
  const m = surfaceNets(part.field, part.box[0], part.box[1], part.step * coarse);
  let tri = m.tri.filter((t) => t.some((i) => part.keep(m.pos[i], m.normals[i])));
  if (part.rim) for (const i of new Set(tri.flat())) if (!part.keep(m.pos[i], m.normals[i])) { part.rim(m.pos[i]); m.normals[i] = gradient(sym(shortsShell), m.pos[i]); }
  if (part.rim) {
    // Drop slivers that folded over while the rim was being straightened.
    tri = tri.filter(([a, b, c]) => {
      const [A, B, C] = [m.pos[a], m.pos[b], m.pos[c]], n = m.normals[a];
      const e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], f = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      const x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      const area = Math.hypot(...x);
      return area > 4e-6 && (x[0] * n[0] + x[1] * n[1] + x[2] * n[2]) / area > 0.35;
    });
  }
  const map = new Map();
  const verts = [];
  const index = new Uint16Array(tri.length * 3);
  tri.flat().forEach((v, i) => {
    if (!map.has(v)) { map.set(v, verts.length); verts.push(v); }
    index[i] = map.get(v);
  });
  const n = verts.length;
  if (n > 65535) throw new Error(`${part.name}: too many vertices`);
  const [lo, hi] = part.box;
  const scale = [0, 1, 2].map((a) => (hi[a] - lo[a]) * 1.1);
  const mid = [0, 1, 2].map((a) => (hi[a] + lo[a]) / 2);
  const position = new Int16Array(n * 3);
  const normal = new Int8Array(n * 3);
  const skinIndex = new Uint8Array(n * 4);
  const skinWeight = new Uint8Array(n * 4);
  const extra = new Uint8Array(n * 2); // [arm-ness, ambient light]
  verts.forEach((v, i) => {
    const p = m.pos[v], g = m.normals[v];
    for (let a = 0; a < 3; a++) {
      position[i * 3 + a] = Math.round(((p[a] - mid[a]) / scale[a]) * 2 * 32767);
      normal[i * 3 + a] = Math.round(g[a] * 127);
    }
    const w = part.kind === 'hair' ? [[4, 1], [0, 0], [0, 0], [0, 0]] : skinWeights(p[0], p[1], p[2], part.kind ?? 'body');
    let left = 255;
    for (let c = 3; c > 0; c--) { const b = Math.round(w[c][1] * 255); skinWeight[i * 4 + c] = b; left -= b; }
    skinWeight[i * 4] = left;
    for (let c = 0; c < 4; c++) skinIndex[i * 4 + c] = w[c][0];
    const ax = Math.abs(p[0]);
    extra[i * 2] = part.kind ? 0 : ax > 0.32 ? 255 : p[1] < 0.95 ? 0 : Math.round(armness(ax, p[1], p[2]) * 255);
    let ao = 1;
    for (const r of [0.012, 0.03, 0.06]) ao -= clamp(1 - part.field(p[0] + g[0] * r, p[1] + g[1] * r, p[2] + g[2] * r) / r, 0, 1) * 0.42;
    extra[i * 2 + 1] = Math.round(clamp(ao, 0, 1) * 255);
  });
  return { info: { name: part.name, vertices: n, indices: index.length, scale, mid }, data: { position, normal, skinIndex, skinWeight, extra, index } };
}

function pack(results, file) {
  const chunks = [];
  let offset = 0;
  const push = (typed) => {
    const at = offset;
    const buf = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    const pad = (4 - (buf.length % 4)) % 4;
    chunks.push(buf, Buffer.alloc(pad));
    offset += buf.length + pad;
    return at;
  };
  for (const { info } of results) console.log(`${info.name.padEnd(14)} ${String(info.vertices).padStart(6)} vertices ${String(info.indices / 3).padStart(6)} triangles`);
  const header = results.map(({ info, data }) => ({ ...info, ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, push(v)])) }));
  const json = Buffer.from(JSON.stringify(header));
  const pad = Buffer.alloc((4 - ((json.length + 4) % 4)) % 4, 32);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(json.length + pad.length);
  const out = Buffer.concat([size, json, pad, ...chunks]);
  writeFileSync(new URL(`../src/character/${file}`, import.meta.url), out);
  console.log(`${file} ${(out.length / 1024).toFixed(0)} KB`);
}

if (!isMainThread) {
  parentPort.on('message', (i) => parentPort.postMessage([i, bakePart(JOBS[i])]));
} else {
  const results = await new Promise((resolve, reject) => {
    const done = [];
    let next = 0;
    let left = JOBS.length;
    for (let w = 0; w < Math.min(availableParallelism(), JOBS.length); w++) {
      const worker = new Worker(new URL(import.meta.url));
      const feed = () => (next < JOBS.length ? worker.postMessage(next++) : worker.terminate());
      worker.on('error', reject);
      worker.on('message', ([i, r]) => { done[i] = r; feed(); if (--left === 0) resolve(done); });
      feed();
    }
  });
  pack(results.slice(0, PARTS.length), 'athlete.bin');
  pack(results.slice(PARTS.length), 'athlete-lite.bin');
}
