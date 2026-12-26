// Local file server for the film renderer. Also runs the light calculator for sets (POST /bake) and keeps the results.
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { once } from 'events';
import { execFile, execFileSync, spawn } from 'child_process';
import { fileURLToPath } from 'url';
import v8 from 'v8';
import vm from 'vm';
// give memory back at once: big light files would otherwise stay in memory for hours. The system library reads these two
// settings only when a program starts, so the tool starts itself again with them; the programs it starts do not get them.
const LEAN = { MALLOC_MMAP_THRESHOLD_: '16384', MALLOC_TRIM_THRESHOLD_: '65536' };
if (process.execve && !process.env.MALLOC_MMAP_THRESHOLD_) process.execve(process.execPath, [process.execPath, ...process.execArgv, ...process.argv.slice(1)], { ...process.env, ...LEAN });
const plainEnv = { ...process.env }; for (const k in LEAN) delete plainEnv[k];
v8.setFlagsFromString('--expose-gc'); const gc = vm.runInNewContext('gc'); export const tidy = () => { gc(); };

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.jpg': 'image/jpeg' };
const dir = path.join(root, 'build/film/bake'), baker = path.join(dir, 'baker'); fs.mkdirSync(dir, { recursive: true });
if (!fs.existsSync(baker)) await new Promise((r, j) => execFile('g++', ['-O3', '-march=native', '-ffast-math', '-pthread', path.join(root, 'tools/film/bake.cpp'), '-o', baker], (e) => (e ? j(e) : r())));
// the C++ film renderer: built when its source changes, one copy per server
const rsrc = path.join(root, 'tools/film/rast'), rbin = path.join(root, 'build/film/rast'); { const f = ['simd.h', 'shade.cpp', 'rast.cpp', 'lens.cpp'].map((x) => path.join(rsrc, x)).filter((x) => fs.existsSync(x)), nw = Math.max(...f.map((x) => fs.statSync(x).mtimeMs)); if (!fs.existsSync(rbin) || fs.statSync(rbin).mtimeMs < nw) { const t = `${rbin}.${process.pid}`, F = ['-std=c++20', '-O3', '-march=native', '-pthread', '-w']; execFileSync('bash', ['-c', `set -e; cd "${rsrc}"; for f in shade lens; do [ -f $f.cpp ] && g++ ${F.join(' ')} -ffast-math -c $f.cpp -o ${t}.$f.o & done; g++ ${F.join(' ')} -ffp-contract=off -c rast.cpp -o ${t}.rast.o; wait; g++ -pthread ${t}.*.o -o ${t}; rm ${t}.*.o; mv ${t} ${rbin}`], { stdio: 'inherit' }); } }
let rast = null; const startRast = () => (rast ??= new Promise((ok, no) => { const c = spawn(process.env.RAST_BIN ?? rbin, ['0', process.env.RAST_THREADS ?? '4'], { stdio: ['pipe', 'pipe', 'inherit'], env: plainEnv }); c.on('error', no); c.on('exit', (e, sg) => { rast = null; if (e || (sg && sg !== 'SIGTERM')) console.log('film renderer stopped', e, sg); }); c.stdout.once('data', (d) => ok({ port: +String(d).split(' ')[1], c })); }));
export const dropRast = async () => { const k = await rast?.catch(() => null); if (k) { const gone = new Promise((r) => k.c.once('exit', r)); k.c.kill(); await gone; } rast = null; };
const jobs = new Map();
let rn = 0;
// the scene for the light calculator goes straight to disk, so that it never fills the memory
async function receive(q, name) { const tmp = path.join(dir, `${name}.${process.pid}.${++rn}`), h = crypto.createHash('sha1'), w = fs.createWriteStream(tmp + '.in'); for await (const d of q) { h.update(d); if (!w.write(d)) await once(w, 'drain'); } await new Promise((r, no) => { w.on('error', no); w.end(r); }); return { tmp, id: h.digest('hex').slice(0, 16) }; }
function bake(name, { tmp, id }) {
  const out = path.join(dir, `${name}.${id}.light`), drop = () => fs.rmSync(tmp + '.in', { force: true }); if (fs.existsSync(out)) { drop(); return Promise.resolve(out); } if (jobs.has(out)) { drop(); return jobs.get(out); }
  const p = new Promise((res, rej) => execFile(baker, [tmp + '.in', tmp + '.out'], (e, so, se) => { drop(); if (e) return rej(new Error(e.message + se)); fs.renameSync(tmp + '.out', out); console.log(`light for ${name}: ${so.trim()}`); res(out); })); jobs.set(out, p); return p;
}
export function serve(port) {
  const srv = http.createServer(async (q, s) => {
    const u = new URL(q.url, 'http://x');
    if (q.method === 'POST' && u.pathname === '/bake') { try { const nm = u.searchParams.get('name').replace(/[^\w-]/g, ''), f = await bake(nm, await receive(q, nm)); s.writeHead(200, { 'Content-Type': 'application/octet-stream' }); fs.createReadStream(f).pipe(s); } catch (e) { s.writeHead(500); s.end(e.message); } return; }
    if (u.pathname === '/rast') { try { const k = await startRast(); s.writeHead(200, { 'Content-Type': 'application/json' }); s.end(JSON.stringify({ port: k.port })); } catch (e) { s.writeHead(500); s.end(e.message); } return; }
    const p = path.join(root, decodeURIComponent(u.pathname)); if (!p.startsWith(root)) { s.writeHead(403); s.end(); return; }
    fs.readFile(p, (e, d) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d); });
  });
  srv.on('close', () => rast?.then((k) => k.c.kill()));
  return new Promise((r) => srv.listen(port ?? 0, '127.0.0.1', () => r(srv)));
}
// Chromium drawing through the fast software driver
export const LAUNCH = { args: ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb', '--js-flags=--expose-gc'], env: { ...plainEnv, LIBGL_ALWAYS_SOFTWARE: '1', GALLIUM_DRIVER: 'llvmpipe', LP_NUM_THREADS: process.env.LP_NUM_THREADS ?? '4' } };

// the browser driver keeps a copy of everything a page sends (hundreds of megabytes of scene data): switch that off
export const quiet = async (p) => { try { await p._connection.toImpl(p).delegate._mainFrameSession._client.send('Network.disable'); } catch (e) { console.log('network copies stay on:', e.message.slice(0, 120)); } };
