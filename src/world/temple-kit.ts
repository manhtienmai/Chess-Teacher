import * as THREE from 'three';
import { clamp, lerp, noise2, rng } from '../core/math';
import { DETAIL_LAYER } from '../render/quality';
import { FONT, Kit, face, shared, write, type Color } from './kit';

/**
 * Bộ kiến trúc chùa Nhật: cổng, chính điện, tháp chuông, quầy hàng, đèn đá, vườn khô…
 *
 * Cách dùng chung: mọi hàm vẽ vào một `Kit` tại gốc toạ độ hiện tại, mặt trước hướng +Z, đáy ở y = 0, kích thước thật (mét):
 *
 *   const k = new Kit(); let gate!: Gatehouse;
 *   k.at(0, 0, 20, 0, () => { gate = romon(k); });
 *   this.addKit(k);                                          // mesh, khối va chạm, quầng đèn
 *   const deck = placeFloor(gate.floor, 0, 0, 20);           // ground(x, z) = Math.max(height(x, z), deck(x, z))
 *
 * Mỗi Kit chỉ tốn thêm tối đa 3 lệnh vẽ: một mesh đặc, một mesh vải/giấy/chữ dùng chung atlas, và các vệt sáng trên đất;
 * nên gom những món đứng gần nhau vào một Kit, tách những cụm ở xa nhau để được loại khỏi khung hình.
 * Ánh đèn đêm hắt lên gỗ, tường, mái hiên được nướng sẵn vào đỉnh (theo `shared.glow`), không tốn đèn động.
 */

export type P3 = [number, number, number];
type Rgb = [number, number, number];
/** Cao độ mặt sàn đi được trong hệ toạ độ của vật; 0 khi ở ngoài. Dùng cho `Region.ground`. */
export type Floor = (x: number, z: number) => number;

/** Đưa `Floor` cục bộ của một công trình về toạ độ thế giới: `ground = Math.max(height, placed(x, z))`. */
export function placeFloor(floor: Floor, x: number, y: number, z: number, ry = 0): Floor {
  const c = Math.cos(ry), s = Math.sin(ry);
  return (wx, wz) => { const dx = wx - x, dz = wz - z, h = floor(dx * c - dz * s, dx * s + dz * c); return h > 0 ? y + h : -Infinity; };
}

// ——— Bảng màu ———
export const INK = {
  shu: '#c14a33', shuDeep: '#9c3828', shuOld: '#a9442f', wood: '#7a5a40', woodDark: '#54392b', woodPale: '#a98560',
  plaster: '#efe6d6', cap: '#f2e3b8', gold: '#c9a24a', tile: '#59616a', tileDark: '#3c4249', mortar: '#a9aaa4',
  green: '#3f7a5c', black: '#211d1d', stone: '#aca799', stoneDark: '#8b867a', moss: '#6f7f45', bronze: '#4e5a4b',
};
const WARM: Rgb = [1, 0.66, 0.34];

const inks = new Map<string, THREE.Color>();
/** Màu tuyến tính, có bộ nhớ đệm. Không sửa trực tiếp kết quả. */
const C = (c: Color): THREE.Color => {
  if (c instanceof THREE.Color) return c;
  const key = String(c);
  let v = inks.get(key);
  if (!v) inks.set(key, v = new THREE.Color(c));
  return v;
};
const dim = (c: Color, f: number) => C(c).clone().multiplyScalar(f);
const blend = (a: Color, b: Color, t: number) => C(a).clone().lerp(C(b), t);

// ——— Vật liệu ———
type Program = Parameters<THREE.Material['onBeforeCompile']>[0];
function nightBake(s: Program, cloth: boolean) {
  s.uniforms.uGlow = shared.glow;
  s.uniforms.uTime = shared.time;
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\nattribute vec3 aNight; varying vec3 vNight; ${cloth ? 'attribute vec2 aSway; uniform float uTime;' : ''}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\nvNight = aNight;${cloth ? `
      float ph = dot(position, vec3(.9, 1.1, .7)) + aSway.y;
      transformed += normal * aSway.x * (sin(uTime * 1.9 + ph) * .65 + sin(uTime * 3.7 + ph * 2.3) * .3 + .25 * sin(uTime * .6 + ph * .2));` : ''}`);
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vNight; uniform float uGlow;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nvec3 lamp = diffuseColor.rgb * vNight * max(uGlow, .07);\ntotalEmissiveRadiance += lamp / (1. + .85 * max(dot(lamp, vec3(.3, .55, .15)) - .35, 0.));');
}
/** Gỗ, đá, ngói: màu đỉnh + ánh đèn đêm nướng sẵn trong `aNight`. */
export const templeMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
templeMaterial.onBeforeCompile = (s) => nightBake(s, false);
templeMaterial.userData.shared = true;

function clothMaterial(map: THREE.Texture) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.45 });
  m.onBeforeCompile = (s) => nightBake(s, true);
  return m;
}

/** Vệt sáng ấm trên mặt đất dưới đèn, chỉ hiện về đêm. */
const poolMaterial = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uGlow: shared.glow, uTime: shared.time },
  vertexShader: 'attribute vec3 color; varying vec2 vQ; varying vec3 vC; varying float vD; void main(){ vQ=uv*2.-1.; vC=color; vec4 v=modelViewMatrix*vec4(position,1.); vD=-v.z; gl_Position=projectionMatrix*v; }',
  fragmentShader: 'uniform float uGlow; varying vec2 vQ; varying vec3 vC; varying float vD; void main(){ float d=dot(vQ,vQ), a=max(0.,1.-d); a=a*a/(1.+d*3.5); gl_FragColor=vec4(vC*a*uGlow*exp(-vD*.006),1.);\n#include <colorspace_fragment>\n}',
});
poolMaterial.userData.shared = true;

// ——— Atlas chữ và hoa văn ———
interface Cell { x: number; y: number; w: number; h: number; draw: Paint | null }
type Paint = (c: CanvasRenderingContext2D, w: number, h: number) => void;
const ATLAS_W = 2048, PAD = 4;

/** Gom mọi chữ, hoa văn, tranh vẽ của một Kit vào một tấm canvas. */
class Atlas {
  private cells = new Map<string, Cell>();
  private x = 0; private y = 0; private row = 0;
  private texts = new Set<string>();
  readonly white = this.cell('white', 16, 16, null);

  cell(key: string, w: number, h: number, draw: Paint | null, text = ''): Cell {
    const old = this.cells.get(key);
    if (old) return old;
    if (this.x + w + PAD * 2 > ATLAS_W) { this.x = 0; this.y += this.row; this.row = 0; }
    const c: Cell = { x: this.x + PAD, y: this.y + PAD, w, h, draw };
    this.x += w + PAD * 2;
    this.row = Math.max(this.row, h + PAD * 2);
    this.cells.set(key, c);
    if (text) this.texts.add(text);
    return c;
  }
  get height() { return this.y + this.row; }

  texture(): THREE.CanvasTexture {
    const cv = document.createElement('canvas');
    cv.width = ATLAS_W; cv.height = this.height;
    const c = cv.getContext('2d')!;
    const paint = () => {
      c.clearRect(0, 0, cv.width, cv.height);
      for (const q of this.cells.values()) {
        c.save();
        c.beginPath(); c.rect(q.x - PAD, q.y - PAD, q.w + PAD * 2, q.h + PAD * 2); c.clip();
        c.translate(q.x, q.y);
        if (q.draw) q.draw(c, q.w, q.h); else { c.fillStyle = '#fff'; c.fillRect(-PAD, -PAD, q.w + PAD * 2, q.h + PAD * 2); }
        c.restore();
      }
    };
    paint();
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    // Phông web tải theo từng nhóm chữ: khi chữ hiếm về tới nơi thì vẽ lại một lần.
    const all = [...this.texts].join('');
    const wait = [`48px ${FONT.display}`, `700 32px ${FONT.body}`].filter((f) => all && !document.fonts.check(f, all));
    if (wait.length) void Promise.allSettled(wait.map((f) => document.fonts.load(f, all))).then(() => { paint(); t.needsUpdate = true; });
    return t;
  }
}

/** Viết chữ vào khung `box` (px); `squash` bù méo khi ô atlas không cùng tỉ lệ với vật thật. */
function glyphs(c: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, o: { vertical?: boolean; fg?: string; outline?: string; line?: number; font?: 'display' | 'body'; squash?: number } = {}) {
  const { vertical = false, fg = '#1a1614', outline, line = 0.08, font = 'display', squash = 1 } = o;
  const chars = vertical ? [...text] : [text];
  const step = h / chars.length;
  const F = face(font, font === 'body' ? '800' : ''), most = vertical ? Math.min(w / squash, step * 0.98) : h * 0.86;
  c.save();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.fillStyle = fg; if (outline) c.strokeStyle = outline; c.font = F;
  const fs = vertical ? most : most * Math.min(1, w / ((c.measureText(text).width * squash * most) / 100 || 1)); // viền dày theo cỡ chữ thật
  chars.forEach((ch, i) => write(c, F, fs, ch, x + w / 2, y + step * (i + 0.53), { wide: squash, line: outline ? fs * line : 0, turn: vertical && 'ー〜'.includes(ch) }));
  c.restore();
}

// ——— Mẻ hình học của một Kit ———
interface Light { x: number; y: number; z: number; r: number; c: Rgb }
class Geo {
  pos: number[] = []; nor: number[] = []; col: number[] = []; night: number[] = []; uv: number[] = []; sway: number[] = [];
  build(cloth: boolean, lights: Light[]): THREE.BufferGeometry {
    const { pos, nor, night } = this, n = pos.length;
    for (const l of lights) {
      const R2 = l.r * l.r, k = 9 / R2;
      for (let i = 0; i < n; i += 3) {
        const dx = l.x - pos[i], dy = l.y - pos[i + 1], dz = l.z - pos[i + 2], d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > R2) continue;
        let f = (dx * nor[i] + dy * nor[i + 1] + dz * nor[i + 2]) / Math.sqrt(d2 + 1e-4);
        if (cloth) f = Math.abs(f) * 0.7 + 0.3; else if (f < -0.12) continue; else f = (f + 0.12) / 1.12;
        const e = 1 - d2 / R2, a = (f * e * e) / (1 + d2 * k);
        night[i] += l.c[0] * a; night[i + 1] += l.c[1] * a; night[i + 2] += l.c[2] * a;
      }
    }
    const g = new THREE.BufferGeometry(), F = (a: number[], s: number) => new THREE.Float32BufferAttribute(a, s);
    g.setAttribute('position', F(pos, 3)); g.setAttribute('normal', F(nor, 3)); g.setAttribute('color', F(this.col, 3)); g.setAttribute('aNight', F(night, 3));
    if (cloth) { g.setAttribute('uv', F(this.uv, 2)); g.setAttribute('aSway', F(this.sway, 2)); }
    return g;
  }
}
class Batch {
  solid = new Geo(); cloth = new Geo(); lights: Light[] = []; atlas = new Atlas();
  /** Vệt sáng trên đất: vị trí, uv, màu. */
  pools = { pos: [] as number[], uv: [] as number[], col: [] as number[] };
  flush(group: THREE.Group) {
    for (const cloth of [false, true]) {
      const src = cloth ? this.cloth : this.solid;
      if (!src.pos.length) continue;
      if (cloth) { const H = this.atlas.height; for (let i = 0; i < src.uv.length; i += 2) { src.uv[i] /= ATLAS_W; src.uv[i + 1] = 1 - src.uv[i + 1] / H; } }
      const mesh = new THREE.Mesh(src.build(cloth, this.lights), cloth ? clothMaterial(this.atlas.texture()) : templeMaterial);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = cloth ? 'temple-cloth' : 'temple';
      group.add(mesh);
    }
    if (this.pools.pos.length) {
      const g = new THREE.BufferGeometry(), mesh = new THREE.Mesh(g, poolMaterial);
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.pools.pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(this.pools.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.pools.col, 3));
      mesh.renderOrder = 1; mesh.layers.set(DETAIL_LAYER); mesh.name = 'temple-pools';
      group.add(mesh);
      this.pools = { pos: [], uv: [], col: [] };
    }
    this.solid = new Geo(); this.cloth = new Geo(); this.lights = []; this.atlas = new Atlas();
  }
}
const batches = new WeakMap<Kit, Batch>();
/** Gắn mẻ hình vào Kit; mẻ được đổ ra mesh ngay trước khi Kit hoàn tất. */
function batchOf(k: Kit): Batch {
  let b = batches.get(k);
  if (!b) {
    const made = (b = new Batch()), finish = k.finish.bind(k);
    batches.set(k, made);
    k.finish = () => { made.flush(k.group); return finish(); };
  }
  return b;
}
/** Hệ toạ độ hiện tại của Kit (đọc qua hàm `lamp` vì ma trận của Kit là riêng tư). */
function frameOf(k: Kit): THREE.Matrix4 {
  const n = k.lamps.length;
  k.lamp(0, 0, 0, 0); k.lamp(1, 0, 0, 0); k.lamp(0, 1, 0, 0); k.lamp(0, 0, 1, 0);
  const [o, x, y, z] = k.lamps.splice(n).map((l) => l.p);
  return new THREE.Matrix4().makeBasis(x.sub(o), y.sub(o), z.sub(o)).setPosition(o);
}

/** Khối cầu 20 mặt chia nhỏ, dùng lại cho mọi hình tròn. */
const spheres = [0, 1, 2].map((d) => new THREE.IcosahedronGeometry(1, d).attributes.position.array as Float32Array);

interface HexaOpts { /** Bỏ mặt: f trước, b sau, r phải, l trái, t trên, d dưới. */ skip?: string; /** Màu mặt trước, mặt trên. */ front?: Color; top?: Color; /** Màu ở vành trên (đổ chuyển sắc). */ to?: Color }
const HEXA: [string, number, number, number, number][] = [['f', 3, 2, 6, 7], ['b', 1, 0, 4, 5], ['r', 2, 1, 5, 6], ['l', 0, 3, 7, 4], ['t', 7, 6, 5, 4], ['d', 0, 1, 2, 3]];
type Tint = THREE.Color | [THREE.Color, THREE.Color, THREE.Color, THREE.Color];
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mixP = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Cây bút dựng hình trong một Kit: hộp, thanh, ống, tiện tròn, tấm vải… đều ghi thẳng vào mảng đỉnh. */
class Pen {
  readonly b: Batch;
  /** Tự phát sáng về đêm, nhân với màu. */
  emit: Rgb = [0, 0, 0];
  readonly r = rng(12);
  private m: THREE.Matrix4;
  private e: number[] = [];
  private flip = false;
  constructor(readonly k: Kit) { this.b = batchOf(k); this.m = frameOf(k); this.sync(); }

  private sync() { this.e = this.m.elements as unknown as number[]; this.flip = this.m.determinant() < 0; }
  /** Vẽ trong hệ con; cho phép nghiêng và lật gương (tỉ lệ âm). */
  turn(p: P3, rot: P3, fn: () => void, s: number | P3 = 1) {
    const keep = this.m, v = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
    this.m = keep.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), v));
    this.sync(); fn(); this.m = keep; this.sync();
  }
  at(x: number, y: number, z: number, ry: number, fn: () => void, s: number | P3 = 1) { this.turn([x, y, z], [0, ry, 0], fn, s); }
  glowing(e: Rgb, fn: () => void) { const keep = this.emit; this.emit = e; fn(); this.emit = keep; }
  /** Rêu bám lên những mặt ngửa trong phần hình vẽ bởi `fn`. */
  mossy(amount: number, fn: () => void) {
    const g = this.b.solid, from = g.pos.length, m = C(INK.moss); fn();
    if (amount > 0) for (let i = from; i < g.pos.length; i += 3) {
      const n = noise2(g.pos[i] * 5 + g.pos[i + 1] * 3, g.pos[i + 2] * 5 + 9), a = clamp((g.nor[i + 1] - 0.1) * 1.1 + n - 0.62, 0, 1) * amount * (0.75 + 0.4 * n);
      g.col[i] = lerp(g.col[i], m.r, a); g.col[i + 1] = lerp(g.col[i + 1], m.g, a); g.col[i + 2] = lerp(g.col[i + 2], m.b, a);
    }
  }
  /** Màu lệch nhẹ ngẫu nhiên, cho cảm giác thủ công. */
  v(c: Color, amt = 0.06) { return dim(c, 1 + (this.r() - 0.5) * 2 * amt); }

  world(p: P3): P3 {
    const e = this.e, [x, y, z] = p;
    return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
  }
  /** Đèn đêm (không hiện hình): hắt sáng lên các mặt gần đó trong cùng Kit. */
  light(x: number, y: number, z: number, r: number, power = 1.6, c: Rgb = WARM) {
    const p = this.world([x, y, z]), s = Math.cbrt(Math.abs(this.m.determinant()));
    this.b.lights.push({ x: p[0], y: p[1], z: p[2], r: r * s, c: [c[0] * power, c[1] * power, c[2] * power] });
  }

  /** Vệt sáng tròn trên mặt đất phẳng quanh (x, z). */
  pool(x: number, z: number, r: number, power = 0.55, y = 0.055) {
    for (const [u, v] of [[-1, 1], [1, 1], [1, -1], [-1, 1], [1, -1], [-1, -1]]) {
      this.b.pools.pos.push(...this.world([x + u * r, y, z + v * r]));
      this.b.pools.uv.push(u / 2 + 0.5, v / 2 + 0.5);
      this.b.pools.col.push(power * 1.1, power * 0.5, power * 0.13);
    }
  }
  /** Quầng sáng đêm quanh một ngọn đèn. */
  halo(x: number, y: number, z: number, r: number) { this.k.lamps.push({ p: new THREE.Vector3(...this.world([x, y, z])), r: r * Math.cbrt(Math.abs(this.m.determinant())) }); }

  tri(a: P3, b: P3, c: P3, ca: THREE.Color, cb = ca, cc = ca) {
    if (this.flip) { let t: P3 | THREE.Color = b; b = c; c = t; t = cb; cb = cc; cc = t; }
    const e = this.e, e0 = e[0], e1 = e[1], e2 = e[2], e4 = e[4], e5 = e[5], e6 = e[6], e8 = e[8], e9 = e[9], ea = e[10], ec = e[12], ed = e[13], ee = e[14];
    const ax = e0 * a[0] + e4 * a[1] + e8 * a[2] + ec, ay = e1 * a[0] + e5 * a[1] + e9 * a[2] + ed, az = e2 * a[0] + e6 * a[1] + ea * a[2] + ee;
    const bx = e0 * b[0] + e4 * b[1] + e8 * b[2] + ec, by = e1 * b[0] + e5 * b[1] + e9 * b[2] + ed, bz = e2 * b[0] + e6 * b[1] + ea * b[2] + ee;
    const cx = e0 * c[0] + e4 * c[1] + e8 * c[2] + ec, cy = e1 * c[0] + e5 * c[1] + e9 * c[2] + ed, cz = e2 * c[0] + e6 * c[1] + ea * c[2] + ee;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l < 1e-9) return;
    const g = this.b.solid, x = nx / l, y = ny / l, z = nz / l, r = this.emit[0], s = this.emit[1], t = this.emit[2];
    g.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    g.nor.push(x, y, z, x, y, z, x, y, z);
    g.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
    g.night.push(r, s, t, r, s, t, r, s, t);
  }
  /** Bốn đỉnh ngược chiều kim đồng hồ khi nhìn từ phía ngoài. */
  quad(a: P3, b: P3, c: P3, d: P3, t: Tint) {
    const [w, x, y, z] = Array.isArray(t) ? t : [t, t, t, t];
    this.tri(a, b, c, w, x, y); this.tri(a, c, d, w, y, z);
  }
  /** Khối 8 đỉnh: vành dưới (-x-z, +x-z, +x+z, -x+z) rồi vành trên. */
  hexa(c: Color, q: P3[], o: HexaOpts = {}) {
    const lo = C(c), hi = o.to ? C(o.to) : lo;
    for (const [n, i, j, l, m] of HEXA) {
      if (o.skip?.includes(n)) continue;
      const one = n === 'f' && o.front ? C(o.front) : n === 't' ? (o.top ? C(o.top) : hi) : null;
      this.quad(q[i], q[j], q[l], q[m], one ?? [i, j, l, m].map((v) => (v < 4 ? lo : hi)) as Tint);
    }
  }
  /** Hộp đặt trên mặt y. */
  box(c: Color, w: number, h: number, d: number, x = 0, y = 0, z = 0, o: HexaOpts & { ry?: number; /** Thu nhỏ mặt trên. */ taper?: number; taperZ?: number } = {}) {
    const a = w / 2, b = d / 2, t = o.taper ?? 1, tz = o.taperZ ?? t;
    const go = (X: number, Y: number, Z: number) => this.hexa(c, [[X - a, Y, Z - b], [X + a, Y, Z - b], [X + a, Y, Z + b], [X - a, Y, Z + b], [X - a * t, Y + h, Z - b * tz], [X + a * t, Y + h, Z - b * tz], [X + a * t, Y + h, Z + b * tz], [X - a * t, Y + h, Z + b * tz]], o);
    if (o.ry) this.at(x, y, z, o.ry, () => go(0, 0, 0)); else go(x, y, z);
  }
  /** Thanh gỗ chữ nhật nối tâm hai đầu: `w` bề ngang, `h` bề đứng. Mặt trước 'f' là đầu `b`. */
  bar(c: Color, a: P3, b: P3, w: number, h: number, o: HexaOpts = {}) {
    const D = unit(sub(b, a)), X0 = cross(Math.abs(D[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0], D), X = unit(X0), Y = cross(D, X);
    const q = (p: P3, i: number, j: number): P3 => [p[0] + X[0] * i * w / 2 + Y[0] * j * h / 2, p[1] + X[1] * i * w / 2 + Y[1] * j * h / 2, p[2] + X[2] * i * w / 2 + Y[2] * j * h / 2];
    this.hexa(c, [q(a, -1, -1), q(a, 1, -1), q(b, 1, -1), q(b, -1, -1), q(a, -1, 1), q(a, 1, 1), q(b, 1, 1), q(b, -1, 1)], o);
  }
  /** Ống/nón nối hai điểm. `caps`: 'a', 'b' hoặc cả hai. */
  tube(c: Color, a: P3, b: P3, r0: number, r1 = r0, seg = 8, caps = 'ab', to: Color = c) {
    const D = unit(sub(b, a)), X = unit(cross(Math.abs(D[1]) > 0.98 ? [0, 0, 1] : [0, 1, 0], D)), Y = cross(D, X), lo = C(c), hi = C(to);
    const P = (p: P3, r: number, i: number): P3 => {
      const t = (i / seg) * Math.PI * 2, u = Math.cos(t) * r, w = Math.sin(t) * r;
      return [p[0] + X[0] * u + Y[0] * w, p[1] + X[1] * u + Y[1] * w, p[2] + X[2] * u + Y[2] * w];
    };
    for (let i = 0; i < seg; i++) {
      this.quad(P(a, r0, i), P(a, r0, i + 1), P(b, r1, i + 1), P(b, r1, i), [lo, lo, hi, hi]);
      if (caps.includes('b')) this.tri(b, P(b, r1, i), P(b, r1, i + 1), hi);
      if (caps.includes('a')) this.tri(a, P(a, r0, i + 1), P(a, r0, i), lo);
    }
  }
  /** Tiện tròn quanh trục đứng; `prof` là [bán kính, cao độ] từ dưới lên, màu theo từng đốt. */
  lathe(c: Color | Color[], prof: [number, number][], seg = 12, x = 0, y = 0, z = 0, turn0 = 0) {
    for (let j = 0; j + 1 < prof.length; j++) {
      const col = C(Array.isArray(c) ? c[Math.min(j, c.length - 1)] : c), [r0, y0] = prof[j], [r1, y1] = prof[j + 1];
      for (let i = 0; i < seg; i++) {
        const t0 = (i / seg) * Math.PI * 2 + turn0, t1 = ((i + 1) / seg) * Math.PI * 2 + turn0;
        const P = (t: number, r: number, h: number): P3 => [x + Math.sin(t) * r, y + h, z + Math.cos(t) * r];
        this.quad(P(t0, r0, y0), P(t1, r0, y0), P(t1, r1, y1), P(t0, r1, y1), col);
      }
    }
  }
  ball(c: Color, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, detail = 1, to: Color = c) {
    const s = spheres[detail], lo = C(c), hi = C(to), same = c === to;
    const P = (i: number): P3 => [x + s[i] * rx, y + s[i + 1] * ry, z + s[i + 2] * rz];
    const K = (i: number) => (same ? lo : lo.clone().lerp(hi, s[i + 1] * 0.5 + 0.5));
    for (let i = 0; i < s.length; i += 9) this.tri(P(i), P(i + 3), P(i + 6), K(i), K(i + 3), K(i + 6));
  }
  /** Hòn đá xù xì, rêu bám ở mặt ngửa lên trời. */
  rock(c: Color, x: number, y: number, z: number, rx: number, ry: number, rz: number, seed: number, moss = 0, detail = 1) {
    const s = spheres[detail], base = C(c), green = C(INK.moss);
    const P = (i: number): P3 => {
      const u = s[i], v = s[i + 1], w = s[i + 2], k = 0.78 + 0.46 * noise2(u * 1.7 + seed * 7.3 + w, v * 1.7 + seed * 3.1 - w * 1.3);
      return [x + u * rx * k, y + (v > 0.55 ? 0.55 + (v - 0.55) * 0.35 : v) * ry * k * 1.25, z + w * rz * k];
    };
    for (let i = 0; i < s.length; i += 9) {
      const a = P(i), b = P(i + 3), d = P(i + 6), n = unit(cross(sub(b, a), sub(d, a)));
      const g = clamp((n[1] - 0.35) * 2 + noise2(a[0] * 3 + seed, a[2] * 3) - 0.6, 0, 1) * moss;
      this.tri(a, b, d, blend(dim(base, 0.84 + 0.3 * noise2(i * 0.7 + seed, seed)), green, g));
    }
  }
  /** Hình phẳng đùn dày `t`, nằm trong mặt XY, tâm z = 0. */
  slab(c: Color, pts: [number, number][], t: number, edge: Color = c) {
    const v = pts.map(([x, y]) => new THREE.Vector2(x, y));
    if (THREE.ShapeUtils.area(v) < 0) v.reverse();
    const col = C(c), side = C(edge), P = (i: number, z: number): P3 => [v[i % v.length].x, v[i % v.length].y, z];
    for (const [i, j, l] of THREE.ShapeUtils.triangulateShape(v, [])) { this.tri(P(i, t / 2), P(j, t / 2), P(l, t / 2), col); this.tri(P(i, -t / 2), P(l, -t / 2), P(j, -t / 2), col); }
    for (let i = 0; i < v.length; i++) this.quad(P(i, -t / 2), P(i + 1, -t / 2), P(i + 1, t / 2), P(i, t / 2), side);
  }

  /** Tấm vải/giấy: mặt tham số phủ một ô atlas. u trái→phải, v trên→dưới (0..1). */
  sheet(cell: Cell, P: (u: number, v: number) => P3, nu = 1, nv = 1, o: { sway?: (u: number, v: number) => number; jitter?: number; color?: Color; night?: (u: number, v: number) => Rgb; flip?: boolean } = {}) {
    const g = this.b.cloth, col = C(o.color ?? '#ffffff'), h = 1e-3, s = this.flip ? -1 : 1;
    const put = (u: number, v: number) => {
      const p = this.world(P(u, v)), du = sub(this.world(P(Math.min(1, u + h), v)), this.world(P(Math.max(0, u - h), v))), dv = sub(this.world(P(u, Math.min(1, v + h))), this.world(P(u, Math.max(0, v - h))));
      const n = unit(cross(dv, du)), e = o.night?.(u, v) ?? this.emit;
      g.pos.push(...p); g.nor.push(n[0] * s, n[1] * s, n[2] * s); g.col.push(col.r, col.g, col.b); g.night.push(...e);
      g.uv.push(cell.x + (o.flip ? 1 - u : u) * cell.w, cell.y + v * cell.h);
      g.sway.push(o.sway?.(u, v) ?? 0, o.jitter ?? 0);
    };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = i / nu, b = (i + 1) / nu, c = j / nv, d = (j + 1) / nv;
      const order: [number, number][] = [[a, d], [b, d], [b, c], [a, d], [b, c], [a, c]];
      if (s < 0) order.reverse();
      for (const [u, v] of order) put(u, v);
    }
  }
  /** Bảng phẳng w × h, tâm tại (x, y, z), nhìn về +Z. */
  board(cell: Cell, w: number, h: number, x: number, y: number, z: number, night?: Rgb) {
    this.sheet(cell, (u, v) => [x + (u - 0.5) * w, y + (0.5 - v) * h, z], 1, 1, night ? { night: () => night } : {});
  }
  cell(key: string, w: number, h: number, draw: Paint, text = '') { return this.b.atlas.cell(key, w, h, draw, text); }
  get white() { return this.b.atlas.white; }
}

// ——— Mái cong ———
export interface RoofSpec {
  /** Kích thước mép mái. */
  w: number; d: number;
  /** Cao độ mặt ngói ở giữa mép mái, và độ cao từ đó lên nóc. */
  y: number; h: number;
  /** irimoya 入母屋: hồi có đầu hồi tam giác. kirizuma 切妻: hai mái. skirt: mái hiên quanh thân (`run` là độ sâu; bằng d/2 thì thành mái chóp). */
  kind?: 'irimoya' | 'kirizuma' | 'skirt';
  run?: number;
  /** Chiều dài nóc (irimoya). */
  ridge?: number;
  /** Thân nhà dưới mái và độ vươn của đấu củng, để đặt rui và diềm. */
  body: { w: number; d: number }; reach: number;
  /** Góc mái vểnh lên bao nhiêu mét. */
  lift?: number;
  /** Độ võng 0 (phẳng) .. 1. */
  sag?: number;
  /** Bước sống ngói, số hàng ngói, bước rui, cỡ chi tiết (1 = chùa cao 12 m). */
  pitch?: number; rows?: number; rafter?: number; s?: number;
  tile?: Color; tileDark?: Color; trim?: Color; plaster?: Color; under?: Color;
}
interface Roof {
  /** Cao độ mặt dưới của đòn tay đỡ rui (gagyō) trên cạnh `side` tại `a`. */
  purlin(side: number, a: number): number;
  /** Mặt ngói tại (x, z). */
  top(x: number, z: number): number;
}
/** Bốn cạnh: 0 trước (+Z), 1 phải (+X), 2 sau, 3 trái. `a` chạy dọc cạnh, `out` hướng ra ngoài. */
const EDGE: ((a: number, out: number, y: number) => P3)[] = [(a, o, y) => [a, y, o], (a, o, y) => [o, y, -a], (a, o, y) => [-a, y, -o], (a, o, y) => [-o, y, a]];

/** Mái chùa hoàn chỉnh: sống ngói, viền ngói tròn, rui hai tầng đầu sơn trắng, sống nóc, đầu hồi, chuông gió. */
function roof(p: Pen, o: RoofSpec): Roof {
  const { w: W, d: D, kind = 'irimoya', lift: L = W * 0.045, sag = 0.5, s = 1, pitch = 0.36 * s, tile = INK.tile, tileDark = INK.tileDark, trim = INK.shu, plaster = INK.plaster, under = dim(trim, 0.62) } = o;
  const R = kind === 'skirt' ? o.run ?? D / 2 : D / 2, rows = o.rows ?? Math.max(4, Math.round(R / (0.62 * s)));
  const gable = kind === 'irimoya', full = kind === 'kirizuma';
  const nW = Math.round(W / pitch), pW = W / nW;
  const xoWant = full ? W / 2 : (o.ridge ?? W - D * 0.62) / 2;
  const xo = full ? W / 2 : W / 2 - Math.round((W / 2 - xoWant) / pW) * pW, xg = xo - (full ? 0 : 0.75 * s), hipRun = W / 2 - xo, endRun = gable ? W / 2 - xg : R;
  const f = (r: number) => { const t = clamp(r / R, 0, 1); return o.h * ((1 - sag * 0.92) * t + sag * 0.92 * Math.pow(t, 2.1)); };
  const len = (side: number) => (side % 2 ? D : W) / 2, off = (side: number) => (side % 2 ? W : D) / 2;
  const rise = (side: number, a: number, r: number) => {
    const A = len(side), u = Math.abs(a);
    if (full) return L * Math.pow(u / A, 3.2) * (1 - 0.35 * (r / R));
    const q = Math.max(0, A - u - r), k = clamp(1 - q / (0.62 * A), 0, 1);
    let y = L * Math.pow(k, 2.3) * Math.pow(1 - clamp(r / R, 0, 1), 1.5);
    if (gable && side % 2 === 0 && r > hipRun) y += L * 0.42 * Math.pow(Math.min(1, u / xo), 3) * Math.pow((r - hipRun) / (R - hipRun), 1.4);
    return y;
  };
  const top = (side: number, a: number, r: number) => o.y + f(r) + rise(side, a, r);
  const at = (side: number, a: number, r: number, up = 0) => EDGE[side](a, off(side) - r, top(side, a, r) + up);
  /** Độ sâu tối đa của mái tại `a`; `mid` là giữa ô ngói để chọn đúng phía của đường hồi. */
  const deep = (side: number, a: number, mid: number) => {
    const hip = Math.max(0, len(side) - Math.abs(a));
    if (full) return R;
    if (side % 2) return Math.min(hip, endRun);
    return gable && Math.abs(mid) < xo ? R : Math.min(hip, R);
  };
  const sides = full ? [0, 2] : [0, 1, 2, 3];

  // ——— Mặt ngói: máng phẳng xen sống nhô, mỗi hàng ngói đổ bóng nhẹ lên hàng dưới ———
  const rib = 0.2 * pitch, hi = 0.27 * pitch;
  for (const side of sides) {
    const A = len(side), n = Math.round((A * 2) / pitch), pt = (A * 2) / n;
    const line: { a: number; up: number }[] = [{ a: -A, up: 0 }];
    for (let i = 0; i < n; i++) {
      const c = -A + (i + 0.5) * pt;
      line.push({ a: c - rib, up: 0 }, { a: c, up: hi }, { a: c + rib, up: 0 });
      if (gable && side % 2 === 0 && [-xo, xo].some((x) => Math.abs(-A + (i + 1) * pt - x) < pt * 0.3)) line.push({ a: Math.sign(c) * xo, up: 0 });
      // Đầu ngói tròn ở mép mái
      const e = at(side, c, -0.03 * s, hi * 0.25), rr = rib * 1.12;
      const disc = (t: number): P3 => { const u = Math.cos(t) * rr, y = Math.sin(t) * rr; const q = EDGE[side](u, 0, 0); return [e[0] + q[0], e[1] + y, e[2] + q[2]]; };
      const col = p.v(blend(tile, '#c8ccc8', 0.22), 0.1);
      for (let j = 0; j < 4; j++) p.tri(disc(Math.PI / 6), disc(Math.PI / 6 + ((j + 1) * Math.PI) / 3), disc(Math.PI / 6 + ((j + 2) * Math.PI) / 3), col);
    }
    line.push({ a: A, up: 0 });
    for (let i = 0; i + 1 < line.length; i++) {
      const u = line[i], v = line[i + 1], mid = (u.a + v.a) / 2, ru = deep(side, u.a, mid), rv = deep(side, v.a, mid), pan = !u.up && !v.up;
      for (let j = 0; j < rows; j++) {
        const r0 = (j / rows) * R, r1 = ((j + 1) / rows) * R, a0 = Math.min(r0, ru), a1 = Math.min(r1, ru), b0 = Math.min(r0, rv), b1 = Math.min(r1, rv);
        if (a0 >= ru && b0 >= rv) break;
        const g = (0.9 + 0.22 * noise2(mid * 0.23 + side * 9, r0 * 0.4)) * (1 + (p.r() - 0.5) * 0.09) * (pan ? 0.8 : 1), lo = dim(tile, g * 1.08), up = dim(blend(tile, tileDark, 0.45), g * 0.92);
        p.quad(at(side, u.a, a0, u.up), at(side, v.a, b0, v.up), at(side, v.a, b1, v.up), at(side, u.a, a1, u.up), [lo, lo, up, up]);
      }
    }
  }

  // ——— Mép mái: diềm ngói, ván gỗ, trần rui hai tầng ———
  const Ov = (side: number) => off(side) - (side % 2 ? o.body.w : o.body.d) / 2, tier = 0.17 * s, lip = 0.15 * s, wood = 0.15 * s;
  const mid = (side: number) => Ov(side) * 0.46;
  const soffit = (side: number, a: number, r: number) => top(side, a, 0) - rise(side, a, 0) - lip - wood + r * 0.17 + rise(side, a, r);
  const pale = INK.cap;
  for (const side of sides) {
    const A = len(side), n = Math.max(8, Math.round((A * 2) / (1.1 * s))), E = off(side), m = mid(side), Z = Ov(side);
    const S = (a: number, r: number, dy = 0) => { const k = full ? a : clamp(a, -(A - r), A - r); return EDGE[side](k, E - r, soffit(side, k, r) + dy); };
    for (let i = 0; i < n; i++) {
      const a = -A + (i / n) * 2 * A, b = -A + ((i + 1) / n) * 2 * A, y0 = (v: number, dy: number, r = 0): P3 => {
        const q = at(side, full ? v : clamp(v, -(A - r), A - r), r, 0);
        return [q[0], top(side, v, 0) + dy, q[2]];
      };
      p.quad(y0(a, -lip), y0(b, -lip), y0(b, 0), y0(a, 0), C(tileDark));
      p.quad(y0(a, -lip, 0.09 * s), y0(b, -lip, 0.09 * s), y0(b, -lip), y0(a, -lip), dim(tileDark, 0.7));
      p.quad(S(a, 0.09 * s), S(b, 0.09 * s), y0(b, -lip, 0.09 * s), y0(a, -lip, 0.09 * s), C(trim));
      const deepc = C(under), ao = dim(under, 0.6);
      p.quad(S(b, 0.09 * s), S(a, 0.09 * s), S(a, m), S(b, m), [deepc, deepc, ao, ao]);
      p.quad(S(a, m, -tier), S(b, m, -tier), S(b, m), S(a, m), C(trim));
      p.quad(S(b, m, -tier), S(a, m, -tier), S(a, Z), S(b, Z), [deepc, deepc, ao, ao]);
    }
    // Rui: mỗi tầng một hàng thanh song song, đầu quét trắng
    const step = o.rafter ?? 0.3 * s, k = Math.floor((A * 2 - 0.3 * s) / step), rw = 0.1 * s, rh = 0.12 * s, reach = Z - o.reach;
    for (let i = 0; i <= k; i++) {
      const a = -((k * step) / 2) + i * step, lim = full ? 99 : A - Math.abs(a) - 0.06 * s;
      const go = (from: number, to: number, drop: number) => {
        const e = Math.min(to, lim);
        if (e - from < 0.12 * s) return;
        p.bar(p.v(trim, 0.05), S(a, e, drop - rh / 2), S(a, from, drop - rh / 2), rw, rh, { skip: 'tb', front: pale });
      };
      go(0.2 * s, m + 0.05, 0); go(m - 0.1 * s, reach + 0.12, -tier);
    }
    // Đòn tay gagyō chạy quanh, đỡ rui
    for (let i = 0; i < n; i++) {
      const lim = full ? A : A - reach + 0.25 * s, a = -lim + (i / n) * 2 * lim, b = -lim + ((i + 1) / n) * 2 * lim, y = (v: number) => soffit(side, v, reach) - tier - rh - 0.09 * s;
      p.bar(trim, EDGE[side](a, E - reach, y(a)), EDGE[side](b, E - reach, y(b)), 0.17 * s, 0.18 * s, { skip: 'fbt' });
    }
    // Đòn góc và chuông gió
    if (!full) {
      const c = S(A, 0.16 * s), q = S(A, Z);
      const c0: P3 = [c[0], c[1] - 0.16 * s, c[2]], q0: P3 = [q[0], q[1] - tier - 0.12 * s, q[2]];
      p.bar(trim, q0, c0, 0.2 * s, 0.28 * s, { front: INK.gold });
      p.tube(INK.gold, [c[0], c[1] - 0.3 * s, c[2]], [c[0], c[1] - 0.42 * s, c[2]], 0.012 * s, 0.012 * s, 4, '');
      p.lathe(['#6f7050', '#8a8458', '#6f7050'], [[0.085 * s, -0.66 * s], [0.07 * s, -0.5 * s], [0.045 * s, -0.43 * s], [0, -0.41 * s]], 6, c[0], c[1], c[2]);
      p.box(INK.gold, 0.1 * s, 0.1 * s, 0.012 * s, c[0], c[1] - 0.8 * s, c[2]);
    }
  }

  // ——— Sống nóc, sống dốc, sống góc ———
  const strip = (path: P3[], w: number, h: number, layered = false) => {
    const prof: [number, number, Color][] = layered
      ? [[w / 2, -0.35 * h, tileDark], [w / 2, 0.16 * h, tile], [w * 0.44, 0.17 * h, INK.mortar], [w * 0.42, 0.24 * h, INK.mortar], [w * 0.42, 0.25 * h, tileDark], [w * 0.4, 0.6 * h, tile], [w * 0.36, 0.61 * h, INK.mortar], [w * 0.36, 0.67 * h, INK.mortar], [w * 0.5, 0.68 * h, tileDark], [w * 0.46, 0.82 * h, tile], [0, h, tile]]
      : [[w / 2, -0.4 * h, tileDark], [w * 0.42, 0.6 * h, tile], [w * 0.52, 0.62 * h, tileDark], [0, h, tile]];
    for (let i = 0; i + 1 < path.length; i++) {
      const a = path[i], b = path[i + 1], nrm = (j: number): P3 => { const d = unit(sub(path[Math.min(path.length - 1, j + 1)], path[Math.max(0, j - 1)])); return unit([d[2], 0, -d[0]]); };
      const na = nrm(i), nb = nrm(i + 1), P = (q: P3, n: P3, x: number, y: number): P3 => [q[0] + n[0] * x, q[1] + y, q[2] + n[2] * x];
      for (let j = 0; j + 1 < prof.length; j++) {
        const [x0, y0] = prof[j], [x1, y1, c] = prof[j + 1], K = p.v(c, 0.05);
        p.quad(P(a, na, x0, y0), P(a, na, x1, y1), P(b, nb, x1, y1), P(b, nb, x0, y0), K);
        p.quad(P(b, nb, -x0, y0), P(b, nb, -x1, y1), P(a, na, -x1, y1), P(a, na, -x0, y0), K);
      }
    }
    for (const e of [0, path.length - 1]) {
      const a = path[e], d = unit(sub(path[e ? e - 1 : 1], a)), n = unit([d[2], 0, -d[0]]);
      const ring = [...prof.map(([x, y]) => [x, y]), ...prof.slice(0, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]): P3 => [a[0] + n[0] * x, a[1] + y, a[2] + n[2] * x]);
      for (let j = 1; j + 1 < ring.length; j++) p.tri(ring[0], ring[j + 1], ring[j], C(tileDark));
    }
  };
  /** Ngói quỷ onigawara ở đầu sống, nhìn ra hướng `ry`. */
  const oni = (q: P3, ry: number, k: number, horn = false) => p.turn(q, [0, ry, 0], () => {
    const K = blend(tile, '#ffffff', 0.07), big = k >= 0.38 * s;
    if (!horn) { // đầu sống phụ: hình khiên đơn giản
      p.slab(K, big ? [[-0.44, -0.3], [-0.52, 0], [-0.36, 0.45], [0, 0.82], [0.36, 0.45], [0.52, 0], [0.44, -0.3]] : [[-0.4, -0.3], [-0.38, 0.4], [0, 0.82], [0.38, 0.4], [0.4, -0.3]], 0.2, tileDark);
      if (big) p.tube(INK.gold, [0, 0.3, 0.1], [0, 0.3, 0.17], 0.13, 0.11, 6, 'b');
      return;
    }
    p.slab(K, [[-0.34, -0.34], [-0.56, -0.36], [-0.7, -0.2], [-0.64, -0.02], [-0.5, 0], [-0.42, -0.1], [-0.36, 0.06], [-0.39, 0.34], [-0.3, 0.6], [-0.13, 0.76], [0, 0.82], [0.13, 0.76], [0.3, 0.6], [0.39, 0.34], [0.36, 0.06], [0.42, -0.1], [0.5, 0], [0.64, -0.02], [0.7, -0.2], [0.56, -0.36], [0.34, -0.34]], 0.2, tileDark);
    p.slab(blend(tile, tileDark, 0.4), [[-0.26, -0.16], [-0.27, 0.36], [-0.14, 0.6], [0.14, 0.6], [0.27, 0.36], [0.26, -0.16]], 0.27);
    p.ball(K, 0, 0.12, 0.13, 0.2, 0.15, 0.1, 0);
    p.tube(INK.gold, [0, 0.42, 0.12], [0, 0.42, 0.19], 0.13, 0.11, 8, 'b');
    for (const e of [-1, 1]) p.tube(tile, [e * 0.16, 0.6, 0], [e * 0.34, 1.0, 0.05], 0.06, 0.01, 4, '');
    p.tube(tile, [0, 0.74, -0.25], [0, 1.08, 0.36], 0.085, 0.1, 7, 'b', K);
  }, k);
  const step = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
  if (kind !== 'skirt' || R >= D / 2 - 0.01) {
    const X = kind === 'skirt' ? W / 2 - R : xo;
    if (X > 0.05) {
      const ry = (x: number) => top(0, x, R), big = 0.92 * s;
      strip(step(-X, X, 14).map((x): P3 => [x, ry(x), 0]), 0.52 * s, big, true);
      for (const e of [-1, 1]) oni([e * (X + 0.08 * s), ry(X) + 0.22 * s, 0], (e * Math.PI) / 2, 1.18 * s, true);
      if (s > 0.55) for (let i = -2; i <= 2; i++) for (const e of [-1, 1]) p.tube(INK.gold, [(i * X) / 2.7, ry((i * X) / 2.7) + 0.43 * big, e * 0.2 * s], [(i * X) / 2.7, ry((i * X) / 2.7) + 0.43 * big, e * 0.27 * s], 0.15 * s, 0.13 * s, 8, 'b');
    }
  }
  for (const e of [-1, 1]) for (const side of [0, 2]) {
    const sx = side ? -e : e; // cạnh sau chạy ngược chiều x
    if (!full) {
      // Sống góc hai nấc: nấc ngoài thấp hơn tạo mũi vểnh
      const far = gable ? hipRun : Math.min(R, D / 2), P = (r: number) => at(side, sx * (W / 2 - r), r, 0.02);
      const cut = Math.min(0.9 * s, far * 0.3);
      strip(step(far, cut, 7).map(P), 0.27 * s, 0.4 * s); strip(step(cut + 0.1, 0.1 * s, 3).map(P), 0.2 * s, 0.24 * s);
      const d = Math.atan2(e, side ? -1 : 1);
      oni(P(cut), d, 0.42 * s); oni(P(0.1 * s), d, 0.28 * s);
    }
    if (gable || full) {
      // Sống dốc dọc đầu hồi
      const x = sx * (xo - 0.42 * s), from = full ? 0.35 * s : hipRun * 0.92, P = (r: number) => at(side, x, r, 0.02);
      strip(step(R - 0.05, from, 8).map(P), 0.27 * s, 0.42 * s);
      oni(P(from), side ? Math.PI : 0, 0.44 * s);
      strip(step(R - 0.05, full ? 0.02 : hipRun + 0.02, 8).map((r) => at(side, sx * (xo - 0.06 * s), r, 0)), 0.14 * s, 0.17 * s);
    }
  }

  // ——— Đầu hồi: tường trắng, xà gỗ, ván diềm hafu, hoa gegyo ———
  if (gable || full) for (const e of [1, 3]) {
    const base = full ? 0 : hipRun, zb = D / 2 - base, main = (a: number, x = xo) => top(0, e === 1 ? x : -x, D / 2 - Math.abs(a));
    const E = EDGE[e], n = 16, bh = 0.42 * s, wx = full ? o.body.w / 2 : xg, low = full ? o.y - 0.9 * s : o.y + f(endRun) - 0.1;
    const zw = full ? o.body.d / 2 : D / 2 - endRun + 0.2;
    for (let i = 0; i < n; i++) {
      const a = -zb + (i / n) * 2 * zb, b = -zb + ((i + 1) / n) * 2 * zb;
      // Tường hồi
      const wa = clamp(a, -zw, zw), wb = clamp(b, -zw, zw);
      if (wb - wa > 0.01) p.quad(E(wa, wx, low), E(wb, wx, low), E(wb, wx, main(b, xg) - 0.1 * s), E(wa, wx, main(a, xg) - 0.1 * s), dim(plaster, 0.9));
      // Trần chìa dưới mái hồi
      p.quad(E(b, xo, main(b) - 0.16 * s), E(a, xo, main(a) - 0.16 * s), E(a, wx, main(a, wx) - 0.16 * s), E(b, wx, main(b, wx) - 0.16 * s), C(under));
      // Ván diềm
      const t0 = main(a) - 0.02, t1 = main(b) - 0.02, k = (v: number) => bh * (1 + 0.35 * Math.pow(Math.abs(v) / zb, 3)), out = xo + 0.03, inn = xo - 0.1 * s;
      p.quad(E(a, out, t0 - k(a)), E(b, out, t1 - k(b)), E(b, out, t1), E(a, out, t0), C(trim));
      p.quad(E(b, out, t1 - k(b)), E(a, out, t0 - k(a)), E(a, inn, t0 - k(a)), E(b, inn, t1 - k(b)), dim(trim, 0.6));
      p.quad(E(b, inn, t1 - k(b)), E(a, inn, t0 - k(a)), E(a, inn, t0 - 0.1), E(b, inn, t1 - 0.1), dim(trim, 0.7));
      p.quad(E(a, out + 0.025, t0 - k(a)), E(b, out + 0.025, t1 - k(b)), E(b, out + 0.025, t1 - k(b) + 0.08 * s), E(a, out + 0.025, t0 - k(a) + 0.08 * s), C(INK.gold));
    }
    p.turn(E(0, xo + 0.09, main(0)), [0, e === 1 ? Math.PI / 2 : -Math.PI / 2, 0], () => {
      p.slab(INK.cap, [[-0.12, -0.2], [-0.42, -0.62], [-0.62, -0.66], [-0.5, -0.9], [-0.28, -0.92], [-0.2, -1.16], [0, -1.36], [0.2, -1.16], [0.28, -0.92], [0.5, -0.9], [0.62, -0.66], [0.42, -0.62], [0.12, -0.2]], 0.07, trim);
      p.tube(INK.gold, [0, -0.55, 0.03], [0, -0.55, 0.1], 0.13, 0.1, 6, 'b');
    }, s * 0.8);
    // Xà và cột nhỏ trên tường hồi
    const beam = (y: number, hw: number, h: number) => p.bar(trim, E(-hw, wx + 0.05, y), E(hw, wx + 0.05, y), 0.18 * s, h);
    const y0 = low + 0.12, y1 = main(0, xg), wide = (y: number) => { let a = zw; while (a > 0.1 && main(a, xg) - 0.3 * s < y) a -= 0.1; return a; };
    if (y1 - y0 > 1.1 * s) {
      const yb = lerp(y0, y1, 0.16), ym = lerp(y0, y1, 0.52);
      beam(yb, wide(yb), 0.26 * s); beam(ym, wide(ym), 0.22 * s);
      for (const a of [-0.5, 0, 0.5]) p.bar(trim, E(a * wide(yb) * 1.0, wx + 0.04, yb), E(a * wide(yb), wx + 0.04, ym), 0.2 * s, 0.14 * s);
      p.bar(trim, E(0, wx + 0.04, ym), E(0, wx + 0.04, y1 - 0.3 * s), 0.24 * s, 0.14 * s);
    }
    if (gable) strip([E(-(zw - 0.15), xg + 0.12 * s, low + 0.16), E(zw - 0.15, xg + 0.12 * s, low + 0.16)], 0.3 * s, 0.34 * s);
  }
  return {
    purlin: (side, a) => { const Z = Ov(side) - o.reach; return soffit(side, a, Z) - tier - 0.12 * s - 0.18 * s; },
    top: (x, z) => {
      const rz = D / 2 - Math.abs(z), rx = W / 2 - Math.abs(x);
      return full || rz <= rx || (gable && Math.abs(x) < xo) ? top(0, x, Math.min(rz, R)) : top(1, z, Math.min(rx, endRun));
    },
  };
}

/** Mái độc lập, cho ai muốn tự dựng nhà bên dưới. `body` là thân nhà, `reach` là độ vươn đấu củng. */
export function irimoya(k: Kit, o: RoofSpec) { roof(new Pen(k), o); }

// ——— Đấu củng ———
/** Một cụm đấu củng trên đầu cột, hướng ra +Z: cao `H`, vươn `out`. */
function tokyo(p: Pen, H: number, out: number, s: number, o: { steps?: number; wood?: Color; full?: boolean } = {}) {
  const { steps = 2, wood = INK.shu, full = true } = o, cap = INK.cap;
  const base = Math.min(0.3 * s, H * 0.26), dh = (H - base) / steps, arm = 0.52 * dh, blk = 0.48 * dh, t = 0.15 * s, W = 0.52 * s;
  p.box(wood, 0.26 * s, base * 0.5, 0.26 * s, 0, 0, 0, { skip: 'td' }); p.box(wood, 0.38 * s, base * 0.5, 0.38 * s, 0, base * 0.5, 0, { skip: 't', front: cap });
  for (let i = 0; i <= steps; i++) {
    const y = base + i * dh, z = (out * i) / steps, last = i === steps;
    if (last) { p.box(wood, 1.0 * s, 0.05 * s, t, 0, y - 0.05 * s, z, { skip: 't' }); break; }
    const half = W * (1 + i * 0.24);
    if (full || i === 0) p.hexa(wood, [[-half * 0.72, y, z - t / 2], [half * 0.72, y, z - t / 2], [half * 0.72, y, z + t / 2], [-half * 0.72, y, z + t / 2], [-half, y + arm, z - t / 2], [half, y + arm, z - t / 2], [half, y + arm, z + t / 2], [-half, y + arm, z + t / 2]], { skip: 't' });
    const zn = (out * (i + 1)) / steps + 0.08 * s;
    p.hexa(wood, [[-t / 2, y, 0], [t / 2, y, 0], [t / 2, y, zn - 0.16 * s], [-t / 2, y, zn - 0.16 * s], [-t / 2, y + arm, 0], [t / 2, y + arm, 0], [t / 2, y + arm, zn + 0.05 * s], [-t / 2, y + arm, zn + 0.05 * s]], { skip: 'tb', front: cap });
    const bw = 0.2 * s, put = (x: number, zz: number) => p.box(wood, bw * 0.8, blk, bw * 0.8, x, y + arm, zz, { skip: 'td', front: cap, taper: 1.3 });
    if (full) for (const x of [-half + bw / 2, half - bw / 2]) put(x, z);
    put(0, zn - 0.08 * s);
  }
}

interface Frame { xs: number[]; zs: number[]; /** Đỉnh cột. */ y: number; s: number; wood: Color; plaster?: Color; steps?: number; /** Cụm phụ giữa hai cột. */ between?: boolean; /** Bỏ đấu củng ở các cạnh này. */ sides?: number[] }
/** Dải đấu củng quanh nhà, lấp khoảng giữa đầu cột và mái: tường trắng, đấu củng, trần hiên. */
function bracketBand(p: Pen, R: Roof, o: Frame, reach: number) {
  const { xs, zs, y, s, wood, plaster = INK.plaster, steps = 2, between = true, sides = [0, 1, 2, 3] } = o;
  const X = xs[xs.length - 1], Z = zs[zs.length - 1];
  for (const side of sides) {
    const list = side % 2 ? zs : xs, A = side % 2 ? Z : X, O = side % 2 ? X : Z, E = EDGE[side], yaw = (side * Math.PI) / 2, mid = R.purlin(side, 0), H = mid - y;
    p.quad(E(-A, O, y), E(A, O, y), E(A, O, mid + 0.3 * s), E(-A, O, mid + 0.3 * s), [C(plaster), C(plaster), dim(plaster, 0.72), dim(plaster, 0.72)]);
    for (let i = 0; i < 10; i++) { // trần hiên, mép ngoài theo đòn tay vểnh ở góc
      const a = lerp(-1, 1, i / 10), b = lerp(-1, 1, (i + 1) / 10), up = 0.16 * s, out = (u: number) => E(u * (A + reach), O + reach, R.purlin(side, u * (A + reach)) + up);
      p.quad(out(b), out(a), E(a * A, O, mid + up), E(b * A, O, mid + up), dim(plaster, 0.62));
    }
    p.bar(wood, E(-A - 0.2 * s, O, y + 0.05 * s), E(A + 0.2 * s, O, y + 0.05 * s), 0.46 * s, 0.13 * s);
    const spots: [number, boolean][] = list.map((a) => [a, true]);
    if (between) for (let i = 0; i + 1 < list.length; i++) {
      const g = list[i + 1] - list[i], n = Math.max(1, Math.round(g / (1.75 * s)) - 1);
      for (let j = 1; j <= n; j++) spots.push([list[i] + (g * j) / (n + 1), n > 1 || g > 2.4 * s]);
    }
    for (const [a, full] of spots) p.turn(E(a, O, y + 0.12 * s), [0, yaw, 0], () => tokyo(p, H - 0.12 * s, reach, s, { steps, wood, full }));
    // Cụm góc vươn chéo
    p.turn(E(A, O, y + 0.12 * s), [0, yaw + Math.PI / 4, 0], () => {
      for (let i = 0; i < steps; i++) p.box(wood, 0.16 * s, (H / steps) * 0.42, reach * 1.42 * ((i + 1) / steps), 0, (H * (i + 0.45)) / steps, (reach * 1.42 * (i + 1)) / steps / 2, { front: INK.cap });
    });
  }
}

// ——— Cấu kiện dùng chung ———
/** Cột tròn: chân có đá tảng, thân sẫm dần về phía mái. */
function column(p: Pen, c: Color, x: number, z: number, y0: number, y1: number, r: number, base = true) {
  if (base) p.lathe(INK.stone, [[r * 1.7, 0], [r * 1.6, r * 0.35], [r * 1.15, r * 0.5]], 10, x, y0, z);
  p.tube(blend(c, INK.woodDark, 0.35), [x, y0, z], [x, y0 + 0.9 * r * 2, z], r, r, 10, '', c);
  p.tube(c, [x, y0 + 0.9 * r * 2, z], [x, y1, z], r, r * 0.95, 10, '', dim(c, 0.86));
}
/** Nền đá: viền đá lớn, mặt lát phiến. Trả về hàm cao độ. */
function terrace(p: Pen, w: number, d: number, h: number, o: { steps?: { w: number; n: number; tread?: number; sides?: number[] }; pave?: number } = {}): Floor {
  const n = Math.max(3, Math.round(w / 1.5)), m = Math.max(2, Math.round(d / 1.5)), cap = Math.min(0.22, h * 0.45), pave = o.pave ?? 1.5;
  p.box(INK.stoneDark, w - 0.12, h - cap, d - 0.12, 0, 0, 0, { skip: 'td', to: dim(INK.stone, 0.92) });
  if (h > 1.4) for (const side of [0, 1, 2, 3]) { // nền cao: xếp đá tảng so le
    const A = (side % 2 ? d : w) / 2 - 0.06, O = (side % 2 ? w : d) / 2 - 0.045, rows = Math.max(2, Math.round((h - cap) / 0.72)), m = Math.round((A * 2) / 1.9), l = (A * 2) / m, rh = (h - cap) / rows, E = EDGE[side], g = 0.018;
    for (let j = 0; j < rows; j++) for (let i = 0; i <= m; i++) {
      const a = Math.max(-A, -A + (i - (j % 2 ? 0.5 : 0)) * l), b = Math.min(A, -A + (i + 1 - (j % 2 ? 0.5 : 0)) * l);
      if (b - a < 0.1) continue;
      const c = p.v(blend(INK.stoneDark, INK.stone, 0.25 + (0.6 * j) / rows), 0.13);
      p.quad(E(a + g, O, j * rh + g), E(b - g, O, j * rh + g), E(b - g, O, (j + 1) * rh - g), E(a + g, O, (j + 1) * rh - g), c);
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) p.box(p.v(INK.stone, 0.1), w / n - 0.015, cap, 0.42, -w / 2 + ((i + 0.5) * w) / n, h - cap, s * (d / 2 - 0.21), { skip: 'd' });
    for (let i = 0; i < m; i++) p.box(p.v(INK.stone, 0.1), 0.42, cap, (d - 0.84) / m - 0.015, s * (w / 2 - 0.21), h - cap, -(d - 0.84) / 2 + ((i + 0.5) * (d - 0.84)) / m, { skip: 'd' });
  }
  paving(p, w - 0.84, d - 0.84, h - 0.015, pave);
  const t = o.steps, tread = t?.tread ?? 0.34;
  if (t) for (const side of t.sides ?? [0]) for (let i = 1; i < t.n; i++) {
    const y = (h * (t.n - i)) / t.n, out = (side % 2 ? w : d) / 2 + (i - 0.5) * tread, k = Math.max(2, Math.round(t.w / (t.w > 12 ? 2.8 : 1.6)));
    for (let j = 0; j < k; j++) p.turn(EDGE[side](-t.w / 2 + ((j + 0.5) * t.w) / k, out, 0), [0, (side * Math.PI) / 2, 0], () => p.box(p.v(INK.stone, 0.1), t.w / k - 0.012, y, tread + 0.02, 0, 0, 0, { skip: 'bd', to: p.v('#8f897c', 0.06), top: p.v('#c6c0b2', 0.06) }));
  }
  return (x, z) => {
    if (Math.abs(x) <= w / 2 && Math.abs(z) <= d / 2) return h;
    if (!t) return 0;
    for (const side of t.sides ?? [0]) {
      const a = [x, -z, -x, z][side], q = [z, x, -z, -x][side] - (side % 2 ? w : d) / 2;
      if (Math.abs(a) <= t.w / 2 && q > 0 && q < (t.n - 1) * tread) return h * (1 - (Math.floor(q / tread) + 1) / t.n);
    }
    return 0;
  };
}
/** Sân lát phiến đá so le. */
function paving(p: Pen, w: number, d: number, y: number, size = 1.2, tones: Color[] = ['#bdb6a7', '#b3ac9d', '#c5bfb1', '#aba596']) {
  const rows = Math.max(1, Math.round(d / size)), dz = d / rows, g = 0.012;
  p.quad([-w / 2, y - 0.02, d / 2], [w / 2, y - 0.02, d / 2], [w / 2, y - 0.02, -d / 2], [-w / 2, y - 0.02, -d / 2], C('#8a8478'));
  for (let j = 0; j < rows; j++) {
    const z = -d / 2 + j * dz; let x = -w / 2;
    while (x < w / 2 - 0.01) {
      let l = size * (0.8 + p.r() * 0.9); if (w / 2 - x - l < size * 0.5) l = w / 2 - x;
      p.quad([x + g, y, z + dz - g], [x + l - g, y, z + dz - g], [x + l - g, y, z + g], [x + g, y, z + g], p.v(tones[Math.floor(p.r() * tones.length)], 0.05));
      x += l;
    }
  }
}
/** Sàn ván gỗ, ván chạy dọc trục z. */
function planks(p: Pen, w: number, d: number, y: number, z = 0, c: Color = INK.wood, x = 0) {
  const n = Math.max(2, Math.round(w / 0.34));
  p.quad([x - w / 2, y - 0.04, z + d / 2], [x + w / 2, y - 0.04, z + d / 2], [x + w / 2, y - 0.04, z - d / 2], [x - w / 2, y - 0.04, z - d / 2], dim(c, 0.3));
  for (let i = 0; i < n; i++) {
    const a = x - w / 2 + (i * w) / n;
    p.quad([a + 0.006, y, z + d / 2], [a + w / n - 0.006, y, z + d / 2], [a + w / n - 0.006, y, z - d / 2], [a + 0.006, y, z - d / 2], p.v(c, 0.1));
  }
}
/** Chỏm củ hành giboshi mạ vàng. */
const giboshi = (p: Pen, x: number, y: number, z: number, r: number) => p.lathe([INK.black, INK.gold, INK.gold, INK.gold, INK.gold], [[r, 0], [r * 1.05, r * 0.8], [r * 0.7, r * 0.95], [r * 1.05, r * 1.7], [r * 0.7, r * 2.5], [0, r * 3.3]], 8, x, y, z);
/** Lan can gỗ kōran dọc trục x, dài `L`, cao `h`. */
function koran(p: Pen, L: number, h: number, c: Color, o: { ends?: 'giboshi' | 'cross' | 'none'; gap?: number } = {}) {
  const n = Math.max(1, Math.round(L / (o.gap ?? 1.5))), over = o.ends === 'cross' ? h * 0.45 : 0, t = h * 0.1;
  for (let i = 0; i <= n; i++) {
    const x = -L / 2 + (i * L) / n, end = i === 0 || i === n;
    if (end && o.ends === 'giboshi') {
      p.box(c, t * 1.9, h * 1.12, t * 1.9, x, 0, 0, { skip: 'd' });
      giboshi(p, x, h * 1.12, 0, t * 1.05);
    } else p.box(c, t * 1.2, h * 0.94, t * 1.2, x, 0, 0, { skip: 'td' });
  }
  p.bar(c, [-L / 2 - over, h, 0], [L / 2 + over, h, 0], t * 1.3, t * 1.3, { front: INK.gold });
  p.bar(c, [-L / 2 - over * 0.7, h * 0.6, 0], [L / 2 + over * 0.7, h * 0.6, 0], t * 1.5, t * 0.8);
  p.bar(c, [-L / 2 - over * 0.7, h * 0.12, 0], [L / 2 + over * 0.7, h * 0.12, 0], t * 1.6, t * 1.4);
}
/** Cửa sổ chấn song renji: tâm x, mép dưới y, nằm trên tường z. */
function renji(p: Pen, w: number, h: number, x: number, y: number, z: number, c: Color, frame: Color, s = 1) {
  const n = Math.max(3, Math.round(w / (0.15 * s)));
  p.box('#1f2422', w, h, 0.02, x, y, z + 0.01, { skip: 'btdrl' });
  for (let i = 0; i < n; i++) p.box(c, (w / n) * 0.56, h, 0.05 * s, x - w / 2 + ((i + 0.5) * w) / n, y, z + 0.04 * s, { skip: 'btd' });
  for (const e of [-1, 1]) p.box(frame, 0.1 * s, h + 0.2 * s, 0.11 * s, x + e * (w / 2 + 0.05 * s), y - 0.1 * s, z + 0.05 * s, { skip: 'b' });
  for (const yy of [y - 0.1 * s, y + h]) p.box(frame, w, 0.1 * s, 0.11 * s, x, yy, z + 0.05 * s, { skip: 'brl' });
}
/** Cánh cửa ván (tâm x, chân y) nẹp ngang, đinh và bản lề vàng. */
function door(p: Pen, w: number, h: number, x: number, y: number, z: number, c: Color, s = 1, nails = 3) {
  p.box(c, w, h, 0.09 * s, x, y, z, { skip: 'bd', to: dim(c, 0.85) });
  for (const t of [0.06, 0.36, 0.66, 0.92]) {
    p.box(dim(c, 0.85), w, 0.13 * s, 0.05 * s, x, y + h * t - 0.06 * s, z + 0.06 * s, { skip: 'bd' });
    for (let i = 0; i < nails; i++) {
      const q = x + (i / (nails - 1) - 0.5) * w * 0.68;
      p.tube(INK.gold, [q, y + h * t, z + 0.08 * s], [q, y + h * t, z + 0.115 * s], 0.045 * s, 0.03 * s, 4, 'b');
    }
  }
  p.box(INK.gold, 0.07 * s, h * 0.985, 0.012, x - w / 2 + 0.05 * s, y, z + 0.05 * s, { skip: 'btd' });
  p.box(INK.gold, 0.07 * s, h * 0.985, 0.012, x + w / 2 - 0.05 * s, y, z + 0.05 * s, { skip: 'btd' });
}
/** Mặt lưới shitomi: nền tối, nan vuông. `lit` = giấy sáng đèn phía sau. */
function lattice(p: Pen, w: number, h: number, x: number, y: number, z: number, c: Color, o: { cell?: number; lit?: number; back?: Color } = {}) {
  const cell = o.cell ?? 0.3, nx = Math.max(2, Math.round(w / cell)), ny = Math.max(2, Math.round(h / cell)), t = Math.min(0.06, cell * 0.2);
  p.glowing(o.lit ? [o.lit, o.lit * 0.62, o.lit * 0.28] : p.emit, () => p.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], C(o.back ?? '#2a2320')));
  for (let i = 0; i <= nx; i++) p.box(c, t, h, t, x - w / 2 + (i * w) / nx, y, z + t * 0.6, { skip: 'btd' });
  for (let i = 0; i <= ny; i++) p.box(c, w, t, t * 0.8, x, y + (i * h) / ny - t / 2, z + t * 0.45, { skip: 'brl' });
}

export interface LanternSpec {
  /** Đường kính, chiều cao cả đai. */
  dia: number; h: number;
  /** Chữ dọc mặt trước / mặt sau. */
  text?: string; back?: string;
  paper?: string; ink?: string; outline?: string;
  /** Độ sáng đêm; rồng chạm ở đáy (đèn lớn). */
  power?: number; dragon?: boolean;
}
/** Tranh rồng chạm ở đáy đèn lớn. */
const dragonPaint: Paint = (c, w, h) => {
  const g = c.createRadialGradient(w / 2, h / 2, w * 0.05, w / 2, h / 2, w / 2);
  g.addColorStop(0, '#4a2a1c'); g.addColorStop(1, '#1d1412'); c.fillStyle = g; c.fillRect(-PAD, -PAD, w + PAD * 2, h + PAD * 2);
  c.translate(w / 2, h / 2); c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = '#8a6a35'; c.lineWidth = w * 0.012;
  for (let i = 0; i < 16; i++) { c.beginPath(); c.arc(Math.cos(i * 0.393) * w * 0.38, Math.sin(i * 0.393) * w * 0.38, w * 0.055, i, i + 4); c.stroke(); }
  const P = (t: number) => { const a = t * 8.2 - 0.6, r = w * (0.37 - 0.29 * t); return [Math.cos(a) * r, Math.sin(a) * r * 0.92] as const; };
  for (const [col, k] of [['#120c0a', 1.35], ['#c9a24a', 1], ['#8d6a2b', 0.55]] as const) for (let i = 0; i < 90; i++) {
    const t = i / 90, [x, y] = P(t), [x2, y2] = P(t + 0.014);
    c.strokeStyle = i % 2 && k === 0.55 ? '#e0c271' : col;
    c.lineWidth = w * (0.03 + 0.055 * Math.sin(Math.min(1, t * 1.25 + 0.05) * 2.6)) * k;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.stroke();
  }
  c.strokeStyle = '#d8b458'; c.lineWidth = w * 0.014; // chân có vuốt
  for (const t of [0.2, 0.42, 0.62]) {
    const [x, y] = P(t), a = Math.atan2(y, x);
    for (let i = -1; i <= 1; i++) {
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.cos(a) * w * 0.06, y + Math.sin(a) * w * 0.06, x + Math.cos(a + i * 0.5) * w * 0.115, y + Math.sin(a + i * 0.5) * w * 0.115);
      c.stroke();
    }
  }
  const [hx, hy] = P(0.99); // đầu rồng
  c.translate(hx, hy); c.fillStyle = '#e0c271'; c.beginPath(); c.ellipse(0, 0, w * 0.075, w * 0.058, 0.5, 0, 7); c.fill();
  c.fillStyle = '#d9402a'; c.beginPath(); c.ellipse(w * 0.045, w * 0.03, w * 0.032, w * 0.016, 0.5, 0, 7); c.fill();
  c.fillStyle = '#1a1210'; for (const e of [-1, 1]) { c.beginPath(); c.arc(e * w * 0.026, -w * 0.016, w * 0.012, 0, 7); c.fill(); }
  c.strokeStyle = '#f0dc9c';
  c.lineWidth = w * 0.01;
  for (const e of [-1, 1]) {
    c.beginPath();
    c.moveTo(e * w * 0.03, -w * 0.045);
    c.quadraticCurveTo(e * w * 0.07, -w * 0.09, e * w * 0.045, -w * 0.13);
    c.stroke();
    c.beginPath();
    c.moveTo(e * w * 0.05, w * 0.02);
    c.quadraticCurveTo(e * w * 0.12, w * 0.02, e * w * 0.13, -w * 0.05);
    c.stroke();
  }
};
/** Đèn lồng giấy, tâm tại (x, y, z), chữ quay về +Z. Vỏ giấy nằm trong atlas nên bao nhiêu đèn cũng chung một lệnh vẽ. */
function chochin(p: Pen, x: number, y: number, z: number, o: LanternSpec) {
  const { dia, h, text = '', back = '', paper = '#c8321f', ink = '#17110f', outline = '#f4ebdd', power = 2.6 } = o, big = dia > 1.2;
  const R = dia / 2, band = h * (big ? 0.085 : 0.075), H = h - band * 2, seg = big ? 28 : 10, nv = big ? 32 : 6;
  const px = big ? 1024 : 256, py = big ? 640 : 96, squash = (px / (dia * Math.PI)) / (py / H);
  const skin = p.cell(`chochin:${text}:${back}:${paper}:${ink}:${big}`, px, py, (c, w, hh) => {
    const g = c.createLinearGradient(0, 0, 0, hh);
    const col = C(paper); const css = (f: number) => `#${dim(col, f).getHexString()}`;
    g.addColorStop(0, css(0.62)); g.addColorStop(0.2, css(0.96)); g.addColorStop(0.55, css(1.12)); g.addColorStop(1, css(0.66));
    c.fillStyle = g; c.fillRect(-PAD, -PAD, w + PAD * 2, hh + PAD * 2);
    const tw = (R * 1.45 * px) / (dia * Math.PI) * 1;
    if (text) glyphs(c, text, w / 2 - tw / 2, hh * 0.09, tw, hh * 0.82, { vertical: true, fg: ink, outline: big ? outline : undefined, line: 0.1, squash });
    if (back) for (const cx of [0, w]) glyphs(c, back, cx - tw / 2, hh * 0.09, tw, hh * 0.82, { vertical: true, fg: ink, outline: big ? outline : undefined, line: 0.1, squash });
    c.fillStyle = 'rgba(40,8,4,.32)'; const n = big ? 32 : 8; for (let i = 0; i < n; i++) c.fillRect(0, (i / n) * hh, w, hh * (big ? 0.005 : 0.018));
  }, text + back);
  const prof = (v: number) => R * (0.6 + 0.4 * Math.pow(Math.sin(clamp(v, 0, 1) * Math.PI), 0.52)) * (big ? 1 + 0.012 * Math.cos(v * 16 * Math.PI * 2) : 1);
  p.sheet(skin, (u, v) => { const t = (u - 0.5) * Math.PI * 2, r = prof(v); return [x + Math.sin(t) * r, y + (0.5 - v) * H, z + Math.cos(t) * r]; }, seg, nv, {
    night: (_u, v) => { const e = power * (0.4 + 0.75 * Math.sin(v * Math.PI)); return [e, e * 1.5, e * 0.9]; },
  });
  const rr = R * 0.6;
  for (const s of [-1, 1]) {
    const y0 = y + s * (H / 2) + (s < 0 ? -band : 0);
    p.lathe([INK.black, INK.gold, INK.black], s > 0 ? [[rr * 1.04, 0], [rr * 1.04, band * 0.55], [rr * 1.0, band * 0.8], [rr * 0.94, band]] : [[rr * 0.94, 0], [rr * 1.0, band * 0.2], [rr * 1.04, band * 0.45], [rr * 1.04, band]], seg, x, y0, z);
    const yy = s > 0 ? y0 + band : y0, col = C(INK.black);
    if (s > 0 || !o.dragon) for (let i = 0; i < seg; i++) {
      const a = (i / seg) * 6.2832, b = ((i + 1) / seg) * 6.2832, q = (t: number): P3 => [x + Math.sin(t) * rr * 0.94, yy, z + Math.cos(t) * rr * 0.94];
      if (s > 0) p.tri([x, yy, z], q(a), q(b), col);
      else p.tri([x, yy, z], q(b), q(a), col);
    }
  }
  if (o.dragon) p.sheet(p.cell('dragon', 384, 384, dragonPaint), (u, v) => {
    const a = (u - 0.5) * 2, b = (v - 0.5) * 2, k = Math.max(Math.abs(a), Math.abs(b)) / (Math.hypot(a, b) || 1);
    return [x + a * k * rr * 0.95, y - H / 2 - band + 0.02, z - b * k * rr * 0.95];
  }, 8, 8, { flip: true, night: () => [0.55, 0.42, 0.26] });
  p.light(x, y, z, dia * 2.6, big ? 2.3 : 1.1, [1, 0.42, 0.2]);
  p.halo(x, y, z, dia * (big ? 1.5 : 2.4));
}

/** Biển gỗ chữ vàng (hengaku) có khung, mặt về +Z. */
function plaque(p: Pen, text: string, w: number, h: number, o: { vertical?: boolean; bg?: string; fg?: string; frame?: Color } = {}) {
  const { vertical = h > w, bg = '#2a2624', fg = '#e2bd62', frame = INK.gold } = o, t = Math.min(w, h) * 0.1;
  p.box(INK.black, w, h, 0.08, 0, -h / 2, -0.04);
  for (const s of [-1, 1]) { p.box(frame, t, h + t, 0.14, s * w / 2, -(h + t) / 2, 0); p.box(frame, w, t, 0.13, 0, s * h / 2 - t / 2, 0); }
  p.board(p.cell(`plaque:${text}:${bg}`, vertical ? 128 : 384, vertical ? Math.round((128 * h) / w) : Math.round((384 * h) / w), (c, cw, ch) => {
    c.fillStyle = bg; c.fillRect(-PAD, -PAD, cw + 8, ch + 8);
    glyphs(c, text, cw * 0.1, ch * 0.07, cw * 0.8, ch * 0.86, { vertical, fg });
  }, text), w - t * 0.6, h - t * 0.6, 0, 0, 0.045, [0.5, 0.36, 0.2]);
}

// ——— Tượng hộ pháp ———
type Guardian = 'agyo' | 'ungyo' | 'fujin' | 'raijin';
/** Tượng cao khoảng 3,1 m trên bệ đá, mặt +Z. A-gyō há miệng, Un-gyō ngậm miệng. */
function guardian(p: Pen, kind: Guardian) {
  const god = kind === 'fujin' || kind === 'raijin', agyo = kind === 'agyo' || kind === 'raijin';
  const skin = { agyo: '#c9583e', ungyo: '#bd5138', fujin: '#5fa381', raijin: '#cf553c' }[kind], deep = dim(skin, 0.7), lite = blend(skin, '#ffd9b0', 0.16);
  const cloth = god ? '#d9b356' : '#4c8a72', hair: Color = god ? (kind === 'fujin' ? '#d9d2c4' : '#e8e2d2') : '#241a1a', gold = INK.gold;
  p.rock('#6f6a62', 0, 0.2, 0, 0.95, 0.34, 0.75, 4); p.rock('#7a746a', 0.35, 0.36, 0.1, 0.5, 0.24, 0.42, 9); p.rock('#6a655d', -0.5, 0.3, 0.18, 0.42, 0.22, 0.4, 5);
  p.at(0, 0.52, 0, 0, () => {
    const limb = (a: P3, b: P3, r0: number, r1: number) => { p.tube(skin, a, b, r0, r1, 7, ''); };
    // Chân trụ và chân bước
    limb([0.24, 0.95, 0], [0.32, 0.5, 0.1], 0.2, 0.15); limb([0.32, 0.5, 0.1], [0.3, 0.05, 0], 0.16, 0.1); p.ball(lite, 0.33, 0.5, 0.15, 0.15, 0.15, 0.14, 0);
    limb([-0.24, 0.95, 0], [-0.52, 0.56, 0.2], 0.2, 0.15); limb([-0.52, 0.56, 0.2], [-0.72, 0.08, 0.08], 0.16, 0.1); p.ball(lite, -0.54, 0.56, 0.25, 0.15, 0.15, 0.14, 0);
    for (const [x, z] of [[0.32, 0.12], [-0.76, 0.2]]) {
      p.box(skin, 0.2, 0.12, 0.42, x, -0.04, z, { taperZ: 0.7, taper: 0.8 });
      p.tube(gold, [x * 0.98, 0.14, z - 0.12], [x * 0.98, 0.21, z - 0.12], 0.135, 0.135, 7, 'ab');
    }
    // Váy mo xếp nếp bị gió thổi
    const n = 18, hem = (t: number, j: number): P3 => {
      const f = j / 3, a = t * Math.PI * 2, r = lerp(0.33, 0.62 + 0.09 * Math.sin(a * 6) + 0.1 * Math.cos(a + 0.6), Math.pow(f, 0.8));
      return [Math.sin(a) * r * 1.02 - 0.12 * f * f, lerp(1.2, 0.5 + 0.1 * Math.sin(a * 3 + 1), f), Math.cos(a) * r * 0.78];
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
      const a = i / n, b = (i + 1) / n, c = j === 2 ? C(gold) : p.v(i % 2 ? cloth : dim(cloth, 0.72), 0.05);
      p.quad(hem(a, j + 1), hem(b, j + 1), hem(b, j), hem(a, j), c); p.quad(hem(b, j + 1), hem(a, j + 1), hem(a, j), hem(b, j), dim('#7a2c22', 0.6));
    }
    p.tube(gold, [0, 1.16, 0], [0, 1.27, 0], 0.37, 0.35, 12, ''); p.ball('#c9402a', 0, 1.2, 0.33, 0.12, 0.12, 0.07, 0);
    p.box('#c9402a', 0.13, 0.62, 0.05, 0, 0.55, 0.42, { taper: 0.7 });
    // Thân: bụng, ngực, cơ bắp
    p.ball(deep, 0, 1.4, 0, 0.34, 0.34, 0.27, 0); p.ball(skin, 0, 1.8, -0.02, 0.45, 0.36, 0.29);
    for (const e of [-1, 1]) {
      p.ball(lite, e * 0.2, 1.86, 0.17, 0.23, 0.17, 0.15); p.ball(deep, e * 0.2, 1.8, 0.31, 0.028, 0.028, 0.02, 0);
      for (let i = 0; i < 3; i++) p.ball(lite, e * 0.095, 1.36 + i * 0.12, 0.215, 0.09, 0.062, 0.06, 0);
      p.ball(skin, e * 0.28, 1.5, 0.12, 0.1, 0.2, 0.1, 0); p.ball(skin, e * 0.17, 2.08, -0.02, 0.18, 0.1, 0.13, 0);
    }
    // Tay: một tay giơ cao, một tay ấn xuống
    const arm = (e: number, S: P3, E: P3, H: P3) => {
      p.ball(lite, S[0], S[1], S[2], 0.21, 0.21, 0.2, 0);
      limb(S, E, 0.145, 0.115);
      p.ball(lite, ...mixP(S, E, 0.5), 0.15, 0.13, 0.15, 0);
      p.ball(skin, ...E, 0.125, 0.125, 0.125, 0);
      limb(E, H, 0.13, 0.085);
      const a = mixP(S, E, 0.34), b = mixP(S, E, 0.46); p.tube(gold, a, b, 0.17, 0.17, 7, 'ab');
      const w = mixP(E, H, 0.82), v = mixP(E, H, 0.92); p.tube(gold, w, v, 0.115, 0.115, 7, 'ab');
      return e;
    };
    if (god) {
      arm(1, [0.46, 1.98, 0], [0.86, 1.92, 0.12], [0.98, 2.4, 0.16]); arm(-1, [-0.46, 1.98, 0], [-0.88, 2.0, 0.1], [-0.94, 2.5, 0.14]);
      for (const [x, y] of [[0.99, 2.48], [-0.95, 2.58]]) p.ball(skin, x, y, 0.17, 0.11, 0.12, 0.11, 0);
    } else {
      arm(1, [0.46, 1.98, 0], [0.9, 2.1, 0.06], [0.82, 2.64, 0.2]); p.ball(skin, 0.82, 2.73, 0.21, 0.12, 0.12, 0.12, 0);
      arm(-1, [-0.46, 1.98, 0], [-0.82, 1.6, 0.06], [-0.78, 1.22, 0.36]);
      p.box(skin, 0.2, 0.2, 0.07, -0.78, 1.1, 0.42); for (let i = 0; i < 4; i++) p.tube(skin, [-0.855 + i * 0.05, 1.29, 0.42], [-0.88 + i * 0.066, 1.44, 0.45], 0.026, 0.02, 5, 'b');
      if (agyo) {
        p.tube(gold, [0.56, 2.68, 0.34], [1.06, 2.8, 0.1], 0.04, 0.04, 6, '');
        for (const e of [-1, 1]) for (const t of [-1, 0, 1]) {
          const c0: P3 = e < 0 ? [0.56, 2.68, 0.34] : [1.06, 2.8, 0.1];
          p.tube(gold, c0, [c0[0] + e * 0.17, c0[1] + 0.03 * e + t * 0.07, c0[2] - e * 0.08], 0.03, 0.012, 4, '');
        }
      }
    }
    // Đầu
    p.tube(skin, [0, 2.02, 0], [0, 2.24, 0.05], 0.15, 0.13, 8, '');
    p.at(0, 2.38, 0.07, god ? 0 : agyo ? 0.25 : -0.25, () => {
      p.ball(skin, 0, 0, 0, 0.2, 0.23, 0.21); p.ball(lite, 0, -0.1, 0.07, 0.175, 0.135, 0.16, 0);
      for (const e of [-1, 1]) {
        p.ball('#f4ebdd', e * 0.085, 0.035, 0.175, 0.052, 0.04, 0.035, 0); p.ball('#17110f', e * 0.082, 0.032, 0.21, 0.02, 0.024, 0.014, 0);
        p.turn([e * 0.09, 0.105, 0.19], [0, 0, e * 0.5], () => p.box(god ? hair : deep, 0.14, 0.045, 0.07)); p.ball(skin, e * 0.205, -0.02, -0.02, 0.035, 0.12, 0.05, 0);
        p.ball(lite, e * 0.12, -0.05, 0.14, 0.06, 0.05, 0.06, 0);
      }
      p.box(lite, 0.08, 0.13, 0.09, 0, -0.06, 0.2, { taper: 0.5 });
      if (agyo) {
        p.ball('#4a1512', 0, -0.14, 0.17, 0.085, 0.07, 0.055, 0);
        p.box('#f4ebdd', 0.1, 0.02, 0.02, 0, -0.105, 0.222);
        p.box('#f4ebdd', 0.08, 0.018, 0.02, 0, -0.185, 0.21);
      } else p.box('#5a1d17', 0.15, 0.022, 0.03, 0, -0.14, 0.205);
      if (god) {
        for (let i = 0; i < 13; i++) {
          const a = (i / 12) * Math.PI - Math.PI / 2;
          p.tube(hair, [Math.sin(a) * 0.15, 0.13 + Math.cos(a) * 0.07, -0.03], [Math.sin(a) * 0.36, 0.2 + Math.cos(a) * 0.3, -0.1 + 0.05 * (i % 2)], 0.075, 0.008, 5, '');
        }
        for (const e of kind === 'raijin' ? [-1, 1] : [0]) p.tube(gold, [e * 0.1, 0.17, 0.1], [e * 0.14, 0.36, 0.13], 0.035, 0.006, 5, '');
      } else { p.ball(hair, 0, 0.1, -0.03, 0.205, 0.17, 0.205); p.tube(gold, [0, 0.12, 0], [0, 0.17, 0], 0.212, 0.2, 9, ''); p.ball(hair, 0, 0.3, -0.03, 0.09, 0.12, 0.09, 0); p.tube(gold, [0, 0.22, -0.03], [0, 0.26, -0.03], 0.075, 0.075, 6, ''); }
    });
    p.tube(gold, [0, 2.0, 0.02], [0, 2.05, 0.02], 0.27, 0.2, 10, ''); p.ball(gold, 0, 1.93, 0.3, 0.05, 0.06, 0.03, 0);

    if (kind === 'raijin') { // vành tám trống sấm
      const c0: P3 = [0, 2.1, -0.34], R = 1.02, P = (i: number, r = R): P3 => [c0[0] + Math.sin(i) * r, c0[1] + Math.cos(i) * r * 0.98, c0[2]];
      for (let i = 0; i < 20; i++) p.tube(gold, P(i * 0.314), P((i + 1) * 0.314), 0.03, 0.03, 4, '');
      for (let i = 0; i < 8; i++) {
        const q = P(i * 0.785 + 0.39);
        p.tube('#a83a28', [q[0], q[1], q[2] - 0.09], [q[0], q[1], q[2] + 0.1], 0.2, 0.2, 10, '', '#8e2c24');
        p.tube(INK.cap, [q[0], q[1], q[2] + 0.1], [q[0], q[1], q[2] + 0.13], 0.21, 0.18, 10, 'b');
        p.ball('#1b1716', q[0], q[1], q[2] + 0.13, 0.075, 0.075, 0.012, 0);
      }
      for (const [x, y, e] of [[0.99, 2.48, 1], [-0.95, 2.58, -1]]) {
        p.tube(gold, [x, y, 0.2], [x - e * 0.18, y + 0.3, 0.3], 0.022, 0.022, 5, '');
        p.ball(gold, x - e * 0.18, y + 0.32, 0.3, 0.05, 0.05, 0.05, 0);
      }
    } else {
      // Fūjin: bao gió trắng; Niō: dải lụa thiên y vòng qua đầu
      const bag = kind === 'fujin', m = 18, w = bag ? 0 : 0.1, R = bag ? 1.05 : 0.98, P = (i: number): P3 => {
        const a = (i / m) * Math.PI * 1.24 - Math.PI * 0.62;
        return [Math.sin(a) * R, 1.92 + Math.cos(a) * (bag ? 1.0 : 1.02), -0.22 - 0.12 * Math.cos(a)];
      };
      const col = bag ? '#e9e2d0' : '#8d7a45';
      for (let i = 0; i < m; i++) {
        const a = P(i), b = P(i + 1), r = (j: number) => 0.09 + 0.13 * Math.sin((j / m) * Math.PI);
        if (bag) p.tube(p.v(col, 0.08), a, b, r(i), r(i + 1), 7, i ? (i === m - 1 ? 'b' : '') : 'a');
        else {
          p.quad([a[0], a[1], a[2] + w], [b[0], b[1], b[2] + w], [b[0], b[1], b[2] - w], [a[0], a[1], a[2] - w], C(col));
          p.quad([a[0] * 0.985, a[1] - 0.02, a[2] - w], [b[0] * 0.985, b[1] - 0.02, b[2] - w], [b[0] * 0.985, b[1] - 0.02, b[2] + w], [a[0] * 0.985, a[1] - 0.02, a[2] + w], C('#3f6f73'));
        }
      }
      if (!bag) for (const e of [-1, 1]) for (let i = 0; i < 6; i++) { // đuôi lụa bay hai bên
        const T = (t: number): P3 => [e * (0.93 + 0.16 * Math.sin(t * 6 + e)), 1.62 - t * 1.35, -0.16 + 0.12 * Math.sin(t * 5)], a = T(i / 6), b = T((i + 1) / 6), h = 0.11;
        p.quad([b[0] - h, b[1], b[2]], [b[0] + h, b[1], b[2]], [a[0] + h, a[1], a[2]], [a[0] - h, a[1], a[2]], C(i % 2 ? col : '#a08c52'));
        p.quad([b[0] + h, b[1], b[2] - 0.01], [b[0] - h, b[1], b[2] - 0.01], [a[0] - h, a[1], a[2] - 0.01], [a[0] + h, a[1], a[2] - 0.01], C('#3f6f73'));
      }
    }
  });
}

/** Đôi dép rơm khổng lồ ōwaraji, treo dọc trên tường, tâm tại gốc. Dài `L`. */
function waraji(p: Pen, L: number) {
  p.at(0, 0, 0, 0, () => {
    const n = 14, W = (t: number) => 0.172 * Math.pow(Math.sin(Math.PI * (0.05 + 0.9 * t)), 0.42) * (0.86 + 0.14 * t), straw = '#c9a866', rope = '#9b7b45';
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, y = (t - 0.5) * 0.98, w = W(t); p.tube(p.v(i % 2 ? straw : '#b8965a', 0.08), [-w, y, 0], [w, y, 0], 0.037, 0.037, 5, ''); }
    for (const e of [-1, 1]) for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n;
      p.tube(p.v(rope, 0.1), [e * W(a), (a - 0.5) * 0.98, 0.012], [e * W(b), (b - 0.5) * 0.98, 0.012], 0.03, 0.03, 4, '');
    }
    for (const [y, r] of [[0.1, 0.07], [-0.16, 0.07]]) for (const e of [-1, 1]) for (let i = 0; i < 5; i++) {
      const q = (j: number): P3 => { const a = (j / 5) * Math.PI; return [e * (W(0.5) + Math.sin(a) * r), y + Math.cos(a) * r, 0.03]; };
      p.tube(rope, q(i), q(i + 1), 0.022, 0.022, 4, '');
    }
    for (const e of [-1, 1]) {
      p.tube('#b93a27', [0, 0.36, 0.05], [e * (W(0.5) + 0.02), 0.1, 0.055], 0.02, 0.02, 5, '');
      p.tube('#b93a27', [e * (W(0.5) + 0.02), 0.1, 0.055], [e * (W(0.4) + 0.02), -0.16, 0.055], 0.016, 0.016, 5, '');
    }
    p.tube(rope, [0, 0.49, 0], [0, 0.62, 0.0], 0.02, 0.02, 5, '');
  }, L);
}

// ——— Cổng ———
export interface GateSpec {
  /** Bề ngang và chiều sâu tính tới tâm cột ngoài, tổng chiều cao. */
  w?: number; d?: number; h?: number;
  bays?: 3 | 5;
  /** Độ cao nền; 0 nếu cổng nằm ngang mặt đường. */
  base?: number;
  /** Mái hiên quanh tầng dưới (二重門); false: chỉ có ban công (楼門 đúng nghĩa). */
  skirt?: boolean;
  nio?: boolean;
  lantern?: LanternSpec | null;
  /** Hai đèn đồng treo hai bên đèn lớn. */
  bronze?: boolean;
  /** Dép rơm khổng lồ ở mặt sau. */
  sandals?: boolean;
  /** Chữ trên biển tầng trên. */
  plaque?: string | null;
  color?: Color; tile?: Color;
  /** Giảm chi tiết cho máy yếu hoặc cổng ở xa. */
  lite?: boolean;
}
export interface Gatehouse {
  /** Cao độ sàn (nền, bậc) theo toạ độ của cổng. */
  floor: Floor;
  /** Bề rộng lối đi giữa. */
  passage: number;
}

/** Cổng hai tầng (仁王門 / 三門). Mặc định: cổng chùa Sakura 10,8 × 5,6 × 12,5 m, ba gian, đèn lồng 桜寺. */
export function romon(k: Kit, o: GateSpec = {}): Gatehouse {
  const { w = 10.8, d = 5.6, h = 12.5, bays = 3, base = 0.5, skirt = true, nio = true, bronze = true, sandals = false, plaque: name = '桜寺', color = INK.shu, tile = INK.tile, lite = false } = o;
  const lantern = o.lantern === undefined ? { dia: 1.8, h: 2.4, text: '桜寺', back: '桜寺' } : o.lantern;
  const wide = bays === 5 ? 1.18 : 1; // cổng lớn dùng ngói và rui thưa hơn một chút để giữ số tam giác
  const p = new Pen(k), s = h / 12.5, r = 0.2 * s, H = h - base, Y = (f: number) => base + H * f;
  const frac = bays === 5 ? [-0.5, -0.3175, -0.1125, 0.1125, 0.3175, 0.5] : [-0.5, -0.195, 0.195, 0.5], xs = frac.map((v) => v * w), zs = [-d / 2, 0, d / 2];
  const mid = (xs.length - 1) / 2, cx = xs[Math.ceil(mid)];
  const open = (i: number) => (bays === 5 ? i >= 1 && i <= 3 : i === 1); // các gian có lối đi

  const floor = base > 0.04 ? terrace(p, w + 2.2 * s, d + 2.2 * s, base, { steps: { w: w + 2.2 * s, n: Math.max(1, Math.round(base / 0.17)), sides: [0, 2] }, pave: 1.3 * s }) : () => 0;

  // ——— Tầng dưới ———
  const y1 = Y(skirt ? 0.4 : 0.46), ov1 = 1.65 * s, reach1 = 0.55 * s, w2 = w * 0.89, d2 = d - (w - w2);
  const colTop = y1 - 1.28 * s, headY = colTop - 0.34 * s;
  const R1 = skirt ? roof(p, { kind: 'skirt', w: w + ov1 * 2, d: d + ov1 * 2, y: y1, h: 1.0 * s, run: ov1 + (w - w2) / 2 + 0.06, body: { w, d }, reach: reach1, lift: 0.38 * s, sag: 0.35, s, trim: color, tile, rafter: (lite ? 0.55 : 0.36) * s * wide, pitch: (lite ? 0.55 : 0.4) * s * wide, rows: 3 }) : null;
  const flat: Roof = R1 ?? { purlin: () => y1 - 0.35 * s, top: () => y1 };
  bracketBand(p, flat, { xs, zs, y: colTop, s: s * 0.92, wood: color, steps: 1 }, reach1);
  for (const x of xs) for (const z of zs) if (z || Math.abs(x) > w * 0.49 || !open(xs.indexOf(x)) || !open(xs.indexOf(x) - 1)) column(p, color, x, z, base, colTop, r);
  for (const x of xs) if (!(Math.abs(x) > w * 0.49)) { p.bar(color, [x, headY, zs[0]], [x, headY, zs[2]], 0.2 * s, 0.3 * s, { skip: 'fb' }); }
  const beamX = (y: number, z: number, x0: number, x1: number, hh: number, dd = 0.22) => p.bar(color, [x0, y, z], [x1, y, z], dd * s, hh * s, { skip: 'fb' });
  for (const z of [zs[0], zs[2]]) {
    beamX(colTop - 0.16 * s, z, xs[0], xs[xs.length - 1], 0.3);
    beamX(headY - 0.24 * s, z, xs[0], xs[xs.length - 1], 0.14, 0.14);
    for (const x of xs) { const e = z > 0 ? 1 : -1; p.box(INK.gold, 0.2 * s, 0.2 * s, 0.03, x, colTop - 0.26 * s, z + e * (r + 0.005)); }
  }
  // Trần lối đi: xà ngang dọc trên nền ván
  const ceil = colTop + 0.04 * s;
  p.quad([xs[xs.length - 1], ceil, d / 2], [xs[0], ceil, d / 2], [xs[0], ceil, -d / 2], [xs[xs.length - 1], ceil, -d / 2], dim(color, 0.42));
  for (let i = 1; i < 6; i++) p.bar(dim(color, 0.6), [xs[0], ceil - 0.06 * s, -d / 2 + (i * d) / 6], [xs[xs.length - 1], ceil - 0.06 * s, -d / 2 + (i * d) / 6], 0.11 * s, 0.12 * s, { skip: 'fbt' });

  const wallY = base + 0.55 * s, panel = dim(color, 0.8);
  /** Tường ván dưới + trát trắng trên, dọc trục x, ở z, mặt về hướng `f`. */
  const wall = (x0: number, x1: number, z: number, f: 1 | -1, tone = 1) => p.turn([(x0 + x1) / 2, 0, z], [0, f > 0 ? 0 : Math.PI, 0], () => {
    const L = x1 - x0 - r * 1.6;
    p.quad([-L / 2, wallY, 0], [L / 2, wallY, 0], [L / 2, headY, 0], [-L / 2, headY, 0], [dim(INK.plaster, 0.86 * tone), dim(INK.plaster, 0.86 * tone), dim(INK.plaster, 0.98 * tone), dim(INK.plaster, 0.98 * tone)]);
    p.box(panel, L, 0.55 * s, 0.08, 0, base, 0.0, { skip: 'bd' });
    p.box(color, L, 0.16 * s, 0.2 * s, 0, wallY - 0.08 * s, 0, { skip: 'brl' });
    p.box(color, L, 0.14 * s, 0.16 * s, 0, lerp(wallY, headY, 0.62), 0, { skip: 'brl' });
  });
  for (const e of [-1, 1]) for (let i = 0; i < 2; i++) { // hông cổng
    const z0 = zs[i], z1 = zs[i + 1], zc = (z0 + z1) / 2;
    p.at(e * (w / 2), 0, zc, (e * Math.PI) / 2, () => { const L = z1 - z0; wallSide(L); });
  }
  function wallSide(L: number) {
    const l = L - r * 1.6;
    p.quad([-l / 2, wallY, 0], [l / 2, wallY, 0], [l / 2, colTop, 0], [-l / 2, colTop, 0], [dim(INK.plaster, 0.88), dim(INK.plaster, 0.88), C(INK.plaster), C(INK.plaster)]);
    p.quad([l / 2, base, -0.05], [-l / 2, base, -0.05], [-l / 2, colTop, -0.05], [l / 2, colTop, -0.05], dim(INK.plaster, 0.5));
    p.box(panel, l, 0.55 * s, 0.08, 0, base, 0, { skip: 'd' });
    for (const [y, hh] of [[wallY, 0.18], [lerp(wallY, headY, 0.55), 0.18], [headY, 0.2], [colTop - 0.14 * s, 0.24]]) p.box(color, L, hh * s, 0.2 * s, 0, y - (hh * s) / 2, 0, { skip: 'rl' });
  }

  for (let i = 0; i + 1 < xs.length; i++) {
    const x0 = xs[i], x1 = xs[i + 1], xc = (x0 + x1) / 2, bw = x1 - x0, side = Math.sign(xc);
    if (open(i)) continue;
    // Gian tượng: song gỗ, bệ và tượng hộ pháp hướng ra trước
    const inner = side < 0 ? x1 : x0;
    p.at(inner, 0, 0, (-side * Math.PI) / 2, () => { // vách giáp lối đi
      p.quad([-d / 2 + r, base, 0], [d / 2 - r, base, 0], [d / 2 - r, colTop, 0], [-d / 2 + r, colTop, 0], [dim(INK.plaster, 0.7), dim(INK.plaster, 0.7), dim(INK.plaster, 0.62), dim(INK.plaster, 0.62)]);
      p.quad([d / 2 - r, base, -0.06], [-d / 2 + r, base, -0.06], [-d / 2 + r, colTop, -0.06], [d / 2 - r, colTop, -0.06], dim('#6a4a38', 0.5));
      p.box(panel, d - r * 2, 0.6 * s, 0.07, 0, base, 0, { skip: 'bd' });
      for (const y of [wallY + 0.05 * s, lerp(wallY, headY, 0.62)]) p.box(color, d - r * 2, 0.17 * s, 0.17 * s, 0, y, 0, { skip: 'brl' });
      const leaf = Math.min((cx * 2) / 2 - r, d / 2 - r * 2.2); // cánh cửa mở áp vào vách, nửa sau
      door(p, leaf, headY - base - 0.35 * s, side < 0 ? d / 4 : -d / 4, base + 0.02, 0.13 * s, dim(color, 0.72), s);
    });
    wall(x0, x1, zs[0], -1);
    p.quad([x0 + r, base, 0.02], [x1 - r, base, 0.02], [x1 - r, colTop, 0.02], [x0 + r, colTop, 0.02], [dim('#8a6446', 0.8), dim('#8a6446', 0.8), dim('#8a6446', 0.5), dim('#8a6446', 0.5)]);
    if (nio) {
      p.box(panel, bw - r * 1.8, 0.4 * s, 0.12 * s, xc, base, d / 2, { skip: 'd' }); p.box(color, bw - r * 1.6, 0.16 * s, 0.24 * s, xc, base + 0.4 * s, d / 2, { skip: 'rl' });
      const n = Math.round((bw - r * 2) / (0.23 * s)), y0 = base + 0.56 * s;
      for (let j = 1; j < n; j++) p.box(color, 0.045 * s, headY - 0.3 * s - y0, 0.045 * s, x0 + r + ((bw - r * 2) * j) / n, y0, d / 2, { skip: 'btd' });
      p.box(color, bw - r * 2, 0.1 * s, 0.1 * s, xc, lerp(y0, headY, 0.52), d / 2, { skip: 'rl' });
      const gs = Math.min((headY - base - 0.35 * s) / 3.55, (bw - 0.4) / 2.35);
      p.at(xc, base, d * 0.22, 0, () => guardian(p, side > 0 ? 'agyo' : 'ungyo'), [side > 0 ? -gs : gs, gs, gs]);
      p.light(xc, base + 0.7 * s, d / 2 - 0.3 * s, 5 * s, 3.4);
    } else {
      wall(x0, x1, zs[2], 1); p.at(0, 0, d / 2, 0, () => renji(p, bw * 0.5, (headY - wallY) * 0.4, xc, lerp(wallY, headY, 0.18), 0.02, INK.green, color, s));
    }
    if (sandals) p.at(xc, lerp(base, headY, 0.6), -d / 2 - 0.3 * s, Math.PI, () => waraji(p, Math.min(4.5, 2.6 * s)));
    k.block(bw + r * 2, d + 0.3, xc, 0, h);
  }
  for (const x of xs) if (Math.abs(x) < w * 0.45 && bays === 5 && Math.abs(x) < xs[4] - 0.1) for (const z of zs) {
    if (!z) column(p, color, x, z, base, colTop, r);
    k.block(r * 2.4, r * 2.4, x, z, h);
  }

  if (lantern) {
    const top = colTop - 0.1 * s, yc = top - 0.28 * s - lantern.h / 2;
    chochin(p, 0, yc, d * 0.2, { ...lantern, dragon: true });
    p.bar(color, [-cx, top, d * 0.2], [cx, top, d * 0.2], 0.3 * s, 0.34 * s, { skip: 'fb' });
    p.tube(INK.gold, [0, yc + lantern.h / 2, d * 0.2], [0, top - 0.1 * s, d * 0.2], 0.09 * s, 0.09 * s, 8, '');
    if (bronze) for (const e of [-1, 1]) p.at(e * (cx - (bays === 5 ? -cx : 0.62 * s)), headY - 0.35 * s, bays === 5 ? d * 0.2 : d / 2 + 0.55 * s, 0, () => tsuridoro(p), s * 1.15);
  } else for (const x of bays === 5 ? [0, (xs[3] + xs[4]) / 2, -(xs[3] + xs[4]) / 2] : [0]) p.at(x, headY - 0.3 * s, d * 0.32, 0, () => tsuridoro(p), s * 1.1);

  // ——— Tầng trên ———
  const y2 = Y(0.72), sk = R1 ? R1.top(0, d2 / 2 + 0.02) : y1, deck = Math.max(sk + 0.22 * s, Y(0.5)), ov2 = 2.0 * s, reach2 = 0.85 * s;
  const xs2 = frac.map((v) => v * w2), zs2 = [-d2 / 2, 0, d2 / 2], r2 = r * 0.82, bal = 0.78 * s, up = y2 - 1.5 * s;
  for (const side of [0, 1, 2, 3]) { // ban công và đấu củng đỡ dưới
    const A = (side % 2 ? d2 : w2) / 2, O = (side % 2 ? w2 : d2) / 2, yaw = (side * Math.PI) / 2, n = side % 2 ? 2 : bays * 2 - 1;
    p.turn([0, 0, 0], [0, yaw, 0], () => {
      p.quad([-A, sk - 0.4 * s, O], [A, sk - 0.4 * s, O], [A, deck, O], [-A, deck, O], dim(INK.plaster, 0.85));
      for (let i = 0; i <= n; i++) {
        const x = lerp(-A, A, i / n);
        p.box(color, 0.14 * s, 0.16 * s, bal * 0.9, x, deck - 0.28 * s, O + bal * 0.45, { skip: 't', front: INK.cap });
        p.box(color, 0.5 * s, 0.1 * s, 0.13 * s, x, deck - 0.12 * s - 0.06 * s, O + bal * 0.7, { skip: 't' });
      }
      p.box(color, (A + bal) * 2, 0.12 * s, bal, 0, deck - 0.1 * s, O + bal / 2, { top: INK.wood });
      p.box(INK.cap, (A + bal) * 2 + 0.02, 0.05 * s, 0.02, 0, deck - 0.07 * s, O + bal + 0.011, { skip: 'b' });
      p.at(0, deck + 0.02 * s, O + bal - 0.12 * s, 0, () => koran(p, (A + bal - 0.12 * s) * 2, 0.62 * s, color, { ends: 'cross', gap: 1.4 * s }));
      p.quad([-A, deck, O], [A, deck, O], [A, up, O], [-A, up, O], [dim(INK.plaster, 0.9), dim(INK.plaster, 0.9), C(INK.plaster), C(INK.plaster)]);
      for (const [y, hh] of [[deck + 0.12 * s, 0.2], [deck + (up - deck) * 0.2, 0.12], [up - 0.34 * s, 0.14], [up - 0.1 * s, 0.22]]) p.box(color, A * 2, hh * s, 0.16 * s, 0, y - (hh * s) / 2, O, { skip: 'brl' });
    });
  }
  xs2.forEach((x) => zs2.forEach((z) => { if (z || Math.abs(x) > w2 * 0.49) column(p, color, x, z, deck, up, r2, false); }));
  const yw = deck + (up - deck) * 0.26, hw = up - 0.44 * s - yw;
  for (let i = 0; i + 1 < xs2.length; i++) {
    const xc = (xs2[i] + xs2[i + 1]) / 2, bw = xs2[i + 1] - xs2[i] - r2 * 2.4;
    for (const f of [1, -1]) p.at(0, 0, 0, f > 0 ? 0 : Math.PI, () => {
      if (open(i)) for (const e of [-1, 1]) door(p, bw / 2 - 0.02, up - 0.45 * s - deck - 0.2 * s, xc + (e * bw) / 4, deck + 0.2 * s, d2 / 2 + 0.05 * s, dim(color, 0.78), s * 0.62, 0);
      else renji(p, bw * 0.62, hw, xc, yw, d2 / 2 + 0.02, INK.green, color, s * 0.8);
    });
  }
  for (const e of [-1, 1]) for (const z of [-1, 1]) p.at(0, 0, (z * d2) / 4, (e * Math.PI) / 2, () => renji(p, d2 * 0.22, hw, 0, yw, w2 / 2 + 0.02, INK.green, color, s * 0.8));
  const R2 = roof(p, { w: w2 + ov2 * 2, d: d2 + ov2 * 2, y: y2, h: h - y2 - 0.75 * s, ridge: w2 + 0.3 * s, body: { w: w2, d: d2 }, reach: reach2, lift: 0.52 * s, sag: 0.55, s, trim: color, tile, rafter: (lite ? 0.5 : 0.32) * s * wide, pitch: (lite ? 0.55 : 0.4) * s * wide, rows: lite || bays === 5 ? 6 : 7 });
  bracketBand(p, R2, { xs: xs2, zs: zs2, y: up, s: s * 0.86, wood: color, steps: 2, between: !lite }, reach2);
  if (name) p.turn([0, lerp(deck, y2, 0.52), d2 / 2 + 0.74 * s], [0.24, 0, 0], () => plaque(p, name, 0.86 * s, (name.length > 2 ? 1.75 : 1.36) * s, { frame: color }));

  // ——— Đèn đêm hắt lên cổng ———
  for (const f of [1, -1]) {
    for (const x of [-0.36, 0.36]) p.light(x * w, base + 0.3, f * (d / 2 + 3.0 * s), 9.5 * s, 2.1);
    for (const x of [-0.3, 0, 0.3]) p.light(x * w, deck + 0.35 * s, f * (d2 / 2 + 1.5 * s), 5.2 * s, 2.0);
    p.light(0, base + 1.0 * s, f * d * 0.35, 5.5 * s, 1.6);
  }
  for (const e of [-1, 1]) { p.light(e * (w2 / 2 + 1.5 * s), deck + 0.35 * s, 0, 5 * s, 1.8); p.light(e * (w / 2 + 2.6 * s), base + 0.4, 0, 8 * s, 1.6); }
  for (const f of [1, -1]) { p.pool(0, f * (d / 2 + 3.4 * s), 6.5 * s, 0.6); for (const x of [-0.36, 0.36]) p.pool(x * w, f * (d / 2 + 2.8 * s), 4.6 * s, 0.42); }
  return { floor, passage: cx * 2 - r * 2 };
}
/** Tam môn 三解脱門 của Zōjō-ji: 21,05 × 9,72 × 21 m, năm gian, ba lối đi. */
export const sangedatsumon = (k: Kit, o: GateSpec = {}) => romon(k, { w: 21.05, d: 9.72, h: 21, bays: 5, base: 0.9, nio: false, lantern: null, plaque: null, color: '#b5452f', tile: '#5a5f66', ...o });
/** Bảo tàng môn 宝蔵門 của Sensō-ji: 21 × 8 × 22,7 m, đèn 小舟町, dép rơm ở mặt sau. */
export const hozomon = (k: Kit, o: GateSpec = {}) => romon(k, { w: 21, d: 8.6, h: 22.7, bays: 5, base: 0.3, sandals: true, lantern: { dia: 2.7, h: 3.75, text: '小舟町', back: '小舟町' }, plaque: '浅草寺', color: '#ba4530', tile: '#6e7a80', ...o });

/** Đèn đồng treo sáu cạnh, đỉnh tại gốc, treo xuống dưới. */
function tsuridoro(p: Pen) {
  const b = INK.bronze;
  p.tube(b, [0, 0.4, 0], [0, 0, 0], 0.02, 0.02, 5, '');
  p.lathe([dim(b, 0.8), b, INK.gold], [[0.34, -0.22], [0.36, -0.18], [0.12, -0.02], [0, 0.04]], 6);
  p.glowing([2.6, 1.7, 0.8], () => p.lathe('#ffd98a', [[0.2, -0.62], [0.22, -0.22]], 6, 0, 0, 0, Math.PI / 6));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    p.tube(b, [Math.sin(a) * 0.23, -0.64, Math.cos(a) * 0.23], [Math.sin(a) * 0.24, -0.2, Math.cos(a) * 0.24], 0.025, 0.025, 4, '');
  }
  p.lathe([b, INK.gold, b], [[0.06, -0.8], [0.2, -0.72], [0.3, -0.68], [0.24, -0.62]], 6);
  p.light(0, -0.42, 0, 3, 1.2); p.halo(0, -0.42, 0, 1.6);
}

export interface KaminarimonSpec { lantern?: Partial<LanternSpec>; name?: string; lite?: boolean }
/** 雷門: 11,4 × 11,7 m, tám cột, mái hai dốc, đèn đỏ 3,9 × 3,3 m; thần Gió bên phải, thần Sấm bên trái khi nhìn từ phố. */
export function kaminarimon(k: Kit, o: KaminarimonSpec = {}): Gatehouse {
  const p = new Pen(k), W = 11.4, D = 5.2, H = 11.7, base = 0.16, color = '#c1452f', r = 0.27, s = 1.12;
  const xs = [-W / 2 + 0.3, -2.75, 2.75, W / 2 - 0.3], zs = [-D / 2, 0, D / 2], eave = 8.15, colTop = 6.55, lite = o.lite ?? false;
  const floor = terrace(p, W + 1.4, D + 2.4, base, { pave: 1.4 });
  const body = { w: xs[3] * 2, d: D };
  const R = roof(p, { kind: 'kirizuma', w: body.w + 3.2, d: D + 4.6, y: eave, h: H - eave - 0.9, body, reach: 0.95, lift: 0.5, sag: 0.45, s, trim: color, tile: '#5b6468', rafter: (lite ? 0.5 : 0.34), pitch: lite ? 0.55 : 0.4, rows: lite ? 6 : 9 });
  bracketBand(p, R, { xs, zs, y: colTop, s: 0.95, wood: color, steps: 2, sides: [0, 2] }, 0.95);
  for (const x of xs) for (const z of zs) { column(p, color, x, z, base, colTop, r); if (Math.abs(x) < 3) k.block(0.6, 0.6, x, z, H); }
  const beam = (y: number, z: number, hh: number, dd: number) => p.bar(color, [xs[0] - 0.35, y, z], [xs[3] + 0.35, y, z], dd, hh, { front: INK.cap });
  for (const z of [zs[0], zs[2]]) {
    beam(colTop - 0.2, z, 0.42, 0.3);
    beam(colTop - 0.78, z, 0.24, 0.2);
    for (const x of xs) p.box(INK.gold, 0.26, 0.26, 0.03, x, colTop - 0.33, z + Math.sign(z) * (r + 0.01));
  }
  for (const e of [-1, 1]) { // đầu hồi thân cổng: tường ván đỏ và trát trắng
    p.at(e * xs[3], 0, 0, (e * Math.PI) / 2, () => {
      p.box(dim(color, 0.8), D, 0.8, 0.12, 0, base, 0, { skip: 'd' });
      p.quad([-D / 2, base + 0.8, 0.02], [D / 2, base + 0.8, 0.02], [D / 2, eave - 0.4, 0.02], [-D / 2, eave - 0.4, 0.02], [dim(INK.plaster, 0.86), dim(INK.plaster, 0.86), C(INK.plaster), C(INK.plaster)]);
      p.quad([D / 2, base, -0.05], [-D / 2, base, -0.05], [-D / 2, colTop, -0.05], [D / 2, colTop, -0.05], dim('#6a4a38', 0.6));
      for (const y of [base + 0.8, 2.9, 4.6, colTop - 0.78, colTop - 0.2, colTop + 0.75]) p.box(color, D + 0.1, 0.24, 0.26, 0, y - 0.12, 0, { skip: 'rl' });
    });
  }
  const ceil = colTop + 0.02;
  p.quad([xs[3], ceil, D / 2], [xs[0], ceil, D / 2], [xs[0], ceil, -D / 2], [xs[3], ceil, -D / 2], dim(color, 0.45));
  for (let i = -4; i <= 4; i++) p.bar(dim(color, 0.62), [i * 0.62, ceil - 0.05, -D / 2], [i * 0.62, ceil - 0.05, D / 2], 0.1, 0.1, { skip: 'fbt' });
  for (let i = 1; i < 6; i++) p.bar(dim(color, 0.66), [-2.75, ceil - 0.06, -D / 2 + (i * D) / 6], [2.75, ceil - 0.06, -D / 2 + (i * D) / 6], 0.12, 0.13, { skip: 'fbt' });
  // Hai gian thần
  for (const e of [-1, 1]) {
    const xi = e * 2.75, xo = e * xs[3], xc = (xi + xo) / 2, bw = Math.abs(xo - xi) - r * 2;
    p.at(xi, 0, 0, (-e * Math.PI) / 2, () => {
      p.quad([-D / 2, base, 0], [D / 2, base, 0], [D / 2, colTop, 0], [-D / 2, colTop, 0], [dim(color, 0.6), dim(color, 0.6), dim(color, 0.5), dim(color, 0.5)]);
      p.quad([D / 2, base, -0.05], [-D / 2, base, -0.05], [-D / 2, colTop, -0.05], [D / 2, colTop, -0.05], dim('#6a4a38', 0.55));
      for (const y of [0.95, 2.6, 4.2]) p.box(color, D, 0.2, 0.2, 0, y, 0, { skip: 'brl' });
    });
    for (const f of [1, -1]) p.at(xc, 0, 0, f > 0 ? 0 : Math.PI, () => {
      p.quad([-bw / 2, base, 0.03], [bw / 2, base, 0.03], [bw / 2, colTop, 0.03], [-bw / 2, colTop, 0.03], [dim('#7a5a3a', 0.8), dim('#7a5a3a', 0.8), dim('#5a3d2e', 0.6), dim('#5a3d2e', 0.6)]);
      p.box(dim(color, 0.85), bw + 0.1, 0.75, 0.16, 0, base, D / 2, { skip: 'd' }); p.box(color, bw + 0.2, 0.16, 0.34, 0, base + 0.75, D / 2);
      const n = 11; for (let i = 1; i < n; i++) p.box(color, 0.05, 2.9, 0.05, -bw / 2 + (bw * i) / n, base + 0.91, D / 2, { skip: 'btd' });
      for (const y of [base + 2.3, base + 3.8]) p.box(color, bw, 0.16, 0.16, 0, y, D / 2, { skip: 'rl' });
      p.quad([-bw / 2, base + 3.96, D / 2 - 0.02], [bw / 2, base + 3.96, D / 2 - 0.02], [bw / 2, colTop - 0.88, D / 2 - 0.02], [-bw / 2, colTop - 0.88, D / 2 - 0.02], dim(INK.plaster, 0.95));
      if (f > 0) { p.at(0, base, D * 0.24, 0, () => guardian(p, e > 0 ? 'fujin' : 'raijin'), 1.02); p.light(0, base + 0.8, D / 2 - 0.35, 5, 2.8); p.turn([0, base + 4.55, D / 2 + 0.06], [0, 0, 0], () => plaque(p, e > 0 ? '風神' : '雷神', 1.5, 0.62, { bg: '#f1e6cf', fg: '#211a17', frame: color })); } else {
        p.at(0, base, D * 0.24, 0, () => guardian(p, e > 0 ? 'agyo' : 'ungyo'), 0.94);
        p.light(0, base + 0.8, D / 2 - 0.35, 5, 2.2);
      }
    });
    k.block(Math.abs(xo - xi) + 0.5, D + 0.3, xc, 0, H);
  }
  // Đèn lồng khổng lồ
  const L = { dia: 3.3, h: 3.9, text: '雷門', back: '風雷神門', ...o.lantern }, yc = base + 2.3 + L.h / 2;
  chochin(p, 0, yc, 0, { ...L, dragon: true, power: 2.2 });
  p.bar(color, [-2.75, colTop - 0.05, 0], [2.75, colTop - 0.05, 0], 0.42, 0.44, { skip: 'fb' });
  for (const [r0, c] of [[0.34, INK.gold], [0.24, INK.black]] as const) p.tube(c, [0, yc + L.h / 2 - 0.02, 0], [0, yc + L.h / 2 + r0, 0], r0, r0, 12, 'b');
  for (const e of [-1, 1]) for (const f of [-1, 1]) chochin(p, e * 4.2, 5.55, f * (D / 2 + 0.85), { dia: 0.95, h: 1.15, text: o.name ?? '浅草', paper: '#c8321f', ink: '#17110f', power: 2.4 });
  p.turn([0, colTop + 0.62, D / 2 + 1.15], [0.2, 0, 0], () => plaque(p, '金龍山', 2.5, 0.95, { vertical: false, bg: '#26303e', frame: INK.gold }));
  for (const f of [1, -1]) {
    for (const x of [-4.4, 4.4]) p.light(x, base + 0.3, f * (D / 2 + 2.6), 9.5, 2.2);
    for (const x of [-3, 0, 3]) p.light(x, colTop - 0.6, f * (D / 2 + 1.7), 4.6, 1.8);
  }
  for (const e of [-1, 1]) p.light(e * (W / 2 + 2), 0.6, 0, 8, 1.6);
  for (const f of [1, -1]) { p.pool(0, f * (D / 2 + 2.6), 6.5, 0.7); for (const x of [-4.4, 4.4]) p.pool(x, f * (D / 2 + 2.6), 4.4, 0.42); }
  return { floor, passage: 5 };
}

// ——— Chính điện ———
export interface HallSpec {
  /** Thân nhà tính tới tâm cột ngoài, tổng chiều cao, cao độ sàn. */
  w?: number; d?: number; h?: number; floor?: number;
  bays?: number;
  /** Số gian mở giữa mặt tiền, nhìn vào trong điện. */
  open?: number;
  /** Cao độ mép mái, tính theo tỉ lệ từ sàn lên nóc (mặc định 0,385). */
  eave?: number;
  /** Độ vươn của mái. */
  over?: number;
  /** wood: sàn gỗ trên cột, thềm gỗ. stone: nền đá cao, thềm đá rộng. */
  base?: 'wood' | 'stone';
  /** Hiên che bậc thềm (向拝): độ chìa ra trước mép mái. 0 = không có. */
  kohai?: number;
  steps?: number;
  /** Cỡ chi tiết; mặc định tính theo chiều cao. */
  s?: number;
  wood?: Color; door?: Color; tile?: Color; plaster?: Color;
  curtain?: 'goshiki' | 'purple' | null;
  lantern?: LanternSpec | null;
  plaque?: string | null;
  lite?: boolean;
}
export interface Hall {
  /** Cao độ thềm, hiên theo toạ độ của điện. */
  floor: Floor;
  /** z của chân bậc thềm, của hòm công đức và của mặt cửa. */
  foot: number; box: number; door: number;
}

const crestPaint = (bg: string, fg: string): Paint => (c, w, h) => {
  c.fillStyle = bg; c.fillRect(-PAD, -PAD, w + PAD * 2, h + PAD * 2);
  const n = Math.max(1, Math.round(w / h)); // huy hiệu hoa anh đào năm cánh
  for (let i = 0; i < n; i++) {
    c.save(); c.translate((w * (i + 0.5)) / n, h * 0.42); const R = h * 0.26;
    c.strokeStyle = fg; c.lineWidth = R * 0.14; c.beginPath(); c.arc(0, 0, R * 1.12, 0, 7); c.stroke();
    c.fillStyle = fg;
    for (let j = 0; j < 5; j++) {
      c.save();
      c.rotate((j / 5) * Math.PI * 2);
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(-R * 0.62, -R * 0.35, -R * 0.4, -R * 0.95, -R * 0.12, -R * 0.92);
      c.lineTo(0, -R * 0.78);
      c.lineTo(R * 0.12, -R * 0.92);
      c.bezierCurveTo(R * 0.4, -R * 0.95, R * 0.62, -R * 0.35, 0, 0);
      c.fill();
      c.restore();
    }
    c.fillStyle = bg; c.beginPath(); c.arc(0, 0, R * 0.17, 0, 7); c.fill(); c.restore();
  }
  c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(-PAD, h * 0.965, w + 8, h * 0.02);
};
const GOSHIKI = ['#5b3a78', '#f1ece0', '#c8402f', '#e0ad3d', '#3f7d56'];
const goshikiPaint: Paint = (c, w, h) => { for (let i = 0; i < 5; i++) { c.fillStyle = GOSHIKI[i]; c.fillRect((i * w) / 5 - (i ? 0 : PAD), -PAD, w / 5 + PAD + 1, h + 8); } };
/** Màn vải vén thành múi, treo tại mép trên (x0..x1, y, z). */
function curtain(p: Pen, x0: number, x1: number, y: number, z: number, h: number, kind: 'goshiki' | 'purple') {
  const L = x1 - x0, n = Math.max(1, Math.round(L / (h * 3.1))), w = L / n;
  const cell = kind === 'purple' ? p.cell('curtain-purple', 384, 128, crestPaint('#5b3a78', '#f1ece0')) : p.cell('curtain-goshiki', 320, 64, goshikiPaint);
  for (let i = 0; i < n; i++) {
    const a = x0 + i * w;
    p.sheet(cell, (u, v) => {
      const drape = 1 - 0.42 * Math.pow(Math.abs(Math.cos(u * Math.PI)), 3.2);
      return [a + u * w, y - v * h * drape, z + Math.sin(u * Math.PI * 10 + i) * 0.05 * h * (0.3 + v)];
    }, 18, 3, { sway: (_u, v) => v * 0.045 * h });
    for (const e of i === n - 1 ? [0, 1] : [0]) {
      p.tube('#c8402f', [a + e * w, y, z + 0.05], [a + e * w, y - h * 0.62, z + 0.06], 0.022 * h, 0.022 * h, 5, '');
      p.tube('#c8402f', [a + e * w, y - h * 0.62, z + 0.06], [a + e * w, y - h * 0.86, z + 0.06], 0.03 * h, 0.055 * h, 6, 'b');
    }
  }
  p.tube(INK.black, [x0, y, z], [x1, y, z], 0.025, 0.025, 5, '');
}

/** Tranh bình phong: vàng lá, thân anh đào già và mây. */
const screenPaint: Paint = (c, w, h) => {
  const r = rng(77), q = 32;
  for (let y = 0; y < h; y += q) for (let x = 0; x < w; x += q) { const v = r() * 26; c.fillStyle = `rgb(${206 + v},${150 + v},${62 + v * 0.8})`; c.fillRect(x - PAD, y - PAD, q + PAD, q + PAD); }
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [x, y, s] of [[90, 60, 1], [380, 30, 1.3], [760, 70, 1.1], [960, 36, 0.9]]) for (let i = 0; i < 4; i++) {
    c.fillStyle = 'rgba(247,226,168,.55)';
    c.beginPath();
    c.ellipse(x + i * 34 * s, y + (i % 2) * 9, 40 * s, 11 * s, 0, 0, 7);
    c.fill();
  }
  const limb = (x: number, y: number, a: number, l: number, t: number, n: number) => {
    const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l;
    c.strokeStyle = '#4a3128';
    c.lineWidth = t;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo((x + x2) / 2 + (r() - 0.5) * l * 0.4, (y + y2) / 2 + (r() - 0.5) * l * 0.4, x2, y2);
    c.stroke();
    if (n > 0) for (let i = 0; i < 3; i++) limb(x2, y2, a + (r() - 0.5) * 1.7, l * (0.55 + r() * 0.3), t * 0.6, n - 1);
    else for (let i = 0; i < 7; i++) {
      c.fillStyle = ['#f7dbe2', '#f0b7c4', '#fff4f2'][i % 3];
      c.beginPath();
      c.arc(x2 + (r() - 0.5) * 46, y2 + (r() - 0.5) * 34, 5 + r() * 6, 0, 7);
      c.fill();
    }
  };
  limb(150, h + 10, -1.2, 120, 26, 3); limb(880, h + 10, -1.95, 125, 28, 3);
  c.fillStyle = 'rgba(70,104,72,.9)'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(300 + i * 52, h + 6, 46, 20 + r() * 20, 0, 0, 7); c.fill(); }
};

/** Tượng Phật ngồi thếp vàng trên toà sen, cao khoảng 2,1 m kể cả hào quang. */
function buddha(p: Pen) {
  const g = '#d6a34c', d = '#a8762e';
  p.lathe([d, g, d], [[0.62, 0], [0.66, 0.12], [0.5, 0.2], [0.42, 0.3]], 12);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    p.turn([Math.sin(a) * 0.56, 0.36, Math.cos(a) * 0.56], [0.5, a, 0], () => p.ball(i % 2 ? g : '#e6c063', 0, 0, 0, 0.13, 0.17, 0.05, 0));
  }
  p.ball(g, 0, 0.55, 0.06, 0.62, 0.17, 0.42); p.ball(g, 0, 0.92, -0.02, 0.33, 0.42, 0.24); p.ball(g, 0, 1.16, 0, 0.38, 0.14, 0.2); p.ball(d, 0, 0.66, 0.34, 0.2, 0.08, 0.12, 0);
  for (const e of [-1, 1]) { p.tube(g, [e * 0.36, 1.14, 0], [e * 0.44, 0.8, 0.14], 0.11, 0.1, 6, ''); p.tube(g, [e * 0.44, 0.8, 0.14], [e * 0.14, 0.68, 0.38], 0.1, 0.06, 6, ''); }
  p.ball(g, 0, 1.48, 0.02, 0.17, 0.2, 0.18); p.ball('#3a3226', 0, 1.55, -0.01, 0.178, 0.17, 0.18); p.ball('#3a3226', 0, 1.74, -0.01, 0.08, 0.08, 0.08, 0);
  const halo = (r: number, c: Color) => p.slab(c, Array.from({ length: 21 }, (_, i): [number, number] => {
    const a = (i / 20) * Math.PI * 2;
    return [Math.sin(a) * r * 0.62, 1.12 + Math.cos(a) * r * (Math.cos(a) > 0 ? 1.12 : 0.85)];
  }), 0.03);
  p.at(0, 0, -0.32, 0, () => halo(1.0, '#c2902f')); p.at(0, 0, -0.29, 0, () => halo(0.86, '#8e3b22')); p.at(0, 0, -0.26, 0, () => halo(0.7, '#e0b750'));
}

/** Gian thờ nhìn thấy qua cửa mở: rộng `w`, cao `h`, sâu `d`, mặt cửa ở z = 0, sàn y = 0. */
function sanctuary(p: Pen, w: number, h: number, d: number, s: number) {
  const X = w / 2, wood = '#4a2c22', gold = '#c99a3c', n = Math.max(4, Math.round(w / (1.5 * s)));
  planks(p, w, d, 0.01, -d / 2, '#8d6a48');
  p.quad([X, h, 0], [-X, h, 0], [-X, h, -d], [X, h, -d], dim('#3a241c', 0.8));
  // Vách sau: bình phong dát vàng vẽ cành anh đào, chia tấm bằng khung sơn đen
  p.sheet(p.cell('kinbyobu', 1024, 320, screenPaint), (u, v) => [(u - 0.5) * w, h * (1 - v), -d], n, 2, { color: dim('#ffffff', 0.72) });
  for (let i = 0; i <= n; i++) p.box(INK.black, 0.07 * s, h, 0.05 * s, -X + (i * w) / n, 0, -d + 0.03 * s, { skip: 'btd' });
  p.box(INK.black, w, 0.12 * s, 0.06 * s, 0, 0, -d + 0.03 * s, { skip: 'brl' });
  for (const e of [-1, 1]) {
    const a: P3 = [e * X, 0, 0], b: P3 = [e * X, 0, -d], u = (q: P3): P3 => [q[0], h, q[2]], c = dim('#7a4a30', 0.7);
    if (e < 0) p.quad(a, b, u(b), u(a), c); else p.quad(b, a, u(a), u(b), c);
    p.sheet(p.cell('kinbyobu', 1024, 320, screenPaint), (q, v) => [e * (X - 0.03), h * (0.12 + 0.62 * (1 - v)), e < 0 ? -d * (0.06 + q * 0.88) : -d * (0.94 - q * 0.88)], 3, 1, { color: dim('#ffffff', 0.5) });
    p.tube('#7e2c22', [e * X * 0.42, 0, -d * 0.62], [e * X * 0.42, h, -d * 0.62], 0.17 * s, 0.17 * s, 10, '');
    for (const y of [0.16, 0.8]) p.tube(gold, [e * X * 0.42, h * y, -d * 0.62], [e * X * 0.42, h * y + 0.14 * s, -d * 0.62], 0.185 * s, 0.185 * s, 10, 'ab');
  }
  p.box('#7e2c22', w, 0.26 * s, 0.2 * s, 0, h * 0.86, -d * 0.62, { skip: 'rl' });
  // Bệ thờ và tượng
  const aw = Math.min(w * 0.5, 4.6 * s), z = -d * 0.74;
  p.box(wood, aw, 0.5 * s, 1.5 * s, 0, 0, z, { skip: 'd' }); p.box(gold, aw + 0.1, 0.07 * s, 1.56 * s, 0, 0.5 * s, z);
  p.box('#7e2c22', aw * 0.56, 0.34 * s, 1.1 * s, 0, 0.57 * s, z, { skip: 'd' }); p.box(gold, aw * 0.58, 0.05 * s, 1.14 * s, 0, 0.91 * s, z);
  p.at(0, 0.96 * s, z, 0, () => buddha(p), Math.min(s * 0.92, (h - 1.0 * s) / 2.35));
  // Bàn cúng phía trước, nến, hoa sen vàng
  p.box(wood, aw * 0.72, 0.62 * s, 0.5 * s, 0, 0, z + 1.35 * s, { skip: 'd' });
  p.box('#a5342a', aw * 0.5, 0.45 * s, 0.03, 0, 0.17 * s, z + 1.62 * s);
  p.box(gold, aw * 0.74, 0.05 * s, 0.54 * s, 0, 0.62 * s, z + 1.35 * s);
  for (const e of [-1, 1]) {
    const x = e * aw * 0.29, y = 0.67 * s, zz = z + 1.35 * s;
    p.lathe(gold, [[0.1 * s, 0], [0.03 * s, 0.08 * s], [0.03 * s, 0.3 * s], [0.08 * s, 0.34 * s]], 6, x, y, zz);
    p.tube('#f4ebdd', [x, y + 0.34 * s, zz], [x, y + 0.6 * s, zz], 0.028 * s, 0.028 * s, 5, 'b');
    p.glowing([5, 3.4, 1.4], () => p.ball('#ffd27a', x, y + 0.67 * s, zz, 0.028 * s, 0.07 * s, 0.028 * s, 0)); p.light(x, y + 0.75 * s, zz + 0.1, 3.4 * s, 0.9);
    p.lathe([gold, dim(gold, 0.7), gold], [[0.09 * s, 0], [0.15 * s, 0.22 * s], [0.07 * s, 0.4 * s], [0.12 * s, 0.46 * s]], 8, e * aw * 0.42, 0.57 * s, z + 0.35 * s);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.25, q: P3 = [e * aw * 0.42 + Math.sin(a) * 0.2 * s, (1.35 + 0.22 * (i % 3)) * s, z + 0.35 * s + Math.cos(a) * 0.14 * s];
      p.tube(gold, [e * aw * 0.42, 1.0 * s, z + 0.35 * s], q, 0.012 * s, 0.012 * s, 4, '');
      p.ball(i % 2 ? '#e8a9b4' : '#f2dfb0', q[0], q[1], q[2], 0.085 * s, 0.1 * s, 0.085 * s, 0);
    }
    p.at(e * aw * 0.36, h * 0.92, z + 1.5 * s, 0, () => tsuridoro(p), s * 0.9);
  }
  // Bảo cái và chuỗi anh lạc vàng rủ xuống
  p.lathe([gold, dim('#a5342a', 0.9), gold], [[0.62 * s, 0], [0.66 * s, 0.1 * s], [0.4 * s, 0.24 * s], [0.12 * s, 0.4 * s]], 8, 0, h - 0.62 * s, z + 0.1 * s);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    p.box(i % 2 ? gold : '#e6c063', 0.05 * s, (i % 2 ? 0.34 : 0.22) * s, 0.02, Math.sin(a) * 0.62 * s, h - (0.62 + (i % 2 ? 0.34 : 0.22)) * s, z + 0.1 * s + Math.cos(a) * 0.62 * s);
  }
  p.light(0, h * 0.72, -d * 0.25, d * 2.1, 2.2); p.light(0, h * 0.5, -d * 0.42, d * 1.2, 1.1); for (const e of [-1, 1]) p.light(e * X * 0.62, h * 0.6, -d * 0.35, d * 1.4, 1.8);
}

function saisenBox(p: Pen, w: number) {
  const h = w * 0.33, d = w * 0.38, c = '#6a4732';
  p.box(c, w * 0.94, h, d * 0.9, 0, 0, 0, { skip: 'd', taper: 1.06, to: '#7d5740' });
  p.box('#54392b', w * 1.0, h * 0.13, d * 0.98, 0, 0, 0);
  p.box('#54392b', w * 1.05, h * 0.12, d * 1.04, 0, h * 0.92, 0, { top: '#2a1c17' });
  for (let i = 0; i < 13; i++) p.box('#8a6247', w * 0.035, h * 0.07, d * 0.92, -w * 0.47 + (i * w * 0.94) / 12, h * 1.04, 0, { skip: 'd' });
  for (const e of [-1, 1]) { p.box(INK.gold, w * 0.05, h * 0.16, 0.012, e * w * 0.48, h * 0.9, d * 0.525); p.box(INK.gold, w * 0.05, h * 0.16, 0.012, e * w * 0.475, 0, d * 0.5); }
  p.board(p.cell('saisen', 256, 96, (c2, a, b) => {
    c2.fillStyle = '#6f4b35';
    c2.fillRect(-PAD, -PAD, a + 8, b + 8);
    glyphs(c2, '浄財', a * 0.05, b * 0.05, a * 0.9, b * 0.9, { fg: '#e6c26a' });
  }, '浄財'), w * 0.42, h * 0.56, 0, h * 0.53, d * 0.49 + 0.012, [0.5, 0.36, 0.2]);
}

/** Mái hiên che thềm, nối êm vào mái chính. */
function canopy(p: Pen, o: { w: number; z0: number; z1: number; y0: number; y1: number; s: number; pitch: number; trim: Color; tile: Color; lift: number; /** z của mép mái chính. */ eave: number; /** Mặt mái chính, để ván hai bên chạm đúng mái. */ main: (x: number, z: number) => number }) {
  const { w, z0, z1, y0, y1, s, trim, tile, lift } = o, A = w / 2, rows = Math.max(5, Math.round((z0 - z1) / (0.62 * s))), n = Math.round(w / o.pitch), pt = w / n, rib = 0.2 * pt, hi = 0.27 * pt;
  const Y = (x: number, t: number) => lerp(y0, y1, 0.45 * t + 0.55 * t * t) + lift * Math.pow(Math.abs(x) / A, 4) * Math.pow(1 - t, 2) * 0.9;
  const P = (x: number, t: number, up = 0): P3 => [x, Y(x, t) + up, lerp(z0, z1, t)];
  const line: [number, number][] = [[-A, 0]];
  for (let i = 0; i < n; i++) {
    const c = -A + (i + 0.5) * pt;
    line.push([c - rib, 0], [c, hi], [c + rib, 0]);
    const e = P(c, 0, hi * 0.25), rr = rib * 1.12, D = (j: number): P3 => {
      const a = Math.PI / 6 + (j * Math.PI) / 3;
      return [e[0] + Math.cos(a) * rr, e[1] + Math.sin(a) * rr, e[2] + 0.03 * s];
    };
    for (let j = 0; j < 4; j++) p.tri(D(0), D(j + 1), D(j + 2), p.v(blend(tile, '#c8ccc8', 0.22), 0.1));
  }
  line.push([A, 0]);
  for (let i = 0; i + 1 < line.length; i++) for (let j = 0; j < rows; j++) {
    const [a, ua] = line[i], [b, ub] = line[i + 1], t0 = j / rows, t1 = (j + 1) / rows, g = (0.92 + 0.2 * noise2(a * 0.3, j * 0.4)) * (ua || ub ? 1 : 0.8) * (1 + (p.r() - 0.5) * 0.09), lo = dim(tile, g * 1.08), up = dim(blend(tile, INK.tileDark, 0.45), g * 0.92);
    p.quad(P(a, t0, ua), P(b, t0, ub), P(b, t1, ub), P(a, t1, ua), [lo, lo, up, up]);
  }
  const m = 14, lip = 0.15 * s, wood = 0.15 * s, dn = -(lip + wood), under = dim(trim, 0.62), T = (z: number) => (z0 - z) / (z0 - z1);
  for (let i = 0; i < m; i++) {
    const a = -A + (i * w) / m, b = a + w / m, q = 0.09 * s, b0 = (x: number, dy: number, back = 0): P3 => [x, Y(x, 0) + dy, z0 - back];
    p.quad(b0(a, -lip), b0(b, -lip), b0(b, 0), b0(a, 0), C(INK.tileDark));
    p.quad(b0(a, -lip, q), b0(b, -lip, q), b0(b, -lip), b0(a, -lip), dim(INK.tileDark, 0.7));
    p.quad(b0(a, dn, q), b0(b, dn, q), b0(b, -lip, q), b0(a, -lip, q), C(trim));
    for (let j = 0; j < 4; j++) p.quad([b, Y(b, j / 4) + dn, lerp(z0 - q, z1, j / 4)], [a, Y(a, j / 4) + dn, lerp(z0 - q, z1, j / 4)], [a, Y(a, (j + 1) / 4) + dn, lerp(z0 - q, z1, (j + 1) / 4)], [b, Y(b, (j + 1) / 4) + dn, lerp(z0 - q, z1, (j + 1) / 4)], under);
  }
  const k = Math.floor((w - 0.3 * s) / (0.34 * s)), inner = z0 - 2.9 * s;
  for (let i = 0; i <= k; i++) {
    const x = -((k * 0.34 * s) / 2) + i * 0.34 * s, y = (z: number) => Y(x, T(z)) + dn - 0.06 * s;
    p.bar(p.v(trim, 0.05), [x, y(inner), inner], [x, y(z0 - 0.2 * s), z0 - 0.2 * s], 0.1 * s, 0.12 * s, { skip: 'tb', front: INK.cap });
  }
  for (const e of [-1, 1]) for (let i = 0; i < 8; i++) { // ván diềm hai bên và gờ ngói
    const a = i / 8, b = (i + 1) / 8, x = e * A, bh = -0.46 * s, c = lerp(z0, z1, (a + b) / 2) > o.eave ? C(trim) : C(INK.tileDark), F = (t: number, dy: number, dx = 0): P3 => {
      const z = lerp(z0, z1, t), m = o.main(x, z), y = Y(x, t);
      return [x + e * dx, dy < -0.1 ? Math.min(y, Math.max(y + dy, m - 0.05)) : y + dy, z];
    };
    if (e > 0) { p.quad(F(a, bh), F(b, bh), F(b, 0.02), F(a, 0.02), c); p.quad(F(b, bh, -0.1), F(a, bh, -0.1), F(a, 0, -0.1), F(b, 0, -0.1), under); } else {
      p.quad(F(b, bh), F(a, bh), F(a, 0.02), F(b, 0.02), c);
      p.quad(F(a, bh, -0.1), F(b, bh, -0.1), F(b, 0, -0.1), F(a, 0, -0.1), under);
    }
    p.bar(tile, [x - e * 0.05, Y(x, a) + 0.07 * s, lerp(z0, z1, a)], [x - e * 0.05, Y(x, b) + 0.07 * s, lerp(z0, z1, b)], 0.16 * s, 0.2 * s, { skip: 'fbd' });
    if (b < 0.99) p.bar(INK.tileDark, [x - e * 0.42 * s, Y(x, a) + 0.12 * s, lerp(z0, z1, a)], [x - e * 0.42 * s, Y(x, b) + 0.12 * s, lerp(z0, z1, b)], 0.24 * s, 0.34 * s, { skip: i ? 'fbd' : 'fd', top: tile });
  }
  return { under: (z: number) => Y(0, T(z)) + dn - 0.12 * s };
}

/** Chính điện 本堂 mái irimoya. Mặc định: điện chùa Sakura thân 18 × 15 m, cao 14 m, năm gian, sàn gỗ cao 1,6 m. */
export function mainHall(k: Kit, o: HallSpec = {}): Hall {
  const { w = 18, d = 15, h = 14, floor: F = 1.6, bays = 5, open = 3, base = 'wood', kohai = 3.3, wood = INK.shuOld, tile = '#525a59', plaster = INK.plaster, curtain: veil = 'goshiki', plaque: name = '桜寺', lite = false } = o;
  const s = o.s ?? (h - F) / 10.8, over = o.over ?? 2.75 * s, doorC = o.door ?? dim(wood, 0.72), p = new Pen(k);
  const lantern = o.lantern === undefined ? { dia: 1.25 * s, h: 1.7 * s, text: '本堂', back: '本堂' } : o.lantern;
  const X = w / 2, Z = d / 2, sideBays = Math.max(3, Math.round(d / (w / bays))), bw = w / bays, xs = Array.from({ length: bays + 1 }, (_, i) => -X + i * bw), zs = Array.from({ length: sideBays + 1 }, (_, i) => -Z + (i * d) / sideBays);
  const eave = F + (h - F) * (o.eave ?? 0.385), reach = 1.0 * s, r = 0.2 * s, ox = (open * bw) / 2, ver = 1.75 * s;
  const W = w + over * 2, D = d + over * 2, ridgeTop = 0.95 * s;
  const R = roof(p, { w: W, d: D, y: eave, h: h - eave - ridgeTop, ridge: Math.max(w * 0.62, W - D * 0.62), body: { w, d }, reach, lift: 0.72 * s, sag: 0.56, s, trim: wood, tile, tileDark: '#363c3c', plaster, rafter: (lite ? 0.56 : 0.4) * s, pitch: (lite ? 0.6 : 0.46) * s, rows: lite ? 8 : 11 });
  const up = R.purlin(0, 0) - 0.95 * s, H = up - F, ko = kohai * s > 0 ? kohai * s : 0, kw = ox * 2 + 1.7 * s, zk = D / 2 + ko;
  bracketBand(p, R, { xs, zs, y: up, s: s * 0.95, wood, plaster, steps: 2, between: !lite }, reach);

  // ——— Nền, hiên, thềm ———
  const n = o.steps ?? Math.max(3, Math.round(F / 0.2)), tread = base === 'wood' ? 0.34 : 0.35, zv = base === 'wood' ? Z + ver : Math.max(Z + ver, zk - 0.6 * s), sw = ox * 2 + (base === 'stone' ? bw : 0);
  let floor: Floor;
  if (base === 'stone') {
    const depth = zv + Z + ver, cz = (zv - Z - ver) / 2;
    p.at(0, 0, cz, 0, () => { const f = terrace(p, w + ver * 2, depth, F, { steps: { w: sw, n, tread }, pave: 1.6 * s }); floor = (x, z) => f(x, z - cz); });
    floor ??= () => 0;
    for (const e of [-1, 1]) { // tường thềm và lan can đá
      const cx = e * (sw / 2 + 0.35 * s), run = (n - 1) * tread, A: P3 = [cx, 0, zv + run + 0.5], q = 0.35 * s;
      p.hexa(INK.stone, [[cx - q, 0, zv], [cx + q, 0, zv], [cx + q, 0, A[2]], [cx - q, 0, A[2]], [cx - q, F + 0.5 * s, zv], [cx + q, F + 0.5 * s, zv], [cx + q, 0.55 * s, A[2]], [cx - q, 0.55 * s, A[2]]], { skip: 'd', top: '#c3bdae' });
      p.at(e * (sw / 4 + 0.35 * s + (X + ver) / 2), F, zv - 0.25, 0, () => koran(p, X + ver - sw / 2 - 0.7 * s, 0.85, INK.stone, { gap: 1.8 }));
      p.at(e * (X + ver - 0.25), F, cz, Math.PI / 2, () => koran(p, depth - 0.5, 0.85, INK.stone, { gap: 1.8 }));
      k.block(X + ver - sw / 2, 0.5, e * (sw / 4 + (X + ver) / 2), zv - 0.2, F + 1);
      k.block(0.7 * s, run + 0.6, cx, zv + run / 2 + 0.2, 1.4);
      k.block(0.4, depth, e * (X + ver - 0.2), cz, F + 1);
    }
    k.block(w + ver * 2, 0.4, 0, -Z - ver + 0.2, F + 1);
    for (const e of [-1, 1]) {
      for (let i = 0; i < 3; i++) p.light(e * lerp(sw / 2 + 2 * s, X + ver - 0.5, i / 2), 0.3, zv + 1.5, 5.5, 1.5);
      for (let i = 0; i < 5; i++) p.light(e * (X + ver + 1.5), 0.3, cz + (i / 4 - 0.5) * depth, 5.5, 1.3);
    }
  } else {
    // Gò trát trắng kamebara và cột sàn
    p.box(dim(plaster, 0.92), w + 0.7, F * 0.55, d + 0.7, 0, 0, 0, { skip: 'd', taper: 0.97 }); p.box('#3a2a22', w - 0.4, F * 0.4, d - 0.4, 0, F * 0.55, 0, { skip: 'td' });
    for (const side of [0, 1, 2, 3]) {
      const A = (side % 2 ? Z : X) + ver, O = (side % 2 ? X : Z) + ver, m = Math.round((A * 2) / 1.9);
      p.turn([0, 0, 0], [0, (side * Math.PI) / 2, 0], () => {
        planks(p, A * 2 - (side % 2 ? ver * 2 : 0), ver, F, O - ver / 2, side ? '#96714f' : '#a17a55');
        p.box(wood, A * 2, 0.24 * s, 0.2, 0, F - 0.25 * s, O - 0.12, { skip: 'brl' }); p.box(INK.cap, A * 2 + 0.02, 0.06, 0.02, 0, F - 0.07, O - 0.01, { skip: 'b' });
        p.quad([A, F - 0.03, O - 0.2], [-A, F - 0.03, O - 0.2], [-A + ver, F - 0.03, O - ver], [A - ver, F - 0.03, O - ver], dim('#54392b', 0.6));
        for (let i = 0; i <= m; i++) {
          const x = -A + 0.15 + (i * (A * 2 - 0.3)) / m;
          p.box('#7d5740', 0.17 * s, F - 0.24 * s, 0.17 * s, x, 0, O - 0.16, { skip: 'td' });
          p.box(INK.stone, 0.3 * s, 0.1, 0.3 * s, x, 0, O - 0.16, { skip: 'd' });
        }
        if (side) p.box('#6f4b35', A * 2 - 0.3, 0.15, 0.08, 0, F * 0.42, O - 0.16, { skip: 'rl' });
        if (side) p.at(0, F, O - 0.14, 0, () => koran(p, A * 2 - 0.28, 0.72 * s, wood, { ends: 'cross', gap: 1.9 }));
        else for (const e of [-1, 1]) p.at(e * (sw / 4 + A / 2), F, O - 0.14, 0, () => koran(p, A - sw / 2 - 0.14, 0.72 * s, wood, { ends: 'giboshi', gap: 1.7 }));
      });
    }
    for (let i = 1; i < n; i++) p.box(p.v('#a17a55', 0.08), sw, 0.1, tread + 0.06, 0, (F * (n - i)) / n - 0.1, zv + (i - 0.5) * tread, { front: '#c39c70' });
    p.quad([-sw / 2, 0, zv + (n - 1) * tread], [sw / 2, 0, zv + (n - 1) * tread], [sw / 2, F - 0.2, zv], [-sw / 2, F - 0.2, zv], dim('#54392b', 0.55));
    const run = (n - 1) * tread;
    for (const e of [-1, 1]) {
      const x = e * (sw / 2 + 0.06), z1 = zv + run + 0.1, t = 0.12 * s;
      p.bar(wood, [x, F - 0.1, zv - 0.05], [x, 0.08, z1], 0.14, 0.34, { front: INK.gold });
      for (const y of [0.42, 0.72]) p.bar(wood, [x, F + y * s, zv - 0.1], [x, 0.18 + y * s, z1 - 0.05], t * 0.9, t * 0.9);
      p.box(wood, t * 1.7, 0.98 * s, t * 1.7, x, 0, z1, { skip: 'd' }); giboshi(p, x, 0.98 * s, z1, t); p.box(wood, t * 1.2, 0.72 * s, t * 1.2, x, F / 2 + 0.1, (zv + z1) / 2, { skip: 'd' });
      k.block(0.24, run + 0.4, x, zv + run / 2, 1.2);
      k.block(X + ver - sw / 2, 0.3, e * (sw / 4 + (X + ver) / 2), zv - 0.12, F + 0.9);
      k.block(0.3, (Z + ver) * 2, e * (X + ver - 0.12), 0, F + 0.9);
    }
    k.block((X + ver) * 2, 0.3, 0, -Z - ver + 0.12, F + 0.9);
    floor = (x, z) => {
      if (Math.abs(x) <= X + ver && Math.abs(z) <= zv) return F;
      const q = z - zv;
      return Math.abs(x) <= sw / 2 && q > 0 && q < run ? F * (1 - (Math.floor(q / tread) + 1) / n) : 0;
    };
  }
  k.block(w + 0.4, d + 0.2, 0, 0, h);

  // ——— Cột, tường, cửa ———
  const nage = [F + 0.12 * s, F + H * 0.74, up - 0.18 * s];
  for (const x of xs) for (const z of [-Z, Z]) column(p, wood, x, z, F, up, r, false);
  for (const z of zs.slice(1, -1)) for (const x of [-X, X]) column(p, wood, x, z, F, up, r, false);
  for (const side of [0, 1, 2, 3]) {
    const list = side % 2 ? zs : xs, O = side % 2 ? X : Z, A = list[list.length - 1];
    p.turn([0, 0, 0], [0, (side * Math.PI) / 2, 0], () => {
      nage.forEach((y, i) => {
        if (!side && i < 2) for (const e of [-1, 1]) p.box(wood, A - ox, 0.24 * s, 0.24 * s, e * (A + ox) / 2, y - 0.12 * s, O);
        else p.box(wood, A * 2, (i ? 0.22 : 0.24) * s, 0.24 * s, 0, y - 0.11 * s, O, { skip: 'rl' });
      });
      for (let i = 0; i + 1 < list.length; i++) {
        const xc = (list[i] + list[i + 1]) / 2, l = list[i + 1] - list[i] - r * 2, y0 = nage[0] + 0.12 * s, y1 = nage[1] - 0.11 * s, front = !side && Math.abs(xc) < ox;
        if (front) continue;
        p.quad([xc - l / 2 - r, nage[1], O], [xc + l / 2 + r, nage[1], O], [xc + l / 2 + r, up, O], [xc - l / 2 - r, up, O], C(plaster));
        p.quad([xc - l / 2 - r, F, O - 0.02], [xc + l / 2 + r, F, O - 0.02], [xc + l / 2 + r, y1 + 0.1, O - 0.02], [xc - l / 2 - r, y1 + 0.1, O - 0.02], dim(plaster, 0.95));
        if (side === 2 ? i % 2 : side ? i % 2 === (list.length % 2 ? 0 : 1) || !side : true) { // cửa lưới shitomi, hoặc cửa ván ở hông
          if (!side) {
            lattice(p, l * 0.94, (y1 - y0) * 0.46, xc, y0 + 0.04, O + 0.04, doorC, { cell: 0.3 * s, back: '#3a2a22' });
            lattice(p, l * 0.94, (y1 - y0) * 0.44, xc, y0 + (y1 - y0) * 0.52, O + 0.04, doorC, { cell: 0.3 * s, lit: 1.7, back: '#e9d6ac' });
            p.box(wood, l, 0.1 * s, 0.14, xc, y0 + (y1 - y0) * 0.49, O + 0.02, { skip: 'brl' });
          } else for (const e of [-1, 1]) door(p, l * 0.4, y1 - y0, xc + e * l * 0.205, y0, O + 0.03, doorC, s * 0.8, 0);
        } else renji(p, l * 0.56, (y1 - y0) * 0.5, xc, y0 + (y1 - y0) * 0.34, O + 0.01, INK.green, wood, s * 0.8);
      }
    });
  }
  // Gian giữa mở vào điện thờ
  p.at(0, F, Z - 0.05, 0, () => sanctuary(p, ox * 2 - 0.02, up - F, Math.min(d * 0.45, 6 * s), s));
  const leafH = up - F - 0.42 * s;
  for (const e of [-1, 1]) { // hai cánh cửa ngoài cùng mở gập ra hiên
    p.at(e * (ox - r * 1.1), F + 0.02, Z + 0.62 * s, (-e * Math.PI) / 2, () => {
      door(p, 0.9 * s, leafH, 0, 0, 0, doorC, s * 0.8, 3);
      p.quad([0.45 * s, 0, -0.02], [-0.45 * s, 0, -0.02], [-0.45 * s, leafH, -0.02], [0.45 * s, leafH, -0.02], dim(doorC, 0.8));
    });
  }
  for (let i = 0; i < open; i++) curtain(p, -ox + i * bw + r * 1.2, -ox + (i + 1) * bw - r * 1.2, up - 0.32 * s, Z + 0.16 * s, 0.66 * s, 'purple');
  if (name) p.turn([0, up + 0.42 * s, Z + reach + 0.12 * s], [0.28, 0, 0], () => plaque(p, name, 2.1 * s, 0.95 * s, { vertical: false, frame: wood }));

  // ——— Hiên kōhai ———
  const boxZ = base === 'wood' ? zv - 0.62 : Z + ver * 0.9;
  if (ko) {
    const zi = D / 2 - 1.4 * s, y0 = eave - 0.62 * s, cz = base === 'wood' ? zv + (n - 1) * tread + 0.55 : zk - 1.7 * s, gy = base === 'wood' ? 0 : F;
    const c = canopy(p, { w: kw, z0: zk, z1: zi, y0, y1: R.top(0, zi) + 0.06 * s, s, pitch: (lite ? 0.6 : 0.46) * s, trim: wood, tile, lift: 0.32 * s, eave: D / 2, main: (x, z) => (z > D / 2 ? -99 : R.top(x, z)) }), beamY = c.under(cz) - 0.62 * s, t = 0.42 * s;
    for (let i = 0; i <= open; i++) {
      const x = -ox + i * bw;
      p.box(INK.stone, t * 1.9, 0.16 * s, t * 1.9, x, gy, cz, { skip: 'd', taper: 0.86 });
      p.box(blend(wood, INK.woodDark, 0.3), t, 0.7 * s, t, x, gy + 0.16 * s, cz, { skip: 'td', to: wood });
      p.box(wood, t, beamY - gy - 0.86 * s, t, x, gy + 0.86 * s, cz, { skip: 'td' });
      p.box(INK.gold, t * 1.08, 0.12 * s, t * 1.08, x, gy + 0.86 * s, cz); p.box(INK.gold, t * 1.08, 0.12 * s, t * 1.08, x, beamY - 0.5 * s, cz);
      p.at(x, beamY + 0.0, cz, 0, () => {
        p.box(wood, 0.5 * s, 0.2 * s, 0.5 * s, 0, 0, 0, { taper: 1.25 });
        p.box(wood, 1.4 * s, 0.17 * s, 0.17 * s, 0, 0.2 * s, 0, { front: INK.cap });
        for (const e of [-1, 0, 1]) p.box(wood, 0.24 * s, 0.16 * s, 0.24 * s, e * 0.52 * s, 0.37 * s, 0, { front: INK.cap, taper: 1.2 });
      });
      p.bar(wood, [x, beamY - 0.2 * s, Z + 0.1], [x, beamY - 0.24 * s, cz], 0.2 * s, 0.3 * s, { skip: 'fb' }); // xà nối vào thân
      p.slab(INK.cap, [[-0.1, -0.12], [0.2, -0.16], [0.34, 0.02], [0.24, 0.1], [0.3, 0.2], [0.12, 0.26], [-0.1, 0.2]].map(([a, b]): [number, number] => [x + (i === 0 ? -1 : 1) * (t / 2 + 0.12 * s + a * s), beamY - 0.26 * s + b * s]), 0.14 * s, wood);
      if (i < open) {
        p.slab(INK.cap, [[-0.62, 0], [-0.4, 0.05], [-0.26, 0.3], [0, 0.36], [0.26, 0.3], [0.4, 0.05], [0.62, 0], [0.5, -0.02], [-0.5, -0.02]].map(([a, b]): [number, number] => [x + bw / 2 + a * s, beamY + b * s]), 0.1 * s, wood);
      }
      k.block(t * 1.3, t * 1.3, x, cz, eave);
    }
    for (let i = 0; i < 12; i++) {
      const a = -ox - 0.0 + (i * ox) / 6, b = a + ox / 6, y = (x: number) => beamY - 0.2 * s + 0.1 * s * Math.sin((((x + ox) / bw) % 1) * Math.PI);
      p.bar(wood, [a, y(a + 1e-3), cz], [b, y(b - 1e-3), cz], 0.26 * s, 0.38 * s, { skip: 'fb' });
    }
    p.bar(wood, [-kw / 2 + 0.3 * s, beamY + 0.6 * s, cz], [kw / 2 - 0.3 * s, beamY + 0.6 * s, cz], 0.2 * s, 0.2 * s, { front: INK.cap });
    if (veil) for (let i = 0; i < open; i++) if (!lantern || i * 2 !== open - 1) curtain(p, -ox + i * bw + t / 2, -ox + (i + 1) * bw - t / 2, beamY - 0.42 * s, cz + 0.02, 0.72 * s, veil);
    if (lantern) {
      const zl = (cz + zv) / 2 + 0.2 * s, yl = beamY - 0.1 * s - lantern.h / 2;
      chochin(p, 0, yl, zl, { ...lantern, dragon: true });
      p.tube(INK.gold, [0, yl + lantern.h / 2, zl], [0, beamY + 1.1 * s, zl], 0.05 * s, 0.05 * s, 6, '');
    }
    for (const e of [-1, 1]) p.at(e * (ox + bw * 0.42), eave - 0.5 * s, D / 2 - 0.9 * s, 0, () => tsuridoro(p), s * 1.1);
    for (const x of [-ox * 0.66, 0, ox * 0.66]) { p.light(x, gy + F * 0.6 + 0.6, zk + 1.6 * s, 7.5 * s, 1.9); p.light(x, F + 0.8 * s, cz - 0.8 * s, 6 * s, 1.5); }
  }
  else for (const x of [-ox, 0, ox]) p.light(x, F + 0.6, Z + 2.2 * s, 6.5 * s, 1.8);
  p.at(0, F, boxZ, 0, () => saisenBox(p, 2.3 * Math.min(1.5, s))); k.block(2.5 * Math.min(1.5, s), 1.0 * s, 0, boxZ, F + 1);
  for (const e of [-1, 1]) {
    for (const x of [ox + bw * 0.5, X]) p.light(e * x, F + 0.5 * s, Z + 1.9 * s, 6 * s, 1.9);
    for (const z of zs) p.light(e * (X + 1.9 * s), F + 0.5 * s, z, 5 * s, 1.2);
  }
  { const f = zv + (n - 1) * tread; for (const x of [-0.62, 0, 0.62]) p.pool(x * sw, f + 1.4 * s, 4.8 * s, 0.5); if (base === 'wood') for (const e of [-1, 1]) {
    p.pool(e * (X + ver + 0.6), Z + ver, 4 * s, 0.34);
    p.pool(e * (X + ver + 0.9), 0, 3.6 * s, 0.26);
  } }
  return { floor, foot: zv + (n - 1) * tread, box: boxZ, door: Z };
}
/** Đại điện 大殿 của Zōjō-ji: mái rộng 48 m, cao 23 m, nền đá 4 m với 25 bậc thềm. */
export const daiden = (k: Kit, o: HallSpec = {}) => mainHall(k, { w: 38, d: 25, h: 23, floor: 4, bays: 7, open: 3, over: 5, eave: 0.37, base: 'stone', kohai: 2.6, steps: 25, wood: '#6a4636', door: '#4d3227', plaster: '#e9e1d0', tile: '#5b6168', curtain: 'purple', plaque: '増上寺', lantern: null, ...o });

/** Dựng riêng một mảnh thành mesh rời (cho vật chuyển động hoặc instancing). */
function part(draw: (q: Pen) => void): THREE.Group { const k = new Kit(); draw(new Pen(k)); return k.finish(); }
const partGeometry = (draw: (q: Pen) => void) => (part(draw).children[0] as THREE.Mesh).geometry;

// ——— Tháp chuông ———
export interface BellSpec { /** Cỡ chung: 1 = chuông miệng 0,92 m, tháp cao 6,6 m; 1,5 hợp với đại hồng chung Zōjō-ji. */ s?: number; wood?: Color; tile?: Color }
/** Vồ đánh chuông 撞木 treo trên bốn dây. `strike()` kéo ra rồi thả; `onHit` gọi đúng lúc chạm chuông. */
export class BellBeam {
  /** Gốc ở điểm treo; đã đặt sẵn trong Kit. */
  readonly group = new THREE.Group();
  /** Góc lệch hiện tại (rad): dương là lao về phía chuông. */
  angle = 0;
  onHit: (() => void) | null = null;
  private t = -1;
  private last = 0;
  constructor(private log: THREE.Object3D, private ropes: THREE.Object3D, private rope: number, private reach: number) { ropes.matrixAutoUpdate = false; this.group.add(log, ropes); }
  get swinging() { return this.t >= 0; }
  strike() { if (this.t < 0) this.t = 0; }
  /** Gọi mỗi khung hình. */
  update(dt: number) {
    if (this.t < 0) return;
    const hit = Math.asin(this.reach / this.rope), back = -0.44, pull = 1.1, fall = 0.75, t = (this.t += dt);
    if (t < pull) { const u = t / pull; this.angle = back * u * u * (3 - 2 * u); } else if (t < pull + fall) { const u = (t - pull) / fall; this.angle = back + (hit - back) * (1 - Math.cos((u * Math.PI) / 2)); } else {
      const u = t - pull - fall;
      if (this.last <= pull + fall) this.onHit?.();
      this.angle = hit * Math.exp(-u * 0.42) * Math.cos((u * Math.PI * 2) / 2.4);
      if (u > 9) { this.t = -1; this.angle = 0; }
    }
    this.last = this.t < 0 ? 0 : t;
    this.pose();
  }
  private pose() {
    const S = Math.sin(this.angle), K = Math.cos(this.angle);
    this.ropes.matrix.set(1, S, 0, 0, 0, K, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); // mỗi dây xoay quanh điểm treo của nó
    this.log.position.set(-Math.sin(this.angle) * this.rope, this.rope * (1 - Math.cos(this.angle)), 0);
  }
}
/** Vẽ chuông bonshō, miệng chuông tại y = 0, cao 1,55 m, núm rồng trên đỉnh. */
function bonsho(p: Pen) {
  const b = '#5b7263', hi = '#83957f', lo = '#455a4d';
  p.lathe([lo, hi, b, b, hi, b, b, hi, b, b, hi, b, lo, lo], [[0.4, 0.02], [0.46, 0], [0.465, 0.09], [0.435, 0.12], [0.425, 0.38], [0.432, 0.4], [0.432, 0.46], [0.42, 0.48], [0.405, 0.8], [0.412, 0.82], [0.4, 0.86], [0.375, 1.2], [0.35, 1.26], [0.2, 1.33], [0, 1.35]], 20);
  p.lathe(dim(lo, 0.4), [[0, 1.2], [0.36, 1.1], [0.4, 0.02]], 14);
  for (let q = 0; q < 4; q++) { // bốn ô, mỗi ô 5 × 5 núm; gờ dọc ngăn ô
    const a0 = (q * Math.PI) / 2; p.turn([0, 0, 0], [0, a0 + Math.PI / 4, 0], () => { p.bar(hi, [0, 0.12, 0.437], [0, 1.2, 0.379], 0.07, 0.02, { skip: 'fb' }); });
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
      const y = 0.9 + j * 0.068, a = a0 + (i - 2) * 0.2, r = lerp(0.398, 0.376, j / 4), n = (d: number, rr: number, yy: number): P3 => [Math.sin(a + d) * rr, yy, Math.cos(a + d) * rr], tip = n(0, r + 0.045, y);
      for (const [u, v] of [[[-0.05, 0], [0, -0.022]], [[0, -0.022], [0.05, 0]], [[0.05, 0], [0, 0.022]], [[0, 0.022], [-0.05, 0]]]) p.tri(n(u[0], r, y + u[1]), n(v[0], r, y + v[1]), tip, C(j % 2 ? hi : b));
    }
  }
  for (const e of [-1, 1]) { // đài sen để đánh, hai bên ±X
    p.tube('#b08d4f', [e * 0.425, 0.43, 0], [e * 0.452, 0.43, 0], 0.1, 0.09, 12, 'b');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; p.ball('#c9a765', e * 0.45, 0.43 + Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0.014, 0.024, 0.024, 0); }
    p.tube(lo, [e * 0.17, 1.3, 0], [e * 0.15, 1.5, 0], 0.06, 0.05, 6, '');
    p.tube(lo, [e * 0.15, 1.5, 0], [0, 1.58, 0], 0.05, 0.05, 6, '');
    p.ball(hi, e * 0.19, 1.36, 0, 0.07, 0.06, 0.07, 0);
  }
}
export interface BellTower { beam: BellBeam; /** Tâm chuông trong hệ của Kit. */ bell: THREE.Vector3; /** Chỗ đứng kéo dây, theo toạ độ của tháp (x, z). */ stand: [number, number] }
/** Tháp chuông 鐘楼 gỗ mộc trên nền đá 5 × 5 m. Vồ nằm dọc trục X, đánh từ phía +X. Nhớ gọi `beam.update(dt)` trong `tick`. */
export function bellTower(k: Kit, o: BellSpec = {}): BellTower {
  const { s = 1, wood = INK.wood, tile = '#4f5653' } = o, root = new Pen(k), base = 0.9, bw = 5, pc = 1.62, topY = base + 3.35;
  let out!: BellTower;
  root.at(0, 0, 0, 0, () => {
    const p = root;
    // Nền đá xếp hơi thót lên, bậc phía trước
    for (let i = 0; i < 3; i++) for (let side = 0; side < 4; side++) p.turn([0, 0, 0], [0, (side * Math.PI) / 2, 0], () => {
      const y = (i * base) / 3, a = bw / 2 - i * 0.05;
      for (let j = 0; j < 5; j++) {
        const o2 = i % 2 ? 0.25 : 0, x0 = Math.max(-a, -a + ((j - o2) * a * 2) / 4.6), x1 = Math.min(a, -a + ((j + 1 - o2) * a * 2) / 4.6);
        if (x1 - x0 > 0.05) p.box(p.v(INK.stone, 0.12), x1 - x0 - 0.015, base / 3 - 0.012, 0.3, (x0 + x1) / 2, y, a - 0.15, { skip: 'bd' });
      }
    });
    p.box(INK.stoneDark, bw - 0.5, base - 0.05, bw - 0.5, 0, 0, 0, { skip: 'd' }); p.at(0, 0, 0, 0, () => paving(p, bw - 0.3, bw - 0.3, base, 0.9));
    for (let i = 0; i < 3; i++) p.box(p.v(INK.stone, 0.08), 1.7, (base * (3 - i)) / 4, 0.32, 0, 0, bw / 2 + 0.15 + i * 0.3, { skip: 'bd', to: '#bdb8aa' });
    const lean = 0.2, at = (x: number, z: number, y: number): P3 => { const f = 1 - (lean / pc) * ((y - base) / 3.35); return [x * pc * f, y, z * pc * f]; };
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      p.lathe(INK.stone, [[0.34, 0], [0.32, 0.1], [0.2, 0.14]], 10, x * pc, base, z * pc);
      p.tube(blend(wood, INK.woodDark, 0.4), at(x, z, base + 0.1), at(x, z, base + 0.8), 0.18, 0.175, 10, '', wood);
      p.tube(wood, at(x, z, base + 0.8), at(x, z, topY), 0.175, 0.16, 10, '');
    }
    for (const [y, h, over] of [[base + 1.0, 0.2, 0.3], [base + 2.95, 0.26, 0.42]] as const) for (const e of [-1, 1]) {
      const c = at(1, 1, y)[0]; p.bar(wood, [-c - over, y, e * c], [c + (y > 2.5 ? 1.45 : over), y, e * c], 0.13, h, { front: INK.cap });
      if (y > 2.5) p.bar(wood, [e * c, y + 0.02, -c - over], [e * c, y + 0.02, c + over], 0.13, h, { front: INK.cap });
    }
    p.bar(wood, at(-1, -1, base + 1.0), at(-1, 1, base + 1.0), 0.13, 0.2); // bên +X để trống cho vồ chuông
    p.bar(wood, [-1.75, topY - 0.32, 0], [1.75, topY - 0.32, 0], 0.26, 0.34); // xà treo chuông
    const T = pc - lean, body = { w: T * 2, d: T * 2 };
    const R = roof(p, { w: 6.4, d: 6.0, y: topY + 0.56, h: 1.75, ridge: 2.7, body, reach: 0.55, lift: 0.29, sag: 0.5, s: 0.62, trim: wood, tile, tileDark: '#383e3c', plaster: '#e6dcc8', rafter: 0.32, pitch: 0.36, rows: 6, under: dim(wood, 0.6) });
    bracketBand(p, R, { xs: [-T, 0, T], zs: [-T, 0, T], y: topY, s: 0.6, wood, plaster: '#e0d6c2', steps: 1, between: false }, 0.55);
    p.quad([T, topY + 0.34, T], [-T, topY + 0.34, T], [-T, topY + 0.34, -T], [T, topY + 0.34, -T], dim(wood, 0.5));
    for (let i = -2; i <= 2; i++) p.box(dim(wood, 0.75), 0.07, 0.07, T * 2, i * 0.5, topY + 0.28, 0, { skip: 'tfb' });
    // Chuông
    const by = base + 1.05; p.at(0, by, 0, 0, () => bonsho(p)); p.tube(INK.black, [0, by + 1.5, 0], [0, topY - 0.3, 0], 0.045, 0.045, 6, '');
    for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) p.light(x * 1.6, base + 0.2, z * 1.6, 5.5, 1.3);
    p.light(0, base + 0.3, 0, 4, 1.4);
    p.pool(0, 1.6, 5, 0.4);
    p.pool(2.4, 0, 3.4, 0.3);
    k.block(bw * s, bw * s, 0, 0, topY * s);
    // Vồ
    const rope = 1.35, ly = by + 0.43, py = ly + rope, gap = 0.45, x0 = 0.452 + gap, len = 2.1;
        const log = part((q) => {
          q.tube('#c39c6a', [x0, -rope, 0], [x0 + len, -rope, 0], 0.11, 0.105, 10, 'ab', '#a97f52');
          q.tube('#d6bc90', [x0 - 0.004, -rope, 0], [x0 + 0.1, -rope, 0], 0.114, 0.114, 10, 'a');
          for (const x of [x0 + 0.42, x0 + len - 0.4]) q.tube(INK.black, [x - 0.04, -rope, 0], [x + 0.04, -rope, 0], 0.12, 0.12, 10, '');
          q.tube('#d9cba8', [x0 + len - 0.4, -rope - 0.1, 0], [x0 + len - 0.3, -rope - 1.0, 0], 0.022, 0.022, 5, '');
          q.ball('#c8402f', x0 + len - 0.3, -rope - 1.05, 0, 0.06, 0.08, 0.06, 0);
        });
    const ropes = part((q) => { for (const x of [x0 + 0.42, x0 + len - 0.4]) for (const e of [-1, 1]) q.tube('#d9cba8', [x, -rope, e * 0.1], [x, 0, e * 0.24], 0.018, 0.018, 4, ''); });
    for (const x of [x0 + 0.42, x0 + len - 0.4]) { p.bar(wood, [x, py + 0.03, -1.55], [x, py + 0.03, 1.55], 0.1, 0.12); }
    const beam = new BellBeam(log, ropes, rope, gap - 0.02);
    beam.group.applyMatrix4(frameOf(k).multiply(new THREE.Matrix4().makeScale(s, s, s)).multiply(new THREE.Matrix4().makeTranslation(0, py, 0)));
    k.group.add(beam.group);
    out = { beam, bell: new THREE.Vector3(0, (by + 0.7) * s, 0).applyMatrix4(frameOf(k)), stand: [(bw / 2 + 0.7) * s, 0] };
  }, s);
  return out;
}

// ——— Lư hương và khói ———
export interface Burner { /** Miệng lư trong hệ của Kit, để đặt `Smoke`. */ smoke: THREE.Vector3 }
/** Lư hương lớn 常香炉 dưới mái che bốn cột, cao 3,6 m. `roofed: false` chỉ vẽ lư đồng. */
export function incenseBurner(k: Kit, o: { roofed?: boolean; wood?: Color } = {}): Burner {
  const p = new Pen(k), { roofed = true, wood = INK.shuOld } = o, b = INK.bronze, hi = '#7c8a6e', r = rng(5);
  p.lathe([INK.stoneDark, INK.stone, INK.stone], [[1.38, 0], [1.34, 0.12], [1.3, 0.14], [1.28, 0.25]], 8, 0, 0, 0, Math.PI / 8);
  p.lathe('#bdb8aa', [[1.28, 0.25], [0, 0.25]], 8, 0, 0, 0, Math.PI / 8);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI;
    p.tube(b, [Math.sin(a) * 0.46, 0.25, Math.cos(a) * 0.46], [Math.sin(a) * 0.38, 0.62, Math.cos(a) * 0.38], 0.09, 0.14, 7, '');
    p.ball(hi, Math.sin(a) * 0.5, 0.56, Math.cos(a) * 0.5, 0.12, 0.13, 0.12, 0);
    p.ball(b, Math.sin(a) * 0.5, 0.29, Math.cos(a) * 0.5, 0.12, 0.05, 0.12, 0);
  }
  p.lathe([dim(b, 0.75), b, b, hi, b, INK.gold, b, hi, dim(b, 0.6)], [[0.12, 0.4], [0.5, 0.46], [0.66, 0.62], [0.7, 0.76], [0.69, 0.8], [0.6, 0.9], [0.6, 0.94], [0.7, 1.02], [0.72, 1.07], [0.62, 1.05]], 18);
  p.lathe('#cfc9be', [[0.62, 0.98], [0.3, 1.02], [0, 1.03]], 12);
  for (const e of [-1, 1]) {
    const q = (i: number): P3 => { const a = (i / 6) * Math.PI; return [e * (0.68 + Math.sin(a) * 0.2), 0.86 + i * 0.075, 0]; };
    for (let i = 0; i < 6; i++) p.tube(hi, q(i), q(i + 1), 0.045, 0.045, 6, '');
  }
  p.ball(INK.gold, 0, 0.76, 0.7, 0.11, 0.11, 0.03, 0); // huy hiệu
  for (let i = 0; i < 42; i++) {
    const a = r() * 6.28, q = Math.sqrt(r()) * 0.42, x = Math.sin(a) * q, z = Math.cos(a) * q, h = 0.13 + r() * 0.14, tip: P3 = [x + (r() - 0.5) * 0.09, 1.01 + h, z + (r() - 0.5) * 0.09];
    p.tube(i % 3 ? '#8a7a3a' : '#6d5a34', [x, 1.0, z], tip, 0.008, 0.007, 3, '');
    p.glowing([5, 2.2, 1], () => p.box('#e8622a', 0.013, 0.02, 0.013, tip[0], tip[1], tip[2], { skip: 'd' }));
  }
  p.light(0, 1.25, 0, 2.2, 1.5, [1, 0.5, 0.22]);
  if (roofed) {
    const c = 1.15, top = 2.55;
    for (const x of [-c, c]) for (const z of [-c, c]) {
      p.box(INK.stone, 0.3, 0.32, 0.3, x, 0, z, { skip: 'd', taper: 0.85 });
      p.box(wood, 0.16, top - 0.3, 0.16, x, 0.3, z, { skip: 'td' });
      p.box(INK.gold, 0.175, 0.08, 0.175, x, 0.36, z, { skip: 'd' });
      k.block(0.34, 0.34, x, z, 2);
    }
    for (const e of [-1, 1]) for (const y of [top - 0.08, top - 0.42]) {
      p.bar(wood, [-c - 0.25, y, e * c], [c + 0.25, y, e * c], 0.11, y > 2.3 ? 0.17 : 0.1, { front: INK.cap });
      p.bar(wood, [e * c, y + 0.01, -c - 0.25], [e * c, y + 0.01, c + 0.25], 0.11, y > 2.3 ? 0.17 : 0.1, { front: INK.cap });
    }
    roof(p, { kind: 'skirt', w: 3.5, d: 3.5, run: 1.75, y: top + 0.24, h: 0.86, body: { w: c * 2, d: c * 2 }, reach: 0.02, lift: 0.15, sag: 0.45, s: 0.4, trim: wood, tile: '#5d7568', tileDark: '#3f5249', rafter: 0.26, pitch: 0.25, rows: 5 });
    p.lathe([INK.gold, '#d9b65a', '#d9b65a', '#d9b65a'], [[0.2, 0], [0.13, 0.1], [0.17, 0.2], [0.1, 0.34], [0, 0.46]], 8, 0, top + 1.05, 0);
    p.quad([c, top + 0.05, c], [-c, top + 0.05, c], [-c, top + 0.05, -c], [c, top + 0.05, -c], dim('#6a4632', 0.7));
    for (let i = -2; i <= 2; i++) p.box(dim(wood, 0.6), 0.06, 0.05, c * 2, i * 0.42, top, 0, { skip: 'tfb' });
    for (const [x, z, yaw] of [[0, c, 0], [c, 0, 1], [0, -c, 2], [-c, 0, 3]]) p.at(x, 0, z, (yaw * Math.PI) / 2, () => p.box(INK.plaster, c * 2, 0.16, 0.03, 0, top, 0, { skip: 'td' }));
    p.pool(0, 0.9, 3.6, 0.42);
    p.light(1.9, 0.4, 1.9, 4.5, 1.2); p.light(-1.9, 0.4, 1.9, 4.5, 1.2);
  }
  k.block(1.9, 1.9, 0, 0, 1.2);
  return { smoke: new THREE.Vector3(0, 1.15, 0).applyMatrix4(frameOf(k)) };
}

export interface SmokeOptions {
  /** Số cuộn khói mỗi nguồn, độ cao tan hết (m), bề rộng lúc tan. */
  puffs?: number; height?: number; width?: number;
  /** Hướng gió m/s theo x, z; nên trùng hướng cánh hoa rơi. */
  wind?: [number, number];
  color?: Color; alpha?: number;
}
/** Khói hương mềm: các tấm billboard trôi hoàn toàn trên GPU, một lệnh vẽ cho mọi nguồn. `scene.add(new Smoke([burner.smoke], sky.uniforms()).mesh)`; không cần update. */
export class Smoke {
  readonly mesh: THREE.Mesh;
  constructor(at: THREE.Vector3[], sky: Record<string, THREE.IUniform>, o: SmokeOptions = {}) {
    const { puffs = 22, height = 3.6, width = 1.35, wind = [0.32, 0.16], color = '#f3efe8', alpha = 0.55 } = o, base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(), r = rng(31), n = at.length * puffs;
    g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
    const from = new Float32Array(n * 3), seed = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { at[i % at.length].toArray(from, i * 3); seed[i * 2] = Math.floor(i / at.length) / puffs; seed[i * 2 + 1] = r(); }
    g.setAttribute('aFrom', new THREE.InstancedBufferAttribute(from, 3)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 2)); g.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { ...sky, uTime: shared.time, uGlow: shared.glow, uHero: shared.hero, uColor: { value: new THREE.Color(color) }, uShape: { value: new THREE.Vector4(height, width, wind[0], wind[1]) }, uAlpha: { value: alpha } },
      vertexShader: /* glsl */ `attribute vec3 aFrom; attribute vec2 aSeed; uniform float uTime; uniform vec4 uShape; varying vec2 vUv; varying vec3 vAt; varying float vLife,vSeed;
        void main(){
          float life=fract(uTime*${(0.5 / 3.6).toFixed(4)}+aSeed.x), r=aSeed.y*6.2832; vLife=life; vSeed=aSeed.y;
          float up=life*uShape.x, t=life*7.;
          vec3 c=aFrom+vec3(cos(r)*.22*(1.-life),up,sin(r)*.22*(1.-life));
          c.x+=uShape.z*t*life*.9+sin(uTime*.7+life*5.+r)*.22*life; c.z+=uShape.w*t*life*.9+cos(uTime*.55+life*4.+r)*.2*life;
          float s=mix(.26,uShape.y,pow(life,.8)), a=r+uTime*.22*(aSeed.y-.5)*4.;
          vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*position.xy*s; vUv=uv*2.-1.;
          vec4 v=viewMatrix*vec4(c,1.); v.xy+=q*vec2(1.,1.18); vAt=v.xyz; gl_Position=projectionMatrix*v;
        }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vAt; varying float vLife,vSeed; uniform vec4 uHero; uniform float uTime,uGlow,uAlpha,uNight; uniform vec3 uColor,uMid,uLow,uSun;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          float d=length(vUv), w=n(vUv*2.1+vSeed*31.+vLife*1.5)*.62+n(vUv*4.7+vSeed*17.)*.38;
          float a=smoothstep(1.,.12,d+(.55-w)*.75)*smoothstep(0.,.1,vLife)*pow(1.-vLife,1.35)*uAlpha*smoothstep(1.5,4.,length(vAt)); // sát ống kính thì tan
          if(uHero.w>.5){ // và không phủ lên người chơi
            vec3 hero=(viewMatrix*vec4(uHero.x,uHero.y-.4,uHero.z,1.)).xyz; float far=max(length(hero),.01), t=dot(vAt,hero)/far;
            a*=1.-.9*(1.-smoothstep(.45,1.5,length(vAt-hero*(t/far))))*(1.-smoothstep(far-.4,far+.2,t));
          }
          if(a<.004) discard;
          vec3 c=uColor*mix(mix(vec3(1.),uSun,.35),uMid*.9+.07,uNight*.6); c=mix(c,uLow,.18); c*=.86+.2*w+.12*vUv.y;
          c+=vec3(1.,.45,.18)*uGlow*.5*smoothstep(.22,0.,vLife);
          gl_FragColor=vec4(c,a);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.layers.set(DETAIL_LAYER);
  }
}

// ——— Quầy hàng ———
export type StallKind = 'dango' | 'senbei' | 'tea' | 'fans' | 'masks' | 'charms' | 'sweets' | 'toys';
interface StallStyle { sign: string; noren: string; bg: string; awn: [string, string]; lantern: string }
const STALLS: Record<StallKind, StallStyle> = {
  dango: { sign: 'だんご', noren: '花見団子', bg: '#c8506a', awn: ['#c8506a', '#f4ead8'], lantern: 'だんご' },
  senbei: { sign: 'せんべい', noren: '手焼き', bg: '#2f4b6e', awn: ['#2f4b6e', '#efe6d2'], lantern: 'せんべい' },
  tea: { sign: 'お茶', noren: '抹茶', bg: '#3f6f4d', awn: ['#3f6f4d', '#eee7d3'], lantern: 'お茶' },
  fans: { sign: 'うちわ', noren: '扇子', bg: '#5b3a78', awn: ['#5b3a78', '#efe6d6'], lantern: 'うちわ' },
  masks: { sign: 'お面', noren: 'お祭り', bg: '#b93a27', awn: ['#b93a27', '#f4ead8'], lantern: 'お面' },
  charms: { sign: 'お守り', noren: '開運', bg: '#b93a27', awn: ['#a83a28', '#e9dfc9'], lantern: 'お守り' },
  sweets: { sign: 'まんじゅう', noren: '人形焼', bg: '#7a4a2a', awn: ['#8a5230', '#efe0c4'], lantern: '甘味' },
  toys: { sign: 'かざぐるま', noren: '玩具', bg: '#2f7a86', awn: ['#2f7a86', '#f4ead8'], lantern: 'こま' },
};
const circle = (c: CanvasRenderingContext2D, x: number, y: number, r: number, f: string, ry = r) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, 7); c.fill(); };
const curve = (c: CanvasRenderingContext2D, pts: number[], s: string, w: number) => {
  c.strokeStyle = s;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
  c.stroke();
};
/** Mặt nạ lễ hội vẽ trong ô 96 × 112: cáo, okame, hyottoko, quỷ, mèo, daruma. */
const MASKS: Paint[] = [
  (c) => {
    c.fillStyle = '#faf6ec';
    c.beginPath();
    c.moveTo(10, 4);
    c.lineTo(34, 26);
    c.lineTo(62, 26);
    c.lineTo(86, 4);
    c.lineTo(90, 52);
    c.quadraticCurveTo(76, 92, 48, 110);
    c.quadraticCurveTo(20, 92, 6, 52);
    c.fill();
    c.fillStyle = '#d23a2a';
    for (const e of [0, 1]) { c.beginPath(); c.moveTo(e ? 82 : 14, 14); c.lineTo(e ? 64 : 32, 30); c.lineTo(e ? 82 : 14, 40); c.fill(); }
    curve(c, [18, 56, 28, 46, 40, 60], '#1a1614', 5);
    curve(c, [78, 56, 68, 46, 56, 60], '#1a1614', 5);
    circle(c, 48, 94, 6, '#1a1614', 4);
    for (const y of [80, 87]) { curve(c, [12, y - 6, 24, y - 4, 34, y], '#d23a2a', 3); curve(c, [84, y - 6, 72, y - 4, 62, y], '#d23a2a', 3); }
    circle(c, 48, 40, 4, '#d23a2a', 9);
  },
  (c) => {
    circle(c, 48, 58, 42, '#fbf3e6', 52);
    circle(c, 48, 20, 40, '#1a1614', 20);
    circle(c, 48, 34, 28, '#fbf3e6', 16);
    circle(c, 24, 72, 11, '#f0a7a0');
    circle(c, 72, 72, 11, '#f0a7a0');
    curve(c, [22, 56, 31, 48, 40, 56], '#1a1614', 3.5);
    curve(c, [56, 56, 65, 48, 74, 56], '#1a1614', 3.5);
    circle(c, 48, 88, 6, '#d23a2a', 5);
    circle(c, 36, 34, 5, '#6b5648', 3);
    circle(c, 60, 34, 5, '#6b5648', 3);
  },
  (c) => {
    circle(c, 48, 58, 42, '#eec39a', 50);
    c.fillStyle = '#4d79b8';
    c.fillRect(4, 14, 88, 20);
    for (let i = 0; i < 6; i++) circle(c, 12 + i * 15, 24, 4, '#ffffff');
    circle(c, 30, 54, 9, '#ffffff', 8);
    circle(c, 66, 54, 9, '#ffffff', 8);
    circle(c, 32, 55, 4, '#1a1614');
    circle(c, 64, 55, 4, '#1a1614');
    circle(c, 58, 88, 13, '#e08a6a', 10);
    circle(c, 62, 88, 5, '#7a2c22', 4);
    curve(c, [18, 42, 28, 34, 40, 42], '#1a1614', 4);
    curve(c, [56, 42, 68, 34, 78, 42], '#1a1614', 4);
  },
  (c) => {
    c.fillStyle = '#f0c14a';
    for (const e of [-1, 1]) { c.beginPath(); c.moveTo(48 + e * 14, 26); c.lineTo(48 + e * 26, 0); c.lineTo(48 + e * 32, 30); c.fill(); }
    circle(c, 48, 62, 43, '#cf3426', 48);
    circle(c, 30, 56, 10, '#ffe9a8', 8);
    circle(c, 66, 56, 10, '#ffe9a8', 8);
    circle(c, 31, 57, 4, '#1a1614');
    circle(c, 65, 57, 4, '#1a1614');
    curve(c, [14, 40, 30, 38, 42, 50], '#1a1614', 7);
    curve(c, [82, 40, 66, 38, 54, 50], '#1a1614', 7);
    circle(c, 48, 74, 9, '#a82318', 7);
    c.fillStyle = '#5a130e';
    c.fillRect(24, 86, 48, 13);
    c.fillStyle = '#fff6e0';
    for (const x of [26, 62]) { c.beginPath(); c.moveTo(x, 99); c.lineTo(x + 4, 82); c.lineTo(x + 8, 99); c.fill(); }
  },
  (c) => {
    c.fillStyle = '#f7d774';
    c.beginPath();
    c.moveTo(10, 8);
    c.lineTo(36, 22);
    c.lineTo(60, 22);
    c.lineTo(86, 8);
    c.lineTo(90, 62);
    c.quadraticCurveTo(80, 108, 48, 108);
    c.quadraticCurveTo(16, 108, 6, 62);
    c.fill();
    circle(c, 30, 58, 8, '#1a1614', 10);
    circle(c, 66, 58, 8, '#1a1614', 10);
    circle(c, 32, 54, 3, '#fff');
    circle(c, 68, 54, 3, '#fff');
    circle(c, 48, 74, 5, '#d8674a', 4);
    curve(c, [36, 84, 42, 92, 48, 82], '#6b3a24', 3);
    curve(c, [60, 84, 54, 92, 48, 82], '#6b3a24', 3);
    for (const y of [70, 78]) { curve(c, [4, y, 14, y, 22, y + 1], '#9a6a2a', 2.5); curve(c, [92, y, 82, y, 74, y + 1], '#9a6a2a', 2.5); }
  },
  (c) => {
    circle(c, 48, 60, 44, '#c92f22', 48);
    circle(c, 48, 62, 31, '#f7e7cb', 30);
    circle(c, 34, 58, 9, '#ffffff', 10);
    circle(c, 62, 58, 9, '#ffffff', 10);
    circle(c, 35, 58, 5, '#1a1614');
    circle(c, 61, 58, 5, '#1a1614');
    curve(c, [20, 46, 32, 34, 44, 46], '#1a1614', 6);
    curve(c, [52, 46, 64, 34, 76, 46], '#1a1614', 6);
    curve(c, [36, 82, 48, 88, 60, 82], '#1a1614', 4);
    c.fillStyle = '#e9b43c';
    c.fillRect(44, 12, 8, 14);
  },
];
/** Hoa văn quạt trong ô 128 × 128. */
const FANS: Paint[] = [
  (c, w) => {
    c.fillStyle = '#2f6fa8';
    c.fillRect(0, 0, w, w);
    for (let y = 0; y < 7; y++) for (let x = -1; x < 6; x++) for (const [r, f] of [[15, '#f4f0e4'], [11, '#2f6fa8'], [7, '#f4f0e4'], [3.5, '#2f6fa8']] as const) circle(c, x * 26 + (y % 2) * 13 + 13, y * 15 + 26, r, f);
  },
  (c, w) => {
    c.fillStyle = '#f7dde3';
    c.fillRect(0, 0, w, w);
    for (const [x, y, r] of [[40, 44, 20], [88, 70, 24], [44, 96, 15], [98, 24, 13]]) {
      for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 - 1.57; circle(c, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.46, '#e2798f'); }
      circle(c, x, y, r * 0.24, '#f3c85a');
    }
  },
  (c, w) => {
    const g = c.createLinearGradient(0, 0, 0, w);
    g.addColorStop(0, '#e9794e');
    g.addColorStop(0.7, '#f7d29a');
    c.fillStyle = g;
    c.fillRect(0, 0, w, w);
    circle(c, 92, 40, 15, '#d23a2a');
    c.fillStyle = '#3d5a8c';
    c.beginPath();
    c.moveTo(4, 104);
    c.quadraticCurveTo(42, 84, 54, 42);
    c.lineTo(72, 42);
    c.quadraticCurveTo(84, 84, 124, 104);
    c.lineTo(124, 128);
    c.lineTo(4, 128);
    c.fill();
    c.fillStyle = '#f6f3ea';
    c.beginPath();
    c.moveTo(48, 60);
    c.lineTo(54, 42);
    c.lineTo(72, 42);
    c.lineTo(78, 60);
    c.lineTo(70, 54);
    c.lineTo(63, 64);
    c.lineTo(56, 54);
    c.fill();
  },
  (c, w) => { c.fillStyle = '#f4efe2'; c.fillRect(0, 0, w, w); glyphs(c, '祭', 18, 14, 92, 98, { fg: '#c92f22' }); },
  (c, w) => {
    c.fillStyle = '#dff0ee';
    c.fillRect(0, 0, w, w);
    for (const [x, y, s] of [[44, 52, 1], [84, 88, -1]]) {
      circle(c, x, y, 17, '#e2492f', 11);
      c.fillStyle = '#e2492f';
      c.beginPath();
      c.moveTo(x - s * 12, y);
      c.lineTo(x - s * 36, y - 15);
      c.lineTo(x - s * 30, y);
      c.lineTo(x - s * 36, y + 15);
      c.fill();
      circle(c, x + s * 10, y - 3, 2.4, '#1a1614');
    }
  },
  (c, w) => {
    c.fillStyle = '#26355f';
    c.fillRect(0, 0, w, w);
    for (const [x, y, f] of [[42, 46, '#f3c85a'], [90, 78, '#f29ab0'], [38, 98, '#8fd0c8']] as const) for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283;
      curve(c, [x + Math.cos(a) * 6, y + Math.sin(a) * 6, x + Math.cos(a) * 14, y + Math.sin(a) * 14, x + Math.cos(a) * 24, y + Math.sin(a) * 26], f, 2.6);
    }
  },
];
const CHARMS: [string, string][] = [['#c92f3a', '#f0c65a'], ['#3b62a8', '#e8d9a0'], ['#7a4a94', '#f0c65a'], ['#e9a0b2', '#fff3e0'], ['#3f8a5c', '#f0d890'], ['#f2ead8', '#c9a24a']];
const awningPaint = (a: string, b: string): Paint => (c, w, h) => {
  for (let i = 0; i < 10; i++) {
    c.fillStyle = i % 2 ? b : a;
    c.fillRect((i * w) / 10 - 1, -PAD, w / 10 + 2, h * 0.78 + PAD);
    c.beginPath();
    c.arc(((i + 0.5) * w) / 10, h * 0.77, w / 20, 0, Math.PI);
    c.fill();
  }
};

/** Quầy hàng gỗ 3,6 × 2,7 × 3 m, mặt bán hàng hướng +Z. Món hàng phóng to nhẹ để dễ nhận ra. */
export function stall(k: Kit, kind: StallKind, o: Partial<StallStyle> & { seed?: number } = {}) {
  const S = { ...STALLS[kind], ...o }, p = new Pen(k), wood = '#8a5a3c', dark = '#5b3a28', W = 3.6, D = 2.7, cz = D / 2 - 0.42, r = rng((o.seed ?? 3) + kind.length * 7);
  // Khung, vách, mái ván
  for (const x of [-1, 1]) for (const z of [-1, 1]) p.box(dark, 0.12, z > 0 ? 2.72 : 2.45, 0.12, x * (W / 2 - 0.08), 0, z * (D / 2 - 0.08), { skip: 'td' });
  for (let i = 0; i < 9; i++) p.box(p.v('#9f7552', 0.1), (W - 0.2) / 9 + 0.002, 2.3, 0.05 + (i % 2) * 0.016, -W / 2 + 0.1 + ((i + 0.5) * (W - 0.2)) / 9, 0.1, -D / 2 + 0.08, { skip: 'td' });
  for (const e of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const l = (D - 0.2) / 8, z = -D / 2 + 0.1 + (i + 0.5) * l;
      p.box(p.v('#9a7050', 0.12), 0.045 + (i % 2) * 0.016, i < 4 ? 2.3 : 1.0, l + 0.002, e * (W / 2 - 0.08), 0.06, z, { skip: 'd' });
    }
    p.box(dark, 0.08, 0.09, D - 0.2, e * (W / 2 - 0.08), 1.02, 0, { skip: 'fb' });
    p.box(dark, 0.09, 0.09, D - 0.1, e * (W / 2 - 0.08), 2.42, 0, { skip: 'fb' });
  }
  for (let i = 0; i < 9; i++) {
    const x = -W / 2 - 0.12 + ((i + 0.5) * (W + 0.24)) / 9;
    p.bar(p.v(i % 2 ? '#5f656a' : '#6b7277', 0.06), [x, 2.52, -D / 2 - 0.28], [x, 2.94, D / 2 + 0.2], (W + 0.24) / 9 - 0.015, 0.07, { skip: 'b' });
  }
  for (const z of [-D / 2 - 0.05, D / 2 + 0.02]) p.box(dark, W + 0.1, 0.11, 0.11, 0, z > 0 ? 2.72 : 2.42, z, { skip: 'd' });
  // Quầy, bậc bày hàng
  p.box(wood, W - 0.24, 0.84, 0.72, 0, 0, cz, { skip: 'd', to: '#96664a' });
  p.box('#b58a62', W - 0.06, 0.07, 0.86, 0, 0.84, cz, { skip: 'd' });
  for (let i = 0; i < 6; i++) p.box(dark, 0.05, 0.8, 0.03, -1.6 + i * 0.64, 0.02, cz + 0.37, { skip: 'btd' });
  // Mái bạt sọc, rèm noren, biển, đèn lồng
  p.sheet(p.cell(`awn:${S.awn.join()}`, 320, 128, awningPaint(...S.awn)), (u, v) => { const f = Math.min(1, v / 0.74), d = Math.max(0, v - 0.74) / 0.26; return [(u - 0.5) * (W + 0.16), 2.6 - f * 0.34 - 0.06 * Math.sin(f * Math.PI) - d * 0.27, D / 2 + 0.1 + f * 0.98 + d * 0.015]; }, 10, 5, { sway: (_u, v) => (v > 0.7 ? 0.03 * (v - 0.7) * 3 : 0.004) });
  for (const e of [-1, 1]) p.tube(dark, [e * (W / 2 - 0.05), 1.9, D / 2], [e * (W / 2 - 0.05), 2.27, D / 2 + 1.04], 0.02, 0.02, 4, '');
  p.sheet(p.cell(`noren:${S.noren}:${S.bg}`, 384, 80, (c, w, h) => { c.fillStyle = S.bg; c.fillRect(-PAD, -PAD, w + 8, h + 8); const ch = [...S.noren]; ch.forEach((t, i) => glyphs(c, t, (i * w) / ch.length, h * 0.12, w / ch.length, h * 0.78, { fg: '#fbf4e6' })); for (let i = 1; i < ch.length; i++) c.clearRect((i * w) / ch.length - 2, h * 0.14, 4, h); c.fillStyle = '#fbf4e6'; c.fillRect(-PAD, h * 0.03, w + 8, h * 0.035); }, S.noren), (u, v) => [(u - 0.5) * (W - 0.5), 2.36 - v * 0.5, D / 2 - 0.02 + Math.sin(u * 22) * 0.025 * v], 16, 2, { sway: (_u, v) => v * 0.045 });
  p.turn([0, 2.98, D / 2 + 0.26], [0.12, 0, 0], () => { p.box(dark, 2.1, 0.5, 0.07, 0, -0.25, -0.04); p.board(p.cell(`sign:${S.sign}`, 384, 88, (c, w, h) => { c.fillStyle = '#e8d2a6'; c.fillRect(-PAD, -PAD, w + 8, h + 8); c.fillStyle = 'rgba(140,96,50,.22)'; for (let i = 0; i < 7; i++) c.fillRect(0, i * 13 + 4, w, 2); glyphs(c, S.sign, w * 0.05, h * 0.06, w * 0.9, h * 0.9, { fg: '#2a1c16' }); }, S.sign), 2.0, 0.42, 0, 0, 0.004, [0.7, 0.5, 0.28]); });
  for (const e of [-1, 1]) chochin(p, e * (W / 2 - 0.02), 1.98, D / 2 + 0.72, { dia: 0.36, h: 0.5, text: S.lantern, paper: '#c8321f', ink: '#fbf1dc', power: 2.6 });
  p.light(0, 2.25, 0.4, 3.6, 3.0); p.light(0, 1.5, D / 2 + 1.7, 4.4, 3.4); p.pool(0, D / 2 + 1.0, 2.9, 0.55); p.light(0, 2.2, -0.6, 3, 2);
  goods(p, kind, cz, r);
  k.block(W, D - 0.1, 0, 0, 3);
}
/** Búp bê daruma: thân tròn đỏ, mặt vẽ. */
function daruma(p: Pen, x: number, y: number, z: number, r: number) {
  p.ball('#c92f22', x, y + r * 0.95, z, r, r, r * 0.9, 1);
  p.sheet(p.cell('mask5', 96, 112, MASKS[5]), (u, v) => {
    const a = u * 2 - 1, b = v * 2 - 1;
    return [x + a * r * 0.86, y + r * 1.02 - b * r * 0.9, z + r * 0.93 * Math.sqrt(Math.max(0.12, 1.06 - a * a * 0.72 - b * b * 0.78))];
  }, 4, 4);
}
function goods(p: Pen, kind: StallKind, cz: number, r: () => number) {
  const y = 0.92, ember = (x: number, w: number) => {
    p.box('#3a3634', w, 0.16, 0.44, x, y - 0.01, cz, { skip: 'd' });
    p.glowing([4, 1.7, 0.7], () => p.box('#d9562a', w - 0.08, 0.012, 0.36, x, y + 0.15, cz, { skip: 'dfbrl' }));
    for (let i = 0; i < 7; i++) p.box('#8a8f92', w, 0.012, 0.012, x, y + 0.185, cz - 0.18 + i * 0.06, { skip: 'd' });
    p.light(x, y + 0.35, cz + 0.1, 1.6, 1.4, [1, 0.45, 0.18]);
  };
  const shelf = (n: number, draw: (x: number, y: number, i: number) => void, w = 3.0, y0 = 1.2, rows = 3, z = -1.2, gap = 0.4) => {
    for (let j = 0; j < rows; j++) {
      p.box('#7a5238', w + 0.1, 0.04, 0.2, 0, y0 + j * gap - 0.19, z + 0.08, { skip: 'b' });
      for (let i = 0; i < n; i++) draw(-w / 2 + ((i + 0.5) * w) / n, y0 + j * gap, j * n + i);
    }
  };
  const box = (x: number, w: number, c: string) => p.box(c, w, 0.1, 0.5, x, y, cz, { skip: 'd', top: dim(c, 0.7) });
  if (kind === 'dango') {
    const three = ['#a9bf7c', '#f7f2e8', '#efa0b0'];
    for (let i = 0; i < 12; i++) {
      const x = -1.4 + (i % 6) * 0.196, z = cz + 0.17 - Math.floor(i / 6) * 0.24, q = (h: number): P3 => [x, y + 0.1 + h, z - h * 0.35];
      p.tube('#d8b47c', q(0), q(0.42), 0.007, 0.007, 3, '');
      three.forEach((c, j) => p.ball(c, ...q(0.15 + j * 0.095), 0.055, 0.052, 0.055, 0));
    }
    p.box('#6a4632', 1.3, 0.12, 0.56, -0.91, y, cz, { skip: 'd' });
    ember(0.85, 1.25);
    for (let i = 0; i < 6; i++) {
      const x = 0.36 + i * 0.196;
      p.tube('#d8b47c', [x, y + 0.23, cz - 0.2], [x, y + 0.23, cz + 0.32], 0.007, 0.007, 3, '');
      for (let j = 0; j < 3; j++) p.ball(i % 2 ? '#a8602c' : '#8a4b1f', x, y + 0.245, cz - 0.12 + j * 0.1, 0.05, 0.045, 0.05, 0);
    }
  } else if (kind === 'senbei') {
    ember(0.55, 1.9);
    const cr = (x: number, yy: number, z: number, t: number, q = 0.105) => p.turn([x, yy, z], [t, 0, 0], () => {
      p.tube('#7a4a22', [0, 0, 0], [0, 0.02, 0], q, q, 8, '', '#8a5626');
      p.lathe('#cf9450', [[q * 0.98, 0.021], [0, 0.03]], 8);
    });
    for (let i = 0; i < 14; i++) cr(-0.26 + (i % 7) * 0.26, y + 0.2, cz + (i < 7 ? 0.1 : -0.12), 0);
    for (let i = 0; i < 6; i++) p.box('#26312a', 0.09, 0.006, 0.12, -0.26 + ((i * 2) % 7) * 0.26, y + 0.236, cz + (i < 3 ? 0.1 : -0.12), { skip: 'd' });
    for (let j = 0; j < 3; j++) {
      const x = -1.42 + j * 0.34;
      p.tube('#b9c4c2', [x, y, cz], [x, y + 0.36, cz], 0.14, 0.14, 9, '');
      p.tube('#c8402f', [x, y + 0.36, cz], [x, y + 0.42, cz], 0.15, 0.14, 9, 'b');
      for (let i = 0; i < 3; i++) p.tube('#cf9450', [x, y + 0.02 + i * 0.11, cz], [x, y + 0.1 + i * 0.11, cz], 0.146, 0.146, 9, '');
    }
    shelf(6, (x, yy, i) => cr(x, yy, -1.16, 1.45, i % 3 ? 0.13 : 0.15), 2.8, 1.35, 2);
  } else if (kind === 'tea') {
    p.lathe(['#23211f', '#2e2b29', '#23211f'], [[0.16, 0], [0.25, 0.1], [0.24, 0.22], [0.09, 0.31]], 12, -1.2, y + 0.06, cz);
    p.ball('#4a4542', -1.2, y + 0.4, cz, 0.04, 0.04, 0.04, 0);
    p.tube('#23211f', [-1.0, y + 0.2, cz], [-0.86, y + 0.33, cz], 0.035, 0.025, 5, 'b');
    p.lathe('#5b3a28', [[0.28, 0], [0.24, 0.07]], 10, -1.2, y, cz);
    for (let i = 0; i < 8; i++) {
      const x = -0.5 + (i % 4) * 0.27, z = cz + (i < 4 ? 0.17 : -0.14), c = ['#e9e2d0', '#8fa9a0', '#c9785a', '#3d4a5c'][i % 4];
      p.lathe([c, c], [[0.05, 0], [0.095, 0.07], [0.1, 0.12]], 9, x, y, z);
      p.lathe('#8fbf4f', [[0.093, 0.1], [0, 0.104]], 9, x, y, z);
    }
    p.lathe(['#d8c08a', '#e6d3a4'], [[0.03, 0], [0.035, 0.07], [0.075, 0.17]], 8, 0.72, y, cz + 0.14);
    for (let i = 0; i < 6; i++) {
      const x = 0.98 + (i % 3) * 0.24;
      p.tube(['#3f6f4d', '#b93a27', '#c9a24a'][i % 3], [x, y, cz + (i < 3 ? 0.14 : -0.14)], [x, y + 0.24, cz + (i < 3 ? 0.14 : -0.14)], 0.085, 0.085, 9, 'b', '#f1e6cf');
    }
    shelf(7, (x, yy, i) => {
      p.tube(['#3f6f4d', '#6f8f4a', '#2f4b3a', '#c9a24a'][i % 4], [x, yy - 0.15, -1.1], [x, yy + 0.1, -1.1], 0.1, 0.1, 8, 'b');
      p.tube('#f4ecd8', [x, yy - 0.08, -1.1], [x, yy + 0.02, -1.1], 0.103, 0.103, 8, '');
    }, 2.9, 1.3, 2);
  } else if (kind === 'fans') {
    const fan = (x: number, yy: number, z: number, i: number, tilt: number, s: number) => p.turn([x, yy, z], [tilt, 0, (r() - 0.5) * 0.2], () => { const cell = p.cell(`fan${i % 6}`, 128, 128, FANS[i % 6], i % 6 === 3 ? '祭' : ''); p.sheet(cell, (u, v) => { const a = (u - 0.5) * 2, b = (v - 0.5) * 2, k = Math.max(Math.abs(a), Math.abs(b)) / (Math.hypot(a, b) || 1); return [a * k * s, -b * k * s * 0.96, 0.012]; }, 4, 4); p.box('#d8b47c', 0.022, s * 0.95, 0.016, 0, -s * 1.85, 0, { skip: 'd' }); });
    shelf(6, (x, yy, i) => fan(x, yy + 0.05, -1.1, i + Math.floor(i / 6), -0.08, 0.19), 3.0, 1.32, 2, -1.2, 0.5);
    for (let i = 0; i < 7; i++) fan(-1.38 + i * 0.46, y + 0.29, cz - 0.02 + (i % 2) * 0.06, i + 2, -0.42, 0.19);
    p.box('#6a4632', 3.2, 0.1, 0.34, 0, y, cz + 0.06, { skip: 'd' });
  } else if (kind === 'masks') {
    const mask = (x: number, yy: number, z: number, i: number, s: number, tilt = -0.06) => p.turn([x, yy, z], [tilt, 0, 0], () => p.sheet(p.cell(`mask${i % 6}`, 96, 112, MASKS[i % 6]), (u, v) => { const a = u * 2 - 1, b = v * 2 - 1; return [a * s, -b * s * 1.16, 0.34 * s * Math.sqrt(Math.max(0, 1.6 - a * a - b * b * 0.6))]; }, 4, 4));
    for (let j = 0; j < 3; j++) p.box('#5b3a28', 3.2, 0.05, 0.05, 0, 1.62 - j * 0.42 + 0.4, -1.12 + j * 0.02, { skip: 'b' });
    for (let j = 0; j < 3; j++) for (let i = 0; i < 7; i++) mask(-1.38 + i * 0.46 + (j % 2) * 0.05, 1.98 - j * 0.42, -1.06, i + j * 2 + (i > 3 ? 1 : 0), 0.165);
    for (let i = 0; i < 6; i++) mask(-1.3 + i * 0.52, y + 0.24, cz + 0.02, i * 5 + 3, 0.18, -0.6);
    p.box('#b93a27', 3.2, 0.08, 0.6, 0, y, cz, { skip: 'd' });
  } else if (kind === 'charms') {
    const charm = (x: number, yy: number, z: number, i: number, s: number, tilt = 0) => { const [a, b] = CHARMS[i % 6]; p.turn([x, yy, z], [tilt, 0, 0], () => { p.sheet(p.cell(`charm${i % 6}`, 64, 96, (c, w, h) => { c.fillStyle = a; c.beginPath(); c.moveTo(6, 22); c.lineTo(18, 12); c.lineTo(w - 18, 12); c.lineTo(w - 6, 22); c.lineTo(w - 4, h - 4); c.lineTo(4, h - 4); c.fill(); c.strokeStyle = b; c.lineWidth = 3; c.strokeRect(12, 26, w - 24, h - 38); glyphs(c, '御守', 14, 28, w - 28, h - 42, { vertical: true, fg: b }); circle(c, w / 2, 14, 7, '#f8f2e4'); c.strokeStyle = '#f8f2e4'; c.lineWidth = 4; c.beginPath(); c.arc(w / 2, 6, 8, 2.6, 6.8); c.stroke(); }, '御守'), (u, v) => [(u - 0.5) * s, (0.5 - v) * s * 1.5, 0.02 * Math.sin(u * Math.PI)], 2, 1, { sway: (_u, v) => v * 0.012, jitter: i * 1.7 }); }); };
    for (let j = 0; j < 3; j++) {
      p.box('#5b3a28', 3.1, 0.035, 0.035, 0, 2.05 - j * 0.38, -1.06, { skip: 'b' });
      for (let i = 0; i < 13; i++) charm(-1.44 + i * 0.24, 1.9 - j * 0.38, -1.03, i + j, 0.15);
    }
    for (let i = 0; i < 10; i++) {
      const c = CHARMS[i % 6][0];
      if (i < 5) p.box('#f4ecd8', 0.52, 0.06, 0.6, -1.2 + i * 0.6, y, cz, { skip: 'd', top: '#e6d8ba' });
      for (let j = 0; j < 2; j++) charm(-1.42 + i * 0.3 + (i % 2 ? -0.02 : 0.08), y + 0.1, cz + 0.16 - j * 0.27, i + (i >> 1), 0.13, -1.15);
      if (i === 9) p.box(c, 0.01, 0.01, 0.01, 0, y - 0.1, cz);
    }
    for (const e of [-1, 1]) daruma(p, e * 1.5, y, cz - 0.2, 0.15);
  } else if (kind === 'sweets') {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++) p.tube(p.v('#c79b62', 0.06), [-1.2 + j * 0.62, y + i * 0.13, cz], [-1.2 + j * 0.62, y + i * 0.13 + 0.115, cz], 0.27, 0.27, 12, 'b', '#dcb880');
    for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) {
      const a = i * 1.047, q = i === 6 ? 0 : 0.155;
      p.ball(j ? '#f7f2e8' : '#a5673a', -1.2 + j * 0.62 + Math.sin(a) * q, y + 0.42, cz + Math.cos(a) * q, 0.075, 0.055, 0.075, 0);
    }
    box(0.75, 1.6, '#4a2c22');
    for (let i = 0; i < 24; i++) p.ball(['#c98a45', '#b87838', '#d69a55'][i % 3], 0.05 + (i % 8) * 0.2, y + 0.13, cz + 0.16 - Math.floor(i / 8) * 0.16, 0.075, 0.05, 0.06, 0);
    shelf(5, (x, yy, i) => {
      p.box(['#c8506a', '#f1e6cf', '#3f6f4d'][i % 3], 0.42, 0.22, 0.16, x, yy - 0.15, -1.1, { skip: 'd' });
      p.box('#c9a24a', 0.43, 0.05, 0.165, x, yy - 0.07, -1.1, { skip: 'd' });
    }, 2.8, 1.3, 2);
  } else {
    const cols = ['#f06a8a', '#f5c542', '#5fb3d9', '#7cc07a', '#ffffff', '#c98ad8'];
    p.tube('#d3b374', [-1.5, y + 0.36, cz - 0.16], [1.5, y + 0.36, cz - 0.16], 0.15, 0.15, 9, 'ab', '#c9a866');
    for (let i = 0; i < 6; i++) p.tube('#8d6b43', [-1.36 + i * 0.54, y + 0.36, cz - 0.16], [-1.32 + i * 0.54, y + 0.36, cz - 0.16], 0.158, 0.158, 9, '');
    for (const e of [-1, 1]) p.box('#6a4632', 0.08, 0.3, 0.26, e * 1.2, y, cz - 0.16, { skip: 'd' });
    for (let i = 0; i < 14; i++) {
      const x = -1.4 + (i % 7) * 0.46, yy = y + 0.66 + Math.floor(i / 7) * 0.3 + (i % 2) * 0.05, z = cz - 0.16 + 0.08 * (i % 2);
      p.tube('#d8b47c', [x, y + 0.45, z], [x, yy, z], 0.008, 0.008, 3, '');
      for (let j = 0; j < 4; j++) {
        const a = (j * Math.PI) / 2 + i, q = (t: number, d: number): P3 => [x + Math.cos(t) * d, yy + Math.sin(t) * d, z + 0.03 + (d > 0.05 && t !== a ? 0.03 : 0)];
        p.tri([x, yy, z + 0.03], q(a, 0.13), q(a + 0.75, 0.11), C(cols[(i + (j % 2)) % 6]));
      }
      p.ball('#fff8e8', x, yy, z + 0.05, 0.018, 0.018, 0.018, 0);
    }
    for (let i = 0; i < 4; i++) { const x = -1.25 + i * 0.83; daruma(p, x, y, cz + 0.2, 0.125); }
    shelf(6, (x, yy, i) => { p.ball(cols[i % 6], x, yy - 0.04, -1.1, 0.12, 0.12, 0.12, 0); }, 2.8, 1.3, 2);
  }
}

// ——— Giá quẻ omikuji ———
/** Giá buộc quẻ xấu: khung gỗ mái nhỏ, bảy dây chi chít dải giấy trắng rung trong gió. Dài dọc trục X. */
export function omikujiRack(k: Kit, o: { w?: number; h?: number; wood?: Color; perWire?: number } = {}) {
  const { w = 1.8, h = 1.6, wood = INK.shu } = o, n = o.perWire ?? Math.round(w * 15), p = new Pen(k), r = rng(17), wires = Math.max(3, Math.round((h - 0.45) / 0.165));
  for (const e of [-1, 1]) {
    p.box(INK.stone, 0.24, 0.1, 0.24, e * w / 2, 0, 0, { skip: 'd' });
    p.box(wood, 0.09, h, 0.09, e * w / 2, 0.08, 0, { skip: 'd' });
    p.bar(wood, [e * w / 2, 0.34, 0], [e * w / 2, 0.1, 0.3], 0.06, 0.07);
    p.bar(wood, [e * w / 2, 0.34, 0], [e * w / 2, 0.1, -0.3], 0.06, 0.07);
  }
  p.box(wood, w + 0.3, 0.08, 0.07, 0, h - 0.02, 0); p.box(wood, w, 0.06, 0.05, 0, 0.3, 0, { skip: 'rl' });
  for (const e of [-1, 1]) for (let i = 0; i < 10; i++) {
    const W = (w + 0.6) / 10, x = -(w + 0.6) / 2 + (i + 0.5) * W;
    p.bar(p.v(i % 2 ? '#59616a' : '#656d75', 0.05), [x, h + 0.08, e * 0.36], [x, h + 0.3, 0], W - 0.01, 0.05, { skip: 'b' });
  }
  p.bar(INK.tileDark, [-w / 2 - 0.34, h + 0.33, 0], [w / 2 + 0.34, h + 0.33, 0], 0.09, 0.09);
  for (let j = 0; j < wires; j++) {
    const y = 0.5 + (j * (h - 0.62)) / (wires - 1); p.tube('#8d8a82', [-w / 2, y, 0], [w / 2, y, 0], 0.006, 0.006, 3, '');
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.07 + ((i + r() * 0.7) * (w - 0.14)) / n, c = r() < 0.12 ? '#f2c4cc' : dim('#f7f2e8', 0.9 + r() * 0.16), f = r() < 0.5 ? 1 : -1, ph = r() * 6.28, tilt = (r() - 0.5) * 0.5;
      p.sheet(p.white, (u, v) => [x + (u - 0.5) * 0.045, y + 0.022 - v * 0.044, f * 0.014], 1, 1, { color: c });
      for (const e of [-1, 1]) {
        const L = 0.075 + r() * 0.05;
        p.sheet(p.white, (u, v) => [x + (u - 0.5) * 0.026 + e * (0.012 + v * 0.028) + tilt * v * 0.04, y - 0.012 - v * L, f * (0.016 + v * 0.02) + e * 0.004], 1, 1, { color: c, sway: (_u, v) => v * 0.034, jitter: ph + e });
      }
    }
  }
  p.light(0, h * 0.6, 1.0, 2.6, 1.3); p.light(0, h * 0.6, -1.0, 2.6, 0.9); p.pool(0, 0.5, 2.2, 0.3);
  k.block(w + 0.2, 0.3, 0, 0, h);
}
/** Bàn rút quẻ: tủ trăm ngăn kéo và ống lắc lục giác. */
export function omikujiChest(k: Kit) {
  const p = new Pen(k), c = '#8a5a3c';
  p.box(c, 1.7, 1.5, 0.5, 0, 0, 0, { skip: 'd', to: '#a06c4a' }); p.box('#5b3a28', 1.8, 0.07, 0.58, 0, 1.5, 0);
  p.board(p.cell('drawers', 512, 384, (g, w, h) => {
    g.fillStyle = '#5b3a28'; g.fillRect(-PAD, -PAD, w + 8, h + 8);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 12; i++) { const x = (i * w) / 12, y = (j * h) / 8; g.fillStyle = (i * 7 + j * 3) % 5 ? '#b98558' : '#c69365'; g.fillRect(x + 2, y + 2, w / 12 - 4, h / 8 - 4); circle(g, x + w / 24, y + h / 8 - 11, 3, '#d9b65a'); g.fillStyle = '#2a1c16'; g.font = `700 15px ${FONT.body}`; g.textAlign = 'center'; g.fillText(String(j * 12 + i + 1), x + w / 24, y + 21); }
  }, '0123456789'), 1.6, 1.36, 0, 0.78, 0.262);
  p.lathe(['#9aa3a6', '#c2cacb', '#8b9497'], [[0.085, 0], [0.09, 0.02], [0.09, 0.3], [0, 0.305]], 6, 0.5, 1.57, 0);
  p.tube('#d8b47c', [0.5, 1.87, 0], [0.53, 2.0, 0.03], 0.008, 0.008, 4, 'b');
  p.turn([-0.3, 1.86, -0.12], [-0.1, 0, 0], () => {
    p.box('#5b3a28', 1.0, 0.5, 0.05, 0, -0.27, -0.03);
    p.board(p.cell('omikuji', 320, 144, (g, w, h) => {
      g.fillStyle = '#f4ecd8';
      g.fillRect(-PAD, -PAD, w + 8, h + 8);
      glyphs(g, 'おみくじ', w * 0.06, h * 0.1, w * 0.88, h * 0.8, { fg: '#b93a27' });
    }, 'おみくじ'), 0.94, 0.42, 0, -0.02, 0.002, [0.7, 0.5, 0.28]);
  });
  p.light(0, 1.6, 1.0, 2.4, 1.2); p.pool(0, 1.0, 2.0, 0.35); k.block(1.8, 0.6, 0, 0, 1.8);
}

// ——— Bậc đá ———
export interface StairSpec {
  /** Chân và đỉnh dốc [x, z] trong hệ của Kit. */
  from: [number, number]; to: [number, number];
  /** Cao độ mặt dốc trong cùng hệ; đoạn bằng tự thành chiếu nghỉ. */
  height: (x: number, z: number) => number;
  w?: number; rise?: number;
  /** Lan can: giữa, hai bên, hoặc không. */
  rail?: 'center' | 'sides' | null; railColor?: Color;
  moss?: number; petals?: boolean;
  /** Cắm cọc gỗ ghi số tại các bậc này. */
  markers?: number[];
}
export interface Stair {
  count: number;
  /** Cao độ mặt bậc chính xác tại (x, z); -Infinity khi ở ngoài. Dùng trong `ground`. */
  floor: Floor;
  /** (x, z) có nằm dưới bậc đá không. Lưới đất nên hạ khoảng 0,3 m ở đây để cỏ không trồi qua mặt bậc. */
  covers: (x: number, z: number, pad?: number) => boolean;
  /** Vị trí bậc thứ n (tính từ 1). */
  at: (n: number) => THREE.Vector3;
}
/** Đường bậc đá bám theo dốc, đá bó hai bên, rêu và cánh hoa rụng. 398 bậc tốn khoảng 10 nghìn tam giác. */
export function stoneStair(k: Kit, o: StairSpec): Stair {
  const { w = 3, rise = 0.15, rail = 'center', railColor = INK.shu, moss = 0.6, petals = true, markers = [] } = o, p = new Pen(k), r = p.r;
  let [A, B] = [o.from, o.to]; if (o.height(...A) > o.height(...B)) [A, B] = [B, A];
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]), dx = (B[0] - A[0]) / L, dz = (B[1] - A[1]) / L, yaw = Math.atan2(-dx, -dz), H = (s: number) => o.height(A[0] + dx * s, A[1] + dz * s), h0 = H(0);
  // Cắt dốc thành bậc: bậc i phủ đoạn cao từ i đến i + 1 lần `rise`
  const cut = [0], ds = 0.02; for (let s = 0, i = 1; s <= L; s += ds) while (H(s) >= h0 + i * rise - 1e-6) { cut.push(s); i++; }
  if (L - cut[cut.length - 1] < 0.12) cut.pop();
  const count = cut.length; cut.push(L);
  const topOf = (i: number) => h0 + (i + 1) * rise + 0.015;
  p.at(A[0], 0, A[1], yaw, () => { // trong hệ này đi lên là -Z, X là bề ngang
    for (let i = 0; i < count; i++) {
      const s0 = cut[i], s1 = cut[i + 1], y = topOf(i), slabs = Math.max(1, Math.round((s1 - s0) / 1.1)), n = Math.max(2, Math.round(w / 1.0));
      for (let q = 0; q < slabs; q++) {
        const a = s0 + ((s1 - s0) * q) / slabs, b = s0 + ((s1 - s0) * (q + 1)) / slabs; let x = -w / 2;
        for (let j = 0; j < n; j++) {
          const l = j === n - 1 ? w / 2 - x : (w / n) * (0.8 + r() * 0.4), edge = Math.abs(x + l / 2) / (w / 2), g = clamp((edge - 0.55) * 1.5 + noise2(i * 0.31, j * 1.7) - 0.55, 0, 1) * moss, t = p.v('#bab4a8', 0.09);
          p.box(blend('#8e887c', INK.moss, g * 0.8), l - 0.012, rise + (q ? 0 : 0.1), b - a + (q === slabs - 1 ? 0.03 : -0.01), x + l / 2, y - rise - (q ? 0 : 0.1), -(a + b) / 2, { skip: q ? 'bdrlf' : 'bdrl', top: blend(t, INK.moss, g * 0.6), to: blend('#a29c90', INK.moss, g * 0.6) });
          x += l;
        }
        if (petals) for (let j = 0; j < 4; j++) {
          const u = (r() < 0.5 ? -1 : 1) * (0.35 + 0.62 * Math.sqrt(r())), x0 = (u * w) / 2, z0 = -(a + r() * (b - a)), t = r() * 6.28, c = 0.035 + r() * 0.02;
          const v = (e: number, m: number): P3 => [x0 + Math.cos(t + e) * m, y + 0.008, z0 + Math.sin(t + e) * m];
          p.quad(v(0, c), v(-1.3, c * 0.6), v(-3.14, c), v(-4.9, c * 0.6), p.v('#f5cdd6', 0.08));
        }
      }
    }
    const curb = Math.max(2, Math.ceil(L / 1.3));
    for (const e of [-1, 1]) for (let i = 0; i < curb; i++) {
      const a = (i * L) / curb, b = ((i + 1) * L) / curb, x = e * (w / 2 + 0.17);
      p.mossy(moss, () => p.bar(p.v('#a39d90', 0.1), [x, H(a) - 0.08, -a], [x, H(b) - 0.08, -b + 0.012], 0.33, 0.9, { skip: 'd' }));
    }
    if (rail) for (const x of rail === 'center' ? [0] : [-w / 2 + 0.14, w / 2 - 0.14]) {
      const n = Math.max(1, Math.round(L / 1.9)), flat = (s: number) => rail === 'center' && Math.abs(H(Math.min(L, s + 0.5)) - H(Math.max(0, s - 0.5))) < 0.06;
      for (let i = 0; i < n; i++) {
        const a = 0.2 + (i * (L - 0.4)) / n, b = 0.2 + ((i + 1) * (L - 0.4)) / n; if (flat((a + b) / 2)) continue;
        const ya = H(a) + rise * 0.6, yb = H(b) + rise * 0.6;
        for (const [s, y] of i === n - 1 || flat(b + 0.95) ? [[a, ya], [b, yb]] : [[a, ya]]) {
          p.tube(railColor, [x, y - 0.2, -s], [x, y + 0.86, -s], 0.032, 0.032, 6, '');
          p.ball(INK.gold, x, y + 0.92, -s, 0.05, 0.055, 0.05, 0);
        }
        p.tube(railColor, [x, ya + 0.84, -a], [x, yb + 0.84, -b], 0.028, 0.028, 6, ''); p.tube(railColor, [x, ya + 0.44, -a], [x, yb + 0.44, -b], 0.02, 0.02, 5, '');
        if (Math.min(Math.abs(dx), Math.abs(dz)) < 0.01) k.at(A[0], 0, A[1], yaw, () => k.block(0.1, b - a, x, -(a + b) / 2, Math.max(ya, yb) + 0.9));
      }
    }
    for (const m of markers) if (m <= count) { const s = cut[m - 1] + 0.1, y = topOf(m - 1); p.at(w / 2 + 0.55, y - 0.3, -s, 0, () => { p.box('#7a5a40', 0.2, 1.5, 0.16, 0, 0, 0, { skip: 'd', top: '#c9a87c' }); p.board(p.cell(`step${m}`, 64, 256, (c, cw, ch) => { c.fillStyle = '#ead9b6'; c.fillRect(-PAD, -PAD, cw + 8, ch + 8); glyphs(c, `${m}`, 2, ch * 0.05, cw - 4, ch * 0.22, { fg: '#2a1c16' }); glyphs(c, '段目', 4, ch * 0.32, cw - 8, ch * 0.55, { vertical: true, fg: '#2a1c16' }); }, `${m}段目`), 0.17, 0.72, 0, 1.06, 0.084); }); }
  });
  const inv = (x: number, z: number) => { const ex = x - A[0], ez = z - A[1]; return [ex * dx + ez * dz, ex * dz - ez * dx]; };
  return {
    count,
    floor: (x, z) => {
      const [s, c] = inv(x, z);
      if (s < 0 || s > L || Math.abs(c) > w / 2 + 0.05) return -Infinity;
      let a = 0, b = count;
      while (b - a > 1) { const m = (a + b) >> 1; if (cut[m] <= s) a = m; else b = m; }
      return topOf(a);
    },
    covers: (x, z, pad = 0) => { const [s, c] = inv(x, z); return s > -pad && s < L + pad && Math.abs(c) < w / 2 + 0.15 + pad; },
    at: (n) => { const s = (cut[n - 1] + cut[n]) / 2; return new THREE.Vector3(A[0] + dx * s, topOf(n - 1), A[1] + dz * s).applyMatrix4(frameOf(k)); },
  };
}

// ——— Đèn đá ———
export type LanternKind = 'kasuga' | 'tachi' | 'yukimi';
/**
 * Đèn đá lớn. `kasuga`: sáu cạnh, mũ cuộn, cao 1,9 m. `tachi`: bốn cạnh bề thế, cao 2,6 m. `yukimi`: mũ rộng ba chân, cao 1,15 m, hợp bờ ao.
 * `moss` 0..1 lượng rêu phong. `lit: false` nếu muốn đèn tắt.
 */
export function stoneLantern(k: Kit, kind: LanternKind = 'kasuga', o: { s?: number; moss?: number; lit?: boolean; seed?: number; /** Vệt sáng trên đất; tắt khi đặt trên dốc. */ pool?: boolean } = {}) {
  const { s = 1, pool = true, moss = kind === 'kasuga' ? 0.85 : 0.5, lit = true, seed = 1 } = o, root = new Pen(k), st = '#a39f94', dk = '#8a867b', ph = (seed * 1.7) % 1;
  root.at(0, 0, 0, 0, () => {
    const p = root, flame = (y: number, r: number, h: number, seg: number, t0: number) => {
      if (lit) {
        p.glowing([2.7, 1.75, 0.8], () => p.lathe('#ffdf9a', [[r, y], [r, y + h]], seg, 0, 0, 0, t0));
        p.light(0, y + h / 2, 0, 2.6, 1.3);
        for (const [x, z] of [[1, 1], [-1, 1], [0, -1.3]]) p.light(x * 0.9, y * 0.75, z * 0.9, 2.4, 0.8);
        p.halo(0, y + h / 2, 0, 1.05);
        if (pool) p.pool(0, 0, 2.3, 0.4);
      } else p.lathe('#3a342c', [[r, y], [r, y + h]], seg, 0, 0, 0, t0);
    };
    p.mossy(moss, () => {
      if (kind === 'kasuga') {
        p.lathe([dk, st, st, dk], [[0.42, 0], [0.42, 0.1], [0.3, 0.16], [0.24, 0.24], [0.17, 0.26]], 6);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
          p.turn([Math.sin(a) * 0.3, 0.17, Math.cos(a) * 0.3], [0.7, a, 0], () => p.ball(st, 0, 0, 0, 0.1, 0.09, 0.04, 0));
        }
        p.lathe([st, st, dk, dk, st, st], [[0.135, 0.24], [0.12, 0.54], [0.15, 0.56], [0.15, 0.62], [0.12, 0.64], [0.135, 0.96]], 10);
        p.lathe([st, dk, st, st], [[0.15, 0.96], [0.3, 1.06], [0.34, 1.09], [0.34, 1.16], [0, 1.17]], 6);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          p.tube(st, [Math.sin(a) * 0.235, 1.16, Math.cos(a) * 0.235], [Math.sin(a) * 0.235, 1.46, Math.cos(a) * 0.235], 0.035, 0.035, 5, '');
        }
        p.lathe([st, st], [[0.24, 1.16], [0.24, 1.2]], 6); p.lathe(st, [[0.24, 1.42], [0.24, 1.46]], 6);
        for (const i of [1, 2, 4, 5]) {
          const a = (i + 0.5) * (Math.PI / 3) + (i > 2 ? Math.PI / 3 : 0) - Math.PI / 6;
          if (i === 2 || i === 4) p.turn([Math.sin(a) * 0.205, 1.2, Math.cos(a) * 0.205], [0, a, 0], () => p.box(dk, 0.2, 0.22, 0.02, 0, 0, 0, { skip: 'td' }));
        }
        p.lathe([dk, st, st, st, dk], [[0.2, 1.46], [0.4, 1.47], [0.41, 1.52], [0.24, 1.6], [0.13, 1.69], [0.1, 1.7]], 6);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2, q = (r: number, y: number): P3 => [Math.sin(a) * r, y, Math.cos(a) * r];
          p.tube(st, q(0.36, 1.52), q(0.46, 1.56), 0.045, 0.045, 5, '');
          p.tube(st, q(0.46, 1.56), q(0.45, 1.65), 0.045, 0.035, 5, '');
          p.tube(st, q(0.45, 1.65), q(0.385, 1.655), 0.035, 0.028, 5, 'b');
        }
        p.lathe([dk, st, dk, st, st, st], [[0.1, 1.69], [0.15, 1.74], [0.08, 1.77], [0.12, 1.83], [0.13, 1.89], [0.07, 1.97], [0, 2.04]], 8);
      } else if (kind === 'tachi') {
        p.box(p.v(dk), 1.25, 0.22, 1.25, 0, 0, 0, { skip: 'd' });
        p.box(p.v(st), 0.95, 0.2, 0.95, 0, 0.22, 0, { skip: 'd', taper: 0.94 });
        p.box(st, 0.6, 0.2, 0.6, 0, 0.42, 0, { skip: 'd', taper: 0.72 });
        p.box(st, 0.4, 0.42, 0.4, 0, 0.6, 0, { skip: 'td', taper: 0.8 });
        p.box(st, 0.32, 0.42, 0.32, 0, 1.02, 0, { skip: 'td', taper: 1.3 });
        p.box(dk, 0.42, 0.14, 0.42, 0, 1.44, 0, { skip: 't', taper: 1.72 });
        p.box(st, 0.76, 0.1, 0.76, 0, 1.58, 0);
        for (const x of [-1, 1]) for (const z of [-1, 1]) p.box(st, 0.1, 0.4, 0.1, x * 0.21, 1.68, z * 0.21, { skip: 'td' });
        for (const e of [-1, 1]) {
          p.box(st, 0.34, 0.06, 0.05, 0, 1.68, e * 0.23);
          p.box(st, 0.05, 0.06, 0.34, e * 0.23, 1.68, 0);
          p.box(st, 0.34, 0.05, 0.05, 0, 2.03, e * 0.23);
          p.box(st, 0.05, 0.05, 0.34, e * 0.23, 2.03, 0);
        }
        const E = (a: number, t: number): number => 2.1 + 0.34 * Math.pow(t, 1.6) + 0.12 * Math.pow(Math.abs(a), 3) * (1 - t), m = 6;
        for (let q = 0; q < 4; q++) p.turn([0, 0, 0], [0, (q * Math.PI) / 2, 0], () => {
          for (let i = 0; i < m; i++) {
            const a = (i / m) * 2 - 1, b = ((i + 1) / m) * 2 - 1;
            for (let j = 0; j < 3; j++) {
              const t0 = j / 3, t1 = (j + 1) / 3, R = (t: number) => 0.56 * (1 - t) + 0.12;
              p.quad([a * R(t0), E(a, t0), R(t0)], [b * R(t0), E(b, t0), R(t0)], [b * R(t1), E(b, t1), R(t1)], [a * R(t1), E(a, t1), R(t1)], p.v(st, 0.05));
            }
            p.quad([a * 0.66, E(a, 0) - 0.09, 0.66], [b * 0.66, E(b, 0) - 0.09, 0.66], [b * 0.68, E(b, 0), 0.68], [a * 0.68, E(a, 0), 0.68], C(st));
            p.quad([b * 0.66, E(b, 0) - 0.09, 0.66], [a * 0.66, E(a, 0) - 0.09, 0.66], [a * 0.2, 2.08, 0.2], [b * 0.2, 2.08, 0.2], C(dk));
          }
        });
        p.lathe([dk, st, st, st], [[0.12, 2.43], [0.2, 2.5], [0.12, 2.55], [0.17, 2.66], [0, 2.86]], 8);
      } else {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + ph, q = (r: number, y: number): P3 => [Math.sin(a) * r, y, Math.cos(a) * r];
          p.tube(st, q(0.42, 0), q(0.38, 0.2), 0.1, 0.08, 6, 'a');
          p.tube(st, q(0.38, 0.2), q(0.18, 0.4), 0.08, 0.09, 6, '');
        }
        p.lathe([dk, st, st], [[0.12, 0.36], [0.33, 0.4], [0.34, 0.47], [0, 0.48]], 6);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          p.tube(st, [Math.sin(a) * 0.23, 0.47, Math.cos(a) * 0.23], [Math.sin(a) * 0.23, 0.74, Math.cos(a) * 0.23], 0.035, 0.035, 4, '');
        }
        p.lathe([dk, dk, st, st, st], [[0.2, 0.74], [0.6, 0.75], [0.62, 0.79], [0.4, 0.9], [0.16, 0.97], [0, 0.985]], 12);
        p.lathe([dk, st, st], [[0.07, 0.97], [0.1, 1.02], [0.09, 1.08], [0, 1.16]], 8);
      }
    });
    if (kind === 'kasuga') flame(1.2, 0.2, 0.22, 6, 0); else if (kind === 'tachi') flame(1.74, 0.235, 0.29, 4, Math.PI / 4); else flame(0.48, 0.2, 0.26, 6, 0);
    const b = kind === 'tachi' ? 1.25 : 0.84; k.block(b * s, b * s, 0, 0, 2 * s);
  }, s);
}

// ——— Tường đất ———
export interface WallSpec { h?: number; /** Số vạch trắng ngang (năm vạch là hạng cao nhất). */ lines?: number; color?: Color; tile?: Color; /** Bịt mái ở đầu [trái, phải]. */ ends?: [boolean, boolean]; block?: boolean }
/** Tường đất nện 築地塀 mái ngói, dài `len` dọc trục X, tâm tại gốc, hai mặt như nhau. */
export function clayWall(k: Kit, len: number, o: WallSpec = {}) {
  const { h = 2.1, lines = 5, color = '#c0a077', tile = INK.tile, ends = [true, true], block = true } = o, p = new Pen(k), foot = 0.36, top = h - 0.42, X = len / 2, half = (y: number) => lerp(0.3, 0.23, (y - foot) / (top - foot)), n = Math.max(2, Math.round(len / 0.8));
  for (const e of [-1, 1]) for (let i = 0; i < Math.round(len / 0.7); i++) {
    const m = Math.round(len / 0.7), l = len / m;
    p.box(p.v(INK.stoneDark, 0.14), l - 0.014, foot * (0.94 + p.r() * 0.08), 0.24, -X + (i + 0.5) * l, 0, e * 0.23, { skip: 'd' });
  }
  for (const e of [1, -1]) p.at(0, 0, 0, e > 0 ? 0 : Math.PI, () => {
    const S = (x: number, y: number) => blend(dim(color, 0.93 + 0.12 * noise2(x * 0.5 + 7 * e, y * 1.3)), '#86684c', clamp(noise2(x * 0.9 + e * 5, y * 0.7 + 3) * 1.3 - 0.62 + (y < foot + 0.3 ? 0.25 : 0), 0, 0.55));
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
      const a = -X + (i * len) / n, b = a + len / n, y0 = lerp(foot, top, j / 4), y1 = lerp(foot, top, (j + 1) / 4);
      p.quad([a, y0, half(y0)], [b, y0, half(y0)], [b, y1, half(y1)], [a, y1, half(y1)], [S(a, y0), S(b, y0), S(b, y1), S(a, y1)]);
    }
    for (let i = 0; i < lines; i++) {
      const y = lerp(foot + 0.16, top - 0.1, lines === 1 ? 0.5 : i / (lines - 1)), t = 0.02;
      p.quad([-X, y - t, half(y) + 0.016], [X, y - t, half(y) + 0.016], [X, y + t, half(y) + 0.016], [-X, y + t, half(y) + 0.016], C('#ece2cc'));
    }
    // Mái ngói con
    const m = Math.round(len / 0.24), pt = len / m, zo = 0.56, yo = top + 0.13, yi = h - 0.06;
    p.box(INK.woodDark, len, 0.08, 0.1, 0, top - 0.01, 0.2, { skip: 'rl' });
    for (let i = 0; i < Math.round(len / 0.45); i++) {
      const q = len / Math.round(len / 0.45);
      p.bar('#7a5a40', [-X + (i + 0.5) * q, top + 0.13, 0.1], [-X + (i + 0.5) * q, top + 0.055, zo - 0.06], 0.06, 0.06, { skip: 'tb', front: INK.cap });
    }
    p.quad([X, yo - 0.05, zo], [-X, yo - 0.05, zo], [-X, top + 0.2, 0.1], [X, top + 0.2, 0.1], dim(INK.wood, 0.5));
    p.quad([-X, yo - 0.05, zo], [X, yo - 0.05, zo], [X, yo, zo], [-X, yo, zo], C(INK.tileDark));
    for (let i = 0; i < m; i++) {
      const a = -X + i * pt, c = a + pt / 2, rb = pt * 0.22, up = 0.055, lo = p.v(tile, 0.09), hi = dim(lo, 0.85), pan = dim(lo, 0.78);
      p.quad([a, yo, zo], [c - rb, yo, zo], [c - rb, yi, 0.05], [a, yi, 0.05], pan);
      p.quad([c - rb, yo, zo], [c, yo + up, zo], [c, yi + up, 0.05], [c - rb, yi, 0.05], [lo, lo, hi, hi]);
      p.quad([c, yo + up, zo], [c + rb, yo, zo], [c + rb, yi, 0.05], [c, yi + up, 0.05], [lo, lo, hi, hi]);
      p.quad([c + rb, yo, zo], [a + pt, yo, zo], [a + pt, yi, 0.05], [c + rb, yi, 0.05], pan);
      const D = (j: number): P3 => [c + Math.cos((j * Math.PI) / 3) * rb * 1.15, yo + 0.012 + Math.sin((j * Math.PI) / 3) * rb * 1.15, zo + 0.02];
      for (let j = 0; j < 4; j++) p.tri(D(0), D(j + 1), D(j + 2), blend(tile, '#c8ccc8', 0.25));
    }
  });
  const sec = 5;
  for (let i = 0; i < sec; i++) p.bar(i % 2 ? tile : p.v(tile, 0.08), [-X + (i * len) / sec, h + 0.05, 0], [-X + ((i + 1) * len) / sec, h + 0.05, 0], 0.2, 0.2, { skip: 'fbd' });
  p.tube(INK.tileDark, [-X - 0.02, h + 0.16, 0], [X + 0.02, h + 0.16, 0], 0.08, 0.08, 7, 'ab');
  ends.forEach((on, i) => {
    if (!on) return;
    const e = i ? 1 : -1;
    p.at(e * X, 0, 0, (e * Math.PI) / 2, () => {
      p.box(INK.stoneDark, 0.6, foot * 0.96, 0.1, 0, 0, -0.06, { skip: 'd' });
      p.quad([-0.3, foot, 0], [0.3, foot, 0], [0.23, top, 0], [-0.23, top, 0], dim(color, 0.94));
      p.slab(INK.plaster, [[-0.5, top + 0.1], [0.5, top + 0.1], [0.05, h - 0.02], [-0.05, h - 0.02]], 0.05, INK.woodDark);
      p.slab(blend(tile, '#ffffff', 0.12), [[-0.15, h - 0.12], [0.15, h - 0.12], [0.18, h + 0.1], [0, h + 0.3], [-0.18, h + 0.1]], 0.09, INK.tileDark);
    });
  });
  if (block) k.block(len, 0.6, 0, 0, h);
}

// ——— Vườn khô ———
export interface GardenSpec { w?: number; d?: number; /** Dựng tường đất ở các cạnh: 0 trước, 1 phải, 2 sau, 3 trái. */ walls?: number[]; /** Hiên gỗ để ngồi ngắm ở cạnh trước. */ veranda?: boolean; gravel?: Color; seed?: number }
interface Stone { x: number; z: number; rx: number; ry: number; rz: number }
/** Mười lăm hòn đá chia năm nhóm 5-2-3-2-3 như Ryōan-ji, trong ô 16 × 8 m. */
const STONES: { x: number; z: number; rx: number; rz: number; set: Stone[] }[] = [
  { x: -5.5, z: 0.7, rx: 1.75, rz: 1.1, set: [{ x: -0.2, z: -0.2, rx: 0.72, ry: 0.98, rz: 0.52 }, { x: 0.75, z: 0.15, rx: 0.5, ry: 0.42, rz: 0.38 }, { x: -1.0, z: 0.2, rx: 0.4, ry: 0.34, rz: 0.34 }, { x: 0.1, z: 0.55, rx: 0.36, ry: 0.2, rz: 0.26 }, { x: -0.55, z: 0.62, rx: 0.24, ry: 0.16, rz: 0.2 }] },
  { x: -2.7, z: -2.4, rx: 1.15, rz: 0.66, set: [{ x: -0.2, z: 0, rx: 0.62, ry: 0.36, rz: 0.34 }, { x: 0.62, z: 0.1, rx: 0.3, ry: 0.22, rz: 0.24 }] },
  { x: 0.7, z: -1.2, rx: 1.2, rz: 0.85, set: [{ x: 0, z: -0.12, rx: 0.52, ry: 0.72, rz: 0.42 }, { x: 0.65, z: 0.2, rx: 0.36, ry: 0.3, rz: 0.3 }, { x: -0.6, z: 0.28, rx: 0.3, ry: 0.18, rz: 0.24 }] },
  { x: 2.9, z: 1.7, rx: 1.0, rz: 0.64, set: [{ x: 0.1, z: 0, rx: 0.6, ry: 0.26, rz: 0.36 }, { x: -0.6, z: 0.08, rx: 0.24, ry: 0.2, rz: 0.2 }] },
  { x: 5.7, z: -0.8, rx: 1.45, rz: 1.0, set: [{ x: 0.15, z: -0.25, rx: 0.8, ry: 0.62, rz: 0.46 }, { x: -0.75, z: 0.12, rx: 0.38, ry: 0.46, rz: 0.3 }, { x: 0.5, z: 0.48, rx: 0.34, ry: 0.18, rz: 0.24 }] },
];
function gravelMaterial(isles: THREE.Vector4[], color: Color) {
  const m = new THREE.MeshLambertMaterial({ color });
  m.onBeforeCompile = (s) => {
    s.uniforms.uIsle = { value: isles };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG; varying vec3 vTx,vTz;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=position.xz; vTx=normalMatrix*vec3(1.,0.,0.); vTz=normalMatrix*vec3(0.,0.,1.);');
    // Luống sỏi cào: song song cạnh dài, bốn vòng đồng tâm quanh mỗi nhóm đá
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vG; varying vec3 vTx,vTz; uniform vec4 uIsle[${isles.length}]; float gFade,gWave,gGrain; vec2 gDir;
      float gh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float gn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float ring=1e4, ph=vG.y; gDir=vec2(0.,1.);
        for(int i=0;i<${isles.length};i++){ vec2 q=vG-uIsle[i].xy; float l=length(q/uIsle[i].zw), dd=(1.-1./max(l,1e-3))*length(q); if(dd<.72&&dd<ring){ ring=dd; ph=dd; gDir=normalize(q/(uIsle[i].zw*uIsle[i].zw)); } }
        float w=max(fwidth(vG.x),fwidth(vG.y))*1.1; float k=6.28318/.144; gFade=smoothstep(.1,.03,w); gWave=ph*k;
        vec2 pb=vG*74.; pb.x+=.5*mod(floor(pb.y),2.); float near=smoothstep(.022,.004,w); // từng viên sỏi nhỏ, chỉ hiện khi nhìn gần
        gGrain=((gh(floor(pb))-.5)*.9-smoothstep(.3,.62,length(fract(pb)-.5))*.55)*near+(gn(vG*2.3)+gn(vG*9.)*.6-.8)*.16;
        float edge=ring<1e3?smoothstep(.69,.72,ring):0.;
        diffuseColor.rgb*=1.-.2*gFade*(.5+.5*cos(gWave))+gGrain*.22-edge*.12;`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(vTx*gDir.x+vTz*gDir.y)*sin(gWave)*.62*gFade+(vTx*gGrain+vTz*gGrain)*.35);');
  };
  return m;
}
/** Vườn khô 枯山水: sỏi trắng cào gợn, 15 hòn đá trên năm đảo rêu. Không cho giẫm lên. Tốn thêm 1 lệnh vẽ cho mặt sỏi. */
export function dryGarden(k: Kit, o: GardenSpec = {}) {
  const { w = 16, d = 8, walls = [], veranda = false, gravel = '#dcd5c5', seed = 1 } = o, p = new Pen(k), sx = w / 16, sz = d / 8, y = 0.06, r = rng(seed + 40);
  const isles = STONES.map((g) => new THREE.Vector4(g.x * sx, g.z * sz, g.rx, g.rz));
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, y, 0), gravelMaterial(isles, gravel));
  mesh.applyMatrix4(frameOf(k)); mesh.receiveShadow = true; k.group.add(mesh);
  for (const [i, g] of STONES.entries()) {
    const cx = g.x * sx, cz = g.z * sz, seg = 22, rings = 3; // đảo rêu gò thấp, mép gợn
    const M = (a: number, t: number): P3 => {
      const e = 1 + 0.07 * Math.sin(a * 5 + i) + 0.05 * Math.sin(a * 9 + i * 3), q = t * e;
      return [cx + Math.sin(a) * g.rx * q * 0.97, y - 0.02 + 0.13 * (1 - t * t) * (0.8 + 0.6 * noise2(Math.sin(a) * t * 3 + i * 7, Math.cos(a) * t * 3)) + (t < 1 ? 0.035 : 0), cz + Math.cos(a) * g.rz * q * 0.97];
    };
    for (let a = 0; a < seg; a++) for (let t = 0; t < rings; t++) {
      const A = (a / seg) * 6.2832, B = ((a + 1) / seg) * 6.2832, t0 = t / rings, t1 = (t + 1) / rings, c = blend('#5e713f', '#86935a', noise2(a * 0.8 + i, t * 1.3));
      p.quad(M(A, t1), M(B, t1), M(B, t0), M(A, t0), t === rings - 1 ? dim(c, 0.86) : c);
    }
    for (let j = 0; j < 7; j++) {
      const a = r() * 6.28, q = 0.35 + r() * 0.5;
      p.ball('#77874f', cx + Math.sin(a) * g.rx * q, y + 0.08, cz + Math.cos(a) * g.rz * q, 0.14 + r() * 0.1, 0.06, 0.12 + r() * 0.08, 0, '#8d9a62');
    }
    g.set.forEach((s, j) => p.rock(['#77736b', '#6a6862', '#837d72', '#716a60'][(i + j) % 4], cx + s.x, y + s.ry * 0.25, cz + s.z, s.rx, s.ry * 0.82, s.rz, i * 5 + j + 2, 0.55, j ? 1 : 2));
  }
  for (const side of [0, 1, 2, 3]) { // viền đá và rãnh sỏi thẫm
    const A = (side % 2 ? d : w) / 2 + 0.34, O = (side % 2 ? w : d) / 2, n = Math.round((A * 2) / 1.1);
    p.turn([0, 0, 0], [0, (side * Math.PI) / 2, 0], () => {
      for (let i = 0; i < n; i++) p.box(p.v('#8f8b80', 0.12), (A * 2) / n - 0.012, 0.16, 0.2, -A + ((i + 0.5) * A * 2) / n, 0, O + 0.1, { skip: 'd' });
    });
    if (walls.includes(side)) k.at(0, 0, 0, (side * Math.PI) / 2, () => k.at(0, 0, O + 0.72, 0, () => clayWall(k, A * 2 + 0.9, { h: 1.95, lines: 0, color: '#ae8d68', block: false })));
  }
  if (veranda) k.at(0, 0, d / 2 + 1.15, 0, () => engawa(k, w + 0.6, 1.6));
  k.block(w + 0.4, d + 0.4, 0, 0, 1.2);
}
/** Hiên gỗ thấp để ngồi ngắm vườn, dài dọc trục X. Đi lên được: mặt sàn cao 0,45 m. */
export function engawa(k: Kit, len: number, depth = 1.6, y = 0.45): Floor {
  const p = new Pen(k);
  planks(p, len, depth, y, 0, '#a17a55');
  for (const e of [-1, 1]) {
    p.box('#7a5a40', len, 0.13, 0.06, 0, y - 0.13, e * (depth / 2 - 0.02), { skip: 'd' });
    p.box('#7a5a40', 0.06, 0.13, depth, e * (len / 2 - 0.02), y - 0.13, 0, { skip: 'd' });
  }
  const n = Math.max(2, Math.round(len / 1.9));
  for (let i = 0; i <= n; i++) for (const e of [-1, 1]) {
    const x = -len / 2 + 0.12 + (i * (len - 0.24)) / n;
    p.box('#6a4b38', 0.12, y - 0.1, 0.12, x, 0, e * (depth / 2 - 0.12), { skip: 'td' });
    p.box(INK.stone, 0.24, 0.06, 0.24, x, 0, e * (depth / 2 - 0.12), { skip: 'd' });
  }
  return (x, z) => (Math.abs(x) <= len / 2 && Math.abs(z) <= depth / 2 ? y : 0);
}

// ——— Hàng tượng Jizō ———
export interface JizoSpec { cols?: number; rows?: number; gap?: number; /** Bậc đá mỗi hàng cao, sâu bao nhiêu. */ step?: number; depth?: number; /** Tỉ lệ tượng có chong chóng 0..1. */ wheels?: number; seed?: number }
export interface JizoRow { /** Gọi mỗi khung hình; `wind` 0..2 đổi tốc độ chong chóng. */ update(dt: number, wind?: number): void; count: number; w: number; d: number }
/** Các hàng tượng Jizō nhỏ mũ len đỏ, yếm đỏ, chong chóng quay, đứng trên bậc đá dọc trục X, mặt +Z. Dùng instancing: 4 lệnh vẽ cho mọi số lượng. */
export function jizoRow(k: Kit, o: JizoSpec = {}): JizoRow {
  const { cols = 24, rows = 3, gap = 0.4, step = 0.28, depth = 0.44, wheels = 0.8, seed = 5 } = o, p = new Pen(k), r = rng(seed), w = cols * gap + 0.3, d = rows * depth, frame = frameOf(k), n = cols * rows;
  for (let j = 0; j < rows; j++) {
    const m = Math.max(2, Math.round(w / 1.2));
    for (let i = 0; i < m; i++) p.mossy(0.5, () => p.box(p.v('#989286', 0.1), w / m - 0.012, step * (j + 1), depth + (j ? 0 : 0.02), -w / 2 + ((i + 0.5) * w) / m, 0, d / 2 - (j + 0.5) * depth, { skip: 'd' }));
  }
  const stone = partGeometry((q) => {
    const c = '#a9a59b', e = '#b4b0a5';
    q.lathe([dim(c, 0.8), c, c, c, c], [[0.12, 0], [0.125, 0.03], [0.085, 0.045], [0.1, 0.16], [0.078, 0.29], [0.035, 0.335]], 9); q.ball(e, 0, 0.42, 0, 0.092, 0.105, 0.09, 1);
    q.ball(c, 0, 0.235, 0.085, 0.05, 0.035, 0.03, 0);
    for (const s of [-1, 1]) {
      q.tube(c, [s * 0.08, 0.29, 0], [s * 0.05, 0.225, 0.075], 0.032, 0.03, 5, '');
      q.turn([s * 0.035, 0.415, 0.0885], [0, s * 0.38, s * -0.22], () => q.quad([-0.02, -0.004, 0], [0.02, -0.004, 0], [0.02, 0.004, 0], [-0.02, 0.004, 0], C('#4a463f')));
    }
    q.quad([-0.013, 0.372, 0.083], [0.013, 0.372, 0.083], [0.013, 0.378, 0.085], [-0.013, 0.378, 0.085], C('#6b655b'));
  });
  const knit = partGeometry((q) => {
    const a = C('#ffffff'), b = dim('#ffffff', 0.8);
    q.lathe([b, a, a, a], [[0.104, 0.44], [0.108, 0.47], [0.094, 0.52], [0.055, 0.555], [0, 0.565]], 10);
    q.ball(a, 0, 0.58, 0, 0.028, 0.026, 0.028, 0);
    for (let i = 0; i < 8; i++) {
      const P = (t: number, y: number, R: number): P3 => { const u = (t / 8 - 0.5) * 3.5; return [Math.sin(u) * R, y, Math.cos(u) * R * 0.96]; }, y0 = 0.185 + 0.05 * Math.pow(Math.abs(i / 7 - 0.5) * 2, 2), y1 = 0.185 + 0.05 * Math.pow(Math.abs((i + 1) / 7 - 0.57) * 2, 2);
      q.quad(P(i, y0, 0.128), P(i + 1, y1, 0.128), P(i + 1, 0.33, 0.062), P(i, 0.33, 0.062), i % 2 ? a : b);
    }
  });
  const stick = partGeometry((q) => q.tube('#d8c8a0', [0, 0, 0], [0, 0.52, 0], 0.006, 0.006, 4, ''));
  const wheel = partGeometry((q) => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, R = 0.088, P = (t: number, m: number, z: number): P3 => [Math.cos(t) * m, Math.sin(t) * m, z], c = i % 2 ? C('#ffffff') : dim('#ffffff', 0.72);
      q.tri([0, 0, 0.012], P(a, R, 0.005), P(a + 0.72, R * 0.96, 0.036), c);
      q.tri([0, 0, 0.012], P(a + 0.72, R * 0.96, 0.036), P(a + 1.0, R * 0.42, 0.012), dim(c, 0.8));
    }
    q.ball('#ffffff', 0, 0, 0.02, 0.012, 0.012, 0.012, 0);
  });
  const spin = { value: 0 }, turning = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  turning.onBeforeCompile = (s) => {
    s.uniforms.uSpin = spin;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uSpin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat id=fract(sin(dot(instanceMatrix[3].xz,vec2(12.9898,78.233)))*43758.5453), ang=uSpin*(.55+id*.9)+id*6.28; transformed.xy=mat2(cos(ang),sin(ang),-sin(ang),cos(ang))*transformed.xy;');
  };
  const spots: { m: THREE.Matrix4; cap: string; wheel: string | null }[] = [], caps = ['#c4302b', '#c4302b', '#d0392f', '#b52a2a', '#c4302b', '#e07a8a', '#f0e6d8'], hues = ['#f06a8a', '#f5c542', '#5fb3d9', '#7cc07a', '#ffffff', '#f08a4a'];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const s = 0.92 + r() * 0.24;
    spots.push({ m: new THREE.Matrix4().compose(new THREE.Vector3((i - (cols - 1) / 2) * gap + (r() - 0.5) * 0.04, step * (j + 1), d / 2 - (j + 0.42) * depth), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (r() - 0.5) * 0.24), new THREE.Vector3(s, s, s)), cap: caps[Math.floor(r() * caps.length)], wheel: r() < wheels ? hues[Math.floor(r() * hues.length)] : null });
  }
  const candles = Array.from({ length: Math.ceil(cols / 4) }, (_, i) => new THREE.Vector3((i * 4 + 1.5 - (cols - 1) / 2) * gap, step, d / 2 + 0.05));
  /** Ánh nến hắt lên từng pho tượng, tính một lần cho mỗi bản sao. */
  const candlelight = (list: typeof spots) => new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((s) => {
    const q = new THREE.Vector3().setFromMatrixPosition(s.m), e = candles.reduce((v, c) => v + 0.075 / (0.05 + c.distanceToSquared(q)), 0.05);
    return [e, e * 0.6, e * 0.28];
  })), 3);
  const put = (g: THREE.BufferGeometry, m: THREE.Material, list: typeof spots, local: THREE.Matrix4 | null, tint: ((s: (typeof spots)[number]) => string) | null, shadow: boolean) => {
    g.setAttribute('aNight', candlelight(list));
    const mesh = new THREE.InstancedMesh(g, m, list.length);
    list.forEach((s, i) => { mesh.setMatrixAt(i, frame.clone().multiply(s.m).multiply(local ?? new THREE.Matrix4())); if (tint) mesh.setColorAt(i, new THREE.Color(tint(s))); });
    mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.computeBoundingSphere(); k.group.add(mesh);
  };
  const lean = new THREE.Matrix4().makeRotationX(-0.1).setPosition(0.125, 0, 0.09), hub = lean.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.52, 0.01)), windy = spots.filter((s) => s.wheel);
  put(stone, templeMaterial, spots, null, null, true);
  put(knit, templeMaterial, spots, null, (s) => s.cap, true);
  put(stick, templeMaterial, windy, lean, null, false);
  put(wheel, turning, windy, hub, (s) => s.wheel!, false);
  // Đèn cầy và hoa cúng ở hàng đầu
  for (let i = 0; i < cols; i += 4) {
    const x = (i + 1.5 - (cols - 1) / 2) * gap, z = d / 2 - 0.07;
    p.tube('#e9e2d0', [x, step, z], [x, step + 0.09, z], 0.035, 0.04, 7, '');
    p.glowing([3.4, 2.1, 0.9], () => p.ball('#ffd98a', x, step + 0.11, z, 0.026, 0.04, 0.026, 0));
    p.light(x, step + 0.2, z + 0.12, 2.4, 1.6);
    p.halo(x, step + 0.12, z, 0.5);
    if (i % 8 === 0) p.pool(x + gap * 2, d / 2 + 0.6, 1.7, 0.36);
    const f = x + gap * 2;
    if (f < w / 2 - 0.1) {
      p.tube('#8fb0b5', [f, step, z], [f, step + 0.12, z], 0.03, 0.04, 6, '');
      for (let q = 0; q < 4; q++) p.ball(['#f5c542', '#ffffff', '#f06a8a', '#c98ad8'][q], f + Math.sin(q * 1.6) * 0.04, step + 0.17 + q * 0.012, z + Math.cos(q * 1.6) * 0.04, 0.03, 0.028, 0.03, 0);
    }
  }
  k.block(w, d + 0.1, 0, 0, 1.2);
  let t = r() * 50;
  return { count: n, w, d, update: (dt, wind = 1) => { t += dt; spin.value -= dt * wind * (2.2 + 5.5 * Math.pow(0.5 + 0.5 * Math.sin(t * 0.55 + Math.sin(t * 0.23) * 2), 2)); } };
}

// ——— Cờ phướn ———
export interface BannerSpec { text: string; bg?: string; fg?: string; border?: string; h?: number; w?: number }
/** Cờ phướn nobori, mỗi chỗ một lá: cột tre, vải bay trong gió. Mọi lá cùng chữ dùng chung một ô chữ. */
export function banners(k: Kit, spots: { x: number; z: number; y?: number; ry?: number }[], o: BannerSpec) {
  const { text, bg = '#c8321f', fg = '#fbf4e6', border = '#fbf4e6', h = 3.6, w = 0.62 } = o, p = new Pen(k), L = h - 1.15, n = [...text].length;
  const cell = p.cell(`nobori:${text}:${bg}`, 96, Math.min(512, Math.max(256, n * 70)), (c, cw, ch) => { c.fillStyle = bg; c.fillRect(-PAD, -PAD, cw + 8, ch + 8); c.strokeStyle = border; c.lineWidth = 3; c.strokeRect(6, 6, cw - 12, ch - 12); glyphs(c, text, 12, ch * 0.05, cw - 24, ch * 0.9, { vertical: true, fg }); }, text);
  spots.forEach((s, i) => p.at(s.x, s.y ?? 0, s.z, s.ry ?? 0, () => {
    p.box(INK.stoneDark, 0.3, 0.12, 0.3, 0, 0, 0, { skip: 'd', taper: 0.85 });
    p.tube('#dcd0b0', [0, 0.1, 0], [0, h, 0], 0.028, 0.02, 6, 'b');
    p.tube('#dcd0b0', [-0.04, h - 0.1, 0], [w + 0.08, h - 0.08, 0], 0.014, 0.012, 5, 'b');
    for (let j = 0; j < 6; j++) p.box(bg, 0.07, 0.05, 0.02, 0.03, h - 0.3 - (j * (L - 0.1)) / 5, 0);
    p.sheet(cell, (u, v) => [0.055 + u * w, h - 0.14 - v * L, Math.sin(v * 5 + u * 2.5 + i) * 0.05 * u], 4, 8, { sway: (u, v) => u * 0.1 * (0.35 + v), jitter: i * 1.3 });
    p.light(0.3, h * 0.35, 0.9, h * 0.8, 0.9); p.pool(0.3, 0.5, 1.7, 0.28);
  }));
}
