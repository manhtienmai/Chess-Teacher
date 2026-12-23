import * as THREE from 'three';
import { clamp, noise2, smooth } from '../core/math';
import { quality } from '../render/quality';
import { shared } from './kit';

/** Bốn thời khắc trong ngày. Bảng màu lấy cảm hứng từ tranh khắc gỗ shin-hanga. */
export interface Mood {
  top: string; mid: string; low: string; sun: string; sunPower: number;
  amb: string; ground: string; ambPower: number; hill: string;
  /** Hướng tới mặt trời/mặt trăng. */
  dir: [number, number, number];
  night: number; glow: number;
  /** Lượng mây 0..1. */
  cloud: number;
}
export const MOODS: readonly Mood[] = [
  { top: '#5f9fd0', mid: '#bcdcea', low: '#ffe0cc', sun: '#ffe2bd', sunPower: 2.5, amb: '#e6f0ff', ground: '#b79f86', ambPower: 1.75, hill: '#6d9a8c', dir: [0.75, 0.62, 0.35], night: 0, glow: 0.05, cloud: 0.5 },
  { top: '#2c79c2', mid: '#7dbde4', low: '#dcf0f3', sun: '#fff4dc', sunPower: 2.9, amb: '#e4f2ff', ground: '#a9b088', ambPower: 1.75, hill: '#5b9482', dir: [0.35, 1, 0.45], night: 0, glow: 0, cloud: 0.55 },
  { top: '#3b4a92', mid: '#e0808c', low: '#ffbd78', sun: '#ff9d5c', sunPower: 2.7, amb: '#d9b6d6', ground: '#a66f5c', ambPower: 1.55, hill: '#6a5a86', dir: [-0.85, 0.42, 0.25], night: 0.12, glow: 0.65, cloud: 0.6 },
  { top: '#0a1230', mid: '#1b2d62', low: '#4a5b94', sun: '#a9c0ff', sunPower: 1.05, amb: '#7f97dd', ground: '#2f3358', ambPower: 1.15, hill: '#22305f', dir: [-0.4, 0.85, 0.5], night: 1, glow: 1, cloud: 0.4 },
];
export const PERIODS = [
  { ja: '朝', kana: 'あさ', romaji: 'asa', vi: 'Buổi sáng' },
  { ja: '昼', kana: 'ひる', romaji: 'hiru', vi: 'Buổi trưa' },
  { ja: '夕方', kana: 'ゆうがた', romaji: 'yūgata', vi: 'Chiều tà' },
  { ja: '夜', kana: 'よる', romaji: 'yoru', vi: 'Ban đêm' },
];
/** Số giây thực cho mỗi buổi. */
const PERIOD_SECONDS = 240;

export interface DistantFuji { x: number; y: number; z: number; r: number; h: number }
export interface SkyOptions {
  /** Núi Phú Sĩ làm phông nền ở xa; null nếu vùng tự dựng núi riêng hoặc không thấy núi. */
  fuji?: DistantFuji | null;
  /** Các lớp đồi xa [bán kính, độ cao, độ tan vào chân trời 0..1]. */
  ridges?: [number, number, number][];
  fog?: [number, number];
  /** Ghi đè bảng màu từng buổi: [sáng, trưa, chiều, đêm]. */
  moods?: [Partial<Mood>?, Partial<Mood>?, Partial<Mood>?, Partial<Mood>?];
  /** Nửa cạnh vùng có bóng đổ quanh người chơi, mét. */
  shadow?: number;
}

export interface SkyColors { top: THREE.Color; mid: THREE.Color; low: THREE.Color; sun: THREE.Color; hill: THREE.Color; dir: { value: THREE.Vector3 }; night: { value: number }; cloud: { value: number } }

const TOWN_FUJI: DistantFuji = { x: 78, y: -14, z: -560, r: 390, h: 190 };

export class Sky {
  readonly group = new THREE.Group();
  readonly sun = new THREE.DirectionalLight('#fff', 2);
  readonly hemi = new THREE.HemisphereLight('#fff', '#888', 1);
  readonly fog: THREE.Fog;
  /** 0..4, phần nguyên là buổi hiện tại. */
  time = 0.15;
  paused = false;
  readonly colors: SkyColors = { top: new THREE.Color(), mid: new THREE.Color(), low: new THREE.Color(), sun: new THREE.Color(), hill: new THREE.Color(), dir: { value: new THREE.Vector3(0, 1, 0) }, night: { value: 0 }, cloud: { value: 0.5 } };
  readonly moods: Mood[];
  /** Nửa cạnh vùng đổ bóng; điểm ngắm rộng có thể nới ra. */
  shadowRange: number;
  private range = 0;

  constructor(scene: THREE.Scene, o: SkyOptions = {}) {
    this.moods = MOODS.map((m, i) => ({ ...m, ...o.moods?.[i] }));
    this.fog = new THREE.Fog('#fff', ...(o.fog ?? [60, 330]));
    this.shadowRange = o.shadow ?? 42;
    scene.fog = this.fog;
    scene.add(this.group, this.sun, this.sun.target, this.hemi);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.group.add(this.dome());
    const f = o.fuji === undefined ? TOWN_FUJI : o.fuji;
    if (f) this.group.add(this.distantFuji(f));
    for (const r of this.ridges(o.ridges ?? [[420, 34, 0.72], [310, 27, 0.48], [215, 22, 0.24]])) this.group.add(r);
    this.update(0, new THREE.Vector3());
  }

  /** Buổi hiện tại. Màu trời bắt đầu ngả từ 0.72 của mỗi buổi, nên đổi tên buổi ở giữa lúc chuyển màu. */
  get period() { return Math.floor(this.time + 0.14) % 4; }
  setPeriod(p: number) { this.time = p + 0.05; this.jump = true; }
  /** Đặt ngay không chuyển dần (khi vừa tới một vùng). */
  snap(p: number) { this.time = this.blend = p + 0.05; this.jump = false; }
  private jump = false;
  private blend = this.time;
  /** Đang pha giữa buổi `a` và `b` theo tỉ lệ `f`: cho những gì đã tính sẵn riêng từng buổi (bóng nắng của thành phố). */
  readonly phase = { a: 0, b: 1, f: 0 };

  /** Uniform màu trời, dùng được cho mọi ShaderMaterial muốn hoà vào cảnh. */
  uniforms() {
    const c = this.colors;
    return { uTop: { value: c.top }, uMid: { value: c.mid }, uLow: { value: c.low }, uSun: { value: c.sun }, uHill: { value: c.hill }, uDir: c.dir, uNight: c.night, uCloud: c.cloud, uTime: shared.time };
  }

  private dome() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uniforms(),
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position.z = gl_Position.w*.99999; }',
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform vec3 uTop,uMid,uLow,uSun,uDir; uniform float uNight,uTime,uCloud;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float h3(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
        float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
        float fbm(vec3 p){ return n3(p)*.52+n3(p*2.03+3.1)*.27+n3(p*4.1+7.7)*.14+n3(p*8.3+1.3)*.07; }
        void main(){
          vec3 d=normalize(vD), L=normalize(uDir); float y=max(d.y,0.);
          vec3 c=mix(uLow,uMid,smoothstep(.0,.26,y)); c=mix(c,uTop,smoothstep(.2,.85,y));
          float s=dot(d,L);
          float near=pow(max(dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(L.x,0.,L.z)+1e-4)),0.),3.);
          c=mix(c,mix(uLow,uSun,.5)*1.04,near*smoothstep(.42,.0,y)*.4*(1.-uNight*.7));   // chân trời ấm về phía mặt trời
          c=mix(c,uSun*1.05,mix(smoothstep(.86,1.,s),pow(max(s,0.),26.),uNight)*.35*(1.-uNight*.6));
          vec2 g=d.xz/(d.y+.35)*90.; vec2 cell=floor(g); float st=h(cell);
          c+=uNight*smoothstep(.986,1.,st)*smoothstep(.32,.05,length(fract(g)-.5))*smoothstep(.06,.3,y)*(.7+.5*sin(uTime*2.+st*900.));
          float set=smoothstep(.62,.36,L.y)*(1.-uNight), disc=smoothstep(mix(.99785,.9973,set),mix(.9982,.99795,set),s);
          float up=clamp((d.y-L.y)/.068+.5,0.,1.); // mặt trời lặn: vàng ở đỉnh, đỏ cam ở đáy, viền mềm
          vec3 orb=mix(mix(vec3(1.,.95,.84)*2.6,mix(vec3(1.4,.42,.12),vec3(1.6,1.02,.36),up),set),vec3(.93,.96,1.)*(1.25+.16*n3(d*95.)),uNight);
          c=mix(c,orb,disc);
          c+=(1.-disc*set)*mix(uSun*.5,vec3(.35,.45,.8)*.35,uNight)*pow(max(s,0.),mix(90.,260.,uNight));
          // Mây dải phẳng kiểu tranh khắc gỗ, có mặt sáng quay về mặt trời
          vec3 q=vec3(d.x,d.y*4.6,d.z)*2.1+vec3(uTime*.006,0.,uTime*.003);
          float w=n3(q*.6+11.)*.5; float a=fbm(q+w), b=fbm(q+w+vec3(L.x,L.y*2.4,L.z)*.16);
          float lim=mix(.68,.44,uCloud); float cov=smoothstep(lim,lim+.1,a)*smoothstep(.015,.12,y)*smoothstep(.75,.34,y);
          float lit=clamp(.52+(a-b)*4.2,0.,1.);
          vec3 cl=mix(mix(uMid,uTop,.28),mix(uLow,vec3(1.),.62-uNight*.3)*mix(vec3(1.),uSun,.25),lit); cl=mix(cl,uMid*1.12,uNight*.72);
          c=mix(c,cl,cov*.8*(1.-.65*disc*set));
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), mat);
    m.renderOrder = -10;
    m.frustumCulled = false;
    return m;
  }

  private distantFuji(F: DistantFuji) {
    const seg = 128, rows = 34, pos: number[] = [], hs: number[] = [], idx: number[] = [];
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const ridge = Math.abs(noise2(Math.cos(a) * 7 + 20, Math.sin(a) * 7 + 20) - 0.5) * 2;
        const r = F.r * (0.075 + 0.925 * Math.pow(1 - t, 1.75)) * (1 + (ridge - 0.4) * 0.1 * (1 - t * 0.5));
        const lip = t > 0.95 ? (noise2(a * 2.5, 4) - 0.5) * F.h * 0.042 : 0;
        pos.push(Math.cos(a) * r, t * F.h + lip, Math.sin(a) * r);
        hs.push(t);
        if (j < rows && i < seg) { const k = j * (seg + 1) + i; idx.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aH', new THREE.Float32BufferAttribute(hs, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mat = new THREE.ShaderMaterial({
      fog: false, side: THREE.DoubleSide, uniforms: this.uniforms(),
      vertexShader: 'attribute float aH; varying float vH; varying vec3 vN; varying vec3 vP; void main(){ vH=aH; vN=normal; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `
        varying float vH; varying vec3 vN,vP; uniform vec3 uTop,uMid,uLow,uSun,uDir,uHill; uniform float uNight;
        void main(){
          float a=atan(vP.x,vP.z);
          float jag=sin(a*23.)*.035+sin(a*47.+1.3)*.03+sin(a*91.)*.018;
          float snow=smoothstep(.0,.012,vH-(.6+jag));
          float lit=smoothstep(-.15,.45,dot(normalize(vN),normalize(vec3(uDir.x,uDir.y*.35,.55))));
          vec3 rock=mix(mix(uHill,uTop,.62)*.82,mix(uHill,uTop,.45),lit);
          vec3 sn=mix(mix(uMid,uTop,.35),mix(vec3(1.),uSun,.28),lit); sn=mix(sn,sn*.62,uNight);
          vec3 c=mix(rock,sn,snow);
          c=mix(c,uLow,smoothstep(.5,.08,vH)*.95);
          c=mix(c,uMid,.1);
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(g, mat);
    m.position.set(F.x, F.y, F.z);
    m.renderOrder = -9;
    m.name = 'fuji';
    return m;
  }

  /** Các lớp đồi xa, lớp càng xa càng tan vào chân trời. */
  private ridges(list: [number, number, number][]) {
    return list.map(([R, H, haze], k) => {
      const seg = 220, pos: number[] = [], hs: number[] = [], idx: number[] = [];
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const x = Math.cos(a), z = Math.sin(a);
        const tall = H * (0.35 + 0.95 * noise2(x * 3.2 + k * 9 + 5, z * 3.2 + 5) + 0.18 * noise2(x * 17 + 5, z * 17 + 5));
        pos.push(x * R, -8, z * R, x * R, tall, z * R);
        hs.push(0, 1);
        if (i < seg) { const n = i * 2; idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aH', new THREE.Float32BufferAttribute(hs, 1));
      g.setIndex(idx);
      const mat = new THREE.ShaderMaterial({
        fog: false, side: THREE.DoubleSide, uniforms: { ...this.uniforms(), uHaze: { value: haze } },
        vertexShader: 'attribute float aH; varying float vH; void main(){ vH=aH; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying float vH; uniform vec3 uLow,uHill,uMid; uniform float uHaze;
          void main(){ vec3 c=mix(uHill,mix(uLow,uMid,.35),uHaze); c=mix(c,uLow,smoothstep(.85,.1,vH)*.75); gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
          }`,
      });
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = -8 + k;
      m.frustumCulled = false;
      return m;
    });
  }

  /** `focus`: nơi cần bóng đổ sắc nét. `eye`: vị trí camera, để vòm trời đi theo. */
  update(dt: number, focus: THREE.Vector3, eye: THREE.Vector3 = focus) {
    if (!this.paused) this.time = (this.time + dt / PERIOD_SECONDS) % 4;
    // Khi người chơi đổi buổi, trời chuyển dần thay vì nhảy cóc.
    let d = this.time - this.blend;
    if (d < -0.001) d += 4;
    this.blend = (this.blend + (this.jump ? Math.min(d, dt * 1.3) : d)) % 4;
    if (d < 0.01) this.jump = false;

    const i = Math.floor(this.blend) % 4, f = smooth(0.72, 1, this.blend - Math.floor(this.blend));
    const A = this.moods[i], B = this.moods[(i + 1) % 4], c = this.colors;
    this.phase.a = i; this.phase.b = (i + 1) % 4; this.phase.f = f;
    const mix = (out: THREE.Color, k: 'top' | 'mid' | 'low' | 'sun' | 'hill') => out.set(A[k]).lerp(new THREE.Color(B[k]), f);
    mix(c.top, 'top'); mix(c.mid, 'mid'); mix(c.low, 'low'); mix(c.sun, 'sun'); mix(c.hill, 'hill');
    const n = (k: 'sunPower' | 'ambPower' | 'night' | 'glow' | 'cloud') => A[k] + (B[k] - A[k]) * f;
    c.dir.value.set(...A.dir).lerp(new THREE.Vector3(...B.dir), f).normalize();
    c.night.value = n('night');
    c.cloud.value = n('cloud');
    this.sun.color.copy(c.sun);
    this.sun.intensity = n('sunPower');
    this.hemi.color.set(A.amb).lerp(new THREE.Color(B.amb), f);
    this.hemi.groundColor.set(A.ground).lerp(new THREE.Color(B.ground), f);
    this.hemi.intensity = n('ambPower');
    this.fog.color.copy(c.low).lerp(c.mid, 0.25);
    shared.glow.value = clamp(n('glow'), 0, 1);

    // Khung bóng đổ đi theo điểm nhìn, bắt theo lưới để bóng không rung.
    if (this.range !== this.shadowRange) {
      const k = this.range = this.shadowRange, s = this.sun.shadow.camera;
      s.left = s.bottom = -k; s.right = s.top = k; s.near = 1; s.far = 120 + k * 4;
      s.updateProjectionMatrix();
    }
    const g = this.range / 16, fx = Math.round(focus.x / g) * g, fz = Math.round(focus.z / g) * g;
    this.sun.target.position.set(fx, focus.y, fz);
    this.sun.position.copy(c.dir.value).multiplyScalar(60 + this.range * 2).add(this.sun.target.position);
    this.group.position.set(eye.x * 0.6, 0, eye.z * 0.6);
    this.group.children[0].position.set(eye.x * 0.4, eye.y, eye.z * 0.4); // vòm trời luôn quanh camera
  }
}
