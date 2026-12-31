// Who works for the police.
import { wearOf } from './humans.js';
export const OFFICER = [{ n: 'cop', c: '#ffffff' }, { n: 'copants', c: '#ffffff' }];
export const isCop = n => !!n?.t && !n.t.cr && !!n.t.sex && wearOf(n.t)[0]?.n === 'cop';
/** about one in fifty people on the street works for the police */
export function badge(t, seed) { if ((Math.imul(seed + 311, 0x9E3779B1) >>> 9) % 1000 < 20 && t.age < 62 && !t.cr) { t.wear = OFFICER.map(w => ({ ...w })); t.shoes = 'dress'; t.shoeCol = '#101012'; } return t; }
