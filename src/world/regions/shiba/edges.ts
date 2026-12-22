import { along, inside, lengthOf, offset, resample, type XZ } from '../../../core/path';
import { fence, guard, steps, wall } from '../../street';
import { chop, reachable } from './bounds';
import { FLIGHTS, height, precinct } from './layout';
import { lines } from './map';
import type { Parts } from './parts';
import { network } from './streets';

const holy = (x: number, z: number) => precinct.some((a) => inside(a.pts, x, z) || along([...a.pts, a.pts[0]], x, z).d < 4);
/** Lan can trên bản đồ hay nằm lấn vào lòng đường, vì bề rộng đường tính theo số làn: dời cả đoạn ra khỏi mép nhựa về phía gần hơn. */
function kerbside(p: XZ[]): XZ[] {
  const need = (sign: number) => Math.max(...resample(p, 3).map(([x, z], i, all) => { const [ax, az] = all[Math.max(0, i - 1)], [bx, bz] = all[Math.min(all.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1; for (let e = 0; e < 3; e += 0.15) if (!network.asphalt(x - ((bz - az) / l) * e * sign, z + ((bx - ax) / l) * e * sign, 0.22)) return e; return 3; }));
  const right = need(1), left = need(-1), e = Math.min(right, left); return e < 0.1 || e > 2.6 ? p : offset(p, right <= left ? e : -e);
}

/** Tường, kè, hàng rào và lan can theo bản đồ, cùng mọi bậc thang ngoài trời. Hàng giậu trồng chung với cây. */
export function edges(parts: Parts, ground: (x: number, z: number) => number) {
  for (const l of lines) for (const p of chop(l.pts)) {
    const [x, z] = p[p.length >> 1]; if (!reachable(x, z, 14)) continue;
    if (l.kind === 'wall') { const { k, s } = parts.at(x, z, 260); wall(k, s, p, l.tall, height, holy(x, z) ? 'temple' : 'concrete'); }
    else if (l.kind === 'retaining') { const { k, s } = parts.at(x, z, 180); wall(k, s, p, Math.min(l.tall, 0.7), height, 'stone'); }
    else if (l.kind === 'fence') { const { k, s } = parts.at(x, z, 90, false); fence(k, s, p, l.tall, height); }
    else if (l.kind === 'guard') { const { k, s } = parts.at(x, z, 90, false); guard(k, s, kerbside(p), ground); }
  }
  for (const f of FLIGHTS) {
    const [x, z] = f.pts[f.pts.length >> 1], { k, s } = parts.at(x, z, 180), L = lengthOf(f.pts);
    const join = (p: XZ) => { const g = FLIGHTS.find((q) => q !== f && [q.pts[0], q.pts[q.pts.length - 1]].some((e) => Math.hypot(e[0] - p[0], e[1] - p[1]) < 1.2)); return g ? Math.min(L * 0.45, g.w / 2 + 0.4) : 0; };
    steps(k, s, f.pts, f.w, f.steps, height, { open: [join(f.pts[0]), join(f.pts[f.pts.length - 1])] });
  }
}
