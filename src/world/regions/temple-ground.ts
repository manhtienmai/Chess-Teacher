import * as THREE from 'three';
import { clamp, noise2, rng, smooth } from '../../core/math';
import { canvasTexture, shared, type Kit } from '../kit';
import type { Path } from '../nature';
import type { BloomSpot } from './temple-bloom';

/*
 * Mặt sân chùa: sỏi trắng chải thành luống ôm theo lối đi và gốc đèn, đảo rêu quanh gốc cây, viền đá granit,
 * cánh hoa rụng dồn thành vạt. Mọi mép đều sắc vì shader đọc một bản đồ khoảng cách chứ không tô màu theo đỉnh lưới.
 */
type Rect = { x0: number; x1: number; z0: number; z1: number };
type Disc = { x: number; z: number; r: number };

/** Lối đi đã làm cong giống hệt `pathMesh`, thành các đoạn thẳng ngắn. */
export interface Ribbon { w: number; pts: [number, number][]; box: Rect }
export function ribbons(paths: Path[]): Ribbon[] {
  return paths.map((p) => {
    const c = new THREE.CatmullRomCurve3(p.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.2), n = p.pts.length < 3 ? 1 : Math.ceil(c.getLength() / 1.1), pts = c.getSpacedPoints(n).map((q): [number, number] => [q.x, q.z]), xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
    return { w: p.w, pts, box: { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) } };
  });
}
const boxDist = (r: Rect, x: number, z: number) => { const a = Math.max(r.x0 - x, x - r.x1), b = Math.max(r.z0 - z, z - r.z1); return a > 0 && b > 0 ? Math.sqrt(a * a + b * b) : a > b ? a : b; };
/** Khoảng cách tới mép lối đi gần nhất, âm khi ở trong; `best` để bỏ sớm những lối đi ở xa. */
function ribbonDist(list: Ribbon[], x: number, z: number, best = Infinity, skip?: Ribbon) {
  for (const r of list) {
    if (r === skip || boxDist(r.box, x, z) - r.w / 2 > best) continue;
    for (let i = 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[i - 1], dx = r.pts[i][0] - ax, dz = r.pts[i][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), ex = x - ax - dx * t, ez = z - az - dz * t, d = Math.sqrt(ex * ex + ez * ez) - r.w / 2;
      if (d < best) best = d;
    }
  }
  return best;
}

export interface Court { map: THREE.Texture; gravel: THREE.Texture; rect: THREE.Vector4; /** Rãnh sỏi hứng nước mái: tâm và nửa cạnh. */ drip: THREE.Vector4 }
export interface CourtSpec {
  rect: Rect; paths: Ribbon[];
  /** Vật cứng mà luống sỏi vòng quanh. */ solids: (Rect | Disc)[];
  /** Đảo rêu. */ moss: Disc[]; walls?: Rect;
  /** Nơi có sỏi 0..1. */ gravel: (x: number, z: number) => number;
  drip?: [number, number, number, number]; cell?: number;
}
/** Bản đồ sân: R khoảng cách tới viền đá gần nhất, G khoảng cách có dấu tới đảo rêu, A độ phủ sỏi. */
export function courtMap(o: CourtSpec): Court {
  const { rect: q, cell = 0.125 } = o, W = Math.ceil((q.x1 - q.x0) / cell), H = Math.ceil((q.z1 - q.z0) / cell), d = new Uint16Array(W * H * 4), half = THREE.DataUtils.toHalfFloat, one = half(1), zero = half(0);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = q.x0 + ((i + 0.5) / W) * (q.x1 - q.x0), z = q.z0 + ((j + 0.5) / H) * (q.z1 - q.z0), k = (j * W + i) * 4, g = o.gravel(x, z);
    d[k + 2] = zero;
    if (g < 0.02) { d[k] = zero; d[k + 1] = one; d[k + 3] = zero; continue; }
    let m = o.walls ? -boxDist(o.walls, x, z) - 0.5 : 9; // dải rêu dọc chân tường
    for (const c of o.moss) { const dx = x - c.x, dz = z - c.z; if (Math.abs(dx) < 6 && Math.abs(dz) < 6) m = Math.min(m, Math.sqrt(dx * dx + dz * dz) - c.r); }
    let e = Math.max(m, 0) + 0.05;
    for (const s of o.solids) {
      if ('r' in s) { const dx = x - s.x, dz = z - s.z, far = e + s.r; if (dx > far || dx < -far || dz > far || dz < -far) continue; e = Math.min(e, Math.sqrt(dx * dx + dz * dz) - s.r); } else { const v = boxDist(s, x, z); if (v < e) e = v; }
    }
    e = ribbonDist(o.paths, x, z, e);
    d[k] = half(Math.max(e, 0)); d[k + 1] = half(clamp(m, -4, 4)); d[k + 3] = half(g);
  }
  const map = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  return { map, gravel: gravelTile(), rect: new THREE.Vector4(q.x0, q.z0, 1 / (q.x1 - q.x0), 1 / (q.z1 - q.z0)), drip: new THREE.Vector4(...(o.drip ?? [0, 0, -1, -1])) };
}

let pebbles: THREE.Texture | null = null;
/** Ô sỏi 1,2 m vẽ từng viên, nối liền bốn phía. */
function gravelTile() {
  if (pebbles) return pebbles;
  const S = 512, r = rng(41);
  pebbles = canvasTexture(S, S, (c) => {
    c.fillStyle = '#a39b8c'; c.fillRect(0, 0, S, S);
    for (let i = 0; i < 6200; i++) {
      const x = r() * S, y = r() * S, a = 3.4 + r() * 3.4, b = a * (0.62 + r() * 0.3), t = r() * 3.14, v = i < 2200 ? 0.78 + r() * 0.1 : 0.9 + r() * 0.13, hue = r();
      for (const ox of x < 8 ? [0, S] : x > S - 8 ? [0, -S] : [0]) for (const oy of y < 8 ? [0, S] : y > S - 8 ? [0, -S] : [0]) {
        c.fillStyle = 'rgba(96,86,72,.5)'; c.beginPath(); c.ellipse(x + ox + 0.9, y + oy + 1.1, a, b, t, 0, 7); c.fill();
        c.fillStyle = `rgb(${Math.min(255, 244 * v + hue * 8)},${Math.min(255, 240 * v)},${Math.min(255, 231 * v - hue * 8)})`; c.beginPath(); c.ellipse(x + ox, y + oy, a, b, t, 0, 7); c.fill();
      }
    }
  });
  pebbles.wrapS = pebbles.wrapT = THREE.RepeatWrapping; pebbles.anisotropy = 8; pebbles.userData.shared = true;
  return pebbles;
}

/** Viền đá granit cao 12 cm dọc hai mép lối đi, chừa chỗ các lối giao nhau. */
export function kerbs(k: Kit, list: Ribbon[], y: (x: number, z: number) => number, keep: (x: number, z: number) => boolean) {
  const r = rng(88), tones = ['#b9b3a6', '#c5bfb2', '#aca698', '#bfb8a9'];
  for (const b of list) for (const s of [-1, 1]) for (let i = 1; i < b.pts.length; i++) {
    const [ax, az] = b.pts[i - 1], [bx, bz] = b.pts[i], L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L, nz = (bx - ax) / L, n = Math.max(1, Math.round(L / 0.95));
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n, off = s * (b.w / 2 + 0.07), x = ax + (bx - ax) * t + nx * off, z = az + (bz - az) * t + nz * off;
      if (!keep(x, z) || ribbonDist([b], x, z) < 0.03 || ribbonDist(list, x, z, 9, b) < 0.3) continue;
      k.boxr(tones[Math.floor(r() * 4)], L / n + (n === 1 ? 0.04 : -0.012), 0.2, 0.17, x, y(x, z) + 0.02 + r() * 0.012, z, 0, -Math.atan2(bz - az, bx - ax), 0);
    }
  }
}

// ——— Mặt lát ———
/** Đá lát sít mạch, mỗi hàng một chiều rộng; ảnh phủ 3,2 × 3,2 m, vừa với uv của `pathMesh`. */
export function flagstones(tones: string[], seed = 17) {
  const S = 1024, r = rng(seed);
  const t = canvasTexture(S, S, (c) => {
    c.fillStyle = '#7f7a69'; c.fillRect(0, 0, S, S);
    const rows = [150, 182, 140, 196, 164, 192];
    for (let j = 0, y = 0; j < rows.length; y += rows[j++]) for (let x = -r() * 160, x0 = x; x < S + x0 - 60;) {
      const w = Math.min(130 + r() * 190, S + x0 - x), last = S + x0 - x - w < 90, W = last ? S + x0 - x : w;
      const tone = tones[Math.floor(r() * tones.length)];
      for (const o of [0, S]) {
        c.fillStyle = tone; c.beginPath(); c.roundRect(x + o + 3, y + 3, W - 6, rows[j] - 6, 7); c.fill();
        c.strokeStyle = 'rgba(255,252,242,.35)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + o + 10, y + 5); c.lineTo(x + o + W - 10, y + 5); c.stroke();
        c.strokeStyle = 'rgba(70,60,48,.22)'; c.beginPath(); c.moveTo(x + o + 10, y + rows[j] - 5); c.lineTo(x + o + W - 10, y + rows[j] - 5); c.stroke();
      }
      x += W;
    }
    for (let i = 0; i < 9000; i++) { c.fillStyle = r() < 0.55 ? 'rgba(84,74,60,.13)' : 'rgba(255,252,244,.16)'; const q = 1.5 + r() * 3; c.fillRect(r() * S, r() * S, q, q); }
    for (let i = 0; i < 26; i++) { const x = r() * S, y = r() * S, q = 40 + r() * 90, g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, 'rgba(108,116,74,.16)'); g.addColorStop(1, 'rgba(108,116,74,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// ——— Cánh hoa rụng, ánh đèn ———
/** Mật độ cánh hoa trên mặt đất quanh các gốc cây, dồn thành vệt theo gió. */
export function fallenPetals(trees: BloomSpot[]) {
  const size = 12, grid = new Map<string, BloomSpot[]>();
  for (const t of trees) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = `${Math.floor(t.x / size) + i},${Math.floor(t.z / size) + j}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(t); }
  return (x: number, z: number) => {
    let d = 0;
    for (const t of grid.get(`${Math.floor(x / size)},${Math.floor(z / size)}`) ?? []) d += smooth(6.6 * t.s, 1.5, Math.hypot(x - t.x - 0.6, z - t.z - 0.3)) * 0.62;
    return Math.min(1, d * (0.55 + 0.75 * noise2(x * 0.32 + 3, z * 0.32 + 8)));
  };
}
/** Bể đèn: tra nhanh ánh đèn đêm rơi xuống một điểm trên mặt đất. */
export class LampPool {
  private grid = new Map<string, THREE.Vector3[]>();
  constructor(lamps: THREE.Vector3[], private reach = 5) {
    for (const l of lamps) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = `${Math.floor(l.x / reach) + i},${Math.floor(l.z / reach) + j}`; (this.grid.get(k) ?? this.grid.set(k, []).get(k)!).push(l); }
  }
  /** Độ sáng 0..~1.6 tại một điểm có pháp tuyến n. */
  at(x: number, y: number, z: number, nx = 0, ny = 1, nz = 0) {
    const near = this.grid.get(`${Math.floor(x / this.reach)},${Math.floor(z / this.reach)}`);
    if (!near) return 0;
    let s = 0;
    for (const l of near) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-3, f = 1 - d / this.reach;
      if (f > 0) s += f * f * (0.35 + 0.65 * Math.max(0, (dx * nx + dy * ny + dz * nz) / d));
    }
    return Math.min(1.7, s * 1.15);
  }
  /** Thêm ánh đèn của vùng vào các mesh của bộ kiến trúc chùa (thuộc tính `aNight`). */
  relight(group: THREE.Object3D) {
    group.traverse((o) => {
      const g = (o as THREE.Mesh).geometry, a = g?.attributes.aNight, p = g?.attributes.position, n = g?.attributes.normal;
      if (!a || !p || !n || o instanceof THREE.InstancedMesh) return;
      for (let i = 0; i < p.count; i++) { const v = this.at(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)); if (v > 0.004) a.setXYZ(i, a.getX(i) + v * 1.5, a.getY(i) + v * 0.86, a.getZ(i) + v * 0.42); }
      a.needsUpdate = true;
    });
  }
}

/** Thảm cỏ non: mảng đậm nhạt lớn, cụm cỏ, và từng ngọn cỏ khi nhìn gần. Chỗ đất và đá (không ngả lục) thì lấm tấm hạt. */
const GRASS_GLSL = /* glsl */ `
  float lawn=smoothstep(.0,.07,diffuseColor.g-diffuseColor.r), clump=pn(vPw.xz*1.6)*.5+pn(vPw.xz*4.7)*.5, broad=pn(vPw.xz*.19+4.);
  float blade=pn(vPw.xz*27.)*.5+pn(mat2(.8,-.6,.6,.8)*vPw.xz*61.)*.5, fine=smoothstep(.1,.02,fw);
  vec3 turf=mix(vec3(.60,.71,.60),vec3(.95,.97,.86),clamp(clump*.75+broad*.5-.12,0.,1.))*(1.+(blade-.5)*.5*fine);
  diffuseColor.rgb*=mix(vec3(.93+.12*clump+(blade-.5)*.14*fine),turf,lawn);`;
const COURT_GLSL = /* glsl */ `
  vec2 cq=(vPw.xz-uRect.xy)*uRect.zw; float inside=step(0.,cq.x)*step(cq.x,1.)*step(0.,cq.y)*step(cq.y,1.);
  vec4 cm=texture2D(tCourt,clamp(cq,0.,1.)); edgeD=mix(9.,cm.r,inside);
  float rag=pn(vPw.xz*2.1)*.6+pn(vPw.xz*6.7)*.4-.5, sand=smoothstep(.46,.54,cm.a*inside+rag*.3);
  if(inside>.5){
    vec3 g1=texture2D(tGravel,vPw.xz*.833).rgb, g2=texture2D(tGravel,mat2(.8,-.6,.6,.8)*vPw.xz*.31).rgb;
    float big=pn(vPw.xz*.21)*.6+pn(vPw.xz*.9)*.4, comb=cm.r*48.3, calm=smoothstep(.16,.3,cm.r), show=smoothstep(.075,.022,fw)*calm;
    float stroke=smoothstep(-.25,.25,sin(cm.r*3.9))*calm; // chổi đi từng dải rộng 0,8 m, sáng tối xen nhau
    vec3 c=vec3(.80,.755,.665)*(.64+.36*g1*g2*1.32)*(.93+.12*big)*(1.03-.085*stroke);
    c*=1.-show*(.5+.5*cos(comb))*.27;
    vec2 dq=abs(vPw.xz-uDrip.xy)-uDrip.zw; float drip=abs(max(dq.x,dq.y))-.27; // rãnh sỏi cuội dưới giọt gianh
    if(uDrip.z>0.&&drip<.09){ float st=smoothstep(.0,.02,drip)*step(drip,.09); c=mix(texture2D(tGravel,vPw.xz*.27).rgb*vec3(.40,.41,.40),vec3(.60,.58,.53),st); }
    c*=.72+.28*smoothstep(.0,.16,cm.r); // bóng áp sát chân đá
    float m=cm.g+rag*.55; vec3 gr=mix(vec3(.155,.215,.07),vec3(.31,.37,.135),clamp(pn(vPw.xz*3.1)*.6+pn(vPw.xz*17.)*.55-.1,0.,1.));
    c=mix(c,gr*(.78+.22*smoothstep(.0,-.35,m)),smoothstep(.02,-.02,m)); c*=1.-.3*smoothstep(.09,.0,m)*step(0.,m);
    diffuseColor.rgb=mix(diffuseColor.rgb,c,sand);
  }`;
/** Rắc cánh hoa, ánh đèn đêm (và mặt sân nếu có `court`) lên một mặt đất có sẵn. `density` được tính ở từng đỉnh. */
export function petalled<T extends THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>>(mesh: T, density: (x: number, z: number) => number, lamps: LampPool, { court, grass = false }: { court?: Court; /** Nền cỏ: vẽ thảm cỏ bằng shader thay cho ảnh nền. */ grass?: boolean } = {}): T {
  const p = mesh.geometry.attributes.position, a = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); a[i * 2] = density(x, z); a[i * 2 + 1] = lamps.at(x, p.getY(i), z); }
  mesh.geometry.setAttribute('aPetal', new THREE.BufferAttribute(a, 2));
  const m = mesh.material;
  m.customProgramCacheKey = () => `tera-ground:${!!court}:${grass}`;
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = shared.glow;
    if (court) Object.assign(s.uniforms, { tCourt: { value: court.map }, tGravel: { value: court.gravel }, uRect: { value: court.rect }, uDrip: { value: court.drip } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aPetal; varying float vPet,vLamp; varying vec3 vPw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPet=aPetal.x; vLamp=aPetal.y; vPw=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vPet,vLamp; varying vec3 vPw; uniform float uGlow; ${court ? 'uniform sampler2D tCourt,tGravel; uniform vec4 uRect,uDrip;' : ''}
      float ph(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float pn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(ph(i),ph(i+vec2(1,0)),f.x),mix(ph(i+vec2(0,1)),ph(i+vec2(1,1)),f.x),f.y); }
      /* một cánh hoa khuyết đầu trong mỗi ô: x là độ phủ, y là sắc độ */
      vec2 petal(vec2 q,float need){ vec2 id=floor(q),o=vec2(ph(id),ph(id+7.3))-.5,f=fract(q)-.5-o*.5; float g=ph(id+3.1)*6.28; f=mat2(cos(g),-sin(g),sin(g),cos(g))*f;
        float w=length(f*vec2(1.55-.5*f.y,1.))+.16*smoothstep(.12,.36,f.y)*smoothstep(.09,.0,abs(f.x)); return vec2(smoothstep(.37,.31,w)*step(ph(id+1.7),need),ph(id+5.7)-f.y*.6); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float fw=fwidth(vPw.x)+fwidth(vPw.z), edgeD=9.;
      ${grass ? GRASS_GLSL : ''}
      ${court ? COURT_GLSL : ''}
      float lie=vPet+.4*vPet*smoothstep(.55,.0,edgeD)*smoothstep(.3,.6,pn(vPw.xz*.8+3.)); // gió dồn hoa vào chân viền đá
      if(lie>.004){
        float near=smoothstep(.055,.02,fw), pool=smoothstep(.42,.72,lie*.72+pn(vPw.xz*.75)*.36+pn(vPw.xz*2.9+5.)*.2-.06); // từng vũng hoa dày, xung quanh lác đác
        float need=max(lie*.42,pool*.93);
        vec2 a=petal(vPw.xz*11.,need), b=petal(mat2(.8,-.6,.6,.8)*vPw.xz*12.7+3.7,need*.8), d=petal(mat2(.6,.8,-.8,.6)*vPw.xz*14.9+11.,need*.72), t=a.x>.5?a:b.x>.5?b:d;
        float pm=max(a.x,max(b.x,d.x)); vec3 pc=mix(vec3(.93,.60,.69),vec3(1.,.87,.90),clamp(t.y,0.,1.))*(a.x>.5?1.:b.x>.5?.94:.87);
        float speck=pn(vPw.xz*7.)*.5+pn(vPw.xz*19.)*.5; vec3 far=mix(vec3(.70,.32,.41),vec3(.86,.53,.61),speck);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(far,pc,near),mix(pool*smoothstep(.26,.66,speck+pool*.16)*.7+lie*.05,pm*.96,near));
      }`)
      .replace('#include <map_fragment>', grass ? '' : '#include <map_fragment>')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(1.35,.74,.36)*vLamp*uGlow;');
  };
  return mesh;
}
