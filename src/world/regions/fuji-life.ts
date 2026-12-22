import * as THREE from 'three';
import { clamp, damp, lerp, rng, turn } from '../../core/math';
import { DETAIL_LAYER } from '../../render/quality';
import { Kit, shared, solidMaterial } from '../kit';
import type { Sky } from '../sky';
import { swanBoat } from './fuji-build';
import { SWAN_DOCK, height } from './fuji-layout';
import { SWANS } from './fuji-swans';

/* Những thứ chuyển động hoặc phát sáng trên hồ: thiên nga, vệt sóng, sương, chim, dải Ngân Hà, vũng đèn. */
const NOISE = `float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }`;
const overlay = (m: THREE.Mesh | THREE.Points, order: number) => { m.renderOrder = order; m.frustumCulled = false; m.layers.set(DETAIL_LAYER); return m; };

/**
 * Cho vật ở rất xa: dùng pháp tuyến có sẵn thay vì `flatShading`, vì đạo hàm màn hình trên những tam giác nhỏ hơn
 * một điểm ảnh có thể cho ra NaN (chấm đen nhấp nháy trên cầu).
 */
export function steady(root: THREE.Object3D, night?: { value: number }) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  if (night) { m.customProgramCacheKey = () => 'fuji-dusky'; m.onBeforeCompile = (s) => { s.uniforms.uNight = night; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=mix(vec3(1.),vec3(.26,.31,.56),uNight);'); }; } // đảo xa về đêm chìm vào màu bờ bên kia
  root.traverse((o) => { if (o instanceof THREE.Mesh && o.material === solidMaterial) o.material = m; });
}

const LAMPS = 12;
/**
 * Cho công trình "bắt" ánh đèn đêm: thay vật liệu khối đặc của một kit bằng bản có thêm tối đa 12 nguồn sáng ấm,
 * tính ngay trong shader nên không tốn đèn thật của cảnh. `r` là tầm với của đèn (m).
 */
export function lampLight(group: THREE.Group, lamps: { p: THREE.Vector3; r: number }[]) {
  if (!lamps.length) return;
  const pick = lamps.length <= LAMPS ? lamps : Array.from({ length: LAMPS }, (_, i) => lamps[Math.floor((i * lamps.length) / LAMPS)]), at = pick.map((l) => new THREE.Vector4(l.p.x, l.p.y, l.p.z, l.r));
  while (at.length < LAMPS) at.push(new THREE.Vector4(0, -999, 0, 0.01));
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.customProgramCacheKey = () => 'lamp-light';
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = shared.glow; s.uniforms.uLamps = { value: at };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uGlow; uniform vec4 uLamps[${LAMPS}];`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if(uGlow>.05){ float warm=0.; for(int i=0;i<${LAMPS};i++){ vec3 L=(viewMatrix*vec4(uLamps[i].xyz,1.)).xyz+vViewPosition; float d=length(L), k=d/uLamps[i].w; warm+=(max(dot(normal,L/max(d,.01)),0.)*.85+.15)/(1.+k*k*3.)*smoothstep(3.2,1.4,k); }
          totalEmissiveRadiance+=vColor.rgb*vec3(1.,.6,.3)*min(warm,1.6)*.62*uGlow*uGlow; }`);
  };
  group.traverse((o) => { if (o instanceof THREE.Mesh && o.material === solidMaterial) o.material = m; });
}

/** Nhựa trắng hắt ánh đèn lồng ấm về đêm, để đàn thiên nga không chìm vào bóng tối. */
function lampLit() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.customProgramCacheKey = () => 'lamp-lit';
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = shared.glow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHere;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHere=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow; varying vec3 vHere;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vColor.rgb*vec3(1.,.72,.46)*(.1+.3*smoothstep(-1.4,1.6,vHere.z)*smoothstep(0.,1.2,vHere.y))*uGlow*uGlow;');
  };
  return m;
}
/** Đội thuyền thiên nga: đàn trắng buộc ở cầu tàu, chiếc hồng thong thả đạp ngoài hồ và chỉ về bến khi trời tối. */
export class Swans {
  readonly group = new THREE.Group();
  private white: THREE.InstancedMesh; private pink: THREE.InstancedMesh;
  private berths: { x: number; z: number; yaw: number }[] = [];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private one = new THREE.Vector3(1, 1, 1); private p = new THREE.Vector3();
  private out = 1; private pinkAt = new THREE.Vector3(); private pinkYaw = 0;
  constructor() {
    const make = (c: string, s: string, n: number) => { const k = new Kit(); swanBoat(k, c, s); const g = (k.finish().children[0] as THREE.Mesh).geometry, m = new THREE.InstancedMesh(g, skin, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = 'thiên nga'; this.group.add(m); return m; }, skin = lampLit();
    this.white = make('#fbf8f1', '#dde3e8', SWANS); this.pink = make('#f6bccb', '#e9a0b4', 1);
    const { tee } = SWAN_DOCK; for (let i = 0; i <= SWANS; i++) this.berths.push({ x: lerp(tee.x0 + 1.7, tee.x1 - 1.7, i / SWANS), z: tee.z0 - 2, yaw: 0.62 });
    this.white.frustumCulled = true; this.white.boundingSphere = new THREE.Sphere(new THREE.Vector3((tee.x0 + tee.x1) / 2, 1, tee.z0 - 2), (tee.x1 - tee.x0) / 2 + 2.5);
    this.update(0, 0, false);
  }
  update(dt: number, t: number, night: boolean) {
    const set = (mesh: THREE.InstancedMesh, i: number, x: number, z: number, yaw: number, k: number, amp = 1) => {
      this.e.set(Math.sin(t * 0.9 + k * 1.7) * 0.016 * amp, yaw + Math.sin(t * 0.35 + k * 2.3) * 0.05, Math.sin(t * 0.75 + k) * 0.024 * amp, 'YXZ');
      mesh.setMatrixAt(i, this.m.compose(this.p.set(x, Math.sin(t * 1.1 + k * 1.3) * 0.022, z), this.q.setFromEuler(this.e), this.one));
    };
    const home = this.berths[SWANS - 1];
    let w = 0;
    for (const b of this.berths) if (b !== home) set(this.white, w++, b.x, b.z, b.yaw, w);
    // Vòng bơi ngoài rặng anh đào; lúc về thì lướt chậm vào đúng chỗ trống trong hàng
    this.out = clamp(this.out + (night ? -dt : dt) / 14, 0, 1);
    const k = this.out * this.out * (3 - 2 * this.out), a = t * 0.042 + 1.2, x = lerp(home.x, -83 + Math.cos(a) * 17, k), z = lerp(home.z, -40 + Math.sin(a) * 11, k), dx = x - this.pinkAt.x, dz = z - this.pinkAt.z;
    if (dt > 0 && dx * dx + dz * dz > 1e-6) this.pinkYaw = turn(this.pinkYaw, k > 0.02 ? Math.atan2(dx, dz) : home.yaw, damp(1.5, dt)); else if (dt === 0) this.pinkYaw = Math.atan2(-Math.sin(a) * 19, Math.cos(a) * 11);
    if (k < 0.04) this.pinkYaw = turn(this.pinkYaw, home.yaw, damp(1.2, dt));
    this.pinkAt.set(x, 0, z); set(this.pink, 0, x, z, this.pinkYaw, 9, 1.2);
    this.white.instanceMatrix.needsUpdate = this.pink.instanceMatrix.needsUpdate = true;
  }
}

/** Sóng chữ V sau đuôi thuyền. Gắn làm con của thuyền; tự mờ đi khi thuyền dừng. */
export class Wake {
  readonly mesh: THREE.Mesh;
  private amount = { value: 0 }; private last = new THREE.Vector3(); private now = new THREE.Vector3(); private fresh = true;
  constructor(sky: Sky, half = 2.4, bow = 7.5) {
    const g = new THREE.PlaneGeometry(34, 66, 1, 1).rotateX(-Math.PI / 2).translate(0, 0.045, bow - 33 + 1);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...sky.uniforms(), uAmt: this.amount, uHalf: { value: half }, uBow: { value: bow } },
      vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vP; uniform float uTime,uAmt,uHalf,uBow,uNight; uniform vec3 uLow,uMid; ${NOISE}
        void main(){
          float s=uBow-vP.y, x=abs(vP.x); if(s<0.) discard;
          float arm=min(s*.36,uHalf*.9)+max(s-6.,0.)*.2, w=.34+s*.026;
          float ridge=smoothstep(w,0.,abs(x-arm))*(.55+.45*sin(s*1.1-uTime*5.+x*1.2));
          float second=smoothstep(w*1.4,0.,abs(x-arm*.62))*.4*step(9.,s);
          float foam=n(vec2(vP.x*2.4,s*1.3-uTime*4.))*.6+n(vec2(vP.x*5.,s*3.-uTime*7.))*.4;
          float churn=smoothstep(uHalf*.85,0.,x)*smoothstep(14.,17.,s)*smoothstep(.42,.7,foam)*exp(-(s-15.)*.05);
          float a=(ridge*(.35+.65*smoothstep(.35,.7,foam))+second*foam+churn)*exp(-s*.045)*smoothstep(64.,40.,s);
          gl_FragColor=vec4(mix(vec3(.96,.98,1.),uLow,.35)*mix(1.,.42,uNight),clamp(a*uAmt,0.,.8));
          #include <colorspace_fragment>
        }`,
    }));
    overlay(this.mesh, 3);
  }
  update(dt: number, boat: THREE.Object3D) {
    boat.getWorldPosition(this.now);
    const v = this.fresh || dt <= 0 ? 0 : this.now.distanceTo(this.last) / dt;
    this.fresh = false; this.last.copy(this.now);
    if (v > 40) this.amount.value = 0; else this.amount.value += (clamp(v / 7, 0, 1) - this.amount.value) * damp(1.6, dt);
    this.mesh.visible = this.amount.value > 0.01;
  }
}

/**
 * Vệt nước thuyền để lại trên mặt hồ: hai mép sóng loe dần, bóng núi vỡ thành những nét ngang rồi chừng ba mươi giây sau
 * lành lại. Dải lưới nối các vị trí thuyền đã đi qua, tính theo toạ độ thế giới nên không chạy theo thuyền.
 */
export class Trail {
  readonly mesh: THREE.Mesh;
  private static readonly N = 76; private static readonly LIFE = 32;
  private marks: { x: number; z: number; dx: number; dz: number; t: number }[] = []; private clock = 0; private next = 0; private last = new THREE.Vector3(NaN); private now = new THREE.Vector3();
  private pos: THREE.BufferAttribute; private info: THREE.BufferAttribute;
  constructor(sky: Sky, private half = 2.2) {
    const { N } = Trail, cols = 7, g = new THREE.BufferGeometry(), idx: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(N * cols * 3), 3); this.info = new THREE.BufferAttribute(new Float32Array(N * cols * 2), 2); this.pos.setUsage(THREE.DynamicDrawUsage); this.info.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = i * cols + j, b = a + cols; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    g.setAttribute('position', this.pos); g.setAttribute('aInfo', this.info); g.setIndex(idx);
    this.mesh = overlay(new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: sky.uniforms(),
      vertexShader: 'attribute vec2 aInfo; varying vec2 vI; varying vec2 vW; void main(){ vI=aInfo; vW=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vI,vW; uniform float uTime,uNight; uniform vec3 uTop,uMid,uLow; ${NOISE}
        void main(){
          float x=abs(vI.x), age=vI.y, live=1.-age; if(live<=0.) discard;
          float dash=n(vec2(vW.x*.32+uTime*.3,vW.y*1.9-uTime*.12))*.62+n(vec2(vW.x*1.1-uTime*.5,vW.y*4.6))*.38; // nét ngang như sóng trong tranh khắc gỗ
          float body=smoothstep(.40+age*.36,.52+age*.36,dash)*smoothstep(1.,.72,x)*(.25+.75*live);
          float crest=n(vec2(vW.x*.55+vW.y*.4,vW.y*.55-vW.x*.4)+uTime*.35)*.6+n(vW*1.7-uTime*.5)*.4, arm=smoothstep(.26,.0,abs(x-.80+.16*(crest-.5)))*smoothstep(.46+age*.3,.66+age*.3,crest)*live*live*1.1; // ngọn sóng đứt quãng, càng xa thuyền càng thưa
          float churn=smoothstep(.34,.0,x)*smoothstep(.2,.0,age)*smoothstep(.4,.7,n(vW*vec2(1.6,2.4)+uTime));
          vec3 water=mix(uTop,uMid,.55+.35*sin(vW.y*1.3)*.5); vec3 foam=mix(vec3(.97,.98,1.),uLow,.3)*mix(1.,.45,uNight);
          float a=clamp(body*.72+arm*.75+churn,0.,.86)*smoothstep(0.,.02,age); gl_FragColor=vec4(mix(water*mix(1.,.9,uNight),foam,clamp(arm+churn+.12,0.,1.)),a); if(a<.01) discard;
          #include <colorspace_fragment>
        }`,
    })), 3) as THREE.Mesh;
    this.mesh.visible = false;
  }
  update(dt: number, boat: THREE.Object3D, stern: number) {
    this.clock += dt; boat.updateMatrixWorld(); this.now.set(0, 0, stern).applyMatrix4(boat.matrixWorld);
    const { N, LIFE } = Trail, step = this.now.distanceTo(this.last); if (!(step < 30)) { this.marks.length = 0; this.last.copy(this.now); } // lên bến, đổi chỗ: bỏ vệt cũ
    else if (step > 0.4 && this.clock >= this.next) { const l = step, dx = (this.now.x - this.last.x) / l, dz = (this.now.z - this.last.z) / l; this.marks.unshift({ x: this.now.x, z: this.now.z, dx, dz, t: this.clock }); this.last.copy(this.now); this.next = this.clock + LIFE / (N - 2); }
    while (this.marks.length && (this.marks.length > N - 1 || this.clock - this.marks[this.marks.length - 1].t > LIFE)) this.marks.pop();
    this.mesh.visible = this.marks.length > 1; if (!this.mesh.visible) return;
    for (let i = 0; i < N; i++) {
      const m = i === 0 ? { ...this.marks[0], x: this.now.x, z: this.now.z, t: this.clock } : this.marks[Math.min(i - 1, this.marks.length - 1)], age = (this.clock - m.t) / LIFE, w = this.half + Math.pow(age * LIFE, 0.85) * 0.95;
      for (let j = 0; j < 7; j++) { const u = (j / 6) * 2 - 1; this.pos.setXYZ(i * 7 + j, m.x - m.dz * u * w, 0.03, m.z + m.dx * u * w); this.info.setXY(i * 7 + j, u, age); }
    }
    this.pos.needsUpdate = this.info.needsUpdate = true;
  }
}

/**
 * Bóng núi vẽ sẵn cho máy yếu, khi `Water` không soi được cảnh thật: chính khối núi lật ngược, phủ nhạt lên mặt nước.
 * Độ sâu tính tại giao điểm của tia nhìn với mặt hồ, nên cầu gỗ và bờ đất vẫn che đúng phần bóng phía sau.
 */
export function paintedReflection(mountain: THREE.Mesh): THREE.Mesh {
  const m = mountain.material as THREE.ShaderMaterial;
  const mesh = new THREE.Mesh(mountain.geometry, new THREE.ShaderMaterial({
    uniforms: m.uniforms, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: m.vertexShader.replace('void main(){', 'varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.)).xyz;'),
    fragmentShader: `varying vec3 vP; uniform mat4 projectionMatrix;\n${m.fragmentShader.replace('gl_FragColor=vec4(c,1.);', `
      vec3 W=mix(cameraPosition,vP,clamp(cameraPosition.y/max(cameraPosition.y-vP.y,.01),0.,1.)); vec4 hitP=projectionMatrix*viewMatrix*vec4(W,1.); gl_FragDepth=clamp(hitP.z/hitP.w*.5+.5,0.,1.);
      gl_FragColor=vec4(c,.5*smoothstep(900.,1500.,vAlt));`)}`,
  }));
  mesh.scale.y = -1; mesh.renderOrder = 3; mesh.frustumCulled = false; mesh.visible = false;
  return mesh;
}

/** 川霧: sương mỏng là là trên mặt hồ lúc sớm mai. */
export function lakeMist(sky: Sky): { mesh: THREE.Mesh; amount: { value: number } } {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], amount = { value: 1 };
  /** [z, độ cao, đậm] */
  [[-118, 2.6, 0.34], [-205, 4.2, 0.42], [-318, 6.5, 0.5], [-480, 10, 0.55], [-700, 15, 0.6]].forEach(([z, h, a], i) => { const w = 900 + i * 260, k = pos.length / 3; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(x * w, y * h, z); uv.push(x * w, y, i, a); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(uv, 4)); g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...sky.uniforms(), uAmt: amount },
    vertexShader: 'attribute vec4 aT; varying vec4 vT; varying float vFar; void main(){ vT=aT; vec4 v=modelViewMatrix*vec4(position,1.); vFar=abs(position.z-cameraPosition.z); gl_Position=projectionMatrix*v; }',
    fragmentShader: `varying vec4 vT; varying float vFar; uniform float uTime,uAmt,uNight; uniform vec3 uLow,uMid,uSun; ${NOISE}
      void main(){
        float k=1./(26.+vT.z*16.), x=vT.x*k+vT.z*17.+uTime*.008*(1.+vT.z*.3);
        float cloud=n(vec2(x,vT.z*3.+uTime*.006))*.62+n(vec2(x*2.7,vT.y*1.6+vT.z))*.38;
        float top=.18+.8*smoothstep(.3,.8,cloud), a=smoothstep(top,top*.3,vT.y)*smoothstep(.28,.6,cloud)*smoothstep(0.,.3,vT.y)*smoothstep(35.,115.,vFar);
        a*=smoothstep(1.,.5,abs(vT.x)/(900.+vT.z*260.));
        gl_FragColor=vec4(mix(mix(uLow,vec3(1.),.4),uMid,uNight*.9),a*vT.w*uAmt);
        #include <colorspace_fragment>
      }`,
  }));
  overlay(mesh, 3);
  return { mesh, amount };
}

/** Dải Ngân Hà và lớp sao dày, chỉ hiện khi trời thật tối. Vẽ ở vô cực nên soi được cả xuống nước. */
export function milkyWay(sky: Sky): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 40, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: sky.uniforms(),
    vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position.z=gl_Position.w*.99998; }',
    fragmentShader: `varying vec3 vD; uniform float uNight,uTime,uCloud; ${NOISE}
      float field(vec2 p,float size,float rare,float sharp){ vec2 c=floor(p),f=fract(p)-.5; float k=h(c); vec2 o=vec2(h(c+3.1),h(c+8.7))-.5; return step(rare,k)*smoothstep(size,0.,length(f-o*.7))*(.45+.55*h(c+1.7))*(.75+.25*sin(uTime*(1.+k*2.)+k*400.))*sharp; }
      void main(){
        if(uNight<.35) discard;
        vec3 d=normalize(vD); if(d.y<.02) discard;
        // Dải sáng vắt chéo bầu trời, đi qua phía trên đỉnh núi
        vec3 A=normalize(vec3(.62,.60,.50)); float lat=dot(d,A), lon=atan(dot(d,normalize(cross(A,vec3(0.,1.,0.)))),dot(d,normalize(cross(A,cross(A,vec3(0.,1.,0.))))));
        vec2 g=vec2(lon*3.2,lat*7.);
        float cloud=n(g*1.4+4.)*.5+n(g*3.1)*.3+n(g*7.3)*.2, band=exp(-lat*lat*16.);
        float dust=smoothstep(.42,.7,n(vec2(lon*4.+2.,lat*13.+n(g*2.)*1.6)))*exp(-lat*lat*90.);
        float glow=band*smoothstep(.22,.85,cloud)*(1.-dust*.75);
        vec2 q=vec2(atan(d.x,-d.z)*46.,d.y*52.);
        float s=field(q,.11,.82,1.)*.5+field(q*2.3+11.,.15,.8,1.)*.3*(.25+band*1.5)+field(q*4.1+5.,.2,.72,1.)*.2*band*1.5;
        float up=smoothstep(.03,.34,d.y)*smoothstep(.35,1.,uNight);
        vec3 c=mix(vec3(.34,.42,.78),vec3(.86,.7,.82),smoothstep(.35,.9,cloud)*band)*glow*.3+vec3(.86,.92,1.)*s;
        gl_FragColor=vec4(c*up,1.);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = -9; mesh.frustumCulled = false;
  return mesh;
}

/** Diều hâu lượn vòng trên hồ và đàn cò trắng bay thấp. Nghỉ khi trời tối. */
export function birds(sky: Sky, lite: boolean): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), v: number[] = [], w: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => { v.push(...a, ...b, ...c); for (const p of [a, b, c]) w.push(Math.abs(p[0])); };
  for (const s of [-1, 1]) { tri([0, 0, 0.16], [s * 0.55, 0, 0.12], [0, 0, -0.16]); tri([s * 0.55, 0, 0.12], [s * 0.5, 0, -0.14], [0, 0, -0.16]); tri([s * 0.55, 0, 0.12], [s * 1.15, 0, -0.1], [s * 0.5, 0, -0.14]); }
  tri([-0.05, 0.02, 0.2], [0.05, 0.02, 0.2], [0, 0.02, 0.46]); tri([0, 0, -0.1], [-0.14, 0, -0.46], [0.14, 0, -0.46]);
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('aWing', new THREE.Float32BufferAttribute(w, 1));
  const r = rng(12), path: number[] = [], kind: number[] = [];
  const add = (x: number, y: number, z: number, R: number, speed: number, phase: number, white: number, size: number) => { path.push(x, y, z, R); kind.push(speed, phase, white, size); };
  for (let i = 0; i < 5; i++) add(-70 + i * 46 + r() * 20, 26 + r() * 20, -70 - r() * 90, 17 + r() * 16, 0.16 + r() * 0.07, r() * 6, 0, 0.95);
  for (let i = 0; i < (lite ? 5 : 9); i++) { const k = i - 4; add(-10, 7.5 + Math.abs(k) * 0.25, -190, 150 + k * 3.4, 0.045, 2.1 - Math.abs(k) * 0.017, 1, 0.62); } // đội hình chữ V
  g.setAttribute('aPath', new THREE.InstancedBufferAttribute(new Float32Array(path), 4)); g.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(kind), 4)); g.instanceCount = kind.length / 4;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: sky.uniforms(),
    vertexShader: `attribute vec4 aPath,aKind; attribute float aWing; uniform float uTime,uNight; varying float vWhite,vTip;
      void main(){ float a=uTime*aKind.x+aKind.y, glide=aKind.z>.5?1.:smoothstep(.2,.9,sin(uTime*.4+aKind.y*3.)); float flap=sin(uTime*(aKind.z>.5?7.:5.)+aKind.y*9.)*.5*glide+.16;
        vec3 p=position*aKind.w; p.y+=aWing*aWing*flap*.8*aKind.w+aWing*.12;
        float roll=-.32*(1.-aKind.z*.8); p.xy=mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*p.xy;
        vec2 f=vec2(-sin(a),cos(a)); vec3 q=vec3(p.x*f.y+p.z*f.x,p.y,-p.x*f.x+p.z*f.y);
        vec3 c=vec3(aPath.x+cos(a)*aPath.w,aPath.y+sin(uTime*.3+aKind.y)*1.4,aPath.z+sin(a)*aPath.w*(aKind.z>.5?.42:1.));
        vWhite=aKind.z; vTip=aWing; gl_Position=projectionMatrix*viewMatrix*vec4(c+q*(1.-step(.5,uNight)),1.); }`,
    fragmentShader: 'varying float vWhite,vTip; uniform vec3 uMid,uLow; void main(){ vec3 c=mix(mix(vec3(.2,.15,.13),vec3(.42,.32,.25),smoothstep(.4,.7,vTip)*step(vTip,.95)),vec3(.97),vWhite); gl_FragColor=vec4(mix(c,uMid,.14),1.);\n#include <colorspace_fragment>\n}',
  }));
  mesh.frustumCulled = false; mesh.layers.set(DETAIL_LAYER);
  return mesh;
}

/** Vũng sáng ấm trên mặt đất dưới chân đèn, uốn theo địa hình. */
export function lightPools(list: { x: number; z: number; r: number; power?: number; y?: number }[]): THREE.Mesh {
  const pos: number[] = [], a: number[] = [], idx: number[] = [], seg = 14;
  for (const { x, z, r, power = 1, y } of list) {
    const base = pos.length / 3; pos.push(x, (y ?? height(x, z)) + 0.075, z); a.push(0, power);
    for (const k of [0.45, 1]) for (let i = 0; i < seg; i++) { const q = (i / seg) * 6.2832, px = x + Math.cos(q) * r * k, pz = z + Math.sin(q) * r * k; pos.push(px, (y ?? height(px, pz)) + 0.075, pz); a.push(k, power); }
    for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; idx.push(base, base + 1 + j, base + 1 + i, base + 1 + i, base + 1 + j, base + 1 + seg + i, base + 1 + j, base + 1 + seg + j, base + 1 + seg + i); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(a, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uGlow: shared.glow },
    vertexShader: 'attribute vec2 aR; varying vec2 vR; void main(){ vR=aR; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 vR; uniform float uGlow; void main(){ float f=pow(max(1.-vR.x,0.),1.7); gl_FragColor=vec4(vec3(1.,.55,.25)*f*.34*vR.y*uGlow*uGlow,1.);\n#include <colorspace_fragment>\n}',
  }));
  return overlay(m, 1) as THREE.Mesh;
}

/** Vài chiếc xe chậm rãi qua cầu lớn, đèn pha sáng dần khi chiều xuống. */
export class BridgeCars {
  readonly mesh: THREE.InstancedMesh; private lights: THREE.Points;
  readonly group = new THREE.Group();
  private pts: THREE.Vector3[]; private n = 7;
  constructor(curve: THREE.CatmullRomCurve3) {
    const k = new Kit(); k.box('#ffffff', 1.8, 0.75, 4.3, 0, 0.3, 0); k.box('#3a4653', 1.55, 0.6, 2.2, 0, 1.02, -0.2); this.mesh = new THREE.InstancedMesh((k.finish().children[0] as THREE.Mesh).geometry, solidMaterial, this.n);
    ['#d9dde0', '#c9483a', '#4d6f9a', '#f0ece2', '#6f7d6a', '#e0b04a', '#8a8f98'].forEach((c, i) => this.mesh.setColorAt(i, new THREE.Color(c))); this.mesh.frustumCulled = false;
    this.pts = curve.getSpacedPoints(300);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(this.n * 6), 3)); g.setAttribute('aRed', new THREE.Float32BufferAttribute(Array.from({ length: this.n * 2 }, (_, i) => i % 2), 1));
    this.lights = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uGlow: shared.glow, uScale: shared.pointScale }, vertexShader: 'attribute float aRed; uniform float uScale; varying float vRed; void main(){ vRed=aRed; vec4 v=modelViewMatrix*vec4(position,1.); gl_PointSize=clamp(2.6*uScale/-v.z,uScale*.006,uScale*.05); gl_Position=projectionMatrix*v; }', fragmentShader: 'varying float vRed; uniform float uGlow; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=pow(max(1.-d,0.),2.2)*uGlow; gl_FragColor=vec4(mix(vec3(1.5,1.35,1.05),vec3(1.4,.16,.08),vRed)*a*1.6,1.);\n#include <colorspace_fragment>\n}' }));
    this.lights.frustumCulled = false; this.lights.renderOrder = 4; this.group.add(this.mesh, this.lights); steady(this.group);
  }
  update(t: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), P = this.lights.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.n; i++) {
      const out = i % 2 === 0, u = (Math.max(t, 0) * 0.0105 * (1 + (i % 3) * 0.06) + i * 0.149) % 1, s = (out ? u : 1 - u) * 299, a = this.pts[Math.floor(s)], b = this.pts[Math.floor(s) + 1], p = a.clone().lerp(b, s % 1), f = b.clone().sub(a).normalize().multiplyScalar(out ? 1 : -1), yaw = Math.atan2(f.x, f.z);
      p.x += -f.z * -2; p.z += f.x * -2; // chạy bên trái đường
      this.mesh.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(up, yaw), one));
      P.setXYZ(i * 2, p.x + f.x * 2.3, p.y + 0.7, p.z + f.z * 2.3); P.setXYZ(i * 2 + 1, p.x - f.x * 2.3, p.y + 0.7, p.z - f.z * 2.3);
    }
    this.mesh.instanceMatrix.needsUpdate = true; P.needsUpdate = true;
  }
}
