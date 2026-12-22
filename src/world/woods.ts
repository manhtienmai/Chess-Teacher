import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DETAIL_LAYER } from '../render/quality';
import { blossomTexture, sakuraTree } from './blossom';
import { shared, solidMaterial } from './kit';
import { V, crown, limb, windy, type Blob } from './nature';
import { TINTS, camphor, foliage, ginkgo, leafy, maple, needles, palmate, pine, puffs, type Tree } from './regions/tower-trees';
import type { Sky } from './sky';

/**
 * Rừng cây cho khu rộng. Mỗi loài chỉ tốn vài lệnh vẽ dù có bao nhiêu cây, vì cây được chọn mức chi tiết theo khoảng cách tới camera:
 * gần là cây đủ cành lá có đổ bóng, tầm trung bớt lá, xa là một tấm ảnh quay về phía camera (cả khu chung một lệnh vẽ). Từ đài cao thì đổi sang tán khối.
 */
export type Species = 'camphor' | 'ginkgo' | 'maple' | 'pine' | 'cedar' | 'sakura' | 'weeping';
/** `y`: độ cao gốc cây. */
export interface WoodSpot { kind: Species; x: number; z: number; s: number; y: number; tint?: string }
export const SPECIES: readonly Species[] = ['camphor', 'ginkgo', 'maple', 'pine', 'cedar', 'sakura', 'weeping'];
/** Chiều cao và bán kính tán khi s = 1. */
export const SIZE: Record<Species, [number, number]> = { camphor: [8, 3.6], ginkgo: [9, 2.4], maple: [4.8, 3], pine: [5.2, 2.4], cedar: [15, 2.2], sakura: [6, 3.8], weeping: [7, 3.4] };
const COLORS: Record<Species, string[]> = { ...TINTS, cedar: ['#4a7d58', '#3f7050', '#568a62'], sakura: ['#fff0f3', '#ffe8ed', '#fff6f7', '#ffdce5'], weeping: ['#ffdbe4', '#ffcfdb', '#ffe4ea'] };

/** Tuyết tùng: thân thẳng, tán hình tháp nhiều tầng. */
function cedar(): Tree {
  const p: THREE.BufferGeometry[] = [], blobs: Blob[] = []; limb(p, V(0, -0.5, 0), V(0, 7, 0), 0.42, 0.26, '#6b4638', 8, true); limb(p, V(0, 7, 0), V(0, 14.4, 0), 0.26, 0.05, '#6b4638', 6, true);
  for (let i = 0; i < 15; i++) { const t = i / 14, a = i * 2.4, R = 2.1 * (1 - t * 0.88); blobs.push({ x: Math.cos(a) * R * 0.55, y: 3 + t * 11.6, z: Math.sin(a) * R * 0.55, r: R * 0.8 + 0.3 }); }
  return { wood: mergeGeometries(p)!, leaf: crown(blobs, 420, 0.62, 41, 0.62) };
}
/** Anh đào rủ: vòm cao, cành buông dài. */
function weeping(): Tree {
  const wood: THREE.BufferGeometry[] = [], strands: Blob[] = [], K = '#5c4744'; limb(wood, V(0, -0.4, 0), V(0.16, 2.7, 0.1), 0.4, 0.24, K, 8, true); limb(wood, V(0.16, 2.6, 0.1), V(-0.1, 5.2, 0), 0.24, 0.1, K, 6, true);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.28 + Math.sin(i * 7) * 0.15, R = 2.4 + Math.sin(i * 3.1) * 0.7, top = 6 + Math.sin(i * 5.3) * 0.4; limb(wood, V(0, 4.2, 0), V(Math.cos(a) * R * 0.6, top, Math.sin(a) * R * 0.6), 0.1, 0.03, K, 4, true); for (let j = 0; j <= 8; j++) { const t = j / 8; strands.push({ x: Math.cos(a) * (R * 0.85 + t * 0.9), y: top - 0.4 - t * (3.4 + Math.sin(i * 2.2) * 0.8), z: Math.sin(a) * (R * 0.85 + t * 0.9), r: 0.52 - t * 0.27 }); } }
  const dome: Blob[] = [{ x: 0, y: 6.1, z: 0, r: 1.5 }, { x: 1.3, y: 5.7, z: 0.4, r: 1.05 }, { x: -1.2, y: 5.7, z: -0.5, r: 1.1 }, { x: 0.1, y: 5.7, z: 1.3, r: 1 }, { x: 0, y: 5.7, z: -1.3, r: 1 }];
  return { wood: mergeGeometries(wood)!, leaf: mergeGeometries([crown(dome, 200, 0.5, 31, 0.8, 0.4), crown(strands, 620, 0.35, 37, 1.25, 0.6)])! };
}
/** Bản nhẹ của tán: giữ một phần `1 / keep` số tấm lá, phóng to cho kín như cũ, nên bóng dáng không đổi khi chuyển mức. */
function thin(leaf: THREE.BufferGeometry, keep: number): THREE.BufferGeometry {
  const n = Math.floor(leaf.attributes.position.count / 6 / keep), g = new THREE.BufferGeometry(), grow = Math.sqrt(keep) * 0.96;
  for (const name of ['position', 'normal', 'uv', 'color']) { const a = leaf.attributes[name], w = a.itemSize, out = new Float32Array(n * 6 * w); for (let i = 0; i < n; i++) out.set((a.array as Float32Array).subarray(i * keep * 6 * w, (i * keep + 1) * 6 * w), i * 6 * w); g.setAttribute(name, new THREE.BufferAttribute(out, w)); }
  const p = g.attributes.position.array as Float32Array; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { let m = 0; for (let v = 0; v < 6; v++) m += p[(i * 6 + v) * 3 + c] / 6; for (let v = 0; v < 6; v++) { const k = (i * 6 + v) * 3 + c; p[k] = m + (p[k] - m) * grow; } }
  return g;
}
/** Bỏ cành nhỏ: chỉ giữ tam giác đủ to. */
function stem(wood: THREE.BufferGeometry, least: number): THREE.BufferGeometry {
  const src = wood.index ? wood.toNonIndexed() : wood, P = src.attributes.position, a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0), keep: number[] = [];
  for (let i = 0; i < P.count; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); if (b.cross(c).length() / 2 > least) keep.push(i, i + 1, i + 2); }
  const g = new THREE.BufferGeometry(); for (const name of ['position', 'normal', 'color']) { const q = src.attributes[name], out = new Float32Array(keep.length * 3); keep.forEach((k, i) => out.set((q.array as Float32Array).subarray(k * 3, k * 3 + 3), i * 3)); g.setAttribute(name, new THREE.BufferAttribute(out, 3)); }
  return g;
}

// ——— Ảnh cây nhìn ngang ———
const PIC = 256, COLS = 4, ROWS = 2;
/** Vẽ từng cây vào một ô ảnh từ chính các tấm lá và cành của nó. Trả về ảnh và khổ thật (rộng, cao, đáy) của mỗi ô. */
function portraits(trees: Tree[], maps: THREE.Texture[]) {
  const cv = document.createElement('canvas'); cv.width = PIC * COLS; cv.height = PIC * ROWS; const c = cv.getContext('2d', { willReadFrequently: true })!, frames: { w: number; h: number }[] = [];
  // Mỗi chiếc lá trong ảnh chụp chỉ rộng vài chục điểm: chép từ ảnh lá đã thu nhỏ
  const small = maps.map((m) => { const s = document.createElement('canvas'); s.width = s.height = 96; const g = s.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(m.image as CanvasImageSource, 0, 0, 96, 96); return s; });
  trees.forEach((t, n) => {
    t.leaf.computeBoundingBox(); const b = t.leaf.boundingBox!, half = Math.max(-b.min.x, b.max.x) + 0.1, w = Math.max(half * 2, (b.max.y + 0.6) * 0.5), h = b.max.y + 0.55, ox = (n % COLS) * PIC, oy = Math.floor(n / COLS) * PIC, kx = (PIC - 8) / w, ky = (PIC - 8) / h, X = (x: number) => ox + PIC / 2 + x * kx, Y = (y: number) => oy + PIC - 4 - (y + 0.45) * ky;
    frames.push({ w: (w * PIC) / (PIC - 8), h: (h * PIC) / (PIC - 8) }); c.save(); c.beginPath(); c.rect(ox + 1, oy + 1, PIC - 2, PIC - 2); c.clip();
    const W = t.wood.index ? t.wood.toNonIndexed() : t.wood, P = W.attributes.position, C = W.attributes.color, col = new THREE.Color();
    const wood = () => { for (let i = 0; i < P.count; i += 3) { col.setRGB(C.getX(i), C.getY(i), C.getZ(i)); c.fillStyle = c.strokeStyle = `#${col.getHexString()}`; c.lineWidth = 0.7; c.beginPath(); for (let v = 0; v < 3; v++) c.lineTo(X(P.getX(i + v)), Y(P.getY(i + v))); c.closePath(); c.fill(); c.stroke(); } };
    const L = t.leaf.attributes.position, cards = Array.from({ length: L.count / 6 }, (_, i) => i).sort((p, q) => L.getZ(p * 6) + L.getZ(p * 6 + 2) - L.getZ(q * 6) - L.getZ(q * 6 + 2)), img = small[n];
    cards.forEach((q, i) => {
      if (i === cards.length >> 1) wood();
      if (i % Math.ceil(cards.length / 5) === 0 && i) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(28,34,26,.17)'; c.fillRect(ox, oy, PIC, PIC); c.globalCompositeOperation = 'source-over'; }
      const k = q * 6, x0 = X(L.getX(k)), y0 = Y(L.getY(k)), x1 = X(L.getX(k + 1)), y1 = Y(L.getY(k + 1)), x2 = X(L.getX(k + 5)), y2 = Y(L.getY(k + 5)); // góc (0,0), (1,0), (0,1) của ảnh lá
      c.save(); c.transform((x1 - x0) / img.width, (y1 - y0) / img.width, (x2 - x0) / img.height, (y2 - y0) / img.height, x0, y0); c.drawImage(img, 0, 0); c.restore();
    });
    const g = c.createLinearGradient(0, oy, 0, oy + PIC); g.addColorStop(0, 'rgba(255,255,255,.1)'); g.addColorStop(0.45, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(24,26,30,.34)'); c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(ox, oy, PIC, PIC); c.restore();
  });
  // Chỗ trong suốt mang màu trung bình của ô, để thu nhỏ không ra viền đen
  const im = c.getImageData(0, 0, cv.width, cv.height), d = im.data;
  for (let n = 0; n < trees.length; n++) { const ox = (n % COLS) * PIC, oy = Math.floor(n / COLS) * PIC, m = [0, 0, 0, 0]; for (let y = 0; y < PIC; y++) for (let x = 0; x < PIC; x++) { const k = ((oy + y) * cv.width + ox + x) * 4; if (d[k + 3] > 128) { m[0] += d[k]; m[1] += d[k + 1]; m[2] += d[k + 2]; m[3]++; } } for (let y = 0; y < PIC; y++) for (let x = 0; x < PIC; x++) { const k = ((oy + y) * cv.width + ox + x) * 4; if (d[k + 3] < 90) for (let v = 0; v < 3; v++) d[k + v] = m[v] / Math.max(1, m[3]); } }
  const flip = new Uint8Array(d.length), row = cv.width * 4; for (let y = 0; y < cv.height; y++) flip.set(d.subarray(y * row, (y + 1) * row), (cv.height - 1 - y) * row); // ảnh dữ liệu tính từ dưới lên
  const t = new THREE.DataTexture(flip, cv.width, cv.height, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  return { map: t, frames };
}
/** Tấm ảnh cây quay quanh trục đứng về phía camera. */
function boardMaterial(map: THREE.Texture, sky: Sky) {
  const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.36, alphaToCoverage: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = shared.glow; s.uniforms.uNightK = sky.colors.night;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aCell; attribute vec2 aSize;
      vec3 aside(){ vec3 d=cameraPosition-(modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xyz; return normalize(vec3(d.z,0.,-d.x)+vec3(1e-4,0.,0.)); }`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv=(aCell.xy+vec2(mix(uv.x,1.-uv.x,aCell.z),uv.y))*vec2(${(1 / COLS).toFixed(4)},${(1 / ROWS).toFixed(4)});`)
      .replace('#include <beginnormal_vertex>', 'vec3 rt=aside(); vec3 objectNormal=normalize(rt*position.x*1.3+vec3(0.,.35+uv.y*.75,0.)+vec3(-rt.z,0.,rt.x)*.45);')
      .replace('#include <begin_vertex>', 'vec3 transformed=rt*position.x*aSize.x+vec3(0.,position.y*aSize.y-.45,0.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow,uNightK;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float leafy=smoothstep(.0,.10,diffuseColor.g-diffuseColor.r), dk=uGlow*(1.-uNightK)*leafy; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(diffuseColor.r*.62,diffuseColor.g*1.08,diffuseColor.b*1.35+diffuseColor.g*.13),dk); }');
  };
  return m;
}

interface Level { wood: THREE.InstancedMesh; leaf: THREE.InstancedMesh; max: number; n: number }
export class Woods {
  readonly group = new THREE.Group();
  readonly spots: WoodSpot[] = [];
  private near = new Map<Species, Level>(); private mid = new Map<Species, Level>(); private board!: THREE.InstancedMesh; private solid: THREE.Object3D[] = [];
  private cell!: THREE.InstancedBufferAttribute; private size!: THREE.InstancedBufferAttribute;
  private tone: THREE.Color[] = []; private turn: number[] = []; private frames: { w: number; h: number }[] = [];
  private eye = new THREE.Vector3(1e9, 0, 0); private dir = new THREE.Vector2(); private aloft: boolean | null = null; private rank: Uint8Array = new Uint8Array(0);
  /** Bán kính (m) của cây đủ chi tiết và cây tầm trung. */
  private readonly R1: number; private readonly R2: number;
  constructor(private sky: Sky, private lite: boolean) { this.group.name = 'cay'; this.R1 = lite ? 22 : 36; this.R2 = lite ? 62 : 118; }
  add(s: WoodSpot) { this.spots.push(s); }
  /** Dựng mọi mức chi tiết. Gọi một lần, sau khi đã trồng hết. */
  build() {
    const make: Record<Species, () => Tree> = { camphor: () => camphor(60, false), ginkgo: () => ginkgo(70, false), maple: () => maple(80), pine: () => pine(90), cedar, weeping, sakura: () => { const t = sakuraTree(12); return { wood: t.wood, leaf: t.bloom }; } };
    const bloom = (sway: number) => windy(new THREE.MeshLambertMaterial({ map: blossomTexture(), vertexColors: true, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide }), { sway, fade: true, dense: true });
    const mats: Record<Species, THREE.MeshLambertMaterial> = { camphor: foliage(leafy(), 0.7, this.sky, 0.12), ginkgo: foliage(leafy(), 0.8, this.sky, 0.14), maple: foliage(palmate(), 1.1, this.sky, 0.85), pine: foliage(needles(), 0.4, this.sky, 0.2), cedar: foliage(needles(), 0.25, this.sky, 0.05), sakura: bloom(1), weeping: bloom(1.7) };
    const trees = SPECIES.map((k) => make[k]()), count = (k: Species) => this.spots.filter((s) => s.kind === k).length;
    SPECIES.forEach((k, i) => {
      const t = trees[i], n = count(k); if (!n) return;
      const level = (wood: THREE.BufferGeometry, leaf: THREE.BufferGeometry, max: number, shadow: boolean): Level => {
        const mk = (g: THREE.BufferGeometry, m: THREE.Material, tint: boolean) => { const o = new THREE.InstancedMesh(g, m, max); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (tint) o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage); o.castShadow = shadow; o.receiveShadow = !tint; o.frustumCulled = false; o.count = 0; o.visible = false; this.group.add(o); return o; };
        return { wood: mk(wood, solidMaterial, false), leaf: mk(leaf, mats[k], true), max, n: 0 };
      };
      this.near.set(k, level(t.wood, t.leaf, Math.min(n, this.lite ? 14 : 30), true)); this.mid.set(k, level(stem(t.wood, 0.03), thin(t.leaf, 4), Math.min(n, this.lite ? 60 : 200), false));
      const ball = new THREE.InstancedMesh(puffs(t.leaf, this.lite ? 5 : 8, 1.75), solidMaterial, n); let j = 0;
      this.spots.forEach((s) => { if (s.kind === k) { ball.setMatrixAt(j, this.pose(s)); ball.setColorAt(j++, this.tint(s)); } }); ball.visible = false; ball.computeBoundingSphere(); this.solid.push(ball); this.group.add(ball);
    });
    const { map, frames } = portraits(trees, SPECIES.map((k) => mats[k].map!)), quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), N = Math.max(1, this.spots.length); this.frames = frames;
    this.cell = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage); this.size = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage); quad.setAttribute('aCell', this.cell); quad.setAttribute('aSize', this.size);
    const b = this.board = new THREE.InstancedMesh(quad, boardMaterial(map, this.sky), N); b.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage); b.instanceMatrix.setUsage(THREE.DynamicDrawUsage); b.frustumCulled = false; b.count = 0; this.group.add(b);
    this.tone = this.spots.map((s) => this.tint(s)); this.turn = this.spots.map((s) => this.angle(s)); this.rank = new Uint8Array(this.spots.length).fill(2);
    return this.group;
  }
  private angle(s: WoodSpot) { return Math.abs(s.x * 12.9 + s.z * 7.7) % 6.28; }
  private tint(s: WoodSpot) { const l = COLORS[s.kind]; return new THREE.Color(s.tint ?? l[Math.abs(Math.round(s.x * 7 + s.z * 13)) % l.length]); }
  private pose(s: WoodSpot) { return new THREE.Matrix4().makeRotationY(this.angle(s)).scale(V(s.s, s.s, s.s)).setPosition(s.x, s.y, s.z); }
  /** Xếp lại mức chi tiết khi camera đi hoặc quay đủ xa. `look`: hướng nhìn trên mặt đất. */
  update(eye: THREE.Vector3, lx: number, lz: number, aloft: boolean) {
    if (!this.board) return; const l = Math.hypot(lx, lz) || 1, dx = lx / l, dz = lz / l;
    if (aloft !== this.aloft) { this.aloft = aloft; for (const o of this.solid) o.visible = aloft; this.eye.x = 1e9; }
    if (aloft) { this.board.count = 0; this.board.visible = false; for (const m of [this.near, this.mid]) for (const v of m.values()) v.wood.visible = v.leaf.visible = false; return; }
    if (this.eye.distanceToSquared(eye) < 1.4 && this.dir.x * dx + this.dir.y * dz > 0.9976) return;
    this.eye.copy(eye); this.dir.set(dx, dz); for (const m of [this.near, this.mid]) for (const v of m.values()) v.n = 0;
    const B = this.board, bm = B.instanceMatrix.array as Float32Array, bc = B.instanceColor!.array as Float32Array, cell = this.cell.array as Float32Array, size = this.size.array as Float32Array, close: [number, number][] = []; let n = 0;
    const put = (v: Level, i: number) => {
      const s = this.spots[i], a = this.turn[i], c = Math.cos(a) * s.s, q = Math.sin(a) * s.s, k = v.n * 16, t = this.tone[i];
      for (const o of [v.wood, v.leaf]) { const m = o.instanceMatrix.array as Float32Array; m[k] = c; m[k + 1] = 0; m[k + 2] = -q; m[k + 3] = 0; m[k + 4] = 0; m[k + 5] = s.s; m[k + 6] = 0; m[k + 7] = 0; m[k + 8] = q; m[k + 9] = 0; m[k + 10] = c; m[k + 11] = 0; m[k + 12] = s.x; m[k + 13] = s.y; m[k + 14] = s.z; m[k + 15] = 1; }
      const w = v.leaf.instanceColor!.array as Float32Array; w[v.n * 3] = t.r; w[v.n * 3 + 1] = t.g; w[v.n * 3 + 2] = t.b; v.n++;
    };
    const paint = (i: number) => {
      const s = this.spots[i], e = SPECIES.indexOf(s.kind), t = this.tone[i], k = n * 16, f = this.frames[e]; bm.fill(0, k, k + 16); bm[k] = bm[k + 5] = bm[k + 10] = s.s; bm[k + 12] = s.x; bm[k + 13] = s.y; bm[k + 14] = s.z; bm[k + 15] = 1;
      bc[n * 3] = t.r; bc[n * 3 + 1] = t.g; bc[n * 3 + 2] = t.b; cell[n * 3] = e % COLS; cell[n * 3 + 1] = ROWS - 1 - Math.floor(e / COLS); cell[n * 3 + 2] = this.turn[i] > 3.14 ? 1 : 0; size[n * 2] = f.w; size[n * 2 + 1] = f.h; n++;
    };
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i], x = s.x - eye.x, z = s.z - eye.z, d = Math.hypot(x, z), ahead = x * dx + z * dz, R = SIZE[s.kind][1] * s.s;
      if (d > 24 && ahead < d * 0.42 - R) { this.rank[i] = 2; continue; } // ngoài khung hình
      const was = this.rank[i], r = d < this.R1 * (was === 0 ? 1.1 : 1) ? 0 : d < this.R2 * (was <= 1 ? 1.06 : 1) ? 1 : 2; if (r === 2) { this.rank[i] = 2; paint(i); } else close.push([d, i]);
    }
    close.sort((a, b) => a[0] - b[0]);
    for (const [d, i] of close) { const k = this.spots[i].kind, a = this.near.get(k)!, b = this.mid.get(k)!; if (d < this.R1 * (this.rank[i] === 0 ? 1.1 : 1) && a.n < a.max) { put(a, i); this.rank[i] = 0; } else if (b.n < b.max) { put(b, i); this.rank[i] = 1; } else { paint(i); this.rank[i] = 2; } }
    for (const m of [this.near, this.mid]) for (const v of m.values()) for (const o of [v.wood, v.leaf]) { o.count = v.n; o.visible = v.n > 0; if (v.n) { o.instanceMatrix.clearUpdateRanges(); o.instanceMatrix.addUpdateRange(0, v.n * 16); o.instanceMatrix.needsUpdate = true; if (o.instanceColor) { o.instanceColor.clearUpdateRanges(); o.instanceColor.addUpdateRange(0, v.n * 3); o.instanceColor.needsUpdate = true; } } }
    B.count = n; B.visible = n > 0; if (n) for (const [a, w] of [[B.instanceMatrix, 16], [B.instanceColor!, 3], [this.cell, 3], [this.size, 2]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; }
  }
}

/** Vật nhỏ mọc khắp nơi (khóm cỏ, hoa dại, bụi thấp), chỉ vẽ quanh camera: đi tới đâu mọc tới đó, vị trí cố định theo ô đất. */
export class Carpet {
  readonly mesh: THREE.InstancedMesh; private at = new THREE.Vector3(1e9, 0, 0); private readonly n: number;
  /** `pick(x, z, r)`: ở ô này có mọc không; trả về cỡ, độ cao và màu, hoặc null. `r`: ba số ngẫu nhiên cố định của ô. */
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, private reach: number, private gap: number, private pick: (x: number, z: number, r: [number, number, number]) => { s: number; y: number; tint: THREE.Color } | null, detail = true) {
    this.n = Math.ceil((Math.PI * reach * reach) / (gap * gap) * 1.05) + 8; const m = this.mesh = new THREE.InstancedMesh(geo, mat, this.n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 3), 3).setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; if (detail) m.layers.set(DETAIL_LAYER);
  }
  update(eye: THREE.Vector3, on: boolean) {
    this.mesh.visible = on && this.mesh.count > 0; if (!on || Math.hypot(eye.x - this.at.x, eye.z - this.at.z) < this.reach * 0.09) return; this.at.copy(eye);
    const { reach, gap } = this, i0 = Math.floor((eye.x - reach) / gap), j0 = Math.floor((eye.z - reach) / gap), k = Math.ceil((reach * 2) / gap), h = (a: number, b: number, c: number) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); }, m = new THREE.Matrix4(), e = V(0, 0, 0); let n = 0;
    for (let a = i0; a <= i0 + k; a++) for (let b = j0; b <= j0 + k; b++) {
      const r: [number, number, number] = [h(a, b, 1), h(a, b, 2), h(a, b, 3)], x = (a + r[0]) * gap, z = (b + r[1]) * gap, d = Math.hypot(x - eye.x, z - eye.z); if (d > reach || n >= this.n) continue;
      const q = this.pick(x, z, r); if (!q) continue; const s = q.s * Math.min(1, (reach - d) / (reach * 0.22)); if (s < 0.05) continue; // nhỏ dần ở rìa cho khỏi hiện đột ngột
      m.makeRotationY(r[2] * 6.28).scale(e.set(s, s, s)).setPosition(x, q.y, z); this.mesh.setMatrixAt(n, m); this.mesh.setColorAt(n++, q.tint);
    }
    this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true;
  }
}
