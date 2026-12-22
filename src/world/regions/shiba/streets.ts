import { along, inside, lengthOf, offset, pointAt, resample, type XZ } from '../../../core/path';
import { Streets, type StreetSpec } from '../../street';
import { reachable } from './bounds';
import { BOUNDARY, INNER, height, streets as all } from './layout';
import { ways, type Road } from './map';
import { strip, type Yard } from './yards';

/** Đường được dựng nổi (mặt nhựa, bó vỉa, vạch sơn); đường ở xa chỉ vẽ trên nền. */
const near = (pts: readonly XZ[], pad: number) => { const L = lengthOf(pts); for (let s = 0; s <= L; s += 8) { const p = pointAt(pts, s); if (reachable(p.x, p.z, pad)) return true; } return false; };
const sidewalks = ways.filter((w) => w.kind === 'sidewalk' && near(w.pts, 50));
/** Bề rộng vỉa hè mỗi bên, suy từ khoảng cách giữa mép đường và tim vỉa hè trên bản đồ. */
function walkOf(r: Road, e: -1 | 1): number {
  if (r.kind === 'service') return 0; const L = lengthOf(r.pts), hw = r.width / 2, got: number[] = []; let n = 0;
  for (let s = Math.min(3, L / 2); s < L; s += 7, n++) {
    const p = pointAt(r.pts, s); let best = 99;
    for (const w of sidewalks) { const q = along(w.pts, p.x, p.z); if (q.d >= best || q.d > hw + 5) continue; const c = pointAt(w.pts, q.s), side = Math.sign(p.dx * (c.z - p.z) - p.dz * (c.x - p.x)); if (side === e && Math.abs(c.dx * p.dx + c.dz * p.dz) > 0.8) best = q.d; }
    if (best < 99) got.push(best);
  }
  if (got.length < n * 0.45) return 0; got.sort((a, b) => a - b); return Math.min(5.5, Math.max(1.8, (got[got.length >> 1] - hw) * 2));
}
export const built = all.filter((r) => near(r.pts, 32) && !(r.kind === 'service' && r.pts.every(([x, z]) => !inside(BOUNDARY, x, z))));
const specs: StreetSpec[] = built.map((r) => ({ pts: r.pts, width: r.width, lanes: r.lanes, oneway: r.oneway, walk: [walkOf(r, -1), walkOf(r, 1)], centre: r.kind === 'tertiary' ? 'dash' : 'yellow', edges: r.kind !== 'service' && r.kind !== 'street' }));
export const crossings = ways.filter((w) => w.kind === 'crossing' && near(w.pts, 40)).map((w) => ({ pts: w.pts, w: 4 }));
export const network = new Streets({ streets: specs, crossings, height, box: INNER });

/** Vỉa hè chạy tách khỏi mép đường (sau lan can, qua dải cây): lát gạch theo đúng tim trên bản đồ. */
export const pavements: Yard[] = sidewalks.flatMap((w) => {
  const out: Yard[] = [], L = lengthOf(w.pts), n = Math.max(1, Math.round(L / 6)); let run: XZ[] = [];
  const close = () => { if (run.length > 1) out.push({ pts: strip(run, w.width || 3), tone: '#c3bbad', step: 1, trim: '#a39c90' }); run = []; };
  for (let i = 0; i <= n; i++) { const p = pointAt(w.pts, (i * L) / n); if (reachable(p.x, p.z, 14) && !(network.lift(p.x, p.z) !== null)) run.push([p.x, p.z]); else { if (run.length) run.push([p.x, p.z]); close(); } }
  close(); return out;
});
/** Dải phân cách giữa hai chiều Iwaida-dōri, từ ngã ba dưới tháp tới ngã tư cuối dốc. */
const [down, up] = [[-146.6, 40.6], [-154.3, -135]].map(([x, z]) => built.find((r) => r.oneway && r.width > 6.5 && Math.hypot(r.pts[0][0] - x, r.pts[0][1] - z) < 1)!);
const lane = (r: Road, d: number) => offset(resample(r.pts, 4), r.width / 2 + d).filter(([, z]) => z < 27 && z > -112);
export const median: XZ[] = [...lane(down, 0.35), ...lane(up, 0.35)];
export const medianLine: XZ[] = lane(down, 0.35).map(([x, z]): XZ => { const q = along(up.pts, x, z), p = pointAt(up.pts, q.s); return [(x + p.x - up.width / 2) / 2, (z + p.z) / 2]; });
