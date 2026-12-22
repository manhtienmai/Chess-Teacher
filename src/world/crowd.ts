import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, damp, rng, turn } from '../core/math';
import { walkState } from './city';
import { shared } from './kit';
import { Track } from './traffic';

type XZ = [number, number];
type V3 = [number, number, number];

// ——— Hình người chibi, cùng tỉ lệ với characters/avatar.ts (cao 1.55 m, đầu to) ———
/** Khớp xoay: thân, hai chân, hai tay, đầu. */
const BONE = { body: 0, legL: 1, legR: 2, armL: 3, armR: 4, head: 5 } as const;
/** Màu lấy từ đâu: màu cố định, áo, quần, tóc, da, phụ kiện. */
const SLOT = { fixed: 0, top: 1, bottom: 2, hair: 3, skin: 4, accent: 5 } as const;
/** Phụ kiện bật tắt theo từng người (bit). */
const ACC = { always: 0, backpack: 1, umbrella: 2, long: 4, phone: 8, cap: 16 } as const;

class Doll {
  private list: THREE.BufferGeometry[] = [];
  /** Các nét trên khuôn mặt. */
  readonly face: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, slot: number, bone: number, at: V3, o: { rot?: V3; scale?: V3; color?: string; acc?: number } = {}) {
    const { rot = [0, 0, 0], scale = [1, 1, 1], color = '#ffffff', acc = 0 } = o, n = g.index ? g.toNonIndexed() : g, k = n.attributes.position.count, c = new THREE.Color(color), col = new Float32Array(k * 3), tag = new Float32Array(k * 3);
    for (const a of Object.keys(n.attributes)) if (a !== 'position' && a !== 'normal') n.deleteAttribute(a);
    for (let i = 0; i < k; i++) { c.toArray(col, i * 3); tag.set([bone, slot, acc], i * 3); }
    n.setAttribute('color', new THREE.BufferAttribute(col, 3)); n.setAttribute('aTag', new THREE.BufferAttribute(tag, 3));
    this.list.push(n.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale))));
    if (bone === BONE.head && slot === SLOT.fixed && !acc) this.face.push(n);
  }
  done() { const g = mergeGeometries(this.list)!; this.list.forEach((q) => q.dispose()); return g; }
}
const ball = (r: number, a = 8, b = 5) => new THREE.SphereGeometry(r, a, b);
const nub = (r: number) => new THREE.OctahedronGeometry(r, 0);
const lathe = (p: [number, number][], n = 8) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n);

function person(yukata: boolean) {
  const d = new Doll(), B = BONE, S = SLOT, HEAD = 1.22;
  // Thân
  d.add(lathe([[0.19, 0], [0.198, 0.2], [0.135, 0.39], [0.05, 0.46]]), S.top, B.body, [0, 0.52, 0], { scale: [1, 1, 0.86] });
  if (yukata) {
    d.add(lathe([[0.24, 0], [0.222, 0.2], [0.198, 0.48]]), S.top, B.body, [0, 0.12, 0], { scale: [1, 1, 0.9] });
    d.add(new THREE.CylinderGeometry(0.213, 0.207, 0.15, 8, 1, true), S.accent, B.body, [0, 0.62, 0], { scale: [1, 1, 0.88] });
    d.add(new THREE.BoxGeometry(0.3, 0.13, 0.07), S.accent, B.body, [0, 0.66, -0.2], { rot: [0, 0, 0.08] });
    for (const s of [-1, 1]) d.add(new THREE.PlaneGeometry(0.045, 0.3), S.fixed, B.body, [s * 0.05, 0.8, 0.158 - 0.02 * (s < 0 ? 1 : 0)], { rot: [-0.32, 0, s * -0.42], color: '#fbf7ef' });
  } else d.add(new THREE.CylinderGeometry(0.1, 0.16, 0.1, 8, 1, true), S.accent, B.body, [0, 0.93, -0.01], { rot: [-0.16, 0, 0] });
  // Chân và giày
  for (const s of [-1, 1]) {
    const b = s < 0 ? B.legL : B.legR;
    d.add(new THREE.CylinderGeometry(yukata ? 0.06 : 0.082, 0.062, 0.46, 5, 1, true), yukata ? S.skin : S.bottom, b, [s * 0.09, 0.3, 0]);
    d.add(new THREE.BoxGeometry(0.135, 0.09, 0.24), S.fixed, b, [s * 0.09, 0.047, 0.035], { color: yukata ? '#8a5f3e' : '#efeae0' });
  }
  // Tay
  for (const s of [-1, 1]) {
    const b = s < 0 ? B.armL : B.armR, x = s * 0.185;
    d.add(new THREE.CylinderGeometry(0.062, yukata ? 0.085 : 0.066, 0.3, 5, 1, true), S.top, b, [x, 0.735, 0]);
    if (yukata) d.add(new THREE.BoxGeometry(0.075, 0.2, 0.19), S.top, b, [x, 0.6, -0.02]);
    d.add(nub(0.066), S.skin, b, [x, 0.535, 0.02]);
  }
  // Đầu, tóc, mắt
  d.add(ball(0.262, 10, 7), S.skin, B.head, [0, HEAD, 0], { scale: [1, 0.95, 0.96] });
  d.add(new THREE.SphereGeometry(0.29, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.55), S.hair, B.head, [0, HEAD + 0.018, -0.014], { rot: [-0.42, 0, 0] });
  for (const x of [-0.15, -0.02, 0.12]) d.add(nub(0.095), S.hair, B.head, [x, HEAD + 0.125 - Math.abs(x) * 0.12, 0.215 - Math.abs(x) * 0.4], { rot: [-0.35, x * 2.2, 0.3], scale: [1, 1, 0.5] });
  d.add(ball(0.24, 7, 4), S.hair, B.head, [0, HEAD - 0.1, -0.09], { scale: [1.08, 0.95, 0.8], acc: ACC.long });
  for (const s of [-1, 1]) {
    d.add(new THREE.CircleGeometry(0.036, 6), S.fixed, B.head, [s * 0.098, HEAD - 0.025, 0.246], { rot: [0, s * 0.38, 0], scale: [0.86, 1.32, 1], color: '#2b2530' });
    d.add(new THREE.CircleGeometry(0.013, 3), S.fixed, B.head, [s * 0.098 + 0.012, HEAD - 0.006, 0.253], { rot: [0, s * 0.38, 0], color: '#ffffff' });
    d.add(new THREE.CircleGeometry(0.034, 5), S.fixed, B.head, [s * 0.152, HEAD - 0.09, 0.219], { rot: [0.24, s * 0.62, 0], color: '#f0a893' });
  }
  d.add(new THREE.CircleGeometry(0.026, 4, Math.PI, Math.PI), S.fixed, B.head, [0, HEAD - 0.092, 0.247], { rot: [0.3, 0, 0], scale: [1, 0.62, 1], color: '#a3473f' });
  // Mắt, má, miệng là hình phẳng: uốn theo hộp sọ để nhìn nghiêng không thò ra ngoài khuôn mặt
  for (const g of d.face) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) - HEAD, z = p.getZ(i), k = (z > 0.2525 ? 1.004 : 0.994) / Math.hypot(x / 0.262, y / 0.249, z / 0.2515); p.setXYZ(i, x * k, y * k + HEAD, z * k); }
  }
  // Phụ kiện
  d.add(new THREE.BoxGeometry(0.29, 0.36, 0.15), S.accent, B.body, [0, 0.76, -0.235], { acc: ACC.backpack }); d.add(new THREE.PlaneGeometry(0.2, 0.13), S.fixed, B.body, [0, 0.7, -0.315], { rot: [0, Math.PI, 0], acc: ACC.backpack, color: '#e9e2d2' });
  const u: V3 = [0.2, 0, 0.24];
  d.add(new THREE.CylinderGeometry(0.013, 0.013, 1.0, 3, 1, true), S.fixed, B.body, [u[0], 1.3, u[2]], { acc: ACC.umbrella, color: '#6b4a34' });
  d.add(new THREE.ConeGeometry(0.62, 0.26, 10, 1, true), S.accent, B.body, [u[0], 1.78, u[2]], { acc: ACC.umbrella });
  const under = new THREE.ConeGeometry(0.61, 0.25, 10, 1, true).toNonIndexed(), P = under.attributes.position, N = under.attributes.normal; // mặt trong của ô
  for (let i = 0; i < P.count; i += 3) { const a = [P.getX(i), P.getY(i), P.getZ(i)], n = [N.getX(i), N.getY(i), N.getZ(i)]; P.setXYZ(i, P.getX(i + 1), P.getY(i + 1), P.getZ(i + 1)); P.setXYZ(i + 1, a[0], a[1], a[2]); N.setXYZ(i, N.getX(i + 1), N.getY(i + 1), N.getZ(i + 1)); N.setXYZ(i + 1, n[0], n[1], n[2]); }
  for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
  d.add(under, S.accent, B.body, [u[0], 1.772, u[2]], { acc: ACC.umbrella });
  for (const s of [0, 1]) d.add(new THREE.PlaneGeometry(0.15, 0.085), S.fixed, B.body, [0, 1.12, 0.4 + s * 0.008], { rot: [0, s ? 0 : Math.PI, 0], acc: ACC.phone, color: s ? '#25262c' : '#8fc4e8' });
  d.add(new THREE.SphereGeometry(0.305, 8, 2, 0, Math.PI * 2, 0, Math.PI * 0.42), S.accent, B.head, [0, HEAD + 0.045, -0.01], { rot: [-0.16, 0, 0], acc: ACC.cap }); d.add(new THREE.CircleGeometry(0.2, 8), S.accent, B.head, [0, HEAD + 0.13, 0.2], { rot: [-1.4, 0, 0], scale: [1, 0.85, 1], acc: ACC.cap });
  return d.done();
}

/** GLSL cho cả vật liệu chính lẫn bóng đổ: iMove = (pha bước, sải chân, ngửa đầu, quay đầu), iBag.x = bit phụ kiện, iBag.y = tư thế. */
const RIG = /* glsl */ `
  attribute vec3 aTag; attribute vec4 iMove; attribute vec2 iBag;
  void rx(inout vec3 p,float a){ float c=cos(a),s=sin(a); p.yz=vec2(p.y*c-p.z*s,p.y*s+p.z*c); }
  void ry(inout vec3 p,float a){ float c=cos(a),s=sin(a); p.xz=vec2(p.x*c+p.z*s,-p.x*s+p.z*c); }
  void rz(inout vec3 p,float a){ float c=cos(a),s=sin(a); p.xy=vec2(p.x*c-p.y*s,p.x*s+p.y*c); }
  void rig(inout vec3 p,inout vec3 n){
    float b=aTag.x,ph=sin(iMove.x),st=iMove.y,pose=iBag.y,sit=step(3.5,pose); vec3 o=vec3(0.),r=vec3(0.);
    if(b>.5&&b<2.5){ float s=b<1.5?-1.:1.; o=vec3(s*.09,.54,0.); r.x=mix(-s*ph*st,-1.45,sit); }
    else if(b>2.5&&b<4.5){ float s=b<3.5?-1.:1.; o=vec3(s*.185,.865,0.); r.x=s*ph*st*.95; r.z=s*(.16+.02*sin(iMove.x*.6));
      if(pose>.5&&pose<1.5){ r.x=-1.62; r.z=-s*.42; }                          // giơ điện thoại chụp ảnh
      else if(pose>1.5&&pose<2.5&&s>0.){ r.x=-2.25; r.z=.12; }                  // chỉ tay lên
      else if(pose>3.5){ r.x=-.7; r.z=-s*.12; }
      if(mod(floor(iBag.x/2.),2.)>.5&&s>0.){ r.x=-1.0; r.z=0.; } }             // cầm ô
    else if(b>4.5){ o=vec3(0.,1.02,0.); r.x=iMove.z; r.y=iMove.w; }
    if(b>4.5&&abs(aTag.y-3.)<.5&&mod(floor(iBag.x/16.),2.)>.5){ vec3 hc=vec3(0.,1.22,0.); p=hc+(p-hc)*(p.y>hc.y+.02?vec3(.92,.82,.92):vec3(.97)); } // tóc nằm gọn trong mũ
    p-=o; rx(p,r.x); rx(n,r.x); ry(p,r.y); ry(n,r.y); rz(p,r.z); rz(n,r.z); p+=o;
    p.y+=abs(cos(iMove.x))*.045*min(st*1.6,1.)-.36*sit;
    if(aTag.z>.5&&mod(floor(iBag.x/aTag.z),2.)<.5) p=vec3(0.);                 // không mang phụ kiện này
  }`;
const ramp = (() => { const t = new THREE.DataTexture(new Uint8Array([150, 215, 255]), 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; t.userData.shared = true; return t; })();

function skinMaterial(yukata: boolean) {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  m.customProgramCacheKey = () => `crowd-${yukata}`;
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = shared.glow; s.uniforms.uHero = shared.hero;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 iTop,iBot,iHair,iAcc; attribute float iSkin; varying vec4 vLoc; varying float vSeen; uniform vec4 uHero; ${RIG}`)
      .replace('#include <color_vertex>', `float sl=aTag.y; vLoc=vec4(position,sl);
        vColor=vec4(sl<.5?color:sl<1.5?iTop:sl<2.5?iBot:sl<3.5?iHair:sl<4.5?mix(vec3(.93,.68,.5),vec3(.78,.47,.3),iSkin):iAcc,1.);`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal,rigged=position; rig(rigged,objectNormal);').replace('#include <begin_vertex>', `vec3 transformed=rigged;
        // Ai đứng sát ống kính, hoặc chen giữa ống kính và nhân vật, thì tan dần
        vec3 who=(modelMatrix*instanceMatrix*vec4(0.,1.,0.,1.)).xyz, ray=uHero.xyz-cameraPosition; float gap=distance(who.xz,cameraPosition.xz)+max(0.,abs(who.y-cameraPosition.y)-1.2), len=length(ray.xz)+1e-3, along=dot(who.xz-cameraPosition.xz,ray.xz)/len;
        float aside=abs((who.x-cameraPosition.x)*ray.z-(who.z-cameraPosition.z)*ray.x)/len; vSeen=smoothstep(mix(2.6,1.3,uHero.w),mix(4.,2.3,uHero.w),gap);
        if(uHero.w>.5&&len<16.&&along>0.) vSeen=min(vSeen,max(smoothstep(.34,.72,aside),smoothstep(len-1.1,len-.6,along))); vSeen=smoothstep(.36,.64,vSeen);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLoc; varying float vSeen; uniform float uGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vLoc.w > 3.5 && vLoc.w < 4.5 ? vec3(.34, .22, .15) : vec3(.13, .09, .06)) * uGlow; // da người vẫn ấm giữa đêm').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(vSeen<.995&&vSeen<=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))+.004) discard;').replace('#include <color_fragment>', `#include <color_fragment>
      ${yukata ? `if(vLoc.w>.5&&vLoc.w<1.5){ // hoa văn yukata
        vec2 q=vec2(atan(vLoc.x,vLoc.z)*2.2,vLoc.y*7.5); q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q)-.5; float a=atan(f.y,f.x),r=length(f); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.92,.86),smoothstep(.02,-.02,r-(.17+.06*cos(a*5.)))*.85); }` : ''}`)
      // Da và mắt chỉ nhận một phần bóng đổ, để khuôn mặt luôn sáng sủa
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\(([^;]*)\) : 1\.0;/g, (all, args: string) => (args.includes('directionalShadowMap') ? `{ float sh=(directLight.visible&&receiveShadow)?getShadow(${args}):1.; directLight.color*=(vLoc.w>3.5&&vLoc.w<4.5||vLoc.w<.5)?max(sh,.78):sh; }` : all)));
  };
  return m;
}
function shadowMaterial() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.customProgramCacheKey = () => 'crowd-depth';
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${RIG}`).replace('#include <begin_vertex>', 'vec3 transformed=position,rn=normal; rig(transformed,rn);'); };
  return m;
}

const TOPS = ['#f3efe6', '#e9b8c2', '#8fb0c9', '#3a4666', '#d9a55a', '#7f9f84', '#c96f5c', '#5a5f6e', '#b7a4d0', '#efe0bd', '#2f3440', '#9cc4bd'];
const BOTTOMS = ['#3f4a66', '#2c2f3a', '#8a7a68', '#c9bfae', '#566a80', '#6b4f45', '#3a4238'];
const YUKATA = ['#2f4478', '#f0a4b6', '#f6efe2', '#7a4a86', '#3f7f8a', '#d8573f', '#a9c7df', '#4a3a5c'];
const HAIRS = ['#2a2024', '#2a2024', '#3a2a24', '#5a3c2c', '#241c22', '#8a5f42', '#b9b4ac'];
const ACCENTS = ['#d8432c', '#f2c85a', '#3f7f9a', '#f7f1e4', '#8b3f75', '#5f9a6a', '#e98fb0', '#35466e'];

/** 'stand' đứng chơi, 'photo' giơ điện thoại, 'point' chỉ tay lên, 'look' ngước nhìn hoa hay tháp, 'sit' ngồi. */
export type Pose = 'stand' | 'photo' | 'point' | 'look' | 'sit';
export interface Stander { x: number; z: number; /** Hướng mặt (rad), 0 nhìn về +Z. */ face: number; pose?: Pose; /** Cao hơn mặt đất bao nhiêu (ngồi ghế: 0.44). */ lift?: number; yukata?: boolean; /** Trẻ con. */ child?: boolean }
export interface Walkway {
  /** Tim lối đi, toạ độ thế giới. Đường hở: tới cuối thì quay lại. */ pts: XZ[]; closed?: boolean;
  /** Bề rộng dành cho người đi (m). */ w?: number;
  count: number;
  /** Chỗ chờ đèn khi băng qua đường nhóm `group`. */ waits?: { at: XZ; group: 0 | 1 }[];
}
export interface CrowdOptions {
  walks?: Walkway[]; standers?: Stander[]; height?: (x: number, z: number) => number; seed?: number; lite?: boolean;
  /** Tỉ lệ người mặc yukata, che ô, đeo ba lô (0..1). */ yukata?: number; umbrella?: number; backpack?: number;
}
interface Body { set: 0 | 1; slot: number; walk: number; s: number; dir: 1 | -1; side: number; home: number; nudge: number; v0: number; v: number; phase: number; x: number; z: number; face: number; pose: number; lift: number; look: number; clock: number; reach: number }

/**
 * Đám đông chibi dựng bằng instancing: 20-120 người, tối đa 2 lệnh vẽ (thêm 2 khi đổ bóng), khoảng 480 tam giác mỗi người.
 * Người đi bộ bước chân vung tay bằng vertex shader, đi bên trái, tránh người chơi và chờ đèn; người đứng ngắm hoa, chụp ảnh.
 * Gọi `update(dt, player)` trong `tick` của vùng.
 */
export class Crowd {
  readonly group = new THREE.Group();
  readonly people: Body[] = [];
  private meshes: (THREE.InstancedMesh | null)[] = [null, null];
  private moves: (THREE.InstancedBufferAttribute | null)[] = [null, null];
  private tracks: { t: Track; w: number; waits: { s: number; group: 0 | 1 }[] }[] = [];
  private height: (x: number, z: number) => number;
  private tmp = { x: 0, z: 0, dx: 0, dz: 0 };

  constructor(o: CrowdOptions) {
    const { walks = [], standers = [], seed = 1, lite = false, yukata = 0.16, umbrella = 0.1, backpack = 0.24 } = o, r = rng(seed * 131 + 17), pick = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)];
    this.height = o.height ?? (() => 0);
    type Dress = { top: string; bottom: string; hair: string; acc: string; skin: number; scale: number; bag: number; pose: number };
    const sets: Dress[][] = [[], []];
    const add = (b: Partial<Body>, kimono: boolean, pose: number, shade: boolean, child = false) => {
      const set = kimono ? 1 : 0, long = r() < (kimono ? 0.75 : 0.5), walking = b.walk !== undefined && b.walk >= 0;
      const bag = (shade ? ACC.umbrella : 0) | (!kimono && r() < backpack ? ACC.backpack : 0) | (long ? ACC.long : 0) | (pose === 1 ? ACC.phone : 0) | (!kimono && r() < 0.13 ? ACC.cap : 0);
      sets[set].push({ top: kimono ? pick(YUKATA) : pick(TOPS), bottom: pick(BOTTOMS), hair: pick(HAIRS), acc: pick(ACCENTS), skin: r() * 0.55, scale: (r() < 0.09 ? 0.72 + r() * 0.1 : 0.98 + r() * 0.16) * (child ? 0.7 : 1), bag, pose });
      this.people.push({ set, slot: sets[set].length - 1, walk: -1, s: 0, dir: 1, side: 0, home: 0, nudge: 0, v0: 0, v: 0, phase: r() * 6, x: 0, z: 0, face: 0, pose, lift: 0, look: 0, clock: r() * 20, reach: r() * 1.6, ...b });
      if (walking) { const p = this.people[this.people.length - 1]; p.v = b.v0 ?? 0; p.home = p.side; }
    };
    walks.forEach((w, k) => {
      const t = new Track(w.pts, w.closed ?? false, 0.2, 0.5), W = w.w ?? 2.2, n = Math.max(1, Math.round(w.count * (lite ? 0.55 : 1)));
      this.tracks.push({ t, w: W, waits: (w.waits ?? []).map((q) => ({ s: t.nearest(...q.at).s, group: q.group })) });
      for (let i = 0; i < n;) {
        const dir: 1 | -1 = r() < 0.5 ? 1 : -1, v0 = 1.0 + r() * 0.45, s = w.waits?.length ? (dir > 0 ? r() * 0.8 : t.len - r() * 0.8) : ((i + r() * 0.8) / n) * t.len, side = W * (0.08 + r() * 0.34), kim = r() < yukata, shade = r() < umbrella; // đi bên trái theo chiều đi
        add({ walk: k, s, dir, side, v0 }, kim, 0, shade); i++;
        if (i < n && r() < 0.3) { add({ walk: k, s: s - 0.1 * dir, dir, side: side + (side > W * 0.24 ? -0.8 : 0.8), v0 }, kim ? r() < 0.8 : r() < 0.06, 0, false); i++; } // đi đôi
      }
    });
    standers.slice(0, lite ? Math.ceil(standers.length * 0.6) : undefined).forEach((p) => add({ x: p.x, z: p.z, face: p.face, lift: p.lift ?? 0 }, p.yukata ?? r() < yukata, { stand: 0, photo: 1, point: 2, look: 3, sit: 4 }[p.pose ?? 'stand'], (p.pose ?? 'stand') === 'stand' && r() < umbrella, p.child));

    const depth = shadowMaterial(), m4 = new THREE.Matrix4();
    sets.forEach((list, k) => {
      if (!list.length) return;
      const g = person(k === 1), m = new THREE.InstancedMesh(g, skinMaterial(k === 1), list.length), I = (n: number, f: (d: Dress) => number[]) => new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(f)), n), col = (h: string) => new THREE.Color(h).toArray();
      g.setAttribute('iTop', I(3, (d) => col(d.top))); g.setAttribute('iBot', I(3, (d) => col(d.bottom))); g.setAttribute('iHair', I(3, (d) => col(d.hair))); g.setAttribute('iAcc', I(3, (d) => col(d.acc))); g.setAttribute('iSkin', I(1, (d) => [d.skin])); g.setAttribute('iBag', I(2, (d) => [d.bag, d.pose]));
      const mv = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4); mv.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iMove', mv);
      list.forEach((_, i) => m.setMatrixAt(i, m4));
      m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = k ? 'crowd-yukata' : 'crowd-casual';
      this.meshes[k] = m; this.moves[k] = mv; this.scales[k] = list.map((d) => d.scale); this.group.add(m);
    });
    this.update(0);
  }
  private scales: number[][] = [[], []];
  /** Tổng số tam giác. */
  get triangles() { return this.meshes.reduce((s, m) => s + (m ? (m.geometry.attributes.position.count / 3) * m.count : 0), 0); }
  /** Đăng ký vật cản cho những người đứng yên (truyền `region.addPost` hoặc chính vùng). */
  block(region: { addPost(x: number, z: number, r: number, level?: number): unknown }, level = 0) { for (const p of this.people) if (p.walk < 0) region.addPost(p.x, p.z, 0.26, level); }

  update(dt: number, player?: { x: number; z: number }) {
    dt = Math.min(dt, 0.1);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3(), T = this.tmp;
    for (const b of this.people) {
      b.clock += dt;
      let pitch = 0, yaw = Math.sin(b.clock * 0.4 + b.slot) * 0.22, stride = 0;
      if (b.walk >= 0) {
        const { t, w, waits } = this.tracks[b.walk];
        let want = b.v0;
        for (const g of waits) { const d = (g.s - b.s) * b.dir; if (d > -0.2 && d < 1.2 + b.reach && !walkState(g.group)) want = d < 0.25 + b.reach ? 0 : want * 0.6; }
        for (const c of this.people) if (c !== b && c.walk === b.walk && c.dir === b.dir) { const d = (c.s - b.s) * b.dir; if (d > 0.05 && d < 0.95 && Math.abs(c.side - b.side) < 0.42) want = Math.min(want, c.v * 0.92); }
        let push = 0;
        if (player) { const dx = player.x - b.x, dz = player.z - b.z, d = Math.hypot(dx, dz); if (d < 2.6) { const f = Math.sin(b.face) * dx + Math.cos(b.face) * dz, left = Math.cos(b.face) * dx - Math.sin(b.face) * dz; push = f > -0.4 && Math.abs(left) < 1.05 ? (left > 0 ? -1 : 1) * (1.05 - Math.abs(left)) * Math.min(1, (2.6 - d) * 1.1) : 0; if (d < 0.8 && f > 0.2) want = 0.15; } }
        b.nudge += (push - b.nudge) * damp(4, dt); b.v += (want - b.v) * damp(5, dt);
        b.s += b.v * b.dir * dt;
        if (t.closed) b.s = t.wrap(b.s); else if (b.s > t.len || b.s < 0) { b.s = clamp(b.s, 0, t.len); b.dir = b.dir > 0 ? -1 : 1; b.side = -b.side; b.v = 0; } // hết lối thì quay lại
        b.side += (b.home - b.side) * damp(1.1, dt);
        t.at(b.s, T, clamp(b.side + b.nudge, -w * 0.5 - 0.2, w * 0.5 + 0.2) * b.dir);
        b.x = T.x; b.z = T.z; const face = Math.atan2(T.dx * b.dir, T.dz * b.dir) + b.nudge * 0.35 * Math.min(1, b.v); b.face = dt ? turn(b.face, face, damp(8, dt)) : face;
        b.phase += dt * (b.v > 0.15 ? 3.2 + b.v * 2.6 : 0); stride = 0.44 * Math.min(1, b.v / 1.1) * (b.set ? 0.75 : 1);
        if (b.v < 0.2) yaw *= 1.8; else yaw *= 0.7;
      } else {
        if (b.pose === 3) pitch = -0.34 - 0.1 * Math.sin(b.clock * 0.35); else if (b.pose === 2) pitch = -0.36; else if (b.pose === 1) pitch = -0.08; else yaw *= 1.6;
        b.phase += dt * 0.9;
      }
      const sN = this.scales[b.set][b.slot], sway = b.walk < 0 ? Math.sin(b.clock * 0.5) * 0.05 : 0;
      pos.set(b.x, this.height(b.x, b.z) + b.lift, b.z); m.compose(pos, q.setFromAxisAngle(up, b.face + sway), sc.setScalar(sN));
      this.meshes[b.set]!.setMatrixAt(b.slot, m); this.moves[b.set]!.setXYZW(b.slot, b.phase, stride, pitch, yaw);
    }
    for (const k of [0, 1]) if (this.meshes[k]) { this.meshes[k]!.instanceMatrix.needsUpdate = true; this.moves[k]!.needsUpdate = true; }
  }
}
/** Rải `n` người đứng thành cụm trong vòng bán kính `r`, cùng ngắm một điểm `at` (gốc hoa, ngọn tháp…). */
export function gazers(n: number, x: number, z: number, r: number, at: XZ, seed = 1): Stander[] {
  const q = rng(seed * 19 + 3), out: Stander[] = [];
  for (let i = 0; i < n * 12 && out.length < n; i++) {
    const a = q() * 6.28, d = Math.sqrt(q()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    if (out.some((p) => Math.hypot(p.x - px, p.z - pz) < 0.85)) continue;
    const k = q(); out.push({ x: px, z: pz, face: Math.atan2(at[0] - px, at[1] - pz) + (q() - 0.5) * 0.5, pose: k < 0.38 ? 'photo' : k < 0.78 ? 'look' : k < 0.88 ? 'point' : 'stand' });
  }
  return out;
}
