import * as THREE from 'three';
import { DETAIL_LAYER } from '../../render/quality';
import { glowMaterial, shared, solidMaterial, type Color } from '../kit';
import type { Flora } from '../nature';
import { templeMaterial } from '../temple-kit';
import type { Rect } from './skytree-layout';

/** Một ngọn đèn đêm: hắt sáng lên đồ vật (`Lamps.bake`), lên mặt đất (`Ground`) và có quầng sáng nếu `halo` > 0. */
export interface Lamp { x: number; y: number; z: number; /** Tầm sáng, mét. */ r: number; power: number; c: THREE.Color; halo: number }

/*
 * Vật liệu thay cho bộ dùng chung trong vùng này: pháp tuyến phẳng tính sẵn ở đỉnh thay vì lấy đạo hàm màn hình.
 * Đạo hàm bằng 0 ở những mặt nhìn nghiêng sát mép cho ra NaN, loang thành đốm đen qua lớp lan sáng và ảnh soi bóng.
 */
const faceted = new THREE.MeshLambertMaterial({ vertexColors: true });
faceted.customProgramCacheKey = () => 'faceted-night';
faceted.onBeforeCompile = (s) => {
  s.uniforms.uGlow = shared.glow;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aNight; varying vec3 vNight;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvNight=aNight;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vNight; uniform float uGlow;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nvec3 lamp=diffuseColor.rgb*vNight*max(uGlow,.07); totalEmissiveRadiance+=lamp/(1.+.85*max(dot(lamp,vec3(.3,.55,.15))-.35,0.));');
};
export const paperMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
paperMaterial.customProgramCacheKey = () => 'faceted-paper';
paperMaterial.onBeforeCompile = (s) => {
  s.uniforms.uGlow = shared.glow;
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vColor.rgb*vec3(1.,.82,.56)*uGlow*1.7;');
};
for (const m of [faceted, paperMaterial]) m.userData.shared = true;

/** Sổ đèn của cả vùng. Không dùng đèn thật: ánh sáng được nướng vào đỉnh và vào bản đồ sáng của mặt đất. */
export class Lamps {
  readonly list: Lamp[] = [];
  add(x: number, y: number, z: number, r: number, power = 1.6, color: Color = '#ffa757', halo = 0) { this.list.push({ x, y, z, r, power, c: new THREE.Color(color), halo }); }
  get halos() { return this.list.filter((l) => l.halo > 0).map((l) => ({ p: new THREE.Vector3(l.x, l.y, l.z), r: l.halo })); }

  /** Nướng ánh đèn vào các khối màu của một nhóm Kit đã hoàn tất. `list` mặc định là mọi đèn trong vùng. */
  bake(root: THREE.Object3D, list: Lamp[] = this.list) {
    const cell = 12, grid = new Map<string, Lamp[]>();
    for (const l of list) for (let i = Math.floor((l.x - l.r) / cell); i <= Math.floor((l.x + l.r) / cell); i++) for (let j = Math.floor((l.z - l.r) / cell); j <= Math.floor((l.z + l.r) / cell); j++) { const k = `${i},${j}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(l); }
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m instanceof THREE.InstancedMesh) return;
      if (m.material === templeMaterial) { m.material = faceted; return; }
      if (m.material === glowMaterial) { m.geometry.computeVertexNormals(); m.material = paperMaterial; return; }
      if (m.material !== solidMaterial) return;
      const g = m.geometry; g.computeVertexNormals();
      const p = g.attributes.position, n = g.attributes.normal, night = new Float32Array(p.count * 3);
      let key = '', near: Lamp[] = [], ci = NaN, cj = NaN;
      for (let v = 0; v < p.count; v++) {
        const x = p.getX(v), y = p.getY(v), z = p.getZ(v), i = Math.floor(x / cell), j = Math.floor(z / cell);
        if (i !== ci || j !== cj) { ci = i; cj = j; key = `${i},${j}`; near = grid.get(key) ?? []; }
        for (const l of near) {
          const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, R2 = l.r * l.r;
          if (d2 > R2) continue;
          const f = (dx * n.getX(v) + dy * n.getY(v) + dz * n.getZ(v)) / Math.sqrt(d2 + 1e-4);
          if (f < -0.15) continue;
          const e = 1 - d2 / R2, a = ((f + 0.15) / 1.15) * e * e * l.power / (1 + (d2 * 9) / R2);
          night[v * 3] += l.c.r * a; night[v * 3 + 1] += l.c.g * a; night[v * 3 + 2] += l.c.b * a;
        }
      }
      g.setAttribute('aNight', new THREE.BufferAttribute(night, 3));
      m.material = faceted;
    });
  }
}

/** Loại mặt đất, vẽ hoa văn ngay trong shader nên cả vùng chỉ tốn một lệnh vẽ. */
export const PAVE = { slab: 0, brick: 1, gravel: 2, grass: 3, asphalt: 4, concrete: 5, wood: 6, block: 7 } as const;
export type Pave = keyof typeof PAVE;

const PATTERN = /* glsl */ `
  float gH(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
  float gN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gH(i),gH(i+vec2(1,0)),f.x),mix(gH(i+vec2(0,1)),gH(i+vec2(1,1)),f.x),f.y); }
  /** Gạch so le cỡ s: trả về (sắc độ từng viên, độ gần mạch). */
  vec2 tiles(vec2 p,vec2 s,float shift,float gap,float px){
    float row=floor(p.y/s.y); vec2 q=vec2(p.x+mod(row,2.)*s.x*shift,p.y), id=floor(q/s), f=fract(q/s)*s; float e=min(min(f.x,s.x-f.x),min(f.y,s.y-f.y));
    float fade=1.-smoothstep(s.y*.12,s.y*.75,px); return vec2(mix(.5,gH(id),fade),(1.-smoothstep(gap*.5,gap*.5+max(px,.006),e))*fade); }
  vec3 paving(float k,vec2 p,float px){
    float big=gN(p*.11)*.6+gN(p*.43+7.)*.4; vec3 c=vec3(.93+.13*big);
    if(k<.5){ vec2 t=tiles(p,vec2(1.1,.55),.5,.016,px); c*=.91+.18*t.x; c*=1.-.3*t.y; }
    else if(k<1.5){ vec2 t=tiles(p,vec2(.42,.21),.5,.014,px); c*=mix(vec3(.93,.9,.88),vec3(1.09,1.03,.98),t.x); c*=1.-.3*t.y; float b=smoothstep(.16+px,.16,abs(mod(p.x,4.2)-2.1)); c*=1.-.13*b; }
    else if(k<2.5){ float f=1.-smoothstep(.03,.2,px); c*=1.+(gN(p*17.)-.5)*.34*f+(gN(p*41.)-.5)*.25*f; }
    else if(k<3.5){ float f=1.-smoothstep(.05,.4,px); c*=mix(vec3(.84,.92,.8),vec3(1.12,1.06,.9),gN(p*.7+3.)); c*=1.+(gN(p*vec2(9.,13.))-.5)*.36*f; }
    else if(k<4.5){ float f=1.-smoothstep(.03,.2,px); c*=1.+(gN(p*26.)-.5)*.2*f; }
    else if(k<5.5){ vec2 t=tiles(p,vec2(2.4,2.4),0.,.03,px); c*=.95+.1*t.x; c*=1.-.3*t.y; }
    else if(k<6.5){ vec2 t=tiles(p.yx,vec2(3.6,.2),.5,.016,px); c*=.82+.34*t.x; c*=1.-.45*t.y; }
    else { vec2 t=tiles(p,vec2(.9,.45),.5,.012,px); c*=.93+.14*t.x; c*=1.-.24*t.y; }
    return c;
  }`;

function groundMaterial(map: THREE.DataTexture, area: Rect) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.customProgramCacheKey = () => 'skytree-ground';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uGlow: shared.glow, tLight: { value: map }, uArea: { value: new THREE.Vector4(area.x0, area.z0, area.x1 - area.x0, area.z1 - area.z0) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKind; varying float vKind; varying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind=aKind; vG=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vKind; varying vec3 vG; uniform float uGlow; uniform sampler2D tLight; uniform vec4 uArea; ${PATTERN}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gpx=max(length(dFdx(vG.xz)),length(dFdy(vG.xz))); diffuseColor.rgb*=paving(floor(vKind+.5),vG.xz,gpx);
        vec4 spill=texture2D(tLight,(vG.xz-uArea.xy)/uArea.zw);
        // Cánh hoa rụng: từng cánh khi gần, một lớp hồng loang khi xa
        float dens=clamp(spill.a*(.35+1.1*gN(vG.xz*.55)),0.,1.); vec2 cq=vG.xz*8.5, id=floor(cq), of=vec2(gH(id),gH(id+7.3))-.5, pf=fract(cq)-.5-of*.55; float an=gH(id+3.1)*6.28; pf=mat2(cos(an),-sin(an),sin(an),cos(an))*pf;
        float one=smoothstep(.33,.24,length(pf*vec2(1.,1.6)))*step(gH(id+1.7),dens), near=1.-smoothstep(.03,.11,gpx);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.93,.58,.68),vec3(.97,.78,.83),gH(id+5.)),mix(dens*.42,one,near)*.95);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*spill.rgb*uGlow;');
  };
  return m;
}

const SIZE = 512;
/**
 * Mặt đất của cả vùng: các mảnh chữ nhật không chồng nhau (tự cắt theo thứ tự khai báo, mảnh sau đè mảnh trước)
 * cộng những mảnh dạng lưới có cao độ. Ánh đèn đêm và thảm cánh hoa nằm trong một tấm bản đồ sáng phủ khu `area`.
 */
export class Ground {
  private flats: (Rect & { k: number; c: THREE.Color | null; y: number })[] = [];
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private kind: number[] = [];
  private light = new Float32Array(SIZE * SIZE * 4);
  constructor(private area: Rect) {}

  /** Mảnh phẳng ở độ cao y; `kind` null là khoét lỗ. */
  rect(kind: Pave | null, x0: number, x1: number, z0: number, z1: number, color: Color = '#ffffff', y = 0) { this.flats.push({ x0, x1, z0, z1, k: kind ? PAVE[kind] : -1, c: kind ? new THREE.Color(color) : null, y }); }

  private vert(x: number, y: number, z: number, n: [number, number, number], c: THREE.Color, k: number) { this.pos.push(x, y, z); this.nor.push(...n); this.col.push(c.r, c.g, c.b); this.kind.push(k); }
  /** Mảnh lưới bước `step` theo hàm độ cao; `paint` trả về màu và loại nền tại từng ô (null để chừa trống). */
  patch(r: Rect, step: number, h: (x: number, z: number) => number, paint: (x: number, z: number) => [Pave, THREE.Color] | null, stepZ = step) {
    const nx = Math.ceil((r.x1 - r.x0) / step), nz = Math.ceil((r.z1 - r.z0) / stepZ), X = (i: number) => r.x0 + ((r.x1 - r.x0) * i) / nx, Z = (j: number) => r.z0 + ((r.z1 - r.z0) * j) / nz;
    const N = (x: number, z: number): [number, number, number] => { const e = 0.4, a = h(x - e, z) - h(x + e, z), b = h(x, z - e) - h(x, z + e), l = Math.hypot(a, 2 * e, b); return [a / l, (2 * e) / l, b / l]; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const p = paint((X(i) + X(i + 1)) / 2, (Z(j) + Z(j + 1)) / 2); if (!p) continue;
      for (const [a, b] of [[0, 1], [1, 1], [1, 0], [0, 1], [1, 0], [0, 0]]) { const x = X(i + a), z = Z(j + b); this.vert(x, h(x, z), z, N(x, z), p[1], PAVE[p[0]]); }
    }
  }

  /** Dải uốn theo một đường khép kín cho bằng cực: `at(a, f)` trả về điểm ở góc a, cỡ f. Dùng cho lối sỏi quanh hồ. */
  ring(at: (a: number, f: number) => [number, number], f0: number, f1: number, y: number, kind: Pave, color: Color, seg = 110) {
    const c = new THREE.Color(color), up: [number, number, number] = [0, 1, 0];
    for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2; for (const [t, f] of [[a, f0], [b, f0], [b, f1], [a, f0], [b, f1], [a, f1]] as const) { const [x, z] = at(t, f); this.vert(x, y, z, up, c, PAVE[kind]); } }
  }
  /** Tấm phẳng lót thêm trên nền lưới, cao hơn nền vài phân. */
  mat(kind: Pave, x0: number, x1: number, z0: number, z1: number, y: number, color: Color) { const c = new THREE.Color(color); for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0], [x0, z1], [x1, z0], [x0, z0]]) this.vert(x, y, z, [0, 1, 0], c, PAVE[kind]); }

  private splat(x: number, z: number, r: number, f: (i: number, w: number) => void) {
    const { area: a } = this, sx = SIZE / (a.x1 - a.x0), sz = SIZE / (a.z1 - a.z0);
    const i0 = Math.max(1, Math.floor((x - r - a.x0) * sx)), i1 = Math.min(SIZE - 2, Math.ceil((x + r - a.x0) * sx)), j0 = Math.max(1, Math.floor((z - r - a.z0) * sz)), j1 = Math.min(SIZE - 2, Math.ceil((z + r - a.z0) * sz));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(a.x0 + (i + 0.5) / sx - x, a.z0 + (j + 0.5) / sz - z) / r; if (d < 1) f((j * SIZE + i) * 4, d); }
  }
  /** Vũng sáng dưới một ngọn đèn cao `y` mét so với nền. */
  glow(l: Lamp, floor = 0) {
    const h = Math.max(0.5, l.y - floor);
    if (h > l.r) return;
    this.splat(l.x, l.z, l.r, (i, d) => { const d2 = (d * l.r) ** 2 + h * h, e = Math.max(0, 1 - d2 / (l.r * l.r)), a = (l.power * e * e * (h / Math.sqrt(d2) + 0.12)) / (1 + (d2 * 9) / (l.r * l.r)); this.light[i] += l.c.r * a; this.light[i + 1] += l.c.g * a; this.light[i + 2] += l.c.b * a; });
  }
  /** Thảm cánh hoa quanh gốc cây. */
  petals(x: number, z: number, r: number, d = 0.7) { this.splat(x, z, r, (i, q) => { this.light[i + 3] = Math.min(1, this.light[i + 3] + d * (1 - q) ** 1.2); }); }

  build(): THREE.Mesh {
    const xs = [...new Set(this.flats.flatMap((f) => [f.x0, f.x1]))].sort((a, b) => a - b), zs = [...new Set(this.flats.flatMap((f) => [f.z0, f.z1]))].sort((a, b) => a - b), up: [number, number, number] = [0, 1, 0];
    for (let j = 0; j < zs.length - 1; j++) {
      const z = (zs[j] + zs[j + 1]) / 2, at = (i: number) => { const x = (xs[i] + xs[i + 1]) / 2; let hit = -1; this.flats.forEach((f, k) => { if (x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1) hit = k; }); return hit; };
      for (let i = 0; i < xs.length - 1;) {
        const f = at(i); let e = i + 1;
        while (e < xs.length - 1 && at(e) === f) e++;
        const q = this.flats[f];
        if (q?.c) for (const [x, w] of [[xs[i], zs[j + 1]], [xs[e], zs[j + 1]], [xs[e], zs[j]], [xs[i], zs[j + 1]], [xs[e], zs[j]], [xs[i], zs[j]]]) this.vert(x, q.y, w, up, q.c, q.k);
        i = e;
      }
    }
    const g = new THREE.BufferGeometry(), F = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n), half = new Uint16Array(this.light.length);
    g.setAttribute('position', F(this.pos, 3)); g.setAttribute('normal', F(this.nor, 3)); g.setAttribute('color', F(this.col, 3)); g.setAttribute('aKind', F(this.kind, 1));
    for (let i = 0; i < half.length; i++) half[i] = this.light[i] ? THREE.DataUtils.toHalfFloat(this.light[i]) : 0;
    const map = new THREE.DataTexture(half, SIZE, SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
    map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
    const m = new THREE.Mesh(g, groundMaterial(map, this.area));
    m.receiveShadow = true; m.name = 'ground';
    m.layers.set(DETAIL_LAYER);
    return m;
  }
}

/** Tán hoa được đèn lồng bên dưới hắt sáng về đêm. Trả về màu để vùng đổi theo ánh tháp nếu muốn. */
export function lampLitBlossom(flora: Flora, color: Color, power = 1, sway = 1): THREE.Color {
  const m = flora.leafMaterial(sway), tint = new THREE.Color(color).multiplyScalar(power), base = m.onBeforeCompile;
  m.customProgramCacheKey = () => `windy-lamplit:${sway}`;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.uniforms.uGlow = shared.glow; s.uniforms.uLampTint = { value: tint };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLow;').replace('#include <project_vertex>', 'vLow=smoothstep(6.6,2.4,position.y);\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLow; uniform float uGlow; uniform vec3 uLampTint;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*(uLampTint*uGlow*(.16+.84*vLow*vLow)+vec3(.15,.05,.085)*(1.-uGlow*.85));');
  };
  return tint;
}

let bark: THREE.MeshLambertMaterial | null = null;
/** Thân cây bắt ánh đèn thấp về đêm, để không thành bóng đen trước đèn lồng. */
export function lampLitTrunks(root: THREE.Object3D) {
  if (!bark) {
    bark = solidMaterial.clone(); bark.flatShading = false; bark.userData = { shared: true };
    bark.customProgramCacheKey = () => 'bark-lamplit';
    bark.onBeforeCompile = (s) => {
      s.uniforms.uGlow = shared.glow;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <project_vertex>', 'vUp=position.y;\n#include <project_vertex>');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp; uniform float uGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.47,.3)*uGlow*(.16+.95*exp(-pow((vUp-2.6)/1.3,2.)))*(.25+.75*smoothstep(-.7,.8,normal.x*.8+normal.y*.6));');
    };
  }
  root.traverse((o) => { if (o instanceof THREE.InstancedMesh && o.material === solidMaterial) o.material = bark!; });
}

