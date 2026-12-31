// Final picture: draws a scene frame by frame straight into video files of ten seconds each, so nothing is lost if it stops.
// node tools/film/render.mjs <scene[,scene...]> [--w 2560 --h 1440 --crf 15 --from 0 --to 1e9 --force 1 --dir build/film/out --q key=val --as <folder name>]
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { serve, LAUNCH, root, tidy, dropRast, quiet } from './server.mjs';
import { LIST } from './cuelist.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; }, W = +arg('w', 2560), H = +arg('h', 1440), CRF = +arg('crf', 15), A = +arg('from', 0) * 24, Z = +arg('to', 1e7) * 24, K = 240, base = path.resolve(root, arg('dir', 'build/film/out'));
const srv = await serve(), port = srv.address().port, fail = [];
for (const scene of process.argv[2].split(',')) {
  const dir = path.join(base, arg('as', scene)); fs.mkdirSync(dir, { recursive: true }); let b = null, p = null, n = 0; const open = async () => { b = await chromium.launch(LAUNCH); p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) console.log('error', m.text().slice(0, 400)); }); await p.goto(`http://127.0.0.1:${port}/film.html?render&w=${W}&h=${H}&scene=${scene}&${arg('q', '')}`); await quiet(p); await p.waitForFunction('window.ready || window.failed', null, { timeout: 280000 }); const f = await p.evaluate('window.failed'); if (f) throw new Error(f); await p.evaluate(() => { try { const f = window.film?.film ?? window.film; if (f?.nat) f.r?.forceContextLoss?.(); } catch { /* the drawing itself is done by the C++ renderer */ } }); tidy(); return Math.round((await p.evaluate('window.info')).dur * 24); };
  try {
    n = await open(); const note = path.join(dir, 'frames.txt'), was = fs.existsSync(note) ? +fs.readFileSync(note, 'utf8') : n; if (was !== n) { console.log(`${scene}: length changed ${was} -> ${n} frames, drawing it again`); for (const f of fs.readdirSync(dir)) fs.rmSync(path.join(dir, f)); } fs.writeFileSync(note, String(n)); console.log(`${scene}: ${n} frames (${(n / 24).toFixed(1)} s)`);
    for (let a = 0, tries = 0; a < n; a += K) {
      const z = Math.min(n, a + K), out = path.join(dir, `${String(a).padStart(6, '0')}.mkv`); if (z <= A || a >= Z || (fs.existsSync(out) && !arg('force'))) continue; const t0 = Date.now(), part = out + '.part.mkv';
      const cmd = `ffmpeg -loglevel error -y -f rawvideo -pix_fmt yuv420p -s ${W}x${H} -r 24 -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 -i - -an -c:v libx264 -preset veryfast -threads 3 -rc-lookahead 12 -crf ${CRF} -g 48 -bf 2 -pix_fmt yuv420p -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 ${part}`;
      try { await p.evaluate(([a, z, c]) => window.film.encode(a, z, c), [a, z, cmd]); fs.renameSync(part, out); tries = 0; console.log(`${scene} ${z}/${n}  ${((Date.now() - t0) / (z - a)).toFixed(0)} ms a frame  ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`); }
      catch (e) { console.log(`${scene} at ${a}: ${e.message.slice(0, 300)}`); if (++tries > 2) throw e; await b.close().catch(() => 0); await dropRast(); await open(); a -= K; }
    }
    if (W === 2560 && !arg('q') && !arg('as')) try { const r = await p.evaluate(LIST); fs.mkdirSync(path.join(root, 'build/film/cues'), { recursive: true }); fs.writeFileSync(path.join(root, 'build/film/cues', scene + '.json'), JSON.stringify(r)); } catch (e) { console.log(`${scene}: no cue list, ${e.message.slice(0, 200)}`); }
    console.log(`${scene} DONE`);
  } catch (e) { console.log(`${scene} FAILED ${e.message.slice(0, 1500)}`); fail.push(scene); process.exitCode = 1; } finally { await b?.close().catch(() => 0); await dropRast(); }
}
srv.close(); console.log(fail.length ? 'NOT DONE: ' + fail : 'ALL DONE');
