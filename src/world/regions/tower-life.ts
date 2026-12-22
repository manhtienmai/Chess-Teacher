import * as THREE from 'three';
import { clamp, rng } from '../../core/math';
import type { Crowd } from '../crowd';
import { FONT, canvasTexture, shared } from '../kit';
import type { Sky } from '../sky';

type V3 = [number, number, number];

/** Đàn chim lượn vòng trên mái chùa: hai cánh đập, tính hoàn toàn trên GPU, một lệnh vẽ. */
export function flock(center: [number, number, number], count: number, radius: number, color = '#2b2733'): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), r = rng(19);
  // Thân thon và hai cánh; x của đỉnh cánh dùng để vỗ
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.3, 0.06, 0, 0, -0.06, 0, 0, 0.06, 0, 0, 0, 0, -0.34, -0.06, 0, 0, 0.04, 0, 0.12, 0.62, 0, -0.1, 0.04, 0, -0.1, -0.04, 0, 0.12, -0.04, 0, -0.1, -0.62, 0, -0.1], 3));
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: count * 4 }, () => r())), 4));
  g.instanceCount = count;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uTime: shared.time, uC: { value: new THREE.Vector3(...center) }, uR: { value: radius }, uGlow: shared.glow, uCol: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */ `attribute vec4 aSeed; uniform float uTime,uR; uniform vec3 uC;
      void main(){ float w=.11+aSeed.x*.03, a=uTime*w+aSeed.y*1.5, R=uR*(.55+aSeed.z*.55); vec3 c=uC+vec3(cos(a)*R,sin(uTime*.4+aSeed.w*6.)*1.6+aSeed.w*9.,sin(a)*R*.72);
        vec3 p=position*1.25; float beat=sin(uTime*(6.+aSeed.x*3.)+aSeed.y*20.)*smoothstep(-.35,.5,sin(uTime*.5+aSeed.z*9.)); p.y+=abs(position.x)*beat*.75;
        vec2 f=normalize(vec2(-sin(a),cos(a)*.72)); p=vec3(p.x*f.y+p.z*f.x,p.y,-p.x*f.x+p.z*f.y); gl_Position=projectionMatrix*viewMatrix*vec4(c+p,1.); }`,
    fragmentShader: 'uniform vec3 uCol; uniform float uGlow; void main(){ gl_FragColor=vec4(uCol*(1.-uGlow*.5),1.);\n#include <colorspace_fragment>\n}',
  }));
  m.frustumCulled = false; m.name = 'dan-chim';
  return m;
}


// ——— Vải: cờ trước cửa tháp, màn tím của chính điện ———
export interface Cloth {
  /** Góc trên bên trái, hướng ngang (đơn vị), rộng, cao (m). */ at: V3; dir: [number, number]; w: number; h: number;
  /** Ô ảnh trong tấm vẽ chung. */ cell: number;
  /** flag: buộc ở cạnh trái, bay ngang. drape: treo cạnh trên, vén thành múi. */ kind: 'flag' | 'drape'; seed?: number;
}
/** Hoa quỳ ba lá trong vòng tròn, gia huy nhà Tokugawa, chủ nhân của chùa này. */
function hollyhock(c: CanvasRenderingContext2D, x: number, y: number, R: number, fg: string, bg: string) {
  c.save(); c.translate(x, y); c.strokeStyle = fg; c.lineWidth = R * 0.1; c.beginPath(); c.arc(0, 0, R, 0, 7); c.stroke();
  for (let i = 0; i < 3; i++) {
    c.save(); c.rotate((i * Math.PI * 2) / 3 + Math.PI); c.translate(0, R * 0.05); c.fillStyle = fg;
    c.beginPath(); c.moveTo(0, R * 0.84); c.bezierCurveTo(-R * 0.62, R * 0.7, -R * 0.72, R * 0.2, -R * 0.36, R * 0.12); c.quadraticCurveTo(-R * 0.08, R * 0.08, 0, R * 0.26); c.quadraticCurveTo(R * 0.08, R * 0.08, R * 0.36, R * 0.12); c.bezierCurveTo(R * 0.72, R * 0.2, R * 0.62, R * 0.7, 0, R * 0.84); c.fill();
    c.strokeStyle = bg; c.lineWidth = R * 0.045; for (const a of [-0.62, -0.3, 0, 0.3, 0.62]) { c.beginPath(); c.moveTo(0, R * 0.28); c.quadraticCurveTo(Math.sin(a) * R * 0.3, R * 0.42, Math.sin(a) * R * 0.62, R * (0.42 + Math.cos(a) * 0.3)); c.stroke(); }
    c.strokeStyle = fg; c.lineWidth = R * 0.06; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, R * 0.3); c.stroke(); c.restore();
  }
  c.restore();
}
/** Mẫu vải: 0 quốc kỳ Nhật, 1 cờ Tháp Tokyo, 2 cờ lễ hội hoa, 3 màn tím của chùa. Mỗi ô 512 × 256. */
const clothPicture = () => canvasTexture(1024, 512, (c) => {
  const cell = (i: number, bg: string, fn: () => void) => { c.save(); c.translate((i % 2) * 512, Math.floor(i / 2) * 256); c.beginPath(); c.rect(0, 0, 512, 256); c.clip(); c.fillStyle = bg; c.fillRect(0, 0, 512, 256); fn(); c.restore(); };
  cell(0, '#fbf8f1', () => { c.fillStyle = '#c8202f'; c.beginPath(); c.ellipse(256, 128, 102, 77, 0, 0, 7); c.fill(); });
  cell(1, '#d9432a', () => {
    c.fillStyle = '#fff6e6'; const x = 256, b = 226, u = 0.6; c.beginPath(); c.moveTo(x - 64 * u * 1.33, b); for (const [w, h] of [[34, 60], [17, 130], [14, 186]]) c.lineTo(x - w * u * 1.33, b - h * u); c.lineTo(x - 4, b - 270 * u); c.lineTo(x, b - 340 * u); c.lineTo(x + 4, b - 270 * u); for (const [w, h] of [[14, 186], [17, 130], [34, 60]]) c.lineTo(x + w * u * 1.33, b - h * u); c.lineTo(x + 64 * u * 1.33, b); c.fill();
    c.fillStyle = '#d9432a'; c.beginPath(); c.ellipse(x, b, 42 * u * 1.33, 46 * u, 0, Math.PI, 0); c.fill(); c.fillStyle = '#fff6e6'; c.fillRect(x - 26 * u * 1.33, b - 200 * u, 52 * u * 1.33, 15 * u); c.font = `800 58px ${FONT.body}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('333', 92, 128); c.fillText('m', 420, 128);
  });
  cell(2, '#f6b9cb', () => { const r = rng(6); for (let i = 0; i < 13; i++) { const x = 40 + r() * 432, y = 30 + r() * 196, R = i < 1 ? 74 : 15 + r() * 16, X = i < 1 ? 256 : x, Y = i < 1 ? 128 : y; c.fillStyle = i < 1 ? '#fffafb' : 'rgba(255,246,249,.75)'; for (let j = 0; j < 5; j++) { const a = j * 1.2566 - 1.57 + (i ? i : 0); c.beginPath(); c.ellipse(X + Math.cos(a) * R * 0.56 * 1.33, Y + Math.sin(a) * R * 0.56, R * 0.46 * 1.2, R * 0.46, a, 0, 7); c.fill(); } c.fillStyle = '#e2708f'; c.beginPath(); c.ellipse(X, Y, R * 0.17 * 1.33, R * 0.17, 0, 0, 7); c.fill(); } });
  cell(3, '#57377a', () => { for (const i of [0, 1, 2]) { c.save(); c.translate(86 + i * 170, 106); hollyhock(c, 0, 0, 60, '#f3eee0', '#57377a'); c.restore(); } c.fillStyle = '#f3eee0'; c.fillRect(0, 243, 512, 6); });
}, '');
/** Mọi tấm vải gộp thành một mesh, phất phơ trên GPU, mỏng nên nắng xuyên qua. */
export function cloths(list: Cloth[], sky: Sky): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], wave: number[] = [], idx: number[] = [], nor: number[] = [];
  for (const { at, dir: [dx, dz], w, h, cell, kind, seed = 0 } of list) {
    const nx = kind === 'flag' ? 12 : 26, ny = kind === 'flag' ? 5 : 4, base = pos.length / 3, L = Math.hypot(dx, dz), X = dx / L, Z = dz / L;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / ny, drop = kind === 'drape' ? 1 - 0.36 * Math.abs(Math.cos(u * Math.PI)) ** 3 : 1, fold = kind === 'drape' ? Math.sin(u * 30 + seed) * 0.035 * (0.3 + v) * h : 0;
      pos.push(at[0] + X * u * w - Z * fold, at[1] - v * h * drop, at[2] + Z * u * w + X * fold); nor.push(-Z, 0, X); uv.push(((cell % 2) + 0.01 + u * 0.98) / 2, 1 - (Math.floor(cell / 2) + 0.01 + v * 0.98) / 2); wave.push(kind === 'flag' ? u : -v, seed + u * 5.2 + v * 0.9, X, Z);
      if (i < nx && j < ny) { const a = base + j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
  }
  const g = new THREE.BufferGeometry(), F = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(pos, 3)); g.setAttribute('normal', F(nor, 3)); g.setAttribute('uv', F(uv, 2)); g.setAttribute('aWave', F(wave, 4)); g.setIndex(idx);
  const m = new THREE.MeshLambertMaterial({ map: clothPicture(), side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: shared.time, uGlow: shared.glow, uSunC: { value: sky.colors.sun }, uDir: sky.colors.dir });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aWave; uniform float uTime; varying vec3 vN2; varying float vFold;')
      .replace('#include <beginnormal_vertex>', 'float amp=abs(aWave.x), flag=step(0.,aWave.x), ph=aWave.y-uTime*(3.1+flag*1.6); vFold=cos(ph)*amp; vec3 side=vec3(-aWave.w,0.,aWave.z); vec3 objectNormal=normalize(side+vec3(aWave.z,0.,aWave.w)*vFold*-(.42*flag+.06)); vN2=objectNormal;')
      .replace('#include <begin_vertex>', 'vec3 transformed=position+side*sin(ph)*amp*(.17*flag+.035)+vec3(0.,-.16*flag*amp*amp+.05*flag*amp*sin(ph*.7),0.)-vec3(aWave.z,0.,aWave.w)*flag*amp*amp*.05;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vN2; varying float vFold; uniform float uGlow; uniform vec3 uSunC,uDir;')
      .replace('#include <emissivemap_fragment>', 'float back=max(0.,-dot(normalize(vN2)*(gl_FrontFacing?1.:-1.),normalize(uDir))); totalEmissiveRadiance+=diffuseColor.rgb*(uSunC*(back*.62+.13)*(1.-uGlow*.6)+vec3(1.,.80,.56)*uGlow*.26)*(1.+vFold*.18);');
  };
  const mesh = new THREE.Mesh(g, m); mesh.name = 'vai'; g.computeBoundingSphere(); g.boundingSphere!.radius += 1; mesh.receiveShadow = true;
  return mesh;
}

// ——— Bồ câu sân chùa ———
/** Bồ câu nhặt thóc quanh lư hương; người lại gần thì cả đàn vỗ cánh dạt ra rồi đáp xuống khi yên. Một lệnh vẽ. */
export class Pigeons {
  readonly mesh: THREE.Mesh;
  private near = { value: new THREE.Vector3(0, -99, 0) };
  constructor(groups: [x: number, z: number, n: number, r: number][], y = 0.05) {
    const g = new THREE.InstancedBufferGeometry(), r = rng(53), p: number[] = [], c: number[] = [], tag: number[] = [], C = (h: string) => new THREE.Color(h).toArray(), col = { body: C('#8d95a3'), back: C('#aab1bc'), neck: C('#4f7a74'), head: C('#5a6172'), wing: C('#767f8f'), tail: C('#4a4f5c'), beak: C('#d8c9b0'), leg: C('#d0645a') };
    const tri = (a: V3, b: V3, d: V3, k: number[], t: number) => { p.push(...a, ...b, ...d); for (let i = 0; i < 3; i++) { c.push(...k); tag.push(t); } };
    const gem = (x: number, yy: number, z: number, a: number, b: number, d: number, k: number[], k2: number[], t: number) => { const v: V3[] = [[x, yy, z + d], [x + a, yy, z], [x, yy, z - d], [x - a, yy, z]]; for (let i = 0; i < 4; i++) { tri(v[i], v[(i + 1) % 4], [x, yy + b, z], k2, t); tri(v[(i + 1) % 4], v[i], [x, yy - b * 0.8, z], k, t); } };
    gem(0, 0.13, 0, 0.062, 0.06, 0.13, col.body, col.back, 0); gem(0, 0.185, 0.09, 0.036, 0.06, 0.04, col.neck, col.neck, 1); gem(0, 0.245, 0.115, 0.03, 0.028, 0.035, col.head, col.head, 1); tri([0.008, 0.245, 0.145], [-0.008, 0.245, 0.145], [0, 0.236, 0.178], col.beak, 1); tri([-0.008, 0.245, 0.145], [0.008, 0.245, 0.145], [0, 0.236, 0.178], col.beak, 1);
    for (const e of [-1, 1]) { tri([e * 0.05, 0.155, 0.07], [e * 0.066, 0.13, -0.05], [e * 0.03, 0.145, -0.17], col.wing, 2 * e); tri([e * 0.066, 0.13, -0.05], [e * 0.05, 0.155, 0.07], [e * 0.03, 0.145, -0.17], col.wing, 2 * e); tri([e * 0.02, 0.075, 0.01], [e * 0.028, 0.075, 0.01], [e * 0.024, 0, 0.02], col.leg, 3); }
    tri([0.03, 0.135, -0.1], [-0.03, 0.135, -0.1], [0, 0.115, -0.235], col.tail, 0); tri([-0.03, 0.135, -0.1], [0.03, 0.135, -0.1], [0, 0.115, -0.235], col.tail, 0);
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(tag, 1));
    const at: number[] = [], seed: number[] = []; for (const [x, z, n, R] of groups) for (let i = 0; i < n; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * R; at.push(x + Math.cos(a) * q, y, z + Math.sin(a) * q); seed.push(r(), r()); }
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 3)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(seed), 2)); g.instanceCount = at.length / 3;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uTime: shared.time, uGlow: shared.glow, uNear: this.near, uAmb: { value: new THREE.Color('#ffffff') } },
      vertexShader: /* glsl */ `attribute vec3 aCol,aAt; attribute float aPart; attribute vec2 aSeed; uniform float uTime; uniform vec3 uNear; varying vec3 vC;
        void main(){ vec3 p=position; float s=aSeed.x*40.; vec2 off=aAt.xz-uNear.xz; float d=length(off), fly=smoothstep(3.6,1.4,d);
          float t=uTime*.35+s, step1=floor(t), k=smoothstep(.0,.25,fract(t)); float a=mix(sin(step1*12.7+s)*2.6,sin((step1+1.)*12.7+s)*2.6,k)+s;
          float peck=smoothstep(.2,.8,sin(uTime*(1.1+aSeed.y)+s))*pow(abs(sin(uTime*4.+s)),2.)*(1.-fly);
          if(abs(aPart-1.)<.5){ vec2 q=p.yz-vec2(.13,.06); float b=peck*1.5; p.yz=vec2(.13,.06)+vec2(q.x*cos(b)-q.y*sin(b),q.x*sin(b)+q.y*cos(b)); }
          if(abs(abs(aPart)-2.)<.5){ float e=sign(aPart), f=fly*(.4+1.1*sin(uTime*22.+s)); p.x+=e*fly*.12*step(p.z,.0); p.y+=abs(p.x)*f*1.6*step(p.z,.06); }
          float yaw=mix(a,atan(off.x,off.y),fly), c=cos(yaw), n=sin(yaw); p.xz=vec2(p.x*c+p.z*n,-p.x*n+p.z*c);
          vec3 w=aAt+p*1.15; w.xz+=normalize(off+1e-3)*fly*(1.6+aSeed.y*1.4); w.y+=fly*(.5+aSeed.x*1.5)+.012*abs(sin(uTime*9.+s))*(1.-fly)*step(k,.99); vC=aCol*(.72+.28*smoothstep(.0,.2,position.y)); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: 'varying vec3 vC; uniform float uGlow; uniform vec3 uAmb; void main(){ gl_FragColor=vec4(vC*uAmb,1.);\n#include <colorspace_fragment>\n}',
    }));
    this.mesh.frustumCulled = false; this.mesh.name = 'bo-cau';
  }
  update(p: THREE.Vector3, sky: Sky) { this.near.value.copy(p); ((this.mesh.material as THREE.ShaderMaterial).uniforms.uAmb.value as THREE.Color).copy(sky.sun.color).multiplyScalar(sky.sun.intensity * 0.2).add(new THREE.Color().copy(sky.hemi.color).multiplyScalar(sky.hemi.intensity * 0.3)); }
}

// ——— Người đi đường ———
/** Người đi đôi đứng cách nhau hơn một cái đầu; vỉa hè hẹp thì người sau lùi lại đi nối đuôi. */
export function pairUp(c: Crowd, narrow = 1.5, widths: number[] = []) {
  for (let i = 1; i < c.people.length; i++) {
    const a = c.people[i - 1], b = c.people[i]; if (a.walk < 0 || a.walk !== b.walk || a.dir !== b.dir || Math.abs(a.s - b.s) > 0.35 || Math.abs(a.side - b.side) > 0.86) continue;
    if ((widths[a.walk] ?? 2) < narrow) { b.side = b.home = clamp(a.side + 0.16, -0.5, 0.5); b.s = a.s - a.dir * 1.05; } else { b.side = b.home = a.side + Math.sign(b.side - a.side) * 0.92; b.s = a.s - a.dir * 0.26; }
  }
}
// ——— Dòng sông ánh đèn ———
/** Vệt đèn xe phơi sáng lâu trên cao tốc: hai dải ngược chiều, đèn pha trắng ấm và đèn hậu đỏ, kèm quầng rộng. */
export function lightRiver(pts: [number, number][], y: number, reach = 3600): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal'), len = curve.getLength(), n = Math.ceil(len / 14), P = curve.getSpacedPoints(n);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  P.forEach((p, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, X = -(b.z - a.z) / l, Z = (b.x - a.x) / l;
    for (const s of [-1, 1]) { pos.push(p.x + X * s * 34, p.y, p.z + Z * s * 34); uv.push(s, (i / n) * len); }
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: shared.time, uGlow: shared.glow },
    vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */ `varying vec2 vU; varying vec3 vW; uniform float uTime,uGlow;
      float h(float n){ return fract(sin(n*127.1)*43758.5453); } float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h(i),h(i+1.),f); }
      void main(){ float d=length(vW-cameraPosition), x=vU.x*34., w=.55+d*.0011; vec3 c=vec3(0.);
        for(int i=0;i<4;i++){ float s=i<2?-1.:1., k=float(i-(i/2)*2), lane=s*(3.1+k*3.6), v=(s<0.?1.:-1.)*(26.+k*7.), q=vU.y-uTime*v; float run=.42+.58*smoothstep(.25,.75,n1(q*.012+k*9.+s*3.)*.62+n1(q*.045+k*5.)*.38), line=exp(-pow((x-lane)/w,2.));
          c+=(s<0.?vec3(1.,.70,.34)*1.05:vec3(1.,.05,.02)*1.9)*line*run; }
        float wide=exp(-pow(x/13.,2.)); c+=vec3(1.,.42,.14)*wide*.17; c*=smoothstep(0.,120.,vU.y)*exp(-d/${(reach * 0.75).toFixed(1)})*pow(uGlow,1.6)*1.1; gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = 5; m.name = 'song-den'; m.frustumCulled = false;
  return m;
}
