import { along, inside, lengthOf, resample, type XZ } from '../../../core/path';
import { BOUNDARY, precinct } from './layout';
import { ways } from './map';
import { built } from './streets';

/** Đồ thị lối đi bộ thật: vỉa hè, đường mòn, bậc thang, vạch sang đường, và những ngõ nhỏ không có vỉa hè. */
export class Trails {
  private readonly nodes: XZ[] = [];
  private readonly links: { to: number; cost: number }[][] = [];
  private readonly cells = new Map<number, number[]>();
  private readonly LINK = 3.4;

  /** `open(x, z)`: đứng được ở đó không. Đoạn nào chạm tường, nhà, cột thì bỏ. */
  constructor(private readonly open: (x: number, z: number) => boolean) {
    const lines: { pts: XZ[]; k: number }[] = [
      ...ways.filter((w) => !w.bridge).map((w) => ({ pts: w.pts, k: w.kind === 'steps' ? 1.1 : 1 })),
      ...built.filter((r) => r.kind === 'service' || r.kind === 'street' || r.kind === 'tertiary').map((r) => ({ pts: r.pts, k: 1.25 })), // đi dưới lòng đường: chỉ khi không còn lối khác gần hơn
    ];
    for (const { pts, k } of lines) {
      if (lengthOf(pts) < 0.5) continue; let last = -1;
      resample(pts, 4).forEach(([px, pz], i, all) => {
        // Cột đèn hay gốc cây đứng ngay trên tim lối thì bước lệch sang bên
        const [ax, az] = all[Math.max(0, i - 1)], [bx, bz] = all[Math.min(all.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1, side = (e: number): XZ => [px - ((bz - az) / l) * e, pz + ((bx - ax) / l) * e];
        const spot = [0, 0.8, -0.8, 1.5, -1.5].map(side).find(([x, z]) => inside(BOUNDARY, x, z) && open(x, z)); if (!spot) { last = -1; return; }
        const n = this.add(...spot); if (last >= 0 && !this.link(last, n, k)) { const [qx, qz] = this.nodes[last], mx = (qx + spot[0]) / 2, mz = (qz + spot[1]) / 2; for (const e of [0.9, -0.9, 1.6, -1.6]) { const x = mx - ((bz - az) / l) * e, z = mz + ((bx - ax) / l) * e; if (!open(x, z)) continue; const m = this.add(x, z); if (this.link(last, m, k) && this.link(m, n, k)) break; } }
        last = n;
      });
    }
    // Sân chùa trống trải: đi thẳng qua được, không phải bám theo vệt lối trên bản đồ
    const yard: number[] = [];
    for (let x = -460; x < -170; x += 8) for (let z = -20; z < 175; z += 8) if (precinct.some((a) => inside(a.pts, x, z)) && inside(BOUNDARY, x, z) && open(x, z)) yard.push(this.add(x, z));
    for (const i of yard) for (const j of this.around(...this.nodes[i], 11.5)) if (j > i || this.nodes[j][0] % 8 || this.nodes[j][1] % 8) this.link(i, j, 1.02);
    // Hai lối gần nhau thì bước sang nhau được
    this.nodes.forEach(([x, z], i) => { for (const j of this.around(x, z, this.LINK)) if (j > i && !this.links[i].some((l) => l.to === j)) this.link(i, j, 1.05); });
    this.prune();
  }
  /** Nối các mẩu lối rời vào mạng lớn nhất khi có thể bước thẳng sang (băng ngang phố nhỏ, sân trống); mẩu nào vẫn rời thì bỏ. */
  private prune() {
    const label = () => { const group = new Int32Array(this.nodes.length).fill(-1), size: number[] = []; this.nodes.forEach((_, i) => { if (group[i] >= 0) return; const g = size.length, stack = [i]; group[i] = g; size.push(0); while (stack.length) { const v = stack.pop()!; size[g]++; for (const l of this.links[v]) if (group[l.to] < 0) { group[l.to] = g; stack.push(l.to); } } }); return { group, main: size.indexOf(Math.max(...size)) }; };
    for (let pass = 0; pass < 3; pass++) {
      const { group, main } = label(), done = new Map<number, number>();
      this.nodes.forEach(([x, z], i) => { if (group[i] === main || (done.get(group[i]) ?? 0) > 3) return; const n = this.links[i].length; for (const j of this.around(x, z, 11).filter((j) => group[j] !== group[i]).sort((p, q) => Math.hypot(this.nodes[p][0] - x, this.nodes[p][1] - z) - Math.hypot(this.nodes[q][0] - x, this.nodes[q][1] - z)).slice(0, 4)) this.link(i, j, 1.3); if (this.links[i].length > n) done.set(group[i], (done.get(group[i]) ?? 0) + 1); });
    }
    const { group, main } = label(); for (const [k, l] of this.cells) this.cells.set(k, l.filter((n) => group[n] === main)); this.lost = this.nodes.filter((_, i) => group[i] !== main);
  }
  /** Những nút bị bỏ, để kiểm tra. */
  lost: XZ[] = [];
  private key(x: number, z: number) { return Math.floor(x / 8) * 4096 + Math.floor(z / 8); }
  private add(x: number, z: number) { const n = this.nodes.push([x, z]) - 1, k = this.key(x, z); this.links.push([]); (this.cells.get(k) ?? this.cells.set(k, []).get(k)!).push(n); return n; }
  private link(a: number, b: number, k: number): boolean {
    const [ax, az] = this.nodes[a], [bx, bz] = this.nodes[b], d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.5);
    for (let i = 1; i < n; i++) if (!this.open(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false;
    this.links[a].push({ to: b, cost: d * k }); this.links[b].push({ to: a, cost: d * k }); return true;
  }
  private around(x: number, z: number, r: number) {
    const out: number[] = [], n = Math.ceil(r / 8), i = Math.floor(x / 8), j = Math.floor(z / 8);
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (const q of this.cells.get((i + a) * 4096 + j + b) ?? []) if (Math.hypot(this.nodes[q][0] - x, this.nodes[q][1] - z) <= r) out.push(q);
    return out;
  }
  private near(x: number, z: number, count: number) {
    for (const r of [12, 25, 50, 90]) { const l = this.around(x, z, r); if (l.length >= Math.min(count, 3)) return l.map((n) => ({ n, d: Math.hypot(this.nodes[n][0] - x, this.nodes[n][1] - z) })).sort((a, b) => a.d - b.d).slice(0, count); }
    return [];
  }
  get size() { return this.nodes.length; }
  /** Lối đi từ gần `a` tới gần `b`, hoặc null khi hai nơi không nối với nhau. */
  path(a: { x: number; z: number }, b: { x: number; z: number }): XZ[] | null {
    const n = this.nodes.length, cost = new Float64Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), end = new Map(this.near(b.x, b.z, 12).map((q) => [q.n, q.d])), heap: [number, number][] = [];
    const push = (f: number, v: number) => { let i = heap.push([f, v]) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; heap[i] = heap[p]; i = p; } heap[i] = [f, v]; };
    const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
    const guess = (i: number) => Math.hypot(this.nodes[i][0] - b.x, this.nodes[i][1] - b.z);
    for (const { n: s, d } of this.near(a.x, a.z, 12)) { cost[s] = d * 1.5; push(cost[s] + guess(s), s); }
    let best = -1, total = Infinity;
    while (heap.length) {
      const [f, v] = pop(); if (f >= total) break; if (f > cost[v] + guess(v) + 1e-6) continue;
      const e = end.get(v); if (e !== undefined && cost[v] + e * 1.5 < total) { total = cost[v] + e * 1.5; best = v; }
      for (const l of this.links[v]) { const c = cost[v] + l.cost; if (c < cost[l.to]) { cost[l.to] = c; from[l.to] = v; push(c + guess(l.to), l.to); } }
    }
    if (best < 0) return null; const out: XZ[] = []; for (let v = best; v >= 0; v = from[v]) out.push(this.nodes[v]); return this.tidy(out.reverse(), 8);
  }
  /** Bỏ những khúc gấp vụn do nối hai lối cạnh nhau: đi tắt khi đường thẳng vẫn thoáng và không rời lối cũ quá 3 m. */
  private tidy(p: XZ[], most: number): XZ[] {
    const out = [p[0]];
    for (let i = 0; i < p.length - 1;) {
      let j = Math.min(p.length - 1, i + most);
      for (; j > i + 1; j -= 3) { const [a, b] = [p[i], p[j]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.8), mid = p.slice(i, j + 1); let ok = true; for (let k = 1; ok && k < n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n; ok = this.open(x, z) && (k % 5 > 0 || along(mid, x, z).d < 3 && inside(BOUNDARY, x, z)); } if (ok) break; }
      j = Math.max(j, i + 1); out.push(p[j]); i = j;
    }
    return out;
  }
}
