import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, noise2, rng, smooth } from '../../core/math';
import { DETAIL_LAYER } from '../../render/quality';
import { canvasTexture, shared } from '../kit';
import { Flora, V, crown, leafTexture, windy, type Blob, type TreeSpot } from '../nature';
import type { Sky } from '../sky';
import { ALL_PATHS, BEDS, CLEARING, GATE, HOKORA_AT, RAIL_Z, RYOKAN, beach, bedDist, clearing, foot, gardenWalk, height, inBed, outside, shore, shoreDist, trailAt, TRAIL_STEPS, wayDist } from './fuji-layout';

/** Một bản sao đặt tự do. Bỏ trống `y` thì bám mặt đất. */
export interface Item { x: number; z: number; y?: number; ry?: number; rx?: number; rz?: number; s: number; sy?: number; tint?: THREE.ColorRepresentation }
export interface ScatterOptions { shadow?: boolean; receive?: boolean; detail?: boolean; cell?: number }

/** Rải nhiều bản sao có hướng tuỳ ý, chia ô để phần ngoài khung hình không tốn sức vẽ. */
export function scatter(into: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, items: Item[], o: ScatterOptions = {}) {
  const { shadow = false, receive = true, detail = false, cell = 44 } = o, cells = new Map<string, Item[]>();
  for (const s of items) { const k = `${Math.floor(s.x / cell)},${Math.floor(s.z / cell)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(s); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), c = new THREE.Color(), tinted = items.some((s) => s.tint !== undefined);
  for (const list of cells.values()) {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((s, i) => {
      m.compose(V(s.x, s.y ?? height(s.x, s.z), s.z), q.setFromEuler(e.set(s.rx ?? 0, s.ry ?? 0, s.rz ?? 0)), V(s.s, s.sy ?? s.s, s.s));
      mesh.setMatrixAt(i, m);
      if (tinted) mesh.setColorAt(i, c.set(s.tint ?? '#ffffff'));
    });
    mesh.castShadow = shadow; mesh.receiveShadow = receive;
    mesh.computeBoundingSphere(); mesh.boundingSphere!.radius += 1;
    if (detail) mesh.layers.set(DETAIL_LAYER);
    into.add(mesh);
  }
}

/** Gom tam giác kèm màu và pháp tuyến cho các mẫu cây cỏ nhỏ. */
class Sprig {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private t: number[] = [];
  tri(a: number[], b: number[], d: number[], ca: number[], cb = ca, cd = ca, nor = [0, 1, 0], uv = [0, 0, 1, 0, 0.5, 1]) { this.p.push(...a, ...b, ...d); this.c.push(...ca, ...cb, ...cd); this.n.push(...nor, ...nor, ...nor); this.t.push(...uv); }
  /** Tấm vuông tâm `o`, hai cạnh nửa `u`, `v`. */
  card(o: number[], u: number[], v: number[], col: number[], nor = [0, 1, 0]) {
    const at = (a: number, b: number) => o.map((k, i) => k + u[i] * a + v[i] * b), A = at(-1, -1), B = at(1, -1), C = at(1, 1), D = at(-1, 1);
    this.tri(A, B, C, col, col, col, nor, [0, 0, 1, 0, 1, 1]); this.tri(A, C, D, col, col, col, nor, [0, 0, 1, 1, 0, 1]);
  }
  done(uv = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2));
    return g;
  }
}

/** Cụm hoa năm cánh vẽ bằng thang xám; màu thật đến từ màu từng bụi. */
function flowerTexture(px: number, count: number, radius: number, notch: boolean, heart: string) {
  const r = rng(px + count);
  return canvasTexture(px, px, (c) => {
    for (let i = 0; i < count; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * (px / 2 - radius * 1.25), R = radius * (0.8 + r() * 0.45), g = Math.round(212 + (i / count) * 43), turn = r() * 6.28;
      c.save(); c.translate(px / 2 + Math.cos(a) * d, px / 2 + Math.sin(a) * d); c.rotate(turn); c.scale(1, 0.72 + r() * 0.28);
      for (let k = 0; k < 5; k++) {
        c.save(); c.rotate((k * Math.PI * 2) / 5); c.fillStyle = `rgb(${g},${g},${g})`; c.beginPath();
        c.moveTo(0, 0); c.bezierCurveTo(-R * 0.62, -R * 0.35, -R * 0.5, -R * 1.02, -R * 0.12, -R); if (notch) c.lineTo(0, -R * 0.84); c.lineTo(R * 0.12, -R); c.bezierCurveTo(R * 0.5, -R * 1.02, R * 0.62, -R * 0.35, 0, 0);
        c.fill(); c.restore();
      }
      c.fillStyle = heart; c.beginPath(); c.arc(0, 0, R * 0.2, 0, 6.3); c.fill();
      c.restore();
    }
  });
}

// ——— Cây lá: thân và tán chung một lưới, mỗi ô chỉ tốn một lệnh vẽ ———
/** Màu lá từng loài; `WILD` là anh đào núi lẫn trong rừng. */
const CEDAR = ['#3d6b4f', '#355f49', '#467657'], GREEN = ['#7aac56', '#659a54', '#92bb5d', '#589059'], NEEDLE = ['#4a8562', '#40785b', '#558f65'], SHRUB = ['#5f9a55', '#77a857', '#e98fb0', '#6aa05a'], WILD = '#fbd3dc';
/** Một điểm luôn kín lá trong `leafTexture`, để tô thân cây đặc bằng cùng vật liệu với tán. */
const SOLID_UV = [66 / 128, 1 - 70 / 128];
/** `tint`: màu lá sẽ nhân vào cả cây; chia sẵn cho nó để thân vẫn đúng màu gỗ. */
function joined(wood: THREE.BufferGeometry[], leaves: THREE.BufferGeometry, tint = '#ffffff') {
  const t = new THREE.Color(tint);
  for (const g of wood) {
    const c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) / t.r, c.getY(i) / t.g, c.getZ(i) / t.b);
    const n = g.attributes.position.count, uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) uv.set(SOLID_UV, i * 2); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  return mergeGeometries([...wood, leaves])!;
}
type Grown = { near: THREE.BufferGeometry; far: THREE.BufferGeometry };
/** Tán lá đung đưa rất nhẹ vì thân nằm chung lưới. */
const foliage = () => windy(new THREE.MeshLambertMaterial({ map: leafTexture(), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide }), { sway: 0.4, fade: true });
function cedarTree(): Grown {
  const wood = () => { const w: THREE.BufferGeometry[] = []; bough(w, [V(0, -0.6, 0), V(0, 0.3, 0), V(0.03, 4, 0), V(0, 9.5, 0.04), V(0, 14.2, 0)], [0.6, 0.42, 0.34, 0.2, 0.05], 7, '#8a5a46', '#7a4d3c'); return w; };
  const blobs: Blob[] = Array.from({ length: 12 }, (_, i) => { const t = i / 11, a = i * 2.4, R = 1.55 * (1 - t * 0.85); return { x: Math.cos(a) * R * 0.55, y: 4 + t * 11, z: Math.sin(a) * R * 0.55, r: R * 0.95 + 0.25 }; });
  return { near: joined(wood(), crown(blobs, 230, 0.8, 41, 0.75), CEDAR[0]), far: joined(wood(), crown(blobs, 74, 1.35, 41, 0.75), CEDAR[0]) };
}
function broadTree(tint: string): Grown {
  const wood = () => { const w: THREE.BufferGeometry[] = []; bough(w, [V(0, -0.5, 0), V(0.05, 0.8, 0), V(-0.05, 2, 0.06), V(0.05, 3.6, 0)], [0.42, 0.29, 0.22, 0.12], 6, '#75604e', '#6a5545'); bough(w, [V(-0.03, 1.8, 0.04), V(0.7, 2.7, 0.3), V(1.2, 3.5, 0.6)], [0.13, 0.08, 0.04], 4, '#6a5545', '#6a5545'); bough(w, [V(-0.03, 1.6, 0.04), V(-0.7, 2.6, -0.2), V(-1.2, 3.5, -0.5)], [0.13, 0.08, 0.04], 4, '#6a5545', '#6a5545'); return w; };
  const blobs: Blob[] = [{ x: 0, y: 4.2, z: 0, r: 1.9 }, { x: 1.25, y: 3.5, z: 0.6, r: 1.35 }, { x: -1.25, y: 3.6, z: -0.5, r: 1.4 }, { x: 0, y: 5.5, z: 0.2, r: 1.3 }];
  return { near: joined(wood(), crown(blobs, 230, 0.74, 5), tint), far: joined(wood(), crown(blobs, 72, 1.2, 5), tint) };
}
/** Thông đen: thân uốn, tán xếp tầng phẳng như trong tranh. */
function pineTree() {
  const w: THREE.BufferGeometry[] = [], K = '#8a5d48', D = '#7a4f3d';
  bough(w, [V(0, -0.5, 0), V(0.12, 0.5, 0), V(0.55, 1.6, 0.05), V(0.2, 2.6, 0.2), V(-0.12, 3.3, 0.15), V(0.35, 4.4, 0)], [0.36, 0.26, 0.21, 0.17, 0.12, 0.05], 7, K, D);
  for (const pts of [[V(0.5, 1.7, 0.05), V(1.1, 2.1, 0.2), V(1.9, 2.35, 0.35)], [V(0, 2.9, 0.2), V(-0.7, 3.1, 0.05), V(-1.5, 3.3, -0.1)], [V(0.3, 2.4, 0.15), V(0.4, 2.8, 0.7), V(0.35, 3.1, 1.2)], [V(0.1, 3.6, 0.1), V(0.6, 3.9, -0.5), V(0.9, 4, -0.9)]]) bough(w, pts, [0.11, 0.07, 0.03], 5, K, D);
  const pad = (x: number, y: number, z: number, R: number): Blob[] => [{ x, y, z, r: R * 0.62 }, { x: x + R * 0.55, y: y - 0.05, z: z + 0.1, r: R * 0.48 }, { x: x - R * 0.5, y: y - 0.03, z: z - 0.15, r: R * 0.5 }, { x: x + 0.05, y: y - 0.04, z: z + R * 0.45, r: R * 0.42 }];
  return joined(w, crown([...pad(0.4, 4.7, 0, 1.3), ...pad(1.85, 2.6, 0.35, 1.15), ...pad(-1.5, 3.55, -0.1, 1.2), ...pad(0.35, 3.35, 1.15, 0.95), ...pad(0.95, 4.2, -0.9, 0.9)], 330, 0.36, 9, 0.42), NEEDLE[0]);
}
const bushGeometry = () => crown([{ x: 0, y: 0.4, z: 0, r: 0.6 }, { x: 0.5, y: 0.3, z: 0.1, r: 0.42 }, { x: -0.45, y: 0.32, z: -0.1, r: 0.45 }], 44, 0.3, 21);
const turned = (l: TreeSpot[], tints: string[]): Item[] => l.map((t) => ({ ...t, ry: Math.abs(t.x * 12.9 + t.z * 7.7) % 6.28, tint: t.tint ?? tints[Math.abs(Math.round(t.x * 7 + t.z * 13)) % tints.length] }));
/** Chỉ cây đủ gần chỗ chơi mới cần lá dày và bóng đổ. */
const CELL = 88;

// ——— Anh đào Somei-yoshino ———
export interface SakuraShape { /** Tầm vươn của cành, m. */ reach: number; /** Độ nghiêng thân về +X cục bộ (phía mặt nước). */ lean: number; /** Cành phía +X rủ xuống bao nhiêu mét. */ drop: number; cards: number }
/** Cành cong liền khối: quét vòng tròn dọc các điểm, bán kính nhỏ dần. `ring` tô vân ngang sáng của vỏ anh đào. */
function bough(parts: THREE.BufferGeometry[], pts: THREE.Vector3[], radii: number[], seg: number, color: string, ring?: string) {
  const pos: number[] = [], col: number[] = [], a = new THREE.Color(color), b = new THREE.Color(ring ?? '#c2a0a5'), c = new THREE.Color(), t = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), last = pts.length - 1;
  const rings = pts.map((p, i) => {
    t.subVectors(pts[Math.min(last, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    if (i === 0) u.set(1, 0.01, 0.02).cross(t).normalize(); else u.addScaledVector(t, -u.dot(t)).normalize();
    w.crossVectors(t, u);
    return Array.from({ length: seg }, (_, k) => { const q = (k / seg) * 6.2832; return p.clone().addScaledVector(u, Math.cos(q) * radii[i]).addScaledVector(w, Math.sin(q) * radii[i]); });
  });
  for (let i = 0; i < last; i++) for (let k = 0; k < seg; k++) { const n = (k + 1) % seg, A = rings[i][k], B = rings[i][n], D = rings[i + 1][n], E = rings[i + 1][k]; for (const v of [A, B, D, A, D, E]) { pos.push(v.x, v.y, v.z); c.copy(a).lerp(b, ring ? (i % 3 === 1 ? 1 : 0) : Math.pow(i / last, 1.3)).toArray(col, col.length); } } // ngọn cành ngả màu hồng tro cho lẫn vào hoa
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); parts.push(g);
}
const bezier = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: number) => new THREE.QuadraticBezierCurve3(a, b, c).getPoints(n);
const taper = (n: number, a: number, b: number) => Array.from({ length: n }, (_, i) => lerp(a, b, Math.pow(i / (n - 1), 0.8)));
/** Cây cao khoảng 6 m khi s = 1: thân ngắn hơi vặn, chẻ sớm thành sáu cành lớn vươn cong, hoa bám dọc cành. */
function sakuraTree(seed: number, o: SakuraShape) {
  const r = rng(seed), wood: THREE.BufferGeometry[] = [], blobs: Blob[] = [], K = '#64504f', T = '#77625f', RING = '#7c6763';
  const fork = V(o.lean * 0.62, 1.9, (r() - 0.5) * 0.3), sway = V(o.lean * 0.1 + (r() - 0.5) * 0.22, 0.95, (r() - 0.5) * 0.2);
  const trunk = [V(0, -0.6, 0), V(0, 0.04, 0), ...new THREE.QuadraticBezierCurve3(V(0, 0.22, 0), sway.multiplyScalar(1.5).setY(0.95), fork).getPoints(9)];
  bough(wood, trunk, trunk.map((p) => 0.235 + 0.16 * Math.pow(clamp(1 - p.y / 1.1, 0, 1.4), 2.4)), 9, T, RING);
  const spray = (p: THREE.Vector3, size: number, dy = 0) => blobs.push({ x: p.x, y: p.y + dy, z: p.z, r: size }), n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + (r() - 0.5) * 0.45, c = Math.cos(a), s = Math.sin(a), L = o.reach * (0.82 + r() * 0.32) * (1 + o.lean * 0.28 * c), low = o.drop * smooth(0.1, 1, c);
    const end = V(fork.x + c * L * 1.1, fork.y + 2 + r() * 0.6 - low * 1.15, fork.z + s * L * 1.1), mid = V(fork.x + c * L * 0.42, fork.y + 1.9 + r() * 0.5 - low * 0.1, fork.z + s * L * 0.42);
    const main = bezier(V(fork.x - c * 0.08, fork.y - 0.3, fork.z - s * 0.08), mid, end, 7); bough(wood, main.slice(0, 7), taper(8, 0.14, 0.022).slice(0, 7), 6, K); // dừng trước ngọn để không lòi que gỗ khỏi chùm hoa
    spray(main[3], 0.86, 0.62); spray(main[5], 1.02, 0.25); spray(main[6], 0.88, 0.08); spray(main[7], 0.7);
    for (const t of [-1, 1]) {
      const b = a + t * (0.45 + r() * 0.4), from = main[2 + (t > 0 ? 1 : 0)], q = V(from.x + Math.cos(b) * L * 0.5, from.y + 0.7 + r() * 0.8 - low * 0.4, from.z + Math.sin(b) * L * 0.5);
      bough(wood, bezier(from, from.clone().lerp(q, 0.4).add(V(0, 0.26, 0)), from.clone().lerp(q, 0.72), 3), taper(4, 0.062, 0.018), 4, K); spray(q, 0.92 + r() * 0.16); spray(from.clone().lerp(q, 0.55), 0.7, 0.42);
    }
    // Cành rủ mềm về phía nước, hoa kết thành chùm tới tận ngọn
    if (low > 0.5) for (let k = 0; k < 3; k++) { const b = a + (k - 1) * 0.42, from = main[5 + (k === 1 ? 1 : 0)], tip = V(from.x + Math.cos(b) * (0.7 + r() * 0.5), from.y - 0.85 - r() * 0.75, from.z + Math.sin(b) * (0.7 + r() * 0.5)), arc = bezier(from, V(tip.x, from.y + 0.12, tip.z), tip, 4); bough(wood, arc, taper(5, 0.03, 0.008), 3, K); spray(arc[2], 0.44); spray(arc[3], 0.36); spray(tip, 0.27); }
  }
  const top = V(fork.x - o.lean * 0.1, fork.y + 2.6, 0.1);
  bough(wood, bezier(V(fork.x, fork.y - 0.3, fork.z), V(fork.x + 0.3, fork.y + 1.2, fork.z - 0.25), top, 4), taper(5, 0.15, 0.018), 6, K);
  spray(top, 1.18, 0.55); spray(top.clone().add(V(0.85, 0, 0.5)), 0.95); spray(top.clone().add(V(-0.85, -0.1, -0.4)), 0.95); spray(top.clone().add(V(0.1, -0.2, -1)), 0.85);
  return { wood: mergeGeometries(wood)!, bloom: crown(blobs, o.cards, 0.42, seed + 1, 0.86) };
}

/** Hoa trong veo khi ngược nắng; đêm đến được đèn vàng hắt từ gốc lên, càng gần đèn càng rực. */
function blossomMaterial(map: THREE.Texture, uplight: number) {
  const m = windy(new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide }), { sway: 0.9, fade: true }), base = m.onBeforeCompile;
  m.customProgramCacheKey = () => `blossom:${uplight}`;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.uniforms.uGlow = shared.glow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vUp;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 rootP=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
      #else
        vec3 rootP=vec3(0.);
      #endif
      vUp=vec4(position.y,length(position.xz),fract(sin(dot(rootP.xz,vec2(12.9,78.2)))*437.5),0.);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vUp; uniform float uGlow;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.955,.965)*.1*(1.-uGlow); // cánh hoa mỏng cho nắng xuyên qua
        float up=smoothstep(6.6,1.9,vUp.x+vUp.y*.22)*(.55+.45*vUp.z);
        totalEmissiveRadiance+=diffuseColor.rgb*mix(vec3(.86,.46,.46),vec3(1.1,.74,.56),up)*(.1+up*.9)*uGlow*uGlow*${uplight.toFixed(2)};`);
  };
  return m;
}

/** Vỏ cây: tan dần khi che ống kính, đêm đến bắt chút ánh đèn vàng ở nửa thân dưới. */
function barkMaterial() {
  const m = windy(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), { sway: 0, fade: true }), base = m.onBeforeCompile;
  m.customProgramCacheKey = () => 'cherry-bark';
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.uniforms.uGlow = shared.glow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHigh=position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHigh; uniform float uGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vColor.rgb*vec3(1.,.58,.34)*(.08+.3*smoothstep(4.2,.2,vHigh))*uGlow*uGlow;');
  };
  return m;
}

export interface SakuraSpot extends Item { /** 0-1: cây dáng xoè đứng, 2-3: cây nghiêng mặt nước. */ kind: number; /** Có đèn hắt về đêm. */ lit?: boolean }
const PINK = ['#fdeaee', '#fbdde4', '#fce4e9', '#f9cfd9', '#fdf0f1', '#fad6de'];
const LAKEWARD = Math.PI / 2;

/** Vị trí từng cây anh đào của cả vùng. */
export function sakuraSpots(): SakuraSpot[] {
  const r = rng(1913), out: SakuraSpot[] = [];
  const add = (x: number, z: number, s: number, kind: number, ry: number, lit = true) => out.push({ x, z, s, kind, ry, lit, tint: PINK[Math.floor(r() * PINK.length)] });
  // Bốn cây ôm trục ga - cầu gỗ
  add(-9.4, 31, 1.5, 0, 0.4); add(10.4, 29.6, 1.42, 1, 2.2); add(-11.4, 16.6, 1.32, 1, 1.2); add(13.2, 17.4, 1.2, 0, 4);
  // Vòm hoa: hàng ngoài nghiêng ra mặt nước, hàng trong vươn qua lối đi
  for (let x = -27, i = 0; x > -139; x -= 7.6 + r() * 1.2, i++) {
    const jut = (r() - 0.5) * 1.4;
    if (Math.abs(x + 34) > 3.6 && Math.abs(x + 113.5) > 4) add(x, shore(x) + 2.05 + r() * 0.3, 1.18 + r() * 0.2, 2 + (i % 2), LAKEWARD + (r() - 0.5) * 0.5);
    add(x - 3.4 + jut, shore(x - 3.4) + 9.5 + r() * 0.5, 1.4 + r() * 0.2, i % 2 ? 2 : 0, LAKEWARD + (r() - 0.5) * 0.6);
    if (i % 3 === 1) add(x + jut, shore(x) + 16.5 + r() * 2, 1.25 + r() * 0.25, (i + 1) % 2, r() * 6, false);
  }
  // Mũi đá
  add(-171.6, -24.4, 1.12, 2, LAKEWARD + 0.5); add(-160.5, -4.8, 1.15, 1, 1); add(-170, 6, 1.3, 0, 2, false); add(-187, -7, 1.1, 1, 0.4, false);
  // Công viên và dọc đường ray
  add(61, gardenWalk(61) + 17.5, 1.5, 1, 0.8); add(126, shore(126) + 6, 1.1, 3, LAKEWARD); add(134, 18, 1.35, 0, 3); add(78, 36.5, 1.35, 0, 1.3); add(118, 38, 1.4, 1, 5);
  add(45, 26, 1.4, 1, 2, false); add(33, 33, 1.3, 0, 4, false); add(-27.5, 28.5, 1.35, 1, 3); add(-80, 36.5, 1.35, 0, 0.7, false); add(30, 48, 1.3, 1, 1, false); add(52, 49, 1.35, 0, 1, false); add(66, 51, 1.25, 1, 5, false);
  // Hai cây non bên cổng trời
  add(-115.5, 119.5, 0.92, 1, 0.3); add(-96.6, 121.6, 1.02, 0, 2.4);
  return out;
}

export interface FloraResult { group: THREE.Group; posts: { x: number; z: number; r: number }[] }

export function buildFlora(sky: Sky, lite: boolean, blocked: (x: number, z: number, pad: number) => boolean): FloraResult {
  const group = new THREE.Group(), posts: FloraResult['posts'] = [], f = new Flora(height), r = rng(77);
  group.add(f.group);

  // ——— Anh đào ———
  const cards = lite ? 320 : 620, shapes: SakuraShape[] = [{ reach: 3.1, lean: 0.12, drop: 0, cards }, { reach: 3.3, lean: 0.3, drop: 0.3, cards }, { reach: 3.5, lean: 0.95, drop: 1.7, cards }, { reach: 3.3, lean: 0.8, drop: 1.25, cards }];
  const map = flowerTexture(256, 88, 15, true, 'rgb(240,196,206)'), glow = blossomMaterial(map, 1), plain = blossomMaterial(map, 0.16), trees = sakuraSpots(), bark = barkMaterial();
  shapes.forEach((o, k) => {
    const g = sakuraTree(200 + k * 7, o), mine = trees.filter((t) => t.kind === k);
    scatter(group, g.wood, bark, mine.map((t) => ({ ...t, tint: undefined })), { shadow: true });
    scatter(group, g.bloom, glow, mine.filter((t) => t.lit), { shadow: true, receive: false }); scatter(group, g.bloom, plain, mine.filter((t) => !t.lit), { shadow: true, receive: false });
  });
  for (const t of trees) posts.push({ x: t.x, z: t.z, r: 0.4 * t.s });

  // ——— Rừng quanh lối mòn ———
  const [gx, gz] = [CLEARING.x, CLEARING.z], open = (x: number, z: number) => { const dz = gz + 4 - z; return dz > 0 && Math.abs(x - gx - dz * 0.026) < 6 + dz * 0.66 && z > 58; }; // khoảng nhìn từ cổng trời xuống hồ
  const near: TreeSpot[] = [], free = (x: number, z: number, gap: number, list = near) => !list.some((s) => Math.hypot(s.x - x, s.z - z) < gap);
  const put = (n: number, x0: number, x1: number, z0: number, z1: number, gap: number, ok: (x: number, z: number) => boolean, s0: number, s1: number, tint?: () => string | undefined) => {
    const out: TreeSpot[] = [];
    for (let i = 0; i < n * 14 && out.length < n; i++) { const x = lerp(x0, x1, r()), z = lerp(z0, z1, r()); if (!ok(x, z) || !free(x, z, gap) || blocked(x, z, 1.4)) continue; const t = { x, z, s: lerp(s0, s1, r()), tint: tint?.() }; out.push(t); near.push(t); }
    return out;
  };
  const wood = (x: number, z: number) => z - foot(x) > 1 && !open(x, z) && trailAt(x, z)[0] > 2.6 && clearing(x, z) > 1.5;
  const bambooZone = (x: number, z: number) => Math.hypot((x + 153) / 13, (z - 101) / 10) < 1;
  // Hai cây sugi cổ thụ canh lối vào khoảng đất trống
  const elders: TreeSpot[] = [{ x: -134.6, z: 113.6, s: 1.55 }, { x: -137.2, z: 122.6, s: 1.7 }]; near.push(...elders);
  const canes: TreeSpot[] = [];
  for (let i = 0; i < 700 && canes.length < (lite ? 45 : 86); i++) { const x = -166 + r() * 26, z = 91 + r() * 20; if (!bambooZone(x, z) || trailAt(x, z)[0] < 1.75 || !free(x, z, 0.8, canes)) continue; canes.push({ x, z, s: 0.9 + r() * 0.4 }); }
  f.bamboo(canes);
  const verge = (x: number, z: number) => { const d = trailAt(x, z)[0]; return wood(x, z) && !bambooZone(x, z) && d > 2.7 && d < 8.5; }; // hai bên lối mòn: dày để rừng khép lại trên đầu
  const cedars = [...elders, ...put(lite ? 22 : 46, -184, -112, 52, 138, 3, verge, 0.95, 1.45), ...put(lite ? 30 : 60, -190, -112, 54, 146, 3.6, (x, z) => wood(x, z) && !bambooZone(x, z), 0.95, 1.4)];
  const leafy = [...put(lite ? 14 : 30, -180, -112, 50, 138, 3.2, verge, 1, 1.5, () => (r() < 0.22 ? WILD : undefined)), ...put(lite ? 30 : 58, -184, -76, 50, 150, 3.8, (x, z) => wood(x, z) && !bambooZone(x, z), 1, 1.6, () => (r() < 0.16 ? WILD : undefined))];
  // Rìa rừng sau nhà cửa và quanh mũi đá
  leafy.push(...put(lite ? 40 : 88, -96, 196, 44, 92, 4.4, (x, z) => z - foot(x) > 1 && Math.abs(z - RAIL_Z) > 4.4 && wood(x, z), 1.05, 1.7, () => (r() < 0.14 ? WILD : undefined)));
  leafy.push(...put(26, -214, -160, 0, 44, 4, (x, z) => outside(x, z) > 2.4 && shoreDist(x, z) > 5 && (x > -196 || z < 30) && wayDist(x, z) > 2, 1, 1.5));
  leafy.push(...put(22, 138, 190, 2, 40, 4.2, (x, z) => outside(x, z) > 1.2 && shoreDist(x, z) > 4, 1.05, 1.6, () => (r() < 0.2 ? WILD : undefined)));
  // Thông già trên mũi đá, trước ryokan và cuối công viên
  const pines: TreeSpot[] = [{ x: -191, z: -18.8, s: 1.2 }, { x: -181, z: -1.6, s: 1.5 }, { x: -168.6, z: -3.2, s: 1.3 }, { x: -160.6, z: -22.4, s: 0.95 }, { x: -192, z: -12, s: 1.45 }, { x: -176.4, z: 2.4, s: 1.2 }, { x: -155.4, z: 3.4, s: 1.05 }, { x: -174, z: 7.5, s: 1.6 }, { x: RYOKAN.x - 13, z: RYOKAN.z - 12.6, s: 1.05 }, { x: RYOKAN.x + 15.6, z: RYOKAN.z - 13, s: 0.95 }, { x: 137.5, z: 5, s: 1.3 }, { x: 141.6, z: 9, s: 1.5 }, { x: 24.5, z: 9.8, s: 1 }, { x: 139.6, z: 14, s: 1.2 }, { x: -20.5, z: 41, s: 1 }];
  const leafMat = foliage(), close = (s: TreeSpot) => !lite && outside(s.x, s.z) < 9;
  for (const [g, list, tints] of [[cedarTree(), cedars, CEDAR], [broadTree(GREEN[0]), leafy.filter((t) => !t.tint), GREEN], [broadTree(WILD), leafy.filter((t) => t.tint), [WILD]]] as const) { scatter(group, g.near, leafMat, turned(list.filter(close), [...tints]), { shadow: true, receive: false, cell: CELL }); scatter(group, g.far, leafMat, turned(list.filter((s) => !close(s)), [...tints]), { shadow: true, receive: false, cell: CELL }); }
  scatter(group, pineTree(), leafMat, turned(pines, NEEDLE), { shadow: true, receive: false, cell: CELL });
  for (const s of [...cedars, ...leafy, ...pines]) if (outside(s.x, s.z) < 1.5) posts.push({ x: s.x, z: s.z, r: 0.36 * s.s });
  for (const s of canes) if (outside(s.x, s.z) < 1) posts.push({ x: s.x, z: s.z, r: 0.12 });

  const shrubs = hillside(group, leafMat, r, lite, open, blocked, near);
  forest(group, r, lite, open);
  shoreline(group, lite, posts);
  garden(group, lite);

  // ——— Bụi thấp, cỏ, cánh hoa rụng ———
  const bushes: TreeSpot[] = [];
  // Đỗ quyên cắt tròn viền trục quảng trường
  for (const side of [-1, 1]) for (let z = 13.4, i = 0; z < 50; z += 1.25, i++) { const x = side * (5.1 + (i % 2) * 0.12); if (blocked(x, z, 0.45) || wayDist(x, z) < 0.3 || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1)) continue; bushes.push({ x, z, s: 0.72 + r() * 0.12, tint: i % 3 === 1 ? '#f0a3bf' : '#6d9d55' }); }
  for (let i = 0; i < 1500 && bushes.length < (lite ? 110 : 215); i++) {
    const x = -196 + r() * 336, z = shore(x) + 3 + r() * 118, w = wayDist(x, z), o = outside(x, z);
    if (w < 0.5 || w > 5 || o > 6 || shoreDist(x, z) < 6.8 && x > -140 && x < 50 || inBed(x, z) || BEDS.some((b) => bedDist(b, x, z) < 0.7) || blocked(x, z, 0.8) || Math.abs(x) < 7 && z > 6 && z < 60 || Math.abs(z - RAIL_Z) < 3.4 && x > -30 || Math.hypot(x - GATE.x, z - 122) < 12 || (x > -188 && x < -168 && z < -9) || !free(x, z, 1, bushes)) continue;
    bushes.push({ x, z, s: 0.75 + r() * 0.7 });
  }
  scatter(group, bushGeometry(), leafMat, turned([...bushes, ...shrubs], SHRUB), { shadow: true, receive: false, cell: CELL });
  for (const b of [...bushes, ...shrubs]) if (outside(b.x, b.z) < 0.7) posts.push({ x: b.x, z: b.z, r: 0.44 * b.s });
  const noGrass = (x: number, z: number) => shoreDist(x, z) < 1 || wayDist(x, z) < 0.1 || blocked(x, z, 0.1) || !!inBed(x, z) || (z > 52 && z < 62 && x > -24 && x < 150) || (beach(x) > 0.4 && shoreDist(x, z) < 6) || outside(x, z) > 7;
  f.meadow(lite ? 3000 : 6600, { x0: -196, x1: 142, z0: -34, z1: 44 }, noGrass, { flowers: 0.12 });
  f.meadow(lite ? 700 : 1900, { x0: -170, x1: -90, z0: 44, z1: 132 }, noGrass, { flowers: 0.22, tints: ['#7fa050', '#8fae5a', '#6f9448', '#9ab765'] });
  verges(group, r, lite, blocked);
  petals(group, trees, r, lite);
  group.add(raft(sky));
  return { group, posts };
}

// ——— Rừng xa: khối gọn, màu theo mảng như tranh khắc gỗ ———
const DARK_LEAF = ['#476f5a', '#3f6552', '#517a5e', '#456b5c'], FRESH_LEAF = ['#7fa35c', '#92b066', '#6f9a5c', '#a5b872'];
type FarTree = Item & { round: boolean; /** Đủ gần để thấy lá: dùng tán lá thưa thay cho khối. */ leafy?: boolean; /** Ở tít xa trong sương: chỉ cần một khối. */ mote?: boolean };
/** Trồng cây xa: `round` là tán tròn, còn lại là lá kim. */
export function farTrees(into: THREE.Object3D, list: FarTree[], cell = 190) {
  const shade = (g: THREE.BufferGeometry, lo: string, hi: string, y0: number, y1: number) => {
    const n = g.index ? g.toNonIndexed() : g, p = n.attributes.position, a = new THREE.Color(lo), b = new THREE.Color(hi), c = new THREE.Color(), col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.copy(a).lerp(b, clamp((p.getY(i) - y0) / (y1 - y0), 0, 1)).toArray(col, i * 3);
    n.setAttribute('color', new THREE.BufferAttribute(col, 3)); n.deleteAttribute('uv'); n.computeVertexNormals();
    return n;
  };
  const spruce: THREE.BufferGeometry[] = [], oak: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) { const g = new THREE.ConeGeometry(2.5 - i * 0.52, 4.1 - i * 0.35, 7, 1, true); g.rotateY(i * 1.3); g.translate((i % 2 - 0.5) * 0.16, 3.1 + i * 2.25, 0); spruce.push(shade(g, '#8b9a94', '#ffffff', 1 + i * 2.25, 5.4 + i * 2.25)); }
  for (const [x, y, z, s] of [[0.2, 4.7, 0, 3], [-1.1, 3.5, 0.5, 2.3]]) { const g = new THREE.IcosahedronGeometry(s, 0); g.rotateY(x * 3); g.scale(1, 0.84, 1); g.translate(x, y, z); oak.push(shade(g, '#8d9a92', '#ffffff', 1.6, 7.4)); }
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const cone = shade(new THREE.ConeGeometry(2.5, 6.4, 6, 1, true).translate(0, 4.4, 0), '#8b9a94', '#ffffff', 1, 8), peak = shade(new THREE.ConeGeometry(1.7, 5.4, 6, 1, true).rotateY(0.5).translate(0.1, 8.2, 0), '#a4b0aa', '#ffffff', 5.5, 11), drop = shade(new THREE.IcosahedronGeometry(3.3, 0).scale(1, 0.95, 1).translate(0, 4.2, 0), '#8d9a92', '#ffffff', 1.6, 7.2);
  for (const [geo, pick] of [[mergeGeometries(spruce)!, (t: FarTree) => !t.round && !t.mote], [mergeGeometries(oak)!, (t: FarTree) => t.round && !t.leafy && !t.mote], [mergeGeometries([cone, peak])!, (t: FarTree) => !t.round && !!t.mote], [drop, (t: FarTree) => t.round && !!t.mote]] as const) scatter(into, geo, mat, list.filter(pick), { cell, receive: false });
  const mid = list.filter((t) => t.leafy); if (!mid.length) return;
  const trunk: THREE.BufferGeometry[] = []; bough(trunk, [V(0, -0.4, 0), V(0.05, 1.6, 0), V(0, 3.4, 0.1)], [0.3, 0.22, 0.16], 4, '#5d4a3c', '#5d4a3c');
  scatter(into, joined(trunk, crown([{ x: 0, y: 4.4, z: 0, r: 2.3 }, { x: 1.4, y: 3.5, z: 0.6, r: 1.6 }, { x: -1.4, y: 3.7, z: -0.5, r: 1.7 }, { x: 0.1, y: 6, z: 0.1, r: 1.5 }], 48, 1.32, 71, 0.9)), foliage(), mid, { cell: 110, receive: false });
}
function forest(into: THREE.Group, r: () => number, lite: boolean, open: (x: number, z: number) => boolean) {
  const list: FarTree[] = [];
  const plant = (x: number, z: number, s: number, e = 99) => {
    const y = height(x, z) - 0.5, kind = noise2(x * 0.02 + 9, z * 0.02), ry = r() * 6;
    const round = kind + (r() - 0.5) * 0.35 >= 0.52;
    list.push({ x, y, z, ry, round, leafy: round && x > -230 && x < 200 && (e < 46 || outside(x, z) < 46), mote: e > 100 || x < -330 || x > 300, s: s * (0.82 + r() * 0.5), tint: !round ? DARK_LEAF[Math.floor(r() * 4)] : r() < 0.13 ? '#f4cdd6' : FRESH_LEAF[Math.floor(r() * 4)] });
  };
  const grid = (step: number, x0: number, x1: number, e0: number, e1: number, s: number) => {
    for (let x = x0; x < x1; x += step) for (let e = e0; e < e1; e += step * 0.92) {
      const px = x + (r() - 0.5) * step * 0.9, pz = foot(px) + e + (r() - 0.5) * step * 0.8;
      if (shoreDist(px, pz) < 8 || (open(px, pz) && pz < CLEARING.z + 4) || outside(px, pz) < 12 || (Math.abs(pz - RAIL_Z) < 5 && px > -32 && px < 152) || (Math.abs(px + 208) < 9 && pz < 74)) continue;
      plant(px, pz, s, e);
    }
  };
  const k = lite ? 1.4 : 1;
  grid(5.8 * k, -300, 250, 9, 95, 1.06); grid(10.5 * k, -330, 280, 95, 250, 1.6);
  grid(13.5 * k, -640, -300, 2, 230, 2); grid(13.5 * k, 250, 620, 2, 230, 2);
  grid(8 * k, -640, -222, -44, 4, 1.3); grid(8 * k, 172, 620, -30, 6, 1.3); // dải cây ven bờ hai phía xa
  farTrees(into, list);
}

// ——— Sườn dốc dưới cổng trời, tầng cây thấp trong rừng ———
function hillside(into: THREE.Group, leafMat: THREE.Material, r: () => number, lite: boolean, open: (x: number, z: number) => boolean, blocked: (x: number, z: number, pad: number) => boolean, near: TreeSpot[]): TreeSpot[] {
  // Vườn anh đào núi: càng gần cổng cây càng thấp để không che mặt hồ
  const orchard: TreeSpot[] = [], bush: TreeSpot[] = [], clear = (x: number, z: number, gap: number, l: TreeSpot[]) => !l.some((t) => Math.hypot(t.x - x, t.z - z) < gap);
  for (let i = 0; i < 900 && orchard.length < (lite ? 20 : 36); i++) {
    const z = 56 + r() * 50, x = CLEARING.x + (r() - 0.5) * 96, s = clamp((CLEARING.z - 6 - z) * 0.034, 0.42, 1.25) * (0.85 + r() * 0.2);
    if (!open(x, z) || trailAt(x, z)[0] < 4 || !clear(x, z, 3 + s * 2.6, orchard) || !clear(x, z, 4, near)) continue;
    orchard.push({ x, z, s, tint: ['#fbd9e1', '#fde8ec', '#f7c6d3', '#fbe0d6'][i % 4] });
  }
  const w: THREE.BufferGeometry[] = [], K = '#64504f'; bough(w, [V(0, -0.5, 0), V(0.08, 1.1, 0.04), V(-0.05, 2.3, -0.05)], [0.34, 0.25, 0.19], 6, K, K);
  for (const [x, y, z] of [[1.6, 3.8, 0.4], [-1.6, 3.7, 0.3], [0.1, 4.3, -1.2], [0.7, 3.4, 1.4]]) bough(w, [V(-0.05, 2.1, -0.05), V(x * 0.5, (2.2 + y) / 2 + 0.2, z * 0.5), V(x, y, z)], [0.15, 0.1, 0.04], 4, K);
  scatter(into, joined(w, crown([{ x: 0, y: 4.5, z: 0, r: 1.75 }, { x: 1.7, y: 4, z: 0.5, r: 1.35 }, { x: -1.8, y: 3.9, z: 0.4, r: 1.4 }, { x: 0.2, y: 4.3, z: -1.6, r: 1.4 }, { x: 0.8, y: 3.6, z: 1.7, r: 1.15 }, { x: -0.9, y: 3.7, z: 1.6, r: 1.05 }], lite ? 120 : 230, 0.7, 3, 0.85)), leafMat, turned(orchard, ['#fbd9e1']), { shadow: true, receive: false, cell: CELL });
  // Đỗ quyên núi nở tím hồng đầu tháng tư, mọc loang theo vạt
  for (let i = 0; i < 2600 && bush.length < (lite ? 90 : 210); i++) {
    const x = -188 + r() * 126, z = 50 + r() * 88, patchy = noise2(x * 0.075 + 4, z * 0.075); if (patchy < 0.5 || z - foot(x) < 2 || trailAt(x, z)[0] < 2.1 || clearing(x, z) < 1.12 || (Math.abs(x - GATE.x) < 6 && z > GATE.z - 5 && z < GATE.z + 8) || blocked(x, z, 0.6) || !clear(x, z, 1.5, bush)) continue;
    bush.push({ x, z, s: 0.8 + r() * 0.9, tint: patchy > 0.62 ? ['#d58ac4', '#c97bbd', '#e39ccb'][i % 3] : ['#6f9a55', '#5f8d50', '#83a85e'][i % 3] });
  }
  // Dương xỉ và đá rêu
  const fern = new Sprig(), q = rng(29);
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + q() * 0.3, c = Math.cos(a), s = Math.sin(a), h = 0.26 + q() * 0.18, w = 0.058, A = [0.05 * c, 0.02, 0.05 * s], M = [c * 0.3, h, s * 0.3], E = [c * 0.62, h * 0.55, s * 0.62], l = [M[0] - s * w, M[1] - 0.03, M[2] + c * w], k = [M[0] + s * w, M[1] - 0.03, M[2] - c * w]; fern.tri(A, l, M, [0.55, 0.62, 0.5], [0.95, 1, 0.85], [1.1, 1.12, 0.95]); fern.tri(A, M, k, [0.5, 0.58, 0.46], [1.02, 1.06, 0.9], [0.82, 0.9, 0.74]); fern.tri(M, l, E, [1.1, 1.12, 0.95], [0.95, 1, 0.85], [1.18, 1.18, 0.98]); fern.tri(M, E, k, [1.02, 1.06, 0.9], [1.05, 1.08, 0.9], [0.82, 0.9, 0.74]); }
  const ferns: Item[] = [], stones: Item[] = [];
  /** Phần lớn mọc sát hai bên lối mòn, nơi người đi thật sự nhìn thấy. */
  const beside = (reach: number): [number, number] => { const p = TRAIL_STEPS[30 + Math.floor(r() * (TRAIL_STEPS.length - 50))], o = (1.4 + r() * r() * reach) * (r() < 0.5 ? -1 : 1); return [p.x - p.dz * o + (r() - 0.5) * 0.7, p.z + p.dx * o + (r() - 0.5) * 0.7]; };
  for (let i = 0; i < 9000 && ferns.length < (lite ? 360 : 860); i++) { const [x, z] = r() < 0.8 ? beside(9) : [-186 + r() * 100, 48 + r() * 88], d = trailAt(x, z)[0]; if (z - foot(x) < -2 || d < 1.35 || clearing(x, z) < 1.08 || (Math.abs(x - GATE.x) < 5 && z > GATE.z - 6 && z < GATE.z + 3) || blocked(x, z, 0.2)) continue; ferns.push({ x, z, ry: r() * 6, s: 0.7 + r() * 0.9, tint: ['#739650', '#668a49', '#83a359', '#577d45', '#94a552'][i % 5] }); }
  for (let i = 0; i < 900 && bush.length < (lite ? 125 : 290); i++) { const [x, z] = beside(8); if (z - foot(x) < 0 || trailAt(x, z)[0] < 2.2 || clearing(x, z) < 1.12 || blocked(x, z, 0.6) || !clear(x, z, 1.7, bush)) continue; bush.push({ x, z, s: 0.55 + r() * 0.6, tint: ['#6f9a55', '#5f8d50', '#83a85e', '#d58ac4', '#8f9f4e'][i % 5] }); }
  scatter(into, fern.done(), windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 2 }), ferns, { detail: true, cell: 60 });
  // Đá kè xếp dọc mép trên của lối mòn
  const kerb: Item[] = [];
  TRAIL_STEPS.forEach((p, i) => {
    if (i < 44 || i > TRAIL_STEPS.length - 26 || Math.abs((i % 13) - 5) < 2 || (lite && i % 2)) return; // chừa chỗ cho đèn sát đất
    const side = height(p.x - p.dz * 4, p.z + p.dx * 4) > height(p.x + p.dz * 4, p.z - p.dx * 4) ? 1 : -1, o = side * (1.42 + r() * 0.22), x = p.x - p.dz * o, z = p.z + p.dx * o, s = 0.2 + r() * 0.2;
    if (trailAt(x, z)[0] < 1.3) return;
    kerb.push({ x, z, y: p.y + s * 0.25, ry: r() * 6, rx: r() * 0.3, s, sy: s * (0.75 + r() * 0.4), tint: ['#86867a', '#77796b', '#94938a', '#6b735e'][i % 4] });
  });
  scatter(into, rock(6, 0), new THREE.MeshLambertMaterial(), kerb, { cell: CELL });
  for (let i = 0; i < 1200 && stones.length < (lite ? 60 : 130); i++) { const x = -184 + r() * 110, z = 50 + r() * 82, d = trailAt(x, z)[0], s = 0.16 + r() * r() * 0.6; if (z - foot(x) < 0 || d < 1.5 + s || d > 16 || clearing(x, z) < 1.2) continue; stones.push({ x, z, y: height(x, z) + s * 0.1, ry: r() * 6, rx: r() * 0.4, s, sy: s * 0.72, tint: ['#7d8272', '#6f7667', '#8d8f80', '#64705a'][i % 4] }); }
  scatter(into, rock(17, 1), new THREE.MeshLambertMaterial(), stones, { cell: CELL });
  return bush;
}

/** Viền cỏ mọc lấn vào mép lối đi, để đường không giống tấm thảm cắt thẳng. */
function verges(into: THREE.Group, r: () => number, lite: boolean, blocked: (x: number, z: number, pad: number) => boolean) {
  const g = new Sprig(), list: Item[] = [], step = lite ? 0.95 : 0.58;
  for (let i = 0; i < 8; i++) { const a = i * 0.8, c = Math.cos(a), s = Math.sin(a), h = 0.09 + (i % 3) * 0.045; g.tri([-s * 0.022, 0, c * 0.022], [s * 0.022, 0, -c * 0.022], [c * 0.13, h, s * 0.13], [0.62, 0.7, 0.55], [0.62, 0.7, 0.55], [1.08, 1.12, 0.92]); }
  for (const p of ALL_PATHS) for (let i = 1; i < p.pts.length; i++) {
    const [ax, az] = p.pts[i - 1], [bx, bz] = p.pts[i], L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L, nz = (bx - ax) / L;
    for (let t = 0; t < L; t += step) for (const side of [-1, 1]) { const o = side * (p.w / 2 + 0.02 + r() * 0.14), x = ax + ((bx - ax) * t) / L + nx * o, z = az + ((bz - az) * t) / L + nz * o; if (wayDist(x, z) < -0.06 || (z > 51.6 && x > -26) || inBed(x, z) || blocked(x, z, -0.05)) continue; list.push({ x, z, ry: r() * 6, s: 0.7 + r() * 0.75, tint: ['#8fb35c', '#9dbd63', '#7fa653', '#a9c46c'][Math.floor(r() * 4)] }); }
  }
  scatter(into, g.done(), windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 5 }), list, { detail: true, cell: 70 });
}

/** Tảng đá sứt cạnh: các đỉnh của khối 20 mặt bị kéo lệch ngẫu nhiên. */
export function rock(seed: number, detail: number) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, q = rng(seed), hit = new Map<string, number>();
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join(); const s = hit.get(k) ?? 0.78 + q() * 0.42; hit.set(k, s); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); }
  g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
}

// ——— Đá kè, đá dung nham, lau sậy ———
function shoreline(into: THREE.Group, lite: boolean, hard: FloraResult['posts']) {
  const r = rng(58);
  const mat = new THREE.MeshLambertMaterial(), small: Item[] = [], big: Item[] = [];
  const grey = ['#8f8d86', '#7f7d78', '#a09c92', '#75736f'], lava = ['#4f4a4c', '#443f42', '#5b5354', '#3d393c'];
  const dock = (x: number) => Math.abs(x) < 1.6 || Math.abs(x + 34.1) < 1.6 || Math.abs(x - 33.1) < 1.7;
  for (let x = -212; x < 172; x += 0.62) {
    const cape = smooth(-143, -152, x) * smooth(-206, -196, x);
    if (dock(x) || (beach(x) > 0.2 && r() < 0.86)) continue;
    const slope = Math.abs(shore(x + 1) - shore(x - 1)) / 2, n = 1 + Math.round(slope * 1.2 + cape * 1.4);
    for (let i = 0; i < n; i++) {
      const d = -0.75 + r() * (1.35 + cape * 1.9), X = x + r() * 0.6, Z = shore(X) + d * Math.sqrt(1 + slope * slope), s = (0.2 + r() * r() * 0.55) * (1 + cape * 0.9);
      (s > 0.8 ? big : small).push({ x: X, z: Z, y: Math.max(height(X, Z), -0.35) + s * 0.12, ry: r() * 6, rx: r() * 0.5, rz: r() * 0.5, s, sy: s * (0.6 + r() * 0.35), tint: (cape > 0.3 || r() < 0.12 ? lava : grey)[Math.floor(r() * 4)] });
    }
  }
  // Đá ngầm nhô lên trước mũi
  for (const [x, z, s] of [[-172, -37.4, 1.1], [-168.4, -36.2, 0.7], [-179.6, -36.4, 1.35], [-184.6, -33.8, 0.8], [-165, -32.4, 1.2], [-160.4, -28.6, 0.75], [-189, -31, 1.1], [-174.6, -39.8, 0.55], [-157, -22.6, 0.9]]) big.push({ x, z, y: -0.2, ry: x, rx: 0.2, rz: z, s: s * 1.25, sy: s * 0.92, tint: lava[Math.abs(Math.round(x)) % 4] });
  // Đá dung nham lẫn trong cỏ trên mũi
  for (let i = 0; i < 260 && big.length < 400; i++) { const x = -193 + r() * 42, z = -30 + r() * 38, s = 0.28 + r() * r() * 1.05; if (shoreDist(x, z) < 1.6 || wayDist(x, z) < 0.5 + s || Math.hypot(x - HOKORA_AT.x, z - HOKORA_AT.z) < 2.4 + s || Math.hypot(x + 180, z + 13.4) < 3 || noise2(x * 0.16 + 2, z * 0.16) < 0.5) continue; big.push({ x, z, y: height(x, z) + s * 0.08, ry: r() * 6, rx: r() * 0.4, s, sy: s * 0.66, tint: lava[i % 4] }); if (s > 0.6) hard.push({ x, z, r: s * 0.8 }); }
  scatter(into, rock(4, 0), mat, small, { cell: CELL }); scatter(into, rock(9, 1), mat, big, { shadow: true, cell: CELL });
  // Sỏi trên bãi
  const pebble: Item[] = [];
  for (let i = 0; i < (lite ? 240 : 620); i++) { const x = 4 + r() * 20, d = -0.8 + r() * 4.4; if (beach(x) < 0.25 + r() * 0.5) continue; const s = 0.05 + r() * 0.1; pebble.push({ x, z: shore(x) + d, y: height(x, shore(x) + d) + s * 0.2, ry: r() * 6, s, sy: s * 0.55, tint: ['#a9a49a', '#8d8a84', '#c2bcae', '#77757a', '#b3a797'][i % 5] }); }
  scatter(into, rock(12, 0), mat, pebble, { detail: true });
  // Lau sậy từng khóm
  const reed = new Sprig(), q = rng(3);
  for (let i = 0; i < 15; i++) {
    const a = q() * 6.28, ox = (q() - 0.5) * 0.7, oz = (q() - 0.5) * 0.5, h = 0.75 + q() * 0.75, lx = Math.cos(a) * 0.28 * h, lz = Math.sin(a) * 0.28 * h, w = 0.018, sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
    reed.tri([ox - sx, -0.3, oz - sz], [ox + sx, -0.3, oz + sz], [ox + lx, h, oz + lz], [0.5, 0.56, 0.42], [0.5, 0.56, 0.42], [1.02, 1.04, 0.86]);
    if (i % 5 === 0) for (const [u, v] of [[0.03, 0], [0, 0.03]]) reed.tri([ox + lx * 0.7 - u, h * 0.86, oz + lz * 0.7 - v], [ox + lx * 0.7 + u, h * 0.86, oz + lz * 0.7 + v], [ox + lx * 0.86, h * 1.2, oz + lz * 0.86], [1.25, 0.95, 0.72]);
  }
  const reeds: Item[] = [];
  for (let i = 0; i < 700 && reeds.length < (lite ? 90 : 210); i++) { const x = -150 + r() * 320, d = -0.9 + r() * 1.5; if (noise2(x * 0.09, 6) < 0.58 || beach(x) > 0.05 || Math.abs(x) < 7 || Math.abs(x + 34) < 15 || Math.abs(x - 34) < 13 || Math.abs(x - 88) < 13 || Math.abs(x + 113.5) < 7) continue; reeds.push({ x, z: shore(x) + d, y: Math.max(height(x, shore(x) + d), -0.3), ry: r() * 6, s: 0.8 + r() * 0.5, tint: ['#93a75c', '#a3b169', '#84994f', '#b7b476'][i % 4] }); }
  scatter(into, reed.done(), windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 3 }), reeds, { cell: 120 });
}

// ——— Vườn hoa Oishi ———
function garden(into: THREE.Group, lite: boolean) {
  const r = rng(320), k = lite ? 1.45 : 1, phlox: Item[] = [], tulips: Item[] = [], rape: Item[] = [], lavender: Item[] = [], edge: Item[] = [];
  /** Dải màu chi anh chảy xiên như nước. */
  const ribbon = ['#f59cc0', '#ea5f98', '#fdf1f5', '#c4a0e8', '#f8c2d8', '#9c8ae0'];
  for (const b of BEDS) {
    const step = b.kind === 'phlox' ? 0.47 : b.kind === 'tulip' ? 0.3 : b.kind === 'rape' ? 0.36 : 0.52;
    for (let x = b.x0; x < b.x1; x += step * k) {
      const a = b.a(x), e = b.b(x);
      for (let z = a; z < e; z += (b.kind === 'tulip' ? 0.44 : b.kind === 'lavender' ? 1.02 : step) * k) {
        const px = x + (r() - 0.5) * step * 0.8, pz = z + (r() - 0.5) * (b.kind === 'lavender' ? 0.16 : step * 0.7);
        if (bedDist(b, px, pz) > -0.08) continue;
        if (b.kind === 'phlox') { const f = px * 0.25 + pz * 0.47 + 1.7 * Math.sin(px * 0.062 + pz * 0.13) + 0.45 * noise2(px * 0.3, pz * 0.3) + 80, c = new THREE.Color(ribbon[Math.floor(f) % ribbon.length]).multiplyScalar(0.92 + r() * 0.14); phlox.push({ x: px, z: pz, ry: r() * 6, s: 0.92 + r() * 0.34, sy: 0.75 + r() * 0.6, tint: c }); }
        else if (b.kind === 'tulip') { const c = ['#e2402f', '#f7c431', '#fbf2ea', '#f07fa6', '#8a4aa8', '#f28a2e'][Math.floor((px + pz * 0.55 + 200) / 5.4) % 6]; tulips.push({ x: px, z: pz, ry: r() * 6, s: 0.88 + r() * 0.3, tint: c }); }
        else if (b.kind === 'rape') rape.push({ x: px, z: pz, ry: r() * 6, s: 0.85 + r() * 0.4, tint: ['#ffdf3d', '#ffe86a', '#f7d02a'][Math.floor(r() * 3)] });
        else lavender.push({ x: px, z: pz, ry: r() * 6, s: 0.88 + r() * 0.3, tint: ['#9f86dc', '#8c74cf', '#b19ae6'][Math.floor(r() * 3)] });
      }
      if (!lite || r() < 0.5) for (const z of [a + 0.1, e - 0.1]) if (b.kind !== 'lavender' && e - a > 1) edge.push({ x: x + r() * 0.2, z: z + (r() - 0.5) * 0.25, ry: r() * 6, s: 0.8 + r() * 0.5, tint: b.kind === 'phlox' ? '#86a95a' : '#93b364' });
    }
  }
  const map = flowerTexture(128, 40, 11.5, true, 'rgb(214,150,170)'), tiny = flowerTexture(128, 120, 6.2, false, 'rgb(206,196,150)'), card = (sway: number, tex = map) => windy(new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, alphaTest: 0.38, side: THREE.DoubleSide }), { sway });
  // Chi anh: thảm hoa sát đất, mỗi bụi một vòm thấp
  const mat = new Sprig(), up = [1, 1, 1], low = [0.86, 0.84, 0.88];
  mat.card([0, 0.13, 0], [0.3, 0.02, 0], [0, -0.02, 0.3], up);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.4, c = Math.cos(a), s = Math.sin(a); mat.card([c * 0.24, 0.07, s * 0.24], [-s * 0.27, 0, c * 0.27], [c * 0.19, -0.1, s * 0.19], low, [c * 0.35, 0.94, s * 0.35]); }
  scatter(into, mat.done(true), card(0.6), phlox, { cell: 45 });
  // Tulip: cuống, hai lá, đài sáu cánh khép
  const tu = new Sprig(), green = new Sprig(), stem = [0.17, 0.31, 0.1], leaf = [0.13, 0.27, 0.11], tip = [0.3, 0.47, 0.18], H = 0.42, cup = 6; // hoa nhân với màu riêng từng bông nên lá phải tách mẫu
  green.tri([-0.011, 0, 0], [0.011, 0, 0], [0, H, 0], stem); green.tri([0, 0, -0.011], [0, 0, 0.011], [0, H, 0], stem);
  for (const s of [-1, 1]) { const M = [s * 0.085, 0.2, 0.012 * s], E = [s * 0.155, 0.33, 0.03 * s]; green.tri([s * 0.008, 0, -0.028], [s * 0.008, 0, 0.028], [M[0], M[1], M[2] - 0.03], leaf, leaf, tip); green.tri([s * 0.008, 0, 0.028], [M[0], M[1], M[2] + 0.03], [M[0], M[1], M[2] - 0.03], leaf, tip, tip); green.tri([M[0], M[1], M[2] - 0.03], [M[0], M[1], M[2] + 0.03], E, tip, tip, [0.38, 0.56, 0.24]); }
  for (let i = 0; i < cup; i++) {
    const a = (i / cup) * 6.283, b = ((i + 1) / cup) * 6.283, m = (a + b) / 2, n = [Math.cos(m) * 0.8, 0.6, Math.sin(m) * 0.8], P = (q: number, R: number, y: number) => [Math.cos(q) * R, H + y, Math.sin(q) * R], sh = i % 2 ? [1, 1, 1] : [0.84, 0.84, 0.84], dk = [0.6, 0.6, 0.6];
    const A0 = P(a, 0.018, -0.01), B0 = P(b, 0.018, -0.01), A1 = P(a, 0.058, 0.06), B1 = P(b, 0.058, 0.06); tu.tri(A0, B0, B1, dk, dk, sh, n); tu.tri(A0, B1, A1, dk, sh, sh, n); tu.tri(A1, B1, P(m, 0.043, i % 2 ? 0.165 : 0.145), sh, sh, sh, n);
  }
  const stalk = windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 2 });
  scatter(into, tu.done(), stalk, tulips, { cell: 45 }); scatter(into, green.done(), stalk, tulips.map((t) => ({ ...t, tint: undefined })), { cell: 45, detail: true });
  // Cải dầu: ngọn vàng tơi
  const ra = new Sprig();
  for (let i = 0; i < 3; i++) { const a = i * 2.1, c = Math.cos(a), s = Math.sin(a), h = 0.62 + i * 0.09; ra.card([c * 0.09, h, s * 0.09], [-s * 0.13, 0.02, c * 0.13], [c * 0.05, 0.12, s * 0.05], [1, 1, 1], [c * 0.3, 0.95, s * 0.3]); }
  const rg = new Sprig(); for (let i = 0; i < 4; i++) { const a = i * 1.57, c = Math.cos(a), s = Math.sin(a); rg.tri([-s * 0.02, 0, c * 0.02], [s * 0.02, 0, -c * 0.02], [c * 0.1, 0.68, s * 0.1], [0.15, 0.27, 0.08], [0.15, 0.27, 0.08], [0.3, 0.47, 0.14]); rg.tri([c * 0.02, 0.12, s * 0.02], [c * 0.04 - s * 0.05, 0.22, s * 0.04 + c * 0.05], [c * 0.2, 0.34, s * 0.2], [0.24, 0.4, 0.14]); }
  scatter(into, ra.done(true), card(2, tiny), rape, { cell: 45 }); scatter(into, rg.done(), stalk, rape.map((t) => ({ ...t, tint: undefined })), { cell: 45, detail: true });
  // Oải hương: bụi tròn, bông vươn đều
  const la = new Sprig(), lg = new Sprig(), q = rng(6);
  for (let i = 0; i < 22; i++) { const a = i * 2.4, d = Math.sqrt((i + 0.5) / 22) * 0.3, c = Math.cos(a), s = Math.sin(a), h = 0.5 - d * 0.35 + q() * 0.08, x = c * d * 1.5, z = s * d * 1.5, w = 0.021; la.tri([x - s * w, h - 0.17, z + c * w], [x + s * w, h - 0.17, z - c * w], [x * 1.12, h + 0.09, z * 1.12], [0.82, 0.8, 0.86], [0.82, 0.8, 0.86], [1.12, 1.08, 1.12]); la.tri([x - c * w, h - 0.15, z - s * w], [x + c * w, h - 0.15, z + s * w], [x * 1.12, h + 0.09, z * 1.12], [0.78, 0.76, 0.84], [0.78, 0.76, 0.84], [1.05, 1.02, 1.08]); if (i % 2) lg.tri([c * 0.03 - s * 0.05, 0, s * 0.03 + c * 0.05], [c * 0.03 + s * 0.05, 0, s * 0.03 - c * 0.05], [x, h - 0.1, z], [0.2, 0.28, 0.17], [0.2, 0.28, 0.17], [0.36, 0.46, 0.3]); }
  scatter(into, la.done(), stalk, lavender, { cell: 45 }); scatter(into, lg.done(), stalk, lavender.map((t) => ({ ...t, tint: undefined })), { cell: 45, detail: true });
  // Viền cỏ quanh luống
  const ed = new Sprig(); for (let i = 0; i < 7; i++) { const a = i * 0.9, c = Math.cos(a), s = Math.sin(a), h = 0.13 + (i % 3) * 0.04; ed.tri([-s * 0.03, 0, c * 0.03], [s * 0.03, 0, -c * 0.03], [c * 0.15, h, s * 0.15], [0.62, 0.7, 0.55], [0.62, 0.7, 0.55], [1.05, 1.1, 0.9]); }
  scatter(into, ed.done(), stalk, edge, { cell: 45, detail: true });
}

/** Cánh hoa rụng rải trên cỏ và lối đi quanh từng gốc cây. */
function petals(into: THREE.Group, trees: SakuraSpot[], r: () => number, lite: boolean) {
  const s = new Sprig(), a = 0.046; s.tri([0, 0, -a], [0, 0.006, a], [a * 0.72, 0.004, 0.1 * a], [1, 1, 1]); s.tri([0, 0, -a], [-a * 0.72, 0.004, 0.1 * a], [0, 0.006, a], [0.95, 0.93, 0.94]);
  const list: Item[] = [], per = lite ? 50 : 135;
  for (const t of trees) for (let i = 0; i < per; i++) {
    const q = r() * 6.28, d = Math.pow(r(), 0.6) * 4.6 * t.s, x = t.x + Math.cos(q) * d, z = t.z + Math.sin(q) * d;
    if (shoreDist(x, z) < 1.2 || (Math.abs(x) < 1.3 && z < 4) || (z > 52 && x > -22)) continue;
    list.push({ x, z, y: height(x, z) + (wayDist(x, z) < 0 ? 0.062 : 0.035), ry: r() * 6, s: 0.8 + r() * 0.6, tint: ['#ffdbe4', '#fbc6d3', '#ffeaee'][i % 3] });
  }
  scatter(into, s.done(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), list, { detail: true, cell: 70 });
}

/** 花筏: thảm cánh hoa trôi sát bờ dưới hàng anh đào, thưa dần ra xa. */
function raft(sky: Sky) {
  const pos: number[] = [], d: number[] = [], idx: number[] = [], n = 90, off = [1.2, -1, -3.5, -8, -15];
  for (let i = 0; i <= n; i++) { const x = lerp(-150, -8, i / n), end = smooth(0, 0.1, i / n) * smooth(1, 0.88, i / n); off.forEach((o, j) => { pos.push(x, 0, shore(x) + o); d.push(clamp(-o / 15, 0, 1), end); if (i < n && j < off.length - 1) { const a = i * off.length + j, b = a + off.length; idx.push(a, b, a + 1, a + 1, b, b + 1); } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(d, 2)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...sky.uniforms(), uGlow: shared.glow },
    vertexShader: 'attribute vec2 aD; varying vec2 vD; varying vec3 vW; void main(){ vD=aD; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */ `
      varying vec2 vD; varying vec3 vW; uniform float uTime,uNight,uGlow; uniform vec3 uMid,uSun;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec2 q=vW.xz+vec2(uTime*.022,sin(uTime*.05)*.4); q+=vec2(n(q*.3),n(q*.3+7.))*1.6;
        // Dòng nước gom cánh hoa thành những dải dài uốn theo bờ
        float flow=n(vec2(q.x*.11,q.y*.42))*.6+n(vec2(q.x*.3,q.y*.95)+5.)*.4;
        float dens=smoothstep(.36+vD.x*.42,.72+vD.x*.3,flow+.14*(1.-vD.x))*vD.y;
        float dist=length(cameraPosition-vW);
        vec2 c=q*8.5, id=floor(c), o=vec2(h(id),h(id+7.3))-.5, f=fract(c)-.5-o*.5; float a=h(id+3.1)*6.28; f=mat2(cos(a),-sin(a),sin(a),cos(a))*f;
        float pet=smoothstep(.4,.3,length(f*vec2(1.,1.5)))*step(h(id+1.7),dens*1.25);
        float w=mix(pet,dens*.72,smoothstep(12.,34.,dist));
        vec3 col=mix(vec3(.98,.74,.81),vec3(1.,.9,.93),h(id+5.))*mix(mix(vec3(1.),uSun,.25),uMid*.75+.1,uNight); col+=vec3(.5,.24,.16)*uGlow*.35;
        gl_FragColor=vec4(col,w*.93); if(gl_FragColor.a<.02) discard;
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(g, mat); m.renderOrder = 3; m.layers.set(DETAIL_LAYER); m.position.y = 0.012;
  return m;
}

/** Màu nền dưới các luống hoa, để nhìn từ xa thảm hoa vẫn liền màu. */
export function bedColor(x: number, z: number): string | null {
  const b = inBed(x, z);
  return b ? { phlox: '#d98fb0', tulip: '#7d8f4e', rape: '#93a046', lavender: '#7d8463' }[b.kind] : null;
}
