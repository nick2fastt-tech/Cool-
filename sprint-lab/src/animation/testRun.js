// Runs one of the race distances with the current build: blocks, drive phase,
// top speed, fade and finish. Times come from the technique itself, because
// top speed is stride length times cadence.
import { clamp, smooth } from './curves.js';

const SET_TIME = 1.5; // settle into the blocks
const REACTION = 0.14;
const BUILD_UP = 1; // how slowly speed builds; higher = longer drive phase

export class TestRun {
  constructor(event) {
    this.event = event;
    this.stage = 'set'; // set -> running -> finished
    this.wait = SET_TIME;
    this.time = 0;
    this.distance = 0;
    this.speed = 0;
    this.topSpeed = 0;
    this.steps = 0;
    this.splits = [];
    this.result = null;
  }

  get progress() { return clamp(this.distance / this.event.metres); }

  /** Speed after t seconds of running for an athlete who can hit `top`. */
  #pace(t, top) {
    const { pace, fade, metres } = this.event;
    const tired = 1 - fade * smooth(Math.min(45, metres * 0.4), metres, this.distance) ** 1.2;
    return top * pace * tired * (1 - Math.exp(-t / BUILD_UP));
  }

  /** @returns {{speed:number, accel:number, crouch:number}} what the animator should do */
  update(dt, top) {
    if (this.stage === 'set') {
      this.wait -= dt;
      if (this.wait > 0) return { speed: 0, accel: 1, crouch: 1 };
      this.stage = 'running';
      dt = -this.wait;
    }
    if (this.stage === 'running') {
      // Small fixed steps keep the finishing time identical at any frame rate.
      let left = dt;
      while (left > 1e-9 && this.stage === 'running') {
        const h = Math.min(left, 0.004);
        const t = this.time + h - REACTION;
        const v = t > 0 ? this.#pace(t, top) : 0;
        const d = ((this.speed + v) / 2) * h;
        const target = this.event.splits[this.splits.length];
        if (target && this.distance + d >= target) this.splits.push({ at: target, time: this.time + (h * (target - this.distance)) / d });
        if (this.distance + d >= this.event.metres) {
          this.time += (h * (this.event.metres - this.distance)) / d;
          this.distance = this.event.metres;
          this.stage = 'finished';
          this.result = { event: this.event.id, metres: this.event.metres, time: this.time, topSpeed: this.topSpeed, splits: [...this.splits] };
        } else {
          this.time += h;
          this.distance += d;
        }
        this.speed = v;
        this.topSpeed = Math.max(this.topSpeed, v);
        left -= h;
      }
    }
    const share = this.speed / top;
    return {
      speed: this.speed,
      // Low, driving body angle that rises as speed comes.
      accel: this.stage === 'finished' ? 0 : 1 - smooth(0.12, 0.93, share),
      crouch: this.stage === 'running' ? 1 - smooth(REACTION, REACTION + 0.42, this.time) : 0,
    };
  }
}

export const formatTime = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}` : s.toFixed(2));
export const mph = (v) => v * 2.236936;
