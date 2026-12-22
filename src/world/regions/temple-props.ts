import * as THREE from 'three';
import { noise2, rng } from '../../core/math';
import { FONT, canvasTexture, textSign, type Kit } from '../kit';
import * as T from '../temple-kit';
import { COURT, DECK, MOON, PLATE, PLATFORM, POND, SKYSTAIR, STREAM, TERRACE, YARD, bridgeY, height, moonY, pondEdge, streamZ } from './temple-layout';

/** Công trình phụ và đồ vật của riêng chùa Sakura. Mọi hàm vẽ thẳng theo toạ độ thế giới, trừ khi ghi khác. */
const SHU = '#c04a32', SHU_D = '#96382a', WOOD = '#7a5a40', WOOD_D = '#54392b', PLANK = '#a98663', STONE = ['#a9a498', '#b5b0a3', '#9a9589', '#a29b8c', '#b0a897'], GOLD = '#c9a24a';
type Rand = () => number;
const pick = <T,>(l: readonly T[], r: Rand) => l[Math.floor(r() * l.length)];

// ——— Tường đá, cầu ———
/** Tường đá xếp dọc trục X, mặt ngoài hướng `face` (±Z). `foot` là cao độ chân tường. */
export function stoneWall(k: Kit, x0: number, x1: number, z: number, top: number, foot: (x: number) => number, face: 1 | -1, seed = 1) {
  const r = rng(seed * 77);
  for (let row = 0, y = top - 0.24; row < 9; row++) {
    const h = 0.42 + r() * 0.16;
    let any = false;
    for (let x = x0; x < x1;) {
      const w = Math.min(0.55 + r() * 0.75, x1 - x);
      if (y > foot(x + w / 2) - 0.1) { any = true; k.boxr(pick(STONE, r), w - 0.03, h - 0.02, 0.5, x + w / 2, y - h / 2, z + face * (row * 0.05 + r() * 0.05), (r() - 0.5) * 0.05, (r() - 0.5) * 0.05, (r() - 0.5) * 0.03); }
      x += w;
    }
    y -= h;
    if (!any) break;
  }
  for (let x = x0; x < x1; x += 1.6) { const w = Math.min(1.6, x1 - x); k.box(x % 3 < 1.5 ? '#c4beb0' : '#bab4a6', w - 0.02, 0.26, 0.72, x + w / 2, top - 0.25, z); }
}

/** Cầu vồng sơn son dọc trục X cục bộ, dài L, cao độ mặt cầu theo `y(t)`. */
function archBridge(k: Kit, L: number, half: number, y: (t: number) => number, o: { posts?: number; pier?: number } = {}) {
  const n = Math.round(L / 0.42), { posts = 6, pier = 0 } = o;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, x = ((t0 + t1) / 2 - 0.5) * L, a = Math.atan2(y(t1) - y(t0), L / n), l = Math.hypot(L / n, y(t1) - y(t0)), m = (y(t0) + y(t1)) / 2;
    k.boxr(i % 2 ? '#b48a62' : '#a97f58', l - 0.02, 0.09, half * 2 + 0.24, x, m - 0.045, 0, 0, 0, a);
    for (const s of [-1, 1]) {
      const z = s * (half + 0.16);
      k.boxr(SHU, l + 0.03, 0.3, 0.16, x, m - 0.2, z, 0, 0, a); k.boxr(SHU, l + 0.02, 0.1, 0.12, x, m + 0.82, z, 0, 0, a); k.boxr(SHU, l + 0.02, 0.06, 0.07, x, m + 0.46, z, 0, 0, a);
    }
  }
  for (let i = 0; i <= posts; i++) for (const s of [-1, 1]) {
    const t = i / posts, big = i === 0 || i === posts || i * 2 === posts, x = (t - 0.5) * L * 0.985, z = s * (half + 0.16);
    k.box(SHU, 0.13, big ? 1.12 : 0.9, 0.13, x, y(t) - 0.08, z);
    if (big) { k.cyl('#2c2726', 0.05, 0.1, 0.1, x, y(t) + 1.03, z, 8); k.ball(GOLD, 0.1, x, y(t) + 1.2, z, 1, 1.25, 1); }
    if (pier && i > 0 && i < posts && i % 2) k.cyl(SHU_D, 0.1, 0.11, pier + y(t) - 0.2, x, -pier, s * half * 0.72, 8);
  }
}

export function streamBridge(k: Kit) {
  const b = STREAM.bridge, L = b.z0 - b.z1;
  k.at(0, 0, (b.z0 + b.z1) / 2, Math.PI / 2, () => archBridge(k, L, b.half, (t) => bridgeY(b.z0 - t * L), { posts: 8, pier: 1.4 }));
  for (const s of [-1, 1]) k.block(0.3, L + 0.2, s * (b.half + 0.16), (b.z0 + b.z1) / 2, 1.2);
  // Kè đá hai bờ suối
  const r = rng(6);
  for (let x = -46; x < 46; x += 1.15) for (const s of [-1, 1]) {
    if (Math.abs(x) < 2.4) continue;
    const z = streamZ(x) + s * (3 + r() * 0.4), q = 0.45 + r() * 0.4;
    k.put(new THREE.IcosahedronGeometry(q, 0), pick(STONE, r), x + r() * 0.4, -0.28 + r() * 0.12, z, r() * 3, r() * 3, 0, 1.2, 0.75, 1);
  }
  for (let i = 0; i < 26; i++) { const x = -42 + r() * 84, q = 0.2 + r() * 0.3; k.put(new THREE.IcosahedronGeometry(q, 0), pick(STONE, r), x, STREAM.level - 0.06, streamZ(x) + (r() - 0.5) * 3, r() * 3, r() * 3, 0, 1.3, 0.7, 1); }
}

/** Cầu trăng nhỏ bắc qua con lạch phía bắc ao, thác đá và đá viền ao. */
export function pondStones(k: Kit) {
  const L = MOON.x1 - MOON.x0;
  k.at((MOON.x0 + MOON.x1) / 2, 0, MOON.z, 0, () => archBridge(k, L, MOON.half, (t) => moonY(MOON.x0 + t * L), { posts: 6 }));
  for (const s of [-1, 1]) k.block(L, 0.24, (MOON.x0 + MOON.x1) / 2, MOON.z + s * (MOON.half + 0.16), COURT + 2);
  const r = rng(31);
  // Đá viền: đi dọc đường mức pondEdge = 0
  for (let a = 0; a < 6.283; a += 0.062) {
    let lo = 4, hi = 24; const c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (pondEdge(POND.x + c * m, POND.z + s * m) < 0) lo = m; else hi = m; }
    const d = lo + 0.12, x = POND.x + c * d, z = POND.z + s * d, big = noise2(a * 6, 3);
    if (Math.abs(z - MOON.z) < 1.5 && x > MOON.x0 - 0.6 && x < MOON.x1 + 0.6) continue;
    if (big < 0.28 || Math.hypot(x + 20.4, z + 37.4) < 2.6) continue; // chừa vài đoạn bờ cỏ thoai thoải
    const q = 0.3 + big * 0.62;
    k.put(new THREE.IcosahedronGeometry(q, big > 0.66 ? 1 : 0), pick(['#8d897f', '#9b968a', '#7f7c73', '#a7a194'], r), x, COURT - 0.26 + q * 0.2, z, r() * 3, r() * 3, 0, 1.25, 0.72, 1);
  }
  // Đảo rùa: một cụm đá và cây thông lùn giữa ao
  for (const [x, z, q] of [[-31.2, -49.6, 0.95], [-30.1, -50.1, 0.6], [-32, -48.8, 0.5], [-19.6, -42.4, 0.55], [-20.4, -41.8, 0.38]] as const) k.put(new THREE.IcosahedronGeometry(q, 1), '#7d7a70', x, POND.level + q * 0.16, z, q * 5, q * 9, 0, 1.3, 0.8, 1.05);
  // Thác đá ba bậc đổ xuống lạch
  for (let i = 0; i < 30; i++) { const t = r(), s = r() < 0.5 ? -1 : 1, z = -66.2 - t * 4.6, y = COURT - 0.2 + t * 2.7; k.put(new THREE.IcosahedronGeometry(0.45 + r() * 0.5, 0), pick(['#88847a', '#79766d', '#969185'], r), -27.2 + s * (0.75 + r() * 1.3), y, z, r() * 3, r() * 3, 0, 1.1, 0.95, 1); }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 15; j++) { // mỗi bậc là một chùm tia nước to nhỏ khác nhau
    const x = -27.2 + (r() - 0.5) * (1.25 - i * 0.12), z0 = -65.95 - i * 1.5 - r() * 0.12, y0 = COURT + 0.42 + i * 0.86 - r() * 0.05, w = 0.018 + r() * 0.035;
    k.rod(['#b9d3d8', '#d9e8ea', '#eef6f6', '#c9dfe2'][j % 4], w, [x, y0, z0 - 0.5], [x + (r() - 0.5) * 0.06, y0 - 0.06, z0], 4); k.rod(['#c6dde1', '#e4f0f1', '#f4fafa', '#b4cfd5'][j % 4], w, [x, y0 - 0.06, z0], [x + (r() - 0.5) * 0.12, y0 - 0.92 + r() * 0.1, z0 + 0.22 + r() * 0.1], 4, w * 0.6);
  }
  for (let i = 0; i < 9; i++) k.ball('#f2f7f7', 0.1 + r() * 0.12, -27.2 + (r() - 0.5) * 1.3, POND.level + 0.03, -65.4 - r() * 0.5, 1.4, 0.35, 1);
}

// ——— Nhà ga ———
const board = (name: string, roma: string, prev: string, next: string) => canvasTexture(1024, 420, (c, w, h) => {
  c.fillStyle = '#fbfaf6'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#e487a2'; c.fillRect(0, h * 0.66, w, h * 0.12); c.fillStyle = '#c9402f'; c.fillRect(w / 2 - 26, h * 0.66, 52, h * 0.12);
  c.fillStyle = '#1c2233'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `124px ${FONT.display}`; c.fillText(name, w / 2, h * 0.27); c.font = `700 44px ${FONT.body}`; c.fillText(roma, w / 2, h * 0.53);
  c.font = `700 40px ${FONT.body}`; c.textAlign = 'left'; c.fillText(`◀ ${prev}`, 36, h * 0.89); c.textAlign = 'right'; c.fillText(`${next} ▶`, w - 36, h * 0.89);
}, name + roma + prev + next);

/** Ga nhỏ không người: sân ga thấp, mái che gỗ, bảng tên ga, đường ray một chiều. */
export function station(k: Kit) {
  const P = PLATFORM, w = P.x1 - P.x0, zc = (P.z0 + P.z1) / 2, d = P.z1 - P.z0;
  k.box('#aaa598', w, P.y - 0.06, d, 0, 0, zc); k.box('#c6bfb0', w + 0.2, 0.1, d + 0.2, 0, P.y - 0.1, zc);
  const tile = rng(14);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 24; i++) k.box(['#b9b2a3', '#c4bdae', '#bfb7a7', '#cbc4b5'][Math.floor(tile() * 4)], 0.975, 0.014, 0.955, P.x0 + 0.5 + i, P.y, P.z0 + 0.55 + j * 0.98);
  for (let i = 0; i < 40; i++) k.box('#e2bf4c', 0.57, 0.03, 0.36, P.x0 + 0.3 + i * 0.6, P.y, P.z1 - 0.62);
  for (let i = 0; i < 5; i++) k.box(i % 2 ? '#b9b3a5' : '#c4bdae', 6.4, (P.y * (i + 1)) / 5, 0.33, 0, 0, P.z0 - 1.6 + 0.16 + i * 0.32);
  // Đường ray và đá ba lát
  k.box('#978e82', 340, 0.14, 3.4, 0, 0, P.rail);
  for (let x = -120; x <= 120; x += 0.95) k.box('#6a4d3a', 0.24, 0.08, 2.3, x, 0.12, P.rail);
  for (const s of [-0.62, 0.62]) k.box('#8a95a1', 340, 0.13, 0.08, 0, 0.2, P.rail + s);
  // Mái che phía tây: cột son nhạt, mái ngói, ghế dài
  k.at(-7.4, P.y, zc + 0.1, 0, () => {
    for (const x of [-3.2, 0, 3.2]) { k.box(WOOD_D, 0.16, 2.7, 0.16, x, 0, -1.3); k.box(WOOD_D, 0.16, 2.5, 0.16, x, 0, 1.1); k.box(WOOD_D, 0.12, 0.14, 3.4, x, 2.5, -0.1); }
    for (let i = 0; i < 13; i++) k.box(i % 2 ? '#93694a' : '#8a6145', 0.5, 1.15, 0.05, -3.05 + i * 0.508, 0.12, -1.3);
    T.irimoya(k, { kind: 'kirizuma', w: 8, d: 4.2, y: 2.72, h: 1.05, body: { w: 6.6, d: 2.6 }, reach: 0.1, lift: 0.1, sag: 0.3, s: 0.5, trim: WOOD, tile: '#59636b', rafter: 0.4, pitch: 0.36, rows: 4 });
    for (const x of [-1.6, 1.6]) { k.box(PLANK, 2.2, 0.07, 0.5, x, 0.42, -0.85); for (const e of [-0.85, 0.85]) k.box(WOOD_D, 0.08, 0.42, 0.4, x + e, 0, -0.85); }
    for (const x of [-1.6, 1.6]) k.lantern('#f6d9c0', 0.19, 0.4, x, 2.16, 0.2);
    k.block(6.8, 0.3, 0, -1.3, 4);
  });
  // Bảng tên ga hai mặt
  const tex = board('さくらでら', 'Sakuradera', 'かわぐちこ', 'とうきょうタワー');
  k.at(6.4, P.y, zc + 0.35, 0, () => {
    for (const s of [-1, 1]) k.box('#e7e5de', 0.1, 2.15, 0.1, s * 1.5);
    k.box('#e7e5de', 3.2, 1.32, 0.09, 0, 0.86, 0); k.box('#c9402f', 3.3, 0.08, 0.16, 0, 2.18, 0);
    k.sign(tex, 3.02, 1.24, 0, 1.52, 0.055); k.sign(tex, 3.02, 1.24, 0, 1.52, -0.055, Math.PI);
    k.lamp(0, 2.4, 0, 2.2);
  });
  k.block(3.3, 0.3, 6.4, zc + 0.35, 2);
  for (const x of [P.x0 + 0.1, P.x1 - 0.1]) fence(k, [x, P.z0], [x, P.z1], P.y);
  for (const s of [-1, 1]) fence(k, [s * 3.5, P.z0 + 0.05], [s * (P.x1 - 0.1), P.z0 + 0.05], P.y);
  // Bảng chỉ đường gỗ ở quảng trường
  k.at(7.4, 0, 74.6, -0.62, () => {
    for (const s of [-1, 1]) k.box(WOOD_D, 0.12, 2.3, 0.12, s * 0.95);
    k.box('#e2cfa6', 2.0, 1.15, 0.06, 0, 0.95, 0); for (let i = 0; i < 6; i++) k.boxr(i % 2 ? '#5f666c' : '#6b7278', 0.42, 0.05, 0.9, -1.05 + i * 0.42, 2.36, 0, 0.0, 0, 0);
    k.sign(signpost(), 1.9, 1.06, 0, 1.52, 0.035);
    k.lamp(0, 2.2, 0.4, 1.7);
  });
}
/** Bảng gỗ chào khách: tên chùa, hướng cổng, tháp, đài ngắm. */
const signpost = () => canvasTexture(640, 360, (c, w, h) => {
  c.fillStyle = '#ead9b4'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(130,90,50,.14)'; for (let i = 0; i < 9; i++) c.fillRect(0, i * 42 + 12, w, 3);
  c.fillStyle = '#2a1c16'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `92px ${FONT.display}`; c.fillText('桜寺', w * 0.27, h * 0.36);
  c.font = `700 38px ${FONT.body}`; c.fillText('さくらでら', w * 0.27, h * 0.66); c.strokeStyle = '#b93a27'; c.lineWidth = 5; c.beginPath(); c.moveTo(w * 0.52, h * 0.12); c.lineTo(w * 0.52, h * 0.88); c.stroke();
  c.textAlign = 'left'; c.font = `700 40px ${FONT.body}`; ['↑ 仁王門', '↑ 本堂', '↑ 五重塔', '↑ 展望台'].forEach((t, i) => c.fillText(t, w * 0.57, h * (0.2 + i * 0.2)));
}, '桜寺さくらでら仁王門本堂五重塔展望台↑');

/** Hàng rào gỗ thấp hai thanh, nối hai điểm trên mặt phẳng cao `y`. */
export function fence(k: Kit, a: [number, number], b: [number, number], y: number | ((x: number, z: number) => number), h = 0.95, color = WOOD) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.5)), Y = typeof y === 'number' ? () => y : y;
  const at = (i: number): [number, number, number] => { const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; return [x, Y(x, z), z]; };
  for (let i = 0; i <= n; i++) { const p = at(i); k.box(color, 0.12, h, 0.12, p[0], p[1] - 0.1, p[2]); k.box('#3a2a22', 0.14, 0.05, 0.14, p[0], p[1] + h - 0.1, p[2]); }
  for (let i = 0; i < n; i++) { const p = at(i), q = at(i + 1); for (const e of [0.42, 0.78]) k.rod(color, 0.04, [p[0], p[1] + h * e, p[2]], [q[0], q[1] + h * e, q[2]], 5); }
}
/** Hàng rào tre thấp 四つ目垣 dọc lối đi. */
export function bambooFence(k: Kit, pts: [number, number][], h = 0.72) {
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 0.62)), Y = height;
    for (let j = 0; j <= n; j++) { const x = ax + ((bx - ax) * j) / n, z = az + ((bz - az) * j) / n; k.cyl(j % 4 ? '#a9a55e' : '#6d5238', j % 4 ? 0.022 : 0.045, j % 4 ? 0.024 : 0.05, h + (j % 4 ? 0 : 0.08), x, Y(x, z) - 0.05, z, 5); }
    for (const e of [0.3, 0.62, 0.92]) k.rod('#b5b06a', 0.02, [ax, Y(ax, az) + h * e - 0.05, az], [bx, Y(bx, bz) + h * e - 0.05, bz], 5);
  }
}

// ——— Đèn hội hoa ———
/** Đèn giấy hồng 雪洞 trên cọc son: đèn của mùa hoa. Vẽ tại gốc cục bộ. */
export function bonbori(k: Kit, h = 1.55) {
  k.cyl(SHU, 0.035, 0.045, h, 0, 0, 0, 6);
  k.cyl(SHU_D, 0.17, 0.12, 0.05, 0, h, 0, 6);
  k.put(new THREE.CylinderGeometry(0.2, 0.15, 0.36, 6, 1), '#ffc9bb', 0, h + 0.23, 0, 0, 0, 0, 1, 1, 1, true);
  k.cyl(SHU_D, 0.06, 0.25, 0.1, 0, h + 0.41, 0, 6); k.ball(GOLD, 0.035, 0, h + 0.54, 0);
  k.lamp(0, h + 0.24, 0, 1.5);
}
/** Dây đèn lồng giấy trắng hồng 桜まつり mắc giữa hai cột. */
export function lanternString(k: Kit, a: [number, number, number], b: [number, number, number], n: number, sag = 0.55) {
  const at = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  for (let i = 0; i < 10; i++) k.rod('#3a3230', 0.012, at(i / 10), at((i + 1) / 10), 4);
  for (let i = 0; i < n; i++) { const p = at((i + 0.5) / n); k.lantern(i % 2 ? '#f7a9b4' : '#fbe9df', 0.17, 0.4, p[0], p[1] - 0.3, p[2]); }
}

// ——— Nhà nhỏ trong sân ———
/** Nhà rửa tay 手水舎: bốn cột gỗ, bể đá, rồng đồng phun nước, gáo tre. Gốc cục bộ, mặt trước +Z. */
export function chozuya(k: Kit) {
  k.box('#aaa496', 4.4, 0.14, 3.4); k.box('#bdb7a8', 4.1, 0.05, 3.1, 0, 0.14, 0);
  for (const x of [-1.6, 1.6]) for (const z of [-1.1, 1.1]) { k.box('#a29c8e', 0.36, 0.2, 0.36, x, 0.16, z); k.box(WOOD, 0.2, 2.3, 0.2, x, 0.3, z); }
  for (const z of [-1.1, 1.1]) { k.box(WOOD, 4, 0.2, 0.14, 0, 2.36, z); k.box(WOOD, 3.4, 0.12, 0.1, 0, 1.98, z); }
  for (const x of [-1.6, 1.6]) { k.box(WOOD, 0.14, 0.2, 2.9, x, 2.5, 0); k.box('#efe6d6', 0.05, 0.5, 1.9, x, 2.68, 0); }
  T.irimoya(k, { kind: 'kirizuma', w: 5, d: 4.2, y: 2.78, h: 1.35, body: { w: 3.2, d: 2.2 }, reach: 0.06, lift: 0.18, sag: 0.5, s: 0.55, trim: WOOD, tile: '#5a6a62', tileDark: '#3f4d46', rafter: 0.3, pitch: 0.3, rows: 5 });
  k.sign(textSign({ text: '洗心', bg: '#5b3f2d', fg: '#ecd9a6', w: 256, h: 120 }), 0.95, 0.44, 0, 2.2, 1.18);
  k.box('#8f8a7e', 2.3, 0.62, 1.05, 0, 0.19, 0); k.box('#9d978a', 2.4, 0.14, 1.15, 0, 0.78, 0); k.box('#6fa3a6', 2.06, 0.02, 0.82, 0, 0.915, 0);
  // Rồng đồng
  const g = '#54695a', gs = '#6f8874', p: [number, number, number][] = [[-1.02, 0.9, -0.2], [-1.12, 1.18, -0.05], [-1.0, 1.45, 0.05], [-0.78, 1.55, 0], [-0.58, 1.42, 0]];
  for (let i = 1; i < p.length; i++) k.rod(i % 2 ? g : gs, 0.09 - i * 0.008, p[i - 1], p[i], 7);
  k.ball(g, 0.12, -0.52, 1.42, 0, 1.5, 0.8, 0.9); for (const s of [-1, 1]) k.rod(gs, 0.018, [-0.6, 1.5, s * 0.05], [-0.82, 1.74, s * 0.14], 4); k.ball(GOLD, 0.025, -0.45, 1.48, 0.07); k.ball(GOLD, 0.025, -0.45, 1.48, -0.07);
  k.rod('#cfe6ea', 0.022, [-0.36, 1.38, 0], [-0.24, 0.92, 0], 5);
  for (const z of [-0.3, 0.3]) k.rod('#b8aa62', 0.022, [-0.1, 1.0, z], [1.1, 1.0, z], 5);
  for (let i = 0; i < 5; i++) { const x = 0.02 + i * 0.24; k.rod('#c8a468', 0.014, [x, 1.05, 0.62], [x, 1.03, -0.12], 4); k.cyl('#b98f55', 0.065, 0.06, 0.1, x, 0.97, -0.2, 8); }
  const r = rng(4); for (let i = 0; i < 26; i++) k.boxr(i % 3 ? '#f6cfd9' : '#fbe6ea', 0.05, 0.006, 0.035, (r() - 0.5) * 1.9, 0.93, (r() - 0.5) * 0.74, 0, r() * 6, 0);
  k.lantern('#f4e3c4', 0.2, 0.5, 1.0, 1.72, 1.1); k.lantern('#f4e3c4', 0.2, 0.5, -1.0, 1.72, 1.1);
  k.block(2.5, 1.3, 0, 0, 1.2); for (const x of [-1.6, 1.6]) for (const z of [-1.1, 1.1]) k.block(0.3, 0.3, x, z, 2.2);
}

/** Quầy bùa và ngự chu ấn 授与所, 6,4 × 4 m, quầy mở về +Z. */
export function charmOffice(k: Kit) {
  k.box('#aaa496', 7, 0.3, 4.6);
  k.box('#efe6d6', 6.2, 2.7, 3.6, 0, 0.3, -0.1); for (const x of [-3.1, -1.9, 1.9, 3.1]) for (const z of [-1.9, 1.7]) k.box(SHU, 0.2, 2.8, 0.2, x, 0.3, z);
  k.lit('#a5784c', 3.6, 1.45, 0.05, 0, 1.25, 1.7); for (let i = 0; i < 3; i++) k.box('#7a5236', 3.6, 0.05, 0.12, 0, 1.55 + i * 0.36, 1.74); for (let i = 0; i < 26; i++) k.box(['#e9ddc4', '#c9573f', '#e6b9c4', '#5f7fa8', '#d9b65a'][(i * 3) % 5], 0.1, 0.17, 0.04, -1.68 + (i % 13) * 0.28, 1.6 + Math.floor(i / 13) * 0.36, 1.78); for (const z of [1.76]) { k.box(SHU, 6.4, 0.2, 0.16, 0, 2.86, z); k.box(SHU, 6.4, 0.14, 0.14, 0, 1.06, z); }
  k.box('#8a5a3c', 3.9, 0.76, 0.6, 0, 0.3, 1.98); k.box('#b58a62', 4.1, 0.07, 0.8, 0, 1.06, 2.0);
  const r = rng(12), hue = ['#c92f3a', '#3b62a8', '#7a4a94', '#e9a0b2', '#3f8a5c', '#f2ead8', '#d9a03a'];
  for (let i = 0; i < 17; i++) for (let j = 0; j < 2; j++) { const x = -1.7 + i * 0.212; k.box(hue[(i * 3 + j * 2) % 7], 0.11, 0.15, 0.03, x, 1.13, 1.82 + j * 0.24); k.box('#f3e6b4', 0.05, 0.04, 0.035, x, 1.2, 1.82 + j * 0.24); }
  for (let i = 0; i < 12; i++) k.box(pick(hue, r), 0.09, 0.3, 0.02, -1.5 + i * 0.27, 2.33, 1.78);
  k.lit('#d6b482', 0.7, 0.9, 0.04, 2.5, 1.5, 1.72); for (const x of [2.38, 2.62]) k.box('#8a5a3c', 0.03, 0.9, 0.05, x, 1.5, 1.73);
  k.box('#7a5a40', 0.62, 1.5, 0.05, -2.5, 1.2, 1.78); k.sign(textSign({ text: '授与所', bg: '#ead9b6', fg: '#2a1c16', w: 160, h: 400, font: 'body', vertical: true }), 0.54, 1.4, -2.5, 1.95, 1.83);
  T.irimoya(k, { w: 8.4, d: 5.8, y: 3.25, h: 2.0, ridge: 5.2, body: { w: 6.2, d: 3.8 }, reach: 0.2, lift: 0.26, sag: 0.5, s: 0.62, tile: '#59616a', rafter: 0.34, pitch: 0.36, rows: 5 });
  for (const s of [-1, 1]) k.lantern('#e6492f', 0.24, 0.6, s * 2.55, 2.35, 2.1);
  k.block(6.6, 4.6, 0, 0.1, 5);
}

/** Thư viện 書院 phía sau vườn đá: vách giấy sáng đèn, hiên dài, mái ngói. Gốc cục bộ ở giữa hiên, vườn ở phía +Z. */
export function shoin(k: Kit, len: number) {
  const n = 9, w = len / n, z = -0.95;
  k.box('#e9dfcc', len, 2.7, 2.6, 0, 0, z - 1.35);
  for (let i = 0; i <= n; i++) k.box(WOOD_D, 0.14, 2.75, 0.14, -len / 2 + i * w, 0.2, z);
  k.put(new THREE.PlaneGeometry(len, 2.7).rotateX(Math.PI / 2), '#8a6a4c', 0, 2.68, z - 1.32); k.put(new THREE.PlaneGeometry(len, 2.7).rotateX(-Math.PI / 2), '#b7ab72', 0, 0.46, z - 1.32); // trần và chiếu tatami
  // Vách giấy là các tấm một mặt: camera lùi vào trong nhà vẫn nhìn xuyên ra vườn
  const sheet = (c: string, pw: number, ph: number, x: number, y: number, dz: number, glow = false) => k.put(new THREE.PlaneGeometry(pw, ph), c, x, y + ph / 2, z + dz, 0, 0, 0, 1, 1, 1, glow);
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (i + 0.5) * w;
    if (i % 4 === 2) { sheet('#cdbf9f', w - 0.16, 1.9, x, 0.5, 0.01); sheet('#7b9a6a', w - 0.4, 0.5, x, 0.6, 0.03); continue; }
    sheet('#fbeccb', w - 0.16, 1.86, x, 0.52, 0.01, true);
    for (let j = 1; j < 4; j++) sheet('#8d6a4b', 0.025, 1.86, x - w / 2 + (j * w) / 4, 0.52, 0.035);
    for (let j = 1; j < 5; j++) sheet('#8d6a4b', w - 0.16, 0.022, x, 0.52 + j * 0.372, 0.04);
    sheet('#a98663', w - 0.16, 0.32, x, 0.5, 0.05);
  }
  k.box(WOOD_D, len + 0.2, 0.16, 0.18, 0, 2.42, z); k.box('#efe6d6', len, 0.32, 0.08, 0, 2.56, z);
  for (let i = 0; i <= 3; i++) k.box(WOOD, 0.15, 2.3, 0.15, -len / 2 + 0.1 + (i * (len - 0.2)) / 3, 0.45, 0.72);
  k.box(WOOD, len + 0.6, 0.18, 0.16, 0, 2.62, 0.72);
  k.box('#9a7350', len + 0.3, 0.05, 1.8, 0, 2.83, -0.1); for (let i = 0; i <= 18; i++) k.box(WOOD_D, 0.07, 0.08, 1.7, -len / 2 + (i * len) / 18, 2.75, -0.1); // trần hiên
  k.at(0, 0, -1.2, 0, () => T.irimoya(k, { w: len + 2.2, d: 6.6, y: 2.92, h: 2.0, ridge: len - 2, body: { w: len, d: 3.84 }, reach: 0.1, lift: 0.22, sag: 0.45, s: 0.6, trim: WOOD, tile: '#58616a', rafter: 0.4, pitch: 0.42, rows: 5 }));
  k.block(len + 0.2, 2.8, 0, z - 1.35, 0.9); // thấp để camera lùi qua vách khi người chơi ngồi ngắm vườn
}

/** Bồn cây giữa sân: vành đá tròn và ghế gỗ vòng quanh gốc. */
export function treeRing(k: Kit) {
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; k.boxr(i % 2 ? '#a7a194' : '#b5afa1', 0.74, 0.34, 0.3, Math.sin(a) * 1.35, 0.13, Math.cos(a) * 1.35, 0, a, 0); }
  k.cyl('#7f9150', 1.28, 1.3, 0.2, 0, 0, 0, 14);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832; k.boxr(i % 2 ? '#a98663' : '#9f7c5a', 1.28, 0.06, 0.46, Math.sin(a) * 1.98, 0.46, Math.cos(a) * 1.98, 0, a, 0); if (i % 2) k.boxr(WOOD_D, 0.1, 0.42, 0.36, Math.sin(a + 0.314) * 1.95, 0.21, Math.cos(a + 0.314) * 1.95, 0, a + 0.314, 0); }
}
/** Cánh hoa rời rắc lên một mặt phẳng dựng sẵn. */
export function scatter(k: Kit, n: number, at: (r: Rand) => [number, number, number], seed = 1) {
  const r = rng(seed * 13 + 5), g = new THREE.CircleGeometry(0.038, 5).rotateX(-Math.PI / 2).scale(1, 1, 0.68);
  for (let i = 0; i < n; i++) { const [x, y, z] = at(r); k.put(g, pick(['#f7cdd8', '#fbe3e9', '#f3bccb'], r), x, y + 0.008, z, (r() - 0.5) * 0.3, r() * 6.28, (r() - 0.5) * 0.3, 0.8 + r() * 0.6); }
}

// ——— Sân tháp và đài ngắm ———
export function terraceEdge(k: Kit) {
  const Y = YARD;
  stoneWall(k, Y.x0 - 0.2, -42.1, Y.z1 + 0.1, TERRACE + 0.02, (x) => height(x, Y.z1 + 1.6), 1, 3); stoneWall(k, -37.9, Y.x1 + 0.2, Y.z1 + 0.1, TERRACE + 0.02, (x) => height(x, Y.z1 + 1.6), 1, 4);
  k.at(Y.x0, 0, (Y.z0 + Y.z1) / 2, -Math.PI / 2, () => stoneWall(k, -(Y.z1 - Y.z0) / 2, (Y.z1 - Y.z0) / 2, 0, TERRACE + 0.02, (x) => height(Y.x0 - 1.6, (Y.z0 + Y.z1) / 2 + x), 1, 5));
  const rail = (a: [number, number], b: [number, number]) => fence(k, a, b, TERRACE, 0.95, SHU);
  rail([Y.x0 + 0.3, Y.z1 - 0.25], [-42.2, Y.z1 - 0.25]); rail([-37.8, Y.z1 - 0.25], [Y.x1 - 0.3, Y.z1 - 0.25]); rail([Y.x0 + 0.3, Y.z1 - 0.25], [Y.x0 + 0.3, Y.z0 + 0.4]); rail([Y.x1 - 0.3, Y.z1 - 0.25], [Y.x1 - 0.3, -164]);
}
export function viewingDeck(k: Kit) {
  const P = PLATE, w = P.x1 - P.x0, xc = (P.x0 + P.x1) / 2, r = rng(8), rows = [P.z1, ...P.tier, P.z0];
  for (let i = 0; i < 3; i++) {
    const y = DECK + i * P.step, z0 = rows[i], z1 = rows[i + 1], n = Math.round((z0 - z1) / 0.21);
    for (let j = 0; j < n; j++) k.box(pick(['#a98663', '#9f7c5a', '#b08d6a', '#a5815f'], r), w, 0.07, 0.2, xc, y - 0.07, z0 - (j + 0.5) * ((z0 - z1) / n));
    if (i) k.box('#7d5f45', w, P.step - 0.05, 0.08, xc, y - P.step, z0 + 0.0);
    k.box(WOOD_D, w, 0.24, 0.16, xc, y - 0.32, z0 - 0.3); k.box(WOOD_D, w, 0.24, 0.16, xc, y - 0.32, z1 + 0.3);
  }
  // Cột chống kiểu Kiyomizu
  for (let i = 0; i <= 7; i++) for (const z of [P.z1 - 0.35, P.z1 - 3, P.z1 - 5.8]) {
    const x = P.x0 + 0.4 + (i * (w - 0.8)) / 7, y0 = height(x, z) - 0.4, top = DECK - 0.3;
    if (top - y0 < 0.5) continue;
    k.cyl(WOOD_D, 0.15, 0.17, top - y0, x, y0, z, 8);
    if (i < 7 && z > P.z1 - 1) { const x2 = P.x0 + 0.4 + ((i + 1) * (w - 0.8)) / 7; k.box(WOOD, x2 - x, 0.18, 0.1, (x + x2) / 2, top - 1.3, z); k.rod(WOOD, 0.05, [x, top - 1.3, z], [x2, top - 0.1, z], 5); }
  }
  const rail = (a: [number, number], b: [number, number], y: number) => fence(k, a, b, y, 1.05, WOOD);
  rail([P.x0 + 0.1, P.z1 - 0.1], [SKYSTAIR.x - 1.25, P.z1 - 0.1], DECK);
  for (const x of [P.x0 + 0.1, P.x1 - 0.1]) for (let i = 0; i < 3; i++) rail([x, rows[i] - 0.1], [x, rows[i + 1] + 0.1], DECK + i * P.step);
  rail([P.x0 + 0.1, P.z0 + 0.1], [P.x1 - 0.1, P.z0 + 0.1], DECK + 2 * P.step);
  for (const x of [-38, -31]) { k.box(PLANK, 2.6, 0.08, 0.46, x, DECK + 0.4 + 0.42, P.tier[1] + 0.6); for (const e of [-1, 1]) k.box(WOOD_D, 0.1, 0.42, 0.38, x + e, DECK + 0.4, P.tier[1] + 0.6); k.block(2.7, 0.5, x, P.tier[1] + 0.6, DECK + 1); }
  k.at(P.x0 + 0.9, DECK, P.z1 - 0.9, Math.PI * 0.75, () => { k.box(WOOD_D, 0.1, 0.95, 0.1); k.boxr('#e6d6b0', 1.1, 0.05, 0.62, 0, 1.0, 0.05, 0.5); });
}

/** Đôi đèn đá đứng đối nhau, cách tim lối đi `gap` mét. */
export function lanternPair(k: Kit, x: number, y: number, z: number, gap: number, seed: number) {
  for (const s of [-1, 1]) k.at(x + s * gap, y, z, (s * Math.PI) / 2, () => T.stoneLantern(k, 'kasuga', { seed: seed + s, pool: false }));
}
