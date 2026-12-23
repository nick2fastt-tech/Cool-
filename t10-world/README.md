# T10-World

An open world that does whatever you say. Say or type **T10** followed by anything, and it happens.

- Runs in a browser on PC and phones, and as an Android app.
- Real streets, hills, trees and buildings from open map data.
- 100,000 different people, 15 outfits, traffic, weather, and a day and night that follow New York time.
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
| Punch | click | fist button |
| Pick something | right click | tap it |
| First person | C | pinch in |
| Undo | Z | say "T10 undo" |

## Things to say

`T10 make a castle` · `T10 make it bigger` · `T10 make that building gold` · `T10 duplicate it 5 times` · `T10 remove that tree` · `T10 make it snow` · `T10 set the time to 6 am` · `T10 let me fly` · `T10 make everyone dance` · `T10 change my clothes to a red hoodie and black jeans` · `T10 make a roller coaster` · `T10 undo`

Sentences the game does not know by itself are handed to Claude when the page is opened as a Claude artifact. Everywhere else, the T10 icon shakes when it did not understand.

## Files

- `index.html`, `js/` – the game (three.js, no build step)
- `assets/` – models, people, map and textures made by the scripts in `tools/`
- `tools/` – Blender (`bpy`), map and texture scripts
- `tools/make_web.py OUT` – makes a copy for web hosts that only serve text and pictures
- `android/` – the Android app: `bash android/build.sh <build-tools> <android.jar> <out folder> <keystore>`

Credits and licences: [CREDITS.md](CREDITS.md)
