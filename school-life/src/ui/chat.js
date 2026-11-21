// The chat (top left): talk to anyone. Classmates and teachers answer you.
import { icon } from './icons.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export class Chat {
  constructor(root, audio) {
    this.audio = audio;
    const el = document.createElement('div');
    el.id = 'chat';
    el.className = 'hidden';
    el.innerHTML = `
      <button id="chatBtn" class="hit" aria-label="Chat">${icon('chat')}<i class="badge hidden">0</i></button>
      <div class="chat-feed" aria-live="polite"></div>
      <div class="chat-panel hidden" role="dialog" aria-label="Chat">
        <div class="chat-head"><b>Chat</b><span class="chat-to"></span><button class="chat-x" aria-label="Close chat">${icon('close')}</button></div>
        <div class="chat-log"></div>
        <div class="chat-typing hidden"></div>
        <form class="chat-form" autocomplete="off">
          <input class="chat-input" type="text" maxlength="160" placeholder="Say something..." enterkeyhint="send" aria-label="Message">
          <button type="submit" class="chat-send" aria-label="Send">${icon('send')}</button>
        </form>
      </div>`;
    root.appendChild(el);
    this.el = el;
    this.feed = el.querySelector('.chat-feed');
    this.panel = el.querySelector('.chat-panel');
    this.log = el.querySelector('.chat-log');
    this.input = el.querySelector('.chat-input');
    this.toEl = el.querySelector('.chat-to');
    this.typingEl = el.querySelector('.chat-typing');
    this.badge = el.querySelector('.badge');
    this.unread = 0;
    this.target = null;
    this.onSend = null;
    this.onOpen = null;
    this.history = [];
    el.querySelector('#chatBtn').addEventListener('click', () => this.toggle());
    el.querySelector('.chat-x').addEventListener('click', () => this.close());
    el.querySelector('.chat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.input.value.trim();
      if (!text) return;
      this.input.value = '';
      if (this.onSend) this.onSend(text, this.target);
    });
    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') this.close();
    });
    this.input.addEventListener('keyup', (e) => e.stopPropagation());
  }

  show() {
    this.el.classList.remove('hidden');
  }

  hide() {
    this.close();
    this.el.classList.add('hidden');
  }

  get isOpen() {
    return !this.panel.classList.contains('hidden');
  }

  get typing() {
    return document.activeElement === this.input;
  }

  open(target) {
    if (target !== undefined) this.setTarget(target);
    this.panel.classList.remove('hidden');
    this.el.classList.add('open');
    this.unread = 0;
    this.badge.classList.add('hidden');
    this.log.scrollTop = this.log.scrollHeight;
    setTimeout(() => {
      try {
        this.input.focus({ preventScroll: true });
      } catch (e) {
        /* ignore */
      }
    }, 30);
    if (this.onOpen) this.onOpen(true);
  }

  close() {
    if (!this.isOpen) return;
    this.panel.classList.add('hidden');
    this.el.classList.remove('open');
    this.input.blur();
    if (this.onOpen) this.onOpen(false);
  }

  toggle() {
    if (this.audio) this.audio.click();
    if (this.isOpen) this.close();
    else this.open();
  }

  setTarget(person) {
    this.target = person || null;
    this.toEl.textContent = person ? 'To: ' + person.name : 'To: everyone nearby';
  }

  /** role: 'teacher' | 'student' | 'me' | 'system' | 'pa' */
  add(from, text, role = 'student') {
    const msg = { from, text, role, t: Date.now() };
    this.history.push(msg);
    if (this.history.length > 120) this.history.shift();
    const line = `<span class="who ${role}">${esc(from)}${role === 'system' ? '' : ':'}</span> <span class="tx">${esc(text)}</span>`;
    const row = document.createElement('div');
    row.className = 'msg ' + role;
    row.innerHTML = line;
    this.log.appendChild(row);
    while (this.log.children.length > 80) this.log.firstChild.remove();
    this.log.scrollTop = this.log.scrollHeight;
    // feed (when the panel is closed)
    const f = document.createElement('div');
    f.className = 'fmsg ' + role;
    f.innerHTML = line;
    this.feed.appendChild(f);
    while (this.feed.children.length > 4) this.feed.firstChild.remove();
    setTimeout(() => {
      f.classList.add('out');
      setTimeout(() => f.remove(), 600);
    }, 8000);
    if (!this.isOpen && role !== 'me') {
      this.unread = Math.min(99, this.unread + 1);
      this.badge.textContent = String(this.unread);
      this.badge.classList.remove('hidden');
    }
    if (role !== 'me' && this.audio) this.audio.message();
  }

  setTyping(name) {
    if (name) {
      this.typingEl.textContent = name + ' is typing...';
      this.typingEl.classList.remove('hidden');
    } else this.typingEl.classList.add('hidden');
  }

  clear() {
    this.log.innerHTML = '';
    this.feed.innerHTML = '';
    this.history = [];
    this.unread = 0;
    this.badge.classList.add('hidden');
  }
}
