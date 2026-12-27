// One runner in a race. Every left or right tap is a step; how fast the steps
// come (cadence) decides how much of the runner's top speed they get to use.
// The player and the bots all run on exactly this.
import { clamp, ease, smooth } from '../animation/curves.js';

export const IDEAL_CADENCE = 5;
/** Cadence that counts as "on it" for the meter. */
export const ZONE = [4.75, 5.25];
const TIRED = 30; // below this much energy the legs start to go

/** Share of top speed a cadence is worth. Best at 5.0; mashing faster only hurts. */
export function rhythm(cadence) {
  if (cadence <= IDEAL_CADENCE) return (Math.max(0, cadence) / IDEAL_CADENCE) ** 0.8;
  return Math.max(0.6, 1 - 0.11 * Math.max(0, cadence - 5.12));
}
/** How quickly a cadence burns energy, against running at 5.0. */
export const burnRate = (cadence) => (Math.max(0, cadence) / IDEAL_CADENCE) ** 1.4 + Math.max(0, cadence - ZONE[1]) * 1.5;
const fatigue = (energy) => 1 - 0.22 * clamp(1 - energy / TIRED) ** 1.2;

export class Runner {
  /** @param {{power:number, stamina:number, body:object}} stats */
  constructor({ power, stamina, body }, event) {
    this.event = event;
    this.top = (11.1 + 0.014 * power) * body.speed * event.pace;
    this.buildUp = (1.27 - 0.003 * power) * body.launch;
    this.burn = event.burn * (1.7 - 0.014 * stamina);
    this.reset();
  }

  reset() {
    this.taps = []; // times of the last few steps
    this.steps = 0;
    this.foot = null;
    this.cadence = 0;
    this.speed = 0;
    this.topSpeed = 0;
    this.distance = 0;
    this.energy = 100;
    this.reaction = null;
    this.finish = null; // finishing time in seconds
    this.splits = [];
    this.stumble = 0;
  }

  /** A step with one foot, `t` seconds after the gun. Repeating a foot is a stumble. */
  tap(foot, t) {
    if (this.finish !== null) return 'done';
    if (foot === this.foot) {
      this.speed *= 0.96;
      this.stumble = 0.35;
      return 'stumble';
    }
    this.foot = foot;
    this.reaction ??= t;
    this.steps++;
    this.taps.push(t);
    if (this.taps.length > 5) this.taps.shift();
    return 'step';
  }

  /** Steps per second right now, from the last few taps. */
  #measure(t) {
    const n = this.taps.length;
    if (!n) return 0;
    const gap = n > 1 ? (this.taps[n - 1] - this.taps[0]) / (n - 1) : 0.28;
    const c = 1 / Math.max(gap, 0.06);
    // Once the next step is overdue the rhythm is dying.
    const since = Math.max(0, t - this.taps[n - 1]);
    return since * c > 1.35 ? 1.35 / since : c;
  }

  /** Advance to `t` seconds after the gun. */
  update(dt, t) {
    this.stumble = Math.max(0, this.stumble - dt);
    if (this.finish !== null) return this.#easeDown(dt);
    this.cadence += (this.#measure(t) - this.cadence) * ease(11, dt);
    if (this.reaction === null) return;
    const goal = this.top * rhythm(this.cadence) * fatigue(this.energy);
    const before = this.speed;
    this.speed += ((goal - before) / (goal > before ? this.buildUp : 1.5)) * dt;
    const d = ((before + this.speed) / 2) * dt;
    this.energy = Math.max(0, this.energy - this.burn * burnRate(this.cadence) * dt);
    this.topSpeed = Math.max(this.topSpeed, this.speed);
    const mark = this.event.splits[this.splits.length];
    if (mark && this.distance + d >= mark) this.splits.push({ at: mark, time: t - dt + (dt * (mark - this.distance)) / d });
    if (this.distance + d >= this.event.metres) this.finish = t - dt + (dt * (this.event.metres - this.distance)) / d;
    this.distance += d;
  }

  /** Over the line: slow down to a jog. */
  #easeDown(dt) {
    this.speed += (2.9 - this.speed) * ease(0.85, dt);
    this.cadence += (2.75 - this.cadence) * ease(1.1, dt);
    this.distance += this.speed * dt;
  }

  /** What the animator needs to know to draw this runner. */
  pose(t) {
    const share = this.speed / this.top;
    return {
      speed: this.speed,
      cadence: this.cadence,
      steps: this.steps,
      foot: this.foot,
      since: this.taps.length ? Math.max(0, t - this.taps.at(-1)) : 0,
      accel: this.finish !== null ? 0 : 1 - smooth(0.12, 0.93, share),
      crouch: this.reaction === null ? 1 : 1 - smooth(0, 0.42, t - this.reaction),
    };
  }
}
