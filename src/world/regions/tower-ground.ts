import * as THREE from 'three';
import { noise2, rng, smooth } from '../../core/math';
import { DETAIL_LAYER } from '../../render/quality';
import { canvasTexture, shared } from '../kit';
import { type TreeSpot } from '../nature';
import { AXIS, PIT, POND, RISE, STEPS, STREET, height, inCourt, inPit, onRoad, pathDist, pondDist } from './tower-layout';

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

/** Mặt đất toàn vùng. */
export function land(): THREE.Mesh {
  const edge = [-58.4, -45.62, 45.6, 46.35, 57.65, 111.62, 124.4, PIT.x0 - 0.15, PIT.x1 + 0.15];
  const xs = lines(-68, 134, 5, [[POND.x - 26, POND.x + 26, 1.6]], [...edge, STEPS.x - 3, STEPS.x + 3]);
  const zs = lines(-236, 262, 5, [[POND.z - 14, POND.z + 15, 1.6], [-57, -43, 1.6]], [152, 168.1, 182, STREET.z1, -61.62, -74.4, PIT.top - 0.15, PIT.end + 0.15]);
  const grassA = C('#8aac58'), grassB = C('#a6c069'), gravel = C('#d8cdb9'), gravelB = C('#c8bca6'), earth = C('#b9a487'), city = C('#a19e95'), mud = C('#7b7a5e'), moss = C('#7f9a55');
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], c = new THREE.Color();
  const W = xs.length;
  const soil: Fn = (x, z) => {
    let y = height(x, z);
    if (onRoad(x, z, -0.05)) y -= 0.4;
    if (Math.abs(x - STEPS.x) < STEPS.w / 2 + 0.1 && z < STEPS.z0 + 0.1 && z > STEPS.z1 - 0.1) y -= 0.5;
    return y + 0.02;
  };
  zs.forEach((z, j) => xs.forEach((x, i) => {
    pos.push(x, soil(x, z), z); uv.push(x / 5, z / 5);
    const n = noise2(x * 0.09, z * 0.09), n2 = noise2(x * 0.31 + 9, z * 0.31);
    const temple = inCourt(x, z);
    if (z > 168 || x < -59 || x > 125 || z < -228) c.copy(city);
    else if (temple) c.copy(gravel).lerp(gravelB, n2 * 0.7).lerp(moss, 0.12 * n);
    else if (z < -72) c.copy(gravelB).lerp(grassA, Math.min(1, smooth(30, 48, Math.abs(x - AXIS)) * smooth(-130, -150, z) + smooth(-172, -186, z)));
    else { c.copy(grassA).lerp(grassB, n); c.lerp(moss, 0.35 * n2); }
    if (z < 14 && z > -56) c.lerp(earth, 0.55 * smooth(1.6, -0.2, pathDist(x, z)));
    c.lerp(mud, 0.85 * smooth(1.12, 1.0, pondDist(x, z)));
    col.push(c.r, c.g, c.b);
    if (i + 1 >= W || j + 1 >= zs.length) return;
    const mx = (x + xs[i + 1]) / 2, mz = (z + zs[j + 1]) / 2;
    if (inPit(mx, mz, 0.1) || (mz > 186 && Math.abs(mx - AXIS) > 26)) return;
    const k = j * W + i; idx.push(k, k + W, k + 1, k + 1, k + W, k + W + 1);
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const r = rng(5), map = canvasTexture(256, 256, (k) => {
    k.fillStyle = '#f2f2f2'; k.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1500; i++) { const v = Math.round(200 + r() * 55); k.fillStyle = `rgba(${v},${v},${v},.65)`; k.beginPath(); k.ellipse(r() * 256, r() * 256, 1 + r() * 2.4, 0.8 + r() * 1.6, r() * 3, 0, 7); k.fill(); }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, map }));
  m.receiveShadow = true; m.name = 'dat';
  return m;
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
  m.receiveShadow = true; m.name = `lat-${kind}`;
  return m;
}

// ——— Cánh hoa đã rụng ———
const MAP = { x0: -68, z0: -236, w: 202, h: 498, k: 2.5 };
/** Bản đồ mật độ cánh hoa nhìn từ trên xuống: dày dưới tán, thưa dần, thêm những vệt gió dồn. */
export function petalMap(trees: TreeSpot[]): THREE.Texture {
  const cv = document.createElement('canvas'); cv.width = Math.round(MAP.w * MAP.k); cv.height = Math.round(MAP.h * MAP.k);
  const c = cv.getContext('2d')!, r = rng(29); c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'lighter';
  const blob = (x: number, z: number, R: number, v: number, sx = 1) => { c.save(); c.translate((x - MAP.x0) * MAP.k, (z - MAP.z0) * MAP.k); c.rotate(r() * 0.8 - 0.4); c.scale(sx, 1); const g = c.createRadialGradient(0, 0, 0, 0, 0, R * MAP.k); g.addColorStop(0, `rgba(${v},0,0,1)`); g.addColorStop(0.45, `rgba(${Math.round(v * 0.62)},0,0,1)`); g.addColorStop(1, 'rgba(0,0,0,1)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R * MAP.k, 0, 7); c.fill(); c.restore(); };
  for (const t of trees) { blob(t.x, t.z, 5.4 * t.s, 78); blob(t.x + 1.2, t.z + 0.6, 8.5 * t.s, 34); for (let i = 0; i < 3; i++) blob(t.x + (r() - 0.3) * 14, t.z + (r() - 0.5) * 14, 1.4 + r() * 2, 26, 1.8 + r()); }
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  return t;
}
/** Rắc cánh hoa (và vệt chổi quét sỏi trong sân chùa) lên một mặt đất bất kỳ: cánh rõ từng chiếc khi gần, tan thành sắc hồng khi xa. */
export function strew(mesh: THREE.Mesh, map: THREE.Texture, rake?: Rect): THREE.Mesh {
  const m = mesh.material as THREE.MeshLambertMaterial;
  m.customProgramCacheKey = () => `canhhoa:${!!rake}`;
  m.onBeforeCompile = (s) => {
    s.uniforms.uPetalMap = { value: map }; s.uniforms.uBox = { value: new THREE.Vector4(MAP.x0, MAP.z0, MAP.w, MAP.h) };
    if (rake) s.uniforms.uRake = { value: new THREE.Vector4(rake.x0, rake.z0, rake.x1, rake.z1) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPz;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPz=(modelMatrix*vec4(position,1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vPz; uniform sampler2D uPetalMap; uniform vec4 uBox${rake ? ',uRake' : ''};
      float ph(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      vec2 petal(vec2 p,float dens){ vec2 id=floor(p),o=vec2(ph(id),ph(id+7.3))-.5,f=fract(p)-.5-o*.5; float a=ph(id+3.1)*6.28; f=mat2(cos(a),-sin(a),sin(a),cos(a))*f; return vec2(smoothstep(.34,.25,length(f*vec2(1.,1.65)))*step(ph(id+1.7),dens),ph(id+5.)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float vd=length(vViewPosition);
        ${rake ? `vec2 rk=smoothstep(uRake.xy,uRake.xy+2.5,vPz)*smoothstep(uRake.zw,uRake.zw-2.5,vPz); float ln=(vPz.y+sin(vPz.x*.21)*.9+sin(vPz.x*.063+1.)*1.7)*3.1, wv=abs(fract(ln)-.5)*2.; diffuseColor.rgb*=1.-rk.x*rk.y*smoothstep(46.,10.,vd)*(.26*smoothstep(.55,1.,wv)-.07*smoothstep(.45,.0,wv));` : ''}
        float dens=texture2D(uPetalMap,(vPz-uBox.xy)/uBox.zw).r, near=smoothstep(26.,9.,vd);
        vec2 a=petal(vPz*8.5,dens*1.15), b=petal(mat2(.8,-.6,.6,.8)*vPz*6.3+3.7,dens*.8); float k=max(a.x,b.x);
        vec3 pc=mix(vec3(.93,.46,.58),vec3(1.,.80,.85),a.x>b.x?a.y:b.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,pc,mix(dens*.62,k*.94,near)); }`);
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
        vec3 v=normalize(vW-cameraPosition); if(v.z>-.05){ discard; }
        vec2 g=vec2((n(vW.xz*vec2(5.,2.4))+n(vW.xz*vec2(13.,6.)))*.5-.5,(n(vW.xz*vec2(4.1,2.3)+7.)+n(vW.xz*vec2(11.,5.)+3.))*.5-.5); vec3 nn=normalize(vec3(g.x*.07,1.,g.y*.15)); vec3 r=reflect(v,nn);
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
