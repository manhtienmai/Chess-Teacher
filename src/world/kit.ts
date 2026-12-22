import * as THREE from 'three';

/** Khối chặn hình hộp, cao tới `h`. `a`: xoay quanh tâm của chính nó, radian, cùng chiều với `ry` của `Kit.at`; bỏ trống là song song trục. */
export interface Collider { x0: number; x1: number; z0: number; z1: number; h: number; level?: number; a?: number }
export type Color = THREE.ColorRepresentation;

/** Uniform dùng chung: thời gian chạy gió và độ sáng đèn ban đêm. */
export const shared = { time: { value: 0 }, glow: { value: 0 }, /** Chiều cao khung hình tính bằng pixel thật, để cỡ điểm sáng không đổi theo màn hình. */ pointScale: { value: 900 }, /** Đầu nhân vật; w = 1 khi camera đang theo sau, 0 khi ngắm cảnh. Dùng để làm tan những gì chắn ống kính. */ hero: { value: new THREE.Vector4(0, 0, 0, 0) } };

/** Nét gãy của low-poly đến từ pháp tuyến phẳng tính sẵn (`Heap.geometry`), không dùng `flatShading`: đạo hàm màn hình trên tam giác quá nhỏ cho ra điểm ảnh hỏng. */
export const solidMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });

/** Vật liệu cho cửa giấy, đèn lồng: tối vào ban ngày, tự sáng về đêm. */
export const glowMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
glowMaterial.onBeforeCompile = (s) => {
  s.uniforms.uGlow = shared.glow;
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uGlow;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vec3(1.0, .82, .56) * uGlow * mix(.75, 1.7, smoothstep(1.5, 9., length(vViewPosition)));'); // lại gần thì dịu bớt cho thấy lớp giấy
};

const lensed = new WeakSet<THREE.Material>();
/**
 * Khoét một lỗ mờ dần quanh nhân vật trên mọi vật đặc chen vào giữa ống kính và người chơi, và gỡ những gì áp sát ống kính.
 * Nền đất dưới chân không bị khoét. Không chạy khi ngắm cảnh, chiếu phim hay vẽ ảnh soi nước (`shared.hero.w` = 0).
 */
export function seeThrough(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (lensed.has(m) || m.userData.keep || !(m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshToonMaterial || m instanceof THREE.MeshStandardMaterial)) continue;
      lensed.add(m);
      const base = m.onBeforeCompile, own = m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey, key = own ? m.customProgramCacheKey.bind(m) : () => base.toString();
      m.customProgramCacheKey = () => `${key()}:lens`;
      m.onBeforeCompile = (s, r) => {
        base.call(m, s, r);
        if (s.fragmentShader.includes('uHero')) return; // vật liệu tự lo phần này (hoa lá, đám đông)
        s.uniforms.uHero = shared.hero;
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uHero;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          if (uHero.w > .5) {
            vec3 lensP = -vViewPosition, lensH = (viewMatrix * vec4(uHero.x, uHero.y - .4, uHero.z, 1.)).xyz; float lensL = max(length(lensH), .01), lensT = dot(lensP, lensH) / lensL, lensD = length(lensP);
            float lensY = cameraPosition.y + dot(lensP, (viewMatrix * vec4(0., 1., 0., 0.)).xyz);
            if (lensY > uHero.y - 1. && lensT < lensL && lensD < 16.) {
              float ring = .2 + .75 * clamp(lensT / lensL, 0., 1.), aside = length(lensP - lensH * (lensT / lensL));
              float hide = max((1. - smoothstep(ring * .62, ring, aside)) * step(0., lensT) * (1. - smoothstep(lensL - .75, lensL - .45, lensT)), 1. - smoothstep(.5, 1., lensD));
              if (hide > .004 && hide > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
            }
          }`);
      };
      m.needsUpdate = true;
    }
  });
}

/** Biển hiệu tự sáng nhẹ ban ngày, rực lên về đêm. */
function signMaterial(tex: THREE.Texture) {
  const m = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: tex, transparent: true, alphaTest: 0.4 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = shared.glow;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= .12 + uGlow * .78;');
  };
  return m;
}
/** Vật liệu dùng chung giữa các vùng: không được giải phóng khi rời một vùng. */
for (const m of [solidMaterial, glowMaterial]) m.userData.shared = true;

// Vật dụng dùng lại của Kit, để không phải tạo hàng vạn đối tượng tạm khi dựng một vùng
const local = new THREE.Matrix4(), spotAt = new THREE.Vector3(), sized = new THREE.Vector3(), turned = new THREE.Quaternion(), angles = new THREE.Euler(), tone = new THREE.Color();
const CUBE = new THREE.BoxGeometry(2, 2, 2).toNonIndexed().attributes.position.array as Float32Array, cube = new Float64Array(108);
const shapes = new Map<string, THREE.BufferGeometry>();
/** Trụ và cầu cùng số đo thì chỉ tính đỉnh một lần. */
function kept(key: string, make: () => THREE.BufferGeometry) {
  let g = shapes.get(key);
  if (!g) { if (shapes.size > 3000) shapes.clear(); shapes.set(key, g = make()); }
  return g;
}
const drum = (rTop: number, rBottom: number, h: number, seg: number) => kept(`${rTop},${rBottom},${h},${seg}`, () => new THREE.CylinderGeometry(rTop, rBottom, h, seg));
/** Mảng đỉnh tự nới rộng. */
class Heap {
  n = 0;
  pos = new Float32Array(0);
  col = new Float32Array(0);
  /** Bảo đảm còn chỗ cho `k` đỉnh nữa, trả về mảng vị trí. */
  room(k: number) {
    const need = (this.n + k) * 3;
    if (need > this.pos.length) { const size = Math.max(need, this.pos.length * 2, 1536), p = new Float32Array(size), c = new Float32Array(size); p.set(this.pos); c.set(this.col); this.pos = p; this.col = c; }
    return this.pos;
  }
  /** Gói thành một hình có pháp tuyến phẳng theo từng tam giác, rồi dọn trống. */
  geometry() {
    const l = this.n * 3, P = this.pos.slice(0, l), N = new Float32Array(l), f = Math.fround, g = new THREE.BufferGeometry();
    for (let i = 0; i < l; i += 9) {
      const bx = P[i + 3], by = P[i + 4], bz = P[i + 5], cx = P[i + 6] - bx, cy = P[i + 7] - by, cz = P[i + 8] - bz, ax = P[i] - bx, ay = P[i + 1] - by, az = P[i + 2] - bz;
      const x = f(cy * az - cz * ay), y = f(cz * ax - cx * az), z = f(cx * ay - cy * ax), k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
      N[i] = N[i + 3] = N[i + 6] = x * k; N[i + 1] = N[i + 4] = N[i + 7] = y * k; N[i + 2] = N[i + 5] = N[i + 8] = z * k;
    }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, l), 3));
    this.n = 0; this.pos = new Float32Array(0); this.col = new Float32Array(0); return g;
  }
}

/**
 * Bộ "lego" dựng cảnh: mọi khối cùng vật liệu được gộp thành một mesh duy nhất,
 * nhờ vậy cả thị trấn chỉ tốn vài lệnh vẽ và chạy được trên điện thoại.
 */
export class Kit {
  readonly group = new THREE.Group();
  readonly colliders: Collider[] = [];
  /** Vị trí các bóng đèn, để gắn quầng sáng ban đêm. */
  readonly lamps: { p: THREE.Vector3; r: number }[] = [];
  private solid = new Heap();
  private glow = new Heap();
  private m = new THREE.Matrix4();
  /** `true`: khối chặn xoay đúng theo hệ toạ độ con. Mặc định chỉ nhận góc bội số 90° như trước. */
  oriented = false;

  /** Vẽ trong hệ toạ độ con. */
  at(x: number, y: number, z: number, ry: number, fn: () => void, scale = 1) {
    const keep = this.m.clone();
    this.m.multiply(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
      new THREE.Vector3(scale, scale, scale),
    ));
    fn();
    this.m.copy(keep);
  }

  put(geo: THREE.BufferGeometry, color: Color | null, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx, glow = false) {
    this.pour(geo.attributes.position.array, geo.index?.array ?? null, color === null ? geo.attributes.color.array : color, x, y, z, rx, ry, rz, sx, sy, sz, glow);
  }
  /** Đổ các đỉnh đã đặt đúng chỗ thẳng vào mảng chung. Pháp tuyến tính lại theo từng mặt lúc `finish`. */
  private pour(P: ArrayLike<number>, index: ArrayLike<number> | null, color: Color | ArrayLike<number>, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number, glow = false) {
    const e = local.compose(spotAt.set(x, y, z), turned.setFromEuler(angles.set(rx, ry, rz)), sized.set(sx, sy, sz)).premultiply(this.m).elements, own = typeof color === 'object' && !(color instanceof THREE.Color) ? color as ArrayLike<number> : null;
    const n = index ? index.length : P.length / 3, S = glow ? this.glow : this.solid, D = S.room(n), K = S.col, c = own ? null : tone.set(color as Color); let o = S.n * 3;
    for (let i = 0; i < n; i++, o += 3) {
      const v = (index ? index[i] : i) * 3, a = P[v], b = P[v + 1], d = P[v + 2];
      D[o] = e[0] * a + e[4] * b + e[8] * d + e[12]; D[o + 1] = e[1] * a + e[5] * b + e[9] * d + e[13]; D[o + 2] = e[2] * a + e[6] * b + e[10] * d + e[14];
      if (c) { K[o] = c.r; K[o + 1] = c.g; K[o + 2] = c.b; } else { K[o] = own![v]; K[o + 1] = own![v + 1]; K[o + 2] = own![v + 2]; }
    }
    S.n += n;
  }
  private brick(c: Color, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, glow = false) {
    const a = Math.fround(w / 2), b = Math.fround(h / 2), t = Math.fround(d / 2);
    for (let i = 0; i < 108; i += 3) { cube[i] = CUBE[i] * a; cube[i + 1] = CUBE[i + 1] * b; cube[i + 2] = CUBE[i + 2] * t; }
    this.pour(cube, null, c, x, y, z, rx, ry, rz, 1, 1, 1, glow);
  }

  /** Hộp đặt trên mặt y. */
  box(c: Color, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0) {
    this.brick(c, w, h, d, x, y + h / 2, z, 0, ry);
  }
  /** Hộp xoay tự do quanh tâm. */
  boxr(c: Color, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    this.brick(c, w, h, d, x, y, z, rx, ry, rz);
  }
  lit(c: Color, w: number, h: number, d: number, x = 0, y = 0, z = 0) {
    this.brick(c, w, h, d, x, y + h / 2, z, 0, 0, 0, true);
  }
  /** Trụ đặt trên mặt y. */
  cyl(c: Color, rTop: number, rBottom: number, h: number, x = 0, y = 0, z = 0, seg = 10) {
    this.put(drum(rTop, rBottom, h, seg), c, x, y + h / 2, z);
  }
  ball(c: Color, r: number, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, detail = 1) {
    this.put(kept(`${r},${detail}`, () => new THREE.IcosahedronGeometry(r, detail)), c, x, y, z, 0, 0, 0, sx, sy, sz);
  }
  /** Ống nối hai điểm. */
  rod(c: Color, r: number, a: [number, number, number], b: [number, number, number], seg = 6, r2 = r) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const len = A.distanceTo(B);
    const e = new THREE.Euler().setFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()),
    );
    const mid = A.add(B).multiplyScalar(0.5);
    this.put(drum(r2, r, len, seg), c, mid.x, mid.y, mid.z, e.x, e.y, e.z);
  }

  /** Đèn lồng giấy: thân sáng, hai nắp đen. */
  lantern(c: Color, r: number, h: number, x: number, y: number, z: number) {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      pts.push(new THREE.Vector2(r * (0.62 + 0.38 * Math.sin(t * Math.PI)) * (i % 2 ? 0.965 : 1), (t - 0.5) * h));
    }
    this.put(new THREE.LatheGeometry(pts, 12), c, x, y, z, 0, 0, 0, 1, 1, 1, true);
    this.cyl('#23201f', r * 0.62, r * 0.62, h * 0.08, x, y + h / 2 - 0.01, z, 12);
    this.cyl('#23201f', r * 0.62, r * 0.62, h * 0.08, x, y - h / 2 - h * 0.07, z, 12);
    this.lamp(x, y, z, r * 5);
  }

  lamp(x: number, y: number, z: number, r: number) {
    this.lamps.push({ p: new THREE.Vector3(x, y, z).applyMatrix4(this.m), r });
  }

  /** Mái cong kiểu Nhật; sống mái chạy dọc trục x. */
  roof(w: number, d: number, h: number, y: number, o: { lift?: number; sag?: number; a?: Color; b?: Color; under?: Color; z?: number; gable?: Color | null } = {}) {
    const { lift = 0.35, sag = 0.35, a = '#46536a', b = '#3a4559', under = '#4a2f24', z = 0, gable = '#efe8da' } = o;
    const nx = Math.max(8, Math.round(w * 1.6)), nv = 6, th = 0.2;
    const P = (i: number, v: number, s: number, low: number) => {
      const u = (i / nx) * 2 - 1;
      const y0 = h * (1 - v) - sag * Math.sin(v * Math.PI) + lift * Math.pow(Math.abs(u), 3) * (0.35 + 0.65 * v);
      return new THREE.Vector3((u * w) / 2, y0 - low, (s * v * d) / 2);
    };
    const pos: number[] = [], col: number[] = [];
    const ca = new THREE.Color(a), cb = new THREE.Color(b), cu = new THREE.Color(under);
    const quad = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, t: THREE.Vector3, c: THREE.Color) => {
      for (const v of [p, q, r, p, r, t]) { pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
    };
    for (const s of [1, -1]) {
      for (let i = 0; i < nx; i++) {
        for (let j = 0; j < nv; j++) {
          const v0 = j / nv, v1 = (j + 1) / nv;
          const A = P(i, v0, s, 0), B = P(i, v1, s, 0), C = P(i + 1, v1, s, 0), D = P(i + 1, v0, s, 0);
          const a2 = P(i, v0, s, th), b2 = P(i, v1, s, th), c2 = P(i + 1, v1, s, th), d2 = P(i + 1, v0, s, th);
          const tint = i % 2 ? ca : cb;
          if (s > 0) { quad(A, B, C, D, tint); quad(a2, d2, c2, b2, cu); } else { quad(A, D, C, B, tint); quad(a2, b2, c2, d2, cu); }
          if (j === nv - 1) s > 0 ? quad(B, b2, c2, C, cu) : quad(B, C, c2, b2, cu);
          if (i === 0) s > 0 ? quad(A, a2, b2, B, cu) : quad(A, B, b2, a2, cu);
          if (i === nx - 1) s > 0 ? quad(D, C, c2, d2, cu) : quad(D, d2, c2, C, cu);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    this.put(g, null, 0, y, z);
    // Sống mái, hơi vểnh ở hai đầu
    for (let i = 0; i < nx; i++) {
      const p = P(i, 0, 1, 0), q = P(i + 1, 0, 1, 0);
      this.rod(b, 0.16, [p.x, y + p.y + 0.06, z], [q.x, y + q.y + 0.06, z], 6);
    }
    for (const s of [-1, 1]) this.ball(b, 0.24, (s * w) / 2, y + h + lift * 0.35 + 0.1, z, 0.7, 1.2, 1);
    if (gable !== null) {
      for (const s of [-1, 1]) {
        const x = s * (w / 2 - 0.7), k = d / 2 - 0.75;
        const tri = new THREE.BufferGeometry();
        const v = [x, h - 0.25, 0, x, 0, k, x, 0, -k];
        tri.setAttribute('position', new THREE.Float32BufferAttribute(s > 0 ? v : [v[0], v[1], v[2], v[6], v[7], v[8], v[3], v[4], v[5]], 3));
        tri.computeVertexNormals();
        this.put(tri, gable, 0, y - 0.12, z);
      }
    }
  }

  /** Bảng hiệu / rèm vải vẽ bằng canvas. */
  sign(tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number, ry = 0, rx = 0) {
    const mat = signMaterial(tex);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)),
      new THREE.Vector3(1, 1, 1),
    ).premultiply(this.m));
    this.group.add(mesh);
  }

  /** Khối chặn hình chữ nhật. Góc xoay lẻ (không phải bội số 90°) cần bật `oriented`. */
  block(w: number, d: number, x = 0, z = 0, h = 4) {
    const e = this.m.elements, a0 = Math.atan2(e[8], e[0]), odd = a0 - Math.round(a0 / (Math.PI / 2)) * (Math.PI / 2);
    if (this.oriented && Math.abs(odd) > 1e-3) {
      const c = new THREE.Vector3(x, 0, z).applyMatrix4(this.m), s = Math.hypot(e[0], e[2]), turned = Math.abs(Math.sin(a0 - odd)) > 0.5, hx = ((turned ? d : w) * s) / 2, hz = ((turned ? w : d) * s) / 2;
      this.colliders.push({ x0: c.x - hx, x1: c.x + hx, z0: c.z - hz, z1: c.z + hz, h: c.y + h, a: odd });
      return;
    }
    const a = new THREE.Vector3(x - w / 2, 0, z - d / 2).applyMatrix4(this.m);
    const b = new THREE.Vector3(x + w / 2, 0, z + d / 2).applyMatrix4(this.m);
    this.colliders.push({ x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z), h: a.y + h });
  }

  finish(): THREE.Group {
    for (const [list, mat] of [[this.solid, solidMaterial], [this.glow, glowMaterial]] as const) {
      if (!list.n) continue;
      const mesh = new THREE.Mesh(list.geometry(), mat);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    return this.group;
  }
}

export interface SignSpec {
  text: string; bg?: string | null; fg?: string; vertical?: boolean; w?: number; h?: number;
  font?: 'display' | 'body'; border?: string; split?: number; size?: number;
}
export const FONT = {
  display: '"Dela Gothic One", "M PLUS Rounded 1c", "Hiragino Sans", "Yu Gothic", "Noto Sans CJK JP", sans-serif',
  body: '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Yu Gothic", "Noto Sans CJK JP", sans-serif',
};

/**
 * Viết chữ cao `size` điểm tại (x, y). Trình duyệt phải dựng lại phông cho mỗi cỡ chữ mới (chừng 1 ms một lần),
 * nên mọi biển hiệu dùng chung cỡ 100 rồi co giãn khung vẽ. `max`: chữ dài hơn bề ngang này thì thu nhỏ lại cho vừa.
 * `wide`: kéo dãn riêng bề ngang. `line`: viền ngoài dày bấy nhiêu điểm, dùng `strokeStyle` hiện tại.
 */
export function write(c: CanvasRenderingContext2D, face: string, size: number, text: string, x: number, y: number, o: { max?: number; wide?: number; line?: number; turn?: boolean } = {}) {
  c.font = face; let k = size / 100; const { max, wide = 1, line } = o;
  if (max) k *= Math.min(1, max / (c.measureText(text).width * k * wide || 1));
  c.save(); c.translate(x, y); c.scale(k * wide, k); if (o.turn) { c.rotate(Math.PI / 2); c.scale(1, -1); }
  if (line) { c.lineWidth = line / k; c.strokeText(text, 0, 0); }
  c.fillText(text, 0, 0); c.restore();
}
/** Phông cỡ 100 cho `write`. */
export const face = (font: 'display' | 'body', weight = '') => `${weight ? weight + ' ' : ''}100px ${FONT[font]}`;

/** `text`: các chữ sẽ vẽ. Nếu phông chưa kịp tải bộ chữ đó, bảng được vẽ lại ngay khi tải xong. `soft`: vẽ bằng CPU, cho ảnh còn được chép sang ảnh khác rồi đọc điểm ảnh; đọc từ ảnh nằm trên GPU phải chờ GPU làm xong mọi việc đang xếp hàng. */
export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, text = '', soft = false) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d', { willReadFrequently: soft })!;
  draw(c, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const fonts = text ? [`32px ${FONT.display}`, `700 32px ${FONT.body}`].filter((f) => !document.fonts.check(f, text)) : [];
  if (fonts.length) void Promise.allSettled(fonts.map((f) => document.fonts.load(f, text))).then(() => { c.clearRect(0, 0, w, h); draw(c, w, h); t.needsUpdate = true; });
  return t;
}

/** Bảng chữ Nhật. `split` cắt vải thành các mảnh như rèm noren. */
export function textSign(o: SignSpec): THREE.Texture {
  const { text, bg = '#f7f3ea', fg = '#1c2233', vertical = false, w = 512, h = 128, font = 'display', border, split = 0, size = 0.72 } = o;
  return canvasTexture(w, h, (c) => {
    if (bg) { c.fillStyle = bg; c.fillRect(0, 0, w, h); }
    if (border) { c.strokeStyle = border; c.lineWidth = Math.min(w, h) * 0.07; c.strokeRect(0, 0, w, h); }
    c.fillStyle = fg;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const chars = [...text];
    if (vertical) {
      const step = (h * 0.9) / chars.length;
      const fs = Math.min(w * size, step * 0.95);
      chars.forEach((ch, i) => write(c, face(font), fs, ch, w / 2, h * 0.05 + step * (i + 0.5), { turn: ch === 'ー' }));
    } else write(c, face(font), h * size, text, w / 2, h * 0.53, { max: w * 0.9 });
    for (let i = 1; i < split; i++) c.clearRect((w / split) * i - 3, h * 0.16, 6, h);
  }, text);
}
