import * as THREE from 'three';
import { area, inside, resample, rights, type XZ } from '../../../core/path';
import type { Color } from '../../kit';
import type { V3 } from '../../street';
import { INNER, height } from './layout';

/** Mặt lát riêng (sân gạch, bãi nhựa, vạch sơn) nằm trên nền đất. `up`: cao hơn nền bao nhiêu, dùng để xếp chồng nhiều lớp. */
export interface Yard { pts: XZ[]; tone: string; /** 0 nhựa đường, 1 gạch, 2 trơn. */ kind?: 0 | 1 | 2; up?: number; /** Màu viền đá quanh mép; bỏ trống thì không có viền. */ trim?: Color; /** Cạnh ô lưới (m), mặc định 2; nhỏ hơn thì mép ôm đường khít hơn. */ step?: number }
export const quadYard = (x0: number, z0: number, x1: number, z1: number): XZ[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** Dải hẹp dọc đường gấp khúc, để kẻ vạch. */
export const strip = (pts: readonly XZ[], w: number): XZ[] => { const n = rights(pts); return [...pts.map(([x, z], i): XZ => [x - (n[i][0] * w) / 2, z - (n[i][1] * w) / 2]), ...pts.map(([x, z], i): XZ => [x + (n[i][0] * w) / 2, z + (n[i][1] * w) / 2]).reverse()]; };

/** Cắt đa giác theo ô vuông [x0, x0+s] × [z0, z0+s]. */
function clip(poly: XZ[], x0: number, z0: number, s: number): XZ[] {
  for (const [ax, v, sign] of [[0, x0, 1], [0, x0 + s, -1], [1, z0, 1], [1, z0 + s, -1]] as const) {
    const out: XZ[] = []; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length], a = (p[ax] - v) * sign, b = (q[ax] - v) * sign; if (a >= 0) out.push(p); if (a >= 0 !== b >= 0) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }
    poly = out; if (!poly.length) break;
  }
  return poly;
}

const NX = INNER.x1 - INNER.x0, NZ = INNER.z1 - INNER.z0, STEP = 2;
export class Yards {
  private readonly map = new Uint8Array(NX * NZ);
  /** `net`: mạng đường; phần sân lấn vào đường hay vỉa hè thì chui xuống dưới mặt đường. */
  constructor(private readonly list: Yard[], private readonly net: { lift(x: number, z: number): number | null; rise(x: number, z: number): number }) {
    for (const { pts, kind = 1 } of list) {
      if (kind === 2) continue; const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
      for (let z = Math.floor(Math.min(...zs)); z <= Math.max(...zs); z++) for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) if (inside(pts, x + 0.5, z + 0.5)) { const i = x - INNER.x0, j = z - INNER.z0; if (i >= 0 && j >= 0 && i < NX && j < NZ) this.map[j * NX + i] = 1; }
    }
  }
  /** Chỗ này có mặt lát riêng: lưới đất bên dưới hạ xuống một chút. */
  has(x: number, z: number) { const i = Math.floor(x - INNER.x0), j = Math.floor(z - INNER.z0); return i >= 0 && j >= 0 && i < NX && j < NZ && this.map[j * NX + i] === 1; }
  /** Dùng chung vật liệu với đường phố (`aKind`). Mỗi ô 120 m một mesh. */
  build(mat: THREE.Material): THREE.Group {
    const cells = new Map<string, { pos: number[]; nor: number[]; col: number[]; kind: number[] }>(), group = new THREE.Group(); group.name = 'san';
    const Y = (x: number, z: number, up: number) => { const l = this.net.lift(x, z); return height(x, z) + (l !== null ? l - 0.06 : this.net.rise(x, z) + up); };
    const put = (c: THREE.Color, kind: number, tri: V3[], n?: V3) => {
      const key = `${Math.floor(tri[0][0] / 120)},${Math.floor(tri[0][2] / 120)}`, g = cells.get(key) ?? cells.set(key, { pos: [], nor: [], col: [], kind: [] }).get(key)!;
      for (const p of tri) { g.pos.push(...p); g.col.push(c.r, c.g, c.b); g.kind.push(kind); if (n) g.nor.push(...n); else { const gx = height(p[0] + 0.6, p[2]) - height(p[0] - 0.6, p[2]), gz = height(p[0], p[2] + 0.6) - height(p[0], p[2] - 0.6), l = Math.hypot(gx / 1.2, 1, gz / 1.2); g.nor.push(-gx / 1.2 / l, 1 / l, -gz / 1.2 / l); } }
    };
    for (const { pts, tone, kind = 1, up = 0.045, trim, step } of this.list) {
      const c = new THREE.Color(tone), xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), s = step ?? (Math.max(...xs) - Math.min(...xs) < 1 || Math.max(...zs) - Math.min(...zs) < 1 ? 4 : STEP);
      for (let z = Math.floor(Math.min(...zs) / s) * s; z < Math.max(...zs); z += s) for (let x = Math.floor(Math.min(...xs) / s) * s; x < Math.max(...xs); x += s) {
        const q = clip([...pts], x, z, s); if (q.length < 3 || Math.abs(area(q)) < 1e-4) continue;
        for (const f of THREE.ShapeUtils.triangulateShape(q.map(([u, v]) => new THREE.Vector2(u, v)), [])) {
          const [a, b, d] = f.map((i) => q[i]), t = (b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]) > 0 ? [a, b, d] : [a, d, b]; put(c, kind, t.map(([u, v]): V3 => [u, Y(u, v, up), v]));
        }
      }
      if (!trim) continue;
      const e = new THREE.Color(trim), loop = resample([...pts, pts[0]], 2), n = rights(loop), turn = area(pts) > 0 ? 1 : -1;
      for (let i = 1; i < loop.length; i++) {
        const P = (k: number, d: number, u: number): V3 => { const x = loop[k][0] + n[k][0] * d * turn, z = loop[k][1] + n[k][1] * d * turn; return [x, Y(x, z, up + u), z]; };
        const quad = (a: V3, b: V3, d: V3, f: V3, nn?: V3) => { const v = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]); if (nn || v > 0) { put(e, 2, [a, b, d], nn); put(e, 2, [a, d, f], nn); } else { put(e, 2, [a, d, b]); put(e, 2, [a, f, d]); } };
        quad(P(i - 1, -0.1, 0.018), P(i - 1, 0.12, 0.018), P(i, 0.12, 0.018), P(i, -0.1, 0.018));
        for (const k of [1, -1]) { const nn: V3 = [n[i][0] * turn * k, 0, n[i][1] * turn * k], [a, b] = k > 0 ? [i - 1, i] : [i, i - 1]; quad(P(a, 0.12, -0.3), P(b, 0.12, -0.3), P(b, 0.12, 0.018), P(a, 0.12, 0.018), nn); }
      }
    }
    for (const g of cells.values()) {
      const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(g.col, 3)); b.setAttribute('aKind', new THREE.Float32BufferAttribute(g.kind, 1));
      const m = new THREE.Mesh(b, mat); m.receiveShadow = true; m.name = 'san'; group.add(m);
    }
    return group;
  }
}
