import * as THREE from 'three';
import { lerp, noise2, rng, smooth } from '../../core/math';
import { canvasTexture } from '../kit';
import { pathMesh } from '../nature';
import { bedColor, sakuraSpots } from './fuji-flora';
import { PATHS, TUNNEL_X, beach, clearing, foot, height, shore, shoreDist, trailAt } from './fuji-layout';

const C = (h: string) => new THREE.Color(h);

/** Mặt đất ven hồ. Hàng lưới chạy song song mép nước nên đường bờ luôn mịn, càng xa chỗ chơi càng thưa. */
export function land(lite: boolean): THREE.Mesh {
  const xs: number[] = [], vs: number[] = [], step = lite ? 2.4 : 1.8; // mũi đá và lối mòn cần lưới mịn, phần bờ phẳng thì thưa hơn
  for (let x = 0, s = step; x < 720; s *= 1.18, x += s) xs.unshift(-216 - x);
  for (let x = -216; x < 170; x += x < -90 ? step : lite ? 4 : 3) xs.push(x);
  for (let x = 0, s = 3; x < 730; s *= 1.18, x += s) xs.push(170 + x);
  // Đáy hồ trải hết mặt nước, để nhìn thẳng xuống không lộ mép
  vs.push(-1300, -620, -300, -140, -70, -36, -20, -12, -7.5, -4.6, -2.8, -1.6, -0.9, -0.4, -0.1, 0.12, 0.4, 0.75, 1.2, 1.7, 2.3, 3, 3.9, 5, 6.2, 7.5, 9);
  for (let v = 9 + step; v < 128; v += step * 1.12) vs.push(v);
  for (let v = 131, s = 4; v < 560; s *= 1.16, v += s) vs.push(v);
  const grassA = C('#86a95b'), grassB = C('#a8c26e'), grassC = C('#739a52'), moss = C('#78995c'), mould = C('#948459'), sand = C('#b9ad97'), wet = C('#7d766a'), silt = C('#4c6468'), gravel = C('#c9bfae'), lawn = C('#98ba66'), petal = C('#f3cfd6'), rock = C('#77716b'), needle = C('#8c7a55'), c = C('#fff'), q = C('#fff');
  const trees = sakuraSpots();
  const paint = (x: number, z: number) => {
    const d = shoreDist(x, z), e = z - foot(x), n = noise2(x * 0.11, z * 0.11);
    c.copy(grassA).lerp(grassB, n).lerp(grassC, 0.55 * smooth(0.55, 0.8, noise2(x * 0.045 + 30, z * 0.06))); c.lerp(lawn, 0.4 * smooth(48, 56, x) * smooth(4, 10, d));
    c.lerp(moss, smooth(-4, 14, e) * 0.8); c.lerp(mould, smooth(2, 12, e) * smooth(0.4, 0.68, noise2(x * 0.13, z * 0.13 + 9)) * 0.7);
    const b = beach(x); c.lerp(sand, smooth(1.6 + b * 4.6, 0.5 + b * 2.8, d)); c.lerp(wet, smooth(0.5, 0.05, d)); c.lerp(silt, smooth(-0.4, -3.4, d));
    const cape = smooth(-146, -154, x) * smooth(-204, -198, x) * smooth(16, 8, z); c.lerp(rock, cape * smooth(6, 1.5, d) * 0.8); c.lerp(needle, cape * smooth(0.4, 0.62, noise2(x * 0.17, z * 0.17 + 3)) * 0.55);
    if (z > 52 && z < 63.5 && x > -30 && x < TUNNEL_X + 4) c.lerp(gravel, smooth(63.5, 62, z) * 0.85);
    if (d > 1.2 && x < 60) for (const t of trees) { const r = Math.hypot(t.x - x, t.z - z) / (4 * t.s); if (r < 1) c.lerp(petal, (1 - r) * 0.3); }
    const bed = d > 0 ? bedColor(x, z) : null; if (bed) c.copy(q.set(bed));
    if (x < -90 && z > 30) { const [t] = trailAt(x, z); c.lerp(mould, smooth(3.4, 1.4, t) * 0.6); const g = clearing(x, z); if (g < 1.3) c.lerp(q.set('#b3a77f'), smooth(1.25, 0.5, g) * 0.5); }
    return c;
  };
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], w = xs.length;
  vs.forEach((v, j) => xs.forEach((x, i) => {
    const far = smooth(60, 300, v), z = lerp(shore(x), foot(x) - 58, far) + v;
    let y = height(x, z);
    if (v > 0 && v < 0.3) y = Math.max(y, 0.02);
    if (z > 30 && x < -90 && trailAt(x, z)[0] < 1.6) y -= 0.05; // hạ nhẹ để mặt lối mòn không bị đất trồi qua
    pos.push(x, y, z); uv.push(x / 4.2, z / 4.2); paint(x, z).toArray(col, col.length);
    if (i < w - 1 && j < vs.length - 1) { const k = j * w + i; idx.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const r = rng(5), map = canvasTexture(256, 256, (k) => { k.fillStyle = '#ececec'; k.fillRect(0, 0, 256, 256); for (let i = 0; i < 1500; i++) { const v = Math.round(196 + r() * 59); k.fillStyle = `rgba(${v},${v},${v},.6)`; k.fillRect(r() * 256, r() * 256, 1 + r() * 2.5, 3 + r() * 6); } });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, map }));
  m.receiveShadow = true;
  return m;
}

/** Vẽ hoạ tiết lặp kín bốn cạnh: mỗi nét ở sát mép được vẽ lại ở phía đối diện. */
function tiled(px: number, seed: number, base: string, draw: (c: CanvasRenderingContext2D, r: () => number, dab: (x: number, y: number, fn: () => void) => void) => void) {
  const t = canvasTexture(px, px, (c) => {
    c.fillStyle = base; c.fillRect(0, 0, px, px);
    const dab = (x: number, y: number, fn: () => void) => { for (const ox of [0, x < 40 ? px : x > px - 40 ? -px : 0]) for (const oy of [0, y < 40 ? px : y > px - 40 ? -px : 0]) { c.save(); c.translate(x + ox, y + oy); fn(); c.restore(); if (!oy) break; } };
    draw(c, rng(seed), dab);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
/** Đá lát chữ nhật nhỏ, so le, lẫn vài viên hồng đào. */
const pavers = () => tiled(512, 31, '#a89c8b', (c, r) => {
  const rows = 11, cols = 6, h = 512 / rows, w = 512 / cols, tones = ['#d3c9b9', '#cbc0af', '#dbd2c4', '#c5baa9', '#d6cbb8', '#cfc6ba'];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = i * w + ((j * 0.47) % 1) * w, tone = r() < 0.06 ? '#dbc3b8' : r() < 0.08 ? '#b5aa9c' : tones[Math.floor(r() * 6)];
    for (const o of [0, -512]) { c.fillStyle = tone; c.beginPath(); c.roundRect(x + o + 2.2, j * h + 2.2, w - 4.4, h - 4.4, 5); c.fill(); c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(x + o + 6, j * h + 4, w - 14, 2.5); }
  }
  for (let i = 0; i < 2600; i++) { c.fillStyle = r() < 0.5 ? 'rgba(80,66,52,.10)' : 'rgba(255,255,255,.12)'; c.fillRect(r() * 512, r() * 512, 2 + r() * 2, 2); }
});
/** Sỏi mịn rải cánh hoa rụng. */
const gravel = () => tiled(512, 47, '#c9b795', (c, r, dab) => {
  for (let i = 0; i < 5200; i++) { c.fillStyle = ['#d9caab', '#b8a481', '#e3d7bd', '#a9967a', '#cdbd9d'][i % 5]; c.globalAlpha = 0.55; c.beginPath(); c.ellipse(r() * 512, r() * 512, 1.6 + r() * 3.2, 1.3 + r() * 2.2, r() * 3, 0, 6.3); c.fill(); }
  c.globalAlpha = 1;
  for (let i = 0; i < 190; i++) { const s = 4 + r() * 3.4, a = r() * 6.3, col = ['#f7d3dc', '#f1bccb', '#fbe6eb'][i % 3]; dab(r() * 512, r() * 512, () => { c.rotate(a); c.fillStyle = 'rgba(120,90,70,.22)'; c.beginPath(); c.ellipse(1.2, 1.6, s, s * 0.62, 0, 0, 6.3); c.fill(); c.fillStyle = col; c.beginPath(); c.ellipse(0, 0, s, s * 0.62, 0, 0, 6.3); c.fill(); }); }
});
/** Đất rừng nện chặt lẫn lá khô và rễ cây. */
const earth = () => tiled(512, 83, '#a08a68', (c, r, dab) => {
  for (let i = 0; i < 260; i++) { const s = 12 + r() * 34; dab(r() * 512, r() * 512, () => { c.fillStyle = r() < 0.5 ? 'rgba(122,98,70,.16)' : 'rgba(190,168,130,.18)'; c.beginPath(); c.ellipse(0, 0, s, s * 0.6, r() * 3, 0, 6.3); c.fill(); }); }
  for (let i = 0; i < 1500; i++) { c.fillStyle = ['rgba(92,72,50,.4)', 'rgba(205,184,146,.5)', 'rgba(120,98,70,.45)'][i % 3]; c.beginPath(); c.ellipse(r() * 512, r() * 512, 1.2 + r() * 2.6, 1 + r() * 1.8, 0, 0, 6.3); c.fill(); }
  for (let i = 0; i < 120; i++) { const s = 7 + r() * 5, a = r() * 6.3, col = ['#8a5f3a', '#a87a45', '#6f6a3f', '#93804d'][i % 4]; dab(r() * 512, r() * 512, () => { c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * 0.55, s, 0); c.quadraticCurveTo(0, s * 0.55, -s, 0); c.fill(); }); }
});

/** Mọi lối đi, dùng lại dải lưới của `pathMesh` nhưng thay hoạ tiết riêng cho hồ. */
export function ways(): THREE.Group {
  const g = new THREE.Group();
  for (const [paths, map] of [[PATHS.stone, pavers()], [PATHS.gravel, gravel()], [PATHS.earth, earth()]] as const) {
    const m = pathMesh(paths, height), mat = m.material as THREE.MeshLambertMaterial;
    mat.map?.dispose(); mat.map = map; g.add(m);
  }
  return g;
}
