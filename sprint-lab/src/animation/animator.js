// Runs the clock, eases every change, and writes the pose onto the skeleton.
import { Quaternion, Vector3 } from 'three';
import { ARM_REST_ANGLE, JOINTS, REST } from '../character/rig.js';
import { clamp, ease, mix, RAD, smooth, wrap } from './curves.js';
import { blocksPose } from './blocks.js';
import { armAt, gaitAt, hipHeight, legAt, pelvisAt, trunkAt } from './gait.js';

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const rot = (axis, a) => new Quaternion().setFromAxisAngle(axis, a);
const mul = (...q) => q.reduce((acc, r) => acc.multiply(r), new Quaternion());
const between = (a, b, t) => new Quaternion().slerpQuaternions(a, b, t);

const FADE_TIME = 0.4;
export const MODES = { stand: 0, jog: 1, sprint: 2 };

export class Animator {
  constructor(athlete, technique) {
    this.athlete = athlete;
    this.target = { ...technique };
    this.now = { ...technique };
    this.playing = true;
    this.rate = 1;
    this.phase = 0; // position in the current stride, 0..1
    this.strides = 0;
    this.time = 0; // idle clock: breathing, weight shift
    this.level = 0;
    this.levelTarget = 0;
    this.run = null; // { speed, accel, crouch } while a distance is being run
    this.fade = 0;
    this.crouch = 0; // 0 upright, 1 in the starting blocks
    this.rhythm = null; // steps per second while racing
    this.cheer = 0; // 0 running arms, 1 both arms up
    this.cheerTarget = 0;
    this.sway = { left: { p: 0, v: 0, last: 0 }, right: { p: 0, v: 0, last: 0 } };
    this.blink = { next: 2, t: 1 };
    this.solve(0);
  }

  setTechnique(p) { this.target = { ...p }; }
  /** Skip the easing, e.g. on first load. */
  snapTechnique(p) { this.target = { ...p }; this.now = { ...p }; }
  setMode(mode) { this.levelTarget = MODES[mode]; }

  /** World metres per metre of the standard body's stride. */
  get stride() { return this.athlete.legs * this.athlete.scale; }

  /** Start or stop a race, blending out of whatever pose the athlete is in. */
  setRun(run) {
    this.held = this.last;
    this.fade = 1;
    this.run = run;
  }

  restart() {
    this.phase = 0;
    this.strides = 0;
    this.time = 0;
  }

  /** Advance the clock. Returns how far the ground moved, in metres. */
  update(realDt) {
    // Slider changes ease in even while paused, so a frozen pose still responds.
    const k = ease(9, realDt);
    for (const key in this.target) this.now[key] += (this.target[key] - this.now[key]) * k;

    const dt = this.playing ? realDt * this.rate : 0;
    // Changing gait is a movement of its own: roughly a second end to end.
    const speedup = this.level < 0.4 ? 1.5 : 2.1;
    const step = clamp((this.levelTarget - this.level) * 4, -speedup, speedup) * dt;
    this.level += step;
    if (Math.abs(this.levelTarget - this.level) < 0.004) this.level = this.levelTarget;

    // Settle into the blocks gently; leave them as fast as the run says.
    const crouch = this.run?.crouch ?? 0;
    this.crouch = crouch > this.crouch ? Math.min(crouch, this.crouch + dt * 1.5) : Math.max(crouch, this.crouch - dt * 6);

    this.cheer += (this.cheerTarget - this.cheer) * ease(4.5, dt);

    this.time += dt;
    this.#followTaps();
    this.gait = this.#gait();
    const moving = this.run ? (this.run.speed > 0 ? 1 : 0) : smooth(0, 0.05, this.level);
    const advance = (dt / this.gait.period) * moving;
    this.phase += advance;
    this.strides += advance;
    this.phase = wrap(this.phase);
    const travelled = this.gait.speed * this.stride * dt;
    this.solve(dt);
    return travelled;
  }

  #gait() {
    return this.run ? gaitAt(this.now, 2, this.run.speed / this.stride, this.run.accel, this.rhythm) : gaitAt(this.now, this.level);
  }

  /** While racing, nudge the step rate so each foot lands on its own tap. */
  #followTaps() {
    const r = this.run;
    this.rhythm = r?.cadence ?? null;
    if (!r?.steps) return;
    const goal = (r.foot === 'left' ? 0 : 0.5) + Math.min(1, r.since * r.cadence) / 2;
    if (this.crouch > 0.97) this.phase = wrap(goal);
    const behind = wrap(goal - this.phase + 0.5) - 0.5;
    this.rhythm *= 1 + clamp(behind * 2.2, -0.3, 0.3);
  }

  /** Compute the pose for the current clock and write it to the bones. */
  solve(dt) {
    const P = this.now;
    const g = (this.gait = this.#gait());
    const ph = this.phase;
    const idle = (1 - smooth(0, 0.45, g.level)) * (0.75 + 0.25 * Math.sin(this.time * 0.7));
    const breath = Math.sin(this.time * mix(1.6, 7, smooth(0, 2, g.level)));
    // Slow, smooth stride-to-stride variation used only by the sync settings.
    const wander = Math.sin(this.strides * 2.3) * 0.6 + Math.sin(this.strides * 5.1 + 1) * 0.4;

    const height = hipHeight(P, g, idle);
    const pel = pelvisAt(P, g, ph, idle);
    const trunk = trunkAt(P, g, ph, idle, breath * (1 - 0.6 * smooth(0, 1, g.level)));
    const W = {}; // world rotation of each joint

    W.pelvis = mul(rot(Y, pel.turn), rot(Z, pel.drop), rot(X, pel.tilt));
    W.chest = mul(rot(Y, trunk.chest.turn), rot(Z, trunk.chest.side), rot(X, trunk.chest.lean));
    W.spine = between(W.pelvis, W.chest, 0.5);
    W.head = mul(rot(Y, trunk.head.turn), rot(Z, trunk.head.side), rot(X, trunk.head.pitch));
    if (idle > 0) W.head.premultiply(rot(Y, idle * 0.1 * Math.sin(this.time * 0.43)));
    W.neck = between(W.chest, W.head, 0.45);

    for (const side of ['left', 'right']) {
      const m = side === 'left' ? 1 : -1;
      const own = wrap(ph + (side === 'left' ? 0 : 0.5));

      const leg = legAt(P, g, height, own, side, idle, wander * m);
      const plane = rot(Z, leg.abd);
      const splay = rot(Y, m * (1 - smooth(0, 0.6, g.level)) * 9 * RAD);
      W[`${side}Thigh`] = mul(plane, rot(X, -leg.flex));
      W[`${side}LowerLeg`] = mul(plane, rot(X, leg.knee - leg.flex));
      W[`${side}Foot`] = mul(rot(Z, leg.abd * leg.sideRoll), splay, rot(X, leg.pitch));
      W[`${side}Toes`] = mul(rot(Z, leg.abd * leg.sideRoll), splay, rot(X, leg.pitch - leg.toe));
      W[`${side}Hip`] = between(W.pelvis, W[`${side}Thigh`], 0.5);
      W[`${side}Knee`] = between(W[`${side}Thigh`], W[`${side}LowerLeg`], 0.5);
      W[`${side}Ankle`] = between(W[`${side}LowerLeg`], W[`${side}Foot`], 0.5);

      const arm = armAt(P, g, own, side, wander * -m);
      const collar = mul(W.chest, rot(Z, m * arm.collar.lift), rot(Y, -m * arm.collar.reach));
      const hang = rot(Z, -m * ARM_REST_ANGLE);
      const upper = mul(collar, rot(Y, -m * arm.across), rot(X, -arm.flex), rot(Z, m * arm.out), rot(Y, -m * arm.twist));
      const fore = mul(upper, rot(X, -arm.elbow));
      const hand = mul(fore, rot(Y, -m * 0.2), rot(X, arm.wrist));
      let { curl } = arm;
      if (this.cheer > 0.001) {
        const k = smooth(0, 1, this.cheer), wave = 0.12 * Math.sin(this.time * 9 + m);
        const up = mul(W.chest, rot(Z, m * (2.35 + wave)));
        const over = mul(W.chest, rot(Z, m * (2.95 + wave * 1.6)));
        upper.slerp(up, k);
        // Open hands, palms turning forward.
        fore.slerp(mul(over, rot(Y, m * 0.45)), k);
        hand.slerp(mul(over, rot(Y, m * 1.1)), k);
        curl *= 1 - 0.85 * k;
      }
      W[`${side}Clavicle`] = collar;
      W[`${side}UpperArm`] = mul(upper, hang);
      W[`${side}Forearm`] = mul(fore, hang);
      W[`${side}Hand`] = mul(hand, hang);
      W[`${side}Fingers`] = mul(hand, rot(Z, -m * curl), hang);
      W[`${side}Fingertips`] = mul(hand, rot(Z, -m * curl * 2.3), hang);
      W[`${side}Shoulder`] = between(collar, W[`${side}UpperArm`], 0.5);
      W[`${side}Elbow`] = between(W[`${side}UpperArm`], W[`${side}Forearm`], 0.5);

      this[side] = leg;
      this.#swingCloth(side, leg.flex, dt);
    }

    // Longer legs carry the hips higher; everything above them stays the same size.
    const { legs } = this.athlete;
    const hang = REST.pelvis[1] - REST.hip[1];
    const at = [pel.x * legs, (height + pel.bounce - hang) * legs + hang, pel.z * legs];
    if (this.crouch > 0.001) {
      if (this.blocks?.legs !== legs) this.blocks = Object.assign(blocksPose(legs), { legs });
      const set = this.blocks;
      const k = smooth(0, 1, this.crouch);
      for (const name in W) W[name].slerp(set.W[name], k);
      for (let i = 0; i < 3; i++) at[i] = mix(at[i], set.position[i], k);
    }
    if (this.fade > 0) {
      // Cross-fade from the pose held when the action changed.
      this.fade = Math.max(0, this.fade - dt / FADE_TIME);
      const k = smooth(0, 1, this.fade);
      for (const name in W) W[name].slerp(this.held.W[name], k);
      for (let i = 0; i < 3; i++) at[i] = mix(at[i], this.held.at[i], k);
    }
    this.last = { W, at };
    this.#write(W, at, trunk.head.lift * (1 - this.crouch));
    this.#expression(dt, g);
  }

  #write(W, at, headLift) {
    const { bones } = this.athlete;
    bones.pelvis.position.set(...at);
    for (const { name, parent } of JOINTS) {
      if (parent) bones[name].quaternion.copy(W[parent]).invert().multiply(W[name]);
      else bones[name].quaternion.copy(W[name]);
    }
    // Neck compression gives the head its extra bob; it is shared by two joints.
    const lift = clamp(headLift, -0.018, 0.018) / 2;
    bones.neck.position.y = REST.neck[1] - REST.chest[1] + lift;
    bones.head.position.y = REST.head[1] - REST.neck[1] + lift;
  }

  /** The hem of loose shorts lags behind the thigh on a damped spring. */
  #swingCloth(side, flex, dt) {
    const s = this.sway[side];
    const h = Math.min(dt, 0.05);
    if (h > 0) {
      const speed = clamp((flex - s.last) / h, -14, 14);
      const n = Math.ceil(h / 0.008);
      for (let i = 0; i < n; i++) {
        s.v += ((-speed * 0.0021 - s.p) * 420 - s.v * 26) * (h / n);
        s.p += s.v * (h / n);
      }
    }
    s.last = flex;
    const u = this.athlete.look[side === 'left' ? 'uSwayLeft' : 'uSwayRight'].value;
    u.set((side === 'left' ? 1 : -1) * Math.abs(s.p) * 0.35, Math.abs(s.p) * 0.25, s.p);
  }

  #expression(dt, g) {
    const look = this.athlete.look;
    const b = this.blink;
    b.next -= dt;
    b.t += dt / 0.16;
    if (b.next <= 0) { b.t = 0; b.next = 1.8 + ((this.time * 7.13) % 2.6); }
    look.uBlink.value = b.t < 1 ? Math.sin(b.t * Math.PI) : 0;
    look.uEffort.value = smooth(1, 2, g.level) * 0.75;
    look.uGaze.value.set(0.0009 * Math.sin(this.time * 0.43) * (1 - smooth(0, 1, g.level)), 0);
  }

  /** Live, measured facts about the current motion. */
  stats() {
    const g = this.gait;
    const moving = this.run ? this.run.speed > 0 : this.level > 0.02;
    return {
      speed: moving ? g.speed * this.stride : 0,
      cadence: moving ? g.cadence : 0,
      stride: moving ? (g.speed * this.stride * g.period) / 2 : 0,
      contact: moving ? g.duty * g.period * 1000 : 0,
    };
  }
}
