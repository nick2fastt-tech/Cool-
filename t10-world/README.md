# T10-World

An open world that does whatever you say. Say or type **T10** followed by anything, and it happens.

- Runs in a browser on PC and phones, and as an Android app.
- Real streets, hills, trees and buildings from open map data.
- 100,000 different people with feet in real sizes, 30 outfits and beach clothes that move with the wind and the legs, traffic, weather, and a day and night that follow New York time.
- Every building opens: apartments with furniture and neighbours who take their shoes and socks off at home, stairs and lifts, shops with goods.
- Five city buses on four routes that stop, open their doors and take you along. After ten to twelve stops the driver walks to a bathroom and comes back. A bus you call is there in about 20 seconds: traffic lights turn green for it.
- Falls, crashes, explosions and blood come from one physics engine: people go limp with joints that bend only as far as real ones, they can be dragged by an arm, things tumble and stack. Blood flies in drops, splashes, runs down walls and hills, spreads in pools, dries, and sticks to shoes.
- Every wound looks like what made it: a small hole where a bullet goes in and a torn star where it comes out, long scratches, bites with teeth marks and flesh hanging in strips, cuts that drip, bruises. They sit on skin and cloth and stay there.
- Arms, legs, heads and eyes can come off, wounds bleed and spurt with the heartbeat exactly where they are, and there are 21 ways to die.
- Run near a zombie and it comes after you: it leaps, catches an arm, pulls you back and eats the arm. Hit it, pull away, jump or shoot to get free. With five or more, two hold and eat the arms, two go for the legs, and one opens the stomach from behind. People on the street get the same.
- The dead look dead: pale dry skin with real vein branches under it, cracked pale lips, single brown teeth, sunken cloudy eyes. They have weight: they bump, stumble, topple and beat against doors.
- The dead: an illness with fever, coughing and pale skin that spreads from person to person. Zombies bite right on the skin and pull until it tears, keep apart from each other while they eat, and somebody they leave behind stands up again 15 to 25 minutes later. There are three ways to wake up: arms and neck jitter, the eyes open, it growls and gets up slowly; the whole body jolts, the eyes snap open and the neck cracks; or one hand claws at the ground and it gets up in jerks. While it wakes and gets up it keeps its eyes on the closest living person, then it stands there, stares, turns and comes. Ten different ways to walk, made from recorded movement (`tools/build_walks.py`), one for each: rolling its back, dragging a leg, both arms out, one dead arm, falling onto the good leg, bent double, low with claws in front, hanging to one side, staggering, and stiff in jerks. People have real eyelids: they blink, and the dead lie there with closed eyes. After ten to twelve minutes a sick person walks tired, in three different ways. The dead eat in eight poses: kneeling, flat on both knees, or lying across the body.
- A bullet at the head grazes it, goes through, or takes part of the face or the skull. People who bleed get dizzy, vomit, sink to their knees and pass out; they die only when all their blood is gone.
- Police on the street with vest, belt, pistol and taser: they shoot the dead and use the taser on people who fight.
- 21 creatures: aliens, bigfoot, yeti, werewolf, mothman, trolls and more. They fight back, get hurt and never turn.
- 69 guns, from a pistol to a snowball gun, and food, tools and furniture you can use with your hands.
- An avatar editor: say `T10 avatar editor` and pick clothes, colors, shoes, height, skin color and a name in a grey studio. T10 says how it looks.
- A picture like from a camera: light that glows, sun rays, soft shadows, and windows, cars and wet streets that mirror the real street around them. It gets as sharp as the phone can take at 60 pictures a second, up to 2560 pixels wide.
- Play together: say `T10 I wanna join a server` and you stand next to somebody who is playing right now. Everybody sees live what the others make, change and do. Up to five players are in one world; the sixth lands in the next one. Players cannot hurt each other. There is no chat and no account; say `T10 nobody can join me` to switch it off.
- More than a thousand T10 commands: [COMMANDS.md](COMMANDS.md).
- Make, change, copy, move and remove anything. Progress saves by itself.

## Play

Open `index.html` through any web server, for example:

```
cd t10-world
python3 -m http.server 8000
```

then visit `http://localhost:8000`. Tap the title to enter.

| | PC | Phone |
|---|---|---|
| Walk / run | WASD, Shift | left side of the screen |
| Look | mouse | drag the right side |
| Jump / fly up | Space | arrow button |
| Talk to T10 | V, or click the T10 icon | tap the T10 icon |
| Type to T10 | T | tap the T10 icon twice |
| Get in or out | F | hand button |
| Use, eat, fight, shoot | click | fist button |
| Look down the gun | right button | |
| Next gun / put down | 1 to 9 / G | swap button |
| Reload | R | by itself |
| Walk onto a bus | walk through its doors | walk through its doors |
| Pick something | right click | tap it |
| First person | C | pinch in |
| Undo | Z | say "T10 undo" |

## Things to say

`T10 make a castle` · `T10 make it bigger` · `T10 make that building gold` · `T10 duplicate it 5 times` · `T10 remove that tree` · `T10 make it snow` · `T10 set the time to 6 am` · `T10 let me fly` · `T10 make everyone dance` · `T10 change my clothes to a red hoodie and black jeans` · `T10 make a roller coaster` · `T10 give me a rocket launcher` · `T10 take me to a pizza place` · `T10 call a bus` · `T10 start a snowball fight` · `T10 spell HELLO with basketballs` · `T10 undo`

The long list: [COMMANDS.md](COMMANDS.md)

Sentences the game does not know by itself are handed to Claude when the page is opened as a Claude artifact. Everywhere else, the T10 icon shakes when it did not understand.

## Files

- `index.html`, `js/` – the game (three.js, no build step)
  - people: `humans.js`, `folk.js`, `npcs.js`, `ragdoll.js`, `poses.js`, clothes that move `cloth.js` (made by `tools/wear.py`, then `tools/lining.py`), feet and shoes `feet.js`, `barefoot.js`, `relax.js` (made by `tools/feet.py`) · wounds, sickness and creatures: `gore.js`, `undead.js`, `grab.js` (an arm caught, a whole crowd), `fever.js` (from the first chill to the last breath), `dead.js` (what the dead look like, veins made by `tools/make_veins.py`), `wake.js`, `dark.js` (made by `tools/build_creatures.py`), `wounds.js` (holes, scratches, bites on skin and cloth) · physics: `phys.js`, `rigid.js`, `solids.js`, `weight.js` (pushes, blows, bumps) · guns and hands: `arms.js`, `armory.js`, `guns.js`, `hands.js`
  - buildings: `buildings.js`, `near.js`, `streets.js`, `plan.js`, `rooms.js`, `roommesh.js`, `home.js` · cars and buses: `traffic.js`, `bus.js`, `breaks.js` (the driver's break), `tires.js`, `carface.js` (lamps, grilles, plates) · the picture: `lite.js`, `shade.js`, `lens.js` (glow, film colors, sharpness), `mirror.js` (reflections), `pace.js` (always on time)
  - you and others: `avatar.js` (the editor), `share.js` (what the others made), `net.js` (playing together: public MQTT relays, or the meeting room of a Claude artifact)
  - T10: `words.js`, `t10.js`, `talk.js` (small talk, answered out loud), `edit.js`, `power.js`, `power2.js`, `scenes.js` · things it can make: `lib.js`, `lib2.js`, `lib3.js`, `more.js` · music: `tunes.js` · Christmas: `xmas.js`
- `assets/` – models, people, map and textures made by the scripts in `tools/`
- `tools/` – Blender (`bpy`), map and texture scripts
  - buses: `build_bus.py` makes the bus, `build_routes.py` the four routes (run it before `bus_sweep.js`, which keeps parked cars and trees out of their way)
- `tools/make_web.py OUT` – makes a copy for web hosts that only serve text and pictures
- `android/` – the Android app: `bash android/build.sh <build-tools> <android.jar> <out folder> <keystore>`

Credits and licences: [CREDITS.md](CREDITS.md)
