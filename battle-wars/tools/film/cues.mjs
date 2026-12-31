// Writes down everything a scene wants to be heard, without drawing it: voices, effects, music and room sound, with
// their times and where in the picture they come from. node tools/film/cues.mjs <scene[,scene]>  ->  build/film/cues/<scene>.json
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { serve, LAUNCH, quiet, root } from './server.mjs';
import { LIST } from './cuelist.mjs';
const { chromium } = createRequire(import.meta.url)('playwright'), dir = path.join(root, 'build/film/cues'); fs.mkdirSync(dir, { recursive: true });
const srv = await serve(), b = await chromium.launch(LAUNCH);
for (const id of process.argv[2].split(',')) {
  const p = await b.newPage(), out = []; p.on('pageerror', (e) => out.push('PAGE ERROR ' + e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/film.html?render&w=320&h=180&scene=${id}&${process.argv[3] ?? ""}`); await quiet(p); await p.waitForFunction('window.ready || window.failed', null, { timeout: 200000 }).catch((e) => out.push(e.message));
  const r = await p.evaluate(LIST).catch((e) => (out.push(e.message), null));
  if (r) { fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify(r)); console.log(`${id}: ${r.dur.toFixed(2)} s, ${r.voice.length} voices, ${r.cues.length} cues, ${r.cuts.length} shots`); } if (out.length) console.log(id, out.join('\n').slice(0, 1500)); await p.close();
}
await b.close(); srv.close(); process.exit(0);
