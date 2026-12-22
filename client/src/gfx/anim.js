// Motion-capture playback: clip sampling, pose blending and the state machine that picks what a body is doing.
import { ACT, SHOT, EMOTES, clamp } from '../../../shared/constants.js';

export class AnimSet {
  constructor(man, buf) {
    this.fps = man.fps; this.bones = man.bones; this.n = man.bones.length; this.clips = {}; const N = this.n;
    for (const [k, c] of Object.entries(man.clips)) this.clips[k] = { ...c, name: k, dur: c.n / man.fps, q: new Int16Array(buf, c.off, c.n * N * 4), r: new Int16Array(buf, c.off + c.n * N * 8, c.n * 3) };
    this.id = Object.fromEntries(man.bones.map((b, i) => [b, i])); this.swap = man.bones.map(b => { const o = b.endsWith('L') ? b.slice(0, -1) + 'R' : b.endsWith('R') ? b.slice(0, -1) + 'L' : b; return this.id[o] ?? this.id[b]; });
    this.legs = man.bones.map(b => /^(uleg|lleg|foot|toe)/.test(b) || b === 'hips');
  }
  pose() { const p = new Float32Array(this.n * 4 + 3); for (let i = 0; i < this.n; i++) p[i * 4 + 3] = 1; return p; }
  /** time in seconds; loops wrap, one-shots clamp. mirror swaps left and right. */
  sample(name, t, out, mirror = false) {
    const c = this.clips[name], N = this.n; let f = t * this.fps, a, b; if (c.loop) { f = (f % c.n + c.n) % c.n; a = f | 0; b = (a + 1) % c.n; } else { f = clamp(f, 0, c.n - 1); a = f | 0; b = Math.min(a + 1, c.n - 1); } const k = f - a, q = c.q, S = 1 / 32767;
    for (let i = 0; i < N; i++) { const j = (mirror ? this.swap[i] : i) * 4, u = a * N * 4 + j, v = b * N * 4 + j; let d = q[u] * q[v] + q[u + 1] * q[v + 1] + q[u + 2] * q[v + 2] + q[u + 3] * q[v + 3]; const s = d < 0 ? -k : k; let x = (q[u] * (1 - k) + q[v] * s) * S, y = (q[u + 1] * (1 - k) + q[v + 1] * s) * S, z = (q[u + 2] * (1 - k) + q[v + 2] * s) * S, w = (q[u + 3] * (1 - k) + q[v + 3] * s) * S; if (mirror) { y = -y; z = -z; } const o = i * 4; out[o] = x; out[o + 1] = y; out[o + 2] = z; out[o + 3] = w; }
    const r = c.r, o = N * 4, m = mirror ? -1e-4 : 1e-4; out[o] = (r[a * 3] * (1 - k) + r[b * 3] * k) * m; out[o + 1] = (r[a * 3 + 1] * (1 - k) + r[b * 3 + 1] * k) * 1e-4; out[o + 2] = (r[a * 3 + 2] * (1 - k) + r[b * 3 + 2] * k) * 1e-4; return out;
  }
  /** out = lerp(out, p, w); mask: undefined = whole body, true = legs only, false = upper body only */
  mix(out, p, w, mask) {
    if (w <= 0) return; const N = this.n;
    for (let i = 0; i < N; i++) { if (mask !== undefined && this.legs[i] !== mask) continue; const o = i * 4, d = out[o] * p[o] + out[o + 1] * p[o + 1] + out[o + 2] * p[o + 2] + out[o + 3] * p[o + 3], s = d < 0 ? -w : w, k = 1 - w; let x = out[o] * k + p[o] * s, y = out[o + 1] * k + p[o + 1] * s, z = out[o + 2] * k + p[o + 2] * s, q = out[o + 3] * k + p[o + 3] * s; const l = 1 / Math.hypot(x, y, z, q); out[o] = x * l; out[o + 1] = y * l; out[o + 2] = z * l; out[o + 3] = q * l; }
    if (mask !== false) for (let i = N * 4; i < N * 4 + 3; i++) out[i] += (p[i] - out[i]) * w;
  }
  /** multiply an extra euler rotation (parent space) onto one bone */
  bend(p, bone, x, y, z) { const i = this.id[bone] * 4, cx = Math.cos(x / 2), sx = Math.sin(x / 2), cy = Math.cos(y / 2), sy = Math.sin(y / 2), cz = Math.cos(z / 2), sz = Math.sin(z / 2), ax = sx * cy * cz + cx * sy * sz, ay = cx * sy * cz - sx * cy * sz, az = cx * cy * sz + sx * sy * cz, aw = cx * cy * cz - sx * sy * sz, bx = p[i], by = p[i + 1], bz = p[i + 2], bw = p[i + 3]; p[i] = aw * bx + ax * bw + ay * bz - az * by; p[i + 1] = aw * by - ax * bz + ay * bw + az * bx; p[i + 2] = aw * bz + ax * by - ay * bx + az * bw; p[i + 3] = aw * bw - ax * bx - ay * by - az * bz; }
}

const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export class Animator {
  constructor(set, seed = 0) { this.s = set; this.out = set.pose(); this.a = set.pose(); this.b = set.pose(); this.act = set.pose(); this.ph = seed * .37 % 1; this.idle = seed * 1.7; this.w = 0; this.cur = 0; this.t = 0; this.speed = 0; this.guard = 0; this.hold = 0; this.spin = 0; this.lean = 0; this.full = true; this.lastAt = 0; }
  /** st: {f, side, act, at, ball, sport, guard, gz, hand}. Returns the pose; hips rotation extras are folded in. */
  update(dt, st) {
    const S = this.s, C = S.clips, o = this.out; const sp = Math.hypot(st.f, st.side); this.speed += (sp - this.speed) * Math.min(1, dt * 14); const v = this.speed; this.idle += dt; this.spin = 0;
    // --- locomotion: walk, jog and run share one phase so feet never cross-fade out of step
    S.sample('idle', this.idle, o);
    if (v > .05) {
      const V = [C.walk.speed, C.jog.speed, C.run.speed], N = ['walk', 'jog', 'run']; const i = v < V[1] ? 0 : 1, k = smooth((v - V[i]) / (V[i + 1] - V[i])), A = C[N[i]], B = C[N[i + 1]], cs = A.speed + (B.speed - A.speed) * k, dur = A.dur + (B.dur - A.dur) * k, back = st.f < -.25 * v, fwd = Math.abs(st.f) / Math.max(sp, .01), sw = smooth((1 - fwd) * 1.5);
      const rate = clamp(v / cs, .35, 1.55) / dur; this.ph = (this.ph + dt * rate) % 1; const a = this.a, b = this.b;
      if (back) S.sample('back', this.ph * C.back.dur, a); else { S.sample(N[i], this.ph * A.dur, a); if (k > .01) { S.sample(N[i + 1], this.ph * B.dur, b); S.mix(a, b, k); } }
      if (sw > .02) { const sd = C.side.vel[0] > 0 ? 1 : -1; S.sample('side', this.ph * C.side.dur, b, Math.sign(st.side) !== sd); S.mix(a, b, sw * .85); }
      S.mix(o, a, smooth(v / .9)); if (!back && v > 3) S.bend(o, 'hips', .05 * (v - 3), 0, 0);
    }
    this.lean += (clamp(st.turn ?? 0, -3, 3) * -.05 * clamp(v / 5, 0, 1) - this.lean) * Math.min(1, dt * 8); if (Math.abs(this.lean) > .002) S.bend(o, 'hips', 0, 0, this.lean);
    // --- stance layers
    this.guard += ((st.guard ? 1 : 0) - this.guard) * Math.min(1, dt * 8); if (this.guard > .01) { S.sample('guard', this.idle * (.25 + v * .35), this.b); const g = this.guard; S.mix(o, this.b, g * (v < 1 ? .9 : .5), true); S.mix(o, this.b, g * .85, false); }
    this.hold += ((st.ball && st.sport === 0 ? 1 : 0) - this.hold) * Math.min(1, dt * 10); if (this.hold > .01) { S.sample('dribble', st.dph * C.dribble.dur, this.b); S.mix(o, this.b, this.hold * (1 - smooth(v / 2)) * .9, true); S.mix(o, this.b, this.hold * .75, false); o[S.n * 4 + 1] -= .045 * this.hold; S.bend(o, 'ulegL', -.12 * this.hold, 0, 0); S.bend(o, 'ulegR', -.12 * this.hold, 0, 0); S.bend(o, 'llegL', .24 * this.hold, 0, 0); S.bend(o, 'llegR', .24 * this.hold, 0, 0); S.bend(o, 'footL', -.12 * this.hold, 0, 0); S.bend(o, 'footR', -.12 * this.hold, 0, 0); }
    // --- one-shot actions
    const at = st.at, a = st.act; if (a !== this.cur && !(this.cur === ACT.AIM && a === ACT.SHOT)) { this.fresh = 0; } if (a) { this.cur = a; this.t = at; } else this.t += dt; this.fresh = (this.fresh ?? 0) + dt;
    let want = 0, inT = .09; const p = this.act, T = this.t, q = a || (this.w > .01 ? this.cur : 0);
    if (q) switch (q) {
      case ACT.AIM: S.sample('jumpshot', Math.min(C.jumpshot.release - SHOT.ideal + T, C.jumpshot.release + .03), p); want = 1; break;
      case ACT.SHOT: S.sample('jumpshot', C.jumpshot.release + T, p); want = 1; inT = .04; break;
      case ACT.LAYUP: S.sample('layup', C.layup.release - .5 + T, p); want = 1; break;
      case ACT.DUNK: S.sample('layup', C.layup.release - .62 + Math.min(T, .8), p); want = 1; break;
      case ACT.BLOCK: S.sample('jumpshot', C.jumpshot.takeoff - .06 + T, p); want = 1; inT = .06; break;
      case ACT.STEAL: S.sample('guard', .1, p); S.bend(p, 'spine', .25, 0, 0); want = .8 * (1 - smooth((T - .22) / .2)); inT = .05; break;
      case ACT.CROSS: S.sample('feint', .18 + T * 1.1, p, !!st.hand); want = .65 * (1 - smooth((T - .28) / .14)); break;
      case ACT.CHARGE: S.sample('shot', C.shot.contact - .26 + Math.min(T, .25) * .25, p); want = .35; break;
      case ACT.KICK: S.sample('shot', C.shot.contact - .14 + T, p); want = 1 - smooth((T - .38) / .2); inT = .06; break;
      case ACT.SPASS: S.sample('kick', C.kick.contact - .10 + T, p); want = .85 * (1 - smooth((T - .22) / .18)); inT = .05; break;
      case ACT.TACKLE: this.slide(p, T); want = 1 - smooth((T - .62) / .23); inT = .08; break;
      case ACT.SKILL: this.spin = smooth(T / .55) * Math.PI * 2 * (st.hand ? 1 : -1); break;
      case ACT.STUMBLE: S.sample('guard', .2, p); S.bend(p, 'hips', .55 * Math.sin(Math.min(1, T / .7) * Math.PI), 0, .2); want = .8; break;
      case ACT.SAVE: this.dive(p, T, st.gz); want = 1 - smooth((T - .75) / .25); inT = .07; break;
      default: if (q >= ACT.EMOTE) { S.sample(EMOTES[q - ACT.EMOTE], T, p); want = 1; inT = .2; }
    }
    if (!a) want = 0; const rate = a && want >= this.w ? dt / inT : dt / .20; this.w += clamp(want - this.w, -rate, rate); if (this.w > .005 && q) S.mix(o, p, smooth(this.w)); if (this.w <= .005 && !a) this.cur = 0;
    return o;
  }
  rest(p) { for (let i = 0; i < this.s.n; i++) { p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = 0; p[i * 4 + 3] = 1; } p[this.s.n * 4] = p[this.s.n * 4 + 1] = p[this.s.n * 4 + 2] = 0; }
  slide(p, t) { const S = this.s, k = smooth(t / .16), n = S.n * 4; this.rest(p); p[n + 1] = .86 - .60 * k; p[n + 2] = -.15 * k; S.bend(p, 'hips', -1.05 * k, .25 * k, .22 * k); S.bend(p, 'spine', .28 * k, 0, 0); S.bend(p, 'chest', .25 * k, 0, 0); S.bend(p, 'neck', .35 * k, 0, 0); S.bend(p, 'ulegR', -.42 * k, 0, .05); S.bend(p, 'llegR', .12 * k, 0, 0); S.bend(p, 'footR', -.25 * k, 0, 0); S.bend(p, 'ulegL', -.75 * k, 0, .35 * k); S.bend(p, 'llegL', 1.9 * k, 0, 0); S.bend(p, 'uarmL', .9 * k, 0, .35 * k); S.bend(p, 'uarmR', .35 * k, 0, -.55 * k); S.bend(p, 'larmR', -.4 * k, 0, 0); }
  dive(p, t, dir) { const S = this.s, s = Math.sign(dir) || 1, k = smooth(t / .22), n = S.n * 4, arc = Math.sin(clamp(t / .6, 0, 1) * Math.PI); this.rest(p); p[n + 1] = .86 - .15 * k + .30 * arc - .50 * smooth((t - .42) / .2); S.bend(p, 'hips', .1 * k, 0, s * 1.25 * k); S.bend(p, 'spine', 0, 0, s * -.15 * k); for (const q of 'LR') { S.bend(p, `uarm${q}`, -.5 * k, 0, (q === 'L' ? 1 : -1) * 1.9 * k); S.bend(p, `larm${q}`, 0, 0, 0); } S.bend(p, s > 0 ? 'ulegR' : 'ulegL', -.7 * k, 0, 0); S.bend(p, s > 0 ? 'llegR' : 'llegL', 1.0 * k, 0, 0); S.bend(p, s > 0 ? 'ulegL' : 'ulegR', .15 * k, 0, 0); S.bend(p, s > 0 ? 'llegL' : 'llegR', .35 * k, 0, 0); }
}
