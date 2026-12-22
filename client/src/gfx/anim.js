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

const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, ease = (dt, k) => 1 - Math.exp(-dt * k);
export class Animator {
  constructor(set, seed = 0) {
    this.s = set; this.out = set.pose(); this.a = set.pose(); this.b = set.pose(); this.act = set.pose(); this.off = set.pose(); this.last = set.pose(); this.ph = seed * .37 % 1; this.idle = seed * 1.7; this.seed = seed; this.w = 0; this.cur = 0; this.t = 0; this.speed = 0; this.guard = 0; this.hold = 0; this.spin = 0; this.lean = 0; this.inert = 0; this.offT = 9; this.offD = .2;
    this.af = 0; this.as = 0; this.vf = 0; this.vs = 0; this.dip = 0; this.dv = 0; this.air = 0; this.fall = 0; this.breath = seed; this.tired = 0; this.sw = 0; this.bk = 0; this.wait = 0; this.grip = .5; this.settle = 0;
  }
  /** Remember how far the body is from the pose it is about to jump to, and let that difference die away smoothly. */
  bridge(d = .2) { this.last.set(this.out); this.inert = 1; this.offD = d; }
  carry(dt) {
    const n = this.s.n, o = this.out, f = this.off, l = this.last;
    if (this.inert === 1) { for (let i = 0; i < n; i++) { const k = i * 4, ax = l[k], ay = l[k + 1], az = l[k + 2], aw = l[k + 3], bx = -o[k], by = -o[k + 1], bz = -o[k + 2], bw = o[k + 3]; let x = aw * bx + ax * bw + ay * bz - az * by, y = aw * by - ax * bz + ay * bw + az * bx, z = aw * bz + ax * by - ay * bx + az * bw, w = aw * bw - ax * bx - ay * by - az * bz; if (w < 0) { x = -x; y = -y; z = -z; w = -w; } f[k] = x; f[k + 1] = y; f[k + 2] = z; f[k + 3] = w; } for (let i = n * 4; i < n * 4 + 3; i++) f[i] = l[i] - o[i]; this.inert = 2; this.offT = 0; }
    if (this.inert !== 2) return; this.offT += dt; const u = this.offT / this.offD; if (u >= 1) { this.inert = 0; return; } const e = 1 - u * u * u * (u * (u * 6 - 15) + 10);
    for (let i = 0; i < n; i++) { const k = i * 4; let x = f[k] * e, y = f[k + 1] * e, z = f[k + 2] * e, w = 1 - e + f[k + 3] * e; const g = 1 / Math.hypot(x, y, z, w); x *= g; y *= g; z *= g; w *= g; const bx = o[k], by = o[k + 1], bz = o[k + 2], bw = o[k + 3]; o[k] = w * bx + x * bw + y * bz - z * by; o[k + 1] = w * by - x * bz + y * bw + z * bx; o[k + 2] = w * bz + x * by - y * bx + z * bw; o[k + 3] = w * bw - x * bx - y * by - z * bz; } for (let i = n * 4; i < n * 4 + 3; i++) o[i] += f[i] * e;
  }
  /** bend both legs so the hips sink by about d metres while the feet stay put */
  crouch(p, d) { if (Math.abs(d) < .002) return; const S = this.s, k = Math.sqrt(Math.max(0, d) / .86) * 1.02; p[S.n * 4 + 1] -= d; for (const q of 'LR') { S.bend(p, 'uleg' + q, -k, 0, 0); S.bend(p, 'lleg' + q, k * 2, 0, 0); S.bend(p, 'foot' + q, -k, 0, 0); } S.bend(p, 'spine', k * .30, 0, 0); S.bend(p, 'chest', -k * .12, 0, 0); }
  /** st: {f, side, y, vy, act, at, ball, sport, guard, gz, hand, stam, turn}. Returns the pose; hips rotation extras are folded in. */
  update(dt, st) {
    const S = this.s, C = S.clips, o = this.out; const sp = Math.hypot(st.f, st.side); this.speed += (sp - this.speed) * Math.min(1, dt * 14); const v = this.speed; this.idle += dt; this.spin = 0; const at = st.at, a = st.act, ground = (st.y ?? 0) < .03;
    // --- how hard the body is speeding up or braking, smoothed; it leans into that
    if (dt > 0) { const k = ease(dt, 9), n = 1 / Math.max(dt, .008); this.af += (clamp((st.f - this.vf) * n, -16, 16) - this.af) * k; this.as += (clamp((st.side - this.vs) * n, -16, 16) - this.as) * k; this.vf = st.f; this.vs = st.side; }
    // a change of action starts from wherever the body is now
    const q0 = this.cur, chain = q0 === ACT.AIM && a === ACT.SHOT; if (a && a !== q0 && !chain) { if (this.w > .04) this.bridge(a === ACT.STUMBLE ? .12 : .16); this.w = this.w > .04 ? Math.max(this.w, .85) : this.w; }
    // --- standing: two different idles, traded slowly, plus a breath that gets deeper with fatigue
    S.sample('idle', this.idle, o); const rest = v < .3 && !a && !st.ball && !st.guard; this.wait += ((rest && Math.sin(this.idle * .23 + this.seed * 3) > .1 ? 1 : 0) - this.wait) * ease(dt, 1.6); if (this.wait > .01) { S.sample('wait', this.idle * .8, this.b); S.mix(o, this.b, smooth(this.wait) * .85, false); }
    // --- locomotion: walk, jog and run share one phase so feet never cross-fade out of step
    const hoop = st.ball && st.sport === 0; let stride = 0;
    if (v > .05) {
      const V = [C.walk.speed, C.jog.speed, C.run.speed], N = ['walk', 'jog', 'run']; const i = v < V[1] ? 0 : 1, k = smooth((v - V[i]) / (V[i + 1] - V[i])), A = C[N[i]], B = C[N[i + 1]], fwd = Math.abs(st.f) / Math.max(sp, .01); this.sw += (smooth((1 - fwd) * 1.5) - this.sw) * ease(dt, 10); this.bk += ((st.f < -.25 * v ? 1 : 0) - this.bk) * ease(dt, 10); const sw = this.sw, bk = smooth(this.bk), K = C.back, Z = C.dribrun, far = smooth((v - B.speed) / (Z.speed - C.run.speed)) * i;
      let cs = A.speed + (B.speed - A.speed) * k, dur = A.dur + (B.dur - A.dur) * k; cs += (Z.speed - cs) * far; dur += (Z.dur - dur) * far; cs += (K.speed - cs) * bk; dur += (K.dur - dur) * bk; const rate = clamp(v / cs, .45, 1.6) / dur; this.ph = (this.ph + dt * rate) % 1; const p = this.a, b = this.b;
      S.sample(N[i], this.ph * A.dur, p); if (k > .01) { S.sample(N[i + 1], this.ph * B.dur, b); S.mix(p, b, k); } if (far > .01) { S.sample('dribrun', this.ph * Z.dur, b); S.mix(p, b, far, true); } if (bk > .01) { S.sample('back', this.ph * K.dur, b); S.mix(p, b, bk); }
      if (sw > .02) { const sd = C.side.vel[0] > 0 ? 1 : -1; S.sample('side', this.ph * C.side.dur, b, Math.sign(st.side) !== sd); S.mix(p, b, sw * .85); }
      stride = smooth(v / .9); S.mix(o, p, stride); const sprint = smooth((v - 4.6) / 2.4) * (1 - bk); if (sprint > .01) { S.bend(o, 'hips', .05 * sprint, 0, 0); S.bend(o, 'neck', -.10 * sprint, 0, 0); for (const q of 'LR') { S.bend(o, 'uarm' + q, -.16 * sprint * Math.sin((this.ph + (q === 'L' ? .5 : 0)) * 6.283), 0, 0); S.bend(o, 'larm' + q, -.28 * sprint, 0, 0); } }
    }
    // --- weight: into a start, back against a stop, inside a turn
    this.lean += (clamp(st.turn ?? 0, -4, 4) * -.055 * clamp(v / 5, 0, 1) - clamp(this.as, -12, 12) * .011 - this.lean) * ease(dt, 8); const tilt = clamp(this.af * .0135, -.20, .16) * (ground ? 1 : 0); if (Math.abs(this.lean) + Math.abs(tilt) > .003) { S.bend(o, 'hips', tilt, 0, this.lean); S.bend(o, 'chest', -tilt * .35, 0, -this.lean * .45); }
    // --- stance layers
    this.guard += ((st.guard ? 1 : 0) - this.guard) * ease(dt, 9); if (this.guard > .01) { S.sample('guard', this.idle * (.25 + v * .35), this.b); const g = smooth(this.guard); S.mix(o, this.b, g * (v < 1 ? .9 : .5), true); S.mix(o, this.b, g * .85, false); }
    this.hold += ((hoop ? 1 : 0) - this.hold) * ease(dt, 11);
    if (this.hold > .01) {
      const h = smooth(this.hold), fast = smooth((v - 2) / 2.4), left = st.hand === 1; S.sample('dribble', st.dph * C.dribble.dur, this.b, left); if (fast > .01) { S.sample('dribrun', this.ph * C.dribrun.dur, this.act, left); S.mix(this.b, this.act, fast); }
      if (stride > .05) { if (this.sw > .05) { S.sample('dribside', this.ph * C.dribside.dur, this.act, Math.sign(st.side) !== Math.sign(C.dribside.vel[0])); S.mix(this.b, this.act, this.sw * .7, false); } if (this.bk > .05) { S.sample('dribback', this.ph * C.dribback.dur, this.act, left); S.mix(this.b, this.act, this.bk * .7, false); } }
      S.mix(o, this.b, h * (1 - smooth(v / 2)) * .9, true); S.mix(o, this.b, h * .78, false); this.crouch(o, .05 * h + .012 * h * Math.sin(st.dph * 6.283)); const g = left ? 1 : -1; S.bend(o, 'chest', 0, .16 * h * g * (1 - fast * .5), 0); // shoulder toward the ball side, body shields it
    }
    // --- one-shot actions
    if (a) { this.cur = a; this.t = at; } else this.t += dt; let want = 0, inT = .09; const p = this.act, T = this.t, q = a || (this.w > .01 ? this.cur : 0);
    if (q) switch (q) {
      case ACT.AIM: S.sample('jumpshot', Math.min(C.jumpshot.release - SHOT.ideal + T, C.jumpshot.release + .03), p); want = 1; inT = .12; break;
      case ACT.SHOT: S.sample('jumpshot', C.jumpshot.release + T, p); want = 1 - smooth((T - .55) / .3); inT = .04; break;
      case ACT.LAYUP: S.sample('layup', C.layup.release - .5 + T, p); want = 1 - smooth((T - .78) / .2); break;
      case ACT.DUNK: { S.sample('layup', C.layup.release - .62 + Math.min(T, .8), p); const u = smooth((T - .18) / .2) * (1 - smooth((T - .78) / .22)), sl = smooth((T - .52) / .10); S.bend(p, 'ulegL', -.55 * u, 0, 0); S.bend(p, 'llegL', .95 * u, 0, 0); S.bend(p, 'llegR', .55 * u, 0, 0); S.bend(p, 'spine', (-.22 + .50 * sl) * u, 0, 0); S.bend(p, 'chest', (-.14 + .34 * sl) * u, 0, 0); want = 1 - smooth((T - .98) / .17); break; }
      case ACT.BLOCK: { S.sample('jumpshot', C.jumpshot.takeoff - .06 + T, p); const u = smooth(T / .14) * (1 - smooth((T - .5) / .25)); S.bend(p, 'llegL', .75 * u, 0, 0); S.bend(p, 'llegR', .45 * u, 0, 0); S.bend(p, 'uarmL', .9 * u, 0, .5 * u); S.bend(p, 'chest', 0, .25 * u, -.12 * u); want = 1 - smooth((T - .66) / .19); inT = .06; break; }
      case ACT.STEAL: { S.sample('guard', .1, p); const u = Math.sin(clamp(T / .40, 0, 1) * Math.PI); S.bend(p, 'hips', .16 * u, .30 * u, 0); S.bend(p, 'spine', .22 * u, .20 * u, 0); S.bend(p, 'ulegR', -.62 * u, 0, 0); S.bend(p, 'llegR', .42 * u, 0, 0); S.bend(p, 'ulegL', .30 * u, 0, 0); p[S.n * 4 + 1] -= .07 * u; want = .95 * (1 - smooth((T - .28) / .14)); inT = .05; break; }
      case ACT.CROSS: { S.sample('feint', .18 + T * 1.1, p, !!st.hand); const u = Math.sin(clamp(T / .40, 0, 1) * Math.PI), g = st.hand ? -1 : 1; this.crouch(p, .06 * u); S.bend(p, 'hips', 0, .20 * u * g, .14 * u * g); S.bend(p, 'chest', .10 * u, -.32 * u * g, 0); want = .78 * (1 - smooth((T - .28) / .14)); inT = .07; break; }
      case ACT.CHARGE: S.sample('shot', C.shot.contact - .30 + Math.min(T, .6) * .22, p); want = .55 * smooth(T / .25); break;
      case ACT.KICK: S.sample('shot', C.shot.contact - .14 + T, p); want = 1 - smooth((T - .38) / .2); inT = .06; break;
      case ACT.SPASS: S.sample('kick', C.kick.contact - .10 + T, p); want = .85 * (1 - smooth((T - .22) / .18)); inT = .05; break;
      case ACT.PASS: { p.set(o); const u = smooth(T / .10), k = smooth((T - .08) / .10) * (1 - smooth((T - .22) / .12)); S.bend(p, 'spine', -.08 * u + .24 * k, 0, 0); S.bend(p, 'chest', -.06 * u + .16 * k, 0, 0); S.bend(p, 'ulegL', -.35 * k, 0, 0); S.bend(p, 'llegL', .25 * k, 0, 0); want = 1; inT = .05; break; }
      case ACT.TACKLE: this.slide(p, T); want = 1 - smooth((T - .62) / .23); inT = .08; break;
      case ACT.SKILL: if (st.sport === 0 || hoop) { S.sample('spinmove', T * 1.78, p, !st.hand); want = 1 - smooth((T - .46) / .14); inT = .08; } else { this.spin = smooth(T / .55) * Math.PI * 2 * (st.hand ? 1 : -1); p.set(o); const u = Math.sin(clamp(T / .55, 0, 1) * Math.PI), g = st.hand ? 1 : -1; this.crouch(p, .07 * u); S.bend(p, 'hips', 0, 0, .12 * u * g); for (const k of 'LR') S.bend(p, 'uarm' + k, 0, 0, (k === 'L' ? 1 : -1) * .55 * u); want = 1; } break;
      case ACT.STUMBLE: { S.sample('guard', .2, p); const u = Math.sin(Math.min(1, T / .7) * Math.PI), r = Math.sin(T * 17) * (1 - smooth(T / .7)); S.bend(p, 'hips', .50 * u, 0, .22 * u + .10 * r); S.bend(p, 'uarmL', -.5 * u, 0, .9 * u + .3 * r); S.bend(p, 'uarmR', -.4 * u, 0, -.9 * u + .3 * r); S.bend(p, 'ulegR', -.55 * u, 0, 0); S.bend(p, 'llegR', .5 * u, 0, 0); want = .9; break; }
      case ACT.SAVE: this.dive(p, T, st.gz); want = 1 - smooth((T - .75) / .25); inT = .07; break;
      default: if (q >= ACT.EMOTE) { S.sample(EMOTES[q - ACT.EMOTE], T, p); want = 1; inT = .24; }
    }
    if (!a) want = 0; const rate = a && want >= this.w ? dt / inT : dt / .22; this.w += clamp(want - this.w, -rate, rate); if (this.w > .005 && q) S.mix(o, p, smooth(this.w)); if (this.w <= .005 && !a) this.cur = 0;
    // --- landing: knees soak up the fall, then the legs push back up. A hard stop does the same, more gently.
    if (!ground) { this.air += dt; this.fall = Math.min(this.fall, st.vy ?? -2); } else { if (this.air > .12) this.dv += clamp(-this.fall, 1.2, 5) * .34; this.air = 0; this.fall = 0; } if (ground && this.af < -9 && v > 1.5) this.dv += dt * 2.6;
    for (let left = Math.min(dt, .1); left > 1e-5; left -= .01) { const h = Math.min(left, .01); this.dv += (-150 * this.dip - 17 * this.dv) * h; this.dip = clamp(this.dip + this.dv * h, -.01, .24); } this.crouch(o, Math.max(0, this.dip) * (a === ACT.TACKLE || a === ACT.SAVE ? 0 : 1));
    // --- breathing
    this.tired += ((1 - (st.stam ?? 1)) - this.tired) * ease(dt, .8); this.breath += dt * (1.5 + this.tired * 3.4); const br = Math.sin(this.breath * 1.6) * (.012 + .030 * this.tired); S.bend(o, 'spine2', -br, 0, 0); S.bend(o, 'chest', -br * .8, 0, 0); S.bend(o, 'neck', br * 1.2, 0, 0); S.bend(o, 'clavL', 0, 0, br * 1.6); S.bend(o, 'clavR', 0, 0, -br * 1.6);
    // --- hands: loose at rest, half closed at a run, open and spread on the ball
    const g = hoop || [ACT.AIM, ACT.SHOT, ACT.LAYUP, ACT.DUNK, ACT.PASS, ACT.BLOCK, ACT.STEAL, ACT.SAVE].includes(q) ? .14 : this.guard > .5 ? .26 : q === ACT.EMOTE ? .10 : .44 + .55 * smooth((v - 2.5) / 3); this.grip += (g - this.grip) * ease(dt, 10);
    this.carry(dt); return o;
  }
  rest(p) { for (let i = 0; i < this.s.n; i++) { p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = 0; p[i * 4 + 3] = 1; } p[this.s.n * 4] = p[this.s.n * 4 + 1] = p[this.s.n * 4 + 2] = 0; }
  slide(p, t) { const S = this.s, k = smooth(t / .16), n = S.n * 4; this.rest(p); p[n + 1] = .86 - .60 * k; p[n + 2] = -.15 * k; S.bend(p, 'hips', -1.05 * k, .25 * k, .22 * k); S.bend(p, 'spine', .28 * k, 0, 0); S.bend(p, 'chest', .25 * k, 0, 0); S.bend(p, 'neck', .35 * k, 0, 0); S.bend(p, 'ulegR', -.42 * k, 0, .05); S.bend(p, 'llegR', .12 * k, 0, 0); S.bend(p, 'footR', -.25 * k, 0, 0); S.bend(p, 'ulegL', -.75 * k, 0, .35 * k); S.bend(p, 'llegL', 1.9 * k, 0, 0); S.bend(p, 'uarmL', .9 * k, 0, .35 * k); S.bend(p, 'uarmR', .35 * k, 0, -.55 * k); S.bend(p, 'larmR', -.4 * k, 0, 0); }
  dive(p, t, dir) { const S = this.s, s = Math.sign(dir) || 1, k = smooth(t / .22), n = S.n * 4, arc = Math.sin(clamp(t / .6, 0, 1) * Math.PI); this.rest(p); p[n + 1] = .86 - .15 * k + .30 * arc - .50 * smooth((t - .42) / .2); S.bend(p, 'hips', .1 * k, 0, s * 1.25 * k); S.bend(p, 'spine', 0, 0, s * -.15 * k); for (const q of 'LR') { S.bend(p, `uarm${q}`, -.5 * k, 0, (q === 'L' ? 1 : -1) * 1.9 * k); S.bend(p, `larm${q}`, 0, 0, 0); } S.bend(p, s > 0 ? 'ulegR' : 'ulegL', -.7 * k, 0, 0); S.bend(p, s > 0 ? 'llegR' : 'llegL', 1.0 * k, 0, 0); S.bend(p, s > 0 ? 'ulegL' : 'ulegR', .15 * k, 0, 0); S.bend(p, s > 0 ? 'llegL' : 'llegR', .35 * k, 0, 0); }
}
