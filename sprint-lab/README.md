# Sprint Lab

A 3D sprinter builder: three build slots, three running techniques, live sliders for
arms, knees, head and hips, and a full kit editor. Pick a race distance to run the
current build alone against the clock.

**To use it, open `../sprint-lab.html`.** It is one self-contained file: no server, no
downloads. Builds are kept in the browser's local storage.

## Working on it

```
npm install
npm test        # planted feet, joint limits, smoothness, build slots, race times
npm run build   # writes ../sprint-lab.html
npm run bake    # re-sculpts the athlete into src/character/athlete.bin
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
| `src/animation/testRun.js` | Runs one race distance: blocks, acceleration, fade, splits |
| `src/character/` | Skeleton, skinned mesh, cel shading and kit designs |
| `src/scene/` | Camera, track, lighting |
| `src/ui/` | Panels |

## Using a build in another game

```js
import { BuildStore } from './src/state/buildStore.js';
import { resolveTechnique } from './src/animation/technique.js';
import { Animator } from './src/animation/animator.js';
import { Athlete } from './src/character/athlete.js';

const build = new BuildStore(localStorage).active;
const athlete = new Athlete();
athlete.setAppearance(build.appearance);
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
  arms:  { range, speed, bend, sync, style },    // sliders are 0-100
  knees: { height, drive, recovery, sync, style },
  head:  { tilt, stability, rotation, bob },
  hips:  { rotation, stability, range, drive, torso },
  appearance: { skin, hair, top, bottom, design, shoes, shirtColor, … },
}
```
