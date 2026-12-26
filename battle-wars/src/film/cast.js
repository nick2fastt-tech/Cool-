// One place to make any actor of the film: heroes by name, new people from people.js ("q2" = third Quozzling, "s5" = a shopper).
import { HDCAST } from '../hd/cast.js';
import { Actor, eyeH } from './actor.js';
import { PEOPLE, buildCostume, headX } from './people.js';
export function person(id) {
  if (HDCAST[id]) return new Actor(id); const m = id.match(/^([qsge])(\d+)$/), cfg = m ? PEOPLE[{ q: 'quozzling', s: 'shopper', g: 'goon', e: 'elf' }[m[1]]](+m[2]) : PEOPLE[id](), a = new Actor(id, cfg, buildCostume, headX);
  a.H = eyeH(a.sc) + (cfg.headUp ?? 0) * a.sc; a.belly = cfg.belly ?? 0; a.lite = !!cfg.lite; a.size = 1.05; a.headUp = cfg.headUp ?? 0; return a;
}
