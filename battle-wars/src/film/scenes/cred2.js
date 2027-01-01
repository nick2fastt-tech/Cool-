// Movie 2, the names at the end: everybody dances on black, eight beats that repeat without a seam.
// ?set=solo  one person after the other, 131 pictures each   ?set=row  the whole gang in two lines, six dances of 140 pictures
import * as THREE from 'three';
import { Stage, V3, clamp, lerp } from '../stage.js';
import { A, B } from '../actor.js';
import { prop } from '../setb.js';
import { plain, picture } from '../mats.js';
import { L } from '../engine.js';
import * as Tm from '../things.js';
import { DANCE, NS } from './cred.js';
const NR = 140; // eight beats at 82 beats a minute
const PI = Math.PI, S_ = Math.sin, C_ = Math.cos;
export const SOLO = ['aaron', 'flare', 'eric', 'leon', 'greg', 'santa', 'juniper', 'prisma', 'cog', 'bleak', 'fred', 'nina', 'umbra', 'kid'];
const STYLE = { aaron: 'step', flare: 'pump', eric: 'twist', leon: 'cool', greg: 'tiny', santa: 'jolly', juniper: 'jump', prisma: 'sway', cog: 'step', bleak: 'drama', fred: 'kick', nina: 'pump', umbra: 'march', kid: 'jump' };
const FACE_ = { aaron: ['grin', 'excited'], flare: ['smirk', 'grin'], eric: ['excited', 'bliss'], leon: ['neutral', 'happy'], greg: ['neutral', 'neutral'], santa: ['excited', 'bliss'], juniper: ['grin', 'excited'], prisma: ['happy', 'excited'], cog: ['excited', 'happy'], bleak: ['warm', 'smirk'], fred: ['grin', 'excited'], nina: ['happy', 'grin'], umbra: ['sly', 'smirk'], kid: ['happy', 'excited'] };
export default async function (film, o = {}) {
  const st = await Stage.open(film, 'cred2', { mood: 'warm', keyAz: 0.75, front: 0, seed: 3 }); film.scene.background = null; const row = o.set === 'row', fps = 24, T = (row ? NR : NS) / fps, hb = T / 16;
  // a pool of warm light on a dark floor that fades into black
  const R0 = row ? 9 : 2.1, disc = picture(512, 512, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); for (const [q, a] of [[0, 1], [0.25, 0.86], [0.5, 0.5], [0.75, 0.17], [0.96, 0]]) g.addColorStop(q, `rgba(255,214,170,${a})`); c.fillStyle = g; c.fillRect(0, 0, w, h); }, { rough: 0.55, coat: 0.35 });
  const fl = prop((s) => { s.add(new THREE.PlaneGeometry(2 * R0, (row ? 3.6 : 2 * R0)), disc, [0, 0, 0], [-PI / 2, 0, 0]); }, { layer: L.FG, cast: false }); film.scene.add(fl);
  // soft boxes: only there to be mirrored in suits and eyes
  const box = [[-3.4, 2.2, 2.2, 1.6, 2.6, 0xffd2a0, 5], [3.4, 2.0, 1.4, 1.4, 2.6, 0x9ac0ff, 4], [0, 4.2, 0.6, 3.2, 1.6, 0xfff0e0, 3]].map(([x, y, z, w, h, c, i]) => { const m = prop((s) => s.add(new THREE.PlaneGeometry(w, h), plain(c, { glow: i }), [0, 0, 0]), { layer: L.SET, cast: false }); m.position.set(x, y, z); m.lookAt(0, 1.2, 0); film.scene.add(m); return m; }); film.scene.updateMatrixWorld(true); film.useEnv(film.capture(V3(0, 1.2, 0))); for (const m of box) film.scene.remove(m);
  st.look = { grade: { lift: [0, 0, 0] }, exposure: 1.06, bloom: 0.08 }; st.on((t, S) => { (S.pl ??= []).push({ p: V3(row ? -2.4 : 0.5, 3.1, 1.6), c: 0xffdcb4, i: row ? 3.4 : 2.2, r: row ? 7 : 5 }); if (row) S.pl.push({ p: V3(2.4, 3.1, 1.6), c: 0xffdcb4, i: 3.4, r: 7 }); });
  // big heads need more room for raised arms
  const WIDE = { kid: 0.1, cog: 0.1, juniper: 0.05, santa: 0.04, fred: 0.05 }, OP = (id) => (['aaron', 'flare', 'eric', 'leon', 'greg', 'juniper'].includes(id) ? { suit: 2 } : {}), ctl = (a, id) => { const c = a.cfg?.ctl; if (!c) return; if (id === 'prisma') c.light = () => 1; if (id === 'cog') c.spark = () => 1; if (id === 'umbra' && c.charge) c.charge = () => 0.6; }, dance = (a, id, nm, t0, n, shift = 0) => { const f = DANCE[nm], ex = WIDE[id] ?? 0, arm = (q) => { const v = typeof q === 'string' ? A[q] : q, up = clamp((v.p[1] - 0.12) / 0.25); return up > 0 && ex && q !== 'salute' ? { ...v, p: [v.p[0] + ex * up, v.p[1], v.p[2]] } : v; }; for (let k = -10; k < n * 16 + 8; k++) { const q = (((k + shift) % 16) + 16) % 16, p = f(q); a.pose(t0 + k * hb - 0.055, { ...B.up, ...p, L: arm(p.L), R: arm(p.R) }, { f: id === 'greg' ? 4 : 5.2, z: 0.72 }); } a.busyL = a.busyR = 1; };
  if (!row) {
    // ---- one after the other
    SOLO.forEach((id, i) => {
      const t0 = i * T, a = st.cast(id, 0, 0, 0, OP(id)); ctl(a, id); a.take(t0 - 0.005, [0, 0, 0, 0]); a.gone(-99, t0 - 0.004); a.gone(t0 + T - 0.004, 1e4); dance(a, id, STYLE[id], t0, 1); a.look(t0 - 2, 'cam', id === 'leon' || id === 'bleak' || id === 'umbra' ? 0.5 : 0.75); const [f0, f1] = FACE_[id]; a.face(t0 - 2, f0, 30); a.face(t0 + 8 * hb, f1, 5).face(t0 + 15 * hb, f0, 5); if (id === 'leon') a.look(t0 + 13.6 * hb, V3(3, 1.6, 2), 0.9).look(t0 + 15.2 * hb, 'cam', 0.5);
      const h = a.H?.height ?? 0, sc = { aaron: 1, flare: 1, eric: 0.93, leon: 1, greg: 1, santa: 1.02, juniper: 0.82, prisma: 1, cog: 0.76, bleak: 1.1, fred: 1.1, nina: 0.96, umbra: 1.08, kid: 0.7 }[id]; void h; st.cam(t0, [0.32 * sc, 1.12 * sc, 4.3 * sc], [0, 0.93 * sc, 0], 30, { deep: true, ap: 11, focus: id, show: [id], nearOK: false });
    });
    const mug = Tm.mug ? Tm.mug(0xd02a30) : null; if (mug) { film.scene.add(mug); st.held(mug, 'greg', 'L', { t0: SOLO.indexOf('greg') * T - 0.004, t1: (SOLO.indexOf('greg') + 1) * T - 0.004, keep: false }); }
    st.dur = SOLO.length * T;
  } else {
    // ---- everybody; bit by bit the villain gives in
    const X = { cog: -4.25, nina: -3.62, kid: -2.95, flare: -2.3, juniper: -1.58, aaron: -0.82, santa: 0, eric: 0.8, prisma: 1.5, leon: 2.2, greg: 2.85, bleak: 3.5, fred: 4.14 }, ZZ = (id) => (['nina', 'flare', 'prisma', 'greg', 'santa'].includes(id) ? -0.5 : 0.12), SETS = ['sway', 'step', 'kick', 'twist', 'jump', 'pump']; const all = Object.keys(X).map((id) => { const a = st.cast(id, X[id], ZZ(id), 0, OP(id)); ctl(a, id); return a; }); 
    SETS.forEach((nm, s) => { const t0 = s * T; for (const a of all) { const id = Object.keys(X)[all.indexOf(a)]; a.take(t0 - 0.005, [X[id], 0, ZZ(id), clamp(-X[id] * 0.035, -0.14, 0.14)]); const own = id === 'greg' ? 'tiny' : id === 'leon' && s < 2 ? 'cool' : id === 'bleak' ? (s < 2 ? 'cool' : s < 4 ? 'tiny' : s === 4 ? 'drama' : nm) : id === 'santa' && (nm === 'kick' || nm === 'twist') ? 'jolly' : nm; dance(a, id, own, t0, 1, 0); a.face(t0 - 2, FACE_[id][1], 30); if (id === 'bleak') a.face(t0 - 2, ['annoyed', 'annoyed', 'neutral', 'sly', 'smirk', 'excited'][s], 30); a.look(t0 - 2, 'cam', 0.6); } st.cam(t0, [0, 1.45, 9.6], [0, 1.17, 0], 16.8, { deep: true, ap: 11, focus: 9.6, show: Object.keys(X), nearOK: false }); });
    st.dur = SETS.length * T;
  }
  st.end?.(st.dur); return st;
}
