// Puts the eight runners of a race on the track and moves them along it.
import { Animator } from '../animation/animator.js';
import { blocksPose } from '../animation/blocks.js';
import { clamp, mix } from '../animation/curves.js';
import { resolveTechnique } from '../animation/technique.js';
import { bodyById } from '../data/bodies.js';
import { LANES, place, usesChute } from '../race/oval.js';

const CHEST_LEAD = 0.16; // the chest crosses the line this far ahead of the hips

export class Crew {
  constructor(stage, animator) {
    this.stage = stage;
    this.me = { athlete: stage.athlete, animator };
    this.pool = [];
    this.members = [];
  }

  /** Build one more bot, if any are still missing. Spread over idle moments. */
  prepare() {
    if (this.pool.length >= LANES - 1) return false;
    const athlete = this.stage.addAthlete('lite');
    athlete.root.visible = false;
    this.stage.arena.add(athlete.root);
    this.pool.push({ athlete, animator: null });
    return true;
  }

  load(race) {
    while (this.prepare());
    this.race = race;
    this.metres = race.event.metres;
    this.chute = usesChute(this.metres);
    this.stage.stadium.setEvent(this.metres, this.chute);
    const bots = [...this.pool];
    this.members = race.entries.map((entry) => {
      const { athlete, animator } = entry.me ? this.me : bots.shift();
      const body = bodyById[entry.build.body];
      athlete.setBody(body);
      athlete.setAppearance(entry.build.appearance);
      athlete.root.visible = true;
      const technique = resolveTechnique(entry.build);
      const m = { entry, athlete, animator: animator ?? new Animator(athlete, technique), at: {}, resting: 0, extra: 0 };
      const a = m.animator;
      a.snapTechnique(technique);
      a.level = a.levelTarget = 2;
      a.cheer = a.cheerTarget = 0;
      a.playing = true;
      a.rate = 1;
      a.setRun({ speed: 0, accel: 1, crouch: 1, cadence: 0, steps: 0 });
      a.crouch = 1;
      a.fade = 0;
      m.hands = blocksPose(body.legs).hands * body.scale + 0.05;
      m.stretch = body.legs * body.scale;
      return m;
    });
    this.stage.stadium.blocks.forEach((b, lane) => {
      const m = this.members.find((x) => x.entry.lane === lane);
      b.visible = Boolean(m);
      if (!m) return;
      const p = place(lane, this.metres + m.hands, this.chute);
      b.position.set(p.x, 0, p.z);
      b.rotation.y = p.yaw;
      b.scale.setScalar(m.stretch);
    });
    this.player = this.members.find((m) => m.entry.me);
    this.update(0);
  }

  clear() {
    for (const p of this.pool) p.athlete.root.visible = false;
    this.members = [];
    this.race = null;
  }

  update(dt) {
    const t = this.race.time;
    for (const m of this.members) {
      const { runner, lane } = m.entry;
      const a = m.animator;
      if (runner.finish !== null && !m.resting && runner.speed < 3.05) {
        // Slowed right down: jog a few steps, then stand.
        m.resting = 1;
        m.extra = runner.distance;
        a.setRun(null);
        a.level = 1.05;
        a.setMode('jog');
      }
      if (m.resting) {
        m.resting += dt;
        if (m.resting > 2.2) a.setMode('stand');
        m.extra += a.update(dt);
      } else {
        Object.assign(a.run, runner.pose(t));
        a.update(dt);
      }
      const gone = m.resting ? m.extra : runner.distance;
      const lead = mix(m.hands, CHEST_LEAD, clamp(gone / 25));
      const p = place(lane, this.metres + lead - gone, this.chute, m.at);
      // Lean into the bend, as fast as the runner is going.
      const speed = m.resting ? 0 : runner.speed;
      const lean = p.bend * Math.atan((speed * speed) / (p.radius * 9.81)) * 0.55;
      m.lean = (m.lean ?? 0) + (lean - (m.lean ?? 0)) * Math.min(1, dt * 4);
      m.athlete.root.position.set(p.x, 0, p.z);
      m.athlete.root.rotation.set(0, p.yaw, -m.lean, 'YXZ');
    }
  }
}
