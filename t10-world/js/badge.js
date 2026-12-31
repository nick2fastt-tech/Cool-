// Who works for the police.
import { wearOf, traits } from './humans.js';
export const OFFICER = [{ n: 'cop', c: '#ffffff' }, { n: 'copants', c: '#ffffff' }];
export const isCop = n => !!n?.t && !n.t.cr && !!n.t.sex && wearOf(n.t)[0]?.n === 'cop';
const num = s => (Math.imul(s + 311, 0x9E3779B1) >>> 9) % 1000 < 20;
/** about one in fifty people on the street works for the police */
export function badge(t, seed) { if (num(seed) && t.age < 62 && !t.cr) { t.wear = OFFICER.map(w => ({ ...w })); t.shoes = 'dress'; t.shoeCol = '#101012'; } return t; }
/** the next of all these people who is an officer */
export function officer(from, all) { for (let i = 0; i < 4000; i++) { const s = (from + i) % all; if (num(s) && isCop({ t: badge(traits(s), s) })) return s; } return from; }
