import * as THREE from 'three';
import type { Sky } from '../../sky';
import { farHeight, type City } from './city';
import { TILE, type Ring } from './format';
import type { Materials } from './material';
import { TileView } from './tile';
import type { Ask, In, Out } from './tile.worker';

/** Bán kính nạp ô (mét, tính tới mép ô): [ô đủ chi tiết, ô thô]. Ô chỉ bị bỏ khi ra xa thêm một quãng để đi qua đi lại không phải dựng lại. */
const REACH = { full: [620, 2900], lite: [240, 1150] } as const;
const near = (i: number, j: number, x: number, z: number) => Math.hypot(Math.max(i * TILE - x, 0, x - (i + 1) * TILE), Math.max(j * TILE - z, 0, z - (j + 1) * TILE));

/** Nạp, dựng và bỏ các ô quanh người chơi. Việc nặng nằm trong hai worker: một cho ô gần, một cho ô xa. */
export class Stream {
  readonly group = new THREE.Group();
  readonly tiles = new Map<string, TileView>();
  private jobs = new Map<string, Ask>();
  private bad = new Map<string, number>();
  private done: Out[] = [];
  private id = 0;
  private workers: Worker[];
  private asked = 0; held = false;
  private loaded: Uint8Array; private loadedTex: THREE.DataTexture; private box: [number, number, number, number];
  /** Tăng mỗi khi tập ô gần thay đổi, để phần đồ vật nhỏ biết mà xếp lại. */
  version = 0;
  /** Lối qua nước do khu dựng tay thêm vào (toạ độ thế giới: ax, az, bx, bz), cho bộ tìm đường. */
  readonly paths = new Set<number[]>();
  /** Thời gian dựng trong worker của các ô gần đây, để đo đạc. */
  readonly times: number[] = [];
  private span: readonly [number, number];
  /** Ra khỏi tầm thêm chừng này mét mới bỏ một ô, để đứng ở ranh giới không phải dựng đi dựng lại. */
  private slack: number;
  constructor(readonly city: City, private m: Materials, sky: Sky, readonly lite: boolean, clear: readonly Ring[], private aniso: number) {
    this.span = REACH[lite ? 'lite' : 'full']; this.slack = lite ? 130 : 340; const k = [...city.tiles.values()], i0 = Math.min(...k.map((t) => t[0])), j0 = Math.min(...k.map((t) => t[1])), w = Math.max(...k.map((t) => t[0])) - i0 + 1, h = Math.max(...k.map((t) => t[1])) - j0 + 1; this.box = [i0, j0, w, h];
    this.loaded = new Uint8Array(w * h); this.loadedTex = new THREE.DataTexture(this.loaded as Uint8Array<ArrayBuffer>, w, h, THREE.RedFormat); this.loadedTex.unpackAlignment = 1; this.loadedTex.needsUpdate = true; m.loaded.value = this.loadedTex; m.grid.value.set(i0, j0, w, h);
    const open: In = { type: 'open', base: new URL(city.base, location.href).href, known: [...city.tiles.keys()], options: { lite, suns: sky.moods.map((q) => q.dir), clear } };
    this.workers = [0, 1].map(() => { const q = new Worker(new URL('./tile.worker.ts', import.meta.url), { type: 'module' }); q.onmessage = (e: MessageEvent<Out>) => { this.done.push(e.data); }; q.postMessage(open); return q; });
  }
  at(x: number, z: number): TileView | undefined { return this.tiles.get(`${Math.floor(x / TILE)}_${Math.floor(z / TILE)}`); }
  height(x: number, z: number) { const t = this.at(x, z); return t ? t.height(x - t.p.i * TILE, z - t.p.j * TILE) : farHeight(this.city, x, z); }

  /** Gọi mỗi khung hình. Mỗi lần chỉ đưa một ô lên GPU để không khựng; `all` thì đưa hết (đang ở màn hình tàu). */
  update(x: number, z: number, all = false) {
    if (this.held && !all) return; // đang chuẩn bị chỗ sắp tới: đừng kéo ô về chỗ đang đứng
    while (this.done.length) { const r = this.done.shift()!; if (this.take(r) && !all) break; }
    const [full, far] = this.span, want: (Ask & { d: number })[] = [];
    for (let i = Math.floor((x - far) / TILE); i <= Math.floor((x + far) / TILE); i++) for (let j = Math.floor((z - far) / TILE); j <= Math.floor((z + far) / TILE); j++) {
      const k = `${i}_${j}`, d = near(i, j, x, z); if (d > far || !this.city.tiles.has(k) || (this.bad.get(k) ?? 0) > performance.now()) continue; const t = this.tiles.get(k), lod = d < full ? 0 : 1; if (t && (t.lod === lod || (t.lod === 0 && d < full + this.slack))) continue; const job = this.jobs.get(k); if (job && job.lod === lod) continue; want.push({ id: 0, i, j, lod, d });
    }
    want.sort((a, b) => a.d - b.d); const busy = [0, 0]; for (const j of this.jobs.values()) busy[j.lod]++;
    for (const w of want) { if (busy[w.lod] >= (w.lod ? 3 : 2)) continue; busy[w.lod]++; const ask: Ask = { id: ++this.id, i: w.i, j: w.j, lod: w.lod }; this.jobs.set(`${w.i}_${w.j}`, ask); this.workers[w.lod].postMessage({ type: 'build', ...ask } satisfies In); }
    for (const [k, t] of this.tiles) if (near(t.p.i, t.p.j, x, z) > far + this.slack) { t.dispose(); this.tiles.delete(k); this.mark(t.p.i, t.p.j, 0); this.version++; }
  }
  private mark(i: number, j: number, v: number) { this.loaded[(j - this.box[1]) * this.box[2] + i - this.box[0]] = v; this.loadedTex.needsUpdate = true; }
  /** Nhận kết quả từ worker; trả về true nếu có dựng lên GPU. */
  private take(r: Out) {
    const hit = [...this.jobs].find(([, a]) => a.id === r.id); if (!hit) return false; const [k] = hit; this.jobs.delete(k);
    if ('error' in r) { console.warn('Ô', k, r.error); this.bad.set(k, performance.now() + 8000); return false; }
    this.times.push(r.ms); if (this.times.length > 60) this.times.shift(); this.tiles.get(k)?.dispose(); const t = new TileView(r.payload, this.m, this.aniso); this.tiles.set(k, t); this.group.add(t.group); this.mark(t.p.i, t.p.j, 255); this.version++; return true;
  }
  /** Mọi ô trong bán kính `r` đã đủ chi tiết chưa. */
  covered(x: number, z: number, r: number) { for (let i = Math.floor((x - r) / TILE); i <= Math.floor((x + r) / TILE); i++) for (let j = Math.floor((z - r) / TILE); j <= Math.floor((z + r) / TILE); j++) { const k = `${i}_${j}`; if (this.city.tiles.has(k) && near(i, j, x, z) <= r && this.tiles.get(k)?.lod !== 0 && !this.bad.has(k)) return false; } return true; }
  /** Đợi tới khi quanh một điểm dựng xong. Trong lúc đợi, `update` theo người chơi bị khoá để hai nơi không giành nhau; lần gọi sau thay lần gọi trước. */
  async ready(x: number, z: number, r = 200, then?: () => Promise<unknown>, limit = 25000) {
    const mine = ++this.asked, t0 = performance.now(); this.held = true;
    try { for (;;) { this.update(x, z, true); if (this.covered(x, z, r)) { await then?.(); return; } if (mine !== this.asked) return; if (performance.now() - t0 > limit) throw new Error('Không tải được dữ liệu thành phố'); await new Promise((ok) => setTimeout(ok, 30)); } }
    finally { if (mine === this.asked) this.held = false; }
  }
  dispose() { for (const w of this.workers) w.terminate(); for (const t of this.tiles.values()) t.dispose(); this.tiles.clear(); this.loadedTex.dispose(); }
}
