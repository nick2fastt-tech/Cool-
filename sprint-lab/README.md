# Sprint Lab

A 3D sprinting game. Tap left and right to run, hold a cadence of 5.0 steps a second, and
beat seven bots over 60, 100, 150, 200, 300 or 400 m in a night stadium. Between races,
edit three racers: power and stamina, body, running technique, live sliders for arms,
knees, head and hips, and a full kit editor.

- **Tap** the left and right halves of the screen, or the arrow keys, or A and D.
- **5.0** is the best cadence. Slower wastes top speed; faster burns energy. Holding it wins.
- **Power and Stamina** share 100 points and start at 50/50. Everyone starts at 5'10".
- **Long legs** (1 win) and **Tall build** (3 wins) are legendary bodies, and yours only.
- The bots get quicker for your first 12 wins. The movement sliders change how you look
  running, never how fast you are.

**To use it, open `../sprint-lab.html`.** It is one self-contained file: no server, no
downloads. Builds, wins and bests are kept in the browser's local storage.

## Working on it

```
npm install
npm test        # race rules and balance, the oval, running motion, saving
npm run build   # writes ../sprint-lab.html
npm run bake    # re-sculpts the athlete: athlete.bin, and athlete-lite.bin for the bots
```

`bake` is only needed after changing `tools/athlete-sdf.mjs` or the skeleton in `rig.js`.

## Where things are

| Folder | What it does |
| --- | --- |
| `src/state/buildStore.js` | The three builds: select, edit, rename, duplicate, save, reset, undo |
| `src/animation/settings.js` | Every slider: its real-world range, and where each technique starts it |
| `src/animation/technique.js` | Turns a build into motion parameters |
| `src/animation/gait.js` | The running motion: a pure function of technique, effort and stride position |
| `src/animation/animator.js` | The single clock; blends changes and drives the skeleton |
| `src/race/runner.js` | Taps in, speed out: cadence, energy, stumbles. Bots and player use the same rules |
| `src/race/race.js` | Ready, Set, Go, false starts and the finishing order |
| `src/race/rivals.js` | The seven bots, and how good they are after so many wins |
| `src/race/oval.js` | Where every metre of every lane is |
| `src/state/career.js` | Wins, bests and unlocked bodies |
| `src/character/` | Skeleton, skinned mesh, cel shading and kit designs |
| `src/scene/` | The stadium, the editing studio, cameras, and `crew.js`, which moves the runners |
| `src/ui/` | Menu, race display and tap pads, results, sound, editing panels |

## Using a build in another game

```js
import { BuildStore } from './src/state/buildStore.js';
import { resolveTechnique } from './src/animation/technique.js';
import { Animator } from './src/animation/animator.js';
import { Athlete } from './src/character/athlete.js';
import { bodyById } from './src/data/bodies.js';

const build = new BuildStore(localStorage).active;
const athlete = new Athlete();
athlete.setAppearance(build.appearance);
athlete.setBody(bodyById[build.body]);
const animator = new Animator(athlete, resolveTechnique(build));
animator.setMode('sprint');
scene.add(athlete.root);
// each frame: metres = animator.update(deltaSeconds)
```

The mesh is imported as a binary file, so the bundler needs a loader for `.bin` (see
`tools/build.mjs`), and the scene needs one directional light (see `src/scene/stage.js`).

`update` returns how far the planted foot pushed the ground back. Move the athlete, or
the track, by exactly that much and the feet never slide.

A build is plain JSON:

```js
{
  name, type,                                    // 'standard' | 'power' | 'smooth'
  stats: { power, stamina },                     // always add up to 100
  body,                                          // 'classic' | 'long' | 'tall'
  arms:  { range, speed, bend, sync, style },    // sliders are 0-100
  knees: { height, drive, recovery, sync, style },
  head:  { tilt, stability, rotation, bob },
  hips:  { rotation, stability, range, drive, torso },
  appearance: { skin, hair, top, bottom, design, shoes, shirtColor, … },
}
```
