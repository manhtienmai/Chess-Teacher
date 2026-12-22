import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { StreetKit } from '../city';
import { FONT, canvasTexture, shared } from '../kit';
import { Swap } from './skytree-stage';

type P3 = [number, number, number];
/** Một chiếc đèn lồng giấy treo ở (x, y, z). */
export interface Paper { x: number; y: number; z: number; s: number; c: string }
export const PINKS = ['#f0909f', '#f1dcc2', '#ea7a90', '#f3e2cc'];
export const REDS = ['#e0483a', '#f0d9ba'];

/** Vỏ giấy: nan tre ngang, thớ giấy, hai mặt chữ bút lông. */
function paperTexture() {
  const words = ['隅田公園', '桜まつり'], t = canvasTexture(1024, 256, (c, w, h) => {
    c.fillStyle = '#fffaf2'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const x = (i * 197.3) % w, y = (i * 71.7) % h; c.strokeStyle = `rgba(150,120,90,${0.03 + (i % 5) * 0.012})`; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 18 + (i % 7) * 5, y + (i % 3) * 3 - 3); c.stroke(); }
    for (let i = 0; i <= 15; i++) { const y = (i / 15) * h; const g = c.createLinearGradient(0, y - 7, 0, y + 7); g.addColorStop(0, 'rgba(110,70,55,0)'); g.addColorStop(0.5, 'rgba(110,70,55,.42)'); g.addColorStop(1, 'rgba(110,70,55,0)'); c.fillStyle = g; c.fillRect(0, y - 7, w, 14); }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    words.forEach((word, k) => {
      const x = w * (0.25 + k * 0.5), n = word.length;
      c.fillStyle = '#2a1816'; c.font = `${h * 0.2}px ${FONT.display}`;
      [...word].forEach((ch, i) => { c.save(); c.translate(x, h * (0.16 + ((i + 0.5) / n) * 0.7)); c.scale(1.25, 1); c.fillText(ch, 0, 0); c.restore(); });
      // Hoa anh đào năm cánh ở hai bên chữ
      for (const e of [-1, 1]) { const fx = x + e * w * 0.13, fy = h * (0.38 + (e > 0 ? 0.2 : 0)); c.fillStyle = 'rgba(214,72,100,.85)'; for (let j = 0; j < 5; j++) { const a = (j / 5) * 6.283 - 1.57; c.beginPath(); c.ellipse(fx + Math.cos(a) * 15, fy + Math.sin(a) * 13, 12, 9, a, 0, 7); c.fill(); } c.fillStyle = '#ffe9c8'; c.beginPath(); c.arc(fx, fy, 5, 0, 7); c.fill(); }
    });
  }, words.join(''));
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** Thân tròn xoay kèm hai nắp và tua. Đỉnh mang `aPart`: 0 giấy, 1 gỗ đen, 2 tua đỏ. */
function shape(sides: number, rows: number) {
  const list: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, part: number, y = 0) => { const q = g.index ? g.toNonIndexed() : g; q.translate(0, y, 0); q.setAttribute('aPart', new THREE.Float32BufferAttribute(new Array(q.attributes.position.count).fill(part), 1)); list.push(q); };
  const pts = Array.from({ length: rows + 1 }, (_, i) => { const t = i / rows; return new THREE.Vector2(0.175 * (0.56 + 0.44 * Math.pow(Math.sin(t * Math.PI), 0.8)), (t - 0.5) * 0.46); });
  add(new THREE.LatheGeometry(pts, sides), 0);
  for (const e of [-1, 1]) add(new THREE.CylinderGeometry(0.103, 0.103, 0.045, Math.max(6, sides >> 1), 1, e < 0 && sides < 10), 1, e * 0.245);
  add(new THREE.CylinderGeometry(0.02, 0.034, 0.15, sides > 10 ? 6 : 3, 1, true), 2, -0.35);
  return mergeGeometries(list)!;
}

function paperMaterial() {
  const m = new THREE.MeshLambertMaterial({ map: paperTexture() });
  m.customProgramCacheKey = () => 'paper-lantern';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uGlow: shared.glow, uTime: shared.time });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; varying float vPart,vH; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPart=aPart; vH=uv.y; vec3 hang=(modelMatrix*instanceMatrix*vec4(0.,.3,0.,1.)).xyz;
        float sway=sin(uTime*1.3+hang.x*.9+hang.z*.7)*.1; transformed.x+=(transformed.y-.3)*sway; transformed.z+=(transformed.y-.3)*sway*.5;
        transformed*=smoothstep(1.1,2.3,distance(cameraPosition,hang)); // thu nhỏ rồi biến mất khi sát ống kính`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart,vH; uniform float uGlow;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif(vPart>1.5) diffuseColor.rgb=vec3(.6,.07,.04); else if(vPart>.5) diffuseColor.rgb=vec3(.022,.016,.015);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if(vPart<.5){ float bulb=.3+.95*exp(-pow((vH-.46)/.27,2.)), facing=max(dot(normal,normalize(vViewPosition)),0.); // ngọn đèn ở giữa, sáng dịu dần lên hai đầu và ra mép
          totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.74,.46)*(uGlow*1.5*bulb*(.45+.55*facing)+.06); }`);
  };
  return m;
}

/** Vài trăm đèn lồng dựng hàng loạt, chia ô 40 m; ô ở xa dùng bản ít mặt. */
export function paperLanterns(list: Paper[]): Swap {
  const swap = new Swap(20), near = shape(16, 7), far = shape(7, 3), mat = paperMaterial(), cells = new Map<string, Paper[]>(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const p of list) { const k = `${Math.floor(p.x / 40)},${Math.floor(p.z / 40)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(p); }
  for (const cell of cells.values()) {
    const make = (g: THREE.BufferGeometry) => {
      const o = new THREE.InstancedMesh(g, mat, cell.length);
      cell.forEach((l, i) => { m.compose(new THREE.Vector3(l.x, l.y, l.z), q.setFromAxisAngle(up, (l.x * 1.7 + l.z * 2.3) % 6.28), new THREE.Vector3(l.s, l.s, l.s)); o.setMatrixAt(i, m); o.setColorAt(i, new THREE.Color(l.c)); });
      o.computeBoundingSphere(); o.name = 'lanterns';
      return o;
    };
    const a = make(near), b = make(far), s = a.boundingSphere!;
    swap.add([a], [b], s.center, s.radius);
  }
  return swap;
}

/** Dây đèn lồng võng giữa hai điểm. */
export function festoon(k: StreetKit, out: Paper[], a: P3, b: P3, n: number, sag: number, s = 1, palette = PINKS) {
  k.wire(a, b, sag);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; out.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag - 0.31 * s, z: a[2] + (b[2] - a[2]) * t, s, c: palette[(i + Math.abs(Math.round(a[0]))) % palette.length] }); }
}
