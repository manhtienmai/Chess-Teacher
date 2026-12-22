import * as THREE from 'three';
import type { XZ } from '../../../core/path';
import { StreetKit, busStop, manhole } from '../../city';
import * as P from '../../props';
import type { Height } from '../../street';
import { placeFloor } from '../../temple-kit';
import { bench } from '../tower-props';
import { guardGate } from './gates';
import { A4, wellAt } from './layout';
import type { Parts } from './parts';
import { crossingLights, facing, guideSign, lamps, signals } from './roadside';
import { apron, stairwell } from './stairwell';
import { ONARIMON, SHIBAKOEN, exitShed, footbridge, liftBox, pylon, shutter } from './station';
import { built, network } from './streets';
import { plot, type Court } from './temple-court';
import { FRONT, SIDE, STONE, plate } from './temple-parts';
import { strip, type Yard } from './yards';

export const HIBIYA_YARDS: Yard[] = [...apron(A4, 3.6, '#c9c1b0'), { pts: [[-581.6, -155.6], [-577.4, -164.2], [-571.6, -167.4], [-569.2, -162.6]], tone: '#c9c1b0', up: 0.035, step: 1 },
  ...([[[[-617.4, -180], [-601.5, -147.5], [-575.1, -93.7]], 4.8], [[[-491.4, 4.4], [-475.5, -4.4]], 5], [[[-463.4, -10.6], [-454.4, -15.3]], 5]] as [XZ[], number][]).map(([l, w]): Yard => ({ pts: strip(l, w), tone: '#cbc3b2', up: 0.1, step: 1, trim: '#b1aa9c' }))];

const road = (a: XZ, b: XZ) => built.find(({ pts: p }) => Math.hypot(p[0][0] - a[0], p[0][1] - a[1]) < 1 && Math.hypot(p[p.length - 1][0] - b[0], p[p.length - 1][1] - b[1]) < 1)!.pts;
const chain = (...at: XZ[]): XZ[] => at.slice(1).flatMap((b, i) => road(at[i], b).slice(i ? 1 : 0));
/** Hai chiều xe của Hibiya-dōri. Xe Nhật đi bên trái, nên lề đường luôn nằm bên trái chiều chạy. */
export const NORTHBOUND = chain([-651.1, -279.4], [-441.3, 118], [-414, 176.9], [-352.1, 304], [-334.3, 358.6]), SOUTHBOUND = chain([-343.6, 368.5], [-422.1, 180.5], [-449.7, 122.2], [-564.5, -95.1], [-615.8, -191.9], [-656.9, -270.9]);
/** Hướng dọc đại lộ về phía bắc. */
const U: XZ = [0.462, 0.887], toRoad = facing(-U[1], U[0]), fromRoad = facing(U[1], -U[0]);

/** Hibiya-dōri từ ga Shibakōen tới ga Onarimon: hai cửa ga, dải công viên hai bên, hai cổng cổ của lăng Tokugawa, tượng và bia. */
export function hibiya(parts: Parts, ground: Height, trees: readonly { x: number; z: number }[], lite: boolean): Omit<Court, 'bell'> {
  const out: Omit<Court, 'bell'> = { kits: [], extra: [], floors: [], marks: {} }, site = plot(out), k = new StreetKit(); k.oriented = true; const put = (x: number, z: number, ry: number, fn: () => void, up = 0) => k.at(x, ground(x, z) + up, z, ry, fn);
  const busy = (x: number, z: number) => { const l = network.lift(x, z); return (l !== null && l < 0.12) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.8) || Math.hypot(x + 582, z + 158) < 6; };

  // ——— Đèn đường hai bên, so le nhau ———
  lamps(parts, NORTHBOUND, -5.75, 34, ground, { from: 40, skip: busy }); lamps(parts, SOUTHBOUND, -5.75, 34, ground, { from: 30, skip: busy });

  // ——— Ga Shibakōen: hố thang A4 trong công viên, nhà A3, hai hộp thang máy ———
  stairwell(k, parts, A4, { door: () => shutter(k, SHIBAKOEN, 'A4') }); { const [x, z] = wellAt(A4, -0.4, 2.7); put(x, z, facing(-A4.vx, -A4.vz), () => pylon(k, SHIBAKOEN, 'A4')); }
  put(-606.2, -145.5, facing(0.49, 0.87), () => exitShed(k, SHIBAKOEN, 'A3', 2.7, 9.8)); put(-583.8, -100.7, fromRoad, () => liftBox(k, SHIBAKOEN, 'A3', 2.3, 3)); put(-560.7, -125.4, facing(-0.71, -0.71), () => liftBox(k, SHIBAKOEN, 'A2', 2.2, 6.6));
  // ——— Ga Onarimon: nhà che cửa A1, cầu vượt đi bộ 35 bậc ———
  put(-324.2, 325.8, toRoad, () => exitShed(k, ONARIMON, 'A1', 3, 7)); const D = 6.1, bridge = new StreetKit(); footbridge(bridge, [[-316.8, D, 360.6], [-323.6, D, 344.6], [-357, D, 341.4]], 2.6); footbridge(bridge, [[-323.6, D, 344.6], [-314.8, 0.5, 339.8]], 2); footbridge(bridge, [[-357, D, 341.4], [-358.9, 3.4, 334.8], [-360.7, 3.2, 335.2], [-359.2, 0.4, 341.6]], 1.9);
  for (const [x, z] of [[-323.2, 346.2], [-357.6, 340.2], [-340, 343], [-317.4, 359.8]] as const) { bridge.cyl('#8fa39a', 0.3, 0.34, D - 0.4, x, 0.2, z, 12); bridge.at(x, 0.4, z, 0, () => bridge.block(0.8, 0.8, 0, 0, 5)); } bridge.at(-359.3, 0.4, 337.4, 0.3, () => bridge.block(3.4, 8, 0, 0, 5)); out.kits.push({ k: bridge, x: -338, z: 346, reach: lite ? 170 : 330 });

  // ——— Đèn tín hiệu ba ngã tư ———
  const [ux, uz] = U; signals(k, [
    [-596.4, -181.6, ux, uz, 0, 3.4, '芝公園グランド前'], [-641, -224.6, -ux, -uz, 0, 3.4, '芝公園グランド前'], [-627.6, -180.6, -0.9, 0.43, 1, 3],
    [-426.4, 137.4, ux, uz, 0, 3.4, '増上寺前'], [-467.2, 97.6, -ux, -uz, 0, 3.4, '増上寺前'], [-438.4, 98.2, 0.89, -0.46, 1, 2.8],
    [-355, 284.6, ux, uz, 0, 3.2], [-390.6, 257, -ux, -uz, 0, 3.2], [-338.3, 340.4, ux, uz, 0, 3, '御成門'], [-357.6, 331, -ux, -uz, 0, 3, '御成門'],
  ], ground);
  for (const [a, b, g] of [[[-461.7, 115.1], [-440, 103.6], 0], [[-449.7, 135.3], [-428.6, 125.9], 0], [[-457.8, 122.9], [-455.1, 128.5], 1], [[-609.8, -224.3], [-594.9, -195.9], 1], [[-620.5, -184.2], [-623.8, -190.8], 1]] as [XZ, XZ, 0 | 1][]) crossingLights(k, a, b, g, ground, 2.6);
  // ——— Biển chỉ hướng, trạm xe buýt, ghế, nắp cống ———
  put(-594.4, -138.2, facing(ux, uz), () => guideSign(k, 'hibiya-nam', ['三田', '海岸', '赤羽橋'], 3.4)); put(-478.5, 30.8, facing(-ux, -uz), () => guideSign(k, 'hibiya-bac', ['日比谷', '東京タワー', '大門駅'], 3.4));
  put(-556.9, -63.5, fromRoad, () => busStop(k, '芝公園駅')); put(-539.7, -78.3, toRoad, () => busStop(k, '芝公園駅')); for (const [x, z, a] of [[-558.6, -67.2, fromRoad], [-537.9, -74.6, toRoad], [-566, -171.4, toRoad], [-523.6, 34, facing(0.9, 0.3)], [-498.4, 87.2, facing(0.9, -0.4)], [-489.6, 104, fromRoad], [-441.6, 203, fromRoad], [-425.8, 243, fromRoad], [-407.6, 282, fromRoad]] as const) if (!busy(x, z)) put(x, z, a, () => bench(k));
  for (const [x, z] of [[-585, -160], [-520, -30], [-474, 60], [-432, 156], [-388, 232]] as const) put(x, z, 0, () => manhole(k, 0.02));

  // ——— Cổng ngoài lăng Đài Đức Viện (Tokugawa Hidetada, 1632) và Nhị Thiên Môn lăng Hữu Chương Viện (Tokugawa Ietsugu, 1717) ———
  const far = lite ? 360 : 420, step = (s: { x: number; z: number; a: number }, y: number, w: number, d: number) => out.floors.push({ x: s.x, z: s.z, r: 12, at: placeFloor((x, z) => (Math.abs(x) < w && Math.abs(z) < d ? 0.45 : Math.abs(x) < w * 0.36 && Math.abs(z) < d + 0.8 ? 0.45 * (1 - (Math.abs(z) - d) / 0.8) : 0), s.x, y, s.z, s.a) });
  step(site('taitoku', FRONT, far, 0.5, 11, (q, w, d) => guardGate(q, { w: w - 0.2, d: d - 0.2, y: 5.7, h: 4.9, kind: 'irimoya', lacquer: '#b23a26', tile: '#6f8d7f', tileDark: '#50695f', kara: true, guard: 'nio' })), 0.5, 6.4, 4.9);
  step(site('niten', FRONT, far, 0.7, 9, (q, w, d) => guardGate(q, { w: w - 0.2, d: d - 0.2, y: 5.2, h: 3.4, kind: 'kirizuma', lacquer: '#c03d28', tile: '#7f9d8c', tileDark: '#5c786b', guard: 'ten' })), 0.7, 5.1, 3.4);
  { const g = out.marks.taitoku!, n = out.marks.niten!; put(g.x - 7.4, g.z + 11.4, FRONT, () => plate(k, '旧台徳院霊廟惣門', 'Taitokuin Gate, 1632')); put(n.x - 5.4, n.z + 9.8, FRONT, () => plate(k, '有章院霊廟二天門', 'Nitenmon Gate, 1717')); }

  // ——— Tượng đô đốc Perry và bia đoàn sứ thần đi Mỹ năm 1860 ———
  const bronze = '#5d6a55', lit = '#77866a'; put(-504.4, 89.7, facing(0.889, -0.457), () => {
    k.box('#a9a59b', 2.6, 0.22, 2.6); k.box('#bdb9ae', 1.7, 0.3, 1.7, 0, 0.2, 0); k.box('#9b9890', 1, 2.05, 0.92, 0, 0.5, 0); k.box('#b7b3a8', 1.16, 0.16, 1.08, 0, 2.5, 0); k.label({ text: 'ペルリ提督の像', sub: 'Commodore Perry', bg: '#4b4f45', fg: '#e8dcb4', glow: 0.2, size: 0.46 }, 0.86, 0.42, 0, 1.85, 0.47);
    k.at(0, 2.66, 0, 0, () => {
      k.cyl(bronze, 0.2, 0.26, 0.14, 0, 0, 0, 12); k.put(new THREE.LatheGeometry([[0.24, 0], [0.31, 0.1], [0.36, 0.34], [0.34, 0.46], [0.22, 0.56], [0.1, 0.6]].map(([x, y]) => new THREE.Vector2(x, y)), 18), bronze, 0, 0.12, 0, 0, 0, 0, 1.12, 1, 0.68);
      for (const e of [-1, 1]) { k.ball(bronze, 0.15, e * 0.33, 0.52, 0, 1, 0.8, 1, 2); k.cyl(lit, 0.1, 0.13, 0.05, e * 0.35, 0.62, 0, 12); for (let i = 0; i < 4; i++) k.ball(lit, 0.022, e * 0.09, 0.24 + i * 0.1, 0.26 - (i === 3 ? 0.03 : 0), 1, 1, 1, 0); k.boxr(lit, 0.05, 0.34, 0.03, e * 0.13, 0.42, 0.24, -0.12, 0, e * -0.3); k.ball(bronze, 0.045, e * 0.175, 0.97, 0, 0.5, 1.1, 0.8, 1); k.ball(bronze, 0.075, e * 0.145, 1.07, -0.01, 0.75, 1.35, 1.2, 1); k.ball('#454f40', 0.022, e * 0.068, 1.0, 0.168, 1.3, 0.7, 0.6, 0); }
      k.cyl(bronze, 0.125, 0.15, 0.2, 0, 0.66, 0, 12); k.ball(lit, 0.18, 0, 0.98, 0.01, 0.92, 1.22, 1.02, 2); k.ball(lit, 0.11, 0, 0.84, 0.055, 1, 0.75, 1, 1); k.ball(bronze, 0.185, 0, 1.09, -0.04, 1, 0.82, 1, 2); k.boxr(lit, 0.045, 0.1, 0.06, 0, 0.92, 0.18, 0.2); k.box('#4d5846', 0.085, 0.014, 0.02, 0, 0.865, 0.165); k.box(bronze, 0.16, 0.02, 0.03, 0, 1.03, 0.17);
    });
    k.block(1.7, 1.7, 0, 0, 3); k.pool(0, 1.4, 2, '#ffe2b0', 0.3);
  });
  put(-483.9, 81.5, facing(-0.889, 0.457), () => { k.box('#a9a59b', 3.4, 0.24, 1.7); k.box('#8f8c84', 2.5, 1.7, 0.42, 0, 0.22, 0); k.box('#a3a097', 2.7, 0.18, 0.62, 0, 0.22, 0); k.label({ text: '遣米使節記念碑', sub: '1860 – 1960', bg: '#5a5347', fg: '#ecdcae', glow: 0.2, size: 0.5 }, 1.9, 0.86, 0, 1.24, 0.22); k.block(2.7, 0.8, 0, 0, 2); });
  // Tượng đồng nhỏ trong công viên: sóc ôm hạt, và một dáng xoắn trừu tượng
  put(-545.9, -49.6, facing(0.6, 0.8), () => { k.cyl('#a9a59b', 0.34, 0.4, 0.8, 0, 0, 0, 12); k.at(0, 0.8, 0, 0, () => { k.ball(bronze, 0.17, 0, 0.18, 0, 0.9, 1.15, 0.95, 2); k.ball(bronze, 0.11, 0, 0.42, 0.06, 0.95, 1, 1.15, 2); for (const e of [-1, 1]) { k.ball(bronze, 0.035, e * 0.06, 0.54, 0.02, 0.7, 1.6, 0.6, 0); k.ball(lit, 0.06, e * 0.09, 0.06, 0.1, 0.8, 0.7, 1.4, 1); k.rod(bronze, 0.03, [e * 0.11, 0.3, 0.06], [e * 0.03, 0.27, 0.2], 6); } k.ball('#8a7a4c', 0.05, 0, 0.27, 0.22, 1, 1.2, 1, 1); let q: [number, number, number] = [0, 0.05, -0.15]; for (const [y, z, r] of [[0.16, -0.27, 0.07], [0.34, -0.31, 0.095], [0.52, -0.25, 0.1], [0.62, -0.13, 0.07]] as const) { const n: [number, number, number] = [0, y, z]; k.rod(lit, r, q, n, 8, r); k.ball(lit, r, 0, y, z, 1, 1, 1, 1); q = n; } }); k.block(0.8, 0.8, 0, 0, 1.4); });
  put(-479.4, 110.8, SIDE, () => { k.cyl('#a9a59b', 0.7, 0.78, 0.6, 0, 0, 0, 16); k.put(new THREE.TorusKnotGeometry(0.48, 0.11, 72, 8, 2, 3), bronze, 0, 1.42, 0, 0, 0.5, 0, 1, 1.1, 1); k.block(1.4, 1.4, 0, 0, 2); });
  // Miếu Địa Tạng nhỏ ở góc phố お地蔵様
  put(-583.4, -74, fromRoad, () => { k.box(STONE, 1.5, 0.3, 1.3); for (const e of [-1, 1]) k.box('#6d4636', 0.1, 1.6, 1, e * 0.6, 0.3, 0); k.box('#6d4636', 1.3, 1.6, 0.08, 0, 0.3, -0.48); k.roof(1.9, 1.6, 0.42, 1.9, { lift: 0.08, sag: 0.05, a: '#565c62', b: '#3c4247' }); k.at(0, 0.3, 0, 0, () => P.jizo(k, 0.95)); for (const e of [-0.4, 0.4]) { k.cyl('#7fa0b4', 0.05, 0.04, 0.18, e, 0.3, 0.36, 8); k.ball(e < 0 ? '#f3a3ba' : '#f2c233', 0.08, e, 0.56, 0.36, 1, 1, 1, 0); } k.lamp(0, 1.7, 0.3, 1.8); k.block(1.5, 1.3, 0, 0, 2.2); });
  // Giàn hoa tử đằng có ghế ở công viên phía bắc
  put(-449, 187.3, facing(ux, uz), () => { const W = '#8a7560'; for (const a of [-1, 1]) for (let i = 0; i < 4; i++) { k.box(W, 0.18, 2.5, 0.18, a * 2, 0, -4.8 + i * 3.2); k.block(0.3, 0.3, a * 2, -4.8 + i * 3.2, 2.6); } for (const a of [-1, 1]) k.box(W, 0.14, 0.2, 11.4, a * 2, 2.5, 0); for (let i = 0; i < 15; i++) k.box(W, 5.4, 0.1, 0.09, 0, 2.7, -5.4 + i * 0.77); for (let i = 0; i < 26; i++) k.ball(['#7f9f55', '#93ad62', '#6f8f4b'][i % 3], 0.62, Math.sin(i * 2.4) * 2.1, 2.88, -5.2 + i * 0.41, 1.2, 0.3, 1, 0); for (const z of [-3.2, 0, 3.2]) k.at(0, 0, z, Math.PI / 2, () => bench(k)); });
  out.kits.push({ k, x: -480, z: 60, reach: 390 });
  return out;
}
