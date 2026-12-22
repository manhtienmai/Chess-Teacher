import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise2, rng } from '../core/math';
import { DETAIL_LAYER } from '../render/quality';
import { arc, blossomTexture, bough, sakuraTree } from './blossom';
import { canvasTexture, shared, solidMaterial } from './kit';

type Foliage = { sway?: number; fade?: boolean; /** Lại gần thì mỗi tấm lá tách thành bốn chùm nhỏ, để hoa lá không phình to như cái đĩa. Chỉ dùng với ảnh chùm tròn. */ dense?: boolean };

/** Lá/hoa đung đưa theo gió, và tan dần khi che trước ống kính. */
export function windy<T extends THREE.MeshLambertMaterial>(mat: T, { sway = 1, fade = false, dense = false }: Foliage = {}): T {
  // sway/fade nằm trong mã shader, nên mỗi tổ hợp phải là một chương trình riêng
  mat.customProgramCacheKey = () => `windy:${sway}:${fade}:${dense}`;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; varying float vCard;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        // Mỗi tấm lá (6 đỉnh, góc ảnh ở 0 hoặc 1) có một số ngẫu nhiên; thân cây thì mang -1
        vCard = (uv.x > .01 && uv.x < .99) ? -1. : fract(sin(floor(float(gl_VertexID) / 6.) * 12.9898) * 43758.5453);
        #ifdef USE_INSTANCING
          vec4 wPos = modelMatrix * instanceMatrix * vec4(position, 1.);
        #else
          vec4 wPos = modelMatrix * vec4(position, 1.);
        #endif
        float bend = max(position.y, 0.) * ${(0.028 * sway).toFixed(4)};
        transformed.x += (sin(uTime * 1.5 + wPos.x * .35 + wPos.z * .2) + .4 * sin(uTime * 3.7 + wPos.x * 1.7)) * bend;
        transformed.z += cos(uTime * 1.2 + wPos.z * .4) * bend * .7;`);
    // Tán lá là các tấm phẳng hai mặt: giữ nguyên pháp tuyến để tán cây sáng mềm như một khối.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    if (dense) {
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
        float apart = step(length(vViewPosition), 4. + vCard * 6.) + 1.;
        diffuseColor *= textureGrad(map, apart > 1.5 ? fract(vMapUv * 2.) : vMapUv, dFdx(vMapUv) * apart, dFdy(vMapUv) * apart);`);
    }
    if (fade) {
      // Gỡ từng tấm lá che giữa ống kính và nhân vật, giữ lại lá ở rìa khung hình làm khung cảnh
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCard;').replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        float nearness = length(vViewPosition), aside = length(vViewPosition.xy) / max(vViewPosition.z, .01);
        if (vCard < 0. ? nearness < 1.2 : nearness < 1.5 + vCard * .9 || (nearness < 4.2 + vCard * 1.8 && aside < .2 + vCard * .34)) discard;
        #ifdef USE_MAP
          // Tấm nhìn càng nghiêng thì thu lại càng nhỏ, để rìa tán không lộ những vệt dài như răng lược
          if (vCard >= 0. && nearness < 60.) { float face = abs(dot(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))), vViewPosition)) / nearness; if (length(vMapUv - .5) > .62 * smoothstep(.13, .42, face)) discard; }
        #endif`);
    }
  };
  return mat;
}

let leafTex: THREE.Texture | null = null;
/** Một chùm cánh hoa/lá trắng; màu thật đến từ màu đỉnh. */
export function leafTexture() {
  if (leafTex) return leafTex;
  const r = rng(7);
  leafTex = canvasTexture(128, 128, (c) => {
    for (let i = 0; i < 46; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 48, s = 9 + r() * 8;
      const g = Math.round(205 + r() * 50);
      c.save();
      c.translate(64 + Math.cos(a) * d, 64 + Math.sin(a) * d);
      c.rotate(r() * 6.3);
      c.fillStyle = `rgb(${g},${g},${g})`;
      c.beginPath();
      c.ellipse(0, 0, s, s * 0.66, 0, 0, 6.3);
      c.fill();
      c.restore();
    }
  });
  leafTex.userData.shared = true;
  return leafTex;
}

export interface Blob { x: number; y: number; z: number; r: number }

/** Tán lá: các tấm lá nhỏ phủ quanh những khối cầu, pháp tuyến hướng ra ngoài để tán sáng mềm. `blush`: bụng tán ngả hồng đậm (hoa anh đào). */
export function crown(blobs: Blob[], cards: number, size: number, seed: number, flat = 1, blush = 0): THREE.BufferGeometry {
  const r = rng(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [];
  const total = blobs.reduce((s, b) => s + b.r * b.r, 0);
  const lo = Math.min(...blobs.map((b) => b.y - b.r)), hi = Math.max(...blobs.map((b) => b.y + b.r));
  const n = new THREE.Vector3(), t = new THREE.Vector3(), b2 = new THREE.Vector3(), q = new THREE.Quaternion();
  for (let i = 0; i < cards; i++) {
    let pick = r() * total, b = blobs[0];
    for (const k of blobs) { pick -= k.r * k.r; if (pick <= 0) { b = k; break; } }
    n.set(r() * 2 - 1, r() * 2 - 0.85, r() * 2 - 1).normalize();
    const rad = b.r * (0.72 + r() * 0.3);
    const cx = b.x + n.x * rad, cy = b.y + n.y * rad * flat, cz = b.z + n.z * rad;
    t.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize();
    b2.crossVectors(n, t);
    q.setFromAxisAngle(t, (r() - 0.5) * 1.1);
    b2.applyQuaternion(q);
    const s = size * (0.75 + r() * 0.5);
    const shade = 0.8 + 0.2 * ((cy - lo) / (hi - lo)) + (r() - 0.5) * 0.08, deep = blush * Math.max(0, 0.95 - (cy - lo) / (hi - lo) - n.y * 0.3);
    const corner = (u: number, v: number) => {
      pos.push(cx + (t.x * u + b2.x * v) * s, cy + (t.y * u + b2.y * v) * s, cz + (t.z * u + b2.z * v) * s);
      nor.push(n.x * 0.75, n.y * 0.7 + 0.75, n.z * 0.75);
      uv.push(u * 0.5 + 0.5, v * 0.5 + 0.5);
      col.push(shade, shade * (0.985 - 0.2 * deep), shade * (1 - 0.1 * deep));
    };
    corner(-1, -1); corner(1, -1); corner(1, 1); corner(-1, -1); corner(1, 1); corner(-1, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Một đoạn thân/cành. */
export function limb(parts: THREE.BufferGeometry[], a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, color: string, seg = 7, open = false) {
  const g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), seg, 1, open).toNonIndexed();
  g.deleteAttribute('uv');
  const c = new THREE.Color(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  parts.push(g);
}
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface TreeSpot { x: number; z: number; s: number; tint?: string; /** Độ cao gốc cây; mặc định lấy theo địa hình. */ y?: number }
export interface GroveOptions {
  /** Cây ở xa: ít lá hơn, lá to hơn, không đổ bóng. */
  far?: boolean;
  tints?: string[];
}
type Height = (x: number, z: number) => number;
const CELL = 44, SAKURA_SWAY = 1, WEEPING_SWAY = 1.7;

/** Người làm vườn: trồng cây hàng loạt bằng instancing, chia ô để cây ngoài khung hình không tốn sức vẽ. */
export class Flora {
  readonly group = new THREE.Group();
  private r = rng(42);
  private leaf = new Map<number, THREE.MeshLambertMaterial>();

  constructor(private height: Height) {}

  /** Đặt nhiều bản sao của một hình. */
  instanced(geo: THREE.BufferGeometry, mat: THREE.Material, spots: TreeSpot[], tints: string[] | null, shadow = true, shaded = true, detail = false) {
    if (!spots.length) return;
    const cells = new Map<string, TreeSpot[]>(), size = CELL;
    for (const s of spots) { const k = `${Math.floor(s.x / size)},${Math.floor(s.z / size)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(s); }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0);
    for (const list of cells.values()) {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((s, i) => {
        q.setFromAxisAngle(up, Math.abs(s.x * 12.9 + s.z * 7.7) % 6.28);
        m.compose(V(s.x, s.y ?? this.height(s.x, s.z), s.z), q, V(s.s, s.s, s.s));
        mesh.setMatrixAt(i, m);
        if (tints) mesh.setColorAt(i, new THREE.Color(s.tint ?? tints[Math.abs(Math.round(s.x * 7 + s.z * 13)) % tints.length]));
      });
      mesh.castShadow = shadow;
      mesh.receiveShadow = shaded;
      mesh.computeBoundingSphere();
      mesh.boundingSphere!.radius += 1.5;
      if (detail) mesh.layers.set(DETAIL_LAYER);
      this.group.add(mesh);
    }
  }

  /** Vật liệu tán lá theo độ lay. Hai độ lay của anh đào (`SAKURA_SWAY`, `WEEPING_SWAY`) dùng ảnh chùm hoa năm cánh. */
  leafMaterial(sway = SAKURA_SWAY) {
    let m = this.leaf.get(sway);
    const map = sway === SAKURA_SWAY || sway === WEEPING_SWAY ? blossomTexture() : leafTexture();
    if (!m) this.leaf.set(sway, m = windy(new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide }), { sway, fade: true, dense: true }));
    return m;
  }

  /** Anh đào Somei-yoshino, cao khoảng 6 m khi s = 1. */
  sakura(spots: TreeSpot[], { far = false, tints = ['#fff0f3', '#ffe8ed', '#fff6f7', '#ffdce5'] }: GroveOptions = {}) {
    // Hai dáng cây, đổi theo ô 44 m để không tốn thêm lệnh vẽ
    for (const odd of [0, 1]) {
      const list = spots.filter((s) => ((Math.floor(s.x / CELL) + Math.floor(s.z / CELL)) & 1) === odd);
      if (!list.length) continue;
      const { wood, bloom } = sakuraTree(odd ? 29 : 12, far);
      this.instanced(wood, solidMaterial, list, null, !far);
      this.instanced(bloom, this.leafMaterial(), list, tints, !far, false);
    }
  }

  /** Anh đào rủ (枝垂れ桜): vòm cao, cành buông dài gần chạm đất. Cao khoảng 7 m khi s = 1. */
  weeping(spots: TreeSpot[], { tints = ['#ffdbe4', '#ffcfdb', '#ffe4ea'] }: GroveOptions = {}) {
    const p: THREE.BufferGeometry[] = [], k = '#5c4744', twig = '#7d6060', r = rng(23);
    bough(p, [V(0, -0.4, 0), V(0.08, 0.7, 0.03), V(0.2, 1.7, 0.1), V(0.16, 2.7, 0.1), V(0.02, 3.7, 0.04), V(-0.1, 4.8, 0)], 0.4, 0.13, 8, k, k, 0.26);
    const strands: Blob[] = [];
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.28 + r() * 0.3, R = 1.7 + r() * 1.5, top = 5.6 + r() * 0.9;
      const mid = V(Math.cos(a) * R * 0.55, top, Math.sin(a) * R * 0.55), end = V(Math.cos(a) * R, top - 0.9, Math.sin(a) * R);
      const from = V(-0.05, 3.9 + r() * 0.8, 0);
      bough(p, [...arc(from, V(mid.x * 0.6, mid.y - 0.25, mid.z * 0.6), mid, 4), ...arc(mid, V((mid.x + end.x) / 2, mid.y + 0.12, (mid.z + end.z) / 2), end, 3).slice(1)], 0.13, 0.012, 5, k, twig, 0.03);
      const drop = 2.8 + r() * 1.7, n = 8;
      for (let j = 0; j <= n; j++) { const t = j / n; strands.push({ x: Math.cos(a) * (R + t * 0.55), y: top - 0.7 - t * drop, z: Math.sin(a) * (R + t * 0.55), r: 0.52 - t * 0.27 }); }
    }
    this.instanced(mergeGeometries(p)!, solidMaterial, spots, null);
    const dome: Blob[] = [{ x: 0, y: 6.1, z: 0, r: 1.5 }, { x: 1.3, y: 5.7, z: 0.4, r: 1.05 }, { x: -1.2, y: 5.7, z: -0.5, r: 1.1 }, { x: 0.1, y: 5.7, z: 1.3, r: 1.0 }, { x: 0, y: 5.7, z: -1.3, r: 1.0 }];
    this.instanced(mergeGeometries([crown(dome, 250, 0.5, 31, 0.8, 0.4), crown(strands, 780, 0.35, 37, 1.25, 0.6)])!, this.leafMaterial(WEEPING_SWAY), spots, tints, true, false);
  }

  /** Tuyết tùng sugi cao vút quanh đền chùa. Cao khoảng 15 m khi s = 1. */
  cedar(spots: TreeSpot[], { far = false }: GroveOptions = {}) {
    const p: THREE.BufferGeometry[] = [];
    limb(p, V(0, -0.5, 0), V(0, 7, 0), 0.42, 0.26, '#6b4638'); limb(p, V(0, 7, 0), V(0, 14.4, 0), 0.26, 0.05, '#6b4638');
    this.instanced(mergeGeometries(p)!, solidMaterial, spots, null, !far);
    const blobs: Blob[] = [];
    for (let i = 0; i < 12; i++) { const t = i / 11, a = i * 2.4, R = 1.55 * (1 - t * 0.85); blobs.push({ x: Math.cos(a) * R * 0.55, y: 4 + t * 11, z: Math.sin(a) * R * 0.55, r: R * 0.95 + 0.25 }); }
    this.instanced(crown(blobs, far ? 90 : 300, far ? 1.25 : 0.7, 41, 0.75), this.leafMaterial(0.25), spots, ['#3d6b4f', '#355f49', '#467657'], !far, false);
  }

  broadleaf(spots: TreeSpot[], { far = true, tints = ['#7aac56', '#659a54', '#92bb5d', '#589059'] }: GroveOptions = {}) {
    const p: THREE.BufferGeometry[] = [];
    limb(p, V(0, -0.4, 0), V(0, 3, 0), 0.32, 0.18, '#5a4636');
    this.instanced(mergeGeometries(p)!, solidMaterial, spots, null, false);
    const blobs = [{ x: 0, y: 4.2, z: 0, r: 1.9 }, { x: 1.2, y: 3.4, z: 0.6, r: 1.3 }, { x: -1.2, y: 3.5, z: -0.5, r: 1.35 }, { x: 0, y: 5.5, z: 0.2, r: 1.25 }];
    this.instanced(crown(blobs, far ? 130 : 300, far ? 0.98 : 0.66, 5), this.leafMaterial(0.8), spots, tints, !far, false);
  }

  pine(spots: TreeSpot[]) {
    const p: THREE.BufferGeometry[] = [], k = '#6a4a3a';
    limb(p, V(0, -0.3, 0), V(0.5, 1.5, 0), 0.26, 0.2, k);
    limb(p, V(0.5, 1.45, 0), V(-0.1, 3, 0.2), 0.2, 0.14, k);
    limb(p, V(-0.1, 2.95, 0.2), V(0.4, 4.3, 0), 0.14, 0.07, k);
    limb(p, V(0.4, 1.7, 0), V(1.7, 2.3, 0.3), 0.1, 0.05, k);
    limb(p, V(-0.05, 2.8, 0.2), V(-1.4, 3.2, 0), 0.1, 0.05, k);
    this.instanced(mergeGeometries(p)!, solidMaterial, spots, null);
    const blobs = [{ x: 0.4, y: 4.6, z: 0, r: 1.15 }, { x: 1.7, y: 2.5, z: 0.3, r: 0.95 }, { x: -1.4, y: 3.5, z: 0, r: 1.0 }, { x: 0.3, y: 3.6, z: 0.9, r: 0.8 }];
    this.instanced(crown(blobs, 170, 0.5, 9, 0.4), this.leafMaterial(0.6), spots, ['#4a8562', '#40785b', '#558f65'], true, false);
  }

  bamboo(spots: TreeSpot[]) {
    const p: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const y = i * 1.05;
      limb(p, V(0, y - (i ? 0 : 0.4), 0), V(0, y + 1.02, 0), 0.085 - i * 0.004, 0.08 - i * 0.004, i % 2 ? '#7fae57' : '#8fba63', 6, true);
      limb(p, V(0, y + 0.99, 0), V(0, y + 1.05, 0), 0.098 - i * 0.004, 0.098 - i * 0.004, '#c9d8a0', 6, true);
    }
    this.instanced(mergeGeometries(p)!, windy(new THREE.MeshLambertMaterial({ vertexColors: true }), { sway: 0.5 }), spots, null);
    const blobs = [{ x: 0.2, y: 8.9, z: 0, r: 1.1 }, { x: -0.3, y: 7.4, z: 0.3, r: 1.15 }, { x: 0.3, y: 6.1, z: -0.3, r: 0.9 }];
    this.instanced(crown(blobs, 46, 0.62, 13, 0.9), this.leafMaterial(0.5), spots, ['#9cc465', '#86b659', '#b0cf74'], false, false);
  }

  bushes(spots: TreeSpot[]) {
    const blobs = [{ x: 0, y: 0.4, z: 0, r: 0.6 }, { x: 0.5, y: 0.3, z: 0.1, r: 0.42 }, { x: -0.45, y: 0.32, z: -0.1, r: 0.45 }];
    this.instanced(crown(blobs, 46, 0.3, 21), this.leafMaterial(1.2), spots, ['#5f9a55', '#77a857', '#e98fb0', '#6aa05a']);
  }

  /** Cỏ và hoa dại rải ở mọi chỗ trống. */
  meadow(count: number, area: { x0: number; x1: number; z0: number; z1: number }, blocked: (x: number, z: number) => boolean, { flowers: bloom = 0.16, tints = ['#8fb35c', '#9dbd63', '#7fa653', '#a9c46c'] }: { flowers?: number; tints?: string[] } = {}) {
    const tuft: number[] = [], col: number[] = [], nor: number[] = [], r = rng(11);
    for (let i = 0; i < 6; i++) {
      const a = r() * 6.28, w = 0.022, h = 0.13 + r() * 0.13, lx = Math.cos(a) * 0.07, lz = Math.sin(a) * 0.07, ox = (r() - 0.5) * 0.34, oz = (r() - 0.5) * 0.34;
      tuft.push(ox - Math.sin(a) * w, 0, oz + Math.cos(a) * w, ox + Math.sin(a) * w, 0, oz - Math.cos(a) * w, ox + lx, h, oz + lz);
      col.push(0.62, 0.68, 0.6, 0.62, 0.68, 0.6, 1.08, 1.1, 1);
      for (let k = 0; k < 3; k++) nor.push(0, 1, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tuft, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const spots: TreeSpot[] = [], flowers: TreeSpot[] = [];
    const palette = tints;
    for (let i = 0; i < count * 3 && spots.length < count; i++) {
      const x = area.x0 + this.r() * (area.x1 - area.x0), z = area.z0 + this.r() * (area.z1 - area.z0);
      if (blocked(x, z)) continue;
      const patch = noise2(x * 0.13, z * 0.13);
      if (patch < 0.34 && this.r() < 0.75) continue;
      spots.push({ x, z, s: 0.75 + this.r() * 0.8, tint: palette[Math.floor(this.r() * palette.length)] });
      if (patch > 0.62 && this.r() < bloom) flowers.push({ x: x + 0.2, z, s: 0.8 + this.r() * 0.5, tint: ['#ffffff', '#ffd95c', '#f7a7c0', '#b9a2ea'][Math.floor(noise2(x * 0.07, z * 0.07 + 40) * 4) % 4] });
    }
    this.instanced(g, windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 7 }), spots, palette, false, true, true);
    const f = new THREE.CircleGeometry(0.075, 5).toNonIndexed();
    f.rotateX(-Math.PI / 2); f.translate(0, 0.22, 0); f.deleteAttribute('uv');
    this.instanced(f, windy(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), { sway: 7 }), flowers, ['#fff'], false, true, true);
  }

  /** Mạ non trên các thửa ruộng. */
  rice(paddies: { x0: number; x1: number; z0: number; z1: number }[]) {
    const g: number[] = [], c: number[] = [], n: number[] = [], r = rng(3);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28, w = 0.035, h = 0.55 + r() * 0.2;
      g.push(-Math.sin(a) * w, 0, Math.cos(a) * w, Math.sin(a) * w, 0, -Math.cos(a) * w, Math.cos(a) * 0.2, h, Math.sin(a) * 0.2);
      c.push(0.6, 0.7, 0.5, 0.6, 0.7, 0.5, 1.05, 1.1, 0.95);
      for (let k = 0; k < 3; k++) n.push(0, 1, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const spots: TreeSpot[] = [];
    for (const p of paddies)
      for (let x = p.x0 + 0.9; x < p.x1 - 0.5; x += 0.85)
        for (let z = p.z0 + 0.8; z < p.z1 - 0.5; z += 0.6)
          spots.push({ x: x + (r() - 0.5) * 0.1, y: 0.05, z: z + (r() - 0.5) * 0.1, s: 0.85 + r() * 0.35 });
    this.instanced(geo, windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 5 }), spots, ['#8cc152', '#9ccb5d', '#7eb54c'], false, true, true);
  }
}

export interface TerrainOptions {
  height: Height;
  /** Tô màu mặt đất: ghi kết quả vào `c`. */
  paint: (x: number, z: number, c: THREE.Color, y: number) => void;
  /** Nửa cạnh, mét. */
  half?: number;
  seg?: number;
  /** 0 = lưới đều, 0.5 = dày ở giữa và thưa dần ra ngoài. */
  warp?: number;
  center?: [number, number];
}

/** Mặt đất. */
export function terrain({ height, paint, half = 150, seg = 170, warp = 0.5, center = [0, 0] }: TerrainOptions): THREE.Mesh {
  const at = (u: number) => half * ((1 - warp) * u + warp * u * u * u);
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], c = new THREE.Color();
  for (let j = 0; j <= seg; j++)
    for (let i = 0; i <= seg; i++) {
      const x = center[0] + at((i / seg) * 2 - 1), z = center[1] + at((j / seg) * 2 - 1), y = height(x, z);
      pos.push(x, y, z);
      uv.push(x / 5, z / 5);
      paint(x, z, c, y);
      col.push(c.r, c.g, c.b);
      if (i < seg && j < seg) { const k = j * (seg + 1) + i; idx.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const r = rng(5);
  const map = canvasTexture(256, 256, (k) => {
    k.fillStyle = '#f1f1f1'; k.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const v = Math.round(205 + r() * 50);
      k.fillStyle = `rgba(${v},${v},${v},.7)`;
      k.fillRect(r() * 256, r() * 256, 1 + r() * 2, 4 + r() * 7);
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, map }));
  m.material.userData.keep = true; // mặt đất không bao giờ bị khoét (xem seeThrough)
  m.receiveShadow = true;
  return m;
}

export interface Path { w: number; pts: [number, number][] }
export const inRect = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number, pad = 0) =>
  x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;

/** Khoảng cách tới mép đường gần nhất (âm nếu đang ở trên đường). */
export function pathDist(paths: Path[], x: number, z: number): number {
  let best = Infinity;
  for (const p of paths)
    for (let i = 1; i < p.pts.length; i++) {
      const [ax, az] = p.pts[i - 1], dx = p.pts[i][0] - ax, dz = p.pts[i][1] - az;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - p.w / 2);
    }
  return best;
}

/** Bảng màu mặt đường: [vữa, ...đá]. */
export const PAVING = {
  cobble: ['#b5a68f', '#d9d0c0', '#cfc5b4', '#e2dacb', '#c8bfb0', '#d6c9b6'],
  slate: ['#7d8288', '#a3a8ab', '#969ca1', '#b0b4b5', '#8c9399', '#a9a7a3'],
  earth: ['#b59a78', '#c4aa86', '#bfa37e', '#cbb391', '#b99d78', '#c7ae8a'],
};

/** Dải đường lát đá bám theo mặt đất. */
export function pathMesh(paths: Path[], height: Height, paving: string[] = PAVING.cobble): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  paths.forEach((p, k) => {
    const curve = new THREE.CatmullRomCurve3(p.pts.map(([x, z]) => V(x, 0, z)), false, 'catmullrom', 0.2);
    const len = curve.getLength(), n = Math.ceil(len / 0.8), base0 = pos.length / 3, cols = 4;
    for (let i = 0; i <= n; i++) {
      const c = curve.getPointAt(i / n), t = curve.getTangentAt(i / n);
      for (let j = 0; j <= cols; j++) {
        const s = (j / cols - 0.5) * p.w * (0.97 + 0.05 * noise2(i * 0.4, k * 7));
        const x = c.x - t.z * s, z = c.z + t.x * s;
        pos.push(x, height(x, z) + 0.035 + (paths.length - k) * 0.003, z);
        uv.push(s / 3.2, (i / n) * len / 3.2);
        if (i < n && j < cols) { const a = base0 + i * (cols + 1) + j, b = a + cols + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const r = rng(17);
  const map = canvasTexture(512, 512, (c) => {
    c.fillStyle = paving[0]; c.fillRect(0, 0, 512, 512);
    const n = 6, s = 512 / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const tone = paving[1 + Math.floor(r() * (paving.length - 1))];
      const ox = (y % 2) * s * 0.5, g2 = 3 + r() * 2;
      for (const wrap of [0, -512]) {
        c.fillStyle = tone;
        c.beginPath();
        c.roundRect(x * s + ox + g2 + wrap, y * s + g2, s - g2 * 2, s - g2 * 2, 10 + r() * 8);
        c.fill();
      }
    }
    for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '90,75,60' : '255,255,255'},.10)`; c.fillRect(r() * 512, r() * 512, 3, 3); }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.material.userData.keep = true;
  m.receiveShadow = true;
  return m;
}

/** Cánh hoa rơi quanh người chơi, tính hoàn toàn trên GPU. */
export class Petals {
  readonly mesh: THREE.Mesh;
  private center = { value: new THREE.Vector3() };
  private amount = { value: 1 };

  constructor(count: number) {
    const base = new THREE.PlaneGeometry(0.12, 0.12);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.attributes.position = base.attributes.position;
    g.instanceCount = count;
    const r = rng(99), seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = r();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true,
      uniforms: { uTime: shared.time, uCenter: this.center, uAmount: this.amount, uGlow: shared.glow },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform float uTime,uAmount; uniform vec3 uCenter; varying float vShade; varying float vA; varying vec2 vQ;
        void main(){ vQ=position.xy/.06;
          vec3 box=vec3(46.,13.,46.);
          vec3 o=aSeed.xyz*box+vec3(uTime*(.5+aSeed.w*.5),-uTime*(.55+aSeed.w*.45),uTime*.28);
          o.x+=sin(uTime*.9+aSeed.w*40.)*.7; o.z+=cos(uTime*.7+aSeed.w*30.)*.6;
          vec3 q=mod(o-uCenter,box)-box*.5; q.y+=box.y*.5-1.;
          float s=uTime*(1.2+aSeed.w*2.)+aSeed.x*30.;
          vec3 p=position; float a=s,b=s*.7;
          p.yz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.yz; p.xy=mat2(cos(b),-sin(b),sin(b),cos(b))*p.xy;
          vShade=.88+.12*sin(s); float vd=distance(cameraPosition,uCenter+q); vA=step(aSeed.w,uAmount)*step(1.8,vd)*smoothstep(25.,15.,vd);
          gl_Position=projectionMatrix*viewMatrix*vec4(uCenter+q+p,1.);
        }`,
      fragmentShader: 'varying float vShade,vA; varying vec2 vQ; uniform float uGlow; void main(){ float d=length(vec2(vQ.x*1.55*(1.+.25*vQ.y),vQ.y))+.22*smoothstep(.45,1.,vQ.y)*smoothstep(.35,.0,abs(vQ.x)); if(vA<.02||d>.96) discard; gl_FragColor=vec4(vec3(1.,.70,.79)*vShade*(1.-uGlow*.5),.95*vA);\n#include <colorspace_fragment>\n}',
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4; // vẽ sau mặt nước, nếu không cánh hoa mờ sẽ hoà với đáy hồ tối
  }
  update(p: THREE.Vector3, amount: number) { this.center.value.copy(p); this.amount.value = amount; }
}
