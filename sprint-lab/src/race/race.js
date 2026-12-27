// A race from "Ready" to the last runner home. No drawing in here.
import { BotLegs, statsOf } from './rivals.js';
import { Runner } from './runner.js';

const READY = 1.7;
const STEP = 1 / 240; // fixed steps: the result never depends on frame rate
export const LANES = 8;
export const PLAYER_LANE = 4; // fifth from the inside

export class Race {
  constructor(event, player, rivals, rnd = Math.random) {
    this.event = event;
    this.rnd = rnd;
    this.entries = [];
    const queue = [...rivals];
    // The quickest rivals go either side of the player.
    const order = [4, 3, 5, 2, 6, 1, 7, 0];
    for (const lane of order) {
      const me = lane === PLAYER_LANE;
      const build = me ? player : queue.shift();
      if (!build) continue;
      this.entries.push({ lane, me, build, runner: new Runner(statsOf(build), event), legs: me ? null : new BotLegs(build.skill, rnd) });
    }
    this.entries.sort((a, b) => a.lane - b.lane);
    this.player = this.entries.find((e) => e.me).runner;
    this.falseStarts = 0;
    this.#ready();
  }

  #ready() {
    this.stage = 'ready'; // ready -> set -> run -> done
    this.wait = READY;
    this.time = 0;
    this.left = 0;
  }

  get over() { return this.entries.every((e) => e.runner.finish !== null); }

  /** The player taps a side. `lag`: seconds since the last update. */
  tap(foot, lag = 0) {
    if (this.stage === 'set') {
      this.falseStarts++;
      this.stage = 'false';
      this.wait = 1.6;
      return 'false start';
    }
    if (this.stage !== 'run') return 'wait';
    return this.player.tap(foot, this.time + Math.min(0.25, Math.max(0, lag)));
  }

  update(dt) {
    this.left += Math.min(dt, 0.25);
    while (this.left >= STEP) {
      this.left -= STEP;
      this.#step();
    }
  }

  #step() {
    if (this.stage !== 'run' && this.stage !== 'done') {
      this.wait -= STEP;
      if (this.wait > 0) return;
      if (this.stage === 'ready') { this.stage = 'set'; this.wait = 1.1 + this.rnd() * 0.9; }
      else if (this.stage === 'false') this.#ready();
      else this.stage = 'run';
      return;
    }
    this.time += STEP;
    for (const e of this.entries) {
      e.legs?.update(e.runner, this.time);
      e.runner.update(STEP, this.time);
    }
    if (this.stage === 'run' && this.player.finish !== null) this.stage = 'done';
  }

  /** Everyone in order: finishers by time, then whoever is furthest along. */
  standings() {
    return [...this.entries].sort((a, b) => {
      const x = a.runner, y = b.runner;
      if (x.finish !== null && y.finish !== null) return x.finish - y.finish || a.lane - b.lane;
      if (x.finish !== null) return -1;
      if (y.finish !== null) return 1;
      return y.distance - x.distance || a.lane - b.lane;
    });
  }
  get place() { return this.standings().findIndex((e) => e.me) + 1; }
}
