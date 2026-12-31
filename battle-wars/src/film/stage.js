// A scene of the film: who is there, what they say and do, and how the camera sees it. Time is built up line by line from
// the real length of every recorded sentence, so mouths, gestures and cuts always match the voices.
import * as THREE from 'three';
import { rng, clamp, lerp, smoothstep, noise1 } from '../util.js';
import { spring, bump } from '../hd/hero.js';
import { L, setL } from './engine.js';
import { Actor, angle } from './actor.js';
import { person } from './cast.js';
import { rig } from './rig.js';
import * as F1 from '../../episodes/film/script.js';
import * as F2 from '../../episodes/film2/script.js';
import { MeshBVH } from 'three-mesh-bvh';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), P = Math.PI, S_ = Math.sin, C_ = Math.cos, D = P / 180;
const SHOUTS = { ...F1.SHOUTS }; for (const [k, l] of Object.entries(F2.SHOUTS)) SHOUTS[k] = l;
export const ALL = {}; for (const [sc, ls] of [...Object.entries(F1.SCRIPT), ...Object.entries(F2.SCRIPT)]) for (const [id, who, text, mood] of ls) ALL[id] = { id, sc, who, text, mood };
const read = (f) => fetch(`/episodes/${f}/timing.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
let TIMING = null; const timing = async () => (TIMING ??= Object.assign({}, await read('film'), await read('film2')));
const guess = (t) => { const w = t.split(/\s+/); return w.length * 0.31 + (t.match(/[.!?,]/g)?.length ?? 0) * 0.16 + 0.25; };
// extra height on top of the head: hair, antlers, hats
const TOP = { flare: 0.2, eric: 0.17, aaron: 0.06, greg: 0.13, santa: 0.12, juniper: 0.09, bleak: 0.17, quozz: 0.13, blip: 0.16, kid: 0.05, soul: 0.42, prisma: 0.08, umbra: 0.16, nina: 0.06, cog: 0.15, fred: 0.2, man: 0.03, fake: 0.06 };
// how much of a person each kind of shot shows: frame height in metres, where it looks (below eye line), lens
const SIZE = { xcu: { h: 0.46, y: 0.0, fov: 21, ap: 46 }, cu: { h: 0.68, y: -0.035, fov: 23, ap: 40 }, mcu: { h: 0.98, y: -0.14, fov: 26, ap: 32 }, med: { h: 1.42, y: -0.3, fov: 30, ap: 24 }, cow: { h: 1.85, y: -0.5, fov: 34, ap: 17 }, full: { h: 2.35, y: -0.68, fov: 38, ap: 12 } };

export class Stage {
  constructor(film, id, o = {}) { this.film = film; this.id = id; this.T = 0; this.A = {}; this.here = []; this.shots = []; this.L = {}; this.voice = []; this.cues = []; this.upd = []; this.shakes = []; this.fades = []; this.R = rng(o.seed ?? 7); this.front = o.front ?? 0; this.mood = o.mood ?? 'warm'; this.keyAz = o.keyAz ?? 0.8; this.room = o.room ?? null; this.look = {}; this.auto = true; this.cards = []; this.lastWho = null; this.sinceWide = 9; this.flip = 1; this.log = []; }
  static async open(film, id, o) { const s = new Stage(film, id, o); s.tm = await timing(); await document.fonts.ready; return s; }
  cast(id, x, z, yaw = 0, o = {}) { const a = o.make ? o.make() : person(id, o); a.join(this.film); a.take(-9, [x, o.y ?? 0, z, yaw]); a.steps = []; this.A[id] = a; if (o.here !== false) this.here.push(id); return a; }
  wait(s) { this.T += s; return this; }
  // ---- speech
  say(id, o = {}) {
    const q = ALL[id], m = this.tm[id], who = o.who ?? q.who, t0 = o.at ?? this.T + (o.wait ?? 0), dur = m?.d ?? guess(q.text), l = { id, who, text: q.text, mood: o.mood ?? q.mood, t0, t1: t0 + dur, words: m?.w, loud: m?.l }; this.L[id] = l; this.voice.push({ id, t: t0, who, ...(o.fx ? { fx: o.fx } : {}), ...(o.gain ? { gain: o.gain } : {}), ...(o.off ? { off: o.off } : {}) });
    if (o.at == null || o.move) this.T = l.t1 + (o.gap ?? 0.26); const list = who === 'everyone' ? this.here.filter((k) => this.A[k]) : [who], sp = list.map((k) => this.A[k]).filter(Boolean), to = o.to ? (typeof o.to === 'string' ? this.A[o.to] ?? o.to : o.to) : null;
    if (!o.off) for (const a of sp) { a.speak({ ...l, words: list.length > 1 ? null : l.words }, o); if (to) a.eye(t0 - 0.15 + this.R() * 0.2, to, o.w ?? 0.9); else if (o.look && !['ruin', 'took', 'bye', 'mars', 'ring'].includes(this.id)) { a.look(t0 - 0.2, o.look, o.w ?? 0.92); a.looks.sort((p, q) => p.t - q.t); } }
    if (!o.solo && sp.length === 1) for (const k of this.here) { const a = this.A[k]; if (!a || k === who || a.deaf) continue; if (to === a || this.R() < 0.8) a.eye(t0 + 0.1 + this.R() * 0.35, sp[0], 0.72 + 0.2 * this.R()); }
    if (o.shot !== false && !o.off) { if (o.shot) this.shot(t0 - (o.pre ?? o.shot.pre ?? 0.16), typeof o.shot === 'string' ? { type: o.shot, who } : { who, ...o.shot }); else if (this.auto) this.cover(l, to); }
    return l;
  }
  // several people shout the same thing, each with their own voice
  chorus(id, t, list, o = {}) { let e = t; for (const who of list) { const k = `${id}-${who}`, m = this.tm[k] ?? this.tm[id], l = { id: k, who, text: o.text ?? '', mood: 'x', t0: t, t1: t + m.d, words: m.w, loud: m.l }; e = Math.max(e, l.t1); this.voice.push({ id: k, t, who, ...(o.gain ? { gain: o.gain } : {}) }); this.A[who]?.speak(l, { still: true }); } this.L[id] = { id, t0: t, t1: e }; return this.L[id]; }
  // a short shout: only the voice and the mouth, no camera and no gestures
  yell(who, i, t, o = {}) { const id = `ex_${who}_${i}`, text = SHOUTS[who]?.[i] ?? 'Aaah!', m = this.tm[id], dur = m?.d ?? 0.6, l = { id, who, text, mood: 's', t0: t, t1: t + dur, words: m?.w, loud: m?.l }; this.voice.push({ id, t, who, ...(o.fx ? { fx: o.fx } : {}), ...(o.gain ? { gain: o.gain } : {}), ...(o.off ? { off: o.off } : {}) }); const a = this.A[who]; if (a && !o.off) { a.speak(l, { still: true }); if (o.face !== null) a.face(t - 0.08, o.face ?? 'surprised', 5); } return l; }
  // choose a camera for a line the way an editor would: close on the speaker, wider now and then, listeners on long lines
  cover(l, to) {
    const t = l.t0 - 0.16, a = this.A[l.who], cur = this.shots[this.shots.length - 1], len = l.t1 - l.t0, since = cur ? t - cur.t : 99; if (!a) { if (since > 6) this.shot(t, { type: 'group', who: this.here.slice(0, 5) }); return; }
    const sees = cur && [].concat(cur.who ?? []).includes(l.who); if (sees && since < 2.6 && len < 2.6) return; if (since < 1.05) return;
    const other = to?.id ?? this.lastWho; this.sinceWide++; let s;
    if (this.sinceWide > 6 && this.here.length > 2) { s = { type: 'group', who: this.here.slice(0, 6) }; this.sinceWide = 0; } else if (this.sinceWide > 3 && other && other !== l.who && this.R() < 0.5) { s = { type: this.R() < 0.5 ? 'two' : 'ots', who: [l.who, other] }; } else { const last = cur?.type, sz = len > 4.5 ? 'mcu' : last === 'mcu' ? (this.R() < 0.6 ? 'cu' : 'med') : last === 'cu' ? 'med' : 'mcu'; s = { type: sz, who: l.who, to: to?.id }; }
    this.shot(t, s); if (len > 7 && other && this.A[other] && other !== l.who) { const c = l.t0 + len * 0.52; this.shot(c, { type: 'mcu', who: other, to: l.who }); this.shot(c + Math.min(1.9, len * 0.2), { type: 'cu', who: l.who, to: other }); }
  }
  shot(t, s) { while (this.shots.length && this.shots[this.shots.length - 1].t >= t - 1e-3) this.shots.pop(); const q = { t, front: this.front, room: this.room, mood: this.mood, keyAz: this.keyAz, set: this.setNow, ...s }; this.shots.push(q); this.lastWho = [].concat(s.who ?? [])[0] ?? this.lastWho; if (['group', 'wide', 'two'].includes(s.type)) this.sinceWide = 0; return q; }
  // plain camera: from p looking at q; to: { p, q, fov } moves there during the shot
  cam(t, p, q, fov = 35, o = {}) { return this.shot(t, { type: 'cam', p, q, fov, ...o }); }
  // ---- sound notes for the mixer
  sfx(t, name, o = {}) { this.cues.push({ t, sfx: name, ...o }); return this; }
  music(t, name, o = {}) { this.cues.push({ t, music: name, ...o }); return this; }
  amb(t, name, t1, g = 1) { this.cues.push({ t, amb: name, t1, g }); return this; }
  shake(t, a = 1, d = 0.6) { this.shakes.push({ t, a, d }); return this; }
  fade(t, d, to = 'black', dir = 1) { this.fades.push({ t, d, to, dir }); return this; } // dir 1: picture goes away, -1: comes back
  card(t, text, d = 3.2) { this.cards.push({ t, text, d }); return this; }
  on(fn) { this.upd.push(fn); return this; }
  // only a part of the scene, from a to b: one story can be told in two pieces with another scene between them
  crop(a, b) { this.off = a; this.dur0 = this.dur; b = Math.min(b, this.dur); const l = [], last = {}; for (const c of [...this.cues].sort((p, q) => p.t - q.t)) { const k = c.music ? 'music' : c.amb ? 'amb' : null; if (k && c.t <= a) { last[k] = c; continue; } if (c.t >= a - 0.02 && c.t < b) l.push({ ...c, t: Math.max(0, c.t - a) }); } for (const c of Object.values(last)) l.unshift({ ...c, t: 0 }); this.cues = l; this.voice = this.voice.filter((v) => v.t >= a - 0.02 && v.t < b).map((v) => ({ ...v, t: Math.max(0, v.t - a) })); for (const c of this.cards) c.t -= a; this.rew = (t) => t + a; this.dur = b - a; return this; }
  // something carried by an actor's hand between two times
  held(obj, who, hand, o = {}) { const a = this.A[who], off = V3(...(o.off ?? [0, -0.07, 0.02])), rq = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0]))); this.film.scene.add(obj); setL(obj, L.FG); obj.traverse((m) => { m.frustumCulled = false; }); this.on((t) => { const v = t >= (o.t0 ?? -99) && t < (o.t1 ?? 1e9); if (o.t0 != null || o.t1 != null) { if (v) obj.visible = a.vis !== false; else if (o.t1 != null && t >= o.t1 && !o.keep) obj.visible = false; else if (t < (o.t0 ?? -99)) obj.visible = !!o.before; } else obj.visible = a.vis !== false; if (!v) return; const h = a.b.J.hand[hand]; h.updateWorldMatrix(true, false); obj.position.copy(off).applyMatrix4(h.matrixWorld); h.getWorldQuaternion(obj.quaternion).multiply(rq); obj.scale.setScalar(o.s ?? 1); obj.updateMatrixWorld(true); }); return obj; }
  // ---- cameras
  // where the camera of a shot stands: tries the wanted spot first, then moves around until nothing is in the way
  base(s) {
    if (s.b) return s.b; if (s.type === 'cam' || s.free) { this.build(s, 0); this.judge(s, s.b); return s.b; } let best = null; const list = s.type === 'ots' ? [0, -1] : [0, 10, -10, 20, -20, 32, -32, 45, -45, 60, -60, 78, -78];
    for (const o of list) { s.b = null; const b = this.build(s, s.type === 'ots' ? o : o * D), c = this.judge(s, b) + Math.abs(o) * (s.type === 'ots' ? 0.4 : 0.011); if (!best || c < best.c - 1e-6) best = { c, b, o }; if (c < 0.02) break; }
    s.b = best.b; s.off = best.o; s.cost = best.c; if (best.c > 1.1) this.log.push(`${this.id} ${s.t.toFixed(1)} ${s.type} ${[].concat(s.who ?? []).join('+')} still blocked, cost ${best.c.toFixed(2)}`); return s.b;
  }
  // everything solid in the set, for asking what the camera can see
  solids() { if (this._bvh) return this._bvh; const P_ = [], I_ = []; let n = 0; this.film.scene.traverse((m) => { if (!m.isMesh || m.isInstancedMesh || !/^hq_|:/.test(m.name) || m.userData.soft || m.material.transparent || m.name.startsWith('pack')) return; if (!(m.layers.mask & ((1 << L.SET) | (1 << L.OCC))) || (this.solid && !this.solid(m))) return; const a = m.geometry.attributes.position, ix = m.geometry.index; P_.push(a.array); const o = new Uint32Array(ix.count); for (let i = 0; i < ix.count; i++) o[i] = ix.array[i] + n; I_.push(o); n += a.count; }); const pos = new Float32Array(n * 3), idx = new Uint32Array(I_.reduce((a, b) => a + b.length, 0)); let o = 0; for (const a of P_) { pos.set(a, o); o += a.length; } o = 0; for (const a of I_) { idx.set(a, o); o += a.length; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return (this._bvh = n ? new MeshBVH(g, { maxLeafTris: 8 }) : { raycastFirst: () => null }); }
  // how good is this camera spot? 0 is perfect
  judge(s, b) {
    const bv = this.solids(), t0 = s.t + 0.05, t1 = Math.min(b.t1, (this.dur0 ?? this.dur ?? 1e9)) - 0.05, ts = [t0, lerp(t0, t1, 0.33), lerp(t0, t1, 0.66), t1], ids = b.ids.length ? b.ids : [], ray = new THREE.Ray(), wide = s.type === 'group' || s.type === 'wide' || s.type === 'two', tv = Math.tan((b.f0 ?? b.fov) * D / 2); let c = 0; b.occ = false;
    const hit = (a, q, pad = 0.06) => { const d = q.clone().sub(a), l = d.length(); ray.origin.copy(a); ray.direction.copy(d.multiplyScalar(1 / l)); const h = bv.raycastFirst(ray, THREE.DoubleSide); return h && h.distance < l - pad; };
    for (const [n, t] of ts.entries()) {
      const e = clamp((t - s.t) / Math.max(0.1, b.t1 - s.t)), cam = b.p.clone().lerp(b.p1, e), look = b.q.clone().lerp(b.q1, e); if (s.follow) { const a = this.A[s.follow === true ? b.ids[0] : s.follow], m0 = a.headAt(s.ref ?? lerp(s.t, b.t1, 0.35)), m = a.headAt(t).sub(m0).multiplyScalar(s.fk ?? 1); cam.add(m); look.add(m); } const F = look.clone().sub(cam).normalize(), rt = V3(-F.z, 0, F.x).normalize();
      ids.forEach((k, i) => { if (b.near === k) return; const a = this.A[k], H = a.headAt(t), pl = a.placeAt(t), w = (wide ? 1 / ids.length : i ? 0.4 : 1) / ts.length, to = cam.clone().sub(H), far = to.length();
        if (hit(cam, H)) c += 2.2 * w; const chest = H.clone(); chest.y -= 0.36 * a.sc; if (hit(cam, chest)) c += 0.7 * w; if (!s.back && !a.noFace) { const fy = pl[3] + 0.85 * a.lookYaw(t), an = Math.abs(angle(Math.atan2(to.x, to.z) - fy)); c += w * Math.max(0, an - (wide ? 1.35 : 0.95)) * (wide ? 0.9 : 1.6); }
        const z = H.clone().sub(cam).dot(F), x = H.clone().sub(cam).dot(rt) / Math.max(0.05, z * tv * 1.78); if (z < 0.1 || Math.abs(x) > 0.93) c += w * 1.2;
        for (const j in this.A) { if (j === k || s.hide?.includes(j)) continue; const o = this.A[j]; if (o.hid?.(t) || (s.only && !s.only.includes(j) && !b.ids.includes(j))) continue; const q = o.headAt(t), rr = 0.2 * o.sc / 0.86; for (const [T, ww] of [[H, 1.7], [chest, 0.5]]) { const d = T.clone().sub(cam), l = d.length(); d.multiplyScalar(1 / l); for (const [dy, R] of [[0.02, rr * 1.25], [-0.35, rr * 1.15], [-0.62, rr]]) { const p = q.clone(); p.y += dy; const v = p.sub(cam), z2 = v.dot(d); if (z2 < 0.05 || z2 > l - 0.12) continue; const m = v.addScaledVector(d, -z2).length(); if (m < R) { c += ww * w * Math.min(1, (R - m) / (R * 0.45)); break; } } } if (b.near !== j && q.distanceTo(cam) < 0.52) c += 0.6 / ts.length; } });
      // is any part of a visible person behind furniture? then the set has to cut into the picture of the people
      if (!b.occ && n < 4) for (const j in this.A) { const a = this.A[j]; if (a.hid?.(t)) continue; const H = a.headAt(t), pl = a.placeAt(t), v = H.clone().sub(cam), z = v.dot(F); if (z < 0.2 || Math.abs(v.dot(rt)) > z * tv * 1.78 + 0.5) continue; for (const [x, y, zz] of [[0.12, 0.12, 0.1], [-0.12, 0.12, 0.1], [0.12, 0.5, 0.06], [-0.12, 0.5, 0.06], [0, 0.85, 0], [0.24, 1.0, 0.05], [-0.24, 1.0, 0.05], [0, 1.25, 0]]) { const y0 = pl[1] + (H.y - pl[1]) * y / 1.55, sit = a.seat && y < 0.7 ? 0.4 : 0, q = V3(pl[0] + (x * C_(pl[3]) + (zz + sit) * S_(pl[3])) * a.sc, y0, pl[2] + ((zz + sit) * C_(pl[3]) - x * S_(pl[3])) * a.sc); if (hit(cam, q, 0.12)) { b.occ = true; break; } } if (b.occ) break; }
    }
    return c;
  }
  build(s, off) {
    const i = this.shots.indexOf(s), t1 = this.shots[i + 1]?.t ?? this.dur0 ?? this.dur ?? s.t + 4, tm = s.ref ?? lerp(s.t, t1, 0.35), R = rng(Math.round(s.t * 97) + 11), ids = [].concat(s.who ?? []).filter((k) => this.A[k]), hs = ids.map((k) => this.A[k].headAt(tm)), b = { t1, fov: s.fov, ids };
    if (s.type === 'cam') { const v = (q) => (Array.isArray(q) ? V3(...q) : q); b.p = v(s.p); b.q = v(s.q); b.p1 = s.to?.p ? v(s.to.p) : b.p; b.q1 = s.to?.q ? v(s.to.q) : b.q; b.f0 = s.fov; b.f1 = s.to?.fov ?? s.fov; b.ap = s.ap ?? 10; return (s.b = b); }
    const a = this.A[ids[0]], pl = a.placeAt(tm), H = hs[0], sc = a.sc / 0.86; let z = SIZE[s.type] ?? SIZE.mcu, az, el = s.el ?? 2, h = z.h * sc, q = H.clone(); q.y += z.y * sc; const top = (a.top ?? TOP[ids[0]] ?? 0) * (s.type === 'xcu' ? 0.15 : s.type === 'cu' ? 0.55 : 0.85); h += top * 0.8; q.y += top * 0.42;
    const F0 = s.front, fc = (yaw) => { const d = angle(yaw - F0); return F0 + clamp(d, -1.25, 1.25) * 0.72; };
    if (s.type === 'two' || s.type === 'group' || s.type === 'wide') { const c = V3(); hs.forEach((v) => c.addScaledVector(v, 1 / hs.length)); az = (s.az != null ? F0 + s.az * D : F0 + (R() - 0.5) * 0.5) + off; const r = V3(C_(az), 0, -S_(az)); let lo = 1e9, hi = -1e9, ylo = 1e9, yhi = -1e9; for (const v of hs) { const x = v.clone().sub(c).dot(r); lo = Math.min(lo, x); hi = Math.max(hi, x); ylo = Math.min(ylo, v.y); yhi = Math.max(yhi, v.y); } q = c.clone().addScaledVector(r, (lo + hi) / 2); const m = s.type === 'two' ? 0.85 : 1.2, wd = hi - lo + m; h = Math.max(s.type === 'two' ? 1.05 : s.h ?? 1.6, wd / 1.78, yhi - ylo + 0.75) * (s.k ?? 1); q.y = (ylo + yhi) / 2 + 0.24 - h * 0.34 + (s.dy ?? 0); z = { fov: s.type === 'two' ? 28 : 36, ap: s.type === 'two' ? 24 : 13 }; el = s.el ?? 4; }
    else if (s.type === 'ots' && hs[1]) { const f = V3().subVectors(hs[1], H).setY(0), dist = f.length(); f.normalize(); const sd = (s.side ?? (S_(F0) * f.z - C_(F0) * f.x > 0 ? 1 : -1)) * (off < 0 ? -1 : 1), r = V3(f.z, 0, -f.x).multiplyScalar(sd); b.p = hs[1].clone().addScaledVector(f, 0.78).addScaledVector(r, 0.4); b.p.y = hs[1].y + 0.1 + (s.dy ?? 0); b.q = H.clone().addScaledVector(r, 0.06).add(V3(0, -0.1, 0)); b.fov = s.fov ?? clamp(2 * Math.atan(0.56 / (dist + 0.8)) / D, 16, 38); b.near = ids[1]; b.ap = 30; b.p1 = b.p.clone().addScaledVector(r, 0.05); b.q1 = b.q; b.f0 = b.f1 = b.fov; this.keep(b, s); return (s.b = b); }
    else { const to = s.to && this.A[s.to] ? this.A[s.to].headAt(tm) : null, gaze = to ? Math.atan2(to.x - H.x, to.z - H.z) : pl[3]; const mid = pl[3] + clamp(angle(gaze - pl[3]), -0.9, 0.9) * 0.6; let side = s.side ?? (Math.abs(angle(mid - F0)) > 0.25 ? -Math.sign(angle(mid - F0)) : R() < 0.5 ? 1 : -1); az = off + (s.az != null ? (s.world ? 0 : pl[3]) + s.az * D : fc(mid) + side * (s.type === 'cu' || s.type === 'xcu' ? 0.24 : 0.34) * (0.7 + 0.6 * R())); const r = V3(C_(az), 0, -S_(az)), g = clamp(V3(S_(gaze), 0, C_(gaze)).dot(r) * 1.6, -1, 1); q.addScaledVector(r, g * 0.085 * h * 1.78 * (s.lead ?? 1)); }
    const fov = s.fov ?? z.fov, d = (s.d ?? h / (2 * Math.tan(fov * D / 2))) * (s.k ?? 1), e = el * D; b.fov = fov; b.q = q; b.p = V3(q.x + S_(az) * C_(e) * d, q.y + S_(e) * d, q.z + C_(az) * C_(e) * d); b.ap = s.ap ?? z.ap; const pu = s.push ?? (t1 - s.t > 2.2 ? 0.045 : 0.02), r = V3(C_(az), 0, -S_(az)); b.p1 = b.p.clone().lerp(q, pu).addScaledVector(r, s.slide ?? (R() - 0.5) * 0.06); b.q1 = b.q.clone(); if (s.tilt) { b.q1.y += s.tilt; } b.f0 = b.f1 = fov; this.keep(b, s); return (s.b = b);
  }
  // never let the camera stand inside a wall
  keep(b, s) { const r = s.room; if (!r || s.free) return; for (const k of ['p', 'p1']) { const p = b[k], q = b.q, o = p.clone(); let m = 1; for (const [c, i] of [['x', 0], ['y', 1], ['z', 2]]) { const lo = r[i * 2], hi = r[i * 2 + 1]; if (p[c] < lo) m = Math.min(m, (q[c] - lo) / (q[c] - p[c])); if (p[c] > hi) m = Math.min(m, (hi - q[c]) / (p[c] - q[c])); } if (m < 1) { m = Math.max(0.3, m); p.copy(q).lerp(o, m); const f = 2 * Math.atan(Math.tan(b.f0 * D / 2) / m) / D; if (k === 'p') b._f = f; else b.f1 = f; if (m < 0.75) this.log.push(`${this.id} ${s.t.toFixed(1)} camera squeezed to ${m.toFixed(2)}`); } } if (b._f) { b.f0 = b._f; } }
  at(t) { let k = 0; for (let i = 0; i < this.shots.length; i++) if (this.shots[i].t <= t + 1e-6) k = i; return this.shots[k]; }
  // ---- one moment of the scene
  update(tj, fresh, t, quick = false) {
    if (this.rew) { tj = this.rew(tj); t = this.rew(t); } // the picture itself runs backwards
    const s = this.at(t), b = this.base(s), x = clamp((tj - s.t) / Math.max(0.1, b.t1 - s.t)), e = s.ease === 'in' ? x * x : s.ease === 'out' ? 1 - (1 - x) * (1 - x) : s.ease === 'smooth' ? smoothstep(0, 1, x) : x, S = { pos: b.p.clone().lerp(b.p1, e), look: b.q.clone().lerp(b.q1, e), fov: lerp(b.f0 ?? b.fov, b.f1 ?? b.fov, e), roll: s.roll ?? 0, ap: b.ap, bloom: 0.07, streak: 0.04, deep: s.deep ?? false, ...this.look, ...(s.look_ ?? {}) };
    if (s.path) { const q = s.path(tj, e, S); if (q) Object.assign(S, q); }
    const ct = tj; if (this.warp) { tj = this.warp(tj); t = this.warp(t); } // the world stands still while the camera moves on
    if (s.follow) { const a = this.A[s.follow === true ? b.ids[0] : s.follow], m = V3(), m0 = (s._m0 ??= (() => { const v = V3(), tm = s.ref ?? lerp(s.t, b.t1, 0.35); return v.copy(a.headAt(tm)); })()); let w = 0; for (let i = -3; i <= 3; i++) { const g = Math.exp(-i * i * 0.18); m.addScaledVector(a.headAt(tj + i * 0.09 + (s.lagF ?? 0)), g); w += g; } m.multiplyScalar(1 / w).sub(m0); const k = s.fk ?? 1; S.pos.addScaledVector(m, k); S.look.addScaledVector(m, s.fl ?? k); }
    // a little life in the camera, and hits that shake it
    const am = s.hand ?? 0.0035, n = (a, f) => noise1(ct * f + a + s.t * 3.1); S.pos.x += am * n(1, 0.5); S.pos.y += am * n(7, 0.6); S.look.x += am * 1.4 * n(13, 0.45); S.look.y += am * 1.4 * n(19, 0.55); for (const q of this.shakes) { const y = tj - q.t; if (y > 0 && y < q.d * 2) { const g = q.a * 0.03 * Math.exp(-y * 3 / q.d); S.look.x += g * S_(y * 71 + 1); S.look.y += g * S_(y * 83); S.roll += g * 0.35 * S_(y * 59 + 2); } }
    const F = V3().subVectors(S.look, S.pos), dl = F.length(); F.normalize(); const right = V3(-F.z, 0, F.x).normalize(), kside = V3(S_(s.keyAz), 0, C_(s.keyAz)).dot(right); S.occ = s.occ ?? (b.occ ? 'all' : false); if (S.rays && !['cam', 'wide', 'group'].includes(s.type)) S.rays = { ...S.rays, i: S.rays.i * 0.25 }; if (!S.key || s.light !== false) { const o = { side: s.kside ?? (Math.abs(kside) < 0.15 ? 1 : Math.sign(kside)), ...(this.lightO ?? {}), ...(s.lightO ?? {}) }; rig(S, s.mood, o); }
    if (this.fog) S.fog = this.fog; if (this.pl) S.pl = this.pl(tj, S) ?? []; else S.pl = [];
    // who is in the picture, at which distance, how sharp
    const focusOn = b.ids[0] && this.A[b.ids[0]], hf = s.focus ? (typeof s.focus === 'number' ? null : V3(...s.focus)) : focusOn?.headAt(tj), fd = typeof s.focus === 'number' ? s.focus : hf ? Math.max(0.2, hf.clone().sub(S.pos).dot(F)) : dl; S.focus = fd; const tv = Math.tan(S.fov * D / 2), fgs = [], tr = []; let near = false;
    for (const k in this.A) {
      const a = this.A[k]; if (a.hid?.(tj)) { a.vis = false; a.P.show(false); continue; } const c = a.headAt(tj, -0.55 * a.sc), v = c.clone().sub(S.pos), z = v.dot(F), rr = (a.size ?? 1.05) * a.sc, lx = Math.abs(v.dot(right)), hy = Math.abs(v.clone().addScaledVector(F, -z).addScaledVector(right, -v.dot(right)).length()); const vis = s.show?.includes(k) || (z > -rr && lx < (Math.max(z, 0) * tv * 1.78 + rr) * 1.02 && hy < Math.max(z, 0) * tv + rr) && !s.hide?.includes(k); a.vis = vis; a.P.show(vis); if (!vis) continue; a._c = a.headAt(tj);
      a.cam = S.pos; a.quick = quick; a.frame(a.wt ? a.wt(tj) : tj, fresh, t); if (a.detail) a.detail(S); const lead = b.ids.includes(k), nr = b.near === k || (z < fd * 0.62 && !lead && (s.nearOK ?? true)), far = !lead && (a.lite && s.type !== 'cam' || z > fd * 1.45 + 0.4); a.P.setLayer(nr ? L.NEAR : far ? L.MID : L.FG); if (nr) near = true; if (!nr && !far) { fgs.push(a); }
    }
    // big things far behind the focus go soft together with the people round them
    for (const f of this.fars ?? []) { if (!f.obj.visible) continue; const c = f.at(tj), on = c.clone().sub(S.pos).dot(F) - 1.2 > fd * 1.45 + 0.4 && !fgs.some((a) => a._c.distanceTo(c) < 3.2); if (f.on === on) continue; f.on = on; f.list ??= (() => { const l = []; f.obj.traverse((m) => { if (m.isMesh && m.layers.isEnabled(L.FG)) l.push(m); }); return l; })(); for (const m of f.list) { m.layers.disable(on ? L.FG : L.MID); m.layers.enable(on ? L.MID : L.FG); } }
    this.S = S; if (near) S.near4 = { blur: s.nearBlur ?? 26 }; const c = V3(); let r = 0; if (fgs.length) { for (const a of fgs) c.addScaledVector(a._c, 1 / fgs.length); for (const a of fgs) r = Math.max(r, a._c.distanceTo(c)); const cl = s.type === 'xcu' || s.type === 'cu' ? 0.62 : s.type === 'mcu' ? 0.8 : s.type === 'med' ? 1.0 : 1.25; S.at = V3(c.x, cl < 1.2 ? c.y - cl * 0.35 : Math.max(0.75, c.y - 0.55), c.z); S.shadow = Math.min(4, r + cl); } else { S.at = S.look.clone(); S.shadow = 2; }
    for (const f of this.upd) f(tj, S, fresh, s); if (s.on) s.on(tj, S, x);
    let bk = 0, wh = 0; for (const f of this.fades) { const k = clamp((tj - f.t) / f.d), v = f.dir > 0 ? (tj >= f.t ? k : 0) : tj < f.t ? 1 : 1 - k, on = f.dir > 0 ? tj >= f.t && !this.fades.some((g) => g.dir < 0 && g.t >= f.t && tj >= g.t) : v > 0 && !this.fades.some((g) => g.dir > 0 && g.t < f.t && tj < g.t) && (tj >= f.t || !this.fades.some((g) => g !== f && g.t < f.t && g.dir > 0 && tj < g.t)); if (!on) continue; if (f.to === 'white') wh = Math.max(wh, v); else bk = Math.max(bk, v); } S.black = Math.max(S.black ?? 0, smoothstep(0, 1, bk)); S.white = Math.max(S.white ?? 0, wh);
    S.track = () => { const o = []; for (const a of fgs) { o.push(a._c, a.handPos?.('L') ?? a._c, a.handPos?.('R') ?? a._c); } if (S.pts) o.push(...S.pts); return o; }; return S;
  }
  // words drawn over the picture (only the time of day)
  box(t) { if (this.vhs && t >= this.vhs[0] && t < this.vhs[1]) return [0, 0, this.film.W, this.film.H]; if (!this.cards.some((c) => t > c.t && t < c.t + c.d)) return null; const u = this.film.H / 1440, h = Math.ceil(190 * u); return [Math.floor(90 * u), Math.floor(this.film.H - 230 * u), Math.ceil(900 * u), h]; }
  overlay(t) { const x = this.film.x2, W = this.film.W, H = this.film.H, u = H / 1440; if (this.vhs && t >= this.vhs[0] && t < this.vhs[1]) { const k = Math.round(t * 24), h = (q) => { const v = Math.sin(q * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }; x.save(); x.fillStyle = '#e6eeff'; for (let i = 0; i < 9; i++) { x.globalAlpha = 0.04 + 0.1 * h(i); x.fillRect(0, h(i + 20) * H, W, (2 + 30 * h(i + 40)) * u); } for (const y0 of [((k * 0.137) % 1) * H, ((k * 0.137 + 0.55) % 1) * H]) for (let i = 0; i < 90; i++) { x.globalAlpha = 0.2 + 0.6 * h(i + 70); x.fillRect(h(i + 200) * W, y0 + (h(i + 400) - 0.5) * 70 * u, (30 + 260 * h(i + 300)) * u, 3 * u); } x.restore(); } for (const c of this.cards) { const k = bump(t, c.t, c.t + c.d, 0.45); if (k <= 0) continue; x.save(); x.globalAlpha = k * 0.95; x.font = `${74 * u}px Bangers`; x.textBaseline = 'alphabetic'; x.letterSpacing = `${5 * u}px`; x.shadowColor = 'rgba(0,0,0,0.75)'; x.shadowBlur = 22 * u; x.fillStyle = '#fff4dc'; x.fillText(c.text, 128 * u, H - 128 * u); x.restore(); } }
  // the last moment before the first picture of the shot that starts at (or right next to) t
  gap(t, r = 0.1) { let b = null; for (const s of this.shots) if (s.t > 0 && Math.abs(s.t - t) < r && (b === null || Math.abs(s.t - t) < Math.abs(b - t))) b = s.t; return Math.ceil((b ?? t) * 24 - 1e-6) / 24 - 0.0105; }
  snapJumps() {
    const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 0.12 || Math.abs(angle(p[3] - q[3])) > 0.3, cuts = this.shots.map((s) => s.t).filter((t) => t > 0.05);
    for (const a of Object.values(this.A)) {
      if (!a.wt) continue; a.warp = null; const w = [], J = [...(a.jumps ?? [])];
      if (a.flyF || a.airs) for (const c of cuts) { let p = a.placeAt(c - 0.32); for (let t = c - 0.312; t < c + 0.3; t += 0.008) { const q = a.placeAt(t); if (far(p, q)) { let x = t - 0.008, y = t; for (let i = 0; i < 9; i++) { const m = (x + y) / 2; if (far(a.placeAt(x), a.placeAt(m))) y = m; else x = m; } if (far(a.placeAt(x), a.placeAt(y)) && !J.some((j) => Math.abs(j - y) < 0.004)) J.push(y); /* fast flying is not a jump */ } p = q; } }
      for (const tj of J) { if (!far(a.placeAt(tj - 2.5e-3), a.placeAt(tj + 3e-4))) continue; const g = this.gap(tj, 0.32), z = tj + 0.06; if (g > tj) w.push([tj - 2.4e-3, g, tj - 2.5e-3]); if (g < z) w.push([g, z, z]); } a.warp = w.length ? w : null;
      for (const o of a.offs ?? []) { if (o[0] > 0.02) o[0] = this.gap(o[0], 0.16); if (o[1] < 1e4 && o[1] > 0.02) o[1] = this.gap(o[1], 0.16); }
    }
  }
  end(dur) { this.dur = dur ?? this.T; for (const s of this.shots) { const k = Math.round(s.t * 24); if (k > 0 && Math.abs(s.t * 24 - k) < 2e-3) s.t = (k - 1e-3) / 24; } for (const a of Object.values(this.A)) if (a.lookBlink) a.blinks = a.blinks.filter((b) => { const q = a.lookBlink.get(b); return q == null || (q > 0 && !this.shots.some((s) => Math.abs(s.t - q) < 0.08)); }); this.snapJumps(); for (const a of Object.values(this.A)) for (const s of a.steps ?? []) this.cues.push({ t: s.t, sfx: s.run ? 'runstep' : 'step', who: s.who, floor: this.floor ?? 'wood' }); this.cues.sort((a, b) => a.t - b.t); return this; }
}
export { Actor, L, setL, V3, angle, bump, spring, clamp, lerp, smoothstep, rng };
