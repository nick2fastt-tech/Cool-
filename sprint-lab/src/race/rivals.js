// The seven bots: who they are, and how well they keep time.
import { bodyById } from '../data/bodies.js';
import { HAIR_COLORS, KITS, KIT_COLORS, OPTIONS, SKIN_TONES } from '../data/appearance.js';
import { TYPE_DEFAULTS } from '../animation/settings.js';
import { clamp, mix } from '../animation/curves.js';

export const RIVALS = 7;
/** Wins after which the bots stop getting quicker. */
export const TOP_LEVEL = 12;

const NAMES = [
  ['Dash Okoro', 'NG'], ['Milo Vantz', 'DE'], ['Kenji Arato', 'JP'], ['Tariq Belmor', 'FR'], ['Lucio Ferrand', 'IT'], ['Sven Haldor', 'SE'],
  ['Rafa Quirosa', 'CO'], ['Dre Pikeman', 'US'], ['Tomek Wilczek', 'PL'], ['Kofi Danquar', 'GH'], ['Jett Marlowe', 'GB'], ['Oskar Lindqvar', 'FI'],
  ['Zeke Barrow', 'JM'], ['Nico Brandal', 'NL'], ['Amadi Toure-Lee', 'CI'], ['Ryo Tanabeshi', 'JP'], ['Teo Castellan', 'CU'], ['Bram Osterveld', 'BE'],
  ['Cassius Reed', 'BS'], ['Ivo Petrenik', 'UA'], ['Malik Suarez-Dey', 'BW'], ['Finn Corrigan', 'IE'],
];

/** Small repeatable random source, so a race can be replayed in a test. */
export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];

function outfit(rnd) {
  const kit = { ...pick(rnd, KITS).wear };
  if (rnd() < 0.6) {
    // Same cut, different colours.
    const [a, b, c] = [pick(rnd, KIT_COLORS), pick(rnd, KIT_COLORS), pick(rnd, KIT_COLORS)];
    Object.assign(kit, { shirtColor: a, shortsColor: rnd() < 0.5 ? a : b, accentColor: c === a ? '#ffffff' : c, shoeColor: b, headbandColor: c });
  }
  return { ...kit, skin: pick(rnd, SKIN_TONES), hair: pick(rnd, OPTIONS.hair).id, hairColor: rnd() < 0.8 ? HAIR_COLORS[0] : pick(rnd, HAIR_COLORS), headband: rnd() < 0.3 };
}

/** Seven rivals for someone with this many wins. The best of them is always beatable at 5.0. */
export function makeRivals(wins, rnd = Math.random) {
  const level = clamp(wins / TOP_LEVEL);
  const names = [...NAMES];
  return Array.from({ length: RIVALS }, (_, i) => {
    const [name, flag] = names.splice(Math.floor(rnd() * names.length), 1)[0];
    const type = pick(rnd, ['standard', 'power', 'smooth']);
    const settings = JSON.parse(JSON.stringify(TYPE_DEFAULTS[type]));
    for (const c of Object.values(settings)) for (const k in c) if (typeof c[k] === 'number') c[k] = clamp(c[k] + (rnd() - 0.5) * 22, 0, 100);
    settings.arms.sync = settings.knees.sync = 95;
    const power = Math.round(mix(40, 60, rnd()));
    // First in the list is the one to beat; the rest trail off.
    const rank = i / (RIVALS - 1);
    return {
      name, flag, type, ...settings,
      appearance: outfit(rnd),
      stats: { power, stamina: 100 - power },
      body: 'classic', // legendary bodies are the player's to win
      skill: {
        cadence: mix(mix(4.58, 4.68, level), mix(4.05, 4.25, level), rank ** 0.85) + (rnd() - 0.5) * 0.06,
        wobble: mix(0.16, 0.07, level),
        reaction: mix(0.2, 0.14, level) + rnd() * 0.08,
        swing: rnd() * 6.28,
      },
    };
  });
}

/** Taps for a bot: steady, but human. */
export class BotLegs {
  constructor(skill, rnd) {
    this.skill = skill;
    this.rnd = rnd;
    this.next = skill.reaction;
    this.foot = rnd() < 0.5 ? 'left' : 'right';
  }
  update(runner, t) {
    while (t >= this.next && runner.finish === null) {
      runner.tap(this.foot, this.next);
      this.foot = this.foot === 'left' ? 'right' : 'left';
      const { cadence, wobble, swing } = this.skill;
      const c = cadence + wobble * Math.sin(this.next * 1.3 + swing);
      this.next += (1 + (this.rnd() - 0.5) * 0.12) / c;
    }
  }
}
export const statsOf = (build) => ({ ...build.stats, body: bodyById[build.body] });
