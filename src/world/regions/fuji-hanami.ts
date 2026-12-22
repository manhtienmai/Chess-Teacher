import * as THREE from 'three';
import { lerp, rng } from '../../core/math';
import { shared, textSign, type Color, type Kit } from '../kit';
import * as P from '../props';
import { height, sakuraWalk, shore, WINDOWS } from './fuji-layout';

/* Không khí mùa hoa: cờ hội, bạt hanami, quầy yakisoba, cờ cá chép, thuyền đầy cánh hoa, chân máy ảnh. */
const WOOD = '#8a6a4b', DARK = '#2c2726', BEAM = '#4d3528';

export interface Flag { x: number; z: number; y: number; ry: number }
/** Cờ phướn hai mặt: mặt nào cũng đọc đúng chiều. Mọi lá cùng chữ chung một lưới, vải lay cùng nhịp nên hai mặt không xuyên nhau. */
export function nobori(k: Kit, list: Flag[], { text, bg, fg, h = 3.3, w = 0.66 }: { text: string; bg: string; fg: string; h?: number; w?: number }) {
  const pos: number[] = [], uv: number[] = [], out: number[] = [], idx: number[] = [], L = h - 1.05, rows = 7, cols = 3, v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const f of list) {
    k.at(f.x, f.y, f.z, f.ry, () => { k.box('#8d8a83', 0.32, 0.12, 0.32); k.cyl('#dcd0b0', 0.02, 0.028, h, 0, 0.1, 0, 6); k.rod('#dcd0b0', 0.012, [-0.05, h - 0.02, 0], [w + 0.1, h, 0], 5); });
    for (const side of [1, -1]) {
      const base = pos.length / 3;
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const u = i / cols; v.set(0.05 + u * w, h - 0.08 - (j / rows) * L, side * 0.006).applyAxisAngle(up, f.ry); pos.push(v.x + f.x, v.y + f.y, v.z + f.z); uv.push(side > 0 ? u : 1 - u, 1 - j / rows); out.push(Math.sin(f.ry), Math.cos(f.ry), u); if (i < cols && j < rows) { const a = base + j * (cols + 1) + i, b = a + cols + 1; if (side > 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); } }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 3)); g.setIndex(idx); g.computeVertexNormals();
  const map = textSign({ text, bg, fg, vertical: true, w: 128, h: Math.round((128 * L) / w), size: 0.8 }), m = new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map });
  m.customProgramCacheKey = () => 'fuji-nobori';
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time; s.uniforms.uGlow = shared.glow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aOut; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fl=(sin(uTime*2.1+position.y*2.6+position.x)*.05+sin(uTime*3.7+position.y*5.+position.z)*.022+.05*sin(uTime*.6+position.x))*aOut.z; transformed+=vec3(aOut.x,0.,aOut.y)*fl;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=.1+uGlow*.2;');
  };
  const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.name = 'cờ'; k.group.add(mesh);
}

/** Bạt trải ngắm hoa: hộp cơm, chai trà, đệm ngồi, giày xếp ngoài mép bạt. */
export function sheet(k: Kit, w: number, d: number, seed: number, a: Color = '#3f7fb8', b: Color = '#6aa3d2') {
  const r = rng(seed);
  k.box(a, w, 0.035, d, 0, 0.03, 0); for (const u of [-0.3, 0.3]) { k.box(b, 0.22, 0.037, d, u * w, 0.03, 0); k.box(b, w, 0.038, 0.22, 0, 0.03, u * d); }
  for (const [x, z] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) k.ball('#8f8b82', 0.1, x * (w / 2 - 0.14), 0.09, z * (d / 2 - 0.14), 1, 0.7, 1, 0);
  // Hộp cơm nhiều tầng mở nắp
  k.at(-0.15, 0.07, 0.05, r() * 0.8, () => { for (const [x, z] of [[-0.24, 0], [0.24, 0.04]]) { k.box('#1f1c22', 0.44, 0.13, 0.44, x, 0, z); k.box('#c8321f', 0.39, 0.012, 0.39, x, 0.126, z); for (let i = 0; i < 9; i++) k.ball(['#f7f2e4', '#f19a7b', '#8fb655', '#f2c94c', '#e76f61'][(i * 3 + seed) % 5], 0.055, x - 0.12 + (i % 3) * 0.12, 0.155, z - 0.12 + Math.floor(i / 3) * 0.12, 1, 0.75, 1, 0); } });
  for (let i = 0; i < 3; i++) { const x = 0.55 + (i % 2) * 0.2, z = -0.3 + i * 0.27; k.cyl(['#5f9a6a', '#d8a13f', '#efe9dc'][i], 0.045, 0.05, 0.2, x, 0.07, z, 8); k.cyl('#f7f3ea', 0.02, 0.025, 0.05, x, 0.27, z, 6); }
  for (let i = 0; i < 4; i++) k.box(['#e98fa8', '#f2d9a0', '#a9c7df', '#c9b2d8'][(i + seed) % 4], 0.42, 0.06, 0.42, (i % 2 ? 1 : -1) * (w / 2 - 0.42), 0.065, (i < 2 ? 1 : -1) * (d / 2 - 0.42), r() * 0.5);
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.box(['#8a5f3e', '#efeae0', '#35466e'][i], 0.09, 0.07, 0.22, -w / 2 + 0.5 + i * 0.42 + s * 0.06, 0.02, d / 2 + 0.24 + (i % 2) * 0.05, r() * 0.3);
}

/** Quầy yakisoba mái vải sọc đỏ trắng. Mặt bán hướng +Z. Trả về chỗ bốc khói (toạ độ của quầy). */
export function yakisoba(k: Kit) {
  const W = 3, D = 2;
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box('#cfcabd', 0.08, z > 0 ? 2.35 : 2.6, 0.08, x * (W / 2), 0, z * (D / 2));
  for (let i = 0; i < 10; i++) { const x = -W / 2 - 0.15 + ((i + 0.5) * (W + 0.3)) / 10, c = i % 2 ? '#fbf7ee' : '#d6402f'; k.boxr(c, (W + 0.3) / 10, 0.05, D + 0.7, x, 2.52, 0, 0.13); k.box(c, (W + 0.3) / 10, 0.3, 0.04, x, 2.06, D / 2 + 0.34); }
  k.box('#d6402f', W, 0.86, 0.1, 0, 0, D / 2); k.box('#fbf7ee', W, 0.16, 0.11, 0, 0.62, D / 2); k.box('#b58a62', W + 0.1, 0.06, 0.8, 0, 0.88, D / 2 - 0.3); k.box('#e7ddc8', W, 1.9, 0.05, 0, 0.3, -D / 2);
  for (const s of [-1, 1]) k.box('#e7ddc8', 0.05, 0.9, D, s * (W / 2), 0, 0);
  // Vỉ sắt đầy mì xào, bột đang nướng, chồng hộp
  k.box('#3a3a3e', 1.3, 0.08, 0.62, -0.35, 0.94, 0.68); const r = rng(4); for (let i = 0; i < 26; i++) k.put(new THREE.TorusGeometry(0.07 + r() * 0.05, 0.016, 4, 8), ['#a8662f', '#c07f3e', '#8f5427'][i % 3], -0.35 + (r() - 0.5) * 1.0, 1.05 + r() * 0.06, 0.68 + (r() - 0.5) * 0.4, r() * 3, r() * 3, 0); for (let i = 0; i < 9; i++) k.ball(['#8fb655', '#e2574c', '#f4e3b8'][i % 3], 0.03, -0.35 + (r() - 0.5) * 0.9, 1.13, 0.68 + (r() - 0.5) * 0.36, 1, 0.6, 1, 0);
  for (let i = 0; i < 5; i++) { k.box('#f7f3e6', 0.24, 0.05, 0.17, 0.72 + (i % 2) * 0.3, 0.94 + Math.floor(i / 2) * 0.06, 0.72); } k.cyl('#c8321f', 0.045, 0.055, 0.2, 1.3, 0.94, 0.5, 8); k.cyl('#f2c94c', 0.045, 0.055, 0.2, 1.18, 0.94, 0.42, 8);
  k.sign(textSign({ text: 'やきそば', bg: '#fff5dc', fg: '#c8321f', w: 640, h: 128, size: 0.74 }), 2.5, 0.5, 0, 2.86, D / 2 + 0.2, 0, -0.08); k.box(BEAM, 2.62, 0.62, 0.05, 0, 2.55, D / 2 + 0.16);
  // Sau quầy: thùng đá, két nước, bình ga, để mặt lưng cũng có chuyện để nhìn
  for (let i = 0; i < 6; i++) k.box(i % 2 ? '#d6402f' : '#fbf7ee', W / 6, 0.42, 0.03, -W / 2 + ((i + 0.5) * W) / 6, 0.3, -D / 2 - 0.045);
  k.box('#3f7fb8', 0.8, 0.44, 0.5, -0.9, 0, -D / 2 - 0.42); k.box('#f4f2ec', 0.84, 0.1, 0.54, -0.9, 0.44, -D / 2 - 0.42); for (let i = 0; i < 3; i++) k.box(['#c8503a', '#d8a13f', '#5f9a6a'][i], 0.5, 0.28, 0.36, 0.3 + (i % 2) * 0.08, i * 0.285, -D / 2 - 0.36, 0.1 * i); k.cyl('#8d9499', 0.16, 0.16, 0.62, 1.15, 0, -D / 2 - 0.3, 12); k.cyl('#5f666b', 0.06, 0.12, 0.12, 1.15, 0.62, -D / 2 - 0.3, 10);
  for (const s of [-1, 1]) k.lantern('#e6492f', 0.16, 0.36, s * (W / 2 + 0.02), 1.9, D / 2 + 0.36); k.lamp(0, 1.9, 0.4, 3.2);
  k.block(W + 0.2, D + 0.2, 0, 0, 2.6);
}

/** Cờ cá chép: ba con bơi trong gió. Thân là ống vải uốn sóng, vẽ bằng một lưới có hoạt cảnh trong shader. */
export function koinobori(k: Kit, x: number, z: number, H = 7.4) {
  const y = height(x, z);
  k.at(x, y, z, 0, () => { k.cyl('#9a958a', 0.3, 0.36, 0.2, 0, -0.05, 0, 10); k.cyl('#e6e0d2', 0.05, 0.075, H, 0, 0, 0, 10); k.ball('#e3b64a', 0.15, 0, H + 0.12, 0, 1, 1, 1, 2); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; k.boxr(i % 2 ? '#e2574c' : '#f2c94c', 0.05, 0.34, 0.02, Math.cos(a) * 0.24, H - 0.28 + Math.sin(a) * 0.24, 0.06, 0, 0, a + 1.57); } });
  k.block(0.5, 0.5, x, z, 2.4);
  const pos: number[] = [], col: number[] = [], at: number[] = [], idx: number[] = [], c = new THREE.Color(), seg = 16, ring = 10;
  ([['#2a3350', '#5b6a94', 2.7, H - 0.85], ['#d8432c', '#f08a72', 2.25, H - 1.85], ['#3a86c6', '#8fc0e6', 1.8, H - 2.75]] as const).forEach(([dark, pale, L, h], q) => {
    const base = pos.length / 3, R = L * 0.125;
    for (let i = 0; i <= seg; i++) for (let j = 0; j <= ring; j++) {
      const u = i / seg, a = (j / ring) * 6.283, tail = u > 0.86, rr = R * (tail ? lerp(0.42, 1.25, (u - 0.86) / 0.14) : lerp(1, 0.42, Math.pow(u, 1.6))), flat = tail ? 0.12 : 1;
      pos.push(x + 0.14 + u * L, y + h + Math.sin(a) * rr, z + Math.cos(a) * rr * flat); at.push(u, q, L);
      const belly = Math.sin(a) < -0.35, scale = (Math.floor(u * 17) + j) % 2 === 0; c.set(u < 0.045 ? '#fbf7ee' : u < 0.17 ? dark : belly ? '#f6f1e6' : tail ? dark : scale ? pale : dark); if (u > 0.08 && u < 0.14 && Math.abs(Math.sin(a) - 0.3) < 0.36) c.set('#ffffff'); col.push(c.r, c.g, c.b);
      if (i < seg && j < ring) { const A = base + i * (ring + 1) + j, B = A + ring + 1; idx.push(A, B, A + 1, A + 1, B, B + 1); }
    }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aFish', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); m.customProgramCacheKey = () => 'fuji-koi';
  m.onBeforeCompile = (s) => { s.uniforms.uTime = shared.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFish; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fu=aFish.x, ft=uTime*2.3+aFish.y*1.9; transformed.y+=(sin(ft-fu*6.)*.11-fu*(.28+.2*sin(uTime*.5+aFish.y)))*fu*aFish.z*.55; transformed.z+=sin(ft*.8-fu*5.)*.13*fu*aFish.z*.5;'); };
  const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.name = 'cờ cá chép'; k.group.add(mesh);
}

/** Máy ảnh trên chân ba, ống kính hướng -Z. */
export function tripod(k: Kit) {
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.52; k.rod('#33343a', 0.018, [Math.sin(a) * 0.36, 0, Math.cos(a) * 0.36], [0, 0.98, 0], 5); }
  k.cyl('#33343a', 0.025, 0.025, 0.22, 0, 0.94, 0, 6); k.box('#26272c', 0.2, 0.14, 0.11, 0, 1.16, 0); k.box('#26272c', 0.08, 0.04, 0.09, 0, 1.3, 0); k.put(new THREE.CylinderGeometry(0.055, 0.065, 0.2, 12), '#1c1d21', 0, 1.23, -0.15, Math.PI / 2);
}

/** Ô cửa 4: con thuyền gỗ buộc bên bậc đá, cánh hoa rơi đầy lòng thuyền. `hull` là hàm vẽ vỏ thuyền. */
export function petalBoat(k: Kit, hull: (k: Kit) => void) {
  hull(k); const r = rng(66);
  for (let i = 0; i < 230; i++) { const t = r() * 2 - 1, z = t * 1.45, half = 0.5 * Math.sqrt(Math.max(0, 1 - t * t * 0.86)), x = (r() * 2 - 1) * half, y = 0.13 + 0.09 * (1 - Math.abs(t)) + r() * 0.05; k.boxr(['#fbdfe6', '#f6c5d1', '#fff0f2', '#f3b4c4'][i % 4], 0.075, 0.008, 0.055, x, y, z, (r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7); }
}
/** Chỗ buộc con thuyền đầy cánh hoa. */
export const PETAL_BOAT = { x: WINDOWS[4] + 1.3, z: shore(WINDOWS[4] + 1.3) - 2.1, yaw: 1.05 };

/** Mọi thứ của mùa hội trên bãi cỏ. */
export function hanami(k: Kit) {
  const g = (x: number, z: number) => height(x, z) - 0.015;
  for (const [x, z, ry, w, d, seed, a, b] of PICNICS) k.at(x, g(x, z), z, ry, () => sheet(k, w, d, seed, a, b));
  k.at(STALL.x, g(STALL.x, STALL.z), STALL.z, STALL.ry, () => { yakisoba(k); });
  nobori(k, [[37.4, 21.2, 0.35], [48.2, 18.2, 0.35]].map(([x, z, ry]) => ({ x, z, y: g(x, z), ry })), { text: 'やきそば', bg: '#d6402f', fg: '#fff5dc', h: 3 });
  for (const [x, z] of [[38.6, 24.6], [48.4, 21.8]]) k.at(x, g(x, z), z, x * 0.2, () => { k.cyl('#b58a62', 0.55, 0.55, 0.06, 0, 0.68, 0, 14); k.cyl(DARK, 0.05, 0.22, 0.68, 0, 0, 0, 8); for (let i = 0; i < 3; i++) { const a = i * 2.1; k.cyl(WOOD, 0.2, 0.2, 0.42, Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95, 9); } k.box('#f7f3e6', 0.24, 0.07, 0.17, 0.1, 0.74, 0.08, 0.4); k.block(1.2, 1.2, 0, 0, 1); });
  koinobori(k, 60.5, 37.5);
  // Dây đèn lồng nối hai cây anh đào phía sau quầy
  k.at(PARASOL.x, g(PARASOL.x, PARASOL.z), PARASOL.z, 0, () => P.wagasa(k, 0, 0, '#e98fa8')); k.at(-14.4, g(-14.4, 21.6), 21.6, 0.7, () => { sheet(k, 3, 2.4, 4, '#c8503a', '#e2836f'); });
}
type Picnic = readonly [number, number, number, number, number, number, Color, Color];
/** [x, z, xoay, rộng, sâu, hạt giống, hai màu bạt]. */
export const PICNICS: readonly Picnic[] = [
  [36.4, 29.6, 0.25, 3.6, 2.8, 1, '#3f7fb8', '#6aa3d2'], [48.6, 31, -0.35, 3.2, 2.6, 2, '#3f7fb8', '#6aa3d2'], [57.4, 28.6, 0.5, 3.4, 2.6, 3, '#4f8f7a', '#7fb8a4'], [101.4, 20.6, 0.1, 3.2, 2.5, 5, '#3f7fb8', '#6aa3d2'], [85.6, 22.6, -0.3, 2.8, 2.4, 6, '#c8503a', '#e2836f'], [-55, sakuraWalk(-55) + 11.4, 0.2, 3.2, 2.4, 7, '#3f7fb8', '#6aa3d2'],
];
/** Dù giấy hồng bên tấm bạt gần ga. */
export const PARASOL = { x: -14.29, z: 20.33 };
export const STALL = { x: 43.2, z: 23.4, ry: Math.PI + 0.35 };
