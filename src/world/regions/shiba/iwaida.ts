import { StreetKit, busStop, manhole } from '../../city';
import type { Height } from '../../street';
import { bench } from '../tower-props';
import { frontOf, frontage } from './fronts';
import { lines, mark, named } from './map';
import type { Parts } from './parts';
import { at, crossingLights, guideSign, lamps, signals } from './roadside';
import { built, median, medianLine, network } from './streets';
import type { Yard } from './yards';

/** Dải phân cách giữa hai chiều Iwaida-dōri: đất trồng cỏ, bó vỉa đá. */
export const IWAIDA_YARDS: Yard[] = [{ pts: median, tone: '#6f7d4c', kind: 2, up: 0.17, trim: '#b4afa4' }];
lines.push({ kind: 'hedge', tall: 0.55, pts: medianLine }); // đỗ quyên cắt thấp giữa hai chiều

const road = (x: number, z: number) => built.find((r) => Math.hypot(r.pts[0][0] - x, r.pts[0][1] - z) < 1)!;

/** Iwaida-dōri từ ngã ba dưới tháp tới cuối dốc, và con đường cạnh chùa: đèn đường, đèn tín hiệu, trạm xe buýt, biển chỉ hướng, mặt tiền nhà. */
export function iwaida(parts: Parts, ground: Height, trees: readonly { x: number; z: number }[]): StreetKit {
  const k = new StreetKit(); k.oriented = true; const put = (x: number, z: number, ry: number, fn: () => void) => k.at(x, ground(x, z), z, ry, fn);
  const down = road(-146.6, 40.6).pts, up = road(-154.3, -135).pts, back = named.back, busy = (x: number, z: number) => { const l = network.lift(x, z); return (l !== null && l < 0.12) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.7); };
  // ——— Đèn đường ———
  lamps(parts, down, -6.2, 30, ground, { from: 12, skip: busy }); lamps(parts, up, -4.6, 30, ground, { from: 34, to: at(up, -132.1, 48.8) - 12, skip: busy }); lamps(parts, up, 4.7, 30, ground, { from: at(up, -119.3, 81.3), to: at(up, -88, 220), skip: busy }); lamps(parts, up, -4.7, 30, ground, { from: at(up, -119.3, 81.3) + 15, to: at(up, -88, 220), skip: busy });
  lamps(parts, back, 4.4, 24, ground, { from: 16, kind: 'post', color: '#4b5450', skip: busy });
  // ——— Ngã ba dưới tháp ———
  signals(k, [[-113.6, 82.6, 0.36, 0.93, 0, 3, '東京タワー前'], [-153.2, 36.4, -0.25, -0.97, 0, 3.4, '東京タワー前'], [-142.6, 73.4, -0.95, 0.3, 1, 2.8], [-120.2, 59.2, 0.93, -0.35, 1, 2.6]], ground);
  crossingLights(k, [-126.1, 53.5], [-144.5, 62.2], 0, ground);
  // ——— Ngã tư cuối dốc ———
  signals(k, [[-147.2, -122.4, 0.05, 1, 0, 3, '芝公園四丁目'], [-172, -146.5, -0.3, -0.95, 0, 3.2, '芝公園四丁目'], [-176.4, -139.6, -0.8, -0.6, 1, 2.8]], ground);
  crossingLights(k, [-174.6, -138.6], [-150, -146.6], 0, ground); crossingLights(k, [-147.7, -141.6], [-145.5, -125.3], 1, ground);
  // ——— Biển chỉ hướng, trạm xe buýt, nắp cống ———
  put(-136.9, 8, 0 + Math.PI + 0.09, () => guideSign(k, 'bac', ['新橋', '芝公園駅', '東京タワー'])); put(-164.6, -84, -0.06, () => guideSign(k, 'nam', ['赤羽橋', '東京タワー', '三田'], 3.4));
  put(-143.1, -88, -Math.PI / 2, () => busStop(k, '東京タワー下')); put(-141.8, -84.4, -Math.PI / 2, () => bench(k)); put(-165.8, -74.2, Math.PI / 2, () => busStop(k, '東京タワー下')); put(-166.6, -70.4, Math.PI / 2, () => bench(k));
  for (const [x, z] of [[-139.2, 0], [-151.4, 8], [-160.6, -92], [-108, 112], [-190, 74]] as const) k.at(x, ground(x, z), z, 0, () => manhole(k, 0.02));
  // ——— Mặt tiền nhà phía tây ———
  frontage(k, frontOf(mark('sanko'), -178, -92), [{ kind: 'hall', w: 9, name: '三康図書館', sub: 'Sankō Library', stone: '#a08f7c' }], ground, 5);
  frontage(k, frontOf(mark('meitoku'), -179, -52), [{ kind: 'wall', w: 5, poster: '入園案内' }, { kind: 'lobby', w: 6.4, name: '明徳幼稚園', stone: '#d9b98c', frame: '#7a5a3c' }], ground, 6);
  // ——— Khách sạn Tokyo Prince: cửa chính quay ra bãi xe phía sau, phía phố là nhà hàng nhìn ra vườn ———
  const prince = mark('prince'); frontage(k, frontOf(prince, -157, 90), [{ kind: 'glass', w: 5.2, people: 2, inside: 'kissa' }, { kind: 'glass', w: 5.2, people: 1, inside: 'kissa' }], ground, 11); frontage(k, frontOf(prince, -133, 110), Array.from({ length: 5 }, (_, i) => ({ kind: 'glass' as const, w: 5.4, people: i % 3, inside: 'kissa' as const })), ground, 12);
  put(-146.6, 65.4, Math.PI - 0.62, () => { k.box('#7d7368', 4.6, 0.3, 1.1, 0, -0.15, 0); k.box('#3a3f45', 4.2, 1.25, 0.42, 0, 0.1, 0); k.label({ text: '東京プリンスホテル', sub: 'TOKYO PRINCE HOTEL', bg: '#3a3f45', fg: '#f0e2bd', glow: 0.55, size: 0.5 }, 4, 1.1, 0, 0.73, 0.22); for (const e of [-1.4, 1.4]) k.lit('#fff0d2', 0.3, 0.08, 0.12, e, 0, 0.72); k.block(4.3, 0.6, 0, 0, 1.4); });
  k.at(-150.6, 0, 166.2, Math.PI / 2 + 0.468, () => k.label({ text: '東京プリンスホテル', bg: null, fg: '#fff6e0', glow: 0.95, size: 0.8, res: 14 }, 24, 2.7, 0, 39.6, 0.35));
  return k;
}
