import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, rng } from '../core/math';
import { signalState } from './city';
import { shared } from './kit';

type XZ = [number, number];
/** Đường đi đã chia đều theo chiều dài. Góc cua được bo bằng Catmull-Rom khi `round`. Dùng chung cho xe và người đi bộ. */
export class Track {
  readonly len: number;
  private p: Float32Array;
  private n: number;
  constructor(pts: XZ[], readonly closed = true, round = 0.35, step = 0.6) {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), closed, 'catmullrom', round);
    curve.arcLengthDivisions = Math.max(200, pts.length * 60);
    this.len = curve.getLength();
    this.n = Math.max(8, Math.round(this.len / step));
    this.p = new Float32Array((this.n + 1) * 2);
    for (let i = 0; i <= this.n; i++) { const v = curve.getPointAt(i / this.n); this.p[i * 2] = v.x; this.p[i * 2 + 1] = v.z; }
  }
  wrap(s: number) { return this.closed ? ((s % this.len) + this.len) % this.len : clamp(s, 0, this.len); }
  /** Vị trí tại quãng đường s, lệch `left` mét sang trái theo chiều đi. */
  at(s: number, out: { x: number; z: number; dx: number; dz: number }, left = 0) {
    const u = (this.wrap(s) / this.len) * this.n, i = Math.min(this.n - 1, Math.floor(u)), f = u - i, a = i * 2, dx = this.p[a + 2] - this.p[a], dz = this.p[a + 3] - this.p[a + 1], l = Math.hypot(dx, dz) || 1;
    out.dx = dx / l; out.dz = dz / l;
    out.x = this.p[a] + dx * f + out.dz * left; out.z = this.p[a + 1] + dz * f - out.dx * left;
    return out;
  }
  /** Quãng đường tới điểm gần (x, z) nhất. */
  nearest(x: number, z: number) {
    let best = Infinity, k = 0;
    for (let i = 0; i <= this.n; i++) { const d = (this.p[i * 2] - x) ** 2 + (this.p[i * 2 + 1] - z) ** 2; if (d < best) { best = d; k = i; } }
    return { s: (k / this.n) * this.len, d: Math.sqrt(best) };
  }
}

// ——— Mô hình xe: đầu xe hướng +Z, tâm gầm ở gốc, kích thước thật ———
export type VehicleKind = 'taxi' | 'van' | 'sedan' | 'bus' | 'bicycle';
/** Phần của xe: 0 màu cố định, 1 nước sơn, 2 kính, 3 đèn pha, 4 đèn hậu, 5 hộp đèn sáng đêm. */
type Part = 0 | 1 | 2 | 3 | 4 | 5;
const RUBBER = '#1d1d20', CHROME = '#c3c8cc', PLATE = '#f2f0e6';

class Shop {
  private list: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, color: string, part: Part, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const n = g.index ? g.toNonIndexed() : g, c = new THREE.Color(color), k = n.attributes.position.count, col = new Float32Array(k * 3);
    for (const a of Object.keys(n.attributes)) if (a !== 'position' && a !== 'normal') n.deleteAttribute(a);
    for (let i = 0; i < k; i++) c.toArray(col, i * 3);
    n.setAttribute('color', new THREE.BufferAttribute(col, 3)); n.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(k).fill(part), 1));
    n.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    this.list.push(n);
  }
  box(color: string, part: Part, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0) { this.add(new THREE.BoxGeometry(w, h, d), color, part, x, y, z, rx, ry); }
  quad(color: string, part: Part, p: THREE.Vector3[]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => p[i].toArray()), 3)); g.computeVertexNormals(); this.add(g, color, part);
  }
  /** Thân xe nối các mặt cắt dọc theo z: [z, đáy, vai, nửa bề rộng]. */
  hull(color: string, part: Part, st: [number, number, number, number][]) {
    const ring = ([z, a, b, w]: [number, number, number, number]) => [[-w * 0.94, a], [-w, a + (b - a) * 0.3], [-w, a + (b - a) * 0.72], [-w * 0.93, b], [w * 0.93, b], [w, a + (b - a) * 0.72], [w, a + (b - a) * 0.3], [w * 0.94, a]].map(([x, y]) => new THREE.Vector3(x, y, z));
    for (let i = 0; i < st.length - 1; i++) { const A = ring(st[i]), B = ring(st[i + 1]); for (let j = 0; j < 7; j++) this.quad(color, part, [A[j], B[j], B[j + 1], A[j + 1]]); }
    for (const [s, r] of [[-1, ring(st[0])], [1, ring(st[st.length - 1])]] as const) for (const [a, b, c, d] of [[0, 1, 6, 7], [1, 2, 5, 6], [2, 3, 4, 5]]) this.quad(color, part, s > 0 ? [r[a], r[d], r[c], r[b]] : [r[a], r[b], r[c], r[d]]);
  }
  /** Khoang kính: đáy [z sau, z trước, nửa rộng, y], nóc tương tự. Kính là các ô đặt nhô 1 cm trên khung sơn. */
  cabin(b: [number, number, number, number], t: [number, number, number, number], splits: number[], roof: Part = 1, color = '#ffffff', frame: Part = 1) {
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), F = [[-1, 0], [-1, 1], [1, 1], [1, 0]].map(([s, e]) => [V(s * b[2], b[3], b[e]), V(s * t[2], t[3], t[e])]);
    const face = (p: THREE.Vector3[], cells: [number, number][], v0: number, v1: number) => {
      this.quad(color, frame, p);
      const n = p[1].clone().sub(p[0]).cross(p[3].clone().sub(p[0])).normalize().multiplyScalar(0.012), at = (u: number, v: number) => p[0].clone().lerp(p[1], u).lerp(p[3].clone().lerp(p[2], u), v).add(n);
      for (const [a, c] of cells) this.quad('#2b3a46', 2, [at(a, v0), at(c, v0), at(c, v1), at(a, v1)]);
    };
    const side: [number, number][] = splits.slice(1).map((s, i) => [splits[i] + 0.018, s - 0.018]), flip = side.map(([a, c]): [number, number] => [1 - c, 1 - a]);
    face([F[2][0], F[3][0], F[3][1], F[2][1]], flip, 0.1, 0.9); face([F[0][0], F[1][0], F[1][1], F[0][1]], side, 0.1, 0.9);
    face([F[1][0], F[2][0], F[2][1], F[1][1]], [[0.06, 0.94]], 0.06, 0.93); face([F[3][0], F[0][0], F[0][1], F[3][1]], [[0.09, 0.91]], 0.12, 0.88);
    this.quad(color, roof, [F[0][1], F[1][1], F[2][1], F[3][1]]);
  }
  wheels(r: number, w: number, zs: number[], half: number) {
    for (const z of zs) for (const s of [-1, 1]) {
      this.add(new THREE.CylinderGeometry(r, r, w, 12), RUBBER, 0, s * (half - w / 2 + 0.02), r, z, 0, 0, Math.PI / 2);
      this.add(new THREE.CircleGeometry(r * 0.6, 8), CHROME, 0, s * (half + 0.026), r, z, 0, (s * Math.PI) / 2); this.add(new THREE.CircleGeometry(r * 1.2, 12), '#141417', 0, s * (half + 0.004), r * 1.04, z, 0, (s * Math.PI) / 2);
    }
  }
  done() { const g = mergeGeometries(this.list)!; this.list.forEach((q) => q.dispose()); return g; }
}

function taxi() { // JPN TAXI 4.40 x 1.695 x 1.75 m
  const s = new Shop(), w = 0.845;
  s.hull('#ffffff', 1, [[-2.2, 0.42, 0.88, 0.72], [-2.1, 0.27, 1.02, 0.81], [-1.3, 0.2, 1.05, w], [0.95, 0.2, 1.02, w], [1.62, 0.22, 0.96, 0.82], [2.08, 0.28, 0.82, 0.76], [2.2, 0.4, 0.68, 0.66]]);
  s.cabin([-2.08, 1.42, 0.8, 1.02], [-1.74, 0.5, 0.67, 1.7], [0, 0.2, 0.52, 0.83, 0.99]); s.box('#ffffff', 1, 1.2, 0.06, 2.0, 0, 1.71, -0.62);
  s.wheels(0.31, 0.19, [-1.38, 1.37], w);
  for (const e of [-1, 1]) { s.box('#fff6df', 3, 0.3, 0.15, 0.12, e * 0.6, 0.76, 2.06, -0.3, e * 0.35); s.box('#d8281e', 4, 0.13, 0.42, 0.1, e * 0.7, 0.98, -2.1); s.box('#1d2024', 0, 0.16, 0.11, 0.09, e * 0.94, 1.06, 0.98); }
  s.box('#15171a', 0, 1.1, 0.16, 0.06, 0, 0.42, 2.17); s.box(CHROME, 0, 0.7, 0.05, 0.05, 0, 0.68, 2.2);
  s.box('#1e6b45', 0, 0.33, 0.165, 0.02, 0, 0.42, 2.215); s.box('#1e6b45', 0, 0.33, 0.165, 0.02, 0, 0.62, -2.215);
  s.box('#fff3d0', 5, 0.45, 0.16, 0.15, 0, 1.83, 0.06); s.box('#ff3a22', 5, 0.3, 0.1, 0.02, -0.4, 1.12, 1.33, -0.9); // đèn nóc và chữ 空車
  return s.done();
}
function sedan() { // 4.6 x 1.76 x 1.46 m
  const s = new Shop(), w = 0.88;
  s.hull('#ffffff', 1, [[-2.3, 0.4, 0.82, 0.74], [-2.18, 0.26, 0.94, 0.84], [-1.4, 0.18, 0.93, w], [0.9, 0.18, 0.92, w], [1.7, 0.2, 0.8, 0.85], [2.18, 0.27, 0.68, 0.78], [2.3, 0.36, 0.56, 0.68]]);
  s.cabin([-1.85, 1.1, 0.79, 0.91], [-0.98, 0.18, 0.62, 1.42], [0, 0.3, 0.62, 0.98]); s.wheels(0.32, 0.2, [-1.36, 1.4], w);
  for (const e of [-1, 1]) { s.box('#fff6df', 3, 0.36, 0.11, 0.12, e * 0.6, 0.63, 2.17, -0.25, e * 0.32); s.box('#d8281e', 4, 0.36, 0.12, 0.08, e * 0.58, 0.78, -2.25); s.box('#1d2024', 0, 0.15, 0.1, 0.08, e * 0.95, 0.98, 0.72); }
  s.box('#15171a', 0, 1.0, 0.16, 0.06, 0, 0.42, 2.27); s.box(PLATE, 0, 0.33, 0.165, 0.02, 0, 0.42, 2.312); s.box(PLATE, 0, 0.33, 0.165, 0.02, 0, 0.6, -2.315);
  return s.done();
}
function van() { // xe tải hộp kei 3.4 x 1.48 x 1.9 m
  const s = new Shop(), w = 0.74;
  s.hull('#ffffff', 1, [[-1.7, 0.34, 1.0, 0.71], [-1.62, 0.24, 1.02, w], [1.3, 0.24, 1.02, w], [1.62, 0.26, 0.98, 0.72], [1.7, 0.36, 0.86, 0.66]]);
  s.cabin([-1.66, 1.6, 0.72, 1.01], [-1.6, 1.02, 0.67, 1.84], [0.03, 0.34, 0.68, 0.98]); s.wheels(0.27, 0.16, [-1.12, 1.18], w);
  for (const e of [-1, 1]) { s.box('#fff6df', 3, 0.22, 0.2, 0.08, e * 0.52, 0.78, 1.68); s.box('#d8281e', 4, 0.1, 0.34, 0.06, e * 0.65, 0.84, -1.69); s.box('#1d2024', 0, 0.12, 0.2, 0.07, e * 0.82, 1.2, 1.26); }
  s.box('#22252a', 0, 0.9, 0.1, 0.05, 0, 0.5, 1.7); s.box('#f2c233', 0, 0.33, 0.165, 0.02, 0, 0.42, 1.725); s.box('#f2c233', 0, 0.33, 0.165, 0.02, 0, 0.48, -1.71);
  return s.done();
}
function bus() { // xe buýt thành phố 10.4 x 2.48 x 3.0 m
  const s = new Shop(), w = 1.24;
  s.hull('#f3f0e6', 0, [[-5.2, 0.42, 1.3, 1.18], [-5.1, 0.3, 1.32, w], [5.0, 0.3, 1.32, w], [5.2, 0.42, 1.3, 1.16]]);
  for (const e of [-1, 1]) { s.box('#ffffff', 1, 0.03, 0.42, 10.0, e * (w + 0.008), 0.74, 0); s.box('#ffffff', 1, 0.03, 0.1, 10.0, e * (w + 0.008), 1.14, 0); }
  s.cabin([-5.08, 5.12, 1.22, 1.31], [-5.0, 5.0, 1.16, 2.62], [0.01, 0.13, 0.25, 0.37, 0.49, 0.61, 0.73, 0.85, 0.99], 0, '#f3f0e6', 0); s.hull('#e9e6dc', 0, [[-5.0, 2.6, 2.9, 1.17], [4.9, 2.6, 2.9, 1.17], [5.08, 2.6, 2.84, 1.12]]); s.box('#d5d2c8', 0, 1.6, 0.2, 2.4, 0, 3.0, -2.4);
  s.wheels(0.47, 0.28, [-2.9, 2.7], w); s.box('#ffb030', 5, 1.5, 0.24, 0.03, 0, 2.73, 5.1); s.box('#ffb030', 5, 0.02, 0.22, 0.9, -1.18, 2.74, 3.0);
  for (const e of [-1, 1]) { s.box('#fff6df', 3, 0.26, 0.18, 0.06, e * 0.86, 0.72, 5.2); s.box('#d8281e', 4, 0.16, 0.42, 0.06, e * 1.0, 1.0, -5.2); s.box('#1d2024', 0, 0.1, 0.42, 0.16, e * 1.36, 2.1, 5.14); }
  s.box('#1e6b45', 0, 0.44, 0.22, 0.02, 0, 0.62, 5.22);
  return s.done();
}
function bicycle() { // xe đạp mamachari có người đạp
  const s = new Shop(), rod = (c: string, r: number, a: XZ, b: XZ, x = 0) => { const dy = b[0] - a[0], dz = b[1] - a[1]; s.add(new THREE.CylinderGeometry(r, r, Math.hypot(dy, dz), 5), c, 0, x, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(dz, dy)); }, frame = '#4f8f8a';
  for (const z of [-0.52, 0.52]) s.add(new THREE.TorusGeometry(0.31, 0.025, 4, 14), RUBBER, 0, 0, 0.335, z, 0, Math.PI / 2);
  rod(frame, 0.024, [0.335, -0.52], [0.33, -0.1]); rod(frame, 0.024, [0.33, -0.1], [0.84, -0.26]); rod(frame, 0.024, [0.33, -0.1], [0.72, 0.36]); rod(frame, 0.024, [0.335, 0.52], [0.98, 0.32]);
  s.box('#c79b62', 0, 0.36, 0.22, 0.26, 0, 0.8, 0.58); s.box('#2a2a2e', 0, 0.16, 0.06, 0.24, 0, 0.87, -0.26); s.box(CHROME, 0, 0.5, 0.025, 0.025, 0, 1.0, 0.3); s.box('#fff6df', 3, 0.07, 0.07, 0.05, 0, 0.62, 0.52); s.box('#d8281e', 4, 0.06, 0.05, 0.03, 0, 0.62, -0.66);
  // Người đạp, tỉ lệ chibi
  s.add(new THREE.CylinderGeometry(0.12, 0.18, 0.42, 8), '#ffffff', 1, 0, 1.1, -0.17, 0.2); s.add(new THREE.SphereGeometry(0.25, 10, 7), '#f3cfae', 0, 0, 1.5, -0.08); s.add(new THREE.SphereGeometry(0.275, 10, 6, 0, 6.3, 0, 1.75), '#3a2a24', 0, 0, 1.53, -0.1, -0.35);
  for (const e of [-1, 1]) { s.add(new THREE.CylinderGeometry(0.05, 0.055, 0.42, 6), '#ffffff', 1, e * 0.18, 1.1, 0.06, -1.15); s.add(new THREE.CylinderGeometry(0.06, 0.075, 0.4, 6), '#39435e', 0, e * 0.09, 0.74, -0.06, -1.0); s.add(new THREE.CylinderGeometry(0.05, 0.06, 0.4, 6), '#39435e', 0, e * 0.09, 0.48 + e * 0.06, 0.1); s.box('#f4f1ea', 0, 0.09, 0.07, 0.2, e * 0.09, 0.27 + e * 0.06, 0.13); }
  return s.done();
}
const MODELS: Record<VehicleKind, { make: () => THREE.BufferGeometry; len: number; half: number; base: number; paints: string[]; weight: number; beam: number }> = {
  taxi: { make: taxi, len: 4.4, half: 0.85, base: 2.75, paints: ['#1d2747', '#1d2747', '#1d2747', '#1d2747', '#17171a', '#f2c200', '#2c7a46'], weight: 0.4, beam: 1 },
  sedan: { make: sedan, len: 4.6, half: 0.88, base: 2.76, paints: ['#e9e8e4', '#b9bec2', '#3a3f46', '#7a2a2a', '#2c4a6e', '#d8d2c4', '#1f1f23'], weight: 0.27, beam: 1 },
  van: { make: van, len: 3.4, half: 0.74, base: 2.3, paints: ['#f4f3ee', '#f4f3ee', '#bcd3d8', '#e8d9a8', '#9db38a'], weight: 0.18, beam: 0.9 },
  bus: { make: bus, len: 10.4, half: 1.24, base: 5.6, paints: ['#4f9a5a', '#e0723a', '#3f7fc0'], weight: 0.07, beam: 1.3 },
  bicycle: { make: bicycle, len: 1.8, half: 0.3, base: 1.04, paints: ['#e88aa4', '#f2c86a', '#7fb0c9', '#f4f0e6', '#8a6fb0', '#d8604a'], weight: 0.08, beam: 0.3 },
};

function bodyMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = shared.glow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; attribute vec4 aPaint; varying float vPart,vBrake;')
      .replace('#include <color_vertex>', 'vColor=vec4(color,1.); vPart=aPart; vBrake=aPaint.w; if(aPart>.5&&aPart<1.5) vColor.rgb*=aPaint.rgb;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow; varying float vPart,vBrake;')
      .replace('#include <emissivemap_fragment>', `
        float part=floor(vPart+.5); if(part==3.) totalEmissiveRadiance+=vec3(1.,.9,.7)*(.12+uGlow*2.6); if(part==4.) totalEmissiveRadiance+=vec3(1.,.05,.02)*(uGlow*.75+vBrake*(.8+uGlow*1.4));
        if(part==5.) totalEmissiveRadiance+=vColor.rgb*(.12+uGlow*1.5); if(part==2.) totalEmissiveRadiance+=vec3(1.,.72,.42)*uGlow*.045;`)
      .replace('#include <opaque_fragment>', `
        #ifdef USE_FOG
          vec3 vd=normalize(vViewPosition); float fr=pow(1.-abs(dot(vd,normal)),2.5); float k=part==2.?.24+.6*fr:part==1.?.05+.3*fr:0.; outgoingLight=mix(outgoingLight,fogColor*(part==2.?.8:1.),k*(1.-uGlow*.55));
        #endif
        #include <opaque_fragment>`);
  };
  return m;
}
/** Tấm phẳng dưới gầm: bóng xe ban ngày, vệt đèn pha và đèn hậu ban đêm. Dài 16 m, rộng 5 m, gốc ở tâm xe. */
function beamMesh(count: number) {
  const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uGlow: shared.glow },
    vertexShader: 'attribute vec3 aSize; varying vec2 vQ; varying vec3 vS; void main(){ vec3 p=vec3(position.x*(5.+aSize.y),0.,position.z*(aSize.x+20.)+3.5*aSize.z); vQ=vec2(p.x,p.z); vS=aSize; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.); }',
    fragmentShader: `uniform float uGlow; varying vec2 vQ; varying vec3 vS; void main(){
      vec2 q=vec2(abs(vQ.x)-vS.y,abs(vQ.y)-vS.x*.5); float d=length(max(q+.25,0.))+min(max(q.x,q.y)+.25,0.); float sh=smoothstep(.55,-.35,d)*.5;
      float f=vQ.y-vS.x*.5; float wid=.55+max(f,0.)*.17; float fore=smoothstep(-.1,1.4,f)*exp(-max(f,0.)*.3)*(exp(-pow((vQ.x-.55*vS.y)/wid,2.))+exp(-pow((vQ.x+.55*vS.y)/wid,2.)));
      float b=-vQ.y-vS.x*.5; float back=smoothstep(-.1,.5,b)*exp(-max(b,0.)*1.3)*exp(-pow(vQ.x/(vS.y*1.3),2.));
      gl_FragColor=vec4((vec3(1.,.82,.54)*fore*.62*vS.z+vec3(1.,.08,.03)*back*.4)*uGlow,sh*(1.-uGlow*.3)); }`,
  }), count);
  m.renderOrder = 3; m.frustumCulled = false; m.name = 'traffic-beams';
  return m;
}

export interface Route {
  /** Các điểm trên tim làn, theo chiều xe chạy (toạ độ thế giới). Nhớ là xe đi bên trái: `road().up` và `.down` đã đúng chiều. */
  pts: XZ[];
  /** Vòng kín hay chạy hết đường rồi xuất hiện lại ở đầu (mặc định kín). */ closed?: boolean;
  count: number;
  /** m/s; phố nhỏ khoảng 7, đại lộ 11. */ speed?: number;
  /** Vạch dừng theo đèn: điểm nằm trên làn và nhóm đèn (0 đường chính, 1 đường cắt). */ stops?: { at: XZ; group: 0 | 1 }[];
  /** Tỉ lệ từng loại xe; bỏ trống dùng tỉ lệ Tokyo mặc định. */ kinds?: Partial<Record<VehicleKind, number>>;
  /** Lệch sang trái tim làn (m), ví dụ 1.1 cho xe đạp sát lề. */ shift?: number;
  round?: number;
}
interface Car { kind: VehicleKind; slot: number; s: number; v: number; v0: number; route: number; x: number; z: number; dx: number; dz: number; brake: number }

/**
 * Xe cộ chạy theo làn, bên trái đường, giữ khoảng cách, dừng đèn đỏ và dừng khi có người đứng trước mũi.
 * Mỗi loại xe một lệnh vẽ, thêm một lệnh cho vệt đèn. Gọi `update` trong `tick` của vùng.
 */
export class Traffic {
  readonly group = new THREE.Group();
  readonly cars: Car[] = [];
  private tracks: Track[] = [];
  private stops: { s: number; group: 0 | 1 }[][] = [];
  private mesh = new Map<VehicleKind, THREE.InstancedMesh>();
  private paint = new Map<VehicleKind, THREE.InstancedBufferAttribute>();
  private beams: THREE.InstancedMesh | null = null;
  private height: (x: number, z: number) => number;
  private tmp = { x: 0, z: 0, dx: 0, dz: 0 };

  /** Màu sơn và cỡ quầng đèn của từng xe, để xếp lại chỗ khi chỉ vẽ những xe ở gần. */
  private coats: [number, number, number][] = [];
  private eye: { x: number; z: number } | null = null;

  /**
   * `reach`: chỉ vẽ xe cách mắt (đặt bằng `look`) chừng này mét. `wary`: xe nhường cả xe thuộc tuyến khác, dùng khi các tuyến nhập làn hay cắt nhau.
   */
  constructor(private routes: Route[], private o: { height?: (x: number, z: number) => number; seed?: number; lite?: boolean; reach?: number; wary?: boolean } = {}) {
    this.height = o.height ?? (() => 0);
    const r = rng((o.seed ?? 1) * 77 + 5), n = new Map<VehicleKind, number>(), paints = new Map<VehicleKind, number[]>();
    routes.forEach((q, k) => {
      const t = new Track(q.pts, q.closed ?? true, q.round); this.tracks.push(t);
      this.stops.push((q.stops ?? []).map((s) => ({ s: t.nearest(...s.at).s, group: s.group })).sort((a, b) => a.s - b.s));
      const w = Object.entries(q.kinds ?? Object.fromEntries(Object.entries(MODELS).map(([a, m]) => [a, m.weight]))) as [VehicleKind, number][], sum = w.reduce((s, [, v]) => s + v, 0);
      const count = Math.min(Math.max(1, Math.round(q.count * (o.lite ? 0.6 : 1))), Math.floor(t.len / 9));
      for (let i = 0; i < count; i++) {
        let p = r() * sum, kind = w[0][0]; for (const [a, v] of w) { p -= v; if (p <= 0) { kind = a; break; } }
        const slot = n.get(kind) ?? 0, list = MODELS[kind].paints, c = new THREE.Color(list[Math.floor(r() * list.length)]);
        n.set(kind, slot + 1); (paints.get(kind) ?? paints.set(kind, []).get(kind)!).push(c.r, c.g, c.b, 0); this.coats.push([c.r, c.g, c.b]);
        this.cars.push({ kind, slot, s: ((i + 0.2 + r() * 0.5) / count) * t.len, v: 0, v0: (q.speed ?? 8) * (0.86 + r() * 0.24) * (kind === 'bicycle' ? 0.5 : kind === 'bus' ? 0.85 : 1), route: k, x: 0, z: 0, dx: 0, dz: 1, brake: 0 });
      }
    });
    const mat = bodyMaterial();
    for (const [kind, count] of n) {
      const g = MODELS[kind].make(), m = new THREE.InstancedMesh(g, mat, count), a = new THREE.InstancedBufferAttribute(new Float32Array(paints.get(kind)!), 4);
      a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aPaint', a);
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = `traffic-${kind}`;
      this.mesh.set(kind, m); this.paint.set(kind, a); this.group.add(m);
    }
    if (this.cars.length) {
      this.beams = beamMesh(this.cars.length);
      this.beams.geometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(this.cars.flatMap((c) => { const m = MODELS[c.kind]; return [m.len, m.half, m.beam]; })), 3));
      this.group.add(this.beams);
    }
    for (const c of this.cars) c.v = c.v0 * 0.7;
    this.update(0);
  }

  /** Chỗ mắt đang nhìn, cho `reach`. */
  look(eye: { x: number; z: number }) { this.eye = eye; }
  /** `player`: vị trí người chơi, để xe dừng nhường. */
  update(dt: number, player?: { x: number; z: number }) {
    dt = Math.min(dt, 0.1);
    this.routes.forEach((_, k) => {
      const t = this.tracks[k], list = this.cars.filter((c) => c.route === k).sort((a, b) => a.s - b.s);
      list.forEach((c, i) => {
        const M = MODELS[c.kind], half = M.len / 2;
        let gap = Infinity, lead = 0;
        const next = list[(i + 1) % list.length];
        if (next !== c) { let d = next.s - c.s; if (d <= 0) d += t.closed ? t.len : 1e6; gap = d - half - MODELS[next.kind].len / 2; lead = next.v; }
        for (const s of this.stops[k]) { let d = s.s - c.s - half; if (t.closed && d < -half) d += t.len; if (d < -0.6 || d > 45) continue; const l = signalState(s.group); if (l === 'red' || (l === 'amber' && d > (c.v * c.v) / 5)) if (d < gap) { gap = d; lead = 0; } }
        if (player) for (let d = 0.5; d < 11; d += 1.1) { t.at(c.s + half + d, this.tmp, this.routes[k].shift ?? 0); if (Math.hypot(this.tmp.x - player.x, this.tmp.z - player.z) < M.half + 0.75) { if (d - 1 < gap) { gap = d - 1; lead = 0; } break; } }
        if (this.o.wary) for (const q of this.cars) {
          if (q.route === k) continue; const x = q.x - c.x, z = q.z - c.z; if (Math.abs(x) > 16 || Math.abs(z) > 16) continue;
          const f = x * c.dx + z * c.dz, s = Math.abs(x * c.dz - z * c.dx), side = M.half + MODELS[q.kind].half + 0.25; if (f <= 0 || s > side) continue;
          const back = -(x * q.dx + z * q.dz), across = Math.abs(x * q.dz - z * q.dx); if (back > 0 && across < side && this.cars.indexOf(q) > this.cars.indexOf(c)) continue; // cả hai cùng thấy nhau: xe đứng trước trong danh sách đi trước
          const cos = q.dx * c.dx + q.dz * c.dz, d = f - half - (MODELS[q.kind].len / 2) * Math.abs(cos) - MODELS[q.kind].half * Math.sqrt(Math.max(0, 1 - cos * cos)); if (d < gap) { gap = d; lead = Math.max(0, q.v * cos); }
        }
        // Mô hình xe bám đuôi IDM
        const want = 1.8 + Math.max(0, c.v * 1.25 + (c.v * (c.v - lead)) / 4.6), a = 1.5 * (1 - (c.v / c.v0) ** 4 - (gap < Infinity ? (want / Math.max(gap, 0.25)) ** 2 : 0));
        c.v = Math.max(0, c.v + clamp(a, -7, 1.5) * dt); c.s += c.v * dt; c.brake += ((a < -0.7 || c.v < 0.15 ? 1 : 0) - c.brake) * Math.min(1, dt * 8);
        if (t.closed) c.s = t.wrap(c.s); else if (c.s > t.len) c.s -= t.len;
      });
    });
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    const used = new Map<VehicleKind, number>(), eye = this.o.reach ? this.eye : null; let seen = 0;
    this.cars.forEach((c, i) => {
      const t = this.tracks[c.route], M = MODELS[c.kind], L = this.routes[c.route].shift ?? 0, a = t.at(c.s + M.base / 2, { x: 0, z: 0, dx: 0, dz: 0 }, L), b = t.at(c.s - M.base / 2, { x: 0, z: 0, dx: 0, dz: 0 }, L);
      const ya = this.height(a.x, a.z), yb = this.height(b.x, b.z), l = Math.hypot(a.x - b.x, a.z - b.z) || 1;
      c.x = (a.x + b.x) / 2; c.z = (a.z + b.z) / 2; c.dx = (a.x - b.x) / l; c.dz = (a.z - b.z) / l;
      const fade = t.closed ? 1 : clamp(Math.min(c.s, t.len - c.s) / 3, 0.001, 1);
      q.setFromEuler(e.set(-Math.atan2(ya - yb, l), Math.atan2(c.dx, c.dz), 0)); p.set(c.x, (ya + yb) / 2, c.z); m4.compose(p, q, one.setScalar(fade));
      let slot = c.slot, n = i;
      if (this.o.reach) { // dồn các xe ở gần về đầu bảng, phần còn lại không vẽ
        if (eye && Math.hypot(c.x - eye.x, c.z - eye.z) > this.o.reach) { one.setScalar(1); return; }
        slot = used.get(c.kind) ?? 0; used.set(c.kind, slot + 1); n = seen++; this.paint.get(c.kind)!.setXYZ(slot, ...this.coats[i]); (this.beams!.geometry.getAttribute('aSize') as THREE.InstancedBufferAttribute).setXYZ(n, M.len, M.half, M.beam);
      }
      this.mesh.get(c.kind)!.setMatrixAt(slot, m4); this.paint.get(c.kind)!.setW(slot, c.brake);
      p.y += 0.03; m4.compose(p, q, one); this.beams!.setMatrixAt(n, m4); one.setScalar(1);
    });
    if (this.o.reach) { for (const [kind, m] of this.mesh) { m.count = used.get(kind) ?? 0; m.visible = m.count > 0; } if (this.beams) { this.beams.count = seen; this.beams.visible = seen > 0; this.beams.geometry.getAttribute('aSize').needsUpdate = true; } }
    for (const m of this.mesh.values()) m.instanceMatrix.needsUpdate = true;
    for (const a of this.paint.values()) a.needsUpdate = true;
    if (this.beams) this.beams.instanceMatrix.needsUpdate = true;
  }

  /** Đẩy người chơi ra khỏi thân xe; gọi trong `confine(from, to)` của vùng. */
  push(to: { x: number; z: number }, body = 0.38) {
    for (const c of this.cars) {
      const M = MODELS[c.kind], x = to.x - c.x, z = to.z - c.z; if (Math.abs(x) > 7 || Math.abs(z) > 7) continue;
      const f = x * c.dx + z * c.dz, s = x * c.dz - z * c.dx, hf = M.len / 2 + body, hs = M.half + body; // f dọc xe, s ngang xe
      if (Math.abs(f) >= hf || Math.abs(s) >= hs) continue;
      const ks = (Math.sign(s) || 1) * hs - s, kf = (Math.sign(f) || 1) * hf - f;
      if (Math.abs(ks) < Math.abs(kf)) { to.x += c.dz * ks; to.z -= c.dx * ks; } else { to.x += c.dx * kf; to.z += c.dz * kf; }
    }
  }
}
/** Hình một chiếc xe đứng yên để đặt làm cảnh (bến taxi…): trả về mesh đã tô màu, đầu xe hướng +Z. */
export function parked(kind: VehicleKind, spots: { x: number; y?: number; z: number; ry: number; paint?: string }[]): THREE.InstancedMesh {
  const M = MODELS[kind], g = M.make(), m = new THREE.InstancedMesh(g, bodyMaterial(), spots.length), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col: number[] = [];
  spots.forEach((s, i) => { m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y ?? 0, s.z), q.setFromAxisAngle(up, s.ry), new THREE.Vector3(1, 1, 1))); const c = new THREE.Color(s.paint ?? M.paints[i % M.paints.length]); col.push(c.r, c.g, c.b, 0); });
  g.setAttribute('aPaint', new THREE.InstancedBufferAttribute(new Float32Array(col), 4));
  m.castShadow = m.receiveShadow = true; m.name = `parked-${kind}`;
  m.computeBoundingSphere();
  return m;
}
