import * as THREE from 'three';
import { rng } from '../../../core/math';
import { along, inside, type XZ } from '../../../core/path';
import { StreetKit } from '../../city';
import { Kit } from '../../kit';
import * as P from '../../props';
import type { Height } from '../../street';
import * as T from '../../temple-kit';
import { bench } from '../tower-props';
import { areas, points, ways } from './map';
import type { Parts } from './parts';
import { plot, type Court } from './temple-court';
import { FRONT, SIDE, STONE, WOOD, cover, plate, stele } from './temple-parts';
import { strip, type Yard } from './yards';

/** Hàng tượng Địa Tạng nuôi con 千躰子育地蔵菩薩: lưng quay ra đường, mặt nhìn vào An Quốc Điện. */
const ROW: [XZ, XZ] = [[-280.4, 108.2], [-212.4, 73.6]];
export const JIZO_YARDS: Yard[] = ([[[[-297.2, 101], [-276.7, 86.3]], 2.6], [[[-276, 101.8], [-265.4, 96.4], [-233.6, 81.6], [-226.6, 78.1]], 3.2], [[[-222.5, 76.1], [-190.8, 61]], 2.6], [[[-237.9, 73.1], [-233.6, 81.6]], 2.4], [[[-245.4, 50], [-241.4, 50.4], [-235.6, 62]], 2]] as [XZ[], number][]).map(([l, w]): Yard => ({ pts: strip(l, w), tone: '#c9c1b0', step: 1, up: 0.035, trim: '#a59e90' }));

/** Hoa quỳ ba lá trong vòng tròn, gia huy nhà Tokugawa. */
function crest(c: CanvasRenderingContext2D, x: number, y: number, R: number, fg: string, bg: string) {
  c.save(); c.translate(x, y); c.strokeStyle = fg; c.lineWidth = R * 0.12; c.beginPath(); c.arc(0, 0, R, 0, 7); c.stroke();
  for (let i = 0; i < 3; i++) { c.save(); c.rotate((i * Math.PI * 2) / 3); c.fillStyle = fg; c.beginPath(); c.moveTo(0, -R * 0.12); c.bezierCurveTo(-R * 0.75, -R * 0.2, -R * 0.62, -R * 0.95, 0, -R * 0.8); c.bezierCurveTo(R * 0.62, -R * 0.95, R * 0.75, -R * 0.2, 0, -R * 0.12); c.fill(); c.strokeStyle = bg; c.lineWidth = R * 0.05; c.beginPath(); for (const a of [-0.5, 0, 0.5]) { c.moveTo(0, -R * 0.16); c.lineTo(a * R * 0.6, -R * 0.7); } c.stroke(); c.restore(); }
  c.restore();
}

export interface Jizo extends Omit<Court, 'bell'> { rows: { group: THREE.Group; row: T.JizoRow }[] }

export function jizo(parts: Parts, ground: Height, lite: boolean): Jizo {
  const out: Omit<Court, 'bell'> = { kits: [], extra: [], floors: [], marks: {} }, site = plot(out), rows: Jizo['rows'] = [];
  const [[ax, az], [bx, bz]] = ROW, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, spot = (s: number, off = 0): XZ => [ax + ux * s - uz * off, az + uz * s + ux * off];
  // ——— Hàng tượng: chia đoạn theo dốc, mỗi đoạn ẩn hiện riêng ———
  const n = 7, gap = lite ? 0.52 : 0.42, seg = L / n;
  for (let i = 0; i < n; i++) {
    const kit = new Kit(), [x, z] = spot((i + 0.5) * seg), y = Math.min(ground(...spot(i * seg, -0.8)), ground(...spot((i + 1) * seg, -0.8))) - 0.06; let row!: T.JizoRow; kit.oriented = true;
    kit.at(x, y, z, SIDE + Math.PI, () => { row = T.jizoRow(kit, { cols: Math.floor((seg - 0.3) / gap), gap, rows: lite ? 2 : 3, wheels: 0.86, seed: 5 + i }); kit.box(STONE, seg, 0.5, 0.3, 0, -0.34, 0.82); kit.block(seg, 1.6, 0, 0, 1.6); });
    rows.push({ group: null!, row }); out.kits.push({ k: kit as StreetKit, x, z, reach: lite ? 34 : 58 });
  }
  const k = new StreetKit(); k.oriented = true; const put = (x: number, z: number, ry: number, fn: () => void) => k.at(x, ground(x, z), z, ry, fn);
  // Rào gỗ thấp sau lưng hàng tượng, vài tượng lớn xen giữa, đèn đá, ghế, biển tên
  for (let s = 0; s < L; s += 2.4) { const [x, z] = spot(s + 1.2, 1.15); put(x, z, SIDE, () => { for (const e of [-1.2, 0]) k.box('#8a6a4c', 0.09, 1.05, 0.09, e); for (const y of [0.45, 0.9]) k.box('#a98359', 2.42, 0.08, 0.05, 0, y, 0); }); }
  k.at(...(([x, z]) => [x, ground(x, z), z] as const)(spot(L / 2, 1.15)), SIDE, () => k.block(L, 0.3, 0, 0, 1.2));
  for (const [s, sc] of [[-1.6, 1.5], [L + 1.4, 1.35]] as const) { const [x, z] = spot(s); put(x, z, SIDE + Math.PI, () => { k.box(STONE, 1.5, 0.45, 1.4); k.at(0, 0.45, 0, 0, () => P.jizo(k, sc)); for (const e of [-0.55, 0.55]) { k.cyl('#7fa0b4', 0.06, 0.05, 0.22, e, 0.45, 0.55, 8); for (let i = 0; i < 4; i++) k.ball(['#f3a3ba', '#ffffff', '#f2c233'][i % 3], 0.06, e + Math.sin(i * 2) * 0.07, 0.75 + (i % 2) * 0.07, 0.55 + Math.cos(i * 2) * 0.07, 1, 1, 1, 0); } k.block(1.5, 1.4, 0, 0, 2); }); }
  { const [x, z] = spot(-4.6, -1.6); put(x, z, SIDE + Math.PI, () => plate(k, '千躰子育地蔵', 'Sentai Kosodate Jizō')); } for (const s of [16, 34, 52]) { const [x, z] = spot(s, -5.8); if (!ways.some((w) => along(w.pts, x, z).d < 1.5)) put(x, z, SIDE, () => T.stoneLantern(k, 'kasuga', { seed: s, s: 0.95 })); }
  { const [x, z] = spot(26, -5.6); put(x, z, SIDE, () => bench(k)); }

  // ——— Tây Hướng Thánh Quan Âm 西向聖観音: tượng đá trong lầu gỗ, nhìn về phía tháp ———
  site('nishimuki', FRONT + Math.PI, 260, 3.6, 4.6, (q, w, d) => {
    q.box(STONE, w - 1, 0.7, d - 1.2, 0, -0.25, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) q.box(WOOD, 0.24, 2.9, 0.24, a * (w / 2 - 0.95), 0.45, b * (d / 2 - 1.05)); for (const y of [2.75, 3.1]) { for (const e of [-1, 1]) { q.box(WOOD, w - 1.4, 0.18, 0.16, 0, y, e * (d / 2 - 1.05)); q.box(WOOD, 0.16, 0.18, d - 1.6, e * (w / 2 - 0.95), y, 0); } }
    cover(q, { kind: 'skirt', w: w + 0.1, d: d - 0.1, y: 3.35, h: 1.5, run: (d - 0.1) / 2 - 0.02, body: { w: w - 1.6, d: d - 1.8 }, reach: 0.4, pitch: 0.4 }); q.ball('#c9a24a', 0.17, 0, 4.95, 0, 1, 1.25, 1, 1);
    const g = '#a7a398', h = '#b6b2a6'; q.box('#8f8a7e', 1.7, 0.5, 1.5, 0, 0.45, -0.3); q.put(new THREE.LatheGeometry([[0.62, 0], [0.74, 0.1], [0.6, 0.22], [0, 0.24]].map(([x, y]) => new THREE.Vector2(x, y)), 14), g, 0, 0.95, -0.3); q.put(new THREE.LatheGeometry([[0.5, 0], [0.46, 0.2], [0.3, 0.42], [0.27, 0.72], [0.12, 0.86], [0, 0.88]].map(([x, y]) => new THREE.Vector2(x, y)), 14), g, 0, 1.17, -0.3); q.ball(h, 0.17, 0, 2.18, -0.28, 1, 1.15, 1, 2); q.ball(g, 0.1, 0, 2.4, -0.3, 1, 1.1, 1, 1); for (const e of [-1, 1]) q.rod(g, 0.07, [e * 0.27, 1.82, -0.26], [e * 0.08, 1.5, 0], 6); q.put(new THREE.TorusGeometry(0.36, 0.03, 6, 20), g, 0, 2.2, -0.44);
    q.box('#2f2620', 1.9, 0.4, 0.06, 0, 2.86, d / 2 - 0.95); q.label({ text: '西向聖観音', bg: '#2f2620', fg: '#e8c878', glow: 0.25, size: 0.68 }, 1.8, 0.34, 0, 3.06, d / 2 - 0.91); q.box('#5b3a2b', 1.1, 0.5, 0.5, 0, 0.45, d / 2 - 1.5); for (let i = 0; i < 5; i++) q.box('#a8744a', 0.08, 0.04, 0.42, -0.4 + i * 0.2, 0.95, d / 2 - 1.5); q.block(w - 1, d - 1.2, 0, 0, 3.4); q.pool(0, d / 2, 2.2, '#ffb566', 0.3); q.lamp(0, 2.6, d / 2 - 1.2, 2.6);
  });

  // ——— Lăng Tokugawa: cổng đồng 鋳抜門, tháp đá sau tường ———
  site('inuki', FRONT, 260, 5.95, 3.4, (q, w) => {
    const B = '#4d5c50', D = '#3b483f', G = '#b8963f', W = Math.max(w, 4.6); q.box('#8f8a7e', W + 0.6, 0.5, 2, 0, -0.3, 0); for (const e of [-1, 1]) { q.box(D, 0.34, 2.75, 0.5, e * 1.5, 0.2, 0); q.box(B, 0.72, 2.3, 0.16, e * 2.02, 0.25, 0); q.label({ key: `rong${e}`, glow: 0.12, res: 180, draw: (c, cw, ch) => { c.fillStyle = B; c.fillRect(0, 0, cw, ch); c.strokeStyle = '#9fb08c'; c.lineWidth = cw * 0.13; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i <= 30; i++) { const y = ch * (0.08 + (0.84 * i) / 30), x = cw * (0.5 + e * 0.25 * Math.sin(i * 0.52)); if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); c.fillStyle = '#c3cfa9'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(cw * (0.5 + e * 0.25 * Math.sin(i * 1.75)), ch * (0.1 + i * 0.1), cw * 0.05, 0, 7); c.fill(); } } }, 0.62, 2.1, e * 2.02, 1.42, 0.09);
      q.label({ key: 'aoi-mon', glow: 0.2, res: 170, draw: (c, cw, ch) => { c.fillStyle = '#54655a'; c.fillRect(0, 0, cw, ch); c.strokeStyle = '#6f8274'; c.lineWidth = cw * 0.03; c.strokeRect(cw * 0.05, ch * 0.02, cw * 0.9, ch * 0.96); for (let i = 0; i < 5; i++) for (const a of [0.28, 0.72]) crest(c, cw * a, ch * (0.12 + i * 0.19), cw * 0.17, '#c9a850', '#54655a'); } }, 1.24, 2.4, e * 0.66, 1.42, 0.06); q.box(D, 1.3, 2.45, 0.1, e * 0.66, 0.2, 0); q.ball(G, 0.06, e * 0.12, 1.4, 0.1, 1, 1, 1, 0); }
    q.box(D, W, 0.3, 0.6, 0, 2.7, 0); q.roof(W + 0.7, 1.9, 0.6, 2.95, { lift: 0.14, sag: 0.1, a: '#5d6f62', b: '#4d5c50' }); q.block(W + 0.4, 1, 0, 0, 3.4); q.pool(0, 1.6, 2.2, '#ffd9a4', 0.26);
  });
  put(-232.8, 69.4, FRONT, () => plate(k, '徳川将軍家墓所', 'Tokugawa Shoguns')); 
  const tombs: [number, number][] = [[0.16, 0.24], [0.38, 0.22], [0.6, 0.22], [0.82, 0.24], [0.16, 0.78], [0.38, 0.8], [0.6, 0.8], [0.82, 0.78]], yard: XZ[] = [[-224, 72], [-184, 53], [-191, 37], [-231, 56]], at = (u: number, v: number): XZ => [0, 1].map((i) => (yard[0][i] * (1 - u) + yard[1][i] * u) * (1 - v) + (yard[3][i] * (1 - u) + yard[2][i] * u) * v) as unknown as XZ;
  const { k: far } = parts.at(-205, 50, 200); tombs.forEach(([u, v], i) => { const [x, z] = at(u, v), c = i === 1 ? '#5f7466' : ['#a09b8f', '#948f84', '#aaa599'][i % 3]; far.at(x, ground(x, z), z, SIDE, () => { far.cyl('#8f8a7e', 2, 2.15, 0.5, 0, 0, 0, 8); far.cyl('#a19c90', 1.55, 1.65, 0.4, 0, 0.5, 0, 8); far.cyl(c, 0.86, 0.94, 1.5, 0, 0.9, 0, 14); far.ball(c, 0.86, 0, 2.4, 0, 1, 0.5, 1, 2); far.roof(2.9, 2.9, 0.72, 2.8, { lift: 0.2, sag: 0.14, a: c, b: '#85806f' }); far.cyl(c, 0.1, 0.16, 1.1, 0, 3.4, 0, 8); far.ball(c, 0.15, 0, 4.55, 0, 1, 1.4, 1, 1); for (const e of [-1, 1]) far.box('#8f8a7e', 0.4, 1.3, 0.4, e * 2.3, 0, 2.2); }); });

  // ——— Nghĩa trang chùa: những hàng bia thấp, nhìn từ lối đi ———
  const r = rng(61), plotArea = areas.find((a) => a.kind === 'cemetery' && inside(a.pts, -212, 18)), path = ways.filter((w) => w.pts.some(([x, z]) => x > -246 && x < -180 && z < 45 && z > -12)), cu = Math.cos(SIDE), su = Math.sin(SIDE);
  if (plotArea) for (let i = -30; i < 30; i++) for (let j = -14; j < 14; j++) {
    if (j % 2 && i % 9 === 0) continue; const s = i * 1.75 + (r() - 0.5) * 0.12, t = j * 2.6 + (j % 2 ? 0.45 : 0), x = -212 + s * cu + t * su, z = 18 - s * su + t * cu; if (!inside(plotArea.pts, x, z) || path.some((w) => along(w.pts, x, z).d < 1.9) || r() < 0.12) continue;
    const { k: q } = parts.at(x, z, lite ? 70 : 130, false), h = 0.7 + r() * 0.6, c = ['#8d8a83', '#a5a196', '#77756f', '#9a958a'][Math.floor(r() * 4)]; q.at(x, ground(x, z), z, SIDE + (j % 2 ? Math.PI : 0), () => { q.box('#9b968b', 1.15, 0.28, 1.15, 0, -0.06); q.box(c, 0.72, 0.26, 0.72, 0, 0.22); q.box(c, 0.42, h, 0.42, 0, 0.48); if (r() < 0.45) for (const e of [-0.2, 0, 0.2]) q.box('#c9ab7c', 0.09, 1.5 + r() * 0.4, 0.025, e, 0.1, -0.52); if (r() < 0.3) for (const e of [-0.3, 0.3]) q.ball(r() < 0.5 ? '#f2c233' : '#ffffff', 0.1, e, 0.5, 0.36, 1, 1, 1, 0); });
    q.at(x, ground(x, z), z, SIDE, () => q.block(1.2, 1.2, 0, 0, 1.6));
  }
  points.forEach((p, i) => { if (p.x < -300 || p.x > -200 || p.z < 0 || p.z > 122) return; if (p.kind === 'toro') put(p.x, p.z, FRONT + Math.PI, () => T.stoneLantern(k, 'kasuga', { seed: i, s: 0.92 })); else if (p.kind === 'memorial') put(p.x, p.z, FRONT, () => stele(k, i)); });
  out.kits.push({ k, x: -246, z: 86, reach: lite ? 90 : 150 });
  return { ...out, rows };
}
