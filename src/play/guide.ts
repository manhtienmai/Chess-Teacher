import type { Region, Spot } from '../world/region';

const CELL = 1.2;
/** Xa hơn chừng này mét thì đi theo bản đồ lối đi của vùng, nếu có. */
const FAR = 45;
interface Side { open: Heap; seen: Map<number, Node>; to: { x: number; z: number }; reach: number; back: boolean }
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
  /** Hai đợt dò chạy song song: từ người chơi đi tới và từ đích đi ngược lại. Đợt nào nối được trước thì thắng. */
  private sides: Side[] = [];
  private points = new Map<number, number>();
  private walk = new Map<string, number>();
  private path: { x: number; z: number; left: number }[] = [];
  private at = 0;
  private busy = false;
  private aim: { x: number; z: number } | null = null;
  /** Phần còn lại của lối đi trên bản đồ, nối vào sau quãng đầu do bộ dò tìm ra. */
  private tail: { x: number; z: number }[] | null = null;
  /** Đang bám lối trên bản đồ: tới gần đích thì dò lại cho sát. */
  private mapped = false;
  /** Chỗ vừa bị vướng khi bám lối trên bản đồ, và đã thử vòng mấy lần ở đó: mỗi lần nhắm một điểm xa hơn trên lối. */
  private snag = { x: Infinity, z: Infinity, tries: 0 };
  /** Nơi hỏi bản đồ lần gần nhất: đi xa hơn thì bản đồ quanh đó đã tải thêm, nên hỏi lại khi bị vướng. */
  private asked = { x: 0, z: 0 };
  constructor(private region: Region) {}

  private key(x: number, z: number) { return Math.round((x / CELL) * 4) * 65536 + Math.round((z / CELL) * 4); }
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
  /** Bước thử hai nhịp: ranh giới vùng đi lại (bờ nước, lan can) không có bề dày nên chỉ lộ ra khi đi ngang qua. */
  private crosses(ax: number, az: number, bx: number, bz: number) {
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, a = { x: mx, z: mz }, b = { x: bx, z: bz };
    this.region.resolve({ x: ax, z: az }, a);
    if (Math.hypot(a.x - mx, a.z - mz) > 0.02) return false;
    this.region.resolve({ x: mx, z: mz }, b);
    return Math.hypot(b.x - bx, b.z - bz) <= 0.02;
  }
  /** Giá của một bước: lối rộng rãi tính đúng quãng đường, chỗ chật phải lách tính gấp sáu, không qua được thì vô cực. */
  private cost(ax: number, az: number, bx: number, bz: number, length: number) {
    let most = Math.max(this.push(ax, az), this.push(bx, bz));
    // Hỏi thêm vài điểm ở giữa, đủ dày để không lọt qua hàng rào mỏng
    for (const t of [0.5, 0.25, 0.75]) { if (most > 0.06) break; most = this.push(ax + (bx - ax) * t, az + (bz - az) * t); }
    if (most > 0.6) return Infinity;
    const k = `${Math.round(ax / CELL)},${Math.round(az / CELL)},${Math.round(bx / CELL)},${Math.round(bz / CELL)}`;
    let w = this.walk.get(k);
    if (w === undefined) this.walk.set(k, w = most <= 0.06 && this.crosses(ax, az, bx, bz) ? 0 : this.walkable({ x: ax, z: az }, { x: bx, z: bz }));
    return [length, length * 6, Infinity][w];
  }
  private start(p: { x: number; z: number }) {
    const end = this.goal!, map = this.level === 0 && Math.hypot(end.x - p.x, end.z - p.z) > FAR ? this.region.wayTo(p, end) : null;
    this.tail = null; this.mapped = false; this.asked = { x: p.x, z: p.z };
    if (map && map.length > 6) {
      // Chia nhỏ lối trên bản đồ, tạm theo ngay; đồng thời dò quãng đầu từ chỗ đang đứng tới một điểm phía trước trên lối đó
      const line: { x: number; z: number }[] = []; for (let i = 1; i < map.length; i++) { const [a, b] = [map[i - 1], map[i]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / CELL)); for (let k = 0; k < n; k++) line.push({ x: a[0] + ((b[0] - a[0]) * k) / n, z: a[1] + ((b[1] - a[1]) * k) / n }); }
      this.mapped = true; this.follow(line); this.join(p, 14); return;
    }
    this.probe(p, end);
  }
  /** Dò kỹ quãng đầu từ chỗ đang đứng tới một điểm đứng được trên lối bản đồ, cách đây ít nhất `skip` nấc, rồi nối phần còn lại vào sau. */
  private join(p: { x: number; z: number }, skip: number) {
    const last = this.path.length - 1; let k = Math.min(last, Math.max(0, this.at) + skip); for (let i = k; i < Math.min(last, k + 16); i++) if (this.push(this.path[i].x, this.path[i].z) <= 0.06) { k = i; break; }
    this.tail = this.path.slice(k); this.probe(p, { ...this.path[k], r: 1.4 });
  }
  private probe(p: { x: number; z: number }, goal: { x: number; z: number; r: number }) {
    const reach = Math.max(goal.r * 0.9, 1.3), side = (from: { x: number; z: number }[], to: { x: number; z: number }, r: number, back: boolean): Side => {
      const s: Side = { open: new Heap(), seen: new Map(), to, reach: r, back };
      for (const q of from) { const n: Node = { x: q.x, z: q.z, g: 0, f: Math.hypot(q.x - to.x, q.z - to.z), from: null, done: false }; s.open.push(n); s.seen.set(this.key(q.x, q.z), n); }
      return s;
    }, cell = (v: number) => Math.round(v / CELL) * CELL, near: { x: number; z: number }[] = [], n = Math.ceil(reach / CELL);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const q = { x: cell(goal.x) + i * CELL, z: cell(goal.z) + j * CELL }; if (Math.hypot(q.x - goal.x, q.z - goal.z) < reach && this.push(q.x, q.z) <= 0.06) near.push(q); }
    // Xuất phát từ mọi ô quanh chân mà bước tới được: ô gần nhất có khi lại nằm bên kia tường
    const here = { x: cell(p.x), z: cell(p.z) }, feet: { x: number; z: number }[] = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const q = { x: here.x + i * CELL, z: here.z + j * CELL }; if (this.push(q.x, q.z) <= 0.06 && this.walkable(p, q) < 2) feet.push(q); }
    this.sides = [side(feet.length ? feet : [here], goal, reach, false), ...(near.length ? [side(near, here, CELL * 0.6, true)] : [])];
    this.busy = true;
  }
  /** Mở thêm một nút. Trả về nút cuối khi đã nối được, `undefined` khi hết đường. */
  private expand(s: Side): Node | null | undefined {
    if (!s.open.size || s.seen.size > 60000) return undefined;
    const n = s.open.pop();
    if (n.done) return null;
    n.done = true;
    if (Math.hypot(n.x - s.to.x, n.z - s.to.z) < s.reach) return n;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      const x = n.x + dx * CELL, z = n.z + dz * CELL, k = this.key(x, z), step = CELL * (dx && dz ? 1.414 : 1), old = s.seen.get(k);
      if (old && (old.done || old.g <= n.g + step)) continue;
      const g = n.g + (s.back ? this.cost(x, z, n.x, n.z, step) : this.cost(n.x, n.z, x, z, step));
      if (g === Infinity || (old && old.g <= g)) continue;
      const m: Node = { x, z, g, f: g + Math.hypot(x - s.to.x, z - s.to.z) * 1.4, from: n, done: false };
      s.seen.set(k, m); s.open.push(m);
    }
    return null;
  }
  private search(ms: number) {
    const t0 = performance.now();
    while (this.sides.length && performance.now() - t0 <= ms)
      for (const s of this.sides) {
        const end = this.expand(s);
        if (end) { this.finish(end, s.back); return; }
        if (end === undefined) { this.sides = s.back ? this.sides.filter((q) => q !== s) : []; break; } // người chơi hết đường đi thì thôi hẳn
      }
    if (!this.sides.length) { this.busy = false; if (this.tail) { this.tail = null; this.at = -1; } else this.path = []; } // không có lối: theo lối trên bản đồ, hoặc đường chim bay
  }
  private finish(end: Node, back: boolean) {
    const list: Node[] = [];
    for (let n: Node | null = end; n; n = n.from) list.push(n);
    if (!back) list.reverse();
    this.follow([...list, ...(this.tail ?? [])]); this.tail = null; this.busy = false; this.sides = [];
  }
  private follow(list: { x: number; z: number }[]) {
    this.path = list.map((n) => ({ x: n.x, z: n.z, left: 0 }));
    const end = this.path[this.path.length - 1]; if (this.mapped) end.left = Math.hypot(end.x - this.goal!.x, end.z - this.goal!.z);
    for (let i = this.path.length - 2; i >= 0; i--) { const a = this.path[i], b = this.path[i + 1]; a.left = b.left + Math.hypot(a.x - b.x, a.z - b.z); }
    this.at = -1; this.aim = null;
  }

  /** Điểm cần hướng tới ngay lúc này và quãng đường còn lại. `null`: đang dò đường. */
  next(p: { x: number; z: number }, to: Spot, ms = 3): { x: number; z: number; left: number } | null {
    const straight = { x: to.x, z: to.z, left: Math.hypot(to.x - p.x, to.z - p.z) };
    if (this.level !== this.region.level) { this.level = this.region.level; this.points.clear(); this.walk.clear(); this.goal = null; }
    if (straight.left < to.r) return straight;
    if (!this.goal || this.goal.id !== to.id || this.goal.x !== to.x || this.goal.z !== to.z) { this.goal = { id: to.id, x: to.x, z: to.z, r: to.r }; this.path = []; this.start(p); }
    if (this.busy) this.search(ms);
    if (!this.path.length) return this.busy ? null : straight;
    // Tìm đoạn đường gần người chơi nhất, rồi nhìn tới trước chừng 10 m
    let best = Math.max(0, this.at), bd = Infinity;
    const [i0, i1] = this.at < 0 ? [0, this.path.length] : [Math.max(0, this.at - 6), Math.min(this.path.length, this.at + 24)];
    for (let i = i0; i < i1; i++) { const d = Math.hypot(this.path[i].x - p.x, this.path[i].z - p.z); if (d < bd) { bd = d; best = i; } }
    if ((bd > 7 || this.mapped && straight.left < FAR * 0.8) && !this.busy) this.start(p); // đi lạc khỏi lối cũ: tìm lại, trong lúc đó vẫn theo lối cũ
    // Nhìn tới điểm xa nhất trên lối mà từ đây đi thẳng được, để không bị mắc góc tường
    if (best !== this.at || !this.aim || Math.hypot(this.aim.x - p.x, this.aim.z - p.z) < 0.4) {
      const end = Math.min(this.path.length - 1, best + 9);
      let i = best;
      while (i < end && !this.walkable(p, this.path[i + 1])) i++;
      // Lối bản đồ chỉ gần đúng, có quãng cắt qua góc nhà: không bước tới được thì dò vòng, mỗi lần nhắm một điểm xa hơn
      if (this.mapped && !this.busy && i === best && (this.walkable(p, this.path[best]) === 2 || (bd < 0.8 && i < end && this.walkable(p, this.path[i + 1]) === 2))) {
        const w = this.snag; if (Math.hypot(w.x - p.x, w.z - p.z) > 3) this.snag = { x: p.x, z: p.z, tries: 1 }; else w.tries++;
        if (this.snag.tries < 7) { this.at = best; if (this.snag.tries === 1 && Math.hypot(this.asked.x - p.x, this.asked.z - p.z) > 40) this.start(p); else this.join(p, 8 + this.snag.tries * 8); if (!this.path.length) return null; best = Math.max(0, this.at); i = best; }
      }
      if (i === best && bd < 0.8 && i < end) i++; // góc hẹp: đã đứng đúng ô thì cứ bước sang ô kế
      this.aim = this.path[i];
    }
    this.at = best;
    return { x: this.aim.x, z: this.aim.z, left: this.path[best].left + bd + to.r * 0.5 };
  }
}
