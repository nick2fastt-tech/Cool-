// Turns raw/ from pack.py into the shipped files: LOD index buffers, compacted vertices, and per-preset blobs. Run hair.py next: it adds the hairstyles to the same folder.
// usage: node tools/assets/pack_lods.mjs <chars dir> <client/public/assets/chars>
import fs from 'node:fs'; import path from 'node:path'; import { MeshoptSimplifier as S } from 'meshoptimizer';
await S.ready;
const [src, out] = process.argv.slice(2), R = f => fs.readFileSync(path.join(src, 'raw', f)), ab = (b, T) => new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const meta = JSON.parse(R('meta.json')), NP = meta.presets.length; fs.mkdirSync(out, { recursive: true });
const uv = ab(R('uv.bin'), Uint16Array), si = ab(R('skin_i.bin'), Uint8Array), sw = ab(R('skin_w.bin'), Uint8Array), mat = ab(R('mat.bin'), Uint8Array), idx = ab(R('index.bin'), Uint32Array);
const pos = [...Array(NP).keys()].map(i => ab(R(`p${i}_pos.bin`), Int16Array)), nrm = [...Array(NP).keys()].map(i => ab(R(`p${i}_nrm.bin`), Int8Array));

function simplify(index, P, N, UV, ratio, lock, err = .05) {
  if (ratio >= 1) return index;
  const n = P.length / 3, fp = Float32Array.from(P, x => x / 32767 * 1.25), at = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) at[i * 5 + k] = N[i * 3 + k] / 127; at[i * 5 + 3] = UV[i * 2] / 65535; at[i * 5 + 4] = UV[i * 2 + 1] / 65535; }
  return S.simplifyWithAttributes(index, fp, 3, at, 5, [.35, .35, .35, .6, .6], null, Math.floor(index.length * ratio / 3) * 3, err, lock ? ['LockBorder'] : [])[0];
}
const RATIO = { body: [1, .40, .12], shoulder: [1, .45, .15], eyes: [1, .5, 0], tee: [.50, .22, .07], tank: [.50, .24, .08], shorts: [.85, .40, .12], sock: [1, .5, .2], knee: [1, .5, 0], band: [1, .5, 0], sleeve: [1, .5, .2], headband: [.35, .15, .06], shoes: [1, .40, .12] };
const chunks = []; let at = 0; const parts = [];
for (const p of meta.parts) {
  const base = idx.slice(p.start, p.start + p.count), lods = RATIO[p.name].map((r, l) => r ? simplify(base, pos[0], nrm[0], uv, r, l < 2 && ['body', 'shoulder'].includes(p.name), [.02, .06, .3][l]) : new Uint32Array(0));
  parts.push({ name: p.name, lods: lods.map(l => { const e = [at, l.length]; chunks.push(l); at += l.length; return e; }) });
  console.log(p.name.padEnd(9), lods.map(l => l.length / 3).join(' / '));
}
const all = new Uint32Array(at); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
const compact = index => { const map = new Map(), keep = []; const I = Uint16Array.from(index, v => { let k = map.get(v); if (k === undefined) { k = keep.length; map.set(v, k); keep.push(v); } return k; }); if (keep.length > 65535) throw Error('too many verts'); return [I, keep]; };
const [I, keep] = compact(all), nv = keep.length;
const pick = (A, n, T, pad = n) => { const r = new T(nv * pad); keep.forEach((v, i) => { for (let k = 0; k < n; k++) r[i * pad + k] = A[v * n + k]; }); return r; };
const blob = (file, list) => { const layout = {}; let off = 0; const bufs = []; for (const [n, a] of list) { layout[n] = [off, a.length]; const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; bufs.push(b, Buffer.alloc(pad)); off += b.length + pad; } const b = Buffer.concat(bufs); fs.writeFileSync(path.join(out, file), b); return layout; };
const m2 = { bones: meta.bones, parents: meta.parents, posScale: 1.25, verts: nv, parts, presets: meta.presets, skinTone: meta.skinTone, rects: meta.rects, atlas: meta.atlas };
m2.shared = blob('shared.bin', [['index', I], ['uv', pick(uv, 2, Uint16Array)], ['skinIndex', pick(si, 4, Uint8Array)], ['skinWeight', pick(sw, 4, Uint8Array)], ['mat', pick(mat, 1, Uint8Array)]]);
for (let i = 0; i < NP; i++) m2.presetLayout = blob(`preset_${i}.bin`, [['pos', pick(pos[i], 3, Int16Array, 4)], ['nrm', pick(nrm[i], 3, Int8Array, 4)]]);
fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify(m2)); for (const f of fs.readdirSync(path.join(src, 'tex'))) fs.copyFileSync(path.join(src, 'tex', f), path.join(out, f));
console.log('shared verts', nv);
