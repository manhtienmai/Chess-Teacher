import * as THREE from 'three';
import { noise2, rng, smooth } from '../../../core/math';
import { along, inside, type XZ } from '../../../core/path';
import { canvasTexture, shared } from '../../kit';
import type { Sky } from '../../sky';
import { STREET_GLSL, streetGrid } from '../../street';
import { BOUNDARY, INNER, OUTER, type Rect, precinct, streets, soil } from './layout';
import { areas, houses, ways, type AreaKind } from './map';

/** Màu từng loại mặt đất, vẽ theo đúng thứ tự này: loại sau đè lên loại trước. */
const TONE: [AreaKind, string][] = [['park', '#93ab66'], ['precinct', '#cfc4ae'], ['building-site', '#b3a58c'], ['cemetery', '#b9b4a8'], ['grass', '#9dbd63'], ['forest', '#6d8a49'], ['sand', '#d2c19b'], ['parking', '#85868a'], ['water', '#5d6a52'], ['pool', '#7fb7c9']];
const CITY = '#a9a59b', PAVE = '#c3bbad', EARTH = '#bda985', ROAD = '#74767c';

/** Vẽ mặt đất nhìn từ trên xuống: công viên, rừng, sân chùa, bãi xe, lối đi, và bóng tối dưới chân nhà. */
function paint(box: Rect, scale: number): THREE.Texture {
  const cv = document.createElement('canvas'); cv.width = Math.round((box.x1 - box.x0) * scale); cv.height = Math.round((box.z1 - box.z0) * scale);
  const c = cv.getContext('2d')!, r = rng(61); c.scale(scale, scale); c.translate(-box.x0, -box.z0); c.lineJoin = c.lineCap = 'round';
  const shape = (g: readonly XZ[]) => { c.beginPath(); g.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z))); c.closePath(); }, line = (g: readonly XZ[]) => { c.beginPath(); g.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z))); };
  c.fillStyle = CITY; c.fillRect(box.x0, box.z0, box.x1 - box.x0, box.z1 - box.z0);
  for (const [kind, tone] of TONE) for (const a of areas) if (a.kind === kind) { shape(a.pts); c.fillStyle = tone; c.fill(); if (kind === 'forest' || kind === 'grass') { c.strokeStyle = tone; c.lineWidth = 1.2; c.stroke(); } }
  // Loang lổ trên cỏ và đất cho đỡ phẳng lì
  c.globalAlpha = 0.16; for (let i = 0; i < 900 * Math.min(1, scale); i++) { const x = box.x0 + r() * (box.x1 - box.x0), z = box.z0 + r() * (box.z1 - box.z0), s = 3 + r() * 11, g = c.createRadialGradient(x, z, 0, x, z, s), k = r() < 0.5 ? '70,96,44' : '196,186,132'; g.addColorStop(0, `rgba(${k},.8)`); g.addColorStop(1, `rgba(${k},0)`); c.fillStyle = g; c.fillRect(x - s, z - s, s * 2, s * 2); } c.globalAlpha = 1;
  for (const w of ways) if (w.kind !== 'crossing') { const [x, z] = w.pts[w.pts.length >> 1], wild = areas.some((a) => (a.kind === 'forest' || a.kind === 'park' || a.kind === 'grass') && inside(a.pts, x, z)); line(w.pts); c.lineWidth = (w.width || 2.2) + 0.5; c.strokeStyle = wild ? EARTH : PAVE; c.stroke(); }
  for (const s of streets) { line(s.pts); c.lineWidth = s.width + 5.2; c.strokeStyle = PAVE; if (s.kind !== 'service') c.stroke(); } for (const s of streets) { line(s.pts); c.lineWidth = s.width; c.strokeStyle = ROAD; c.stroke(); }
  c.shadowColor = 'rgba(40,34,44,.75)'; c.shadowBlur = 3.2 * scale; c.fillStyle = '#7d776f'; for (const h of houses) if (h.kind !== 'roof') { shape(h.pts); c.fill(); } c.shadowBlur = 0;
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export interface Glow { x: number; z: number; r: number; power?: number }
export interface Bloom { x: number; z: number; s: number }
/** Đỏ: mật độ cánh hoa dưới tán. Lục: vũng sáng của đèn. Lam: bóng râm dưới tán (`shade`), để cây ở ngoài tầm đổ bóng vẫn có bóng. Toạ độ theo khung `INNER`. */
export function scatter(trees: Bloom[], lights: Glow[], lite: boolean, shade: Bloom[] = []): THREE.Texture {
  const k = lite ? 1 : 1.6, cv = document.createElement('canvas'); cv.width = Math.round((INNER.x1 - INNER.x0) * k); cv.height = Math.round((INNER.z1 - INNER.z0) * k);
  const c = cv.getContext('2d')!, r = rng(29); c.fillStyle = '#000'; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = 'lighter';
  const blob = (x: number, z: number, R: number, v: number, green: boolean) => { const X = (x - INNER.x0) * k, Z = (z - INNER.z0) * k, g = c.createRadialGradient(X, Z, 0, X, Z, R * k); for (const [t, a] of green ? [[0, 1], [0.25, 0.72], [0.5, 0.33], [0.75, 0.09], [1, 0]] : [[0, 1], [0.45, 0.62], [1, 0]]) { const q = Math.round(v * a); g.addColorStop(t, green ? `rgb(0,${q},0)` : `rgb(${q},0,0)`); } c.fillStyle = g; c.fillRect(X - R * k, Z - R * k, R * 2 * k, R * 2 * k); };
  for (const t of trees) { blob(t.x, t.z, 4.6 * t.s, 92, false); blob(t.x + 1.2, t.z + 0.6, 8.5 * t.s, 40, false); for (let i = 0; i < 3; i++) blob(t.x + (r() - 0.3) * 15, t.z + (r() - 0.5) * 15, 1.6 + r() * 2.4, 34, false); }
  for (const l of lights) blob(l.x, l.z, l.r, 220 * (l.power ?? 1), true);
  for (const q of shade) { const X = (q.x - INNER.x0) * k, Z = (q.z - INNER.z0) * k, R = q.s * k, g = c.createRadialGradient(X, Z, 0, X, Z, R); g.addColorStop(0, 'rgb(0,0,150)'); g.addColorStop(0.6, 'rgb(0,0,95)'); g.addColorStop(1, 'rgb(0,0,0)'); c.fillStyle = g; c.fillRect(X - R, Z - R, R * 2, R * 2); }
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
}

const GLSL = /* glsl */ `
  float ph(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(ph(i),ph(i+vec2(1,0)),f.x),mix(ph(i+vec2(0,1)),ph(i+vec2(1,1)),f.x),f.y); }
  vec2 petal(vec2 p,float dens){ vec2 id=floor(p),o=vec2(ph(id),ph(id+7.3))-.5,f=fract(p)-.5-o*.5; float a=ph(id+3.1)*6.28; f=mat2(cos(a),-sin(a),sin(a),cos(a))*f; return vec2(smoothstep(.34,.25,length(f*vec2(1.,1.65)))*step(ph(id+1.7),dens),ph(id+5.)); }`;
/**
 * Rắc cánh hoa, vũng sáng đèn và sắc cỏ chạng vạng lên một mặt đất bất kỳ trong khu.
 * `splat`: lấy màu nền từ bức vẽ nhìn từ trên xuống. `street`: hoa văn nhựa đường và gạch vỉa hè cho mesh của `Streets`, giá trị là góc lưới gạch.
 */
export function strew(m: THREE.MeshLambertMaterial, map: THREE.Texture, sky: Sky, { splat, street }: { splat?: { tex: THREE.Texture; box: Rect }; street?: number } = {}) {
  const vec = (b: Rect) => new THREE.Vector4(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0);
  m.userData.keep = true; m.customProgramCacheKey = () => `shiba-dat:${!!splat}:${street !== undefined}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uPetalMap: { value: map }, uBox: { value: vec(INNER) }, uGlow: shared.glow, uNightK: sky.colors.night });
    if (splat) Object.assign(s.uniforms, { uSplat: { value: splat.tex }, uFrame: { value: vec(splat.box) } });
    if (street !== undefined) s.uniforms.uGrid = { value: streetGrid(street) };
    const on = street !== undefined;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vPz;${on ? 'attribute float aKind; varying float vKind;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvPz=(modelMatrix*vec4(position,1.)).xz;${on ? 'vKind=aKind;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vPz; uniform sampler2D uPetalMap; uniform vec4 uBox; uniform float uGlow,uNightK; float lampK=0.;${splat ? 'uniform sampler2D uSplat; uniform vec4 uFrame;' : ''}${on ? 'varying float vKind; uniform mat2 uGrid;' : ''}${GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${on ? STREET_GLSL : ''}
      { float vd=length(vViewPosition);
        ${splat ? `float w0=vn(vPz*.9), w1=vn(vPz*.9+31.); vec2 jig=(vec2(w0,w1)-.5)*1.1+(vec2(vn(vPz*4.3),vn(vPz*4.3+17.))-.5)*.5; // mép cỏ, mép đất lượn tự nhiên thay vì mờ nhoè
        diffuseColor.rgb*=texture2D(uSplat,(vPz+jig*smoothstep(90.,30.,vd)-uFrame.xy)/uFrame.zw).rgb;
        float leaf0=smoothstep(.02,.10,diffuseColor.g-diffuseColor.r); diffuseColor.rgb*=mix(1.+(vn(vPz*9.)-.5)*.12,.80+.40*vn(vPz*vec2(3.1,2.7))*.6+.24*vn(vPz*14.),leaf0*smoothstep(60.,14.,vd)*.8+.2*leaf0);` : ''}
        float leafy=smoothstep(.02,.12,diffuseColor.g-diffuseColor.r), dk=uGlow*(1.-uNightK)*leafy; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(diffuseColor.r*.60,diffuseColor.g*1.10+.012,diffuseColor.b*1.4+diffuseColor.g*.16),dk);
        vec2 at=(vPz-uBox.xy)/uBox.zw; vec4 mp=texture2D(uPetalMap,at)*step(0.,at.x)*step(at.x,1.)*step(0.,at.y)*step(at.y,1.); float dens=mp.r, near=smoothstep(26.,9.,vd); lampK=mp.g; diffuseColor.rgb*=1.-mp.b*mix(.3,.62,smoothstep(24.,52.,vd));
        vec2 a=petal(vPz*8.5,dens*1.15), b=petal(mat2(.8,-.6,.6,.8)*vPz*6.3+3.7,dens*.8); float k=max(a.x,b.x);
        vec3 pc=mix(vec3(.93,.46,.58),vec3(1.,.80,.85),a.x>b.x?a.y:b.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,pc,mix(dens*.62,k*.94,near)); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=(diffuseColor.rgb*vec3(1.35,.72,.30)+vec3(.030,.013,.003))*lampK*uGlow*uGlow;');
  };
  return m;
}

let speck: THREE.Texture | null = null;
const grain = () => {
  if (speck) return speck; const r = rng(5);
  speck = canvasTexture(256, 256, (k) => { k.fillStyle = '#f2f2f2'; k.fillRect(0, 0, 256, 256); for (let i = 0; i < 1500; i++) { const v = Math.round(200 + r() * 55); k.fillStyle = `rgba(${v},${v},${v},.65)`; k.beginPath(); k.ellipse(r() * 256, r() * 256, 1 + r() * 2.4, 0.8 + r() * 1.6, r() * 3, 0, 7); k.fill(); } });
  speck.wrapS = speck.wrapT = THREE.RepeatWrapping; speck.anisotropy = 8; speck.userData.shared = true; return speck;
};

const CHUNK = 104;
/** `sink(x, z)`: hạ nền xuống bao nhiêu ở nơi đã có mặt đường riêng phủ lên. `hole`: chỗ khoét hẳn (hố thang, ao). */
export interface GroundOptions { petals: THREE.Texture; lite: boolean; /** Dải đất nối quanh mép đường (`Streets.aprons`), gộp vào mảnh lưới chứa nó. */ aprons?: { pos: number[]; nor: number[] }; sink?: (x: number, z: number) => number; hole?: (x: number, z: number) => boolean }
/** Mặt đất: các mảnh lưới 2 m gần chỗ đi lại, 4 m ở nơi khác, và vành ngoài lưới 12 m dưới dãy nhà. */
export function ground(sky: Sky, o: GroundOptions): THREE.Group {
  const group = new THREE.Group(), { lite, sink = () => 0, hole } = o; group.name = 'dat';
  const inner = paint(INNER, lite ? 1.5 : 2.4), outer = paint(OUTER, lite ? 0.7 : 1);
  const near = strew(new THREE.MeshLambertMaterial({ map: grain() }), o.petals, sky, { splat: { tex: inner, box: INNER } }), far = strew(new THREE.MeshLambertMaterial({ map: grain() }), o.petals, sky, { splat: { tex: outer, box: OUTER } });
  const strips = new Map<string, number[]>(), ap = o.aprons ?? { pos: [], nor: [] }, KX = Math.ceil((INNER.x1 - INNER.x0) / CHUNK), KZ = Math.ceil((INNER.z1 - INNER.z0) / CHUNK), SX = (INNER.x1 - INNER.x0) / KX, SZ = (INNER.z1 - INNER.z0) / KZ;
  for (let i = 0; i < ap.pos.length; i += 9) { const key = `${Math.floor((ap.pos[i] - INNER.x0) / SX)},${Math.floor((ap.pos[i + 2] - INNER.z0) / SZ)}`; (strips.get(key) ?? strips.set(key, []).get(key)!).push(i); }
  const mesh = (x0: number, z0: number, nx: number, nz: number, sx: number, sz: number, mat: THREE.Material, skip?: (x: number, z: number) => boolean, more: number[] = []) => {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], W = nx + 3, Y = (x: number, z: number) => soil(x, z) + 0.015 - sink(x, z);
    // Viền quanh mảnh gập xuống 1,5 m để hai mảnh có mắt lưới khác nhau không hở khe
    for (let j = -1; j <= nz + 1; j++) for (let i = -1; i <= nx + 1; i++) {
      const u = Math.min(nx, Math.max(0, i)), v = Math.min(nz, Math.max(0, j)), x = x0 + u * sx, z = z0 + v * sz, skirt = u !== i || v !== j; pos.push(x, Y(x, z) - (skirt ? 1.5 : 0), z); uv.push(x / 5, z / 5);
      const gx = (soil(x + 1, z) - soil(x - 1, z)) / 2, gz = (soil(x, z + 1) - soil(x, z - 1)) / 2, l = Math.hypot(gx, 1, gz); nor.push(-gx / l, 1 / l, -gz / l);
      if (i > nx || j > nz || skip?.(x0 + (i + 0.5) * sx, z0 + (j + 0.5) * sz)) continue;
      const k = (j + 1) * W + i + 1; idx.push(k, k + W, k + 1, k + 1, k + W, k + W + 1);
    }
    if (!idx.length) return;
    for (const i of more) for (let v = 0; v < 3; v++) { const p = i + v * 3; idx.push(pos.length / 3); pos.push(ap.pos[p], ap.pos[p + 1], ap.pos[p + 2]); nor.push(ap.nor[p], ap.nor[p + 1], ap.nor[p + 2]); uv.push(ap.pos[p] / 5, ap.pos[p + 2] / 5); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = 'dat'; group.add(m);
  };
  const ring = [...BOUNDARY, BOUNDARY[0]], cx = SX, cz = SZ;
  for (let j = 0; j < KZ; j++) for (let i = 0; i < KX; i++) {
    const x = INNER.x0 + i * cx, z = INNER.z0 + j * cz, mx = x + cx / 2, mz = z + cz / 2, walked = inside(BOUNDARY, mx, mz) || along(ring, mx, mz).d < CHUNK * 0.72, step = (walked ? 2 : 5) * (lite ? 1.5 : 1), n = Math.round(cx / step), q = Math.round(cz / step);
    mesh(x, z, n, q, cx / n, cz / q, near, hole, strips.get(`${i},${j}`));
  }
  const s = 12, W = Math.round((OUTER.x1 - OUTER.x0) / s), H = Math.round((OUTER.z1 - OUTER.z0) / s);
  mesh(OUTER.x0, OUTER.z0, W, H, (OUTER.x1 - OUTER.x0) / W, (OUTER.z1 - OUTER.z0) / H, far, (x, z) => x > INNER.x0 + 9 && x < INNER.x1 - 9 && z > INNER.z0 + 9 && z < INNER.z1 - 9);
  return group;
}
/** Loại mặt đất tại một điểm, để chọn tiếng bước chân. */
export function soft(x: number, z: number): boolean {
  if (streets.some((s) => along(s.pts, x, z).d < s.width / 2 + 2.6) || ways.some((w) => along(w.pts, x, z).d < (w.width || 2.2) / 2 + 0.3)) return false;
  return !precinct.some((a) => inside(a.pts, x, z)) && areas.some((a) => (a.kind === 'grass' || a.kind === 'park' || a.kind === 'forest') && inside(a.pts, x, z));
}
/** Nhiễu nhẹ dùng chung cho việc rải vật trên nền. */
export const patch = (x: number, z: number) => smooth(0.3, 0.7, noise2(x * 0.07, z * 0.07));
