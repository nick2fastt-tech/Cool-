// Race record: wins, personal bests, and which legendary bodies are unlocked.
import { BODIES } from '../data/bodies.js';

const KEY = 'sprint-lab.career.v1';

export class Career {
  constructor(storage) {
    this.storage = storage;
    let raw = null;
    try { raw = JSON.parse(storage?.getItem(KEY) ?? 'null'); } catch { /* unreadable: start fresh */ }
    const count = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
    this.races = count(raw?.races);
    this.wins = count(raw?.wins);
    this.bests = {};
    for (const [k, v] of Object.entries(raw?.bests ?? {})) if (Number.isFinite(v) && v > 0) this.bests[k] = v;
    this.event = typeof raw?.event === 'string' ? raw.event : '100m';
    this.sound = raw?.sound !== false;
  }

  has(body) { return this.wins >= body.wins; }

  /** Log a finished race. Returns what it earned. */
  record(eventId, time, place) {
    const before = BODIES.filter((b) => this.has(b));
    const rounded = Math.round(time * 1000) / 1000;
    const isBest = !(this.bests[eventId] <= rounded);
    if (isBest) this.bests[eventId] = rounded;
    this.races++;
    if (place === 1) this.wins++;
    this.save();
    return { isBest, unlocked: BODIES.filter((b) => this.has(b) && !before.includes(b)) };
  }

  save() {
    const { races, wins, bests, event, sound } = this;
    try { this.storage?.setItem(KEY, JSON.stringify({ races, wins, bests, event, sound })); } catch { /* not kept */ }
  }
}
