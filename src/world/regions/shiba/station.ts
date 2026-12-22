import { FONT, type Kit } from '../../kit';
import type { StreetKit } from '../../city';

/** Cửa tàu điện ngầm tuyến Mita 都営三田線: hố thang ngoài trời, nhà che cầu thang, hộp thang máy. */
export interface Stop { ja: string; romaji: string; code: string }
export const SHIBAKOEN: Stop = { ja: '芝公園駅', romaji: 'Shibakōen Station', code: 'I05' }, ONARIMON: Stop = { ja: '御成門駅', romaji: 'Onarimon Station', code: 'I06' };
const METRO = '#0b6cb8', FRAME = '#3b444c', TILE = '#cfc9bd';

/** Bảng xanh: ký hiệu ga trong vòng tròn, tên ga, số cửa ra trên nền vàng. */
export function exitSign(k: StreetKit, st: Stop, exit: string, w: number, h: number, x: number, y: number, z: number, ry = 0) {
  k.label({ key: `ga-${st.code}-${exit}`, res: 170, glow: 1, draw: (c, W, H) => {
    c.fillStyle = METRO; c.fillRect(0, 0, W, H); c.textBaseline = 'middle'; c.textAlign = 'center';
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(H * 0.52, H * 0.5, H * 0.36, 0, 7); c.fill(); c.fillStyle = METRO; c.beginPath(); c.arc(H * 0.52, H * 0.5, H * 0.29, 0, 7); c.fill(); c.fillStyle = '#ffffff'; c.font = `800 ${H * 0.3}px ${FONT.body}`; c.fillText('I', H * 0.52, H * 0.4); c.font = `800 ${H * 0.2}px ${FONT.body}`; c.fillText(st.code.slice(1), H * 0.52, H * 0.65);
    c.fillStyle = '#ffd400'; c.fillRect(W - H * 1.2, H * 0.12, H * 1.08, H * 0.76); c.fillStyle = '#1b2230'; c.font = `800 ${H * 0.52}px ${FONT.body}`; c.fillText(exit, W - H * 0.66, H * 0.53);
    c.fillStyle = '#ffffff'; c.textAlign = 'left'; const room = W - H * 2.35; let s = H * 0.44; c.font = `800 ${s}px ${FONT.body}`; s *= Math.min(1, room / c.measureText(st.ja).width); c.font = `800 ${s}px ${FONT.body}`; c.fillText(st.ja, H * 1.05, H * 0.4); s = H * 0.2; c.font = `600 ${s}px ${FONT.body}`; s *= Math.min(1, room / c.measureText(st.romaji).width); c.font = `600 ${s}px ${FONT.body}`; c.fillText(st.romaji, H * 1.06, H * 0.78);
  } }, w, h, x, y, z, ry);
}
/** Trụ báo cửa ga cao 3,4 m, nhìn thấy từ hai phía. */
export function pylon(k: StreetKit, st: Stop, exit: string) {
  k.box('#c9ccc8', 0.14, 3.4, 0.14, -0.98, 0, 0); k.box('#c9ccc8', 0.14, 3.4, 0.14, 0.98, 0, 0); k.box('#1d242e', 2.1, 0.58, 0.14, 0, 2.82, 0); for (const e of [1, -1]) exitSign(k, st, exit, 2, 0.5, 0, 3.11, 0.08 * e, e > 0 ? 0 : Math.PI);
  k.box('#f4f3ee', 1.5, 0.95, 0.06, 0, 1.45, 0); for (const e of [1, -1]) k.label({ key: `tuyen-${st.code}`, res: 150, glow: 0.45, draw: (c, W, H) => {
    c.fillStyle = '#f7f6f1'; c.fillRect(0, 0, W, H); c.fillStyle = METRO; c.fillRect(0, 0, W, H * 0.2); c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${H * 0.13}px ${FONT.body}`; c.fillText('都営三田線', W / 2, H * 0.11);
    const stops = ['三田', '芝公園', '御成門', '内幸町', '日比谷'], here = st.code === 'I05' ? 1 : 2; c.fillRect(0, 0, 0, 0); c.fillStyle = METRO; c.fillRect(W * 0.08, H * 0.47, W * 0.84, H * 0.06);
    stops.forEach((t, i) => { const x = W * (0.12 + i * 0.19); c.fillStyle = METRO; c.beginPath(); c.arc(x, H * 0.5, H * 0.07, 0, 7); c.fill(); c.fillStyle = i === here ? '#e8402a' : '#ffffff'; c.beginPath(); c.arc(x, H * 0.5, H * 0.045, 0, 7); c.fill(); c.fillStyle = i === here ? '#e8402a' : '#1b2230'; c.font = `${i === here ? 800 : 600} ${H * 0.082}px ${FONT.body}`; c.fillText(t, x, H * 0.7); });
  } }, 1.44, 0.9, 0, 1.92, 0.04 * e, e > 0 ? 0 : Math.PI);
  for (const e of [-1, 1]) k.block(0.2, 0.2, e * 0.98, 0, 3); k.lamp(0, 3.1, 0.3, 1.8);
}
/** Đáy hố thang: cửa cuốn kéo nửa chừng, biển cửa ra, áp phích hai bên. Mặt hướng +Z. */
export function shutter(k: StreetKit, st: Stop, exit: string) {
  k.box(FRAME, 2.3, 2.55, 0.06, 0, 0, 0.01); for (let i = 0; i < 9; i++) k.box(i % 2 ? '#b4babd' : '#c3c8ca', 2.06, 0.255, 0.05, 0, 0.03 + i * 0.262, 0.05); k.box(METRO, 2.3, 0.5, 0.1, 0, 2.5, 0.04); exitSign(k, st, exit, 2.1, 0.44, 0, 2.75, 0.1);
  k.box('#4f565b', 0.5, 0.12, 0.2, 0, 3.1, 0.1); k.lit('#fff0d2', 0.42, 0.05, 0.14, 0, 3.08, 0.14); k.lamp(0, 2.5, 0.8, 3.4); k.pool(0, 1.2, 1.2, '#ffe2b0', 0.55);
}
/** Cầu thang ga nhìn từ cửa: gạch sáng hai bên, bậc tối dần xuống dưới. */
const stairPicture = (k: StreetKit, w: number, h: number, y: number, z: number) => k.label({ key: 'thang-ga', res: 110, glow: 0.8, draw: (c, W, H) => {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#6a6f78'); g.addColorStop(0.45, '#cfc9bb'); g.addColorStop(1, '#8f8a80'); c.fillStyle = g; c.fillRect(0, 0, W, H); const vy = H * 0.62, x0 = W * 0.36, x1 = W * 0.64, tri = (f: string, p: number[]) => { c.fillStyle = f; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.fill(); };
  tri('#e9e3d3', [0, 0, x0, H * 0.34, x0, vy, 0, H]); tri('#d6cfbe', [W, 0, x1, H * 0.34, x1, vy, W, H]); tri('#4a4742', [0, H, x0, vy, x1, vy, W, H]); c.strokeStyle = 'rgba(120,112,100,.35)'; c.lineWidth = 2; for (let i = 1; i < 9; i++) for (const [a, b] of [[0, x0], [W, x1]]) { c.beginPath(); c.moveTo(a, (H * i) / 9); c.lineTo(b, H * (0.34 + (i / 9) * 0.28)); c.stroke(); }
  for (let i = 0; i < 9; i++) { const t = (i / 9) ** 1.5, yy = H - (H - vy) * t, a = x0 * t, b = W - (W - x1) * t; c.fillStyle = i % 2 ? '#a39c8f' : '#8b857a'; c.fillRect(a, yy - H * 0.05 * (1 - t * 0.8), b - a, H * 0.03 * (1 - t * 0.7)); }
  c.fillStyle = '#2c2f35'; c.fillRect(x0, H * 0.34, x1 - x0, vy - H * 0.34); c.fillStyle = '#fff6dd'; c.fillRect(W * 0.45, H * 0.36, W * 0.1, H * 0.02); c.fillStyle = '#ffd400'; c.fillRect(x0 + 6, H * 0.4, x1 - x0 - 12, H * 0.07);
} }, w, h, 0, y, z);
/** Nhà che cầu thang: vách gạch thấp, kính phía trên, mái bằng. Miệng ở +Z, gốc ở giữa nền, dài `l`. */
export function exitShed(k: StreetKit, st: Stop, exit: string, w: number, l: number) {
  const h = 2.75; for (const e of [-1, 1]) { k.box(TILE, 0.16, 1, l, e * (w / 2 - 0.08), 0, 0); k.box('#9fb8c4', 0.05, h - 1.05, l - 0.2, e * (w / 2 - 0.08), 1, 0); for (let i = 0; i <= Math.round(l / 1.7); i++) k.box(FRAME, 0.12, h - 1, 0.09, e * (w / 2 - 0.08), 1, -l / 2 + 0.05 + (i * (l - 0.1)) / Math.round(l / 1.7)); }
  k.box(TILE, w, h, 0.16, 0, 0, -l / 2 + 0.08); k.box('#e3e0d7', w + 0.5, 0.2, l + 0.9, 0, h, 0.2); k.box(METRO, w + 0.52, 0.46, 0.12, 0, h - 0.14, l / 2 + 0.62); exitSign(k, st, exit, w + 0.3, 0.42, 0, h + 0.09, l / 2 + 0.69);
  k.box('#5b5f63', w - 0.3, 0.03, 1.5, 0, 0.01, l / 2 - 0.7); k.box('#e6b422', w - 0.4, 0.02, 0.36, 0, 0.04, l / 2 - 1.1); stairPicture(k, w - 0.32, h - 0.1, h / 2 + 0.02, l / 2 - 1.45); k.box(FRAME, w - 0.3, h, 0.06, 0, 0, l / 2 - 1.52); k.lit('#fff0d2', w * 0.5, 0.05, 0.2, 0, h - 0.06, l / 2 - 0.6); k.lamp(0, h - 0.2, l / 2, 3);
  k.block(w, l - 1.4, 0, -0.7, 3); for (const e of [-1, 1]) k.block(0.2, 1.5, e * (w / 2 - 0.08), l / 2 - 0.75, 3); k.pool(0, l / 2 + 0.6, 2.4, '#ffe2b0', 0.5);
}
/** Hộp thang máy của ga. Cửa ở +Z. */
export function liftBox(k: StreetKit, st: Stop, exit: string, w: number, d: number) {
  const h = 3.1; k.box(TILE, w, 0.5, d); k.box('#93aebb', w - 0.12, h - 0.7, d - 0.12, 0, 0.5, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(FRAME, 0.12, h, 0.12, a * (w / 2 - 0.06), 0, b * (d / 2 - 0.06)); k.box('#e3e0d7', w + 0.3, 0.2, d + 0.7, 0, h, 0.2);
  k.box('#c3c8ca', 1.1, 2.1, 0.06, 0, 0.03, d / 2); k.box(FRAME, 0.02, 2.1, 0.02, 0, 0.03, d / 2 + 0.04); k.box('#e6b422', 1.2, 0.02, 0.4, 0, 0.02, d / 2 + 0.5); exitSign(k, st, exit, Math.min(2, w), 0.4, 0, 2.6, d / 2 + 0.05); k.lit('#fff0d2', 0.8, 0.05, 0.16, 0, h - 0.06, d / 2 + 0.3); k.block(w, d, 0, 0, 3); k.pool(0, d / 2 + 0.7, 1.8, '#ffe2b0', 0.4);
}
/** Mặt cầu vượt đi bộ `pts` cao `y`, rộng `w`: dầm thép xanh nhạt, lan can song đứng. Toạ độ cảnh. */
export function footbridge(k: Kit, pts: readonly (readonly [number, number, number])[], w: number) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay, az] = pts[i], [bx, by, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az), tilt = -Math.atan2(by - ay, L), S = Math.hypot(L, by - ay), m = Math.max(2, Math.round(S / 1.4)); if (L < 0.1) continue;
    k.at((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, ry, () => {
      k.boxr('#8fa39a', w, 0.16, S + 0.1, 0, -0.08, 0, tilt); for (const e of [-1, 1]) { k.boxr('#7b9188', 0.14, 0.62, S + 0.1, e * (w / 2), -0.28, 0, tilt); k.boxr('#a9bab2', 0.09, 0.08, S, e * (w / 2), 1.12, 0, tilt); k.boxr('#a9bab2', 0.05, 0.05, S, e * (w / 2), 0.25, 0, tilt); for (let j = 0; j <= m; j++) { const t = j / m - 0.5; k.box('#a9bab2', 0.05, 1.12, 0.05, e * (w / 2), t * (by - ay), t * L); } }
      if (Math.abs(by - ay) > 0.5) for (let j = 0; j < 20; j++) { const t = (j + 0.5) / 20 - 0.5; k.box('#b9c4be', w - 0.2, 0.05, L / 26, 0, t * (by - ay) + 0.03, t * L); }
    });
  }
}
