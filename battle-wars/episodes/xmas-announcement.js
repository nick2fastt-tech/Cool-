// BATTLE WARS - Christmas Short Film announcement (33.6 s). The team talks straight to the viewers.
// This file holds the script and timing; the acting and cameras live in src/hd/xmas.js.
export const META = { id: 'xmas-announcement', title: 'Battle Wars - Christmas Short Film Announcement', file: 'Battle_Wars_Christmas_Short_Film_Announcement', engine: 'hd' };

// shot starts (seconds). Music runs at 120 bpm, so whole seconds are strong beats.
export const SHOTS = { open: 0, aaron: 1.75, flare: 4.75, eric: 7.35, leon: 9.95, big: 13.62, greg: 17.5, gift: 20.3, hit: 22.7, wave: 25.2, title: 28.1, end: 33.6 };
export const HIT = { tap1: 2.42, tap2: 2.62, flame: 5.45, land: 7.86, snap: 10.75, unfreeze: 13.42, jump: 14.0, star: 14.5, touch: 14.62, plop: 18.5, lid: 21.95, ball: 23.0, throwT: 27.62, splat: 28.0, battle: 28.75, wars: 29.0, sub: 30.0, banner: 30.75, thumb: 32.0 };
export const LINES = [
  ['aaron', 2.8, 3.55, 'Hey! You!'], ['aaron', 3.6, 4.7, 'Yeah, YOU, watching this!'],
  ['flare', 4.95, 6.05, 'Make it quick, Aaron.'], ['flare', 6.1, 7.28, "It's FREEZING!"],
  ['eric', 7.95, 9.85, "We've got a HUGE announcement!"],
  ['leon', 11.0, 13.4, "This season, we're bringing you something special..."],
  ['everyone', 14.05, 17.3, 'A BATTLE WARS CHRISTMAS SHORT FILM!'],
  ['greg', 17.75, 19.05, 'There will be snow.'], ['greg', 19.15, 20.2, 'And presents.'],
  ['eric', 20.45, 22.6, 'And maybe a LITTLE bit of trouble...'],
  ['greg', 23.65, 25.1, '...Who threw that?'],
  ['aaron', 25.35, 26.65, "You don't want to miss it!"], ['everyone', 26.72, 27.95, 'MERRY CHRISTMAS!'],
];

export function buildEpisode() {
  const captions = LINES.map(([who, t0, t1, text]) => ({ who, t0, t1, text }));
  const sfx = [], s = (name, t, g = 1, pan = 0, o = {}) => sfx.push({ name, t, g, pan, ...o }), H = HIT;
  s('wind', 0, 0.5, 0, { dur: 33.6 }); s('swoop', 0.15, 0.55, 0, { dur: 1.5 }); s('sparkle', 0.2, 0.5, 0.3);
  s('popup', 1.8, 0.7); s('tap', H.tap1, 0.95, 0.1); s('tap', H.tap2, 0.95, 0.1); s('whooshS', 3.62, 0.5, 0.1);
  s('shiver', 4.85, 0.45, 0, { dur: 0.6 }); s('ignite', H.flame, 0.9, -0.2); s('fire', H.flame + 0.1, 0.55, -0.2, { dur: 1.75 });
  s('whoosh', 7.38, 0.75, -0.5); s('snowLand', H.land, 0.95); s('whooshS', 8.55, 0.45);
  s('steps', 10.0, 0.5, 0, { n: 2, gap: 0.3 }); s('snap', H.snap, 1); s('timeStop', H.snap + 0.02, 0.95); s('field', H.snap + 0.3, 0.5, 0, { dur: 2.4 }); s('ting', 12.55, 0.7, -0.15); s('timeGo', H.unfreeze - 0.35, 0.85);
  s('crouch', 13.68, 0.5); s('boom', H.jump, 1); s('ignite', H.jump, 0.7, -0.45); s('zap', H.jump + 0.04, 0.8); s('roar', H.jump + 0.12, 0.55, -0.7); s('lightsRise', H.jump, 0.8, 0.35); s('starHit', H.star, 1, 0.3); s('snowLand', H.touch, 0.9); s('zap', 15.35, 0.45); s('fire', H.jump + 0.1, 0.4, -0.45, { dur: 3.2 });
  for (const [t, p, g] of [[14.55, -0.6, 0.6], [15.0, 0.5, 0.55], [15.5, -0.2, 0.6], [15.95, 0.7, 0.5], [16.45, -0.7, 0.5], [16.9, 0.2, 0.5]]) s('firework', t, g, p);
  s('sparkler', 14.7, 0.3, 0.7, { dur: 2.7 }); s('jingle', 14.0, 0.6, 0, { dur: 3.2 });
  s('plop', H.plop, 0.95); s('blinkS', 18.95, 0.35);
  for (const t of [20.5, 20.68, 20.86, 21.3, 21.46]) s('shake', t, 0.7, 0.05); s('growl', 21.55, 0.6, 0.05); s('lid', H.lid, 0.75); s('sparkle', H.lid + 0.05, 0.5);
  s('throwW', H.ball - 0.32, 0.6, 0.6); s('splat', H.ball, 1, 0.1); s('blinkS', 23.45, 0.4); s('whistle', 24.05, 0.4, -0.45); s('snowDrop', 24.5, 0.4, 0.1);
  s('jingle', 26.7, 0.5, 0, { dur: 1.2 }); s('throwW', H.throwT, 0.8, 0.35); s('splatBig', H.splat, 1.05); s('slide', 28.2, 0.5, 0, { dur: 0.7 });
  s('slam', H.battle, 0.95, -0.15); s('slam', H.wars, 1, 0.15); s('starHit', H.sub, 0.8); s('sparkle', H.sub + 0.05, 0.6); s('ribbon', H.banner, 0.7); s('popup', H.thumb - 0.15, 0.6, 0.4); s('ting', H.thumb + 0.12, 0.7, 0.4);
  for (const [t, p] of [[30.1, -0.5], [30.8, 0.5], [31.6, -0.3], [32.3, 0.55]]) s('firework', t, 0.4, p);
  for (const [who, t0] of LINES) s('cap', t0, 0.3, 0, { who });
  return { duration: SHOTS.end, captions, sfx, music: [{ style: 'xmas', t0: 0, t1: SHOTS.end }] };
}
