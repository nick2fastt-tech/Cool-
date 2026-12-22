// Dimensions and tuning shared by the server, the client and the tests. Metres, seconds, y up.
export const TICK = 30, DT = 1 / TICK;

// One continuous facility: gym around the origin, soccer field to the south (+z), joined by a doorway.
export const GYM = { x: 20, z0: -13.5, z1: 13.5, h: 9.5, door: 2.6, bleacherZ: -9.6 };
export const COURT = { x: 14, z: 7.5, rimX: 12.425, rimY: 3.05, rimR: 0.2286, boardX: 12.80, boardW: 0.9, boardY0: 2.9, boardY1: 3.95, three: 6.75, key: 4.6 };
export const FIELD = { cz: 44, x: 25, z: 15, goalW: 2.5, goalH: 2.2, goalD: 1.7, postR: 0.06 };
export const YARD = { x: 31, z0: 13.9, z1: 65 };
export const WALK = [ // walkable rectangles; a player may stand anywhere in their union
  { x0: -19.6, x1: 19.6, z0: -9.2, z1: 13.15 },
  { x0: -2.2, x1: 2.2, z0: 12.5, z1: 15.5 },
  { x0: -30.5, x1: 30.5, z0: 14.4, z1: 64.5 },
];
export const POSTS = [ // solid circles
  { x: 15.6, z: 0, r: 0.55 }, { x: -15.6, z: 0, r: 0.55 },
  ...[-1, 1].flatMap(s => [-1, 1].map(k => ({ x: s * FIELD.x, z: FIELD.cz + k * FIELD.goalW, r: 0.12 }))),
];

export const BALL_R = [0.12, 0.11];              // by sport
export const HOOPS = 0, SOCCER = 1;
export const MODES = {
  free: { label: 'Free Play', size: 0 }, '1v1': { label: '1v1', size: 1 }, '2v2': { label: '2v2', size: 2 }, '3v3': { label: '3v3', size: 3 }, '5v5': { label: '5v5', size: 5 },
  practice: { label: 'Shooting Practice', size: 0 },
};
export const ROOM_CAP = { free: 12, practice: 6, '1v1': 6, '2v2': 8, '3v3': 10, '5v5': 14 };
export const PERIODS = [{ n: 4, len: 60, tag: 'Q' }, { n: 2, len: 120, tag: 'H' }];
export const SHOT_CLOCK = 24;

export const BTN = { A: 1, B: 2, SPRINT: 4, SKILL: 8 };
export const ACT = { NONE: 0, AIM: 1, SHOT: 2, LAYUP: 3, DUNK: 4, PASS: 5, STEAL: 6, BLOCK: 7, CROSS: 8, CHARGE: 9, KICK: 10, SPASS: 11, TACKLE: 12, SKILL: 13, STUMBLE: 14, SAVE: 15, EMOTE: 20 };
export const EMOTES = ['wave', 'cheer', 'dance'];
export const DUR = { [ACT.SHOT]: .75, [ACT.LAYUP]: .95, [ACT.DUNK]: 1.15, [ACT.PASS]: .32, [ACT.STEAL]: .42, [ACT.BLOCK]: .85, [ACT.CROSS]: .42, [ACT.KICK]: .55, [ACT.SPASS]: .38, [ACT.TACKLE]: .85, [ACT.SKILL]: .6, [ACT.STUMBLE]: .8, [ACT.SAVE]: 1.0, [ACT.EMOTE]: 1.9, [ACT.EMOTE + 1]: 1.5, [ACT.EMOTE + 2]: 8.7 };
export const SHOT = { ideal: .52, perfect: .055, max: .9, takeoff: .24 };

export const PH = { FREE: 0, WAIT: 1, COUNT: 2, LIVE: 3, DEAD: 4, OVER: 5 };
export const EV = { BOUNCE: 1, RIM: 2, BOARD: 3, SWISH: 4, SCORE: 5, KICK: 6, POST: 7, STEAL: 8, BLOCK: 9, PASS: 10, WHISTLE: 11, NET: 12, CATCH: 13, RELEASE: 14, SAVE: 15, FOUL: 16, BUZZER: 17, DUNK: 18 };
export const venueOf = z => (z < 13.9 ? HOOPS : SOCCER);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
