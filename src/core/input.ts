import { clamp } from './math';

/** Gộp bàn phím, chuột và cảm ứng thành một nguồn điều khiển. */
export class Input {
  /** Hướng di chuyển, độ dài tối đa 1. y dương là tiến lên. */
  move = { x: 0, y: 0 };
  run = false;
  look = { x: 0, y: 0, zoom: 0 };
  private keys = new Set<string>();
  private stick = { x: 0, y: 0, id: -1, ox: 0, oy: 0 };
  private drags = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  onKey: (code: string) => void = () => {};
  onTap: () => void = () => {};
  /** Chạm hoặc bấm nhanh, không kéo. */
  onClick: (touch: boolean) => void = () => {};
  private down = { x: 0, y: 0, t: 0 };
  /** Có đang đi lại được không. Nếu không, nửa trái màn hình cảm ứng cũng dùng để xoay. */
  walking: () => boolean = () => true;

  constructor(canvas: HTMLElement, private base: HTMLElement, private knob: HTMLElement) {
    addEventListener('keydown', (e) => {
      const el = e.target as HTMLElement;
      if (el.matches?.('input, textarea')) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && !el.closest?.('button, .sheet')) e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat) this.onKey(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
      this.onTap();
      if (e.pointerType === 'touch' && this.walking() && e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.35 && this.stick.id < 0) {
        this.stick = { x: 0, y: 0, id: e.pointerId, ox: e.clientX, oy: e.clientY };
        base.style.left = `${e.clientX}px`; base.style.top = `${e.clientY}px`;
        base.classList.add('on');
      } else this.drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stick.id) {
        const dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy, l = Math.hypot(dx, dy), k = Math.min(1, l / 52) / (l || 1);
        this.stick.x = dx * k; this.stick.y = -dy * k;
        knob.style.transform = `translate(${dx * k * 38}px, ${dy * k * 38}px)`;
        return;
      }
      const d = this.drags.get(e.pointerId);
      if (!d) return;
      const s = e.pointerType === 'touch' ? 1.5 : 1;
      if (this.drags.size === 1) { this.look.x += (e.clientX - d.x) * s; this.look.y += (e.clientY - d.y) * s; }
      d.x = e.clientX; d.y = e.clientY;
      if (this.drags.size === 2) {
        const [a, b] = [...this.drags.values()], w = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch) this.look.zoom += (this.pinch - w) * 0.02;
        this.pinch = w;
      }
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId === this.stick.id) this.resetStick();
      this.drags.delete(e.pointerId);
      this.pinch = 0;
    };
    canvas.addEventListener('pointerup', (e) => { end(e); if (performance.now() - this.down.t < 350 && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 9) this.onClick(e.pointerType === 'touch'); });
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.look.zoom += clamp(e.deltaY, -100, 100) * 0.006; }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private resetStick() {
    this.stick = { x: 0, y: 0, id: -1, ox: 0, oy: 0 };
    this.base.classList.remove('on');
    this.knob.style.transform = '';
  }

  poll() {
    const k = (...c: string[]) => (c.some((x) => this.keys.has(x)) ? 1 : 0);
    let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.stick.x;
    let y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + this.stick.y;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    this.move = { x, y };
    this.run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || Math.hypot(this.stick.x, this.stick.y) > 0.92;
  }
  takeLook() { const l = this.look; this.look = { x: 0, y: 0, zoom: 0 }; return l; }
}
