// One play session: you, your grade's schedule, your class, the school and everyone in it.
import * as THREE from 'three';
import { Player } from './player.js';
import { getScheduleState, ordinal, formatTime, formatCountdown, SCHOOL_END, ANNOUNCEMENTS_MIN } from '../core/schedule.js';
import { roomLabel, roomIn, lunchFor, defaultLook } from '../config.js';
import * as L from '../world/layout.js';
import { resolveLook } from './humans.js';
import { Classwork } from './classwork.js';
import { Gym } from './gym.js';
import { Announcements } from './announce.js';
import { reply } from './chatbot.js';

const ROOM_ZONES = L.ROOM_ZONES;
const _dir = new THREE.Vector3();
const PI = Math.PI;

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class PlaySession {
  constructor(game, grade, user, { save = null } = {}) {
    this.game = game;
    this.world = game.world;
    this.grade = grade;
    this.user = user;
    this.progress = game.progress;
    this.settings = game.progress.settings;
    const look = this.progress.look || defaultLook(user && user.gender);
    this.look = look;
    this.player = new Player(this.world.physics, look.gender);
    this.player.setHeight(resolveLook(look).heightM);
    this.input = game.input;
    this.hud = game.hud;
    this.chat = game.hud.chat;
    this.ui = game.ui;
    this.audio = game.audio;
    this.inter = game.interactions;
    this.npcs = game.npcs;
    this.paper = game.paper;
    this.library = game.library;
    this.elevator = game.elevator;
    this.avatar = game.avatar;
    this.save = save;
    this.lastKey = null;
    this.prevState = null;
    this.attendance = save && save.attendance ? { ...save.attendance } : {};
    this.zone = 'lobby';
    this.target = null;
    this.joyHold = 0;
    this.schedTick = 0;
    this.saveTick = 5;
    this.state = null;
    this.visKey = '';
    this.subUntil = 0;
    this.forceVisible = null;
    this.tray = null; // { bites }
    this.announcedDay = save && save.announced ? save.day : 0;
    this.ended = false;
    this.dyn = [];
    this.dynT = 0;
    this.player.onStep = (amp) => this.audio.footstep(0.6 + amp * 0.5);
    this.player.onLand = () => this.audio.footstep(1.4);
    this.classwork = new Classwork(this);
    if (!game.gym) game.gym = new Gym(this);
    this.gym = game.gym;
    this.gym.play = this;
    this.announce = new Announcements(this);
    this.inGym = false;
  }

  playerName() {
    const e = this.user && this.user.email ? this.user.email : 'student@gmail.com';
    const n = e.split('@')[0].replace(/[._\d]+/g, ' ').trim().split(' ')[0] || 'Student';
    return n.charAt(0).toUpperCase() + n.slice(1);
  }

  sched() {
    const c = this.game.clock;
    return getScheduleState(c.minutes, this.grade, c.day);
  }

  start() {
    const p = this.player;
    const sv = this.save;
    if (sv && typeof sv.x === 'number') {
      const y = this.world.physics.groundAt(sv.x, sv.z, (sv.y || 0) + 0.5) ?? (sv.y || 0);
      p.spawn(sv.x, sv.z, sv.yaw || 0, y);
    } else p.spawn(L.SPAWN.x, L.SPAWN.z, L.SPAWN.yaw);
    for (const g of this.world.zones.values()) g.visible = true;
    this.npcs.setup(this.settings.students, hash((this.user ? this.user.email : 'guest') + ':' + this.grade));
    this.avatar.setLook(this.look);
    this.avatar.setLayer(1);
    this.state = this.sched();
    this.lastKey = this.state.key;
    this.prevState = this.state;
    const s = this.state;
    this.npcs.reset(s);
    this.hud.show();
    this.chat.clear();
    this.chat.audio = this.audio;
    this.chat.setTarget(null);
    this.chat.onSend = (text, target) => this.onChat(text, target);
    this.chat.onOpen = (open) => { if (open) this.input.reset(); };
    this.input.setEnabled(true);
    this.input.isTyping = () => this.chat.typing || this.library.isOpen || this.paper.isOpen;
    this.hud.onUse = () => { this.input.useRequested = true; };
    this.hud.onSchedule = () => this.toggleSchedule();
    this.hud.onPaper = () => this.openPaper();
    this.hud.onAction = (id, ev) => this.onAction(id, ev);
    this.game.gr.r.shadowMap.needsUpdate = true;
    if (s.phase === 'class') this.beginClass(s, true);
    this.welcome(s, sv ? `Welcome back! Day ${this.game.clock.day}.` : `Welcome to ${ordinal(this.grade)} grade!`);
    this.chat.add('School Life', `Tap the chat to talk to anyone. Your classmates: ${this.npcs.students.slice(0, 4).map((n) => n.name).join(', ')}...`, 'system');
    this.updateVisibility(true);
    this.refreshActions();
  }

  /** First message of a school day (and the 8:00 AM bell). */
  welcome(s, hello) {
    const clock = formatTime(this.game.clock.date());
    if (s.phase === 'class') {
      if (this.game.clock.minutes - s.startMin < 0.1) this.audio.bell(3.0);
      this.ui.toast(`${hello} It's ${clock}. Period ${s.period}: <b>${s.cls}</b> in ${roomIn(s.room)}.${s.lunch ? '' : ' Be there by ' + formatTime(s.lateAt) + '!'}`, 'bell', { big: true, ms: 5200 });
    } else {
      this.ui.toast(`${hello} Next up: <b>${s.cls}</b> in ${roomIn(s.room)} at ${formatTime(s.start)}.`, 'bell', { big: true, ms: 4600 });
    }
  }

  stop() {
    this.saveNow(true);
    this.classwork.stop();
    if (this.inGym) this.gym.stopClass();
    this.inGym = false;
    if (this.announce.active) this.announce.finish(false);
    this.hud.hide();
    this.input.setEnabled(false);
    if (this.paper.isOpen) this.paper.close();
    if (this.library.isOpen) this.library.close();
    if (this.player.seat) {
      this.player.seat.occupant = null;
      this.player.seat = null;
    }
    for (const s of this.world.seats) if (s.occupant === 'player') s.occupant = null;
    for (const g of this.world.zones.values()) g.visible = true;
    this.avatar.hide();
    this.npcs.playerTray = null;
  }

  // ---------------------------------------------------------------- saving
  saveNow(force = false) {
    if (this.ended) return;
    const p = this.player;
    const s = this.state || this.sched();
    const seat = p.seat;
    this.progress.setSave({
      grade: this.grade,
      day: this.game.clock.day,
      minutes: this.game.clock.minutes,
      x: seat ? seat.ax : p.pos.x,
      y: seat ? seat.y : p.pos.y,
      z: seat ? seat.az : p.pos.z,
      yaw: p.yaw,
      where: s.phase === 'class' ? s.cls : 'Hallway',
      attendance: this.attendance,
      announced: this.announcedDay === this.game.clock.day,
    });
    this.progress.flush(force);
  }

  // ---------------------------------------------------------------- debug helpers (used by the tests)
  teleport(x, z, yaw = 0, pitch = -0.05, y = null) {
    const p = this.player;
    if (p.seat) { p.seat.occupant = null; p.seat = null; }
    p.trans = null;
    p._camOverride = null;
    const gy = y !== null ? y : this.world.physics.groundAt(x, z, 0.5) ?? 0;
    p.spawn(x, z, yaw, gy);
    p.pitch = pitch;
  }

  fastForward(sec) {
    const g = this.game;
    const steps = Math.ceil(sec / 0.05);
    for (let i = 0; i < steps; i++) {
      g.clock.advance(0.05);
      this.update(0.05, g.now());
      if (this.ended) break;
    }
  }

  lookAt(x, y, z) {
    const p = this.player;
    const cy = p.pos.y + p.eye;
    p.yaw = Math.atan2(-(x - p.pos.x), -(z - p.pos.z));
    p.pitch = Math.atan2(y - cy, Math.hypot(x - p.pos.x, z - p.pos.z));
  }

  freeSeatNear(maxDist = 3) {
    const p = this.player;
    let best = null, bd = maxDist * maxDist;
    for (const s of this.world.seats) {
      if (s.occupant) continue;
      const d = (s.x - p.pos.x) ** 2 + (s.z - p.pos.z) ** 2;
      if (d < bd && Math.abs(s.y - p.pos.y) < 1 && L.zoneAt(s.x, s.y + 0.5, s.z) === this.zone) { bd = d; best = s; }
    }
    return best && { x: best.x, y: best.y + best.seatH + 0.15, z: best.z };
  }

  openDoor(id) {
    const d = this.world.doors.get(id);
    if (d) this.world.doors.open(d, 'player');
  }

  sitNearest() {
    const p = this.player;
    let best = null, bd = 1e9;
    for (const s of this.world.seats) {
      if (s.occupant || Math.abs(s.y - p.pos.y) > 1) continue;
      const d = (s.x - p.pos.x) ** 2 + (s.z - p.pos.z) ** 2;
      if (d < bd) { bd = d; best = s; }
    }
    if (best) this.use({ type: 'seat', seat: best });
    return best;
  }

  // ---------------------------------------------------------------- schedule panel
  toggleSchedule() {
    if (this.hud.scheduleOpen) {
      this.hud.closeSchedule();
      this.audio.click();
      return;
    }
    this.audio.click();
    this.input.reset();
    this.hud.openSchedule(this.sched(), this.game.now(), this.grade, {
      onResume: () => {
        this.audio.click();
        this.hud.closeSchedule();
      },
      onMenu: () => {
        this.audio.click();
        this.hud.closeSchedule();
        this.ui.emit('mainmenu');
      },
    });
  }

  att(s) {
    const k = s.day + ':' + s.index;
    if (!this.attendance[k]) this.attendance[k] = { arrived: false, late: false, warned: false };
    return this.attendance[k];
  }

  hereRoom() {
    return L.roomOfZone(this.zone === 'office' ? 'r106' : this.zone);
  }

  status() {
    const s = this.state;
    const seat = this.player.seat;
    if (s.phase === 'after') return { text: 'Thanks for playing!', cls: 'ok' };
    const a = this.att(s);
    const where = roomIn(s.room);
    if (this.hereRoom() === s.room) {
      if (s.phase !== 'class') return { text: 'Ready for class!', cls: 'ok' };
      if (s.lunch) return { text: this.tray ? (this.tray.bites > 0 ? 'Enjoy your lunch!' : 'Lunch done. Yum!') : 'Get your lunch!', cls: 'ok' };
      if (s.room === 210) return { text: this.gym.phase === 'free' ? 'Free play!' : 'Huddle up with Coach!', cls: 'ok' };
      if (seat && seat.room === s.room) return a.late ? { text: 'In class (late)', cls: 'warn' } : { text: 'In class! Great job.', cls: 'ok' };
      return { text: a.late ? 'Late! Find a seat' : 'Find a seat!', cls: 'warn' };
    }
    if (this.zone === 'bathB' || this.zone === 'bathG') return { text: 'In the bathroom', cls: 'warn' };
    if (s.phase === 'class' && s.late) return { text: `LATE! Go to ${where}`, cls: 'late' };
    if (s.phase === 'class') return s.lunch ? { text: 'Lunch is in the Cafeteria (upstairs)', cls: 'warn' } : { text: `Go to ${where} by ${formatTime(s.lateAt)}`, cls: 'warn' };
    return { text: `Next: ${where} at ${formatTime(s.start)}`, cls: 'warn' };
  }

  // ---------------------------------------------------------------- paper
  openPaper() {
    const sh = this.classwork.sheet();
    this.audio.page();
    if (!sh) {
      this.ui.toast('No paper right now. Your teacher hands out work during class!', 'paper', { ms: 2400 });
      return;
    }
    this.input.reset();
    this.hud.paperAlert(false);
    this.paper.onChange = () => this.classwork.saveSheet(sh);
    this.paper.onClose = () => this.classwork.saveSheet(sh);
    this.paper.open(sh);
  }

  // ---------------------------------------------------------------- HUD action buttons
  refreshActions() {
    this.hud.setActions(this.gym ? this.gym.actions() : []);
  }

  onAction(id, ev) {
    if (id === 'shoot') {
      if (ev === 'down') this.gym.shootStart();
      else this.gym.shootRelease();
    } else if (ev === 'down') {
      if (id === 'dropBall') this.gym.drop(false);
      else if (id === 'volley') this.gym.volleyAction();
      else if (id === 'quitVolley') this.gym.endVolleyball();
    }
  }

  // ---------------------------------------------------------------- using things
  async use(it) {
    const ui = this.ui;
    const p = this.player;
    if (p.seat && !p.busy) {
      if (p.seat.room === 220 && this.tray && this.tray.bites > 0) {
        this.tray.bites--;
        this.audio.bite();
        if (this.tray.bites === 0) {
          this.audio.success();
          ui.toast(`Yum! You finished your ${lunchFor(this.game.clock.day).main}.`, 'tray', { ms: 2600 });
          this.progress.addStat('lunches', 1);
        }
        return;
      }
      p.seat.occupant = null;
      p.standUp();
      this.audio.sit();
      return;
    }
    if (!it) return;
    switch (it.type) {
      case 'door': {
        const r = this.world.doors.toggle(it.door);
        if (r === 'locked') {
          if (it.door.locked === 'office') ui.toast("The Principal's Office is closed &mdash; you can't go in yet!", 'lock');
          else if (it.door.locked === 'soon') ui.toast('The Music Room is coming soon!', 'lock');
          else ui.toast("The doors are locked. You can't leave school in the demo!", 'lock');
        }
        break;
      }
      case 'seat': {
        const seat = it.seat;
        if (seat.occupant) {
          ui.toast('Someone is already sitting there!', 'info', { ms: 1800 });
          this.audio.error();
          return;
        }
        if (this.gym.holding) this.gym.drop(false);
        seat.occupant = 'player';
        this.npcs.seatTaken(seat);
        p.sit(seat);
        this.audio.sit();
        const s = this.state;
        if (seat.room === s.room && s.phase === 'class' && !s.lunch && s.room !== 210) {
          const late = this.att(s).late;
          setTimeout(() => {
            if (late) ui.toast(`You're in <b>${s.cls}</b>, but you were late.`, 'clock', { ms: 2600 });
            else {
              this.audio.success();
              ui.toast(`You're in class: <b>${s.cls}</b>!`, 'star', { ms: 2600 });
            }
          }, 650);
        }
        if (seat.room === 220 && this.tray && this.tray.bites > 0) setTimeout(() => ui.toast('Tap <b>USE</b> to take a bite!', 'tray', { ms: 2600 }), 700);
        break;
      }
      case 'teacher':
        this.audio.page();
        if (!this.classwork.teacherCheck()) this.talkTo(it.person);
        break;
      case 'person':
        this.talkTo(it.person);
        break;
      case 'info':
        ui.toast(it.msg, it.icon || 'info', { ms: 3200 });
        this.audio.chime();
        break;
      case 'fountain':
        this.audio.slurp();
        ui.toast('Ahh, refreshing!', 'info', { ms: 1800 });
        break;
      case 'books':
        this.audio.page();
        this.input.reset();
        this.library.onRead = (book) => {
          this.progress.readBook(book.id);
          this.audio.success();
          ui.toast(`You read the first chapter of <b>&ldquo;${book.title}&rdquo;</b>!`, 'book', { ms: 3000 });
        };
        await this.library.open(this.progress.stats.booksRead.slice());
        break;
      case 'computer':
        this.audio.click();
        ui.toast('The library computers are coming in a future update!', 'info');
        break;
      case 'piano':
        this.audio.piano();
        ui.toast('You played a little tune on the piano!', 'star', { ms: 2400 });
        break;
      case 'stall': {
        this.input.reset();
        const c = await ui.choose('Bathroom stall', [
          { id: 'pee', label: 'Pee', icon: 'door' },
          { id: 'poop', label: 'Poop', icon: 'door' },
        ]);
        if (!c) return;
        await ui.fadeOut('. . .', '');
        if (c === 'pee') this.audio.tinkle();
        await new Promise((r) => setTimeout(r, c === 'pee' ? 2200 : 3200));
        this.audio.flush();
        await new Promise((r) => setTimeout(r, 900));
        await ui.fadeIn();
        ui.toast('Ahh, much better! Don\'t forget to wash your hands. 🧼', 'info', { ms: 2800 });
        break;
      }
      case 'sink':
        this.audio.water(2.2);
        ui.toast('Your hands are squeaky clean! 🧼✨', 'star', { ms: 2400 });
        break;
      case 'mirror':
        this.audio.chime();
        ui.toast(`Looking good, ${this.playerName()}! 😎`, 'star', { ms: 2400 });
        break;
      case 'elevatorCall': {
        const r = this.elevator.call(it.floor);
        if (r === 'coming') ui.toast('The elevator is on its way...', 'info', { ms: 1800 });
        this.audio.click();
        break;
      }
      case 'elevatorRide': {
        const f = this.elevator.ride();
        if (f) ui.toast(`Going to the ${f === 2 ? '2nd' : '1st'} floor...`, 'info', { ms: 1800 });
        this.audio.click();
        break;
      }
      case 'duffel':
        this.input.reset();
        if (this.state.room !== 210 || this.state.phase !== 'class') {
          ui.toast("That's Coach Davis's bag. You can use it during gym class!", 'lock', { ms: 2600 });
          return;
        }
        if (this.gym.phase !== 'free') {
          ui.toast('Wait for Coach Davis to say you can play!', 'info', { ms: 2400 });
          return;
        }
        await this.gym.openBag();
        break;
      case 'lunch': {
        const s = this.state;
        if (!(s.lunch && s.phase === 'class')) {
          ui.toast('The lunch line opens 5th period.', 'tray', { ms: 2400 });
          return;
        }
        if (this.tray) {
          ui.toast(this.tray.bites > 0 ? 'You already have your lunch! Find a seat.' : 'You already ate! 😄', 'tray', { ms: 2200 });
          return;
        }
        const menu = lunchFor(this.game.clock.day);
        this.tray = { bites: 6 };
        this.audio.tray();
        this.chat.add('Ms. Rosa', `Here you go, honey! Today we have ${menu.full}. Enjoy!`, 'teacher');
        ui.toast(`You got lunch: <b>${menu.short}</b>. Find a seat and eat!`, 'tray', { ms: 3200 });
        const lady = this.npcs.teacherOf(220);
        if (lady) lady.gesture = 1.4;
        break;
      }
      case 'trash':
        if (this.tray) {
          this.tray = null;
          this.audio.tray();
          ui.toast('Tray thrown away. Thanks for cleaning up!', 'star', { ms: 2000 });
        } else ui.toast('Nothing to throw away.', 'info', { ms: 1400 });
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------- chat
  talkTo(person) {
    this.input.reset();
    this.chat.open(person);
    if (person) {
      person.lookAt = this.player.pos;
      setTimeout(() => { person.lookAt = null; }, 6000);
    }
  }

  chatContext(who) {
    const s = this.state;
    const next = s.phase === 'class' ? s.next : s;
    const cw = this.classwork.chatContext();
    return {
      me: this.playerName(),
      grade: this.grade,
      cls: s.cls,
      where: roomLabel(s.room),
      next: next ? { cls: next.cls, where: roomLabel(next.room) } : null,
      time: formatTime(this.game.now()),
      bellIn: s.phase !== 'after' ? formatCountdown(s.msToBell) : null,
      teacherName: this.npcs.teacherOf(s.room) ? this.npcs.teacherOf(s.room).name : null,
      ...cw,
      isTeacher: !!(who && who.teacher),
    };
  }

  onChat(text, target) {
    this.chat.add(this.playerName(), text, 'me');
    if (this.classwork.onPlayerChat(text)) return;
    if (this.classwork.playerSaidHere(text)) return;
    if (this.gym.playerSaidHere(text)) return;
    let who = null;
    for (const w of text.toLowerCase().split(/[^a-zñáéíóú.]+/)) {
      if (w.length < 3) continue;
      const n = this.npcs.byName(w.replace(/\.$/, ''));
      if (n && n.visible && Math.hypot(n.x - this.player.pos.x, n.z - this.player.pos.z) < 14) { who = n; break; }
    }
    if (!who && target && target.visible) who = target;
    if (!who) who = this.npcs.nearest(this.player.pos, 6, (n) => !n.principal);
    if (!who) {
      setTimeout(() => this.chat.add('School Life', 'Nobody is close enough to hear you. Walk up to someone and try again!', 'system'), 400);
      return;
    }
    const ans = reply(who, text, this.chatContext(who));
    const delay = 700 + Math.min(2600, ans.length * 32);
    this.chat.setTyping(who.name);
    who.lookAt = this.player.pos;
    setTimeout(() => {
      this.chat.setTyping(null);
      if (this.game.play !== this) return;
      this.chat.add(who.name, ans, who.teacher ? 'teacher' : 'student');
      who.gesture = 1.4;
      setTimeout(() => { who.lookAt = null; }, 4000);
    }, delay);
  }

  // ---------------------------------------------------------------- visibility
  updateVisibility(force = false) {
    const W = this.world;
    const z = this.zone === 'office' ? 'r106' : this.zone;
    const open = {};
    for (const d of W.doors.list) {
      const dz = L.doorZone(d);
      if (dz && (d.t > 0.001 || d.target === 1)) open[dz] = true;
    }
    const inRoom = ROOM_ZONES.includes(z);
    const hallVisible = !inRoom || !!open[z] || this.nearDoorOf(z);
    let key = z + ':' + (hallVisible ? 1 : 0);
    const vis = { global: true, exterior: true };
    if (hallVisible) vis.corridor = vis.lobby = vis.floor2 = true;
    for (const rz of ROOM_ZONES) {
      const v = rz === z || (hallVisible && !!open[rz]);
      vis[rz] = v;
      key += v ? '1' : '0';
    }
    if (this.forceVisible) for (const fz of this.forceVisible) { vis[fz] = true; key += fz; }
    if (!force && key === this.visKey) return this.vis;
    this.visKey = key;
    for (const [name, g] of W.zones) g.visible = !!vis[name];
    this.vis = vis;
    return vis;
  }

  nearDoorOf(zone) {
    const p = this.player.pos;
    for (const d of this.world.doors.list) {
      if (L.doorZone(d) !== zone) continue;
      const dx = p.x - d.center.x, dz = p.z - d.center.z;
      if (dx * dx + dz * dz < 1.0 && Math.abs(p.y + 1.1 - d.center.y) < 1.5) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- the school day
  beginClass(s, resume = false) {
    if (s.room === 210) {
      this.inGym = true;
      this.gym.startClass(s, resume);
    } else this.classwork.start(s, resume);
  }

  endClass() {
    this.classwork.stop();
    if (this.inGym) this.gym.stopClass();
    this.inGym = false;
    this.hud.setPaperVisible(false);
    this.refreshActions();
  }

  onPhaseChange(prev, s) {
    const ui = this.ui;
    if (s.phase === 'class') {
      this.audio.bell(3.0, this.zone !== 'corridor' && this.zone !== 'floor2' && this.zone !== 'lobby');
      ui.toast(`<b>Period ${s.period}</b> &middot; ${s.cls} in ${roomIn(s.room)}.${s.lunch ? ' Enjoy your lunch!' : ' Late at ' + formatTime(s.lateAt) + '!'}`, 'bell', { big: true, ms: 4600 });
      this.beginClass(s);
    } else if (s.phase === 'passing') {
      this.endClass();
      if (prev && prev.lunch && this.tray) this.tray = null;
      ui.toast(`Class is over! Next: <b>${s.cls}</b> in ${roomIn(s.room)} at ${formatTime(s.start)}.`, 'clock', { ms: 4200 });
      this.audio.chime();
      this.npcs.goToRoom(s.room, s);
      if (prev && prev.phase === 'class' && this.att(prev).arrived) this.progress.addStat('classes', 1);
    } else if (s.phase === 'after') {
      this.endClass();
      if (prev && prev.phase === 'class' && this.att(prev).arrived) this.progress.addStat('classes', 1);
      this.endOfDemo();
    }
  }

  checkAttendance(s) {
    if (s.phase === 'after') return;
    const a = this.att(s);
    if (!a.arrived && this.hereRoom() === s.room) {
      a.arrived = true;
      if (s.phase === 'class' && s.late) {
        a.late = true;
        this.progress.addStat('late', 1);
        this.ui.toast(`You made it to <b>${s.cls}</b>, but you're late.`, 'clock', { ms: 3200 });
      }
    }
    if (s.phase === 'class' && s.late && !a.arrived && !a.warned) {
      a.warned = true;
      a.late = true;
      this.audio.error();
      this.ui.toast(`You're late for <b>${s.cls}</b>! Get to ${roomIn(s.room)}.`, 'clock', { ms: 4200 });
    }
  }

  /** 8th period is over: thanks for playing the demo! */
  async endOfDemo() {
    if (this.ended) return;
    this.audio.bell(3.5);
    const day = this.game.clock.day;
    this.progress.addStat('days', 1);
    this.progress.setSave(null);
    this.progress.data.nextDay = day + 1;
    this.progress.data.lastGrade = this.grade;
    this.progress.newDay();
    this.progress.flush(true);
    this.ended = true;
    this.ui.toast("That's the 8th period bell! School's out!", 'bell', { big: true, ms: 3000 });
    this.input.reset();
    await new Promise((r) => setTimeout(r, this.game.debug.enabled ? 300 : 2600));
    if (this.game.play !== this) return;
    this.ui.emit('demoOver');
  }

  // ---------------------------------------------------------------- dynamic Use targets (people, elevator panel)
  updateDynamic() {
    const d = this.dyn;
    d.length = 0;
    const pz = this.zone === 'office' ? 'r106' : this.zone;
    const pos = this.player.pos;
    for (const n of this.npcs.all) {
      if (!n.visible || n.principal) continue;
      const dist = Math.hypot(n.x - pos.x, n.z - pos.z);
      if (dist > 4 || Math.abs(n.y - pos.y) > 1.5) continue;
      const head = n.y + (n.sit > 0.5 ? 1.05 : 1.45) * (n.rig.scale || 1);
      if (n.teacher) {
        const cw = this.classwork.c;
        const check = cw && cw.s.room === n.room && cw.kind !== 'none' && this.hereRoom() === n.room;
        d.push({ type: check ? 'teacher' : 'person', person: n, x: n.x, y: head, z: n.z, radius: 0.42, reach: 2.6, label: check ? (cw.kind === 'mc' ? `Show your paper to ${n.name}` : `Talk to ${n.name}`) : `Talk to ${n.name}`, zones: [pz] });
      } else {
        d.push({ type: 'person', person: n, x: n.x, y: head, z: n.z, radius: 0.32, reach: 2.4, label: `Talk to ${n.name}`, zones: [pz] });
      }
    }
    if (this.elevator.inside(pos)) d.push(this.elevator.panelItem);
  }

  // ---------------------------------------------------------------- per frame
  update(dt, now) {
    const p = this.player;
    const hud = this.hud;
    const inp = this.input;
    const modal = hud.scheduleOpen || this.paper.isOpen || this.library.isOpen || this.ui.chooseOpen || this.chat.typing || this.announce.active || this.ended;

    if (inp.take('scheduleRequested') && !this.announce.active) this.toggleSchedule();
    if (inp.take('chatRequested') && !this.announce.active) this.chat.open();
    if (inp.take('escapeRequested')) {
      if (hud.scheduleOpen) this.toggleSchedule();
      else if (this.paper.isOpen) this.paper.close();
      else if (this.library.isOpen) this.library.close();
      else if (this.chat.isOpen) this.chat.close();
      else if (p.seat && !p.busy) this.use(null);
    }
    const mv = modal ? { x: 0, y: 0, turn: 0 } : inp.poll();
    const lk = inp.consumeLook();
    if (!modal && !p.busy) p.look(lk.dx, lk.dy, lk.type);
    if (p.seat && !p.busy && Math.hypot(mv.x, mv.y) > 0.6) {
      this.joyHold += dt;
      if (this.joyHold > 0.25) {
        this.joyHold = 0;
        p.seat.occupant = null;
        p.standUp();
        this.audio.sit();
      }
    } else this.joyHold = 0;
    p.update(dt, mv, this.audio);
    this.elevator.update(dt, p);
    this.zone = L.zoneAt(p.pos.x, p.pos.y + 0.5, p.pos.z);

    // camera (the announcements cutscene takes over)
    const cam = this.game.camera;
    if (!this.announce.update(dt, cam)) p.applyCamera(cam);
    cam.getWorldDirection(_dir);
    let label = null, ready = false;
    this.dynT -= dt;
    if (this.dynT <= 0) {
      this.dynT = 0.15;
      this.updateDynamic();
    }
    if (!modal && !p.busy) {
      if (p.seat) {
        label = p.seat.room === 220 && this.tray && this.tray.bites > 0 ? 'Eat lunch' : 'Stand up';
        ready = true;
        this.target = null;
      } else {
        this.target = this.inter.pick(cam.position, _dir, this.zone, 0.36, this.dyn);
        if (this.target) {
          label = this.inter.label(this.target);
          ready = this.inter.ready(this.target);
        }
      }
    }
    hud.setTarget(label, ready);
    if (inp.take('useRequested') && !modal && !p.busy) this.use(this.target);

    // doors + people
    const actors = this.npcs.actorPositions();
    actors.push(p.pos);
    this.world.doors.update(dt, actors);
    const vis = this.updateVisibility();
    this.npcs.playerTray = this.tray ? this.trayPose() : null;
    this.npcs.update(dt, now, p, vis);
    this.gym.update(dt);

    // schedule, bells, attendance
    const s = this.sched();
    this.state = s;
    if (s.key !== this.lastKey) {
      this.onPhaseChange(this.prevState, s);
      this.lastKey = s.key;
    }
    this.prevState = s;
    this.checkAttendance(s);
    this.classwork.update(dt, s);
    hud.setPaperVisible(!!this.classwork.sheet());
    // morning announcements at 8:45
    const day = this.game.clock.day;
    const cm = this.game.clock.minutes;
    if (this.announcedDay !== day && cm >= ANNOUNCEMENTS_MIN && cm < ANNOUNCEMENTS_MIN + 5 && !this.ended) {
      this.announcedDay = day;
      if (!this.game.debug.noAnnounce) this.announce.start();
    }
    this.schedTick -= dt;
    if (this.schedTick <= 0) {
      this.schedTick = 0.25;
      hud.setSchedule(s, now, this.status());
      hud.tickSchedule(s, now, this.grade);
    }
    if (this.subUntil && performance.now() > this.subUntil && !this.announce.active) {
      this.subUntil = 0;
      hud.setSubtitle(null);
    }
    // your character in the bathroom mirror
    if (this.zone === 'bathB' || this.zone === 'bathG') {
      const sp = Math.min(1, p.speed / 3);
      this.avatar.draw(dt, { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw + PI, walk: sp, walkPhase: p.bobPhase, sit: 0, seat: null, lookPitch: p.pitch * 0.6 });
    } else this.avatar.hide();
    if (p.shootAnim > 0) p.shootAnim -= dt;
    // autosave
    this.saveTick -= dt;
    if (this.saveTick <= 0) {
      this.saveTick = 15;
      this.saveNow(false);
    }
    if (s.phase === 'after' && !this.ended && cm >= SCHOOL_END) this.endOfDemo();
  }

  /** Where your lunch tray is drawn: in your hands, or on the table when you sit. */
  trayPose() {
    const p = this.player;
    const empty = this.tray.bites <= 0;
    if (p.seat && p.seat.table) {
      const s = p.seat;
      return { x: s.x + (s.table.x - s.x) * 0.55, y: s.table.y + 0.012, z: s.z, yaw: s.yaw + PI / 2, empty };
    }
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    return { x: p.pos.x + fx * 0.42, y: p.pos.y + p.eye - 0.55, z: p.pos.z + fz * 0.42, yaw: p.yaw, empty };
  }
}
