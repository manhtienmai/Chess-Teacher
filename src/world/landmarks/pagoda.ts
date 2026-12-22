import * as THREE from 'three';
import { clamp, lerp } from '../../core/math';
import { shared, type Color, type Kit } from '../kit';

/*
 * Tháp năm tầng 五重塔 và bộ mái chùa dùng chung.
 *
 *   pagoda(k)          tháp gần, đứng ở gốc toạ độ, cao 19,6 m
 *   pagodaFar(k)       bóng tháp cho đường chân trời (dưới 3k tam giác)
 *   pagodaFloor(x, z)  độ cao nền đá và bậc thềm để người chơi bước lên
 *   hipRoof(k, {...})  mái chóp, mái váy, mái nhập mẫu 入母屋
 *   brackets(k, {...}) dải đấu củng ba bậc 三手先
 *   koran(k, {...})    lan can son 高欄
 *
 * Mọi thứ gộp vào MỘT mesh cho mỗi Kit; riêng `pagoda` thêm chuông gió và vũng sáng đêm (tổng 3 lệnh vẽ).
 * Đèn đêm nướng sẵn vào đỉnh, bật theo `shared.glow`, nên không cần gọi cập nhật gì mỗi khung hình.
 */

type P = [number, number, number];
type UV = [number, number];

// ——— Vật liệu ———

const COLOR_GLSL = /* glsl */ `
  float tileHash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  /** Hoa văn tính theo mét, tự tan thành màu trung bình khi quá nhỏ trên màn hình nên không gây răng cưa. */
  vec3 pattern(vec3 c, vec4 t){
    float kind = floor(t.z + .5), pitch = t.w * .01;
    if (kind < .5) return c;
    vec2 m = t.xy * .005;
    float u = m.x / max(pitch, .01), wu = fwidth(u), across = clamp(1.5 - wu * 2.4, 0., 1.);
    if (kind > 5.5) {                                           // 6: trần ô vuông 格天井
      float v = m.y / pitch, e = min(min(fract(u), 1. - fract(u)), min(fract(v), 1. - fract(v)));
      return mix(c, vec3(.36, .06, .03), mix(.3, smoothstep(.1 + wu, .1, e), across));
    }
    if (kind > 3.5) {                                           // 4: đá lát, 5: ván sàn
      float row = kind > 4.5 ? 5. : pitch * .62, s = m.y / row, ws = fwidth(s);
      u += kind > 4.5 ? 0. : .5 * mod(floor(s), 2.);
      float joint = kind > 4.5 ? .035 : .022;
      float ju = smoothstep(joint + wu, joint, min(fract(u), 1. - fract(u))), js = kind > 4.5 ? 0. : smoothstep(joint * 1.6 + ws, joint * 1.6, min(fract(s), 1. - fract(s)));
      return c * (1. + (tileHash(floor(vec2(u, s))) - .5) * .16 * across) * (1. - .34 * max(ju, js) * across);
    }
    if (kind > 2.5) return mix(c, vec3(.52, .052, .022), mix(.76, smoothstep(.07, .17, abs(fract(u) - .5)), across));  // 3: rui vẽ
    float s = m.y / .235, ws = fwidth(s), f = fract(s), near = clamp(1.35 - ws * 2.2, 0., 1.);
    float age = sin(m.x * .9 + 1.7 * sin(m.y * .8)) * sin(m.x * .37 + m.y * .6 + 2.);
    c *= 1. + age * .09;
    c = mix(c, c * vec3(1.02, 1.08, .92), smoothstep(.2, .9, age));
    c *= 1. + (tileHash(vec2(floor(s), floor(u) + kind * 7.)) - .5) * .30 * near;
    c *= 1. - near * (.46 * smoothstep(.13 + ws, .0, f) - .12 * smoothstep(.55, 1., f));       // hàng ngói chồng mép
    if (kind > 1.5) c *= mix(.94, .60 + .62 * smoothstep(.10, .34, abs(fract(u) - .5)), across); // 2: sống ngói vẽ cho mái xa
    return c;
  }`;

/** Gỗ son, ngói, đồng, đá: màu đỉnh, ánh đèn hắt nướng sẵn (chỉ sáng khi trời tối), hoa văn ngói và độ bóng. */
function carvedMaterial(swing = false) {
  const m = new THREE.MeshLambertMaterial({ flatShading: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = shared.glow;
    s.uniforms.uTime = shared.time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCol, aLit, aTile; varying vec4 vCol, vTile; varying vec3 vLit; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCol = vec4(aCol.rgb * aCol.rgb, aCol.a); vLit = aLit.rgb * aLit.rgb * 3.; vTile = aTile;
        ${swing ? `
        float ph = instanceMatrix[3].x * 2.1 + instanceMatrix[3].z * 1.3 + instanceMatrix[3].y;
        vec2 sway = .13 * vec2(sin(uTime * 4.6 + ph), sin(uTime * 3.9 + ph * 1.7)) * (.6 + .4 * sin(uTime * .5 + ph));
        transformed.xz += transformed.y * sway;` : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vCol, vTile; varying vec3 vLit; uniform float uGlow;${COLOR_GLSL}`)
      .replace('#include <color_fragment>', 'vec3 carvedColor = pattern(vCol.rgb, vTile); diffuseColor.rgb *= carvedColor;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vLit * carvedColor / max(vCol.rgb, vec3(.012)) * uGlow;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          vec3 halfway = normalize(directionalLights[0].direction + geometryViewDir);
          reflectedLight.indirectDiffuse *= 1. + .28 * (1. - uGlow) * step(vTile.z, .5) * smoothstep(.6, -.4, (vec4(normal, 0.) * viewMatrix).y); // sân sáng hắt ngược lên gỗ
          reflectedLight.directDiffuse += reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(.04)) * vCol.a * pow(saturate(dot(normal, halfway)), 26.) * .55;
        #endif`);
  };
  m.customProgramCacheKey = () => `carved${swing}`;
  m.userData.shared = true;
  return m;
}
const carved = carvedMaterial(), carvedSwing = carvedMaterial(true);

interface Paint { r: number; g: number; b: number; shine: number; kind: number; pitch: number; /** Tự sáng về đêm, thay cho đèn hắt. */ own?: P; /** Bắt thêm ánh đèn, cho đầu rui và tường trắng. */ catches?: number }
const enum Pattern { None, Tile, FarTile, FarRafter, Paving, Plank, Coffer }
function paint(c: Color, shine = 0, kind = Pattern.None, pitch = 0, own?: Color, power = 1): Paint {
  const k = new THREE.Color(c), o = own === undefined ? null : new THREE.Color(own);
  return { r: k.r, g: k.g, b: k.b, shine, kind, pitch, own: o ? [o.r * power, o.g * power, o.b * power] : undefined };
}
const tone = (p: Paint, k: number): Paint => ({ ...p, r: p.r * k, g: p.g * k, b: p.b * k });

const RED = paint('#c04a32', 0.05), RED_DEEP = paint('#a03a28', 0.05), RED_DARK = paint('#74291d'), RED_PALE = paint('#cc5c40', 0.05);
const PLASTER = { ...paint('#f2e9da'), catches: 0.1 }, SOFFIT = paint('#ecdcc4'), PALE = { ...paint('#f6e6ae'), catches: 0.2 }, LATTICE = paint('#4a8f6d', 0.08);
const TILE_PAN = paint('#4d565b', 0.25, Pattern.Tile, 27), TILE_RIB = paint('#6c777c', 0.45, Pattern.Tile, 27), TILE_FAR = paint('#5d676c', 0.2, Pattern.FarTile, 27);
const RIDGE = paint('#3f474c', 0.3), RIDGE_TOP = paint('#6b757a', 0.45), DISC = paint('#87929a', 0.4);
const BRONZE = paint('#77754f', 0.9), GILT = paint('#d9b05a', 1);
const WINDOW = paint('#2a2320', 0, Pattern.None, 0, '#ff9a3c', 0.62);
const STONE = paint('#b9b2a6', 0, Pattern.Paving, 120), STONE_CAP = paint('#cfc8ba'), STONE_DARK = paint('#98917f');
const PLANK = paint('#b98d63', 0.06, Pattern.Plank, 16);

// ——— Ánh đèn hắt ———

/** Cường độ sáng tại điểm p có pháp tuyến n (toạ độ của công trình). */
type Light = (p: P, n: P) => number;
/** Màu đèn 2700 K sau khi hắt lên gỗ. */
const LAMP: P = [1, 0.6, 0.25];

/** Dãy đèn giấu quanh một khung chữ nhật, tắt dần theo khoảng cách. */
function ringLight(hx: number, hz: number, y: number, power: number, range: number): Light {
  return (p, n) => {
    let x = clamp(p[0], -hx, hx), z = clamp(p[2], -hz, hz);
    if (x === p[0] && z === p[2]) { if (hx - Math.abs(x) < hz - Math.abs(z)) x = x < 0 ? -hx : hx; else z = z < 0 ? -hz : hz; }
    const dx = x - p[0], dy = y - p[1], dz = z - p[2], d = Math.hypot(dx, dy, dz) + 1e-4;
    return (power * Math.max(0, ((n[0] * dx + n[1] * dy + n[2] * dz) / d) * 0.8 + 0.2)) / (1 + (d / range) ** 2);
  };
}
const sum = (...list: Light[]): Light => (p, n) => list.reduce((s, f) => s + f(p, n), 0);

// ——— Thợ chạm ———

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P): P => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const move = (a: P, d: P, k: number): P => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

/** Gom tam giác kèm màu, đèn hắt, hoa văn vào các mảng nén; mỗi đỉnh 32 byte. */
class Carver {
  light: Light | null = null;
  /** Bóng tối trong hốc: nhân vào màu theo vị trí trong khung hiện tại. */
  shade: ((p: P) => number) | null = null;
  private n = 0;
  private pos = new Float32Array(0);
  private nor = new Int8Array(0);
  private col = new Uint8Array(0);
  private lit = new Uint8Array(0);
  private tile = new Int16Array(0);
  private base = new THREE.Matrix4();
  private f = { x: 0, y: 0, z: 0, c: 1, s: 0 };

  root(m: THREE.Matrix4) { this.base.copy(m); return this; }

  /** Vẽ trong khung con: tịnh tiến rồi xoay quanh trục y. */
  at(x: number, y: number, z: number, ry: number, fn: () => void) {
    const keep = this.f, c = Math.cos(ry), s = Math.sin(ry);
    this.f = { x: keep.x + keep.c * x + keep.s * z, y: keep.y + y, z: keep.z - keep.s * x + keep.c * z, c: keep.c * c - keep.s * s, s: keep.s * c + keep.c * s };
    fn();
    this.f = keep;
  }
  /** Bốn mặt nhà: z hướng ra ngoài, x chạy dọc mặt. `half` nửa chiều dài mặt, `out` khoảng cách từ tâm. */
  sides(w: number, d: number, fn: (half: number, out: number, front: boolean) => void) {
    for (let i = 0; i < 4; i++) this.at(0, 0, 0, (i * Math.PI) / 2, () => (i % 2 ? fn(d / 2, w / 2, false) : fn(w / 2, d / 2, true)));
  }

  private grow() {
    const cap = Math.max(6144, this.pos.length / 3) * 2;
    const copy = <T extends Float32Array | Int8Array | Uint8Array | Int16Array>(to: T, from: T) => { to.set(from); return to; };
    this.pos = copy(new Float32Array(cap * 3), this.pos); this.nor = copy(new Int8Array(cap * 4), this.nor); this.col = copy(new Uint8Array(cap * 4), this.col);
    this.lit = copy(new Uint8Array(cap * 4), this.lit); this.tile = copy(new Int16Array(cap * 4), this.tile);
  }

  tri(a: P, b: P, c: P, q: Paint, ua?: UV, ub?: UV, uc?: UV) {
    const f = this.f, e = this.base.elements;
    const put = (p: P): P => [f.x + f.c * p[0] + f.s * p[2], f.y + p[1], f.z - f.s * p[0] + f.c * p[2]];
    const A = put(a), B = put(b), C = put(c), n = unit(cross(sub(B, A), sub(C, A)));
    const N = unit([e[0] * n[0] + e[4] * n[1] + e[8] * n[2], e[1] * n[0] + e[5] * n[1] + e[9] * n[2], e[2] * n[0] + e[6] * n[1] + e[10] * n[2]]);
    if (this.n + 3 > this.pos.length / 3) this.grow();
    for (const [w, l, uv] of [[A, a, ua], [B, b, ub], [C, c, uc]] as const) {
      const i = this.n++, j = i * 4, k = this.shade ? this.shade(l) : 1;
      this.pos[i * 3] = e[0] * w[0] + e[4] * w[1] + e[8] * w[2] + e[12];
      this.pos[i * 3 + 1] = e[1] * w[0] + e[5] * w[1] + e[9] * w[2] + e[13];
      this.pos[i * 3 + 2] = e[2] * w[0] + e[6] * w[1] + e[10] * w[2] + e[14];
      for (let m = 0; m < 3; m++) this.nor[j + m] = N[m] * 127;
      const rgb: P = [q.r * k, q.g * k, q.b * k], L = q.own || !this.light ? 0 : this.light(w, n) + (q.catches ?? 0), dim = 1 / (1 + 0.55 * L * Math.max(...rgb));
      for (let m = 0; m < 3; m++) {
        this.col[j + m] = Math.sqrt(Math.min(1, rgb[m])) * 255 + 0.5;
        const glow = q.own ? q.own[m] : L * dim * LAMP[m] * (rgb[m] + 0.012);
        this.lit[j + m] = Math.sqrt(clamp(glow / 3, 0, 1)) * 255 + 0.5;
      }
      this.col[j + 3] = q.shine * 255;
      this.tile[j] = (uv ? uv[0] : 0) * 200; this.tile[j + 1] = (uv ? uv[1] : 0) * 200; this.tile[j + 2] = q.kind; this.tile[j + 3] = q.pitch;
    }
  }
  /** Tứ giác, các đỉnh ngược chiều kim đồng hồ khi nhìn từ ngoài. */
  quad(a: P, b: P, c: P, d: P, q: Paint, uv?: [UV, UV, UV, UV]) {
    this.tri(a, b, c, q, uv?.[0], uv?.[1], uv?.[2]);
    this.tri(a, c, d, q, uv?.[0], uv?.[2], uv?.[3]);
  }
  /** Tứ giác tự quay mặt ra xa điểm `inside`. */
  face(a: P, b: P, c: P, d: P, q: Paint, inside: P) {
    const n = cross(sub(c, a), sub(d, b)), o = sub(mid(a, c), inside);
    if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] >= 0) this.quad(a, b, c, d, q); else this.quad(a, d, c, b, q);
  }

  /** Hộp theo trục. `skip` bỏ các mặt khuất: x X y Y z Z (chữ thường là phía âm). */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, q: Paint, skip = '') {
    const v = (i: number, j: number, k: number): P => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0];
    const uv = (p: P, k: number): UV => (k === 0 ? [p[2], p[1]] : k === 1 ? [p[0], p[2]] : [p[0], p[1]]);
    const put = (name: string, k: number, a: P, b: P, c: P, d: P) => { if (!skip.includes(name)) this.quad(a, b, c, d, q, q.kind ? [uv(a, k), uv(b, k), uv(c, k), uv(d, k)] : undefined); };
    put('Z', 2, v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1));
    put('z', 2, v(1, 0, 0), v(0, 0, 0), v(0, 1, 0), v(1, 1, 0));
    put('X', 0, v(1, 0, 1), v(1, 0, 0), v(1, 1, 0), v(1, 1, 1));
    put('x', 0, v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), v(0, 1, 0));
    put('Y', 1, v(0, 1, 1), v(1, 1, 1), v(1, 1, 0), v(0, 1, 0));
    put('y', 1, v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1));
  }
  /** Đấu gỗ: khối vuông vát chân, cạnh trên `w`, đặt tại (x, y, z), xoay `ry`. */
  block(x: number, y: number, z: number, w: number, h: number, q: Paint, ry = 0, foot = 0.66, plain = false) {
    this.at(x, y, z, ry, () => {
      const t = w / 2, s = t * foot, m = h * 0.5;
      for (const [r0, y0, r1, y1] of plain ? [[s, 0, t, h]] : [[s, 0, t, m], [t, m, t, h]])
        for (let i = 0; i < 4; i++) this.at(0, 0, 0, (i * Math.PI) / 2, () => this.quad([-r0, y0, r0], [r0, y0, r0], [r1, y1, r1], [-r1, y1, r1], q));
      this.quad([-s, 0, -s], [s, 0, -s], [s, 0, s], [-s, 0, s], q);
    });
  }
  /** Thanh gỗ nối hai điểm (tâm tiết diện). `tip` màu đầu thanh, `cut` độ vát dưới đầu, `cap` đoạn bịt đầu nhạt màu. */
  beam(a: P, b: P, w: number, h: number, q: Paint, o: { tip?: Paint; tail?: Paint; cut?: number; cap?: number; top?: boolean } = {}) {
    const d = unit(sub(b, a)), r = unit(cross(d, [0, 1, 0])), u = cross(r, d);
    const at = (p: P, i: number, j: number): P => move(move(p, r, (i * w) / 2), u, (j * h) / 2);
    const part = (s: P, e: P, c: Paint, cut: number) => {
      const e0 = cut ? move(e, d, -cut) : e, mm = mid(s, e);
      for (const i of [-1, 1]) {
        this.face(at(s, i, -1), at(e0, i, -1), at(e0, i, 1), at(s, i, 1), c, mm);
        if (cut) this.face(at(e0, i, -1), at(e, i, 0.1), at(e, i, 1), at(e0, i, 1), c, mm);
      }
      this.face(at(s, -1, -1), at(s, 1, -1), at(e0, 1, -1), at(e0, -1, -1), c, mm);
      if (cut) this.face(at(e0, -1, -1), at(e0, 1, -1), at(e, 1, 0.1), at(e, -1, 0.1), c, mm);
      if (o.top) this.face(at(s, -1, 1), at(s, 1, 1), at(e, 1, 1), at(e, -1, 1), c, mm);
    };
    const cut = o.cut ?? 0, e = o.cap ? move(b, d, -o.cap) : b;
    part(a, e, q, cut);
    if (o.cap) part(e, b, o.tip ?? q, 0);
    if (o.tip) this.face(at(b, -1, cut ? 0.1 : -1), at(b, 1, cut ? 0.1 : -1), at(b, 1, 1), at(b, -1, 1), o.tip, a);
    if (o.tail) this.face(at(a, -1, -1), at(a, 1, -1), at(a, 1, 1), at(a, -1, 1), o.tail, b);
  }
  /** Tay đấu 肘木 nằm ngang: hai đầu vát, đầu gỗ quét màu nhạt. */
  arm(x: number, y: number, z: number, len: number, w: number, h: number, q: Paint, ry = 0) {
    this.at(x, y, z, ry, () => { for (const s of [-1, 1]) this.beam([0, h / 2, 0], [(s * len) / 2, h / 2, 0], w, h, q, { tip: PALE, cut: h * 0.9 }); });
  }
  /** Đinh tròn úp trên mặt đứng, quay ra +z. */
  stud(x: number, y: number, z: number, r: number, h: number, q: Paint) {
    const at = (i: number, k: number, dz: number): P => [x + r * k * Math.sin((i * Math.PI) / 3), y + r * k * Math.cos((i * Math.PI) / 3), z + dz];
    for (let i = 0; i < 6; i++) { this.quad(at(i + 1, 1, 0), at(i, 1, 0), at(i, 0.6, h), at(i + 1, 0.6, h), q); this.tri(at(i + 1, 0.6, h), at(i, 0.6, h), [x, y, z + h * 1.2], q); }
  }
  /** Khối tròn xoay, biên dạng [bán kính, cao] đi từ dưới lên. */
  lathe(x: number, y: number, z: number, prof: UV[], seg: number, q: Paint | Paint[], turn = 0) {
    this.at(x, y, z, turn, () => {
      for (let j = 0; j + 1 < prof.length; j++) {
        const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], c = Array.isArray(q) ? q[j % q.length] : q;
        for (let i = 0; i < seg; i++) {
          const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
          const p = (r: number, t: number, h: number): P => [r * Math.sin(t), h, r * Math.cos(t)];
          if (r0 > 1e-5) this.tri(p(r0, a, y0), p(r0, b, y0), p(r1, b, y1), c);
          if (r1 > 1e-5) this.tri(p(r0, a, y0), p(r1, b, y1), p(r1, a, y1), c);
        }
      }
    });
  }
  /** Đùn biên dạng [sang phải, lên cao] dọc một đường. Màu có thể khác nhau theo cạnh biên dạng. */
  sweep(prof: UV[], path: P[], q: Paint | Paint[], end?: Paint) {
    const rings = path.map((p, i) => {
      const d = sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]), l = Math.hypot(d[0], d[2]) || 1, r: P = [-d[2] / l, 0, d[0] / l];
      return prof.map(([u, v]): P => [p[0] + r[0] * u, p[1] + v, p[2] + r[2] * u]);
    });
    for (let i = 0; i + 1 < rings.length; i++)
      for (let j = 0; j + 1 < prof.length; j++) this.quad(rings[i][j], rings[i + 1][j], rings[i + 1][j + 1], rings[i][j + 1], Array.isArray(q) ? q[j % q.length] : q);
    if (end) {
      const a = rings[0], z = rings[rings.length - 1];
      for (let j = 1; j + 1 < prof.length; j++) { this.tri(z[0], z[j + 1], z[j], end); this.tri(a[0], a[j], a[j + 1], end); }
    }
  }
  /** Tấm phẳng cắt theo hình (có thể khoét lỗ), dựng đứng trong mặt x-y, dày `t` theo z. */
  plate(shape: THREE.Shape, t: number, q: Paint, x = 0, y = 0, z = 0, ry = 0, s = 1) {
    const g = new THREE.ExtrudeGeometry(shape, { depth: t / s, bevelEnabled: false, curveSegments: 3 }), p = g.attributes.position;
    const v = (i: number): P => [p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s - t / 2];
    this.at(x, y, z, ry, () => { for (let i = 0; i < p.count; i += 3) this.tri(v(i), v(i + 1), v(i + 2), q); });
    g.dispose();
  }

  get triangles() { return this.n / 3; }
  geometry(): THREE.BufferGeometry | null {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 4), 4, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true));
    g.setAttribute('aLit', new THREE.BufferAttribute(this.lit.slice(0, n * 4), 4, true));
    g.setAttribute('aTile', new THREE.BufferAttribute(this.tile.slice(0, n * 4), 4));
    this.n = 0;
    this.pos = new Float32Array(0); this.nor = new Int8Array(0); this.col = new Uint8Array(0); this.lit = new Uint8Array(0); this.tile = new Int16Array(0);
    return g;
  }
}

/** Ma trận hiện tại của Kit, đọc qua hàm công khai `lamp`. */
function kitMatrix(k: Kit): THREE.Matrix4 {
  const p = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]].map(([x, y, z]) => { k.lamp(x, y, z, 0); return k.lamps.pop()!.p; });
  return new THREE.Matrix4().makeBasis(p[1].sub(p[0]), p[2].sub(p[0]), p[3].sub(p[0])).setPosition(p[0]);
}
const shops = new WeakMap<Kit, Carver>();
/** Mỗi Kit có một thợ chạm; mesh chung được gắn vào nhóm khi Kit hoàn tất. */
function carver(k: Kit): Carver {
  let c = shops.get(k);
  if (!c) {
    const made = (c = new Carver()), finish = k.finish.bind(k);
    shops.set(k, made);
    k.finish = () => {
      const g = made.geometry();
      if (g) { const m = new THREE.Mesh(g, carved); m.castShadow = m.receiveShadow = true; m.name = 'carved'; k.group.add(m); }
      return finish();
    };
  }
  c.light = c.shade = null;
  return c.root(kitMatrix(k));
}

// ——— Mái ———

export interface HipRoofOptions {
  /** Bề rộng theo x và chiều sâu theo z, đo ở mép ngói. */
  w: number; d: number;
  /** Từ mép ngói (giữa cạnh) lên đỉnh mái. */
  rise: number;
  /** Thân nhà bên dưới [rộng, sâu] tính tới tim cột: rui và trần chạy vào tới đây. */
  body: [number, number];
  /** Mái váy: lỗ [rộng, sâu] nơi mái gặp thân tầng trên. */
  inner?: [number, number];
  /** Mái nhập mẫu 入母屋: chiều dài nóc theo x (kể cả phần chìa ra ngoài đầu hồi). */
  ridge?: number;
  /** Đầu nóc: mặt quỷ 鬼瓦 hay đuôi cá 鴟尾. */
  finial?: 'oni' | 'shibi';
  /** Góc mái vểnh lên và chìa ra. */
  lift?: number; push?: number;
  /** Độ võng của mái 0..0.5. */
  sag?: number;
  /** Khoảng cách hàng ngói và rui. */
  tile?: number; rafter?: number;
  /** Đấu củng vươn ra bao xa thì gặp xà đỡ rui. */
  reach?: number;
  /** Hệ số cỡ gỗ, ngói nóc: 1 cho tháp, khoảng 1,5 cho chính điện. */
  heft?: number;
  /** Sức sáng đèn hắt dưới mái ban đêm (0 tắt) và cao độ đèn so với mép ngói. */
  light?: number; lightY?: number;
  /** Trần ô vuông trong lòng nhà, để nhìn từ dưới lên không thấy trời (mặc định có). */
  ceiling?: boolean;
  /** Bản rẻ tiền cho hậu cảnh: ngói, rui chỉ là hoa văn. */
  far?: boolean;
}

/** Tiết diện dưới mái [lùi vào từ mép, cao so với mép ngói], nhân với `heft`. */
const EAVE = {
  tile: 0.075, board: [0.05, 0.12], fascia: [0.1, 0.205], flyTip: 0.125, flySlope: 0.15, kioi: [0.8, 0.265], baseTip: 0.83, baseSlope: 0.36,
  rafter: [0.085, 0.085], cap: 0.05, purlin: 0.11,
};
/** Cao độ đáy xà đỡ rui 丸桁 so với mép ngói, để đặt đỉnh cụm đấu củng. */
export const purlinY = (w: number, body: number, reach: number, heft = 1) =>
  (-EAVE.kioi[1] - EAVE.rafter[1] - EAVE.purlin) * heft + EAVE.baseSlope * ((w - body) / 2 - reach - EAVE.kioi[0] * heft);

const ONI = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.46, 0); s.quadraticCurveTo(-0.66, 0.02, -0.62, 0.2); s.quadraticCurveTo(-0.5, 0.18, -0.47, 0.3); s.quadraticCurveTo(-0.44, 0.62, -0.27, 0.8); s.quadraticCurveTo(-0.16, 0.92, 0, 0.94);
  s.quadraticCurveTo(0.16, 0.92, 0.27, 0.8); s.quadraticCurveTo(0.44, 0.62, 0.47, 0.3); s.quadraticCurveTo(0.5, 0.18, 0.62, 0.2); s.quadraticCurveTo(0.66, 0.02, 0.46, 0); s.lineTo(-0.46, 0);
  return s;
})();
const SHIBI = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.4, 0); s.lineTo(0.3, 0); s.quadraticCurveTo(0.5, 0.3, 0.46, 0.66); s.quadraticCurveTo(0.4, 1.0, 0.12, 1.16); s.quadraticCurveTo(-0.06, 1.24, -0.2, 1.18);
  s.quadraticCurveTo(-0.02, 1.06, 0, 0.86); s.quadraticCurveTo(-0.02, 0.62, -0.22, 0.56); s.quadraticCurveTo(-0.36, 0.52, -0.4, 0.4); s.lineTo(-0.4, 0);
  return s;
})();
/** Ngói mặt quỷ 鬼瓦 cao `s`, quay ra +z, có ngói sừng 鳥衾 vươn lên phía trước. */
function oniTile(b: Carver, [x, y, z]: P, s: number, ry: number) {
  b.at(x, y, z, ry, () => {
    b.plate(ONI, 0.2 * s, RIDGE_TOP, 0, 0, 0, 0, s);
    b.plate(ONI, 0.08 * s, RIDGE, 0, 0.12 * s, 0.13 * s, 0, s * 0.68);
    b.stud(0, 0.42 * s, 0.17 * s, 0.17 * s, 0.09 * s, DISC);
    const r = 0.11 * s, hex: UV[] = [0, 1, 2, 3, 4, 5, 6].map((i) => [r * Math.cos((i * Math.PI) / 3), r * Math.sin((i * Math.PI) / 3)]);
    b.sweep(hex, [[0, 0.86 * s, -0.5 * s], [0, 0.93 * s, 0.1 * s], [0, 1.16 * s, 0.5 * s]], RIDGE_TOP, DISC);
  });
}
const GEGYO = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.quadraticCurveTo(-0.2, -0.04, -0.34, -0.28); s.quadraticCurveTo(-0.4, -0.5, -0.2, -0.5); s.quadraticCurveTo(-0.16, -0.74, 0, -0.9);
  s.quadraticCurveTo(0.16, -0.74, 0.2, -0.5); s.quadraticCurveTo(0.4, -0.5, 0.34, -0.28); s.quadraticCurveTo(0.2, -0.04, 0, 0);
  return s;
})();

/** Biên dạng sống mái: chân rộng, hai lớp ngói lót, ngói úp trên cùng. Đi từ trái sang phải. */
const ridgeProfile = (s: number): UV[] => {
  const half: UV[] = [[0.15, -0.1], [0.15, 0.07], [0.105, 0.075], [0.105, 0.15], [0.135, 0.155], [0.13, 0.185], [0.06, 0.25]];
  return [...half, ...half.map(([u, v]): UV => [-u, v]).reverse()].map(([u, v]) => [u * s, v * s]);
};
const RIDGE_PAINT = [RIDGE, RIDGE_TOP, RIDGE, RIDGE_TOP, RIDGE_TOP, RIDGE_TOP, RIDGE_TOP, RIDGE_TOP, RIDGE_TOP, RIDGE_TOP, RIDGE, RIDGE_TOP, RIDGE];
/** Các điểm chia dọc mép mái, dày hơn về phía góc cong. */
const EAVE_US = [-1, -0.93, -0.86, -0.78, -0.69, -0.58, -0.4, 0, 0.4, 0.58, 0.69, 0.78, 0.86, 0.93, 1];
const EAVE_US_FAR = [-1, -0.8, -0.5, 0.5, 0.8, 1];

/**
 * Mái ngói bốn phía với mép cong 軒反り. Gốc y = 0 là mặt ngói ở giữa mép mái.
 * Ba kiểu: `inner` → mái váy quanh thân; `ridge` → nhập mẫu 入母屋; không có cả hai → mái chóp.
 * Dưới mái có hai tầng rui đầu nhạt màu, trần trắng, xà đỡ rui. Đặt bằng `k.at(x, y, z, ry, () => hipRoof(k, {...}))`.
 */
export function hipRoof(k: Kit, o: HipRoofOptions) {
  const b = carver(k), [bw, bd] = o.body, light = o.light ? ringLight(bw / 2 + 0.5, bd / 2 + 0.5, o.lightY ?? -2.4, o.light, 2.4) : null;
  roof(b, o, light);
  if (o.ceiling === false) return;
  const H = o.heft ?? 1, y = purlinY(o.w, bw, o.reach ?? 0.8, H) + 0.1 * H, x = bw / 2, z = bd / 2;
  b.light = light;
  b.quad([-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z], { ...SOFFIT, kind: Pattern.Coffer, pitch: 55 }, [[0, 0], [bw, 0], [bw, bd], [0, bd]]);
}

/** Trả về vị trí treo chuông gió ở bốn góc (toạ độ của mái). */
function roof(b: Carver, o: HipRoofOptions, light: Light | null): P[] {
  const { w, d, rise, inner, ridge = 0, push = 0.1, sag = 0.3, tile = 0.27, rafter = 0.25, reach = 0.8, heft: H = 1, far = false, finial = 'oni' } = o;
  const L = Math.max(o.lift ?? w * 0.045, 1e-4), verge = ridge / 2, rows = far ? 2 : tile > 0.32 ? 4 : 6;
  const hx0 = inner ? inner[0] / 2 : Math.max(0, (w - d) / 2), hz0 = inner ? inner[1] / 2 : Math.max(0, (d - w) / 2);
  const bend = (t: number) => Math.max(0, (t - 0.4) / 0.6) ** 2.2, fall = (v: number) => clamp(v, 0, 1.2) ** 1.6;
  const prof = (v: number) => rise * (1 - v - sag * v * (1 - v));
  /** Đầu hồi lùi vào sau mép chìa. */
  const gable = verge ? verge - 0.55 * H : 0, vGable = verge ? clamp((gable - hx0) / (w / 2 - hx0), 0, 1) : 0, vHip = verge ? clamp((verge - hx0) / (w / 2 - hx0), 0, 1) : 0;
  const hooks: P[] = [];
  const day = b.shade;

  b.sides(w, d, (A, C, front) => {
    const a0 = front ? hx0 : hz0, c0 = front ? hz0 : hx0, wing = front ? verge : 0, vTop = front ? 0 : vGable;
    const run = C - c0, along = (v: number) => lerp(a0, A, v), out = (v: number) => lerp(c0, C, v), length = Math.hypot(run, rise);
    /** Mặt ngói tại hoành độ x, v = 0 ở đỉnh và 1 ở mép. */
    const top = (x: number, v: number, dy = 0): P => {
      const ext = Math.max(along(v), wing), t = ext > 1e-5 ? Math.min(1, Math.abs(x) / ext) : 0, g = bend(t);
      const up = wing ? L * 0.55 * (1 - v) ** 2 * Math.min(1, Math.abs(x) / wing) ** 3 : 0;
      return [x + Math.sign(x) * push * v * g * t, prof(v) + L * g * fall(v) + up + dy, out(v) + push * v * g];
    };
    /** Điểm dưới mái: lùi vào q mét từ mép, u = -1..1 dọc cạnh (vát chéo sẵn ở góc). */
    const under = (u: number, q: number, dy: number): P => {
      const v = 1 - q / run, t = Math.min(1, Math.abs(u)), g = bend(t), out1 = push * v * g;
      return [u * (A - q) + Math.sign(u) * out1 * t, L * g * fall(v) + dy, C - q + out1];
    };
    const startV = (x: number) => { const m = Math.abs(x); return Math.max(vTop, m <= Math.max(a0, wing) ? 0 : (m - a0) / (A - a0)); };

    // — Mặt ngói —
    b.light = null;
    const n = Math.max(4, Math.round((2 * A) / tile)), p = (2 * A) / n, dip = 0.034, q = far ? 1 : n;
    const s = (v: number) => (1 - v) * length;
    if (far) {
      for (let i = 0; i + 1 < EAVE_US_FAR.length; i++)
        for (let j = 0; j < rows; j++) {
          const v = [lerp(vTop, 1, j / rows), lerp(vTop, 1, (j + 1) / rows)], at = (m: number, r: number) => EAVE_US_FAR[m] * Math.max(along(v[r]), wing);
          const [xa, xb, xc, xd] = [at(i, 1), at(i + 1, 1), at(i + 1, 0), at(i, 0)];
          b.quad(top(xa, v[1]), top(xb, v[1]), top(xc, v[0]), top(xd, v[0]), TILE_FAR, [[xa, s(v[1])], [xb, s(v[1])], [xc, s(v[0])], [xd, s(v[0])]]);
        }
    }
    for (let i = far ? n : -1; i < n; i++) {
      const xa = Math.max(-A, -A + (i + 0.5) * p), xm = -A + (i + 1) * p, xb = Math.min(A, -A + (i + 1.5) * p), xs = [xa, xm, xb], v0 = xs.map(startV);
      const m = Math.max(1, Math.ceil((1 - Math.min(...v0)) * rows)), at = (e: number, j: number) => lerp(v0[e], 1, j / m), us = [i + 0.02, i + 0.5, i + 0.98].map((u) => u * 0.27);
      for (let j = 0; j < m; j++)
        for (const e of [0, 1]) {
          if (xs[e + 1] - xs[e] < 1e-4) continue;
          const va = at(e, j), vb = at(e, j + 1), vc = at(e + 1, j + 1), vd = at(e + 1, j), h = (k: number) => (k === 1 ? -dip : 0);
          b.quad(top(xs[e], vb, h(e)), top(xs[e + 1], vc, h(e + 1)), top(xs[e + 1], vd, h(e + 1)), top(xs[e], va, h(e)), TILE_PAN, [[us[e], s(vb)], [us[e + 1], s(vc)], [us[e + 1], s(vd)], [us[e], s(va)]]);
        }
      if (i >= 0 && i < n - 1) { // mép ngói phẳng 軒平瓦
        const e = (x: number, dy: number): P => { const r = top(x, 1, dy); return [r[0], r[1], r[2] + 0.015]; };
        b.quad(e(xa, -0.06), e(xm, -EAVE.tile - dip), e(xm, -dip), e(xa, 0), RIDGE_TOP);
        b.quad(e(xm, -EAVE.tile - dip), e(xb, -0.06), e(xb, 0), e(xm, -dip), RIDGE_TOP);
      }
    }
    // Sống ngói 丸瓦 và đầu ngói tròn 軒丸瓦
    for (let i = 0; i < q && !far; i++) {
      const x = -A + (i + 0.5) * p, v0 = startV(x);
      if ((1 - v0) * run < 0.1) continue;
      const m = Math.max(1, Math.ceil((1 - v0) * rows)), r = p * 0.25, uv = (i + 0.5) * 0.27;
      const ring = (v: number): P[] => { const c = top(x, v); return [[c[0] - r, c[1] - 0.02, c[2]], [c[0] - r * 0.6, c[1] + r * 0.95, c[2]], [c[0] + r * 0.6, c[1] + r * 0.95, c[2]], [c[0] + r, c[1] - 0.02, c[2]]]; };
      for (let j = 0; j < m; j++) {
        const va = lerp(v0, 1, j / m), vb = lerp(v0, 1, (j + 1) / m), P0 = ring(va), P1 = ring(vb);
        for (let e = 0; e < 3; e++) b.quad(P1[e], P1[e + 1], P0[e + 1], P0[e], TILE_RIB, [[uv, s(vb)], [uv, s(vb)], [uv, s(va)], [uv, s(va)]]);
      }
      const c = top(x, 1, 0.006), R = p * 0.29, seg = 8, at = (j: number, z: number): P => [c[0] + R * Math.sin((j / seg) * Math.PI * 2), c[1] + R * Math.cos((j / seg) * Math.PI * 2), c[2] + z];
      for (let j = 0; j < seg; j++) { if (j < 1 || j > 6) continue; b.quad(at(j, 0.045), at(j, -0.03), at(j + 1, -0.03), at(j + 1, 0.045), RIDGE_TOP); }
      const boss: P = [c[0], c[1], c[2] + 0.075];
      for (let j = 0; j < seg; j++) b.tri(boss, at(j + 1, 0.045), at(j, 0.045), DISC);
    }

    // — Gỗ dưới mái —
    b.light = light;
    const wall = C - (front ? o.body[1] : o.body[0]) / 2, US = far ? EAVE_US_FAR : EAVE_US;
    b.shade = (r) => { const deep = clamp((C - r[2]) / Math.max(wall, 0.1), 0, 1); return (day ? day(r) : 1) * (1 - 0.3 * deep); };
    const band = (q0: number, y0: number, q1: number, y1: number, c: Paint) => {
      for (let i = 0; i + 1 < US.length; i++) {
        const [e, f] = [US[i], US[i + 1]], uv = (u: number, r: number): UV => [u * (A - r), r];
        b.quad(under(e, q1, y1), under(f, q1, y1), under(f, q0, y0), under(e, q0, y0), c, c.kind ? [uv(e, q1), uv(f, q1), uv(f, q0), uv(e, q0)] : undefined);
      }
    };
    const [bq, by] = EAVE.board.map((v) => v * H), [fq, fy] = EAVE.fascia.map((v) => v * H), [kq, ky] = EAVE.kioi.map((v) => v * H), edge = EAVE.tile;
    const fly = (q1: number) => -fy + EAVE.flySlope * (q1 - fq), slope = (q1: number) => -ky + EAVE.baseSlope * (q1 - kq);
    if (far) {
      band(0, 0, 0, -edge, RIDGE_TOP);
      band(0, -edge, fq * 0.5, -by, PALE); band(fq * 0.5, -by, fq, -ky, RED);
      band(fq, -ky, wall, slope(wall), { ...SOFFIT, kind: Pattern.FarRafter, pitch: 36 });
    } else {
      band(-0.012, -0.045, bq, -edge - 0.012, RIDGE);
      band(bq, -edge - 0.012, bq, -by, PALE); band(bq, -by, fq, -by, PALE);
      band(fq, -by, fq, -fy, RED); band(fq, -fy, kq, fly(kq), SOFFIT);
      band(kq, fly(kq), kq, -ky, RED); band(kq, -ky, kq + 0.06, slope(kq + 0.06), RED); band(kq + 0.06, slope(kq + 0.06), wall, slope(wall), SOFFIT);
      band(wall + 0.03, slope(wall), wall + 0.03, slope(wall - reach) - 0.25 * H, RED_DARK); // khép hốc mái sau xà
      // Hai tầng rui 二軒, đầu rui quét màu ngà
      const [rw, rh] = EAVE.rafter.map((v) => v * H), count = Math.round((2 * A - 0.24) / (rafter * H) / 2) * 2, step = (2 * A - 0.24) / count;
      const stick = (x: number, q0: number, q1: number, y: (r: number) => number) => {
        const qi = Math.min(q1, A - Math.abs(x) - 0.07 * H);
        if (qi - q0 < 0.07) return;
        const e = (r: number) => under(x / (A - r), r, y(r) - rh / 2 + 0.006);
        b.beam(e(qi), e(q0), rw, rh, tone(RED, 0.94 + ((Math.abs(Math.round(x * 40)) * 7) % 5) * 0.035), { tip: PALE, cap: EAVE.cap });
      };
      const purlin = wall - reach;
      for (let i = 0; i < count; i++) {
        const x = (i - (count - 1) / 2) * step;
        stick(x, EAVE.flyTip * H, kq + 0.01, fly);
        stick(x, EAVE.baseTip * H - 0.075, purlin + 0.02, slope);
      }
      // Rui góc 隅木 hai đoạn
      const hip = (q0: number, q1: number, y: (r: number) => number, h: number) => {
        const e = (r: number) => under(1, r, y(r) - h / 2 - 0.005), m = (q0 + q1) / 2;
        b.beam(e(q1), e(m), 0.12 * H, h, RED_DEEP); b.beam(e(m), e(q0), 0.12 * H, h, RED_DEEP, { tip: PALE, cap: 0.05 });
      };
      hip(0.07 * H, kq + 0.1, fly, 0.125 * H); hip(kq - 0.16 * H, wall, slope, 0.15 * H);
      // Xà đỡ rui 丸桁 gác chéo ở góc
      const pu = EAVE.purlin * H, py = slope(purlin) - rh - pu / 2, reachU = (A - purlin + 0.26 * H) / (A - purlin);
      const line = EAVE_US.map((u) => under(u, purlin, py)), ends = [-reachU, reachU].map((u) => { const e = under(Math.sign(u), purlin, py + 0.02 * H); return [e[0] + Math.sign(u) * 0.26 * H, e[1], e[2]] as P; });
      const pts = [ends[0], ...line, ends[1]];
      for (let i = 0; i + 1 < pts.length; i++) { const last = i + 2 === pts.length; b.beam(pts[i], pts[i + 1], 0.1 * H, pu, RED, { tip: last ? PALE : undefined, tail: i ? undefined : PALE }); }
      const h = under(1, 0.16 * H, fly(0.16 * H) - 0.13 * H);
      hooks.push(h);
    }
    b.shade = day;

    // — Sống góc 隅棟 —
    b.light = null;
    const hipPath = (va: number, vb: number, m: number, kick = 0) => Array.from({ length: m + 1 }, (_, i) => { const v = lerp(va, vb, i / m); return top(Math.max(along(v), wing), v, kick * (i / m) ** 3); });
    const from = wing ? vHip : inner ? 0 : 0.02, stop = 1 - (0.42 * H) / run, tip = 1 - (0.045 * H) / run;
    if (far) b.sweep([[0.13, -0.06], [0.1, 0.2], [-0.1, 0.2], [-0.13, -0.06]].map(([u, v]) => [u * H, v * H] as UV), hipPath(from, 1, 3, 0.04), RIDGE);
    else {
      const main = hipPath(from, stop, 6), small = hipPath(stop - 0.02, tip, 3, 0.05 * H), e = main[main.length - 1], t = small[small.length - 1];
      b.sweep(ridgeProfile(H), main, RIDGE_PAINT);
      b.sweep(ridgeProfile(H * 0.66), small, RIDGE_PAINT, RIDGE);
      oniTile(b, [e[0], e[1] - 0.04, e[2]], 0.3 * H, Math.PI / 4);
      oniTile(b, [t[0], t[1] - 0.03, t[2]], 0.19 * H, Math.PI / 4);
    }

    if (!wing) return;
    // — Đầu hồi 入母屋: ván chắn 破風, sống xuôi 降棟, mép ngói —
    const steps = far ? 3 : 8, curve = (x: number, dy: number, vb = vHip) => Array.from({ length: steps + 1 }, (_, i) => top(x, lerp(0, vb, i / steps), dy));
    for (const e of [-1, 1]) {
      const order = <T,>(l: T[]) => (e > 0 ? l : [...l].reverse());
      if (far) { b.sweep(order<UV>([[0.14, -0.3], [0.14, 0.12], [-0.14, 0.12], [-0.14, -0.3]]), curve(e * (verge - 0.1), 0), RED); continue; }
      b.sweep(ridgeProfile(H * 0.62), curve(e * (verge - 0.1 * H), 0), RIDGE_PAINT);
      b.sweep(ridgeProfile(H * 0.9), curve(e * (verge - 0.62 * H), 0, lerp(vHip, 1, 0.12)), RIDGE_PAINT, RIDGE);
      const foot = top(e * (verge - 0.62 * H), lerp(vHip, 1, 0.12));
      oniTile(b, [foot[0], foot[1] - 0.04, foot[2]], 0.38 * H, 0);
      b.light = light;
      const board: UV[] = [[-0.035, -0.4], [0.035, -0.4], [0.035, -0.04], [-0.035, -0.04], [-0.035, -0.4]].map(([u, v]) => [u * H, v * H]);
      b.sweep([...board].reverse(), curve(e * (verge - 0.05 * H), 0), RED, RED_DEEP);
      b.sweep([[-0.05, -0.13], [0.05, -0.13], [0.05, -0.05], [-0.05, -0.05], [-0.05, -0.13]].map(([u, v]) => [u * H, v * H] as UV).reverse(), curve(e * (verge - 0.03 * H), 0), PALE);
      const under1 = curve(e * verge, -0.14 * H), under0 = curve(e * (gable - 0.05), -0.14 * H);
      for (let i = 0; i < steps; i++) b.face(under0[i], under1[i], under1[i + 1], under0[i + 1], SOFFIT, [0, under0[i][1] + 9, under0[i][2]]);
      b.light = null;
    }
  });

  if (verge) ridgeAndGables(b, { H, verge, gable, vGable, hz: (v) => lerp(hz0, d / 2, v), prof, L, finial, far, light });
  return hooks;
}

interface GableSpec { H: number; verge: number; gable: number; vGable: number; hz: (v: number) => number; prof: (v: number) => number; L: number; finial: 'oni' | 'shibi'; far: boolean; light: Light | null }
/** Nóc chính 大棟 và tường đầu hồi của mái nhập mẫu. */
function ridgeAndGables(b: Carver, { H, verge, gable, vGable, hz, prof, L, finial, far, light }: GableSpec) {
  const m = far ? 4 : 14, path = Array.from({ length: m + 1 }, (_, i): P => { const u = (i / m) * 2 - 1; return [u * (verge - 0.04), prof(0) + L * 0.55 * Math.abs(u) ** 3, 0]; });
  const s = H * 1.5;
  const tall: UV[] = [[0.17, -0.12], [0.17, 0.1], [0.12, 0.105], [0.12, 0.2], [0.14, 0.205], [0.14, 0.23], [0.12, 0.235], [0.12, 0.32], [0.16, 0.325], [0.15, 0.36], [0.06, 0.44]];
  b.light = null;
  b.sweep([...tall, ...tall.map(([u, v]): UV => [-u, v]).reverse()].map(([u, v]) => [u * s, v * s]), path, far ? RIDGE : [RIDGE, RIDGE_TOP, RIDGE, RIDGE_TOP], RIDGE);
  for (const e of [-1, 1]) {
    const y = prof(0) + L * 0.55;
    if (finial === 'shibi') b.at(e * (verge - 0.3 * s), y + 0.3 * s, 0, e > 0 ? 0 : Math.PI, () => { b.plate(SHIBI, 0.13 * s, GILT, 0.05 * s, 0, 0, 0, s); b.plate(SHIBI, 0.24 * s, tone(GILT, 0.8), -0.05 * s, -0.02, 0, 0, 0.82 * s); });
    else oniTile(b, [e * verge, y - 0.12 * s, 0], 0.66 * s, (e * Math.PI) / 2);
    // Tường trát trắng, giàn gỗ son, đường cong theo mái
    const z1 = hz(vGable), n = far ? 4 : 12, base = prof(vGable) - 0.25, topY = (z: number) => prof(clamp(Math.abs(z) / z1, 0, 1) * vGable) - 0.12 * H, x = e * gable;
    b.light = light && ((p, nn) => light(p, nn) + 0.12);
    b.shade = (p) => 0.72 + 0.28 * clamp((topY(p[2]) - p[1]) / (0.9 * H), 0, 1);
    for (let i = 0; i < n; i++) {
      const za = lerp(-z1, z1, i / n), zb = lerp(-z1, z1, (i + 1) / n);
      b.face([x, base, za], [x, base, zb], [x, topY(zb), zb], [x, topY(za), za], PLASTER, [0, base, 0]);
    }
    b.shade = null;
    if (far) continue;
    const t = 0.06 * H, wood = (y0: number, y1: number, za: number, zb: number, c = RED) => b.box(Math.min(x, x + e * t), Math.max(x, x + e * t), y0, y1, za, zb, c, e > 0 ? 'x' : 'X');
    const rise = topY(0) - base, w = 0.15 * H;
    for (const [f, h] of [[0.2, 0.2], [0.56, 0.16]] as const) { const yy = base + 0.25 + (rise - 0.25) * f, zz = z1 * Math.sqrt(Math.max(0, 1 - f)) * 0.86; wood(yy, yy + h * H, -zz, zz); }
    wood(base, topY(0), -w / 2, w / 2);
    for (const z of [-0.42, 0.42]) wood(base, topY(z * z1) + 0.02, z * z1 - w / 2, z * z1 + w / 2);
    b.plate(GEGYO, 0.07 * H, RED_DEEP, e * (verge + 0.03), topY(0) - 0.16 * H, 0, Math.PI / 2, 0.95 * H);
    b.plate(GEGYO, 0.05 * H, GILT, e * (verge + 0.075), topY(0) - 0.3 * H, 0, Math.PI / 2, 0.42 * H);
  }
  b.light = null;
}

// ——— Đấu củng ———

export interface BracketOptions {
  /** Thân nhà tới tim cột. */
  w: number; d: number;
  /** Chiều cao từ đầu cột tới đáy xà đỡ rui, và khoảng vươn ra. */
  h: number; reach?: number;
  /** Vị trí cột phía trong mặt trước/sau và hai mặt bên (không kể cột góc). */
  front: number[]; side: number[];
  /** Cỡ gỗ. */
  heft?: number;
  light?: number;
  /** Đấu nhỏ giản lược, cho tầng cao. */
  plain?: boolean;
}
/**
 * Dải đấu củng ba bậc 三手先 đặt trên đầu cột (y = 0), nền tường trắng giữa các cụm.
 * Dùng cùng `hipRoof`: `h = yMépNgói + purlinY(...) - yĐầuCột`, cùng `reach` và `heft`.
 */
export function brackets(k: Kit, o: BracketOptions) {
  const b = carver(k);
  bracketBand(b, o, o.light ? ringLight(o.w / 2 + 0.5, o.d / 2 + 0.5, -1.6, o.light, 2.2) : null);
}

function bracketBand(b: Carver, { w, d, h, reach = 0.8, front, side, heft: H = 1, plain = false }: BracketOptions, light: Light | null) {
  const seat = h * 0.23, step = (h - seat) / 3, ah = step * 0.6, bh = step - ah, s = reach / 3, aw = 0.085 * H, small = 0.125 * H, long = Math.min(0.56 * H, s * 2.4);
  const level = (i: number) => seat + i * step, day = b.shade;
  b.light = light;
  b.sides(w, d, (A, C, isFront) => {
    b.shade = (p) => (day ? day(p) : 1) * lerp(1, 0.74, clamp(p[1] / h, 0, 1) * clamp(1.15 - (p[2] - C) / reach, 0, 1));
    const wallTop = h + 0.11 * H, e0 = A + reach, uv = (u: number, v: number): UV => [u, v];
    b.quad([-A, 0, C - 0.01], [A, 0, C - 0.01], [A, wallTop, C - 0.01], [-A, wallTop, C - 0.01], PLASTER);
    b.quad([A, 0, C - 0.07], [-A, 0, C - 0.07], [-A, wallTop, C - 0.07], [A, wallTop, C - 0.07], RED_DEEP); // mặt trong
    // Trần nhỏ 軒支輪 khép kín từ tường ra xà đỡ rui
    b.quad([-A, wallTop, C - 0.01], [A, wallTop, C - 0.01], [e0, h + 0.05 * H, C + reach], [-e0, h + 0.05 * H, C + reach], { ...SOFFIT, kind: Pattern.FarRafter, pitch: 19 * H }, [uv(-A, 0), uv(A, 0), uv(e0, 1), uv(-e0, 1)]);
    const cols = isFront ? front : side, all = [-A, ...cols, A];
    // Xà liền chạy suốt mặt tường và từng bậc
    const rail = (y: number, z: number, x: number) => b.box(-x, x, y, y + ah, z - aw / 2, z + aw / 2, RED_DEEP, 'Yz');
    rail(level(1), C + 0.02, A); rail(level(2), C + 0.02, A); rail(level(2), C + s, A + s); rail(level(3), C + 2 * s, A + 2 * s);
    /** Tay ngang mang ba đấu nhỏ. */
    const tray = (x: number, i: number, z: number, from = -1, to = 1) => {
      const xa = x + (from * long) / 2, xb = x + (to * long) / 2, y = level(i);
      b.beam([(xa + xb) / 2, y + ah / 2, z], [xb, y + ah / 2, z], aw, ah, RED, { tip: PALE, cut: ah * 0.8 });
      b.beam([(xa + xb) / 2, y + ah / 2, z], [xa, y + ah / 2, z], aw, ah, RED, { tip: PALE, cut: ah * 0.8 });
      for (const t of [xa + small * 0.55, (xa + xb) / 2, xb - small * 0.55]) b.block(t, y + ah, z, small, bh, RED_PALE, 0, 0.66, plain);
    };
    /** Tay vươn ra ngoài và đuôi đấu 尾垂木 chúi xuống. `far` = √2 cho phương chéo ở góc. */
    const reachOut = (ry: number, x: number, far1: number) => b.at(x, 0, C, ry, () => {
      const S = s * far1;
      for (const i of [0, 1]) {
        b.beam([0, level(i) + ah / 2, 0], [0, level(i) + ah / 2, (i + 1) * S + small * 0.75], aw * 1.05, ah, RED, { tip: PALE, cut: ah * 0.7 });
        b.block(0, level(i) + ah, (i + 1) * S, small * 1.1, bh, RED_PALE, 0, 0.66, plain);
      }
      const y = level(2) + ah * 0.75;
      b.beam([0, y + 0.3 * step, 0], [0, y - 0.62 * step, 3 * S + 0.2 * H * far1], aw * 1.15, ah * 0.95, RED, { tip: PALE, cap: 0.045 });
      b.block(0, h - bh * 1.05, 3 * S, small * 1.15, bh, RED_PALE, 0, 0.66, plain);
    });
    for (const x of cols) {
      b.block(x, 0, C, 0.24 * H, seat, RED_PALE, 0, 0.7);
      tray(x, 0, C); tray(x, 1, C + s); tray(x, 2, C + 2 * s);
      reachOut(0, x, 1);
    }
    // Cụm góc: hai tay vuông góc cùng một tay chéo
    for (const e of [-1, 1]) {
      const x = e * A;
      tray(x - (e * long) / 4, 0, C, -0.5, 0.5);
      tray(x + (e * (s - long / 2)) / 2, 1, C + s, -(long / 2 + s) / long, (long / 2 + s) / long);
      tray(x + (e * (2 * s - long / 2)) / 2, 2, C + 2 * s, -(long / 2 + 2 * s) / long, (long / 2 + 2 * s) / long);
      reachOut(0, x, 1);
    }
    b.block(A, 0, C, 0.27 * H, seat, RED_PALE, 0, 0.7);
    reachOut(Math.PI / 4, A, Math.SQRT2);
    // Trụ con 間斗束 giữa các nhịp
    for (let i = 0; i + 1 < all.length; i++) {
      const x = (all[i] + all[i + 1]) / 2;
      b.box(x - 0.035 * H, x + 0.035 * H, 0, level(1) - bh, C - 0.01, C + 0.045, RED, 'zyY');
      b.block(x, level(1) - bh, C + 0.02, small, bh, RED, 0, 0.66, plain);
    }
  });
  b.shade = day;
}

// ——— Lan can ———

export interface KoranOptions {
  /** Khung lan can theo tim trụ. */
  w: number; d: number;
  h?: number;
  /** Bề rộng cửa mở ở giữa mỗi mặt (0 = kín). */
  gap?: number;
  /** Đầu trụ búp sen 擬宝珠 ở góc và hai bên cửa; nếu không, tay vịn bắt chéo vểnh lên ở góc. */
  giboshi?: boolean;
  post?: number;
  heft?: number;
  light?: number;
}
/** Lan can son 高欄: tay vịn tròn, thanh giữa, thanh chân. Đặt trên mặt sàn y = 0. */
export function koran(k: Kit, o: KoranOptions) {
  const b = carver(k);
  railing(b, o, o.light ? ringLight(o.w / 2 - 0.4, o.d / 2 - 0.4, 0, o.light, 2) : null);
}

const GIBOSHI: UV[] = [[0.6, 0], [0.66, 0.1], [0.5, 0.2], [0.52, 0.3], [0.86, 0.55], [0.8, 0.82], [0.4, 1.12], [0, 1.5]];
function railing(b: Carver, { w, d, h = 0.42, gap = 0, giboshi = false, post = 0.5, heft: H = 1 }: KoranOptions, light: Light | null) {
  b.light = light;
  const t = 0.05 * H, over = giboshi ? 0 : 0.17 * H;
  b.sides(w, d, (A, C) => {
    const spans: [number, number][] = gap ? [[-A, -gap / 2], [gap / 2, A]] : [[-A, A]];
    for (const [x0, x1] of spans) {
      const e0 = x0 === -A ? over : 0, e1 = x1 === A ? over : 0;
      b.box(x0 - e0 * 0.7, x1 + e1 * 0.7, 0.02, 0.02 + t * 1.2, C - t * 0.65, C + t * 0.65, RED);
      b.box(x0 - e0 * 0.85, x1 + e1 * 0.85, h * 0.56, h * 0.56 + t * 0.8, C - t / 2, C + t / 2, RED);
      // Tay vịn: thân thẳng, hai đầu vểnh nhẹ, bịt đồng
      const y = h - t / 2, r = t * 0.62, hex: UV[] = [0, 1, 2, 3, 4, 5, 6].map((i) => [r * Math.cos((i * Math.PI) / 3), r * Math.sin((i * Math.PI) / 3)]);
      const path: P[] = [];
      if (e0) path.push([x0 - e0, y + 0.055 * H, C], [x0 - e0 * 0.45, y + 0.014 * H, C]);
      path.push([x0, y, C], [x1, y, C]);
      if (e1) path.push([x1 + e1 * 0.45, y + 0.014 * H, C], [x1 + e1, y + 0.055 * H, C]);
      b.sweep(hex, path, RED, GILT);
      const n = Math.max(1, Math.round((x1 - x0) / post));
      for (let i = giboshi ? 1 : 0; i <= n - (giboshi || x1 === A ? 1 : 0); i++) { const x = lerp(x0, x1, i / n); b.box(x - t * 0.5, x + t * 0.5, 0.02, h - t, C - t * 0.5, C + t * 0.5, RED, 'yY'); }
    }
    if (!giboshi) return;
    const pr = 0.055 * H, cap = (x: number) => {
      b.lathe(x, 0, C, [[pr, 0], [pr, h + 0.05]], 8, RED);
      b.lathe(x, h + 0.05, C, GIBOSHI.map(([r, y]) => [r * pr * 1.25, y * 0.11 * H] as UV), 8, GILT);
    };
    cap(A);
    if (gap) { cap(-gap / 2); cap(gap / 2); }
  });
}

// ——— Tháp năm tầng ———

/** Số đo tháp, mét, tính từ mặt sân. */
export const PAGODA = {
  height: 19.6,
  body: [3.9, 3.54, 3.17, 2.81, 2.44], roof: [8, 7.55, 7.1, 6.65, 6.2],
  /** Mặt ngói ở giữa mép mái, và sàn (chân thân) mỗi tầng. */
  eave: [4.67, 6.72, 8.72, 10.67, 12.57], floor: [1.35, 5.45, 7.49, 9.47, 11.4],
  lift: [0.44, 0.42, 0.4, 0.385, 0.37], reach: [0.95, 0.82, 0.8, 0.78, 0.76],
  apex: 13.98, podium: { half: 4.2, h: 1, stair: 1.8, tread: 0.3, steps: 5 }, veranda: 5.9,
} as const;
/** Nơi mái tầng dưới gặp thân tầng trên. */
const seatY = (i: number) => (i < 4 ? PAGODA.floor[i + 1] - 0.08 : PAGODA.apex);
/** Tim hai cột giữa, theo tỉ lệ nhịp 1,24 + 1,42 + 1,24. */
const INNER_COLUMN = 0.182;

export interface PagodaOptions {
  /** Độ sáng đèn hắt ban đêm, 1 là chuẩn. */
  light?: number;
  /** Tạo khối va chạm cho nền, lan can, thân tháp. */
  walls?: boolean;
  /** Tám đèn chiếu nhỏ đặt trên nền đá. */
  floods?: boolean;
  /** Vũng sáng ấm trên sân quanh nền đá ban đêm (sân cần phẳng trong bán kính 13 m). */
  pool?: boolean;
  /** Bản cho máy yếu: hàng ngói và rui thưa hơn, còn khoảng 92k tam giác. */
  lite?: boolean;
}

/**
 * Tháp năm tầng son đỏ, đứng ở gốc toạ độ, cao 19,6 m kể từ mặt sân (y = 0). Bốn mặt giống nhau, mỗi mặt một bậc thềm.
 * Nền đá 8,4 m, mái dưới 8 m, bậc thềm vươn tới 5,4 m từ tâm. Phóng to bằng `k.at(x, y, z, ry, () => pagoda(k), 1.3)`.
 */
export function pagoda(k: Kit, { light: power = 1, walls = true, floods = true, pool = true, lite = false }: PagodaOptions = {}) {
  const b = carver(k), T = PAGODA, hooks: P[] = [];
  const flood = ringLight(6.6, 6.6, 0.1, 0.42 * power, 15);
  podium(b, sum(flood, ringLight(3.6, 3.6, 1.6, 0.35 * power, 1.4)));
  for (let i = 0; i < 5; i++) {
    const first = i === 0, B = T.body[i], y0 = T.floor[i], reach = T.reach[i], W = T.roof[i], top = first ? 3.52 : y0 + 0.41;
    const local = first ? ringLight(B / 2 + 1.0, B / 2 + 1.0, y0 - 0.25, 1.75 * power, 2.7) : ringLight(B / 2 + 0.36, B / 2 + 0.36, y0 - 0.02, 2.9 * power, 1.05);
    const lit = sum(local, flood);
    storey(b, i, y0, top, lit);
    const heft = first ? 1.18 : 1, purlin = T.eave[i] + purlinY(W, B, reach);
    b.at(0, top, 0, 0, () => bracketBand(b, { w: B, d: B, h: purlin - top, reach, front: [-INNER_COLUMN * B, INNER_COLUMN * B], side: [-INNER_COLUMN * B, INNER_COLUMN * B], heft, plain: lite || !first }, lit));
    const inner = i < 4 ? T.body[i + 1] : 0.9;
    b.at(0, T.eave[i], 0, 0, () => {
      const list = roof(b, { w: W, d: W, rise: seatY(i) - T.eave[i], inner: [inner, inner], body: [B, B], reach, lift: T.lift[i], sag: i < 4 ? 0.3 : 0.34, tile: lite ? 0.4 : 0.27, rafter: lite ? 0.4 : 0.25 }, lit);
      for (const h of list.slice(0, 1)) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) hooks.push([sx * h[0], T.eave[i] + h[1], sz * h[2]]);
    });
  }
  sorin(b, T.apex, sum(ringLight(2.6, 2.6, 11.5, 0.9 * power, 3.4), () => 0.3 * power));
  if (floods) floodLamps(b, k);
  b.light = b.shade = null;
  windBells(k, hooks);
  if (pool && power > 0) lightPool(k, power);
  if (walls) pagodaWalls(k);
}

/** Thân một tầng: cột tròn, xà ngang, cửa ván hai cánh, cửa sổ chấn song xanh; tầng trên có thêm hiên và lan can. */
function storey(b: Carver, i: number, y0: number, y1: number, lit: Light) {
  const B = PAGODA.body[i], first = i === 0, A = B / 2, m = INNER_COLUMN * B, r = first ? 0.145 : 0.1, plate = first ? 0.07 : 0.05, top = y1 - plate;
  b.light = lit;
  if (!first) {
    const edge = A + 0.45, skirt = A + 0.3;
    b.sides(B, B, () => {
      b.box(-skirt, skirt, y0 - 0.34, y0 - 0.06, skirt - 0.05, skirt, RED_DEEP, 'zyY');
      b.box(-edge, edge, y0 - 0.06, y0, A, edge, PLASTER, 'z');
      b.box(-edge + 0.03, edge - 0.03, y0 - 0.1, y0 - 0.06, A, edge - 0.03, RED, 'zY');
    });
    b.at(0, y0, 0, 0, () => railing(b, { w: 2 * A + 0.8, d: 2 * A + 0.8, h: 0.34, post: 0.42, heft: 0.92 }, lit));
  }
  b.shade = (p) => 1 - 0.34 * clamp((p[1] - y0) / (y1 - y0), 0, 1) ** 2;
  b.sides(B, B, (half, C) => {
    b.quad([-half, y0 - 0.1, C - 0.02], [half, y0 - 0.1, C - 0.02], [half, top, C - 0.02], [-half, top, C - 0.02], RED_DARK); // vách kín phía sau
    for (const x of [-m, m, half]) b.lathe(x, y0, C, [[r * 1.04, 0], [r, (top - y0) * 0.5], [r * 0.95, top - y0]], first ? 10 : 8, RED);
    b.box(-half - r, half + r, top, y1, C - r * 0.4, C + r * 1.25, RED, 'z');
    const lintelH = first ? 0.13 : 0.06, beam = (y: number, h: number, x0 = -half - r * 1.05, x1 = half + r * 1.05) => b.box(x0, x1, y, y + h, C, C + r * 1.12, RED, 'z');
    beam(top - lintelH, lintelH);
    if (first) { beam(y0, 0.14); beam(y0 + 1.98, 0.12); }
    const head = first ? y0 + 1.98 : top - lintelH, sill = first ? y0 + 0.88 : y0;
    const wall = (x0: number, x1: number, ya: number, yb: number, c = PLASTER) => b.quad([x0, ya, C], [x1, ya, C], [x1, yb, C], [x0, yb, C], c);
    if (first) { wall(-half, half, head, top); for (const s of [-1, 1]) { const xs = [s * m, s * half].sort((p, q) => p - q); wall(xs[0], xs[1], y0, sill); beam(sill - 0.1, 0.1, xs[0], xs[1]); } }
    for (const s of [-1, 1]) latticeWindow(b, (s * (m + half)) / 2, half - m - r * 1.86, sill, head, C, first);
    doors(b, m - r * 0.95, first ? y0 + 0.14 : y0, head, C, first);
  });
  b.shade = null;
  if (first) veranda(b, y0, lit);
}

/** Cửa sổ 連子窓: chấn song dọc tiết diện quả trám, đêm hắt ánh đèn từ trong. */
function latticeWindow(b: Carver, x: number, w: number, y0: number, y1: number, C: number, fine: boolean) {
  const f = fine ? 0.055 : 0.025, x0 = x - w / 2, x1 = x + w / 2, n = fine ? 9 : 6, z = C + 0.035, bar = ((w - 2 * f) / n) * 0.29;
  b.quad([x0, y0, C + 0.004], [x1, y0, C + 0.004], [x1, y1, C + 0.004], [x0, y1, C + 0.004], WINDOW);
  b.box(x0, x0 + f, y0, y1, C, C + 0.075, RED, 'zyY'); b.box(x1 - f, x1, y0, y1, C, C + 0.075, RED, 'zyY');
  if (fine) { b.box(x0 + f, x1 - f, y1 - f, y1, C, C + 0.07, RED, 'zxXY'); b.box(x0 + f, x1 - f, y0, y0 + f, C, C + 0.07, RED, 'zxXy'); }
  for (let i = 0; i < n; i++) {
    const c = x0 + f + ((i + 0.5) / n) * (w - 2 * f), k = i % 2 ? 1 : 0.84, left = tone(LATTICE, 1.2 * k), right = tone(LATTICE, 0.78 * k);
    b.quad([c - bar, y0, z - 0.03], [c, y0, z + 0.02], [c, y1, z + 0.02], [c - bar, y1, z - 0.03], left);
    b.quad([c, y0, z + 0.02], [c + bar, y0, z - 0.03], [c + bar, y1, z - 0.03], [c, y1, z + 0.02], right);
  }
}

/** Cửa ván hai cánh 桟唐戸 có khung nổi, bịt góc mạ vàng, vòng kéo. */
function doors(b: Carver, half: number, y0: number, y1: number, C: number, fine: boolean) {
  const st = fine ? 0.085 : 0.05, h = y1 - y0;
  for (const e of [-1, 1]) {
    const xa = e < 0 ? -half : 0.006, xb = e < 0 ? -0.006 : half, z = C + 0.025, planks = fine ? 3 : 2;
    for (let i = 0; i < planks; i++) b.quad([lerp(xa, xb, i / planks), y0, z], [lerp(xa, xb, (i + 1) / planks), y0, z], [lerp(xa, xb, (i + 1) / planks), y1, z], [lerp(xa, xb, i / planks), y1, z], tone(RED_DARK, i % 2 ? 1.25 : 1.05));
    for (const x of [xa, xb - st]) b.box(x, x + st, y0, y1, z, z + 0.04, RED_DEEP, 'zyY');
    if (!fine) { b.box(xa + st, xb - st, y0 + h * 0.42, y0 + h * 0.58, z, z + 0.035, RED_DEEP, 'zxX'); continue; }
    for (const f of [0, 0.28, 0.6, 0.95]) {
      const y = y0 + (h - 0.09) * f;
      b.box(xa + st, xb - st, y, y + 0.09, z, z + 0.035, RED_DEEP, 'zxX');
      for (const x of [xa + st / 2, xb - st / 2]) b.box(x - 0.045, x + 0.045, y + 0.005, y + 0.085, z + 0.038, z + 0.05, GILT, 'z');
      if (f > 0 && f < 0.9) b.stud((xa + xb) / 2, y + 0.045, z + 0.035, 0.03, 0.02, GILT);
    }
    b.stud(e * 0.075, y0 + h * 0.47, z + 0.05, 0.045, 0.02, GILT);
  }
}

/** Hiên gỗ quanh tầng một với lan can búp sen, hai bậc lên mỗi cửa. */
function veranda(b: Carver, y: number, lit: Light) {
  const V = PAGODA.veranda / 2, y0 = PAGODA.podium.h, inner = PAGODA.body[0] / 2;
  b.light = lit;
  b.sides(2 * V, 2 * V, () => {
    b.box(-V, V, y - 0.012, y, inner, V, PLANK, 'zxXyZ');
    b.box(-V, V, y - 0.1, y - 0.012, V - 0.08, V, PALE, 'zY');
    b.box(-V + 0.08, V - 0.08, y - 0.2, y - 0.1, V - 0.2, V - 0.08, RED, 'zY');
    b.quad([-V + 0.3, y0, V - 0.3], [V - 0.3, y0, V - 0.3], [V - 0.3, y - 0.1, V - 0.3], [-V + 0.3, y - 0.1, V - 0.3], tone(RED_DARK, 0.6));
    for (const x of [-V + 0.14, -1.35, 0.8 - 1.5, 0.7, 1.35, V - 0.14]) b.box(x - 0.07, x + 0.07, y0, y - 0.2, V - 0.21, V - 0.07, RED_DEEP, 'yY');
    b.box(-0.66, 0.66, y0, y0 + 0.12, V, V + 0.52, STONE_CAP, 'yz'); b.box(-0.6, 0.6, y0 + 0.12, y0 + 0.235, V - 0.06, V + 0.25, STONE_CAP, 'yz');
  });
  b.at(0, y, 0, 0, () => railing(b, { w: 2 * V - 0.16, d: 2 * V - 0.16, h: 0.52, gap: 1.3, giboshi: true, post: 0.5, heft: 1.15 }, lit));
}

/** Nền đá 壇上積基壇: đá chân, trụ, tấm lấp, đá mũ; bốn bậc thềm và lan can đá thấp. */
function podium(b: Carver, lit: Light) {
  const { half: R, h: Y, stair, tread, steps } = PAGODA.podium, s = stair / 2, face = R - 0.1;
  b.light = lit;
  b.shade = (p) => 0.74 + 0.26 * clamp(p[1] / 0.35, 0, 1);
  b.sides(2 * R, 2 * R, () => {
    b.box(-face, face, 0.16, Y - 0.16, 0, face, { ...STONE, pitch: 84 }, 'zxXyY');
    b.box(-R - 0.02, R + 0.02, 0, 0.16, face, R + 0.02, STONE_DARK, 'zy');
    b.box(-R, R, Y - 0.16, Y, face, R, STONE_CAP, 'zY');
    b.quad([-R, Y, R], [R, Y, R], [1.6, Y, 1.6], [-1.6, Y, 1.6], STONE, [[-R, R], [R, R], [1.6, 1.6], [-1.6, 1.6]]);
    for (let i = 0; i < 8; i++) { const x = lerp(-face + 0.09, face - 0.09, i / 7); if (Math.abs(x) > s) b.box(x - 0.09, x + 0.09, 0.16, Y - 0.16, face, face + 0.05, STONE_CAP, 'zyY'); }
    // Bậc thềm với hai má đá dốc
    for (let i = 1; i < steps; i++) { const y = Y - (Y / steps) * i, z = R + tread * (i - 1); b.box(-s, s, 0, y - 0.05, z, z + tread, STONE_DARK, 'zyYxX'); b.box(-s, s, y - 0.05, y, z, z + tread + 0.025, i % 2 ? STONE_CAP : tone(STONE_CAP, 0.94), 'zxX'); }
    const zEnd = R + tread * (steps - 1) + 0.18, w = 0.2;
    for (const e of [-1, 1]) {
      const x0 = e < 0 ? -s - w : s, x1 = x0 + w, pts: UV[] = [[R, Y + 0.02], [zEnd - 0.16, 0.2], [zEnd, 0.2]];
      for (const x of [x0, x1]) {
        const v = (z: number, y: number): P => [x, y, z], q = tone(STONE_CAP, 0.92);
        const list: [P, P, P][] = [[v(R, 0), v(pts[1][0], 0), v(R, pts[0][1])], [v(pts[1][0], 0), v(pts[1][0], pts[1][1]), v(R, pts[0][1])]];
        for (const [p0, p1, p2] of list) { if (x === x1) b.tri(p1, p0, p2, q); else b.tri(p0, p1, p2, q); }
        if (x === x1) b.quad(v(zEnd, 0), v(pts[1][0], 0), v(pts[1][0], 0.2), v(zEnd, 0.2), q); else b.quad(v(pts[1][0], 0), v(zEnd, 0), v(zEnd, 0.2), v(pts[1][0], 0.2), q);
      }
      for (let i = 0; i < 2; i++) b.quad([x0, pts[i + 1][1], pts[i + 1][0]], [x1, pts[i + 1][1], pts[i + 1][0]], [x1, pts[i][1], pts[i][0]], [x0, pts[i][1], pts[i][0]], STONE_CAP);
      b.quad([x0, 0, zEnd], [x1, 0, zEnd], [x1, 0.2, zEnd], [x0, 0.2, zEnd], STONE_CAP);
      // Lan can đá
      const xa = s + 0.1, xb = R - 0.14, n = 3, zc = R - 0.14;
      for (let i = 0; i <= n; i++) {
        if (e < 0 && i === n) continue; // trụ góc chỉ dựng một lần
        const x = e * lerp(xa, xb, i / n), tall = i === 0 || i === n ? 0.66 : 0.56, t = i === 0 || i === n ? 0.085 : 0.065;
        b.box(x - t, x + t, Y, Y + tall, zc - t, zc + t, STONE_CAP, 'y');
        if (tall > 0.6) b.block(x, Y + tall, zc, t * 2.5, 0.1, STONE_CAP, 0, 0.8), b.lathe(x, Y + tall + 0.1, zc, [[t * 1.1, 0], [t * 0.5, 0.06], [0, 0.11]], 4, STONE_CAP, Math.PI / 4);
      }
      const l = Math.min(e * xa, e * xb), r = Math.max(e * xa, e * xb);
      b.box(l, r, Y + 0.4, Y + 0.49, zc - 0.05, zc + 0.05, STONE_CAP, 'xX'); b.box(l, r, Y + 0.14, Y + 0.21, zc - 0.035, zc + 0.035, STONE_CAP, 'xX');
    }
  });
  b.shade = null;
}

/** Cánh lửa 水煙: một tấm đồng khoét lỗ, các ngọn cuộn lên. */
const FLAME = (() => {
  const s = new THREE.Shape(), tips: UV[] = [[0.27, 0.2], [0.39, 0.42], [0.375, 0.62], [0.3, 0.8], [0.19, 0.95], [0.03, 1.08]];
  s.moveTo(0.03, 0); s.quadraticCurveTo(0.16, 0.02, 0.17, 0.1);
  let prev: UV = [0.17, 0.1];
  tips.forEach(([x, y], i) => {
    s.quadraticCurveTo(x + 0.05, prev[1] + (y - prev[1]) * 0.35, x, y);
    const n = tips[i + 1];
    if (n) { const v: UV = [n[0] * 0.66, y - 0.005]; s.quadraticCurveTo(x - 0.03, y - 0.1, v[0], v[1]); prev = v; }
  });
  s.lineTo(0.03, 0);
  for (const [x, y, r] of [[0.115, 0.2, 0.042], [0.2, 0.34, 0.05], [0.1, 0.42, 0.04], [0.21, 0.52, 0.045], [0.1, 0.62, 0.038], [0.155, 0.72, 0.032], [0.08, 0.8, 0.028]]) {
    const h = new THREE.Path();
    h.moveTo(x - r * 0.8, y - r * 0.6); h.quadraticCurveTo(x + r, y - r, x + r, y + r * 0.4); h.lineTo(x + r * 0.5, y + r * 1.7); h.quadraticCurveTo(x - r * 0.5, y + r, x - r * 0.8, y - r * 0.6);
    s.holes.push(h);
  }
  return s;
})();

/** Chóp đồng 相輪: hộp sương, bát úp, đài sen, chín vòng, cánh lửa, cầu rồng, ngọc báu. */
function sorin(b: Carver, y: number, lit: Light, far = false) {
  const seg = far ? 6 : 16;
  b.light = lit;
  b.at(0, y, 0, 0, () => {
    b.box(-0.44, 0.44, -0.2, 0.25, -0.44, 0.44, BRONZE, 'y');
    b.box(-0.53, 0.53, 0.25, 0.34, -0.53, 0.53, GILT, '');
    if (!far) { b.box(-0.5, 0.5, -0.02, 0.05, -0.5, 0.5, tone(BRONZE, 0.8), ''); b.sides(0.88, 0.88, (_h, C) => { for (const x of [-0.22, 0.22]) b.box(x - 0.16, x + 0.16, 0.08, 0.2, C, C + 0.015, GILT, 'z'); }); }
    b.lathe(0, 0.34, 0, far ? [[0.38, 0], [0.24, 0.24], [0.1, 0.3]] : [[0.38, 0], [0.37, 0.09], [0.31, 0.19], [0.2, 0.26], [0.1, 0.3]], seg, BRONZE);
    if (!far) for (let i = 0; i < 8; i++) b.at(0, 0.64, 0, (i / 8) * Math.PI * 2, () => { // tám cánh sen
      const w = 0.155, pts: P[] = [[0, 0.02, 0.1], [w, 0.09, 0.34], [0, 0.2, 0.46], [-w, 0.09, 0.34]], m: P = [0, 0.05, 0.31];
      for (let j = 0; j < 4; j++) { const p = pts[j], q = pts[(j + 1) % 4]; b.tri(m, p, q, GILT); b.tri(m, q, p, BRONZE); }
    });
    const pole = 0.06, base = 0.94, pitch = 0.309;
    b.lathe(0, 0.6, 0, [[pole, 0], [pole * 0.9, 3.2], [pole * 0.55, 4.8]], far ? 5 : 8, tone(BRONZE, 0.85));
    for (let i = 0; i < 9; i++) {
      const R = lerp(0.45, 0.285, i / 8), h = 0.1, t = far ? 0.05 : 0.055;
      b.at(0, base + i * pitch, 0, 0, () => {
        b.lathe(0, 0, 0, far ? [[R - t, 0], [R, 0.02], [R - 0.01, h], [R - t, h]] : [[R - t, 0.005], [R - 0.008, 0], [R, 0.03], [R - 0.012, h], [R - t, h - 0.01], [R - t, 0.005]], seg, far ? GILT : [BRONZE, GILT, GILT, GILT, BRONZE]);
        if (far) return;
        b.lathe(0, 0.01, 0, [[pole, 0], [pole * 1.7, 0.03], [pole * 1.7, 0.07], [pole, 0.1]], 8, BRONZE);
        for (let j = 0; j < 4; j++) b.at(0, 0.05, 0, (j * Math.PI) / 4, () => b.beam([-R + 0.03, 0, 0], [R - 0.03, 0, 0], 0.025, 0.03, BRONZE, { top: true }));
      });
    }
    for (let i = 0; i < 4; i++) b.at(0, 3.72, 0, (i * Math.PI) / 2, () => {
      if (far) { const p: P[] = [[0, 0, 0], [0.3, 0.2, 0], [0.38, 0.5, 0], [0.05, 1.08, 0]]; b.quad(p[0], p[1], p[2], p[3], GILT); b.quad(p[3], p[2], p[1], p[0], GILT); } else b.plate(FLAME, 0.03, GILT);
    });
    b.lathe(0, 4.8, 0, far ? [[0, 0], [0.12, 0.12], [0, 0.24]] : [[0.03, 0], [0.1, 0.05], [0.125, 0.12], [0.1, 0.19], [0.035, 0.235]], far ? 5 : 12, GILT);
    b.lathe(0, 5.04, 0, far ? [[0.03, 0], [0.16, 0.16], [0, 0.54]] : [[0.04, 0], [0.13, 0.06], [0.165, 0.15], [0.135, 0.25], [0.06, 0.36], [0.022, 0.46], [0, 0.56]], far ? 5 : 12, { ...GILT, own: [0.5, 0.3, 0.09] });
  });
}

/** Tám đèn chiếu nhỏ trên nền đá, giấu sau lan can. */
function floodLamps(b: Carver, k: Kit) {
  const lens = paint('#d8c9a6', 0.2, Pattern.None, 0, '#ffb45e', 2.4), body = paint('#6d675c');
  b.light = null;
  b.sides(7.56, 7.56, (_a, C) => {
    for (const x of [-2.3, 2.3]) b.at(x, PAGODA.podium.h, C, Math.PI, () => {
      b.box(-0.07, 0.07, 0, 0.04, -0.06, 0.06, body, 'y');
      b.beam([0, 0.08, -0.05], [0, 0.13, 0.06], 0.15, 0.09, body, { top: true, tip: lens, tail: body });
    });
  });
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const e of [-2.3, 2.3]) k.lamp(x * 3.7 + z * e, PAGODA.podium.h + 0.14, z * 3.7 + x * e, 0.6);
}

/** Vũng sáng cộng thêm trên mặt sân, tắt dần từ chân nền đá. */
function lightPool(k: Kit, power: number) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uGlow: shared.glow, uPower: { value: power } },
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vP; uniform float uGlow,uPower;
      void main(){ float d=length(max(abs(vP)-4.2,0.)); float a=exp(-d*.42)*smoothstep(9.,4.,d)*smoothstep(.1,.8,uGlow); gl_FragColor=vec4(vec3(1.,.56,.24)*.3*a*uPower,1.);
      #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(27, 27).rotateX(-Math.PI / 2).translate(0, 0.06, 0), mat);
  m.applyMatrix4(kitMatrix(k));
  m.renderOrder = 1;
  m.name = 'lightpool';
  k.group.add(m);
}

/** Chuông gió 風鐸 treo dưới góc mái, đung đưa theo gió. */
function windBells(k: Kit, hooks: P[]) {
  const b = new Carver();
  b.light = () => 0.55;
  b.lathe(0, -0.1, 0, [[0.006, -0.0], [0.006, 0.1]], 3, BRONZE);
  b.lathe(0, -0.36, 0, [[0.05, 0.02], [0.095, 0], [0.078, 0.06], [0.068, 0.18], [0.045, 0.24], [0, 0.265]], 8, BRONZE);
  b.lathe(0, -0.5, 0, [[0.006, 0], [0.006, 0.18]], 3, BRONZE);
  b.box(-0.055, 0.055, -0.62, -0.49, -0.006, 0.006, GILT);
  const mesh = new THREE.InstancedMesh(b.geometry()!.scale(0.78, 0.78, 0.78), carvedSwing, hooks.length), m = kitMatrix(k), at = new THREE.Matrix4();
  hooks.forEach((h, i) => mesh.setMatrixAt(i, at.makeTranslation(...h).premultiply(m)));
  mesh.castShadow = true;
  mesh.computeBoundingSphere();
  mesh.name = 'windbells';
  k.group.add(mesh);
}

/** Lan can, má thềm, hiên và thân tháp chặn bước chân; lối đi trên nền đá vẫn thông quanh tháp. */
function pagodaWalls(k: Kit) {
  const { half: R, stair } = PAGODA.podium, s = stair / 2, len = R - s;
  for (let i = 0; i < 4; i++) k.at(0, 0, 0, (i * Math.PI) / 2, () => {
    for (const e of [-1, 1]) { k.block(len, 0.26, e * (s + len / 2), R - 0.13, 1.6); k.block(0.2, 1.4, e * (s + 0.1), R + 0.7, 0.8); }
  });
  k.block(PAGODA.veranda - 0.1, PAGODA.veranda - 0.1, 0, 0, 1.9);
  k.block(PAGODA.body[0] + 0.2, PAGODA.body[0] + 0.2, 0, 0, 14);
}

/**
 * Độ cao mặt nền tháp so với sân tại (x, z) tính từ tâm tháp, 0 nếu ở ngoài.
 * Vùng dùng trong `ground()`: `Math.max(this.height(x, z), y0 + pagodaFloor(x - px, z - pz))` (chia toạ độ cho tỉ lệ nếu phóng to).
 */
export function pagodaFloor(x: number, z: number): number {
  const { half: R, h, stair, tread, steps } = PAGODA.podium, far = Math.max(Math.abs(x), Math.abs(z)), near = Math.min(Math.abs(x), Math.abs(z));
  const door = near < 0.75 ? far - PAGODA.veranda / 2 : 1; // hai bậc nhỏ trước cửa
  if (far <= R) return h + (door < 0.25 ? 0.235 : door < 0.52 ? 0.12 : 0);
  if (near > stair / 2 + 0.2) return 0;
  return clamp(h - (h / steps) * ((far - R) / tread + 0.5), 0, h);
}

/** Tháp năm tầng nhìn từ xa: cùng dáng, cùng đèn đêm, dưới 3k tam giác, không va chạm. */
export function pagodaFar(k: Kit, { light: power = 1 }: { light?: number } = {}) {
  const b = carver(k), T = PAGODA, flood = ringLight(6.6, 6.6, 0.1, 0.42 * power, 15);
  b.light = flood;
  b.box(-4.2, 4.2, 0, 1, -4.2, 4.2, STONE_CAP, 'y');
  b.box(-2.95, 2.95, 1, 1.35, -2.95, 2.95, RED_DEEP, 'y');
  b.sides(8.4, 8.4, (_a, C) => b.box(-0.9, 0.9, 0, 0.5, C, C + 1.2, STONE_DARK, 'zy'));
  for (let i = 0; i < 5; i++) {
    const B = T.body[i], A = B / 2, W = T.roof[i], y0 = T.floor[i], top = i ? y0 + 0.4 : 3.5, reach = T.reach[i], purlin = T.eave[i] + purlinY(W, B, reach);
    const lit = sum(ringLight(A + 0.5, A + 0.5, y0, 2.3 * power, i ? 1.15 : 2.1), flood);
    b.light = lit;
    b.sides(B, B, (h, C) => {
      b.quad([-h, y0 - 0.2, C], [h, y0 - 0.2, C], [h, top, C], [-h, top, C], PLASTER);
      for (const x of [-h, -INNER_COLUMN * B, INNER_COLUMN * B, h]) b.box(x - 0.13, x + 0.13, y0, top, C, C + 0.1, RED, 'zyY');
      const m = INNER_COLUMN * B - 0.13;
      b.quad([-m, y0, C + 0.05], [m, y0, C + 0.05], [m, top - 0.1, C + 0.05], [-m, top - 0.1, C + 0.05], RED_DARK);
      const e = h + reach * 0.75, ye = purlin + EAVE.rafter[1] + EAVE.purlin + EAVE.baseSlope * 0.25 * reach + 0.01; // dải đấu củng loe ra, chạm trần mái
      b.quad([-h, top, C + 0.1], [h, top, C + 0.1], [e, ye, C + reach * 0.75], [-e, ye, C + reach * 0.75], { ...PLASTER, kind: Pattern.FarRafter, pitch: 26 }, [[-h, 0], [h, 0], [e, 1], [-e, 1]]);
      if (i) { b.box(-h - 0.42, h + 0.42, y0 - 0.3, y0 + 0.08, C, C + 0.42, RED, 'zy'); b.box(-h - 0.45, h + 0.45, y0 + 0.26, y0 + 0.34, C + 0.36, C + 0.43, RED, 'z'); }
    });
    const inner = i < 4 ? T.body[i + 1] : 0.9;
    b.at(0, T.eave[i], 0, 0, () => roof(b, { w: W, d: W, rise: seatY(i) - T.eave[i], inner: [inner, inner], body: [B, B], reach, lift: T.lift[i], far: true }, lit));
  }
  sorin(b, T.apex, () => 0.25 * power, true);
  b.light = null;
}
