// Opens one scene of the film and draws any moment of it.
import { Film } from './engine.js';
export async function open(W, H, id, opts = {}) {
  const film = new Film(W, H), mod = await import(`./scenes/${id}.js`), stage = await mod.default(film, opts);
  return { film, stage, canvas: film.o2d, dur: stage.dur, draw(t, n = 0) { return film.render(stage, t, n); } };
}
