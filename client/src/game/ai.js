// The AI people of the demo: who they are, which servers they are on, and which of them are your friends.
// None of them are real, and every screen that names one says "AI".
import { MODES, HOOPS, SOCCER } from '../../../shared/constants.js'; import { randomLook } from '../../../shared/look.js'; import { store } from '../ui/dom.js';
const NAMES = 'Ace Blaze Cruz Dash Echo Flint Gale Hawk Indy Jett Koda Luna Milo Nova Onyx Pax Quinn Remy Sage Tova Uma Vex Wren Zuri Arlo Bex Cleo Dov Esme Finn Gia Hugo Iris Juno Kai Lark Mika Nico Opal Pip Rio Skye Taj Umi Vera Wade Xio Yara Zane Asha Beau Cass Dex Ember Fitz Goldie Huck Ines Jax Kit Lux Mars Neve Otis Pearl Rook Sol Tate Usha Vance Willa York Zola Bodhi Coco Duke Etta Fern Amara Ajax Birdie Boone Cairo Cedar Clio Cove Dara Dune Eden Ezra Faye Frost Gus Hana Hollis Imani Inez Ivo Jaya Jonah Kaya Keanu Kofi Lana Leif Lennox Lior Mabel Magnus Maeve Miro Nala Nash Noor Odin Olive Orla Pablo Petra Piper Quill Ravi Reef Roux Ruby Saffi Sami Senna Shiloh Soren Storm Suri Tariq Teo Thea Tilda Tomas Ula Uri Vega Vito Willow Xander Yuki Yusuf Zadie Zeke Zion'.split(' ');
const STYLES = ['Sharpshooter', 'Dunks everything', 'Passes first', 'Lockdown defender', 'All about soccer', 'Plays both sports', 'Free kick fan', 'Never stops running'];
const LINES = { hello: ['Yo {n}!', 'Hey {n}, good to see you.', '{n} is here. Let’s play.', 'Finally! Ready when you are.'], nice: ['Clean, {n}!', 'Okay, I see you!', 'That was smooth.', 'Do that again!'], score: ['Nice one, {n}!', 'Bucket!', 'Too easy.', 'You’re heating up!'], goal: ['What a goal!', 'Top corner!', 'Keeper had no chance.'], field: ['On my way to the field.', 'Soccer? Let’s go.'], gym: ['Heading to the gym.', 'Hoops it is.'], pass: ['Got you!', 'Here you go.', 'Catch!'], none: ['Nobody has the ball right now.', 'I don’t have it!'], gg: ['Good game!', 'GG, {n}.', 'Run it back?'], bad: ['All good.', 'Shake it off.', 'Next one.'], came: ['Thanks for the invite, {n}!', 'I’m here. Who needs a player?', 'Made it. Let’s go, {n}.'] };
/** What you can say to them. `ask` makes them do something. */
export const SAY = [{ t: 'Pass!', ask: 'pass' }, { t: 'Come to the gym!', ask: 'gym' }, { t: 'Come to the field!', ask: 'field' }, { t: 'Nice shot!', re: 'nice' }, { t: 'Good game!', re: 'gg' }, { t: 'My bad', re: 'bad' }, { t: 'Hello!', re: 'hello' }];
export const person = i => ({ id: i, name: NAMES[i % NAMES.length], look: randomLook(i * 13 + 5), style: STYLES[i * 7 % STYLES.length] }), PEOPLE = NAMES.length;
const rnd = s => () => { let t = s += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const PLACES = [['Rooftop Run', 'Baseline', 'Corner Courts', 'Night Shift', 'Concrete Club', 'Tip-Off'], ['Golden Goal', 'Sunset Pitch', 'Top Corner', 'Halftime', 'Long Shadows', 'Extra Time']];
export const MIN = 4, MAX = 20;
/** Everyone who has to be on court for a mode to work, counting you and the goalkeepers. */
export const need = (sport, mode) => Math.max(MIN, MODES[mode].size * 2 + (sport === SOCCER && MODES[mode].size ? 2 : 0));

export class AIWorld {
  constructor() { const s = store.get('aifriends', null); this.friends = Array.isArray(s) ? s.filter(i => Number.isInteger(i) && i >= 0 && i < PEOPLE).slice(0, 40) : [11, 0, 13, 10]; this.seed = Math.random() * 1e9 | 0; this.build(); this.t = performance.now(); }
  /** Twelve servers, six per sport. A person is only ever on one of them. */
  build() {
    const r = rnd(this.seed), ids = [...Array(PEOPLE).keys()].map(i => [r(), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]); this.servers = []; const modes = ['free', '3v3', '5v5', '2v2', 'free', '1v1']; let k = 0;
    for (const sport of [HOOPS, SOCCER]) modes.forEach((mode, i) => { const lo = need(sport, mode); this.servers.push({ id: sport * 10 + i, sport, mode, name: PLACES[sport][i], want: Math.min(MAX - 1, lo + Math.floor(r() * (MAX - lo))), who: [] }); });
    // friends are dealt out first so there is always somebody you know to play with
    const fr = this.friends.filter((_, i) => i % 4 !== 3), order = [...fr, ...ids.filter(i => !this.friends.includes(i))]; let left = order.length; const total = this.servers.reduce((a, s) => a + s.want, 0), cut = Math.min(1, left / total); for (const s of this.servers) s.want = Math.max(need(s.sport, s.mode), Math.floor(s.want * cut)); const big = [...this.servers].sort((a, b) => b.want - a.want);
    for (const id of order) { for (let n = 0; n < big.length; n++) { const s = big[k++ % big.length]; if (s.who.length < s.want) { s.who.push(id); break; } } } for (const s of this.servers) for (let j = 0; s.who.length < need(s.sport, s.mode); j++) { const id = ids[(j + s.id * 7) % ids.length]; if (!s.who.includes(id) && !this.friends.includes(id)) s.who.push(id); }
  }
  /** people come and go while you look at the list */
  tick() { const n = performance.now(); if (n - this.t < 7000) return false; this.t = n; const s = this.servers[Math.random() * this.servers.length | 0], here = new Set(this.servers.flatMap(q => q.who)), out = [...Array(PEOPLE).keys()].filter(i => !here.has(i)); if (Math.random() < .5 && s.who.length < MAX - 1 && out.length) s.who.push(out[Math.random() * out.length | 0]); else if (s.who.length > need(s.sport, s.mode)) { const i = s.who.findLastIndex(id => !this.friends.includes(id)); if (i >= 0) s.who.splice(i, 1); } return true; }
  count() { return new Set(this.servers.flatMap(s => s.who)).size; }
  where(id) { return this.servers.find(s => s.who.includes(id)) ?? null; }
  is(id) { return this.friends.includes(id); }
  save() { store.set('aifriends', this.friends); }
  add(id) { if (!this.is(id)) { this.friends.push(id); this.save(); } } remove(id) { this.friends = this.friends.filter(i => i !== id); this.save(); }
  /** three people you do not know yet */
  suggest(n = 4) { const r = rnd(this.seed + this.friends.length), l = [...Array(PEOPLE).keys()].filter(i => !this.is(i)); return l.map(i => [r(), i]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]); }
  best(sport, mode) { const l = this.servers.filter(s => s.sport === sport && s.mode === mode && s.who.length < MAX), f = s => s.who.filter(i => this.is(i)).length * 5 + s.who.length; return l.sort((a, b) => f(b) - f(a))[0] ?? null; }
  /** your own server: chosen friends first, then whoever is around */
  own(sport, mode, size, friends, host) { const r = rnd(Math.random() * 1e9 | 0), rest = [...Array(PEOPLE).keys()].filter(i => !friends.includes(i) && !this.is(i)).map(i => [r(), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]); return { id: -1, sport, mode, name: `${host}’s server`, mine: true, who: [...friends, ...rest].slice(0, Math.max(size, need(sport, mode)) - 1) }; }
}
export const line = (k, name) => { const l = LINES[k]; return l[Math.random() * l.length | 0].replace('{n}', name); };
