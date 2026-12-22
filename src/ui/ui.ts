import { shuffle } from '../core/math';
import { STAMPS, type SaveData, type StampId } from '../core/save';
import type { Sound } from '../core/audio';
import { kana, plain, ruby } from '../learning/japanese';
import type { Line, Option } from '../learning/dialogues';
import { WORDS, wordById, type Word } from '../learning/words';
import type { DecorItem } from '../world/garden';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Ném ra khi người chơi rời cuộc trò chuyện giữa chừng. */
export class Left extends Error {}

const ICON = {
  speak: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.500 9.500z"/><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>',
};
const speakBtn = (ja: string) => `<button class="speak" type="button" data-speak="${plain(ja).replace(/[&"<>]/g, '')}" aria-label="Nghe phát âm">${ICON.speak}</button>`;
const closeBtn = (label: string) => `<button class="close" type="button" data-close aria-label="${label}">${ICON.close}</button>`;
const romaji = (s: string) => (s ? `<p class="romaji">${ruby(s)}</p>` : '');

export class UI {
  private leave: ((e: Left) => void) | null = null;
  private advance: (() => void) | null = null;
  private sheetClosed: (() => void) | null = null;
  pitch = 1;

  constructor(private data: SaveData, private sound: Sound) {
    document.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-speak]');
      if (b) { e.stopPropagation(); this.voice(b.dataset.speak!, true); }
    });
    $('scrim').addEventListener('click', () => this.closeSheet());
    this.applySettings();
  }

  applySettings() {
    document.body.classList.toggle('no-romaji', !this.data.settings.romaji);
    document.body.classList.toggle('no-furigana', !this.data.settings.furigana);
  }

  private warned = false;
  voice(ja: string, force = false) {
    const ok = this.sound.speak(ja, { pitch: this.pitch, force });
    if (!ok && force && !this.warned) { this.warned = true; this.toast('Trình duyệt này chưa có giọng đọc tiếng Nhật. Chrome hoặc Safari thường có sẵn.', 5000); }
  }

  toast(text: string, ms = 2600) {
    const d = document.createElement('div');
    d.className = 'toast';
    d.textContent = text;
    $('toasts').append(d);
    setTimeout(() => d.remove(), ms);
  }

  // ——— Hội thoại ———
  private box(who: string, html: string): HTMLElement {
    const t = $('talk');
    t.hidden = false;
    t.innerHTML = `${who ? `<div class="who">${ruby(who)}</div>` : ''}${closeBtn('Rời cuộc trò chuyện')}${html}`;
    t.querySelector('[data-close]')!.addEventListener('click', () => this.quitTalk());
    return t;
  }
  private wait<T>(run: (done: (v: T) => void) => void): Promise<T> {
    return new Promise<T>((ok, no) => {
      this.leave = no;
      run((v) => { this.leave = null; this.advance = null; ok(v); });
    });
  }
  /** Esc hoặc nút đóng. Trả về true nếu có hội thoại đang mở. */
  quitTalk() {
    if (!this.leave) return false;
    const f = this.leave;
    this.leave = null; this.advance = null;
    f(new Left());
    return true;
  }
  endTalk() { $('talk').hidden = true; }
  /** Phím E, Space hoặc Enter. */
  next() { if (this.advance) { this.sound.tap(); this.advance(); return true; } return false; }
  /** Phím số để chọn đáp án. */
  pick(n: number) {
    const open = !$('sheet').hidden ? $('sheet') : $('talk');
    open.querySelectorAll<HTMLButtonElement>('.options button, .tiles .tile')[n]?.click();
  }

  say(who: string, l: Line, hideVi: boolean): Promise<void> {
    return this.wait((done) => {
      const t = this.box(who, `<div class="line">${speakBtn(l.ja)}<div><p class="ja" lang="ja">${ruby(l.ja)}</p>${romaji(l.romaji)}${hideVi ? '' : `<p class="vi">${ruby(l.vi)}</p>`}</div></div><div class="next"><button class="primary" type="button">Tiếp</button></div>`);
      this.advance = () => done();
      t.querySelector('.primary')!.addEventListener('click', () => this.next());
      this.voice(l.ja);
    });
  }

  explain(vi: string): Promise<void> {
    return this.wait((done) => {
      const t = this.box('', `<p class="ask" style="font-weight:700">${ruby(vi)}</p><div class="next"><button class="primary" type="button">Đã hiểu</button></div>`);
      this.advance = () => done();
      t.querySelector('.primary')!.addEventListener('click', () => this.next());
    });
  }

  /** Trả về số lần chọn sai. */
  choose(prompt: string, options: Option[]): Promise<number> {
    return this.wait((done) => {
      let wrong = 0;
      const list = shuffle(options);
      const t = this.box('', `<p class="ask">${ruby(prompt)}</p><div class="options">${list.map((o, i) => `<button type="button" data-i="${i}"><b lang="ja">${ruby(o.ja)}</b>${o.romaji ? `<small class="romaji">${ruby(o.romaji)}</small>` : ''}</button>`).join('')}</div><div class="after"></div>`);
      const after = t.querySelector<HTMLElement>('.after')!;
      t.querySelectorAll<HTMLButtonElement>('.options button').forEach((b) => b.addEventListener('click', () => {
        const o = list[Number(b.dataset.i)];
        if (b.disabled) return;
        if (!o.ok) {
          wrong++;
          b.classList.add('no');
          this.sound.bad();
          after.innerHTML = `<p class="why">${ruby(o.why ?? 'Chưa đúng, thử lại nhé.')}</p>`;
          return;
        }
        t.querySelectorAll<HTMLButtonElement>('.options button').forEach((x) => (x.disabled = true));
        b.classList.add('yes');
        this.sound.good();
        if (!o.ja.startsWith('¥')) this.voice(o.ja);
        after.innerHTML = `<p class="why ok">${ruby(o.ja)} ${ruby(o.vi)}</p><div class="next"><button class="primary" type="button">Tiếp</button></div>`;
        this.advance = () => done(wrong);
        after.querySelector('.primary')!.addEventListener('click', () => this.next());
      }));
    });
  }

  arrange(prompt: string, tiles: Line[], result: Line): Promise<number> {
    return this.wait((done) => {
      let wrong = 0, picked: number[] = [];
      let order = shuffle(tiles.map((_, i) => i));
      if (order.every((v, i) => v === i)) order = order.reverse();
      const tile = (i: number, off = false) => `<button class="tile" type="button" data-i="${i}" ${off ? 'disabled' : ''}><span lang="ja">${ruby(tiles[i].ja)}</span><small>${ruby(tiles[i].romaji)}</small></button>`;
      const t = this.box('', `<p class="ask">${ruby(prompt)}</p><div class="slots"></div><div class="tiles"></div><div class="after"></div>`);
      const slots = t.querySelector<HTMLElement>('.slots')!, pool = t.querySelector<HTMLElement>('.tiles')!, after = t.querySelector<HTMLElement>('.after')!;
      const draw = () => {
        slots.className = 'slots';
        slots.innerHTML = picked.map((i) => tile(i)).join('');
        pool.innerHTML = order.map((i) => tile(i, picked.includes(i))).join('');
        pool.querySelectorAll<HTMLButtonElement>('.tile').forEach((b) => b.addEventListener('click', () => { this.sound.tap(); this.voice(tiles[Number(b.dataset.i)].ja); picked.push(Number(b.dataset.i)); draw(); check(); }));
        slots.querySelectorAll<HTMLButtonElement>('.tile').forEach((b) => b.addEventListener('click', () => { picked = picked.filter((i) => i !== Number(b.dataset.i)); after.innerHTML = ''; draw(); }));
      };
      const check = () => {
        if (picked.length < tiles.length) return;
        if (!picked.every((v, i) => v === i)) {
          wrong++;
          this.sound.bad();
          slots.classList.add('no');
          after.innerHTML = '<p class="why">Chưa đúng thứ tự. Món ăn đứng trước を, rồi đến số lượng, câu xin đứng cuối. Chạm vào ô để gỡ ra.</p>';
          return;
        }
        slots.classList.add('yes');
        slots.querySelectorAll('button').forEach((b) => (b.disabled = false));
        pool.remove();
        this.sound.good();
        this.voice(result.ja);
        after.innerHTML = `<p class="why ok">${ruby(result.ja)} ${ruby(result.vi)}</p><div class="next"><button class="primary" type="button">Tiếp</button></div>`;
        this.advance = () => done(wrong);
        after.querySelector('.primary')!.addEventListener('click', () => this.next());
      };
      draw();
    });
  }

  stampFx(id: StampId): Promise<void> {
    $('talk').hidden = true;
    const d = document.createElement('div');
    d.className = 'big-stamp';
    d.innerHTML = `<i lang="ja">${STAMPS.find((s) => s.id === id)!.mark}</i>`;
    document.body.append(d);
    return new Promise((r) => setTimeout(() => { d.remove(); r(); }, 1700));
  }

  // ——— Thẻ từ ———
  wordCard(w: Word, gain: string, action?: { label: string; run: () => void }): Promise<void> {
    const c = $('card');
    c.hidden = false;
    c.innerHTML = `${closeBtn('Đóng thẻ')}
      <div class="big" lang="ja">${ruby(w.ja)}</div>
      <div class="meaning"><h2>${w.vi}</h2><p class="romaji" style="margin:0">${w.romaji}</p>${w.root ? `<span class="root">${w.root}</span>` : ''}</div>
      ${w.ex.ja ? `<div class="ex">${speakBtn(w.ex.ja)}<div><p class="ja" lang="ja">${ruby(w.ex.ja)}</p><p class="romaji">${w.ex.romaji}</p><p class="vi">${w.ex.vi}</p></div></div>` : ''}
      ${w.note ? `<p class="note">${w.note}</p>` : ''}
      <div class="next"><span class="gain">${gain}</span>${action ? `<button class="plain" type="button" data-act>${action.label}</button>` : ''}<button class="plain" type="button" data-speak="${plain(w.ja)}">Nghe lại</button><button class="primary" type="button" data-close>Đóng</button></div>`;
    this.voice(w.ja);
    return this.wait<void>((done) => {
      this.leave = () => done();
      this.advance = () => done();
      c.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => done()));
      c.querySelector('[data-act]')?.addEventListener('click', () => { action!.run(); done(); });
    }).then(() => { c.hidden = true; });
  }

  // ——— Bảng bên ———
  get sheetOpen() { return !$('sheet').hidden; }
  private openSheet(html: string): Promise<void> {
    const s = $('sheet');
    $('toasts').replaceChildren();
    s.className = 'sheet';
    s.innerHTML = closeBtn('Đóng') + html;
    s.hidden = $('scrim').hidden = false;
    s.scrollTop = 0;
    s.querySelector('[data-close]')!.addEventListener('click', () => this.closeSheet());
    if (this.sheetClosed) return Promise.resolve();
    return new Promise((r) => (this.sheetClosed = r));
  }
  closeSheet() {
    if (!this.sheetOpen) return false;
    $('sheet').hidden = $('scrim').hidden = true;
    const f = this.sheetClosed;
    this.sheetClosed = null;
    f?.();
    return true;
  }

  notebook(hints: Map<string, string>, onReview: () => void) {
    const known = WORDS.filter((w) => w.id in this.data.words), lost = WORDS.filter((w) => !(w.id in this.data.words));
    const p = this.openSheet(`<h2><span lang="ja">単語帳</span>Sổ từ vựng</h2>
      <p>${known.length} trên ${WORDS.length} từ đã khám phá. Đủ ba chấm hồng là đã thuộc.</p>
      <button class="primary" type="button" id="btn-review" ${known.length < 4 ? 'disabled' : ''}>Ôn tập 5 câu</button>
      ${known.length < 4 ? '<p style="margin:10px 0 0">Khám phá ít nhất 4 từ để bắt đầu ôn tập.</p>' : ''}
      <ul class="words">${known.map((w) => `<li>${speakBtn(w.ja)}<div><b lang="ja">${ruby(w.ja)}</b><p>${w.vi} <span class="romaji">${w.romaji}</span></p></div><span class="level" title="Mức nhớ">${[1, 2, 3].map((n) => `<i class="${this.data.words[w.id] >= n ? 'on' : ''}"></i>`).join('')}</span></li>`).join('')}
      ${lost.map((w) => `<li class="lost">Chưa khám phá: ${hints.get(w.id) ?? 'gom đủ 4 con dấu'}</li>`).join('')}</ul>`);
    $('btn-review').addEventListener('click', onReview);
    return p;
  }

  stampBook() {
    const got = this.data.stamps;
    return this.openSheet(`<h2><span lang="ja">印</span>Sổ con dấu</h2>
      <p>${got.length === 4 ? 'Bạn đã gom đủ. Đêm nào thị trấn cũng bắn pháo hoa.' : 'Trò chuyện với 4 người dân để gom đủ con dấu.'}</p>
      <div class="stamps">${STAMPS.map((s) => `<div class="${got.includes(s.id) ? 'got' : ''}"><i lang="ja">${s.mark}</i>${s.vi}</div>`).join('')}</div>`);
  }

  settings(onChange: () => void, onReset: () => void) {
    const S = this.data.settings;
    const rows: [keyof typeof S, string, string][] = [
      ['romaji', 'Romaji', 'Phiên âm Latinh dưới câu tiếng Nhật'],
      ['furigana', 'Furigana', 'Chữ kana nhỏ phía trên kanji'],
      ['voice', 'Tự đọc tiếng Nhật', this.sound.hasJapaneseVoice ? 'Dùng giọng Nhật có sẵn trong trình duyệt' : 'Trình duyệt này chưa có giọng tiếng Nhật'],
      ['music', 'Nhạc nền', 'Tiếng đàn koto ngẫu hứng'],
    ];
    const p = this.openSheet(`<h2><span lang="ja">設定</span>Cài đặt</h2><p>Tắt dần romaji rồi furigana khi bạn đã quen mặt chữ.</p>
      ${rows.map(([k, a, b]) => `<button class="toggle" type="button" role="switch" data-k="${k}" aria-checked="${S[k]}"><span>${a}<small>${b}</small></span><i></i></button>`).join('')}
      <h2 style="margin-top:28px;font-size:20px">Điều khiển</h2>
      <p>W A S D hoặc phím mũi tên để đi, Shift để chạy, Space để nhảy, E để tương tác, kéo chuột để xoay, lăn chuột để phóng to. Trên điện thoại: kéo nửa trái màn hình để đi, nửa phải để xoay.</p>
      <button class="plain" type="button" id="btn-reset">Xóa tiến trình và chơi lại từ đầu</button>`);
    $('sheet').querySelectorAll<HTMLButtonElement>('.toggle').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k as keyof typeof S;
      S[k] = !S[k];
      b.setAttribute('aria-checked', String(S[k]));
      this.applySettings();
      onChange();
    }));
    let armed = false;
    $('btn-reset').addEventListener('click', (e) => {
      if (armed) { onReset(); return; }
      armed = true;
      (e.target as HTMLElement).textContent = 'Nhấn lần nữa để xóa hết từ vựng, con dấu và khu vườn';
    });
    return p;
  }

  shop(items: DecorItem[], onPick: (d: DecorItem) => void) {
    const p = this.openSheet(`<h2><span lang="ja">わたしの庭</span>Vườn của bạn</h2>
      <p>Bạn có ${this.data.petals} cánh hoa. Khám phá từ mới, trả lời đúng và ôn tập để có thêm.</p>
      <div class="shop">${items.map((d) => `<button type="button" data-id="${d.id}" ${d.cost > this.data.petals ? 'disabled' : ''}><b lang="ja">${ruby(d.ja)}</b><span>${d.vi}</span><em>${d.cost} cánh hoa</em></button>`).join('')}</div>
      <p style="margin-top:16px">Muốn cất một món đã đặt, lại gần nó rồi nhấn E.</p>`);
    $('sheet').querySelectorAll<HTMLButtonElement>('.shop button').forEach((b) => b.addEventListener('click', () => { onPick(items.find((d) => d.id === b.dataset.id)!); }));
    return p;
  }

  /** Ôn tập: ưu tiên từ còn yếu, xen kẽ nhìn chữ và nghe âm. */
  review(onAnswer: (id: string, ok: boolean) => void) {
    const ids = shuffle(Object.keys(this.data.words)).sort((a, b) => this.data.words[a] - this.data.words[b]).slice(0, 5);
    const pool = Object.keys(this.data.words).map((id) => wordById.get(id)!).filter(Boolean);
    let score = 0;
    const ask = (i: number) => {
      if (i >= ids.length) {
        void this.openSheet(`<h2><span lang="ja">おつかれさま</span></h2><p>Bạn trả lời đúng ${score} trên ${ids.length} câu${score ? `, nhận ${score * 2} cánh hoa` : ''}.</p><button class="primary" type="button" id="btn-done">Trở lại thị trấn</button>`);
        $('btn-done').addEventListener('click', () => this.closeSheet());
        return;
      }
      const w = wordById.get(ids[i])!, reverse = i % 2 === 1;
      const opts = shuffle([w, ...shuffle(pool.filter((x) => x.id !== w.id)).slice(0, 3)]);
      void this.openSheet(`<div class="quiz"><h2><span lang="ja">復習</span>Ôn tập</h2><div class="bar"><i style="width:${(i / ids.length) * 100}%"></i></div>
        ${reverse ? `<p class="ask">Từ nào nghĩa là “${w.vi}”?</p>` : `<p class="ask">Từ này nghĩa là gì?</p><div class="big" lang="ja">${ruby(w.ja)}</div>`}
        <div class="options">${opts.map((o) => `<button type="button" data-id="${o.id}">${reverse ? `<b lang="ja">${ruby(o.ja)}</b>` : `<b>${o.vi}</b>`}</button>`).join('')}</div><div class="after"></div></div>`);
      if (!reverse) this.voice(w.ja);
      const s = $('sheet');
      s.querySelectorAll<HTMLButtonElement>('.options button').forEach((b) => b.addEventListener('click', () => {
        const ok = b.dataset.id === w.id;
        s.querySelectorAll<HTMLButtonElement>('.options button').forEach((x) => { x.disabled = true; if (x.dataset.id === w.id) x.classList.add('yes'); });
        if (ok) { score++; this.sound.good(); } else { b.classList.add('no'); this.sound.bad(); }
        if (reverse) this.voice(w.ja);
        onAnswer(w.id, ok);
        const after = s.querySelector('.after')!;
        after.innerHTML = `<p class="why ${ok ? 'ok' : ''}">${ruby(w.ja)} (${kana(w.ja)}, ${w.romaji}): ${w.vi}</p><div class="next"><button class="primary" type="button">${i + 1 < ids.length ? 'Câu tiếp' : 'Xem kết quả'}</button></div>`;
        const go = after.querySelector<HTMLButtonElement>('.primary')!;
        go.addEventListener('click', () => ask(i + 1));
        go.focus();
      }));
    };
    ask(0);
  }
}
