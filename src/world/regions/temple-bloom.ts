import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, noise2, rng } from '../../core/math';
import { quality } from '../../render/quality';
import { shared } from '../kit';
import { V, type Blob } from '../nature';
import type { Detail } from './temple-lod';

/*
 * Rừng hoa của chùa Sakura. Mỗi tán cây là vài trăm chùm hoa vẽ tay luôn nghiêng mặt về phía ống kính,
 * nên nhìn từ đâu cũng ra khối hoa mềm, không có tấm nào quay cạnh kéo thành vệt.
 * Đêm xuống hoa được đèn hắt từ dưới lên (ライトアップ).
 */

// ——— Ảnh ghép: chùm hoa, nhành hoa, lá ———
const S = 1024;
/** Ô [x, y, cạnh] trong ảnh ghép. */
const CELL = { dense: [0, 0, 512], sprig: [512, 0, 512], umbel: [0, 512, 256], tip: [256, 512, 256], leaf: [512, 512, 256], sugi: [768, 512, 256], azalea: [0, 768, 256], tuft: [256, 768, 256], solid: [960, 960, 64] } as const;
type Cell = keyof typeof CELL;
let atlasTex: THREE.Texture | null = null;

function paintAtlas(c: CanvasRenderingContext2D) {
  const r = rng(71), css = (q: number, g: number, b: number, k: number) => `rgb(${Math.round(q * k)},${Math.round(g * k)},${Math.round(b * k)})`;
  /** Một bông năm cánh khuyết đầu; `squash` nghiêng bông đi để cả chùm có chiều sâu. */
  const flower = (x: number, y: number, R: number, tone: number, squash = 0.62 + r() * 0.38) => {
    c.save(); c.translate(x, y); c.rotate(r() * 6.28); c.scale(1, squash); c.rotate(r() * 6.28);
    const under = c.createRadialGradient(0, 0, R * 0.5, 0, 0, R * 1.16);
    under.addColorStop(0, 'rgba(176,92,122,.42)'); under.addColorStop(1, 'rgba(176,92,122,0)'); c.fillStyle = under; c.beginPath(); c.arc(0, 0, R * 1.16, 0, 7); c.fill();
    const f = c.createRadialGradient(0, 0, 0, 0, 0, R);
    f.addColorStop(0, css(247, 200, 213, tone)); f.addColorStop(0.3, css(253, 229, 236, tone)); f.addColorStop(1, css(255, 250, 251, tone));
    c.fillStyle = f; c.strokeStyle = 'rgba(206,128,152,.34)'; c.lineWidth = R * 0.045;
    for (let i = 0; i < 5; i++) {
      c.rotate(Math.PI * 0.4); c.beginPath(); c.moveTo(0, 0);
      c.bezierCurveTo(-R * 0.66, -R * 0.3, -R * 0.56, -R * 0.97, -R * 0.12, -R); c.lineTo(0, -R * 0.84); c.lineTo(R * 0.12, -R); c.bezierCurveTo(R * 0.56, -R * 0.97, R * 0.66, -R * 0.3, 0, 0);
      c.fill(); c.stroke();
    }
    c.strokeStyle = 'rgba(214,120,148,.5)'; c.lineWidth = R * 0.03; c.fillStyle = 'rgba(233,190,120,.9)';
    for (let i = 0; i < 9; i++) { const a = i * 0.698, l = R * (0.26 + 0.12 * (i % 3)); c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * l, Math.sin(a) * l); c.stroke(); c.fillRect(Math.cos(a) * l - R * 0.03, Math.sin(a) * l - R * 0.03, R * 0.06, R * 0.06); }
    c.fillStyle = 'rgba(214,112,140,.6)'; c.beginPath(); c.arc(0, 0, R * 0.08, 0, 7); c.fill();
    c.restore();
  };
  const bud = (x0: number, y0: number, x: number, y: number, R: number) => {
    c.strokeStyle = '#a8835f'; c.lineWidth = R * 0.24; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x) / 2 + R * 0.4, (y0 + y) / 2, x, y); c.stroke();
    c.save(); c.translate(x, y); c.rotate(Math.atan2(x - x0, -(y - y0)) + Math.PI); c.fillStyle = '#f08fae'; c.beginPath(); c.ellipse(0, R * 0.5, R * 0.46, R * 0.7, 0, 0, 7); c.fill(); c.fillStyle = '#9c5a5a'; c.beginPath(); c.ellipse(0, 0, R * 0.34, R * 0.32, 0, 0, 7); c.fill(); c.restore();
  };
  const cell = (k: Cell, draw: (s: number) => void) => { const [x, y, s] = CELL[k]; c.save(); c.beginPath(); c.rect(x + 1, y + 1, s - 2, s - 2); c.clip(); c.translate(x, y); draw(s); c.restore(); };

  // Chùm đầy: ba lớp hoa, mép là từng bông lẻ
  cell('dense', () => {
    for (const [n, R, tone, reach] of [[58, 32, 0.8, 200], [54, 34, 0.91, 194], [46, 37, 1, 182]] as const) for (let i = 0; i < n; i++) {
      const a = r() * 6.28, d = Math.sqrt((i + r()) / n) * reach * (0.84 + 0.16 * Math.sin(a * 5 + 1.3));
      flower(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, R * (0.82 + r() * 0.3), tone * (0.96 + r() * 0.04));
    }
  });
  // Nhành thưa: cành con có hoa mọc thành túm, hở trời
  cell('sprig', () => {
    const P = (t: number): [number, number] => [256 + Math.sin(t * 2.6) * 38, 490 - t * 420];
    c.strokeStyle = '#8d6f6b'; c.lineCap = 'round';
    for (let i = 0; i < 24; i++) { c.lineWidth = 11 - i * 0.36; c.beginPath(); c.moveTo(...P(i / 24)); c.lineTo(...P((i + 1) / 24)); c.stroke(); }
    for (let i = 0; i < 9; i++) {
      const [x, y] = P(0.16 + i * 0.1), s = i % 2 ? 1 : -1, l = 62 + r() * 62 - i * 5, ex = x + s * l, ey = y - 24 - r() * 34;
      c.strokeStyle = '#8d6f6b'; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + s * l * 0.5, y, ex, ey); c.stroke();
      for (const q of [0, 1]) bud(ex, ey, ex + s * (12 + r() * 30), ey - 34 - r() * 26 + q * 18, 15);
      for (let j = 0; j < 5; j++) flower(ex + (r() - 0.5) * 74, ey + (r() - 0.5) * 70, 30 + r() * 7, j < 2 ? 0.86 : 1);
    }
    for (let j = 0; j < 6; j++) flower(P(1)[0] + (r() - 0.5) * 70, P(1)[1] + (r() - 0.4) * 60, 31 + r() * 6, j < 2 ? 0.88 : 1);
  });
  // Túm nhỏ và bông đơn cho rèm hoa rủ
  cell('umbel', () => {
    for (let i = 0; i < 4; i++) bud(128, 128, 128 + Math.cos(i * 1.7 + 0.4) * 92, 128 + Math.sin(i * 1.7 + 0.4) * 92, 13);
    for (let i = 0; i < 15; i++) { const a = i * 2.4, d = i < 8 ? 60 + r() * 14 : 6 + (i - 8) * 6.5; flower(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 35 + r() * 6, i < 8 ? 0.88 : 1); }
  });
  cell('tip', () => { bud(128, 20, 74, 92, 17); bud(128, 20, 186, 74, 15); c.strokeStyle = '#a8835f'; c.lineWidth = 5; c.beginPath(); c.moveTo(128, 8); c.lineTo(130, 150); c.stroke(); flower(130, 160, 66, 1, 0.92); });
  // Lá: túm lá bản rộng, búi lá nhỏ cho bụi cây, chùm sugi rủ
  const leaves = (n: number, R: number, L: number) => {
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * R, l = L * (0.7 + r() * 0.6), tone = 0.5 + 0.5 * (i / n);
      c.save(); c.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); c.rotate(a + (r() - 0.5) * 2);
      c.fillStyle = css(255, 255, 236, tone); c.beginPath(); c.moveTo(-l, 0); c.quadraticCurveTo(0, -l * 0.62, l, 0); c.quadraticCurveTo(0, l * 0.62, -l, 0); c.fill();
      c.fillStyle = css(236, 240, 206, tone * 0.86); c.beginPath(); c.moveTo(-l, 0); c.quadraticCurveTo(0, l * 0.62, l, 0); c.fill(); c.restore();
    }
  };
  cell('leaf', () => leaves(74, 92, 22));
  cell('tuft', () => leaves(190, 100, 11));
  cell('sugi', () => {
    c.lineCap = 'round';
    for (let i = 0; i < 96; i++) {
      const u = (r() - 0.5) * 2, x = 128 + u * 92, y = 34 + r() * 96 + u * u * 42, l = 46 + r() * 58, lean = u * 26 + (r() - 0.5) * 14, tone = 0.5 + 0.5 * (i / 96);
      for (let j = 0; j < 5; j++) { const t = j / 5; c.strokeStyle = css(238, 255, 240, tone * (0.72 + 0.28 * t)); c.lineWidth = 15 * (1 - t * 0.78); c.beginPath(); c.moveTo(x + lean * t, y + l * t); c.lineTo(x + lean * (t + 0.2), y + l * (t + 0.2)); c.stroke(); }
    }
  });
  // Đỗ quyên: hoa phễu nhỏ phủ kín, lẫn vài lá sẫm
  cell('azalea', () => {
    leaves(34, 92, 15);
    for (let i = 0; i < 62; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * 98, R = 15 + r() * 5, tone = 0.8 + 0.2 * (i / 62);
      c.save(); c.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); c.rotate(r() * 6.28); c.scale(1, 0.7 + r() * 0.3);
      c.fillStyle = css(255, 250, 253, tone); for (let k = 0; k < 5; k++) { c.rotate(1.2566); c.beginPath(); c.ellipse(0, -R * 0.55, R * 0.4, R * 0.56, 0, 0, 7); c.fill(); }
      c.fillStyle = css(206, 128, 166, tone); c.beginPath(); c.arc(0, 0, R * 0.26, 0, 7); c.fill(); c.restore();
    }
  });
  const [x, y, s] = CELL.solid; c.fillStyle = '#fff'; c.fillRect(x, y, s, s);
}

/** Ảnh ghép, vùng trong suốt mang sẵn màu trung bình của ô để mép hoa không viền đen. */
function atlas() {
  if (atlasTex) return atlasTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  paintAtlas(c);
  const d = c.getImageData(0, 0, S, S).data;
  for (const [x0, y0, s] of Object.values(CELL)) {
    const sum = [0, 0, 0, 1];
    for (let y = y0; y < y0 + s; y += 3) for (let x = x0; x < x0 + s; x += 3) { const i = (y * S + x) * 4; if (d[i + 3] > 200) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; sum[3]++; } }
    const m = sum.map((v) => v / sum[3]);
    for (let y = y0; y < y0 + s; y++) for (let x = x0; x < x0 + s; x++) { const i = (y * S + x) * 4; if (d[i + 3] < 24) { d[i] = m[0]; d[i + 1] = m[1]; d[i + 2] = m[2]; } }
  }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), S, S);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  t.userData.shared = true;
  return (atlasTex = t);
}

// ——— Dựng hình một cây ———
/** Loại đỉnh (aKind.x): gỗ, tấm hoa, tấm lá, tấm lá treo thẳng đứng, khối bụi cây; `low…` là hoa lá của bụi thấp, không bao giờ che nhân vật. */
const KIND = { wood: 0, petal: 1, lowPetal: 1.2, leaf: 2, lowLeaf: 2.2, hang: 3, mound: 4 } as const;
const BARK = new THREE.Color('#5a4644'), TWIG = new THREE.Color('#7d5f60'), MOSS = new THREE.Color('#6f7a50'), SOLID_UV = [992 / S, 992 / S];
type Radius = (k: number, p: THREE.Vector3) => number;

/** Tích luỹ hình học của một cây. Tấm hoa chỉ lưu tâm và độ lệch của góc; vertex shader dựng mặt tấm. */
class Tree {
  private d = { pos: [] as number[], nor: [] as number[], uv: [] as number[], col: [] as number[], kind: [] as number[] };
  /** Cành con xếp cuối bộ đệm: chỉ vẽ khi đứng gần. */
  private twigs = { pos: [] as number[], nor: [] as number[], uv: [] as number[], col: [] as number[], kind: [] as number[] };
  private cards: { p: THREE.Vector3; n: THREE.Vector3; cell: Cell; size: number; roll: number; tone: number; blush: number; sway: number; kind: number; tall: number }[] = [];
  constructor(readonly r: () => number) {}

  private vert(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, c: [number, number, number], k: [number, number, number, number], d = this.d) {
    d.pos.push(p.x, p.y, p.z); d.nor.push(n.x, n.y, n.z); d.uv.push(u, v); d.col.push(...c); d.kind.push(...k);
  }
  /** Thân, cành liền khối: quét vòng tròn dọc các điểm. `root` xoè năm bạnh rễ và phủ rêu ở gốc. */
  tube(pts: THREE.Vector3[], radius: Radius, seg: number, o: { root?: number; tip?: number; twig?: boolean } = {}) {
    const t = V(0, 0, 0), u = V(0, 0, 0), w = V(0, 0, 0), last = pts.length - 1, { root = 0, tip = 0 } = o, turn = this.r() * 6.28, c = new THREE.Color();
    const rings = pts.map((p, i) => {
      t.subVectors(pts[Math.min(last, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      if (i === 0) u.set(1, 0.01, 0.02).cross(t).normalize(); else u.addScaledVector(t, -u.dot(t)).normalize();
      w.crossVectors(t, u);
      const R = radius(i / last, p), low = root * Math.exp(-Math.max(p.y + 0.05, 0) * 3.4);
      return Array.from({ length: seg }, (_, j) => { const a = (j / seg) * 6.2832, n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)); return { n, p: p.clone().addScaledVector(n, R * (1 + low * (0.55 + 0.75 * Math.cos(a * 5 + turn)))) }; });
    });
    const shade = (q: { n: THREE.Vector3; p: THREE.Vector3 }, k: number): [number, number, number] => {
      c.copy(BARK).lerp(TWIG, Math.pow(k, 1.4) * tip).multiplyScalar(0.92 + 0.16 * noise2(q.p.y * 5 + q.n.x * 2, q.n.z * 3 + 7));
      if (root) c.lerp(MOSS, clamp(1.1 - q.p.y * 1.15, 0, 0.85) * clamp(noise2(q.n.x * 1.7 + 4, q.n.z * 1.7 + q.p.y * 1.4) * 1.9 - 0.45, 0, 1));
      return [c.r, c.g, c.b];
    };
    for (let i = 0; i < last; i++) for (let j = 0; j < seg; j++) {
      const m = (j + 1) % seg, A = rings[i][j], B = rings[i][m], D = rings[i + 1][m], E = rings[i + 1][j], a = i / last, b = (i + 1) / last;
      for (const [q, k] of [[A, a], [B, a], [D, b], [A, a], [D, b], [E, b]] as const) this.vert(q.p, q.n, SOLID_UV[0], SOLID_UV[1], shade(q, k), [KIND.wood, 0.012 * Math.max(0, q.p.y - 1), 0, 0], o.twig ? this.twigs : this.d);
    }
  }
  /** Gò đặc dưới bụi cây tròn, để không bao giờ nhìn xuyên qua bụi. */
  mound(rx: number, ry: number, dark: THREE.Color, detail = 1) {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const n = V(p.getX(i), p.getY(i), p.getZ(i)).normalize(), k = 0.9 + 0.16 * noise2(n.x * 2 + 3, n.z * 2 + n.y), q = V(n.x * rx * k, n.y * ry * k, n.z * rx * k), s = 0.55 + 0.45 * clamp(n.y + 0.3, 0, 1);
      this.vert(q, V(n.x, n.y + 0.5, n.z).normalize(), SOLID_UV[0], SOLID_UV[1], [dark.r * s, dark.g * s, dark.b * s], [KIND.mound, 0, 0, 0]);
    }
  }
  /** Một tấm hoa hoặc lá tâm p; n là pháp tuyến dùng để chiếu sáng. */
  card(p: THREE.Vector3, n: THREE.Vector3, cell: Cell, size: number, o: { tone?: number; blush?: number; sway?: number; roll?: number; kind?: number; tall?: number } = {}) {
    const { tone = 1, blush = 0, sway = 0.02 * Math.max(p.y, 0), roll = this.r() * 6.28, kind = KIND.petal, tall = 1 } = o;
    this.cards.push({ p, n, cell, size, roll, tone, blush, sway, kind, tall });
  }
  /** Phủ chùm hoa quanh các khối cầu dẹt. `sprig`: tỉ lệ nhành thưa vươn ra ngoài mép tán. */
  cloud(blobs: Blob[], n: number, size: number, o: { flat?: number; sprig?: number; cell?: Cell; kind?: number; low: number; high: number; deep?: number }) {
    const { r } = this, { flat = 0.78, sprig = 0, cell = 'dense', kind = KIND.petal, low, high, deep = 0.29 } = o, total = blobs.reduce((s, b) => s + b.r * b.r, 0);
    for (let i = 0; i < n; i++) {
      let pick = r() * total, b = blobs[0];
      for (const k of blobs) { pick -= k.r * k.r; if (pick <= 0) { b = k; break; } }
      const airy = i < n * sprig, q = V(r() * 2 - 1, r() * 2 - 0.86, r() * 2 - 1).normalize(), out = airy ? 1.02 + r() * 0.2 : 0.55 + 0.42 * Math.sqrt(r()), p = V(b.x + q.x * b.r * out, b.y + q.y * b.r * out * flat, b.z + q.z * b.r * out);
      const h = clamp((p.y - low) / (high - low), 0, 1), up = clamp(h * 0.62 + q.y * 0.32 + (out - 0.5) * 0.5, 0, 1);
      this.card(p, V(q.x * 0.8 + p.x * 0.06, q.y * 0.72 + 0.6, q.z * 0.8 + p.z * 0.06).normalize(), airy ? 'sprig' : cell, size * (airy ? 0.82 : 0.74 + r() * 0.5), { tone: Math.max(0.78, 1 - deep * (1 - up)) + (r() - 0.5) * 0.06, blush: kind === KIND.petal ? 1 - up : 0, kind });
    }
  }
  done(): THREE.BufferGeometry {
    const wood = this.d.pos.length / 3, C = Array.from({ length: this.cards.length }, (_, i) => i), { r } = this;
    for (let i = C.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [C[i], C[j]] = [C[j], C[i]]; } // xáo trộn để Detail cắt bớt mà không thủng một mảng
    for (const i of C) {
      const k = this.cards[i], [x, y, s] = CELL[k.cell], ca = Math.cos(k.roll), sa = Math.sin(k.roll), pad = 3;
      const col: [number, number, number] = [k.tone, k.tone * (1 - 0.17 * k.blush), k.tone * (1 - 0.09 * k.blush)];
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) this.vert(k.p, k.n, (x + pad + (u * 0.5 + 0.5) * (s - pad * 2)) / S, (y + pad + (0.5 - v * 0.5) * (s - pad * 2)) / S, col, [k.kind, k.sway, (u * ca - v * k.tall * sa) * k.size, (u * sa + v * k.tall * ca) * k.size]);
    }
    const g = new THREE.BufferGeometry(), { d, twigs } = this, set = (n: string, a: number[], b: number[], k: number) => { const f = new Float32Array(a.length + b.length); f.set(a); f.set(b, a.length); g.setAttribute(n, new THREE.BufferAttribute(f, k)); };
    g.userData.wood = wood; g.userData.cards = d.pos.length / 3;
    set('position', d.pos, twigs.pos, 3); set('normal', d.nor, twigs.nor, 3); set('uv', d.uv, twigs.uv, 2); set('color', d.col, twigs.col, 3); set('aKind', d.kind, twigs.kind, 4);
    g.computeBoundingSphere(); g.boundingSphere!.radius += 0.7;
    return g;
  }
}
const arc = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: number) => new THREE.QuadraticBezierCurve3(a, b, c).getPoints(n);
const taper = (a: number, b: number): Radius => (k) => a + (b - a) * Math.pow(k, 0.8);
/** Thân cây ăn sâu 0,9 m dưới đất để đứng vững trên sườn dốc, gốc loe thành bạnh rễ. */
const trunkRadius = (r0: number, r1: number, top: number): Radius => (_k, p) => lerp(r0, r1, clamp(p.y / top, 0, 1)) + r0 * 0.6 * Math.exp(-Math.max(p.y, 0) * 3);

/** Anh đào Somei-yoshino: thân thấp, 5-6 cành lớn vươn cong, hoa đọng thành nhiều tầng mây hở trời. Cao 6,4 m, rộng 8 m khi s = 1. */
function someiGeometry(seed: number, cards: number, size: number, level: 'near' | 'far' | 'speck', lite = false) {
  const r = rng(seed), t = new Tree(r), blobs: Blob[] = [], fine = level === 'near', fork = V((r() - 0.5) * 0.6, 1.75, (r() - 0.5) * 0.5), puff = (p: THREE.Vector3, R: number, dy = 0) => blobs.push({ x: p.x, y: p.y + dy, z: p.z, r: R });
  if (level === 'speck') t.tube([V(0, -0.6, 0), V(0, 3.4, 0)], taper(0.34, 0.14), 4);
  else t.tube([V(0, -0.9, 0), V(0, -0.3, 0), V(0, 0.02, 0), V(fork.x * 0.16, 0.42, fork.z * 0.1), V(fork.x * 0.5, 1.05, fork.z * 0.4), fork.clone().setY(1.9)], trunkRadius(0.33, 0.25, 1.75), fine ? (lite ? 10 : 15) : 6, { root: 0.5 });
  const n = 5 + (seed % 2), turn = r() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * 6.283 + (r() - 0.5) * 0.45, c = Math.cos(a), s = Math.sin(a), L = 2.5 + r() * 0.8, end = V(fork.x + c * L, fork.y + 1.75 + r() * 0.85, fork.z + s * L);
    const main = arc(V(fork.x - c * 0.05, fork.y - 0.3, fork.z - s * 0.05), V(fork.x + c * L * 0.36, fork.y + 1.55 + r() * 0.5, fork.z + s * L * 0.36), end, fine ? (lite ? 5 : 9) : 3);
    if (level !== 'speck') t.tube(main, taper(0.155, 0.018), fine ? (lite ? 4 : 6) : 3, { tip: 1 });
    const at = (u: number) => main[Math.min(main.length - 1, Math.round(u * (main.length - 1)))];
    puff(at(0.5), 0.72, 0.66); puff(at(0.8), 1.0, 0.36); puff(end, 0.92, 0.08); puff(V(end.x + c * 0.62, end.y - 0.36, end.z + s * 0.62), 0.66);
    for (const e of [-1, 1]) {
      const b = a + e * (0.48 + r() * 0.4), from = at(e > 0 ? 0.55 : 0.4), q = V(from.x + Math.cos(b) * L * 0.56, from.y + 0.7 + r() * 0.8, from.z + Math.sin(b) * L * 0.56);
      if (fine) {
        const twig = arc(from, from.clone().lerp(q, 0.45).add(V(0, 0.26, 0)), q, 4);
        t.tube(twig, taper(0.062, 0.008), 4, { tip: 1, twig: true });
        for (const f of [-1, 1]) { const g = b + f * 0.8, w = twig[2]; t.tube([w, V(w.x + Math.cos(g) * 0.55, w.y + 0.42, w.z + Math.sin(g) * 0.55)], taper(0.028, 0.006), 3, { tip: 1, twig: true }); }
      }
      if (level !== 'speck') puff(q, 0.84 + r() * 0.24);
    }
  }
  const top = V(fork.x + (r() - 0.5) * 0.4, 4.7, fork.z + (r() - 0.5) * 0.4);
  if (level !== 'speck') t.tube(arc(V(fork.x, fork.y - 0.25, fork.z), V(fork.x + 0.3, fork.y + 1.3, fork.z - 0.25), top, fine ? 5 : 2), taper(0.14, 0.02), fine ? 6 : 3, { tip: 1 });
  puff(top, 1.2, 0.35); puff(top.clone().add(V(0.95, -0.05, 0.5)), 0.95); puff(top.clone().add(V(-0.95, -0.1, -0.4)), 0.95); puff(top.clone().add(V(0.1, -0.2, -1.05)), 0.85);
  t.cloud(blobs, cards, size, { sprig: fine ? 0.13 : 0, low: 2.7, high: 6.2 });
  return t.done();
}

/** Gốc và khung cành của cây rủ cổ thụ: chín cành vươn lên rồi đổ xuống như đài phun nước. */
export function heroLimbs() {
  const r = rng(913);
  return Array.from({ length: 9 }, (_, i) => {
    const outer = i < 6, a = outer ? i * 1.0472 + 0.36 + (r() - 0.5) * 0.24 : (i - 6) * 2.0944 + 0.9 + (r() - 0.5) * 0.3, R = outer ? 5.3 + r() * 0.8 : 3.1 + r() * 0.5, peak = outer ? 7.2 + r() * 0.7 : 8.5 + r() * 0.3, c = Math.cos(a), s = Math.sin(a);
    const P = (k: number, y: number) => V(c * R * k, y, s * R * k);
    return { a, outer, curve: new THREE.CatmullRomCurve3(outer ? [V(c * 0.08, 2.2, s * 0.08), P(0.13, 3.7), P(0.33, peak - 1.1), P(0.58, peak), P(0.82, peak - 0.65), P(1, peak - 2)] : [V(c * 0.05, 2.5, s * 0.05), P(0.09, 5), P(0.34, peak - 0.9), P(0.62, peak), P(0.86, peak - 0.5), P(1, peak - 1.4)]) };
  });
}
/** Cây anh đào rủ: cao 9 m, tán rộng 12 m. Mỗi cành buông một rèm riêng, giữa các rèm hở trời; dây hoa là chuỗi túm hoa nhỏ dần rồi kết bằng một bông. */
function heroGeometry(lite: boolean, lowest: (x: number, z: number) => number) {
  const r = rng(77), t = new Tree(r), limbs = heroLimbs(), dome: Blob[] = [{ x: 0, y: 7.5, z: 0, r: 1.3 }];
  t.tube([V(0, -0.9, 0), V(0, -0.3, 0), V(0, 0.02, 0), V(0.08, 0.45, 0), V(0.14, 1.1, 0.04), V(-0.06, 1.9, 0.06), V(0.04, 2.7, 0), V(0, 3.1, 0)], trunkRadius(0.6, 0.4, 2.6), 20, { root: 0.55 });
  const strand = (p: THREE.Vector3, dir: THREE.Vector3, tip: number, tone: number, flare: number) => {
    const L = p.y - tip, bow = (0.35 + r() * 0.35 + L * 0.06) * flare, side = V(-dir.z, 0, dir.x), wave = (r() - 0.5) * 0.34, ph = r() * 6.28, light = V(dir.x * 0.78, 0.42, dir.z * 0.78).normalize();
    const at = (v: number) => p.clone().addScaledVector(dir, bow * (1 - Math.exp(-2.1 * v))).addScaledVector(side, wave * v * Math.sin(ph + v * 3.4)).setY(p.y - v * L);
    t.tube([p, at(0.25), at(0.5), at(0.75), at(1)], taper(0.009, 0.003), 3, { tip: 1 });
    for (let y = 0.04, k = 0; y < L - 0.05; k++) {
      const v = y / L, lush = 0.72 + 0.42 * noise2(k * 0.55 + ph * 7, ph), w = lerp(0.23, 0.095, Math.pow(v, 0.72)) * lush, j = 0.22 * (1 - 0.55 * v) * w / 0.2;
      t.card(at(v).add(V((r() - 0.5) * j, (r() - 0.5) * 0.06, (r() - 0.5) * j)), light, 'umbel', w, { tone: tone * (0.88 + 0.12 * (1 - v) + (r() - 0.5) * 0.1), blush: 0.1 + 0.5 * v + 0.15 * r(), sway: 0.05 + 0.3 * v * v });
      y += w * (0.62 + v * 0.4);
    }
    t.card(at(1), light, 'tip', 0.085, { tone, blush: 0.3, sway: 0.35, roll: (r() - 0.5) * 0.5 });
  };
  limbs.forEach(({ a, outer, curve }, i) => {
    t.tube(curve.getPoints(14), taper(outer ? 0.25 : 0.2, 0.025), 8, { tip: 1 });
    const tone = 0.93 + 0.07 * ((i * 5) % 9) / 8, long = i % 3 === 0 ? 1.0 : 0, arms = [curve];
    // Cành phụ rẽ hai bên, giữ rèm trong một góc 50° để chừa khe hở
    for (const e of [-1, 1]) for (const u of outer ? [0.5, 0.7] : [0.6]) {
      const p = curve.getPoint(u), b = a + e * (outer ? 0.62 : 0.8), k = outer ? 1.7 : 1.2, end = V(p.x + Math.cos(b) * k, p.y - 0.95, p.z + Math.sin(b) * k), arm = new THREE.CatmullRomCurve3([p, V(p.x + Math.cos(b) * k * 0.5, p.y + 0.16, p.z + Math.sin(b) * k * 0.5), end]);
      t.tube(arm.getPoints(5), taper(0.07, 0.012), 4, { tip: 1 }); arms.push(arm);
    }
    arms.forEach((arm, j) => {
      const n = Math.round((j ? 6 : outer ? 13 : 8) * (lite ? 0.6 : 1));
      for (let q = 0; q < n; q++) {
        const u = j ? 0.25 + 0.75 * ((q + r()) / n) : 0.5 + 0.5 * ((q + r()) / n), p = arm.getPoint(u).add(V((r() - 0.5) * 0.34, 0.02, (r() - 0.5) * 0.34)), dir = V(p.x, 0, p.z).normalize();
        const tip = Math.max(lowest(p.x + dir.x * 0.6, p.z + dir.z * 0.6), (outer ? 0.75 : 2.6) + r() * 1.5 + long + 0.5 * Math.sin(q * 1.7 + i));
        if (p.y - tip > 0.8) strand(p, dir, tip, tone, outer ? 1.15 : 0.7);
      }
      if (j === 0) for (let u = 0.44; u < 1; u += 0.11) { const p = curve.getPoint(u); dome.push({ x: p.x, y: p.y + 0.14, z: p.z, r: 0.92 - 0.42 * u }); } else { const p = arm.getPoint(0.55); dome.push({ x: p.x, y: p.y + 0.05, z: p.z, r: 0.42 }); }
    });
  });
  t.cloud(dome, lite ? 300 : 560, 0.36, { flat: 0.72, sprig: 0.1, low: 5.4, high: 9, deep: 0.16 });
  return t.done();
}

/** Cây lá rộng non lá mùa xuân: tán nhiều thuỳ lệch nhau. */
function broadGeometry(cards: number) {
  const r = rng(5), t = new Tree(r), blobs: Blob[] = [{ x: 0.1, y: 4.5, z: 0, r: 1.7 }, { x: 0.3, y: 6.1, z: 0.2, r: 1.25 }];
  t.tube([V(0, -0.9, 0), V(0, 0, 0), V(0.12, 1.4, 0.05), V(0.05, 4, 0)], trunkRadius(0.3, 0.13, 4), 6, { root: 0.4 });
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + r() * 0.5, R = 1.25 + r() * 0.75; blobs.push({ x: Math.cos(a) * R, y: 3.1 + r() * 1.9, z: Math.sin(a) * R, r: 0.95 + r() * 0.5 }); }
  t.cloud(blobs, cards, 0.86, { flat: 0.86, cell: 'leaf', kind: KIND.leaf, low: 2.4, high: 7, deep: 0.5 });
  return t.done();
}
/** Tuyết tùng sugi: chóp cao 15 m, các tầng cành rủ phủ chồng lên nhau, không lộ thân. */
function cedarGeometry(cards: number) {
  const r = rng(58), t = new Tree(r);
  t.tube([V(0, -0.9, 0), V(0, 0, 0), V(0, 2.4, 0), V(0, 8, 0), V(0, 13.6, 0)], (_k, p) => lerp(0.34, 0.04, clamp(p.y / 13.6, 0, 1)) + 0.2 * Math.exp(-Math.max(p.y, 0) * 2.5), 6, { root: 0.35 });
  for (let i = 0; i < cards; i++) {
    const u = 1 - Math.sqrt(1 - ((i + r()) / cards) * 0.985), a = i * 2.39996, y = 2 + u * 13, R = (2.15 * Math.pow(1 - u, 0.82) + 0.12) * (0.62 + 0.3 * Math.sin(y * 4.4 + a * 2) * 0.5 + 0.34 * r()), w = lerp(1.05, 0.42, u) * (0.8 + r() * 0.4), n = V(Math.cos(a), 0.5, Math.sin(a)).normalize();
    t.card(V(Math.cos(a) * R, y, Math.sin(a) * R), n, 'sugi', w, { kind: KIND.hang, roll: 0, tall: 1.05, tone: (0.6 + 0.4 * clamp(R / (2.2 * (1.05 - u)), 0, 1)) * (0.84 + 0.2 * u) + (r() - 0.5) * 0.12, sway: 0.004 * y });
  }
  return t.done();
}
/** Tùng già uốn dáng: thân chữ S, tán xếp thành từng đĩa dẹt so le. Cao 4,8 m khi s = 1. */
function pineGeometry(cards: number) {
  const r = rng(9), t = new Tree(r), P = [V(0, -0.8, 0), V(0, 0, 0), V(0.34, 0.8, 0.05), V(0.5, 1.6, 0.1), V(0.12, 2.5, 0.2), V(-0.12, 3.2, 0.1), V(0.24, 4.2, 0)], blobs: Blob[] = [{ x: 0.24, y: 4.35, z: 0, r: 0.95 }];
  t.tube(new THREE.CatmullRomCurve3(P).getPoints(16), taper(0.27, 0.06), 9, { root: 0.4 });
  for (const [i, h, a, L, R] of [[3, 1.7, 0.2, 1.7, 0.95], [4, 2.35, 2.9, 1.5, 0.9], [5, 2.9, 4.6, 1.35, 0.85], [5, 3.1, 1.5, 1.2, 0.8], [4, 2.1, 5.7, 1.4, 0.75]] as const) {
    const from = P[i], end = V(from.x + Math.cos(a) * L, h + 0.35, from.z + Math.sin(a) * L); t.tube(arc(from, V(from.x + Math.cos(a) * L * 0.5, h - 0.05, from.z + Math.sin(a) * L * 0.5), end, 5), taper(0.09, 0.03), 5); blobs.push({ x: end.x, y: end.y + 0.1, z: end.z, r: R });
  }
  t.cloud(blobs, cards, 0.4, { flat: 0.34, cell: 'tuft', kind: KIND.leaf, low: 1.5, high: 4.8, deep: 0.45 });
  return t.done();
}
/** Bụi tròn cắt tỉa: gò đặc phủ hoa đỗ quyên hoặc búi lá nhỏ. Rộng 1,5 m khi s = 1. */
function shrubGeometry(bloom: boolean, cards: number) {
  const r = rng(bloom ? 21 : 22), t = new Tree(r), dark = new THREE.Color(bloom ? '#5d6f42' : '#4d6b3c');
  t.mound(0.66, 0.5, dark);
  for (let i = 0; i < cards; i++) { // rải đều kiểu hạt hướng dương trên nửa vòm trên
    const y = 1 - (i + 0.5) / cards * 1.08, a = i * 2.39996, q = Math.sqrt(Math.max(0, 1 - y * y)), n = V(Math.cos(a) * q, y, Math.sin(a) * q);
    t.card(V(n.x * 0.66, n.y * 0.5, n.z * 0.66), V(n.x * 0.8, n.y * 0.6 + 0.55, n.z * 0.8).normalize(), bloom ? 'azalea' : 'tuft', 0.21 + r() * 0.05, { kind: bloom ? KIND.lowPetal : KIND.lowLeaf, tone: 0.72 + 0.28 * clamp(y + 0.25, 0, 1) + (r() - 0.5) * 0.08, sway: 0.012 });
  }
  return t.done();
}

// ——— Vật liệu ———
/** Dựng mặt tấm hoa, gió, và gỡ những gì chắn giữa ống kính và nhân vật. Dùng chung cho cảnh và bóng đổ. */
const PLACE = (cut: boolean) => /* glsl */ `
  float kind=aKind.x; bool leafy=kind>.5&&kind<3.5;
  vec3 transformed=position; transformed.y+=iLit.y*smoothstep(.15,1.75,position.y);
  vec4 wPos=modelMatrix*instanceMatrix*vec4(transformed,1.); vec3 root=(modelMatrix*instanceMatrix[3]).xyz; float size=length(instanceMatrix[0].xyz);
  float gust=.7+.3*sin(uTime*.23+wPos.x*.03);
  wPos.x+=(sin(uTime*1.35+wPos.x*.33+wPos.z*.21)+.4*sin(uTime*3.1+wPos.x*1.7+position.y))*aKind.y*gust;
  wPos.z+=cos(uTime*1.1+wPos.z*.37+position.y*.4)*aKind.y*.75*gust;
  float keep=1.;
  ${cut ? /* glsl */ `vec3 eye=cameraPosition, ray=uHero.xyz-vec3(0.,.4,0.)-eye; float far=length(ray); ray/=far;
  if(uHero.w>.5&&kind<.5){ vec2 g=uHero.xz-eye.xz; float t=dot(root.xz-eye.xz,g)/dot(g,g); if(t>-.05&&t<.96&&length(root.xz-eye.xz-g*t)<.8*size) keep=0.; }` : ''}
  if(leafy){
    vec3 to=cameraPosition-wPos.xyz; float d=length(to); to/=d;
    vec3 N=normalize((instanceMatrix*vec4(normal,0.)).xyz), F=kind>2.5?normalize(vec3(to.x,.0001,to.z)):normalize(mix(N,to,.7)), R=normalize(cross(vec3(0.,1.,0.)+F.zxy*.02,F)), U=cross(F,R);
    ${cut ? /* glsl */ `float card=length(aKind.zw)*.7*size, h=fract(sin(dot(wPos.xyz,vec3(12.9898,78.233,37.719)))*43758.5453);
    bool low=fract(kind)>.1; if(d<(low?.5:1.1+card+h*.7)) keep=0.;
    if(uHero.w>.5&&!low){ vec3 c=wPos.xyz-eye; float s=dot(c,ray), off=length(c-ray*s);
      if(s>0.&&s<far+.5&&off<1.15+card) keep=0.;                      // thấy trọn nhân vật
      if(s>0.&&d<min(far+1.,5.5)&&off<s*(.62+.2*h)+card) keep=0.; }   // không để một bức tường hoa trước ống kính` : ''}
    wPos.xyz+=((R*aKind.z+U*aKind.w)*(1.+.45*smoothstep(22.,130.,d))+to*length(aKind.zw)*.16)*size*keep; // nhích về phía mắt để cành nhỏ nằm sau hoa
  }
  if(keep<.5) wPos.xyz=root-vec3(0.,60.,0.);`;
const HEAD = 'uniform float uTime; uniform vec4 uHero; attribute vec4 aKind; attribute vec2 iLit;';
const PROJECT = 'vec4 mvPosition=viewMatrix*wPos; gl_Position=projectionMatrix*mvPosition;';

function bloomMaterial() {
  const m = new THREE.MeshLambertMaterial({ map: atlas(), vertexColors: true, alphaTest: 0.38, alphaToCoverage: true, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => `tera-bloom:${m.alphaToCoverage}`;
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time; s.uniforms.uGlow = shared.glow; s.uniforms.uHero = shared.hero;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${HEAD} varying float vLit,vLeaf,vPetal,vY; varying vec3 vObj;`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvLeaf=step(.5,aKind.x)*step(aKind.x,3.5); vPetal=vLeaf*step(aKind.x,1.5); vObj=position; vColor.rgb=mix(color.rgb,vColor.rgb,vLeaf);')
      .replace('#include <begin_vertex>', `${PLACE(true)}\nvLit=iLit.x; vY=position.y;`).replace('#include <project_vertex>', PROJECT);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uGlow; varying float vLit,vLeaf,vPetal,vY; varying vec3 vObj;
        float bh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float bn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(bh(i),bh(i+vec2(1,0)),f.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if(vLeaf<.5){ float a=atan(vObj.x,vObj.z), scar=bn(vec2(a*1.5+vObj.y*.7,vObj.y*31.)), rough=bn(vec2(a*7.,vObj.y*2.2))*.6+bn(vec2(a*21.,vObj.y*9.))*.4; // vỏ anh đào: vết khía ngang sẫm, mảng sần dọc
          diffuseColor.rgb*=(.80+.36*rough)*(1.-.24*smoothstep(.58,.86,scar)*smoothstep(.3,.7,vObj.y)); }`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          vec3 Ld=directionalLights[0].direction, sun=directionalLights[0].color*RECIPROCAL_PI; vec3 V0=normalize(vViewPosition);
          float back=max(0.,.5-dot(normal,Ld)), rim=pow(max(dot(-V0,Ld),0.),5.);
          reflectedLight.directDiffuse+=sun*diffuseColor.rgb*(.2*back+.42*rim)*vLeaf; // nắng xuyên qua cánh hoa mỏng
        #endif
        // Cánh hoa trắng sữa tán xạ ánh sáng: nắng chiều chỉ nhuộm đào nhạt, bóng râm ngả hồng tím chứ không xám
        vec3 A=max(diffuseColor.rgb,vec3(1e-3)), Ed=reflectedLight.directDiffuse/A, Ei=reflectedLight.indirectDiffuse/A;
        #if NUM_HEMI_LIGHTS > 0
          Ei=mix(Ei,getHemisphereLightIrradiance(hemisphereLights[0],normalize(normal+.8*(viewMatrix*vec4(0.,1.,0.,0.)).xyz))*RECIPROCAL_PI,vPetal); // trong lòng tán ánh sáng dội qua lại, bụng tán không tối xỉn
        #endif
        Ed=mix(Ed,dot(Ed,vec3(.3,.5,.2))*vec3(1.05,1.,.965),.62*vPetal); Ei=mix(Ei,dot(Ei,vec3(.3,.5,.2))*vec3(1.08,.97,1.02),.66*vPetal)*(1.+.3*vPetal);
        vec3 skin=mix(A,vec3(dot(A,vec3(.35,.4,.25)))*vec3(1.05,.975,.99),.27*vPetal);
        float full=dot(Ed+Ei,vec3(.3,.5,.2)); skin/=1.+.5*vPetal*max(0.,full-.72); // nắng trưa không đốt hoa thành mảng trắng
        reflectedLight.directDiffuse=Ed*skin; reflectedLight.indirectDiffuse=Ei*skin;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float under=.42+.58*smoothstep(8.,1.5,vY); // đèn đặt dưới gốc: bụng tán sáng, ngọn chìm vào đêm
        totalEmissiveRadiance+=diffuseColor.rgb*mix(vec3(.9,.42,.2),mix(vec3(.75,.7,.3),vec3(1.,.6,.53),vPetal),vLeaf)*under*vLit*uGlow;`);
  };
  return m;
}
function bloomShadow() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas(), alphaTest: 0.4, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => 'tera-bloom-depth';
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`.replace('uniform vec4 uHero;', '')).replace('#include <begin_vertex>', PLACE(false)).replace('#include <project_vertex>', PROJECT);
  };
  return m;
}

// ——— Người trồng hoa ———
export interface BloomSpot {
  x: number; z: number; s: number; tint?: string; y?: number;
  /** Cây ở xa lối đi dùng bản nhẹ. */ far?: boolean;
  /** Chỉ là đốm hoa dưới thung lũng. */ speck?: boolean;
  /** Độ sáng đèn hắt 0..1.5. */ lit?: number;
  /** Góc xoay; mặc định ngẫu nhiên theo vị trí. */ ry?: number;
  /** Bụi cây: ép là đỗ quyên hay bụi xanh. */ pink?: boolean;
  /** Kéo thân dài thêm bao nhiêu mét để tán thành vòm trên đầu. */ lift?: number;
}
/** Bảng màu một rừng hoa thật: đa số gần trắng, lác đác cây hồng đậm nở muộn. */
export const PINKS = ['#fff1f4', '#ffe8ee', '#ffdfe8', '#ffd5e0', '#ffc9d7', '#fbb8ca'];
const LEAVES = ['#98b661', '#84a85a', '#aabd6c', '#769d5a'], SUGI = ['#4c7a5c', '#426d54', '#578664'], AZALEA = ['#e58fb2', '#d679a8', '#f0b3c8', '#c86f9e'], BOX = ['#7ba457', '#6b984f', '#8bb060'];

/** Chia rừng thành ô để loại ô khuất khỏi khung hình; mọi loài cây chung một vật liệu. */
export class Orchard {
  readonly group = new THREE.Group();
  private mat = bloomMaterial();
  private shade = bloomShadow();
  constructor(private height: (x: number, z: number) => number, private lite: boolean, private detail: Detail) {}

  /** Không hậu kỳ thì vẽ thẳng lên canvas: mép hoa bán trong suốt sẽ lộ nền trang thành viền trắng, nên chuyển về cắt cứng. */
  update() { if (this.mat.alphaToCoverage !== quality.post) { this.mat.alphaToCoverage = quality.post; this.mat.needsUpdate = true; } }

  private plant(geo: THREE.BufferGeometry, spots: BloomSpot[], cell: number, name: string, o: { tints?: string[]; shadow?: number } = {}) {
    const { tints = PINKS, shadow = 0.4 } = o, cells = new Map<string, BloomSpot[]>(), up = V(0, 1, 0), q = new THREE.Quaternion(), m = new THREE.Matrix4();
    for (const s of spots) { const k = `${Math.floor(s.x / cell)},${Math.floor(s.z / cell)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(s); }
    for (const list of cells.values()) {
      const g = new THREE.BufferGeometry(); // chung dữ liệu đỉnh, riêng thuộc tính đèn của từng cây
      for (const [n, a] of Object.entries(geo.attributes)) g.setAttribute(n, a);
      g.setAttribute('iLit', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((s) => [s.lit ?? 0, s.lift ?? 0])), 2));
      g.boundingSphere = geo.boundingSphere;
      const mesh = new THREE.InstancedMesh(g, this.mat, list.length);
      list.forEach((s, i) => {
        q.setFromAxisAngle(up, s.ry ?? Math.abs(s.x * 12.9 + s.z * 7.7) % 6.28);
        m.compose(V(s.x, s.y ?? this.height(s.x, s.z), s.z), q, V(s.s, s.s * (0.93 + 0.14 * noise2(s.x * 3.1, s.z * 2.3)), s.s));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, new THREE.Color(s.tint ?? tints[Math.floor(noise2(s.x * 0.61 + 7, s.z * 0.53) * (tints.length - 0.01))]));
      });
      mesh.customDepthMaterial = this.shade;
      mesh.castShadow = shadow > 0; mesh.name = name;
      mesh.computeBoundingSphere(); mesh.boundingSphere!.radius += Math.max(0, ...list.map((s) => s.lift ?? 0));
      this.detail.tree(mesh, geo.userData as { wood: number; cards: number }, shadow);
      this.group.add(mesh);
    }
  }
  /** Somei-yoshino. Hai dáng cây gần, hai dáng cây xa. */
  somei(spots: BloomSpot[]) {
    const near = spots.filter((s) => !s.far), far = spots.filter((s) => s.far && !s.speck), odd = (s: BloomSpot) => Math.abs(Math.round(s.x * 3 + s.z * 5)) % 2, { lite } = this;
    for (const k of [0, 1]) {
      this.plant(someiGeometry(11 + k, lite ? 230 : 520, lite ? 0.64 : 0.52, 'near', lite), near.filter((s) => odd(s) === k), 56, 'somei');
      this.plant(someiGeometry(21 + k, lite ? 60 : 104, lite ? 1.1 : 0.98, 'far'), far.filter((s) => odd(s) === k), 84, 'somei-far', { shadow: 0.5 });
    }
    this.plant(someiGeometry(31, lite ? 14 : 24, 1.5, 'speck'), spots.filter((s) => s.speck), 340, 'somei-speck', { shadow: 0 });
  }
  /** Cây lá xanh và tuyết tùng làm nền cho sắc hồng. */
  greens(broad: BloomSpot[], cedars: BloomSpot[]) {
    this.plant(broadGeometry(this.lite ? 52 : 96), broad, 170, 'la-xanh', { tints: LEAVES, shadow: 0.5 });
    this.plant(cedarGeometry(this.lite ? 84 : 170), cedars, 110, 'tuyet-tung', { tints: SUGI, shadow: 0.6 });
  }
  /** Tùng uốn dáng quanh ao và điện. */
  pines(spots: BloomSpot[]) { this.plant(pineGeometry(this.lite ? 120 : 230), spots, 90, 'tung', { tints: ['#5f8a63', '#557f5c'], shadow: 0.8 }); }
  /** Bụi đỗ quyên và bụi xanh xén tròn; `cast`: có đổ bóng không. */
  shrubs(spots: BloomSpot[], cast: boolean) {
    const pink = (s: BloomSpot) => s.pink ?? noise2(s.x * 0.21 + 31, s.z * 0.21) > 0.46;
    this.plant(shrubGeometry(true, this.lite ? 22 : 40), spots.filter(pink), 60, 'do-quyen', { tints: AZALEA, shadow: cast ? 0.4 : 0 });
    this.plant(shrubGeometry(false, this.lite ? 20 : 34), spots.filter((s) => !pink(s)), 60, 'bui-xanh', { tints: BOX, shadow: cast ? 0.4 : 0 });
  }
  /** Hoa dại mọc thành khóm thấp trong cỏ. */
  wildflowers(spots: BloomSpot[]) {
    const r = rng(12), t = new Tree(r);
    for (let i = 0; i < 7; i++) { const a = r() * 6.28, d = 0.05 + r() * 0.2, h = 0.09 + r() * 0.12; t.tube([V(Math.cos(a) * d * 0.7, -0.03, Math.sin(a) * d * 0.7), V(Math.cos(a) * d, h, Math.sin(a) * d)], () => 0.005, 3); t.card(V(Math.cos(a) * d, h + 0.01, Math.sin(a) * d), V(0, 1, 0), 'tip', 0.045, { kind: KIND.lowPetal, sway: 0.02, tone: 0.95 }); }
    this.plant(t.done(), spots, 90, 'hoa-dai', { tints: ['#ffffff', '#ffe27a', '#d8c2f5', '#ffd0dd'], shadow: 0 });
  }
  /** Cây anh đào rủ cổ thụ. */
  hero(s: BloomSpot, lowest: (x: number, z: number) => number) { this.plant(heroGeometry(this.lite, lowest), [s], 40, 'shidare'); }
}

/** Ghép nhiều hình cùng bộ thuộc tính. */
export const merge = (l: THREE.BufferGeometry[]) => mergeGeometries(l)!;
