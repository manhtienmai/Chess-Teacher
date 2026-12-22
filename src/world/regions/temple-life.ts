import * as THREE from 'three';
import { noise2, rng } from '../../core/math';
import { DETAIL_LAYER } from '../../render/quality';
import type { Crowd } from '../crowd';
import { canvasTexture, shared } from '../kit';

/** Vài đàn chim lượn quanh núi, vỗ cánh hoàn toàn trên GPU. */
export class Birds {
  readonly mesh: THREE.Mesh;
  constructor(count: number) {
    // Mỗi con: hai cánh (4 tam giác) và thân
    const w = [0, 0, 0.16, 0.55, 0, 0.06, 0, 0, -0.14, 0.55, 0, 0.06, 1, 0, -0.12, 0.5, 0, -0.1], p = [...w, ...w.map((v, i) => (i % 3 ? v : -v)), -0.05, 0, 0.3, 0.05, 0, 0.3, 0, 0.02, -0.34];
    const g = new THREE.InstancedBufferGeometry(), r = rng(17);
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    const a = new Float32Array(count * 4), b = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { const flock = i % 3; a.set([[-30, 6, 20][flock] + (r() - 0.5) * 16, [62, 30, 22][flock] + r() * 7, [-150, -60, 60][flock] + (r() - 0.5) * 16, 24 + flock * 9 + r() * 12], i * 4); b.set([flock * 2.1 + r() * 0.7, (flock % 2 ? -1 : 1) * (0.1 + r() * 0.02), r() * 6.28, 0.32 + r() * 0.12], i * 4); }
    g.setAttribute('aRing', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aFly', new THREE.InstancedBufferAttribute(b, 4));
    g.instanceCount = count;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uTime: shared.time, uGlow: shared.glow },
      vertexShader: `attribute vec4 aRing,aFly; uniform float uTime,uGlow; varying float vS;
        void main(){ float t=aFly.x+uTime*aFly.y, d=sign(aFly.y); vec3 c=aRing.xyz+vec3(cos(t)*aRing.w,sin(uTime*.3+aFly.z)*1.6,sin(t)*aRing.w);
          vec2 f=vec2(-sin(t),cos(t))*d, s=vec2(f.y,-f.x); float beat=sin(uTime*8.+aFly.z)*smoothstep(-.35,.25,sin(uTime*.55+aFly.z*2.));
          vec3 p=position; p.y+=abs(p.x)*(.18+beat*.62); p*=aFly.w*2.2*step(uGlow,.8);
          vS=.5+.5*p.y; gl_Position=projectionMatrix*viewMatrix*vec4(c+vec3(s.x*p.x+f.x*-p.z,p.y,s.y*p.x+f.y*-p.z),1.); }`,
      fragmentShader: 'varying float vS; void main(){ gl_FragColor=vec4(mix(vec3(.12,.11,.14),vec3(.3,.29,.34),vS),1.);\n#include <colorspace_fragment>\n}',
    }));
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(DETAIL_LAYER);
  }
}

/** Mặt đường 参道 rộng 6 m: phiến đá lớn ở giữa, đá cuội hai bên. */
export function sandoMesh(height: (x: number, z: number) => number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = 6.4, z0 = 63.4, z1 = 13.3, n = 56, cols = 8;
  const strips: [number, number, number][] = [[z0, z1, n], [80.4, 72.6, 9], [9.4, 3.6, 8]];
  for (const [a, b, m] of strips) {
    const base = pos.length / 3;
    for (let i = 0; i <= m; i++) for (let j = 0; j <= cols; j++) {
      const z = a + ((b - a) * i) / m, x = (j / cols - 0.5) * W * (0.985 + 0.03 * noise2(z * 0.5, j > 4 ? 3 : 9));
      pos.push(x, height(x, z) + 0.045, z); uv.push(j / cols, z / W);
      if (i < m && j < cols) { const k = base + i * (cols + 1) + j; idx.push(k, k + 1, k + cols + 1, k + cols + 1, k + 1, k + cols + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const S = 1024, r = rng(33);
  const map = canvasTexture(S, S, (c) => {
    c.fillStyle = '#9b9283'; c.fillRect(0, 0, S, S);
    const tones = ['#b9b1a2', '#aea697', '#c4bcad', '#a69e8f', '#beb5a4', '#b3a897'], stone = (x: number, y: number, w: number, h: number, q: number) => { for (const o of [0, -S]) { c.fillStyle = tones[Math.floor(r() * tones.length)]; c.beginPath(); c.roundRect(x + 2, y + 2 + o, w - 4, h - 4, q); c.fill(); if (y + h <= S) break; } };
    // Đá cuội hai bên
    for (const [a, b] of [[0, 296], [728, S]]) for (let y = 0; y < S; y += 42.6667) for (let x = a; x < b - 8;) { const w = Math.min(34 + r() * 22, b - x); stone(x, y + (Math.round(x) % 3) * 2, w, 42, 13); x += w; }
    // Viền và phiến lớn
    for (let y = 0; y < S; y += 128) { stone(296, y, 30, 128, 3); stone(698, y, 30, 128, 3); }
    let row = 0; for (let y = 0; y < S; y += 102.4, row++) { const cut = 326 + (row % 2 ? 130 + r() * 30 : 200 + r() * 30); stone(326, y, cut - 326, 102.4, 4); stone(cut, y, 698 - cut, 102.4, 4); }
    for (let i = 0; i < 5200; i++) { c.fillStyle = r() < 0.55 ? 'rgba(80,68,54,.10)' : 'rgba(255,250,240,.12)'; c.fillRect(r() * S, r() * S, 2 + r() * 3, 2 + r() * 2); }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -1 }));
  m.receiveShadow = true;
  return m;
}

// ——— Khách tham quan ———
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
/** Đám đông của chùa, có vài em nhỏ. `kids`: thứ tự của các em trong `crowd.people`. */
export class Visitors {
  private m = new THREE.Matrix4();
  private small = new THREE.Vector3(0.68, 0.68, 0.68);
  constructor(readonly crowd: Crowd, private kids: number[] = []) {}
  private mesh(set: 0 | 1) { return this.crowd.group.children.find((c) => c.name === (set ? 'crowd-yukata' : 'crowd-casual')) as THREE.InstancedMesh | undefined; }
  update(dt: number, player: THREE.Vector3, eye: THREE.Vector3) {
    this.crowd.update(dt, player);
    // Vật liệu của đám đông tự tan dần khi sát ống kính; phần còn lấm tấm cuối cùng thì ẩn hẳn
    for (const p of this.crowd.people) if (Math.hypot(p.x - eye.x, p.z - eye.z) < 1.9) this.mesh(p.set)?.setMatrixAt(p.slot, HIDDEN);
    for (const i of this.kids) {
      const p = this.crowd.people[i], mesh = p && this.mesh(p.set);
      if (mesh) { mesh.getMatrixAt(p.slot, this.m); mesh.setMatrixAt(p.slot, this.m.scale(this.small)); }
    }
  }
}

/** Một làn gió cuốn cánh hoa bay ngang trước đài ngắm. */
export class Gust {
  readonly mesh: THREE.Mesh;
  readonly amount = { value: 0.25 };
  constructor(count: number, box: THREE.Box3) {
    const base = new THREE.PlaneGeometry(0.1, 0.13), g = new THREE.InstancedBufferGeometry(), r = rng(404), seed = new Float32Array(count * 4), size = box.getSize(new THREE.Vector3());
    for (let i = 0; i < seed.length; i++) seed[i] = r();
    g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = count;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uTime: shared.time, uGlow: shared.glow, uAmount: this.amount, uMin: { value: box.min }, uSize: { value: size } },
      vertexShader: `attribute vec4 aSeed; uniform float uTime,uAmount; uniform vec3 uMin,uSize; varying vec2 vQ; varying float vS;
        void main(){ vQ=position.xy/vec2(.05,.065); float t=fract(aSeed.x+uTime*(.045+.035*aSeed.w));
          vec3 c=uMin+uSize*vec3(t,aSeed.y,aSeed.z); c.y+=sin(t*6.28+aSeed.z*9.)*1.6-t*2.5; c.z+=sin(t*9.+aSeed.y*7.)*1.3;
          float a=uTime*(1.6+aSeed.w*2.)+aSeed.x*30., b=a*.7; vec3 p=position*step(aSeed.w,uAmount)*smoothstep(0.,.08,t)*smoothstep(1.,.92,t);
          p.yz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.yz; p.xy=mat2(cos(b),-sin(b),sin(b),cos(b))*p.xy; vS=.86+.14*sin(a);
          vec3 w=c+p; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); if(distance(cameraPosition,c)<1.4) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: 'varying vec2 vQ; varying float vS; uniform float uGlow; void main(){ if(length(vec2(vQ.x*(1.25+.25*vQ.y),vQ.y))+.25*smoothstep(.45,1.,vQ.y)*smoothstep(.35,.0,abs(vQ.x))>.96) discard; gl_FragColor=vec4(vec3(1.,.76,.83)*vS*(1.-uGlow*.45),1.);\n#include <colorspace_fragment>\n}',
    }));
    this.mesh.frustumCulled = false; this.mesh.layers.set(DETAIL_LAYER);
  }
}
