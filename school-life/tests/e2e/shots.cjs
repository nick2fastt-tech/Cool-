// README screenshots (phone landscape, 2x). Fails if the page logs any error or warning.
// Usage: node tests/e2e/shots.cjs [baseUrl] [outDir] [name...]
const path = require('path');
const { launch, url, checker, finish } = require('./helpers.cjs');

const base = process.argv[2] || 'http://localhost:5173/';
const outDir = process.argv[3] || path.resolve(__dirname, '../../screenshots');
const only = new Set(process.argv.slice(4));
const want = (k) => only.size === 0 || only.has(k);

(async () => {
  const { browser, page, problems } = await launch({ width: 844, height: 390, dpr: 2 });
  const { fails } = checker();
  const shot = async (name) => {
    if (!want(name)) return;
    await page.screenshot({ path: path.join(outDir, name + '.jpg'), type: 'jpeg', quality: 80 });
    console.log('saved', name);
  };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const clearToasts = () => ev(() => { const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
  const play = async (grade, h, m, look = null) => {
    await ev(async ([grade, h, m, look]) => {
      for (const id of ['screen-menu', 'menuShade', 'screen-grade']) document.getElementById(id).classList.add('hidden');
      const G = window.__SL.game;
      if (look) window.__SL.progress.data.look = look;
      G.startMinutes = h * 60 + m;
      await G.startPlaying(grade, window.__SL.account.user);
    }, [grade, h, m, look]);
    await clearToasts();
  };
  const view = (x, z, yaw, pitch, y = 0) => ev(([x, z, yaw, pitch, y]) => {
    const P = window.__SL.game.play;
    P.teleport(x, z, yaw, pitch, y);
    P.fastForward(0.05);
  }, [x, z, yaw, pitch, y]);
  try {
    await page.goto(url(base, 'debug&fixedres&noannounce'), { waitUntil: 'domcontentloaded' });
    // ---- account card (shows right away: no loading screen)
    await page.waitForSelector('#screen-auth:not(.hidden) .idcard', { timeout: 30000 });
    await page.waitForFunction(() => window.__SL && window.__SL.ready === true, null, { timeout: 240000 });
    await page.fill('#authEmail', 'nick.' + Date.now() + '@gmail.com');
    await page.fill('#authPass', 'pass1234');
    await page.fill('#authConfirm', 'pass1234');
    await page.click('[data-gender="male"]');
    await page.waitForTimeout(400);
    await shot('signup');
    await page.click('#authSubmit');
    await page.waitForSelector('#lockContinue', { timeout: 20000 });
    await page.waitForTimeout(1200);
    await shot('locked-in');
    await page.click('#lockContinue');
    await page.waitForSelector('#letterOk, #screen-menu:not(.hidden)');
    if (await page.$('#letterOk')) {
      await page.waitForTimeout(500);
      await shot('welcome-letter');
      await page.click('#letterOk');
    }
    await page.waitForSelector('#screen-menu:not(.hidden)');
    // ---- title animation (mid-drop) + main menu
    await ev(() => {
      const ui = window.__SL.ui;
      ui.playTitle();
      ui._titleTimers.forEach(clearTimeout);
      ui._titleTimers = [];
      document.getAnimations().forEach((a) => { if (/dropIn/.test(a.animationName || '')) { a.currentTime = 900; a.pause(); } });
    });
    await page.waitForTimeout(150);
    await shot('title-animation');
    await ev(() => { document.getAnimations().forEach((a) => a.play()); window.__SL.ui.playTitle(); });
    await page.waitForTimeout(2600);
    await shot('menu');
    // ---- character creator
    await page.click('#btnCharacter');
    await page.waitForSelector('#screen-creator:not(.hidden)');
    await page.click('.chip[data-k="hair"][data-v="fade"]');
    await page.click('.swatch[data-k="skin"][data-v="5"]');
    await page.click('.swatch[data-k="hairColor"][data-v="0"]');
    await page.click('.chip[data-k="top"][data-v="fleece"]');
    await page.click('.chip[data-k="bottom"][data-v="joggers"]');
    await page.waitForTimeout(1200);
    await shot('character');
    await page.click('#crSave');
    await page.waitForSelector('#screen-menu:not(.hidden)');
    await page.click('#btnSettings');
    await page.waitForTimeout(500);
    await shot('settings');
    await page.click('#setClose');
    await page.click('#btnPlay', { force: true });
    await page.waitForSelector('#screen-grade:not(.hidden)');
    await page.waitForTimeout(900);
    await shot('grade-select');
    await page.click('#gradeBack');
    // ---- the school
    await play(7, 8, 30, null);
    await ev(() => window.__SL.game.play.fastForward(30));
    await view(26, 17.2, 0, 0.1);
    await page.waitForTimeout(900);
    await shot('lobby');
    await view(33.5, 1.2, Math.PI / 2 - 0.05, -0.04);
    await page.waitForTimeout(900);
    await shot('corridor');
    await ev(() => window.__SL.game.play.fastForward(60));
    await view(23.1, -2.9, 0.9, -0.1);
    await page.waitForTimeout(900);
    await shot('classroom');
    // a math worksheet with the teacher's marks (6th grade P3 Math)
    await play(6, 9, 2);
    await ev(() => { const P = window.__SL.game.play; P.teleport(10.6, -3.0, Math.PI / 2, -0.1, 0); P.fastForward(65); });
    await ev(() => {
      const P = window.__SL.game.play;
      const sh = P.classwork.sheet();
      const pts = (cx, cy) => { const s = []; for (let a = 0; a <= Math.PI * 2.1; a += 0.3) s.push([Math.round(cx + Math.cos(a) * 52), Math.round(cy + Math.sin(a) * 22)]); return s; };
      P.paper.open(sh);
      const b = P.paper.boxes;
      const pick = [sh.questions[0].a, (sh.questions[1].a + 1) % 4, sh.questions[2].a];
      sh.strokes = pick.map((k, i) => pts(b[i].choices[k].x + 58, b[i].choices[k].y + 20));
      sh.strokes.push([[600, 470], [640, 452], [690, 470], [730, 446]]);
      P.paper.close();
      P.teleport(3.9, -6.55, Math.PI / 2, -0.05, 0);
      P.classwork.teacherCheck();
      P.openPaper();
    });
    await page.waitForTimeout(500);
    await shot('worksheet');
    await ev(() => window.__SL.game.paper.close());
    await view(4.6, -4.4, Math.PI * 0.62, -0.05);
    await ev(() => { const P = window.__SL.game.play; P.chat.open(); P.onChat('hi! what are we learning today?', P.npcs.teacherOf(101)); });
    await page.waitForTimeout(3600);
    await shot('chat');
    await ev(() => window.__SL.game.play.chat.close());
    // announcements at 8:45
    await ev(() => { window.__SL.game.debug.noAnnounce = false; });
    await play(8, 8, 44);
    await ev(() => window.__SL.game.play.fastForward(61));
    await page.waitForTimeout(3500);
    await shot('announcements');
    await ev(() => { window.__SL.game.play.announce.finish(false); window.__SL.game.debug.noAnnounce = true; });
    // upstairs: hallway, cafeteria, art room, Spanish, gym
    await play(6, 10, 20);
    await view(28.5, 1.2, Math.PI / 2 + 0.25, -0.03, 4);
    await page.waitForTimeout(900);
    await shot('upstairs');
    await view(20.6, -2.8, 1.02, -0.13, 4);
    await page.waitForTimeout(900);
    await shot('cafeteria');
    await play(6, 11, 4);
    await ev(() => { const P = window.__SL.game.play; P.fastForward(70); });
    await view(51.5, 13.5, 0.95, -0.08, 4);
    await page.waitForTimeout(900);
    await shot('gym-huddle');
    await ev(() => { const P = window.__SL.game.play; P.fastForward(45); P.onChat('here', null); P.fastForward(8); });
    await view(57.0, 4.3, 2.2, 0.0, 4);
    await page.waitForTimeout(900);
    await shot('gym');
    await ev(() => { const P = window.__SL.game.play; P.gym.takeBall(); P.teleport(41.6, 11.2, Math.PI / 2 + 0.25, 0.2, 4); P.fastForward(0.1); P.gym.shootStart(); P.gym.chargeT = 0.4; });
    await ev(() => window.__SL.game.play.fastForward(0.25));
    await page.waitForTimeout(300);
    await clearToasts();
    await shot('basketball');
    await ev(() => { const P = window.__SL.game.play; P.gym.charging = false; P.gym.drop(true); P.gym.startVolleyball(); P.teleport(41.5, 12.0, -Math.PI / 2 - 0.25, -0.02, 4); P.fastForward(5); });
    await clearToasts();
    await page.waitForTimeout(600);
    await shot('volleyball');
    await ev(() => window.__SL.game.play.gym.endVolleyball(true));
    await view(25.0, -2.9, -1.1, -0.12, 4);
    await ev(() => window.__SL.game.play.openDoor('d201'));
    await view(33.1, -2.9, 0.95, -0.12, 4);
    await page.waitForTimeout(700);
    await shot('art-room');
    // downstairs: 107, bathrooms, elevator, library
    await view(55.2, -2.9, 0.95, -0.1, 0);
    await page.waitForTimeout(700);
    await shot('room-107');
    await view(57.7, 4.2, Math.PI / 2, -0.04, 0);
    await page.waitForTimeout(900);
    await clearToasts();
    await shot('bathroom');
    await view(53.0, 3.2, -2.35, -0.1, 0);
    await page.waitForTimeout(700);
    await shot('bathroom-stalls');
    await ev(() => { const P = window.__SL.game.play; P.teleport(57.3, 0.2, -0.25, -0.02, 0); P.use(P.inter.items.find((i) => i.type === 'elevatorCall' && i.floor === 1)); P.fastForward(7); P.teleport(57.6, 0.4, -0.15, -0.02, 0); P.fastForward(0.05); });
    await clearToasts();
    await page.waitForTimeout(700);
    await shot('elevator');
    await view(47.2, 3.0, -2.6, -0.06, 0);
    await page.waitForTimeout(900);
    await shot('library');
    await ev(async () => {
      const P = window.__SL.game.play;
      P.teleport(53.0, 11.9, -Math.PI / 2, 0, 0);
      P.use(P.inter.items.find((i) => i.type === 'books'));
      await new Promise((r) => setTimeout(r, 200));
      const inp = document.getElementById('libQ');
      inp.value = 'secret';
      inp.dispatchEvent(new Event('input'));
      await new Promise((r) => setTimeout(r, 200));
      document.querySelector('.lib-book').click();
    });
    await page.waitForTimeout(500);
    await shot('library-book');
    await ev(() => window.__SL.game.library.close());
    await view(43.2, 3.0, 2.3, -0.12, 0);
    await page.waitForTimeout(700);
    await shot('science-lab');
    await view(14.6, 3.2, Math.PI, -0.05, 0);
    await page.waitForTimeout(700);
    await shot('auditorium');
    // everyone's look: every hairstyle and outfit
    await ev(() => {
      const g = window.__SL.game, N = g.npcs;
      const styles = [['male', 'crop', 'tee', 'jeans', 1], ['male', 'buzz', 'tank', 'shorts', 5], ['male', 'fade', 'fleece', 'joggers', 6], ['male', 'afro', 'tee', 'jeans', 7], ['male', 'twists', 'tank', 'shorts', 4], ['female', 'long', 'tee', 'jeans', 0], ['female', 'ponytail', 'fleece', 'joggers', 2], ['female', 'bun', 'tank', 'shorts', 3], ['female', 'braids', 'tee', 'jeans', 6], ['female', 'puffs', 'fleece', 'joggers', 5]];
      N.students.slice(0, 10).forEach((n, i) => {
        const [gender, hair, top, bottom, skin] = styles[i];
        n.look = { gender, skin, hair, hairColor: [2, 0, 0, 0, 1, 3, 1, 2, 0, 1][i], eyes: i % 6, body: ['slim', 'average', 'broad'][i % 3], height: i % 3, top, bottom };
        N.renderer.prepare(n);
        if (n.seat) { n.seat.occupant = null; n.seat = null; }
        n.path = []; n.pending = null; n.spot = null;
        N.place(n, 21.6 + i * 0.98, 12.6, 0, 0);
        n.state = 'idle'; n.sit = 0; n.walk = 0; n.faceTo = null; n.chatty = false;
      });
      N.students.slice(10).forEach((n) => N.place(n, 30, 19, 0, 0));
      g.play.teleport(26.0, 16.0, 0, -0.1, 0);
      g.play.fastForward(0.05);
    });
    await page.waitForTimeout(900);
    await shot('people');
    await ev(() => { const P = window.__SL.game.play; P.teleport(24.2, 14.0, 0, -0.06, 0); P.fastForward(0.05); });
    await page.waitForTimeout(700);
    await shot('people-close');
    // schedule + the end of the demo
    await page.tap('#scheduleChip');
    await page.waitForTimeout(600);
    await shot('schedule');
    await page.tap('#schResume');
    await ev(() => { window.__SL.game.clock.minutes = 12 * 60 + 51 + 57 / 60; window.__SL.game.play.fastForward(4); });
    await page.waitForSelector('#modal-thanks:not(.hidden)', { timeout: 20000 });
    await page.waitForTimeout(1200);
    await shot('thanks');
  } catch (e) {
    problems.push('[test] ' + e.message);
  }
  await finish(browser, fails, problems);
})();
