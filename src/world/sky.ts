import * as THREE from 'three';
import { clamp, noise2, smooth } from '../core/math';
import { setSignGlow, shared } from './kit';

/** Bốn thời khắc trong ngày. Bảng màu lấy cảm hứng từ tranh khắc gỗ shin-hanga. */
interface Mood {
  top: string; mid: string; low: string; sun: string; sunPower: number;
  amb: string; ground: string; ambPower: number; hill: string; dir: [number, number, number]; night: number; glow: number;
}
const MOODS: Mood[] = [
  { top: '#5f9fd0', mid: '#bcdcea', low: '#ffe0cc', sun: '#ffe2bd', sunPower: 2.5, amb: '#e6f0ff', ground: '#b79f86', ambPower: 1.75, hill: '#6d9a8c', dir: [0.75, 0.62, 0.35], night: 0, glow: 0.05 },
  { top: '#2c79c2', mid: '#7dbde4', low: '#dcf0f3', sun: '#fff4dc', sunPower: 2.9, amb: '#e4f2ff', ground: '#a9b088', ambPower: 1.75, hill: '#5b9482', dir: [0.35, 1, 0.45], night: 0, glow: 0 },
  { top: '#3b4a92', mid: '#e0808c', low: '#ffbd78', sun: '#ff9d5c', sunPower: 2.7, amb: '#d9b6d6', ground: '#a66f5c', ambPower: 1.55, hill: '#6a5a86', dir: [-0.85, 0.42, 0.25], night: 0.12, glow: 0.65 },
  { top: '#0a1230', mid: '#1b2d62', low: '#4a5b94', sun: '#a9c0ff', sunPower: 1.05, amb: '#7f97dd', ground: '#2f3358', ambPower: 1.15, hill: '#22305f', dir: [-0.4, 0.85, 0.5], night: 1, glow: 1 },
];
export const PERIODS = [
  { ja: '朝', kana: 'あさ', romaji: 'asa', vi: 'Buổi sáng' },
  { ja: '昼', kana: 'ひる', romaji: 'hiru', vi: 'Buổi trưa' },
  { ja: '夕方', kana: 'ゆうがた', romaji: 'yūgata', vi: 'Chiều tà' },
  { ja: '夜', kana: 'よる', romaji: 'yoru', vi: 'Ban đêm' },
];
/** Số giây thực cho mỗi buổi. */
const PERIOD_SECONDS = 150;

const FUJI = { x: 78, y: -14, z: -560, r: 390, h: 190 };

export class Sky {
  readonly group = new THREE.Group();
  readonly sun = new THREE.DirectionalLight('#fff', 2);
  readonly hemi = new THREE.HemisphereLight('#fff', '#888', 1);
  readonly fog = new THREE.Fog('#fff', 60, 330);
  /** 0..4, phần nguyên là buổi hiện tại. */
  time = 0.15;
  paused = false;
  readonly colors = { top: new THREE.Color(), mid: new THREE.Color(), low: new THREE.Color(), sun: new THREE.Color(), hill: new THREE.Color(), dir: { value: new THREE.Vector3(0, 1, 0) }, night: { value: 0 } };

  constructor(scene: THREE.Scene) {
    scene.fog = this.fog;
    scene.add(this.group, this.sun, this.sun.target, this.hemi);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -34; c.right = c.top = 34; c.near = 1; c.far = 160;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.group.add(this.dome(), this.fuji(), ...this.ridges());
    this.update(0, new THREE.Vector3());
  }

  get period() { return Math.floor(this.time) % 4; }
  setPeriod(p: number) { this.time = p + 0.05; this.jump = true; }
  private jump = false;
  private blend = this.time;

  private uniforms() {
    const c = this.colors;
    return { uTop: { value: c.top }, uMid: { value: c.mid }, uLow: { value: c.low }, uSun: { value: c.sun }, uHill: { value: c.hill }, uDir: c.dir, uNight: c.night, uTime: shared.time };
  }

  private dome() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uniforms(),
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: /* glsl */ `
        varying vec3 vD; uniform vec3 uTop,uMid,uLow,uSun,uDir; uniform float uNight,uTime;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ return n(p)*.55+n(p*2.1+3.)*.28+n(p*4.3+7.)*.17; }
        void main(){
          vec3 d=normalize(vD); float y=max(d.y,0.);
          vec3 c=mix(uLow,uMid,smoothstep(.0,.26,y)); c=mix(c,uTop,smoothstep(.2,.85,y));
          float s=dot(d,normalize(uDir));
          float disc=smoothstep(.9975,.9981,s);
          c=mix(c,uSun*1.05,smoothstep(.86,1.,s)*.35*(1.-uNight*.6));
          c=mix(c,mix(vec3(1.,.97,.9),vec3(.95,.97,1.),uNight),disc);
          vec2 cell=floor(d.xz/(d.y+.35)*90.); float st=h(cell);
          vec2 f=fract(d.xz/(d.y+.35)*90.)-.5;
          c+=uNight*smoothstep(.988,1.,st)*smoothstep(.32,.05,length(f))*smoothstep(.06,.3,y)*(.7+.3*sin(uTime*2.+st*900.));
          float az=atan(d.x,-d.z);
          float band=fbm(vec2(az*3.2+uTime*.004,y*15.));
          float cl=smoothstep(.52,.62,band)*smoothstep(.03,.14,y)*smoothstep(.62,.3,y);
          c=mix(c,mix(mix(uLow,vec3(1.),.55),uMid,uNight*.75),cl*.72);
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), mat);
    m.renderOrder = -10;
    m.frustumCulled = false;
    return m;
  }

  private fuji() {
    const seg = 96, rows = 30, pos: number[] = [], hs: number[] = [], idx: number[] = [];
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const ridge = Math.abs(noise2(Math.cos(a) * 7 + 20, Math.sin(a) * 7 + 20) - 0.5) * 2;
        const r = FUJI.r * (0.075 + 0.925 * Math.pow(1 - t, 1.75)) * (1 + (ridge - 0.4) * 0.1 * (1 - t * 0.5));
        const lip = t > 0.95 ? (noise2(a * 2.5, 4) - 0.5) * 8 : 0;
        pos.push(Math.cos(a) * r, t * FUJI.h + lip, Math.sin(a) * r);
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
    m.position.set(FUJI.x, FUJI.y, FUJI.z);
    m.renderOrder = -9;
    return m;
  }

  /** Ba lớp đồi xa, lớp càng xa càng tan vào chân trời. */
  private ridges() {
    return [[420, 34, 0.72], [310, 27, 0.48], [215, 22, 0.24]].map(([R, H, haze], k) => {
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

  update(dt: number, focus: THREE.Vector3) {
    if (!this.paused) this.time = (this.time + dt / PERIOD_SECONDS) % 4;
    // Khi người chơi đổi buổi, trời chuyển dần thay vì nhảy cóc.
    let d = this.time - this.blend;
    if (d < -0.001) d += 4;
    this.blend = (this.blend + (this.jump ? Math.min(d, dt * 1.3) : d)) % 4;
    if (d < 0.01) this.jump = false;

    const i = Math.floor(this.blend) % 4, f = smooth(0.72, 1, this.blend - Math.floor(this.blend));
    const A = MOODS[i], B = MOODS[(i + 1) % 4], c = this.colors;
    const mix = (out: THREE.Color, k: 'top' | 'mid' | 'low' | 'sun' | 'hill') => out.set(A[k]).lerp(new THREE.Color(B[k]), f);
    mix(c.top, 'top'); mix(c.mid, 'mid'); mix(c.low, 'low'); mix(c.sun, 'sun'); mix(c.hill, 'hill');
    const n = (k: 'sunPower' | 'ambPower' | 'night' | 'glow') => A[k] + (B[k] - A[k]) * f;
    c.dir.value.set(...A.dir).lerp(new THREE.Vector3(...B.dir), f).normalize();
    c.night.value = n('night');
    this.sun.color.copy(c.sun);
    this.sun.intensity = n('sunPower');
    this.hemi.color.set(A.amb).lerp(new THREE.Color(B.amb), f);
    this.hemi.groundColor.set(A.ground).lerp(new THREE.Color(B.ground), f);
    this.hemi.intensity = n('ambPower');
    this.fog.color.copy(c.low).lerp(c.mid, 0.25);
    shared.glow.value = clamp(n('glow'), 0, 1);
    setSignGlow(shared.glow.value);

    // Khung bóng đổ đi theo người chơi, bắt theo lưới để bóng không rung.
    const fx = Math.round(focus.x / 2) * 2, fz = Math.round(focus.z / 2) * 2;
    this.sun.target.position.set(fx, 0, fz - 6);
    this.sun.position.copy(c.dir.value).multiplyScalar(80).add(this.sun.target.position);
    this.group.position.set(focus.x * 0.6, 0, focus.z * 0.6);
  }
}
