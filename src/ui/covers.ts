import { ALL, coverById, WARDS, type Cover } from '../covers/data';
import { glyphs, soft } from '../covers/draw';
import { PATTERN_LIST, type Pattern } from '../covers/patterns';
import { Plate, press, type Finish } from '../covers/plate';
import type { SaveData } from '../core/save';
import type { Sound } from '../core/audio';
import { clamp } from '../core/math';
import { plain, ruby } from '../learning/japanese';
import { regionById } from '../world/regions';
import { $, closeBtn, speakBtn, type UI } from './ui';

/*
 * Bộ sưu tập nắp cống: thẻ nắp cống khi đứng trước nắp, trò lấy bản rập, và cuốn sổ (phím C).
 * Bản rập (拓本): trải giấy lên nắp rồi xoa mực, chỗ gang nổi in thành hình.
 */
const wardName = (v: Cover) => (v.w >= 0 ? `quận ${WARDS[v.w].romaji}` : regionById[v.at!.region].vi), patternOf = (v: Cover) => PATTERN_LIST.find((p) => p.id === v.d.pat?.[0]);
const badge = (v: Cover) => v.real ? '<span class="tag real">Đúng vị trí nắp thật ngoài đời</span>' : '<span class="tag">Vị trí do game chọn</span>';
const about = (v: Cover) => { const p = patternOf(v); return `<h2><span lang="ja">${ruby(v.ja)}</span></h2><p class="romaji">${v.romaji}</p><p class="vi">${v.vi}</p><span class="root">${v.root}</span>
  <p class="story">${v.story}</p>${p ? `<p class="mon">Hoa văn nền: <b lang="ja">${ruby(p.ja)}</b> <span class="romaji">${p.romaji}</span>, ${p.vi}. ${p.note}</p>` : ''}`; };

/** Ảnh nắp cống đã vẽ, giữ lại để mở sổ lần sau hiện ngay. */
const shots = new Map<string, HTMLCanvasElement>();
async function shot(v: Cover, size: number, finish: Finish, keep: () => boolean = () => true) { const k = `${v.id}:${size}:${finish}`; let c = shots.get(k); if (!c) { await glyphs([v]); const n = await soft(v, size, finish, keep); if (!n) return null; if (size <= 200) shots.set(k, n); c = n; } return c; }
function paste(to: HTMLCanvasElement, from: CanvasImageSource, size: number) { to.width = to.height = size; to.getContext('2d')!.drawImage(from, 0, 0, size, size); to.classList.add('in'); }

/** Ảnh nhỏ cho bản đồ thành phố: men màu nếu đã có, gang trơn nếu chưa. */
export async function coverThumb(v: Cover, got: boolean, to: HTMLCanvasElement) { const c = await shot(v, 192, got ? 'enamel' : 'iron', () => to.isConnected); if (c && to.isConnected) paste(to, c, 192); }

/** Tờ giấy trải trên nắp. Xoa tới đâu mực nổi tới đó; đủ `ENOUGH` diện tích thì phần còn lại tự lên nốt. */
const PAPER = 640, ENOUGH = 0.62, CELLS = 18;
class Rubbing {
  private mask = document.createElement('canvas'); private mix = document.createElement('canvas'); private brush = document.createElement('canvas'); private hit = new Uint8Array(CELLS * CELLS); private total = 0; private count = 0;
  private last: [number, number] | null = null; private full = 0; private timer = 0; over = false;
  constructor(private view: HTMLCanvasElement, private ink: HTMLCanvasElement, private on: { rub: () => void; grow: (t: number) => void; done: () => void }) {
    for (const c of [view, this.mask, this.mix]) c.width = c.height = PAPER; const b = this.brush, R = 58; b.width = b.height = R * 2; const g = b.getContext('2d')!; let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    // Nùi vải thấm mực: mép loang, có hạt
    for (let i = 0; i < 900; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * R, k = 1 - (q / R) ** 2; g.fillStyle = `rgba(0,0,0,${0.28 * k})`; g.beginPath(); g.arc(R + Math.cos(a) * q, R + Math.sin(a) * q, 3 + r() * 7, 0, 7); g.fill(); }
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) if (this.inside(i, j)) this.total++;
    this.draw();
    view.addEventListener('pointerdown', (e) => { view.setPointerCapture(e.pointerId); this.last = null; this.move(e); });
    view.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') this.move(e); });
    view.addEventListener('pointerup', () => { this.last = null; });
  }
  private inside(i: number, j: number) { return Math.hypot(i + 0.5 - CELLS / 2, j + 0.5 - CELLS / 2) < CELLS / 2 - 0.6; }
  private move(e: PointerEvent) { const b = this.view.getBoundingClientRect(); this.to(((e.clientX - b.left) / b.width) * PAPER, ((e.clientY - b.top) / b.height) * PAPER); }
  /** Xoa tới một điểm trên giấy. */
  private to(x: number, y: number) {
    if (this.over) return; const [a, b] = this.last ?? [x, y], n = Math.max(1, Math.ceil(Math.hypot(x - a, y - b) / 16)), g = this.mask.getContext('2d')!, R = this.brush.width / 2, q = PAPER / CELLS;
    for (let k = 1; k <= n; k++) { const u = a + ((x - a) * k) / n, v = b + ((y - b) * k) / n; g.drawImage(this.brush, u - R, v - R); for (let j = Math.max(0, Math.floor((v - R * 0.7) / q)); j <= Math.min(CELLS - 1, (v + R * 0.7) / q); j++) for (let i = Math.max(0, Math.floor((u - R * 0.7) / q)); i <= Math.min(CELLS - 1, (u + R * 0.7) / q); i++) { const c = j * CELLS + i; if (!this.hit[c] && this.inside(i, j)) { this.hit[c] = 1; this.count++; } } }
    this.last = [x, y]; this.on.rub(); this.on.grow(Math.min(1, this.count / this.total / ENOUGH)); this.draw(); if (this.count / this.total >= ENOUGH) this.finish();
  }
  private draw() {
    const m = this.mix.getContext('2d')!; m.globalCompositeOperation = 'source-over'; m.globalAlpha = 1; m.clearRect(0, 0, PAPER, PAPER); m.drawImage(this.mask, 0, 0); if (this.full > 0) { m.globalAlpha = this.full; m.fillRect(0, 0, PAPER, PAPER); m.globalAlpha = 1; } m.globalCompositeOperation = 'source-in'; m.drawImage(this.ink, 0, 0, PAPER, PAPER);
    const g = this.view.getContext('2d')!; g.clearRect(0, 0, PAPER, PAPER); g.fillStyle = '#f6efde'; g.beginPath(); g.arc(PAPER / 2, PAPER / 2, PAPER / 2 - 1, 0, 7); g.fill(); g.drawImage(this.mix, 0, 0);
  }
  /** Xoa hộ: đưa nùi mực theo đường chữ chi từ trên xuống. */
  sweep(ms = 1600) { if (this.over || this.timer) return; const t0 = performance.now(); let was = 0; this.last = null; const step = () => { if (this.over || !this.view.isConnected) return; const t = clamp((performance.now() - t0) / ms, 0, 1); for (let k = 1; k <= 6; k++) { const u = was + ((t - was) * k) / 6, turns = 7.5, p = (u * turns) % 2, y = 0.05 + u * 0.92, half = Math.sqrt(Math.max(0, 0.25 - (y - 0.5) ** 2)); this.to(PAPER * (0.5 + (p < 1 ? p * 2 - 1 : 3 - p * 2) * half), PAPER * y); } was = t; if (t < 1) this.timer = requestAnimationFrame(step); else this.finish(); }; this.timer = requestAnimationFrame(step); }
  private finish() { if (this.over) return; this.over = true; const t0 = performance.now(), step = () => { this.full = clamp((performance.now() - t0) / 420, 0, 1); this.draw(); if (this.full < 1 && this.view.isConnected) requestAnimationFrame(step); else this.on.done(); }; step(); }
}

export interface Taken { gain: string; note?: string }
/**
 * Thẻ hiện ra khi đứng trước một nắp cống. Chưa có thì mời lấy bản rập; `take` ghi vào sổ và trả về lời chúc.
 * Trả về true nếu người chơi muốn mở sổ ngay sau đó.
 */
export async function coverCard(ui: UI, sound: Sound, v: Cover, owned: boolean, take: () => Taken): Promise<boolean> {
  const c = $('card'); c.className = 'lid'; c.hidden = false; let book = false, stage: 'look' | 'rub' | 'done' = owned ? 'done' : 'look';
  c.innerHTML = `${closeBtn('Đóng thẻ')}<div class="scroll"><div class="plate"><canvas data-face aria-label="Nắp cống ${v.vi}"></canvas><canvas data-paper hidden aria-label="Tờ giấy để lấy bản rập"></canvas><i class="seal" lang="ja" hidden>済</i></div>
    <div class="info">${badge(v)}${about(v)}<p class="spot">${v.w >= 0 ? `<b lang="ja">${ruby(WARDS[v.w].ruby)}</b> ` : ''}${v.where}</p></div>
    <div class="next"><span class="gain" aria-live="polite"></span><button class="plain" type="button" data-speak="${plain(v.ja)}">Nghe</button><button class="plain" type="button" data-side hidden></button><button class="primary" type="button" data-main></button></div></div>`;
  const face = c.querySelector<HTMLCanvasElement>('[data-face]')!, paper = c.querySelector<HTMLCanvasElement>('[data-paper]')!, seal = c.querySelector<HTMLElement>('.seal')!, gain = c.querySelector<HTMLElement>('.gain')!, side = c.querySelector<HTMLButtonElement>('[data-side]')!, main = c.querySelector<HTMLButtonElement>('[data-main]')!, live = () => !c.hidden && c.contains(face);
  void shot(v, 640, 'enamel', live).then((p) => { if (p && live()) paste(face, p, 640); }); const inked = shot(v, 640, 'rubbing', live);
  ui.pitch = 1; ui.voice(plain(v.ja));
  await ui.wait<void>((done) => {
    let rub: Rubbing | null = null, heard = 0;
    const show = () => {
      main.innerHTML = stage === 'look' ? '<kbd>E</kbd>Lấy bản rập' : stage === 'rub' ? '<kbd>E</kbd>Xoa giúp' : 'Đóng'; side.hidden = stage === 'rub'; side.textContent = stage === 'look' ? 'Để sau' : 'Mở sổ nắp cống'; if (stage === 'rub') gain.innerHTML = 'Kéo qua tờ giấy để mực nổi lên hoa văn<span class="grow"><i></i></span>'; else if (owned) gain.textContent = 'Đã có trong sổ';
    }, start = async () => {
      stage = 'rub'; show(); const ink = await inked; if (!ink || !live()) return; paper.hidden = false; paper.classList.add('lay'); sound.step(false);
      rub = new Rubbing(paper, ink, { rub: () => { const t = performance.now(); if (t - heard > 95) { heard = t; sound.rub(); } }, grow: (t) => { const i = gain.querySelector<HTMLElement>('.grow i'); if (i) i.style.width = `${t * 100}%`; }, done: () => { if (!live()) return; stage = 'done'; const r = take(); seal.hidden = false; sound.stamp(); show(); gain.textContent = r.gain; if (r.note) ui.toast(r.note, 5000); } });
    }, go = () => { if (stage === 'look') void start(); else if (stage === 'rub') rub?.sweep(); else done(); };
    ui.leave = () => done(); ui.advance = go; main.addEventListener('click', go); side.addEventListener('click', () => { if (stage === 'done') book = true; done(); }); c.querySelector('[data-close]')!.addEventListener('click', () => done()); show(); if (owned) { seal.hidden = false; }
  });
  c.hidden = true; c.className = ''; c.replaceChildren(); return book;
}

export interface BookHooks {
  /** Mũi tên đang chỉ tới nắp nào. */
  pinned: string;
  /** Nhờ mũi tên dẫn tới một nắp. Lời đáp để hiện thành thông báo. */
  pin: (id: string) => void;
}
/** Cuốn sổ nắp cống: theo quận, và bảng hoa văn đã gặp. */
export function coverBook(ui: UI, data: SaveData, on: BookHooks, open?: string): Promise<void> {
  const has = (id: string) => data.covers.includes(id), got = ALL.filter((v) => has(v.id)).length, groups = [...WARDS.map((w, i) => ({ key: `w${i}`, ja: w.ruby, vi: `Quận ${w.romaji}`, hv: w.hv, list: ALL.filter((v) => v.w === i) })), { key: 'far', ja: '{遠出|とおで}', vi: 'Ngoài thành phố', hv: 'Viễn xuất: đi chơi xa', list: ALL.filter((v) => v.w < 0) }].filter((g) => g.list.length);
  const full = groups.filter((g) => g.list.every((v) => has(v.id))).length, met = PATTERN_LIST.filter((p) => ALL.some((v) => has(v.id) && patternOf(v) === p)).length; let tab = 0, top = 0, eye: IntersectionObserver | null = null;
  const p = ui.openSheet('<div class="lids"></div>', 'wide'), box = $('sheet').querySelector<HTMLElement>('.lids')!, live = (e: Element) => () => e.isConnected && !$('sheet').hidden;
  /** Chỉ vẽ nắp nào cuộn tới. */
  const lazy = () => { eye?.disconnect(); eye = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { eye!.unobserve(e.target); const c = e.target as HTMLCanvasElement; if (c.dataset.mon) { swatch(c, PATTERN_LIST.find((q) => q.id === c.dataset.mon)!, c.dataset.met === '1'); continue; } const v = coverById[c.dataset.lid!]; void shot(v, 192, has(v.id) ? 'enamel' : 'iron', live(c)).then((s) => { if (s && c.isConnected) paste(c, s, 192); }); } }, { root: $('sheet'), rootMargin: '240px' }); box.querySelectorAll('canvas[data-lid], canvas[data-mon]').forEach((c) => eye!.observe(c)); };
  const list = () => {
    box.innerHTML = `<h2><span lang="ja">マンホール手帖</span>Sổ nắp cống</h2><p>${got} trên ${ALL.length} nắp, đủ bộ ${full} trên ${groups.length} nơi. Tới gần một nắp cống có hoa xanh rồi ${matchMedia('(pointer: coarse)').matches ? 'chạm vào nhãn' : 'nhấn E'} để lấy bản rập.</p>
      <div class="pages" role="tablist"><button class="opt" type="button" role="tab" data-tab="0" aria-selected="${tab === 0}" aria-pressed="${tab === 0}">Theo quận</button><button class="opt" type="button" role="tab" data-tab="1" aria-selected="${tab === 1}" aria-pressed="${tab === 1}">Hoa văn ${met}/${PATTERN_LIST.length}</button></div>
      ${tab === 0 ? groups.map((g) => { const n = g.list.filter((v) => has(v.id)).length; return `<section class="ward ${n === g.list.length ? 'full' : ''}"><h3><span lang="ja">${ruby(g.ja)}</span> ${g.vi} <small>${g.hv}</small><em>${n}/${g.list.length}</em></h3><div class="shelf">${g.list.map((v) => `<button type="button" data-open="${v.id}" class="${has(v.id) ? 'got' : ''} ${on.pinned === v.id ? 'pin' : ''}"><canvas data-lid="${v.id}" aria-hidden="true"></canvas><b lang="ja">${ruby(v.ja)}</b><span>${has(v.id) ? v.vi : v.where}</span></button>`).join('')}</div></section>`; }).join('')
      : `<div class="mons">${PATTERN_LIST.map((q) => { const n = ALL.filter((v) => patternOf(v) === q), k = n.filter((v) => has(v.id)).length; return `<article class="${k ? 'got' : ''}"><canvas data-mon="${q.id}" data-met="${k ? 1 : 0}" aria-hidden="true"></canvas><div><h3 lang="ja">${speakBtn(q.ja)}${ruby(q.ja)}</h3><p class="romaji">${q.romaji}</p><p><b>${q.vi}</b>. ${q.root}.</p><p>${q.note}</p><small>${k ? `Đã gặp trên ${k} nắp, còn ${n.length - k}` : `Chưa gặp. Có trên ${n.length} nắp`}</small></div></article>`; }).join('')}</div>`}`;
    box.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = Number(b.dataset.tab); list(); $('sheet').scrollTop = 0; })); box.querySelectorAll<HTMLButtonElement>('[data-open]').forEach((b) => b.addEventListener('click', () => { top = $('sheet').scrollTop; one(coverById[b.dataset.open!]); })); lazy();
  };
  const one = (v: Cover) => {
    const mine = has(v.id); eye?.disconnect(); box.innerHTML = `<button class="plain back" type="button">Về sổ</button><div class="one"><div class="plate"><canvas data-face></canvas>${mine ? '<i class="seal" lang="ja">済</i>' : ''}</div><div class="info">${badge(v)}${mine ? about(v) : `<h2><span lang="ja">${ruby(v.ja)}</span></h2><p class="romaji">${v.romaji}</p><p class="story">Bạn chưa lấy bản rập nắp này. Hình màu và câu chuyện sẽ hiện ra khi bạn tìm thấy nó.</p>`}
      <p class="spot">${v.w >= 0 ? `<b lang="ja">${ruby(WARDS[v.w].ruby)}</b> ` : ''}${v.where}, ${wardName(v)}</p><div class="go">${mine ? '<button class="opt" type="button" data-f="enamel" aria-pressed="true">Nắp men</button><button class="opt" type="button" data-f="rubbing" aria-pressed="false">Bản rập</button>' : `<button class="primary" type="button" data-pin>${on.pinned === v.id ? 'Đang dẫn tới đây' : 'Dẫn tôi tới đó'}</button>`}</div></div></div>`;
    $('sheet').scrollTop = 0; const face = box.querySelector<HTMLCanvasElement>('[data-face]')!, put = (f: Finish) => void shot(v, 640, f, live(face)).then((s) => { if (s && face.isConnected) paste(face, s, 640); }); put(mine ? 'enamel' : 'iron'); if (mine) ui.voice(plain(v.ja));
    box.querySelector('.back')!.addEventListener('click', () => { list(); $('sheet').scrollTop = top; }); box.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) => b.addEventListener('click', () => { box.querySelectorAll('[data-f]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); put(b.dataset.f as Finish); }));
    box.querySelector('[data-pin]')?.addEventListener('click', () => { ui.closeSheet(); on.pin(v.id); });
  };
  if (open && coverById[open]) one(coverById[open]); else list(); return p.finally(() => eye?.disconnect());
}
/** Mẫu hoa văn: men màu nếu đã gặp, gang trơn nếu chưa. */
function swatch(c: HTMLCanvasElement, q: Pattern, met: boolean) { const v = ALL.find((x) => patternOf(x) === q)!, p = new Plate(192); q.draw(p, v.d.pat![1], Math.max(0.3, v.d.pat![2])); paste(c, press(p, met ? 'enamel' : 'iron'), 192); }
