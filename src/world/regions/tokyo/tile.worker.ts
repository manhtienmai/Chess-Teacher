import { buffers, build, type BuildOptions, type Payload } from './build';
import { decode, unzip, type Tile } from './format';

/** Yêu cầu dựng một ô. `id` tăng dần để luồng chính bỏ qua kết quả đã cũ. */
export interface Ask { id: number; i: number; j: number; lod: 0 | 1 }
export type In = { type: 'open'; base: string; known: string[]; options: Omit<BuildOptions, 'lod'> } | ({ type: 'build' } & Ask);
export type Out = { id: number; payload: Payload; ms: number } | { id: number; error: string };

const post = self.postMessage as unknown as (m: Out, t?: Transferable[]) => void, KEEP = 96;
let base = '', known = new Set<string>(), options!: Omit<BuildOptions, 'lod'>;
const cache = new Map<string, Promise<Tile>>();
/** Tải và giải mã một ô, giữ lại những ô dùng gần đây nhất. */
function raw(i: number, j: number): Promise<Tile> | undefined {
  const k = `${i}_${j}`; if (!known.has(k)) return undefined; let p = cache.get(k); if (p) { cache.delete(k); cache.set(k, p); return p; }
  p = unzip(`${base}t/${k}.bin`).then(decode); p.catch(() => cache.delete(k)); cache.set(k, p); if (cache.size > KEEP) cache.delete(cache.keys().next().value!); return p;
}
self.onmessage = async (e: MessageEvent<In>) => {
  const m = e.data; if (m.type === 'open') { base = m.base; known = new Set(m.known); options = m.options; return; }
  try {
    const own = await raw(m.i, m.j); if (!own) throw new Error('ngoài thành phố'); const ring = new Map<string, Tile>();
    if (m.lod === 0) await Promise.all([-1, 0, 1].flatMap((dj) => [-1, 0, 1].map(async (di) => { if (!di && !dj) return; const t = await raw(m.i + di, m.j + dj)?.catch(() => undefined); if (t) ring.set(`${di},${dj}`, t); })));
    const t0 = performance.now(), p = build(own, m.i, m.j, (di, dj) => ring.get(`${di},${dj}`), { ...options, lod: m.lod });
    p.dem = p.dem.slice(); if (p.level) p.level = p.level.slice(); // bản gốc còn nằm trong bộ nhớ đệm của worker
    post({ id: m.id, payload: p, ms: performance.now() - t0 }, buffers(p));
  } catch (err) { post({ id: m.id, error: String(err) }); }
};
