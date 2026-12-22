import * as THREE from 'three';
import { noise2, rng, smooth } from '../../core/math';
import { DETAIL_LAYER } from '../../render/quality';
import { canvasTexture, shared } from '../kit';
import { type TreeSpot } from '../nature';
import type { Sky } from '../sky';
import { AXIS, GLEN, PIT, POND, RISE, STEPS, STREET, height, inCourt, inPit, onRoad, pathDist, pondDist, streamDist } from './tower-layout';

type Fn = (x: number, z: number) => number;
const C = (h: string) => new THREE.Color(h);

/** Lưới không đều: thưa ở xa, dày quanh ao, có đường kẻ trùng mép đường và hầm để cắt gọn. */
function lines(a: number, b: number, step: number, fine: [number, number, number][], snap: number[]): number[] {
  const out = new Set<number>(snap.filter((v) => v > a && v < b));
  for (let v = a; v < b; v += step) out.add(+v.toFixed(2));
  out.add(b);
  for (const [p, q, s] of fine) for (let v = p; v <= q; v += s) out.add(+v.toFixed(2));
  const sorted = [...out].sort((p, q) => p - q), keep: number[] = [];
  for (const v of sorted) { const last = keep[keep.length - 1]; if (keep.length && v - last < 0.55) { if (snap.includes(v) && !snap.includes(last)) keep[keep.length - 1] = v; else if (!snap.includes(v)) continue; else keep.push(v); } else keep.push(v); }
  return keep;
}

const TONE = { grassA: C('#86ab58'), grassB: C('#a3c169'), gravel: C('#d8cdb9'), gravelB: C('#c8bca6'), earth: C('#b9a487'), city: C('#a19e95'), mud: C('#7b7a5e'), moss: C('#7a9a52'), mossB: C('#95b45c'), silt: C('#6f7358') };
function tone(x: number, z: number, c: THREE.Color) {
  const n = noise2(x * 0.09, z * 0.09), n2 = noise2(x * 0.31 + 9, z * 0.31), T = TONE, d = streamDist(x, z);
  if (z > 168 || x < -59 || x > 125 || z < -228) return c.copy(T.city);
  if (inCourt(x, z)) return c.copy(T.gravel).lerp(T.gravelB, n2 * 0.55 + 0.25 * n);
  if (d < 90) return c.copy(T.moss).lerp(T.mossB, n2).lerp(T.earth, 0.5 * smooth(0.6, -0.2, pathDist(x, z)) + 0.3 * smooth(0.55, 0.85, n)).lerp(T.silt, smooth(2.6, 1.5, d));
  if (z < -72 && (x < GLEN.x0 || x > 112)) c.copy(T.grassA).lerp(T.moss, n);
  else if (z < -72) c.copy(T.gravelB).lerp(T.grassA, Math.min(1, smooth(30, 48, Math.abs(x - AXIS)) * smooth(-130, -150, z) + smooth(-172, -186, z)));
  else c.copy(T.grassA).lerp(T.grassB, n).lerp(T.moss, 0.35 * n2);
  if (z < 14 && z > -56) c.lerp(T.earth, 0.55 * smooth(1.6, -0.2, pathDist(x, z)));
  return c.lerp(T.mud, 0.85 * smooth(1.12, 1.0, pondDist(x, z)));
}
const soil: Fn = (x, z) => height(x, z) + 0.02 - (onRoad(x, z, -0.05) ? 0.4 : 0) - (Math.abs(x - STEPS.x) < STEPS.w / 2 + 0.1 && z < STEPS.z0 + 0.1 && z > STEPS.z1 - 0.1 ? 0.5 : 0);
let speck: THREE.Texture | null = null;
/** Hạt lấm tấm cho cỏ, sỏi, đất. */
const grain = () => {
  if (speck) return speck;
  const r = rng(5); speck = canvasTexture(256, 256, (k) => {
    k.fillStyle = '#f2f2f2'; k.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1500; i++) { const v = Math.round(200 + r() * 55); k.fillStyle = `rgba(${v},${v},${v},.65)`; k.beginPath(); k.ellipse(r() * 256, r() * 256, 1 + r() * 2.4, 0.8 + r() * 1.6, r() * 3, 0, 7); k.fill(); }
  });
  speck.wrapS = speck.wrapT = THREE.RepeatWrapping; speck.anisotropy = 8; speck.userData.shared = true;
  return speck;
};
function field(xs: number[], zs: number[], skip: (x: number, z: number) => boolean, name: string): THREE.Mesh {
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], c = new THREE.Color(), W = xs.length;
  zs.forEach((z, j) => xs.forEach((x, i) => {
    pos.push(x, soil(x, z), z); uv.push(x / 5, z / 5); tone(x, z, c); col.push(c.r, c.g, c.b);
    if (i + 1 >= W || j + 1 >= zs.length || skip((x + xs[i + 1]) / 2, (z + zs[j + 1]) / 2)) return;
    const k = j * W + i; idx.push(k, k + W, k + 1, k + 1, k + W, k + W + 1);
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, map: grain() }));
  m.material.userData.keep = true; m.receiveShadow = true; m.name = name;
  return m;
}
/** Mặt đất toàn vùng. */
export function land(): THREE.Mesh {
  const edge = [-58.4, -45.62, 45.6, 46.35, 57.65, 111.62, 124.4, PIT.x0 - 0.15, PIT.x1 + 0.15, GLEN.x0, GLEN.x1];
  const xs = lines(-68, 160, 5, [[POND.x - 26, POND.x + 26, 1.6]], [...edge, STEPS.x - 3, STEPS.x + 3]);
  const zs = lines(-236, 262, 5, [[POND.z - 14, POND.z + 15, 1.6], [-57, -43, 1.6]], [152, 168.1, 182, STREET.z1, -61.62, -74.4, PIT.top - 0.15, PIT.end + 0.15, GLEN.z0, GLEN.z1]);
  return field(xs, zs, (x, z) => inPit(x, z, 0.1) || (z > 186 && Math.abs(x - AXIS) > 26) || (x > GLEN.x0 && x < GLEN.x1 && z > GLEN.z0 && z < GLEN.z1), 'dat');
}
/** Nền khe phong, lưới dày hơn để bờ suối cong mượt. */
export function glenLand(): THREE.Mesh {
  const cut = (a: number, b: number, step: number) => { const n = Math.round((b - a) / step); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
  return field(cut(GLEN.x0, GLEN.x1, 1.15), cut(GLEN.z0, GLEN.z1, 1.25), () => false, 'dat-khe');
}

export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** Kiểu lát: phiến đá chùa so le, hay đá hoa cương ô vuông có băng sẫm ở quảng trường. */
type Paving = 'temple' | 'plaza';
const paving = (kind: Paving) => {
  const r = rng(kind === 'temple' ? 31 : 53), t = canvasTexture(1024, 1024, (c, w) => {
    if (kind === 'temple') {
      c.fillStyle = '#a89d8b'; c.fillRect(0, 0, w, w);
      const rows = 6, h = w / rows;
      for (let j = 0; j < rows; j++) for (let x = -((j % 2) * h * 0.8); x < w;) {
        const L = h * 1.6, v = 0.9 + r() * 0.14;
        c.fillStyle = `rgb(${Math.round(205 * v)},${Math.round(196 * v)},${Math.round(180 * v)})`;
        for (const o of [0, w]) { c.beginPath(); c.roundRect(x + 3 + o - (x + L > w + 1 ? w : 0), j * h + 3, L - 6, h - 6, 7); c.fill(); }
        c.beginPath(); c.roundRect(x + 3, j * h + 3, L - 6, h - 6, 7); c.fill(); x += L;
      }
    } else {
      const n = 8, s = w / n;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const band = i === 0 || j === 0, v = 0.94 + r() * 0.1, b = band ? [168, 142, 124] : (i + j) % 2 ? [208, 199, 184] : [199, 188, 172];
        c.fillStyle = `rgb(${b.map((q) => Math.round(q * v)).join()})`; c.fillRect(i * s, j * s, s, s);
        c.strokeStyle = 'rgba(96,84,74,.42)'; c.lineWidth = 3; c.strokeRect(i * s, j * s, s, s);
      }
    }
    for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '84,72,62' : '255,250,240'},.10)`; c.fillRect(r() * w, r() * w, 2 + r() * 3, 2 + r() * 2); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16;
  return t;
};
/** Mặt sân lát đá: mỗi hình chữ nhật một tấm phẳng, gộp chung một mesh. `size` là số mét mỗi vòng lặp hoạ tiết. */
export function paved(kind: Paving, rects: (Rect & { y: number })[], size: number): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (const q of rects) {
    const k = pos.length / 3;
    for (const [x, z] of [[q.x0, q.z0], [q.x0, q.z1], [q.x1, q.z1], [q.x1, q.z0]]) { pos.push(x, q.y, z); uv.push(x / size, z / size); }
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: paving(kind) }));
  m.material.userData.keep = true; m.receiveShadow = true; m.name = `lat-${kind}`;
  return m;
}

// ——— Cánh hoa đã rụng ———
const MAP = { x0: -68, z0: -236, w: 202, h: 498, k: 2.5 };
export interface Glow { x: number; z: number; r: number; power?: number }
/** Bản đồ nhìn từ trên xuống. Đỏ: mật độ cánh hoa, dày dưới tán, thưa dần, thêm những vệt gió dồn. Lục: vũng sáng của đèn vườn. Lam: mảng rêu trong sân sỏi. */
export function petalMap(trees: TreeSpot[], lights: Glow[], moss: Glow[]): THREE.Texture {
  const cv = document.createElement('canvas'); cv.width = Math.round(MAP.w * MAP.k); cv.height = Math.round(MAP.h * MAP.k);
  const c = cv.getContext('2d')!, r = rng(29); c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'lighter';
  const blob = (x: number, z: number, R: number, v: number, sx = 1, ch: 0 | 1 | 2 = 0) => {
    const col = (k: number) => `rgba(${[0, 1, 2].map((q) => (q === ch ? Math.round(v * k) : 0)).join()},1)`;
    c.save(); c.translate((x - MAP.x0) * MAP.k, (z - MAP.z0) * MAP.k); if (sx !== 1) { c.rotate(r() * 0.8 - 0.4); c.scale(sx, 1); }
    const g = c.createRadialGradient(0, 0, 0, 0, 0, R * MAP.k); for (const [t, k] of ch ? (ch === 1 ? [[0, 1], [0.25, 0.72], [0.5, 0.33], [0.75, 0.09], [1, 0]] : [[0, 1], [0.4, 0.85], [1, 0]]) : [[0, 1], [0.45, 0.62], [1, 0]]) g.addColorStop(t, col(k));
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, R * MAP.k, 0, 7); c.fill(); c.restore();
  };
  for (const t of trees) { blob(t.x, t.z, 4.6 * t.s, 92); blob(t.x + 1.2, t.z + 0.6, 8.5 * t.s, 40); for (let i = 0; i < 4; i++) blob(t.x + (r() - 0.3) * 15, t.z + (r() - 0.5) * 15, 1.4 + r() * 2.2, 34, 1.8 + r()); }
  for (const l of lights) blob(l.x, l.z, l.r, 220 * (l.power ?? 1), 1, 1);
  for (const l of moss) blob(l.x, l.z, l.r, 230, 1, 2);
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  return t;
}
/** Sắc cỏ lúc chạng vạng: nắng cam nhân với lục ra màu bùn, nên cỏ được pha mát lại, chỉ chỗ nắng chạm mới ửng hồng. Dùng cho đất và cả búi cỏ. */
export const DUSK_GRASS = 'float leafy=smoothstep(.02,.12,diffuseColor.g-diffuseColor.r), dk=uGlow*(1.-uNightK)*leafy; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(diffuseColor.r*.60,diffuseColor.g*1.10+.012,diffuseColor.b*1.4+diffuseColor.g*.16),dk);';
/**
 * Rắc cánh hoa, vũng sáng đèn vườn và sắc cỏ chạng vạng lên một mặt đất bất kỳ: cánh rõ từng chiếc khi gần, tan thành sắc hồng khi xa.
 * `rake`: ô vườn khô nhỏ có vệt cào; `gravel`: sân sỏi mịn có dấu chân.
 */
export function strew(mesh: THREE.Mesh, map: THREE.Texture, sky: Sky, o: { rake?: Rect; gravel?: boolean } = {}): THREE.Mesh {
  const m = mesh.material as THREE.MeshLambertMaterial, { rake, gravel = false } = o;
  m.customProgramCacheKey = () => `canhhoa:${!!rake}:${gravel}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uPetalMap: { value: map }, uBox: { value: new THREE.Vector4(MAP.x0, MAP.z0, MAP.w, MAP.h) }, uGlow: shared.glow, uNightK: sky.colors.night });
    if (rake) s.uniforms.uRake = { value: new THREE.Vector4(rake.x0, rake.z0, rake.x1, rake.z1) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPz;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPz=(modelMatrix*vec4(position,1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vPz; uniform sampler2D uPetalMap; uniform vec4 uBox${rake ? ',uRake' : ''}; uniform float uGlow,uNightK; float lampK=0.;
      float ph(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(ph(i),ph(i+vec2(1,0)),f.x),mix(ph(i+vec2(0,1)),ph(i+vec2(1,1)),f.x),f.y); }
      vec2 petal(vec2 p,float dens){ vec2 id=floor(p),o=vec2(ph(id),ph(id+7.3))-.5,f=fract(p)-.5-o*.5; float a=ph(id+3.1)*6.28; f=mat2(cos(a),-sin(a),sin(a),cos(a))*f; return vec2(smoothstep(.34,.25,length(f*vec2(1.,1.65)))*step(ph(id+1.7),dens),ph(id+5.)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float vd=length(vViewPosition); ${DUSK_GRASS}
        ${gravel ? `if(vPz.y>62.&&vPz.x<34.){ // sỏi mịn: hạt nhỏ khi gần, vệt chân người và mảng ẩm loang khi xa
          float gn=(vn(vPz*26.)+vn(vPz*61.))*.5; diffuseColor.rgb*=1.+(gn-.5)*.34*smoothstep(16.,3.,vd); diffuseColor.rgb*=.93+.13*vn(vPz*.23+3.)+.05*vn(vPz*vec2(1.1,.7));
          vec2 q=vPz*vec2(1.5,1.15), id=floor(q), f=fract(q)-.5; float ft=smoothstep(.13,.07,length((mat2(.94,-.34,.34,.94)*f-(vec2(ph(id),ph(id+4.))-.5)*.4)*vec2(1.7,1.)))*step(.74,ph(id+9.)); diffuseColor.rgb*=1.-ft*.075*smoothstep(20.,6.,vd);
          float ms=smoothstep(.40,.56,texture2D(uPetalMap,(vPz-uBox.xy)/uBox.zw).b+(vn(vPz*1.7)-.5)*.30+(vn(vPz*6.)-.5)*.12); vec3 mc=mix(vec3(.17,.29,.075),vec3(.33,.45,.13),vn(vPz*3.1)*.7+vn(vPz*17.)*.3); mc=mix(mc,vec3(mc.r*.62,mc.g*.95,mc.b*1.6+.03),uGlow*(1.-uNightK)); diffuseColor.rgb=mix(diffuseColor.rgb,mc,ms); }` : ''}
        ${rake ? `vec2 rk=step(uRake.xy,vPz)*step(vPz,uRake.zw); vec2 rc=(uRake.xy+uRake.zw)*.5; float ln=(vPz.y+sin(vPz.x*.9)*.16)*4.4, wv=abs(fract(ln)-.5)*2.; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.77,.70)*(1.-smoothstep(46.,8.,vd)*(.30*smoothstep(.5,1.,wv)-.05)),rk.x*rk.y);` : ''}
        vec4 mp=texture2D(uPetalMap,(vPz-uBox.xy)/uBox.zw); float dens=mp.r, near=smoothstep(26.,9.,vd); lampK=mp.g;
        vec2 a=petal(vPz*8.5,dens*1.15), b=petal(mat2(.8,-.6,.6,.8)*vPz*6.3+3.7,dens*.8); float k=max(a.x,b.x);
        vec3 pc=mix(vec3(.93,.46,.58),vec3(1.,.80,.85),a.x>b.x?a.y:b.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,pc,mix(dens*.62,k*.94,near)); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=(diffuseColor.rgb*vec3(1.35,.72,.30)+vec3(.030,.013,.003))*lampK*uGlow*uGlow;');
  };
  return mesh;
}

/** Mặt nhựa còn ẩm sau mưa: soi vệt cam của tháp và sắc biển hiệu, tính thẳng từ tia phản xạ nên không tốn lượt vẽ. */
export function wetRoad(q: Rect, y: number, tower: { x: number; y: number; z: number }): THREE.Mesh {
  const w = q.x1 - q.x0, d = q.z1 - q.z0, m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uGlow: shared.glow, uT: { value: new THREE.Vector3(tower.x, tower.y, tower.z) }, uEdge: { value: new THREE.Vector4(q.x0, q.x1, q.z0, q.z1) } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */ `varying vec3 vW; uniform vec3 uT; uniform vec4 uEdge; uniform float uGlow;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float wide(float y){ return 44.*exp(-y/96.)+1.5; }
      void main(){
        vec3 v=vW-cameraPosition; float far=length(v); v/=far; if(v.z>-.05){ discard; }
        vec2 g=vec2((n(vW.xz*vec2(5.,2.4))+n(vW.xz*vec2(13.,6.)))*.5-.5,(n(vW.xz*vec2(4.1,2.3)+7.)+n(vW.xz*vec2(11.,5.)+3.))*.5-.5); vec3 nn=normalize(vec3(g.x*.07,1.,g.y*.15/(1.+far*.05))); vec3 r=reflect(v,nn); r.y=max(abs(r.y),.03); // càng xa gợn càng phẳng, và tia soi không bao giờ chúi xuống dưới mặt đường
        float t=(uT.z-vW.z)/min(r.z,-.02), x=abs(vW.x+r.x*t-uT.x), y=vW.y+r.y*t-uT.y, W=wide(max(y,0.));
        float hit=smoothstep(W*1.5+5.,W*.5,x)*smoothstep(-2.,14.,y)*smoothstep(330.,120.,y); vec3 c=mix(vec3(1.,.34,.07),vec3(1.,.62,.26),smoothstep(100.,132.,y)*smoothstep(170.,136.,y));
        // Hai dãy biển hiệu hắt xuống mép đường
        float side=vW.x<uT.x?-1.:1., s=abs(vW.x+r.x*6.-uT.x), zz=vW.z+r.z*8.; float cell=floor(zz/7.); vec3 neon=mix(vec3(1.,.42,.16),mix(vec3(.9,.16,.2),vec3(.35,.55,1.),h(vec2(cell,side))),step(.45,h(vec2(cell+3.,side)))); float nb=smoothstep(1.2,3.4,s)*smoothstep(0.,.35,fract(zz/7.))*smoothstep(1.,.65,fract(zz/7.));
        float fr=.05+.95*pow(1.-max(dot(-v,nn),0.),4.5), pud=.45+.75*smoothstep(.35,.7,n(vW.xz*vec2(.5,.22))), e=smoothstep(0.,.4,vW.x-uEdge.x)*smoothstep(0.,.4,uEdge.y-vW.x)*smoothstep(0.,4.,vW.z-uEdge.z)*smoothstep(0.,4.,uEdge.w-vW.z);
        gl_FragColor=vec4((c*hit*.85+neon*nb*.16)*fr*pud*e*uGlow*uGlow*1.5,1.); }`,
  }));
  m.position.set((q.x0 + q.x1) / 2, y, (q.z0 + q.z1) / 2); m.renderOrder = 2; m.name = 'duong-uot'; m.layers.set(DETAIL_LAYER);
  return m;
}

export const PLAZA_Y = RISE + 0.18;
