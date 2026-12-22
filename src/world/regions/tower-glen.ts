import * as THREE from 'three';
import { rng } from '../../core/math';
import { StreetKit, streetLamp } from '../city';
import { FONT, shared } from '../kit';
import type { Sky } from '../sky';
import * as T from '../temple-kit';
import { BRIDGE, GLEN, RISE, STREAM, bridgeY, height } from './tower-layout';
import { STONE, bench, boulder } from './tower-props';
import { plainWall } from './tower-temple';

/** もみじ谷 Momiji-dani: khe suối nhỏ ngay dưới chân tháp, có thác, cầu đá và hàng phong. Ngoài đời khe này nằm cạnh Tháp Tokyo. */

/** Mặt suối chảy: vệt nước dài theo dòng, bọt ở mép, cánh hoa trôi, và thác đổ ở đầu nguồn. */
export function stream(sky: Sky): THREE.Group {
  const G = new THREE.Group(), curve = new THREE.CatmullRomCurve3(STREAM.pts.map(([x, z]) => new THREE.Vector3(x, GLEN.water, z)), false, 'catmullrom', 0.5), n = 60, len = curve.getLength(), P = curve.getSpacedPoints(n);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z), X = -(b.z - a.z) / l, Z = (b.x - a.x) / l; for (const s of [-1, 1]) { pos.push(p.x + X * s * 2.7, p.y, p.z + Z * s * 2.7); uv.push(s, (i / n) * len); } if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); });
  const geo = (p: number[], q: number[], t: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(q, 2)); g.setIndex(t); return g; };
  const noise = 'float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }';
  const U = () => ({ ...sky.uniforms(), uGlow: shared.glow });
  const flow = new THREE.Mesh(geo(pos, uv, idx), new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, uniforms: U(), vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }',
    fragmentShader: /* glsl */ `varying vec2 vU; varying vec3 vW; uniform vec3 uTop,uMid,uLow,uSun,uDir; uniform float uTime,uNight,uGlow; ${noise}
      void main(){ vec3 v=normalize(cameraPosition-vW); float x=vU.x, y=vU.y-uTime*(.9-.35*x*x);
        vec2 g=vec2(n(vec2(x*3.1,y*1.3))-n(vec2(x*3.1+.3,y*1.3)),n(vec2(x*2.7+4.,y*1.7))-n(vec2(x*2.7+4.,y*1.7+.3))); vec3 nn=normalize(vec3(g.x*.9,1.,g.y*.9));
        float fr=.05+.95*pow(1.-max(dot(v,nn),0.),4.); vec3 sky=mix(uLow,uMid,smoothstep(.0,.35,1.-fr)); sky=mix(sky,uTop,.35);
        vec3 deep=mix(vec3(.16,.26,.21),vec3(.30,.36,.25),smoothstep(.35,.85,abs(x)))*mix(vec3(1.),uMid*.7+.12,.35+uNight*.5); vec3 c=mix(deep,sky*.92,clamp(fr*1.1+.16,0.,1.));
        float st=n(vec2(x*7.+n(vec2(x*2.,y*.6))*2.,y*.55)), fo=smoothstep(.70,.88,st)*.55+smoothstep(.60,.80,abs(x)+(n(vec2(x*5.,y*1.8))-.5)*.35)*smoothstep(.35,.75,n(vec2(x*9.,y*3.)))*.8; fo+=smoothstep(9.,2.,vU.y)*smoothstep(.3,.7,n(vec2(x*8.,y*2.6)));
        vec3 white=mix(vec3(.95,.98,1.),uLow,.25)*mix(1.,.42,uNight); c=mix(c,white,clamp(fo,0.,.9)*.72); c+=uSun*pow(max(dot(reflect(-v,nn),normalize(uDir)),0.),90.)*(1.-uNight*.6)*.8;
        vec2 q=vec2(x*2.7,y*.92)*5., id=floor(q), o=vec2(h(id),h(id+7.3))-.5, f=fract(q)-.5-o*.5; float a=h(id+3.1)*6.28; f=mat2(cos(a),-sin(a),sin(a),cos(a))*f; float pet=smoothstep(.34,.25,length(f*vec2(1.,1.6)))*step(h(id+1.7),.10+.34*smoothstep(.5,.8,n(vec2(x*2.,y*.2)))); c=mix(c,vec3(1.,.76,.83)*mix(1.,.45,uNight),pet*.95);
        c+=vec3(1.,.5,.2)*uGlow*uGlow*(exp(-dot(vW.xz-vec2(-21.6,-100.4),vW.xz-vec2(-21.6,-100.4))*.10)+exp(-dot(vW.xz-vec2(-30.2,-111.6),vW.xz-vec2(-30.2,-111.6))*.10))*(.10+.5*smoothstep(.55,.85,st));
        gl_FragColor=vec4(c,.90);
        #include <colorspace_fragment>
      }`,
  }));
  flow.renderOrder = 2; flow.name = 'suoi'; G.add(flow);
  // Thác: tấm nước cong đổ qua gờ đá
  const fp: number[] = [], fu: number[] = [], fi: number[] = [], [tx, tz] = [-30.35, -129.9], H = 2.75;
  for (let j = 0; j <= 10; j++) for (let i = 0; i <= 6; i++) { const t = j / 10, u = i / 6 - 0.5; fp.push(tx + u * (1.9 + t * 0.5) + t * 0.12, GLEN.water + H * (1 - t * t * 0.96 - t * 0.04), tz + 0.15 + Math.sqrt(t) * 0.95 - u * u * 0.8); fu.push(i / 6, t); if (i < 6 && j < 10) { const a = j * 7 + i; fi.push(a, a + 7, a + 1, a + 1, a + 7, a + 8); } }
  const fall = new THREE.Mesh(geo(fp, fu, fi), new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, uniforms: U(), vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vU; uniform vec3 uMid,uLow; uniform float uTime,uNight,uGlow; ${noise} void main(){ float s=n(vec2(vU.x*17.,vU.y*2.2-uTime*2.6))*.6+n(vec2(vU.x*41.,vU.y*3.-uTime*3.6))*.4, e=smoothstep(0.,.12,vU.x)*smoothstep(1.,.88,vU.x);
      vec3 c=mix(mix(uMid,vec3(.52,.68,.70),.6),vec3(1.),smoothstep(.34,.72,s+vU.y*.25)); c*=mix(1.,.40,uNight); c+=vec3(1.,.55,.25)*uGlow*uGlow*.10*vU.y; gl_FragColor=vec4(c,e*(.55+.45*smoothstep(.3,.6,s+vU.y*.3)));
      #include <colorspace_fragment>
      }`,
  }));
  fall.renderOrder = 3; fall.name = 'thac'; G.add(fall);
  return G;
}

/** Đá, cầu, đèn, cống và bệ ngắm. */
export function glen(k: StreetKit) {
  const r = rng(61), y = GLEN.water, ground = (x: number, z: number) => height(x, z);
  // Đá hai bờ và vài tảng giữa dòng
  const curve = new THREE.CatmullRomCurve3(STREAM.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.5), n = 58, P = curve.getSpacedPoints(n);
  P.forEach((p, i) => {
    if (p.z > -77.4 || p.z < -127.5) return; const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z), X = -(b.z - a.z) / l, Z = (b.x - a.x) / l;
    for (const e of [-1, 1]) { const d = 1.95 + r() * 0.55, x = p.x + X * e * d, z = p.z + Z * e * d, s = 0.34 + r() * 0.46; if (Math.abs(z - BRIDGE.z) < BRIDGE.w / 2 + s + 0.1) continue; boulder(k, x, y + 0.08 + r() * 0.12, z, s, i * 2 + (e > 0 ? 1 : 0), { moss: 0.7 }); if (r() < 0.4) boulder(k, x + X * e * 0.7, ground(x + X * e * 0.7, z + Z * e * 0.7) + 0.05, z + Z * e * 0.7, 0.2 + r() * 0.2, i * 5 + 3, { moss: 0.9 }); }
    if (i % 9 === 4) boulder(k, p.x + (r() - 0.5) * 1.4, y - 0.02, p.z, 0.3 + r() * 0.16, i * 3, { moss: 0.35 });
  });
  // Vách đá đầu nguồn sau thác
  const [tx, tz] = [-30.35, -130.4];
  ([[-2.1, 0.5, 0.4, 1.5], [2.2, 0.4, 0.3, 1.45], [-1.75, 1.9, -0.1, 1.25], [1.9, 1.8, 0, 1.2], [0, 1.1, -0.9, 1.7], [-3.6, 0.3, -0.2, 1.4], [3.7, 0.4, -0.3, 1.5], [-2.9, 1.9, -1.1, 1.4], [3.1, 2, -1.2, 1.5], [0, 2.5, -1.6, 1.5], [-1.2, 0, 1.15, 0.55], [1.35, 0, 1.0, 0.5], [-4.9, 0.7, -1, 1.2], [5.1, 0.8, -1.1, 1.3]] as const).forEach(([x, h, z, s], i) => boulder(k, tx + x, y + h * 1.1, tz + z, s, i + 40, { flat: 0.9, moss: 0.8, color: STONE[(i * 3) % 4] }));
  // Cầu đá vồng
  const B = BRIDGE, m = 9, seg = (B.half * 2) / m;
  for (let i = 0; i < m; i++) { const x0 = B.x - B.half + i * seg, x1 = x0 + seg, a = bridgeY(x0), b = bridgeY(x1); k.boxr(i % 2 ? '#a7a194' : '#b2ab9d', Math.hypot(seg, b - a) + 0.02, 0.3, B.w, (x0 + x1) / 2, (a + b) / 2 - 0.15, B.z, 0, 0, Math.atan2(b - a, seg)); for (const e of [-1, 1]) k.boxr('#9a9486', Math.hypot(seg, b - a) + 0.02, 0.2, 0.2, (x0 + x1) / 2, (a + b) / 2 + 0.1, B.z + e * (B.w / 2 - 0.1), 0, 0, Math.atan2(b - a, seg)); }
  for (const e of [-1, 1]) for (const t of [-0.86, -0.3, 0.3, 0.86]) { const x = B.x + t * B.half; k.box('#a49e90', 0.22, 0.72, 0.22, x, bridgeY(x), B.z + e * (B.w / 2 - 0.1)); k.put(new THREE.ConeGeometry(0.19, 0.16, 4), '#b8b1a2', x, bridgeY(x) + 0.8, B.z + e * (B.w / 2 - 0.1), 0, Math.PI / 4); }
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { const t0 = [-0.86, -0.3, 0.3][i], t1 = [-0.3, 0.3, 0.86][i], x0 = B.x + t0 * B.half, x1 = B.x + t1 * B.half, z = B.z + e * (B.w / 2 - 0.1); k.rod('#a49e90', 0.055, [x0, bridgeY(x0) + 0.52, z], [x1, bridgeY(x1) + 0.52, z], 6); }
  for (const e of [-1, 1]) { k.box('#8c877a', 1.1, 1.35, B.w + 0.2, B.x + e * (B.half - 0.75), y - 0.5, B.z); for (const q of [-1, 1]) boulder(k, B.x + e * (B.half - 0.4), y + 0.35, B.z + q * (B.w / 2 + 0.45), 0.62, 70 + e + q * 2, { moss: 0.7 }); }
  // Cống đá nơi suối chui dưới đường
  k.at(-30.6, 0, -75.9, 0.0, () => { for (const e of [-1, 1]) k.box('#9b9588', 1.5, 1.75, 0.5, e * 2.15, y - 0.55, 0); k.box('#8f897c', 5.8, 0.42, 0.56, 0, y + 1.0, 0); k.box('#22221f', 2.9, 1.5, 0.1, 0, y - 0.5, -0.1); for (const e of [-1, 0, 1]) k.box('#4f5553', 0.06, 1.5, 0.06, e * 0.75, y - 0.5, 0.05); k.block(6.4, 0.7, 0, 0, RISE + 1); });
  // Bệ gỗ nhìn lên chân tháp, đèn đá, ghế
  const D = { x: -31.8, z: -112.6 }, dy = RISE + 0.24;
  k.at(D.x, dy, D.z, 0, () => { for (let i = 0; i < 15; i++) k.box(['#96714f', '#a17a55', '#8c6746'][i % 3], 0.235, 0.09, 3.3, -1.75 + i * 0.25, -0.09, 0); for (const [x, z] of [[-1.7, -1.5], [1.7, -1.5], [-1.7, 1.5], [1.7, 1.5]]) k.box('#6b4a34', 0.16, 0.9, 0.16, x, -0.95, z); });
  k.at(D.x - 1.0, dy, D.z + 0.9, Math.PI * 0.75, () => bench(k));
  const stone = (x: number, z: number, kind: 'kasuga' | 'yukimi', s: number, seed: number) => k.at(x, ground(x, z), z, 0, () => T.stoneLantern(k, kind, { s, seed, pool: false }));
  stone(-21.2, -100.6, 'kasuga', 0.95, 4); stone(-29.6, -95.2, 'yukimi', 1.05, 7); stone(-33.8, -114.6, 'yukimi', 1.15, 9);
  for (const [x, z] of [[-14.6, -95.2], [-39.2, -84.6]] as const) { const pool = k.pool; k.pool = () => {}; k.at(x, ground(x, z), z, 0, () => streetLamp(k, 'post', '#4b5450')); k.pool = pool; }
  // Tường vườn khép phía tây, che phố xá sau lưng khe
  k.at(-46.3, RISE + 0.08, -113, Math.PI / 2, () => plainWall(k, 75, 2.3));
  // Biển gỗ tên khe ở lối vào
  k.at(-9.4, ground(-9.4, -99.8), -99.8, Math.PI / 2, () => { for (const e of [-0.62, 0.62]) k.box('#6d4b38', 0.1, 1.55, 0.1, e); k.boxr('#7a5a42', 1.6, 0.06, 0.34, 0, 1.6, 0, 0.18); k.box('#c9a67a', 1.3, 0.72, 0.06, 0, 0.72, 0); k.label({ key: 'momijidani', text: 'もみじ谷', res: 230, glow: 0.35, draw: (c, W, H) => { c.fillStyle = '#c9a67a'; c.fillRect(0, 0, W, H); c.fillStyle = '#3b2a20'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${H * 0.44}px ${FONT.body}`; c.fillText('もみじ谷', W / 2, H * 0.38); c.font = `700 ${H * 0.19}px ${FONT.body}`; c.fillText('Momiji-dani', W / 2, H * 0.8); } }, 1.26, 0.68, 0, 1.08, 0.036); k.block(1.3, 0.2, 0, 0, 1.6); });
  return { deck: { x0: D.x - 1.86, x1: D.x + 1.86, z0: D.z - 1.65, z1: D.z + 1.65, y: dy } };
}
export type GlenDeck = ReturnType<typeof glen>['deck'];
