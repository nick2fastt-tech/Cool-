// Opens one scene of the film and draws any moment of it.
import { Film } from './engine.js';
import { Native } from './native.js';
import { G } from './cine.js';
export async function open(W, H, id, opts = {}) {
  const film = new Film(W, H); if (opts.gl !== '1') { const q = await fetch('/rast').then((r) => (r.ok ? r.json() : null)).catch(() => null); if (q) { film.nat = new Native(film, `http://127.0.0.1:${q.port}`); G.fast = true; } } const mod = await import(`./scenes/${id}.js`), stage = await mod.default(film, opts);
  return { film, stage, canvas: film.o2d, dur: stage.dur, draw(t, n = 0) { return film.render(stage, t, n); } };
}
