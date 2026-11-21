// The library catalog: search 15 real books, pick one up and read it.
import { icon } from './icons.js';
import { BOOKS, searchBooks } from '../game/books.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export class LibraryUI {
  constructor(root, audio) {
    this.audio = audio;
    const el = document.createElement('div');
    el.id = 'modal-library';
    el.className = 'modal hidden';
    root.appendChild(el);
    this.el = el;
    this.onRead = null;
    el.addEventListener('click', (e) => {
      if (e.target === el) this.close();
    });
  }

  get isOpen() {
    return !this.el.classList.contains('hidden');
  }

  open(read = []) {
    this.read = read;
    this.el.classList.remove('hidden');
    this.catalog('');
    return new Promise((r) => { this._resolve = r; });
  }

  close() {
    this.el.classList.add('hidden');
    this.el.innerHTML = '';
    const r = this._resolve;
    this._resolve = null;
    if (r) r();
  }

  catalog(q) {
    const list = searchBooks(q);
    this.el.innerHTML = `
      <div class="libcard pop-in" role="dialog" aria-label="Library catalog">
        <div class="lib-head">
          <div><h2>Library Catalog</h2><div class="sub">${BOOKS.length} books &middot; read ${this.read.length}</div></div>
          <button class="modal-close" id="libClose" aria-label="Close">${icon('close')}</button>
        </div>
        <label class="lib-search">${icon('search')}<input id="libQ" type="search" placeholder="Search by title, author or genre" value="${esc(q)}" autocomplete="off"></label>
        <div class="lib-list">
          ${list.length ? list.map((b) => `
            <button class="lib-book" data-id="${b.id}">
              <span class="spine" style="--c:${b.color}"><i></i></span>
              <span class="meta"><b>${esc(b.title)}</b><small>${esc(b.author)} &middot; ${b.year} &middot; ${esc(b.genre)}</small></span>
              ${this.read.includes(b.id) ? `<span class="done">${icon('check')}</span>` : ''}
            </button>`).join('') : '<div class="lib-empty">No books match that search.</div>'}
        </div>
      </div>`;
    const inp = this.el.querySelector('#libQ');
    inp.addEventListener('input', () => {
      const v = inp.value;
      const pos = inp.selectionStart;
      this.catalog(v);
      const ni = this.el.querySelector('#libQ');
      ni.focus();
      try { ni.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }
    });
    inp.addEventListener('keydown', (e) => e.stopPropagation());
    this.el.querySelector('#libClose').addEventListener('click', () => { this.audio.click(); this.close(); });
    this.el.querySelectorAll('.lib-book').forEach((b) => b.addEventListener('click', () => {
      this.audio.page();
      this.reader(BOOKS.find((x) => x.id === b.dataset.id), 0);
    }));
  }

  reader(book, page) {
    const n = book.pages.length;
    this.el.innerHTML = `
      <div class="book pop-in" role="dialog" aria-label="${esc(book.title)}">
        <div class="book-head" style="--c:${book.color}">
          <button class="round-btn small" id="bkBack" aria-label="Back to the catalog">${icon('back')}</button>
          <div><b>${esc(book.title)}</b><small>${esc(book.author)}, ${book.year}</small></div>
          <button class="modal-close" id="bkClose" aria-label="Close">${icon('close')}</button>
        </div>
        <div class="book-page">
          ${page === 0 ? `<div class="chapter">Chapter 1</div>` : ''}
          <p>${esc(book.pages[page])}</p>
        </div>
        <div class="book-foot">
          <button class="btn btn-small btn-grey" id="bkPrev" ${page === 0 ? 'disabled' : ''}>${icon('back')}<span>Back</span></button>
          <span class="pg">Page ${page + 1} of ${n}</span>
          <button class="btn btn-small btn-green" id="bkNext">${page === n - 1 ? icon('check') + '<span>Finish</span>' : '<span>Next</span>' + icon('play')}</button>
        </div>
      </div>`;
    this.el.querySelector('#bkBack').addEventListener('click', () => { this.audio.click(); this.catalog(''); });
    this.el.querySelector('#bkClose').addEventListener('click', () => { this.audio.click(); this.close(); });
    this.el.querySelector('#bkPrev').addEventListener('click', () => { this.audio.page(); this.reader(book, Math.max(0, page - 1)); });
    this.el.querySelector('#bkNext').addEventListener('click', () => {
      this.audio.page();
      if (page < n - 1) this.reader(book, page + 1);
      else {
        if (!this.read.includes(book.id)) this.read.push(book.id);
        if (this.onRead) this.onRead(book);
        this.catalog('');
      }
    });
  }
}
