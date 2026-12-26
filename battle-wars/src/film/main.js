// Opens one scene of the film and draws any moment of it.
import { Film } from './engine.js';
import { Native } from './native.js';
import { G } from './cine.js';
export async function open(W, H, id, opts = {}) {
  const film = new Film(W, H); if (opts.gl !== '1') { const q = await fetch('/rast').then((r) => (r.ok ? r.json() : null)).catch(() => null); if (q) { film.nat = new Native(film, `http://127.0.0.1:${q.port}`); G.fast = true; } } const mod = await import(`./scenes/${id}.js`), stage = await mod.default(film, opts); if (film.nat) { film.scene.updateMatrixWorld(true); await film.nat.warm(film.scene); }
  return { film, stage, canvas: film.o2d, dur: stage.dur, draw(t, n = 0) { return film.render(stage, t, n); },
    // frames f0 .. f1-1 straight into a video file
    async encode(f0, f1, cmd) { const R = film.nat, b = new TextEncoder().encode(cmd); R.cmd.begin(21).u(b.length).ba(b).end(); for (let f = f0; f < f1; f++) { await film.renderFast(stage, f / 24, 0, true); window.at = f + 1; } await film.vq; film.vq = null; R.cmd.begin(23).end(); await R.flush(); return f1 - f0; } };
}
