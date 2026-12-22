import * as THREE from 'three';
import { clamp, lerp, rng, smooth } from '../../core/math';
import { FONT, Kit, canvasTexture, shared, type Collider } from '../kit';
import type { Sky } from '../sky';

/**
 * 東京スカイツリー, tỉ lệ thật 634 m. Gốc toạ độ là tim tháp ở mặt đất, cửa vào quay về +Z.
 * Đáy là tam giác đều cạnh 68 m (một góc chỉ về -Z), lên tới 310 m thì hoá thành hình tròn:
 * ba góc cong lõm (反り sori), ba mặt cong phồng (むくり mukuri).
 */
export type SkytreeScheme = 'iki' | 'miyabi' | 'nobori' | 'sakura';
export const SKYTREE_SCHEMES: readonly SkytreeScheme[] = ['iki', 'miyabi', 'nobori', 'sakura'];

const TAU = Math.PI * 2;
/** Các mốc độ cao thật, mét. */
const H = { circle: 310, neck: 333, midLow: 361, midHigh: 440, topLow: 458, mast: 497, head: 619, top: 634 };
/** Số cột đứng quanh thân: 8 cột mỗi mặt. */
const CHORDS = 24, PER_FACE = 8;
/** Vòm cửa dưới chân mỗi mặt cao bằng hai khoang lưới. */
const ARCH = 2;

const COLOR = {
  steel: '#eaf1f4', brace: '#e2eaef', core: '#bccad3', shaft: '#d3dde3', gap: '#7a8d9c',
  panel: '#e6edf1', under: '#ccd8df', roof: '#8d9aa3', mullion: '#e2e9ec', glass: '#6f8fa3',
  mast: '#e9f0f3', mastGap: '#93a5b1', concrete: '#b9b6ae', paving: '#b9b4ab', green: '#7e9466', wall: '#cdd3d4',
};

/** Loại bề mặt, để shader biết cách sơn và thắp sáng. */
const KIND = { brace: 0, chord: 1, core: 2, panel: 3, glass: 4, mast: 5, rim: 6, facade: 7, pave: 8, lift: 9 };

// ——— Hình dáng thân tháp ———
const cornerR = (h: number) => (h < H.circle ? 15 + 24.3 * (1 - h / H.circle) ** 1.6 : 15 - (h - H.circle) / 23);
const faceR = (h: number) => (h < H.circle ? 15 + 4.6 * (1 - (h / H.circle) ** 2.2) : 15 - (h - H.circle) / 23);
/** Bán kính vỏ lưới; `phi` là góc tính từ giữa mặt gần nhất (-60°..60°). */
const skinR = (phi: number, h: number) => Math.min(faceR(h) / Math.cos(phi), cornerR(h));

interface Ring { phi: number[]; perimeter: number }
const rings = new Map<number, Ring>();
/** Chia một mặt thành 8 nhịp dài bằng nhau; gần đất hai cột sát góc bị kéo lại thành cụm chân tháp. */
function ring(h: number): Ring {
  const hit = rings.get(h);
  if (hit) return hit;
  const n = 240, half = Math.PI / 3, cum = [0], P = (i: number) => { const a = -half + (i / n) * 2 * half, r = skinR(a, h); return [Math.sin(a) * r, Math.cos(a) * r]; };
  let [x, z] = P(0);
  for (let i = 1; i <= n; i++) { const [a, b] = P(i); cum.push(cum[i - 1] + Math.hypot(a - x, b - z)); x = a; z = b; }
  const side = cum[n], first = lerp(7 / 68, 1 / PER_FACE, smooth(0, 100, h)), phi: number[] = [];
  for (let k = 0; k < PER_FACE; k++) {
    const want = side * (k === 0 ? 0 : first + ((k - 1) * (1 - 2 * first)) / (PER_FACE - 2));
    let i = 0;
    while (i < n - 1 && cum[i + 1] < want) i++;
    phi.push(-half + ((i + (want - cum[i]) / Math.max(1e-6, cum[i + 1] - cum[i])) / n) * 2 * half);
  }
  const out = { phi, perimeter: side * 3 };
  rings.set(h, out);
  return out;
}
const polar = (a: number, r: number, y: number) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
/** Nút lưới: cột k (0 = góc) ở độ cao h. */
function node(k: number, h: number): THREE.Vector3 {
  const c = ((k % CHORDS) + CHORDS) % CHORDS, phi = ring(h).phi[c % PER_FACE];
  return polar(Math.floor(c / PER_FACE) * (TAU / 3) + phi, skinR(phi, h), h);
}
/** Khoang lưới thấp dần theo bề ngang để các ô thoi giữ dáng từ chân lên cổ tháp. */
const LEVELS: number[] = (() => {
  const out = [0];
  for (let h = 0; h < H.neck;) { h += 1.36 * ring(h).perimeter / CHORDS; out.push(h); }
  if (out.length % 2 === 0) out.pop();
  const k = H.neck / out[out.length - 1];
  return out.map((h) => h * k);
})();

type Point = (k: number, h: number) => THREE.Vector3;
interface Tier { n: number; levels: number[]; at: Point; /** Bán kính ống: cột, vành, giằng. */ r: [number, number, number] }
const even = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
const drum = (n: number, h0: number, r0: number, h1: number, r1: number, bays: number, r: Tier['r']): Tier => ({
  n, levels: even(h0, h1, bays), r, at: (k, h) => polar((k / n) * TAU, lerp(r0, r1, (h - h0) / (h1 - h0)), h),
});
/** Hai đoạn thân tròn phía trên: giữa hai đài ngắm cảnh, và trên Tembo Galleria. */
const SHAFT = drum(16, H.midLow, 12, H.midHigh, 9.6, 14, [0.42, 0.22, 0.27]);
const CROWN = drum(12, H.topLow, 8.6, H.mast, 6.1, 8, [0.36, 0.2, 0.24]);

// ——— Bộ dựng lưới tam giác ———
type Vec = THREE.Vector3;
const UP = new THREE.Vector3(0, 1, 0), EAST = new THREE.Vector3(1, 0, 0);

/** Gom hình vào một mesh duy nhất; mỗi đỉnh mang loại bề mặt và bán kính ống (hoặc toạ độ dọc 0..1 của tấm kính). */
class Mesher {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private info: number[] = [];
  private grid: number[] = [];
  private idx: number[] = [];
  private c = new THREE.Color();
  /** Tâm của các khối tròn xoay tiếp theo. */
  readonly center = new THREE.Vector3();

  get triangles() { return this.idx.length / 3; }
  private vert(p: Vec, n: Vec, kind: number, v: number) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.col.push(this.c.r, this.c.g, this.c.b); this.info.push(kind, v);
    return this.pos.length / 3 - 1;
  }
  /** Ống nhiều đoạn, pháp tuyến mượt. */
  tube(pts: Vec[], radii: number | number[], sides: number, kind: number, color: THREE.ColorRepresentation, ref?: Vec) {
    this.c.set(color);
    const t = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3(), base = this.pos.length / 3;
    const dir = pts[pts.length - 1].clone().sub(pts[0]).normalize(), axis = ref ?? (Math.abs(dir.y) > 0.8 ? EAST : UP);
    pts.forEach((p, i) => {
      t.copy(pts[Math.min(i + 1, pts.length - 1)]).sub(pts[Math.max(i - 1, 0)]).normalize();
      u.crossVectors(axis, t).normalize(); v.crossVectors(t, u);
      const r = typeof radii === 'number' ? radii : radii[i];
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * TAU;
        n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
        this.vert(n.clone().multiplyScalar(r).add(p), n, kind, r);
        if (i) { const q = base + (i - 1) * sides, a0 = q + s, a1 = q + ((s + 1) % sides); this.idx.push(a0, a1, a1 + sides, a0, a1 + sides, a0 + sides); }
      }
    });
  }
  rod(a: Vec, b: Vec, r: number, sides: number, kind: number, color: THREE.ColorRepresentation) { this.tube([a, b], r, sides, kind, color); }
  /** Thanh giằng có hai đầu loe như nút thép đúc. */
  cast(a: Vec, b: Vec, r: number, ra: number, rb: number, sides: number, color: THREE.ColorRepresentation) {
    const L = a.distanceTo(b), at = (d: number) => a.clone().lerp(b, d / L);
    this.tube([a, at(ra * 0.8), at(Math.min(ra + r * 2.6, L * 0.44)), at(Math.max(L - rb - r * 2.6, L * 0.56)), at(L - rb * 0.8), b], [r * 1.04, r * 1.24, r, r, r * 1.24, r * 1.04], sides, KIND.brace, color);
  }
  /** Nút thép đúc: khối bầu dục dài theo trục đứng. */
  knuckle(p: Vec, r: number, tall: number, seg = 12, rows = 6) {
    this.c.set(COLOR.steel);
    const base = this.pos.length / 3, n = new THREE.Vector3();
    for (let j = 0; j <= rows; j++) for (let s = 0; s < seg; s++) {
      const v = (j / rows - 0.5) * Math.PI, a = (s / seg) * TAU, c = Math.cos(v), y = Math.sin(v);
      n.set(Math.sin(a) * c, y / tall, Math.cos(a) * c).normalize();
      this.vert(new THREE.Vector3(p.x + Math.sin(a) * c * r, p.y + y * r * tall, p.z + Math.cos(a) * c * r), n, KIND.chord, 0.9);
      if (j) { const q = base + (j - 1) * seg, a0 = q + s, a1 = q + ((s + 1) % seg); this.idx.push(a0, a1, a1 + seg, a0, a1 + seg, a0 + seg); }
    }
  }
  /** Khối tròn xoay: `profile` đi từ dưới lên ở mặt ngoài. */
  lathe(profile: [number, number][], seg: number, kind: number, color: THREE.ColorRepresentation, a0 = 0, a1 = TAU) {
    this.c.set(color);
    const n = new THREE.Vector3();
    for (let i = 1; i < profile.length; i++) {
      const [r0, y0] = profile[i - 1], [r1, y1] = profile[i], l = Math.hypot(r1 - r0, y1 - y0), nr = (y1 - y0) / l, ny = (r0 - r1) / l;
      for (let s = 0; s <= seg; s++) {
        const a = lerp(a0, a1, s / seg);
        n.set(Math.sin(a) * nr, ny, Math.cos(a) * nr);
        const p = this.vert(polar(a, r0, y0).add(this.center), n, kind, 0);
        this.vert(polar(a, r1, y1).add(this.center), n, kind, 1);
        if (s < seg) this.idx.push(p, p + 2, p + 3, p, p + 3, p + 1);
      }
    }
  }
  quad(a: Vec, b: Vec, c: Vec, d: Vec, kind: number, color: THREE.ColorRepresentation, normal?: Vec) {
    this.c.set(color);
    const n = normal ?? b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    const i = this.vert(a, n, kind, 0); this.vert(b, n, kind, 0); this.vert(c, n, kind, 1); this.vert(d, n, kind, 1);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  /** Hộp đặt trên mặt y, xoay quanh trục đứng. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, ry: number, kind: number, color: THREE.ColorRepresentation, top = kind, topColor = color) {
    const c = Math.cos(ry), s = Math.sin(ry), P = (i: number, j: number, k: number) => { const a = (i * w) / 2, b = (k * d) / 2; return new THREE.Vector3(x + a * c + b * s, y + j * h, z - a * s + b * c); };
    for (const [i, k] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) this.quad(P(i - k, 0, k + i), P(i + k, 0, k - i), P(i + k, 1, k - i), P(i - k, 1, k + i), kind, color);
    this.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), top, topColor);
  }
  /** Lăng trụ đứng theo tiết diện khép kín (ngược chiều kim đồng hồ nhìn từ trên). */
  prism(section: { x: number; z: number; c: THREE.ColorRepresentation }[], levels: [number, number][], kind: number) {
    for (let j = 1; j < levels.length; j++)
      section.forEach((p, i) => {
        const q = section[(i + 1) % section.length], [y0, s0] = levels[j - 1], [y1, s1] = levels[j];
        this.quad(new THREE.Vector3(p.x * s0, y0, p.z * s0), new THREE.Vector3(q.x * s0, y0, q.z * s0), new THREE.Vector3(q.x * s1, y1, q.z * s1), new THREE.Vector3(p.x * s1, y1, p.z * s1), kind, p.c);
      });
  }
  /** Vỏ lưới của bản nhìn xa: mặt liền, shader tự vẽ các thanh thép. */
  weave(t: Tier, step: number, last = t.levels.length - 1) {
    this.c.set(COLOR.steel);
    const rows: number[] = [];
    for (let j = 0; j < last; j += step) rows.push(j);
    rows.push(last);
    rows.forEach((j, row) => {
      const h = t.levels[j], next = t.levels[Math.min(last, j + 1)], prev = t.levels[Math.max(0, j - 1)], sv = (next - prev) / (Math.min(last, j + 1) - Math.max(0, j - 1));
      for (let k = 0; k <= t.n; k++) {
        const p = t.at(k, h), a = t.at(k - 1, h), b = t.at(k + 1, h), n = b.clone().sub(a); n.set(-n.z, 0, n.x).normalize();
        if (n.x * p.x + n.z * p.z < 0) n.negate();
        const i = this.vert(p, n, KIND.brace, 0);
        this.grid.push(k, j, a.distanceTo(b) / 2, sv);
        if (row && k < t.n) { const w = t.n + 1; this.idx.push(i - w, i - w + 1, i + 1, i - w, i + 1, i); }
      }
    });
  }
  /** Hình đã gom. Bỏ `aInfo` nếu dùng với vật liệu thường. */
  geometry(info = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (info) g.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.info, 2));
    if (this.grid.length) g.setAttribute('aGrid', new THREE.Float32BufferAttribute(this.grid, 4));
    g.setIndex(this.idx);
    return g;
  }
  mesh(mat: THREE.Material, shadow = false) {
    const m = new THREE.Mesh(this.geometry(true), mat);
    m.castShadow = shadow; m.receiveShadow = shadow;
    return m;
  }
}

// ——— Ánh sáng và màu sơn ———
const glsl = (c: string, k = 1) => { const v = new THREE.Color(c); return `vec3(${(v.r * k).toFixed(4)},${(v.g * k).toFixed(4)},${(v.b * k).toFixed(4)})`; };

/** Bốn kiểu chiếu sáng đêm, dùng chung cho bản gần và bản xa. */
const LIGHTS = /* glsl */ `
  uniform vec4 uFrom,uTo; uniform float uSwap,uGlow,uNight,uTime,uLap;
  /** Tỉ lệ bốn kiểu đèn tại độ cao h: kiểu mới dâng dần từ chân lên ngọn. */
  vec4 schemeAt(float h){ return mix(uFrom,uTo,smoothstep(0.,.3,uSwap*1.3-h/634.)); }
  /** Đèn hắt đặt theo từng nấc: sáng nhất ngay trên đèn rồi tắt dần lên cao. */
  float uplight(float h){
    float s = h<333. ? fract(h/62.) : h<458. ? (h-361.)/79. : (h-458.)/39.;
    float len = h<333. ? 1.9 : 1.4;
    return .26+.95*smoothstep(-.02,.13,s)*exp(-max(s,0.)*len);
  }
  float hash1(float n){ return fract(sin(n*91.345)*47453.5453); }
  /** face: 1 mặt quay ra ngoài, -1 quay vào lõi. chord: 1 cột đứng, 0 thanh giằng. */
  vec3 frameLight(vec3 p,float face,float chord){
    vec4 s=schemeAt(p.y); float up=uplight(p.y), back=clamp(-face,0.,1.), rise=smoothstep(0.,.9,up);
    float streak=.35+.9*exp(-abs(fract(p.y/118.-uTime*.05)-.5)*5.);
    vec3 c=s.x*mix(${glsl('#5aa9dc')},${glsl('#bfe6ff')},rise*.5)*(.05+.36*back*up);
    c+=s.y*mix(${glsl('#5b3a94')},${glsl('#b48be6')},rise)*(.16+up*mix(.55,.95,chord))*(1.-.35*back);
    c+=s.z*mix(${glsl('#d9640f')},${glsl('#ffb347')},rise*chord)*(.10+mix(.26*up,1.45*streak*(.4+up*.6),chord))*(1.-.4*back);
    c+=s.w*mix(${glsl('#d8708f')},${glsl('#ffe2ea')},rise*.8)*(.12+up*.72)*(1.-.25*back);
    return c;
  }
  vec3 coreLight(vec3 p){
    vec4 s=schemeAt(p.y); float up=uplight(p.y), a=atan(p.x,p.z)*5.;
    // Ánh sáng lam đổ xuống như dòng nước
    float fall=.82+.18*sin(a*3.+sin(p.y*.11+uTime*.7+a)*2.)*sin(p.y*.23+uTime*1.6+a*2.);
    vec3 c=s.x*mix(${glsl('#2f86cc')},${glsl('#a9dcfb')},smoothstep(.2,1.1,up))*(.42+up*.95)*fall;
    c+=s.y*${glsl('#4b3480')}*(.10+.22*up);
    c+=s.z*mix(${glsl('#6b3416')},${glsl('#f08a24')},up*.5)*(.10+.30*up);
    c+=s.w*mix(${glsl('#d9708f')},${glsl('#ffd8e2')},up*.7)*(.12+.42*up);
    return c;
  }
  /** Ngọn tháp luôn trắng như chỏm tuyết. */
  vec3 capLight(float h){
    float low=smoothstep(496.,498.,h)*exp(-max(h-498.,0.)/34.), high=smoothstep(604.,626.,h);
    vec4 s=schemeAt(h); vec3 tint=s.x*${glsl('#8ccbef')}+s.y*${glsl('#8f68c8')}+s.z*${glsl('#f59a3c')}+s.w*${glsl('#f6b7cb')};
    return vec3(.93,.97,1.)*(low*1.25+high*1.7)+tint*.16;
  }`;

/** Chất liệu thép sơn trắng ánh lam, tự khử răng cưa: ống mảnh hơn một điểm ảnh sẽ nở ra và mờ đi tương ứng. */
function towerMaterial(u: Record<string, THREE.IUniform>, weave = false) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false });
  if (weave) { m.transparent = true; m.side = THREE.DoubleSide; m.depthWrite = false; } else m.alphaToCoverage = true;
  m.customProgramCacheKey = () => (weave ? 'skytree-weave' : 'skytree');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aInfo; uniform float uPx,uTime; varying vec3 vP,vW; varying vec4 vI; ${weave ? 'attribute vec4 aGrid; varying vec4 vG;' : ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec3 rad=normalize(vec3(position.x,0.,position.z)+vec3(1e-5,0.,0.)); bool pipe=aInfo.x<1.5;
        float dist=distance(cameraPosition,(modelMatrix*vec4(position,1.)).xyz);
        vI=vec4(aInfo,dot(normal,rad),1.);
        vec3 own=normal; if(pipe) objectNormal=normalize(mix(normal,rad,mix(.25,.7,smoothstep(80.,900.,dist))));`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${weave ? 'vG=aGrid;' : `if(pipe){ float px=dist*2./(projectionMatrix[1][1]*uPx), grow=max(px*.52-aInfo.y,0.); transformed+=own*grow; vI.w=aInfo.y/(aInfo.y+grow); }
        if(aInfo.x>8.5){ float k=fract(uTime*(1./72.)+floor(atan(position.x,position.z)*.6366+4.)*.29)*2.; transformed.y+=(k<1.?smoothstep(0.,1.,k):smoothstep(2.,1.,k))*318.; }`}
        vP=transformed; vW=(modelMatrix*vec4(transformed,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vP,vW; varying vec4 vI; ${weave ? 'varying vec4 vG;' : ''}
        uniform vec3 uTop,uMid,uLow,uSun,uDir,uDirL,uFogColor,uAxis; uniform vec4 uHaze; ${LIGHTS}
        /** Vạch chu kỳ 1, rộng w, lọc đều trên bề rộng điểm ảnh f nên không bao giờ rung. */
        float stripe(float x,float w,float f){ f=max(f,1e-4); w=min(w,1.); vec2 e=vec2(x-f*.5,x+f*.5)+w*.5, i=floor(e)*w+min(fract(e),vec2(w)); return clamp((i.y-i.x)/f,0.,1.); }
        vec3 skyAt(vec3 d){ float y=max(d.y,0.); vec3 c=mix(uLow,uMid,smoothstep(.0,.26,y)); return mix(c,uTop,smoothstep(.2,.85,y)); }
        float hash2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        /** Bóng của lưới thép in lên lõi: lần ngược tia nắng ra tới vỏ tháp. */
        float laceShadow(vec3 p,float f){
          vec2 d=normalize(uDirL.xz+1e-4); float R=mix(24.,14.5,smoothstep(0.,250.,p.y)), b=dot(p.xz,d), t=-b+sqrt(max(b*b-dot(p.xz,p.xz)+R*R,0.));
          vec2 q=p.xz+d*t; float u=atan(q.x,q.y)*${(CHORDS / TAU).toFixed(4)}, v=(p.y+t*uDirL.y/max(length(uDirL.xz),.2))/7.;
          return 1.-(1.-stripe(u,.2,f*1.2))*(1.-stripe(v,.1,f))*(1.-stripe((u+v)*.5,.09,f))*(1.-stripe((u-v)*.5,.09,f));
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float kind=floor(vI.x+.5), h=vP.y, rr=length(vP.xz), ang=atan(vP.x,vP.z);
        vec3 fp=fwidth(vP); float fh=fp.y, fa=length(fp.xz)/max(rr,1.); vec3 view=normalize(vW-cameraPosition), wn=inverseTransformDirection(normalize(vNormal),viewMatrix);
        vec3 lamp=vec3(0.), glass=vec3(0.); float pane=0.;
        float sunny=max(dot(wn,uDir),0.);
        ${weave ? `
        float fu=fwidth(vG.x), fv=fwidth(vG.y), ndv=max(abs(dot(normalize(vNormal),normalize(vViewPosition))),.48), low=smoothstep(320.,0.,h);
        float cC=stripe(vG.x,mix(.9,1.35,low)/vG.z/ndv,fu), cR=stripe(vG.y,.5/vG.w,fv), diag=length(vec2(.5/vG.z,.5/vG.w))*mix(.58,.92,low);
        float cD=1.-(1.-stripe((vG.x+vG.y)*.5,diag,(fu+fv)*.5))*(1.-stripe((vG.x-vG.y)*.5,diag,(fu+fv)*.5));
        cC=max(cC,step(h,333.)*stripe(vG.x/8.,mix(1.1,2.3,low)/vG.z/8./ndv,fu/8.));
        diffuseColor.a=1.-(1.-cC)*(1.-cR)*(1.-cD);
        float gate=abs(mod(vG.x,8.)-4.); if(h<60.) diffuseColor.a*=smoothstep(-.08,.08,vG.y-(${ARCH}.-gate));
        float face=gl_FrontFacing?1.:-1., chord=cC/max(cC+cR+cD,.01);` : `
        float face=vI.z, chord=kind;
        diffuseColor.a=max(vI.w,.3);
        if(kind==2.){ // lõi
          diffuseColor.rgb*=1.-.2*stripe(h/4.13,.07,fh/4.13);
          diffuseColor.rgb*=mix(1.,.62,laceShadow(vP,(fa*4.+fh/7.)*.7)*smoothstep(-.1,.25,dot(wn,uDir)))*.9;
        } else if(kind==3.){ // tấm ốp
          diffuseColor.rgb*=1.-.13*stripe(ang*${(72 / TAU).toFixed(4)},.05,fa*${(72 / TAU).toFixed(4)});
        } else if(kind==4.){ // cửa kính đài ngắm cảnh
          vec3 R=reflect(view,wn); float cell=ang*${(72 / TAU).toFixed(4)}, bars=stripe(cell,.09,fa*${(72 / TAU).toFixed(4)});
          float fr=.35+.65*pow(1.-max(dot(-view,wn),0.),3.);
          glass=mix(${glsl('#33505f')},skyAt(vec3(R.x,abs(R.y)*.8+.05,R.z))*.92,fr)+uSun*pow(max(dot(R,uDir),0.),60.)*1.6*(1.-uNight);
          if(h<20.) glass=mix(glass,mix(${glsl('#6f5a45')},${glsl('#f0cf9c')},smoothstep(.2,1.,vI.y)),.5*(1.-fr*.7));
          glass=mix(glass,vec3(.72,.77,.8)*(.35+sunny*.7),bars);
          float room=.75+.5*hash1(floor(cell/3.+.5)+floor(h/5.)*17.);
          float lv=vI.y>1.5?clamp(.42+wn.y*.62,.05,1.):vI.y; lamp=mix(${glsl('#ffb765')},${glsl('#ffe2b0')},lv)*room*mix(.45,1.15,lv)*(1.-bars*.8)*uGlow*.85; pane=1.;
        } else if(kind==7.){ // khu phố mua sắm dưới chân
          float side=abs(wn.x)>.5?vP.z:vP.x, fs=abs(wn.x)>.5?fp.z:fp.x, fl=h/4.6; vec3 R=reflect(view,wn);
          float bay=stripe(side/3.2+.5,.1,fs/3.2), slab=stripe(fl,.36,fh/4.6), open=(1.-bay)*(1.-slab)*step(abs(wn.y),.5);
          glass=mix(${glsl('#4a6675')},skyAt(vec3(R.x,abs(R.y)+.04,R.z)),.5)*.9;
          float cellv=hash2(vec2(floor(side/3.2+.5),floor(fl))+floor(wn.xz*3.+.5)), fade=clamp(1.4-fs/3.2*2.,0.,1.);
          lamp=mix(${glsl('#ffb25c')},${glsl('#fff0d2')},hash1(cellv*7.))*mix(.42,step(.45,cellv)*(.5+cellv*.6),fade)*open*uGlow*(h>42.?.7:1.);
          pane=open;
        } else if(kind==8.){ // quảng trường lát đá
          float d=max(rr,1.), fx=max(fp.x,fp.z); float k=stripe(vP.x/1.2,.03,fx/1.2)+stripe(vP.z/2.4+floor(vP.x/1.2)*.37,.02,fx/2.4);
          float tone=hash2(vec2(floor(vP.x/1.2),floor(vP.z/2.4+floor(vP.x/1.2)*.37)));
          diffuseColor.rgb*=(.93+.12*tone*clamp(1.-fx,0.,1.))*(1.-.16*min(k,1.));
          float ray=stripe(ang*${(24 / TAU).toFixed(4)},.35/d*${(24 / TAU).toFixed(4)},fa*${(24 / TAU).toFixed(4)})*smoothstep(20.,24.,d);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.62,ray);
        }`}`)
      .replace('#include <opaque_fragment>', `
        vec3 rw=normalize(vec3(vW.x-uAxis.x,1e-4,vW.z-uAxis.z)); float eye=length(cameraPosition.xz-uAxis.xz);
        float behind=smoothstep(-.15,.8,dot(rw,normalize(vec3(view.x,0.,view.z)+1e-5)))*smoothstep(12.,60.,eye);
        if(kind<6.5){ // sơn trắng ánh lam: mặt nắng ấm, mặt râm lạnh, và một vệt bóng loáng dọc ống thép
          vec3 k=vec3(.2126,.7152,.0722), cool=mix(uMid,uTop,.12), ind=reflectedLight.indirectDiffuse; cool/=max(dot(cool,k),.04);
          ind=mix(ind,dot(ind,k)*cool,.46)*mix(.86,1.12,wn.y*.5+.5);
          float gloss=pow(max(dot(wn,normalize(uDir-view)),0.),28.)*(kind<1.5?.32:.12)*dot(reflectedLight.directDiffuse,k);
          outgoingLight=reflectedLight.directDiffuse*1.16+ind+uSun*gloss;
        }
        if(kind<1.5){ // lưới phía sau chìm vào bóng lam để lộ chiều sâu
          outgoingLight*=mix(vec3(1.),vec3(.60,.70,.80),behind); lamp=frameLight(vP,face,chord)*uGlow;
          outgoingLight*=mix(vec3(1.),${glsl('#5f7790', 1.2)},uGlow*uGlow*.75);
        } else if(kind==2.){ outgoingLight*=mix(1.,.45,uGlow); lamp=coreLight(vP)*uGlow; }
        else if(kind==3.){
          vec4 s=schemeAt(h); vec3 tint=s.x*${glsl('#8ccbef')}+s.y*${glsl('#8a63c4')}+s.z*${glsl('#f59a3c')}+s.w*${glsl('#f6b7cb')};
          float under=clamp(-wn.y*1.4,0.,1.); outgoingLight*=mix(1.,.55,uGlow);
          float spill=exp(-max(rr-(h<400.?14.5:10.),0.)/5.5); lamp=mix(tint,vec3(1.),.18+.25*spill)*(under*(.18+.95*spill)+.10)*uGlow;
          float dusk=step(329.,h)*step(h,461.)*(1.-smoothstep(.15,.6,uNight))*smoothstep(.2,.6,uGlow);
          outgoingLight*=1.-.35*dusk; lamp=mix(lamp,${glsl('#d8334a')}*(.22+under*.85)*uGlow,dusk*.85);
        }
        else if(kind==5.) lamp=capLight(h)*uGlow;
        else if(kind==6.){ float lap=fract(ang/${TAU.toFixed(5)}-uLap); lamp=(vec3(.9,.96,1.)*.4+vec3(1.,.99,.95)*4.*exp(-lap*9.)*step(uLap,1.9))*uGlow; }
        else if(kind==9.) lamp=vec3(1.,.93,.78)*(.25+1.3*uGlow);
        outgoingLight=mix(outgoingLight,glass*mix(1.,.6,uGlow),pane)+lamp;
        float dCam=distance(vW,cameraPosition), city=smoothstep(uHaze.z,uHaze.w,-dot(vW-cameraPosition,vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])));
        float air=(1.-exp(-dCam/uHaze.x))*mix(uHaze.y,uHaze.y*.35,smoothstep(0.,420.,h));
        vec3 far=mix(uFogColor,skyAt(view),smoothstep(0.,160.,h));
        outgoingLight=mix(outgoingLight,far,max(air*mix(1.,.55,uGlow),city*(1.-smoothstep(30.,230.,h))));
        #include <opaque_fragment>`);
  };
  return m;
}

// ——— Các bộ phận ———
/** Lưới thép ba lớp thanh: cột, vành, giằng chéo đan thành ô thoi. */
function lattice(m: Mesher, t: Tier, sides: number, from = 0, to = t.levels.length - 1, skip?: (k: number, j: number, what: 'chord' | 'ring' | 'brace') => boolean) {
  for (let j = from; j < to; j++)
    for (let k = 0; k < t.n; k++) {
      const a = t.at(k, t.levels[j]), b = t.at(k + 1, t.levels[j]), c = t.at(k, t.levels[j + 1]), d = t.at(k + 1, t.levels[j + 1]);
      if (!skip?.(k, j, 'chord')) m.rod(a, c, t.r[0], sides, KIND.chord, COLOR.steel);
      if (!skip?.(k, j + 1, 'ring')) m.rod(c, d, t.r[1], sides, KIND.brace, COLOR.brace);
      if (!skip?.(k, j, 'brace')) (k + j) % 2 ? m.rod(b, c, t.r[2], sides, KIND.brace, COLOR.steel) : m.rod(a, d, t.r[2], sides, KIND.brace, COLOR.steel);
    }
}
/** Phần lưới nằm dưới vòm cửa của mỗi mặt thì bỏ trống. */
function underArch(k: number, j: number, what: 'chord' | 'ring' | 'brace') {
  const i = k % PER_FACE, mid = PER_FACE / 2;
  if (what === 'chord') return j + 1 <= ARCH - Math.abs(i - mid);
  return j + (what === 'brace' ? 0.5 : 0) < ARCH - Math.abs(i + 0.5 - mid) - 0.01;
}
/** Bán kính ống cột thân tháp: chân to 2.3 m, càng lên càng thon. */
function chordRadius(k: number, h: number) {
  const i = k % PER_FACE, leg = i === 0 ? 1.15 : i === 1 || i === PER_FACE - 1 ? 1.0 : 0.66, high = i === 0 ? 0.56 : 0.44;
  return h < 150 ? lerp(leg, lerp(leg, high, 0.72), h / 150) : lerp(lerp(leg, high, 0.72), high, clamp((h - 150) / 160, 0, 1));
}
const ringRadius = (h: number) => lerp(0.36, 0.25, h / H.neck), braceRadius = (h: number) => lerp(0.46, 0.29, h / H.neck);
/** Số tầng lưới mà ba chân còn tách rời thành cụm bốn ống. */
const LEG_LEVELS = 7;

function body(m: Mesher, from: number, to: number) {
  for (let k = 0; k < CHORDS; k++) {
    const i = k % PER_FACE, leg = i === 0 || i === 1 || i === PER_FACE - 1, start = Math.max(from, underArch(k, 0, 'chord') ? (underArch(k, 1, 'chord') ? 2 : 1) : 0);
    const js = Array.from({ length: to - start + 1 }, (_, n) => start + n);
    m.tube(js.map((j) => node(k, LEVELS[j])), js.map((j) => chordRadius(k, LEVELS[j])), to <= LEG_LEVELS ? (leg ? 18 : 10) : 6, KIND.chord, COLOR.steel, EAST);
  }
  for (let j = 0; to <= LEG_LEVELS && j <= to; j++) for (let k = 0; k < CHORDS; k++) {
    if (underArch(k, j, 'chord') && underArch(k, j - 1, 'chord') && j < ARCH - Math.abs((k % PER_FACE) - PER_FACE / 2)) continue;
    const i = k % PER_FACE, h = LEVELS[j], r = chordRadius(k, h), foot = j === 0 ? 1.15 : 1;
    if (i === 0 || i === 1 || i === PER_FACE - 1) { if (j) m.knuckle(node(k, h), r * 1.16, 1.5, 16, 8); } else m.knuckle(node(k, h), Math.max(r * 1.32, (j + Math.abs(i - 4) === ARCH ? 1.75 : 1.25) * braceRadius(h) * 1.42) * foot, 1.25, 10, 5);
  }
  for (let j = from; j < to; j++)
    for (let k = 0; k < CHORDS; k++) {
      const h0 = LEVELS[j], h1 = LEVELS[j + 1], c = node(k, h1), d = node(k + 1, h1), flip = (k + j) % 2 === 1;
      const a = flip ? node(k + 1, h0) : node(k, h0), b = flip ? c : d, i = k % PER_FACE, near = j < LEG_LEVELS, stout = i === 0 || i === PER_FACE - 1;
      const kr = (q: number, h: number) => chordRadius((q + CHORDS) % CHORDS, h);
      if (!underArch(k, j + 1, 'ring')) {
        const r = ringRadius(h1) * (near ? (stout ? 1.5 : 1.25) : 1);
        near ? m.cast(c, d, r, kr(k, h1), kr(k + 1, h1), 8, COLOR.brace) : m.rod(c, d, r, 5, KIND.brace, COLOR.brace);
      }
      if (!underArch(k, j, 'brace')) {
        const arch = j + 0.5 < ARCH - Math.abs(i + 0.5 - PER_FACE / 2) + 0.01, r = braceRadius(h0) * (arch ? 1.75 : near ? (stout ? 1.5 : 1.2) : 1);
        near ? m.cast(a, b, r, kr(flip ? k + 1 : k, h0), kr(flip ? k : k + 1, h1), 8, COLOR.steel) : m.rod(a, b, r, 5, KIND.brace, COLOR.steel);
      }
    }
}

/** Ba chân 鼎: ống thứ tư phía trong, giằng thành khung không gian, nút đúc, đường hàn và bệ. */
function legs(m: Mesher) {
  const top = LEG_LEVELS, spine = (c: number, h: number) => polar(c * (TAU / 3) - Math.PI / 3, lerp(29.4, cornerR(LEVELS[top]) - 2.2, h / LEVELS[top]), h);
  const spineR = (h: number) => lerp(1.0, 0.55, h / LEVELS[top]);
  for (let c = 0; c < 3; c++) {
    const k = c * PER_FACE, pipes = [k, k + 1, k + CHORDS - 1].map((q) => ({ at: (h: number) => node(q, h), r: (h: number) => chordRadius(q % CHORDS, h) }));
    pipes.push({ at: (h) => spine(c, h), r: spineR });
    const inner = pipes[3], js = Array.from({ length: top + 1 }, (_, j) => LEVELS[j]);
    m.tube(js.map(inner.at), js.map(inner.r), 18, KIND.chord, COLOR.steel, EAST);
    m.rod(inner.at(LEVELS[top]), node(k, LEVELS[top + 1]), 0.5, 10, KIND.chord, COLOR.steel);
    for (let j = 1; j <= top; j++) m.knuckle(inner.at(LEVELS[j]), spineR(LEVELS[j]) * 1.16, 1.5, 16, 8);
    for (const p of pipes) {
      for (let h = 4.2; h < LEVELS[3]; h += 6) { // gờ hàn mỗi 6 m
        if (LEVELS.some((l) => Math.abs(l - h) < 2.4)) continue;
        const a = p.at(h - 0.07), b = p.at(h), e = p.at(h + 0.07), r = p.r(h);
        m.tube([a, b, e], [r, r + 0.045, r], 18, KIND.chord, COLOR.brace, EAST);
      }
      // Bệ: vành thép bắt bu lông trên đế đá
      const f = p.at(0), r = p.r(0);
      m.center.copy(f);
      m.lathe([[r + 0.95, 0], [r + 0.9, 0.42], [r + 0.78, 0.5], [r + 0.42, 0.5]], 24, KIND.panel, COLOR.concrete);
      m.lathe([[r + 0.42, 0.5], [r + 0.42, 0.62], [r + 0.1, 0.62], [r + 0.02, 1.25]], 24, KIND.chord, COLOR.steel);
      m.center.set(0, 0, 0);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, q = polar(a, r + 0.27, 0.62).add(f).setY(0.62); m.rod(q, q.clone().setY(0.78), 0.06, 6, KIND.brace, COLOR.mastGap); }
    }
    for (let j = 0; j < top; j++) {
      const h0 = LEVELS[j], h1 = LEVELS[j + 1], s = lerp(1, 0.7, j / top);
      for (const side of [1, 2]) {
        const p = pipes[side];
        m.cast(inner.at(h1), p.at(h1), 0.42 * s, inner.r(h1), p.r(h1), 9, COLOR.brace);
        j % 2 ? m.cast(inner.at(h0), p.at(h1), 0.5 * s, inner.r(h0), p.r(h1), 9, COLOR.steel) : m.cast(p.at(h0), inner.at(h1), 0.5 * s, p.r(h0), inner.r(h1), 9, COLOR.steel);
      }
      m.cast(pipes[1].at(h1), pipes[2].at(h1), 0.32 * s, pipes[1].r(h1), pipes[2].r(h1), 8, COLOR.brace);
    }
  }
}

/** Lõi: trụ bê tông 心柱 ở giữa sáu giếng thang máy. */
function coreSection(r: number) {
  const out: { x: number; z: number; c: string }[] = [], add = (deg: number, rad: number, c: string) => { const p = polar(THREE.MathUtils.degToRad(deg), rad, 0); out.push({ x: p.x, z: p.z, c }); };
  for (let i = 0; i < 6; i++) { const a = i * 60; add(a - 19, r, COLOR.shaft); add(a + 19, r, COLOR.core); add(a + 21, r * 0.66, COLOR.gap); add(a + 39, r * 0.66, COLOR.core); }
  return out;
}
function core(m: Mesher, near: boolean) {
  m.prism(coreSection(7), [[0, 1], [H.neck, 1]], KIND.core);
  m.prism(coreSection(5.6), [[H.midLow - 2, 1], [H.midHigh, 0.94]], KIND.core);
  m.prism(coreSection(4.6), [[H.topLow - 2, 1], [H.mast, 0.8]], KIND.core);
  if (!near) return;
  // Bốn buồng thang máy chạy 600 m/phút trong khe lõi
  for (let i = 0; i < 4; i++) { const p = polar((i * 90 + 30) * (Math.PI / 180), 5.4, 0); m.box(2.2, 3.2, 2.2, p.x, 6, p.z, (i * 90 + 30) * (Math.PI / 180), KIND.lift, COLOR.mullion); }
  // Sàn giằng nan hoa nối lõi với vỏ
  for (let j = 4; j < LEVELS.length - 2; j += 4) {
    const h = LEVELS[j];
    for (let k = 0; k < CHORDS; k += 2) m.rod(polar((k / CHORDS) * TAU - Math.PI / 3, 4.4, h), node(k, h), 0.2, 5, KIND.brace, COLOR.brace);
    const mid = Array.from({ length: 25 }, (_, k) => node(k, h).multiplyScalar(0.72).setY(h));
    m.tube(mid, 0.2, 5, KIND.brace, COLOR.brace, UP);
  }
}

/** Tembo Deck 天望デッキ: ba tầng 340, 345, 350 m loe ra như chiếc cối. */
const DECK = { floor: 350, glass: [[24.3, 350.25], [25.9, 355.8]] as [number, number][], rim: 26.4 };
function temboDeck(m: Mesher, seg: number, near: boolean) {
  // Đáy cối: loe thẳng từ cổ tháp, hơi phồng ở nửa trên
  const n = near ? 9 : 4, bowl = Array.from({ length: n + 1 }, (_, i): [number, number] => { const t = i / n; return [14.2 + 6.9 * (0.62 * t + 0.38 * Math.sin((t * Math.PI) / 2)), 328.4 + 11.6 * t ** 1.12]; });
  const bands: [number, number][][] = [[[21.35, 340.6], [22.15, 343.8]], [[22.6, 345.4], [23.45, 348.6]], DECK.glass];
  m.lathe(bowl, seg, KIND.panel, COLOR.under);
  m.lathe([bowl[n], [21.4, 340.1], [21.35, 340.6]], seg, KIND.panel, COLOR.panel);
  m.lathe([bands[0][1], [22.35, 343.9], [22.65, 345.3], bands[1][0]], seg, KIND.panel, COLOR.panel);
  m.lathe([bands[1][1], [23.7, 348.7], [24.4, 350.15], bands[2][0]], seg, KIND.panel, COLOR.panel);
  for (const b of bands) m.lathe(b, seg, KIND.glass, COLOR.glass);
  const R = DECK.rim;
  m.lathe([[25.9, 355.8], [R, 356.1], [R, 356.5]], seg, KIND.panel, COLOR.panel);
  m.lathe([[R + 0.03, 356.5], [R + 0.03, 356.95]], seg, KIND.rim, COLOR.mullion);
  m.lathe([[R, 356.95], [R, 357.6], [25.5, 357.9]], seg, KIND.panel, COLOR.panel);
  m.lathe([[25.5, 357.9], [18, 358.2]], seg, KIND.panel, COLOR.roof);
  m.lathe([[18, 358.2], [17.6, 361.4], [16.9, 361.9], [11, 362.2]], seg, KIND.panel, COLOR.panel);
  if (!near) return;
  for (const [i, b] of bands.entries()) for (let k = 0; k < 72; k++) {
    const a = ((k + 0) / 72) * TAU;
    m.rod(polar(a, b[0][0] + 0.05, b[0][1]), polar(a, b[1][0] + 0.05, b[1][1]), i === 2 ? 0.07 : 0.075, 4, KIND.panel, COLOR.mullion);
  }
  // Gân dưới đáy cối và lan can sân thượng
  for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU + TAU / 48; m.tube(bowl.map(([r, y]) => polar(a, r + 0.08, y - 0.06)), 0.16, 4, KIND.panel, COLOR.panel, UP); }
  m.tube(Array.from({ length: 73 }, (_, i) => polar((i / 72) * TAU, 25.1, 359)), 0.06, 4, KIND.panel, COLOR.mullion, UP);
  for (let k = 0; k < 36; k++) { const a = (k / 36) * TAU; m.rod(polar(a, 25.1, 357.9), polar(a, 25.1, 359), 0.05, 4, KIND.panel, COLOR.mullion); }
}

/** Ống kính xoắn của Tembo Galleria: lên từ 445 tới 450 m trong gần một vòng. */
export const RAMP = { r: 18.8, half: 2.5, axis: 1.6, y0: 445, y1: 450, a0: 0.24, sweep: 0.93 * TAU };
/** Hai đầu ống uốn vào trong thân đài. */
const rampR = (t: number) => RAMP.r - 5.2 * (1 - smooth(0, 0.055, Math.min(t, 1 - t)));
const rampY = (t: number) => lerp(RAMP.y0, RAMP.y1, clamp(t, 0, 1));
function galleria(m: Mesher, seg: number, near: boolean) {
  const n = near ? 8 : 3, bowl = Array.from({ length: n + 1 }, (_, i): [number, number] => { const t = i / n; return [9.9 + 6.6 * t ** 1.3, 436.6 + 7.4 * t]; });
  m.lathe(bowl, seg, KIND.panel, COLOR.under);
  m.lathe([bowl[n], [16.7, 444.6]], seg, KIND.panel, COLOR.panel);
  m.lathe([[16.7, 444.6], [17.1, 448.4]], seg, KIND.glass, COLOR.glass);
  m.lathe([[17.1, 448.4], [17.3, 449.8]], seg, KIND.panel, COLOR.panel);
  m.lathe([[17.3, 449.8], [18.3, 453.8]], seg, KIND.glass, COLOR.glass);
  m.lathe([[18.3, 453.8], [18.9, 454.2], [18.9, 454.6]], seg, KIND.panel, COLOR.panel);
  m.lathe([[18.93, 454.6], [18.93, 455]], seg, KIND.rim, COLOR.mullion);
  m.lathe([[18.9, 455], [18.8, 455.7], [18, 456]], seg, KIND.panel, COLOR.panel);
  m.lathe([[18, 456], [13, 456.3]], seg, KIND.panel, COLOR.roof);
  m.lathe([[13, 456.3], [12.4, 459.4], [11.6, 459.9], [6, 460.1]], seg, KIND.panel, COLOR.panel);
  // Ống kính: thân kính, sàn trắng bên dưới, gân tròn
  const steps = near ? 96 : 36, sides = near ? 12 : 6, path = (t: number, dr = 0, dy = RAMP.axis) => polar(RAMP.a0 + t * RAMP.sweep, rampR(t) + dr, rampY(t) + dy);
  const pts = Array.from({ length: steps + 1 }, (_, i) => path(i / steps));
  m.tube(pts, RAMP.half, sides, KIND.glass, COLOR.glass, UP);
  for (const dr of near ? [-1.3, 0, 1.3] : [0]) m.tube(pts.map((_, i) => path(i / steps, dr, dr ? -0.54 : -0.74)), dr ? 0.42 : near ? 0.6 : 1, near ? 6 : 4, KIND.panel, COLOR.panel, UP);
  if (!near) return;
  for (let i = 1; i < 60; i++) {
    const t = i / 60, a = RAMP.a0 + t * RAMP.sweep, c = path(t);
    m.tube(Array.from({ length: 16 }, (_, s) => { const q = -0.65 + (s / 15) * 4.5; return polar(a, rampR(t) + Math.cos(q) * (RAMP.half + 0.05), c.y + Math.sin(q) * (RAMP.half + 0.05)); }), 0.075, 4, KIND.panel, COLOR.mullion, polar(a + Math.PI / 2, 1, 0));
  }
}

/** Cột ăng ten sáu cạnh cao 137 m và đầu tháp hình trống. */
function mast(m: Mesher, near: boolean) {
  const s = near ? 24 : 12;
  m.lathe([[6.3, 495.4], [7, 495.8], [7, 497.4], [6.6, 497.6], [3, 497.6]], s, KIND.panel, COLOR.panel);
  const t = drum(6, H.mast, 3.3, H.head, 2.9, near ? 26 : 1, [0.24, 0.13, 0.13]);
  if (near) lattice(m, t, 4); else m.lathe([[2.6, 497.6], [2.6, 518]], 6, KIND.mast, COLOR.mastGap);
  m.lathe([[1.7, 497.6], [1.7, H.head]], 8, KIND.mast, COLOR.mastGap);
  // Các tầng tấm ăng ten, chừa khe hẹp giữa hai tầng
  const bands: [number, number, number][] = [[518.5, 560, 3.35], [566, 615, 3.05]];
  for (const [y0, y1, r] of bands) {
    const rows = near ? Math.round((y1 - y0) / 5.2) : 1;
    for (let j = 0; j < rows; j++) {
      const a = lerp(y0, y1, j / rows), b = lerp(y0, y1, (j + 1) / rows) - (near ? 0.55 : 0);
      if (near) for (let f = 0; f < 6; f++) { const p = polar(((f + 0.5) / 6) * TAU, r * 0.866, a); m.box(r * 0.86, b - a, 0.5, p.x, a, p.z, ((f + 0.5) / 6) * TAU, KIND.mast, COLOR.mast); }
      else m.lathe([[r, a], [r, b]], 6, KIND.mast, COLOR.mast);
    }
    for (const y of [y0 - 0.5, y1]) m.lathe([[r + 0.25, y], [r + 0.35, y + 0.15], [r + 0.35, y + 0.45], [r * 0.5, y + 0.5]], s, KIND.mast, COLOR.mast);
  }
  m.lathe([[2.9, 617.2], [4, 619], [4.1, 621], [4.1, 630.4], [3.8, 631.6], [2.2, 632], [0.01, 632.05]], s, KIND.mast, COLOR.mast);
  if (near) for (const y of [622.5, 625.6, 628.7]) m.lathe([[4.1, y - 0.12], [4.22, y], [4.1, y + 0.12]], s, KIND.mast, COLOR.mastGap);
  for (let i = 0; i < 3; i++) { const p = polar((i / 3) * TAU, 1.6, 632); m.tube([p, p.clone().setY(i ? 633.4 : H.top)], [0.09, 0.05], 4, KIND.mast, COLOR.mast); }
}

/** Khu phố dưới chân tháp: hai cánh nhà bậc thang có vườn mái, dài gần 380 m. */
const TOWN: [number, number, number, number, number][] = [ // x0, x1, z0, z1, cao
  [-128, -72, -58, 20, 32], [-166, -128, -54, 30, 23], [-196, -166, -48, 26, 14],
  [72, 130, -58, 20, 27.6], [130, 176, -54, 30, 18.4],
  [-72, 72, -88, -66, 13.8], [186, 246, -44, -14, 156],
];
function town(m: Mesher, near: boolean) {
  const r = rng(8);
  for (const [x0, x1, z0, z1, h] of TOWN) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    m.box(w, h, d, cx, 0, cz, 0, KIND.facade, COLOR.wall);
    for (const [bw, bd, dx, dz] of [[w + 0.8, 0.7, 0, d / 2], [w + 0.8, 0.7, 0, -d / 2], [0.7, d + 0.8, w / 2, 0], [0.7, d + 0.8, -w / 2, 0]]) m.box(bw, 1.3, bd, cx + dx, h - 0.1, cz + dz, 0, KIND.panel, COLOR.panel);
    if (near && h < 100) {
      const n = (len: number) => Math.round(len / 6.4);
      for (const s of [-1, 1]) {
        for (let i = 1; i < n(w); i++) m.box(0.3, h - 5, 0.55, x0 + (i * w) / n(w), 5, cz + s * (d / 2 + 0.22), 0, KIND.panel, COLOR.mullion);
        for (let i = 1; i < n(d); i++) m.box(0.55, h - 5, 0.3, cx + s * (w / 2 + 0.22), 5, z0 + (i * d) / n(d), 0, KIND.panel, COLOR.mullion);
        m.box(w + 5, 0.34, 2.5, cx, 4.5, cz + s * (d / 2 + 1.25), 0, KIND.panel, COLOR.panel); m.box(2.5, 0.34, d, cx + s * (w / 2 + 1.25), 4.5, cz, 0, KIND.panel, COLOR.panel);
        for (let i = 0; i <= n(w); i += 2) m.box(0.34, 4.5, 0.34, x0 + (i * w) / n(w), 0, cz + s * (d / 2 + 2.1), 0, KIND.panel, COLOR.mullion);
        for (let i = 0; i <= n(d); i += 2) m.box(0.34, 4.5, 0.34, cx + s * (w / 2 + 2.1), 0, z0 + (i * d) / n(d), 0, KIND.panel, COLOR.mullion);
      }
      for (let i = 0; i < 16; i++) { const a = r(), b = r(), g = 2 + r() * 4; m.box(g, 0.9 + r() * 1.6, 1.4 + r() * 2, cx + (a - 0.5) * (w - 16), h + 0.6, cz + (b - 0.5) * (d - 14), 0, KIND.panel, ['#7e9466', '#8fa873', '#6c8558', '#e9b7c4'][i % 4]); }
    }
    if (h > 100) { m.box(w * 0.6, 6, d * 0.5, cx, h, cz, 0, KIND.panel, COLOR.panel); continue; }
    m.box(w - 9, 0.7, d - 9, cx, h, cz, 0, KIND.panel, COLOR.green);
    m.box(w * 0.32, 4, d * 0.24, cx - w * 0.12, h, cz - d * 0.12, 0, KIND.facade, COLOR.wall, KIND.panel, COLOR.roof);
  }
}

/** Quảng trường lát đá hình tam giác bo góc, sảnh kính tròn và cổng vào ở phía +Z. */
export const LOBBY = { r: 12, h: 8.4, door: 18.6 };
const plazaR = (a: number) => { const phi = ((((a + Math.PI / 3) % (TAU / 3)) + TAU / 3) % (TAU / 3)) - Math.PI / 3; return Math.min(44 / Math.cos(phi), 60); };
function plaza(m: Mesher, near: boolean) {
  const seg = near ? 72 : 24, radii = [0, 24, 1];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * TAU, b = ((i + 1) / seg) * TAU;
    for (let q = 0; q < 2; q++) {
      const at = (g: number, j: number) => (j === 0 ? polar(g, 0.01, 0.05) : j === 1 ? polar(g, radii[1], 0.05) : polar(g, plazaR(g), 0.05));
      m.quad(at(a, q + 1), at(b, q + 1), at(b, q), at(a, q), KIND.pave, COLOR.paving, UP);
    }
    m.quad(polar(a, plazaR(a) + 0.5, -0.2), polar(b, plazaR(b) + 0.5, -0.2), polar(b, plazaR(b), 0.05), polar(a, plazaR(a), 0.05), KIND.pave, COLOR.concrete);
  }
  if (!near) return;
  const { r, h } = LOBBY;
  m.lathe([[r + 0.3, 0.05], [r + 0.3, 0.5], [r, 0.55]], 48, KIND.panel, COLOR.concrete);
  m.lathe([[r, 0.55], [r, h - 1.6]], 48, KIND.glass, COLOR.glass);
  m.lathe([[r, h - 1.6], [r + 2.1, h - 1.25], [r + 2.2, h - 0.7], [r + 1.9, h - 0.4], [r - 0.6, h]], 48, KIND.panel, COLOR.panel);
  m.lathe([[r - 0.6, h], [6, h + 0.05]], 48, KIND.panel, COLOR.green);
  for (let k = 0; k < 36; k++) { const a = (k / 36) * TAU; m.rod(polar(a, r + 0.06, 0.5), polar(a, r + 0.06, h - 1.5), 0.08, 4, KIND.panel, COLOR.mullion); }
}

/** Đổi chất liệu tháp thành bóng dưới nước ở độ cao `y`: độ sâu tính tại chỗ tia nhìn chạm mặt nước nên bờ, đá và tường vẫn che đúng. */
function wet(m: THREE.MeshLambertMaterial, y: number) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey(), Y = y.toFixed(3);
  m.transparent = true; m.alphaToCoverage = false; m.userData.keep = true;
  m.customProgramCacheKey = () => `${key}-wet`;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('vP=transformed;', 'vP=transformed; transformed.x+=sin(position.y*.13+uTime*1.1)*.55+sin(position.y*.37-uTime*1.7)*.25;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform mat4 projectionMatrix;').replace('#include <dithering_fragment>', `
      float far1=distance(vW,cameraPosition); vec4 hitP=projectionMatrix*viewMatrix*vec4(mix(cameraPosition,vW,clamp((cameraPosition.y-(${Y}))/max(cameraPosition.y-vW.y,.01),0.,1.)),1.);
      gl_FragDepth=clamp(hitP.z/hitP.w*.5+.5-2e-5*clamp(1.5-far1*.001,0.,1.),0.,1.); // nhích theo khoảng cách để đài vẫn che lõi tháp
      gl_FragColor.a*=.82*smoothstep(55.,130.,vP.y);`);
  };
  return m;
}

/** Đèn điểm: lấp lánh ở nút lưới, vành đài, chân ăng ten, đèn báo không. */
function lamps(u: Record<string, THREE.IUniform>) {
  const pos: number[] = [], data: number[] = [], r = rng(63);
  const add = (p: Vec, size: number, type: number) => { pos.push(p.x, p.y, p.z); data.push(size, type, r()); };
  for (let j = 2; j < LEVELS.length - 1; j++) for (let k = 0; k < CHORDS; k++) if ((j + k) % 2 === 0 && (j * 7 + k * 5) % 6 < 2) add(node(k, LEVELS[j]).multiplyScalar(1).setY(LEVELS[j]), 1.5, 0);
  for (const t of [SHAFT, CROWN]) for (let j = 1; j < t.levels.length; j += 2) for (let k = j % 4 === 1 ? 0 : 2; k < t.n; k += 4) add(t.at(k, t.levels[j]), 1.3, 0);
  for (let k = 0; k < 72; k++) add(polar((k / 72) * TAU, DECK.rim + 0.2, 356.7), 0.85, 1);
  for (let k = 0; k < 40; k++) add(polar((k / 40) * TAU, 19.15, 454.8), 0.8, 1);
  for (let k = 0; k < 24; k++) add(polar((k / 24) * TAU, 7.1, 497.7), 1.5, 2);
  for (let k = 0; k < 8; k++) add(polar((k / 8) * TAU, 4.3, 631.4), 1.6, 2);
  for (const [y, R] of [[LEVELS[20], 0], [H.circle, 0], [H.neck + 25.4, 18.4], [456.6, 18], [498.4, 7], [563, 3.6], [616, 3.4], [633, 1.7]]) for (let i = 0; i < 3; i++) add(R ? polar((i / 3) * TAU + Math.PI / 3, R, y) : node(i * 8, y).setY(y), 2.6, 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aLamp', new THREE.Float32BufferAttribute(data, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
    vertexShader: /* glsl */ `
      attribute vec3 aLamp; uniform float uPx; varying vec3 vC; ${LIGHTS}
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.); vec4 s=schemeAt(position.y); float ph=aLamp.z*40.; vec3 c;
        if(aLamp.y<.5){ // nút lưới: vàng lá lấp lánh khi 雅, chấm nhẹ khi khác
          float tw=pow(.5+.5*sin(uTime*(.9+aLamp.z*1.3)+ph),6.);
          c=s.y*${glsl('#ffbe3d')}*(.35+1.7*tw)+s.x*${glsl('#cfeaff')}*(.1+.35*tw)+s.z*${glsl('#ffd38a')}*(.15+1.1*tw)+s.w*${glsl('#fff0f4')}*(.12+.8*tw);
        } else if(aLamp.y<1.5) c=vec3(1.,.97,.9)*.5;
        else if(aLamp.y<2.5) c=vec3(.95,.98,1.)*1.1;
        else c=vec3(1.,.09,.05)*(.5+2.2*smoothstep(.25,.9,.5+.5*sin(uTime*2.1+position.y)));
        float want=aLamp.x*uPx/-v.z, size=max(want,2.4); vC=c*uGlow*min(1.,.25+want/size);
        gl_PointSize=min(size,uPx*.1); v.xyz*=1.-min(1.4/-v.z,.1); gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: 'varying vec3 vC; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.) discard; float a=1.-d; gl_FragColor=vec4(vC*(a*a*.6+pow(a,8.)),1.); }',
  });
  const pts = new THREE.Points(g, mat);
  pts.renderOrder = 4;
  return pts;
}

export interface SkytreeOptions {
  /** 'near': đủ chi tiết để đứng dưới chân (tự đổi sang bản xa khi cách trên `swap` mét). 'far': chỉ bản xa, dưới 6 nghìn tam giác. */
  detail?: 'near' | 'far';
  scheme?: SkytreeScheme;
  /** Khu phố mua sắm hai bên chân tháp. Mặc định có. */
  town?: boolean;
  /** Quảng trường, sảnh vào, ghế và bồn cây. Mặc định có ở bản gần. */
  plaza?: boolean;
  /** Khoảng cách đổi sang bản xa, mét. */
  swap?: number;
  /** Cọc đèn thấp quanh mép quảng trường (toạ độ cục bộ): trả về false để bỏ những cọc vướng đồ của vùng. */
  bollard?: (x: number, z: number) => boolean;
}

/**
 * Tháp Tokyo Skytree. Thêm `group` vào scene, đặt vị trí/xoay tuỳ ý (chỉ quay quanh trục đứng), rồi gọi `update(dt, t)` mỗi khung hình.
 * Cửa sảnh quay về +Z. Đổi `scheme` để đổi kiểu đèn đêm: màu mới dâng từ chân lên ngọn trong vài giây.
 */
export class Skytree {
  readonly group = new THREE.Group();
  /** Chỗ nên trồng anh đào quanh quảng trường, toạ độ cục bộ. */
  readonly treeSpots: { x: number; z: number; s: number }[] = [];
  /** Khí quyển: [độ dài tan sương m, mức tan tối đa ở chân tháp 0..1]. Ngọn tháp luôn rõ hơn chân. */
  haze: [number, number] = [2600, 0.6];
  /** Giây giữa hai lần vệt sáng chạy quanh đài. */
  lapEvery = 7;
  /** Hai mức chi tiết của thân tháp (chỉ có ở bản 'near'); vùng có thể đổi khoảng cách chuyển mức. */
  readonly lod: THREE.LOD | null = null;
  private current: SkytreeScheme;
  private lap = 0;
  private readonly uniforms: Record<string, THREE.IUniform>;

  constructor(private sky: Sky, { detail = 'near', scheme = 'iki', town: shops = true, plaza: square = detail === 'near', swap = 760, bollard = () => true }: SkytreeOptions = {}) {
    this.current = scheme;
    const one = this.weight(scheme);
    this.uniforms = {
      ...sky.uniforms(), uGlow: shared.glow, uPx: shared.pointScale, uFrom: { value: one.clone() }, uTo: { value: one }, uSwap: { value: 1.3 }, uLap: { value: 0 },
      uHaze: { value: new THREE.Vector4(2600, 0.6, 300, 3000) }, uFogColor: { value: sky.fog.color }, uDirL: { value: new THREE.Vector3(0, 1, 0) }, uAxis: { value: new THREE.Vector3() },
    };
    const steel = towerMaterial(this.uniforms), weave = towerMaterial(this.uniforms, true);
    const far = this.far(steel, weave);
    if (detail === 'near') {
      const lod = new THREE.LOD();
      lod.addLevel(this.near(steel), 0);
      lod.addLevel(far, swap, 0.04);
      this.group.add(lod);
      this.lod = lod;
    } else this.group.add(far);
    if (shops) { const m = new Mesher(); town(m, detail === 'near'); const t = m.mesh(steel, detail === 'near'); t.name = 'town'; this.group.add(t); }
    if (square) this.square(steel, detail === 'near', bollard);
    this.group.add(lamps(this.uniforms));
  }

  private near(steel: THREE.Material) {
    const g = new THREE.Group(), low = new Mesher(), high = new Mesher(), top = LEVELS.length - 1;
    body(low, 0, LEG_LEVELS); legs(low);
    g.add(low.mesh(steel, true));
    body(high, LEG_LEVELS, top); core(high, true);
    lattice(high, SHAFT, 6); lattice(high, CROWN, 6);
    temboDeck(high, 72, true); galleria(high, 64, true); mast(high, true);
    g.add(high.mesh(steel));
    g.children.forEach((c) => { c.frustumCulled = true; });
    g.userData.triangles = low.triangles + high.triangles;
    return g;
  }

  private far(steel: THREE.Material, weave: THREE.Material) {
    const g = new THREE.Group(), solid = new Mesher(), skin = new Mesher();
    core(solid, false); temboDeck(solid, 32, false); galleria(solid, 28, false); mast(solid, false);
    skin.weave({ n: CHORDS, levels: LEVELS, at: node, r: [0, 0, 0] }, 2, LEVELS.length - 1);
    skin.weave(SHAFT, 5); skin.weave(CROWN, 4);
    const lace = skin.mesh(weave);
    lace.renderOrder = 1;
    g.add(solid.mesh(steel), lace);
    g.userData.triangles = solid.triangles + skin.triangles;
    return g;
  }

  /** Bóng tháp vẽ sẵn cho mặt nước phẳng ở độ cao `y`, dùng khi máy yếu không soi được cảnh thật. Vị trí theo thế giới; gọi sau khi đã đặt `group`. */
  reflection(y: number): THREE.Group {
    const g = new THREE.Group(), body = this.lod?.levels[1].object ?? this.group.children[0];
    body.children.forEach((o, i) => { const m = new THREE.Mesh((o as THREE.Mesh).geometry, wet(towerMaterial(this.uniforms, i === 1), y)); m.renderOrder = 3 + i * 0.1; g.add(m); });
    g.position.copy(this.group.position); g.position.y = 2 * y - g.position.y; g.rotation.copy(this.group.rotation); g.scale.y = -1; g.visible = false;
    return g;
  }

  /** Quảng trường: nền đá, sảnh kính, bồn cây kèm ghế, cọc đèn. */
  private square(steel: THREE.Material, near: boolean, bollard: (x: number, z: number) => boolean) {
    const m = new Mesher();
    plaza(m, near);
    if (near) {
      const k = new Kit(), { door, r } = LOBBY;
      // Hiên cổng vào: mái mỏng, cột ốp nan gỗ, bảng tên nền chàm
      const mid = (door + r) / 2;
      for (const x of [-4.6, 4.6]) {
        k.box('#dfe5e7', 0.42, 5.4, door - r + 0.4, x, 0.05, mid - 0.4);
        for (let i = 0; i < 9; i++) k.box(i % 2 ? '#b98a5c' : '#a97a4e', 0.12, 4.9, 0.3, x - Math.sign(x) * 0.27, 0.05, r + 1.6 + i * 0.6);
        k.lit('#ffe0ae', 0.05, 4.6, 0.05, x - Math.sign(x) * 0.36, 0.3, door - 0.1);
      }
      k.box('#e8edee', 11.8, 0.34, door - r + 3, 0, 5.4, mid + 0.8);
      for (let i = 0; i < 17; i++) k.box(i % 2 ? '#b98a5c' : '#a97a4e', 0.22, 0.12, door - r + 1.4, -4 + i * 0.5, 5.27, mid + 0.5);
      for (const z of [r + 2.2, r + 5]) for (const x of [-2.75, 0.25, 2.75]) { k.lit('#fff0d2', 0.5, 0.05, 0.5, x, 5.22, z); k.lamp(x, 5, z, 2.4); }
      k.box('#1f4468', 11.8, 1.15, 0.34, 0, 5.74, door + 2.1);
      k.sign(canvasTexture(1200, 112, (c, w, h) => { write(c, '東京スカイツリー', w * 0.27, h * 0.52, 74, '#ffffff', 'display'); write(c, '天望デッキ入口', w * 0.75, h * 0.53, 56, '#ffd98a'); }), 10.6, 0.99, 0, 6.32, door + 2.3);
      m.quad(new THREE.Vector3(-4.35, 0.05, r + 0.9), new THREE.Vector3(4.35, 0.05, r + 0.9), new THREE.Vector3(4.35, 5.4, r + 0.9), new THREE.Vector3(-4.35, 5.4, r + 0.9), KIND.glass, COLOR.glass);
      for (const x of [-2.2, 0, 2.2]) k.box('#eef2f3', 0.12, 3.05, 0.14, x, 0.05, r + 0.98);
      k.box('#eef2f3', 8.7, 0.16, 0.16, 0, 3.1, r + 0.98);
      for (let i = 0; i < 6; i++) k.box(['#1f4468', '#2c5f86', '#5f93b5'][Math.min(i, 5 - i)], 1.36, 0.95, 0.04, -3.55 + i * 1.42, 3.95 - 0.8, r + 1.12); // rèm noren chàm trắng
      // Ba bồn cây cong giữa quảng trường và ba bồn sau chân tháp
      for (const a of [-0.62, 0.62, 2.1, -2.1]) this.planter(m, k, a, 38.5);
      for (const a of [-1.047, 1.047]) this.planter(m, k, a, 52);
      for (let i = 0; i < 14; i++) { const a = -1.2 + (i / 13) * 2.4, R = plazaR(a) - 2.2, p = polar(a, R, 0); if (Math.abs(p.x) < 5 || !bollard(p.x, p.z)) continue; k.cyl('#5b666e', 0.1, 0.12, 0.92, p.x, 0.05, p.z, 8); k.put(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 8), '#ffe3b0', p.x, 1.05, p.z, 0, 0, 0, 1, 1, 1, true); k.cyl('#5b666e', 0.12, 0.12, 0.06, p.x, 1.13, p.z, 8); k.lamp(p.x, 1.1, p.z, 2.2); }
      this.group.add(k.finish());
    }
    const mesh = m.mesh(steel, true);
    mesh.name = 'plaza';
    this.group.add(mesh);
  }

  /** Bồn cây uốn theo vòng tròn quảng trường, mép trong là ghế gỗ dài. */
  private planter(m: Mesher, k: Kit, a: number, R: number) {
    const half = 8.2 / R, a0 = a - half, a1 = a + half, seg = 10;
    const wall = (r: number, y: number) => [polar(a0, r, y), polar(a1, r, y)];
    m.lathe([[R + 1.6, 0.03], [R + 1.55, 0.55], [R + 1.25, 0.55], [R + 1.25, 0.47]], seg, KIND.panel, COLOR.concrete, a0, a1);
    m.lathe([[R + 1.25, 0.47], [R, 0.62], [R - 1.25, 0.47]], seg, KIND.panel, COLOR.green, a0, a1);
    m.lathe([[R - 1.25, 0.47], [R - 1.25, 0.55], [R - 1.55, 0.55], [R - 1.6, 0.03]], seg, KIND.panel, COLOR.concrete, a0, a1);
    m.lathe([[R - 2.3, 0.4], [R - 1.62, 0.4], [R - 1.62, 0.47], [R - 2.3, 0.47], [R - 2.3, 0.4]], seg, KIND.panel, '#b5835a', a0 + 0.02, a1 - 0.02);
    for (const [i, s] of [[0, -1], [1, 1]]) { const [p, q] = [wall(R - 1.6, 0.03)[i], wall(R + 1.6, 0.03)[i]], up = (v: Vec) => v.clone().setY(0.55), n = polar(a + s * (half + Math.PI / 2), 1, 0); s > 0 ? m.quad(q, p, up(p), up(q), KIND.panel, COLOR.concrete, n) : m.quad(p, q, up(q), up(p), KIND.panel, COLOR.concrete, n); }
    for (let i = 0; i < 5; i++) { const q = polar(a0 + 0.04 + (i / 4) * (2 * half - 0.08), R - 1.95, 0); k.box('#5b666e', 0.1, 0.36, 0.5, q.x, 0.04, q.z, a); }
    for (let i = 0; i < 10; i++) { const t = (i + 0.5) / 10, c = polar(a0 + t * 2 * half, R + (i % 2 ? 0.75 : -0.7), 0); k.ball(['#7d9a5c', '#8fae66', '#e79bb4', '#6c8a55'][i % 4], 0.34 + 0.12 * ((i * 7) % 3) / 2, c.x, 0.62, c.z, 1, 0.75, 1); }
    for (const s of [-1, 1]) { const p = polar(a + (s * 4.4) / R, R + 0.1, 0); this.treeSpots.push({ x: p.x, z: p.z, s: 1.02 + 0.1 * s }); }
  }

  /** Màu ánh sáng chủ đạo hiện tại của tháp (đã nhân độ sáng đêm), để hắt lên cây, nước hay sương quanh vùng. */
  glowColor(out = new THREE.Color()): THREE.Color {
    const { uFrom, uTo, uSwap } = this.uniforms, w = (uFrom.value as THREE.Vector4).clone().lerp(uTo.value as THREE.Vector4, clamp(uSwap.value as number, 0, 1)).toArray(), c = new THREE.Color();
    out.setRGB(0, 0, 0);
    ['#7cc4f2', '#8a5fd0', '#f59a3c', '#f6a9c2'].forEach((hex, i) => out.add(c.set(hex).multiplyScalar(w[i])));
    return out.multiplyScalar(shared.glow.value);
  }

  private weight(s: SkytreeScheme) { return new THREE.Vector4(...SKYTREE_SCHEMES.map((x) => (x === s ? 1 : 0))); }
  get scheme() { return this.current; }
  set scheme(s: SkytreeScheme) {
    if (s === this.current) return;
    const { uFrom, uTo, uSwap } = this.uniforms, k = clamp(uSwap.value as number, 0, 1);
    (uFrom.value as THREE.Vector4).lerp(uTo.value as THREE.Vector4, k);
    (uTo.value as THREE.Vector4).copy(this.weight(s));
    uSwap.value = 0;
    this.current = s;
  }
  /** Đổi kiểu đèn ngay lập tức, không chuyển dần. */
  setScheme(s: SkytreeScheme) { this.scheme = s; this.uniforms.uSwap.value = 1.3; }
  /** Cho một vệt sáng trắng chạy quanh hai đài ngay bây giờ (đúng giờ, khi hoàn thành nhiệm vụ…). */
  runLight() { this.lap = 0; }

  update(dt: number, t: number) {
    void t;
    const u = this.uniforms;
    u.uSwap.value = Math.min(1.3, (u.uSwap.value as number) + dt / 5);
    this.lap = (this.lap + dt) % this.lapEvery;
    u.uLap.value = Math.min(2, this.lap / 2.4);
    (u.uHaze.value as THREE.Vector4).set(this.haze[0], this.haze[1], this.sky.fog.near, this.sky.fog.far);
    this.group.updateWorldMatrix(true, false);
    (u.uAxis.value as THREE.Vector3).setFromMatrixPosition(this.group.matrixWorld);
    (u.uDirL.value as THREE.Vector3).copy(this.sky.colors.dir.value).applyQuaternion(this.group.getWorldQuaternion(new THREE.Quaternion()).invert());
  }

  /** Trụ tròn chặn người chơi (chân tháp, sảnh) theo toạ độ thế giới: dùng với `Region.addPost`. */
  posts(): { x: number; z: number; r: number }[] {
    const out: { p: Vec; r: number }[] = [{ p: new THREE.Vector3(), r: LOBBY.r + 0.4 }];
    for (let k = 0; k < CHORDS; k++) if (!underArch(k, 0, 'chord')) out.push({ p: node(k, 0), r: chordRadius(k, 0) + ([0, 1, 7].includes(k % 8) ? 0.95 : k % 8 === 2 || k % 8 === 6 ? 1.25 : 0.2) }); // chân vòm cửa còn đỡ thêm một ống giằng lớn
    for (let c = 0; c < 3; c++) out.push({ p: polar(c * (TAU / 3) - Math.PI / 3, 29.4, 0), r: 1.95 });
    this.group.updateWorldMatrix(true, false);
    return out.map(({ p, r }) => { p.applyMatrix4(this.group.matrixWorld); return { x: p.x, z: p.z, r }; });
  }
  /** Khối chữ nhật (khu phố, hiên cổng, bồn cây) theo toạ độ thế giới. Chỉ khít khi `group` xoay bội số 90°. */
  blocks(): Collider[] {
    const list: [number, number, number, number, number][] = [...TOWN, [-4.9, -4.3, LOBBY.r, LOBBY.door, 6], [4.3, 4.9, LOBBY.r, LOBBY.door, 6], [-8.4, 8.4, -8.4, 8.4, 9]];
    for (const [a, R] of [[-0.62, 38.5], [0.62, 38.5], [2.1, 38.5], [-2.1, 38.5], [-1.047, 52], [1.047, 52]]) for (let i = 0; i < 9; i++) { const p = polar(a + ((i - 4) * 1.75) / R, R - 0.4, 0); list.push([p.x - 1.35, p.x + 1.35, p.z - 1.35, p.z + 1.35, 0.7]); }
    this.group.updateWorldMatrix(true, false);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), y = this.group.position.y;
    return list.map(([x0, x1, z0, z1, h]) => { a.set(x0, 0, z0).applyMatrix4(this.group.matrixWorld); b.set(x1, 0, z1).applyMatrix4(this.group.matrixWorld); return { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z), h: y + h }; });
  }
}

// ——— Bên trong đài ngắm cảnh ———
/** Một tầng hình vành khuyên có thể đi lại. Toạ độ là toạ độ thế giới. */
export interface RingDeck {
  /** Thêm vào scene; nên để `visible = false` khi người chơi không ở tầng này. */
  readonly group: THREE.Group;
  /** Bán kính đi được: [trong, ngoài]. */
  readonly radius: [number, number];
  /** Độ cao mặt sàn tại một điểm: dùng trong `ground()`. */
  floorAt(x: number, z: number): number;
  /** Giữ `to` trong vành đi được: gọi trong `confine()` khi `level` trùng với tầng này. */
  confine(to: { x: number; z: number }): void;
  /** Khoảng lùi camera tối đa để không xuyên kính hay tường: gọi trong `Region.cameraRoom()` khi `level` trùng với tầng này. */
  cameraRoom(origin: THREE.Vector3, dir: THREE.Vector3, want: number): number;
  /** Khối chặn camera quanh kính và lõi (đã gắn `level`), đủ dùng nếu vùng không ghi đè `cameraRoom`. Người chơi đã được `confine` giữ lại nên không chạm tới. */
  readonly colliders: Collider[];
  /** Vật cản tròn trên sàn: cột, ghế, ống nhòm (đã gắn `level`). */
  readonly posts: { x: number; z: number; r: number; level: number }[];
  /** Chỗ đứng khi bước ra khỏi thang máy. Tầng 350: bốn cửa ở phương vị 45, 135, 225, 315. Galleria: [đầu dốc 445, cuối dốc 450]. */
  readonly entries: { x: number; z: number; yaw: number; level: number }[];
  /** Chỗ đứng nhìn ra ngoài theo phương vị la bàn (0 = bắc, 90 = đông); `yaw` dùng cho `spawn`, `Gate.to`, … */
  spot(bearing: number, r?: number): { x: number; z: number; yaw: number; level: number };
  /** Vị trí ở bán kính r, độ cao `up` trên sàn, cùng hệ phương vị: tiện đặt camera và biển từ vựng. */
  at(bearing: number, r: number, up?: number): [number, number, number];
}
export interface Mark { bearing: number; ja: string; romaji: string }
export interface DeckOptions {
  /** Tim tháp trong thế giới. */
  x?: number; z?: number; y?: number;
  /** Số tầng `level` gắn cho colliders/posts. */
  level?: number;
  /** Hướng bắc: góc quanh trục đứng tính từ +Z sang +X. Mặc định π: bắc là -Z, đông là +X. */
  north?: number;
  /** Các thắng cảnh ghi trên bảng chỉ dẫn, theo phương vị la bàn. */
  marks?: Mark[];
}
/** Thắng cảnh nhìn thấy từ tầng 350, phương vị thật. */
export const SKY_MARKS: Mark[] = [
  { bearing: 351, ja: '日光連山', romaji: 'Nikkō' }, { bearing: 25, ja: '筑波山', romaji: 'Tsukubasan' }, { bearing: 52, ja: '荒川', romaji: 'Arakawa' },
  { bearing: 77, ja: '成田', romaji: 'Narita' }, { bearing: 102, ja: '千葉', romaji: 'Chiba' }, { bearing: 141, ja: '房総半島', romaji: 'Bōsō' }, { bearing: 172, ja: '東京湾', romaji: 'Tōkyō-wan' },
  { bearing: 199, ja: 'お台場', romaji: 'Odaiba' }, { bearing: 213, ja: '両国', romaji: 'Ryōgoku' }, { bearing: 226, ja: '東京タワー', romaji: 'Tōkyō Tawā' }, { bearing: 236, ja: '東京駅', romaji: 'Tōkyō-eki' },
  { bearing: 249, ja: '富士山', romaji: 'Fujisan' }, { bearing: 259, ja: '新宿', romaji: 'Shinjuku' }, { bearing: 270, ja: '隅田川', romaji: 'Sumidagawa' }, { bearing: 281, ja: '上野', romaji: 'Ueno' },
  { bearing: 296, ja: '浅草寺', romaji: 'Sensō-ji' }, { bearing: 333, ja: '桜橋', romaji: 'Sakurabashi' },
];

/** Kính gần như vô hình: chỉ ánh viền rất nhẹ khi nhìn xiên và chút phản chiếu đèn sàn về đêm. */
function clearGlass(sky: Sky) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...sky.uniforms(), uGlow: shared.glow },
    vertexShader: 'attribute vec2 aInfo; varying vec3 vW,vN; varying float vV; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normal; vV=aInfo.y; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vW,vN; varying float vV; uniform vec3 uTop,uMid,uLow; uniform float uGlow;
      void main(){
        vec3 v=normalize(cameraPosition-vW); float fr=pow(1.-abs(dot(v,normalize(vN))),3.);
        float sheen=smoothstep(.0,.5,fr)*.16+.018;
        vec3 c=mix(mix(uLow,uMid,.5),vec3(1.),.25)*(1.-uGlow*.75);
        float strip=(smoothstep(.16,.0,vV)*.10+smoothstep(.86,1.,vV)*.05)*uGlow*step(vV,1.5); // vệt đèn sàn, đèn trần
        gl_FragColor=vec4(mix(c,vec3(1.,.78,.5),strip/(strip+sheen)),sheen+strip);
        #include <colorspace_fragment>
      }`,
  });
}

/** Sàn đá đánh bóng: soi bóng dãy cửa kính, bầu trời và dải đèn sàn bằng một phép dò tia đơn giản. */
function polishedFloor(sky: Sky, window: number, core: number) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.customProgramCacheKey = () => `skytree-floor-${window}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, sky.uniforms(), { uGlow: shared.glow });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aInfo; varying vec3 vP,vW; varying float vStone;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position; vW=(modelMatrix*vec4(position,1.)).xyz; vStone=aInfo.x;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vP,vW; varying float vStone; uniform vec3 uTop,uMid,uLow; uniform float uGlow,uNight;
        float line(float x,float w,float f){ f=max(f,1e-4); w=min(w,1.); vec2 e=vec2(x-f*.5,x+f*.5)+w*.5, i=floor(e)*w+min(fract(e),vec2(w)); return clamp((i.y-i.x)/f,0.,1.); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rr=length(vP.xz), cell=atan(vP.x,vP.z)*${(36 / TAU).toFixed(4)}, fc=length(fwidth(vP.xz))/rr*${(36 / TAU).toFixed(4)};
        float seam=max(line(cell,.006,fc),line(rr/1.55+.35,.014,fwidth(rr)/1.55));
        if(vStone<1.5) diffuseColor.rgb*=mix(1.,1.-.28*seam,vStone); else diffuseColor.rgb*=1.-.14*max(line(cell,.012,fc),line(vP.y/1.62,.012,fwidth(vP.y)/1.62));`)
      .replace('#include <opaque_fragment>', `
        vec3 V=normalize(vW-cameraPosition), D=vec3(V.x,-V.y,V.z); float a=dot(D.xz,D.xz)+1e-5, b=dot(vP.xz,D.xz);
        float t=(-b+sqrt(max(b*b-a*(rr*rr-${(window * window).toFixed(1)}),0.)))/a, y=t*D.y; vec2 q=vP.xz+D.xz*t;
        float inner=b*b-a*(rr*rr-${(core * core).toFixed(1)}), open=1.-step(0.,inner)*step(b,0.);
        float soft=.12+t*.012, pane=smoothstep(.34-soft,.34+soft,y)*smoothstep(5.4+soft*2.,5.4-soft*2.,y)*open;
        pane*=1.-.75*line(atan(q.x,q.y)*${(72 / TAU).toFixed(4)},.12,.16+t*.01);
        vec3 sky=mix(mix(uLow,uMid,smoothstep(.0,.26,D.y)),uTop,smoothstep(.2,.85,D.y));
        float fr=(.05+.62*pow(1.-max(D.y,0.),4.))*mix(.25,1.,vStone)*step(vStone,1.5);
        if(vStone>1.5) outgoingLight+=diffuseColor.rgb*vec3(1.,.70,.42)*uGlow*(.62*exp((vP.y-5.1)*.75)+.2*exp(-vP.y*1.6)); // đèn hắt trần rửa sáng tường lõi
        outgoingLight=mix(outgoingLight,sky*.92,pane*fr);
        if(vStone<1.5) outgoingLight+=diffuseColor.rgb*vec3(1.,.68,.40)*uGlow*.42*exp(-max(rr-${core.toFixed(1)},0.)*.42);
        outgoingLight+=vec3(1.,.66,.34)*uGlow*open*fr*1.5*exp(-pow((y-.1)/(.1+t*.02),2.));
        #include <opaque_fragment>`);
  };
  return m;
}

/** Một tấm ảnh lớn chứa mọi biển báo của tầng, để chỉ tốn một lệnh vẽ. */
class SignBoard {
  private pos: number[] = [];
  private uv: number[] = [];
  private nor: number[] = [];
  private draws: ((c: CanvasRenderingContext2D) => void)[] = [];
  constructor(private W: number, private Hh: number) {}
  /** Ô vẽ [x, y, w, h] tính bằng pixel. */
  paint(cell: [number, number, number, number], draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
    this.draws.push((c) => { c.save(); c.beginPath(); c.rect(...cell); c.clip(); c.translate(cell[0], cell[1]); draw(c, cell[2], cell[3]); c.restore(); });
    return cell;
  }
  /** Dán ô lên tấm rộng w cao h, tâm tại p, mặt quay về góc `face`, ngả ra sau `tilt`. */
  hang([x, y, w0, h0]: [number, number, number, number], w: number, h: number, p: Vec, face: number, tilt = 0) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-tilt, face, 0, 'YXZ')), n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const P = (i: number, j: number) => new THREE.Vector3((i * w) / 2, (j * h) / 2, 0).applyQuaternion(q).add(p), u0 = x / this.W, u1 = (x + w0) / this.W, v1 = 1 - y / this.Hh, v0 = 1 - (y + h0) / this.Hh;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { this.pos.push(...P(i, j).toArray()); this.nor.push(n.x, n.y, n.z); this.uv.push(i < 0 ? u0 : u1, j < 0 ? v0 : v1); }
  }
  mesh() {
    const map = canvasTexture(this.W, this.Hh, (c) => this.draws.forEach((d) => d(c))), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const m = new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map });
    m.onBeforeCompile = (s) => {
      s.uniforms.uGlow = shared.glow;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=.22+uGlow*.4;');
    };
    return new THREE.Mesh(g, m);
  }
}
const write = (c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, font: 'display' | 'body' = 'body', align: CanvasTextAlign = 'center') => {
  c.font = `${font === 'body' ? '700 ' : ''}${size}px ${FONT[font]}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(text, x, y);
};

/** Bảng 空の地図: đường chân trời 45° kèm tên các thắng cảnh. */
function skyMap(c: CanvasRenderingContext2D, w: number, h: number, center: number, marks: Mark[]) {
  const g = c.createLinearGradient(0, 0, 0, h), r = rng(center + 3);
  g.addColorStop(0, '#24507c'); g.addColorStop(0.5, '#8fb9d4'); g.addColorStop(0.7, '#f6dcc4'); g.addColorStop(0.72, '#c9b9b4'); g.addColorStop(1, '#6d7787');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  const X = (b: number) => w / 2 + ((((b - center + 540) % 360) - 180) / 45) * w, y0 = h * 0.71;
  if (Math.abs(X(249) - w / 2) < w * 0.6) { // núi Phú Sĩ
    const x = X(249); c.fillStyle = '#6f86a6'; c.beginPath(); c.moveTo(x - 70, y0); c.quadraticCurveTo(x - 22, y0 - 10, x - 9, y0 - 34); c.lineTo(x + 9, y0 - 34); c.quadraticCurveTo(x + 22, y0 - 10, x + 70, y0); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x - 9, y0 - 34); c.lineTo(x + 9, y0 - 34); c.lineTo(x + 17, y0 - 20); c.lineTo(x + 8, y0 - 24); c.lineTo(x, y0 - 18); c.lineTo(x - 8, y0 - 24); c.lineTo(x - 17, y0 - 20); c.fill();
  } else { c.fillStyle = '#93a9bd'; c.beginPath(); c.moveTo(0, y0); for (let x = 0; x <= w; x += 16) c.lineTo(x, y0 - 5 - 9 * r()); c.lineTo(w, y0); c.fill(); }
  for (let x = 0; x < w;) { const bw = 4 + r() * 11, bh = 3 + r() * r() * 24; c.fillStyle = ['#8e97a3', '#a5abb2', '#7d8896'][Math.floor(r() * 3)]; c.fillRect(x, y0 + 4 - bh, bw, bh + 9); x += bw + r() * 3; }
  if (Math.abs(X(226) - w / 2) < w * 0.5) { const x = X(226); c.fillStyle = '#e2572b'; c.beginPath(); c.moveTo(x - 7, y0 + 2); c.lineTo(x, y0 - 40); c.lineTo(x + 7, y0 + 2); c.fill(); }
  for (const m of marks) {
    const x = X(m.bearing);
    if (x < 24 || x > w - 24) continue;
    const up = marks.filter((o) => X(o.bearing) > 0 && X(o.bearing) < x).length % 2, y = up ? 18 : 44, tx = clamp(x, 52, w - 52);
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y + 20); c.lineTo(x, y0 - 8); c.stroke();
    write(c, m.ja, tx, y - 2, 19, '#ffffff'); write(c, m.romaji, tx, y + 14, 10.5, '#e6f0f6');
  }
  const names = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
  c.fillStyle = 'rgba(28,44,66,.85)'; c.fillRect(0, h - 20, w, 20);
  write(c, names[Math.round(center / 45) % 8], w / 2, h - 10, 14, '#ffd98a');
}

/** 江戸一目図: bình phong lá vàng vẽ Edo nhìn từ trên cao, theo tinh thần bức bình phong trưng bày trên đài. */
function goldScreen(c: CanvasRenderingContext2D, w: number, h: number) {
  const r = rng(12), g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#e9cf8e'); g.addColorStop(0.45, '#dcb866'); g.addColorStop(1, '#c79a45');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.globalAlpha = 0.12; for (let i = 0; i < 90; i++) { c.fillStyle = r() < 0.5 ? '#fff3c9' : '#8d6420'; c.fillRect(Math.floor(r() * 24) * (w / 24), Math.floor(r() * 8) * (h / 8), w / 24, h / 8); } c.globalAlpha = 1;
  // Núi và sông
  c.fillStyle = '#7f94a3'; c.beginPath(); c.moveTo(w * 0.16, h * 0.34); c.quadraticCurveTo(w * 0.27, h * 0.3, w * 0.315, h * 0.1); c.lineTo(w * 0.345, h * 0.1); c.quadraticCurveTo(w * 0.39, h * 0.3, w * 0.5, h * 0.34); c.fill();
  c.fillStyle = '#fbf7ec'; c.beginPath(); c.moveTo(w * 0.315, h * 0.1); c.lineTo(w * 0.345, h * 0.1); c.lineTo(w * 0.366, h * 0.2); c.lineTo(w * 0.342, h * 0.17); c.lineTo(w * 0.326, h * 0.22); c.lineTo(w * 0.312, h * 0.17); c.lineTo(w * 0.293, h * 0.2); c.fill();
  c.strokeStyle = '#3f7894'; c.lineCap = 'round';
  for (const [lw, col] of [[h * 0.17, '#3f7894'], [h * 0.12, '#5b93a9'], [h * 0.03, '#a9cdd2']] as [number, string][]) { c.lineWidth = lw; c.strokeStyle = col; c.beginPath(); c.moveTo(-20, h * 0.98); c.bezierCurveTo(w * 0.3, h * 0.62, w * 0.45, h * 0.98, w * 0.66, h * 0.66); c.bezierCurveTo(w * 0.78, h * 0.48, w * 0.86, h * 0.62, w + 20, h * 0.4); c.stroke(); }
  // Mái nhà, chùa tháp, thông, hoa
  for (let i = 0; i < 150; i++) { const x = r() * w, y = h * (0.42 + r() * 0.5), s = 7 + r() * 9; if (Math.abs(y / h - (0.86 - 0.3 * (x / w))) < 0.13) continue; c.fillStyle = r() < 0.7 ? '#5d5a56' : '#7a4a38'; c.beginPath(); c.moveTo(x - s, y); c.lineTo(x - s * 0.55, y - s * 0.55); c.lineTo(x + s * 0.55, y - s * 0.55); c.lineTo(x + s, y); c.fill(); c.fillStyle = '#efe6cf'; c.fillRect(x - s * 0.7, y, s * 1.4, s * 0.4); }
  for (let i = 0; i < 70; i++) { const x = r() * w, y = h * (0.4 + r() * 0.56), pink = r() < 0.55; for (let k = 0; k < 6; k++) { c.fillStyle = pink ? ['#f3b9c6', '#fbdde3', '#e99fb2'][k % 3] : ['#3f6b4d', '#557f55', '#2f5842'][k % 3]; c.beginPath(); c.arc(x + (r() - 0.5) * 22, y - r() * 11, 4 + r() * 5, 0, TAU); c.fill(); } }
  for (let k = 0; k < 5; k++) { c.fillStyle = '#b5402e'; const y = h * 0.6 - k * 13, s = 24 - k * 3; c.fillRect(w * 0.8 - s * 0.45, y, s * 0.9, 12); c.fillStyle = '#4c4a4b'; c.beginPath(); c.moveTo(w * 0.8 - s, y + 1); c.lineTo(w * 0.8 - s * 0.4, y - 6); c.lineTo(w * 0.8 + s * 0.4, y - 6); c.lineTo(w * 0.8 + s, y + 1); c.fill(); }
  // Mây vàng
  for (const [x, y, l] of [[0.05, 0.4, 0.3], [0.55, 0.3, 0.26], [0.3, 0.53, 0.2], [0.78, 0.82, 0.24], [0.0, 0.72, 0.16], [0.62, 0.08, 0.34]]) for (let k = 0; k < 3; k++) { c.fillStyle = ['#e7c97f', '#efd796', '#dcb866'][k]; c.beginPath(); c.roundRect(w * (x + k * 0.03), h * (y + k * 0.028), w * (l - k * 0.05), h * 0.045, h * 0.03); c.fill(); }
  // Sáu cánh bình phong
  for (let i = 0; i <= 6; i++) { c.fillStyle = 'rgba(70,44,20,.55)'; c.fillRect((i * w) / 6 - 2, 0, 4, h); const s = c.createLinearGradient((i * w) / 6, 0, ((i + 1) * w) / 6, 0); s.addColorStop(0, i % 2 ? 'rgba(60,36,10,.24)' : 'rgba(255,244,210,.16)'); s.addColorStop(1, i % 2 ? 'rgba(255,244,210,.16)' : 'rgba(60,36,10,.24)'); c.fillStyle = s; c.fillRect((i * w) / 6, 0, w / 6, h); }
  c.strokeStyle = '#2b1c14'; c.lineWidth = 12; c.strokeRect(0, 0, w, h);
}

const ringBlocks = (x: number, z: number, y: number, h: number, level: number, list: [number, number][]): Collider[] => list.flatMap(([R, s]) => {
  const n = Math.ceil((TAU * R) / (s * 1.6));
  return Array.from({ length: n }, (_, i) => { const p = polar((i / n) * TAU, R, 0); return { x0: x + p.x - s / 2, x1: x + p.x + s / 2, z0: z + p.z - s / 2, z1: z + p.z + s / 2, h: y + h, level }; });
});

/**
 * Tembo Deck tầng 350: vành sàn quanh lõi, cửa kính cao 5.5 m ngả ra ngoài, tay vịn gỗ, đèn sàn dịu, ô sàn kính, ghế, ống nhòm,
 * bảng tên thắng cảnh và bình phong vàng. Đặt cùng tim tháp với `Skytree`; tường ngoài của tháp chỉ có một mặt nên từ trong nhìn xuyên ra ngoài.
 */
export function temboInterior(sky: Sky, { x = 0, z = 0, y = 0, level = 1, north = Math.PI, marks = SKY_MARKS }: DeckOptions = {}): RingDeck {
  const Y = DECK.floor + 0.25, CORE = 11.2, RAIL = 23.15, FOOT = 24.12, TOP = 5.35, N = 72;
  const k = new Kit(), m = new Mesher(), floor = new Mesher(), g = new THREE.Group(), posts: RingDeck['posts'] = [], face = (bearing: number) => north - THREE.MathUtils.degToRad(bearing);
  const seg = (i: number) => (i / N) * TAU;
  // Sàn: thảm quanh lõi, đá xám ở giữa, dải sáng sát kính; chừa ô sàn kính ở hướng tây
  const well = Math.round((((face(270) % TAU) + TAU) % TAU) / TAU * N), hole = (i: number) => (i - well + N) % N < 2, bandR = [CORE, 13.4, 18.1, 21.1, 22.7, FOOT + 0.05], tones = ['#8a7468', '#7d8389', '#82888e', '#7a8086', '#b4b0a7'];
  for (let b = 0; b < 5; b++) for (let i = 0; i < N; i++) {
    if (b === 2 && hole(i)) continue;
    const c = new THREE.Color(tones[b]).multiplyScalar(0.96 + 0.07 * (((i >> 1) + b) % 2)), a0 = seg(i), a1 = seg(i + 1);
    floor.quad(polar(a0, bandR[b + 1], 0), polar(a1, bandR[b + 1], 0), polar(a1, bandR[b], 0), polar(a0, bandR[b], 0), b ? 1 : 0, c, UP);
  }
  // Giếng ô kính: thành trắng, khung thép
  const w0 = seg(well), w1 = seg(well + 2);
  for (const [a, r0, r1, flip] of [[w0, 18.1, 21.1, false], [w1, 18.1, 21.1, true]] as [number, number, number, boolean][]) { const q = [polar(a, r0, -0.5), polar(a, r1, -0.5), polar(a, r1, 0), polar(a, r0, 0)]; flip ? m.quad(q[1], q[0], q[3], q[2], 0, '#d8dee1') : m.quad(q[0], q[1], q[2], q[3], 0, '#d8dee1'); }
  m.quad(polar(w1, 18.1, -0.5), polar(w0, 18.1, -0.5), polar(w0, 18.1, 0), polar(w1, 18.1, 0), 0, '#d8dee1', polar((w0 + w1) / 2, 1, 0)); m.quad(polar(w1, 18.1, -0.5), polar(w1, 18.1, 0), polar(w0, 18.1, 0), polar(w0, 18.1, -0.5), 0, '#d8dee1', polar((w0 + w1) / 2, 1, 0));
  m.quad(polar(w0, 21.1, -0.5), polar(w0, 21.1, 0), polar(w1, 21.1, 0), polar(w1, 21.1, -0.5), 0, '#c3cbcf', polar((w0 + w1) / 2, -1, 0));
  for (const r of [18.1, 21.1]) m.rod(polar(w0, r, 0.02), polar(w1, r, 0.02), 0.07, 6, 0, '#e4e9eb');
  for (const a of [w0, (w0 + w1) / 2, w1]) m.rod(polar(a, 18.1, 0.02), polar(a, 21.1, 0.02), a === w0 || a === w1 ? 0.07 : 0.04, 6, 0, '#e4e9eb');
  // Trần tối dần ra phía kính để khung cảnh nổi bật
  m.lathe([[CORE, 5.1], [14.1, 5.1], [14.2, 4.85]], N, 0, '#c3ccd1'); m.lathe([[14.2, 4.85], [22.3, 5.05]], N, 0, '#8c9cae'); m.lathe([[22.3, 5.05], [22.4, TOP], [25.75, 5.5]], N, 0, '#aab4bb');
  for (let i = 0; i < 36; i++) { const a = seg(i * 2 + 1); m.tube([polar(a, 14.4, 4.84), polar(a, 22.2, 5.03)], 0.05, 4, 0, '#6f7a84'); }
  // Tường lõi: ốp sáng, chân tường gỗ, bốn cửa thang máy
  m.lathe([[CORE + 0.12, 0], [CORE + 0.12, 0.32], [CORE, 0.36]], N, 0, '#5e4a3d'); floor.lathe([[CORE, 0.36], [CORE, 5.1]], N, 2, '#d5d6d2');
  for (let i = 0; i < 4; i++) {
    const a = face(45 + i * 90);
    k.at(Math.sin(a) * (CORE - 0.05), 0, Math.cos(a) * (CORE - 0.05), a, () => {
      k.box('#46525c', 3.5, 3.3, 0.36, 0, 0, 0.1); for (const s of [-1, 1]) k.box('#b9c3c8', 1.34, 2.72, 0.1, s * 0.69, 0, 0.28);
      k.box('#e8c27a', 3.5, 0.07, 0.42, 0, 3.3, 0.1); k.lit('#ffdfae', 0.9, 0.16, 0.06, 0, 2.95, 0.29); k.lit('#ffdfae', 0.07, 0.3, 0.06, 1.55, 1.15, 0.3);
    });
  }
  // Cột thép nghiêng của thân tháp xuyên qua tầng
  for (let i = 0; i < 12; i++) if (i % 3 !== 1) { const a = seg(i * 6 + 3) + north, p = polar(a, 15.2, 0); m.tube([polar(a, 15.2, 0), polar(a, 15.2, 0.16), polar(a, 15.19, 0.2), polar(a, 14.95, 4.95)], [0.5, 0.5, 0.33, 0.33], 14, 0, '#e3eaed', EAST); m.tube([polar(a, 14.98, 4.5), polar(a, 14.97, 4.56), polar(a, 14.95, 4.97)], [0.34, 0.42, 0.42], 14, 0, '#3b454e', EAST); posts.push({ x: x + p.x, z: z + p.z, r: 0.5, level }); }
  // Khung cửa: nan kính ngả ra ngoài, tay vịn gỗ, bệ chân kính
  for (let i = 0; i < N; i++) {
    const a = seg(i), t = polar(a + Math.PI / 2, 1, 0);
    const lean = (r: number, h: number) => polar(a, r, h), wd = 0.045;
    const [p, q, r2, s2] = [lean(FOOT - 0.22, 0.3), lean(24.3, 0.3), lean(25.92, 5.5), lean(25.45, 5.5)];
    for (const sd of [-1, 1]) { const o = t.clone().multiplyScalar(sd * wd); const v = [p, q, r2, s2].map((e) => e.clone().add(o)); sd > 0 ? m.quad(v[0], v[1], v[2], v[3], 0, '#e9eef0') : m.quad(v[1], v[0], v[3], v[2], 0, '#e9eef0'); }
    const o = t.clone().multiplyScalar(wd); m.quad(p.clone().sub(o), p.clone().add(o), s2.clone().add(o), s2.clone().sub(o), 0, '#f4f7f8', polar(a, -1, 0));
    if (i % 2 === 0) { m.rod(polar(a, RAIL, 0), polar(a, RAIL, 0.98), 0.028, 6, 0, '#dfe5e8'); m.rod(polar(a, RAIL, 0.93), polar(a, FOOT - 0.2, 0.93), 0.022, 4, 0, '#dfe5e8'); }
  }
  const circle = (r: number, h: number) => Array.from({ length: N + 1 }, (_, i) => polar(seg(i), r, h));
  m.tube(circle(RAIL, 1.0), 0.055, 8, 0, '#8a5f43', UP); m.tube(circle(RAIL, 0.5), 0.022, 5, 0, '#dfe5e8', UP);
  for (let i = 0; i < N; i++) { const a0 = seg(i), a1 = seg(i + 1); m.quad(polar(a1, FOOT - 0.5, 0), polar(a0, FOOT - 0.5, 0), polar(a0, FOOT - 0.5, 0.34), polar(a1, FOOT - 0.5, 0.34), 0, '#69737b'); m.quad(polar(a0, FOOT + 0.03, 0.34), polar(a1, FOOT + 0.03, 0.34), polar(a1, FOOT - 0.5, 0.34), polar(a0, FOOT - 0.5, 0.34), 0, '#8d979e', UP); }
  // Đèn sàn và đèn hắt trần: dải mảnh, dịu
  const glow = new Mesher();
  for (let i = 0; i < N; i++) if (i % 2 === 0) { const a0 = seg(i + 0.2), a1 = seg(i + 1.8); glow.quad(polar(a1, FOOT - 0.515, 0.06), polar(a0, FOOT - 0.515, 0.06), polar(a0, FOOT - 0.515, 0.13), polar(a1, FOOT - 0.515, 0.13), 0, '#d9a566'); }
  for (let i = 0; i < N; i++) { const a0 = seg(i), a1 = seg(i + 1); glow.quad(polar(a0, 14.05, 5.0), polar(a1, 14.05, 5.0), polar(a1, 14.05, 5.08), polar(a0, 14.05, 5.08), 0, '#b98d5c', polar(a0, -1, 0)); glow.quad(polar(a1, 14.05, 5.0), polar(a0, 14.05, 5.0), polar(a0, 14.05, 5.08), polar(a1, 14.05, 5.08), 0, '#b98d5c', polar(a0, -1, 0)); glow.quad(polar(a0, CORE + 0.13, 0.33), polar(a1, CORE + 0.13, 0.33), polar(a1, CORE + 0.1, 0.38), polar(a0, CORE + 0.1, 0.38), 0, '#c79660', polar(a0, 1, 0.3)); }
  // Ghế gỗ cong nhìn ra cửa sổ
  for (let i = 0; i < 8; i++) {
    const mid = face(i * 45 + 22.5 + (i % 2 ? 6 : -6));
    for (let j = -2; j <= 2; j++) { const a = mid + j * 0.062, p = polar(a, 17, 0); posts.push({ x: x + p.x, z: z + p.z, r: 0.46, level }); for (let s = 0; s < 3; s++) { const q = polar(a, 16.78 + s * 0.22, 0); k.box(s % 2 ? '#a87450' : '#b5805a', 1.05, 0.06, 0.19, q.x, 0.42, q.z, a); } if (j % 2 === 0) k.box('#3f474e', 0.08, 0.42, 0.52, p.x, 0, p.z, a); }
  }
  // Ống nhòm: bệ, cổ xoay, thân đôi
  for (let i = 0; i < 8; i++) {
    const a = face(i * 45 + 13), p = polar(a, 22.35, 0);
    k.at(p.x, 0, p.z, a, () => {
      k.cyl('#59636b', 0.2, 0.26, 0.08, 0, 0, 0, 14); k.cyl('#7f8a92', 0.07, 0.085, 1.02, 0, 0.08, 0, 10); k.cyl('#e0b65c', 0.1, 0.1, 0.06, 0, 1.08, 0, 12);
      for (const s of [-1, 1]) { k.boxr('#2c4a6b', 0.16, 0.17, 0.42, s * 0.1, 1.27, 0, 0.06); k.put(new THREE.CylinderGeometry(0.085, 0.07, 0.16, 12), '#e0b65c', s * 0.1, 1.255, 0.28, Math.PI / 2 + 0.06); k.put(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 10), '#20262c', s * 0.1, 1.285, -0.25, Math.PI / 2 + 0.06); }
      k.box('#2c4a6b', 0.3, 0.05, 0.3, 0, 1.13, 0);
    });
    posts.push({ x: x + p.x, z: z + p.z, r: 0.3, level });
  }
  // Biển báo: bảng thắng cảnh trên tay vịn, số tầng, bình phong
  const board = new SignBoard(2048, 1024);
  for (let i = 0; i < 8; i++) {
    const cell = board.paint([(i % 4) * 512, Math.floor(i / 4) * 132, 508, 128], (c, w, h) => skyMap(c, w, h, i * 45, marks)), a = face(i * 45), p = polar(a, RAIL - 0.16, 1.17);
    board.hang(cell, 2.3, 0.58, p, a + Math.PI, 0.95);
    k.at(p.x, 0, p.z, a, () => { k.boxr('#39434b', 2.4, 0.66, 0.05, 0, 1.14, 0.03, 0.95 - Math.PI * 0, 0, 0); });
  }
  const screen = board.paint([0, 270, 1500, 500], goldScreen);
  const floorSign = board.paint([0, 780, 640, 240], (c, w, h) => { c.fillStyle = '#1f4468'; c.fillRect(0, 0, w, h); write(c, '350', w * 0.29, h * 0.52, 168, '#ffffff', 'display'); write(c, '天望デッキ', w * 0.76, h * 0.34, 46, '#ffffff'); write(c, 'フロア 350', w * 0.76, h * 0.58, 30, '#bfe0f2'); write(c, '地上 三百五十メートル', w * 0.76, h * 0.77, 19, '#ffd98a'); });
  const liftSign = board.paint([650, 780, 640, 116], (c, w, h) => { c.fillStyle = '#f4f7f8'; c.fillRect(0, 0, w, h); write(c, 'エレベーター', w * 0.4, h * 0.38, 50, '#1f4468'); write(c, 'erebētā', w * 0.4, h * 0.8, 24, '#5c7486'); write(c, '↓ 1F', w * 0.85, h * 0.52, 46, '#c8402f'); });
  const upSign = board.paint([650, 904, 640, 116], (c, w, h) => { c.fillStyle = '#5b3a94'; c.fillRect(0, 0, w, h); write(c, '天望回廊', w * 0.4, h * 0.38, 50, '#ffffff'); write(c, 'Tenbō Kairō', w * 0.4, h * 0.8, 24, '#dccaf2'); write(c, '↑ 450', w * 0.84, h * 0.52, 46, '#ffd98a'); });
  for (let i = 0; i < 4; i++) {
    const b = i * 90;
    if (i % 2) { for (let q = 0; q < 6; q++) { const f = face(b), along = polar(f + Math.PI / 2, (q - 2.5) * 1.1, 0), c = polar(f, CORE + 0.42, 1.72).add(along); board.hang([screen[0] + (q * screen[2]) / 6, screen[1], screen[2] / 6, screen[3]], 1.13, 2.24, c, f + (q % 2 ? 0.24 : -0.24)); } k.at(Math.sin(face(b)) * (CORE + 0.12), 0, Math.cos(face(b)) * (CORE + 0.12), face(b), () => { k.box('#4b382d', 7.2, 0.52, 0.8, 0, 0, 0.16); k.box('#241a15', 6.9, 2.6, 0.06, 0, 0.52, -0.06); }); } else board.hang(floorSign, 4.6, 1.72, polar(face(b), CORE + 0.3, 2.3), face(b));
    board.hang(i % 2 ? upSign : liftSign, 2.2, 0.4, polar(face(45 + b), CORE + 0.34, 3.68), face(45 + b));
    // Biển treo trần giữa lối đi
    for (const s of [0, 1]) { const a = face(b + 20), p = polar(a + (s ? 0.004 : -0.004), 18.4, 3.75); board.hang(i % 2 ? upSign : floorSign, i % 2 ? 2.4 : 1.6, i % 2 ? 0.44 : 0.6, p, a + (s ? 1 : -1) * Math.PI / 2); }
    for (const d of [-0.6, 0.6]) { const q = polar(face(b + 20), 18.4 + d, 0); k.rod('#59636b', 0.015, [q.x, 4, q.z], [q.x, 4.95, q.z], 4); }
  }
  const signs = board.mesh();
  k.put(m.geometry(), null); k.put(glow.geometry(), null, 0, 0, 0, 0, 0, 0, 1, 1, 1, true);
  const glassy = new Mesher();
  glassy.lathe([[25.72, 5.5], [FOOT + 0.02, 0.34]], N, 4, '#ffffff');
  glassy.quad(polar(w0, 21.1, 0.005), polar(w1, 21.1, 0.005), polar(w1, 18.1, 0.005), polar(w0, 18.1, 0.005), 4, '#ffffff', UP);
  const pane = new THREE.Mesh(glassy.geometry(true), clearGlass(sky));
  pane.renderOrder = 6;
  const stone = new THREE.Mesh(floor.geometry(true), polishedFloor(sky, 24.9, CORE));
  stone.receiveShadow = true;
  g.add(k.finish(), stone, signs, pane);
  g.position.set(x, y + Y, z);
  const entries = [45, 135, 225, 315].map((b) => { const a = face(b), p = polar(a, CORE + 2.1, 0); return { x: x + p.x, z: z + p.z, yaw: a + Math.PI, level }; });
  return ringDeck(g, { x, z, level, north, entries, radius: [CORE + 0.75, RAIL - 0.5], floor: () => y + Y, inside: (px, pz, h, _f, r = Math.hypot(px - x, pz - z)) => r > CORE + 0.25 && r < FOOT - 0.35 + clamp(h, 0, 5) * 0.28 && h > 0.25 && h < 4.7, posts, colliders: [...ringBlocks(x, z, y + Y, 5.3, level, [[24.7, 2]]), ...ringBlocks(x, z, y + Y, 5.3, level, [[9.4, 2]])] });
}

/**
 * Tembo Galleria 天望回廊: lối dốc thoải trong ống kính xoắn, từ tầng 445 lên tầng 450. `floorAt` trả về độ cao theo đường dốc.
 * Vách trong chính là thân đài của `Skytree` nên cần đặt cùng tim tháp và cùng góc xoay `turn`.
 */
export function galleriaInterior(sky: Sky, { x = 0, z = 0, y = 0, level = 2, north = Math.PI, turn: spin = 0 }: DeckOptions & { /** Góc xoay của `Skytree.group`. */ turn?: number } = {}): RingDeck {
  const m = new Mesher(), floor = new Mesher(), glow = new Mesher(), k = new Kit(), g = new THREE.Group(), T0 = 0.062, T1 = 0.938, n = 96, IN = 16.95, OUT = 20.68, RAIL = 20.42;
  const A = (t: number) => RAMP.a0 + t * RAMP.sweep, P = (t: number, r: number, up: number) => polar(A(t), r, rampY(t) + up);
  for (let i = 0; i < n; i++) {
    const t0 = lerp(T0, T1, i / n), t1 = lerp(T0, T1, (i + 1) / n);
    for (const [r0, r1, c] of [[IN, 17.5, '#a39c92'], [17.5, 19.8, i % 4 < 2 ? '#7d858c' : '#838b92'], [19.8, OUT, '#b4b0a7']] as [number, number, string][]) floor.quad(P(t0, r1, 0), P(t1, r1, 0), P(t1, r0, 0), P(t0, r0, 0), 1, c, UP);
    if (i % 2 === 0) glow.quad(P(t1, 20.6, 0.05), P(t0, 20.6, 0.05), P(t0, 20.6, 0.12), P(t1, 20.6, 0.12), 0, '#d9a566');
    if (i % 4 === 0) m.rod(P(t0, RAIL, 0), P(t0, RAIL, 1), 0.026, 6, 0, '#dfe5e8');
    m.quad(P(t0, IN + 0.42, 0), P(t1, IN + 0.42, 0), P(t1, IN + 0.42, 0.7), P(t0, IN + 0.42, 0.7), 0, '#c9d1d5'); m.quad(P(t0, IN + 0.42, 0.7), P(t1, IN + 0.42, 0.7), P(t1, IN, 0.7), P(t0, IN, 0.7), 0, '#a87450', UP);
  }
  const line = (r: number, up: number) => Array.from({ length: n + 1 }, (_, i) => P(lerp(T0, T1, i / n), r, up));
  m.tube(line(RAIL, 1), 0.05, 8, 0, '#8a5f43', UP); m.tube(line(RAIL, 0.52), 0.02, 5, 0, '#dfe5e8', UP); m.tube(line(18.8, 2 * RAMP.half - 0.98), 0.09, 6, 0, '#dfe5e8', UP);
  // Hai vách đầu đường dốc: cửa thang máy và bảng độ cao
  const board = new SignBoard(1024, 256);
  const low = board.paint([0, 0, 1024, 124], (c, w, h) => { c.fillStyle = '#1f4468'; c.fillRect(0, 0, w, h); write(c, '天望回廊', w * 0.3, h * 0.42, 62, '#ffffff'); write(c, 'Tenbō Kairō', w * 0.3, h * 0.84, 22, '#bfe0f2'); write(c, 'フロア 445', w * 0.76, h * 0.5, 52, '#ffd98a'); });
  const high = board.paint([0, 128, 1024, 124], (c, w, h) => { c.fillStyle = '#5b3a94'; c.fillRect(0, 0, w, h); write(c, '最高地点', w * 0.28, h * 0.42, 62, '#ffffff'); write(c, 'saikō chiten', w * 0.28, h * 0.84, 22, '#dccaf2'); write(c, '451.2 m', w * 0.74, h * 0.52, 62, '#ffd98a'); });
  for (const [t, sign, cell] of [[T0, 1, low], [T1, -1, high]] as [number, number, [number, number, number, number]][]) {
    const c = P(t, 19.45, 0), f = A(t) + (sign * Math.PI) / 2;
    k.at(c.x, c.y, c.z, f, () => { k.box('#dfe6e9', 5, 3.9, 0.3, sign * 0.7, -0.2, -0.1); k.box('#46525c', 2.5, 2.75, 0.12, 0, 0, 0.1); for (const e of [-1, 1]) k.box('#b9c3c8', 1.08, 2.4, 0.08, e * 0.56, 0, 0.16); k.lit('#ffdfae', 2.5, 0.07, 0.1, 0, 2.78, 0.14); });
    board.hang(cell, 2.4, 0.3, polar(f, 0.1, 3.08).add(c), f);
  }
  k.put(m.geometry(), null); k.put(glow.geometry(), null, 0, 0, 0, 0, 0, 0, 1, 1, 1, true);
  const skin = new Mesher(), stone = new THREE.Mesh(floor.geometry(true), polishedFloor(sky, 20.9, 16.5));
  skin.tube(Array.from({ length: n + 1 }, (_, i) => P(lerp(T0, T1, i / n), RAMP.r, RAMP.axis)), RAMP.half - 0.06, 14, 0, '#ffffff', UP);
  const pane = new THREE.Mesh(skin.geometry(true), clearGlass(sky));
  pane.renderOrder = 6; stone.receiveShadow = true;
  g.add(k.finish(), stone, board.mesh(), pane);
  g.position.set(x, y, z); g.rotation.y = spin;
  const turnAt = (px: number, pz: number) => ((((Math.atan2(px - x, pz - z) - spin - RAMP.a0) % TAU) + TAU) % TAU) / RAMP.sweep;
  const entries = [T0 + 0.045, T1 - 0.045].map((t, i) => { const a = A(t) + spin, p = polar(a, 19, 0); return { x: x + p.x, z: z + p.z, yaw: a + (i ? 1 : -1) * Math.PI / 2, level }; });
  return ringDeck(g, { x, z, level, north, entries, radius: [17.85, 20], floor: (px, pz) => { const t = turnAt(px, pz); return y + rampY(t > (1 + TAU / RAMP.sweep) / 2 ? 0 : t); }, inside: (px, pz, h, floorY) => { const r = Math.hypot(px - x, pz - z), t = turnAt(px, pz); if (t < T0 + 0.006 || t > T1 - 0.006) return false; const Yb = floorY - y + h, wall = Yb < 449.8 ? lerp(16.7, 17.3, clamp((Yb - 444.6) / 5.2, 0, 1)) : lerp(17.3, 18.35, clamp((Yb - 449.8) / 4, 0, 1)); return h > 0.2 && r > wall + 0.2 && Math.hypot(r - RAMP.r, h - RAMP.axis) < RAMP.half - 0.25; }, posts: [], colliders: ringBlocks(x, z, y + 445, 10, level, [[22.7, 2], [15.5, 2]]), span: [RAMP.a0 + spin + (T0 + 0.008) * RAMP.sweep, (T1 - T0 - 0.016) * RAMP.sweep] });
}

function ringDeck(group: THREE.Group, o: { x: number; z: number; level: number; north: number; radius: [number, number]; entries: RingDeck['entries']; floor: (x: number, z: number) => number; inside: (px: number, pz: number, h: number, floorY: number) => boolean; posts: RingDeck['posts']; colliders: Collider[]; span?: [number, number] }): RingDeck {
  const { x, z, level, north, radius, floor, span } = o, dir = (b: number) => north - THREE.MathUtils.degToRad(b);
  return {
    group, radius, entries: o.entries, colliders: o.colliders, posts: o.posts, floorAt: floor,
    confine(to) {
      const dx = to.x - x, dz = to.z - z, l = Math.hypot(dx, dz) || 1, r = clamp(l, radius[0], radius[1]);
      let a = Math.atan2(dx, dz);
      if (span) { a = ((a - span[0]) % TAU + TAU) % TAU; if (a > span[1]) a = a - span[1] < TAU - a ? span[1] : 0; a += span[0]; }
      to.x = x + Math.sin(a) * r; to.z = z + Math.cos(a) * r;
    },
    cameraRoom(origin, dir, want) {
      const steps = 24;
      for (let i = 1; i <= steps; i++) {
        const t = (want * i) / steps, px = origin.x + dir.x * t, pz = origin.z + dir.z * t, f = floor(px, pz);
        if (!o.inside(px, pz, origin.y + dir.y * t - f, f)) return Math.max(0.6, (want * (i - 1)) / steps);
      }
      return want;
    },
    spot(bearing, r = radius[1] - 0.5) { const a = dir(bearing); return { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r, yaw: a + Math.PI, level }; },
    at(bearing, r, up = 0) { const a = dir(bearing), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; return [px, floor(px, pz) + up, pz]; },
  };
}
