// Runs each class: the teacher teaches, gives a warm-up and classwork (Math / Algebra /
// English: circle answers on your paper, then show the teacher), goes over the answers;
// other classes ask questions, the class writes, and the teacher calls on someone random.
import { planFor, answerMatches, LETTERS } from './curriculum.js';
import { studentAnswer } from './chatbot.js';
import { STAFF } from './npcs.js';
import * as L from '../world/layout.js';
import { lunchFor } from '../config.js';

const MC_CLASSES = ['Math', 'Algebra I', 'English'];
const QA_CLASSES = ['Photosynthesis', 'Social Studies', 'Spanish', 'Art', 'Auditorium', 'Homeroom'];

export class Classwork {
  constructor(play) {
    this.play = play;
    this.c = null;
  }

  /** Called when a class period starts (or when you continue in the middle of one). */
  start(s, resume = false) {
    const P = this.play;
    this.stop();
    if (s.lunch || s.room === 210) return;
    const kind = MC_CLASSES.includes(s.cls) ? 'mc' : QA_CLASSES.includes(s.cls) ? 'qa' : s.cls === 'Library' ? 'library' : 'none';
    const plan = kind === 'library' ? null : planFor(s.cls, P.grade);
    const teacher = P.npcs.teacherOf(s.room);
    this.c = {
      s, kind, plan, teacher,
      key: `${s.day}:${s.period}`,
      events: [],
      fired: new Set(),
      sheets: {},
      active: null,
      waitingAnswer: null,
      visitT: 25 + Math.random() * 20,
    };
    const ev = (m, fn) => this.c.events.push({ m, fn });
    const say = (text) => this.say(text);
    if (kind === 'mc' && plan) {
      ev(0.05, () => say(plan.intro[0]));
      ev(0.6, () => say(plan.intro[1]));
      ev(1.0, () => this.give('warmup', 'Warm-Up', plan.warmup, 'Warm-up time! Take out your paper and circle your answers. Come show me when you\'re done.'));
      ev(8.0, () => say('Okay, pencils down. Let\'s go over the warm-up!'));
      plan.warmup.forEach((q, i) => ev(8.3 + i * 0.6, () => this.reveal('warmup', i)));
      ev(10.2, () => say(plan.lesson[0]));
      ev(11.0, () => say(plan.lesson[1]));
      ev(12.0, () => this.give('work', 'Classwork', plan.work, 'Now try the classwork: five problems on your paper. Show me your paper when you\'re done!'));
      ev(22.0, () => say('Pencils down! Let\'s go over the classwork together.'));
      plan.work.forEach((q, i) => ev(22.3 + i * 0.9, () => this.reveal('work', i)));
      ev(28.0, () => say('Great work today, everyone! See you next time.'));
    } else if (kind === 'qa' && plan) {
      ev(0.05, () => say(plan.intro[0]));
      if (plan.intro[1]) ev(0.6, () => say(plan.intro[1]));
      let m = 2;
      if (s.cls === 'Homeroom') {
        ev(1.0, () => this.attendance());
        m = 5;
      }
      plan.qa.forEach((qa, i) => {
        const t0 = m + i * 6;
        ev(t0, () => this.ask(qa, i));
        ev(t0 + 2.6, () => this.raiseHands(qa));
        ev(t0 + 3.1, () => this.pick(qa));
        if (plan.lesson[i]) ev(t0 + 5.0, () => say(plan.lesson[i]));
      });
      ev(28.0, () => say(s.cls === 'Homeroom' ? 'Have an awesome day, everyone!' : 'Nice job today, class! See you next time.'));
    } else if (kind === 'library') {
      ev(0.05, () => say('Welcome to the library! Find a book on the shelves and read quietly. Tap a bookshelf to search the catalog.'));
      ev(20, () => say('Ten more minutes of reading, everyone.'));
    }
    // skip what already happened if we arrive late / continue mid-class
    const elapsed = P.game.clock.minutes - s.startMin;
    for (const e of this.c.events) if (e.m < elapsed - 0.02 && resume) this.fastForward(e);
    this.updateWriting();
  }

  stop() {
    if (!this.c) return;
    const P = this.play;
    for (const n of P.npcs.students) { n.raiseTarget = 0; n.write = false; }
    this.c = null;
  }

  /** Apply the result of an event that happened before we got here (no talking). */
  fastForward(e) {
    this.c.fired.add(e);
    const quiet = this.quiet;
    this.quiet = true;
    try { e.fn(); } finally { this.quiet = quiet; }
  }

  get inRoom() {
    return this.c && this.play.hereRoom() === this.c.s.room;
  }

  say(text, who = null) {
    const c = this.c;
    if (!c || this.quiet) return;
    const P = this.play;
    const name = who || (c.teacher ? c.teacher.name : STAFF[c.s.room] ? STAFF[c.s.room].name : 'Teacher');
    if (!this.inRoom) return;
    P.hud.setSubtitle({ who: name, text });
    P.subUntil = performance.now() + Math.max(4500, text.length * 70);
    P.chat.add(name, text, 'teacher');
    if (c.teacher) c.teacher.gesture = 1.6;
  }

  give(key, title, questions, line) {
    const c = this.c;
    const P = this.play;
    const saved = P.progress.sheet(c.key + ':' + key);
    c.sheets[key] = {
      key: c.key + ':' + key, title, kind: 'mc', cls: c.s.cls, questions,
      name: P.playerName(), date: 'Day ' + c.s.day,
      sub: c.plan.topic,
      strokes: saved ? saved.strokes : [], marks: saved ? saved.marks || {} : {}, reveal: false, score: saved ? saved.score : null,
    };
    c.active = key;
    this.say(line);
    if (!this.quiet && this.inRoom) {
      P.hud.paperAlert(true);
      P.ui.toast('Your teacher gave you a <b>' + title.toLowerCase() + '</b>. Tap the paper button to work on it!', 'paper', { ms: 3600 });
    }
    this.updateWriting();
  }

  reveal(key, i) {
    const c = this.c;
    const sh = c.sheets[key];
    if (!sh) return;
    if (c.active === key) c.active = null;
    sh.reveal = true;
    const q = sh.questions[i];
    this.say(`Number ${i + 1}: the answer is ${LETTERS[q.a]}, ${q.c[q.a]}. ${q.why}`);
    if (this.play.paper.isOpen && this.play.paper.sheet === sh) this.play.paper.render();
    this.updateWriting();
  }

  updateWriting() {
    const c = this.c;
    const writing = !!(c && c.active);
    for (const n of this.play.npcs.students) {
      if (n.seat && c && n.seat.room === c.s.room) n.write = writing || c.kind === 'library';
      else n.write = false;
    }
  }

  /** The current sheet for the paper button. */
  sheet() {
    const c = this.c;
    if (!c) return null;
    if (c.active && c.sheets[c.active]) return c.sheets[c.active];
    const keys = Object.keys(c.sheets);
    return keys.length ? c.sheets[keys[keys.length - 1]] : null;
  }

  saveSheet(sh) {
    if (!sh) return;
    this.play.progress.setSheet(sh.key, { strokes: sh.strokes, marks: sh.marks, score: sh.score });
  }

  // ---------------------------------------------------------------- the teacher checks your paper
  teacherCheck() {
    const c = this.c;
    const P = this.play;
    if (!c) return false;
    if (c.teacher) P.npcs.teacherFace(c.s.room, P.player.pos, 6);
    if (c.kind === 'library') {
      this.say(`Hi ${P.playerName()}! Pick any book you like from the shelves.`);
      return true;
    }
    const sh = c.active ? c.sheets[c.active] : null;
    if (!sh || sh.kind !== 'mc') {
      const sheets = Object.values(c.sheets);
      if (c.kind === 'mc' && !sheets.length) this.say(`Hi ${P.playerName()}! We'll start the warm-up in a minute.`);
      else if (c.kind === 'mc') this.say('We\'re going over the answers now. Check your paper against the board!');
      else this.say(`Write your answer on your paper, ${P.playerName()}. I'll call on someone soon!`);
      return true;
    }
    const res = P.paper.detect(sh);
    let right = 0, blank = 0, unsure = [];
    const wrong = [];
    sh.marks = {};
    res.forEach((r, i) => {
      if (r === null) blank++;
      else if (r === 'ambiguous') unsure.push(i + 1);
      else if (r === sh.questions[i].a) { right++; sh.marks[i] = true; } else { wrong.push(i + 1); sh.marks[i] = false; }
    });
    const n = sh.questions.length;
    sh.score = `${right}/${n}`;
    this.saveSheet(sh);
    P.progress.addStat('checks', 1);
    let msg;
    if (blank === n) msg = `You haven't circled any answers yet, ${P.playerName()}. Circle one choice for each problem!`;
    else if (right === n) msg = `Perfect! ${right} out of ${n}! Amazing job, ${P.playerName()}! 🌟`;
    else {
      msg = `Let's see... ${right} out of ${n} correct.`;
      if (wrong.length) msg += ` Number${wrong.length > 1 ? 's' : ''} ${wrong.join(', ')} ${wrong.length > 1 ? 'aren\'t' : 'isn\'t'} right yet.`;
      if (unsure.length) msg += ` I can't tell which answer you circled for #${unsure.join(', #')}.`;
      if (blank) msg += ` You still have ${blank} blank.`;
      msg += ' Fix them and come back!';
    }
    this.say(msg);
    if (right === n) { P.audio.success(); P.progress.best(sh.key, right, n); } else P.audio.chime();
    if (P.paper.isOpen && P.paper.sheet === sh) P.paper.render();
    return true;
  }

  // ---------------------------------------------------------------- Q&A classes
  ask(qa, i) {
    const c = this.c;
    const P = this.play;
    c.sheets['q' + i] = { key: c.key + ':q' + i, title: 'Question ' + (i + 1), kind: 'free', cls: c.s.cls, questions: [{ q: qa.q }], name: P.playerName(), date: 'Day ' + c.s.day, strokes: (P.progress.sheet(c.key + ':q' + i) || {}).strokes || [], marks: {} };
    c.active = 'q' + i;
    this.say(`Question ${i + 1}: ${qa.q} Write your answer on your paper.`);
    if (!this.quiet && this.inRoom) P.hud.paperAlert(true);
    this.updateWriting();
  }

  raiseHands() {
    const c = this.c;
    if (!c || this.quiet) return;
    this.say('Okay, who wants to share their answer?');
    for (const n of this.play.npcs.students) if (n.seat && n.seat.room === c.s.room && Math.random() < 0.45) n.raiseTarget = 1;
  }

  pick(qa) {
    const c = this.c;
    const P = this.play;
    if (!c) return;
    for (const n of P.npcs.students) n.raiseTarget = 0;
    if (this.quiet) { c.active = null; return; }
    const here = this.inRoom;
    const classmates = P.npcs.students.filter((n) => n.seat && n.seat.room === c.s.room);
    const pickPlayer = here && (Math.random() < 0.45 || !classmates.length);
    if (pickPlayer) {
      this.say(`${P.playerName()}, what did you write? Type your answer in the chat!`);
      c.waitingAnswer = { qa, until: performance.now() + 75000 };
      P.chat.open(c.teacher || null);
      P.ui.toast('The teacher picked <b>you</b>! Type your answer in the chat.', 'chat', { big: true, ms: 4200 });
    } else if (classmates.length) {
      const n = classmates[(Math.random() * classmates.length) | 0];
      this.say(`${n.name.split(' ')[0]}, what did you write?`);
      const ans = studentAnswer(qa);
      setTimeout(() => {
        if (!this.c || this.c !== c) return;
        n.gesture = 1.6;
        if (this.inRoom) P.chat.add(n.name, ans.text, 'student');
        setTimeout(() => {
          if (!this.c || this.c !== c) return;
          this.say(ans.right ? `That's right, ${n.name.split(' ')[0]}! Great job.` : `Good try! The answer is: ${qa.model}`);
        }, 2200);
      }, 2400);
    }
    c.active = null;
    this.updateWriting();
  }

  /** The player sent a chat message. Returns true if the class used it. */
  onPlayerChat(text) {
    const c = this.c;
    if (!c || !c.waitingAnswer) return false;
    const { qa } = c.waitingAnswer;
    c.waitingAnswer = null;
    const ok = answerMatches(qa, text);
    setTimeout(() => {
      if (this.c !== c) return;
      if (ok) {
        this.say(qa.keys.length ? `Excellent answer, ${this.play.playerName()}! That's exactly right.` : `Love that, ${this.play.playerName()}! Thanks for sharing.`);
        this.play.audio.success();
        this.play.progress.addStat('answersRight', 1);
      } else this.say(`Good try, ${this.play.playerName()}! The answer is: ${qa.model}`);
    }, 1400);
    return true;
  }

  attendance() {
    const c = this.c;
    const P = this.play;
    this.say('Let me take attendance. Say "here" when I call your name!');
    if (this.quiet) return;
    const names = P.npcs.students.filter((n) => n.seat && n.seat.room === c.s.room).slice(0, 5);
    names.forEach((n, i) => {
      setTimeout(() => {
        if (this.c !== c || !this.inRoom) return;
        P.chat.add(c.teacher ? c.teacher.name : 'Teacher', n.name.split(' ')[0] + '?', 'teacher');
        setTimeout(() => {
          if (this.c !== c || !this.inRoom) return;
          n.raiseTarget = 1;
          setTimeout(() => { n.raiseTarget = 0; }, 1200);
          P.chat.add(n.name, 'Here!', 'student');
        }, 700);
      }, 2000 + i * 1800);
    });
    setTimeout(() => {
      if (this.c !== c || !this.inRoom) return;
      this.say(P.playerName() + '?');
      c.waitingHere = performance.now() + 9000;
    }, 2400 + names.length * 1800);
  }

  // ---------------------------------------------------------------- per frame
  update(dt, s) {
    const c = this.c;
    if (!c) return;
    const P = this.play;
    const elapsed = P.game.clock.minutes - c.s.startMin;
    for (const e of c.events) {
      if (!c.fired.has(e) && elapsed >= e.m) {
        c.fired.add(e);
        e.fn();
        if (this.c !== c) return;
      }
    }
    if (c.waitingAnswer && performance.now() > c.waitingAnswer.until) {
      const { qa } = c.waitingAnswer;
      c.waitingAnswer = null;
      this.say(`That's okay! The answer is: ${qa.model}`);
    }
    if (c.waitingHere && performance.now() > c.waitingHere) {
      c.waitingHere = null;
      if (this.inRoom) {
        P.chat.add(P.playerName(), 'Here!', 'me');
        this.say('Great, everyone is here!');
      }
    }
    // classmates go up to show the teacher their paper during work time
    if (c.active && c.kind === 'mc' && c.teacher) {
      c.visitT -= dt;
      if (c.visitT <= 0) {
        c.visitT = 35 + Math.random() * 35;
        this.npcVisit();
      }
    }
  }

  playerSaidHere(text) {
    const c = this.c;
    if (!c || !c.waitingHere) return false;
    c.waitingHere = null;
    setTimeout(() => this.say(/here|present|yes|yeah|yep/i.test(text) ? `Thank you, ${this.play.playerName()}!` : `I'll take that as a "here", ${this.play.playerName()}! 😄`), 900);
    return true;
  }

  npcVisit() {
    const c = this.c;
    const P = this.play;
    const room = L.NORTH_ROOMS.concat(L.UP_ROOMS).find((r) => r.id === c.s.room);
    if (!room) return;
    const list = P.npcs.students.filter((n) => n.state === 'seated' && n.seat && n.seat.room === c.s.room && n.seat.type === 'desk');
    if (!list.length) return;
    const n = list[(Math.random() * list.length) | 0];
    const seat = n.seat;
    const y = seat.y;
    const front = { x: room.x0 + 2.45, z: c.teacher.z + 0.1, y };
    n.paper = true;
    n.carryTarget = 0.8;
    P.npcs.send(n, { room: c.s.room, spot: { ...front, path: [{ x: room.x0 + 2.7, z: seat.az, y }] } }, (p) => {
      p.faceTo = c.teacher;
      P.npcs.teacherFace(c.s.room, p, 4);
      if (this.inRoom && Math.random() < 0.6) {
        const lines = [`Nice work, ${p.name.split(' ')[0]}!`, `Good job, ${p.name.split(' ')[0]}. Check number 3 again.`, `Perfect, ${p.name.split(' ')[0]}!`];
        P.hud.setSubtitle({ who: c.teacher.name, text: lines[(Math.random() * lines.length) | 0] });
        P.subUntil = performance.now() + 3500;
      }
      setTimeout(() => {
        if (!this.c || this.c !== c) return;
        p.carryTarget = 0;
        p.paper = false;
        if (!seat.occupant || seat.occupant === p) P.npcs.send(p, { seat }, null);
      }, 3500);
    });
  }

  /** Context for chat replies. */
  chatContext() {
    const c = this.c;
    return {
      topic: c && c.plan ? c.plan.topic : null,
      inClass: !!c && this.inRoom,
      hint: c && c.active && c.sheets[c.active] && c.sheets[c.active].kind === 'mc' ? 'Look at each problem carefully and circle the letter you think is right. Then show me your paper!' : null,
      lunch: lunchFor(this.play.game.clock.day).full,
    };
  }
}
