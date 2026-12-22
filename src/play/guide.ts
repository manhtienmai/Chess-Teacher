import type { Region, Spot } from '../world/region';

const CELL = 1.2;
interface Node { x: number; z: number; g: number; f: number; from: Node | null; done: boolean }

/** Đống nhị phân nhỏ gọn, lấy ra nút có `f` thấp nhất. */
class Heap {
  private a: Node[] = [];
  get size() { return this.a.length; }
  push(n: Node) {
    const a = this.a;
    let i = a.push(n) - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= n.f) break; a[i] = a[p]; i = p; }
    a[i] = n;
  }
  pop() {
    const a = this.a, top = a[0], n = a.pop()!;
    if (!a.length) return top;
    let i = 0;
    for (;;) { let c = i * 2 + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1].f < a[c].f) c++; if (a[c].f >= n.f) break; a[i] = a[c]; i = c; }
    a[i] = n;
    return top;
  }
}

/**
 * Người dẫn đường: tìm lối đi bộ thật sự (vòng qua hồ, qua cầu, qua cổng) tới nơi cần đến, để mũi tên không chỉ xuyên tường.
 * Mỗi khung hình chỉ tính một ít nên không làm khựng máy; trong lúc tính lại vẫn dùng lối cũ.
 */
export class Guide {
  private goal: { id: string; x: number; z: number; r: number } | null = null;
  private level = 0;
  private open = new Heap();
  private seen = new Map<number, Node>();
  private points = new Map<number, number>();
  private walk = new Map<string, number>();
  private path: { x: number; z: number; left: number }[] = [];
  private at = 0;
  private busy = false;
  private aim: { x: number; z: number } | null = null;
  constructor(private region: Region) {}

  private key(x: number, z: number) { return Math.round((x / CELL) * 2) * 65536 + Math.round((z / CELL) * 2); }
  /** Đứng ở một điểm thì bị đẩy bao xa. Hỏi một lần rồi nhớ. */
  private push(x: number, z: number) {
    const k = this.key(x, z);
    let d = this.points.get(k);
    if (d === undefined) { const to = { x, z }; this.region.resolve({ x, z }, to); this.points.set(k, d = Math.hypot(to.x - x, to.z - z)); }
    return d;
  }
  /**
   * Đi thử từ a tới b bằng đúng luật va chạm của người chơi, bước ngắn để không nhảy qua hàng rào mỏng.
   * 0: đi thẳng được; 1: phải lách; 2: không tới được.
   */
  private walkable(a: { x: number; z: number }, b: { x: number; z: number }): 0 | 1 | 2 {
    let p = { x: a.x, z: a.z }, pushed = false;
    for (let left = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.3) + 1; left > 0; left--) {
      const dx = b.x - p.x, dz = b.z - p.z, l = Math.hypot(dx, dz);
      if (l < 0.05) break;
      const k = Math.min(1, 0.3 / l), x = p.x + dx * k, z = p.z + dz * k, to = { x, z };
      this.region.resolve(p, to);
      if (Math.hypot(to.x - x, to.z - z) > 0.06) {
        pushed = true;
        const again = { x: to.x, z: to.z }; // vẫn còn bị đẩy tiếp là đang kẹt giữa hai vật
        this.region.resolve(to, again);
        if (Math.hypot(again.x - to.x, again.z - to.z) > 0.03) return 2;
      }
      p = to;
    }
    return Math.hypot(b.x - p.x, b.z - p.z) > 0.3 ? 2 : pushed ? 1 : 0;
  }
  /** Giá của một bước: lối rộng rãi tính đúng quãng đường, chỗ chật phải lách tính gấp sáu, không qua được thì vô cực. */
  private cost(a: Node, x: number, z: number, length: number) {
    const mid = this.push((a.x + x) / 2, (a.z + z) / 2), end = this.push(x, z);
    if (Math.min(mid, end) > 0.45) return Infinity; // cả hai đều nằm sâu trong vật cản
    const drop = this.region.ground(x, z) - this.region.ground(a.x, a.z);
    if (mid <= 0.06 && end <= 0.06 && this.push(a.x, a.z) <= 0.06 && Math.abs(drop) < 0.75) return length;
    const k = `${Math.round(a.x / CELL)},${Math.round(a.z / CELL)},${Math.round(x / CELL)},${Math.round(z / CELL)}`;
    let w = this.walk.get(k);
    if (w === undefined) this.walk.set(k, w = this.walkable(a, { x, z }));
    return [length, length * 6, Infinity][w];
  }
  private start(x: number, z: number) {
    this.open = new Heap(); this.seen.clear(); this.busy = true;
    const n: Node = { x: Math.round(x / CELL) * CELL, z: Math.round(z / CELL) * CELL, g: 0, f: 0, from: null, done: false };
    this.open.push(n); this.seen.set(this.key(n.x, n.z), n);
  }
  private search(ms: number) {
    const goal = this.goal!, t0 = performance.now(), reach = Math.max(goal.r * 0.9, 1.3);
    while (this.open.size) {
      if (performance.now() - t0 > ms) return;
      const n = this.open.pop();
      if (n.done) continue;
      n.done = true;
      if (Math.hypot(n.x - goal.x, n.z - goal.z) < reach) { this.finish(n); return; }
      if (this.seen.size > 60000) break;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        const x = n.x + dx * CELL, z = n.z + dz * CELL, k = this.key(x, z), step = CELL * (dx && dz ? 1.414 : 1), old = this.seen.get(k);
        if (old && (old.done || old.g <= n.g + step)) continue;
        const g = n.g + this.cost(n, x, z, step);
        if (g === Infinity || (old && old.g <= g)) continue;
        const f = g + Math.hypot(x - goal.x, z - goal.z) * 1.4, m: Node = { x, z, g, f, from: n, done: false };
        this.seen.set(k, m); this.open.push(m);
      }
    }
    this.busy = false; this.path = []; // không có lối: dùng đường chim bay
  }
  private finish(end: Node) {
    const list: Node[] = [];
    for (let n: Node | null = end; n; n = n.from) list.push(n);
    list.reverse();
    this.path = list.map((n) => ({ x: n.x, z: n.z, left: 0 }));
    for (let i = this.path.length - 2; i >= 0; i--) { const a = this.path[i], b = this.path[i + 1]; a.left = b.left + Math.hypot(a.x - b.x, a.z - b.z); }
    this.at = -1; this.aim = null; this.busy = false;
    this.seen.clear();
  }

  /** Điểm cần hướng tới ngay lúc này và quãng đường còn lại. `null`: đang dò đường. */
  next(p: { x: number; z: number }, to: Spot, ms = 3): { x: number; z: number; left: number } | null {
    const straight = { x: to.x, z: to.z, left: Math.hypot(to.x - p.x, to.z - p.z) };
    if (this.level !== this.region.level) { this.level = this.region.level; this.points.clear(); this.walk.clear(); this.goal = null; }
    if (straight.left < to.r) return straight;
    if (!this.goal || this.goal.id !== to.id || this.goal.x !== to.x || this.goal.z !== to.z) { this.goal = { id: to.id, x: to.x, z: to.z, r: to.r }; this.path = []; this.start(p.x, p.z); }
    if (this.busy) this.search(ms);
    if (!this.path.length) return this.busy ? null : straight;
    // Tìm đoạn đường gần người chơi nhất, rồi nhìn tới trước chừng 10 m
    let best = Math.max(0, this.at), bd = Infinity;
    const [i0, i1] = this.at < 0 ? [0, this.path.length] : [Math.max(0, this.at - 6), Math.min(this.path.length, this.at + 24)];
    for (let i = i0; i < i1; i++) { const d = Math.hypot(this.path[i].x - p.x, this.path[i].z - p.z); if (d < bd) { bd = d; best = i; } }
    if (bd > 7 && !this.busy) this.start(p.x, p.z); // đi lạc khỏi lối cũ: tìm lại, trong lúc đó vẫn theo lối cũ
    // Nhìn tới điểm xa nhất trên lối mà từ đây đi thẳng được, để không bị mắc góc tường
    if (best !== this.at || !this.aim || Math.hypot(this.aim.x - p.x, this.aim.z - p.z) < 0.4) {
      const end = Math.min(this.path.length - 1, best + 9);
      let i = best;
      while (i < end && !this.walkable(p, this.path[i + 1])) i++;
      if (i === best && bd < 0.8 && i < end) i++; // góc hẹp: đã đứng đúng ô thì cứ bước sang ô kế
      this.aim = this.path[i];
    }
    this.at = best;
    return { x: this.aim.x, z: this.aim.z, left: this.path[best].left + bd + to.r * 0.5 };
  }
}
