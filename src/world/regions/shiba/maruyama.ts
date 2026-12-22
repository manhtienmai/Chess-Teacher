import * as THREE from 'three';
import { area, offset, resample, type XZ } from '../../../core/path';
import { rng } from '../../../core/math';
import { Water } from '../../../render/water';
import { StreetKit } from '../../city';
import type { Kit } from '../../kit';
import * as P from '../../props';
import type { Sky } from '../../sky';
import { barrier, type Height } from '../../street';
import * as T from '../../temple-kit';
import { bench, boulder } from '../tower-props';
import { BENTEN, SPANS, onSpan, type Span } from './layout';
import { ways } from './map';
import type { Parts } from './parts';
import { facing, lamps } from './roadside';
import { network } from './streets';
import type { Court } from './temple-court';

/** Đường bờ hồ, khép kín, chiều sao cho bên phải là mặt nước. */
const SHORE: XZ[] = (() => { const p = [...BENTEN.pts, BENTEN.pts[0]], mid = offset(p, 0.5); return Math.abs(area(mid.slice(0, -1))) < Math.abs(area(BENTEN.pts)) ? p : p.reverse(); })();

/** Cầu trên hồ, theo đúng chỗ lối đi trên bản đồ cắt mặt nước. Bản đồ và ảnh chỉ cho biết có cầu; kiểu ván gỗ và lan can là vẽ phỏng. */
function bridge(k: Kit, s: Span, y: Height) {
  const [ax, az] = s.a, dx = s.b[0] - ax, dz = s.b[1] - az, L = Math.hypot(dx, dz), ry = facing(dx, dz), top = (d: number) => y(ax + (dx * d) / L, az + (dz * d) / L), n = Math.round(L / 0.42), stone = !s.rail;
  k.at(ax, 0, az, ry, () => {
    for (let i = 0; i < n; i++) { const a = (i / n) * L, b = ((i + 1) / n) * L, ya = top(a + 0.01), yb = top(b - 0.01), tilt = -Math.atan2(yb - ya, b - a), len = Math.hypot(b - a, yb - ya); k.boxr(stone ? ['#a8a295', '#9f998c'][i % 2] : ['#8a6a4c', '#7f6145', '#92724f'][i % 3], s.w, stone ? 0.22 : 0.09, len - (stone ? 0.01 : 0.025), 0, (ya + yb) / 2 - (stone ? 0.11 : 0.045), (a + b) / 2, tilt); if (!stone) for (const e of [-1, 1]) k.boxr('#5a4433', 0.2, 0.3, len + 0.02, e * (s.w / 2 - 0.28), (ya + yb) / 2 - 0.24, (a + b) / 2, tilt); }
    for (const d of [0.25, L - 0.25]) k.box('#8f8a7d', s.w + 0.5, 1.1, 0.7, 0, top(d) - 1.2, d);
    if (!s.rail) return;
    const posts = Math.round(L / 1.5); for (const e of [-1, 1]) {
      for (let i = 0; i <= posts; i++) { const d = 0.12 + (i / posts) * (L - 0.24), h = i % posts ? 0.95 : 1.12; k.box('#6b4f3a', 0.13, h, 0.13, e * (s.w / 2 - 0.08), top(d) - 0.05, d); if (!(i % posts)) k.ball('#4a3a2e', 0.1, e * (s.w / 2 - 0.08), top(d) + h, d, 1, 0.8, 1, 0); }
      for (let i = 0; i < posts; i++) { const a = 0.12 + (i / posts) * (L - 0.24), b = 0.12 + ((i + 1) / posts) * (L - 0.24); for (const [h, r] of [[0.86, 0.05], [0.45, 0.035]]) k.rod('#7a5b43', r, [e * (s.w / 2 - 0.08), top(a) + h, a], [e * (s.w / 2 - 0.08), top(b) + h, b], 5); }
    }
  });
  for (const e of [-1, 1]) { const o = (e * (s.w / 2 - 0.02)) / L; k.at((ax + s.b[0]) / 2 + dz * o, y(ax, az) - 0.4, (az + s.b[1]) / 2 - dx * o, ry, () => k.block(0.16, L, 0, 0, 2.2)); }
}

/** Bốn đảo chính theo kinh độ và vĩ độ, vẽ thô để đắp nổi trên bia. */
const JAPAN = ['130.9,34 132.4,35.4 134.2,35.6 136,35.8 136.7,37.3 137.3,36.8 138.8,37.9 139.9,39.2 140,40.5 141.1,41.4 141.9,39.8 141,38.2 140.9,36.9 140.8,35.7 139.8,35 138.8,34.7 137.2,34.6 136.8,34.4 135.8,33.5 135.1,34.3 134,34.7 132.3,34.1', '140,41.5 139.9,42.5 141.3,43.3 141.7,45.4 143,44.4 145.3,44.2 145.4,43.3 143.3,42 141.8,42.6 141,41.8', '132.1,33.3 132.9,34.1 134.5,34.2 134.2,33.3 133,32.8', '130,33.4 131,33.9 131.9,33.2 131.4,31.4 130.3,31.2 130.2,32.5 129.7,33'].map((s) => s.split(' ').map((p) => p.split(',').map(Number)));
/** Bia ghi công đo đạc của Inō Tadataka: bệ nhiều bậc, phiến đá có bản đồ Nhật Bản. Kích thước phỏng chừng. */
function survey(k: StreetKit) {
  for (const [i, w] of [5.2, 4.2, 3.3].entries()) k.box(['#a39d90', '#aea89b', '#b8b2a5'][i], w, 0.36, w * 0.72, 0, i * 0.34 - (i ? 0 : 0.3), 0, 0); k.box('#8d887c', 2.7, 0.4, 0.95, 0, 1.0, 0); k.box('#4c4f52', 2.36, 2.5, 0.42, 0, 1.4, 0); k.box('#5b5f62', 2.44, 0.12, 0.5, 0, 3.86, 0);
  const s = 0.118; for (const isle of JAPAN) { const g = new THREE.Shape(isle.map(([lon, lat]) => new THREE.Vector2((lon - 137.6) * 0.8 * s, (lat - 38.2) * s))); k.put(new THREE.ExtrudeGeometry(g, { depth: 0.035, bevelEnabled: false }), '#c9b98d', 0, 2.92, 0.205); }
  k.label({ text: '伊能忠敬測地遺功表', sub: 'Inō Tadataka', bg: '#3a3d40', fg: '#e6dcc0', glow: 0.1, size: 0.5 }, 2.1, 0.42, 0, 1.68, 0.225); k.block(5.2, 3.7, 0, 0, 3.8);
}
/** Miếu Inari nhỏ trên sườn gò: nhà gỗ sơn đỏ, chuông, hộp công đức, đôi cáo. */
function inari(k: StreetKit) {
  const red = '#c8452f', dark = '#4b3429'; k.box('#a09a8d', 2.7, 0.8, 2.6, 0, -0.52, 0.1); k.box(red, 1.9, 0.12, 1.5, 0, 0.5, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(red, 0.11, 1.75, 0.11, a * 0.86, 0.25, b * 0.66); k.box('#efe6d4', 1.7, 1.2, 1.2, 0, 0.62, -0.06); k.lit('#ffcf8a', 0.7, 0.8, 0.02, 0, 0.74, 0.55); for (const e of [-1, 0, 1]) k.box(dark, 0.04, 0.95, 0.04, e * 0.2, 0.68, 0.57);
  T.irimoya(k, { w: 2.7, d: 2.5, y: 1.95, h: 0.8, kind: 'kirizuma', run: 1.25, body: { w: 1.8, d: 1.4 }, reach: 0.3 }); k.box(dark, 0.75, 0.42, 0.36, 0, 0.28, 1.08); k.rod('#e7d9b4', 0.05, [-0.85, 1.72, 0.78], [0.85, 1.72, 0.78], 6); for (const e of [-0.5, 0, 0.5]) k.box('#ffffff', 0.12, 0.26, 0.02, e, 1.44, 0.8);
  k.box(dark, 1.1, 0.24, 0.05, 0, 1.78, 0.98); k.label({ text: '円山随身稲荷大明神', bg: '#4b3429', fg: '#f0d9a0', glow: 0.2, size: 0.6 }, 1.05, 0.2, 0, 1.9, 1.01); for (const e of [-1, 1]) k.at(e * 1.5, -0.1, 1.25, 0, () => P.fox(k, e), 0.52); k.block(2.2, 2, 0, 0, 2.4); for (const e of [-1, 1]) k.block(0.5, 0.6, e * 1.5, 1.25, 1.2); k.lamp(0, 1.5, 1.2, 2);
}
/** Rùa phơi nắng trên đá. */
const turtle = (k: Kit, s: number) => { k.ball('#4d5a3a', 0.17 * s, 0, 0.09 * s, 0, 0.9, 0.55, 1.15, 1); k.ball('#7a7f4c', 0.06 * s, 0, 0.12 * s, 0.22 * s, 0.9, 0.8, 1.2, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) k.ball('#6c7244', 0.05 * s, a * 0.14 * s, 0.03 * s, b * 0.12 * s, 1.3, 0.5, 1, 0); };

/** Gò mộ cổ Maruyama và hồ Benten: hai cầu, bờ đá, lối vòng, miếu Inari, bia trên đỉnh gò. */
export function maruyama(sky: Sky, parts: Parts, ground: Height, trees: readonly { x: number; z: number }[], lite: boolean): Pick<Court, 'kits'> & { group: THREE.Group; water: Water; reach: Record<string, XZ> } {
  const k = new StreetKit(), group = new THREE.Group(), r = rng(83); k.oriented = true; group.name = 'maruyama'; const far = lite ? 90 : 150;
  const near = ways.filter((w) => !w.bridge && w.pts.some(([x, z]) => x > -580 && x < -360 && z > -300 && z < -150)), path = (x: number, z: number, pad: number) => near.some((w) => w.pts.length > 1 && dist(w.pts, x, z) < pad), busy = (x: number, z: number) => { const l = network.lift(x, z); return (l !== null && l < 0.12) || onSpan(x, z, 0.8) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.5); };
  const put = (x: number, z: number, ry: number, fn: () => void) => k.at(x, ground(x, z), z, ry, fn);
  // ——— Hồ: mặt nước, bờ đá, chặn bước chân trừ chỗ có cầu ———
  const [cx, cz] = [-512, -213], shape = new THREE.Shape(BENTEN.pts.map(([x, z]) => new THREE.Vector2(x - cx, -(z - cz)))), water = new Water(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), sky.colors, { deep: '#3d5a48', alpha: 0.7, ripple: 0.16, mirror: 0.88, scale: 0.5, petals: 0.22, flow: [0.03, 0.02], reach: lite ? -999 : 0 });
  water.position.set(cx, BENTEN.y, cz); water.name = 'ho-benten'; group.add(water); parts.hang(water, cx, cz, lite ? 190 : 300);
  resample(SHORE, lite ? 1.9 : 1.35).slice(1).forEach(([x, z], i) => { if (onSpan(x, z, 0.2)) return; const tight = path(x, z, 1.75), s = tight ? 0.24 + r() * 0.1 : 0.34 + r() * 0.34 + (i % 9 === 0 ? 0.35 : 0); boulder(parts.at(x, z, far).k, x, BENTEN.y + 0.08 + r() * 0.08, z, s, i, { moss: 0.3 + r() * 0.5 }); });
  { let piece: XZ[] = []; const flush = () => { if (piece.length > 1) barrier(parts.at(piece[0][0], piece[0][1], far).k, piece, 0.6, 1, () => BENTEN.y - 0.2, 2.4); piece = []; }; for (const p of resample(offset(SHORE, 0.42), 0.6)) { if (onSpan(p[0], p[1], 0.05)) flush(); else piece.push(p); } flush(); }
  for (const s of SPANS) bridge(parts.at(s.a[0], s.a[1], lite ? 130 : 200).k, s, ground);
  for (const [x, z, s, n] of [[-528.6, -214.8, 0.95, 2], [-494.6, -236.6, 0.8, 1], [-545.6, -192.4, 0.7, 1]] as const) { const { k: q } = parts.at(x, z, far); boulder(q, x, BENTEN.y + 0.05, z, s, 7, { moss: 0.3, flat: 0.55 }); for (let i = 0; i < n; i++) q.at(x - 0.25 + i * 0.5, BENTEN.y + 0.05 + s * 0.5, z + i * 0.16, 1 + i * 1.7, () => turtle(q, 1.15 - i * 0.25)); }
  for (const [x, z, a, b] of [[-515.6, -218.2, -0.62, -0.78], [-497.4, -229.2, -0.52, -0.85], [-536.2, -196.6, -0.93, -0.35], [-484.8, -237.8, -0.5, -0.86], [-556.2, -188.6, 1, 0.1]] as const) if (!busy(x, z)) put(x, z, facing(a, b), () => bench(k));
  // ——— Gò mộ cổ ———
  put(-401.7, -191.5, facing(-0.1, -1), () => survey(k)); put(-412.6, -217.3, facing(-1, -0.17), () => inari(k));
  for (const [x, z, w] of [[-416.4, -218.72, 2], [-419.4, -219.62, 2.2]] as const) put(x, z, facing(-0.96, -0.29), () => { P.torii(k, w, 2.35, 0.1); for (const e of [-1, 1]) k.block(0.26, 0.26, (e * w) / 2, 0, 2.4); });
  put(-403.9, -224.8, facing(-1, 0.4), () => { k.box('#9d978a', 2.6, 0.5, 1.3, 0, -0.2, 0); k.box('#7f7a70', 1.9, 0.3, 0.8, 0, 0.28, 0); k.box('#55524d', 1.5, 1.5, 0.34, 0, 0.56, 0); k.label({ text: '大野伴睦', sub: '記念碑', bg: '#55524d', fg: '#ece4cf', glow: 0.08, size: 0.5 }, 1.2, 0.8, 0, 1.34, 0.18); k.block(2.6, 1.3, 0, 0, 2.2); });
  // Nhà kho gỗ nhỏ cạnh miếu
  put(-423.65, -223.5, facing(0.95, 0.3), () => { k.box('#8f8a7d', 3.3, 0.6, 2.1, 0, -0.45, 0); k.box('#8b6d50', 3.1, 2.05, 1.9, 0, 0.12, 0); for (let i = 0; i < 9; i++) k.box('#775b42', 0.05, 2, 1.94, -1.44 + i * 0.36, 0.14, 0); k.box('#5d4735', 1.1, 1.7, 0.06, 0.4, 0.14, 0.97); T.irimoya(k, { w: 3.9, d: 2.7, y: 2.15, h: 0.75, kind: 'kirizuma', run: 1.3, body: { w: 3.1, d: 1.9 }, reach: 0.25 }); k.block(3.3, 2.1, 0, 0, 2.6); });
  const board = (x: number, z: number, ry: number, text: string, sub: string) => put(x, z, ry, () => { for (const e of [-0.72, 0.72]) k.box('#5a4a3c', 0.1, 1.75, 0.1, e, -0.1, 0); k.boxr('#efe8d6', 1.62, 0.95, 0.06, 0, 1.2, 0.02, -0.12); k.label({ text, sub, bg: '#efe8d6', fg: '#3d3a30', glow: 0.12, size: 0.46 }, 1.5, 0.84, 0, 1.2, 0.06, 0, -0.12); k.block(1.7, 0.3, 0, 0, 1.8); });
  board(-483.9, -209.9, facing(-0.9, 0.45), '芝丸山古墳', 'Shiba Maruyama Kofun'); board(-458, -257, facing(0.34, 0.94), '丸山貝塚', 'Maruyama Kaizuka'); board(-408.6, -205.4, facing(0.5, -0.86), '芝丸山古墳', 'Shiba Maruyama Kofun');
  for (const [x, z, a, b] of [[-395.4, -199.6, 0.2, 1], [-409.8, -198.4, 0.9, 0.4], [-390.8, -186.4, 0.4, 1], [-433.2, -216.4, -1, 0]] as const) if (!busy(x, z)) put(x, z, facing(a, b), () => bench(k));
  // ——— Đèn dọc lối vòng ———
  const post = (pts: XZ[], off: number, step: number) => lamps(parts, pts, off, step, ground, { from: 6, kind: 'post', color: '#4b5450', skip: (x, z) => busy(x, z) || path(x, z, 1) });
  post([[-486.2, -188], [-480.5, -195.2], [-481.6, -206.7], [-478.8, -215.5], [-478.3, -225.7], [-475.2, -233.6], [-467.3, -249.7]], 1.8, 20); post([[-513.5, -201.7], [-497, -202.3], [-483, -206.4]], 1.8, 20); post([[-511, -234.2], [-519.8, -228.7], [-537.8, -213.5], [-545.3, -202]], -1.7, 18); post([[-534.3, -168.5], [-539.2, -179], [-533.7, -185.2], [-534.8, -189.2]], 1.8, 14);
  post([[-467.3, -249.7], [-439.5, -259.7], [-413.2, -271], [-422.6, -251.1], [-419.1, -239.6], [-413.5, -231.7], [-409.6, -221.4], [-403.8, -209.7]], 1.7, 22);
  return { group, water, kits: [{ k, x: -455, z: -210, reach: lite ? 170 : 260 }], reach: { 'đỉnh gò Maruyama': [-402.6, -197.4], 'miếu Inari trên gò': [-415, -218.4], 'cầu gỗ hồ Benten': [-508, -230.1], 'cầu đá hồ Benten': [-548.3, -175.6], 'bờ hồ Benten phía đại lộ': [-537.8, -213.5] } };
}
const dist = (pts: readonly XZ[], x: number, z: number) => { let d = 1e9; for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], ux = pts[i][0] - ax, uz = pts[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1))); d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t)); } return d; };
