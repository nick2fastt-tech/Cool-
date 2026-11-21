// V1.01 features: worksheets you draw on + teacher checks, Q&A + chat answers, chat replies,
// announcements at 8:45, lunch, gym (huddle, attendance, basketball, volleyball), bathrooms,
// mirror, library books, character, settings and saved progress (Continue).
const path = require('path');
const { launch, url, signUp, checker, outDir, finish } = require('./helpers.cjs');
const base = process.argv[2] || 'http://localhost:5173/';
const out = outDir(process.argv[3]);

(async () => {
  const { browser, page, problems } = await launch({ width: 960, height: 540, dpr: 1, mobile: false });
  const { fails, check } = checker();
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const shot = (name) => page.screenshot({ path: path.join(out, 'feat-' + name + '.png') });
  const play = (grade, h, m) => ev(async ([grade, h, m]) => {
    for (const id of ['screen-menu', 'menuShade', 'screen-grade']) document.getElementById(id).classList.add('hidden');
    const G = window.__SL.game;
    G.startMinutes = h * 60 + m;
    await G.startPlaying(grade, window.__SL.account.user);
    document.getElementById('toasts').innerHTML = '';
  }, [grade, h, m]);
  try {
    const t0 = Date.now();
    await page.goto(url(base, 'debug&fixedres'), { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#screen-auth:not(.hidden)', { timeout: 30000 });
    const authMs = Date.now() - t0;
    check('no loading screen: the account card shows right away', authMs < 8000 && !(await page.$('#screen-loading')), authMs + ' ms');
    await signUp(page, { gender: 'male', prefix: 'feat' });

    // ---- character creator + settings
    await page.click('#btnCharacter');
    await page.waitForSelector('#screen-creator:not(.hidden)');
    await page.click('.chip[data-k="hair"][data-v="twists"]');
    await page.click('.chip[data-k="top"][data-v="tank"]');
    await page.click('.chip[data-k="bottom"][data-v="shorts"]');
    await page.click('.chip[data-k="height"][data-v="2"]');
    await page.waitForTimeout(500);
    await shot('creator');
    await page.click('#crSave');
    await page.waitForSelector('#screen-menu:not(.hidden)');
    const look = await ev(() => window.__SL.progress.look);
    check('Character: your look is saved', look && look.hair === 'twists' && look.top === 'tank' && look.bottom === 'shorts' && look.height === 2, JSON.stringify(look));
    await page.click('#btnSettings');
    await page.waitForSelector('#modal-settings:not(.hidden)');
    const levels = await page.$$eval('.seg-opt', (els) => els.map((e) => e.dataset.level).join(','));
    check('Settings: graphics are High and Max (Max by default)', levels === 'high,max' && (await page.$('.seg-opt.active[data-level="max"]')) !== null, levels);
    const range = await page.$eval('#stuRange', (e) => [e.min, e.max, e.value].join('/'));
    check('Settings: 7-35 students, 11 by default', range === '7/35/11', range);
    await page.click('#setClose');

    // ---- math class: warm-up on paper, the teacher checks it (6th grade P3 = Math, Room 101)
    await play(6, 9, 2);
    await ev(() => { const P = window.__SL.game.play; P.teleport(10.6, -3.0, Math.PI / 2, -0.1, 0); P.fastForward(65); });
    const sheet = await ev(() => { const s = window.__SL.game.play.classwork.sheet(); return s && { title: s.title, n: s.questions.length, q1: s.questions[0].q }; });
    check('Math teacher hands out a warm-up', sheet && sheet.title === 'Warm-Up' && sheet.n === 3, JSON.stringify(sheet));
    await ev(() => window.__SL.game.play.openPaper());
    await page.waitForSelector('#paperModal:not(.hidden)');
    const box = await page.$eval('.paper-canvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    const choices = await ev(() => window.__SL.game.paper.boxes.map((b) => b.choices.map((c) => [c.x + 60, c.y + 20])));
    const answers = await ev(() => window.__SL.game.play.classwork.sheet().questions.map((q) => q.a));
    const circle = async ([lx, ly]) => {
      const cx = box.x + (lx / 1000) * box.w, cy = box.y + (ly / 620) * box.h;
      await page.mouse.move(cx + 40, cy);
      await page.mouse.down();
      for (let a = 0; a <= Math.PI * 2.1; a += 0.25) await page.mouse.move(cx + Math.cos(a) * 46, cy + Math.sin(a) * 18);
      await page.mouse.up();
    };
    await circle(choices[0][answers[0]]);
    await circle(choices[1][(answers[1] + 1) % 4]);
    await circle(choices[2][answers[2]]);
    await shot('paper');
    await page.click('.ptool.done');
    const res = await ev(() => { const P = window.__SL.game.play; P.teleport(3.9, -6.55, Math.PI / 2, -0.05, 0); P.classwork.teacherCheck(); const s = P.classwork.sheet(); return { score: s.score, marks: s.marks }; });
    check('the teacher checks what you circled (2 right, 1 wrong)', res.score === '2/3' && res.marks[0] === true && res.marks[1] === false && res.marks[2] === true, JSON.stringify(res));
    const said = await ev(() => document.getElementById('subtitle').textContent);
    check('the teacher tells you which one is wrong', /2 out of 3/.test(said) && /Number 2/.test(said), said.slice(0, 120));
    await page.waitForTimeout(500);
    await shot('teacher');
    await ev(() => window.__SL.game.play.fastForward(60 * 7 + 30));
    const revealed = await ev(() => window.__SL.game.play.classwork.c.sheets.warmup.reveal);
    check('the teacher goes over the warm-up answers', revealed === true);

    // ---- a Q&A class: the teacher picks someone; when it's you, answer in the chat (6th grade P4 Photosynthesis)
    await play(6, 9, 33);
    await ev(() => { const P = window.__SL.game.play; P.teleport(35.5, 3.0, Math.PI, -0.1, 0); P.fastForward(122); });
    const q = await ev(() => { const s = window.__SL.game.play.classwork.sheet(); return s && s.questions[0].q; });
    check('Photosynthesis teacher asks a question to write on your paper', /plants need/.test(q || ''), q);
    await ev(() => {
      const P = window.__SL.game.play;
      const qa = P.classwork.c.plan.qa[0];
      P.classwork.c.waitingAnswer = { qa, until: performance.now() + 60000 };
      P.chat.open();
      P.onChat('sunlight, water and carbon dioxide', null);
    });
    await page.waitForTimeout(2200);
    const qaSaid = await ev(() => document.getElementById('subtitle').textContent);
    check('your chat answer is graded by the teacher', /Excellent answer/.test(qaSaid), qaSaid.slice(0, 100));
    await ev(() => { const P = window.__SL.game.play; P.onChat('hey, what time is it?', null); });
    await page.waitForTimeout(3800);
    const lastMsg = await ev(() => { const h = window.__SL.game.play.chat.history; return h[h.length - 1]; });
    check('classmates reply in the chat like people', lastMsg && lastMsg.role !== 'me' && /It's \d+:\d\d/.test(lastMsg.text), lastMsg && `${lastMsg.from}: ${lastMsg.text}`);
    await shot('chat');

    // ---- morning announcements at 8:45
    await play(8, 8, 44);
    await ev(() => window.__SL.game.play.fastForward(61));
    await page.waitForTimeout(1500);
    const ann = await ev(() => ({ on: window.__SL.game.play.announce.active, sub: document.getElementById('subtitle').textContent, lb: !document.getElementById('letterbox').classList.contains('hidden') }));
    check('8:45 announcements cutscene with Principal Harris', ann.on && ann.lb && /Principal Harris/.test(ann.sub), ann.sub.slice(0, 80));
    await shot('announcements');
    await ev(() => window.__SL.game.play.fastForward(30));
    const annLines = await ev(() => window.__SL.game.play.chat.history.filter((m) => m.role === 'pa').map((m) => m.text).join(' '));
    check('they hope your day is going well and say what\'s for lunch', /hope everyone's day is going great/.test(annLines) && /for lunch we're having/.test(annLines), annLines.slice(0, 90));

    // ---- lunch (5th period, 60 minutes)
    await play(6, 10, 20);
    const lunch = await ev(() => {
      const P = window.__SL.game.play;
      P.teleport(5.6, -6.8, Math.PI / 2, -0.15, 4);
      P.use(P.inter.items.find((i) => i.type === 'lunch'));
      const s = window.__SL.game.world.seats.find((x) => x.room === 220 && !x.occupant);
      P.teleport(s.ax, s.az, 0, 0, 4);
      P.use({ type: 'seat', seat: s });
      P.fastForward(1);
      for (let i = 0; i < 6; i++) P.use(null);
      const eating = window.__SL.game.npcs.students.filter((n) => n.zone === 'r220' && n.tray).length;
      return { bites: P.tray && P.tray.bites, eating, n: window.__SL.game.npcs.students.length };
    });
    check('get lunch, sit and eat it', lunch.bites === 0, JSON.stringify(lunch));
    check('classmates eat lunch in the cafeteria', lunch.eating === lunch.n, `${lunch.eating}/${lunch.n}`);
    await shot('lunch');

    // ---- gym: huddle, attendance, free play, basketball, volleyball
    await play(6, 11, 4);
    const gym1 = await ev(() => { const P = window.__SL.game.play; P.teleport(47, 3.6, Math.PI, -0.05, 4); P.fastForward(80); return P.gym.phase; });
    check('Coach Davis has everyone huddle up for attendance', gym1 === 'huddle' || gym1 === 'attendance', gym1);
    await shot('gym-huddle');
    const gym2 = await ev(() => { const P = window.__SL.game.play; P.fastForward(45); P.onChat('here', null); P.fastForward(3); return P.gym.phase; });
    check('then "everyone can play now"', gym2 === 'free', gym2);
    const bag = await ev(async () => {
      const P = window.__SL.game.play;
      P.teleport(47, 4.2, Math.PI, 0, 4);
      const p = P.use(P.inter.items.find((i) => i.type === 'duffel'));
      await new Promise((r) => setTimeout(r, 300));
      const opts = [...document.querySelectorAll('.choose-opt')].map((b) => b.textContent.trim() + (b.classList.contains('disabled') ? ' (locked)' : ''));
      document.querySelector('.choose-opt[data-id="basket"]').click();
      await p;
      return { opts, holding: !!P.gym.holding };
    });
    check('the blue duffel bag: 3 basketballs, a volleyball, fitness (coming soon)', bag.opts.length === 3 && /3 left/.test(bag.opts[0]) && /Volleyball/.test(bag.opts[1]) && /Coming soon/.test(bag.opts[2]) && /locked/.test(bag.opts[2]), bag.opts.join(' | '));
    check('take a basketball', bag.holding);
    const btns = await page.$$eval('#actions .act span', (els) => els.map((e) => e.textContent).join(','));
    check('basketball buttons', btns === 'SHOOT,DROP', btns);
    const shotRes = await ev(() => {
      const P = window.__SL.game.play;
      P.teleport(42.0, 10.0, Math.PI / 2, 0.12, 4);
      P.fastForward(0.1); // let the camera turn to the hoop first
      P.gym.shootStart();
      P.gym.charge = 0.5;
      P.gym.shootRelease();
      P.fastForward(2.5);
      return P.gym.stats;
    });
    check('a perfect shot goes in', shotRes.makes === 1 && shotRes.shots === 1, JSON.stringify(shotRes));
    const vb = await ev(() => {
      const P = window.__SL.game.play;
      P.gym.drop(true);
      P.gym.startVolleyball();
      P.teleport(42.5, 12.0, -Math.PI / 2, 0, 4);
      P.fastForward(5);
      const V = P.gym.volley;
      return { teamA: V.teamA.length, teamB: V.teamB.length, state: V.state, buttons: [...document.querySelectorAll('#actions .act span')].map((e) => e.textContent).join(',') };
    });
    check('volleyball with your classmates', vb.teamA >= 2 && vb.teamB >= 2 && vb.state === 'serve' && /SERVE/.test(vb.buttons) && /QUIT/.test(vb.buttons), JSON.stringify(vb));
    await shot('volleyball');
    const rally = await ev(() => {
      const P = window.__SL.game.play;
      P.gym.volleyAction();
      for (let i = 0; i < 400 && P.gym.volley && P.gym.volley.state === 'rally'; i++) {
        P.fastForward(0.05);
        if (P.gym.volley && P.gym.volley.prompt) P.gym.volleyAction();
      }
      const V = P.gym.volley;
      return V ? V.score.A + V.score.B : -1;
    });
    check('a volleyball rally ends with a point', rally >= 1, 'points: ' + rally);
    await ev(() => window.__SL.game.play.gym.endVolleyball(true));

    // ---- bathrooms: down the hall on the right, stalls, sink, mirror
    const bath = await ev(async () => {
      const P = window.__SL.game.play;
      P.teleport(53.0, 0.8, Math.PI, 0, 0);
      P.openDoor('dBoys');
      P.fastForward(1);
      P.teleport(53.0, 3.2, Math.PI, 0, 0);
      P.fastForward(0.2);
      const zone = P.zone;
      const pr = P.use(P.inter.items.find((i) => i.type === 'stall' && i.bath === 'bathB'));
      await new Promise((r) => setTimeout(r, 300));
      const opts = [...document.querySelectorAll('.choose-opt b')].map((b) => b.textContent).join(',');
      document.querySelector('.choose-opt[data-id="pee"]').click();
      await pr;
      return { zone, opts };
    });
    check('boys\' bathroom: go in the stall and pee or poop', bath.zone === 'bathB' && bath.opts === 'Pee,Poop', JSON.stringify(bath));
    await ev(() => { const P = window.__SL.game.play; P.teleport(52.9, 4.2, Math.PI / 2, -0.04, 0); });
    await page.waitForTimeout(900);
    const mirror = await ev(() => window.__SL.game.avatar.renderer.drawn);
    check('the mirror shows your character', mirror === 1);
    await shot('mirror');

    // ---- library: search and read a real book
    const lib = await ev(async () => {
      const P = window.__SL.game.play;
      P.teleport(53.0, 11.9, -Math.PI / 2, 0, 0);
      P.use(P.inter.items.find((i) => i.type === 'books'));
      await new Promise((r) => setTimeout(r, 300));
      const n = document.querySelectorAll('.lib-book').length;
      const inp = document.getElementById('libQ');
      inp.value = 'alice';
      inp.dispatchEvent(new Event('input'));
      await new Promise((r) => setTimeout(r, 200));
      const found = [...document.querySelectorAll('.lib-book b')].map((b) => b.textContent);
      document.querySelector('.lib-book').click();
      await new Promise((r) => setTimeout(r, 200));
      const text = document.querySelector('.book-page p').textContent;
      for (let i = 0; i < 4; i++) { const nb = document.getElementById('bkNext'); if (nb) nb.click(); await new Promise((r) => setTimeout(r, 120)); }
      window.__SL.game.library.close();
      return { n, found, text, read: window.__SL.progress.stats.booksRead };
    });
    check('library: 15 real books you can search', lib.n === 15 && lib.found.length === 1 && /Alice/.test(lib.found[0]), lib.found.join(','));
    check('read the real first page', /Alice was beginning to get very tired/.test(lib.text) && lib.read.includes('alice'), lib.text.slice(0, 50));

    // ---- progress saves and you can continue
    const saved = await ev(() => { const P = window.__SL.game.play; P.teleport(26, 16.5, 0, 0, 0); P.saveNow(true); return JSON.parse(localStorage.getItem('sl.progress:' + window.__SL.account.user.email)); });
    check('progress is saved to your account', saved && saved.save && saved.save.grade === 6 && saved.look && saved.look.hair === 'twists' && saved.stats.baskets >= 1, saved && JSON.stringify(saved.save).slice(0, 80));
    await ev(() => window.__SL.ui.emit('mainmenu'));
    await page.waitForTimeout(1500);
    await page.click('#btnPlay', { force: true });
    await page.waitForSelector('#screen-grade:not(.hidden)');
    const cont = await page.$eval('#btnContinue', (e) => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
    check('Continue where you left off', /Continue/.test(cont) && /6th grade/.test(cont), cont);
    await shot('continue');
    await page.click('#btnContinue');
    await page.waitForSelector('#hud:not(.hidden)', { timeout: 30000 });
    await page.waitForTimeout(800);
    const back = await ev(() => { const P = window.__SL.game.play; return { grade: P.grade, x: P.player.pos.x, z: P.player.pos.z }; });
    check('continue puts you back where you were', back.grade === 6 && Math.abs(back.x - 26) < 0.5 && Math.abs(back.z - 16.5) < 0.5, JSON.stringify(back));
  } catch (e) {
    problems.push('[test] ' + e.message);
  }
  await finish(browser, fails, problems);
})();
