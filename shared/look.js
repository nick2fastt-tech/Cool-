// Character appearance: catalogue sizes and validation. Palettes are original; no real team or brand is referenced.
export const HAIR = ['curls', 'fade', 'buzz', 'afro', 'waves', 'crop', 'side', 'sweep', 'fringe', 'ponytail', 'bob', 'braid', 'bun', 'none', 'locs', 'rows', 'twists'];
export const HAIR_COLORS = ['#17110e', '#2b1b14', '#4a2f1f', '#6e4a2c', '#a3743f', '#cfa968', '#8c3b22', '#8a8d92', '#27406e', '#7a2f52'];
export const TONES = [ // sRGB 0..1 targets, light to deep
  [.93, .77, .68], [.88, .69, .57], [.80, .60, .47], [.72, .51, .38], [.62, .42, .30], [.52, .34, .24], [.44, .28, .19], [.36, .22, .15], [.28, .17, .12]];
export const COLORS = ['#101114', '#f2f2ef', '#8e949c', '#c8262e', '#e8702a', '#f0b323', '#2f8f4e', '#127a83', '#1f57b8', '#1c2a4f', '#6a3d9a', '#d45087', '#7a1f2b', '#b7e04a'];
export const TOPS = ['Classic Tee', 'Panel Tee', 'Street Jersey', 'Slash Jersey', 'Hoop Kit', 'Sash Kit', 'Fade Kit'];   // tank geometry for jerseys, tee for the rest
export const TANK_TOPS = [2, 3], NUMBERED = [2, 3, 4, 5, 6];
export const SHORTS = ['Plain', 'Side Stripe', 'Split Hem'], SHOES = ['Runner', 'High Contrast', 'Fade Sole'], SOCKS = ['Crew', 'Knee High', 'Striped Crew', 'Striped Knee'];
export const ACCESSORIES = ['Headband', 'Wristbands', 'Arm Sleeve', 'Knee Pads'];
export const FIELDS = { preset: 8, tone: TONES.length, hair: HAIR.length, hairColor: HAIR_COLORS.length, top: TOPS.length, topA: COLORS.length, topB: COLORS.length, shorts: SHORTS.length, shortsA: COLORS.length, shortsB: COLORS.length, socks: SOCKS.length, sockA: COLORS.length, sockB: COLORS.length, shoes: SHOES.length, shoeA: COLORS.length, shoeB: COLORS.length, acc: 16, accA: COLORS.length, number: 100 };
const BASE = { preset: 0, tone: 6, hair: 0, hairColor: 0, top: 0, topA: 0, topB: 1, shorts: 1, shortsA: 0, shortsB: 1, socks: 0, sockA: 1, sockB: 0, shoes: 1, shoeA: 1, shoeB: 0, acc: 0, accA: 1, number: 7 };
export function cleanLook(l) { const r = { ...BASE }; if (l && typeof l === 'object') for (const k in FIELDS) { const v = Number(l[k]); if (Number.isInteger(v) && v >= 0 && v < FIELDS[k]) r[k] = v; } return r; }
// body, skin tones and hairstyles that suit each other, so a crowd looks like different people
const PRE = [[[6, 7, 8], [0, 1, 2, 3, 4, 14, 15, 16, 0, 15]], [[5, 6, 7], [1, 0, 4, 15, 14, 16, 2, 1]], [[0, 1, 2], [6, 5, 7, 8, 2, 7]], [[1, 2, 3], [8, 5, 7, 6, 8]], [[3, 4, 5], [7, 1, 0, 5, 16, 6]], [[6, 7, 8], [3, 9, 11, 12, 15, 14, 10, 0]], [[0, 1, 2], [9, 10, 12, 11, 9]], [[1, 2, 3], [10, 9, 12, 8, 11]]];
/** Deterministic everyday look for bots and first-time players. */
export function randomLook(seed) { let s = seed * 9301 + 49297; const r = n => { s = (s * 9301 + 49297) % 233280; return Math.floor(s / 233280 * n); }; r(2); const preset = Math.abs(seed) % 8, [tones, hairs] = PRE[preset], tone = tones[r(tones.length)], hairColor = tone > 4 ? [0, 0, 0, 1, 1, 6][r(6)] : preset === 3 || preset === 7 ? [0, 0, 1, 1, 9][r(5)] : [1, 2, 3, 3, 4, 5, 6][r(7)]; return cleanLook({ ...BASE, preset, tone, hair: hairs[r(hairs.length)], hairColor, top: r(2), topA: r(COLORS.length), topB: r(2), shorts: r(3), shortsA: [0, 0, 9, 2][r(4)], socks: r(4), shoes: r(3), shoeA: r(COLORS.length), shoeB: r(2), acc: r(4) ? 0 : 1 << r(4), number: r(99) + 1 }); }
/** Match uniform: team colours override the shirt and shorts so sides are readable. HOME dark, AWAY light. */
export const teamLook = (l, team, sport) => team < 0 ? l : { ...l, top: sport ? 4 + (l.top % 3) : l.top === 2 || l.top === 3 ? l.top : l.top % 2, topA: team ? 1 : 0, topB: team ? 0 : 1, shortsA: team ? 9 : 0, shortsB: 1, socks: sport ? 1 : l.socks, sockA: team ? 1 : 0, sockB: team ? 0 : 1 };
