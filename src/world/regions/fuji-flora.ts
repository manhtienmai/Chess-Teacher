import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, noise2, rng, smooth } from '../../core/math';
import { DETAIL_LAYER } from '../../render/quality';
import { canvasTexture, shared } from '../kit';
import { Flora, V, windy, type Blob, type TreeSpot } from '../nature';
import type { Sky } from '../sky';
import { ALL_PATHS, BEDS, BEND, CLEARING, GATE, HOKORA_AT, LAKESIDE, RAIL_Z, RYOKAN, SHUTTERBUG, TRAIL_STEPS, TUNNEL_X, beach, bedDist, clearing, foot, gardenWalk, height, inBed, inWindow, outside, sakuraWalk, shore, shoreDist, trailAt, wayDist } from './fuji-layout';
import { Detail, blossomSheet, canopy, fernSheet, canopyMaterial, leafSheet, needleSheet, patchy, plantStandees, shy, standeeMaterial, timber, type CanopyShape, type Standee } from './fuji-leaf';

/** Một bản sao đặt tự do. Bỏ trống `y` thì bám mặt đất. */
export interface Item { x: number; z: number; y?: number; ry?: number; rx?: number; rz?: number; s: number; sy?: number; tint?: THREE.ColorRepresentation; /** Mức đèn hắt lên tán về đêm, 0..1. */ glow?: number }
export interface ScatterOptions { shadow?: boolean; receive?: boolean; /** Không soi bóng xuống nước. */ detail?: boolean; cell?: number; name?: string }

/** Rải nhiều bản sao có hướng tuỳ ý, chia ô để phần ngoài khung hình không tốn sức vẽ. */
export function scatter(into: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, items: Item[], o: ScatterOptions = {}) {
  const { shadow = false, receive = true, detail = false, cell = 44, name = 'rải' } = o, cells = new Map<string, Item[]>(), made: THREE.InstancedMesh[] = [];
  for (const s of items) { const k = `${Math.floor(s.x / cell)},${Math.floor(s.z / cell)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(s); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), c = new THREE.Color(), tinted = items.some((s) => s.tint !== undefined);
  for (const list of cells.values()) {
    let shape = geo; if (list.some((s) => s.glow !== undefined)) { shape = new THREE.BufferGeometry(); for (const k of Object.keys(geo.attributes)) shape.setAttribute(k, geo.attributes[k]); shape.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(list.map((s) => s.glow ?? 0)), 1)); }
    const mesh = new THREE.InstancedMesh(shape, mat, list.length);
    list.forEach((s, i) => {
      m.compose(V(s.x, s.y ?? height(s.x, s.z), s.z), q.setFromEuler(e.set(s.rx ?? 0, s.ry ?? 0, s.rz ?? 0)), V(s.s, s.sy ?? s.s, s.s));
      mesh.setMatrixAt(i, m);
      if (tinted) mesh.setColorAt(i, c.set(s.tint ?? '#ffffff'));
    });
    mesh.castShadow = shadow; mesh.receiveShadow = receive; mesh.name = name;
    mesh.computeBoundingSphere(); mesh.boundingSphere!.radius += 1;
    if (detail) mesh.layers.set(DETAIL_LAYER);
    into.add(mesh); made.push(mesh);
  }
  return made;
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
const CEDAR = ['#355f49', '#3d6b4f', '#467657'], GREEN = ['#5f9350', '#6fa053', '#82b058', '#98c062'], NEEDLE = ['#40785b', '#4a8562', '#558f65'], SHRUB = ['#5f9a55', '#77a857', '#6aa05a', '#83ad5c'], WILD = ['#fbd9e1', '#fde8ec', '#f8ccd8', '#fbe2dc'], AZALEA = ['#e07fb4', '#d070b6', '#ea9ac6', '#e98fb0'];
/** `near` cho tầm gần, `far` cho tầm xa; hai bản cùng dáng nên đổi qua lại không ai nhận ra. */
interface Grown { near: THREE.BufferGeometry; far: THREE.BufferGeometry }
const grown = (wood: (fine: boolean) => THREE.BufferGeometry[], blobs: Blob[], near: [number, number], far: [number, number], seed: number, o: CanopyShape = {}): Grown => ({
  near: mergeGeometries([...timber(wood(true)), canopy(blobs, near[0], near[1], seed, o)])!, far: mergeGeometries([...timber(wood(false)), canopy(blobs, far[0], far[1], seed, o)])!,
});
const some = <T,>(l: T[], fine: boolean) => (fine ? l : l.filter((_, i) => i % 2 === 0 || i === l.length - 1));
function cedarTree(): Grown {
  const wood = (fine: boolean) => { const w: THREE.BufferGeometry[] = []; bough(w, some([V(0, -0.6, 0), V(0, 0.3, 0), V(0.03, 4, 0), V(0, 9.5, 0.04), V(0, 14.2, 0)], fine), some([0.6, 0.42, 0.34, 0.2, 0.05], fine), fine ? 8 : 4, '#7d5444', '#6e4839'); return w; };
  const blobs: Blob[] = Array.from({ length: 13 }, (_, i) => { const t = i / 12, a = i * 2.4, R = 1.75 * (1 - t * 0.86); return { x: Math.cos(a) * R * 0.6, y: 3.6 + t * 11.4, z: Math.sin(a) * R * 0.6, r: R * 0.92 + 0.28 }; });
  return grown(wood, blobs, [190, 0.86], [52, 1.55], 41, { flat: 0.8, shade: 0.42 });
}
const OAK: Blob[] = [{ x: 0, y: 4.2, z: 0, r: 1.9 }, { x: 1.35, y: 3.5, z: 0.6, r: 1.35 }, { x: -1.35, y: 3.6, z: -0.5, r: 1.4 }, { x: 0, y: 5.5, z: 0.2, r: 1.3 }, { x: 0.3, y: 4.3, z: -1.4, r: 1.2 }, { x: -0.4, y: 4.1, z: 1.4, r: 1.2 }];
function broadTree(): Grown {
  const wood = (fine: boolean) => { const w: THREE.BufferGeometry[] = [], n = fine ? 7 : 4; bough(w, some([V(0, -0.5, 0), V(0.05, 0.8, 0), V(-0.05, 2, 0.06), V(0.05, 3.6, 0), V(0.1, 4.8, 0.1)], fine), some([0.42, 0.29, 0.22, 0.12, 0.05], fine), n, '#75604e', '#6a5545'); if (fine) for (const s of [-1, 1]) bough(w, [V(-0.03, 1.7, 0.04), V(s * 0.7, 2.7, s * 0.25), V(s * 1.25, 3.6, s * 0.55)], [0.13, 0.08, 0.04], 4, '#6a5545', '#6a5545'); return w; };
  return grown(wood, OAK, [190, 0.72], [50, 1.4], 5, { shade: 0.4 });
}
/** Thông đen: thân uốn, tán xếp tầng phẳng như trong tranh. */
function pineTree(): Grown {
  const wood = (fine: boolean) => {
    const w: THREE.BufferGeometry[] = [], K = '#8a5d48', D = '#7a4f3d';
    bough(w, some([V(0, -0.5, 0), V(0.12, 0.5, 0), V(0.55, 1.6, 0.05), V(0.2, 2.6, 0.2), V(-0.12, 3.3, 0.15), V(0.35, 4.4, 0)], fine), some([0.36, 0.26, 0.21, 0.17, 0.12, 0.05], fine), fine ? 8 : 4, K, D);
    for (const pts of [[V(0.5, 1.7, 0.05), V(1.1, 2.1, 0.2), V(1.9, 2.35, 0.35)], [V(0, 2.9, 0.2), V(-0.7, 3.1, 0.05), V(-1.5, 3.3, -0.1)], [V(0.3, 2.4, 0.15), V(0.4, 2.8, 0.7), V(0.35, 3.1, 1.2)], [V(0.1, 3.6, 0.1), V(0.6, 3.9, -0.5), V(0.9, 4, -0.9)]]) bough(w, some(pts, fine), some([0.11, 0.07, 0.03], fine), fine ? 5 : 3, K, D);
    // Rễ già bám đá
    if (fine) for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.4, c = Math.cos(a), s = Math.sin(a); bough(w, [V(c * 0.12, 0.34, s * 0.12), V(c * 0.55, 0.1, s * 0.55), V(c * 1.05 - s * 0.2, 0.05, s * 1.05 + c * 0.2), V(c * 1.6, -0.18, s * 1.6)], [0.16, 0.11, 0.07, 0.02], 5, K, D); }
    return w;
  };
  const pad = (x: number, y: number, z: number, R: number): Blob[] => [{ x, y, z, r: R * 0.62 }, { x: x + R * 0.55, y: y - 0.05, z: z + 0.1, r: R * 0.48 }, { x: x - R * 0.5, y: y - 0.03, z: z - 0.15, r: R * 0.5 }, { x: x + 0.05, y: y - 0.04, z: z + R * 0.45, r: R * 0.42 }];
  return grown(wood, [...pad(0.4, 4.7, 0, 1.3), ...pad(1.85, 2.6, 0.35, 1.15), ...pad(-1.5, 3.55, -0.1, 1.2), ...pad(0.35, 3.35, 1.15, 0.95), ...pad(0.95, 4.2, -0.9, 0.9)], [300, 0.36], [84, 0.66], 9, { flat: 0.42, shade: 0.36 });
}
const BUSH: Blob[] = [{ x: 0, y: 0.4, z: 0, r: 0.6 }, { x: 0.5, y: 0.3, z: 0.1, r: 0.42 }, { x: -0.45, y: 0.32, z: -0.1, r: 0.45 }];
const bushes3 = (): Grown => grown(() => [], BUSH, [46, 0.27], [12, 0.52], 21, { shade: 0.4 });
/** Trúc: thân đốt, ngọn lá mảnh. */
function bambooTree(): Grown {
  const wood = (fine: boolean) => { const w: THREE.BufferGeometry[] = [], n = fine ? 18 : 3, pts = Array.from({ length: n + 1 }, (_, i) => V(0.02 * Math.pow(i / n, 3) * 9, -0.4 + (i / n) * 9.6, 0)); bough(w, pts, pts.map((_, i) => 0.088 - (i / n) * 0.045 + (fine && i % 2 ? 0.006 : 0)), fine ? 6 : 4, '#86b25c', fine ? '#a9c47a' : '#86b25c'); return w; };
  return grown(wood, [{ x: 0.3, y: 9, z: 0, r: 1.1 }, { x: -0.2, y: 7.5, z: 0.3, r: 1.15 }, { x: 0.35, y: 6.1, z: -0.3, r: 0.9 }], [40, 0.6], [12, 1.05], 13, { flat: 0.95, shade: 0.35 });
}
const turned = (l: TreeSpot[], tints: string[]): Item[] => l.map((t) => ({ ...t, ry: Math.abs(t.x * 12.9 + t.z * 7.7) % 6.28, tint: t.tint ?? patchy(tints, noise2(t.x * 0.045 + 3, t.z * 0.045), Math.abs(Math.sin(t.x * 91 + t.z * 47))) }));
const CELL = 88;
interface GrowOptions { cell?: number; /** Cách ô cây bao xa thì đổi sang bản nhẹ, mét. */ range?: number; shadow?: boolean; name?: string; /** Không có bản xa: quá tầm thì ẩn hẳn. */ hide?: boolean; detail?: boolean }
/** Trồng một loài với hai bản gần, xa. */
function grow(into: THREE.Object3D, detail: Detail, g: Grown, mat: THREE.Material, items: Item[], { cell = 36, range = 30, shadow = true, name = 'cây', hide = false, detail: dry = false }: GrowOptions = {}) {
  const near = scatter(into, g.near, mat, items, { shadow, receive: false, cell, name, detail: dry }), far = hide ? [] : scatter(into, g.far, mat, items, { shadow, receive: false, cell, name, detail: dry });
  near.forEach((m, i) => detail.add(m, far[i] ?? null, range));
}

// ——— Anh đào Somei-yoshino ———
export interface SakuraShape {
  /** Tầm vươn của cành, m. */ reach: number; /** Độ nghiêng thân về +X cục bộ (phía mặt nước). */ lean: number; /** Cành rủ xuống bao nhiêu mét, về hướng `dropAt` (0 = phía mặt nước). */ drop: number; dropAt?: number;
  /** Chỗ thân chẻ cành cao bao nhiêu. */ fork?: number; /** Hướng đèn đêm (cục bộ). */ lamp?: [number, number, number];
  /** Một cành dài vươn ngang: [hướng, dài, cao]. */ bough?: [number, number, number];
}
/** Cành cong liền khối: quét vòng tròn dọc các điểm, bán kính nhỏ dần. `ring` tô vân ngang sáng của vỏ anh đào. */
function bough(parts: THREE.BufferGeometry[], pts: THREE.Vector3[], radii: number[], seg: number, color: string, ring?: string) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], a = new THREE.Color(color), b = new THREE.Color(ring ?? '#c2a0a5'), c = new THREE.Color(), t = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), last = pts.length - 1;
  const rings = pts.map((p, i) => {
    t.subVectors(pts[Math.min(last, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    if (i === 0) u.set(1, 0.01, 0.02).cross(t).normalize(); else u.addScaledVector(t, -u.dot(t)).normalize();
    w.crossVectors(t, u);
    return Array.from({ length: seg }, (_, k) => { const q = (k / seg) * 6.2832, n = u.clone().multiplyScalar(Math.cos(q)).addScaledVector(w, Math.sin(q)); return [p.clone().addScaledVector(n, radii[i]), n] as const; });
  });
  for (let i = 0; i < last; i++) for (let k = 0; k < seg; k++) { const n = (k + 1) % seg, A = rings[i][k], B = rings[i][n], D = rings[i + 1][n], E = rings[i + 1][k]; for (const [v, m] of [A, B, D, A, D, E]) { pos.push(v.x, v.y, v.z); nor.push(m.x, m.y, m.z); c.copy(a).lerp(b, ring ? (i % 3 === 1 ? 1 : 0) : Math.pow(i / last, 1.3)).toArray(col, col.length); } } // ngọn cành ngả màu hồng tro cho lẫn vào hoa
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); parts.push(g);
}
const bezier = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: number) => new THREE.QuadraticBezierCurve3(a, b, c).getPoints(n);
const taper = (n: number, a: number, b: number) => Array.from({ length: n }, (_, i) => lerp(a, b, Math.pow(i / (n - 1), 0.8)));
/** Cây cao khoảng 6 m khi s = 1: thân ngắn hơi vặn, chẻ sớm thành sáu cành lớn vươn cong, hoa bám dọc cành. */
function sakuraTree(seed: number, o: SakuraShape, cards: number): Grown {
  const blobs: Blob[] = [], build = (fine: boolean) => {
    const r = rng(seed), wood: THREE.BufferGeometry[] = [], K = '#5d4a48', T = '#6c5754', RING = '#735d5a', F = o.fork ?? 1.9; blobs.length = 0;
    const fork = V(o.lean * 0.62, F, (r() - 0.5) * 0.3), sway = V(o.lean * 0.1 + (r() - 0.5) * 0.22, 0.95, (r() - 0.5) * 0.2);
    const trunk = [V(0, -0.6, 0), V(0, 0.04, 0), ...new THREE.QuadraticBezierCurve3(V(0, 0.22, 0), sway.multiplyScalar(1.5).setY(F * 0.5), fork).getPoints(fine ? 9 : 2)];
    bough(wood, trunk, trunk.map((p) => 0.235 + 0.17 * Math.pow(clamp(1 - p.y / 1.1, 0, 1.4), 2.4)), fine ? 11 : 5, T, RING);
    const spray = (p: THREE.Vector3, size: number, dy = 0) => blobs.push({ x: p.x, y: p.y + dy, z: p.z, r: size }), n = 6, limb = (pts: THREE.Vector3[], a: number, b: number, seg: number, keep = pts.length) => { const R = taper(pts.length, a, b); bough(wood, some(pts.slice(0, keep), fine), some(R.slice(0, keep), fine), fine ? seg : 3, K); };
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + (r() - 0.5) * 0.45, c = Math.cos(a), s = Math.sin(a), L = o.reach * (0.82 + r() * 0.32) * (1 + o.lean * 0.28 * c), low = o.drop * smooth(0.25, 1, Math.cos(a - (o.dropAt ?? 0)));
      const end = V(fork.x + c * L * 1.1, fork.y + 2 + r() * 0.6 - low * 1.15, fork.z + s * L * 1.1), mid = V(fork.x + c * L * 0.42, fork.y + 1.9 + r() * 0.5 - low * 0.1, fork.z + s * L * 0.42);
      const main = bezier(V(fork.x - c * 0.08, fork.y - 0.3, fork.z - s * 0.08), mid, end, 7); limb(main, 0.14, 0.022, 6, 7); // dừng trước ngọn để không lòi que gỗ khỏi chùm hoa
      spray(main[3], 0.86, 0.62); spray(main[5], 1.02, 0.25); spray(main[6], 0.88, 0.08); spray(main[7], 0.7);
      for (const t of [-1, 1]) {
        const b = a + t * (0.45 + r() * 0.4), from = main[2 + (t > 0 ? 1 : 0)], q = V(from.x + Math.cos(b) * L * 0.5, from.y + 0.7 + r() * 0.8 - low * 0.4, from.z + Math.sin(b) * L * 0.5);
        if (fine) limb(bezier(from, from.clone().lerp(q, 0.4).add(V(0, 0.26, 0)), from.clone().lerp(q, 0.72), 3), 0.062, 0.018, 4);
        spray(q, 0.92 + r() * 0.16); spray(from.clone().lerp(q, 0.55), 0.7, 0.42);
      }
      // Cành rủ mềm về phía nước, hoa kết thành chùm tới tận ngọn
      if (low > 0.5) for (let k = 0; k < 3; k++) { const b = a + (k - 1) * 0.42, from = main[5 + (k === 1 ? 1 : 0)], tip = V(from.x + Math.cos(b) * (0.7 + r() * 0.5), from.y - 0.85 - r() * 0.75, from.z + Math.sin(b) * (0.7 + r() * 0.5)), arc = bezier(from, V(tip.x, from.y + 0.12, tip.z), tip, 4); if (fine) limb(arc, 0.042, 0.014, 4); spray(arc[2], 0.44); spray(arc[3], 0.36); spray(tip, 0.27); }
    }
    if (o.bough) { // cành là dài: vươn lên rồi trườn ngang, hoa thưa dần tới một ngọn thuôn
      const [a, L, H] = o.bough, c = Math.cos(a), s = Math.sin(a), at = (d: number, y: number, side = 0) => V(fork.x + c * d - s * side, y, fork.z + s * d + c * side), pts = new THREE.CatmullRomCurve3([at(0, fork.y - 0.25), at(L * 0.16, F + (H - F) * 0.62, 0.1), at(L * 0.4, H + 0.12, -0.12), at(L * 0.68, H + 0.1, 0.14), at(L * 0.88, H - 0.1, 0), at(L, H - 0.3, -0.1)]).getPoints(12);
      limb(pts, 0.15, 0.012, 7);
      for (let i = 4; i <= 12; i++) { const k = (i - 4) / 8, p = pts[i]; spray(p, lerp(0.62, 0.24, k), 0.22 - k * 0.12); if (i % 2 === 0 && i < 12) { const tip = V(p.x + c * 0.4 + (r() - 0.5) * 0.4, p.y - 0.62 - r() * 0.45, p.z + (r() - 0.5) * 0.7), arc = bezier(p, V(tip.x, p.y - 0.05, tip.z), tip, 4); if (fine) limb(arc, 0.036, 0.013, 4); spray(arc[2], 0.36); spray(arc[3], 0.3); spray(tip, 0.2); } }
    }
    const top = V(fork.x - o.lean * 0.1, fork.y + 2.6, 0.1);
    limb(bezier(V(fork.x, fork.y - 0.3, fork.z), V(fork.x + 0.3, fork.y + 1.2, fork.z - 0.25), top, 4), 0.15, 0.018, 6);
    spray(top, 1.18, 0.55); spray(top.clone().add(V(0.85, 0, 0.5)), 0.95); spray(top.clone().add(V(-0.85, -0.1, -0.4)), 0.95); spray(top.clone().add(V(0.1, -0.2, -1)), 0.85);
    return timber(wood, o.lamp);
  };
  const look: CanopyShape = { blush: 0.5, shade: 0.2 }, near = build(true), a = canopy(blobs, cards, 0.41, seed + 1, look), far = build(false), b = canopy(blobs, Math.round(cards * 0.21), 0.86, seed + 1, look);
  return { near: mergeGeometries([...near, a])!, far: mergeGeometries([...far, b])! };
}

export interface SakuraSpot extends Item { /** Dáng cây, xem `SHAPES`. */ kind: number; /** Có đèn hắt về đêm. */ lit?: boolean }
/** 0-1 dáng xoè đứng, 2-3 nghiêng mặt nước, thân cao để đỉnh núi hiện ra dưới tán, chỉ một bên cành rủ làm khung; 4 có cành là dài, 5 thân cao vươn qua lối đi. */
const SHAPES: SakuraShape[] = [
  { reach: 3.1, lean: 0.12, drop: 0 }, { reach: 3.3, lean: 0.3, drop: 0.3 },
  { reach: 3.1, lean: 0.85, drop: 2.3, dropAt: -1.2, fork: 2.7, lamp: [-1, 0, 0] }, { reach: 3, lean: 0.7, drop: 2, dropAt: 1.2, fork: 2.6, lamp: [-1, 0, 0] },
  { reach: 2.9, lean: 0.6, drop: 1.9, dropAt: -1.3, fork: 2.6, lamp: [-1, 0, 0], bough: [1.5, 6.9, 4.6] },
  { reach: 3.2, lean: 0.5, drop: 0, fork: 2.8, lamp: [1, 0, 0] },
];
const PINK = ['#fff4f5', '#fdeaee', '#fff0f1', '#fbdfe6', '#fff8f7', '#fce5ea'];
const LAKEWARD = Math.PI / 2;

/** Vị trí từng cây anh đào của cả vùng. */
export function sakuraSpots(): SakuraSpot[] {
  const r = rng(1913), out: SakuraSpot[] = [];
  const add = (x: number, z: number, s: number, kind: number, ry: number, lit = true) => out.push({ x, z, s, kind, ry, lit, tint: PINK[Math.floor(r() * PINK.length)] });
  // Hai cây lớn khép lại như cánh cổng ngay trước ga: đi qua rồi núi mới hiện trọn. Hai cây sau đứng rộng ra hai bên
  add(-8.9, 30.4, 1.72, 0, 0.4); add(9.3, 29.4, 1.62, 1, 2.2); add(-12.6, 15.8, 1.3, 1, 1.2); add(14.4, 17, 1.2, 0, 4);
  // Vòm hoa: mỗi khoảng giữa hai ô cửa có một cây nghiêng ra mặt nước
  LAKESIDE.forEach((x, i) => add(x, shore(x) + 2.2 + r() * 0.2, x === -58 ? 1.34 : 1.24 + r() * 0.1, x === -58 ? 4 : 2 + (i % 2), LAKEWARD + (x === -58 ? 0 : i === 1 ? -0.55 : (r() - 0.5) * 0.4)));
  // Hàng trong lùi sau lưng người đi, thân cao, cành vươn qua đầu
  LAKESIDE.slice(1).forEach((x, i) => { for (const side of [-1, 1]) { const px = x + side * (3.9 + r() * 0.4); let z = sakuraWalk(px) + 8.3 + r() * 0.5; while (wayDist(px, z) < 0.9) z += 0.6; add(px, z, 1.4 + r() * 0.2, 5, LAKEWARD + (side > 0 ? 0.35 : -0.3) + ((i % 3) - 1) * 0.3); } });
  for (const [x, dz, k] of [[-50, 16.5, 0], [-83.5, 17, 1], [-99, 16.4, 0], [-113.4, 17.4, 1], [-30.5, 17, 1]] as const) if (wayDist(x, sakuraWalk(x) + dz) > 1.2) add(x, sakuraWalk(x) + dz, 1.3 + r() * 0.2, k, r() * 6, false);
  // Mũi đá
  add(-171.6, -24.4, 1.12, 2, LAKEWARD + 0.5); add(-160.5, -4.8, 1.15, 1, 1); add(-170, 6, 1.3, 0, 2, false); add(-187, -7, 1.1, 1, 0.4, false); add(-150.4, 6.4, 1.05, 1, 2.6, false);
  // Công viên và dọc đường ray
  add(61, gardenWalk(61) + 17.5, 1.5, 1, 0.8); add(126.2, shore(126.2) + 3.6, 0.84, 2, LAKEWARD); add(134, 18, 1.35, 0, 3); add(78, 36.5, 1.35, 0, 1.3); add(118, 38, 1.4, 1, 5);
  add(45, 26, 1.4, 1, 2, false); add(33, 33, 1.3, 0, 4, false); add(-27.5, 28.5, 1.35, 1, 3); add(-80, 36.5, 1.35, 0, 0.7, false); add(30, 48, 1.3, 1, 1, false); add(52, 49, 1.35, 0, 1, false); add(66, 51, 1.25, 1, 5, false);
  // Hai cây non bên cổng trời
  add(-116.5, 119, 0.92, 1, 0.3); add(-95.4, 121.4, 1.02, 0, 2.4);
  return out;
}

export interface Trunk { x: number; z: number; r: number; /** Độ cao chỗ chẻ cành: camera thấp hơn mức này mới vướng thân. */ top: number }
export interface FloraResult { group: THREE.Group; posts: { x: number; z: number; r: number }[]; trunks: Trunk[]; detail: Detail }

export function buildFlora(sky: Sky, lite: boolean, blocked: (x: number, z: number, pad: number) => boolean): FloraResult {
  const group = new THREE.Group(), posts: FloraResult['posts'] = [], trunks: Trunk[] = [], f = new Flora(height), r = rng(77), detail = new Detail(), near_ = lite ? 4 : 28, wide = lite ? 2 : 1, unlit = (l: Item[]): Item[] => l.map((t) => ({ ...t, glow: 0.12 }));
  group.add(f.group);
  const px = lite ? 512 : 1024, bloomMap = blossomSheet(px), leafMap = leafSheet(px / 2), needleMap = needleSheet(px / 2);
  const glow = canopyMaterial(sky, bloomMap, { sway: 0.9, through: PETAL_GLOW, uplight: 1 }), leaf = canopyMaterial(sky, leafMap), needle = canopyMaterial(sky, needleMap, { sway: 0.3, through: '#0d1a10' });
  const post = (x: number, z: number, R: number, top: number) => { posts.push({ x, z, r: R }); trunks.push({ x, z, r: R, top: height(x, z) + top }); };

  // ——— Anh đào ———
  const trees = sakuraSpots(), cards = lite ? 230 : 430;
  const orchard = hillOrchard(r, lite);
  SHAPES.forEach((o, k) => {
    const g = sakuraTree(200 + k * 7, o, cards), mine = [...trees, ...orchard].filter((t) => t.kind === k);
    grow(group, detail, g, glow, mine.map((t) => ({ ...t, glow: t.lit ? 1 : 0.16 })), { cell: 44 * wide, range: near_ - 8, name: 'anh đào' });
    for (const t of mine) if (outside(t.x, t.z) < 1.5) post(t.x, t.z, 0.36 * t.s, (o.fork ?? 1.9) * t.s);
  });

  // ——— Rừng quanh lối mòn ———
  const near: TreeSpot[] = orchard.map(({ x, z, s }) => ({ x, z, s })), free = (x: number, z: number, gap: number, list = near) => !list.some((s) => Math.hypot(s.x - x, s.z - z) < gap);
  const put = (n: number, x0: number, x1: number, z0: number, z1: number, gap: number, ok: (x: number, z: number) => boolean, s0: number, s1: number) => {
    const out: TreeSpot[] = [];
    for (let i = 0; i < n * 14 && out.length < n; i++) { const x = lerp(x0, x1, r()), z = lerp(z0, z1, r()); if (!ok(x, z) || !free(x, z, gap) || blocked(x, z, 1.4)) continue; const t = { x, z, s: lerp(s0, s1, r()) }; out.push(t); near.push(t); }
    return out;
  };
  const wood = (x: number, z: number) => z - foot(x) > 1 && !openView(x, z) && !glimpse(x, z) && trailAt(x, z)[0] > 2.6 && clearing(x, z) > 1.3;
  const bambooZone = (x: number, z: number) => Math.hypot((x + 153) / 13, (z - 101) / 10) < 1;
  // Hai cây sugi cổ thụ canh lối vào khoảng đất trống, và cả một hàng khép lại sau lưng cổng
  const elders: TreeSpot[] = [{ x: -134.6, z: 113.6, s: 1.55 }, { x: -137.2, z: 122.6, s: 1.7 }, { x: -117.4, z: 133.2, s: 1.5 }, { x: -112.8, z: 137.6, s: 1.75 }, { x: -107.6, z: 140.6, s: 1.6 }, { x: -101.8, z: 138.4, s: 1.8 }, { x: -96.6, z: 135, s: 1.45 }, { x: -121.6, z: 128.4, s: 1.3 }, { x: -92.8, z: 129.6, s: 1.35 }]; near.push(...elders);
  const canes: TreeSpot[] = [];
  for (let i = 0; i < 700 && canes.length < (lite ? 45 : 86); i++) { const x = -166 + r() * 26, z = 91 + r() * 20; if (!bambooZone(x, z) || trailAt(x, z)[0] < 1.75 || !free(x, z, 0.8, canes)) continue; canes.push({ x, z, s: 0.9 + r() * 0.4 }); }
  grow(group, detail, bambooTree(), canopyMaterial(sky, leafMap, { slim: true }), turned(canes, ['#f3fbdc', '#e2f2c4', '#fbffe6']), { cell: 60, range: near_, name: 'trúc' });
  const verge = (x: number, z: number) => { const d = trailAt(x, z)[0]; return wood(x, z) && !bambooZone(x, z) && d > 2.7 && d < 8.5; }; // hai bên lối mòn: dày để rừng khép lại trên đầu
  const cedars = [...elders, ...put(lite ? 22 : 46, -184, -112, 52, 138, 3, verge, 0.95, 1.45), ...put(lite ? 26 : 56, -190, -84, 54, 150, 3.6, (x, z) => wood(x, z) && !bambooZone(x, z), 0.95, 1.4)];
  const leafy = [...put(lite ? 14 : 30, -180, -112, 50, 138, 3.2, verge, 1, 1.5), ...put(lite ? 30 : 58, -184, -76, 50, 150, 3.8, (x, z) => wood(x, z) && !bambooZone(x, z), 1, 1.6)];
  // Rìa rừng sau nhà cửa và quanh mũi đá
  const portal = (x: number, z: number) => Math.hypot(x - TUNNEL_X, z - RAIL_Z) > 11;
  leafy.push(...put(lite ? 40 : 88, -96, 196, 44, 92, 4.4, (x, z) => z - foot(x) > 1 && Math.abs(z - RAIL_Z) > 4.4 && portal(x, z) && wood(x, z), 1.05, 1.7));
  leafy.push(...put(26, -214, -160, 0, 44, 4, (x, z) => outside(x, z) > 2.4 && shoreDist(x, z) > 5 && (x > -196 || z < 30) && wayDist(x, z) > 2, 1, 1.5));
  leafy.push(...put(22, 138, 190, 2, 40, 4.2, (x, z) => outside(x, z) > 1.2 && shoreDist(x, z) > 4, 1.05, 1.6));
  // Thông già trên mũi đá, trước ryokan và cuối công viên
  const pines: TreeSpot[] = [{ x: -194.6, z: -14.4, s: 1.2 }, { x: -181, z: -1.6, s: 1.5 }, { x: -168.6, z: -3.2, s: 1.3 }, { x: -160.6, z: -22.4, s: 1.05 }, { x: -192, z: -9.5, s: 1.45 }, { x: -176.4, z: 2.4, s: 1.2 }, { x: -155.4, z: 3.4, s: 1.05 }, { x: -174, z: 7.5, s: 1.6 }, { x: -152.6, z: -8.6, s: 0.9 }, { x: RYOKAN.x - 13, z: RYOKAN.z - 12.6, s: 1.05 }, { x: RYOKAN.x + 15.6, z: RYOKAN.z - 13, s: 0.95 }, { x: 137.5, z: 5, s: 1.3 }, { x: 141.6, z: 9, s: 1.5 }, { x: 24.5, z: 9.8, s: 1 }, { x: 139.6, z: 14, s: 1.2 }, { x: -20.5, z: 41, s: 1 }];
  const mid = forest(group, sky, lite), wild = (t: TreeSpot) => Math.abs(Math.sin(t.x * 37.7 + t.z * 11.3)) < 0.15, broad = broadTree();
  grow(group, detail, cedarTree(), needle, turned([...cedars, ...mid.filter((t) => !t.round)], CEDAR), { cell: 48 * wide, range: near_ - 20, name: 'tuyết tùng' });
  grow(group, detail, broad, leaf, turned([...leafy, ...mid.filter((t) => t.round)].filter((t) => !wild(t)), GREEN), { cell: 48 * wide, range: near_ - 20, name: 'cây lá rộng' });
  grow(group, detail, broad, glow, unlit(turned([...leafy, ...mid.filter((t) => t.round)].filter(wild), WILD)), { cell: 88 * wide, range: -20, name: 'anh đào núi' });
  grow(group, detail, pineTree(), needle, turned(pines, NEEDLE), { cell: 60 * wide, range: near_ - 14, name: 'thông' });
  for (const s of [...cedars, ...leafy, ...pines]) if (outside(s.x, s.z) < 1.5) post(s.x, s.z, 0.36 * s.s, 2.6 * s.s);
  for (const s of canes) if (outside(s.x, s.z) < 1) posts.push({ x: s.x, z: s.z, r: 0.12 });

  const shrubs = hillside(group, r, lite, blocked);
  shoreline(group, lite, posts);
  garden(group, lite);

  // ——— Bụi thấp, cỏ, cánh hoa rụng ———
  const bushes: TreeSpot[] = [];
  // Đỗ quyên cắt tròn viền trục quảng trường
  for (const side of [-1, 1]) for (let z = 13.4, i = 0; z < 50; z += 1.25, i++) { const x = side * (5.1 + (i % 2) * 0.12); if (blocked(x, z, 0.45) || wayDist(x, z) < 0.3 || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1)) continue; bushes.push({ x, z, s: 0.72 + r() * 0.12, tint: i % 3 === 1 ? '#f0a3bf' : '#6d9d55' }); }
  const lookout = (x: number, z: number) => { const d = z - sakuraWalk(x); return x < -22 && x > -138 && d > 1 && d < 10 && inWindow(x, 5); }; // chỗ camera lùi về khi ngắm núi qua ô cửa
  for (let i = 0; i < 1500 && bushes.length < (lite ? 110 : 215); i++) {
    const x = -196 + r() * 336, z = shore(x) + 3 + r() * 118, w = wayDist(x, z), o = outside(x, z);
    if (w < 0.5 || w > 5 || o > 6 || lookout(x, z) || shoreDist(x, z) < 6.8 && x > -140 && x < 50 || inBed(x, z) || BEDS.some((b) => bedDist(b, x, z) < 0.7) || blocked(x, z, 0.8) || Math.abs(x) < 7 && z > 6 && z < 60 || Math.abs(z - RAIL_Z) < 3.4 && x > -30 || Math.hypot(x - GATE.x, z - 122) < 12 || (x > -188 && x < -168 && z < -9) || !free(x, z, 1, bushes)) continue;
    bushes.push({ x, z, s: 0.75 + r() * 0.7, tint: r() < 0.22 ? AZALEA[Math.floor(r() * 4)] : undefined });
  }
  const all = [...bushes, ...shrubs], pink = (t: TreeSpot) => !!t.tint && parseInt(t.tint.slice(1, 3), 16) > 190, bush = bushes3();
  grow(group, detail, bush, leaf, turned(all.filter((t) => !pink(t)), SHRUB), { cell: 66 * wide, range: near_ - 26, name: 'bụi', detail: true }); grow(group, detail, bush, glow, unlit(turned(all.filter(pink), AZALEA)), { cell: 66 * wide, range: near_ - 26, name: 'đỗ quyên', detail: true });
  for (const b of all) if (outside(b.x, b.z) < 0.7) posts.push({ x: b.x, z: b.z, r: 0.44 * b.s });
  const noGrass = (x: number, z: number) => shoreDist(x, z) < 1 || wayDist(x, z) < 0.1 || blocked(x, z, 0.1) || !!inBed(x, z) || (z > 52 && z < 62 && x > -24 && x < 150) || (beach(x) > 0.4 && shoreDist(x, z) < 6) || outside(x, z) > 7 || (Math.abs(x - GATE.x) < 3.2 && z > 112 && z < 122.4);
  f.meadow(lite ? 3000 : 6600, { x0: -196, x1: 142, z0: -34, z1: 44 }, noGrass, { flowers: 0.12 });
  f.meadow(lite ? 700 : 1900, { x0: -170, x1: -90, z0: 44, z1: 134 }, noGrass, { flowers: 0.22, tints: ['#7fa050', '#8fae5a', '#6f9448', '#9ab765'] });
  { const seen = new Set<THREE.Material>(); f.group.traverse((o) => { if (o instanceof THREE.InstancedMesh && !seen.has(o.material as THREE.Material)) { seen.add(o.material as THREE.Material); shy(o.material as THREE.Material); } }); }
  verges(group, r, lite, blocked);
  petals(group, trees, r, lite);
  group.add(raft(sky));
  return { group, posts, trunks, detail };
}
/** Màu nắng xuyên qua cánh hoa: bóng râm dưới tán ngả hồng ấm chứ không xám. */
const PETAL_GLOW = '#6d4852';

/** Khoảng nhìn từ cổng trời xuống hồ: không trồng cây cao. */
function openView(x: number, z: number) { const dz = CLEARING.z + 4 - z; return dz > 0 && Math.abs(x - CLEARING.x - dz * 0.026) < 6 + dz * 0.66 && z > 58; }
function glimpse(x: number, z: number) { const dz = BEND.z + 5 - z; return dz > 0 && dz < 40 && Math.abs(x - BEND.x - dz * 0.036) < 3 + dz * 0.42; }
/** Vườn anh đào trên sườn đồi dưới cổng trời: càng gần cổng cây càng thấp để không che mặt hồ. */
function hillOrchard(r: () => number, lite: boolean): SakuraSpot[] {
  const out: SakuraSpot[] = [];
  for (let i = 0; i < 1400 && out.length < (lite ? 22 : 42); i++) {
    const z = 56 + r() * 52, x = CLEARING.x + (r() - 0.5) * 96, s = clamp((CLEARING.z - 6 - z) * 0.034, 0.42, 1.25) * (0.85 + r() * 0.2);
    if (!openView(x, z) || trailAt(x, z)[0] < 4 || out.some((t) => Math.hypot(t.x - x, t.z - z) < 3 + s * 2.4) || glimpse(x, z)) continue;
    out.push({ x, z, s, kind: i % 2, ry: r() * 6.28, lit: false, tint: WILD[i % 4] });
  }
  return out;
}

// ——— Rừng xa ———
const DARK_LEAF = ['#3f6552', '#456b5c', '#476f5a', '#517a5e'], FRESH_LEAF = ['#6f9a5c', '#7fa35c', '#92b066', '#a9bd72'];
interface Mid extends TreeSpot { round: boolean }
/** Phủ rừng kín các sườn đồi: gần chỗ chơi là cây thật (trả về để trồng chung), xa hơn là tấm vẽ. */
function forest(into: THREE.Group, sky: Sky, lite: boolean): Mid[] {
  const near: Mid[] = [], far: Standee[] = [], r = rng(613);
  const plant = (x: number, z: number, s: number) => {
    const n = noise2(x * 0.02 + 9, z * 0.02) + (r() - 0.5) * 0.3, round = n >= 0.5, k = s * (0.8 + r() * 0.5), o = outside(x, z), hue = noise2(x * 0.013 + 40, z * 0.013);
    if (o < (lite ? 24 : 34) && x > -230 && x < 200) { near.push({ x, z, s: k * (round ? 1.1 : 0.86), round }); return; }
    const bloom = round && r() < 0.05 + 0.3 * smooth(0.56, 0.75, noise2(x * 0.03 + 70, z * 0.03)); // anh đào núi mọc từng vạt
    far.push({ x, y: height(x, z) - 0.5, z, s: k * (round ? 1.06 : 1), round, cell: Math.floor(r() * 4), tint: bloom ? WILD[Math.floor(r() * 4)] : patchy(round ? FRESH_LEAF : DARK_LEAF, hue, r()) });
  };
  const grid = (step: number, x0: number, x1: number, e0: number, e1: number, s: number) => {
    for (let x = x0; x < x1; x += step) for (let e = e0; e < e1; e += step * 0.92) {
      const px = x + (r() - 0.5) * step * 0.9, pz = foot(px) + e + (r() - 0.5) * step * 0.8;
      if (shoreDist(px, pz) < 8 || (openView(px, pz) && pz < CLEARING.z + 4) || glimpse(px, pz) || outside(px, pz) < 12 || clearing(px, pz) < 1.9 || (Math.abs(pz - RAIL_Z) < 5 && px > -32 && px < 152) || Math.hypot(px - TUNNEL_X, pz - RAIL_Z) < 11 || (Math.abs(px + 208) < 9 && pz < 74)) continue;
      plant(px, pz, s);
    }
  };
  const k = lite ? 1.35 : 1;
  grid(5.2 * k, -300, 250, 9, 95, 1.06); grid(8 * k, -330, 280, 95, 250, 1.45);
  grid(12 * k, -640, -300, 2, 230, 1.9); grid(12 * k, 250, 620, 2, 230, 1.9);
  grid(7 * k, -640, -222, -44, 4, 1.25); grid(7 * k, 172, 620, -30, 6, 1.25); // dải cây ven bờ hai phía xa
  plantStandees(into, standeeMaterial(sky, lite), far, lite ? 420 : 240);
  return near;
}

// ——— Sườn dốc dưới cổng trời, tầng cây thấp trong rừng ———
function hillside(into: THREE.Group, r: () => number, lite: boolean, blocked: (x: number, z: number, pad: number) => boolean): TreeSpot[] {
  const bush: TreeSpot[] = [], clear = (x: number, z: number, gap: number, l: TreeSpot[]) => !l.some((t) => Math.hypot(t.x - x, t.z - z) < gap);
  // Đỗ quyên núi nở tím hồng đầu tháng tư, mọc loang theo vạt
  for (let i = 0; i < 2600 && bush.length < (lite ? 90 : 210); i++) {
    const x = -188 + r() * 126, z = 50 + r() * 88, patchy = noise2(x * 0.075 + 4, z * 0.075); if (patchy < 0.5 || z - foot(x) < 2 || trailAt(x, z)[0] < 2.1 || clearing(x, z) < 1.12 || (Math.abs(x - GATE.x) < 6 && z > GATE.z - 5 && z < GATE.z + 8) || blocked(x, z, 0.6) || !clear(x, z, 1.5, bush)) continue;
    bush.push({ x, z, s: 0.8 + r() * 0.9, tint: patchy > 0.62 ? ['#d58ac4', '#c97bbd', '#e39ccb'][i % 3] : ['#6f9a55', '#5f8d50', '#83a85e'][i % 3] });
  }
  // Dương xỉ và đá rêu
  const fern = new Sprig(), q = rng(29), dark = [0.62, 0.68, 0.6], pale = [1.05, 1.08, 0.98];
  for (let i = 0; i < 8; i++) { // mỗi lá ba đốt, vươn lên rồi rủ cong
    const a = i * 0.785 + q() * 0.4, c = Math.cos(a), s = Math.sin(a), L = 0.62 + q() * 0.26, h = 0.3 + q() * 0.18, W = 0.135, at = (t: number, e: number): number[] => { const d = 0.04 + t * L, y = h * Math.sin(t * 2.25) * 1.05; return [c * d - s * e * W, y, s * d + c * e * W]; };
    for (let k = 0; k < 3; k++) { const t0 = k / 3, t1 = (k + 1) / 3, A = at(t0, -1), B = at(t0, 1), C = at(t1, 1), D = at(t1, -1), ca = k ? pale : dark; fern.tri(A, B, C, ca, ca, pale, [0, 1, 0], [0, t0, 1, t0, 1, t1]); fern.tri(A, C, D, ca, pale, pale, [0, 1, 0], [0, t0, 1, t1, 0, t1]); }
  }
  const ferns: Item[] = [], stones: Item[] = [];
  /** Phần lớn mọc sát hai bên lối mòn, nơi người đi thật sự nhìn thấy. */
  const beside = (reach: number): [number, number] => { const p = TRAIL_STEPS[30 + Math.floor(r() * (TRAIL_STEPS.length - 50))], o = (1.4 + r() * r() * reach) * (r() < 0.5 ? -1 : 1); return [p.x - p.dz * o + (r() - 0.5) * 0.7, p.z + p.dx * o + (r() - 0.5) * 0.7]; };
  for (let i = 0; i < 9000 && ferns.length < (lite ? 380 : 1050); i++) { const [x, z] = r() < 0.8 ? beside(9) : [-186 + r() * 100, 48 + r() * 88], d = trailAt(x, z)[0]; if (z - foot(x) < -2 || d < 1.35 || (Math.abs(x - BEND.x) < 3.4 && z > BEND.z - 4 && z < BEND.z + 9) || clearing(x, z) < 1.08 || (Math.abs(x - GATE.x) < 5 && z > GATE.z - 6 && z < GATE.z + 3) || blocked(x, z, 0.2)) continue; ferns.push({ x, z, ry: r() * 6, s: 0.7 + r() * 0.9, tint: ['#83ad58', '#74a04f', '#95ba63', '#659350', '#a5b65c'][i % 5] }); }
  for (let i = 0; i < 900 && bush.length < (lite ? 125 : 290); i++) { const [x, z] = beside(8); if (z - foot(x) < 0 || trailAt(x, z)[0] < 2.2 || clearing(x, z) < 1.12 || blocked(x, z, 0.6) || !clear(x, z, 1.7, bush)) continue; bush.push({ x, z, s: 0.55 + r() * 0.6, tint: ['#6f9a55', '#5f8d50', '#83a85e', '#d58ac4', '#8f9f4e'][i % 5] }); }
  // Tầng cây thấp khép kín lưng khoảng đất trống trước cổng trời
  for (let i = 0; i < 900 && i < (lite ? 380 : 900); i++) { const x = CLEARING.x + (r() - 0.5) * 34, z = 133.4 + r() * 13; if (clearing(x, z) < 1.02 || trailAt(x, z)[0] < 1.8 || blocked(x, z, 0.4) || (Math.abs(x - GATE.x) < 1.5 && z < 138.5)) continue; if (i % 9 === 0 && clear(x, z, 1.7, bush)) bush.push({ x, z, s: 0.8 + r() * 0.7, tint: ['#5f8d50', '#d58ac4', '#6f9a55', '#83a85e'][Math.floor(i / 9) % 4] }); else if (i % 3) ferns.push({ x, z, ry: r() * 6, s: 0.8 + r() * 0.9, tint: ['#74a04f', '#659350', '#83ad58'][i % 3] }); }
  // Mũi Ubuyagasaki hoang dã: đỗ quyên và dương xỉ chen giữa đá dung nham, dưới gốc thông già
  for (let i = 0; i < (lite ? 300 : 760); i++) {
    const x = -194 + r() * 46, z = -29 + r() * 36, n = noise2(x * 0.2 + 5, z * 0.2); if (shoreDist(x, z) < 1.4 || wayDist(x, z) < 0.7 || Math.hypot(x - HOKORA_AT.x, z - HOKORA_AT.z) < 2.8 || Math.hypot(x + 180.4, z + 13.4) < 3 || blocked(x, z, 0.5)) continue;
    if (n > 0.6 && clear(x, z, 1.8, bush) && i % 3 === 0 && Math.hypot(x + 181, z + 13) > 5) bush.push({ x, z, s: 0.55 + r() * 0.5, tint: ['#d070b6', '#e07fb4', '#5f8d50', '#6f9a55'][Math.floor(r() * 4)] }); else if (n > 0.38) ferns.push({ x, z, ry: r() * 6, s: 0.55 + r() * 0.6, tint: ['#74a04f', '#8aa24e', '#659350'][i % 3] });
  }
  scatter(into, fern.done(true), shy(windy(new THREE.MeshLambertMaterial({ map: fernSheet(lite ? 64 : 128), alphaTest: 0.4, alphaToCoverage: true, vertexColors: true, side: THREE.DoubleSide }), { sway: 1.2 })), ferns, { detail: true, cell: 44, name: 'dương xỉ' });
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
  // Mặt đá rêu nhô khỏi vách phía trên lối mòn, để vách không còn là một mảng trơn
  for (let i = 0; i < 700 && i < (lite ? 260 : 700); i++) {
    const p = TRAIL_STEPS[34 + Math.floor(r() * (TRAIL_STEPS.length - 60))], up = height(p.x - p.dz * 4, p.z + p.dx * 4) > height(p.x + p.dz * 4, p.z - p.dx * 4) ? 1 : -1, o = up * (2.5 + r() * 4.5), x = p.x - p.dz * o, z = p.z + p.dx * o, s = 0.35 + r() * r() * 0.8, lift = height(x, z) - p.y;
    if (lift < 1.1 || trailAt(x, z)[0] < 2.3 + s * 0.6 || clearing(x, z) < 1.2 || stones.some((t) => Math.hypot(t.x - x, t.z - z) < 1.1)) continue;
    stones.push({ x, z, y: height(x, z) - s * 0.12, ry: r() * 6, rx: r(), rz: r(), s, sy: s * 0.8, tint: ['#5f6c50', '#6f7a58', '#7a7a68', '#566448'][i % 4] });
  }
  scatter(into, rock(17, 1), new THREE.MeshLambertMaterial(), stones, { cell: CELL, name: 'đá rêu', detail: true });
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
  scatter(into, g.done(), shy(windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 5 })), list, { detail: true, cell: 70 });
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
      const d = -0.75 + r() * (1.35 + cape * 1.9), X = x + r() * 0.6, Z = shore(X) + d * Math.sqrt(1 + slope * slope), s = (0.2 + r() * r() * 0.55) * (1 + cape * 0.9) * (Math.abs(X + 180.8) < 4 ? 0.5 : 1); // trước điểm ngắm ở mũi đá chỉ để đá thấp, chừa chỗ cho đỉnh núi soi bóng
      (s > 0.8 ? big : small).push({ x: X, z: Z, y: Math.max(height(X, Z), -0.35) + s * 0.12, ry: r() * 6, rx: r() * 0.5, rz: r() * 0.5, s, sy: s * (0.6 + r() * 0.35), tint: (cape > 0.3 || r() < 0.12 ? lava : grey)[Math.floor(r() * 4)] });
    }
  }
  // Đá ngầm nhô lên trước mũi
  for (const [x, z, s] of [[-172, -37.4, 1.1], [-168.4, -36.2, 0.7], [-188.4, -32.6, 1.3], [-184.6, -33.8, 0.6], [-165, -32.4, 1.2], [-160.4, -28.6, 0.75], [-189, -31, 1.1], [-174.6, -39.8, 0.55], [-157, -22.6, 0.9]]) big.push({ x, z, y: -0.2, ry: x, rx: 0.2, rz: z, s: s * 1.25, sy: s * 0.92, tint: lava[Math.abs(Math.round(x)) % 4] });
  // Đá dung nham lẫn trong cỏ trên mũi
  for (let i = 0; i < (lite ? 420 : 900) && big.length < 520; i++) { const x = -193 + r() * 42, z = -30 + r() * 38, s = 0.2 + r() * r() * 1.05; if (shoreDist(x, z) < 1.6 || wayDist(x, z) < 0.5 + s || Math.hypot(x - HOKORA_AT.x, z - HOKORA_AT.z) < 2.4 + s || Math.hypot(x + 180, z + 13.4) < 3 || noise2(x * 0.16 + 2, z * 0.16) < 0.47) continue; big.push({ x, z, y: height(x, z) + s * 0.08, ry: r() * 6, rx: r() * 0.4, s, sy: s * 0.66, tint: lava[i % 4] }); if (s > 0.42) hard.push({ x, z, r: s * 0.78 }); }
  // Đá lớn sát mép nước cũng chắn lối như đá trong cỏ
  for (const q of big) if (q.s > 0.45 && outside(q.x, q.z) < q.s + 0.3 && !hard.some((h) => h.x === q.x && h.z === q.z)) hard.push({ x: q.x, z: q.z, r: q.s * 0.78 });
  // Chừa chỗ đứng cho người chụp ảnh
  for (const l of [small, big, hard] as { x: number; z: number; s?: number; r?: number }[][]) l.splice(0, l.length, ...l.filter((q) => Math.hypot(q.x - SHUTTERBUG.x, q.z - SHUTTERBUG.z + 0.3) > 0.8 + (q.s ?? q.r! / 0.78)));
  scatter(into, rock(4, 0), mat, small, { cell: lite ? 400 : CELL }); scatter(into, rock(9, 1), mat, big, { shadow: true, cell: lite ? 400 : CELL });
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
  for (let i = 0; i < 700 && reeds.length < (lite ? 90 : 210); i++) { const x = -150 + r() * 320, d = -0.9 + r() * 1.5; if (noise2(x * 0.09, 6) < 0.58 || beach(x) > 0.05 || Math.abs(x) < 7 || Math.abs(x + 34) < 15 || Math.abs(x - 34) < 13 || (x > 75 && x < 130) || inWindow(x, 6) || Math.abs(x + 113.5) < 7) continue; reeds.push({ x, z: shore(x) + d, y: Math.max(height(x, shore(x) + d), -0.3), ry: r() * 6, s: 0.8 + r() * 0.5, tint: ['#93a75c', '#a3b169', '#84994f', '#b7b476'][i % 4] }); }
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
  scatter(into, mat.done(true), card(0.6), phlox, { cell: 90, detail: true, name: 'luống hoa' });
  // Tulip: cuống, hai lá, đài sáu cánh khép
  const tu = new Sprig(), green = new Sprig(), stem = [0.17, 0.31, 0.1], leaf = [0.13, 0.27, 0.11], tip = [0.3, 0.47, 0.18], H = 0.42, cup = 6; // hoa nhân với màu riêng từng bông nên lá phải tách mẫu
  green.tri([-0.011, 0, 0], [0.011, 0, 0], [0, H, 0], stem); green.tri([0, 0, -0.011], [0, 0, 0.011], [0, H, 0], stem);
  for (const s of [-1, 1]) { const M = [s * 0.085, 0.2, 0.012 * s], E = [s * 0.155, 0.33, 0.03 * s]; green.tri([s * 0.008, 0, -0.028], [s * 0.008, 0, 0.028], [M[0], M[1], M[2] - 0.03], leaf, leaf, tip); green.tri([s * 0.008, 0, 0.028], [M[0], M[1], M[2] + 0.03], [M[0], M[1], M[2] - 0.03], leaf, tip, tip); green.tri([M[0], M[1], M[2] - 0.03], [M[0], M[1], M[2] + 0.03], E, tip, tip, [0.38, 0.56, 0.24]); }
  for (let i = 0; i < cup; i++) {
    const a = (i / cup) * 6.283, b = ((i + 1) / cup) * 6.283, m = (a + b) / 2, n = [Math.cos(m) * 0.8, 0.6, Math.sin(m) * 0.8], P = (q: number, R: number, y: number) => [Math.cos(q) * R, H + y, Math.sin(q) * R], sh = i % 2 ? [1, 1, 1] : [0.84, 0.84, 0.84], dk = [0.6, 0.6, 0.6];
    const A0 = P(a, 0.018, -0.01), B0 = P(b, 0.018, -0.01), A1 = P(a, 0.058, 0.06), B1 = P(b, 0.058, 0.06); tu.tri(A0, B0, B1, dk, dk, sh, n); tu.tri(A0, B1, A1, dk, sh, sh, n); tu.tri(A1, B1, P(m, 0.043, i % 2 ? 0.165 : 0.145), sh, sh, sh, n);
  }
  const stalk = shy(windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 2 }));
  scatter(into, tu.done(), stalk, tulips, { cell: 90, detail: true, name: 'luống hoa' }); scatter(into, green.done(), stalk, tulips.map((t) => ({ ...t, tint: undefined })), { cell: 90, detail: true });
  // Cải dầu: ngọn vàng tơi
  const ra = new Sprig();
  for (let i = 0; i < 3; i++) { const a = i * 2.1, c = Math.cos(a), s = Math.sin(a), h = 0.62 + i * 0.09; ra.card([c * 0.09, h, s * 0.09], [-s * 0.13, 0.02, c * 0.13], [c * 0.05, 0.12, s * 0.05], [1, 1, 1], [c * 0.3, 0.95, s * 0.3]); }
  const rg = new Sprig(); for (let i = 0; i < 4; i++) { const a = i * 1.57, c = Math.cos(a), s = Math.sin(a); rg.tri([-s * 0.02, 0, c * 0.02], [s * 0.02, 0, -c * 0.02], [c * 0.1, 0.68, s * 0.1], [0.15, 0.27, 0.08], [0.15, 0.27, 0.08], [0.3, 0.47, 0.14]); rg.tri([c * 0.02, 0.12, s * 0.02], [c * 0.04 - s * 0.05, 0.22, s * 0.04 + c * 0.05], [c * 0.2, 0.34, s * 0.2], [0.24, 0.4, 0.14]); }
  scatter(into, ra.done(true), card(2, tiny), rape, { cell: 90, detail: true, name: 'luống hoa' }); scatter(into, rg.done(), stalk, rape.map((t) => ({ ...t, tint: undefined })), { cell: 90, detail: true });
  // Oải hương: bụi tròn, bông vươn đều
  const la = new Sprig(), lg = new Sprig(), q = rng(6);
  for (let i = 0; i < 22; i++) { const a = i * 2.4, d = Math.sqrt((i + 0.5) / 22) * 0.3, c = Math.cos(a), s = Math.sin(a), h = 0.5 - d * 0.35 + q() * 0.08, x = c * d * 1.5, z = s * d * 1.5, w = 0.021; la.tri([x - s * w, h - 0.17, z + c * w], [x + s * w, h - 0.17, z - c * w], [x * 1.12, h + 0.09, z * 1.12], [0.82, 0.8, 0.86], [0.82, 0.8, 0.86], [1.12, 1.08, 1.12]); la.tri([x - c * w, h - 0.15, z - s * w], [x + c * w, h - 0.15, z + s * w], [x * 1.12, h + 0.09, z * 1.12], [0.78, 0.76, 0.84], [0.78, 0.76, 0.84], [1.05, 1.02, 1.08]); if (i % 2) lg.tri([c * 0.03 - s * 0.05, 0, s * 0.03 + c * 0.05], [c * 0.03 + s * 0.05, 0, s * 0.03 - c * 0.05], [x, h - 0.1, z], [0.2, 0.28, 0.17], [0.2, 0.28, 0.17], [0.36, 0.46, 0.3]); }
  scatter(into, la.done(), stalk, lavender, { cell: 90, detail: true, name: 'luống hoa' }); scatter(into, lg.done(), stalk, lavender.map((t) => ({ ...t, tint: undefined })), { cell: 90, detail: true });
  // Viền cỏ quanh luống
  const ed = new Sprig(); for (let i = 0; i < 7; i++) { const a = i * 0.9, c = Math.cos(a), s = Math.sin(a), h = 0.13 + (i % 3) * 0.04; ed.tri([-s * 0.03, 0, c * 0.03], [s * 0.03, 0, -c * 0.03], [c * 0.15, h, s * 0.15], [0.62, 0.7, 0.55], [0.62, 0.7, 0.55], [1.05, 1.1, 0.9]); }
  scatter(into, ed.done(), stalk, edge, { cell: 90, detail: true });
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
