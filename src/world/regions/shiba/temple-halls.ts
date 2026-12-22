import * as THREE from 'three';
import { inside, type XZ } from '../../../core/path';
import { akachochin, streetLamp, StreetKit } from '../../city';
import type { Sky } from '../../sky';
import { fence, masonry, steps, type Height, type V3 } from '../../street';
import * as T from '../../temple-kit';
import { bench } from '../tower-props';
import { frontOf, frontage } from './fronts';
import { CRYPT, DECK, bare, deckAt, deckFloor, deckTop, precinct } from './layout';
import { mark, points } from './map';
import type { Parts } from './parts';
import { apron, stairwell } from './stairwell';
import { plot, type Court } from './temple-court';
import { DARKWOOD, FRONT, SIDE, STONE, bronzeLantern, concreteHall, cover, donationRack, stele, timberHall } from './temple-parts';
import { strip, type Yard } from './yards';

const C = Math.cos(FRONT), S = Math.sin(FRONT), HALL = mark('daiden'), O: XZ = [-286.1, 38.6];
/** Hệ toạ độ sân trên: gốc ở tâm Đại Điện, `u` sang phải khi nhìn vào điện, `f` ra phía trước mặt điện. */
export const hallAt = (u: number, f: number): XZ => [O[0] + u * C + f * S, O[1] - u * S + f * C];
const quad = (u0: number, f0: number, u1: number, f1: number): XZ[] => [hallAt(u0, f0), hallAt(u1, f0), hallAt(u1, f1), hallAt(u0, f1)];
const PAVE = '#cfc8b8', EDGE = '#a9a294';
export const HALL_YARDS: Yard[] = [
  { pts: [hallAt(-24, 25), hallAt(24.5, 25), hallAt(24.5, 47), hallAt(9.6, 64.2), hallAt(-8.4, 64.2), hallAt(-22, 47)], tone: PAVE, trim: EDGE },
  { pts: quad(33, 9, 59, 30), tone: '#c8c0af', trim: EDGE, up: 0.04 }, { pts: strip([hallAt(24.5, 38), hallAt(34, 26)], 4), tone: '#c8c0af', up: 0.035 },
  ...apron(CRYPT, 3.7, '#c4bcab'),
];

/** Sân trên của chùa: Đại Điện, An Quốc Điện, Viên Quang Đại Sư Đường, Quang Nhiếp Điện, sàn cao trước hội quán. */
export function templeHalls(sky: Sky, parts: Parts, ground: Height, lite: boolean): Omit<Court, 'bell'> & { stairs: Record<string, { x: number; z: number; steps: number }>; burners: THREE.Vector3[] } {
  const out: Omit<Court, 'bell'> = { kits: [], extra: [], floors: [], marks: {} }, site = plot(out), burners: THREE.Vector3[] = [];

  // ——— Đại Điện 大殿: nền đá cao 4 m, 25 bậc, mái cao nhất chùa ———
  { let hall!: T.Hall; const y = 4.24, back = 2.1, s = site('daiden', FRONT, 420, y, 33.6, (k, w, d) => k.at(0, 0, -back, 0, () => {
    hall = T.daiden(k, { w: w - 10, d: d - 14.2, h: 32, floor: 4, over: 5, s: 2.1, kohai: 2, lite: true, wood: '#6d4938', tile: '#5b6168' });
    k.box('#2b1f1a', w - 11.4, 5.4, d - 15.6, 0, 9.6, 0); // vách tối sau đấu củng, không để lọt trời qua khe mái
    for (const e of [-1, 1]) for (const f of [-0.32, 0, 0.32]) k.box('#efe8d8', 0.1, 3.2, (d - 15) * 0.26, e * (w / 2 - 5.02), 4.7, f * (d - 15)); // vách trát hai bên hông
  })); const [hx, hz] = [s.x - back * Math.sin(s.a), s.z - back * Math.cos(s.a)]; out.floors.push({ x: hx, z: hz, r: 52, at: T.placeFloor(hall.floor, hx, y, hz, s.a) }); }

  // ——— An Quốc Điện 安国殿: gỗ sáng màu, đầu hồi quay ra trước, quầy bùa hộ mệnh bên trong ———
  site('ankoku', FRONT, 400, 4.2, 14.6, (k, w, d) => {
    const W = w - 5.4, D = d - 6.4, z = D / 2; k.box(STONE, W + 3, 1.5, D + 3, 0, -0.7, 0); k.box('#c6bfb0', W + 3.2, 0.12, D + 3.2, 0, 0.72, 0); timberHall(k, { w: W, d: D, h: 5.6, y: 0.84, bay: 3.4, open: 3, wood: '#8a5c40', seed: 6 });
    k.at(0, 0, 0, Math.PI / 2, () => cover(k, { w: d - 0.4, d: w - 0.4, y: 6.7, h: 7.2, ridge: d - 11, body: { w: D, d: W }, reach: 0.9, trim: '#8a5c40' }));
    for (const e of [-1, 1]) { k.box('#8a5c40', 0.3, 3.9, 0.3, e * 3.7, 0.2, z + 4.1); k.box(STONE, 0.6, 0.3, 0.6, e * 3.7, 0, z + 4.1); } k.box('#8a5c40', 8, 0.36, 0.3, 0, 3.9, z + 4.1); k.at(0, 0, z + 2.5, 0, () => cover(k, { kind: 'kirizuma', w: 9.4, d: 5, y: 4.25, h: 1.35, body: { w: 7.4, d: 3.2 }, reach: 0.3, trim: '#8a5c40' }));
    for (let i = 0; i < 5; i++) k.box('#bdb6a7', 8.6, 0.17, 0.42, 0, 0.7 - i * 0.17, z + 1.75 + i * 0.4); k.box('#2f2620', 2.6, 0.9, 0.1, 0, 4.7, z + 0.2); k.label({ text: '安国殿', bg: '#2f2620', fg: '#e8c878', glow: 0.35, size: 0.72 }, 2.5, 0.8, 0, 5.15, z + 0.26);
    k.box(DARKWOOD, 2.1, 0.8, 0.9, 0, 0.84, z + 1.0); for (let i = 0; i < 9; i++) k.box('#a8744a', 0.1, 0.05, 0.8, -0.88 + i * 0.22, 1.64, z + 1.0); for (const e of [-1, 1]) akachochin(k, e * 2.6, 3.1, z + 3.9, 1.2, '#f0e6d2', '安国');
    k.block(W + 3, D + 3, 0, 0, 7); for (const e of [-1, 1]) k.block(0.6, 0.6, e * 3.7, z + 4.1, 4); k.block(8.8, 1.8, 0, z + 2.4, 1); k.pool(0, z + 4, 4.6, '#ffc98a', 0.4); k.lamp(0, 3, z + 2.4, 4);
  });

  // ——— Viên Quang Đại Sư Đường 円光大師堂 trên nền cao phía sau ———
  site('enko', SIDE, 300, 7.35, 8.8, (k, w, d) => {
    k.box(STONE, w - 2, 1, d - 1.6, 0, -0.5, 0); timberHall(k, { w: w - 4, d: d - 3.6, h: 4.2, y: 0.5, bay: 2.8, open: 3, wood: '#7a5a44', seed: 8 }); cover(k, { w: w - 0.4, d: d - 0.2, y: 4.8, h: 3.9, ridge: w - 9, body: { w: w - 4, d: d - 3.6 }, reach: 0.7 });
    k.box('#2f2620', 2.7, 0.56, 0.08, 0, 3.6, d / 2 - 1.7); k.label({ text: '円光大師堂', bg: '#2f2620', fg: '#e8c878', glow: 0.25, size: 0.7 }, 2.6, 0.5, 0, 3.88, d / 2 - 1.65); for (let i = 0; i < 3; i++) k.box('#bdb6a7', 5, 0.17, 0.4, 0, 0.34 - i * 0.17, d / 2 - 0.6 + i * 0.36); k.block(w - 2, d - 1.6, 0, 0, 5); k.pool(0, d / 2 + 0.6, 3, '#ffb566', 0.3);
  });
  // ——— Quang Nhiếp Điện 光摂殿 ———
  site('kosho', FRONT, 400, 1.1, 19.4, (k, w, d) => concreteHall(k, { w: w - 4, d: d - 4.4, floors: 3, roof: 5, name: '光摂殿', lengthwise: d > w }));

  // ——— Sàn cao trước hội quán, hai cầu thang 29 bậc ———
  const { k: q, s: soup } = parts.at(...deckAt(20, 6), 220), at = (s: number, t: number, y: number): V3 => { const [x, z] = deckAt(s, t); return [x, y, z]; }, TONES = ['#c9c1b0', '#c1b9a8', '#d0c9ba', '#bdb5a4'], step = 1.45;
  DECK.rects.forEach(([a, b, c, d]) => { const n = Math.round((c - a) / step), m = Math.round((d - b) / step); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const s0 = a + ((c - a) * i) / n, s1 = a + ((c - a) * (i + 1)) / n, t0 = b + ((d - b) * j) / m, t1 = b + ((d - b) * (j + 1)) / m; soup.quad(TONES[(i * 7 + j * 5 + ((i * j) % 3)) % 4], at(s0, t1, deckTop(t1)), at(s1, t1, deckTop(t1)), at(s1, t0, deckTop(t0)), at(s0, t0, deckTop(t0))); } });
  const rim: [number, number][] = [[-0.1, -1.6], [6.2, -1.6], [6.2, 2.2], [16.6, 2.2], [16.6, -3.9], [20.8, -3.9], [20.8, 2.2], [42.3, 2.2], [42.3, 7.4], [20.8, 7.4], [20.8, 30.5], [11.6, 30.5], [11.6, 7.4], [6.2, 7.4], [6.2, 11.6], [-0.1, 11.6]], TONE = ['#aea89b', '#a49e92', '#b6b0a3', '#9e988c'];
  const top = (x: number, z: number) => Math.max(ground(x, z), deckFloor(x, z)), rail = (a: XZ, b: XZ) => fence(q, soup, [a, b], 1.05, (x, z) => { const y = [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].map(([i, j]) => deckFloor(x + i, z + j)); return Math.max(...y); }, '#565d62');
  rim.forEach(([s0, t0], i) => {
    const [s1, t1] = rim[(i + 1) % rim.length], a = deckAt(s0, t0), b = deckAt(s1, t1); if (t0 === 30.5 && t1 === 30.5) return;
    masonry(soup, b, a, (t) => bare(b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t), (t) => deckTop(t1 + (t0 - t1) * t) + 0.02, { row: 0.9, col: 1.7, tones: TONE, cope: '#c9c4b8', seed: i });
    if ((s0 === 42.3 && s1 === 42.3) || (t0 === -3.9 && t1 === -3.9)) return; // cửa vào hai toà nhà
    if (s0 === -0.1 && s1 === -0.1) { for (const [u, v] of [[11.6, 11.4], [8.75, 1.35], [-1.35, -1.6]]) if (u - v > 0.4) rail(deckAt(0.05, u), deckAt(0.05, v)); return; }
    rail(a, b);
  });
  const stairs: Record<string, { x: number; z: number; steps: number }> = {};
  DECK.stairs.forEach((l, i) => {
    const [a, b] = l, y0 = bare(...a), L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, rise = (x: number, z: number) => y0 + ((DECK.y - y0) * Math.max(0, Math.min(L, (x - a[0]) * ux + (z - a[1]) * uz))) / L;
    steps(q, soup, l, DECK.w - 0.2, DECK.steps, rise, {}); stairs[i ? 'kosho-b' : 'kosho-a'] = { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, steps: DECK.steps };
    for (const e of [-1, 1]) { const o = (DECK.w / 2 + 0.02) * e, p = (t: number, y: number): V3 => [a[0] + ux * t - uz * o, y, a[1] + uz * t + ux * o]; for (let j = 0; j < 6; j++) { const t0 = (j * L) / 6, t1 = ((j + 1) * L) / 6, [f0, f1] = [t0, t1].map((t) => bare(p(t, 0)[0], p(t, 0)[2]) - 0.4), [h0, h1] = [t0, t1].map((t) => y0 + ((DECK.y - y0) * t) / L + 0.1); if (e > 0) soup.quad(TONE[j % 4], p(t0, f0), p(t0, h0), p(t1, h1), p(t1, f1)); else soup.quad(TONE[j % 4], p(t0, f0), p(t1, f1), p(t1, h1), p(t0, h0)); } }
  });
  const [dx, dz] = deckAt(18, 12); out.floors.push({ x: dx, z: dz, r: 46, at: deckFloor });

  // ——— Hố thang xuống tầng dưới của Đại Điện, cửa hội quán, đồ trong sân ———
  const k = new StreetKit(); k.oriented = true; const put = (x: number, z: number, ry: number, fn: () => void) => k.at(x, top(x, z), z, ry, fn);
  stairs['kosho-c'] = stairwell(k, parts, CRYPT, { sign: ['大殿 地下', 'Lower Hall'] }); { const [x, z] = hallAt(0, 30.6); stairs.daiden = { x, z, steps: 25 }; }
  frontage(k, [deckAt(20.6, -3.98), deckAt(16.8, -3.98)].reverse() as [XZ, XZ], [{ kind: 'lobby', w: 3.7, name: '増上寺会館', stone: '#b7ab97', frame: '#5b4334' }], () => DECK.y, 4);
  frontage(k, frontOf(mark('kaikan'), -384, 0), [{ kind: 'glass', w: 5, inside: 'kissa' }, { kind: 'hall', w: 7, name: '増上寺会館', stone: '#a5967f' }, { kind: 'glass', w: 5, inside: 'kissa' }], ground, 9);
  for (const e of [-1, 1]) { const w = (u: number, f: number, ry: number, fn: () => void) => { const [x, z] = hallAt(e * u, f); put(x, z, ry, fn); }; w(14.6, 40, FRONT, () => bronzeLantern(k)); w(18.3, 30.5, FRONT, () => donationRack(k, 9.3, 5 + e)); w(11.8, 56, FRONT, () => T.stoneLantern(k, 'tachi', { seed: 31 + e, s: 1.25 })); for (const i of [0, 1, 2]) { const [x, z] = hallAt(e * (13.4 + i * 2.5), 34.4); T.banners(k, [{ x, z, y: ground(x, z), ry: FRONT }], { text: i % 2 ? '南無阿弥陀仏' : '法然上人', bg: i % 2 ? '#5b3a78' : '#7a2f3a', h: 4.6, w: 0.72 }); } }
  { const [x, z] = hallAt(0, 46.5); put(x, z, FRONT, () => burners.push(T.incenseBurner(k).smoke)); const [x2, z2] = hallAt(46, 24.6); put(x2, z2, FRONT, () => burners.push(T.incenseBurner(k).smoke)); }
  // Trước An Quốc Điện: quầy bùa, giá buộc quẻ, ghế
  { const w = (u: number, f: number, ry: number, fn: () => void) => { const [x, z] = hallAt(u, f); put(x, z, ry, fn); }; w(34.6, 20.4, FRONT + Math.PI / 2, () => T.stall(k, 'charms')); w(57.4, 20, FRONT - Math.PI / 2, () => T.omikujiRack(k, { w: 2.4 })); w(57.2, 24.4, FRONT - Math.PI / 2, () => T.omikujiChest(k)); w(38, 28.8, FRONT + Math.PI, () => bench(k)); w(53, 28.8, FRONT + Math.PI, () => bench(k)); for (const e of [-1, 1]) w(46 + e * 7.6, 17.4, FRONT, () => T.stoneLantern(k, 'kasuga', { seed: 41 + e, s: 1.1 })); for (const e of [-1, 1]) w(e * 22.6, 52, FRONT + Math.PI, () => bench(k)); }
  points.forEach((p, i) => {
    if (p.x <= -332 || p.x > -180 || p.z < -30 || p.z > 122 || !precinct.some((a) => inside(a.pts, p.x, p.z)) || inside(HALL.pts, p.x, p.z)) return;
    if (p.kind === 'memorial' && p.x < -300) put(p.x, p.z, SIDE, () => stele(k, i)); else if (p.kind === 'lamp') put(p.x, p.z, SIDE, () => streetLamp(k, 'post', '#4b5450'));
  });
  out.kits.push({ k, x: -300, z: 50, reach: lite ? 130 : 200 });
  out.extra.push(new T.Smoke(burners, sky.uniforms(), { height: 4, alpha: 0.5 }).mesh);
  return { ...out, stairs, burners };
}
