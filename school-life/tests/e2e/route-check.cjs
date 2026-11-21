// Your classmates follow your schedule: after every bell they walk to the next room (stairs
// and the 2nd floor included) and sit down; at lunch they line up and eat; in gym they huddle.
const { launch, url, signUp, playGrade, checker, finish } = require('./helpers.cjs');
const base = process.argv[2] || 'http://localhost:5173/';

(async () => {
  const { browser, page, problems } = await launch({ dpr: 1 });
  const { fails, check } = checker();
  try {
    await page.goto(url(base, 'debug&fixedres&noannounce'), { waitUntil: 'domcontentloaded' });
    await signUp(page, { gender: 'female', prefix: 'route' });
    // 15 classmates for this test
    await page.evaluate(() => { window.__SL.ui.settings.students = 15; window.__SL.progress.setSettings({ students: 15 }); });
    await playGrade(page, 6);
    // 6th grade: Homeroom 101, English 105, Math 101, Photosynthesis 104, Lunch, Gym, Art 201, Library 106
    for (let period = 2; period <= 8; period++) {
      const res = await page.evaluate(() => {
        const g = window.__SL.game, p = window.__SL.play;
        p.teleport(26, 16, 0);
        g.skipToBell(1);
        p.fastForward(1.5); // class over -> passing
        p.fastForward(58); // the next bell
        p.fastForward(25); // a little after the bell
        const s = p.state;
        const N = g.npcs.students;
        const where = N.map((n) => n.zone);
        const inRoom = N.filter((n) => n.zone === 'r' + s.room).length;
        const seated = N.filter((n) => n.state === 'seated' && n.seat && n.seat.room === s.room).length;
        let bad = 0;
        for (const n of N) if (n.state === 'seated' && (Math.abs(n.x - n.seat.x) > 0.01 || Math.abs(n.z - n.seat.z) > 0.01 || n.seat.occupant !== n)) bad++;
        const lost = N.filter((n) => n.zone !== 'r' + s.room).map((n) => `${n.name}@${n.zone}(${n.x.toFixed(1)},${n.y.toFixed(1)},${n.z.toFixed(1)}) ${n.state}`);
        return { period: s.period, cls: s.cls, room: s.room, n: N.length, inRoom, seated, bad, lunch: !!s.lunch, lost: lost.slice(0, 4), zones: [...new Set(where)] };
      });
      const kind = res.lunch ? 'lunch' : res.room === 210 ? 'gym' : 'class';
      const okRoom = res.inRoom === res.n;
      const okSeat = kind !== 'class' || res.seated === res.n;
      check(`P${res.period} ${res.cls}: all ${res.n} classmates got there${kind === 'class' ? ' and sat down' : ''}`, okRoom && okSeat && !res.bad, `in room ${res.inRoom}/${res.n}, seated ${res.seated}${res.lost.length ? ' | ' + res.lost.join('; ') : ''}`);
    }
  } catch (e) {
    problems.push('[test] ' + e.message);
  }
  await finish(browser, fails, problems);
})();
