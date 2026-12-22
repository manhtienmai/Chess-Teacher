import * as THREE from 'three';
import { clamp, lerp, rng } from '../../core/math';
import { canvasTexture, shared } from '../kit';
import { V, type Blob } from '../nature';
import type { Sky } from '../sky';

/*
 * Lá và hoa của vùng hồ.
 *
 * `canopy`: tán cây gần. Mỗi tấm hoa luôn quay mặt về ống kính nên không bao giờ thấy cạnh mỏng, thu nhỏ êm về không
 * khi chắn giữa ống kính và nhân vật, còn ở điểm ngắm và trong phim thì giữ nguyên trọn vẹn.
 * `standee`: cây ở xa. Mỗi cây một tấm vẽ sẵn như nét khắc gỗ, bắt nắng theo khối tròn, chỉ tốn hai tam giác.
 */
type RGB = [number, number, number];

/** Vén lá trước ống kính: vị trí nhân vật, và mức vén (0 ở những khung hình đã sắp đặt sẵn). */
export const veil = { uMan: { value: new THREE.Vector3() }, uClear: { value: 0 } };

// ——— Ảnh chùm hoa, lá, kim ———
type Pen = CanvasRenderingContext2D;
const grey = (v: number, warm = 0) => { const g = clamp(v, 0, 1) * 255; return `rgb(${Math.round(g)},${Math.round(g * (1 - warm))},${Math.round(g * (1 - warm * 0.72))})`; };
/** Vẽ `n` cụm tròn chồng nhau trên một tấm vuông: cụm sau sẫm, cụm trước sáng. Viền lởm chởm để không ai nhận ra hình tấm ảnh. */
function clumps(S: number, seed: number, n: number, R: number, fill: (x: number, y: number, R: number, depth: number, r: () => number) => void) {
  const r = rng(seed), list = Array.from({ length: n }, (_, i) => { const a = i * 2.39996 + r() * 1.5, lobe = 0.8 + 0.2 * Math.sin(a * 3 + 0.7) + 0.12 * Math.sin(a * 7), d = Math.sqrt((i + 0.4) / n) * S * 0.41 * lobe * (0.82 + r() * 0.24), k = d / (S * 0.41); return { x: S / 2 + Math.cos(a) * d, y: S / 2 + Math.sin(a) * d, z: r(), k: 1.15 - 0.5 * k * k }; }).sort((p, q) => p.z - q.z);
  list.forEach((p, i) => fill(p.x, p.y, R * S * p.k * (0.8 + r() * 0.4), i / (n - 1), r));
}
function flower(c: Pen, x: number, y: number, R: number, tone: number, r: () => number) {
  c.save(); c.translate(x, y); c.rotate(r() * 6.28); c.scale(1, 0.7 + r() * 0.3);
  c.fillStyle = 'rgba(190,112,134,.26)'; c.beginPath(); c.arc(R * 0.06, R * 0.14, R * 0.94, 0, 7); c.fill(); // bóng mềm dưới mỗi bông, để các bông tách khỏi nhau
  for (let i = 0; i < 5; i++) {
    c.rotate(Math.PI * 0.4);
    const f = c.createLinearGradient(0, 0, 0, -R); f.addColorStop(0, grey(tone * 0.97, 0.2)); f.addColorStop(0.5, grey(tone, 0.05)); f.addColorStop(1, grey(tone * 1.02, 0.008));
    c.fillStyle = f; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-R * 0.66, -R * 0.3, -R * 0.56, -R * 0.96, -R * 0.12, -R); c.lineTo(0, -R * 0.84); c.lineTo(R * 0.12, -R); c.bezierCurveTo(R * 0.56, -R * 0.96, R * 0.66, -R * 0.3, 0, 0); c.fill();
  }
  c.fillStyle = 'rgba(214,124,146,.42)'; c.beginPath(); c.arc(0, 0, R * 0.1, 0, 7); c.fill();
  c.restore();
}
/** Chùm anh đào: vài chục búp tròn, mỗi búp mươi bông năm cánh. Khe giữa các búp ngả hồng đậm chứ không xám. */
export const blossomSheet = (px: number) => canvasTexture(px, px, (c, S) => clumps(S, 71, 34, 0.09, (x, y, R, depth, r) => {
  c.fillStyle = grey(0.86 + depth * 0.07, 0.1); c.beginPath(); c.arc(x, y, R * 0.8, 0, 7); c.fill();
  for (let i = 0; i < 12; i++) { const a = r() * 6.28, d = Math.sqrt(i / 12) * R, up = -Math.sin(a) * (d / R); flower(c, x + Math.cos(a) * d, y + Math.sin(a) * d, S * (0.026 + r() * 0.008), 0.87 + depth * 0.1 + up * 0.04, r); }
}));
/** Chùm lá nhỏ có gân, xếp lớp. */
export const leafSheet = (px: number) => canvasTexture(px, px, (c, S) => clumps(S, 23, 24, 0.105, (x, y, R, depth, r) => {
  c.fillStyle = grey(0.55 + depth * 0.14); c.beginPath(); c.arc(x, y, R * 0.8, 0, 7); c.fill();
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * R, L = S * (0.022 + r() * 0.011), up = -Math.sin(a) * (d / R), v = 0.74 + depth * 0.17 + up * 0.08 + (r() - 0.5) * 0.12;
    c.save(); c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d); c.rotate(a + (r() - 0.5) * 2);
    c.fillStyle = grey(v); c.beginPath(); c.moveTo(-L, 0); c.quadraticCurveTo(-L * 0.1, -L * 0.75, L, 0); c.quadraticCurveTo(-L * 0.1, L * 0.75, -L, 0); c.fill();
    c.strokeStyle = grey(v * 0.86); c.lineWidth = S * 0.0022; c.beginPath(); c.moveTo(-L, 0); c.lineTo(L * 0.8, 0); c.stroke(); c.restore();
  }
}));
/** Chùm lá kim mịn, sợi nào cũng hơi rủ xuống nên không thành hình ngôi sao. */
export const needleSheet = (px: number) => canvasTexture(px, px, (c, S) => clumps(S, 41, 40, 0.085, (x, y, R, depth, r) => {
  c.fillStyle = grey(0.5 + depth * 0.12); c.beginPath(); c.ellipse(x, y, R * 0.85, R * 0.6, 0, 0, 7); c.fill(); c.lineCap = 'round';
  for (let i = 0; i < 70; i++) { const u = r() * 2 - 1, a = 1.57 - u * 1.25 + (r() - 0.5) * 0.7, L = R * (0.35 + r() * 0.5), px_ = x + u * R * 0.95, py = y - R * 0.45 + r() * R * 0.8, v = 0.62 + depth * 0.24 - ((py - y) / R) * 0.14 + (r() - 0.5) * 0.14; c.strokeStyle = grey(v); c.lineWidth = S * (0.0032 + r() * 0.0026); c.beginPath(); c.moveTo(px_, py); c.lineTo(px_ + Math.cos(a) * L, py + Math.sin(a) * L); c.stroke(); }
}));
/** Một lá dương xỉ: gân giữa và hai hàng lá chét nhỏ dần về ngọn. Gốc ở cạnh dưới tấm ảnh. */
export const fernSheet = (px: number) => canvasTexture(px, px * 2, (c, W, H) => {
  const n = 17; c.lineCap = 'round'; c.strokeStyle = grey(0.62); c.lineWidth = W * 0.026; c.beginPath(); c.moveTo(W / 2, H); c.lineTo(W / 2, H * 0.03); c.stroke();
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const t = (i + 0.5) / n, y = H * (0.94 - t * 0.9), L = W * 0.47 * Math.pow(Math.sin(Math.PI * (0.16 + t * 0.84)), 0.8) + 2, dy = -L * 0.32, w = (H / n) * 0.5;
    const g = c.createLinearGradient(W / 2, 0, W / 2 + s * L, 0); g.addColorStop(0, grey(0.66)); g.addColorStop(1, grey(0.98)); c.fillStyle = g; c.beginPath(); c.moveTo(W / 2, y + w * 0.5); c.quadraticCurveTo(W / 2 + s * L * 0.5, y + dy * 0.5 + w * 1.1, W / 2 + s * L, y + dy); c.quadraticCurveTo(W / 2 + s * L * 0.45, y + dy * 0.5 - w * 0.9, W / 2, y - w * 0.5); c.fill();
  }
});

// ——— Tán cây gần ———
/** Gỗ đi chung lưới với tán: `lamp` là hướng đèn đêm hắt tới (toạ độ cây). */
export function timber(parts: THREE.BufferGeometry[], lamp: RGB = [0, 0, 0]) {
  for (const g of parts) { const n = g.attributes.position.count, uv = new Float32Array(n * 2).fill(0.5), c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(lamp, i * 3); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aC', new THREE.BufferAttribute(c, 3)); g.setAttribute('aO', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); }
  return parts;
}
export interface CanopyShape { /** Độ dẹt của tán. */ flat?: number; /** Bụng tán ngả hồng đậm. */ blush?: number; /** Chênh lệch sáng tối giữa ngọn và bụng. */ shade?: number }
/** Tán lá phủ quanh các khối cầu. Tấm nào chìm sâu trong khối bên cạnh thì bỏ, vì không ai thấy. */
export function canopy(blobs: Blob[], cards: number, size: number, seed: number, { flat = 0.86, blush = 0, shade = 0.3 }: CanopyShape = {}): THREE.BufferGeometry {
  const r = rng(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], ctr: number[] = [], off: number[] = [], total = blobs.reduce((s, b) => s + b.r * b.r, 0);
  const lo = Math.min(...blobs.map((b) => b.y - b.r)), hi = Math.max(...blobs.map((b) => b.y + b.r)), n = V(0, 0, 0), t = V(0, 0, 0), b2 = V(0, 0, 0), q = new THREE.Quaternion();
  // Chia số tấm theo diện tích từng khối; khối nhỏ ở đầu cành cũng được ít nhất hai tấm, để cành không trơ que
  const queue = blobs.flatMap((b) => Array.from({ length: Math.max(cards > 150 ? 2 : 1, Math.round((cards * b.r * b.r) / total)) }, () => b));
  for (let i = 0, tries = 0; i < queue.length && tries < queue.length * 5; tries++) {
    const b = queue[i];
    n.set(r() * 2 - 1, r() * 2 - 0.9, r() * 2 - 1).normalize();
    const rad = b.r * (0.74 + r() * 0.26), x = b.x + n.x * rad, y = b.y + n.y * rad * flat, z = b.z + n.z * rad;
    if (blobs.some((k) => k !== b && Math.hypot(k.x - x, (k.y - y) / flat, k.z - z) < k.r * 0.62)) { if (r() < 0.2) i++; continue; }
    i++;
    t.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize(); b2.crossVectors(n, t).applyQuaternion(q.setFromAxisAngle(t, (r() - 0.5) * 1.1));
    const s = Math.min(size * (0.72 + r() * 0.56), b.r * 1.15), h = (y - lo) / (hi - lo), v = 1 - shade + shade * (0.65 * h + 0.35 * (n.y * 0.5 + 0.5)) + (r() - 0.5) * 0.045, deep = blush * clamp(0.95 - h - n.y * 0.3, 0, 1), roll = r() * 6.28, cs = Math.cos(roll) * s, sn = Math.sin(roll) * s;
    for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      pos.push(x + (t.x * u + b2.x * w) * s, y + (t.y * u + b2.y * w) * s, z + (t.z * u + b2.z * w) * s); nor.push(n.x * rad, n.y * rad * flat, n.z * rad); uv.push(u * 0.5 + 0.5, w * 0.5 + 0.5);
      col.push(v, v * (0.99 - 0.17 * deep), v * (1 - 0.1 * deep)); ctr.push(x, y, z); off.push(u * cs - w * sn, u * sn + w * cs);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3], ['aC', ctr, 3], ['aO', off, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, k));
  return g;
}

const NOISE = 'float hf(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float nf(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hf(i),hf(i+vec2(1,0)),f.x),mix(hf(i+vec2(0,1)),hf(i+vec2(1,1)),f.x),f.y); }';
export interface CanopyLook { sway?: number; /** Ánh hồng (hoa) hay xanh (lá) mà nắng xuyên qua cánh để lại trong bóng râm. */ through?: string; /** Đèn hắt lên tán về đêm; từng cây nhân thêm hệ số `aLit`. */ uplight?: number; /** Thân mảnh như trúc: thu nhỏ lại khi chạm ống kính. */ slim?: boolean }
/** Vật liệu cho lưới của `canopy` và `timber`. */
export function canopyMaterial(sky: Sky, map: THREE.Texture, { sway = 0.5, through = '#1f2a12', uplight = 0, slim = false }: CanopyLook = {}) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.42, alphaToCoverage: true });
  m.shadowSide = THREE.DoubleSide;
  m.customProgramCacheKey = () => `fuji-canopy:${sway}:${uplight}:${slim}`;
  m.onBeforeCompile = (s) => {
    const { uTime, uDir, uSun, uNight } = sky.uniforms();
    Object.assign(s.uniforms, { uTime, uDir, uSun, uNight, uGlow: shared.glow, uThrough: { value: new THREE.Color(through) }, ...veil });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 aC; attribute vec2 aO; ${uplight > 0 ? 'attribute float aLit;' : ''} uniform float uTime,uClear; uniform vec3 uMan; varying float vLeaf,vLamp; varying vec4 vUp; varying vec3 vObj;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vLeaf=step(1e-7,dot(aO,aO));
        #ifdef USE_INSTANCING_COLOR
          if(vLeaf<.5) vColor.rgb=color.rgb; // màu riêng từng cây chỉ nhuộm lá
        #endif`)
      .replace('#include <project_vertex>', `
        #ifdef USE_INSTANCING
          mat4 M=modelMatrix*instanceMatrix;
        #else
          mat4 M=modelMatrix;
        #endif
        vec3 root=M[3].xyz, wc=(M*vec4(vLeaf>.5?aC:transformed,1.)).xyz; float size=length(M[1].xyz), bend=max(wc.y-root.y,0.)*${(0.02 * sway).toFixed(5)};
        wc.x+=(sin(uTime*1.5+wc.x*.35+wc.z*.2)+.4*sin(uTime*3.7+wc.x*1.7))*bend; wc.z+=cos(uTime*1.2+wc.z*.4)*bend*.7;
        ${slim ? 'if(vLeaf<.5){ vec2 axis=vec2(root.x,root.z); wc.xz=mix(axis,wc.xz,mix(1.,smoothstep(.45,1.7,length(vec3(axis.x,wc.y,axis.y)-cameraPosition)),uClear)); }' : ''}
        vec4 mvPosition=viewMatrix*vec4(wc,1.);
        vLamp=0.; vObj=position;
        if(vLeaf>.5){
          float id=fract(sin(dot(aC,vec3(12.98,78.23,37.72)))*43758.5453), a=id*6.283, keep=1.;
          if(uClear>.01){
            vec3 e=wc-cameraPosition, l=uMan-cameraPosition; float t=clamp(dot(e,l)/max(dot(l,l),.01),0.,1.), half_=length(aO)*size*.5;
            keep=smoothstep(.25+id*.3,1.15+id*.6,length(e-l*t)-half_)*smoothstep(1.1,2.9,length(e)-half_); keep=mix(1.,keep,uClear);
          }
          float w=sin(uTime*1.7+a*3.)*.07*${Math.min(1, sway).toFixed(2)}, cw=cos(w), sw=sin(w); vec2 o=mat2(cw,sw,-sw,cw)*aO*size*keep;
          mvPosition.xyz+=vec3(o,dot(o,vec2(cos(a),sin(a)))*.42);
          // Sáng tối tính theo vị trí trên vồng hoa chứ không theo từng tấm, nên các tấm chồng lên nhau liền một khối
          vec3 up_=(viewMatrix*vec4(0.,1.,0.,0.)).xyz; vNormal=normalize(normalize((viewMatrix*vec4(mat3(M)*normal,0.)).xyz+vec3(o,size*.12))*.62+up_*.56);
          vColor.rgb*=1.+.09*o.y/size;
        } else { vec3 lamp=mat3(M)*aC; if(dot(lamp,lamp)>.01) vLamp=max(dot(normalize(mat3(M)*normal),normalize(lamp))*.8+.2,0.); }
        vUp=vec4(${uplight > 0 ? 'position.y,length(position.xz),fract(sin(dot(root.xz,vec2(12.9,78.2)))*437.5),aLit' : '0.'});
        gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vLeaf,vLamp; varying vec4 vUp; varying vec3 vObj; uniform float uGlow,uNight; uniform vec3 uDir,uSun,uThrough; ${NOISE}`)
      .replace('#include <map_fragment>', '#ifdef USE_MAP\n if(vLeaf>.5) diffuseColor*=texture2D(map,vMapUv);\n#endif')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if(vLeaf<.5){ float close=smoothstep(26.,6.,length(vViewPosition)); if(close>0.){ float q=atan(vObj.x,vObj.z+.02); diffuseColor.rgb*=mix(1.,.8+.4*nf(vec2(q*2.2+vObj.y*.6,vObj.y*15.))+.14*smoothstep(.66,.8,nf(vec2(q*1.1+4.,vObj.y*26.))),close); } }`) // vân ngang của vỏ cây
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if(vLeaf>.5){
          float back=max(dot(-normalize(vViewPosition),normalize((viewMatrix*vec4(uDir,0.)).xyz)),0.);
          totalEmissiveRadiance+=diffuseColor.rgb*(uThrough+uSun*uThrough*back*back*2.2)*(1.-uNight);
          ${uplight > 0 ? `float up=smoothstep(6.6,1.9,vUp.x+vUp.y*.22)*(.55+.45*vUp.z);
          totalEmissiveRadiance+=diffuseColor.rgb*mix(vec3(.82,.44,.46),vec3(1.1,.74,.56),up)*(.1+up*.9)*uGlow*uGlow*vUp.w*${uplight.toFixed(2)};` : ''}
        } else totalEmissiveRadiance+=vColor.rgb*vec3(1.,.62,.36)*vLamp*smoothstep(2.7,.5,vObj.y)*.42*uGlow*uGlow+vColor.rgb*vec3(.10,.10,.17)*uGlow;`);
  };
  return m;
}

/** Cỏ, dương xỉ, hoa thấp: khóm nào kề sát ống kính thì rạp xuống, khỏi thành những lưỡi lá khổng lồ. */
export function shy<T extends THREE.Material>(m: T): T {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => `${key}:shy`;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r); s.uniforms.uClear = veil.uClear;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uClear;').replace('#include <project_vertex>', `#ifdef USE_INSTANCING
        transformed*=mix(1.,smoothstep(.8,2.6,length((modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz-cameraPosition)),uClear);
      #endif
      #include <project_vertex>`);
  };
  return m;
}

// ——— Cây ở xa ———
const CELLS = 4;
/** Bốn cây lá kim (hàng trên) và bốn cây tán tròn (hàng dưới), vẽ bằng thang xám. */
let sheet: { px: number; map: THREE.Texture } | null = null;
function treeSheet(px: number) {
  if (sheet?.px === px) return sheet.map;
  const map = canvasTexture(px * CELLS, px * 2, (c) => {
    for (let k = 0; k < CELLS; k++) {
      const r = rng(300 + k * 17), X = (k + 0.5) * px, base = px * 0.985;
      // Tuyết tùng, thông: cành rủ xếp tầng, tầng trên phủ lên tầng dưới
      const H = px * (0.93 + r() * 0.03), W = px * (0.27 + r() * 0.05), tiers = 8 + Math.floor(r() * 3);
      c.fillStyle = grey(0.24); c.fillRect(X - px * 0.014, base - H * 0.3, px * 0.028, H * 0.3);
      for (let j = 0; j < tiers; j++) {
        const t0 = 0.1 + (j / tiers) * 0.9, w = W * Math.pow(1 - (j + 0.1) / (tiers + 0.6), 0.82), y0 = base - H * t0, drop = (H / tiers) * 1.35;
        for (let i = 0; i < 120; i++) { const u = (r() * 2 - 1), e = Math.abs(u), x = X + u * w * (0.9 + r() * 0.2), y = y0 + drop * (e * 0.62 - 0.35) + r() * drop * 0.55, L = px * (0.016 + r() * 0.02), low = (y - y0) / drop; c.strokeStyle = grey(0.86 - low * 0.42 + t0 * 0.1 + (r() - 0.5) * 0.16); c.lineWidth = px * 0.011; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + u * L * 0.9, y + L * (0.5 + e * 0.5)); c.stroke(); }
      }
      c.strokeStyle = grey(0.85); c.lineWidth = px * 0.012; c.beginPath(); c.moveTo(X, base - H * 1.015); c.lineTo(X, base - H * 0.93); c.stroke();
      // Cây tán tròn: nhiều vồng lá, vồng sau thấp và tối hơn
      const B = px * 1.985, humps = Array.from({ length: 10 }, (_, i) => { const a = Math.PI * (0.06 + 0.88 * ((i * 0.618) % 1)), d = px * (0.12 + r() * 0.13); return { x: X + Math.cos(a) * d * 1.35, y: B - px * 0.44 - Math.sin(a) * d * 1.25, R: px * (0.135 + r() * 0.05) }; }).sort((p, q) => p.y - q.y); humps.push({ x: X - px * 0.15, y: B - px * 0.36, R: px * 0.15 }, { x: X + px * 0.16, y: B - px * 0.35, R: px * 0.15 }, { x: X, y: B - px * 0.42, R: px * 0.18 });
      c.fillStyle = grey(0.27); c.beginPath(); c.moveTo(X - px * 0.035, B); c.lineTo(X - px * 0.02, B - px * 0.36); c.lineTo(X + px * 0.02, B - px * 0.36); c.lineTo(X + px * 0.03, B); c.fill();
      humps.forEach((h, j) => {
        c.fillStyle = grey(0.5 + j * 0.012); c.beginPath(); c.arc(h.x, h.y, h.R * 0.86, 0, 7); c.fill();
        for (let i = 0; i < 230; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * h.R, up = -Math.sin(a) * (d / h.R), L = px * (0.009 + r() * 0.009), v = 0.7 + up * 0.24 + (j / humps.length) * 0.06 + (r() - 0.5) * 0.13; c.fillStyle = grey(v); c.beginPath(); c.ellipse(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, L, L * 0.62, r() * 3, 0, 7); c.fill(); }
      });
    }
  });
  map.userData.shared = true; sheet = { px, map };
  return map;
}
/** Cây xa: `round` là tán tròn. `y` là độ cao gốc. */
export interface Standee { x: number; y: number; z: number; s: number; round: boolean; tint: string; /** Nét vẽ 0..3. */ cell: number }
/** Bề rộng và cao của tấm vẽ khi s = 1, mét. */
const CONIFER = 11.6, OAK = 9;
export function standeeMaterial(sky: Sky, lite: boolean, dusk = 0.35) {
  const m = new THREE.MeshLambertMaterial({ map: treeSheet(lite ? 192 : 384), alphaTest: 0.45, alphaToCoverage: true });
  m.map!.anisotropy = 4;
  m.customProgramCacheKey = () => `fuji-standee:${dusk}`;
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = sky.uniforms().uNight; s.uniforms.uTime = shared.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell; uniform float uTime; varying vec2 vQ;')
      .replace('#include <uv_vertex>', `float flip=step(.5,fract(instanceMatrix[3].x*.37+instanceMatrix[3].z*.71)); vMapUv=vec2((aCell.x+mix(uv.x,1.-uv.x,flip)*.96+.02)/${CELLS.toFixed(1)},(uv.y+(1.-aCell.y))*.5); vQ=vec2(uv.x-.5,uv.y);`)
      .replace('#include <project_vertex>', `
        vec3 root=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz; float size=length(instanceMatrix[1].xyz)*mix(${CONIFER.toFixed(2)},${OAK.toFixed(2)},aCell.y);
        vec3 e=normalize(vec3(cameraPosition.x-root.x,0.,cameraPosition.z-root.z)), side=vec3(e.z,0.,-e.x);
        vec3 w=root+side*(uv.x-.5)*size+vec3(0.,uv.y*size,0.); w.x+=sin(uTime*1.1+root.x*.2+root.z*.13)*.012*size*uv.y;
        vec4 mvPosition=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ; uniform float uNight;')
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb*=mix(vec3(1.),vec3(.26,.31,.56),uNight*${dusk.toFixed(2)});`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vec3(vQ.x*2.1,(vQ.y-.42)*1.5,.72)); vec3 nonPerturbedNormal=normal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(.3,.17,.2)*smoothstep(.03,.12,vColor.r-vColor.g)*(1.-uNight);'); // khối tròn giả: nắng phía nào sáng phía ấy
  };
  return m;
}
/** Trồng cây xa. Chia ô rộng để ngoài khung hình thì khỏi vẽ. */
export function plantStandees(into: THREE.Object3D, mat: THREE.Material, list: Standee[], cell: number, name = 'cây xa') {
  const cells = new Map<string, Standee[]>(), plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  for (const t of list) { const k = `${Math.floor(t.x / cell)},${Math.floor(t.z / cell)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(t); }
  for (const l of cells.values()) {
    const g = new THREE.BufferGeometry(); g.setIndex(plane.index); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, plane.attributes[k]);
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(l.flatMap((t) => [t.cell % CELLS, t.round ? 1 : 0])), 2));
    const mesh = new THREE.InstancedMesh(g, mat, l.length); mesh.name = name;
    l.forEach((t, i) => { mesh.setMatrixAt(i, m.compose(V(t.x, t.y, t.z), q, V(t.s, t.s, t.s))); mesh.setColorAt(i, c.set(t.tint)); });
    mesh.computeBoundingSphere(); mesh.boundingSphere!.radius += 14; into.add(mesh);
  }
}

// ——— Bản gần, bản xa ———
/** Hai bản của cùng một ô cây, đổi theo khoảng cách tới ống kính. */
export interface Swap { near: THREE.Object3D; far: THREE.Object3D | null; at: THREE.Vector3; r: number }
export class Detail {
  readonly list: Swap[] = [];
  add(near: THREE.Mesh, far: THREE.Mesh | null, range: number) { const s = (near as THREE.InstancedMesh).boundingSphere!; this.list.push({ near, far, at: s.center, r: s.radius + range }); }
  update(eye: THREE.Vector3) { for (const s of this.list) { const near = eye.distanceTo(s.at) < s.r; s.near.visible = near; if (s.far) s.far.visible = !near; } }
}
/** Màu loang theo từng vạt rừng, tránh lốm đốm từng cây. */
export const patchy = (list: readonly string[], n: number, jitter: number) => list[clamp(Math.floor(lerp(0, list.length, clamp(n, 0, 0.999)) + (jitter - 0.5) * 1.4), 0, list.length - 1)];
