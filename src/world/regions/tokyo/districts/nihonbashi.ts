import * as THREE from 'three';
import { canvasTexture, face, write, type Kit } from '../../../kit';
import type { Site } from '.';

/*
 * Cầu Nihonbashi (日本橋), cầu đá hai nhịp năm 1911, dài 49 m, rộng 27 m. Đây là khu mẫu: các khu khác làm theo cách này.
 * Mọi số đo viết trong hệ trục của cầu: a ngang cầu (dương là phía đông), v dọc cầu (dương là phía nam), gốc là cột mốc 0 km.
 */
const RY = -0.197, C = Math.cos(RY), S = Math.sin(RY);
/** Hai đầu cầu, mép lòng đường, mép ngoài mặt cầu, trụ giữa sông. */
const V0 = -22, V1 = 24, ROAD = 9.6, EDGE = 13.4, MID = 1;
const GRANITE = ['#b9b1a2', '#aea595', '#c4bcac', '#b3ab9d', '#a79e8f'], PALE = '#cbc3b3', DARK = '#8d8577', BRONZE = '#56614f', PATINA = '#6c7a63', GOLD = '#a08a4c', INK = '#3b4238';
const rnd = (a: number, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

export default function nihonbashi(site: Site) {
  const k = site.kit, sea = 0.2 - site.y, ground = (a: number, v: number) => site.ground(a * C + v * S, -a * S + v * C);
  const ends = [-EDGE, -ROAD, 0, ROAD, EDGE].map((a) => [a, ground(a, V0), ground(a, V1)] as const);
  /** Mặt cầu vồng nhẹ, hai đầu khớp với mặt đường trên bờ. */
  const road = (a: number, v: number) => { const t = (v - V0) / (V1 - V0); let i = 1; while (i < ends.length - 1 && a > ends[i][0]) i++; const p = ends[i - 1], q = ends[i], u = Math.max(0, Math.min(1, (a - p[0]) / (q[0] - p[0]))), n = p[1] + (q[1] - p[1]) * u, s = p[2] + (q[2] - p[2]) * u; return n + (s - n) * t + 0.035 + 2.6 * t * (1 - t); };
  const kerb = (v: number) => 0.15 * Math.max(0, Math.min(1, Math.min(v - V0, V1 - v) / 1.6)), top = (a: number, v: number) => road(a, v) + (Math.abs(a) > ROAD ? kerb(v) : 0);

  site.floor((x, z) => { const a = x * C - z * S, v = x * S + z * C; return Math.abs(a) > EDGE || v < V0 || v > V1 ? null : top(a, v); });
  for (const a of [-11, -4, 4, 11]) site.path(a * C + (V0 - 3) * S, -a * S + (V0 - 3) * C, a * C + (V1 + 3) * S, -a * S + (V1 + 3) * C);

  const root = new THREE.Group(); root.rotation.y = RY; k.group.add(root);
  /** Tấm có hình: biển tên, tấm đồng. */
  const panel = (tex: THREE.Texture, w: number, h: number, a: number, y: number, v: number, ry: number, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })); m.position.set(a, y, v); m.rotation.set(rx, ry, 0, 'YXZ'); m.receiveShadow = true; root.add(m); };

  k.at(0, 0, 0, RY, () => {
    surface(k, road, top); body(k, top, sea); for (const s of [-1, 1]) rail(k, s, top);
    for (const s of [-1, 1]) {
      // Trụ giữa cầu: hai kỳ lân có cánh ngồi tựa lưng vào cột đèn
      const x = s * (EDGE - 0.35), y = top(x, MID); k.at(x, y, MID, 0, () => { obelisk(k); for (const d of [0, Math.PI]) k.at(0, 1.18, 0, d, () => k.at(0, 0, 1.3, 0, () => beast(k, true), 1.12)); k.block(1.9, 5, 0, 0, 7); });
      // Bốn trụ đầu cầu: sư tử giữ huy hiệu thành phố
      for (const [v, d] of [[V0 + 0.9, Math.PI], [V1 - 0.9, 0]]) { const h = top(x, v); k.at(x, h, v, d, () => { gatepost(k); k.at(0, 3.05, -0.1, 0, () => beast(k, false), 1.05); k.block(1.9, 1.9, 0, 0, 5); }); const kana = s * (d ? 1 : -1) > 0; panel(plate(kana ? 'にほんばし' : '日本橋'), 0.82, 1.75, x, h + 1.62, v + (d ? -0.7 : 0.7), d); }
      if (!site.lite) for (const v of [-10.4, 12.4]) { const h = top(x, v); k.at(x, h, v, 0, () => { lamppost(k); k.block(0.9, 0.9, 0, 0, 4); }); }
      k.block(0.7, V1 - V0, s * (EDGE - 0.25), (V0 + V1) / 2, top(0, MID) + 1.15);
    }
    // Góc tây bắc: cột mốc cũ của thành phố và bản sao tấm đồng
    k.at(-15.4, ground(-15.4, -26), -26, 0, () => { k.cyl(DARK, 1.15, 1.25, 0.3, 0, 0, 0, 8); k.cyl(BRONZE, 0.24, 0.32, 0.9, 0, 0.3, 0, 8); k.cyl(BRONZE, 0.11, 0.17, 3.6, 0, 1.2, 0, 8); for (const s of [-1, 1]) { k.rod(BRONZE, 0.045, [0, 4.2, 0], [s * 0.75, 4.45, 0]); globe(k, s * 0.75, 4.22, 0, 0.17); } k.ball(GOLD, 0.16, 0, 4.95, 0); k.block(1.7, 1.7, 0, 0, 3); });
    const y = ground(-15.2, -29.2); k.at(-15.2, y, -29.2, 0, () => { k.box(PALE, 1.5, 0.75, 1.1); k.block(1.5, 1.1, 0, 0, 0.8); }); panel(marker(), 0.86, 0.86, -15.2, y + 0.765, -29.2, 0, -Math.PI / 2);
  });
  // Cột mốc 0 km: mọi quốc lộ của Nhật tính khoảng cách từ tấm đồng này
  panel(marker(), 0.62, 0.62, 0, top(0, 0) + 0.012, 0, 0, -Math.PI / 2);
  // Biển tên cầu gắn trên thành đường cao tốc chạy phía trên
  panel(girder(), 6.6, 1.65, 0, 21.55 - site.y, -13.62, Math.PI); panel(girder(), 6.6, 1.65, 0, 18.55 - site.y, 17.75, 0);
}

/** Lòng đường và vỉa hè lát đá: một lưới ô, mỗi ô một sắc hơi khác nhau; vạch sơn là những cột ô rất hẹp. */
function surface(k: Kit, road: (a: number, v: number) => number, top: (a: number, v: number) => number) {
  const pos: number[] = [], col: number[] = [], c = new THREE.Color(), quad = (a0: number, a1: number, v0: number, v1: number, y: (a: number, v: number) => number, tone: string, k2: number) => { c.set(tone).multiplyScalar(k2); for (const [a, v] of [[a0, v0], [a0, v1], [a1, v0], [a1, v0], [a0, v1], [a1, v1]]) { pos.push(a, y(a, v), v); col.push(c.r, c.g, c.b); } };
  const half = [0, 0.08, 1.1, 2.2, 3.4, 4.57, 4.72, 5.8, 7, 8.1, 9.15, 9.3, ROAD], cols = [...half.slice(1).reverse().map((a) => -a), ...half.slice(1)];
  for (let i = 1; i < cols.length; i++) for (let v = V0; v < V1; v++) { const a = (cols[i] + cols[i - 1]) / 2, m = Math.abs(a), line = m < 0.08 ? Math.abs(v + 0.5) > 1.6 && '#d9a23c' : m > 4.57 && m < 4.72 ? (v + 40) % 8 < 4 && '#dedcd2' : m > 9.15 && m < 9.3 && '#dedcd2'; quad(cols[i - 1], cols[i], v, v + 1, road, line || '#6b6965', line ? 1 : 0.92 + 0.16 * rnd(i, v)); }
  const W = (EDGE - ROAD) / 4; for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) for (let v = V0; v < V1; v++) { const a = s * (ROAD + W * i), b = s * (ROAD + W * (i + 1)); quad(Math.min(a, b), Math.max(a, b), v, v + 1, (q, w) => top(q + (Math.abs(q) <= ROAD ? s * 0.01 : 0), w), GRANITE[Math.floor(rnd(i * s + 7, v) * 5)], 0.96 + 0.08 * rnd(v, i)); }
    // Bó vỉa
    for (let v = V0; v < V1; v++) { c.set(PALE); const x = s * ROAD, p = [[v, road(x, v)], [v + 1, road(x, v + 1)], [v, top(x + s * 0.01, v)], [v + 1, top(x + s * 0.01, v + 1)]]; for (const i of s > 0 ? [0, 1, 2, 2, 1, 3] : [0, 2, 1, 1, 2, 3]) { pos.push(x, p[i][1], p[i][0]); col.push(c.r, c.g, c.b); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); k.put(g, null);
}

/** Thân cầu: hai vòm đá, trụ giữa có mũi rẽ nước, mặt bên ốp đá từng hàng. */
function body(k: Kit, top: (a: number, v: number) => number, sea: number) {
  const spring = sea + 0.25, arches = [[-19.6, MID - 1.5], [MID + 1.5, 21.6]].map(([a, b]) => { const c = (a + b) / 2, r = (b - a) / 2; return { c, r, rise: top(0, c) - 0.95 - spring }; });
  const soffit = (v: number) => { for (const { c, r, rise } of arches) if (Math.abs(v - c) < r) return spring + rise * Math.sqrt(1 - ((v - c) / r) ** 2); return sea - 1.6; };
  const N = 92, D = (V1 - V0) / N; for (let i = 0; i < N; i++) {
    const v = V0 + D * (i + 0.5), lo = Math.max(soffit(v - D / 2), soffit(v + D / 2)), hi = Math.min(top(-EDGE, v), top(0, v), top(EDGE, v)) - 0.24; k.box(DARK, EDGE * 2 - 0.4, hi - lo, D, 0, lo, v);
    if (i % 2) continue; for (const s of [-1, 1]) { const edge = top(s * EDGE, v) - 0.3, base = Math.min(soffit(v - D / 2), soffit(v + D * 1.5)); for (let row = 0; row < 12; row++) { const y0 = Math.max(base, sea - 1.2 + row * 0.55), y1 = Math.min(edge, sea - 1.2 + (row + 1) * 0.55 - 0.03); if (y1 - y0 > 0.04) k.box(GRANITE[Math.floor(rnd(row + (row % 2 ? 40 : 0), Math.floor((i + (row % 2) * 2) / 4) + s * 50) * 5)], 0.24, y1 - y0, D * 2 - ((i / 2 + (row % 2)) % 2 ? 0.03 : 0), s * (EDGE - 0.12), y0, v + D / 2); } }
  }
  for (const s of [-1, 1]) {
    // Đá vòm, đá khoá vòm mang mặt nạ đồng, gờ chạy dọc mép cầu
    for (const { c, r, rise } of arches) for (let i = 0; i < 25; i++) { const t = Math.PI * ((i + 0.5) / 25), z = c - Math.cos(t) * (r + 0.22), y = spring + Math.sin(t) * (rise + 0.26), dz = Math.sin(t) * r, dy = Math.cos(t) * rise, l = (Math.hypot(dz, dy) * Math.PI) / 25; if (i === 12) { k.box(PALE, 0.5, 0.95, 0.8, s * EDGE, y - 0.42, z); k.ball(BRONZE, 0.3, s * (EDGE + 0.24), y + 0.05, z, 0.5, 1, 1); } else k.boxr(i % 2 ? PALE : GRANITE[2], 0.34, 0.6, l + 0.02, s * EDGE, y, z, -Math.atan2(dy, dz)); }
    for (let v = V0; v < V1; v += 2) { const a = top(s * EDGE, v), b = top(s * EDGE, v + 2); k.boxr(PALE, 0.62, 0.3, Math.hypot(2, b - a) + 0.01, s * (EDGE + 0.05), (a + b) / 2 - 0.16, v + 1, -Math.atan2(b - a, 2)); }
    k.at(s * EDGE, 0, MID, 0, () => { k.cyl(GRANITE[1], 1.45, 1.6, 2.2, 0, sea - 1.4, 0, 12); k.cyl(PALE, 0.3, 1.5, 0.7, 0, sea + 0.8, 0, 12); });
  }
}

/** Lan can đá: bệ, con tiện, tay vịn, trụ nhỏ. */
function rail(k: Kit, s: number, top: (a: number, v: number) => number) {
  const x = s * (EDGE - 0.25), P = 2.3; for (let v = V0 + 1.9; v < V1 - 2; v += P) {
    const w = Math.min(P, V1 - 1.9 - v), a = top(x, v), b = top(x, v + w), y = (a + b) / 2, rx = -Math.atan2(b - a, w), l = Math.hypot(w, b - a) + 0.01; k.boxr(GRANITE[1], 0.46, 0.24, l, x, y + 0.12, v + w / 2, rx); k.boxr(PALE, 0.44, 0.17, l, x, y + 1.02, v + w / 2, rx);
    k.box(GRANITE[2], 0.5, 1.2, 0.42, x, a, v); k.box(PALE, 0.58, 0.1, 0.5, x, a + 1.2, v); for (let i = 1; i < 6; i++) { const u = v + 0.1 + ((w - 0.1) * i) / 6, h = top(x, u); k.box(GRANITE[i % 5], 0.2, 0.72, 0.17, x, h + 0.23, u); }
  }
}
function gatepost(k: Kit) { k.box(GRANITE[4], 1.85, 0.5, 1.85); k.box(GRANITE[2], 1.4, 2.2, 1.4, 0, 0.5, 0); k.box(PALE, 1.62, 0.16, 1.62, 0, 2.7, 0); k.box(GRANITE[0], 1.45, 0.2, 1.5, 0, 2.86, 0); }
/** Bóng đèn thuỷ tinh có quầng sáng ban đêm. */
function globe(k: Kit, x: number, y: number, z: number, r: number) { k.put(new THREE.IcosahedronGeometry(r, 2), '#ffeac0', x, y, z, 0, 0, 0, 1, 1, 1, true); k.cyl(BRONZE, r * 0.45, r * 0.7, r * 0.6, x, y - r * 1.4, z, 8); k.cyl(BRONZE, 0.01, r * 0.4, r * 0.7, x, y + r * 0.9, z, 6); k.lamp(x, y, z, r * 8); }
function obelisk(k: Kit) {
  k.box(GRANITE[4], 1.75, 0.55, 4.9); k.box(GRANITE[2], 1.5, 0.5, 4.5, 0, 0.55, 0); k.box(PALE, 1.66, 0.14, 4.7, 0, 1.05, 0); k.put(new THREE.CylinderGeometry(0.56, 0.86, 4.6, 4).rotateY(Math.PI / 4), GRANITE[0], 0, 3.45, 0); k.box(BRONZE, 0.98, 0.3, 0.98, 0, 5.6, 0); k.cyl(BRONZE, 0.1, 0.26, 1.5, 0, 5.9, 0, 8);
  globe(k, 0, 7.75, 0, 0.27); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, x = Math.sin(a) * 0.78, z = Math.cos(a) * 0.78; k.rod(BRONZE, 0.055, [x * 0.2, 6.25, z * 0.2], [x, 6.5, z]); globe(k, x, 6.86, z, 0.21); }
  for (const s of [-1, 1]) k.put(new THREE.CylinderGeometry(0.4, 0.4, 0.07, 18).rotateZ(Math.PI / 2), GOLD, s * 0.68, 2.7, 0);
}
function lamppost(k: Kit) { k.box(GRANITE[2], 0.8, 1.35, 0.8); k.box(PALE, 0.92, 0.12, 0.92, 0, 1.35, 0); k.cyl(BRONZE, 0.2, 0.3, 0.5, 0, 1.47, 0, 8); k.cyl(BRONZE, 0.08, 0.13, 2, 0, 1.97, 0, 8); globe(k, 0, 4.35, 0, 0.21); for (const s of [-1, 1]) { k.rod(BRONZE, 0.045, [0, 3.5, 0], [0, 3.75, s * 0.55]); globe(k, 0, 4.05, s * 0.55, 0.17); } }

/** Linh thú bằng đồng ngồi, nhìn về +z, cao khoảng 1,9 m. Có cánh là kỳ lân ở giữa cầu, không cánh là sư tử ôm huy hiệu ở đầu cầu. */
function beast(k: Kit, wings: boolean) {
  const b = BRONZE, p = PATINA; k.box(INK, 1.02, 0.12, 1.5, 0, 0, 0);
  k.ball(b, 0.44, 0, 0.5, -0.32, 0.98, 0.95, 1.12, 2); for (const s of [-1, 1]) { k.ball(p, 0.3, s * 0.3, 0.42, -0.18, 0.7, 1.05, 1.25, 2); k.ball(b, 0.15, s * 0.32, 0.2, 0.2, 0.9, 0.7, 1.4); }
  k.ball(p, 0.4, 0, 0.98, 0.06, 0.92, 1.35, 0.88, 2); for (const s of [-1, 1]) { const lift = !wings && s > 0; k.rod(b, 0.12, [s * 0.22, 1, 0.2], lift ? [0.24, 0.62, 0.52] : [s * 0.24, 0.22, 0.42], 7, 0.15); k.ball(b, 0.14, lift ? 0.24 : s * 0.24, lift ? 0.6 : 0.19, lift ? 0.56 : 0.5, 1, 0.7, 1.35); }
  k.rod(p, 0.27, [0, 1.2, 0.08], [0, 1.62, 0.24], 9, 0.23); k.ball(b, 0.27, 0, 1.76, 0.32, 0.95, 0.95, 1.05, 2); k.ball(p, 0.18, 0, 1.7, 0.56, 0.95, 0.62, 1.15, 2); k.boxr(INK, 0.24, 0.05, 0.22, 0, 1.6, 0.57, 0.12); k.ball(b, 0.15, 0, 1.54, 0.5, 0.9, 0.45, 1.1); k.ball(INK, 0.05, 0, 1.78, 0.75, 1.3, 0.8, 0.8);
  for (const s of [-1, 1]) { k.ball(GOLD, 0.045, s * 0.12, 1.84, 0.54); k.boxr(b, 0.12, 0.05, 0.1, s * 0.12, 1.91, 0.52, 0.3, 0, s * -0.4); k.boxr(b, 0.06, 0.2, 0.14, s * 0.24, 1.94, 0.22, -0.4, 0, s * -0.5); }
  if (wings) {
    for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) k.boxr(i % 2 ? p : b, 0.045, 0.95 - i * 0.09, 0.17, s * (0.4 + i * 0.05), 1.42 - i * 0.12, -0.22 - i * 0.075, -0.55 - i * 0.2, 0, s * -(0.34 + i * 0.05)); k.rod(b, 0.03, [s * 0.1, 1.98, 0.3], [s * 0.2, 2.32, 0.02], 5, 0.012); k.rod(p, 0.018, [s * 0.12, 1.66, 0.68], [s * 0.34, 1.5, 0.78], 4, 0.008); }
    for (let i = 0; i < 6; i++) k.boxr(p, 0.05, 0.3 - i * 0.02, 0.17, 0, 1.98 - i * 0.2, 0.08 - i * 0.075, -0.75 - i * 0.12); k.rod(p, 0.07, [0, 0.5, -0.72], [0, 1.25, -0.92], 6, 0.03); k.ball(b, 0.13, 0, 1.3, -0.92, 0.6, 1.5, 0.9);
  } else {
    for (let r = 0; r < 2; r++) for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2 + r * 0.28, q = 0.27 + r * 0.05; k.ball(i % 2 ? p : b, 0.115, Math.sin(a) * q, 1.74 + Math.cos(a) * q, 0.24 - r * 0.15, 1, 1, 0.9); } k.ball(b, 0.36, 0, 1.4, 0.02, 1, 1.05, 0.8, 1); k.rod(p, 0.07, [0, 0.45, -0.74], [0, 1, -0.95], 6, 0.05); k.ball(b, 0.17, 0, 1.1, -0.95, 0.8, 1.3, 0.8);
    k.put(new THREE.CylinderGeometry(0.36, 0.36, 0.07, 20).rotateX(Math.PI / 2 - 0.25), GOLD, 0.14, 0.5, 0.62); k.put(new THREE.CylinderGeometry(0.27, 0.27, 0.08, 6).rotateX(Math.PI / 2 - 0.25), INK, 0.14, 0.5, 0.63);
  }
}

const bronze = (c: CanvasRenderingContext2D, w: number, h: number) => { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#6f6a4c'); g.addColorStop(0.5, '#8b8259'); g.addColorStop(1, '#5c5a43'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.strokeStyle = '#c9b877'; c.lineWidth = Math.min(w, h) * 0.035; const m = c.lineWidth * 1.4; c.strokeRect(m, m, w - m * 2, h - m * 2); c.textAlign = 'center'; c.textBaseline = 'middle'; };
const column = (c: CanvasRenderingContext2D, text: string, x: number, y0: number, y1: number, size: number) => [...text].forEach((ch, i, l) => write(c, face('display'), size, ch, x, y0 + ((y1 - y0) * (i + 0.5)) / l.length));
/** Biển đồng trên trụ đầu cầu. */
const plate = (text: string) => canvasTexture(256, 546, (c, w, h) => { bronze(c, w, h); c.fillStyle = '#f0e2ab'; column(c, text, w / 2, 40, h - 40, text.length > 3 ? 92 : 148); }, text);
/** Tấm đồng 日本国道路元標. */
const marker = () => canvasTexture(512, 512, (c, w, h) => { bronze(c, w, h); c.strokeStyle = 'rgba(40,38,26,.55)'; c.lineWidth = 5; for (let i = 0; i < 4; i++) { c.save(); c.translate(w / 2, h / 2); c.rotate((i * Math.PI) / 2); c.beginPath(); c.arc(-w / 2 + 40, -h / 2 + 40, 34, 0, Math.PI / 2); c.stroke(); c.restore(); } c.fillStyle = '#2b2a1f'; column(c, '日本国', w * 0.68, 62, h - 62, 122); column(c, '道路元標', w * 0.32, 52, h - 52, 98); }, '日本国道路元標');
const girder = () => canvasTexture(1024, 256, (c, w, h) => { bronze(c, w, h); c.fillStyle = '#f4e7b4'; [...'日本橋'].forEach((ch, i) => write(c, face('display'), 176, ch, w * (0.24 + i * 0.26), h * 0.53)); }, '日本橋');
