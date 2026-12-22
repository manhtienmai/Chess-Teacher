/** Lưới ô vuông để hỏi nhanh "quanh điểm này có những vật nào" thay vì quét cả danh sách. Trả về chỉ số theo thứ tự tăng dần. */
export class Field {
  private cells = new Map<number, number[]>();
  private list: readonly unknown[] | null = null;
  private n = -1;
  constructor(private size = 8) {}
  key(x: number, z: number) { return (Math.floor(x / this.size) + 32768) * 65536 + Math.floor(z / this.size) + 32768; }
  at(key: number): readonly number[] { return this.cells.get(key) ?? NONE; }
  /** Xếp lại khi danh sách đã thay bằng danh sách khác hoặc có thêm vật. `box` cho bề nửa rộng của vùng bao quanh tâm. */
  sync<T>(list: readonly T[], box: (o: T) => [x: number, z: number, hx: number, hz: number]) {
    if (list === this.list && list.length === this.n) return;
    const from = list === this.list && this.n < list.length ? this.n : 0;
    if (!from) this.cells.clear();
    this.list = list; this.n = list.length;
    const S = this.size;
    for (let i = from; i < list.length; i++) {
      const [x, z, hx, hz] = box(list[i]);
      for (let u = Math.floor((x - hx) / S); u <= Math.floor((x + hx) / S); u++) for (let v = Math.floor((z - hz) / S); v <= Math.floor((z + hz) / S); v++) {
        const k = (u + 32768) * 65536 + v + 32768, c = this.cells.get(k);
        if (c) c.push(i); else this.cells.set(k, [i]);
      }
    }
  }
}
const NONE: readonly number[] = [];
/** Vị trí đầu tiên trong dãy tăng dần có giá trị lớn hơn `v`. */
export const after = (l: readonly number[], v: number) => { let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1; if (l[m] > v) b = m; else a = m + 1; } return a; };
