// School Life — entry point. No loading screen: the account / main menu shows right
// away while the 3D school builds behind it.
import '@fontsource/luckiest-guy/latin-400.css';
import '@fontsource/fredoka/latin-400.css';
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import '@fontsource/patrick-hand/latin-400.css';
import './ui/style.css';

import { UI } from './ui/menus.js';
import { Creator } from './ui/creator.js';
import { AudioManager } from './core/audio.js';
import { AccountService } from './core/account.js';
import { Progress } from './core/progress.js';
import { Game } from './game/game.js';
import { defaultLook } from './config.js';

const params = new URLSearchParams(location.search);
const debug = {
  enabled: params.has('debug'),
  fixedRes: params.has('fixedres'),
  time: params.get('time'),
  noAnnounce: params.has('noannounce'),
};

async function loadFonts() {
  if (!document.fonts || !document.fonts.load) return;
  const faces = ['400 64px "Luckiest Guy"', '400 64px "Patrick Hand"', '400 32px Fredoka', '600 32px Fredoka', '700 32px Fredoka'];
  try {
    await Promise.race([Promise.all(faces.map((f) => document.fonts.load(f, 'SCHOOL LIFE 0123'))), new Promise((r) => setTimeout(r, 2500))]);
  } catch (e) {
    /* fonts are optional */
  }
}

function wantsFullscreen() {
  return matchMedia('(pointer: coarse)').matches && !matchMedia('(display-mode: standalone)').matches;
}

function goFullscreen() {
  const el = document.documentElement;
  if (!wantsFullscreen() || document.fullscreenElement || !el.requestFullscreen) return;
  try {
    const p = el.requestFullscreen({ navigationUI: 'hide' });
    if (p && p.catch) p.catch(() => {});
  } catch (e) {
    /* not supported */
  }
}

/** The theme song: embedded in the single-file version, otherwise audio/theme.mp3. */
function themeUrl() {
  const data = window.SL_THEME_DATA;
  if (typeof data === 'string' && data.length > 1000) {
    try {
      const bin = atob(data);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      window.SL_THEME_DATA = null;
      return URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
    } catch (e) {
      /* fall back to the file */
    }
  }
  return new URL('audio/theme.mp3', document.baseURI).toString();
}

async function boot() {
  const audio = new AudioManager();
  const account = new AccountService();
  const progress = new Progress(account);
  const ui = new UI({ audio, account });
  ui.build();
  const creatorUI = new Creator(document.getElementById('ui'), audio);
  audio.loadMusic(themeUrl());

  const canvas = document.getElementById('scene');
  const game = new Game({ canvas, ui, audio, account, progress, debug });
  window.__SL = { game, ui, audio, account, progress, ready: false };

  // Build the 3D school in the background (the menu is usable right away).
  const worldReady = (async () => {
    await loadFonts();
    try {
      await game.load((p, label) => ui.setWorldProgress(p, label));
    } catch (err) {
      console.error(err);
      ui.loadingError('Sorry! The school couldn\'t load on this device (' + (err && err.message ? err.message : 'graphics error') + ').');
      throw err;
    }
    game.setMode(game.mode === 'loading' ? 'menu' : game.mode);
    game.applySettings(ui.settings);
    game.start();
    ui.worldReady();
    window.__SL.ready = true;
  })();
  worldReady.catch(() => {});

  // Sound needs a tap first (browser rule): start the music on the first tap / key.
  let musicOn = false;
  ui.onFirstGesture(() => {
    audio.unlock();
    goFullscreen();
    if (ui.settings.music && !game.play) {
      audio.playMusic(1.6);
      musicOn = true;
    }
  });

  await account.init().catch(() => null);
  let user = account.user;
  if (!user) user = await ui.showAuth();
  await loadProgress(user);
  showMenu(user);

  async function loadProgress(u) {
    await progress.load(u);
    // settings live in your account now (device settings are the default)
    const st = { ...ui.settings, ...progress.settings };
    Object.assign(ui.settings, st);
    progress.data.settings = { ...st };
    game.applySettings(st);
  }

  function showMenu(u) {
    if (window.__SL.ready) game.setMode('menu');
    ui.showMenu(u);
    if (ui.settings.music && audio.ready) {
      audio.playMusic(1.6);
      musicOn = true;
    }
  }

  async function waitForWorld() {
    if (window.__SL.ready) return true;
    ui._waitingWorld = true;
    await ui.fadeOut('Getting your school ready…', Math.round(ui.worldProgress * 100) + '%');
    try {
      await worldReady;
    } catch (e) {
      ui._waitingWorld = false;
      await ui.fadeIn();
      return false;
    }
    ui._waitingWorld = false;
    return true;
  }

  ui.on('play', async () => {
    const save = progress.save;
    const grade = await ui.showGrade(save);
    if (!grade) return;
    if (!(await waitForWorld())) return;
    const cont = grade === 'continue' && save;
    audio.stopMusic(0.9);
    musicOn = false;
    if (!ui._waitingWorld) await ui.fadeOut(cont ? 'Back to school…' : 'Heading to class…', cont ? 'Day ' + save.day : grade + 'th Grade');
    ui.hideGrade();
    ui.hideMenu();
    await game.startPlaying(cont ? save.grade : grade, account.user, { save: cont ? save : null });
    await ui.fadeIn();
  });

  ui.on('character', async () => {
    const wasReady = window.__SL.ready;
    if (!(await waitForWorld())) return;
    const look = progress.look || defaultLook(account.user && account.user.gender);
    ui.hideMenu();
    game.openCreator(look);
    game.creator = creatorUI;
    creatorUI.spin = 0;
    creatorUI.onChange = (l) => game.avatar.setLook(l);
    if (!wasReady) await ui.fadeIn();
    const saved = await creatorUI.open(look);
    if (saved) {
      progress.setLook(saved);
      ui.toast('Your character is saved!', 'star');
    }
    game.creator = null;
    game.setMode('menu');
    ui.showMenu(account.user, { animate: false });
  });

  ui.on('settings', (st) => {
    progress.setSettings(st);
    game.applySettings(st);
    if (!game.play) {
      if (st.music && !musicOn && audio.ready) { audio.playMusic(0.8); musicOn = true; } else if (!st.music && musicOn) { audio.stopMusic(0.5); musicOn = false; }
    }
  });

  ui.on('signout', async () => {
    progress.flush(true);
    await account.logout();
    ui.hideMenu();
    audio.stopMusic(0.5);
    musicOn = false;
    const u = await ui.showAuth();
    await loadProgress(u);
    showMenu(u);
  });

  ui.on('mainmenu', async () => {
    await ui.fadeOut('');
    game.stopPlaying();
    showMenu(account.user);
    await ui.fadeIn();
  });

  ui.on('demoOver', async () => {
    const stats = { ...progress.stats };
    await ui.fadeOut('');
    game.stopPlaying();
    ui.showMenu(account.user, { animate: false });
    await ui.fadeIn();
    await ui.showThanks(stats);
    showMenu(account.user);
  });

  window.addEventListener('pagehide', () => {
    if (game.play) game.play.saveNow(true);
    else progress.flush(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.play) game.play.saveNow(true);
  });
}

function registerServiceWorker() {
  if (!import.meta.env.PROD) return;
  // Only pages that ship the app manifest (and sw.js next to it) install the offline worker.
  if (!document.querySelector('link[rel="manifest"]')) return;
  const secure = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!secure) return;
  window.addEventListener('load', () => {
    let sw;
    try {
      // Sandboxed frames can throw just for reading navigator.serviceWorker.
      sw = navigator.serviceWorker;
    } catch (e) {
      return;
    }
    if (!sw || typeof sw.register !== 'function') return;
    sw
      .register('./sw.js')
      .then((reg) => {
        const urls = performance
          .getEntriesByType('resource')
          .map((e) => e.name)
          .filter((u) => u.startsWith(location.origin) && !u.includes('/api/') && !u.endsWith('.mp3'));
        const sendList = (w) => w && w.postMessage({ type: 'cache', urls });
        if (reg.active) sendList(reg.active);
        else sw.ready.then((r) => sendList(r.active)).catch(() => {});
      })
      .catch(() => {});
  });
}

registerServiceWorker();
boot();
