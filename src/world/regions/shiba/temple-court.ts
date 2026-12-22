import * as THREE from 'three';
import { akachochin, streetLamp, StreetKit } from '../../city';
import { Kit } from '../../kit';
import * as P from '../../props';
import { inside } from '../../../core/path';
import type { Height } from '../../street';
import * as T from '../../temple-kit';
import { bench } from '../tower-props';
import { frontOf, frontage } from './fronts';
import { facing } from './roadside';
import { APPROACH, height, precinct } from './layout';
import { box, mark, points, type Mark } from './map';
import { DARKWOOD, FRONT, PLASTER, SIDE, STONE, WOOD, concreteHall, cover, pillar, plate, stele, timberHall } from './temple-parts';
import { strip, type Yard } from './yards';

const PAVE = '#cbc4b3', EDGE = '#a39c8e';
/** Lối đá từ tam quan tới chân bậc, và các lối ngang trong sân. */
export const COURT_YARDS: Yard[] = [
  { pts: strip([[-458.4, 69.5], [-450.6, 65.5]], 4), tone: '#5b5c60', kind: 0, up: 0.07, step: 0.5 },
  { pts: strip(APPROACH, 9.4), tone: PAVE, step: 1, trim: EDGE },
  ...([[[-391.6, 91], [-368.2, 135.3]], [[-414.1, 103.7], [-398.1, 136.7]], [[-429.4, 61.3], [-383.2, 37.2]], [[-370.4, 146.2], [-396, 158.9]]] as const).map((l, i): Yard => ({ pts: strip(l.map(([x, z]) => [x, z]), i === 3 ? 2.6 : 3.6), tone: '#c4bcab', up: 0.035, step: 1, trim: EDGE })),
];

export interface Court { kits: { k: Kit; x: number; z: number; reach: number }[]; extra: THREE.Object3D[]; bell: T.BellTower; floors: { x: number; z: number; r: number; at: T.Floor }[]; marks: Partial<Record<Mark, { x: number; z: number; rot: number; top: number }>> }

/** Dựng một công trình đúng tâm, cỡ và góc của móng trên bản đồ. `ry`: hướng mặt trước mong muốn, được chỉnh theo góc đo; `y`: cao độ nền; `tall`: từ nền tới nóc. */
export const plot = (out: Pick<Court, 'kits' | 'marks'>) => (id: Mark, ry: number, reach: number, y: number, tall: number, fn: (k: StreetKit, w: number, d: number) => void) => {
  const b = box(mark(id).pts), k = new StreetKit(); k.oriented = true; const off = ((b.rot - ry + Math.PI / 4) % (Math.PI / 2) + Math.PI / 2) % (Math.PI / 2) - Math.PI / 4, a = ry + off, turned = Math.abs(Math.sin(a - b.rot)) > 0.7;
  k.at(b.x, y, b.z, a, () => fn(k, turned ? b.d : b.w, turned ? b.w : b.d)); out.kits.push({ k, x: b.x, z: b.z, reach }); out.marks[id] = { x: b.x, z: b.z, rot: (a * 180) / Math.PI, top: y + tall }; return { k, x: b.x, z: b.z, a };
};
/** Sân dưới của chùa: tam quan, cổng đen, tháp chuông, Kinh tàng, Từ Vân Các, nhà nước tẩy tịnh, miếu Kumano, bia và đèn. */
export function templeCourt(ground: Height, lite: boolean): Court {
  const out: Court = { kits: [], extra: [], bell: null!, floors: [], marks: {} };
  const site = plot(out);

  // ——— Tam quan 三解脱門 ———
  { let gate!: T.Gatehouse; const y = 0.1, s = site('sanmon', FRONT, 420, y, 21.4, (k) => {
    gate = T.sangedatsumon(k, { plaque: '三縁山', lite: true }); k.box('#3a1c16', 20.3, 1.7, 8.9, 0, 7.35, 0); for (const e of [-1, 1]) k.block(1.6, 11, e * 11.6, 0, 2.4);
  }); out.floors.push({ x: s.x, z: s.z, r: 16, at: T.placeFloor(gate.floor, s.x, y, s.z, s.a) }); }

  // ——— Tháp chuông ———
  { const b = mark('bell').pts, y = Math.min(...b.map(([x, z]) => height(x, z))) + 0.12; site('bell', FRONT, 400, y, 9.9, (k) => { out.bell = T.bellTower(k, { s: 1.5 }); }); }

  // ——— Kinh tàng 経蔵: kho tường trát trắng, hai lớp mái ngói, mái trên hình chóp ———
  site('kyozo', SIDE, 400, 2.45, 12.6, (k, w, d) => {
    k.box(STONE, w - 3, 1.5, d - 3, 0, -0.7, 0); k.box('#c2bbad', w - 2.6, 0.14, d - 2.6, 0, 0.72, 0);
    timberHall(k, { w: w - 5.4, d: d - 5.4, h: 3.9, y: 0.86, bay: 3.3, open: 1, seed: 4 }); cover(k, { kind: 'skirt', w: w - 0.6, d: d - 0.6, y: 4.75, h: 1.7, run: 4.1, body: { w: w - 5.4, d: d - 5.4 }, reach: 0.7, trim: DARKWOOD });
    k.box(PLASTER, w - 8, 2.1, d - 8, 0, 6.1, 0); for (const ry of [0, 1, 2, 3]) k.at(0, 6.1, 0, (ry * Math.PI) / 2, () => { const l = (ry % 2 ? d : w) - 8, z = (ry % 2 ? w : d) / 2 - 4; k.box(WOOD, l, 0.2, 0.12, 0, 1.75, z); for (const e of [-1, 0, 1]) { k.box(WOOD, 0.24, 2.1, 0.16, (e * l) / 2, 0, z); } for (const e of [-0.25, 0.25]) k.box(DARKWOOD, 1.5, 0.95, 0.08, e * l, 0.55, z); });
    cover(k, { kind: 'skirt', w: w - 3.6, d: d - 3.6, y: 8, h: 3.7, run: (d - 3.6) / 2, body: { w: w - 8, d: d - 8 }, reach: 0.7, trim: DARKWOOD }); k.box('#8f7a3e', 0.7, 0.4, 0.7, 0, 11.6, 0); k.ball('#c9a24a', 0.36, 0, 12.25, 0, 1, 1.25, 1, 2);
    for (let i = 0; i < 5; i++) k.box('#b3ac9e', 3.6, 0.18, 0.4, 0, 0.72 - (i + 1) * 0.17, d / 2 - 1.2 + i * 0.34); k.box('#2f2620', 1.5, 0.6, 0.08, 0, 4.1, d / 2 - 2.55); k.label({ text: '経蔵', bg: '#2f2620', fg: '#e8c878', glow: 0.25, size: 0.7 }, 1.4, 0.52, 0, 4.4, d / 2 - 2.5);
    k.block(w - 2.6, d - 2.6, 0, 0, 9); k.pool(0, d / 2 + 0.6, 3, '#ffb566', 0.3);
  });

  // ——— Cổng đen 黒門: bốn chân, sơn đen, mái ngói hai dốc ———
  site('kuromon', FRONT, 260, 0.75, 7.9, (k, w, d) => {
    const B = '#2b2725', L = '#3a3431'; for (const e of [-1, 1]) { k.cyl(B, 0.33, 0.35, 4.9, e * 2.35, 0, 0, 12); k.cyl('#8f897c', 0.52, 0.6, 0.2, e * 2.35, 0, 0, 10); for (const f of [-1, 1]) { k.cyl(B, 0.22, 0.24, 4.1, e * 2.35, 0, f * 2.2, 10); k.cyl('#8f897c', 0.36, 0.42, 0.18, e * 2.35, 0, f * 2.2, 10); } for (const y of [1.2, 3.55]) k.box(L, 0.18, 0.28, 5, e * 2.35, y, 0); k.boxr(L, 0.1, 3.3, 2.1, e * 2.1, 1.85, -1.15); k.block(0.8, 5, e * 2.4, 0, 5); for (let i = 0; i < 4; i++) k.ball('#b98f3c', 0.06, e * 2.04, 0.7 + i * 0.8, -1.8, 1, 1, 1, 0); }
    k.box(B, 6.6, 0.5, 0.42, 0, 4.15, 0); k.box(L, 5.8, 0.26, 0.24, 0, 3.5, 0); for (const f of [-1, 1]) { k.box(B, 6.4, 0.32, 0.26, 0, 3.95, f * 2.2); for (const x of [-1.5, 0, 1.5]) k.box(L, 0.5, 0.36, 0.3, x, 4.27, f * 2.2); }
    for (const x of [-2.9, -1, 1, 2.9]) k.box(L, 0.2, 1.7, 0.24, x, 4.6, 0); T.irimoya(k, { kind: 'kirizuma', w: w - 0.2, d: d - 0.6, y: 4.75, h: 2.5, body: { w: 5.4, d: 4.6 }, reach: 0.6, trim: '#3a3431', tile: '#4f555b', tileDark: '#383d42', rafter: 0.5, pitch: 0.5 });
    k.pool(0, 3.4, 3, '#ffd9a4', 0.3); k.lit('#ffe2ae', 0.3, 0.44, 0.3, 0, 3.0, 0); k.box('#2a2320', 0.36, 0.06, 0.36, 0, 3.44, 0); k.lamp(0, 3.1, 0, 3);
  });

  // ——— Từ Vân Các 慈雲閣: nhà bê tông hai tầng mái ngói ———
  site('jiun', SIDE, 400, 0.72, 15.8, (k, w, d) => concreteHall(k, { w: w - 4, d: d - 5, floors: 2, roof: 5.1, name: '慈雲閣' }));

  // ——— Sân: nhà tẩy tịnh, miếu, bia, đèn, biển ———
  const k = new StreetKit(); k.oriented = true; const put = (x: number, z: number, ry: number, fn: () => void, up = 0) => k.at(x, ground(x, z) + up, z, ry, fn);
  put(-391.5, 78, SIDE, () => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) { k.box(WOOD, 0.26, 3, 0.26, a * 1.75, 0, b * 1.6); k.box('#8f897c', 0.5, 0.2, 0.5, a * 1.75, -0.02, b * 1.6); } for (const y of [2.6, 2.9]) for (const e of [-1, 1]) { k.box(WOOD, 4.1, 0.18, 0.16, 0, y, e * 1.6); k.box(WOOD, 0.16, 0.18, 3.8, e * 1.75, y, 0); }
    cover(k, { w: 5.3, d: 5, y: 3.05, h: 1.55, ridge: 2.7, body: { w: 3.7, d: 3.4 }, reach: 0.35, pitch: 0.4, trim: WOOD });
    k.box('#8f8a7e', 3, 0.16, 1.7); k.box('#9b958a', 2.7, 0.78, 1.3, 0, 0.1, 0); k.box('#7cc0cf', 2.36, 0.03, 0.96, 0, 0.87, 0); k.rod('#8fae57', 0.055, [-1.2, 1.35, -0.2], [-0.35, 1.18, -0.05]); k.rod('#bfe5ee', 0.028, [-0.35, 1.16, -0.05], [-0.31, 0.9, -0.03]);
    for (const x of [0.1, 0.42, 0.74, 1.06]) { k.rod('#c79b62', 0.02, [x, 0.98, 0.62], [x, 0.98, -0.28]); k.cyl('#c79b62', 0.075, 0.07, 0.1, x, 0.94, -0.28, 8); } k.label({ text: '水盤舎', bg: '#efe2c4', fg: '#36241b', glow: 0.2, size: 0.7 }, 1, 0.34, 0, 2.74, 1.7); k.block(2.8, 1.4, 0, 0, 1); for (const a of [-1, 1]) for (const b of [-1, 1]) k.block(0.3, 0.3, a * 1.75, b * 1.6, 3); k.pool(0, 1.6, 2.4, '#ffd9a4', 0.24);
  });
  // Miếu Kumano: cổng torii đầu lối, điện nhỏ cuối lối
  const K = facing(0.893, -0.45); put(-370.4, 146.2, K, () => { P.torii(k, 3, 3.3, 0.14); for (const e of [-1, 1]) k.block(0.5, 0.5, e * 1.5, 0, 3); k.box('#2f2620', 0.62, 0.8, 0.06, 0, 2.45, 0.1); k.label({ key: 'kumano', text: '熊野', bg: '#2f2620', fg: '#e8c878', glow: 0.3, size: 0.6 }, 0.56, 0.4, 0, 2.86, 0.14); });
  out.marks.kumano = { x: -398.9, z: 159.9, rot: (K * 180) / Math.PI, top: height(-398.9, 159.9) + 2.9 };
  put(-398.9, 159.9, K, () => {
    k.box(STONE, 2.8, 0.7, 3, 0, -0.2, 0); k.box('#a3392c', 1.7, 1.25, 1.4, 0, 0.75, -0.2); for (const a of [-0.8, 0.8]) for (const b of [-0.85, 0.95]) k.box('#b5452f', 0.12, 1.35, 0.12, a, 0.5, b); k.box('#efe9db', 1.5, 1, 0.04, 0, 0.85, 0.52); for (const e of [-0.36, 0.36]) k.box('#7c2f24', 0.66, 0.96, 0.05, e, 0.87, 0.54); k.roof(3, 3.2, 0.9, 1.95, { lift: 0.18, sag: 0.12, a: '#5c6b62', b: '#4e5c54' });
    k.box('#5b3a2b', 0.8, 0.4, 0.42, 0, 0.5, 1.16); k.rod('#e6d7ae', 0.05, [-0.8, 1.82, 1.02], [0.8, 1.82, 1.02], 6); for (const x of [-0.45, 0, 0.45]) k.box('#ffffff', 0.13, 0.32, 0.02, x, 1.48, 1.04); akachochin(k, -1.15, 1.2, 1.1, 0.7, '#e9e2d0', '熊'); akachochin(k, 1.15, 1.2, 1.1, 0.7, '#e9e2d0', '野'); k.block(2.8, 3, 0, 0, 2.4); k.pool(0, 2, 2, '#ffb566', 0.35);
  });
  // Bia, đèn đá, đèn sân theo đúng điểm trên bản đồ
  const named: Record<string, () => void> = { '-441,75': () => pillar(k, '南無阿弥陀仏', 2.6), '-421,130': () => pillar(k, '大本山増上寺', 3.4, 0.76), '-403,119': () => plate(k, 'グラント松', 'Grant Pine, 1879'), '-407,84': () => { k.box('#8f8a7e', 1.6, 0.4, 0.8); k.box('#7f8480', 1.2, 1.7, 0.3, 0, 0.4, 0); k.label({ text: '仏足石', bg: '#7f8480', fg: '#2f2c28', glow: 0.1, size: 0.6 }, 1, 0.42, 0, 1.6, 0.16); k.block(1.6, 0.8, 0, 0, 1.6); } };
  points.forEach((p, i) => {
    if (p.x > -332 || p.x < -470 || p.z < -20 || p.z > 175 || !(precinct.some((a) => inside(a.pts, p.x, p.z)) || p.z > 125)) return;
    if (p.kind === 'memorial') put(p.x, p.z, p.x < -418 ? FRONT : Math.abs(p.x + 377) < 1 ? SIDE + Math.PI : p.z > 125 ? K : SIDE, named[`${Math.round(p.x)},${Math.round(p.z)}`] ?? (() => stele(k, i)));
    else if (p.kind === 'toro') put(p.x, p.z, FRONT, () => T.stoneLantern(k, 'kasuga', { seed: i }));
    else if (p.kind === 'lamp') put(p.x, p.z, SIDE, () => streetLamp(k, 'post', '#4b5450'));
  });
  // Hai hàng đèn đá dọc lối chính, ghế, cờ phướn, quầy xăm
  const at = (s: number, off: number): [number, number] => { const [[ax, az], [bx, bz]] = [APPROACH[0], APPROACH[1]], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L; return [ax + ux * s - uz * off, az + uz * s + ux * off]; };
  for (const s of [12, 25, 40, 53]) for (const e of [-1, 1]) { const [x, z] = at(s, e * 6.4); if (Math.hypot(x + 391, z - 92) > 3.2) put(x, z, FRONT, () => T.stoneLantern(k, 'tachi', { seed: s + e, s: 1.02 })); }
  for (const e of [-1, 1]) for (const s of [6.5, 18.5, 33]) { const [x, z] = at(s, e * 8.2); put(x, z, e > 0 ? SIDE + Math.PI : SIDE, () => bench(k)); }
  for (const e of [-1, 1]) for (const i of [0, 1, 2]) { const [x, z] = at(-19.5, e * (14.6 + i * 2.3)); T.banners(k, [{ x, z, y: ground(x, z), ry: FRONT }], { text: '大本山増上寺', bg: '#5b3a78', h: 4.2, w: 0.7 }); }
  frontage(k, frontOf(mark('shien'), -351, 129), [{ kind: 'lobby', w: 6, name: '芝縁', sub: 'Rest House', stone: '#8a6a4c', frame: '#5b4334' }, { kind: 'vending', w: 2.6, n: 2 }], ground, 3);
  out.kits.push({ k, x: -400, z: 95, reach: lite ? 150 : 230 });
  return out;
}
