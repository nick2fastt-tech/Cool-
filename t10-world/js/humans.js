// 100,000 different people, blended from real body data the moment they are needed.
import { ahead, THREE, V3, get, tex, rng, clamp, lerp, TAU, damp } from './util.js';
import { poseOf } from './ragdoll.js';
import { arms, jolt } from './arms.js';
import { patch, U } from './mat.js';
export const PEOPLE = 100000;
const S16 = 1e-4, FACEKEYS = ['headFat', 'headOval', 'headRound', 'headSquare', 'headLong', 'headWide', 'noseWide', 'noseLong', 'noseDeep', 'noseHump', 'noseUp', 'nostrils', 'lipLow', 'lipUp', 'mouthWide', 'mouthDown', 'eyeBig', 'eyeSlant', 'eyeApart', 'chinWide', 'chinLong', 'chinOut', 'jaw', 'cheekBone', 'cheekFull', 'brow', 'ears'];
const C = h => new THREE.Color(h);
// ---- clothes: 15 outfits. parts: [mesh, palette index]
const NEUT = ['#1d1f24', '#2c3440', '#e8e6e0', '#6b6f76', '#3b4a5e', '#8a7a66', '#2f3d2f', '#54382c'], BRIGHT = ['#b3262b', '#1f4e8c', '#e9e7e2', '#17181c', '#2f6b47', '#d9a321', '#6d3f7d', '#cf6a2b', '#7fa7c9', '#d78b9d', '#5b6068', '#0f2a4d', '#8c1f3d', '#c9c2b2'];
const DARK = ['#1b1d22', '#262c38', '#3a3a3c', '#4a4438', '#2e3a4c', '#5b5348'], WH = ['#ffffff'];
export const OUTFITS = [
  { n: ['tshirt', 'tee', 't-shirt'], m: [['tee', BRIGHT], ['jeans', WH]], f: [['teeF', BRIGHT], ['jeansF', WH]], s: ['sneakers', 'hightops'] },
  { n: ['hoodie', 'sweatshirt'], m: [['hoodie', BRIGHT.concat(NEUT)], ['joggers', DARK]], f: [['hoodie', BRIGHT.concat(NEUT)], ['jeansF', WH]], s: ['runners', 'sneakers'] },
  { n: ['polo'], m: [['polo', BRIGHT], ['kneeshorts', NEUT]], f: [['tuck', BRIGHT], ['kneeshorts', NEUT]], s: ['sneakers', 'runners'] },
  { n: ['striped shirt', 'stripes'], m: [['stripes', WH]], f: null, s: ['sneakers', 'dress'] },
  { n: ['button shirt', 'denim', 'button up', 'shirt'], m: [['denim', WH]], f: null, s: ['dress', 'hightops'] },
  { n: ['jacket', 'coat', 'bomber'], m: [['jacket', WH]], f: null, s: ['hightops', 'sneakers'] },
  { n: ['suit', 'business suit'], m: [['suit', WH]], f: [['suitF', WH]], s: ['dress'] },
  { n: ['tuxedo', 'tux', 'dinner jacket'], m: [['tuxedo', WH]], f: null, s: ['dress'] },
  { n: ['overalls', 'work clothes', 'worker', 'jumpsuit'], m: [['overalls', WH]], f: [['overalls', WH]], s: ['dress', 'hightops'] },
  { n: ['sweater', 'jumper', 'pullover'], m: [['sweater', BRIGHT.concat(NEUT)], ['slacks', DARK]], f: [['sweater', BRIGHT.concat(NEUT)], ['slacks', DARK]], s: ['dress', 'sneakers'] },
  { n: ['jersey', 'basketball', 'tank top', 'tank'], m: [['jersey', BRIGHT], ['kneeshorts', BRIGHT]], f: null, s: ['hightops', 'runners'] },
  { n: ['blouse', 'skirt', 'dress'], m: null, f: [['blouse', WH]], s: ['dress'] },
  { n: ['leggings', 'cozy sweater'], m: null, f: [['oldsweater', BRIGHT.concat(NEUT)], ['leggings', DARK]], s: ['sneakers', 'runners'] },
  { n: ['tucked tee', 'work pants'], m: [['tuck', BRIGHT.concat(NEUT)], ['slacks', DARK]], f: [['tuck', BRIGHT.concat(NEUT)], ['slacks', DARK]], s: ['dress', 'sneakers'] },
  { n: ['gym', 'sportswear', 'tracksuit'], m: [['tee', NEUT], ['joggers', DARK]], f: [['teeF', BRIGHT], ['leggings', DARK]], s: ['runners'] },
];
const HAIRM = { afr: [['fade', 5], ['buzz', 5], ['afroS', 3], ['curls', 2], ['cornrows', 2], ['afroL', 1], ['', 1.2]], asi: [['short1', 3], ['short2', 4], ['short3', 3], ['short4', 3], ['buzz', 1], ['', .4]], cau: [['short1', 3], ['short2', 3], ['short3', 3], ['short4', 3], ['curls', 1], ['buzz', 1.5], ['', 1.2]] };
const HAIRF = { afr: [['afroL', 2], ['cornrows', 3], ['braid', 2], ['pony', 2], ['curls', 2], ['bob', 1]], asi: [['long', 4], ['bob', 3], ['pony', 3], ['braid', 1]], cau: [['long', 4], ['bob', 2], ['pony', 3], ['braid', 2], ['curls', 1]] };
const HC = { black: '#14100d', dark: '#241810', brown: '#4a2f1c', light: '#7a5433', blond: '#c39a5e', red: '#8a3b1c', grey: '#8d8b88', white: '#d9d6d0' };
const wpick = (r, l) => { let t = 0; for (const x of l) t += x[1]; t *= r(); for (const x of l) if ((t -= x[1]) <= 0) return x[0]; return l[0][0]; };
/** everything that makes person number `seed` who they are */
export function traits(seed) {
  const r = rng(seed * 7919 + 13), sex = r() < .5 ? 'm' : 'f', eth = wpick(r, [['afr', .30], ['asi', .16], ['cau', .32], ['lat', .22]]), w = { african: 0, asian: 0, caucasian: 0 }, mixed = r() < .22;
  if (eth === 'afr') w.african = 1; else if (eth === 'asi') w.asian = 1; else if (eth === 'cau') w.caucasian = 1; else { w.caucasian = r.range(.4, .7); w.asian = r.range(.15, .4); w.african = 1 - w.caucasian - w.asian; }
  if (mixed) { const k = r.pick(['african', 'asian', 'caucasian']), a = r.range(.2, .5); for (const q in w) w[q] *= 1 - a; w[k] += a; }
  const age = Math.pow(r(), 1.35) * 58 + 19, old = clamp((age - 32) / 42), g = r.gauss() * 1.0 + old * .35, height = sex === 'm' ? clamp(1.755 + r.gauss() * .075, 1.52, 2.08) : clamp(1.625 + r.gauss() * .068, 1.42, 1.92);
  const m = { ...w, old, thin: clamp(-g * .5, 0, .85), heavy: clamp(g * .5, 0, 1.0), muscle: clamp((r.gauss() * .3 + .12) * (sex === 'm' ? 1 : .5) * (1 - old * .6), 0, .9) }; for (const k of FACEKEYS) m[k] = clamp(r.gauss() * .30, -.7, .7);
  const race = eth === 'lat' ? (w.african > .35 ? 'afr' : 'cau') : eth, dark = eth === 'afr' ? r.range(-.75, .9) : eth === 'lat' ? r.range(-.1, .95) : eth === 'asi' ? r.range(-.15, .55) : r.range(-.25, .35);
  const hs = wpick(r, (sex === 'm' ? HAIRM : HAIRF)[race]); let hc = race === 'afr' ? r.pick(['black', 'black', 'dark']) : race === 'asi' ? r.pick(['black', 'black', 'dark', 'brown']) : eth === 'lat' ? r.pick(['black', 'dark', 'brown']) : r.pick(['dark', 'brown', 'brown', 'light', 'blond', 'blond', 'red']); if (age > 48 && r() < (age - 44) / 28) hc = age > 64 && r() < .6 ? 'white' : 'grey';
  const ok = OUTFITS.map((o, i) => i).filter(i => OUTFITS[i][sex] && (i !== 7 || r() < .25)), out = r.pick(ok), o = OUTFITS[out], cols = o[sex].map(p => r.pick(p[1])), hj = r.range(.8, 1.25);
  return { seed, sex, eth, race, age, height, m, dark, hair: hs, hairCol: '#' + C(HC[hc]).multiplyScalar(hj).getHexString(), eye: race === 'afr' || race === 'asi' ? r.int(2) * (r() < .3) | 0 : r.pick([0, 1, 1, 2, 3]), brow: r.int(2) + (sex === 'f' ? 2 : 0), outfit: out, cols, shoes: r.pick(o.s), shoeCol: r.pick(['#ffffff', '#2a2a2e', '#d8d5cf', '#5a5f68']), gait: r.int(3), pace: r.range(.92, 1.1), voice: r.range(.8, 1.25) };
}
export const PLAYER = { seed: -1, sex: 'm', eth: 'afr', race: 'afr', age: 16, height: 1.778, m: null, dark: 0, tone: .50, hair: 'curls', hairCol: '#130e0b', eye: 0, brow: 0, outfit: 0, wear: [{ n: 'tuck', c: '#efeeea' }, { n: 'jeans', c: '#ffffff' }], cols: ['#efeeea', '#ffffff'], shoes: 'sneakers', shoeCol: '#ffffff', gait: 0, pace: 1, voice: 1, player: true };
/** the light palms of dark skin must not turn white: bright spots end softly, a little above the tone itself */
export const PALM = (c, top) => `{ float L_=${top}*1.25+.14,m_=max(${c}.r,max(${c}.g,${c}.b)),s_=L_*.55; if(m_>s_) ${c}*=(s_+(L_-s_)*(1.-exp((s_-m_)/(L_-s_))))/m_; }`;
/** where a body stands. on a hill both feet follow the slope while the body stays upright */
const S0 = { x: 0, z: 0 };
export class Place extends THREE.Group {
  constructor() { super(); this.hx = this.hz = this.sx = this.sz = this.sn = 0; }
  updateMatrix() { super.updateMatrix(); const x = this.hx, z = this.hz; if (x || z) { const e = this.matrix.elements; for (let i = 0; i < 12; i += 4) e[i + 1] += x * e[i] + z * e[i + 2]; } }
  hill(w, p, dt) { if (--this.sn < 0 || dt > .04) { this.sn = 4; this.sx = this.sz = 0; if (!(w.rooms?.map.size && w.rooms.at(p.x, p.z, p.y + .1)) && Math.abs(p.y - w.height(p.x, p.z)) < .35) { w.slope(p.x, p.z, S0); this.sx = clamp(S0.x, -.7, .7); this.sz = clamp(S0.z, -.7, .7); } } const k = Math.min(1, dt * 8); this.hx += (this.sx - this.hx) * k; this.hz += (this.sz - this.hz) * k; if (Math.abs(this.hx) + Math.abs(this.hz) < .002) this.hx = this.hz = 0; }
}
/** a shirt and trousers share the waist: one of them steps back, so neither shows through the other. A, B: points and triangles of the shirt and of the trousers */
const LOWER = /^(jeans|joggers|slacks|shorts|kneeshorts|leggings)/, TUCKED = /^(tuck|jersey)/, WN = 24;
export function waist(names, get) {
  const b = names.findIndex(n => LOWER.test(n)), a = names.findIndex(n => n !== '~' && !LOWER.test(n)); if (a < 0 || b < 0) return; const A = get(a), B = get(b); if (!A || !B) return; const tuck = TUCKED.test(names[a]), [S, I] = tuck ? B : A, M = tuck ? A[0] : B[0], Pa = A[0], Pb = B[0];
  let y0 = 9, y1 = -9, x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (let i = 0; i < Pa.length; i += 3) if (Math.abs(Pa[i]) < .2 && Pa[i + 1] < y0) y0 = Pa[i + 1]; for (let i = 1; i < Pb.length; i += 3) if (Pb[i] > y1) y1 = Pb[i]; if (y1 <= y0) return;
  for (let i = 0; i < Pb.length; i += 3) if (Pb[i + 1] > y1 - .05) { x0 = Math.min(x0, Pb[i]); x1 = Math.max(x1, Pb[i]); z0 = Math.min(z0, Pb[i + 2]); z1 = Math.max(z1, Pb[i + 2]); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, st = .015, lo = y0 - .03, H = Math.ceil((y1 + .03 - lo) / st) + 1, R = new Float32Array(WN * H).fill(9), Q = new Float32Array(WN * H), ang = (x, z) => (Math.atan2(z, x) / TAU + 1) * WN;
  for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; if (Math.max(S[a + 1], S[b + 1], S[c + 1]) < lo || Math.min(S[a + 1], S[b + 1], S[c + 1]) > y1 + .03 || Math.abs(S[a]) > .25) continue; for (let i = 0; i < 4; i++) for (let j = 0; j < 4 - i; j++) { const u = i / 3, v = j / 3, w = 1 - u - v, h = Math.floor((S[a + 1] * u + S[b + 1] * v + S[c + 1] * w - lo) / st); if (h < 0 || h >= H) continue; const x = S[a] * u + S[b] * v + S[c] * w - cx, z = S[a + 2] * u + S[b + 2] * v + S[c + 2] * w - cz, k = h * WN + Math.floor(ang(x, z)) % WN, r = Math.hypot(x, z); if (r < R[k]) R[k] = r; } }
  for (let h = 0; h < H; h++) for (let i = 0; i < WN; i++) Q[h * WN + i] = Math.min(R[h * WN + i], R[h * WN + (i + 1) % WN], R[h * WN + (i + WN - 1) % WN]);
  for (let i = 0; i < M.length; i += 3) { const f = (M[i + 1] - lo) / st - .5, h = Math.floor(f); if (h < 0 || h + 1 >= H || Math.abs(M[i]) > .25) continue; const dx = M[i] - cx, dz = M[i + 2] - cz, r = Math.hypot(dx, dz), a = ang(dx, dz) - .5, n = Math.floor(a), u = a - n, t = f - h, at = h => { const p = Q[h * WN + (n + WN) % WN], q = Q[h * WN + (n + 1) % WN]; return p > 8 ? q : q > 8 ? p : p + (q - p) * u; }, p = at(h), q = at(h + 1), w = p > 8 ? q > 8 ? 0 : t : q > 8 ? 1 - t : 1; if (!w) continue; const m = (p > 8 ? q : q > 8 ? p : p + (q - p) * t) - .008; if (r > m) { const k = 1 - w * (1 - m / r); M[i] = cx + dx * k; M[i + 2] = cz + dz * k; } }
}
/** the top of a shoe stays inside a long trouser leg */
export function cuffs(shoe, clothes) {
  let hem = 9, fl = 9; for (const P of clothes) for (let i = 1; i < P.length; i += 3) if (P[i] < hem) hem = P[i]; for (let i = 1; i < shoe.length; i += 3) if (shoe[i] < fl) fl = shoe[i]; if (hem > fl + .16) return; const A = 16, ang = (x, z) => Math.floor((Math.atan2(z, x) / TAU + 1) * A) % A;
  for (const s of [1, -1]) {
    const L = []; let cx = 0, cz = 0, n = 0; for (const P of clothes) for (let i = 0; i < P.length; i += 3) if (P[i] * s > 0 && P[i + 1] < hem + .13) { L.push(P[i], P[i + 1], P[i + 2]); cx += P[i]; cz += P[i + 2]; n++; } if (n < 6) continue; cx /= n; cz /= n;
    const lo = new Float32Array(A).fill(9), r = new Float32Array(A).fill(9); for (let i = 0; i < L.length; i += 3) { const a = ang(L[i] - cx, L[i + 2] - cz); if (L[i + 1] < lo[a]) lo[a] = L[i + 1]; r[a] = Math.min(r[a], Math.hypot(L[i] - cx, L[i + 2] - cz)); }
    for (let i = 0; i < shoe.length; i += 3) { const x = shoe[i] - cx, z = shoe[i + 2] - cz; if (shoe[i] * s <= 0) continue; const a = ang(x, z), q = Math.hypot(x, z), h = Math.max(...[a, (a + 1) % A, (a + A - 1) % A].map(k => lo[k] > 8 ? -9 : lo[k])); if (h < -8) continue; const m = Math.min(r[a], r[(a + 1) % A], r[(a + A - 1) % A]) - .012, w = clamp((shoe[i + 1] - h) / .02); if (w && m > .01 && q > m && q < m + .06) { const k = 1 - w * (1 - m / q); shoe[i] = cx + x * k; shoe[i + 2] = cz + z * k; } }
  }
}
export class Humans {
  /** which way the head points in the first picture of a movement on the ground */
  headDir(c) { const J = this.meta.joints.m.base, w = new THREE.Quaternion(), q = new THREE.Quaternion(), v = V3(), o = V3(); for (let i = 0; i < 6; i++) { if (i) v.add(o.set(...J[i].map((k, a) => k - J[i - 1][a])).applyQuaternion(w)); w.multiply(q.fromArray(c.q, i * 4).normalize()); } return Math.atan2(v.x, v.z); }
  async load(tier) {
    this.tier = tier; const [meta, bin, am, ab] = await Promise.all([get('humans/humans.json', 'json'), get('humans/humans.bin'), get('humans/anims.json', 'json'), get('humans/anims.bin')]);
    this.meta = meta; this.b = bin; this.bones = meta.bones; this.par = meta.parents; this.clips = {}; PLAYER.m = { ...meta.player, player: 1 };
    for (const [k, c] of Object.entries(am.clips)) this.clips[k] = { name: k, n: c.n, loop: c.loop, speed: c.speed, dur: c.n / am.fps, q: new Int16Array(ab, c.o, c.n * 88), p: new Int16Array(ab, c.o + c.n * 176, c.n * 3) };
    this.clips.idle = this.clips.stand; for (const k of ['getupf', 'getupb']) this.clips[k].head = this.headDir(this.clips[k]); this.fps = am.fps; this.hip = am.hip; this.mats = new Map();
  }
  /** where each point of the skin goes when a hand closes */
  gripMap(sex) { const e = this.meta.parts['skin_' + sex], g = e.grip; if (!g || !this.meta.grip) return null; return (this.gm ||= {})[sex] ||= (() => { const at = new Int32Array(e.np).fill(-1), ix = new Uint16Array(this.b, g[1], g[0]); for (let i = 0; i < g[0]; i++) at[ix[i]] = i * 3; return { at, d: new Int8Array(this.b, g[2], g[0] * 3), n: new Int8Array(this.b, g[3], g[0] * 3) }; })(); }
  /** a body for somebody. near: how soon it is needed */
  body(t, near) { return this.folks ? this.folks.body(t, near) : new Person(this, t); }
  /** quietly downloads everybody's clothes and skins, so new people show up at once */
  async warm() { const l = [...this.meta.files || []], go = async () => { while (l.length) await ahead(`humans/tex/${l.shift()}.webp`); }; await Promise.all([go(), go(), go()]); }
  tx(n, max) { return tex(`humans/tex/${n}.webp`, { max: max || this.tier.ptex }); }
  /** blended geometry of one part for one body */
  /** the skin that is hidden by the hair */
  scalp(t) { const M = this.meta.parts, e = t.hair && M[t.hair + '_' + t.sex]; return e && e.cap !== undefined ? new Uint8Array(this.b, e.cap, Math.ceil(M['skin_' + t.sex].np / 8)) : null; }
  part(name, t, m, hide, under) {
    const e = this.meta.parts[name + '_' + t.sex]; if (!e) return null; const b = this.b, np = e.np, nv = e.nv, src = new Int16Array(b, e.p, np * 3), P = new Float32Array(np * 3); for (let i = 0; i < P.length; i++) P[i] = src[i] * S16;
    for (const k in m) { const w = m[k], d = e.m[k]; if (!w || !d) continue; const s = w * d[1]; if (d[0] === 0) { const a = new Int8Array(b, d[2], np * 3); for (let i = 0; i < a.length; i++) P[i] += a[i] * s; } else { const n = d[4], a = new Int8Array(b, d[2], n * 3), ix = new Uint16Array(b, d[3], n); for (let i = 0; i < n; i++) { const j = ix[i] * 3; P[j] += a[i * 3] * s; P[j + 1] += a[i * 3 + 1] * s; P[j + 2] += a[i * 3 + 2] * s; } } }
    const wd = new Uint16Array(b, e.weld, nv), I0 = new Uint16Array(b, e.lod[0][0], e.lod[0][1]), N = new Float32Array(np * 3);
    for (let i = 0; i < I0.length; i += 3) { const a = wd[I0[i]] * 3, c = wd[I0[i + 1]] * 3, d = wd[I0[i + 2]] * 3, ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; N[a] += x; N[a + 1] += y; N[a + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z; N[d] += x; N[d + 1] += y; N[d + 2] += z; }
    for (let i = 0; i < N.length; i += 3) { const l = 1 / (Math.hypot(N[i], N[i + 1], N[i + 2]) || 1); N[i] *= l; N[i + 1] *= l; N[i + 2] *= l; }
    if (under) for (let i = 0; i < np; i++) if (under[i]) for (let k = 0; k < 3; k++) P[i * 3 + k] -= N[i * 3 + k] * (under[i] > 1 ? .011 : .006);       // skin steps back under clothes and hair
    const p = new Float32Array(nv * 3), n = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) { const j = wd[i] * 3, k = i * 3; p[k] = P[j]; p[k + 1] = P[j + 1]; p[k + 2] = P[j + 2]; n[k] = N[j]; n[k + 1] = N[j + 1]; n[k + 2] = N[j + 2]; }
    if (e.rn !== undefined) { const a = new Int8Array(b, e.rn, np * 3); for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) n[i * 3 + k] = a[wd[i] * 3 + k] / 127; }
    const g = { p, n, e, wd, uv: new Uint16Array(b, e.uv, nv * 2), si0: new Uint8Array(b, e.si, np * 4), sw0: new Uint8Array(b, e.sw, np * 4), idx: [] };
    for (let l = 0; l < 3; l++) { const L = e.lod[l]; let ix = new Uint16Array(b, L[0], L[1]); if (hide) { const o = new Uint16Array(ix.length); let c = 0; for (let i = 0; i < ix.length; i += 3) { const a = wd[ix[i]], q = wd[ix[i + 1]], d = wd[ix[i + 2]]; if (hide[a] && hide[q] && hide[d]) continue; o[c++] = ix[i]; o[c++] = ix[i + 1]; o[c++] = ix[i + 2]; } ix = o.slice(0, c); } g.idx.push(ix); }
    return g;
  }
  /** joins several blended parts that share one material into a single skinned geometry */
  join(list) {
    let nv = 0; for (const x of list) nv += x.g.p.length / 3; const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), SI = new Uint8Array(nv * 4), SW = new Uint8Array(nv * 4), Cc = new Uint8Array(nv * 4), idx = [[], [], []]; let o = 0;
    for (const { g, col, uv, cut } of list) {
      const n = g.p.length / 3; P.set(g.p, o * 3); N.set(g.n, o * 3); const [ox, oy, sx, sy] = uv || [0, 0, 1, 1], ct = g.e.cut !== undefined ? new Uint8Array(this.b, g.e.cut, g.e.np) : null;
      for (let i = 0; i < n; i++) { const j = g.wd[i] * 4, q = (o + i) * 4; UV[(o + i) * 2] = ox + g.uv[i * 2] / 32767 * sx; UV[(o + i) * 2 + 1] = oy + g.uv[i * 2 + 1] / 32767 * sy; for (let k = 0; k < 4; k++) { SI[q + k] = g.si0[j + k]; SW[q + k] = g.sw0[j + k]; } Cc[q] = col ? col[0] : 255; Cc[q + 1] = col ? col[1] : 255; Cc[q + 2] = col ? col[2] : 255; Cc[q + 3] = ct ? ct[g.wd[i]] : cut ?? 127; }
      for (let l = 0; l < 3; l++) for (const i of g.idx[l]) idx[l].push(i + o); o += n;
    }
    let GA = null, GN; { const x = list[0].g, gm = x.e.grip && this.gripMap(x.e.s); if (gm) { GA = new Int8Array(nv * 4); GN = new Int8Array(nv * 4); for (let i = 0; i < x.p.length / 3; i++) { const g = gm.at[x.wd[i]]; if (g >= 0) { for (let k = 0; k < 3; k++) { GA[i * 4 + k] = gm.d[g + k]; GN[i * 4 + k] = gm.n[g + k]; } GA[i * 4 + 3] = 1; } } } } const base = { ...(GA ? { aG: new THREE.BufferAttribute(GA, 4), aH: new THREE.BufferAttribute(GN, 4, true) } : {}), position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3), uv: new THREE.BufferAttribute(UV, 2), skinIndex: new THREE.BufferAttribute(SI, 4), skinWeight: new THREE.BufferAttribute(SW, 4, true), aCol: new THREE.BufferAttribute(Cc, 4, true) };
    return idx.map(a => { const g = new THREE.BufferGeometry(); for (const k in base) g.setAttribute(k, base[k]); g.setIndex(new THREE.BufferAttribute(new Uint16Array(a), 1)); g.boundingSphere = new THREE.Sphere(V3(0, .9, 0), 1.6); return g; });
  }
  mat(kind, map, col, extra = {}) {
    const m = new THREE.MeshStandardMaterial({ map, roughness: kind === 'skin' ? .56 : kind === 'face' ? .35 : kind === 'hair' ? .6 : kind === 'fuzz' || kind === 'curls' ? .95 : .86, metalness: 0, alphaTest: kind === 'cloth' || kind === 'skin' ? 0 : .5, side: kind === 'skin' ? THREE.FrontSide : THREE.DoubleSide }); if (extra.nm) { m.normalMap = tex(`humans/tex/${extra.nm}.webp`, { srgb: false, max: this.tier.ptex }); m.normalScale.set(1, 1); }
    const u = m.userData.uniforms = { uTintM: { value: C(col || '#fff') }, uBlood: { value: 0 }, uWd: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) }, uFx: { value: new THREE.Vector4(0, 0, 0, 0) }, ...(kind === 'skin' ? { uGrip: { value: new THREE.Vector3(0, 0, this.meta.grip?.s || 0) } } : {}) }; m.userData.kind = kind; if (kind === 'face') m.alphaTest = .35; if (kind !== 'skin' && kind !== 'cloth' && this.tier.a2c) m.alphaToCoverage = true;
    const hd = kind === 'skin'; return patch(m, { key: 'hum' + kind, snow: .35, wet: .8, vnormal: hd ? 'if(aG.w>0.) objectNormal=normalize(mix(objectNormal,aH,position.x<0.?uGrip.x:uGrip.y));' : '', vhead: (hd ? 'attribute vec4 aG; attribute vec3 aH; uniform vec3 uGrip; ' : '') + 'attribute vec4 aCol; uniform vec4 uWd[4]; varying vec4 vC; varying vec3 vB; varying float vWd;', vpos: (hd ? 'if(aG.w>0.) transformed+=aG.xyz*(uGrip.z*(position.x<0.?uGrip.x:uGrip.y)); ' : '') + 'vC=aCol; vB=position; vWd=0.; for(int i=0;i<4;i++) if(uWd[i].w>0.) vWd=max(vWd,1.-distance(position,uWd[i].xyz)/max(uWd[i].w,1e-4));', fhead: 'varying float vWd; uniform vec3 uTintM; uniform float uBlood; uniform vec4 uFx; varying vec4 vC; varying vec3 vB;',
      fcolor: kind === 'curls' ? 'diffuseColor.rgb=uTintM*(.25+2.2*diffuseColor.r)*vC.a*vC.a*1.25; diffuseColor.a*=1.2; if(vWd>.05) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.003,.003),smoothstep(.05,.45,vWd)*.85);' : kind === 'fuzz' ? `{ float h=texture2D(map,vMapUv).a; float c=vC.a; if(h<c) discard; diffuseColor=vec4(uTintM*(.35+1.5*h*(.35+.65*c)),1.); if(vWd>.05) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.003,.003),smoothstep(.05,.45,vWd)*.85); }` : kind === 'hair' ? 'diffuseColor.rgb=uTintM*(diffuseColor.rgb*2.1+.06); diffuseColor.a*=1.25; if(vWd>.05) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.003,.003),smoothstep(.05,.45,vWd)*.85);' : kind === 'face' ? 'if(vC.r<.99){ diffuseColor.rgb=vC.rgb*.5; diffuseColor.a*=2.1; } else diffuseColor.rgb*=1.05;' :
        kind === 'skin' ? `diffuseColor.rgb*=uTintM; ${PALM('diffuseColor.rgb', 'uFx.w')} { float n_=fb(vB.xy*11.+vB.z*8.5),b0=1.-uBlood*.52,b_=max(smoothstep(b0,b0+.07,n_*1.08+.05)*.9*step(.001,uBlood),smoothstep(.22,.42,vWd+(n_-.5)*.95)*step(.001,vWd)); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.20,.006,.0045),vec3(.055,.0015,.0015),smoothstep(.5,.9,vWd)),b_*.94); gWet=b_; }` :
        `diffuseColor.rgb*=uTintM; if(uFx.x>.5){ float k=uFx.x; vec3 q=vB*6.; if(k<1.5){ float n=fb(q.xy*1.1+q.z)+fb(q.yz*1.7)*.4; diffuseColor.rgb*=n<.42?vec3(.16,.19,.10):n<.62?vec3(.36,.34,.20):n<.78?vec3(.10,.10,.08):vec3(.5,.46,.32); } else if(k<2.5) diffuseColor.rgb=.5+.5*cos(6.283*(vB.y*1.3+uTime*.12+vec3(0.,.33,.67))); else if(k<3.5) diffuseColor.rgb*=mix(1.,.12,step(.5,fract(vB.y*16.))); else if(k<4.5){ float s=step(.985,h21(floor(vB.xy*90.+vB.z*40.))); diffuseColor.rgb=vec3(.012,.01,.045)+vec3(.35,.08,.5)*pow(fb(vB.xy*3.+uTime*.03),2.)*1.5+s*2.; } }
        { float n_=fb(vB.xy*11.+vB.z*8.5+3.),b0=1.-uBlood*.52,b_=max(smoothstep(b0,b0+.07,n_*1.08+.05)*.9*step(.001,uBlood),smoothstep(.22,.42,vWd+(n_-.5)*.95)*step(.001,vWd)); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.20,.006,.0045),vec3(.055,.0015,.0015),smoothstep(.5,.9,vWd)),b_*.94); gWet=b_; }`,
      frough: `roughnessFactor=mix(roughnessFactor,.16,gWet*.8); gWet=0.;` + (kind === 'skin' ? 'roughnessFactor+=(fb(vB.xy*160.+vB.z*90.)-.45)*.22;' : ''), fmetal: kind === 'cloth' ? 'if(uFx.y>0.){ metalnessFactor=uFx.y; roughnessFactor=uFx.z; }' : '',
      flight: kind === 'skin' ? `{ float nl=dot(normal,normalize((viewMatrix*vec4(uSunDir,0.)).xyz)); float w=clamp((nl+.38)/1.38,0.,1.)-max(nl,0.); reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.,.32,.18)*w*uSunCol*.11; }` : kind === 'fuzz' || kind === 'hair' ? '' : '', femis: kind === 'cloth' ? 'totalEmissiveRadiance+=diffuseColor.rgb*uFx.w;' : '' });
  }
  skinTint(t) {
    const TONES = ['#b98a6f', '#b48263', '#ae7a5a', '#a87553', '#a1704f', '#83583f', '#60402e', '#432c20', '#32211b']; let k = t.tone; if (k === undefined) k = t.race === 'afr' ? lerp(.52, 1, clamp((t.dark + .75) / 1.65)) : t.race === 'asi' ? clamp(.24 + t.dark * .45, .14, .5) : t.eth === 'lat' ? lerp(.26, .6, clamp(t.dark)) : clamp(.14 + t.dark * .55, 0, .34);
    const x = clamp(k) * (TONES.length - 1.001), i = x | 0, c = C(TONES[i]).lerp(C(TONES[i + 1]), x - i), age = t.m.old > .45 ? 'o' : 'y', a = this.meta.avg[t.player ? 'skin_m_afr_y' : `skin_${t.sex}_${t.race}_${age}`]; const top = Math.max(c.r, c.g, c.b); c.setRGB(Math.min(c.r / a[0], 9), Math.min(c.g / a[1], 9), Math.min(c.b / a[2], 9)); c.top = top; return c; }
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), ONE = V3(1, 1, 1), WV = V3(), TIP = [1, 2, 3, 4, 5, 5, 7, 8, 9, 9, 11, 12, 13, 13, 15, 16, 17, 17, 19, 20, 21, 21];
const UPPER = new Set(['spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r']);
export class Person {
  constructor(H, t) {
    this.H = H; this.t = t = { ...t, m: { ...t.m } }; this.root = new Place(); this.body = new THREE.Group(); this.root.add(this.body); const J = H.meta.joints[t.sex], M = H.meta.morphs; this.meshes = []; this.lod = -1; this.blood = 0;
    const jp = J.base.map(p => V3(...p)); M.forEach((k, i) => { const w = t.m[k]; if (w) J.d[i].forEach((d, b) => { jp[b].x += d[0] * w; jp[b].y += d[1] * w; jp[b].z += d[2] * w; }); });
    this.bone = {}; this.bones = H.bones.map((n, i) => { const b = new THREE.Bone(); b.name = n; const p = H.par[i]; b.position.copy(jp[i]); if (p >= 0) b.position.sub(jp[p]); this.bone[n] = b; return b; }); this.bones.forEach((b, i) => { const p = H.par[i]; (p < 0 ? this.body : this.bones[p]).add(b); });
    this.jp = new Float32Array(jp.flatMap(p => [p.x, p.y, p.z])); this.of = new Float32Array(jp.flatMap((p, i) => { const a = jp[H.par[i]]; return a ? [p.x - a.x, p.y - a.y, p.z - a.z] : [p.x, p.y, p.z]; })); this.skel = new THREE.Skeleton(this.bones, jp.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z))); this.hip0 = jp[0].y; this.anim = { a: null, at: 0, b: null, bt: 0, w: 1, up: null, ut: 0, uw: 0, ur: 1 }; this.dress();
  }
  /** (re)builds body + clothes from this.t */
  dress(only) {
    const { H, t } = this, T = H.tier, old = [...(this.old || []), ...this.meshes], wait = []; this.old = null; this.meshes = [];
    const o = OUTFITS[t.outfit], wear = t.wear || (o[t.sex] || o.m || o.f).map((p, i) => ({ n: p[0], c: t.cols[i] || '#fff' })), shoes = { n: t.shoes, c: t.shoeCol, shoe: 1 }, all = [...wear, shoes], sk = H.meta.parts['skin_' + t.sex], hide = new Uint8Array(sk.np), under = new Uint8Array(sk.np);
    for (const w of all) { const e = H.meta.parts[w.n + '_' + t.sex]; if (!e || e.hide === undefined) continue; const b = new Uint8Array(H.b, e.hide, Math.ceil(sk.np / 8)); const u = new Uint8Array(H.b, e.under, Math.ceil(sk.np / 8)); for (let i = 0; i < sk.np; i++) { if (b[i >> 3] >> (i & 7) & 1) hide[i] = 1; if (u[i >> 3] >> (i & 7) & 1) under[i] = 1; } } const cap = H.scalp(t); if (cap) for (let i = 0; i < sk.np; i++) if (cap[i >> 3] >> (i & 7) & 1) under[i] = 2;
    const add = (geos, mat, kind) => { const m = new THREE.SkinnedMesh(geos[0], mat); m.userData.geos = geos; m.userData.kind = kind; m.bind(this.skel, new THREE.Matrix4()); m.frustumCulled = true; m.boundingSphere = new THREE.Sphere(V3(0, .9, 0), 1.7); m.castShadow = kind !== 'face'; m.receiveShadow = true; this.body.add(m); this.meshes.push(m); const tx = mat.map; if (tx && !tx.image && tx.ready) wait.push(tx.ready); return m; };
    const age = t.m.old > .45 ? 'o' : 'y', skt = t.player ? 'player_skin' : `skin_${t.sex}_${t.race}_${age}`; this.skin = add(H.join([{ g: H.part('skin', t, t.m, hide, under) }]), H.mat('skin', H.tx(skt, t.player ? T.htex : T.ptex), '#fff'), 'skin'); { const u = this.skin.material.userData.uniforms, c = H.skinTint(t); u.uTintM.value.copy(c); u.uFx.value.w = c.top; }
    const gs = all.map(w => H.part(w.n, t, t.m)); waist(all.map(w => w.shoe ? '~' : w.n), i => !all[i].shoe && gs[i] && [gs[i].p, gs[i].idx[0]]); { const i = all.length - 1; if (gs[i]) cuffs(gs[i].p, gs.slice(0, i).filter(Boolean).map(g => g.p)); } for (const w of all) { const g = gs[all.indexOf(w)]; if (!g) continue; const m = add(H.join([{ g }]), H.mat('cloth', H.tx(w.n), w.c, { nm: H.meta.nm.includes(w.n) && (t.player || T.nmaps) ? w.n + '_n' : null }), 'cloth'); m.userData.part = w.n; m.userData.shoe = !!w.shoe; m.material.userData.uniforms.uFx.value.set(...(w.fx || [0, 0, 0, 0])); }
    const hc = C(t.hairCol), hb = [hc.r, hc.g, hc.b].map(v => Math.min(250, 12 + 255 * Math.pow(v, 1 / 1.6))), br = t.brow; const fp = [{ g: H.part('eyes', t, t.m), uv: [t.eye * .25, 0, .25, .25], cut: 127 }, { g: H.part('brow' + br, t, t.m), uv: [(br % 2) * .5, .25 + (br >> 1) * .25, .5, .25], col: hb }, ...(t.sex === 'f' ? [{ g: H.part('lashes', t, t.m), uv: [0, .75, .5, .25], col: [20, 16, 14] }] : [])];
    add(H.join(fp), H.mat('face', H.tx('faceparts', 1024)), 'face');
    if (t.hair && H.meta.parts[t.hair + '_' + t.sex]) { const e = H.meta.parts[t.hair + '_' + t.sex], fuzz = n => { const tx = H.tx('fuzz', 1024); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; const m = add(H.join([{ g: H.part(n, t, t.m) }]), H.mat('fuzz', tx, t.hairCol), 'hair'); m.castShadow = false; return m; };
      if (e.tex === 'fuzz') this.hairMesh = fuzz(t.hair); else if (e.base) { fuzz(e.base); this.hairMesh = add(H.join([{ g: H.part(t.hair, t, t.m) }]), H.mat('curls', H.tx('curls', 1024), t.hairCol), 'hair'); } else { const g = H.part(t.hair, t, t.m); this.hairMesh = add(H.join([{ g, uv: g.uv.some(v => v > 33000) ? [0, -1, 1, 1] : null }]), H.mat('hair', H.tx(t.hair, 1024), t.hairCol), 'hair'); /* one style is drawn a tile lower */ } }
    const fl = H.meta.joints[t.sex].floor; this.floor = fl; const top = 1.0; let hi = -9; const p = this.skin.geometry.attributes.position; for (let i = 1; i < p.array.length; i += 3) if (p.array[i] > hi) hi = p.array[i]; this.k = t.height / (hi - fl); this.body.scale.setScalar(this.k); this.setBlood(this.blood); const l = this.lod; this.lod = -1; this.setLod(Math.max(l, 0));
    // nobody shows up half dressed: the new look appears when all of it has loaded, the old one stays until then
    const now = this.meshes; if (!wait.length) this.drop(old); else { this.old = old; now.forEach(m => m.layers.set(31)); Promise.allSettled(wait).then(() => { if (this.meshes !== now) return; now.forEach(m => m.layers.set(0)); this.drop(old); this.old = null; }); }
  }
  drop(l) { for (const m of l) { m.removeFromParent(); m.userData.geos.forEach(g => g.dispose()); m.material.dispose(); m.customDepthMaterial?.dispose(); } }
  setLod(l) { l = Math.min(l, 2); if (l === this.lod) return; this.lod = l; for (const m of this.meshes) { m.geometry = m.userData.geos[l]; if (m.userData.kind === 'face') m.visible = l < 2; } }
  /** another skin colour on top of their own (nothing: back to normal) */
  tint(r, g, b) { const c = this.skin.material.userData.uniforms.uTintM.value.copy(this.H.skinTint(this.t)); if (r !== undefined) { c.r *= r; c.g *= g; c.b *= b; } }
  grip(r, l) { this.gr = [r, l]; const u = this.skin.material.userData.uniforms.uGrip?.value; if (u) { u.x = r; u.y = l; } }
  setBlood(b) { this.blood = b; for (const m of this.meshes) { const u = m.material.userData.uniforms; if (u && m.userData.kind !== 'hair') u.uBlood.value = b; } if (this.wo) this.wounds(this.wo); }
  play(name, fade = .22, speed = 1, restart = false) { const a = this.anim, c = this.H.clips[name]; if (!c || (a.a === c && !restart)) { a.sp = speed; return c; } if (a.a) { a.b = a.a; a.bt = a.at; a.w = 0; a.fade = fade; a.bs = a.sp; } else a.w = 1; a.a = c; a.at = c.loop && !restart ? Math.random() * c.dur * (name === 'stand' ? 1 : 0) : 0; a.sp = speed; return c; }
  overlay(name, w = 1) { const a = this.anim; if (name) { const c = this.H.clips[name]; if (a.up !== c) { a.up = c; a.ut = 0; } a.uw_ = w; } else a.uw_ = 0; }
  sample(c, t, i, q) { let f = c.loop ? (t * this.H.fps) % c.n : Math.min(t * this.H.fps, c.n - 1.001); if (f < 0) f = c.loop ? Math.min(f + c.n, c.n - .001) : 0; const a = f | 0, b = c.loop ? (a + 1) % c.n : Math.min(a + 1, c.n - 1), k = f - a, A = c.q, o = (a * 22 + i) * 4, p = (b * 22 + i) * 4; let s = A[o] * A[p] + A[o + 1] * A[p + 1] + A[o + 2] * A[p + 2] + A[o + 3] * A[p + 3] < 0 ? -k : k; const j = 1 - k; q.set(A[o] * j + A[p] * s, A[o + 1] * j + A[p + 1] * s, A[o + 2] * j + A[p + 2] * s, A[o + 3] * j + A[p + 3] * s).normalize(); return q; }
  rootY(c, t) { let f = c.loop ? (t * this.H.fps) % c.n : Math.min(t * this.H.fps, c.n - 1.001); if (f < 0) f = c.loop ? Math.min(f + c.n, c.n - .001) : 0; const a = f | 0, b = c.loop ? (a + 1) % c.n : Math.min(a + 1, c.n - 1); return lerp(c.p[a * 3 + 1], c.p[b * 3 + 1], f - a) * .001; }
  root3(c, t, v) { let f = c.loop ? (t * this.H.fps) % c.n : Math.min(t * this.H.fps, c.n - 1.001); if (f < 0) f = c.loop ? Math.min(f + c.n, c.n - .001) : 0; const a = (f | 0) * 3, b = (c.loop ? ((f | 0) + 1) % c.n : Math.min((f | 0) + 1, c.n - 1)) * 3, k = f - (f | 0); return v.set(lerp(c.p[a], c.p[b], k) * .001, lerp(c.p[a + 1], c.p[b + 1], k) * .001, lerp(c.p[a + 2], c.p[b + 2], k) * .001); }
  /** a wound at a point of the world: it stays on that place of the body, whatever the body does */
  wound(at, r = .08, a = 1) {
    const S = poseOf(this), R = this.root, k = this.k * R.scale.x, J = this.jp, w = WV.copy(at).sub(R.position); if (!this.rag) w.applyQuaternion(qa.setFromEuler(R.rotation).invert()); w.divideScalar(k); let b = 0, bd = 1e9; for (let i = 0; i < 22; i++) { const c = TIP[i], x = (S.p[i * 3] + S.p[c * 3]) / 2 - w.x, y = (S.p[i * 3 + 1] + S.p[c * 3 + 1]) / 2 - w.y, z = (S.p[i * 3 + 2] + S.p[c * 3 + 2]) / 2 - w.z, d = x * x + y * y + z * z; if (d < bd) { bd = d; b = i; } }
    w.x -= S.p[b * 3]; w.y -= S.p[b * 3 + 1]; w.z -= S.p[b * 3 + 2]; w.applyQuaternion(qa.fromArray(S.q, b * 4).normalize().invert()); w.x += J[b * 3]; w.y += J[b * 3 + 1]; w.z += J[b * 3 + 2]; const l = this.wo ||= [], q = r / this.k * (.7 + .6 * a), o = l.find(e => Math.hypot(e[0] - w.x, e[1] - w.y, e[2] - w.z) < e[3] * .6); if (o) o[3] = Math.min(.3, o[3] + q * .35); else { if (l.length > 3) l.shift(); l.push([w.x, w.y, w.z, q * 1.7]); } this.wounds(l);
  }
  flinch(d, k = 1) { this.jolt = { x: d.x * k, z: d.z * k, t: 1 }; }
  heal() { this.wo = []; this.wounds(this.wo); }
  wounds(l) { for (const m of this.meshes) { const u = m.material.userData.uniforms; if (u?.uWd) for (let i = 0; i < 4; i++) u.uWd.value[i].set(...(l[i] || [0, 0, 0, 0])); } }
  /** the last pose of a limp body as a movement of one picture, seen from a person who faces `ry`: getting up starts from it */
  still(R, ry, p) { const w = R.pose(), Q = R.q, q = new Float32Array(88), par = this.H.par, k = 1 / (this.root.scale.x * this.k), r = (this.hip0 - this.floor) / this.H.hip; for (let i = 0; i < 22; i++) { qa.fromArray(Q, i * 4); if (par[i] < 0) qb.set(0, Math.sin(-ry / 2), 0, Math.cos(ry / 2)); else qb.fromArray(Q, par[i] * 4).invert(); qb.multiply(qa).normalize().toArray(q, i * 4); } const x = (w.x - p.x) * k, y = (w.y - p.y) * k, z = (w.z - p.z) * k, c = Math.cos(ry), s = Math.sin(ry); return { name: 'still', n: 1, loop: 0, speed: 0, dur: .033, q, p: new Float32Array([(x * c - z * s) / r * 1000, y / r * 1000, (x * s + z * c) / r * 1000]) }; }
  /** how far the body itself walks in a movement, since the last time asked. turned the way the person faces */
  rootStep(ry, o) { const a = this.anim, c = a.a, v = this.root3(c, a.at, Person.v), k = (this.hip0 - this.floor) / this.H.hip * this.k * this.root.scale.x; let x = 0, z = 0; if (a.rc === c && a.rt <= a.at) { x = (v.x - a.rx) * k; z = (v.z - a.rz) * k; } a.rc = c; a.rt = a.at; a.rx = v.x; a.rz = v.z; const s = Math.sin(ry), e = Math.cos(ry); return o.set(x * e + z * s, 0, -x * s + z * e); }
  /** a limp body: every bone already knows where it is in the world */
  limp(R) { const w = R.pose(), Q = R.q, r = this.root, k = 1 / (r.scale.x * this.k), par = this.H.par; R.fresh = false; for (let i = 0; i < 22; i++) { qa.fromArray(Q, i * 4); if (par[i] >= 0) qa.premultiply(qb.fromArray(Q, par[i] * 4).invert()); this.bones[i].quaternion.copy(qa); } this.bones[0].position.set((w.x - r.position.x) * k, (w.y - r.position.y) * k, (w.z - r.position.z) * k); this.body.position.y = 0; }
  update(dt, moveRoot = false) {
    if (this.rag) return this.limp(this.rag); const a = this.anim; if (!a.a) this.play('stand'); a.at += dt * (a.sp || 1); if (a.w < 1) { a.w = Math.min(1, a.w + dt / (a.fade || .2)); a.bt += dt * (a.bs || 1); } a.uw = damp(a.uw || 0, a.uw_ || 0, 9, dt); if (a.up) a.ut += dt;
    const sw = a.w * a.w * (3 - 2 * a.w), H = this.H; for (let i = 0; i < 22; i++) { this.sample(a.a, a.at, i, qa); if (a.w < 1 && a.b) { this.sample(a.b, a.bt, i, qb); qa.slerp(qb, 1 - sw); } if (a.up && a.uw > .01 && UPPER.has(H.bones[i])) { this.sample(a.up, a.ut, i, qb); qa.slerp(qb, a.uw); } this.bones[i].quaternion.copy(qa); }
    const v = Person.v, w = Person.w; this.root3(a.a, a.at, v); if (this.gr) { this.grip(...this.gr); } if (a.w < 1 && a.b) { this.root3(a.b, a.bt, w); v.lerp(w, 1 - sw); } const s = this.hip0 - this.floor, r = s / H.hip; if (!moveRoot) { v.x *= a.a.loop ? 1 : 0; v.z *= a.a.loop ? 1 : 0; } this.bones[0].position.set(v.x * r, v.y * r + (this.airY || 0), v.z * r); this.body.position.y = 0;
    if (this.hold || this.jolt) { const B = this.bones; for (let i = 0; i < 22; i++) B[i].quaternion.toArray(QH, i * 4); if (this.jolt) jolt(this, QH, dt); if (this.hold) arms(this, QH, v.x * r, v.y * r + (this.airY || 0), v.z * r); for (let i = 1; i < 14; i++) B[i].quaternion.fromArray(QH, i * 4); }
  }
  dispose() { this.drop([...(this.old || []), ...this.meshes]); this.old = null; this.meshes = []; this.skel.dispose(); this.root.removeFromParent(); }
}
Person.v = V3(); Person.w = V3(); const QH = new Float32Array(88);
