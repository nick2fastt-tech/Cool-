// One place to make any actor of the films: heroes by name, new people from people.js ("q2" = third Quozzling, "s5" = a shopper).
import { HDCAST } from '../hd/cast.js';
import { Actor, eyeH } from './actor.js';
import { PEOPLE, buildCostume, headX } from './people.js';
import { suit2, gauntlet } from './people2.js';
// o.suit 2: the team's new glowing suits of the second film. "fake" is somebody else who only looks like Aaron.
export function person(id, o = {}) {
  if (id === 'fake') { const a = new Actor(id, { ...suit2('aaron'), seed: 12 }); return o.glove === false ? a : gauntlet(a); }
  if (HDCAST[id]) { if (o.suit !== 2) return new Actor(id); if (id === 'greg') return new Actor(id, { ...HDCAST.greg, gear: null, torn: !!o.torn }); const a = new Actor(id, suit2(id)); return id === 'aaron' && o.glove !== false ? gauntlet(a) : a; }
  const m = id.match(/^([qsge])(\d+)$/), cfg = m ? PEOPLE[{ q: 'quozzling', s: 'shopper', g: 'goon', e: 'elf' }[m[1]]](+m[2]) : PEOPLE[id](), nohat = o.hat === false && (cfg.headGear = cfg.headGear.slice(1)), a = new Actor(id, cfg, buildCostume, cfg.mkHead ?? headX);
  void nohat; a.H = eyeH(a.sc) + (cfg.headUp ?? 0) * a.sc; a.belly = cfg.belly ?? 0; a.lite = !!cfg.lite; a.size = 1.05; a.headUp = cfg.headUp ?? 0; return a;
}
