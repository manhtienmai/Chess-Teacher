import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise2, rng, smooth } from '../../core/math';
import { canvasTexture, shared } from '../kit';
import { V, limb, type Blob } from '../nature';
import type { Detail } from './temple-lod';

/*
 * Hoa anh đào của chùa Sakura: cây dày hoa hơn, tán xoè hình bình hoa, cành thấy được từ dưới lên,
 * và đêm xuống được đèn hắt từ dưới lên (ライトアップ). Cánh hoa rụng phủ mọi mặt đất.
 */

const BARK = '#4d3a38';
/** Nửa ảnh trên: chùm hoa năm cánh. Góc dưới trái là ô trắng đặc cho vỏ cây. */
let bloomTex: THREE.Texture | null = null;
function bloomTexture() {
  if (bloomTex) return bloomTex;
  const r = rng(71), S = 512;
  bloomTex = canvasTexture(S, S, (c) => {
    c.clearRect(0, 0, S, S);
    const mid = S / 2;
    const flower = (x: number, y: number, R: number, tone: number) => {
      c.save(); c.translate(x, y); c.rotate(r() * 6.28);
      const g = Math.round(232 * tone), g2 = Math.round(255 * tone);
      for (let i = 0; i < 5; i++) {
        c.rotate(Math.PI * 0.4);
        const f = c.createLinearGradient(0, 0, 0, -R);
        f.addColorStop(0, `rgb(${Math.round(g2 * 0.97)},${Math.round(g * 0.9)},${Math.round(g * 0.93)})`); f.addColorStop(0.4, `rgb(${g2},${Math.round(g * 0.99)},${g})`); f.addColorStop(1, `rgb(${g2},${g2},${g2})`);
        c.fillStyle = f; c.beginPath(); c.moveTo(0, 0);
        c.bezierCurveTo(-R * 0.62, -R * 0.3, -R * 0.55, -R * 0.95, -R * 0.1, -R); c.lineTo(0, -R * 0.86); c.lineTo(R * 0.1, -R); c.bezierCurveTo(R * 0.55, -R * 0.95, R * 0.62, -R * 0.3, 0, 0); c.fill();
      }
      c.fillStyle = `rgba(${Math.round(g2 * 0.93)},${Math.round(g * 0.76)},${Math.round(g * 0.76)},.6)`; c.beginPath(); c.arc(0, 0, R * 0.1, 0, 7); c.fill();
      c.restore();
    };
    // Lớp sau sẫm hơn, lớp trước sáng: có chiều sâu ngay trong một tấm
    for (let k = 0; k < 3; k++) {
      const n = [70, 84, 72][k], tone = [0.78, 0.9, 1][k];
      for (let i = 0; i < n; i++) {
        const a = r() * 6.28, lobes = 0.78 + 0.22 * Math.sin(a * 5 + 1.3), d = Math.sqrt(r()) * (S * 0.445) * lobes;
        flower(mid + Math.cos(a) * d, mid + Math.sin(a) * d, 15 + r() * 9, tone * (0.95 + r() * 0.05));
      }
    }
    c.fillStyle = '#fff'; c.fillRect(0, S - 64, 64, 64);
  });
  bloomTex.userData.shared = true;
  return bloomTex;
}

/** Tích luỹ hình học của một cây: thẻ hoa và thân cành trong cùng một mesh. */
class Tree {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private col: number[] = []; private kind: number[] = [];
  private wood: THREE.BufferGeometry[] = [];
  /** `blush`: lòng tán ngả hồng bao nhiêu (0 cho cây lá xanh). */
  constructor(readonly r: () => number, private low: number, private high: number, private blush = 1) {}

  /** Một cành cong qua các điểm. */
  branch(pts: THREE.Vector3[], r0: number, r1: number, seg = 6) {
    for (let i = 1; i < pts.length; i++) {
      const a = (i - 1) / (pts.length - 1), b = i / (pts.length - 1);
      limb(this.wood, pts[i - 1], pts[i], r0 + (r1 - r0) * a, r0 + (r1 - r0) * b, BARK, seg, true);
    }
  }
  /** Một tấm hoa tại c, mặt hướng n. `sway` là độ lay tối đa, mét. */
  card(c: THREE.Vector3, n: THREE.Vector3, size: number, shade: number, blush: number, sway: number, light = n, tall = 1) {
    const { r } = this, t = V(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize(), b = V(0, 0, 0).crossVectors(n, t);
    b.applyAxisAngle(t, (r() - 0.5) * 1.1);
    const ax = r() * 6.28, ca = Math.cos(ax), sa = Math.sin(ax);
    const q = (u: number, v: number) => {
      const p = c.clone().addScaledVector(t, u * size).addScaledVector(b, v * size * tall);
      this.pos.push(p.x, p.y, p.z); this.nor.push(light.x, light.y, light.z);
      this.uv.push((u * ca - v * sa) * 0.36 + 0.5, (u * sa + v * ca) * 0.36 + 0.5);
      // blush: lòng tán hồng đậm, ngọn gần trắng
      this.col.push(shade, shade * (1 - 0.2 * blush), shade * (1 - 0.1 * blush)); this.kind.push(1, sway);
    };
    q(-1, -1); q(1, -1); q(1, 1); q(-1, -1); q(1, 1); q(-1, 1);
  }
  /** Một túm hoa trên cành rủ: tấm hẹp treo thẳng đứng, nửa rộng w, nửa cao h. */
  tress(c: THREE.Vector3, yaw: number, w: number, h: number, shade: number, blush: number, sway: number, light: THREE.Vector3) {
    const { r } = this, tx = Math.cos(yaw), tz = Math.sin(yaw), u0 = 0.2 + r() * 0.34, v0 = 0.16 + r() * 0.2, lean = (r() - 0.5) * 0.12;
    const q = (u: number, v: number) => {
      this.pos.push(c.x + tx * u * w + tz * v * lean, c.y + v * h, c.z + tz * u * w - tx * v * lean); this.nor.push(light.x, light.y, light.z); this.uv.push(u0 + (u * 0.5 + 0.5) * 0.26, v0 + (v * 0.5 + 0.5) * 0.44);
      this.col.push(shade, shade * (1 - 0.2 * blush), shade * (1 - 0.1 * blush)); this.kind.push(1, sway);
    };
    q(-1, -1); q(1, -1); q(1, 1); q(-1, -1); q(1, 1); q(-1, 1);
  }
  /** Phủ thẻ hoa quanh các khối cầu dẹt. */
  cloud(blobs: Blob[], cards: number, size: number, flat = 0.78) {
    const { r } = this, total = blobs.reduce((s, b) => s + b.r * b.r, 0);
    for (let i = 0; i < cards; i++) {
      let pick = r() * total, b = blobs[0];
      for (const k of blobs) { pick -= k.r * k.r; if (pick <= 0) { b = k; break; } }
      const n = V(r() * 2 - 1, r() * 2 - 0.9, r() * 2 - 1).normalize(), d = b.r * (0.62 + r() * 0.42), c = V(b.x + n.x * d, b.y + n.y * d * flat, b.z + n.z * d);
      const h = (c.y - this.low) / (this.high - this.low), out = Math.min(1, Math.max(0, h * 0.75 + n.y * 0.3 + 0.12));
      const light = V(n.x * 0.8 + c.x * 0.05, n.y * 0.75 + 0.62, n.z * 0.8 + c.z * 0.05).normalize();
      this.card(c, n, size * (0.72 + r() * 0.56), (this.blush ? 0.8 : 0.62) + (this.blush ? 0.2 : 0.38) * out + (r() - 0.5) * 0.07, (1 - out) * this.blush, 0.02 * Math.max(c.y, 0), light);
    }
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), set = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    set('position', this.pos, 3); set('normal', this.nor, 3); set('uv', this.uv, 2); set('color', this.col, 3); set('aKind', this.kind, 2);
    const w = mergeGeometries(this.wood)!, n = w.attributes.position.count, uv = new Float32Array(n * 2).fill(0.05), kind = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) kind[i * 2 + 1] = 0.012 * Math.max(0, w.attributes.position.getY(i) - 1);
    w.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); w.setAttribute('aKind', new THREE.BufferAttribute(kind, 2));
    const all = mergeGeometries([w, g])!; // thân ở đầu, thẻ hoa ở sau: xem Detail.tree
    all.userData.wood = n;
    all.computeBoundingSphere();
    return all;
  }
}

/** Anh đào Somei-yoshino: thân thấp, 5 cành chính xoè rộng, tán nhiều tầng mây. Cao 6,6 m, rộng 9 m khi s = 1. */
function someiGeometry(seed: number, cards: number, size: number, fine: boolean, speck = false) {
  const r = rng(seed), t = new Tree(r, 2.6, 6.4), blobs: Blob[] = [], lean = (r() - 0.5) * 0.5, fork = V(lean, 1.7, (r() - 0.5) * 0.4);
  t.branch(speck ? [V(0, -0.5, 0), V(lean, 3.4, 0)] : [V(0, -0.5, 0), V(lean * 0.3, 0.6, 0), fork], 0.36, 0.25, fine ? 8 : speck ? 4 : 5);
  const n = 5 + (seed % 2), turn = r() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * 6.28 + (r() - 0.5) * 0.5, R = 2.5 + r() * 0.9, top = 3.7 + r() * 1.0, dir = V(Math.cos(a), 0, Math.sin(a));
    const p1 = fork.clone().addScaledVector(dir, R * 0.42).setY(2.9 + r() * 0.35), p2 = fork.clone().addScaledVector(dir, R).setY(top);
    if (!speck) t.branch([fork, p1, p2], 0.17, 0.05, fine ? 6 : 3);
    blobs.push({ x: p2.x, y: p2.y + 0.35, z: p2.z, r: 1.2 + r() * 0.35 });
    if (fine) for (const s of [-1, 1]) {
      const b = a + s * (0.5 + r() * 0.35), q = p1.clone().add(V(Math.cos(b) * 1.7, 0.75 + r() * 0.6, Math.sin(b) * 1.7));
      t.branch([p1, q], 0.075, 0.025, 4);
      blobs.push({ x: q.x, y: q.y + 0.35, z: q.z, r: 0.95 + r() * 0.3 });
    }
    // Đầu cành trĩu xuống
    const e = p2.clone().addScaledVector(dir, 0.95).setY(top - 0.35 - r() * 0.3);
    blobs.push({ x: e.x, y: e.y, z: e.z, r: 0.75 + r() * 0.25 });
  }
  const crownTop = V(lean + (r() - 0.5) * 0.6, 4.9, (r() - 0.5) * 0.6);
  if (!speck) t.branch([fork, crownTop], 0.15, 0.05, fine ? 6 : 4);
  blobs.push({ x: crownTop.x, y: 5.3, z: crownTop.z, r: 1.45 }, { x: crownTop.x + 1, y: 4.9, z: crownTop.z + 0.7, r: 1.15 }, { x: crownTop.x - 1, y: 4.95, z: crownTop.z - 0.7, r: 1.2 });
  t.cloud(blobs, cards, size);
  return t.done();
}

/** Cây anh đào rủ cổ thụ: cao 9 m, tán rộng 13 m, cành vươn thành vòm rồi buông rèm hoa gần chạm đất. */
export function heroWeeping(lite: boolean, lowest: (x: number, z: number) => number) {
  const r = rng(913), t = new Tree(r, 0.8, 8.8), curtains = 8, arcs = lite ? 20 : 32;
  t.branch([V(0, -0.5, 0), V(0.18, 0.7, 0.05), V(-0.1, 1.6, 0.1), V(0.16, 2.5, -0.05)], 0.62, 0.42, 10);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28 + 0.4; t.branch([V(Math.cos(a) * 0.95, -0.25, Math.sin(a) * 0.95), V(Math.cos(a) * 0.3, 0.65, Math.sin(a) * 0.3)], 0.13, 0.26, 5); }
  const forks = [0, 1, 2, 3, 4].map((i) => { const a = i * 1.2566 + 0.5, y = 2.2 + (i % 3) * 0.35, p = V(Math.cos(a) * 1.5, y + 2.4, Math.sin(a) * 1.5); t.branch([V(0.1, y, 0), V(Math.cos(a) * 0.65, y + 1.3, Math.sin(a) * 0.65), p], 0.27, 0.14, 7); return { a, p }; });
  t.branch([V(0.16, 2.4, 0), V(-0.15, 4.4, 0.1), V(0.1, 6.6, 0)], 0.3, 0.12, 7);
  const tufts = (p: THREE.Vector3, down: number, out: THREE.Vector3, size: number, blush: number, sway: number) => {
    for (const e of [0, 1]) {
      const n = V(out.x + (r() - 0.5) * 1.4, (r() - 0.3) * 0.5, out.z + (r() - 0.5) * 1.4).normalize(), light = V(out.x * 0.75, 0.45 + 0.35 * (1 - down), out.z * 0.75).normalize();
      t.card(p.clone().add(V((r() - 0.5) * 0.14, (r() - 0.5) * 0.2, (r() - 0.5) * 0.14)), n, size, 0.84 + 0.16 * (1 - down) + (r() - 0.5) * 0.08 - e * 0.03, blush, sway, light, 1.3);
    }
  };
  for (let i = 0; i < arcs; i++) {
    const c = i % curtains, a = (c / curtains) * 6.28 + (r() - 0.5) * 0.42 + Math.sin(c * 2.4) * 0.12, tone = 0.86 + 0.14 * ((c * 5) % curtains) / (curtains - 1), base = forks[Math.floor(((a / 6.28) * 5 + 5) % 5)].p, dir = V(Math.cos(a), 0, Math.sin(a));
    const R = 3.4 + (i % 4) * 0.85 + r() * 0.5, peak = 8.5 - (i % 4) * 0.55 + r() * 0.5, high = V(0, 0, 0).addScaledVector(dir, R * 0.55).setY(peak), end = V(0, 0, 0).addScaledVector(dir, R).setY(peak - 1.5 - r() * 0.7);
    const curve = new THREE.CatmullRomCurve3([base, base.clone().lerp(high, 0.55).setY(base.y + (peak - base.y) * 0.75), high, end]), pts = curve.getPoints(7);
    t.branch(pts, 0.1, 0.022, 5);
    // Vòm hoa trên cành
    for (let j = 0; j < 9; j++) { const u = 0.3 + (j / 9) * 0.7, p = curve.getPoint(u); tufts(p.add(V((r() - 0.5) * 0.7, r() * 0.35, (r() - 0.5) * 0.7)), 0, dir.clone().setY(0.5), 0.4 + r() * 0.12, 0.25, 0.05); }
    // Rèm hoa
    const strands = lite ? 3 : 5;
    for (let j = 0; j < strands; j++) {
      const u = 0.55 + (j / (strands - 1)) * 0.45, p = curve.getPoint(u).add(V((r() - 0.5) * 1.1, 0, (r() - 0.5) * 1.1)), tip = Math.max(lowest(p.x + dir.x * 0.5, p.z + dir.z * 0.5), 0.75 + r() * 1.5 + (c % 3 === 0 ? 1.3 : 0)), L = p.y - tip, n = Math.max(4, Math.round(L / 0.42)), bow = 0.25 + r() * 0.35;
      const at = (v: number) => p.clone().addScaledVector(dir, bow * Math.sin(v * 1.9)).setY(p.y - v * L);
      t.branch([p, at(0.4), at(0.95)], 0.014, 0.006, 3);
      const light = V(dir.x * 0.8, 0.34, dir.z * 0.8).normalize();
      for (let q = 0; q <= n; q++) {
        const v = q / n, w = (0.21 - v * 0.1) * (0.8 + r() * 0.4), c2 = at(v).add(V((r() - 0.5) * 0.1, 0, (r() - 0.5) * 0.1)), yaw = r() * 3.14, sh = tone * (0.86 + 0.14 * (1 - v) + (r() - 0.5) * 0.1);
        for (const e of [0, 1.57]) t.tress(c2, yaw + e, w, 0.33 - v * 0.08, sh, 0.15 + v * 0.55, 0.04 + 0.26 * v * v, light);
      }
    }
  }
  t.cloud([{ x: 0, y: 7.7, z: 0, r: 1.7 }, { x: 1.7, y: 7.2, z: 0.6, r: 1.2 }, { x: -1.6, y: 7.2, z: -0.6, r: 1.25 }, { x: 0.2, y: 7.1, z: 1.8, r: 1.1 }, { x: -0.2, y: 7.2, z: -1.8, r: 1.15 }], lite ? 160 : 260, 0.42);
  return t.done();
}

/** Cây lá rộng non lá mùa xuân. */
function broadGeometry(cards: number) {
  const r = rng(5), t = new Tree(r, 2, 7, 0);
  t.branch([V(0, -0.6, 0), V(0.1, 3.4, 0)], 0.32, 0.16, 5);
  t.cloud([{ x: 0, y: 4.2, z: 0, r: 1.9 }, { x: 1.2, y: 3.4, z: 0.6, r: 1.3 }, { x: -1.2, y: 3.5, z: -0.5, r: 1.35 }, { x: 0, y: 5.6, z: 0.2, r: 1.25 }], cards, 1.02, 0.95);
  return t.done();
}

/** Vật liệu chung của mọi cây hoa: gió, tan khi sát ống kính, nắng xuyên cánh hoa, đèn hắt từ dưới lên về đêm. */
function bloomMaterial(map = bloomTexture()) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => 'tera-bloom';
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time; s.uniforms.uGlow = shared.glow;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; attribute vec2 aKind; attribute float iLit; varying float vLit,vLeaf,vY;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvLeaf=aKind.x; vColor.rgb=mix(color.rgb,vColor.rgb,aKind.x);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wPos=modelMatrix*instanceMatrix*vec4(position,1.); vLit=iLit; vY=position.y;
        float gust=.7+.3*sin(uTime*.23+wPos.x*.03);
        transformed.x+=(sin(uTime*1.35+wPos.x*.33+wPos.z*.21)+.4*sin(uTime*3.1+wPos.x*1.7+position.y))*aKind.y*gust;
        transformed.z+=cos(uTime*1.1+wPos.z*.37+position.y*.4)*aKind.y*.75*gust;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlow; varying float vLit,vLeaf,vY;')
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
      .replace('#include <map_fragment>', 'vec4 card=texture2D(map,vMapUv); diffuseColor*=vLeaf<.5?vec4(1.):card;')
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        float nearness=length(vViewPosition);
        float grain=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
        float cone=length(vViewPosition.xy)/max(vViewPosition.z,.01); // khoét một lỗ nhìn về phía nhân vật thay vì làm cả tán cây lấm tấm
        if(nearness<2.2+.5*grain||(nearness<5.8&&cone<.27+.05*grain)) discard;
        if(vLeaf>.5&&nearness<60.){ float edge=abs(dot(normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))),vViewPosition))/nearness; if(edge<.17) discard; } // tấm nhìn nghiêng sẽ kéo vệt: bỏ đi`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          vec3 Ld=directionalLights[0].direction; float away=max(0.,.45-dot(normal,Ld)); // nắng xuyên qua cánh hoa mỏng
          reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*(.16*away+.22*vLeaf*pow(max(dot(-normalize(vViewPosition),Ld),0.),6.))*RECIPROCAL_PI*vLeaf;
        #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float under=.42+.58*smoothstep(8.,1.5,vY); // đèn đặt dưới gốc: bụng tán sáng, ngọn chìm vào đêm
        totalEmissiveRadiance+=diffuseColor.rgb*mix(vec3(.9,.42,.2),vec3(1.,.56,.5),vLeaf)*under*vLit*uGlow;`);
  };
  return m;
}

export interface BloomSpot { x: number; z: number; s: number; tint?: string; y?: number; /** Cây ở xa lối đi dùng bản nhẹ. */ far?: boolean; /** Chỉ là đốm hoa dưới thung lũng. */ speck?: boolean; /** Độ sáng đèn hắt 0..1.5. */ lit?: number; /** Góc xoay; mặc định ngẫu nhiên theo vị trí. */ ry?: number }
/** Bảng màu một rừng hoa thật: đa số gần trắng, lác đác cây hồng đậm nở muộn. */
export const PINKS = ['#fff1f4', '#ffe6ec', '#ffdbe4', '#ffd0dc', '#ffc4d3', '#fbb2c6'];

/** Người trồng hoa: chia rừng thành ô để loại ô khuất khỏi khung hình. */
export class Orchard {
  readonly group = new THREE.Group();
  private mat = bloomMaterial();
  private green: THREE.MeshLambertMaterial;
  constructor(private height: (x: number, z: number) => number, private lite: boolean, private detail: Detail, leaf: THREE.Texture) { this.green = bloomMaterial(leaf); }

  private plant(geo: THREE.BufferGeometry, spots: BloomSpot[], cell: number, name: string, o: { tints?: string[]; shadow?: number } = {}) {
    const { tints = PINKS, shadow = 0.34 } = o, mat = tints === PINKS ? this.mat : this.green;
    const cells = new Map<string, BloomSpot[]>(), up = V(0, 1, 0), q = new THREE.Quaternion(), m = new THREE.Matrix4();
    for (const s of spots) { const k = `${Math.floor(s.x / cell)},${Math.floor(s.z / cell)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(s); }
    for (const list of cells.values()) {
      const g = new THREE.BufferGeometry(); // chung dữ liệu đỉnh, riêng thuộc tính đèn của từng cây
      for (const [n, a] of Object.entries(geo.attributes)) g.setAttribute(n, a);
      g.setAttribute('iLit', new THREE.InstancedBufferAttribute(new Float32Array(list.map((s) => s.lit ?? 0)), 1));
      g.boundingSphere = geo.boundingSphere;
      const mesh = new THREE.InstancedMesh(g, mat, list.length);
      list.forEach((s, i) => {
        q.setFromAxisAngle(up, s.ry ?? Math.abs(s.x * 12.9 + s.z * 7.7) % 6.28);
        m.compose(V(s.x, s.y ?? this.height(s.x, s.z), s.z), q, V(s.s, s.s * (0.93 + 0.14 * noise2(s.x * 3.1, s.z * 2.3)), s.s));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, new THREE.Color(s.tint ?? tints[Math.floor(noise2(s.x * 0.61 + 7, s.z * 0.53) * (tints.length - 0.01))]));
      });
      mesh.castShadow = shadow > 0; mesh.name = name;
      mesh.computeBoundingSphere();
      this.detail.tree(mesh, geo.userData.wood, shadow);
      this.group.add(mesh);
    }
  }
  /** Somei-yoshino. Hai dáng cây gần, hai dáng cây xa. */
  somei(spots: BloomSpot[]) {
    const near = spots.filter((s) => !s.far), far = spots.filter((s) => s.far && !s.speck), odd = (s: BloomSpot) => Math.abs(Math.round(s.x * 3 + s.z * 5)) % 2;
    for (const k of [0, 1]) {
      const a = someiGeometry(11 + k, this.lite ? 330 : 560, this.lite ? 0.62 : 0.5, true), b = someiGeometry(21 + k, this.lite ? 80 : 130, this.lite ? 1.1 : 0.98, false);
      this.plant(a, near.filter((s) => odd(s) === k), 56, 'somei');
      this.plant(b, far.filter((s) => odd(s) === k), 84, 'somei-far', { shadow: 0.34 });
    }
    const c = someiGeometry(31, this.lite ? 34 : 52, 1.5, false, true);
    this.plant(c, spots.filter((s) => s.speck), 340, 'somei-speck', { shadow: 0 });
  }
  /** Cây lá xanh và tuyết tùng làm nền cho sắc hồng. */
  greens(broad: BloomSpot[], cedars: BloomSpot[]) {
    const leaves = ['#a3bf62', '#8bb05a', '#b4c96c', '#7ba458'];
    this.plant(broadGeometry(this.lite ? 60 : 105), broad, 170, 'la-xanh', { tints: leaves, shadow: 0.4 });
    this.plant(cedarGeometry(this.lite), cedars, 110, 'tuyet-tung', { tints: ['#3f6d50', '#37604a', '#4b7a58'], shadow: 1 });
  }
  /** Cây anh đào rủ cổ thụ. */
  hero(s: BloomSpot, lowest: (x: number, z: number) => number) {
    const g = heroWeeping(this.lite, lowest);
    this.plant(g, [s], 40, 'shidare');
  }
}

// ——— Cánh hoa rụng trên mặt đất ———
/** Mật độ cánh hoa trên mặt đất quanh các gốc cây, dồn thành vệt theo gió. */
export function fallenPetals(trees: BloomSpot[]) {
  const size = 12, grid = new Map<string, BloomSpot[]>();
  for (const t of trees) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = `${Math.floor(t.x / size) + i},${Math.floor(t.z / size) + j}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(t); }
  return (x: number, z: number) => {
    let d = 0;
    for (const t of grid.get(`${Math.floor(x / size)},${Math.floor(z / size)}`) ?? []) d += smooth(6.6 * t.s, 1.5, Math.hypot(x - t.x - 0.6, z - t.z - 0.3)) * 0.62;
    return Math.min(1, d * (0.55 + 0.75 * noise2(x * 0.32 + 3, z * 0.32 + 8)));
  };
}
/** Bể đèn: tra nhanh ánh đèn đêm rơi xuống một điểm trên mặt đất. */
export class LampPool {
  private grid = new Map<string, THREE.Vector3[]>();
  constructor(lamps: THREE.Vector3[], private reach = 5) {
    for (const l of lamps) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = `${Math.floor(l.x / reach) + i},${Math.floor(l.z / reach) + j}`; (this.grid.get(k) ?? this.grid.set(k, []).get(k)!).push(l); }
  }
  /** Độ sáng 0..~1.6 tại một điểm có pháp tuyến n. */
  at(x: number, y: number, z: number, nx = 0, ny = 1, nz = 0) {
    let s = 0;
    for (const l of this.grid.get(`${Math.floor(x / this.reach)},${Math.floor(z / this.reach)}`) ?? []) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d = Math.hypot(dx, dy, dz) + 1e-3, f = Math.max(0, 1 - d / this.reach);
      s += f * f * (0.35 + 0.65 * Math.max(0, (dx * nx + dy * ny + dz * nz) / d));
    }
    return Math.min(1.7, s * 1.15);
  }
  /** Thêm ánh đèn của vùng vào các mesh của bộ kiến trúc chùa (thuộc tính `aNight`). */
  relight(group: THREE.Object3D) {
    group.traverse((o) => {
      const g = (o as THREE.Mesh).geometry, a = g?.attributes.aNight, p = g?.attributes.position, n = g?.attributes.normal;
      if (!a || !p || !n || o instanceof THREE.InstancedMesh) return;
      for (let i = 0; i < p.count; i++) { const v = this.at(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)); if (v > 0.004) a.setXYZ(i, a.getX(i) + v * 1.5, a.getY(i) + v * 0.86, a.getZ(i) + v * 0.42); }
      a.needsUpdate = true;
    });
  }
}
/** Rắc cánh hoa và ánh đèn đêm lên một mặt đất có sẵn. `density` được tính ở từng đỉnh. */
export function petalled<T extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>>(mesh: T, density: (x: number, z: number) => number, lamps: LampPool, /** Nơi rải sỏi trắng quét thành luống 0..1. */ raked: (x: number, z: number) => number = () => 0): T {
  const p = mesh.geometry.attributes.position, a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); a[i * 3] = density(x, z); a[i * 3 + 1] = lamps.at(x, p.getY(i), z); a[i * 3 + 2] = raked(x, z); }
  mesh.geometry.setAttribute('aPetal', new THREE.BufferAttribute(a, 3));
  const m = mesh.material;
  m.customProgramCacheKey = () => 'tera-petals';
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = shared.glow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aPetal; varying float vPet,vLamp,vRake; varying vec3 vPw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPet=aPetal.x; vLamp=aPetal.y; vRake=aPetal.z; vPw=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vPet,vLamp,vRake; varying vec3 vPw; uniform float uGlow;
      float ph(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float pn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(ph(i),ph(i+vec2(1,0)),f.x),mix(ph(i+vec2(0,1)),ph(i+vec2(1,1)),f.x),f.y); }
      float petal(vec2 q,float need){ vec2 id=floor(q),o=vec2(ph(id),ph(id+7.3))-.5,f=fract(q)-.5-o*.5; float g=ph(id+3.1)*6.28; f=mat2(cos(g),-sin(g),sin(g),cos(g))*f; return smoothstep(.36,.27,length(f*vec2(1.,1.5)))*step(ph(id+1.7),need); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if(vRake>.02){ // chổi tre quét sân thành từng luống, dải sáng dải tối xen nhau như bàn cờ
        float fw=fwidth(vPw.x)+fwidth(vPw.z), band=mod(floor(vPw.x/3.2)+floor(vPw.z/3.2),2.), q=mix(vPw.x,vPw.z,band)*39.;
        diffuseColor.rgb*=1.-vRake*((.5+.5*cos(q))*.17*smoothstep(.07,.02,fw)+band*.055-.02*sin(q*.031+vPw.z)+(ph(floor(vPw.xz*46.))-.5)*.1*smoothstep(.03,.01,fw));
      }
      if(vPet>.004){
        float near=smoothstep(.05,.018,fwidth(vPw.x)+fwidth(vPw.z)), hue=ph(floor(vPw.xz*7.5)+5.);
        float pm=max(petal(vPw.xz*7.5,vPet*.8),max(petal(vPw.xz*9.7+3.7,vPet*.62),petal(vPw.xz*12.3+11.,vPet*.45)));
        vec3 pc=mix(vec3(.98,.60,.70),vec3(1.,.84,.88),hue);
        float drift=smoothstep(.34,.86,pn(vPw.xz*1.1)*.5+pn(vPw.xz*4.3+5.)*.5+(vPet-.5)*.6); // ở xa: từng vạt hồng, không trộn thành xám
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.95,.56,.66),pc,near),mix(drift*.56*step(.04,vPet),pm*.94,near));
      }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(1.35,.74,.36)*vLamp*uGlow;');
  };
  return mesh;
}

/** Tuyết tùng sugi: chóp nhọn nhiều tầng cành rủ, cao 15 m khi s = 1. */
function cedarGeometry(lite: boolean): THREE.BufferGeometry {
  const r = rng(58), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], tiers = lite ? 10 : 14;
  for (let t = 0; t < tiers; t++) {
    const u = t / (tiers - 1), y = 2.2 + u * 12.4, R = 2.25 * Math.pow(1 - u, 0.72) + 0.3, n = Math.round(lerpN(lite ? 7 : 9, 4, u)), a0 = r() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.28 + (r() - 0.5) * 0.4, L = R * (0.8 + r() * 0.35), dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-dir.z, 0, dir.x), w = 0.62 + L * 0.34, drop = 0.34 + r() * 0.25, roll = (r() - 0.5) * 0.5;
      const P = (o: number, s: number) => dir.clone().multiplyScalar(o * L).addScaledVector(side, s * w * (1 - o * 0.35)).setY(y + 0.5 - o * o * L * drop + s * roll * w - Math.abs(s) * 0.16);
      const quad = (o0: number, o1: number) => {
        const v = [P(o0, -1), P(o1, -1), P(o1, 1), P(o0, -1), P(o1, 1), P(o0, 1)], tone = (o: number) => (0.62 + 0.42 * o) * (0.86 + 0.2 * u) * (0.94 + r() * 0.1);
        const us = [[0, o0], [0, o1], [1, o1], [0, o0], [1, o1], [1, o0]];
        v.forEach((p, k) => { pos.push(p.x, p.y, p.z); nor.push(dir.x * 0.72, 0.62, dir.z * 0.72); uv.push(us[k][0] * 0.84 + 0.08, 0.1 + us[k][1] * 0.78); const c = tone(us[k][1]); col.push(c, c, c); });
      };
      quad(0.05, 0.6); quad(0.6, 1.08);
    }
  }
  const g = new THREE.BufferGeometry(), set = (geo: THREE.BufferGeometry, n: string, a: ArrayLike<number>, k: number) => geo.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
  set(g, 'position', pos, 3); set(g, 'normal', nor, 3); set(g, 'uv', uv, 2); set(g, 'color', col, 3);
  set(g, 'aKind', pos.flatMap((_, i) => (i % 3 ? [] : [1, 0.004 * Math.max(0, pos[i + 1])])), 2);
  const wood: THREE.BufferGeometry[] = [];
  limb(wood, V(0, -0.8, 0), V(0, 6, 0), 0.4, 0.26, '#6a473a', 6, true); limb(wood, V(0, 6, 0), V(0, 14.9, 0), 0.26, 0.03, '#5d4034', 4, true);
  const w = mergeGeometries(wood)!, n = w.attributes.position.count;
  set(w, 'uv', new Float32Array(n * 2), 2); set(w, 'aKind', new Float32Array(n * 2), 2);
  const all = mergeGeometries([w, g])!;
  all.userData.wood = all.attributes.position.count; // tầng cành không cắt bớt được
  all.computeBoundingSphere();
  return all;
}
const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;
