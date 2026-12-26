// Dancing for the names at the end. Everybody dances on black, eight beats that repeat without a seam.
// ?set=solo  one person after the other, 131 pictures each (88 beats a minute)   ?set=row  the whole gang in a line, six dances of 120 pictures (96 beats a minute)
import * as THREE from 'three';
import { Stage, V3, clamp, lerp } from '../stage.js';
import { A, B } from '../actor.js';
import { prop } from '../setb.js';
import { plain, picture } from '../mats.js';
import { L } from '../engine.js';
import * as Tm from '../things.js';
const PI = Math.PI, S_ = Math.sin, C_ = Math.cos;
export const SOLO = ['aaron', 'flare', 'eric', 'leon', 'greg', 'santa', 'juniper', 'blip', 'quozz', 'bleak', 'kid'], NS = 131, NR = 120;

// ---- the dances: k counts half beats, 0…15; every entry is a pose
const foot = (x, y = 0, z = 0.03, yaw = 0.12, pitch = 0) => ({ p: [x, y, z], yaw, pitch }), dn = (k) => (k % 2 ? 0 : 1);
const lean = (q, a = 0.06) => ({ hipR: [0, 0.08 * q, 0.07 * q], sp: [0.02, 0.1 * q, -a * q], ch: [-0.03, 0.1 * q, -a * 0.7 * q], nk: [0.02, -0.12 * q, a * q] });
const FI = { ...A.fist, p: [0.27, 0.05, 0.26] }, PU = { ...A.pump, p: [0.33, 0.46, 0.14] }, WI = { ...A.open, p: [0.46, 0.1, 0.12], f: [0.95, 0.25, 0.2], n: [0, 0.2, 1], g: 'wide' }, HIi = { ...A.up, p: [0.34, 0.5, 0.12] }, CLAP = { ...A.clasp, p: [0.03, 0.1, 0.33], f: [-0.1, 0.8, 0.55], n: [-1, 0, 0], g: 'open' }, OUT = { ...A.open, p: [0.4, 0.02, 0.2], g: 'open' };
export const DANCE = {
  // step, together, step, together, with claps and one fist to the sky
  step: (k) => { const s = k < 8 ? 1 : -1, q = k % 8, out = q < 2 || q === 4 || q === 5, x = 0.09 * s * (q < 4 ? 1 : 1.35), clap = q === 2 || q === 6; return { hip: [x * (out ? 1 : 0.35), dn(k) ? -0.06 : -0.015, 0], ...lean(s * (out ? 0.9 : 0.2)), L: clap ? CLAP : out ? (s > 0 ? PU : FI) : FI, R: clap ? CLAP : out ? (s < 0 ? PU : FI) : FI, fL: foot(0.12 + (s > 0 ? x : x * 0.3) + (s > 0 && out ? 0.08 : 0), s > 0 && q % 4 === 0 ? 0.06 : 0), fR: foot(0.12 - (s < 0 ? x : x * 0.3) + (s < 0 && out ? 0.08 : 0), s < 0 && q % 4 === 0 ? 0.06 : 0) }; },
  // knees and fists, then both arms up in the air
  pump: (k) => { const s = k % 4 < 2 ? 1 : -1, big = k >= 12; return { hip: [0.03 * s, dn(k) ? -0.09 : -0.01, 0], ...lean(big ? 0 : 0.8 * s), nk: [dn(k) ? 0.12 : -0.05, 0, 0], L: big ? HIi : s > 0 ? PU : FI, R: big ? HIi : s < 0 ? PU : FI, fL: foot(0.17), fR: foot(0.17) }; },
  // hips one way, arms the other way, going down and up again
  twist: (k) => { const s = k % 2 ? -1 : 1, d = k < 8 ? k / 8 : 2 - k / 8; return { hip: [0, -0.05 - 0.13 * d, -0.02 * d], hipR: [0.12 * d, 0.5 * s, 0], sp: [0.06 * d, -0.3 * s, 0], ch: [0, -0.35 * s, 0], nk: [-0.08 * d, 0.12 * s, 0], L: { ...A.run, p: [0.24, 0.02, s > 0 ? 0.32 : 0.1] }, R: { ...A.run, p: [0.24, 0.02, s < 0 ? 0.32 : 0.1] }, fL: foot(0.12, 0, 0.03, 0.12 + 0.35 * s), fR: foot(0.12, 0, 0.03, 0.12 - 0.35 * s) }; },
  // arms wave to the left and to the right
  sway: (k) => { const s = k % 4 < 2 ? 1 : -1, up = k % 8 < 4 || true; return { hip: [0.05 * s, dn(k) ? -0.04 : -0.015, 0], ...lean(1.1 * s, 0.08), L: { ...HIi, p: [0.43 + 0.06 * s, 0.46 - 0.1 * s, 0.1], f: [0.25 + 0.5 * s, 1, 0.1] }, R: { ...HIi, p: [0.43 - 0.06 * s, 0.46 + 0.1 * s, 0.1], f: [0.25 - 0.5 * s, 1, 0.1] }, fL: foot(0.15, s < 0 && dn(k) ? 0.03 : 0), fR: foot(0.15, s > 0 && dn(k) ? 0.03 : 0) }; },
  // arms crossed, one foot taps; for one single moment the shoulders forget to be serious
  cool: (k) => { const oops = k >= 10 && k < 14, s = k % 2 ? 1 : -1; return { hip: [0.02, dn(k) ? -0.022 : -0.012, 0], sp: [-0.01, oops ? 0.05 * s : 0, oops ? 0.05 * s : 0], ch: [-0.05, oops ? 0.12 * s : 0, oops ? 0.07 * s : 0], nk: [dn(k) ? 0.05 : -0.01, oops ? -0.1 * s : 0, 0], L: 'crossL', R: 'crossR', fL: foot(0.11), fR: foot(0.13, 0, 0.08, 0.3, dn(k) ? 0 : -0.35) }; },
  // hardly anything moves. Hardly.
  tiny: (k) => ({ hip: [0, dn(k) ? -0.016 : -0.011, 0], sp: [0, 0, k % 4 < 2 ? 0.012 : -0.012], ch: [-0.02, 0, 0], nk: [dn(k) ? 0.055 : -0.01, 0, k % 8 === 7 ? 0.12 : 0], L: { ...A.mug, p: [0.13, 0.06, 0.29] }, R: k >= 12 && k < 15 ? { ...A.pointUp, p: [0.25, 0.12, 0.27] } : 'down', fL: foot(0.1), fR: foot(0.1) }),
  // a round belly in the beat: left, left, right, right, then arms wide
  jolly: (k) => { const s = k % 8 < 4 ? 1 : -1, wide = k % 8 === 6 || k % 8 === 7; return { hip: [0.055 * s, dn(k) ? -0.06 : -0.01, 0], ...lean(0.9 * s, 0.07), L: wide ? { ...OUT, p: [0.42, 0.14, 0.2] } : 'belly', R: wide ? { ...OUT, p: [0.42, 0.14, 0.2] } : 'belly', fL: foot(0.14, s < 0 && dn(k) ? 0.05 : 0), fR: foot(0.14, s > 0 && dn(k) ? 0.05 : 0) }; },
  // jumps: arms and legs open, arms and legs closed
  jump: (k) => { const o = k % 4 < 2; return { hip: [0, dn(k) ? -0.1 : 0.0, 0], sp: [0.02, 0, k % 8 < 4 ? 0.05 : -0.05], ch: [-0.04, 0, 0], nk: [dn(k) ? 0.06 : -0.08, 0, k % 8 < 4 ? 0.08 : -0.08], L: o ? HIi : FI, R: o ? HIi : FI, fL: foot(o ? 0.2 : 0.08), fR: foot(o ? 0.2 : 0.08) }; },
  // left, right, left, right, salute
  march: (k) => { const s = k % 4 < 2 ? 1 : -1, sal = k >= 12, up = !dn(k); return { hip: [0.02 * -s, up ? -0.01 : -0.03, 0], sp: [-0.03, 0, 0], ch: [-0.1, 0.1 * s, 0], nk: [-0.02, 0, 0], L: s > 0 ? { ...A.run, p: [0.24, -0.08, 0.0] } : { ...A.run, p: [0.24, 0.1, 0.34] }, R: sal ? 'salute' : s < 0 ? { ...A.run, p: [0.24, -0.08, 0.0] } : { ...A.run, p: [0.24, 0.1, 0.34] }, fL: foot(0.09, s > 0 && up ? 0.2 : 0, s > 0 && up ? 0.12 : 0.03), fR: foot(0.09, s < 0 && up ? 0.2 : 0, s < 0 && up ? 0.12 : 0.03) }; },
  // far too much drama
  drama: (k) => { const q = Math.floor(k / 4), a = q === 0, b = q === 1, j = q === 3 && k % 2; return { hip: [a ? 0.06 : b ? -0.06 : 0, dn(k) ? -0.05 : -0.02, 0], ...(q < 2 ? lean(a ? 1.2 : -1.2, 0.08) : { sp: [q === 2 ? 0.16 : -0.05, 0, 0], ch: [q === 2 ? 0.12 : -0.14, 0, 0], nk: [q === 2 ? 0.1 : -0.14, 0, 0] }), L: a ? WI : b ? 'crossL' : q === 2 ? 'crossL' : { ...HIi, p: [0.42, 0.4 + (j ? 0.06 : 0), 0.1] }, R: b ? WI : a ? 'crossR' : q === 2 ? 'crossR' : { ...HIi, p: [0.42, 0.4 + (j ? 0 : 0.06), 0.1] }, fL: foot(0.15), fR: foot(0.15) }; },
  // kick left, kick right (for the line)
  kick: (k) => { const q = Math.floor(k / 2) % 4, L1 = q === 0, R1 = q === 2, up = !dn(k) && (L1 || R1); return { hip: [L1 ? -0.04 : R1 ? 0.04 : 0, dn(k) ? -0.06 : -0.01, 0], sp: [-0.03, 0, 0], ch: [-0.05, 0, 0], nk: [0, 0, L1 ? -0.06 : R1 ? 0.06 : 0], L: { ...A.hip }, R: { ...A.hip }, fL: up && L1 ? foot(0.1, 0.3, 0.42, 0.05, -0.5) : foot(0.1), fR: up && R1 ? foot(0.1, 0.3, 0.42, 0.05, -0.5) : foot(0.1) }; },
};
const STYLE = { aaron: 'step', flare: 'pump', eric: 'twist', leon: 'cool', greg: 'tiny', santa: 'jolly', juniper: 'jump', blip: 'jump', quozz: 'march', bleak: 'drama', kid: 'sway' };
const FACE_ = { aaron: ['grin', 'excited'], flare: ['smirk', 'grin'], eric: ['excited', 'bliss'], leon: ['neutral', 'happy'], greg: ['neutral', 'neutral'], santa: ['excited', 'bliss'], juniper: ['grin', 'excited'], blip: ['excited', 'happy'], quozz: ['annoyed', 'happy'], bleak: ['sly', 'smirk'], kid: ['happy', 'excited'] };

export default async function (film, o = {}) {
  const st = await Stage.open(film, 'cred', { mood: 'warm', keyAz: 0.75, front: 0, seed: 3 }); film.scene.background = null; const row = o.set === 'row', fps = 24, T = (row ? NR : NS) / fps, hb = T / 16;
  // a pool of warm light on a dark floor that fades into black
  const R0 = row ? 9 : 2.1, disc = picture(512, 512, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); for (const [q, a] of [[0, 1], [0.25, 0.86], [0.5, 0.5], [0.75, 0.17], [0.96, 0]]) g.addColorStop(q, `rgba(255,214,170,${a})`); c.fillStyle = g; c.fillRect(0, 0, w, h); }, { rough: 0.55, coat: 0.35 });
  const fl = prop((s) => { s.add(new THREE.PlaneGeometry(2 * R0, (row ? 3.6 : 2 * R0)), disc, [0, 0, 0], [-PI / 2, 0, 0]); }, { layer: L.FG, cast: false }); film.scene.add(fl);
  // soft boxes: only there to be mirrored in suits and eyes
  const box = [[-3.4, 2.2, 2.2, 1.6, 2.6, 0xffd2a0, 5], [3.4, 2.0, 1.4, 1.4, 2.6, 0x9ac0ff, 4], [0, 4.2, 0.6, 3.2, 1.6, 0xfff0e0, 3]].map(([x, y, z, w, h, c, i]) => { const m = prop((s) => s.add(new THREE.PlaneGeometry(w, h), plain(c, { glow: i }), [0, 0, 0]), { layer: L.SET, cast: false }); m.position.set(x, y, z); m.lookAt(0, 1.2, 0); film.scene.add(m); return m; }); film.scene.updateMatrixWorld(true); film.useEnv(film.capture(V3(0, 1.2, 0))); for (const m of box) film.scene.remove(m);
  st.look = { grade: { lift: [0, 0, 0] }, exposure: 1.06, bloom: 0.08 }; st.on((t, S) => { (S.pl ??= []).push({ p: V3(row ? -2.4 : 0.5, 3.1, 1.6), c: 0xffdcb4, i: row ? 3.4 : 2.2, r: row ? 7 : 5 }); if (row) S.pl.push({ p: V3(2.4, 3.1, 1.6), c: 0xffdcb4, i: 3.4, r: 7 }); });
  // big heads need more room for raised arms
  const WIDE = { blip: 0.13, kid: 0.1, quozz: 0.08, juniper: 0.05, santa: 0.04 }, dance = (a, id, nm, t0, n, shift = 0) => { const f = DANCE[nm], ex = WIDE[id] ?? 0, arm = (q) => { const v = typeof q === 'string' ? A[q] : q, up = clamp((v.p[1] - 0.12) / 0.25); return up > 0 && ex && q !== 'salute' ? { ...v, p: [v.p[0] + ex * up, v.p[1], v.p[2]] } : v; }; for (let k = -10; k < n * 16 + 8; k++) { const q = (((k + shift) % 16) + 16) % 16, p = f(q); a.pose(t0 + k * hb - 0.055, { ...B.up, ...p, L: arm(p.L), R: arm(p.R) }, { f: id === 'greg' ? 4 : 5.2, z: 0.72 }); } a.busyL = a.busyR = 1; };
  if (!row) {
    // ---- one after the other
    SOLO.forEach((id, i) => {
      const t0 = i * T, a = st.cast(id, 0, 0, 0); a.take(t0 - 0.005, [0, 0, 0, 0]); a.gone(-99, t0 - 0.004); a.gone(t0 + T - 0.004, 1e4); dance(a, id, STYLE[id], t0, 1); a.look(t0 - 2, 'cam', id === 'leon' || id === 'bleak' ? 0.5 : 0.75); const [f0, f1] = FACE_[id]; a.face(t0 - 2, f0, 30); a.face(t0 + 8 * hb, f1, 5).face(t0 + 15 * hb, f0, 5); if (id === 'leon') a.look(t0 + 13.6 * hb, V3(3, 1.6, 2), 0.9).look(t0 + 15.2 * hb, 'cam', 0.5);
      const h = a.H?.height ?? 0, sc = { aaron: 1, flare: 1, eric: 0.93, leon: 1, greg: 1, santa: 1.02, juniper: 0.82, blip: 0.62, quozz: 0.78, bleak: 1.1, kid: 0.7 }[id]; void h; st.cam(t0, [0.32 * sc, 1.12 * sc, 4.3 * sc], [0, 0.93 * sc, 0], 30, { deep: true, ap: 11, focus: id, show: [id], nearOK: false });
    });
    const mug = Tm.mug ? Tm.mug(0xd02a30) : null; if (mug) { film.scene.add(mug); st.held(mug, 'greg', 'L', { t0: SOLO.indexOf('greg') * T - 0.004, t1: (SOLO.indexOf('greg') + 1) * T - 0.004, keep: false }); }
    st.dur = SOLO.length * T;
  } else {
    // ---- everybody; bit by bit the villain gives in
    const X = { quozz: -4.1, kid: -3.28, flare: -2.5, juniper: -1.68, aaron: -0.86, santa: 0, eric: 0.86, blip: 1.6, leon: 2.36, greg: 3.2, bleak: 4.15 }, SETS = ['sway', 'step', 'kick', 'twist', 'jump', 'pump']; const all = Object.keys(X).map((id) => st.cast(id, X[id], id === 'santa' ? 0.12 : 0, 0)); 
    SETS.forEach((nm, s) => { const t0 = s * T; for (const a of all) { const id = Object.keys(X)[all.indexOf(a)]; a.take(t0 - 0.005, [X[id], 0, id === 'santa' ? 0.12 : 0, clamp(-X[id] * 0.035, -0.14, 0.14)]); const own = id === 'greg' ? 'tiny' : id === 'leon' && s < 2 ? 'cool' : id === 'bleak' ? (s < 2 ? 'cool' : s < 4 ? 'tiny' : s === 4 ? 'drama' : nm) : id === 'santa' && (nm === 'kick' || nm === 'twist') ? 'jolly' : nm; dance(a, id, own, t0, 1, 0); a.face(t0 - 2, FACE_[id][1], 30); if (id === 'bleak') a.face(t0 - 2, ['annoyed', 'annoyed', 'neutral', 'sly', 'smirk', 'excited'][s], 30); a.look(t0 - 2, 'cam', 0.6); } st.cam(t0, [0, 1.45, 9.6], [0, 1.17, 0], 16.8, { deep: true, ap: 11, focus: 9.6, show: Object.keys(X), nearOK: false }); });
    st.dur = SETS.length * T;
  }
  st.end?.(st.dur); return st;
}
void lerp; void S_; void C_; void plain;
