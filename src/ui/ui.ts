import { shuffle } from '../core/math';
import { STAMPS, type Album, type Graphics, type SaveData, type StampId } from '../core/save';
import type { Sound } from '../core/audio';
import { kana, plain, ruby } from '../learning/japanese';
import { CONTENT, WORDS, wordById } from '../learning/content';
import type { Line, Option, Word } from '../learning/types';
import type { DecorItem } from '../world/garden';
import type { Area, Gate, Ride, Viewpoint } from '../world/region';
import { HAS_CITY, LINE, type RegionId, type RegionInfo } from '../world/regions';
import mapData from '../world/regions/shiba/map-data.json?url';
import { PERIODS } from '../world/sky';

/** Ghi nguồn bản đồ: điều kiện sử dụng của cả ba bộ dữ liệu, không được bỏ. ODbL còn đòi cho người chơi lấy được tệp dữ liệu rút ra từ OpenStreetMap. */
const out = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
const CREDITS = `<h2 style="margin-top:28px;font-size:20px" id="credits">Nguồn dữ liệu</h2>
  <p>Khu quanh Tháp Tokyo${HAS_CITY ? ' và thành phố Tokyo' : ''} dựng theo bản đồ thật, đã giản lược cho vừa trò chơi.</p>
  <dl class="credits">
    <dt>Đường, lối đi, bậc thang, móng nhà</dt><dd>${out('https://www.openstreetmap.org/copyright', '© OpenStreetMap contributors')}, giấy phép ${out('https://opendatacommons.org/licenses/odbl/1-0/', 'ODbL 1.0')}. <a href="${mapData}" download="sakura-machi-map-data.json">Tải tệp bản đồ của trò chơi</a>, cũng theo ODbL.</dd>
    <dt>Chiều cao nhà</dt><dd lang="ja">${out('https://www.mlit.go.jp/plateau/', '3D都市モデル（Project PLATEAU）港区（2025年度）')}（国土交通省）を加工して作成</dd>
    <dt>Địa hình</dt><dd lang="ja">${out('https://maps.gsi.go.jp/development/ichiran.html', '地理院タイル（標高タイル（基盤地図情報数値標高モデル））')}（国土地理院）を加工して作成</dd>${HAS_CITY ? `
    <dt>Thành phố Tokyo: đường, sông, ga, công viên, tháp mới</dt><dd>${out('https://www.openstreetmap.org/copyright', '© OpenStreetMap contributors')} (ODbL 1.0), qua ${out('https://openfreemap.org/', 'OpenFreeMap')} và ${out('https://www.openmaptiles.org/', '© OpenMapTiles')}. Dữ liệu rút ra nằm trong thư mục <a href="${import.meta.env.BASE_URL}tokyo/LICENSE.txt" target="_blank" rel="noopener">tokyo/</a> của trò chơi, cũng theo ODbL.</dd>
    <dt>Thành phố Tokyo: nhà</dt><dd lang="ja">${out('https://www.mlit.go.jp/plateau/', '3D都市モデル（Project PLATEAU）東京都23区（2020年度）')}（国土交通省）を加工して作成。${out('https://github.com/indigo-lab/plateau-tokyo23ku-building-mvt-2020', 'indigo-lab')} 配信タイルを使用</dd>
    <dt>Tên khu phố</dt><dd lang="ja">${out('https://www.post.japanpost.jp/zipcode/download.html', '郵便番号データ')}（日本郵便）を加工して作成</dd>
    <dt>Nắp cống</dt><dd>Vị trí theo danh sách nắp cống thiết kế của ${out('https://www.gesui.metro.tokyo.lg.jp/', '東京都下水道局')} và các quận. Hình trên nắp do trò chơi tự vẽ, không phải bản sao nắp thật.</dd>` : ''}
  </dl>`;

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Trên màn hình thấp, cuộn tới phần vừa hiện ra. */
const show = (e: HTMLElement) => e.scrollIntoView({ block: 'nearest' });

/** Ném ra khi người chơi rời cuộc trò chuyện giữa chừng. */
export class Left extends Error {}

const ICON = {
  speak: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.500 9.500z"/><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>',
};
export const speakBtn = (ja: string) => `<button class="speak" type="button" data-speak="${plain(ja).replace(/[&"<>]/g, '')}" aria-label="Nghe phát âm">${ICON.speak}</button>`;
export const closeBtn = (label: string) => `<button class="close" type="button" data-close aria-label="${label}">${ICON.close}</button>`;
const times = (now: number, best = -1) => `<div class="times" role="group" aria-label="Thời gian trong ngày">${PERIODS.map((p, i) => `<button type="button" data-p="${i}" aria-pressed="${i === now}" title="${p.vi}${i === best ? ', đẹp nhất ở đây' : ''}"><b lang="ja">${p.ja}</b>${i === best ? '<i></i>' : ''}</button>`).join('')}</div>`;
const romaji = (s: string) => (s ? `<p class="romaji">${ruby(s)}</p>` : '');

export class UI {
  /** Rời hộp thoại đang mở (Esc). Các bảng ở tệp khác (`covers.ts`) cũng đặt được. */
  leave: ((e: Left) => void) | null = null;
  /** Việc phím E, Space, Enter sẽ làm. */
  advance: (() => void) | null = null;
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
    if (matchMedia('(pointer: coarse)').matches) html = html.replace(/nhấn phím E|nhấn E/g, 'chạm vào nhãn').replace(/(nhấn|bấm) Esc/g, 'chạm nút ✕');
    const t = $('talk');
    t.hidden = false;
    t.innerHTML = `${who ? `<div class="who">${ruby(who)}</div>` : ''}${closeBtn('Rời cuộc trò chuyện')}<div class="scroll">${html}</div>`;
    t.querySelector('[data-close]')!.addEventListener('click', () => this.quitTalk());
    return t;
  }
  wait<T>(run: (done: (v: T) => void) => void): Promise<T> {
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
  endTalk() { $('talk').hidden = true; $('talk').replaceChildren(); }
  /** Phím E, Space hoặc Enter. */
  next() { if (this.advance) { this.sound.tap(); this.advance(); return true; } return false; }
  /** Phím số để chọn đáp án. */
  pick(n: number) {
    const open = [$('sheet'), $('talk')].find((e) => !e.hidden);
    open?.querySelectorAll<HTMLButtonElement>('.options button, .tiles .tile')[n]?.click();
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
          if (!b.classList.contains('no') && o.vi) b.insertAdjacentHTML('beforeend', `<small class="vi">${ruby(o.vi)}</small>`);
          b.classList.add('no');
          this.sound.bad();
          after.innerHTML = `<p class="why">${ruby(o.why ?? 'Chưa đúng, thử lại nhé.')}</p>`;
          show(after);
          return;
        }
        t.querySelectorAll<HTMLButtonElement>('.options button').forEach((x) => (x.disabled = true));
        b.classList.add('yes');
        this.sound.good();
        if (!o.ja.startsWith('¥')) this.voice(o.ja);
        after.innerHTML = `<p class="why ok">${ruby(o.ja)} ${ruby(o.vi)}</p><div class="next"><button class="primary" type="button">Tiếp</button></div>`;
        show(after);
        this.advance = () => done(wrong);
        after.querySelector('.primary')!.addEventListener('click', () => this.next());
      }));
    });
  }

  arrange(prompt: string, tiles: Line[], result: Line, hint = 'Chưa đúng thứ tự. Danh từ đứng trước trợ từ của nó, động từ đứng cuối câu.'): Promise<number> {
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
          after.innerHTML = `<p class="why">${ruby(hint)} Chạm vào ô để gỡ ra.</p>`;
          show(after);
          return;
        }
        slots.classList.add('yes');
        slots.querySelectorAll('button').forEach((b) => (b.disabled = true));
        pool.remove();
        this.sound.good();
        this.voice(result.ja);
        after.innerHTML = `<p class="why ok">${ruby(result.ja)} ${ruby(result.vi)}</p><div class="next"><button class="primary" type="button">Tiếp</button></div>`;
        show(after);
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
    c.innerHTML = `${closeBtn('Đóng thẻ')}<div class="scroll">
      <div class="big" lang="ja">${ruby(w.ja)}</div>
      <div class="meaning"><h2>${w.vi}</h2><p class="romaji" style="margin:0">${w.romaji}</p>${w.root ? `<span class="root">${w.root}</span>` : ''}</div>
      ${w.ex.ja ? `<div class="ex">${speakBtn(w.ex.ja)}<div><p class="ja" lang="ja">${ruby(w.ex.ja)}</p><p class="romaji">${w.ex.romaji}</p><p class="vi">${w.ex.vi}</p></div></div>` : ''}
      ${w.note ? `<p class="note">${w.note}</p>` : ''}
      <div class="next"><span class="gain">${gain}</span>${action ? `<button class="plain" type="button" data-act>${action.label}</button>` : ''}<button class="plain" type="button" data-speak="${plain(w.ja)}">Nghe lại</button><button class="primary" type="button" data-close>Đóng</button></div></div>`;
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
  openSheet(html: string, look = ''): Promise<void> {
    const s = $('sheet');
    $('toasts').replaceChildren();
    s.className = `sheet ${look}`;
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

  notebook(here: RegionId, hints: Map<string, string>, onReview: () => void) {
    const known = WORDS.filter((w) => w.id in this.data.words);
    const row = (w: Word) => w.id in this.data.words
      ? `<li>${speakBtn(w.ja)}<div><b lang="ja">${ruby(w.ja)}</b><p>${w.vi} <span class="romaji">${w.romaji}</span></p></div><span class="level" title="Mức nhớ">${[1, 2, 3].map((n) => `<i class="${this.data.words[w.id] >= n ? 'on' : ''}"></i>`).join('')}</span></li>`
      : '';
    /** Gộp từ chưa gặp theo khu vực, để biết nên đi đâu tìm. */
    const lost = (list: Word[]) => {
      const by = new Map<string, number>();
      for (const w of list) { const k = hints.get(w.id) ?? ''; by.set(k, (by.get(k) ?? 0) + 1); }
      return [...by].map(([k, n]) => `<li class="lost">Còn ${n} từ chưa gặp${k ? `: ${k}` : ''}</li>`).join('');
    };
    const groups = [...LINE].sort((a, b) => Number(b.id === here) - Number(a.id === here)).filter((r) => CONTENT[r.id].words.length).map((r) => {
      const list = CONTENT[r.id].words, got = list.filter((w) => w.id in this.data.words);
      return `<details ${r.id === here ? 'open' : ''}><summary><span lang="ja">${r.ja}</span> ${r.vi}<em>${got.length}/${list.length}</em></summary><ul class="words">${got.map(row).join('')}${lost(list.filter((w) => !got.includes(w)))}</ul></details>`;
    });
    const p = this.openSheet(`<h2><span lang="ja">単語帳</span>Sổ từ vựng</h2>
      <p>${known.length} trên ${WORDS.length} từ đã khám phá. Đủ ba chấm hồng là đã thuộc.</p>
      <button class="primary" type="button" id="btn-review" ${known.length < 4 ? 'disabled' : ''}>Ôn tập ${Math.min(5, Math.max(4, known.length))} câu</button>
      ${known.length < 4 ? '<p style="margin:10px 0 0">Khám phá ít nhất 4 từ để bắt đầu ôn tập.</p>' : ''}
      <div class="groups">${groups.join('')}</div>`);
    $('btn-review').addEventListener('click', onReview);
    return p;
  }

  /** Con dấu và bưu ảnh. */
  stampBook(album: Album) {
    const got = this.data.stamps, mark = (s: (typeof STAMPS)[number]) => `<div class="${got.includes(s.id) ? 'got' : ''}"><i lang="ja">${s.mark}</i>${s.vi}</div>`;
    const cards = Object.entries(album);
    return this.openSheet(`<h2><span lang="ja">旅の思い出</span>Kỷ niệm chuyến đi</h2>
      <p>${got.length} trên ${STAMPS.length} con dấu. Trò chuyện với người giữ dấu ở mỗi nơi để xin.</p>
      <h3>Sakuramachi</h3><div class="stamps">${STAMPS.filter((s) => s.region === 'town').map(mark).join('')}</div>
      <h3>Danh thắng</h3><div class="stamps">${STAMPS.filter((s) => s.region !== 'town').map(mark).join('')}</div>
      <h3>Bưu ảnh của bạn</h3>
      ${cards.length ? `<div class="album">${cards.map(([, p]) => `<figure><img loading="lazy" src="${p.src}" alt=""><figcaption>${p.vi}<small>${p.place}</small></figcaption></figure>`).join('')}</div>` : '<p>Đến một điểm ngắm cảnh có bảng 絶景 và bấm Chụp ảnh để có bưu ảnh đầu tiên.</p>'}`);
  }

  // ——— Bản đồ tuyến ———
  lineMap(here: RegionId, progress: (r: RegionInfo) => string, onRide: (id: RegionId) => void, onFilm: (() => void) | null) {
    const p = this.openSheet(`<h2><span lang="ja">路線図</span>Đi đâu hôm nay?</h2>
      <p>Tàu chạy cả ngày lẫn đêm. Chọn một ga để lên đường.</p>
      <ol class="line">${LINE.map((r) => `<li class="${r.id === here ? 'here' : ''}"><div><b lang="ja"><ruby>${r.ja}<rt>${r.ja === r.kana ? '' : r.kana}</rt></ruby></b> <span class="romaji">${r.romaji}</span><strong>${r.vi}</strong><p>${r.blurb}</p><small>${progress(r)}</small></div>${r.id === here ? `<em>Bạn đang ở đây${onFilm ? '<button class="plain" type="button" data-film>Xem lại cảnh mở đầu</button>' : ''}</em>` : `<button class="primary" type="button" data-go="${r.id}">Đi</button>`}</li>`).join('')}</ol>`);
    $('sheet').querySelectorAll<HTMLButtonElement>('[data-go]').forEach((b) => b.addEventListener('click', () => { this.closeSheet(); onRide(b.dataset.go as RegionId); }));
    $('sheet').querySelector('[data-film]')?.addEventListener('click', () => { this.closeSheet(); onFilm!(); });
    return p;
  }

  /** Khung cửa sổ tàu trong lúc vùng mới được dựng. Hoạt ảnh chạy bằng CSS nên không khựng khi máy đang bận. */
  trip(to: Pick<RegionInfo, 'ja' | 'kana' | 'romaji' | 'vi'>, period: number) {
    const t = $('trip');
    t.dataset.sky = String(period);
    t.innerHTML = `<div class="window" aria-hidden="true"><i class="sun"></i><i class="far"></i><i class="mid"></i><i class="poles"></i><i class="near"></i></div>
      <div class="notice"><p class="ja" lang="ja"><ruby>次<rt>つぎ</rt></ruby>は、${[1, 2].map(() => `<ruby>${to.ja}<rt>${to.ja === to.kana ? '' : to.kana}</rt></ruby>`).join('、')}です。</p><p class="romaji">Tsugi wa, ${to.romaji}, ${to.romaji} desu.</p><p class="vi">Ga tiếp theo: ${to.vi}.</p></div>`;
    t.hidden = false;
    t.classList.remove('gone');
    this.voice(`次は、${to.ja}、${to.ja}です。`);
  }
  gateScreen(g: Gate) {
    const t = $('trip');
    t.dataset.sky = 'gate';
    t.innerHTML = `${g.foot ? '<div class="foot" lang="ja"><ruby>徒歩<rt>とほ</rt></ruby></div>' : '<div class="lift" aria-hidden="true"><i></i><i></i></div>'}<div class="notice"><p class="ja" lang="ja">${ruby(g.say!.ja)}</p><p class="romaji">${g.say!.romaji}</p><p class="vi">${g.say!.vi}</p></div>`;
    t.hidden = false;
    t.classList.remove('gone');
    this.voice(g.say!.ja);
  }
  arrive() { const t = $('trip'); t.classList.add('gone'); setTimeout(() => { if (t.classList.contains('gone')) t.hidden = true; }, 650); }

  /** Tấm biển tên vùng khi camera lướt qua phong cảnh lần đầu. */
  filmCard(a: Area | RegionInfo, onSkip: () => void) {
    const f = $('film');
    f.innerHTML = `<div class="ekimei big"><b lang="ja">${a.ja}</b><span>${a.kana} · ${a.romaji}</span><i></i><em>${a.vi}</em></div><button class="plain" type="button">Bỏ qua</button>`;
    f.hidden = false;
    f.querySelector('button')!.addEventListener('click', onSkip);
  }
  endFilm() { $('film').hidden = true; }

  /** Thanh điều khiển khi đang ở điểm ngắm cảnh. */
  viewBar(v: Viewpoint, period: number, on: { time: (p: number) => void; photo: () => void; close: () => void }) {
    const s = $('scene');
    s.innerHTML = `<div class="caption">${speakBtn(v.ja)}<div><p class="ja" lang="ja">${ruby(v.ja)}</p><p class="romaji">${v.romaji}</p><p class="vi">${v.vi}</p></div></div>
      <div class="tools">${times(period, v.best)}
      <button class="primary" type="button" data-a="photo">Chụp ảnh</button><button class="plain leave" type="button" data-a="close" aria-label="Rời đi"><span>Rời đi</span></button></div>`;
    s.classList.remove('quiet');
    s.hidden = false;
    this.pickTime(s, on.time);
    s.querySelector('[data-a=photo]')!.addEventListener('click', on.photo);
    s.querySelector('[data-a=close]')!.addEventListener('click', on.close);
    this.voice(v.ja);
  }
  private pickTime(s: HTMLElement, set: (p: number) => void) {
    s.querySelectorAll<HTMLButtonElement>('[data-p]').forEach((b) => b.addEventListener('click', () => { s.querySelectorAll('[data-p]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); set(Number(b.dataset.p)); }));
  }
  rideBar(r: Ride, period: number, onTime: (p: number) => void, onLeave: () => void) {
    const s = $('scene');
    s.innerHTML = `<div class="caption">${speakBtn(r.ja)}<div><p class="ja" lang="ja">${ruby(r.ja)}</p><p class="romaji">${r.romaji}</p><p class="vi">${r.vi}</p></div></div><div class="tools"><span>Kéo để ngắm xung quanh</span>${times(period)}<button class="plain" type="button" data-a="close"><kbd>E</kbd>Xuống</button></div>`;
    s.classList.remove('quiet');
    s.hidden = false;
    this.pickTime(s, onTime);
    s.querySelector('[data-a=close]')!.addEventListener('click', onLeave);
    this.voice(r.ja);
  }
  endScene() { $('scene').hidden = true; }
  flash() { const f = $('flash'); f.hidden = false; f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); setTimeout(() => (f.hidden = true), 500); }

  settings(onChange: () => void, onReset: () => void) {
    const S = this.data.settings;
    const rows: ['romaji' | 'furigana' | 'voice' | 'music', string, string][] = [
      ['romaji', 'Romaji', 'Phiên âm Latinh dưới câu tiếng Nhật'],
      ['furigana', 'Furigana', 'Chữ kana nhỏ phía trên kanji'],
      ['voice', 'Tự đọc tiếng Nhật', this.sound.hasJapaneseVoice ? 'Dùng giọng Nhật có sẵn trong trình duyệt' : 'Trình duyệt này chưa có giọng tiếng Nhật'],
      ['music', 'Nhạc nền', 'Tiếng đàn koto ngẫu hứng'],
    ];
    const p = this.openSheet(`<h2><span lang="ja">設定</span>Cài đặt</h2><p>Tắt dần romaji rồi furigana khi bạn đã quen mặt chữ.</p>
      ${rows.map(([k, a, b]) => `<button class="toggle" type="button" role="switch" data-k="${k}" aria-checked="${S[k]}"><span>${a}<small>${b}</small></span><i></i></button>`).join('')}
      <div class="pick" role="group" aria-label="Đồ họa"><span>Đồ họa<small>Tự động sẽ giảm hiệu ứng nếu máy chạy chậm</small></span><div>${([['auto', 'Tự động'], ['high', 'Đẹp nhất'], ['low', 'Nhẹ']] as [Graphics, string][]).map(([v, t]) => `<button class="opt" type="button" data-g="${v}" aria-pressed="${S.graphics === v}">${t}</button>`).join('')}</div></div>
      <h2 style="margin-top:28px;font-size:20px">Điều khiển</h2>
      <p>W A S D hoặc phím mũi tên để đi, Shift để chạy, Space để nhảy, E để tương tác, kéo chuột để xoay, lăn chuột để phóng to; phóng hết cỡ để nhìn qua mắt nhân vật. Trên điện thoại: kéo nửa trái màn hình để đi, nửa phải để xoay.</p>
      <p>Phím tắt: V bản đồ tuyến, B sổ từ vựng, M con dấu, C sổ nắp cống${HAS_CITY ? ', N bản đồ thành phố khi đang ở Tokyo' : ''}, O cài đặt.</p>
      <button class="plain" type="button" id="btn-reset">Xóa tiến trình và chơi lại từ đầu</button>
      ${CREDITS}`);
    $('sheet').querySelectorAll<HTMLButtonElement>('.toggle').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k as (typeof rows)[number][0];
      S[k] = !S[k];
      b.setAttribute('aria-checked', String(S[k]));
      this.applySettings();
      onChange();
    }));
    $('sheet').querySelectorAll<HTMLButtonElement>('[data-g]').forEach((b) => b.addEventListener('click', () => {
      S.graphics = b.dataset.g as Graphics;
      $('sheet').querySelectorAll('[data-g]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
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
      <p style="margin-top:16px">Muốn cất một món đã đặt, lại gần nó rồi ${matchMedia('(pointer: coarse)').matches ? 'chạm vào nhãn' : 'nhấn E'}.</p>`);
    $('sheet').querySelectorAll<HTMLButtonElement>('.shop button').forEach((b) => b.addEventListener('click', () => { onPick(items.find((d) => d.id === b.dataset.id)!); }));
    return p;
  }

  /** Ôn tập: ưu tiên từ còn yếu, xen kẽ nhìn chữ và nghe âm. */
  review(onAnswer: (id: string, ok: boolean) => void) {
    const ids = shuffle(Object.keys(this.data.words).filter((id) => wordById.has(id))).sort((a, b) => this.data.words[a] - this.data.words[b]).slice(0, 5);
    const pool = Object.keys(this.data.words).map((id) => wordById.get(id)!).filter(Boolean);
    let score = 0;
    const ask = (i: number) => {
      if (i >= ids.length) {
        void this.openSheet(`<h2><span lang="ja">おつかれさま</span></h2><p>Bạn trả lời đúng ${score} trên ${ids.length} câu${score ? `, nhận ${score * 2} cánh hoa` : ''}.</p><button class="primary" type="button" id="btn-done">Chơi tiếp</button>`);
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
