import * as THREE from 'three';
import { clamp, noise2, rng, smooth } from '../core/math';
import { DETAIL_LAYER } from '../render/quality';
import { FONT, Kit, face, shared, write, type Color } from './kit';
import type { Sky, SkyOptions } from './sky';

/*
 * Tokyo quanh hai ngọn tháp, gồm hai phần:
 *  1. Thảm thành phố (`cityCarpet`): hàng vạn toà nhà instancing chạy tới chân trời, nhìn từ đài quan sát hoặc làm phông cho phố.
 *  2. Phố ở tầm đi bộ (`StreetKit`, `zakkyo`, `towerBlock`, `brickApartment`, `road`…): dựng bằng Kit, kích thước thật, có va chạm và đèn đêm.
 * Hệ trục: +X phải, -Z trước mặt. Phương vị (bearing) tính bằng độ theo chiều kim đồng hồ từ -Z.
 */

// ═══════════════════════════ 1. THẢM THÀNH PHỐ ═══════════════════════════

type XZ = [number, number];
/** Hình phẳng để khoanh vùng: hình tròn, hình chữ nhật, dải theo đường gấp khúc (sông) hoặc đa giác (vịnh). */
export type Shape = { x: number; z: number; r: number } | { x0: number; x1: number; z0: number; z1: number } | { pts: XZ[]; w: number } | { poly: XZ[] };
/**
 * `empty`: thành phố chừa hẳn ra (cả mặt đất), vùng chơi tự dựng nền ở đây.
 * `plaza`: vẫn có mặt đất nhưng không có nhà. `water`: sông, vịnh vẽ sẵn. `land`: đảo khoét trở lại từ `water`. `park`: công viên có cây.
 */
export interface Zone { kind: 'empty' | 'plaza' | 'water' | 'park' | 'land'; shape: Shape }
/** Cụm nhà chọc trời: `n` toà cao tới `h` mét rải trong bán kính `r`. */
export interface Cluster { x: number; z: number; r: number; h: number; n: number }
/** Công trình nổi bật tự dựng bằng FarKit; `r` là bán kính chừa trống quanh chân. */
export interface Landmark { x: number; z: number; r: number; build: (f: FarKit) => void }

export interface CityOptions {
  /** Tâm của các vòng chi tiết, thường là chân tháp hoặc giữa vùng chơi. */
  center?: XZ;
  /** Cao độ mặt đất của thành phố. */
  y?: number;
  seed?: number;
  /** Bán kính các mức chi tiết: [đủ đồ trên mái, từng nhà, từng dãy, tận cùng]. */
  lod?: [number, number, number, number];
  zones?: Zone[];
  clusters?: Cluster[];
  landmarks?: Landmark[];
  /** 0: phố thấp kiểu Sumida, 1: trung tâm cao tầng kiểu Minato. */
  urban?: number;
  /** Đường cao tốc trên cao, mỗi đường là một chuỗi điểm. */
  express?: XZ[][];
  /** Tầm nhìn xa (m): ở khoảng này cảnh đã tan khoảng 2/3 vào chân trời. */
  haze?: number;
  /** Phông chân trời: núi trong khoảng phương vị `hills`, núi Phú Sĩ ở `fuji` với độ cao biểu kiến `deg` (thật khoảng 1.5, vẽ 2.4 là đẹp). */
  rim?: { hills?: [number, number]; fuji?: { bearing: number; deg: number } | null };
  lite?: boolean;
}

/** SkyOptions nên dùng khi có thảm thành phố: bỏ đồi và núi Phú Sĩ mặc định vì chúng che mất thành phố. */
export const CITY_SKY: SkyOptions = { fuji: null, ridges: [], fog: [140, 1500] };

// ——— Khoảng cách có dấu tới một hình (âm là ở trong) ———
function segDist(x: number, z: number, a: XZ, b: XZ) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
/** Khoảng cách có dấu từ một điểm tới `s`; âm nghĩa là nằm trong. */
export function shapeDist(s: Shape, x: number, z: number): number {
  if ('r' in s) return Math.hypot(x - s.x, z - s.z) - s.r;
  if ('x0' in s) {
    const dx = Math.max(s.x0 - x, x - s.x1), dz = Math.max(s.z0 - z, z - s.z1);
    return Math.min(Math.max(dx, dz), 0) + Math.hypot(Math.max(dx, 0), Math.max(dz, 0));
  }
  if ('pts' in s) {
    let d = Infinity;
    for (let i = 1; i < s.pts.length; i++) d = Math.min(d, segDist(x, z, s.pts[i - 1], s.pts[i]));
    return d - s.w / 2;
  }
  let d = Infinity, inside = false;
  const p = s.poly;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    d = Math.min(d, segDist(x, z, p[i], p[j]));
    if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
  }
  return inside ? -d : d;
}

// ——— Quận: ô Voronoi, ranh giới là đại lộ, bên trong là lưới phố xoay hướng riêng ———
const CELL = 640, TABLE = 64;
/** Nửa bề rộng mặt đường: đại lộ lớn và đường trục nhỏ. */
const AVENUE = [11, 18];
interface Hit { i: number; q: number; hw: number; ox: number; oz: number }

class Districts {
  readonly a = new Float32Array(TABLE * TABLE * 4);
  readonly b = new Float32Array(TABLE * TABLE * 4);
  constructor(seed: number) {
    const r = rng(seed);
    for (let i = 0; i < TABLE * TABLE; i++) {
      const ix = i % TABLE, iz = Math.floor(i / TABLE);
      const lean = noise2(ix * 0.45 + 3, iz * 0.45 + 9) * 1.6 + (r() - 0.5) * 0.7; // các quận cạnh nhau lệch hướng vừa phải
      this.a.set([0.2 + r() * 0.6, 0.2 + r() * 0.6, lean, Math.floor(r() * 16) / 16], i * 4);
      this.b.set([48 + Math.floor(r() * 5) * 6, 34 + Math.floor(r() * 4) * 4, 3 + Math.floor(r() * 3) * 0.75, r()], i * 4);
    }
  }
  idx(cx: number, cz: number) { return ((cz & (TABLE - 1)) * TABLE + (cx & (TABLE - 1))) * 4; }
  site(cx: number, cz: number): XZ { const i = this.idx(cx, cz); return [(cx + this.a[i]) * CELL, (cz + this.a[i + 1]) * CELL]; }
  half(i: number, j: number) { const f = (this.a[i + 3] + this.a[j + 3]) % 1; return f < 0.62 ? AVENUE[0] : AVENUE[1]; }
  /** Quận chứa điểm (toạ độ so với tâm) và khoảng cách tới tim đại lộ gần nhất. Khớp với hàm `district` trong shader. */
  at(x: number, z: number, out: Hit & { cx: number; cz: number }) {
    const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL);
    let best = Infinity, bx = 0, bz = 0, sx = 0, sz = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const [px, pz] = this.site(gx + i, gz + j), d = (x - px) ** 2 + (z - pz) ** 2;
      if (d < best) { best = d; bx = gx + i; bz = gz + j; sx = px; sz = pz; }
    }
    const me = this.idx(bx, bz);
    let edge = Infinity;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      if (!i && !j) continue;
      const [px, pz] = this.site(bx + i, bz + j), l = Math.hypot(sx - px, sz - pz), nx = (sx - px) / l, nz = (sz - pz) / l;
      const q = (x - (sx + px) / 2) * nx + (z - (sz + pz) / 2) * nz, hw = this.half(me, this.idx(bx + i, bz + j));
      if (q - hw < edge) { edge = q - hw; out.q = q; out.hw = hw; out.ox = nx; out.oz = nz; }
    }
    out.i = me; out.cx = bx; out.cz = bz;
    return out;
  }
}

// ——— GLSL dùng chung ———
/** Uniform ánh sáng và sương xa cho ShaderMaterial của thành phố; `reach` là tầm nhìn (m). Gọi `u.sync()` trong onBeforeRender. */
export function cityUniforms(sky: Sky, reach = 3600) {
  const pow = new THREE.Vector2();
  return {
    uniforms: { ...sky.uniforms(), uGlow: shared.glow, uAmb: { value: sky.hemi.color }, uGnd: { value: sky.hemi.groundColor }, uPow: { value: pow }, uReach: { value: reach } },
    sync: () => { pow.set(sky.sun.intensity, sky.hemi.intensity); },
  };
}
/** Hàm GLSL: `skyAt(dir)` màu trời khớp vòm trời, `aerial(màu, đèn, vị trí)` phủ sương xa, `litBy(pháp tuyến, bóng)` ánh sáng khớp MeshLambert. */
export const CITY_GLSL = /* glsl */ `
  uniform vec3 uTop,uMid,uLow,uSun,uDir,uHill,uAmb,uGnd; uniform vec2 uPow; uniform float uNight,uGlow,uTime,uReach;
  float h1(float n){ n=fract(n*.1031); n*=n+33.33; n*=n+n; return fract(n); }
  float h2(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
  vec3 skyAt(vec3 d){
    float y=max(d.y,0.); vec3 c=mix(uLow,uMid,smoothstep(0.,.26,y)); c=mix(c,uTop,smoothstep(.2,.85,y));
    float n=pow(max(dot(normalize(vec3(d.x,0.,d.z)+1e-5),normalize(vec3(uDir.x,0.,uDir.z)+1e-4)),0.),3.);
    return mix(c,mix(uLow,uSun,.5)*1.04,n*smoothstep(.42,.0,y)*.4*(1.-uNight*.7));
  }
  vec3 cityGlow(vec3 c){ return mix(c,c*.72+vec3(.15,.075,.035),uNight*.7); }          // quầng đèn đô thị hắt lên chân trời
  vec3 aerial(vec3 c,vec3 lamp,vec3 w){
    vec3 v=w-cameraPosition; float L=length(v); v/=L;
    float f=1.-exp(-pow(L/uReach,1.15)); vec3 far=skyAt(vec3(v.x,0.,v.z));
    vec3 blue=mix(mix(uMid,uHill,.35),far,.35);                              // tầm trung ngả xanh, tầm xa tan vào chân trời
    far=cityGlow(far);
    c=mix(c,mix(blue,far,smoothstep(.12,.75,f)),f);
    return c+lamp*exp(-L/(uReach*2.1));
  }
  vec3 litBy(vec3 n,float sh){                                                  // phần khuất nắng ngả theo màu đỉnh trời
    float d=max(dot(n,normalize(uDir)),0.)*sh; vec3 amb=mix(uGnd,uAmb,n.y*.5+.5); amb=mix(amb,(uTop*1.5+amb*.45),(1.-min(d*1.6,1.))*.42);
    return (uSun*uPow.x*d+amb*uPow.y)*.3183*mix(1.,.5,uNight);
  }
  // Độ phủ của vạch [a,b] lặp theo chu kỳ p, đã lọc theo cỡ điểm ảnh w nên không răng cưa ở xa
  float bar(float x,float p,float a,float b,float w){
    w=max(w,p*.002); float x0=(x-w*.5)/p,x1=(x+w*.5)/p; a/=p; b/=p; float k=b-a;
    return (floor(x1)*k+clamp(fract(x1)-a,0.,k)-floor(x0)*k-clamp(fract(x0)-a,0.,k))*p/w;
  }
  vec3 bulb(float r){ return r<.55?vec3(1.,.5,.16):r<.84?vec3(1.,.74,.42):vec3(.66,.84,1.); }
`;

/** Kiểu mặt tiền trong shader. */
export const S = { office: 0, mansion: 1, zakkyo: 2, house: 3, glass: 4, prop: 5, board: 6, tower: 7, leaf: 8, deck: 9, lamp: 10, plain: 11 } as const;
type Style = (typeof S)[keyof typeof S];

export const VARYINGS = 'varying vec3 vW,vN; varying vec2 vUv; flat varying vec3 vCol; flat varying vec2 vNb; flat varying vec4 vDim; flat varying float vTall;';
/** vUv: mét dọc mặt nhà; vDim: rộng, cao, hạt giống, kiểu; vNb: chiều cao nhà đối diện, loại mặt (0 tường dài, 1 tường hông, 2 mái bằng, 3 mái dốc, 4 thân cây). */
const BOX_VERT = /* glsl */ `
  attribute vec4 iA,iB,iC; attribute float aFace; uniform float uBase; ${VARYINGS}
  void main(){
    vec3 s=iB.xyz, p=position*s, n=normalize(normal/s); float c=cos(iA.w),k=sin(iA.w);
    vNb=vec2(fract(iC.w)*250.,aFace==2.?2.+mod(iA.w,6.28318)*.05:aFace); vCol=iC.rgb; float st=floor(iC.w),up=st<4.5||st==7.?iA.y-uBase:0.; vTall=s.y+up; // khối lùi phía trên: tính cao độ từ mặt đất để tầng và cửa sổ khớp với khối dưới
    vDim=vec4(aFace>1.5?s.xz:vec2(aFace>.5?s.z:s.x,s.y+up),iB.w,st);
    vUv=aFace>3.5?vec2(0.,-9.):aFace>1.5?p.xz:vec2(aFace>.5?p.z*sign(normal.x):p.x*sign(normal.z),p.y+up);
    p=vec3(p.x*c+p.z*k,p.y,-p.x*k+p.z*c)+iA.xyz; vN=vec3(n.x*c+n.z*k,n.y,-n.x*k+n.z*c); vW=p;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); gl_Position.z=min(gl_Position.z,gl_Position.w*.999999);
  }`;
const FAR_VERT = /* glsl */ `
  attribute vec4 aDim; attribute vec2 aUv; attribute vec2 aNb; attribute vec3 color; ${VARYINGS}
  void main(){ vNb=aNb; vCol=color; vDim=aDim; vTall=aDim.y; vUv=aUv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; gl_Position.z=min(gl_Position.z,gl_Position.w*.999999); }`;

export const FACADE = /* glsl */ `
  ${VARYINGS}
  ${CITY_GLSL}
  float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
  float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0.,1.); return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z); }
  vec3 neon(float r){ return r<.2?vec3(.85,.07,.05):r<.36?vec3(.95,.34,.03):r<.5?vec3(.95,.68,.05):r<.64?vec3(.03,.5,.2):r<.8?vec3(.04,.24,.75):r<.9?vec3(.9,.18,.4):vec3(.9,.9,.85); }
  // Cửa sổ sáng đèn: ô ở xa được gộp thành ô lớn hơn để luôn là đốm sáng rõ, không nhấp nháy
  vec3 paneAt(vec2 uv,vec2 c,vec4 pad,vec2 fw,float dens,float run,float sd){
    vec2 g=uv/c,id=floor(g),f=fract(g),e=max(fw/c,vec2(.015))*.6;
    float r=h2(vec2(floor(id.x/run)+sd*17.,id.y+sd*5.)),r2=h2(id+sd*31.);
    float a=smoothstep(pad.x-e.x,pad.x+e.x,f.x)*(1.-smoothstep(pad.y-e.x,pad.y+e.x,f.x))*smoothstep(pad.z-e.y,pad.z+e.y,f.y)*(1.-smoothstep(pad.w-e.y,pad.w+e.y,f.y));
    return bulb(h1(r*91.+sd))*step(r,dens)*step(r2,.88)*a*(.28+r2*r2*1.15);
  }
  vec3 panes(vec2 uv,vec2 c,vec4 pad,vec2 fw,float dens,float run,float sd){
    float lv=max(0.,log2(max(fw.x/c.x,fw.y/c.y)*1.7)),l=floor(lv);
    if(l<.5&&lv<.001) return paneAt(uv,c,pad,fw,dens,run,sd);
    float k=smoothstep(.35,.95,fract(lv)); vec4 q=l>.5?vec4(.1,.9,.12,.88):pad; float s=exp2(l),d=dens*.8;
    return mix(paneAt(uv,c*s,q,fw,l>.5?d:dens,l>.5?1.:run,sd+l),paneAt(uv,c*s*2.,vec4(.1,.9,.12,.88),fw,d,1.,sd+l+1.),k);
  }
  void main(){
    vec3 N=normalize(vN),V=cameraPosition-vW; float dist=length(V); V/=dist;
    int st=int(vDim.w+.5); float W=vDim.x,H=vDim.y,sd=vDim.z,face=vNb.y; vec2 uv=vUv,fw=max(fwidth(vUv),vec2(1e-3)); float px=max(fw.x,fw.y);
    vec3 L=normalize(uDir); float tanE=L.y/max(length(L.xz),.05);
    vec3 alb=vCol,emi=vec3(0.),glass=vec3(0.); float win=0.,sh=1.,gl=0.;
    if(st==10){ gl_FragColor=vec4(aerial(alb*litBy(N,1.),alb*uGlow*W,vW),1.); }
    else if(st==8){                                                             // cây: mép tán lởm chởm, đốm sáng tối như chùm hoa
      if(uv.y<-.5){ gl_FragColor=vec4(aerial(vec3(.09,.06,.05)*litBy(N,.7),vec3(0.),vW),1.); }
      else {
        float k=clamp(2.4/max(px,.02)*.05,.35,2.6); vec3 q=vW*k; float t=n3(q*1.1),t2=n3(q*2.6+5.),rim=dot(N,V);
        if(rim<.62*smoothstep(.25,.8,t2)*smoothstep(420.,160.,dist)) discard;
        alb=mix(alb*vec3(.66,.6,.68),alb*1.16,smoothstep(.22,.75,t*.6+t2*.4)); sh=.5+.5*smoothstep(-.3,.7,N.y+t*.5-.25);
        gl_FragColor=vec4(aerial(alb*litBy(normalize(N+vec3(0,.7,0)),sh),alb*vec3(1.,.7,.45)*.12*smoothstep(.3,-.6,N.y),vW),1.);
      }
    } else {
      if(face>1.5){                                                             // ——— mái ———
        if(st==3||face>2.5){ alb*=.9+.16*bar(uv.x,.9,0.,.45,px)+.08*n2(uv*.6+sd*40.); }
        else if(st==9){                                                          // mặt cao tốc: uv.x ngang, uv.y dọc, vNb.x hướng tuyến
          float x=uv.x,h=W*.5,k=x<0.?1.:-1.,ln=floor((abs(x)-1.)/3.5),u=(fract((abs(x)-1.)/3.5)-.5)*3.5;
          alb=mix(vec3(.12,.12,.13),vec3(.42),smoothstep(h-.9,h-.6,abs(x)));
          alb=mix(alb,vec3(.6),bar(uv.y,9.,0.,5.,fw.y)*bar(abs(x)-1.,3.5,3.38,3.5,fw.x)*step(1.,abs(x))*.8); alb=mix(alb,vec3(.5),smoothstep(.45+px,.45,abs(x)));
          float s=uv.y*k-uTime*(17.+ln*3.),id=floor(s/27.),cf=(fract(s/27.)-.5)*27.,on=step(h2(vec2(id,ln+k*5.+sd*50.)),.72)*step(abs(x),h-1.)*step(1.,abs(x));
          float rr=max(1.,px*.9),d1=smoothstep(rr,rr*.3,length(vec2(u,cf)))*on; vec2 T=vec2(sin(vNb.x),cos(vNb.x))*k;
          vec3 tone=dot(T,cameraPosition.xz-vW.xz)>0.?vec3(1.,.78,.48):vec3(1.,.035,.012);
          emi=tone*mix(d1*3.,step(abs(x),h-1.)*.6,smoothstep(4.,12.,px))+vec3(1.,.5,.17)*(.06+.12*bar(uv.y,32.,6.,26.,fw.y));
        } else {
          vec2 hf=vDim.xy*.5; float edge=min(hf.x-abs(uv.x),hf.y-abs(uv.y)),r=h1(sd*311.),lip=smoothstep(.5+px,.5-px,edge);
          vec3 top=st==5||st==6?alb:r<.24?vec3(.47,.46,.43):r<.42?vec3(.64,.61,.55):r<.58?vec3(.22,.4,.31):r<.68?vec3(.24,.34,.44):r<.78?vec3(.5,.29,.2):r<.86?vec3(.56,.47,.36):vec3(.76,.75,.72);
          top*=.84+.26*n2(uv*.2+sd*60.); if(st==4||st==7) top=mix(top,vec3(.4),.6);
          if(st<5&&min(hf.x,hf.y)>3.5){                                          // máy lạnh, đường ống vẽ trên mái, kèm bóng
            vec2 c=vec2(4.6,3.8),q=uv+vec2(sd*37.,sd*91.),id=floor(q/c),d=abs((fract(q/c)-.5)*c)-vec2(.4+h2(id)*1.2,.4+h2(id+9.)*.8);
            float has=step(h2(id+3.),.45)*step(2.4,edge),m=max(d.x,d.y),in1=smoothstep(px*.7,-px*.7,m)*has;
            top=mix(top*(1.-.42*smoothstep(1.1,.1,m)*has),mix(vec3(.62),vec3(.32,.35,.37),h2(id+5.)),in1*.9);
          }
          if(st==4&&edge>4.) alb=mix(top,vec3(.8,.72,.3),smoothstep(.45+px,.45-px,abs(length(uv)-min(hf.x,hf.y)*.45))*.75);   // bãi đáp trực thăng
          else alb=mix(top,vCol*1.1,lip*(st==5?0.:1.));
          // Bóng của lan can và của nhà cao hơn bên cạnh, đo dọc theo hướng nắng
          float a=(face-2.)*20.,ca=cos(a),sa=sin(a); vec2 lw=normalize(L.xz+1e-5),l=vec2(lw.x*ca-lw.y*sa,lw.x*sa+lw.y*ca); l+=vec2(l.x<0.?-1e-3:1e-3,l.y<0.?-1e-3:1e-3);
          vec2 e=(sign(l)*hf-uv)/l; float t=min(e.x,e.y),nh=vNb.x*(.55+.8*h1(floor(dot(uv,vec2(-l.y,l.x))/12.)+sd*70.))-vTall;
          if(st!=5&&st!=6) sh=(1.-smoothstep(.1,-.1,(t-1./tanE)/max(px,.3))*(1.-lip))*(1.-smoothstep(-.4,.4,nh-(t+8.)*tanE));
        }
      } else {                                                                   // ——— tường ———
        float y=uv.y,x=clamp(uv.x+W*.5,0.,W),side=step(.5,face); /* khử răng cưa có thể lấy mẫu lọt ra ngoài mép tường */ float fs=sd+face*.37+(N.x+N.z>0.?0.:.21);
        // Bóng của dãy nhà đối diện: mép bóng ngang, bậc theo từng nhà
        float nd=max(dot(normalize(N.xz+1e-5),normalize(L.xz)),.0),nh=vNb.x*(.55+.8*h1(floor(x/12.+sd*9.)+sd*70.))-13.*tanE/max(nd,.25);
        sh=smoothstep(nh-.4-px,nh+.4+px,y); sh*=smoothstep(0.,.12,nd);
        float ao=mix(.62,1.,smoothstep(0.,9.,y));
        float shopOn=0.; float lite=step(.1,h1(sd*77.));
        vec3 R=reflect(-V,N); R.y=abs(R.y)*.7+.03; glass=mix(skyAt(R)*.6,vec3(.03,.045,.065),.5);
        if(st==4) glass=mix(skyAt(normalize(vec3(R.x,.1+.75*y/max(H,60.),R.z)))*.74,uTop*.35,.25);
        if(st==0){                                                                // văn phòng: băng cửa ngang
          float m=1.6+floor(h1(sd*13.)*3.)*.8; float fh=3.7;
          win=bar(y,fh,.95,2.95,fw.y)*bar(x,m,.09,m-.09,fw.x)*step(4.,y+px)*smoothstep(H-.5,H-1.1,y)*smoothstep(.35,.7,min(x,W-x));
          if(side>.5&&h1(sd*19.)<.55) win*=bar(x,W,W*.38,W*.62,fw.x);
          emi=panes(uv,vec2(m,fh),vec4(.06,.94,.27,.78),fw,.34+.35*h1(sd*3.),4.,fs)*(side>.5&&h1(sd*19.)<.55?0.:1.)*lite;
          alb*=1.-.1*bar(y,fh,.0,.14,fw.y); shopOn=1.;
        } else if(st==1||st==7){                                                   // chung cư: ban công từng tầng
          float fh=st==7?3.2:2.95,m=st==7?6.4:5.4;
          if(side<.5||st==7){
            float rail=bar(y,fh,0.,1.12,fw.y),hole=1.-rail,part=bar(x,m,0.,.2,fw.x);
            win=hole*bar(x,m*.5,.35,m*.5-.3,fw.x)*bar(y,fh,1.12,2.5,fw.y);
            alb=mix(alb*vec3(.5,.49,.5),alb*(st==7?vec3(.92,.98,1.02):vec3(1.05)),max(rail,part)); alb*=1.-.25*bar(y,fh,1.02,1.16,fw.y);
            emi=panes(uv+vec2(W*.5,0.),vec2(m*.5,fh),vec4(.14,.88,.38,.85),fw,.36,1.,fs);
          } else {
            win=bar(x,W,W*.44,W*.44+1.3,fw.x)*bar(y,fh,1.,2.2,fw.y); emi=vec3(1.,.8,.5)*win*step(h1(floor(y/fh)+sd*50.),.4)*.8;
            alb*=1.-.05*bar(y,fh,0.,.12,fw.y);
          }
          win*=smoothstep(H-.2,H-.9,y)*step(2.9,y+px); emi*=smoothstep(H-.2,H-.9,y); shopOn=step(h1(sd*5.),.35)*(1.-side);
        } else if(st==2){                                                         // nhà zakkyo: cửa vuông, bảng hiệu dọc
          float fh=3.25,m=2.1+h1(sd*23.)*1.3;
          win=bar(y,fh,.95,2.5,fw.y)*bar(x,m,.3,m-.3,fw.x)*step(3.9,y+px)*smoothstep(H-.4,H-1.,y);
          if(side>.5) win*=bar(x,W,W*.55,W*.55+2.2,fw.x);
          emi=panes(uv+vec2(W*.5,0.),vec2(m,fh),vec4(.14,.86,.3,.76),fw,.5,2.,fs)*(side>.5?.25:1.);
          if(side<.5){
            float sx=h1(sd*41.)<.5?x:W-x,top=min(H-1.5,6.+h1(sd*59.)*16.); vec3 c=neon(h1(sd*29.));
            float on=smoothstep(.35-px,.35+px,sx)*smoothstep(1.65+px,1.65-px,sx)*step(4.6,y)*step(y,top);
            float gy=bar(y,1.25,.22,1.03,fw.y)*smoothstep(.62,.72,sx)*smoothstep(1.38,1.28,sx)*(.55+.45*step(.4,h2(floor(vec2(sx*5.,y*4.8))+sd*9.)));
            bool pale=h1(sd*83.)<.45; vec3 bg=pale?vec3(.86,.85,.8):c,fg=pale?c:vec3(.95,.93,.88);
            vec3 sg=mix(bg,fg,gy*smoothstep(1.2,.2,px)); alb=mix(alb,sg,on); win*=1.-on; emi=mix(emi,sg*.95,on*step(h1(sd*61.),.75));
          }
          shopOn=1.;
        } else if(st==3){                                                         // nhà ở
          float fh=2.7; float s=step(h2(vec2(floor(x/3.),floor(y/fh))+sd*70.),.62);
          win=bar(x,3.,.7,2.3,fw.x)*bar(y,fh,.95,2.1,fw.y)*s*step(y,H*.62); emi=bulb(h1(sd*7.)*.8)*win*step(h2(vec2(floor(x/3.),floor(y/fh))+sd*90.),.45)*.9;
          alb*=1.-.07*bar(y,.36,0.,.07,fw.y);
        } else if(st==4){                                                         // tháp kính
          float fh=4.1,m=1.5; float fin=bar(x,m*6.,0.,.6,fw.x); win=bar(y,fh,.55,4.1,fw.y)*bar(x,m,.07,m-.07,fw.x)*(1.-fin);
          win*=smoothstep(H+.1,H-5.,y)*.4+.6; emi=panes(uv,vec2(m*2.,fh),vec4(.05,.95,.2,.85),fw,.3+.3*h1(sd*3.)+.1*step(.5,fract(y/fh/9.+sd)),5.,fs)*(1.-fin);
          alb=mix(alb,vec3(.62,.66,.69),.4); shopOn=0.; emi+=vec3(1.,.85,.6)*smoothstep(5.,4.2,y)*.6;
        } else if(st==5){ alb*=1.-.22*max(bar(y,1.1,0.,.08,fw.y),bar(x,1.2,0.,.08,fw.x)); shopOn=0.; }
        else if(st==6){                                                           // biển quảng cáo trên mái
          float k=h1(sd*17.); vec3 a=neon(h1(sd*29.)),b=k<.5?vec3(.9,.89,.85):neon(h1(sd*47.)); float t=y/H;
          vec3 pic=mix(a,b,smoothstep(.03,.0,abs(t-.5)-.16)); pic=mix(pic,k<.5?a:vec3(.95),smoothstep(1.,.4,px)*bar(x,1.9,.3,1.6,fw.x)*step(abs(t-.5),.12)*step(.35,h2(floor(vec2(x*2.1,y*2.4))+sd*9.)));
          alb=mix(pic,vec3(.3),step(face,1.5)*max(step(x,.18),step(W-x,.18))); emi=side<.5?pic*.8:vec3(0.);
        } else if(st==9){ alb=vec3(.52,.51,.49)*(1.-.12*bar(uv.x,30.,0.,.4,fw.x)); emi=vec3(1.,.6,.26)*.02; }
        #ifdef RELIEF
        {                                                                        // có chi tiết nổi ở gần: bóng dưới gờ và ban công, gạch ốp, vệt nước mưa
          float fh=st==0?3.7:st==1?2.95:st==7?3.2:st==2?3.25:st==4?4.1:2.7, drop=tanE/max(nd,.25), near=smoothstep(170.,60.,dist);
          float cut=st==0?bar(y,fh,max(.95,2.95-.2*drop),2.95,fw.y):st==1||st==7?(1.-side*step(st==1?.5:2.,1.))*bar(y,fh,max(.05,fh-.14-1.1*drop),fh,fw.y):st==2?bar(y,fh,max(.95,2.5-.12*drop),2.5,fw.y):0.;
          sh*=1.-cut*near*step(fh,y); if(H<=7.&&st<3) emi*=step(st==1?2.9:3.9,y); /* tầng trệt nhà thấp đã có cửa nổi, không vẽ đèn cửa sổ */
          if(st==1||st==2||st==0){ float k=h1(sd*103.); if(k<.6){ vec2 t=k<.3?vec2(.24,.075):vec2(.6,.3); float row=floor(y/t.y),line=max(bar(y,t.y,0.,t.y*.12,fw.y),bar(x+mod(row,2.)*t.x*.5,t.x,0.,t.x*.035,fw.x)); alb*=1.-.2*line*(1.-win); alb*=1.+(h2(vec2(floor((x+mod(row,2.)*t.x*.5)/t.x),row)+sd*7.)-.5)*.13*smoothstep(26.,9.,dist); } }
          alb*=1.-.13*smoothstep(.5,.85,n2(vec2(x*2.3+sd*50.,y*.16)))*(1.-win)*near; alb*=.95+.1*n2(uv*.55+sd*30.);
        }
        #endif
        if(shopOn>.5&&H>7.){                                                      // cửa hàng tầng trệt
          float m=4.2+h1(sd*33.)*2.6,id=floor(x/m),f=fract(x/m)*m,r=h2(vec2(id,sd*99.)); float z=smoothstep(4.1+px*.5,4.1-px*.5,y);
          vec3 c=r<.7?neon(fract(r*7.7)):vec3(.85,.83,.78); float band=step(3.05,y),shut=step(.82,r);
          float g2=step(.35,y)*step(y,2.85)*smoothstep(.25,.35,f)*smoothstep(m-.25,m-.35,f)*(1.-shut);
          vec3 inside=mix(vec3(1.,.62,.3),vec3(.86,.9,.95),step(.72,fract(r*13.))); float goods=.35+.65*h2(floor(vec2(x*2.6,y*2.4))+sd*20.);
          vec3 s=mix(alb*.55,mix(vec3(.05,.06,.07),inside*goods*.42,.7),g2); s=mix(s,c*.8,band); if(side>.5){ g2*=.3; band*=.3; s=mix(alb*.8,s,.4); }
          alb=mix(alb,s,z); win=mix(win,g2*.4,z); emi=mix(emi,inside*g2*mix(goods,.68,smoothstep(.4,1.4,px))*1.05+c*band*.75*step(fract(r*31.),.7),z);
        }
        alb*=ao; win=clamp(win,0.,1.); emi=max(emi,0.);
        alb=mix(max(alb,0.),max(glass,0.),win*(st==4?.82:.86));
        // Nắng chiều loé trên từng ô kính hơi lệch nhau
        vec3 jit=vec3(h2(floor(uv/vec2(1.8,3.6))+sd*5.)-.5,(h2(floor(uv/vec2(1.8,3.6))+sd*8.)-.5)*.6,0.)*.09; vec3 R2=reflect(-V,normalize(N+jit));
        gl=pow(max(dot(R2,L),0.),90.)*win*sh*(1.-uNight)*(st==4?1.6:1.1);
      }
      float g=smoothstep(.05,.9,uGlow);
      vec3 lit=litBy(N,sh);
      vec3 c=alb*lit; if(face<1.5) c=mix(c,alb*(.35+.65*lit),win*.8);
      c+=uSun*gl*1.6;
      // Ánh đèn phố hắt lên chân tường
      if(face<1.5&&st!=5) emi+=alb*vec3(1.,.66,.36)*smoothstep(16.,0.,uv.y)*.16;
      gl_FragColor=vec4(aerial(c,emi*g*1.35,vW),1.);
    }
    #include <colorspace_fragment>
  }`;

const GROUND = /* glsl */ `
  varying vec3 vW; ${CITY_GLSL}
  uniform sampler2D tA,tB,tNear,tFar; uniform vec2 uC,uExt; uniform vec3 uLod;
  vec2 dx,dy; float fw(vec2 d){ return max(abs(dot(dx,d))+abs(dot(dy,d)),1e-3); }
  float dot2(vec2 a){ return dot(a,a); }
  void main(){
    vec2 p=vW.xz-uC; dx=dFdx(p); dy=dFdy(p); float dist=length(vW-cameraPosition),R=length(p),px=max(length(dx),length(dy));
    float inN=step(max(abs(p.x),abs(p.y)),uExt.x*.98); vec4 m=mix(texture2D(tFar,clamp(p/uExt.y*.5+.5,0.,1.)),texture2D(tNear,clamp(p/uExt.x*.5+.5,0.,1.)),inN);
    if(m.z<0.) discard;
    // Quận gần nhất và ranh giới đại lộ, khớp với lớp Districts
    vec2 g=floor(p/${CELL}.),bi=g,bs=vec2(0.); float best=1e12; vec4 A=vec4(0.);
    for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 c=g+vec2(i,j); vec4 t=texelFetch(tA,ivec2(c)&63,0); vec2 s=(c+t.xy)*${CELL}.; float d=dot2(p-s); if(d<best){ best=d; bi=c; bs=s; A=t; } }
    vec4 B=texelFetch(tB,ivec2(bi)&63,0); float e=1e9,q=0.,hw=11.,pair=0.; vec2 o=vec2(1,0),mid=vec2(0.);
    for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ if(i==0&&j==0) continue; vec2 c=bi+vec2(i,j); vec4 t=texelFetch(tA,ivec2(c)&63,0); vec2 s=(c+t.xy)*${CELL}.,n=normalize(bs-s),mm=(bs+s)*.5; float qq=dot(p-mm,n),w=fract(A.w+t.w)<.62?${AVENUE[0]}.:${AVENUE[1]}.;
      if(qq-w<e){ e=qq-w; q=qq; hw=w; o=n; mid=mm; pair=fract((A.w+t.w)*1.618); } }
    vec3 L=normalize(uDir); float tanE=L.y/max(length(L.xz),.05); vec2 lh=normalize(L.xz+1e-5);
    vec3 alb,emi=vec3(0.); float sh=1.,far=smoothstep(uLod.y*.75,uLod.y*1.5,R);
    float cs=cos(A.z),sn=sin(A.z); vec2 ax=vec2(cs,-sn),az=vec2(sn,cs),l=vec2(dot(p-bs,ax),dot(p-bs,az)); float wa=fw(ax),wb=fw(az);
    vec2 T=vec2(-o.y,o.x); float s=dot(p-mid,T),wq=fw(o),ws=fw(T);
    if(m.x<0.){                                                                  // ——— nước ———
      vec3 V=(vW-cameraPosition)/dist; float cm=.16*smoothstep(5.,.4,px)*(1.-uNight*.4); vec3 nn=normalize(vec3((n2(p*.33+uTime*.3)-.5)*cm+(n2(p*vec2(.021,.012)+uTime*.05)-.5)*.007,1.,(n2(p*.33+9.-uTime*.24)-.5)*cm)); vec3 r=reflect(V,nn); r.y=abs(r.y);
      float fr=.1+.9*pow(1.-max(-dot(V,nn),0.),2.1); vec3 deep=mix(vec3(.045,.13,.17),uMid*.35,.45)*mix(1.,.35,uNight);
      vec3 c=mix(deep,skyAt(r),clamp(fr*1.1,0.,1.)); c+=uSun*pow(max(dot(r,L),0.),220.)*1.2*(1.-uNight*.8);
      float an=atan(V.z,V.x)*240.,gl=pow(n2(vec2(an,dist*.012-uTime*.25)),3.)*(.55+.45*n2(vec2(an*.3,dist*.15+uTime))); c+=mix(vec3(1.,.55,.2),mix(vec3(1.,.8,.5),vec3(.9,.12,.08),step(.8,n2(vec2(an*.5,3.)))),n2(vec2(an*.7,7.)))*gl*exp(m.x/85.)*1.5*uGlow; // vệt đèn hai bờ soi xuống
      c=mix(c,vec3(.5,.48,.45)*litBy(vec3(0,1,0),1.),smoothstep(-2.5-px,-2.5+px,m.x));
      gl_FragColor=vec4(aerial(c,vec3(0.),vW),1.);
    } else {
      if(m.y<0.){                                                                // ——— công viên ———
        float t=n2(p*.06),t2=n2(p*.35); alb=mix(vec3(.1,.17,.045),vec3(.2,.27,.08),t2); alb=mix(alb,vec3(.42,.36,.27),smoothstep(1.6+px,1.6,abs(m.y+9.)-.4)); alb=mix(alb,vec3(.42,.36,.27),smoothstep(.02+px*.004,.02,abs(t-.5))*.8);
        alb=mix(alb,vec3(.78,.42,.5),smoothstep(.56,.8,n2(p*.028+7.))*smoothstep(.2,.8,n2(p*.9+3.))*.8*step(m.y,-5.));
        emi=vec3(1.,.6,.28)*.07*smoothstep(.6,.9,n2(p*.045+3.));
      } else if(m.w<0.){ alb=vec3(.42,.4,.37)*(1.-.12*max(bar(p.x,3.,0.,.12,fw(vec2(1,0))),bar(p.y,3.,0.,.12,fw(vec2(0,1))))); emi=vec3(1.,.64,.34)*.12; }
      else if(e<5.){                                                             // ——— đại lộ ———
        float green=smoothstep(.9+wq,.9-wq*.5,q)*step(14.,hw),road=smoothstep(wq,-wq,e),lane=(q-1.)/3.4,ln=floor(lane),u=(fract(lane)-.5)*3.4;
        alb=mix(vec3(.45,.42,.38)*(1.-.1*bar(s,1.2,0.,.1,ws)),vec3(.135,.135,.145)*(.9+.2*n2(p*.4)),road);
        alb=mix(alb,vec3(.62),road*bar(q-1.,3.4,3.24,3.4,wq)*bar(s,10.,0.,5.,ws)*step(1.,q)*step(e,-1.5)*.85); alb=mix(alb,vec3(.7,.55,.2),road*smoothstep(.35+wq,.35,q)*(1.-step(14.,hw)));
        alb=mix(alb,vec3(.62),road*smoothstep(.2+wq,.1,abs(e+.7))*.7);
        alb=mix(alb,vec3(.13,.2,.06),green);
        // Hàng cây ven đường, có đại lộ trồng toàn anh đào
        float tr=length(vec2(e-2.3,(fract(s/9.)-.5)*9.)),pink=step(.55,pair),tt=n2(p*1.3); vec3 tc=mix(vec3(.12,.2,.06),vec3(.85,.52,.6),pink)*(.7+.6*tt);
        alb=mix(alb,tc,mix(smoothstep(2.7+px*.5,2.2-px*.4,tr+tt*.8),.45,smoothstep(2.,7.,px))*step(-2.,e));
        // Bóng dãy nhà hai bên đổ xuống đường
        float side=dot(lh,o),w0=hw+5.,dd=side>0.?w0-q:w0+q,hh=16.+26.*h1(floor(s/19.)+floor(pair*40.)+(side>0.?0.:50.)); sh=smoothstep(-px-.3,px+.3,dd/max(abs(side),.12)-hh/tanE); 
        // Dòng xe: bên trái theo chiều đi; đèn trắng khi tiến về phía mắt, đỏ khi đi xa
        float tow=dot(T,cameraPosition.xz-vW.xz); vec3 tone=tow>0.?vec3(1.,.78,.48):vec3(1.,.035,.012);
        float cell=24.-ln*2.,sp=9.+3.*h1(ln+pair*9.),ss=s-uTime*sp,id=floor(ss/cell),cf=(fract(ss/cell)-.5)*cell,h=h2(vec2(id,ln+pair*31.)),on=step(h,.62)*step(1.,q)*step(e,-1.6);
        float body=smoothstep(.15+wq,-wq*.5,abs(u)-.9)*smoothstep(.2+ws,-ws*.5,abs(cf)-2.2)*on; vec3 pc=h<.12?vec3(.03,.045,.13):h<.3?vec3(.7):h<.42?vec3(.05):h<.52?vec3(.35,.37,.4):vec3(.4,.06,.04);
        alb=mix(alb,pc,body); sh=max(sh,0.);
        float d1=smoothstep(1.,.2,length((vec2(u,cf)-vec2(0.,tow>0.?2.6:-2.2))/vec2(max(1.1,wq*.8),max(2.6,ws*.8))))*on,mean=step(1.,q)*step(e,-1.6)*(.3+.4*n2(vec2(ss*.02,ln)));
        emi=tone*mix(d1*2.3+mean*.05,mean,smoothstep(8.,22.,ws))*(1.-green);
        float pool=exp(-dot2(vec2(e+1.,(fract(s/34.)-.5)*34.))/70.); emi+=mix(vec3(1.,.55,.22),vec3(1.,.78,.5),pair)*(mix(pool,.28,smoothstep(8.,24.,px))*.24+.015);
        emi+=vec3(1.,.6,.3)*smoothstep(1.,5.,e)*.3;
      } else {                                                                   // ——— trong khu phố ———
        vec2 f=abs(fract(l/B.xy+.5)-.5)*B.xy-B.z; float st=min(f.x,f.y); bool alongX=f.y<f.x; vec2 id=floor(l/B.xy); float asphalt=smoothstep(px,-px,st);
        vec2 q2=l/vec2(12.,10.); vec2 lot=floor(q2); float r=h2(lot+floor(bs)); 
        vec3 lots=mix(vec3(.3,.29,.27),vec3(.2,.22,.14),step(.7,h2(lot+3.)))*(.8+.4*n2(p*.5));
        // Ở xa: mái nhà vẽ sẵn, có mặt sáng mặt tối
        vec3 roof=r<.25?vec3(.44,.42,.39):r<.45?vec3(.6,.57,.51):r<.57?vec3(.2,.23,.28):r<.68?vec3(.22,.38,.3):r<.79?vec3(.42,.22,.14):r<.88?vec3(.16,.27,.4):vec3(.7,.69,.66);
        roof*=mix(1.,.55+.9*fract(q2.x),.4*smoothstep(6.,2.,px)); lots=mix(lots,roof,far);
        alb=mix(lots,vec3(.2,.2,.205),asphalt); 
        float along=alongX?l.x:l.y; float lampP=exp(-dot2(vec2((fract(along/27.)-.5)*27.,max(st+B.z,0.)))/9.)*step(st,2.);
        float night=mix(lampP*.42,.06,smoothstep(4.,10.,px)); emi=mix(vec3(1.,.55,.22),vec3(.42,.5,.62),step(.78,h2(id+B.w*9.)))*night;
        if(far>.01){ vec2 c=vec2(13.,11.)*exp2(floor(max(0.,log2(px/5.)))); vec2 k=floor(p/c); float h=h2(k); vec2 ff=(fract(p/c)-.5)*c; emi+=far*bulb(h2(k+7.))*step(h,.3)*smoothstep(c.x*.22,0.,length(ff))*1.1*smoothstep(80.,20.,px); emi+=far*vec3(1.,.62,.32)*.05; }
        sh=mix(mix(.35,.85,smoothstep(.5,2.2,tanE)),1.,far*.75); 
      }
      gl_FragColor=vec4(aerial(alb*litBy(vec3(0,1,0),sh),emi*smoothstep(.05,.9,uGlow)*1.4+alb*vec3(1.,.62,.3)*.035*uGlow,vW),1.);
    }
    #include <colorspace_fragment>
  }`;

/** Phông ở vô cực: dãy núi phía tây và núi Phú Sĩ rất nhỏ, vẽ thẳng lên vòm trời. */
const RIM = /* glsl */ `
  varying vec3 vD; ${CITY_GLSL} uniform vec4 uRim; uniform vec2 uHills;
  float layer(float a,float k){ return max(.02,-.12+1.05*n2(vec2(a*.13+k*13.,k))+.3*n2(vec2(a*.6,k+4.))+.07*n2(vec2(a*2.6,k+8.))); }
  void main(){
    vec3 d=normalize(vD); float az=degrees(atan(d.x,-d.z)),el=degrees(asin(d.y)); vec3 hz=cityGlow(skyAt(vec3(d.x,0.,d.z))); vec4 c=vec4(cityGlow(skyAt(d)),uNight*exp(-max(el,0.)/2.6)); float w=max(fwidth(el),.004);
    if(uRim.y>0.){                                                               // Phú Sĩ
      float x=mod(az-uRim.x+540.,360.)-180.,r=abs(x)/(uRim.y*3.7); float top=.93+.03*sin(x*9./uRim.y)+.02*sin(x*21./uRim.y+1.); float prof=uRim.y*min(top,1.18*exp(-r*2.6)-.12*smoothstep(0.,1.2,r));
      float t=el/uRim.y,snow=smoothstep(-.02,.02,t-(.6+.05*sin(x*17./uRim.y)+.035*sin(x*41./uRim.y+2.))),lit=smoothstep(-.6,.6,-x/uRim.y*sign(cos(radians(uRim.x))*uDir.x+sin(radians(uRim.x))*uDir.z+1e-3)*1.4);
      vec3 rock=mix(mix(uHill,uTop,.45),hz,.42),sn=mix(mix(uMid,uTop,.3),mix(vec3(1.),uSun,.3),.35+.65*lit)*mix(1.,.6,uNight);
      vec3 f=mix(rock,mix(sn,hz,.12),snow); f=mix(hz,f,smoothstep(.0,.5,t)*.94); c=mix(c,vec4(f,1.),smoothstep(w,-w,el-prof));
    }
    float span=mod(uHills.y-uHills.x+360.,360.),a=mod(az-uHills.x+720.,360.),env=smoothstep(0.,22.,a)*smoothstep(span,span-22.,a)*step(a,span);
    for(int k=0;k<2;k++){ float kk=float(k),h=layer(a+90.*kk+40.,kk)*env*(kk<.5?1.25:.8); vec3 f=mix(mix(uHill,uTop,.25),hz,kk<.5?.62:.4); f=mix(hz,f,smoothstep(0.,1.,el/max(h,.05))*smoothstep(0.,.55,el)*.92); c=mix(c,vec4(f,1.),smoothstep(w,-w,el-h)*smoothstep(.02,.5,env)*smoothstep(-.02,.06,el)); }
    if(c.a<.004) discard;
    gl_FragColor=c;
    #include <colorspace_fragment>
  }`;

const POINT_VERT = /* glsl */ `
  attribute vec3 color; attribute vec4 aL; uniform float uScale,uTime,uGlow,uReach; varying vec3 vC;
  void main(){ vec4 v=viewMatrix*modelMatrix*vec4(position,1.); float z=max(-v.z,.1),px=aL.x*uScale*projectionMatrix[1][1]*.5/z,lo=max(2.2,uScale*.0034); gl_PointSize=clamp(px,lo,uScale*.05);
    float on=aL.y>0.?.12+.88*smoothstep(-.25,.25,sin(uTime*2.1+aL.z)):1.; on*=aL.w>0.?.72+.28*sin(uTime*(1.+aL.w)+aL.z):1.;
    vC=color*on*uGlow*mix(.75,2.2,smoothstep(.2,1.2,px/lo))*exp(-z/(uReach*2.4)); gl_Position=projectionMatrix*v; gl_Position.z=min(gl_Position.z,gl_Position.w*.999999); }`;
const POINT_FRAG = /* glsl */ `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.15,r); if(a<.01) discard; gl_FragColor=vec4(vC*a,1.);
  #include <colorspace_fragment>
  }`;

/**
 * Bộ dựng công trình ở xa: gộp thành một mesh, tự phủ sương theo khoảng cách và sáng đèn về đêm.
 * Tường dùng cùng shader với thành phố nên khớp màu, khớp cửa sổ.
 */
export class FarKit {
  readonly pos: number[] = []; readonly nor: number[] = []; readonly col: number[] = []; readonly uv: number[] = []; readonly dim: number[] = []; readonly nb: number[] = [];
  /** Đốm đèn: vị trí, màu, cỡ (m), nhấp nháy. */
  readonly lights: { x: number; y: number; z: number; c: THREE.Color; size: number; blink: boolean; phase: number; twinkle: number }[] = [];
  private m = new THREE.Matrix4();
  constructor(readonly seed = 1) {}
  at(x: number, y: number, z: number, ry: number, fn: () => void, scale = 1) {
    const keep = this.m.clone();
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(scale, scale, scale)));
    fn();
    this.m.copy(keep);
  }
  private quad(p: THREE.Vector3[], uv: XZ[], c: THREE.Color, dim: [number, number, number, number], nb: [number, number]) {
    const q = p.map((v) => v.clone().applyMatrix4(this.m)), n = new THREE.Vector3().crossVectors(q[1].clone().sub(q[0]), q[2].clone().sub(q[0])).normalize();
    for (const i of p.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) { this.pos.push(q[i].x, q[i].y, q[i].z); this.nor.push(n.x, n.y, n.z); this.col.push(c.r, c.g, c.b); this.uv.push(...uv[i]); this.dim.push(...dim); this.nb.push(...nb); }
  }
  /** Khối trụ có thiết diện bất kỳ, thu phóng theo từng mức cao: [cao độ, tỉ lệ]. Dùng cho tháp kính bo góc. */
  prism(color: Color, outline: XZ[], levels: [number, number][], style: number = S.glass, seed = 0.37, crown?: (i: number) => number, power = 1) {
    const c = new THREE.Color(color), n = outline.length, H = levels[levels.length - 1][0], cum = [0];
    for (let i = 0; i < n; i++) { const a = outline[i], b = outline[(i + 1) % n]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const W = cum[n], P = (i: number, k: number) => { const [y, s] = levels[k], o = outline[i % n]; return new THREE.Vector3(o[0] * s, y + (k === levels.length - 1 && crown ? crown(i % n) : 0), o[1] * s); };
    for (let k = 0; k < levels.length - 1; k++) for (let i = 0; i < n; i++) {
      const p = [P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1)];
      this.quad(p, [[cum[i] - W / 2, p[0].y], [cum[i + 1] - W / 2, p[1].y], [cum[i + 1] - W / 2, p[2].y], [cum[i] - W / 2, p[3].y]], c, [style === S.lamp ? power : W, H, seed, style], [0, 0]);
    }
    const top = new THREE.Vector3(0, H - (crown ? 6 : 0), 0), k = levels.length - 1, s = levels[k][1];
    for (let i = 0; i < n; i++) { const a = P(i, k), b = P(i + 1, k); this.quad([top, a, b], [[0, 0], [outline[i][0] * s, outline[i][1] * s], [outline[(i + 1) % n][0] * s, outline[(i + 1) % n][1] * s]], c, [style === S.lamp ? power : 40, 40, seed, style === S.lamp ? style : S.plain], [0, 2]); }
  }
  /** Hộp đặt trên mặt y, tường có cửa sổ theo `style` của thành phố (mặc định văn phòng). */
  box(color: Color, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0, style: number = S.office, seed = (this.pos.length * 0.0137) % 1) {
    this.at(x, y, z, ry, () => {
      const c = new THREE.Color(color), a = w / 2, b = d / 2, V = (i: number, j: number, k: number) => new THREE.Vector3(i, j, k);
      const side = (p: THREE.Vector3[], W: number, f: number) => this.quad(p, [[-W / 2, 0], [W / 2, 0], [W / 2, h], [-W / 2, h]], c, [W, h, seed, style], [0, f]);
      side([V(-a, 0, b), V(a, 0, b), V(a, h, b), V(-a, h, b)], w, 0); side([V(a, 0, -b), V(-a, 0, -b), V(-a, h, -b), V(a, h, -b)], w, 0);
      side([V(a, 0, b), V(a, 0, -b), V(a, h, -b), V(a, h, b)], d, 1); side([V(-a, 0, -b), V(-a, 0, b), V(-a, h, b), V(-a, h, -b)], d, 1);
      this.quad([V(-a, h, b), V(a, h, b), V(a, h, -b), V(-a, h, -b)], [[-a, b], [a, b], [a, -b], [-a, -b]], c, [w, d, seed, style], [0, 2]);
    });
  }
  /**
   * Khối dựng từ móng nhà bất kỳ (đa giác, toạ độ cảnh). `foot`: chân tường, `base`: mặt đất trước cửa (gốc để tính tầng), `top`: mép mái.
   * `side(i)`: cạnh thứ i (từ đỉnh i tới i + 1) là mặt tiền (0) hay mặt hông (1), và nhà đối diện cao bao nhiêu (để đổ bóng). `rot`, `w`, `d`: khung chữ nhật bao quanh, để vẽ mái.
   */
  extrude(color: Color, pts: readonly XZ[], y: { foot: number; base: number; top: number }, style: number, seed: number, side: (i: number) => [number, number], roof: { x: number; z: number; rot: number; w: number; d: number } | null, roofColor: Color = color) {
    const c = new THREE.Color(color), n = pts.length, turn = pts.reduce((s, p, i) => { const q = pts[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0, H = y.top - y.base, V = (p: XZ, h: number) => new THREE.Vector3(p[0], h, p[1]);
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n], W = Math.hypot(q[0] - p[0], q[1] - p[1]); if (W < 0.05) continue;
      const [a, b] = turn ? [q, p] : [p, q], [face, across] = side(i);
      this.quad([V(a, y.foot), V(b, y.foot), V(b, y.top), V(a, y.top)], [[-W / 2, y.foot - y.base], [W / 2, y.foot - y.base], [W / 2, H], [-W / 2, H]], c, [W, H, seed, style], [across, face]);
    }
    if (!roof) return;
    const k = Math.cos(roof.rot), m = Math.sin(roof.rot), rc = new THREE.Color(roofColor), uv = (p: XZ): XZ => [(p[0] - roof.x) * k - (p[1] - roof.z) * m, (p[0] - roof.x) * m + (p[1] - roof.z) * k];
    for (const f of THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(p[0], p[1])), [])) {
      let [a, b, d] = f.map((i) => pts[i]); if ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) > 0) [b, d] = [d, b];
      this.quad([V(a, y.top), V(b, y.top), V(d, y.top)], [uv(a), uv(b), uv(d)], rc, [roof.w, roof.d, seed, style], [0, 2 + ((roof.rot + Math.PI * 2) % (Math.PI * 2)) * 0.05]);
    }
  }
  /** Mái dốc bốn phía (hoặc hai đầu hồi khi `hip` = 0) trên khung chữ nhật. */
  hipped(color: Color, x: number, z: number, w: number, d: number, rot: number, eave: number, ridge: number, hip = 1, over = 0.45, seed = 0.5) {
    if (d > w) { [w, d] = [d, w]; rot += Math.PI / 2; }
    this.at(x, 0, z, rot, () => {
      const c = new THREE.Color(color), a = w / 2 + over, b = d / 2 + over, r = Math.max(0.2, a - b * hip), V = (i: number, j: number, k: number) => new THREE.Vector3(i, j, k), dim: [number, number, number, number] = [w, d, seed, S.house], u = (p: THREE.Vector3): XZ => [p.x, p.z], g = (p: THREE.Vector3): XZ => [p.z, p.y];
      const face = (p: THREE.Vector3[], end = false) => this.quad(p, p.map(end ? g : u), c, dim, [0, 3]);
      face([V(-a, eave, b), V(a, eave, b), V(r, ridge, 0), V(-r, ridge, 0)]); face([V(a, eave, -b), V(-a, eave, -b), V(-r, ridge, 0), V(r, ridge, 0)]);
      face([V(a, eave, b), V(a, eave, -b), V(r, ridge, 0)], true); face([V(-a, eave, -b), V(-a, eave, b), V(-r, ridge, 0)], true);
    });
  }
  /** Thanh nối hai điểm (dây văng, giàn thép); `glow` để tự sáng về đêm. */
  rod(color: Color, r: number, a: [number, number, number], b: [number, number, number], glow = false, r2 = r, seg = 4) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), t = B.clone().sub(A).normalize(), u = new THREE.Vector3(0, 1, 0);
    if (Math.abs(t.y) > 0.95) u.set(1, 0, 0);
    const e = new THREE.Vector3().crossVectors(t, u).normalize(), f = new THREE.Vector3().crossVectors(e, t), c = new THREE.Color(color), P = (o: THREE.Vector3, R: number, i: number) => { const g = (i / seg) * Math.PI * 2 + Math.PI / 4; return o.clone().addScaledVector(e, Math.cos(g) * R).addScaledVector(f, Math.sin(g) * R); };
    for (let i = 0; i < seg; i++) this.quad([P(A, r, i + 1), P(A, r, i), P(B, r2, i), P(B, r2, i + 1)], [[0, 0], [0, 0], [0, 0], [0, 0]], c, [glow ? 3 : 1, 1, 0, glow ? S.lamp : S.plain], [0, 0]);
  }
  /** Mặt cầu đường chạy theo chuỗi điểm [x, y, z]; ban đêm có dòng đèn xe. */
  deck(pts: [number, number, number][], w: number, thick = 1.8, color: Color = '#b9b5ac', seed = 0.5) {
    const c = new THREE.Color(color), V = pts.map((p) => new THREE.Vector3(...p)); let s = 0;
    const L = V.map((p, i) => { const t = (V[Math.min(i + 1, V.length - 1)]).clone().sub(V[Math.max(i - 1, 0)]).setY(0).normalize(); return { p, n: new THREE.Vector3(-t.z, 0, t.x), a: Math.atan2(t.x, t.z) }; });
    for (let i = 0; i < L.length - 1; i++) {
      const A = L[i], B = L[i + 1], len = A.p.distanceTo(B.p), h = w / 2, P = (q: typeof A, side: number, y: number) => q.p.clone().addScaledVector(q.n, side * h).add(new THREE.Vector3(0, y, 0)), seg = (y0: number, y1: number): [number, number, number, number] => [w, y1 - y0, seed, S.deck];
      // uv.x > 0 là bên phải hướng tuyến; bên trái (uv.x < 0) xe chạy xuôi tuyến
      this.quad([P(A, -1, 0), P(A, 1, 0), P(B, 1, 0), P(B, -1, 0)], [[-h, s], [h, s], [h, s + len], [-h, s + len]], c, [w, 1, seed, S.deck], [A.a, 2]);
      for (const k of [-1, 1]) {
        const lo = -thick, hi = 0.9, a = P(A, k, lo), b = P(B, k, lo), a2 = P(A, k, hi), b2 = P(B, k, hi), uv: XZ[] = [[s, 0], [s + len, 0], [s + len, hi - lo], [s, hi - lo]];
        this.quad(k > 0 ? [a, b, b2, a2] : [b, a, a2, b2], k > 0 ? uv : [uv[1], uv[0], uv[3], uv[2]], c, seg(lo, hi), [0, 0]);
      }
      this.quad([P(B, -1, -thick), P(B, 1, -thick), P(A, 1, -thick), P(A, -1, -thick)], [[0, 0], [0, 0], [0, 0], [0, 0]], new THREE.Color('#6d6a66'), [1, 1, 0, S.plain], [0, 0]);
      s += len;
    }
  }
  /** Đốm đèn xa, luôn to ít nhất vài điểm ảnh. */
  light(color: Color, size: number, x: number, y: number, z: number, blink = false, phase = 0, twinkle = 0) {
    const p = new THREE.Vector3(x, y, z).applyMatrix4(this.m);
    this.lights.push({ x: p.x, y: p.y, z: p.z, c: new THREE.Color(color), size, blink, phase, twinkle });
  }
  get triangles() { return this.pos.length / 9; }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [k, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.col, 3], ['aUv', this.uv, 2], ['aDim', this.dim, 4], ['aNb', this.nb, 2]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    return g;
  }
  points() {
    const g = new THREE.BufferGeometry(), l = this.lights;
    g.setAttribute('position', new THREE.Float32BufferAttribute(l.flatMap((p) => [p.x, p.y, p.z]), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(l.flatMap((p) => [p.c.r, p.c.g, p.c.b]), 3));
    g.setAttribute('aL', new THREE.Float32BufferAttribute(l.flatMap((p) => [p.size, p.blink ? 1 : 0, p.phase, p.twinkle]), 4));
    return g;
  }
}

const noCull = <T extends THREE.Object3D>(o: T) => { o.frustumCulled = false; return o; };
const pointMaterial = (reach: number) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uScale: shared.pointScale, uTime: shared.time, uGlow: shared.glow, uReach: { value: reach } }, vertexShader: POINT_VERT, fragmentShader: POINT_FRAG });

/** Dựng riêng một công trình ở xa (cầu, tháp…) khi không dùng cả thảm thành phố. Trả về nhóm gồm mesh và đốm đèn (2 lệnh vẽ). */
export function farModel(sky: Sky, build: (f: FarKit) => void, reach = 3600): THREE.Group {
  const f = new FarKit(), u = cityUniforms(sky, reach), g = new THREE.Group();
  build(f);
  const m = new THREE.Mesh(f.geometry(), new THREE.ShaderMaterial({ uniforms: u.uniforms, vertexShader: FAR_VERT, fragmentShader: FACADE, side: THREE.DoubleSide }));
  m.onBeforeRender = u.sync;
  g.add(m);
  if (f.lights.length) g.add(noCull(new THREE.Points(f.points(), pointMaterial(reach))));
  return g;
}

/** Nhiều mảnh nhà dùng chung một vật liệu mặt tiền; mảnh nào ngoài khung nhìn thì khỏi vẽ. `relief`: phía trước tường có chi tiết nổi, tường tự vẽ bóng của chúng. */
export function facades(sky: Sky, kits: readonly FarKit[], reach = 3600, relief = false): THREE.Group {
  const u = cityUniforms(sky, reach), mat = new THREE.ShaderMaterial({ defines: relief ? { RELIEF: 1 } : {}, uniforms: u.uniforms, vertexShader: FAR_VERT, fragmentShader: FACADE }), g = new THREE.Group();
  for (const f of kits) if (f.pos.length) { const m = new THREE.Mesh(f.geometry(), mat); m.onBeforeRender = u.sync; m.geometry.computeBoundingSphere(); g.add(m); }
  const lights = kits.flatMap((f) => f.lights); if (lights.length) { const all = new FarKit(); all.lights.push(...lights); g.add(noCull(new THREE.Points(all.points(), pointMaterial(reach)))); }
  return g;
}

// ——— Dựng thảm ———
const WALLS = ['#ddd4c5', '#cdc6ba', '#e6dfd1', '#bfb8ad', '#f0ebdf', '#d2bda3', '#a89d91', '#c3cacc', '#e3d2b8', '#9a928a', '#b5846a', '#f3efe6', '#a3b0b8', '#cfa482', '#8e6a58', '#d9c9a8'];
const HOUSE_ROOFS = ['#777b82', '#8a6a5c', '#5c6b7c', '#99735e', '#6485a0', '#a4604a', '#84907f', '#66666e', '#a89d90', '#7d8a96'];
const GLASS = ['#8fa3ae', '#9db0b8', '#7d929f', '#a9b5b6', '#8b9aa8'];
const LEAVES = ['#5f8a4a', '#6f9a52', '#4d7a48', '#86a95c'], BLOOM = ['#f6c6d2', '#f9d6de', '#f1b3c4'];
const SECTORS = 6;
interface Mass { x: number; z: number; ry: number; w: number; h: number; d: number }

class Builder {
  readonly near: number[] = []; readonly house: number[] = []; readonly tree: number[] = []; readonly wood: number[] = [];
  readonly far: number[][] = Array.from({ length: SECTORS }, () => []);
  readonly r: () => number;
  private taken = new Map<string, [number, number, number][]>();
  constructor(readonly cx: number, readonly cz: number, readonly y: number, seed: number, private split: number) { this.r = rng(seed); }

  pick<T>(l: readonly T[]) { return l[Math.floor(this.r() * l.length)]; }
  /** Chiếm chỗ cho nhà cao tầng để nhà nhỏ không mọc xuyên qua. */
  claim(x: number, z: number, rad: number) { const k = `${Math.floor(x / 90)},${Math.floor(z / 90)}`; (this.taken.get(k) ?? this.taken.set(k, []).get(k)!).push([x, z, rad]); }
  free(x: number, z: number, rad: number) {
    const i = Math.floor(x / 90), j = Math.floor(z / 90);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [px, pz, pr] of this.taken.get(`${i + a},${j + b}`) ?? []) if ((x - px) ** 2 + (z - pz) ** 2 < (rad + pr) ** 2) return false;
    return true;
  }
  /** Thêm một khối; toạ độ tính từ tâm thành phố. `nb` là chiều cao nhà đối diện, để đổ bóng giả. */
  put(m: Mass, style: number, color: Color, seed: number, nb = 0, y = 0, tone = 1) {
    const c = new THREE.Color(color).multiplyScalar(tone), R = Math.hypot(m.x, m.z);
    const row = [m.x + this.cx, this.y + y, m.z + this.cz, m.ry, m.w, m.h, m.d, seed, c.r, c.g, c.b, style + clamp(nb, 0, 240) / 250];
    if (style === S.house) this.house.push(...row);
    else if (style === S.leaf) (R < 400 ? this.wood : this.tree).push(...row); // cây gần có thân và tán nhiều khối
    else if (R < this.split) this.near.push(...row);
    else this.far[Math.floor(((Math.atan2(m.z, m.x) / (Math.PI * 2) + 1) % 1) * SECTORS)].push(...row);
  }
  /** Vật nhỏ gắn theo hệ trục của toà nhà. */
  private on(m: Mass, ox: number, oy: number, oz: number, w: number, h: number, d: number, style: number, color: Color, seed = this.r()) {
    const c = Math.cos(m.ry), s = Math.sin(m.ry);
    this.put({ x: m.x + ox * c + oz * s, z: m.z - ox * s + oz * c, ry: m.ry, w, h, d }, style, color, seed, 0, oy);
  }
  /** Một toà nhà; `lod` 0 có đủ đồ trên mái, 1 có buồng thang, 2 trở lên chỉ là khối. */
  building(m: Mass, style: Style, lod: number, nb: number, front: boolean) {
    const r = this.r, seed = r(), tone = 0.9 + r() * 0.16, wall = style === S.glass ? this.pick(GLASS) : this.pick(WALLS);
    let top: Mass = m, base = 0;
    if (lod === 0 && m.h > 17 && r() < 0.5 && style !== S.glass) {
      // Giật cấp theo luật xiên đường: tầng trên lùi vào
      const cut = m.h * (0.68 + r() * 0.14), s = 0.62 + r() * 0.18, c = Math.cos(m.ry), k = Math.sin(m.ry), oz = -(m.d * (1 - s)) / 2;
      this.put({ ...m, h: cut }, style, wall, seed, nb, 0, tone);
      top = { x: m.x + oz * k, z: m.z + oz * c, ry: m.ry, w: m.w - (r() < 0.4 ? 3 : 0), h: m.h - cut, d: m.d * s }; base = cut;
      this.put(top, style, wall, seed, nb, cut, tone);
    } else this.put(m, style, wall, seed, nb, 0, tone);
    if (lod > 1 || (lod === 1 && r() < 0.68)) return;
    const Y = base + top.h, hw = top.w / 2, hd = top.d / 2, sx = r() < 0.5 ? -1 : 1;
    if (top.w > 7 && top.d > 7) this.on(top, sx * hw * 0.45, Y, -hd * 0.35, Math.min(5, hw * 0.8), 3, Math.min(5.5, hd * 0.8), S.prop, wall);
    if (lod) return;
    if (m.h > 12 && m.h < 60 && r() < 0.6) { this.on(top, -sx * hw * 0.45, Y, -hd * 0.4, 2.6, 2.9, 2.2, S.prop, r() < 0.7 ? '#e6e3d8' : '#b9c9cc'); }
    if (top.w > 9 && r() < 0.7) { const n = 2 + Math.floor(r() * 3); for (let i = 0; i < n; i++) this.on(top, -hw * 0.6 + i * 2.1, Y, hd * 0.4, 1.5, 1.5, 1.1, S.prop, '#b7babb'); }
    if (front && style !== S.mansion && m.h > 14 && m.h < 48 && r() < 0.34) this.on(top, 0, Y + 0.7, hd - 0.7, Math.min(top.w * 0.86, 15), 3.4 + r() * 2.4, 0.7, S.board, '#ffffff');
  }
}

/** Mặt đất của thành phố: đĩa tròn tới 30 km, đường sá vẽ bằng shader. */
function groundGeometry(cx: number, cz: number) {
  const seg = 48, rad = [0, 60, 140, 260, 430, 680, 1050, 1600, 2400, 3500, 4700, 6200, 9000, 15000, 30000], pos: number[] = [], idx: number[] = [];
  rad.forEach((R, k) => { for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(cx + Math.cos(a) * R, 0, cz + Math.sin(a) * R); if (k && i < seg) { const n = k * (seg + 1) + i, m = n - seg - 1; idx.push(m, m + 1, n, n, m + 1, n + 1); } } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

const shapesOf = (zones: Zone[], kind: Zone['kind']) => zones.filter((z) => z.kind === kind).map((z) => z.shape);
/** Hộp bao của một hình; mỗi danh sách chỉ tính một lần nên không được thêm hình vào sau khi đã đo. Khoảng cách tới hộp không bao giờ lớn hơn khoảng cách tới hình, nên hình nào có hộp xa hơn `d` thì bỏ qua được mà kết quả không đổi. */
function frameOf(s: Shape): number[] {
  if ('r' in s) return [s.x - s.r, s.z - s.r, s.x + s.r, s.z + s.r];
  if ('x0' in s) return [s.x0, s.z0, s.x1, s.z1];
  const p = 'pts' in s ? s.pts : s.poly, e = 'pts' in s ? s.w / 2 : 0, f = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, z] of p) { f[0] = Math.min(f[0], x - e); f[1] = Math.min(f[1], z - e); f[2] = Math.max(f[2], x + e); f[3] = Math.max(f[3], z + e); }
  return f;
}
const rows = new WeakMap<Shape[], Float64Array>();
/** min(d, khoảng cách có dấu tới hình gần nhất trong `l`). */
function nearestOf(l: Shape[], x: number, z: number, d: number): number {
  let F = rows.get(l); if (!F) { F = new Float64Array(l.flatMap(frameOf)); rows.set(l, F); }
  for (let i = 0, k = 0; i < l.length; i++, k += 4) {
    const a = F[k] - x, b = x - F[k + 2], c = F[k + 1] - z, e = z - F[k + 3], dx = a > b ? (a > 0 ? a : 0) : b > 0 ? b : 0, dz = c > e ? (c > 0 ? c : 0) : e > 0 ? e : 0;
    if ((dx || dz) && (d <= 0 || dx * dx + dz * dz > d * d + 1e-3)) continue;
    d = Math.min(d, shapeDist(l[i], x, z));
  }
  return d;
}
const union = (l: Shape[], x: number, z: number) => nearestOf(l, x, z, 900);
/** Khoảng cách tới mép nước, đã trừ các đảo. */
const wet = (water: Shape[], isles: Shape[], x: number, z: number) => Math.max(union(water, x, z), isles.length ? -union(isles, x, z) : -900);
/** Bản đồ khoảng cách tới các vùng đặc biệt: x nước, y công viên, z chừa trống, w quảng trường. */
function zoneMap(zones: Zone[], cx: number, cz: number, half: number, size: number) {
  const data = new Uint16Array(size * size * 4), h = THREE.DataUtils.toHalfFloat, kinds = ['water', 'park', 'empty', 'plaza'] as const, lists = kinds.map((k) => shapesOf(zones, k)), isles = shapesOf(zones, 'land');
  const none = h(900);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = cx + ((i + 0.5) / size * 2 - 1) * half, z = cz + ((j + 0.5) / size * 2 - 1) * half, o = (j * size + i) * 4;
    lists.forEach((l, k) => { const d = k ? union(l, x, z) : wet(l, isles, x, z); data[o + k] = d >= 900 ? none : h(Math.max(d, -900)); });
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const table = (d: Float32Array) => { const t = new THREE.DataTexture(d, TABLE, TABLE, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };

/** Hộp đơn vị không đáy (10 tam giác); `gable` thay mái phẳng bằng mái dốc (14 tam giác). */
function unitBox(gable = false) {
  const pos: number[] = [], nor: number[] = [], face: number[] = [], e = gable ? 0.64 : 1;
  const tri = (p: number[][], n: number[], f: number) => { for (const v of p) { pos.push(...v); nor.push(...n); face.push(f); } };
  const quad = (a: number[], b: number[], c: number[], d: number[], n: number[], f: number) => tri([a, b, c, a, c, d], n, f);
  const h = 0.5;
  quad([-h, 0, h], [h, 0, h], [h, e, h], [-h, e, h], [0, 0, 1], 0); quad([h, 0, -h], [-h, 0, -h], [-h, e, -h], [h, e, -h], [0, 0, -1], 0);
  quad([h, 0, h], [h, 0, -h], [h, e, -h], [h, e, h], [1, 0, 0], 1); quad([-h, 0, -h], [-h, 0, h], [-h, e, h], [-h, e, -h], [-1, 0, 0], 1);
  if (!gable) quad([-h, 1, h], [h, 1, h], [h, 1, -h], [-h, 1, -h], [0, 1, 0], 2);
  else {
    const o = 0.56, y = e - 0.045, n = 0.36;
    tri([[h, e, h], [h, e, -h], [h, 1, 0]], [1, 0, 0], 1); tri([[-h, e, -h], [-h, e, h], [-h, 1, 0]], [-1, 0, 0], 1);
    quad([-o, y, o], [o, y, o], [o, 1, 0], [-o, 1, 0], [0, h, n], 3); quad([o, y, -o], [-o, y, -o], [-o, 1, 0], [o, 1, 0], [0, h, -n], 3);
  }
  return { pos, nor, face };
}
/** Tán cây: ở xa là một khối 20 mặt, ở gần là bốn khối chồng nhau thêm thân cây. uv.y < -0.5 đánh dấu thân. */
function canopy(near: boolean) {
  const pos: number[] = [], nor: number[] = [], face: number[] = [], v = new THREE.Vector3();
  const blob = (x: number, y: number, z: number, r: number) => {
    const g = new THREE.IcosahedronGeometry(r, 0), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(); pos.push(v.x + x, v.y * 0.95 + y, v.z + z); n.add(new THREE.Vector3(x, (y - 0.45) * 0.8, z).multiplyScalar(1.6)).normalize(); nor.push(n.x, n.y, n.z); face.push(0); }
    g.dispose();
  };
  if (!near) { blob(0, 0.5, 0, 0.5); return { pos, nor, face }; }
  blob(0.02, 0.62, 0, 0.36); blob(0.24, 0.44, 0.12, 0.28); blob(-0.25, 0.46, 0.08, 0.29); blob(0.02, 0.45, -0.25, 0.28);
  for (let i = 0; i < 4; i++) { const P = (k: number, y: number, r: number) => [Math.cos((k * Math.PI) / 2) * r, y, Math.sin((k * Math.PI) / 2) * r], q = [P(i + 1, -0.55, 0.045), P(i, -0.55, 0.045), P(i, 0.4, 0.028), P(i + 1, 0.4, 0.028)], n = [Math.cos(((i + 0.5) * Math.PI) / 2), 0, Math.sin(((i + 0.5) * Math.PI) / 2)]; for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k]); nor.push(...n); face.push(4); } }
  return { pos, nor, face };
}
function instances(shape: { pos: number[]; nor: number[]; face: number[] }, rows: number[], center: THREE.Vector3, radius: number) {
  const g = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(rows), 12);
  g.setAttribute('position', new THREE.Float32BufferAttribute(shape.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(shape.nor, 3));
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(shape.face, 1));
  ['iA', 'iB', 'iC'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
  g.instanceCount = rows.length / 12;
  g.boundingSphere = new THREE.Sphere(center, radius);
  return g;
}

export interface City { group: THREE.Group; /** Số tam giác từng phần, để đo đạc. */ stats: Record<string, number>; /** Số tam giác (chưa cắt theo góc nhìn) và số toà nhà. */ triangles: number; buildings: number; /** Còn chỗ trống bán kính r tại (x, z)? */ free: (x: number, z: number, r: number) => boolean }

/**
 * Thảm thành phố tới chân trời. Thêm `city.group` vào scene là xong, không cần cập nhật mỗi khung hình.
 * Vùng chơi đặt trong một zone `empty`; nhớ cho nền của vùng lấn ra ngoài mép vài mét để không hở.
 */
export function cityCarpet(sky: Sky, o: CityOptions = {}): City {
  const { center = [0, 0], y = 0, seed = 7, lod: rings = [360, 900, 2500, 5300], zones = [], clusters = [], landmarks = [], urban = 0.6, express = [], haze = 3600, rim = {}, lite = false } = o;
  const lod = lite ? [rings[0] * 0.7, rings[1] * 0.72, rings[2] * 0.8, rings[3]] : rings;
  const [cx, cz] = center, dist = new Districts(seed), b = new Builder(cx, cz, y, seed + 1, lod[1]), r = b.r, f = new FarKit(seed);
  const all: Zone[] = [...zones, ...landmarks.map((l): Zone => ({ kind: 'plaza', shape: { x: l.x, z: l.z, r: l.r } }))], thin = lite ? 0.55 : 1;
  const solid = all.filter((z) => z.kind !== 'water' && z.kind !== 'land').map((z) => z.shape), water = shapesOf(all, 'water'), isles = shapesOf(all, 'land'), roads = express.map((pts): Shape => ({ pts, w: 24 }));
  /** Khoảng cách tới chỗ không được xây (toạ độ so với tâm). */
  const open = (x: number, z: number) => { let d = water.length ? wet(water, isles, x + cx, z + cz) - 3 : 1e9; return nearestOf(roads, x + cx, z + cz, nearestOf(solid, x + cx, z + cz, d)); };
  const boost = (x: number, z: number) => clusters.reduce((s, c) => Math.max(s, Math.exp(-(((x + cx - c.x) ** 2 + (z + cz - c.z) ** 2) / (c.r * c.r * 1.3)))), 0);
  const hit: Hit & { cx: number; cz: number } = { i: 0, q: 0, hw: 0, ox: 0, oz: 0, cx: 0, cz: 0 };
  const beacon = (m: Mass, base = y) => {
    if (m.h < 62) return;
    const ph = r() * 6, c = Math.cos(m.ry), s = Math.sin(m.ry), w = m.w / 2 - 1, d = m.d / 2 - 1, far = Math.hypot(m.x, m.z) > 2600;
    for (const [i, k] of far ? [[1, 1]] : [[1, 1], [-1, -1]]) f.light('#ff2418', 3.2, m.x + cx + i * w * c + k * d * s, base + m.h + 1.5, m.z + cz - i * w * s + k * d * c, true, ph);
    if (m.h > 130 && !far) f.light('#ff2a1c', 2, m.x + cx + (w + 1.4) * c, base + m.h * 0.55, m.z + cz - (w + 1.4) * s, true, ph + 1.5);
  };

  // 1. Cụm nhà chọc trời và vài toà tháp lẻ
  const tower = (x: number, z: number, h: number) => {
    const w = 26 + r() * 22 + h * 0.04, d = 24 + r() * 16 + h * 0.04, rad = Math.hypot(w, d) / 2 + 6;
    if (open(x, z) < rad || !b.free(x, z, rad)) return false;
    dist.at(x, z, hit);
    if (hit.q - hit.hw < rad * 0.75 + 4) return false;
    const m: Mass = { x, z, ry: dist.a[hit.i + 2], w, h, d }, style = r() < 0.55 ? S.glass : r() < 0.5 ? S.office : S.tower, near = Math.hypot(x, z) < lod[1] * 1.6;
    b.claim(x, z, rad);
    b.building(m, style, near ? 0 : 2, 0, false);
    if (near) { const c = Math.cos(m.ry), s = Math.sin(m.ry); b.put({ ...m, w: w + 14, d: d + 10, h: 9 + r() * 7, x: x + 3 * c, z: z - 3 * s }, S.office, b.pick(WALLS), r(), 0); }
    beacon(m);
    return true;
  };
  for (const c of clusters) for (let i = 0, n = 0; n < c.n && i < c.n * 14; i++) {
    const a = r() * Math.PI * 2, q = Math.sqrt(r()) * c.r;
    if (tower(c.x - cx + Math.cos(a) * q, c.z - cz + Math.sin(a) * q, c.h * (n === 0 ? 1 : 0.5 + r() * 0.45))) n++;
  }
  for (let i = 0; i < 90 * thin; i++) { const a = r() * Math.PI * 2, q = lod[0] + Math.sqrt(r()) * (lod[3] * 0.9 - lod[0]); tower(Math.cos(a) * q, Math.sin(a) * q, 70 + r() * 80 * (0.5 + urban * 0.6)); }

  // 2. Từng quận: dãy nhà mặt đại lộ rồi tới các ô phố bên trong
  const range = Math.ceil(lod[3] / CELL) + 1, setback = 5;
  for (let j = -range; j <= range; j++) for (let i = -range; i <= range; i++) {
    const [sx, sz] = dist.site(i, j), R = Math.hypot(sx, sz);
    if (R > lod[3] + CELL * 0.6) continue;
    const me = dist.idx(i, j), th = dist.a[me + 2], bx = dist.b[me], bz = dist.b[me + 1], hs = dist.b[me + 2], hot = boost(sx, sz);
    const mix = urban * 0.75 + hot * 0.6 + (noise2(i * 0.8 + 30, j * 0.8 + 4) - 0.5) * 0.7 - smooth(2600, 5200, R) * 0.15, type = mix > 0.72 ? 2 : mix > 0.34 ? 1 : 0; // 0 nhà ở thấp, 1 hỗn hợp, 2 văn phòng
    const ux = Math.cos(th), uz = -Math.sin(th), vx = Math.sin(th), vz = Math.cos(th), depth = 15 + (me % 5) * 1.6;
    const edges: { mx: number; mz: number; nx: number; nz: number; hw: number }[] = [];
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
      if (!p && !q) continue;
      const [px, pz] = dist.site(i + p, j + q), l = Math.hypot(sx - px, sz - pz);
      edges.push({ mx: (sx + px) / 2, mz: (sz + pz) / 2, nx: (sx - px) / l, nz: (sz - pz) / l, hw: dist.half(me, dist.idx(i + p, j + q)) });
    }
    const edgeAt = (x: number, z: number, skip = -1) => edges.reduce((d, e, k) => (k === skip ? d : Math.min(d, (x - e.mx) * e.nx + (z - e.mz) * e.nz - e.hw)), 1e9);
    const level = (x: number, z: number) => { const d = Math.hypot(x, z); return d < lod[0] ? 0 : d < lod[1] ? 1 : d < lod[2] ? 2 : d < lod[3] ? 3 : 4; };
    /** Lệch bao xa so với tim phố nội khu gần nhất. */
    const street = (x: number, z: number) => { const a = (x - sx) * ux + (z - sz) * uz, c = (x - sx) * vx + (z - sz) * vz; return Math.min(Math.abs(a - Math.round(a / bx) * bx), Math.abs(c - Math.round(c / bz) * bz)); };
    const mean = [11, 19, 32][type] * (1 + hot * 0.35);

    edges.forEach((e, k) => {
      // Hàng cây thật trên vỉa hè gần, nối tiếp hàng cây vẽ trên mặt đất ở xa; có đại lộ trồng toàn anh đào
      const rosy = (me + k * 7) % 5 < 2;
      for (let s = -CELL * 0.8; s < CELL * 0.8; s += 13) {
        const px = e.mx + e.nx * (e.hw + 2.4) - e.nz * s, pz = e.mz + e.nz * (e.hw + 2.4) + e.nx * s, z = 5.4 + r() * 1.6;
        if (Math.hypot(px, pz) < lod[0] * 1.25 && edgeAt(px, pz, k) > 4 && open(px, pz) > 5 && r() < thin) b.put({ x: px, z: pz, ry: r() * 6, w: z, h: z * 0.86, d: z }, S.leaf, b.pick(rosy ? BLOOM : LEAVES), r(), 0, 2.2);
      }
      const tx = -e.nz, tz = e.nx, ry = Math.atan2(-e.nx, -e.nz), off = e.hw + setback + depth / 2;
      for (let s = -CELL; s < CELL;) {
        const px = e.mx + e.nx * off + tx * s, pz = e.mz + e.nz * off + tz * s, L = level(px, pz);
        if (L > 3) { s += 90; continue; }
        const w = [11 + r() * 15, 13 + r() * 17, 34 + r() * 30, 52 + r() * 40][L], h = L < 2 && street(px + tx * w * 0.5, pz + tz * w * 0.5) < hs + 1 ? 5 : 0;
        const ax = px + tx * w, az = pz + tz * w, lim = setback + depth / 2 - 1;
        if (h || edgeAt(px, pz, k) < lim || edgeAt(ax, az, k) < lim) { s += h || 9; continue; }
        s += w + (L < 2 ? (r() < 0.12 ? 7 : 0.25) : 10);
        const x = px + tx * w * 0.5, z = pz + tz * w * 0.5, rad = Math.hypot(w, depth) / 2;
        if (open(x, z) < rad * 0.92 || !b.free(x, z, rad * 0.8) || (L > 1 && r() > (L === 2 ? 0.86 : 0.55) * (lite ? 0.75 : 1))) continue;
        const tall = mean * (e.hw > 14 ? 1.5 : 1.2) * (0.62 + r() * 0.8), m: Mass = { x, z, ry, w: w - 0.3, h: Math.max(8, Math.round(tall / 3.3) * 3.3 + 1), d: depth };
        const style = r() < (type === 0 ? 0.55 : type === 1 ? 0.34 : 0.12) ? S.mansion : w < 15 && type < 2 ? S.zakkyo : r() < 0.18 ? S.glass : r() < 0.4 ? S.zakkyo : S.office;
        b.building(m, style, L, mean * 1.25, true);
        beacon(m);
      }
    });

    const nx = Math.ceil((CELL * 0.95) / bx), nz = Math.ceil((CELL * 0.95) / bz), lotW = [12, 15, 21][type], W = bx - hs * 2 - 1.4, D = bz - hs * 2 - 1.4, inner = setback + depth + 3;
    for (let v = -nz; v <= nz; v++) for (let u = -nx; u <= nx; u++) {
      const la = (u + 0.5) * bx, lb = (v + 0.5) * bz, X = sx + ux * la + vx * lb, Z = sz + uz * la + vz * lb, L = level(X, Z), e = edgeAt(X, Z);
      if (L > 3 || e < inner - W * 0.4) continue;
      if (L === 3) {
        if (r() > 0.3 * thin || e < inner + 14) continue;
        const w = W * (0.5 + r() * 0.45), d = D * (0.5 + r() * 0.4), rad = Math.hypot(w, d) / 2;
        if (open(X, Z) > rad && b.free(X, Z, rad)) b.building({ x: X, z: Z, ry: th, w, d, h: mean * (0.75 + r() * 0.9) }, r() < 0.4 ? S.mansion : S.office, 3, mean, false);
        continue;
      }
      if (r() < 0.035 && L < 2) { // công viên nhỏ trong phố
        for (let k = 0; k < 6; k++) { const a = la + (r() - 0.5) * W * 0.8, c = lb + (r() - 0.5) * D * 0.8, x = sx + ux * a + vx * c, z = sz + uz * a + vz * c, s = 6 + r() * 4; if (open(x, z) > 6 && edgeAt(x, z) > 9 && b.free(x, z, 4)) b.put({ x, z, ry: r() * 6, w: s, h: s, d: s }, S.leaf, r() < 0.6 ? b.pick(BLOOM) : b.pick(LEAVES), r(), 0, 1.2); }
        continue;
      }
      if (L < 2 && type < 2 && r() < 0.03 && e > inner + W * 0.6 && open(X, Z) > W * 0.6 && b.free(X, Z, W * 0.5)) { // trường học: dãy lớp và sân đất
        b.put({ x: X, z: Z, ry: th, w: W, h: 0.35, d: D }, S.prop, '#cdb48c', r());
        b.building({ x: X - vx * D * 0.34, z: Z - vz * D * 0.34, ry: th, w: W * 0.92, d: D * 0.26, h: 13 }, S.office, 1, 8, false);
        continue;
      }
      const rows = L === 2 ? 1 : 2, cd = D / rows;
      for (let q = 0; q < rows; q++) for (let a0 = -W / 2; a0 < W / 2 - 4;) {
        let cw = L === 2 ? W * (r() < 0.45 * thin ? 0.5 : 1) : lotW * (0.62 + r() ** 2 * 1.5); // lô đất rộng hẹp không đều
        if (W / 2 - a0 - cw < lotW * 0.5) cw = W / 2 - a0;
        const a = la + a0 + cw / 2, w = cw * (L === 2 ? 0.75 + r() * 0.2 : 0.86 + r() * 0.11), d = cd * (0.7 + r() * 0.24), c = lb - D / 2 + (q + 0.5) * cd + (q ? 1 : -1) * (cd - d) * 0.3;
        a0 += cw;
        const x = sx + ux * a + vx * c, z = sz + uz * a + vz * c, rad = Math.hypot(w, d) / 2;
        if (edgeAt(x, z) < inner + rad * 0.72 || open(x, z) < rad || !b.free(x, z, rad * 0.85) || r() < (L === 2 ? 0.22 : 0.06)) continue;
        const ry = th + (q ? 0 : Math.PI);
        if (type === 0 && w < 12 && L < 2 && r() < 0.55) { b.put(r() < 0.5 ? { x, z, ry, w, h: 6.6 + r() * 2.6, d } : { x, z, ry: ry + Math.PI / 2, w: d, h: 6.6 + r() * 2.6, d: w }, S.house, b.pick(HOUSE_ROOFS), r(), 9, 0, 1.05 + r() * 0.3); continue; }
        const h = Math.max(6.5, Math.round((mean * (0.4 + r() * 0.6 + r() ** 5 * 1.1)) / 3.1) * 3.1);
        b.building({ x, z, ry, w, h, d }, r() < 0.42 ? S.mansion : r() < 0.55 ? S.zakkyo : S.office, L, mean, false);
      }
    }
  }

  // 3. Cây trong công viên
  for (const { shape: s, kind } of zones) {
    if (kind !== 'park') continue;
    const [ox, oz, ex] = 'r' in s ? [s.x, s.z, s.r] : 'x0' in s ? [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, Math.max(s.x1 - s.x0, s.z1 - s.z0) / 2] : (() => { const p = 'poly' in s ? s.poly : s.pts, xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) / 2 + 20]; })();
    const away = Math.hypot(ox - cx, oz - cz), big = away > 1800 ? 1.9 : 1, n = Math.min(away > 1800 ? 110 : 260, (ex * ex) / (60 * big * big)) * thin;
    for (let i = 0; i < n; i++) {
      const x = ox + (r() * 2 - 1) * ex, z = oz + (r() * 2 - 1) * ex, k = (7 + r() * 6) * big;
      if (shapeDist(s, x, z) > -k * 0.45 || zones.some((q) => q.kind !== 'park' && shapeDist(q.shape, x, z) < k * 0.5)) continue;
      b.put({ x: x - cx, z: z - cz, ry: r() * 6, w: k, h: k * 0.85, d: k }, S.leaf, noise2(x * 0.02 + 5, z * 0.02) > 0.52 ? b.pick(BLOOM) : b.pick(LEAVES), r(), 0, k * 0.28);
    }
  }

  // 4. Công trình nổi bật, cao tốc trên cao, đốm đèn rải tới chân trời
  for (const l of landmarks) f.at(l.x, y, l.z, 0, () => l.build(f));
  express.forEach((pts, k) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, y + 13, z)), false, 'centripetal'), n = Math.ceil(curve.getLength() / 45), P = curve.getSpacedPoints(n);
    f.deck(P.map((p): [number, number, number] => [p.x, p.y, p.z]), 17, 1.9, '#bdb9b0', 0.31 + k * 0.17);
    P.forEach((p) => { if (Math.hypot(p.x - cx, p.z - cz) < 1500) f.box('#a9a59c', 3.2, 11, 3.2, p.x, y, p.z, 0, S.plain); });
  });
  for (let i = 0; i < 1500 * thin; i++) {
    const a = r() * Math.PI * 2, q = lod[2] * 0.8 + r() ** 1.4 * 7000, x = cx + Math.cos(a) * q, z = cz + Math.sin(a) * q, k = r();
    if (water.length && wet(water, isles, x, z) < 0) continue;
    f.light(k < 0.5 ? '#c98238' : k < 0.8 ? '#b39a70' : k < 0.93 ? '#8fa8c8' : '#c83a22', 3 + r() * 4, x, y + 6 + r() * 26, z, false, r() * 6, r() < 0.3 ? 1 + r() * 3 : 0);
  }

  // ——— Lưới và vật liệu ———
  const u = cityUniforms(sky, haze), group = new THREE.Group(), box = unitBox(), mat = new THREE.ShaderMaterial({ uniforms: { ...u.uniforms, uBase: { value: y } }, vertexShader: BOX_VERT, fragmentShader: FACADE });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, name: string) => { const e = new THREE.Mesh(g, m); e.name = name; e.onBeforeRender = u.sync; group.add(e); return e; };
  const C = (x: number, z: number, h = 60) => new THREE.Vector3(cx + x, y + h, cz + z);
  const sorted = (rows: number[]) => { // gần trước, để GPU bỏ qua phần bị che
    const n = rows.length / 12, key = Array.from({ length: n }, (_, i) => i).sort((p, q) => (rows[p * 12] - cx) ** 2 + (rows[p * 12 + 2] - cz) ** 2 - (rows[q * 12] - cx) ** 2 - (rows[q * 12 + 2] - cz) ** 2), out: number[] = [];
    for (const i of key) for (let k = 0; k < 12; k++) out.push(rows[i * 12 + k]);
    return out;
  };
  let triangles = 0;
  add(instances(box, sorted(b.near), C(0, 0), lod[1] * 1.05 + 120), mat, 'city-near'); triangles += (b.near.length / 12) * 10;
  if (b.house.length) { add(instances(unitBox(true), sorted(b.house), C(0, 0), lod[1] * 1.05), mat, 'city-houses'); triangles += (b.house.length / 12) * 14; }
  b.far.forEach((rows, k) => {
    if (!rows.length) return;
    const a = ((k + 0.5) / SECTORS) * Math.PI * 2, half = Math.PI / SECTORS, mid = lod[3] * 0.62, rad = Math.hypot(lod[3] * Math.cos(half) - mid, lod[3] * Math.sin(half)) + 60;
    add(instances(box, sorted(rows), C(Math.cos(a) * mid, Math.sin(a) * mid), rad), mat, `city-far-${k}`); triangles += (rows.length / 12) * 10;
  });
  for (const [rows, near] of [[b.wood, true], [b.tree, false]] as const) {
    if (!rows.length) continue;
    const shape = canopy(near);
    add(instances(shape, [...rows], C(0, 0), near ? 480 : lod[3]), mat, near ? 'city-trees-near' : 'city-trees'); triangles += (rows.length / 36) * (shape.pos.length / 3);
  }
  if (f.pos.length) { const m = add(f.geometry(), new THREE.ShaderMaterial({ uniforms: u.uniforms, vertexShader: FAR_VERT, fragmentShader: FACADE, side: THREE.DoubleSide }), 'city-landmarks'); m.geometry.computeBoundingSphere(); triangles += f.triangles; }
  const nearHalf = 1500, farHalf = 12000;
  const soil = add(groundGeometry(cx, cz), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; gl_Position.z=min(gl_Position.z,gl_Position.w*.9999996); }', fragmentShader: GROUND,
    uniforms: { ...u.uniforms, tA: { value: table(dist.a) }, tB: { value: table(dist.b) }, tNear: { value: zoneMap(all, cx, cz, nearHalf, lite ? 256 : 512) }, tFar: { value: zoneMap(all, cx, cz, farHalf, 256) }, uC: { value: new THREE.Vector2(cx, cz) }, uExt: { value: new THREE.Vector2(nearHalf, farHalf) }, uLod: { value: new THREE.Vector3(lod[0], lod[1], lod[2]) } },
  }), 'city-ground');
  soil.position.y = y; soil.layers.set(DETAIL_LAYER); soil.frustumCulled = false; triangles += 1344;
  const belt = new THREE.CylinderGeometry(100, 100, 100 * 0.24, 96, 1, true), back = add(belt, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { ...u.uniforms, uRim: { value: new THREE.Vector4(rim.fuji?.bearing ?? 0, rim.fuji?.deg ?? 0) }, uHills: { value: new THREE.Vector2(...(rim.hills ?? [230, 330])) } },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.); gl_Position.z=gl_Position.w; }', fragmentShader: RIM,
  }), 'city-rim');
  back.frustumCulled = false; back.renderOrder = -7; triangles += 192;
  group.add(noCull(new THREE.Points(f.points(), pointMaterial(haze))));
  const stats = Object.fromEntries(group.children.map((m) => { const g = (m as THREE.Mesh).geometry; return [m.name || 'lights', ((g.index?.count ?? g.attributes.position.count) / 3) * (g instanceof THREE.InstancedBufferGeometry ? g.instanceCount : 1)]; }));
  return { group, stats, triangles: Math.round(triangles), buildings: (b.near.length + b.house.length + b.far.reduce((s, l) => s + l.length, 0)) / 12, free: (x, z, rad) => open(x - cx, z - cz) > rad && b.free(x - cx, z - cz, rad) };
}

// ——— Công trình nổi bật của đường chân trời ———
/** Vành elip bo góc, đi theo chiều (sin, cos) mà FarKit.prism yêu cầu. `n` càng lớn góc càng vuông. */
export function roundRect(w: number, d: number, n = 4, seg = 36): XZ[] {
  return Array.from({ length: seg }, (_, i) => {
    const a = (i / seg) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), k = (Math.abs(s) ** n + Math.abs(c) ** n) ** (-1 / n);
    return [(s * k * w) / 2, (c * k * d) / 2];
  });
}
/** Tháp kính bo góc 325 m, đỉnh xoè như cánh hoa (kiểu Azabudai). Gốc ở chân tháp. */
export function petalTower(f: FarKit, h = 325, w = 74, d = 58) {
  const o = roundRect(w, d, 3.6, 40);
  f.prism('#aebcc4', o, [[0, 0.98], [h * 0.12, 1.02], [h * 0.55, 1.02], [h * 0.82, 0.96], [h * 0.94, 0.88], [h, 0.8]], S.glass, 0.41, (i) => -h * 0.045 * Math.abs(Math.cos((i / 40) * Math.PI * 4)) ** 1.5);
  f.box('#d5cfc4', w * 1.7, 24, d * 1.5, 0, 0, 0, 0, S.office, 0.2);
  for (const s of [-1, 1]) f.light('#ff2a1c', 3, s * w * 0.32, h + 3, 0, true, 1);
  f.light('#ff2a1c', 2.4, w * 0.5, h * 0.5, 0, true, 2.4);
}
/** Toà tháp tròn trịa 238 m kiểu Roppongi. */
export function roundTower(f: FarKit, h = 238, w = 80) {
  f.prism('#9fb0b9', roundRect(w, w * 0.92, 5, 32), [[0, 1], [h * 0.9, 1], [h * 0.9, 0.9], [h, 0.88]], S.glass, 0.63);
  f.box('#cfc8bb', w * 1.8, 30, w * 1.5, 20, 0, 0, 0.2, S.office, 0.7);
  for (const s of [-1, 1]) f.light('#ff2a1c', 3, s * w * 0.36, h + 2, s * w * 0.3, true, 0.4);
}
/** Toà thị chính hai tháp 243 m. */
export function twinTowers(f: FarKit, h = 243) {
  const c = '#cdc7bb';
  f.box(c, 108, h * 0.62, 40, 0, 0, 0, 0, S.office, 0.31);
  for (const s of [-1, 1]) {
    f.box(c, 34, h * 0.86, 34, s * 36, 0, 0, 0, S.office, 0.35);
    f.box(c, 24, h * 0.96, 24, s * 36, 0, 0, Math.PI / 4, S.office, 0.37);
    f.box(c, 12, h, 12, s * 36, 0, 0, 0, S.plain);
    f.light('#ff2a1c', 3, s * 36, h + 3, 0, true, s);
  }
}
/** Skytree 634 m nhìn từ rất xa: thân trắng thon, hai tầng ngắm cảnh, cột ăng-ten. `s` thu nhỏ khi phải đặt gần hơn thật. */
export function farSkytree(f: FarKit, s = 1) {
  const ring = (n: number): XZ[] => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * Math.PI * 2) * s, Math.cos((i / n) * Math.PI * 2) * s]);
  const body = (col: Color, l: [number, number][], n = 10) => f.prism(col, ring(n), l.map(([y, r]): [number, number] => [y * s, r]), S.lamp, 0, undefined, 0.5);
  body('#c9d6de', [[0, 32], [50, 27], [100, 23], [200, 18], [310, 15], [333, 14]], 6);
  body('#e9f0f3', [[333, 14], [342, 22], [350, 25], [358, 25], [360, 12]]); body('#c9d6de', [[358, 12], [440, 9.5]]);
  body('#e9f0f3', [[438, 11], [446, 18], [456, 19], [458, 9]]); body('#d9e3e8', [[456, 8.5], [497, 6]]); body('#eef3f5', [[497, 3.6], [618, 3.2], [619, 4.4], [634, 4.2]], 6);
  for (let y = 40; y < 330; y += 26) f.light('#7fc8ff', 11 * s, 0, y * s, 0);
  for (const [y, r] of [[352, 24], [450, 18]]) for (let i = 0; i < 6; i++) f.light('#eaf4ff', 7 * s, Math.sin(i * 1.047) * r * s, y * s, Math.cos(i * 1.047) * r * s);
  f.light('#ffffff', 12 * s, 0, 628 * s, 0); f.light('#ff2a1c', 8 * s, 0, 497 * s, 0, true);
}
/** Tháp Tokyo 333 m nhìn từ rất xa, về đêm sáng cam. */
export function farTokyoTower(f: FarKit, s = 1) {
  const sq: XZ[] = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([x, z]) => [x * s, z * s]), W = (y: number) => 40 * Math.exp(-y / 92) + 1.4, orange = '#e0492a', white = '#f3eee2';
  const seg = (col: Color, a: number, b: number, w0 = W(a), w1 = W(b), p = 0.9) => f.prism(col, sq, [[a * s, w0], [((a + b) / 2) * s, a < 125 ? W((a + b) / 2) : (w0 + w1) / 2], [b * s, w1]], S.lamp, 0, undefined, p);
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) f.rod(orange, 6 * s, [x * 40 * s, 0, z * 40 * s], [x * 25 * s, 45 * s, z * 25 * s], true, 4 * s);
  seg(orange, 44, 125); seg(white, 125, 135, 14, 14, 0.7);
  for (let i = 0; i < 7; i++) seg(i % 2 ? white : orange, 135 + i * 28.3, 135 + (i + 1) * 28.3, Math.max(1.1, W(135 + i * 28.3) * 0.9), Math.max(0.7, W(135 + (i + 1) * 28.3) * 0.9), i % 2 ? 0.6 : 0.9);
  seg(white, 221, 229, 6, 6, 0.8);
  for (const y of [20, 60, 90, 130, 170, 225]) f.light('#ff8a2e', (y < 100 ? 26 : 13) * s, 0, y * s, 0);
}
/**
 * Cầu Rainbow (rainbowBridge): cầu treo 798 m, nhịp chính 570 m, hai trụ trắng cao 126 m. Nằm dọc trục x, tim ở gốc, y = 0 là mặt nước.
 * Mỗi đầu có cầu dẫn dài `approach` mét hạ dần xuống bờ.
 */
export function rainbowBridge(f: FarKit, approach = 620) {
  const half = 285, side = 114, deck = 53, top = 126, mid = 60, w = 15, white = '#f1f0ea';
  for (const s of [-1, 1]) {
    for (const z of [-w, w]) { f.box(white, 7.5, top - 2, 6, s * half, 2, z, 0, S.plain); f.box('#c9c6bc', 16, 9, 14, s * half, -3, z, 0, S.plain); }
    for (const [y, t] of [[top - 9, 7], [84, 5], [36, 6]]) f.box(white, 6, t, w * 2, s * half, y, 0, 0, S.plain);
    f.box('#d8d3c8', 30, deck + 4, 36, s * (half + side), 0, 0, 0, S.plain);
    for (let i = 0; i < 5; i++) for (const z of [-w - 4, w + 4]) f.light('#fff4e0', 11, s * half, 18 + i * 25, z);
    f.light('#ff2a1c', 5, s * half, top + 3, 0, true, s);
  }
  // Dây cáp chính, dây treo và chuỗi đèn trên cáp
  const cable = (x: number) => { const a = Math.abs(x); return a <= half ? mid + (top - 3 - mid) * (a / half) ** 2 : top - 3 - (top - 3 - deck - 3) * ((a - half) / side); };
  const necklace = ['#fff6e6', '#9cf2c6', '#ffb3cc'];
  for (const z of [-w, w]) {
    for (let x = -half - side; x < half + side - 1; x += 28.5) f.rod(white, 1.3, [x, cable(x), z], [Math.min(x + 28.5, half + side), cable(Math.min(x + 28.5, half + side)), z]);
    for (let x = -half - side + 14.25; x < half + side; x += 14.25) { f.rod('#dcdad2', 0.4, [x, deck, z], [x, cable(x), z], false, 0.4, 3); if (z > 0) f.light(necklace[Math.floor((x + 1e4) / 47.5) % 3], 5, x, cable(x), z); }
  }
  f.deck([[-half - side, deck, 0], [-half, deck + 1, 0], [0, deck + 5, 0], [half, deck + 1, 0], [half + side, deck, 0]], 28, 2.4, white, 0.71);
  for (let i = 0; i < 14; i++) { const x = -half - side + ((i + 0.5) / 14) * 2 * (half + side); f.box('#c9cdcc', 57, 1.6, 27, x, deck - 8, 0, 0, S.plain); }
  for (let x = -half - side; x <= half + side; x += 19) f.light('#ffcf8a', 3.4, x, deck - 3, w);
  if (approach > 0) for (const s of [-1, 1]) {
    const P: [number, number, number][] = [0, 1, 2, 3, 4].map((i) => { const t = i / 4; return [s * (half + side + approach * t * (1 - t * 0.12)), deck - (deck - 14) * t * t, s * approach * 0.42 * t * t]; });
    f.deck(s > 0 ? P : [...P].reverse(), 22, 2.2, '#cfcbc1', 0.3 + s * 0.1);
    P.slice(1).forEach(([x, y, z]) => f.box('#b9b5ab', 6, y - 2, 12, x, 0, z, 0, S.plain));
  }
}

/** Đổi phương vị thật (độ, theo la bàn) và khoảng cách ra toạ độ cảnh, khi trục -Z của cảnh nhìn về phương vị `rot`. */
export const bearing = (deg: number, dist: number, rot = 0): XZ => { const a = ((deg - rot) * Math.PI) / 180; return [Math.sin(a) * dist, -Math.cos(a) * dist]; };
interface PresetOptions extends CityOptions { /** Phương vị thật mà trục -Z của cảnh đang hướng tới (0 = bắc). */ rot?: number; /** Vị trí chân tháp trong cảnh. */ at?: XZ }
function preset(o: PresetOptions, base: (P: (deg: number, dist: number) => XZ, rot: number) => CityOptions): CityOptions {
  const { rot = 0, at = [0, 0], ...rest } = o, b = base((d, l) => { const p = bearing(d, l, rot); return [p[0] + at[0], p[1] + at[1]]; }, rot);
  return { center: at, ...b, ...rest, zones: [...(rest.zones ?? []), ...(b.zones ?? [])], clusters: [...(rest.clusters ?? []), ...(b.clusters ?? [])], landmarks: [...(rest.landmarks ?? []), ...(b.landmarks ?? [])], express: rest.express ?? b.express };
}

/** Thành phố quanh Tháp Tokyo đúng phương vị thật: vịnh và cầu Rainbow phía đông nam, Roppongi phía tây, Skytree phía đông bắc, Phú Sĩ phía tây nam. */
export const towerCity = (o: PresetOptions = {}): CityOptions => preset(o, (P, rot) => {
  const at = (deg: number, dist: number) => { const [x, z] = P(deg, dist); return { x, z }; };
  return {
    urban: 0.62,
    zones: [
      { kind: 'water', shape: { poly: [P(70, 3000), P(82, 2050), P(104, 1650), P(126, 1700), P(146, 1950), P(166, 2350), P(180, 3000), P(188, 4600), P(196, 15000), P(150, 19000), P(98, 19000), P(90, 8200), P(80, 4600)] } },
      { kind: 'land', shape: { poly: [P(137, 3650), P(150, 3500), P(155, 4300), P(143, 5000), P(134, 4500)] } }, { kind: 'land', shape: { poly: [P(84, 2700), P(97, 2500), P(104, 3300), P(98, 4400), P(86, 4200)] } },
      { kind: 'park', shape: { ...at(24, 2900), r: 620 } }, { kind: 'park', shape: { ...at(292, 2700), r: 330 } }, { kind: 'park', shape: { ...at(306, 4100), r: 360 } }, { kind: 'park', shape: { ...at(247, 1350), r: 130 } }, { kind: 'park', shape: { ...at(76, 1650), r: 210 } }, { kind: 'park', shape: { ...at(315, 1500), r: 170 } },
    ],
    clusters: [
      { ...at(2, 1000), r: 300, h: 235, n: 8 }, { ...at(33, 3200), r: 540, h: 215, n: 22 }, { ...at(64, 1450), r: 250, h: 212, n: 9 }, { ...at(192, 3100), r: 520, h: 165, n: 13 }, { ...at(306, 4950), r: 480, h: 225, n: 18 },
      { ...at(278, 1550), r: 330, h: 180, n: 6 }, { ...at(91, 3400), r: 520, h: 185, n: 12 }, { ...at(145, 4200), r: 420, h: 125, n: 8 }, { ...at(118, 1450), r: 200, h: 165, n: 4 }, { ...at(330, 1300), r: 300, h: 170, n: 5 },
    ],
    landmarks: [
      { ...at(296, 520), r: 62, build: (f) => petalTower(f) }, { ...at(278, 1500), r: 80, build: (f) => roundTower(f) }, { ...at(306, 4900), r: 90, build: (f) => f.at(0, 0, 0, 0.5, () => twinTowers(f)) },
      { ...at(46, 5250), r: 40, build: (f) => farSkytree(f, 0.68) }, { ...at(140, 2950), r: 1, build: (f) => f.at(0, 0, 0, ((rot - 75) * Math.PI) / 180, () => rainbowBridge(f)) },
    ],
    express: [[P(200, 5200), P(193, 3000), P(176, 1300), P(195, 760), P(238, 640), P(276, 720), P(318, 820), P(350, 1500), P(8, 2300), P(26, 3700), P(30, 5200)], [P(276, 720), P(277, 1700), P(268, 3200), P(262, 5200)], [P(176, 1300), P(130, 1350), P(88, 1500), P(56, 2300), P(50, 4200)]],
    rim: { hills: [((228 - rot) % 360 + 360) % 360, ((335 - rot) % 360 + 360) % 360], fuji: { bearing: ((251 - rot) % 360 + 360) % 360, deg: 2.5 } },
  };
});

/** Sông Sumida thật (phương vị, khoảng cách tới Skytree), để vùng chơi có thể dùng lại hoặc bẻ theo ý mình. */
const SUMIDA: XZ[] = [[8, 5600], [352, 3300], [333, 1750], [322, 1180], [305, 920], [283, 985], [266, 1070], [250, 1290], [232, 1900], [216, 2800], [208, 4200], [200, 6500], [196, 11000]];
/** Thành phố quanh Skytree đúng phương vị thật: phố thấp Sumida, sông phía tây, Tokyo Tower và Marunouchi phía tây nam, sông Arakawa phía đông. */
export const skytreeCity = (o: PresetOptions & { /** Tim sông Sumida trong toạ độ cảnh, nếu vùng chơi đã nắn lại. */ river?: XZ[] } = {}): CityOptions => {
  const { river, ...rest } = o;
  return preset(rest, (P, rot) => {
    const at = (deg: number, dist: number) => { const [x, z] = P(deg, dist); return { x, z }; }, S0 = river ?? SUMIDA.map(([d, l]) => P(d, l));
    return {
      urban: 0.34, haze: 4000, lod: [340, 780, 2350, 5300],
      zones: [
        { kind: 'water', shape: { pts: S0, w: 150 } }, { kind: 'water', shape: { pts: [P(20, 6500), P(40, 3600), P(70, 2700), P(104, 2800), P(138, 3900), P(158, 6200), P(166, 11000)], w: 420 } },
        { kind: 'water', shape: { poly: [P(205, 8500), P(170, 8800), P(150, 20000), P(215, 20000)] } },
        { kind: 'park', shape: { ...at(287, 3300), r: 460 } }, { kind: 'park', shape: { ...at(168, 1450), r: 130 } }, { kind: 'park', shape: { ...at(230, 5000), r: 560 } }, { kind: 'park', shape: { ...at(20, 1500), r: 180 } }, { kind: 'park', shape: { ...at(195, 3300), r: 200 } },
      ],
      clusters: [{ ...at(231, 4550), r: 620, h: 210, n: 26 }, { ...at(170, 1550), r: 260, h: 150, n: 4 }, { ...at(258, 5150), r: 420, h: 205, n: 14 }, { ...at(283, 3000), r: 300, h: 120, n: 5 }, { ...at(207, 4300), r: 420, h: 185, n: 13 }, { ...at(300, 4900), r: 300, h: 190, n: 5 }],
      landmarks: [{ ...at(226, 5280), r: 40, build: (f) => f.at(0, 0, 0, 0.5, () => farTokyoTower(f, 0.72)) }],
      express: [S0.slice(1, -1).map(([x, z], i): XZ => { const a = S0[i], b = S0[i + 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x + ((b[1] - a[1]) / l) * 112, z - ((b[0] - a[0]) / l) * 112]; }), [P(215, 1900), P(180, 1750), P(140, 2100), P(118, 3600), P(110, 5200)]],
      rim: { hills: [((225 - rot) % 360 + 360) % 360, ((330 - rot) % 360 + 360) % 360], fuji: { bearing: ((249 - rot) % 360 + 360) % 360, deg: 2.3 } },
    };
  });
};

// ═══════════════════════════ 2. PHỐ Ở TẦM ĐI BỘ ═══════════════════════════

/** Chu kỳ đèn giao thông (giây), dùng chung cho đèn, xe và người đi bộ. Nhóm 0 là đường chính, nhóm 1 là đường cắt ngang. */
export const SIGNAL = { cycle: 44, green: 18, amber: 3, clear: 1 };
export type Light = 'green' | 'amber' | 'red';
/** Màu đèn cho xe của `group` lúc này. */
export function signalState(group: 0 | 1, t = shared.time.value): Light {
  const u = (t + (group ? SIGNAL.cycle / 2 : 0)) % SIGNAL.cycle;
  return u < SIGNAL.green ? 'green' : u < SIGNAL.green + SIGNAL.amber ? 'amber' : 'red';
}
/** Người đi bộ được sang đường `group` không (chỉ khi xe trên đường đó đang gặp đèn đỏ và còn đủ thời gian). */
export function walkState(group: 0 | 1, t = shared.time.value): boolean {
  const u = (t + (group ? SIGNAL.cycle / 2 : 0)) % SIGNAL.cycle;
  return u > SIGNAL.green + SIGNAL.amber + SIGNAL.clear && u < SIGNAL.cycle - 7;
}

/** Nhãn chữ hoặc hình vẽ, tất cả gom chung vào một tấm ảnh lớn. */
export interface Label {
  text?: string; sub?: string; bg?: string | null; fg?: string; vertical?: boolean; font?: 'display' | 'body'; border?: string; size?: number;
  /** Cắt vải thành mảnh như rèm noren. */ split?: number;
  /** Độ sáng ban đêm: 0 biển thường, 1 hộp đèn. */ glow?: number;
  /** Tự vẽ thay cho chữ; nhớ đặt `key` để dùng lại. */ draw?: (c: CanvasRenderingContext2D, w: number, h: number) => void; key?: string;
  /** Điểm ảnh trên mỗi mét. */ res?: number;
}
const PAGE = 2048;
interface Page { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; shelves: { y: number; h: number; x: number }[]; end: number; ops: (() => void)[]; pos: number[]; nor: number[]; uv: number[]; glow: number[] }
interface Slot { page: Page; x: number; y: number; w: number; h: number }

/** Vẽ một nhãn vào ô (0, 0, w, h). */
function drawLabel(c: CanvasRenderingContext2D, o: Label, w: number, h: number) {
  if (o.draw) { o.draw(c, w, h); return; }
  const { text = '', bg = '#f7f3ea', fg = '#1c2233', vertical = false, font = 'display', border, split = 0, size = 0.72, sub } = o, F = face(font, font === 'body' ? '800' : ''), small = face('body', '800');
  if (bg) { c.fillStyle = bg; c.fillRect(0, 0, w, h); }
  if (border) { const t = Math.min(w, h) * 0.06; c.strokeStyle = border; c.lineWidth = t; c.strokeRect(t * 0.9, t * 0.9, w - t * 1.8, h - t * 1.8); }
  c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
  const lines = text.split('\n');
  if (vertical) {
    const cw = (w * 0.94) / lines.length;
    lines.forEach((l, k) => {
      const ch = [...l], step = (h * (sub ? 0.8 : 0.92)) / ch.length, fs = Math.min(cw * size, step * 0.96), x = w * 0.97 - cw * (k + 0.5);
      ch.forEach((q, i) => write(c, F, fs, q, x, h * 0.04 + step * (i + 0.5), { turn: 'ー〜'.includes(q) }));
    });
    if (sub) write(c, small, Math.min(w * 0.3, h * 0.05), sub, w / 2, h * 0.92);
  } else {
    const lh = (h * (sub ? 0.7 : 1)) / lines.length;
    lines.forEach((l, k) => write(c, F, lh * size, l, w / 2, lh * (k + 0.53), { max: w * 0.9 }));
    if (sub) write(c, small, h * 0.2, sub, w / 2, h * 0.82);
  }
  for (let i = 1; i < split; i++) c.clearRect((w / split) * i - Math.max(1.5, w * 0.004), h * 0.16, Math.max(3, w * 0.008), h);
}

/** Vật liệu biển hiệu: một tấm ảnh, độ sáng đêm theo từng đỉnh. */
function atlasMaterial(tex: THREE.Texture) {
  const m = new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, alphaTest: 0.35, alphaToCoverage: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = shared.glow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=aGlow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow; varying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vGlow * (.07 + uGlow * .95);');
  };
  return m;
}

/** Kính và đèn tín hiệu. aPane = (u, v, hạt, loại); aLit = màu đèn bên trong. */
function glassMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = shared.glow; s.uniforms.uTime = shared.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPane; attribute vec3 aLit; varying vec4 vPane; varying vec3 vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane=aPane; vLit=aLit;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uGlow,uTime; varying vec4 vPane; varying vec3 vLit;
        // Đèn tín hiệu: 0 xanh, 1 vàng, 2 đỏ, 3 người đi, 4 người đứng
        float signalOn(float g,float c){ float u=mod(uTime+g*${(SIGNAL.cycle / 2).toFixed(1)},${SIGNAL.cycle.toFixed(1)}),G=${SIGNAL.green.toFixed(1)},A=${(SIGNAL.green + SIGNAL.amber).toFixed(1)},W=${(SIGNAL.green + SIGNAL.amber + SIGNAL.clear).toFixed(1)},E=${(SIGNAL.cycle - 4).toFixed(1)};
          if(c<.5) return step(u,G); if(c<1.5) return step(G,u)*step(u,A); if(c<2.5) return step(A,u);
          float walk=step(W,u)*step(u,E); float blink=step(E-5.,u)*step(.5,fract(u*1.6)); return c<3.5?walk*(1.-blink):1.-walk; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float kind=floor(vPane.w+.5); vec3 lamp=vec3(0.); vec2 pq=vPane.xy; float mir=0.;
        if(kind>9.5){ float g=floor((kind-10.)/10.),c=mod(kind,10.); if(c<2.5&&length(pq-.5)>.5) discard; float on=signalOn(g,c); diffuseColor.rgb*=.16+.3*on; lamp=vLit*on*(1.4+uGlow*.8); }
        else {
          mir=1.; float dn=.42+.58*smoothstep(-.1,1.,pq.y);
          if(kind<.5){ // nhà ở: rèm hai bên
            float cur=step(pq.x,.1+.22*fract(vPane.z*7.3))+step(1.-.1-.24*fract(vPane.z*3.7),pq.x); cur=min(cur,1.)*step(.25,fract(vPane.z*11.)); float fold=.8+.2*sin(pq.x*70.);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.39,.34)*fold,cur*.6); lamp=vLit*dn*mix(1.,.62*fold,cur);
          } else if(kind<1.5){ // văn phòng: đèn trần, rèm lá
            float bl=step(1.-.5*fract(vPane.z*5.1),pq.y)*step(.5,fract(vPane.z*9.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5),bl*.45*(.8+.2*step(.5,fract(pq.y*14.)))); lamp=vLit*(dn+.7*smoothstep(.06,.0,abs(pq.y-.86))); lamp*=1.-.35*bl;
          } else lamp=vLit*(.6+.5*dn); // cửa hàng: sáng đều
          lamp*=uGlow; diffuseColor.rgb*=mix(1.,.55,uGlow*step(.01,vLit.r));
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lamp;')
      .replace('#include <opaque_fragment>', `
        #ifdef USE_FOG
          float fres=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.2); outgoingLight=mix(outgoingLight,fogColor*vec3(.62,.74,.86)*(.3+.6*pq.y),mir*clamp(.16+.6*fres,0.,1.)*mix(1.,.3,uGlow));
        #endif
        #include <opaque_fragment>`);
  };
  return m;
}
const poolMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uGlow: shared.glow },
  vertexShader: 'attribute vec3 color; varying vec2 vQ; varying vec3 vC; void main(){ vQ=uv*2.-1.; vC=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform float uGlow; varying vec2 vQ; varying vec3 vC; void main(){ float r=length(vQ); float a=pow(max(1.-r,0.),1.7); gl_FragColor=vec4(vC*a*uGlow,1.); }',
});

/** Quầng sáng quanh bóng đèn; chỉ nhích ra trước nửa mét nên không lọt qua tường khi nhìn từ xa. */
const haloMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uGlow: shared.glow, uScale: shared.pointScale },
  vertexShader: 'attribute float aSize; uniform float uScale; varying float vF; void main(){ vec4 v=modelViewMatrix*vec4(position,1.); v.z+=min(aSize*.3,.7); gl_PointSize=min(aSize*uScale*projectionMatrix[1][1]*.5/max(-v.z,.1),uScale*.6); vF=smoothstep(.6,3.,-v.z); gl_Position=projectionMatrix*v; }',
  fragmentShader: 'uniform float uGlow; varying float vF; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=pow(max(1.-r,0.),2.4); gl_FragColor=vec4(vec3(1.,.36,.09)*a*uGlow*vF*.62,1.); }',
});

const LIT = { warm: '#ffb35c', soft: '#ffd49a', cool: '#dfeaff', none: '#000000' };
/** Loại kính: nhà ở có rèm, văn phòng, cửa hàng. */
export type PaneKind = 'home' | 'office' | 'shop';

/**
 * Kit mở rộng cho phố: mọi biển hiệu gộp vào một tấm ảnh, kính và đèn tín hiệu một mesh, vệt sáng đèn một mesh, dây điện một mesh.
 * Cả con phố chỉ tốn khoảng 7 lệnh vẽ. Dùng y như Kit: `const k = new StreetKit(); zakkyo(k, …); this.addKit(k)`.
 * Các hàm cũ gọi `k.sign(...)` (máy bán hàng, hòm thư, machiya…) cũng tự được gộp khi vẽ bằng StreetKit.
 */
export class StreetKit extends Kit {
  private mat = new THREE.Matrix4();
  private pages: Page[] = [];
  private slots = new Map<string, Slot>();
  private words = '';
  private pane = { pos: [] as number[], nor: [] as number[], col: [] as number[], uv: [] as number[], lit: [] as number[] };
  private pools = { pos: [] as number[], uv: [] as number[], col: [] as number[] };
  private lines: number[] = [];

  at(x: number, y: number, z: number, ry: number, fn: () => void, scale = 1) {
    const keep = this.mat.clone();
    this.mat.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(scale, scale, scale)));
    super.at(x, y, z, ry, fn, scale);
    this.mat.copy(keep);
  }
  /** Toạ độ thế giới của một điểm trong hệ trục hiện tại. */
  world(x: number, y = 0, z = 0) { return new THREE.Vector3(x, y, z).applyMatrix4(this.mat); }

  private slot(o: Label, w: number, h: number): Slot {
    const k = (o.res ?? 100) * Math.min(1, 1000 / (Math.max(w, h) * (o.res ?? 100))), pw = Math.max(16, Math.round(w * k)), ph = Math.max(16, Math.round(h * k)), key = `${o.key ?? JSON.stringify(o)}|${(pw / ph).toFixed(1)}`;
    const old = this.slots.get(key);
    if (old && old.h >= ph * 0.7) return old;
    let page = this.pages[this.pages.length - 1], shelf: Page['shelves'][number] | undefined;
    const find = () => page?.shelves.find((s) => s.h >= ph + 6 && s.h <= (ph + 6) * 1.35 && s.x + pw + 6 <= PAGE);
    shelf = find();
    if (!shelf) {
      if (!page || page.end + ph + 6 > PAGE) {
        const cv = document.createElement('canvas'); cv.width = cv.height = PAGE;
        const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
        page = { cv, tex, shelves: [], end: 0, ops: [], pos: [], nor: [], uv: [], glow: [] };
        this.pages.push(page);
      }
      shelf = { y: page.end, h: ph + 6, x: 0 }; page.end += shelf.h; page.shelves.push(shelf);
    }
    const s: Slot = { page, x: shelf.x + 3, y: shelf.y + 3, w: pw, h: ph }, c = page.cv.getContext('2d')!;
    shelf.x += pw + 6;
    const op = () => { c.save(); c.translate(s.x, s.y); c.beginPath(); c.rect(-2, -2, pw + 4, ph + 4); c.clip(); c.clearRect(-2, -2, pw + 4, ph + 4); drawLabel(c, o, pw, ph); c.restore(); };
    op();
    if (o.text || o.draw) page.ops.push(op);
    this.words += (o.text ?? '') + (o.sub ?? '');
    this.slots.set(key, s);
    return s;
  }
  /** Dán nhãn rộng w, cao h mét với tâm ở (x, y, z), mặt hướng +Z trước khi xoay. `rx = -Math.PI / 2` để nằm trên mặt đường. */
  label(o: Label, w: number, h: number, x: number, y: number, z: number, ry = 0, rx = 0) {
    const s = this.slot(o, w, h), p = s.page, m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(1, 1, 1)).premultiply(this.mat);
    const n = new THREE.Vector3(0, 0, 1).transformDirection(m), v = new THREE.Vector3();
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      v.set((a - 0.5) * w, (b - 0.5) * h, 0).applyMatrix4(m);
      p.pos.push(v.x, v.y, v.z); p.nor.push(n.x, n.y, n.z); p.uv.push((s.x + a * s.w) / PAGE, 1 - (s.y + (1 - b) * s.h) / PAGE); p.glow.push(o.glow ?? 0.5);
    }
  }
  sign(tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number, ry = 0, rx = 0) {
    const src = tex.image as HTMLCanvasElement;
    this.label({ key: `tex${tex.id}`, glow: 0.75, res: Math.min(140, src.width / w), draw: (c, a, b) => c.drawImage(src, 0, 0, a, b) }, w, h, x, y, z, ry, rx);
    tex.dispose();
  }
  /** Ô kính hướng +Z; `lit` là màu đèn trong nhà về đêm (null: tối), `power` độ sáng. */
  glassPane(w: number, h: number, x: number, y: number, z: number, o: { ry?: number; lit?: Color | null; power?: number; kind?: PaneKind | number; tint?: Color; seed?: number } = {}) {
    const { ry = 0, lit = null, power = 0.8, kind = 'home', tint = '#33424e', seed = Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + this.pane.pos.length)) } = o;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(1, 1, 1)).premultiply(this.mat), v = new THREE.Vector3(), P = this.pane;
    const n = new THREE.Vector3(0, 0, 1).transformDirection(m), c = new THREE.Color(tint), l = new THREE.Color(lit ?? '#000000').multiplyScalar(lit ? power : 0), id = typeof kind === 'number' ? kind : ['home', 'office', 'shop'].indexOf(kind);
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { v.set((a - 0.5) * w, (b - 0.5) * h, 0).applyMatrix4(m); P.pos.push(v.x, v.y, v.z); P.nor.push(n.x, n.y, n.z); P.col.push(c.r, c.g, c.b); P.uv.push(a, b, seed, id); P.lit.push(l.r, l.g, l.b); }
  }
  /** Mặt đèn tín hiệu: `code` 0 xanh, 1 vàng, 2 đỏ, 3 người đi, 4 người đứng. */
  signalFace(size: number, code: number, group: 0 | 1, x: number, y: number, z: number, h = size) {
    this.glassPane(size, h, x, y, z, { lit: ['#0fd6a0', '#ffb000', '#ff2a1a', '#12d8a0', '#ff2a1a'][code], power: 1, kind: 10 + group * 10 + code, tint: ['#1f9a78', '#c98f10', '#b8301f', '#1f9a78', '#b8301f'][code] });
  }
  /** Vũng sáng đèn trên mặt đất về đêm. */
  pool(x: number, z: number, r: number, color: Color = '#ffb35c', power = 0.5, y = 0.04) {
    const c = new THREE.Color(color).multiplyScalar(power);
    for (const [a, b] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) { const v = this.world(x + (a * 2 - 1) * r, y, z + (b * 2 - 1) * r); this.pools.pos.push(v.x, v.y, v.z); this.pools.uv.push(a, b); this.pools.col.push(c.r, c.g, c.b); }
  }
  /** Dây điện võng giữa hai điểm. */
  wire(a: [number, number, number], b: [number, number, number], sag = 0.5, seg = 9) {
    const A = this.world(...a), B = this.world(...b), P = (t: number) => { const p = A.clone().lerp(B, t); p.y -= Math.sin(t * Math.PI) * sag; return p; };
    for (let i = 0; i < seg; i++) this.lines.push(...P(i / seg).toArray(), ...P((i + 1) / seg).toArray());
  }
  /** Dải phẳng theo độ dốc: tứ giác bất kỳ, thứ tự ngược chiều kim đồng hồ nhìn từ trên. */
  flat(color: Color, p: [number, number, number][]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => p[i]), 3));
    g.computeVertexNormals();
    this.put(g, color);
  }

  finish(): THREE.Group {
    const g = super.finish(), F = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    for (const p of this.pages.splice(0)) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', F(p.pos, 3)); geo.setAttribute('normal', F(p.nor, 3)); geo.setAttribute('uv', F(p.uv, 2)); geo.setAttribute('aGlow', F(p.glow, 1));
      const m = new THREE.Mesh(geo, atlasMaterial(p.tex));
      m.receiveShadow = true; m.name = 'street-signs';
      g.add(m);
      // Vẽ lại một lần khi phông chữ đã tải đủ mặt chữ
      const fonts = [FONT.display, FONT.body].map((f, i) => document.fonts.load(`${i ? '800 ' : ''}48px ${f}`, this.words));
      void Promise.allSettled(fonts).then((r) => { if (r.some((q) => q.status === 'fulfilled' && q.value.length)) { p.ops.forEach((f) => f()); p.tex.needsUpdate = true; } p.ops.length = 0; });
    }
    this.slots.clear();
    const { pos, nor, col, uv, lit } = this.pane;
    if (pos.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', F(pos, 3)); geo.setAttribute('normal', F(nor, 3)); geo.setAttribute('color', F(col, 3)); geo.setAttribute('aPane', F(uv, 4)); geo.setAttribute('aLit', F(lit, 3));
      const m = new THREE.Mesh(geo, glassMaterial());
      m.receiveShadow = true; m.name = 'street-glass';
      g.add(m);
      this.pane = { pos: [], nor: [], col: [], uv: [], lit: [] };
    }
    if (this.pools.pos.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', F(this.pools.pos, 3)); geo.setAttribute('uv', F(this.pools.uv, 2)); geo.setAttribute('color', F(this.pools.col, 3));
      const m = new THREE.Mesh(geo, poolMaterial());
      m.renderOrder = 3; m.name = 'street-pools'; m.layers.set(DETAIL_LAYER);
      g.add(m);
      this.pools = { pos: [], uv: [], col: [] };
    }
    if (this.lamps.length) {
      const l = this.lamps.splice(0), geo = new THREE.BufferGeometry(); // tự vẽ quầng đèn, không để Region.glows vẽ thêm
      geo.setAttribute('position', F(l.flatMap((q) => q.p.toArray()), 3)); geo.setAttribute('aSize', F(l.map((q) => q.r), 1));
      const m = new THREE.Points(geo, haloMaterial());
      m.renderOrder = 4; m.name = 'street-halos';
      g.add(m);
    }
    if (this.lines.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', F(this.lines, 3));
      const m = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#2c2a33', transparent: true, opacity: 0.8 }));
      m.name = 'street-wires'; m.layers.set(DETAIL_LAYER);
      g.add(m);
      this.lines = [];
    }
    return g;
  }
}

// ——— Đồ dùng ngoài phố. Vẽ quanh gốc toạ độ, mặt trước hướng +Z ———
const STEEL = '#8d959b', STEEL_D = '#5f666c', INK = '#23201f', PIPE = '#f0eee8';
const TREE_PIT = '#6b5a48';
type PairColor = [string, string];
const SIGN_COLORS: PairColor[] = [['#d0342a', '#fff7ea'], ['#1f4f9b', '#ffffff'], ['#f2c233', '#20202a'], ['#f8f4ea', '#c42c26'], ['#1c6b50', '#fdf6e4'], ['#2a2430', '#f4c65e'], ['#f8f4ea', '#1f4f9b'], ['#e0628c', '#ffffff'], ['#f8f4ea', '#2a2430']];
const TENANTS = ['カフェ', 'ラーメン', 'カラオケ', 'うどん', 'カレー', 'すし', '焼き鳥', '居酒屋', '歯医者', '薬', '本', '花', '英会話', '中華料理', '美容室', '写真館', 'そば', 'ホテル', '不動産', 'お好み焼き', '喫茶店', '茶'];

/** Khối nhỏ 8 tam giác: nụ hoa, lá. */
const bud = (k: Kit, c: Color, r: number, x: number, y: number, z: number) => k.put(new THREE.OctahedronGeometry(r, 0), c, x, y, z, 0.4, x * 7, 0.3);
/** Thanh lan can mỏng hai mặt, 4 tam giác. */
const bar = (k: Kit, c: Color, w: number, h: number, x: number, y: number, z: number) => { for (const r of [0, Math.PI]) k.put(new THREE.PlaneGeometry(w, h), c, x, y + h / 2, z, 0, r); };
/** Đèn lồng đỏ akachōchin gọn nhẹ (khoảng 90 tam giác). */
export function akachochin(k: Kit, x: number, y: number, z: number, h = 0.5, color: Color = '#e8402a', char?: string) {
  const r = h * 0.36, p: THREE.Vector2[] = [];
  for (let i = 0; i <= 4; i++) { const t = i / 4; p.push(new THREE.Vector2(r * (0.66 + 0.34 * Math.sin(t * Math.PI)), (t - 0.5) * h)); }
  k.put(new THREE.LatheGeometry(p, 9), color, x, y, z, 0, 0, 0, 1, 1, 1, true);
  for (const s of [-1, 1]) k.box(INK, r * 1.2, h * 0.08, r * 1.2, x, y + s * h * 0.53 - h * 0.04, z);
  if (char && k instanceof StreetKit) k.label({ text: char, bg: null, fg: '#2a1512', vertical: true, glow: 0, res: 220 }, r * 1.1, h * 0.72, x, y, z + r * 1.03);
  k.lamp(x, y, z, h * 2.2);
}
/** Bảng chữ A đặt trước quán. */
export function menuBoard(k: StreetKit, text: string, chalk = true) {
  const o: Label = { key: `menu${text}${chalk}`, res: 200, glow: 0.12, draw: (c, w, h) => {
    c.fillStyle = chalk ? '#2f3b36' : '#f6efdd'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8a6040'; c.lineWidth = w * 0.09; c.strokeRect(0, 0, w, h);
    c.fillStyle = chalk ? '#fdf8ea' : '#b8352a'; c.textAlign = 'center'; c.font = `800 ${w * 0.2}px ${FONT.body}`; c.fillText(text, w / 2, h * 0.26, w * 0.8);
    c.fillStyle = chalk ? '#f3b9c8' : '#3a2c24'; c.font = `700 ${w * 0.12}px ${FONT.body}`; ['コーヒー 400', 'ケーキ 500', 'ランチ 900'].forEach((t, i) => c.fillText(chalk ? t : ['ビール 500', 'やきとり 180', 'えだまめ 300'][i], w / 2, h * (0.45 + i * 0.15), w * 0.8));
  } };
  for (const s of [1, -1]) k.at(0, 0, 0, s > 0 ? 0 : Math.PI, () => { k.boxr('#8a6040', 0.56, 0.98, 0.03, 0, 0.48, 0.17, -0.3); k.label(o, 0.54, 0.95, 0, 0.482, 0.192, 0, -0.3); });
}
/** Chồng két bia. */
export function crates(k: Kit, n = 3, seed = 0) {
  for (let i = 0; i < n; i++) k.at((i % 2) * 0.04, i * 0.31, 0, (i % 2) * 0.05, () => { const c = ['#d8a522', '#b8372c', '#2f6a9a'][(i + seed) % 3]; k.box(c, 0.46, 0.29, 0.36); k.box(new THREE.Color(c).multiplyScalar(0.6), 0.4, 0.02, 0.3, 0, 0.285, 0); });
}
/** Chậu cây cảnh trước cửa. */
export function pot(k: Kit, s = 1, flower: Color | null = null) {
  k.cyl(flower ? '#b5654a' : '#7a6f66', 0.17 * s, 0.13 * s, 0.26 * s, 0, 0, 0, 8);
  k.ball('#5d8a4c', 0.24 * s, 0, 0.45 * s, 0, 1, 1.1, 1, 0); k.ball('#74a259', 0.17 * s, 0.08 * s, 0.62 * s, 0.05 * s, 1, 1, 1, 0);
  if (flower) for (let i = 0; i < 5; i++) bud(k, flower, 0.07 * s, Math.sin(i * 2.4) * 0.2 * s, (0.5 + (i % 3) * 0.1) * s, Math.cos(i * 2.4) * 0.2 * s);
}
/** Cục nóng máy lạnh. */
export function acUnit(k: Kit, x: number, y: number, z: number, ry = 0) {
  k.at(x, y, z, ry, () => { k.box('#e3e1d8', 0.82, 0.6, 0.3); k.put(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 10), '#7d8286', -0.13, 0.3, 0.155, Math.PI / 2); k.box('#c4c2b8', 0.14, 0.5, 0.015, 0.31, 0.05, 0.152); });
}
/** Rào ống trắng dọc vỉa hè, dài `len` theo trục x. */
export function guardPipe(k: Kit, len: number, collide = true, color: Color = PIPE) {
  const n = Math.max(1, Math.round(len / 2));
  for (let i = 0; i <= n; i++) { k.box(color, 0.05, 0.8, 0.05, -len / 2 + (i * len) / n, 0, 0); }
  for (const y of [0.78, 0.42]) k.rod(color, 0.028, [-len / 2, y, 0], [len / 2, y, 0], 4);
  if (collide) k.block(len + 0.1, 0.14, 0, 0, 0.9);
}
/** Đèn đường 8 m tay vươn về +Z, hoặc cột đèn dạo thấp 3.6 m. */
export function streetLamp(k: Kit, kind: 'city' | 'post' = 'city', color: Color = '#6b5e52') {
  if (kind === 'post') {
    k.cyl(color, 0.09, 0.13, 0.5, 0, 0, 0, 8); k.cyl(color, 0.045, 0.06, 2.9, 0, 0.5, 0, 8);
    k.put(new THREE.CylinderGeometry(0.2, 0.13, 0.42, 8), '#fff0cf', 0, 3.6, 0, 0, 0, 0, 1, 1, 1, true); k.cyl(color, 0.05, 0.27, 0.16, 0, 3.8, 0, 8); k.lamp(0, 3.6, 0, 3.2);
    if (k instanceof StreetKit) k.pool(0, 0, 4.2, '#ffa64f', 0.42);
  } else {
    k.cyl(color, 0.13, 0.17, 0.9, 0, 0, 0, 8); k.cyl(color, 0.06, 0.1, 6.9, 0, 0.9, 0, 8);
    k.rod(color, 0.05, [0, 7.7, 0], [0, 8.1, 0.9], 6); k.rod(color, 0.05, [0, 8.1, 0.9], [0, 8.15, 1.8], 6);
    k.box(color, 0.3, 0.1, 0.8, 0, 8.13, 2.0); k.lit('#ffe9c4', 0.24, 0.04, 0.66, 0, 8.09, 2.0); k.lamp(0, 8.05, 2.0, 3.4);
    if (k instanceof StreetKit) k.pool(0, 2.2, 6.4, '#ffb469', 0.3);
  }
  k.block(0.3, 0.3, 0, 0, 3);
}
/** Đèn giao thông nằm ngang kiểu Nhật: xanh bên trái, vàng giữa, đỏ bên phải; tay vươn `arm` mét sang phải người lái (+X). Mặt đèn hướng +Z. */
export function trafficLight(k: StreetKit, group: 0 | 1 = 0, arm = 2.6, name?: string) {
  k.cyl('#c9ccc8', 0.09, 0.12, 5.9, 0, 0, 0, 8); k.rod('#c9ccc8', 0.05, [0, 5.55, 0], [arm, 5.72, 0], 6); k.rod('#c9ccc8', 0.03, [0, 5.0, 0], [arm * 0.5, 5.62, 0], 5);
  k.at(arm + 0.1, 5.35, 0, 0, () => {
    k.box('#d9d9d4', 1.25, 0.45, 0.2, 0, 0, 0); k.box('#2f3338', 1.17, 0.38, 0.02, 0, 0.035, 0.1);
    [-0.39, 0, 0.39].forEach((x, i) => { k.signalFace(0.3, i, group, x, 0.225, 0.118); k.put(new THREE.CylinderGeometry(0.17, 0.17, 0.22, 8, 1, true, -Math.PI / 2, Math.PI), '#3a3f44', x, 0.225, 0.2, Math.PI / 2, Math.PI, 0); });
    if (name) { k.box('#1f4f9b', 1.5, 0.42, 0.04, 0, -0.62, 0); k.label({ text: name, bg: '#1f4f9b', fg: '#ffffff', font: 'body', glow: 0.35, size: 0.6 }, 1.46, 0.38, 0, -0.41, 0.03); }
  });
  k.block(0.26, 0.26, 0, 0, 3);
}
/** Hình người trên đèn đi bộ. */
const walker = (go: boolean): Label => ({ key: `walk${go}`, res: 300, glow: 0, draw: (c, w, h) => {
  c.fillStyle = '#1c2023'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(w * 0.5, h * 0.2, w * 0.1, 0, 7); c.fill();
  c.lineWidth = w * 0.13; c.lineCap = 'round'; c.beginPath(); c.moveTo(w * 0.5, h * 0.36); c.lineTo(w * 0.5, h * 0.6);
  if (go) { c.lineTo(w * 0.3, h * 0.86); c.moveTo(w * 0.5, h * 0.6); c.lineTo(w * 0.7, h * 0.84); c.moveTo(w * 0.27, h * 0.52); c.lineTo(w * 0.5, h * 0.4); c.lineTo(w * 0.73, h * 0.55); }
  else { c.moveTo(w * 0.42, h * 0.6); c.lineTo(w * 0.42, h * 0.88); c.moveTo(w * 0.58, h * 0.6); c.lineTo(w * 0.58, h * 0.88); c.moveTo(w * 0.33, h * 0.4); c.lineTo(w * 0.33, h * 0.6); c.moveTo(w * 0.67, h * 0.4); c.lineTo(w * 0.67, h * 0.6); }
  c.stroke(); c.globalCompositeOperation = 'source-over';
} });
/** Đèn cho người đi bộ: đỏ đứng ở trên, xanh bước ở dưới. `group` là đường đang băng qua. Mặt hướng +Z. */
export function walkLight(k: StreetKit, group: 0 | 1 = 0, pole = true) {
  if (pole) { k.cyl('#c9ccc8', 0.06, 0.07, 3.6, 0, 0, 0, 8); k.block(0.2, 0.2, 0, 0, 3); }
  k.at(0, 2.75, 0.16, 0, () => {
    k.box('#d9d9d4', 0.36, 0.76, 0.18);
    ([[0.55, 4], [0.2, 3]] as const).forEach(([y, code]) => { k.signalFace(0.29, code, group, 0, y, 0.096); k.label(walker(code === 3), 0.3, 0.3, 0, y, 0.106); });
  });
  k.box('#f2c233', 0.13, 0.2, 0.1, 0, 0.95, 0.08);
}
/** Bồn cây có cụm hoa. */
export function planter(k: Kit, w = 1.6, d = 0.55, bloom: Color = '#f3a3ba') {
  k.box('#b9b1a4', w, 0.42, d); k.box(TREE_PIT, w - 0.1, 0.03, d - 0.1, 0, 0.41, 0);
  for (let i = 0; i < Math.round(w / 0.36); i++) { const x = -w / 2 + 0.24 + i * 0.36; k.ball(i % 2 ? '#5b8a4a' : '#6f9d55', 0.23, x, 0.56, (i % 3 - 1) * 0.05, 1, 0.9, 1, 0); for (let j = 0; j < 3; j++) bud(k, bloom, 0.075, x + Math.sin(i + j * 2.1) * 0.17, 0.7 + (j % 2) * 0.05, Math.cos(i * 2 + j * 2.1) * 0.17); }
  k.block(w, d, 0, 0, 0.8);
}
/** Trụ chờ xe buýt với bảng giờ. */
export function busStop(k: StreetKit, name = 'さくら公園') {
  k.cyl(STEEL, 0.05, 0.05, 2.7, 0, 0, 0, 8); k.cyl(STEEL_D, 0.28, 0.32, 0.14, 0, 0, 0, 10);
  k.put(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 16), '#2c6fb0', 0, 2.45, 0.06, Math.PI / 2); k.box('#f4f3ee', 0.56, 0.9, 0.05, 0, 1.1, 0.07);
  k.label({ text: 'バス', bg: null, fg: '#ffffff', glow: 0.5 }, 0.5, 0.26, 0, 2.45, 0.1); k.label({ text: name, bg: '#f4f3ee', fg: '#1f4f9b', font: 'body', glow: 0.4 }, 0.54, 0.2, 0, 1.86, 0.105);
  k.label({ key: 'busTable', glow: 0.3, res: 200, draw: (c, w, h) => { c.fillStyle = '#f4f3ee'; c.fillRect(0, 0, w, h); c.fillStyle = '#39404a'; c.font = `700 ${h * 0.06}px ${FONT.body}`; for (let i = 0; i < 12; i++) c.fillText(`${i + 6}  ${(i * 7) % 60}  ${(i * 7 + 20) % 60}  ${(i * 7 + 41) % 60}`, w * 0.12, h * (0.1 + i * 0.075)); } }, 0.5, 0.62, 0, 1.44, 0.105);
  k.block(0.5, 0.4, 0, 0, 2.6);
}
/** Cột điện bê tông với biến áp, đèn và dây nối; `pts` là chân các cột trong hệ trục hiện tại. */
export function cables(k: StreetKit, pts: [number, number][], o: { y?: (x: number, z: number) => number; h?: number; lamp?: boolean } = {}) {
  const { y = () => 0, h = 8.4, lamp = true } = o;
  pts.forEach(([x, z], i) => {
    const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)], a = Math.atan2(bx - ax, bz - az), g = y(x, z);
    k.at(x, g, z, a, () => {
      k.cyl('#a09b92', 0.12, 0.17, h, 0, 0, 0, 8); k.cyl('#f2c233', 0.175, 0.178, 0.9, 0, 0.6, 0, 8); for (let q = 0; q < 3; q++) k.cyl(INK, 0.179, 0.18, 0.13, 0, 0.72 + q * 0.28, 0, 8);
      k.box(STEEL_D, 1.8, 0.09, 0.09, 0, h - 0.5, 0); k.box(STEEL_D, 1.3, 0.09, 0.09, 0, h - 1.15, 0);
      for (const q of [-0.8, -0.1, 0.8]) k.cyl('#eceae4', 0.05, 0.06, 0.16, q, h - 0.41, 0, 6);
      if (i % 2 === 0) { k.cyl('#8a9196', 0.27, 0.27, 0.78, 0.44, h - 2.6, 0, 10); k.box(STEEL_D, 0.5, 0.06, 0.06, 0.2, h - 2.2, 0); }
      k.box('#7e868b', 0.34, 0.5, 0.2, -0.22, h - 3.1, 0);
      if (lamp) { k.rod(STEEL, 0.03, [0, 5.1, 0], [-1.1, 5.4, 0], 5); k.box(STEEL_D, 0.5, 0.08, 0.2, -1.25, 5.38, 0); k.lit('#f4f6ff', 0.42, 0.03, 0.15, -1.25, 5.35, 0); k.lamp(-1.25, 5.3, 0, 2.6); k.pool(-1.3, 0, 4, '#ffd2a0', 0.24); }
      k.block(0.34, 0.34, 0, 0, 5);
    });
    if (!i) return;
    const [px, pz] = pts[i - 1], g0 = y(px, pz), t = Math.atan2(x - px, z - pz), nx = Math.cos(t), nz = -Math.sin(t);
    for (const [o2, dy, sag] of [[-0.8, h - 0.25, 0.45], [-0.1, h - 0.25, 0.5], [0.8, h - 0.25, 0.42], [-0.5, h - 1.1, 0.6], [0.45, h - 1.1, 0.7], [0.05, h - 2.0, 0.9]]) k.wire([px + nx * o2, g0 + dy, pz + nz * o2], [x + nx * o2, g + dy, z + nz * o2], sag);
  });
}

// ——— Mặt tiền cửa hàng ———
export type ShopKind = 'izakaya' | 'ramen' | 'cafe' | 'florist' | 'books' | 'bakery' | 'pharmacy' | 'shutter' | 'garage';
/** Tranh trong nhà nhìn qua kính: đèn treo, kệ hàng, khách ngồi. */
function interior(kind: ShopKind, v: number, w: number, h: number): Label {
  const P: Record<string, [string, string, string[]]> = {
    izakaya: ['#8a5128', '#4a2a18', ['#d9c08a', '#6a8f5a', '#b8452f', '#e9dfc5', '#3f5f7a']], ramen: ['#a85a2c', '#4e2a1a', ['#e8d9b0', '#c23b2a', '#e8d9b0']], cafe: ['#d9b98c', '#6b4630', ['#f3ead8', '#8a5a3a', '#7ba06a', '#c9a06a']],
    florist: ['#cfd8b4', '#5a6b48', ['#e88aa8', '#f3d35c', '#ffffff', '#c86aa8', '#e8623a']], books: ['#c9a878', '#5a4030', ['#b8452f', '#3a5f8f', '#e9dfc5', '#4f7a55', '#d9a53a', '#7a4a6a']], bakery: ['#e3c08c', '#7a5030', ['#c98a4a', '#e0b070', '#a8683a']], pharmacy: ['#eef4f2', '#8fb5ac', ['#3f9f85', '#ffffff', '#e8b03a', '#d85a5a', '#5a8fd0']],
  };
  const [wall, dark, goods] = P[kind] ?? P.cafe;
  return { key: `in-${kind}-${v}-${(w / h).toFixed(1)}`, glow: 1.05, res: 110, draw: (c, W, H) => {
    const r = rng(v * 31 + kind.length * 7), g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, wall); g.addColorStop(0.75, wall); g.addColorStop(1, dark); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const u = H / 2.2, any = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)]; // u: số điểm ảnh mỗi mét
    const shelf = (y: number) => { c.fillStyle = dark; c.fillRect(0, y, W, u * 0.035); };
    if (kind === 'books') for (let y = H * 0.12; y < H * 0.95; y += u * 0.36) { shelf(y + u * 0.31); for (let x = 0; x < W; x += u * 0.055) { const k = u * (0.2 + r() * 0.09); c.fillStyle = any(goods); if (r() < 0.93) c.fillRect(x, y + u * 0.31 - k, u * (0.035 + r() * 0.02), k); } }
    else if (kind === 'pharmacy') for (let y = H * 0.16; y < H * 0.95; y += u * 0.4) { shelf(y + u * 0.33); for (let x = u * 0.05; x < W;) { const s = u * (0.12 + r() * 0.1), k = u * (0.14 + r() * 0.12); c.fillStyle = any(goods); c.fillRect(x, y + u * 0.33 - k, s, k); x += s + u * 0.02; } }
    else if (kind === 'florist') for (const y of [0.42, 0.66, 0.92]) { // ba bậc xô hoa
      shelf(H * y); for (let x = u * 0.16; x < W; x += u * (0.24 + r() * 0.08)) { const col = any(goods), top = H * y - u * 0.3; c.fillStyle = '#5f8a4c'; c.beginPath(); c.moveTo(x - u * 0.05, H * y); c.lineTo(x + u * 0.05, H * y); c.lineTo(x + u * 0.14, top); c.lineTo(x - u * 0.14, top); c.fill(); for (let q = 0; q < 8; q++) { c.fillStyle = q % 4 ? col : '#fdf6e8'; c.beginPath(); c.arc(x + (r() - 0.5) * u * 0.26, top + (r() - 0.6) * u * 0.14, u * 0.042, 0, 7); c.fill(); } c.fillStyle = '#c9ccc8'; c.fillRect(x - u * 0.075, H * y - u * 0.12, u * 0.15, u * 0.12); }
    }
    else if (kind === 'bakery') for (let j = 0; j < 4; j++) { const y = H * (0.36 + j * 0.15); shelf(y + u * 0.08); for (let x = u * 0.12; x < W; x += u * 0.2) { c.fillStyle = any(goods); c.beginPath(); c.ellipse(x, y + u * 0.03, u * 0.085, u * (0.045 + r() * 0.03), 0, 0, 7); c.fill(); } }
    else if (kind === 'cafe') {
      for (let x = u * 0.3; x < W - u * 0.4; x += u * (0.75 + r() * 0.5)) { const s = u * (0.26 + r() * 0.16); c.fillStyle = dark; c.fillRect(x, H * 0.27, s, s * 1.2); c.fillStyle = any(['#f3ead8', '#7ba06a', '#e8b8a4', '#8fb0b8']); c.fillRect(x + u * 0.03, H * 0.27 + u * 0.03, s - u * 0.06, s * 1.2 - u * 0.06); }
      c.fillStyle = dark; c.fillRect(W * 0.62, H * 0.5, W * 0.38, H * 0.24); c.fillStyle = '#c9ccc8'; c.fillRect(W * 0.7, H * 0.43, u * 0.4, u * 0.2); for (let i = 0; i < 5; i++) { c.fillStyle = '#f3ead8'; c.fillRect(W * 0.7 + u * (0.5 + i * 0.1), H * 0.46, u * 0.06, u * 0.08); }
    } else { // quán nhậu, mì: thực đơn giấy treo tường, kệ rượu
      for (let x = u * 0.08; x < W; x += u * 0.17) if (r() < 0.85) { const k = u * (0.34 + r() * 0.12); c.fillStyle = r() < 0.2 ? '#e8b04a' : '#f4ead2'; c.fillRect(x, H * 0.2, u * 0.12, k); c.fillStyle = r() < 0.25 ? '#b8352a' : '#3a2a22'; for (let q = 0; q < 4; q++) c.fillRect(x + u * 0.035, H * 0.2 + u * (0.04 + q * 0.075), u * 0.05, u * 0.045); }
      shelf(H * 0.56); for (let x = u * 0.05; x < W; x += u * 0.1) { const k = u * (0.17 + r() * 0.08); c.fillStyle = any(goods); if (r() < 0.8) { c.fillRect(x, H * 0.56 - k, u * 0.06, k); c.fillRect(x + u * 0.018, H * 0.56 - k - u * 0.05, u * 0.024, u * 0.06); } }
    }
    c.fillStyle = dark; c.fillRect(0, H * 0.72, W, H * 0.28); c.fillStyle = wall; c.globalAlpha = 0.35; c.fillRect(0, H * 0.72, W, H * 0.03); c.globalAlpha = 1;
    if (kind !== 'florist' && kind !== 'pharmacy') for (let i = 0; i < Math.max(1, W / u / 1.3); i++) { // khách ngồi quay lưng
      const x = W * ((i + 0.3 + r() * 0.4) / Math.max(1, W / u / 1.3)), s = u * 0.15; if (r() < 0.25) continue;
      c.fillStyle = ['#2f3348', '#5a3a34', '#3f4f48', '#6a5a4a'][Math.floor(r() * 4)]; c.beginPath(); c.roundRect(x - s * 1.4, H * 0.6, s * 2.8, H * 0.4, s); c.fill(); c.fillStyle = '#2a1f1c'; c.beginPath(); c.arc(x, H * 0.55, s, 0, 7); c.fill();
    }
    for (let i = 0; i < Math.max(2, W / u / 0.95); i++) { const x = W * ((i + 0.5) / Math.max(2, W / u / 0.95)), y = H * 0.13; const q = c.createRadialGradient(x, y, 0, x, y, u * 0.5); q.addColorStop(0, 'rgba(255,240,200,1)'); q.addColorStop(0.18, 'rgba(255,225,165,.85)'); q.addColorStop(1, 'rgba(255,205,130,0)'); c.fillStyle = q; c.fillRect(x - u * 0.5, 0, u, H * 0.4); }
  } };
}
/** Mái hiên vải sọc. */
function awning(k: Kit, w: number, y: number, z: number, a: Color, b: Color, out = 1.1) {
  const n = Math.max(4, Math.round(w / 0.42)), s = w / n;
  for (let i = 0; i < n; i++) { const c = i % 2 ? a : b, x = -w / 2 + s * (i + 0.5); k.boxr(c, s, 0.035, out, x, y - 0.22, z + out / 2, 0.42); k.box(c, s, 0.2, 0.025, x, y - 0.63, z + out * 0.955); }
}
/** Cửa hàng tầng trệt rộng `w`, cao khoảng 3.5 m, dựng trên mặt phẳng z = 0 hướng +Z. */
export function shopFront(k: StreetKit, kind: ShopKind, w: number, o: { name?: string; seed?: number } = {}) {
  const seed = o.seed ?? 1, r = rng(seed * 97 + 5), v = seed % 4, wood = '#5a3a2a', woodL = '#8f6242';
  const light = (z = 1.4, c: Color = '#ffa550', p = 0.55) => { k.lamp(0, 1.7, 0.5, Math.min(4, w * 0.6)); k.pool(0, z, w * 0.55, c, p * 0.62); };
  if (kind === 'izakaya' || kind === 'ramen') {
    const red = kind === 'ramen', name = o.name ?? (red ? 'ラーメン' : ['居酒屋 さくら', '居酒屋 まる', 'やきとり 一番', '酒処 はな'][v]), door = Math.min(1.7, w * 0.36), dx = w / 2 - door / 2 - 0.3, win = w - door - 0.8, wx = -w / 2 + win / 2 + 0.25;
    k.box(wood, w, 3.1, 0.1, 0, 0, 0.02); k.box(red ? '#7a2a20' : woodL, win, 0.75, 0.08, wx, 0.08, 0.1);
    k.label(interior(kind, v, win, 1.45), win, 1.45, wx, 1.56, 0.09); for (let i = 0; i <= Math.round(win / 0.34); i++) k.box(wood, 0.045, 1.45, 0.06, wx - win / 2 + (i * win) / Math.round(win / 0.34), 0.84, 0.12); for (const y of [0.82, 1.3, 2.28]) k.box(wood, win + 0.1, 0.06, 0.08, wx, y, 0.12);
    k.label(interior(kind, v + 4, door, 2), door, 2.05, dx, 1.05, 0.09); k.box(wood, 0.05, 2.1, 0.06, dx, 0, 0.12); for (const s of [-1, 1]) k.box(wood, 0.1, 2.3, 0.16, dx + (s * door) / 2, 0, 0.1);
    k.label({ text: red ? 'ラーメン' : 'さくら', bg: red ? '#c22f26' : '#2b3f6b', fg: '#fbf5e8', split: 4, glow: 0.45, size: 0.56 }, door + 0.3, 0.72, dx, 2.02, 0.36); k.rod(woodL, 0.02, [dx - door / 2 - 0.2, 2.4, 0.36], [dx + door / 2 + 0.2, 2.4, 0.36], 5);
    // Mái hiên ngói nhỏ và biển gỗ
    const n = Math.round(w / 0.3); for (let i = 0; i < n; i++) k.boxr(i % 2 ? '#46505c' : '#3a434e', w / n, 0.07, 0.95, -w / 2 + ((i + 0.5) * w) / n, 2.82, 0.5, 0.34); k.box(wood, w, 0.08, 0.08, 0, 2.6, 0.86);
    k.box(red ? '#c22f26' : woodL, w * 0.86, 0.66, 0.12, 0, 3.02, 0.24); k.label({ text: name, bg: red ? '#c22f26' : '#dcb987', fg: red ? '#fff2cf' : '#2a1a14', glow: 0.85, size: 0.7 }, w * 0.84, 0.6, 0, 3.35, 0.31);
    const m = Math.max(2, Math.floor((win + 0.3) / 0.62)); for (let i = 0; i < m; i++) akachochin(k, wx - win / 2 + ((i + 0.5) * win) / m, 2.32, 0.82, 0.44, red && i % 2 ? '#fff0d2' : '#e8402a', red ? 'らーめん' : '酒');
    k.at(-w / 2 + 0.45, 0, 0.75, 0.1, () => crates(k, 2 + Math.floor(r() * 2), v)); k.at(dx - door / 2 - 0.45, 0, 1.15, -0.25, () => menuBoard(k, red ? 'おすすめ' : 'いらっしゃい', false)); k.at(w / 2 - 0.25, 0, 0.5, 0, () => pot(k, 1.1));
    light(1.4, '#ff8a42', 0.62);
  } else if (kind === 'cafe' || kind === 'bakery') {
    const cafe = kind === 'cafe', name = o.name ?? (cafe ? ['カフェ すみれ', '喫茶 もも', 'カフェ はる', 'コーヒー つき'][v] : ['パン屋 むぎ', 'ベーカリー ほし'][v % 2]), fr = cafe ? '#33463f' : '#7a4a30', door = 1.05, dx = v % 2 ? -w / 2 + 0.9 : w / 2 - 0.9, win = w - 2.0, wx = -Math.sign(dx) * 0.62;
    k.box(fr, w, 3.2, 0.1, 0, 0, 0.02); k.box(cafe ? '#2a3a35' : '#8f5a3a', win, 0.42, 0.1, wx, 0.05, 0.1); k.label(interior(kind, v, win, 1.95), win, 1.95, wx, 1.48, 0.09);
    for (let i = 0; i <= Math.round(win / 1.1); i++) k.box(fr, 0.07, 1.98, 0.08, wx - win / 2 + (i * win) / Math.round(win / 1.1), 0.48, 0.12); for (const y of [0.46, 2.42]) k.box(fr, win + 0.1, 0.08, 0.1, wx, y, 0.12);
    k.box('#a8744a', door, 2.2, 0.08, dx, 0, 0.08); k.label(interior(kind, v + 4, 0.7, 1.4), 0.72, 1.4, dx, 1.35, 0.13); k.rod('#d8b25a', 0.02, [dx - 0.4, 0.9, 0.18], [dx - 0.4, 1.3, 0.18], 5); k.label({ text: 'OPEN', bg: '#fbf5e8', fg: '#7a4a30', glow: 0.3 }, 0.34, 0.16, dx, 1.62, 0.15);
    awning(k, w * 0.96, 3.02, 0.1, cafe ? '#f7f1e2' : '#f7f1e2', cafe ? '#3f7a63' : '#c9743c'); k.label({ text: name, bg: null, fg: '#fff3d8', font: 'body', glow: 1.1, size: 0.8 }, w * 0.7, 0.44, 0, 3.28, 0.09);
    // Bàn ghế hiên và cây
    for (const [x, q] of [[wx - win * 0.22, 0.3], [wx + win * 0.24, -0.4]]) if (w > 5) k.at(x, 0, 1.35, q, () => { k.cyl(STEEL_D, 0.03, 0.03, 0.68, 0, 0, 0, 6); k.cyl('#a8744a', 0.32, 0.32, 0.04, 0, 0.68, 0, 12); k.cyl(STEEL_D, 0.2, 0.22, 0.03, 0, 0, 0, 10); for (const s of [-1, 1]) { k.box('#6f8f80', 0.36, 0.04, 0.36, s * 0.58, 0.42, 0); k.box('#6f8f80', 0.04, 0.42, 0.36, s * 0.75, 0.44, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(STEEL_D, 0.025, 0.42, 0.025, s * 0.58 + a * 0.15, 0, b * 0.15); } k.block(1.5, 0.6, 0, 0, 0.8); });
    k.at(dx + Math.sign(dx) * -0.95, 0, 1.0, 0.2, () => menuBoard(k, cafe ? 'コーヒー' : 'パン')); k.at(dx + Math.sign(dx) * 0.62, 0, 0.45, 0, () => pot(k, 1.3)); k.at(-Math.sign(dx) * (w / 2 - 0.35), 0, 0.5, 0, () => pot(k, 1.1, '#f3a3ba')); light(1.4, '#ffb566', 0.55);
  } else if (kind === 'shutter') {
    k.box('#9aa0a2', w, 3.3, 0.06, 0, 0, 0); const n = 15; for (let i = 0; i < n; i++) k.boxr(i % 2 ? '#a9b0b2' : '#98a0a3', w - 0.4, 0.19, 0.03, 0, 0.12 + i * 0.185, 0.05, -0.12); k.box('#7f8789', w, 0.42, 0.24, 0, 2.86, 0.08); for (const s of [-1, 1]) k.box('#7f8789', 0.16, 2.9, 0.14, s * (w / 2 - 0.12), 0, 0.05);
    if (v % 2) k.label({ key: 'mural', glow: 0, res: 90, draw: (c, W, H) => { const q = rng(9); c.strokeStyle = '#6a4a44'; c.lineWidth = H * 0.05; c.beginPath(); c.moveTo(0, H * 0.8); c.quadraticCurveTo(W * 0.4, H * 0.6, W * 0.95, H * 0.25); c.stroke(); for (let i = 0; i < 90; i++) { const x = q() * W, y = H * (0.75 - (x / W) * 0.45) + (q() - 0.5) * H * 0.5, s = H * (0.03 + q() * 0.04); c.fillStyle = ['#f2a9bd', '#f8cdd8', '#e88aa8'][i % 3]; for (let j = 0; j < 5; j++) { c.beginPath(); c.arc(x + Math.cos(j * 1.257) * s, y + Math.sin(j * 1.257) * s, s * 0.7, 0, 7); c.fill(); } } } }, w - 0.7, 2.2, 0, 1.4, 0.125);
    k.label({ text: o.name ?? '本日休業', bg: '#f8f4ea', fg: '#3a2c24', vertical: true, glow: 0.05 }, 0.24, 0.8, w * 0.32, 1.7, 0.14); k.at(-w * 0.3, 0, 0.5, 0.2, () => crates(k, 2, v));
  } else if (kind === 'garage') {
    k.box('#2a2a2e', w - 0.6, 2.7, 0.04, 0, 0, 0.0); k.box('#f2c233', w - 0.6, 0.22, 0.12, 0, 2.7, 0.04); k.label({ text: '駐車場', bg: '#2c6fb0', fg: '#ffffff', glow: 0.8 }, 1.5, 0.42, 0, 3.2, 0.08);
  } else {
    const T = { florist: ['花', '#3d6b4a', '#f7f1e2'], books: ['本', '#2b3f6b', '#f7f1e2'], pharmacy: ['くすり', '#f8f8f4', '#1f8f6a'] }[kind], name = o.name ?? { florist: '花屋 はなみ', books: '本屋 つばめ', pharmacy: 'くすり' }[kind], win = w - 1.7;
    k.box(T[1], w, 3.3, 0.1, 0, 0, 0.02); k.label(interior(kind, v, win, 2.2), win, 2.25, 0.6, 1.2, 0.09); k.label(interior(kind, v + 4, 0.9, 2.2), 0.95, 2.2, -w / 2 + 0.75, 1.12, 0.09); for (let i = 0; i <= 3; i++) k.box('#c9ccc8', 0.05, 2.3, 0.06, 0.6 - win / 2 + (i * win) / 3, 0.05, 0.12);
    k.label({ text: name, bg: T[1], fg: T[2], glow: 1, size: 0.72 }, w * 0.9, 0.62, 0, 2.86, 0.1); if (kind !== 'pharmacy') awning(k, w * 0.96, 2.62, 0.1, '#f7f1e2', kind === 'florist' ? '#6f9d55' : '#3a5f8f', 0.95);
    if (kind === 'florist') for (let i = 0; i < Math.floor(w / 0.42); i++) for (let j = 0; j < 2; j++) k.at(-w / 2 + 0.35 + i * 0.42, 0, 0.95 - j * 0.42, 0, () => { const y = j * 0.26, c = ['#f3a3ba', '#f6d75f', '#fdfaf2', '#d873a6', '#ee7a4c', '#b79be0'][(i + j * 2) % 6]; k.box('#b98d5f', 0.38, y + 0.02, 0.38); k.cyl(j ? '#8a97a0' : '#c9ccc8', 0.15, 0.11, 0.28, 0, y, 0, 5); bud(k, '#5b8a4a', 0.21, 0, y + 0.34, 0); for (let q = 0; q < 5; q++) bud(k, c, 0.085, Math.sin(q * 1.9 + i) * 0.12, y + 0.46 + (q % 2) * 0.06, Math.cos(q * 1.9 + i) * 0.12); });
    if (kind === 'books') for (const s of [-0.25, 0.25]) k.at(w * s, 0, 0.8, 0, () => { k.box('#8f6242', 1.1, 0.5, 0.45); k.boxr('#a8744a', 1.1, 0.05, 0.5, 0, 0.62, 0, 0.35); for (let i = 0; i < 9; i++) k.boxr(['#b8452f', '#3a5f8f', '#e9dfc5', '#4f7a55', '#d9a53a'][i % 5], 0.09, 0.05, 0.36, -0.46 + i * 0.115, 0.68, 0.01, 0.35); });
    light(1.4, kind === 'pharmacy' ? '#e6f4ff' : '#ffc07a', 0.5);
  }
}

// ——— Nhà phố ———
export interface ZakkyoSpec {
  /** Rộng 4.5-9, sâu 7-14 m, 3-9 tầng. */ w?: number; d?: number; floors?: number; seed?: number;
  wall?: Color; front?: 'window' | 'balcony' | 'glass'; shop?: ShopKind; name?: string;
  /** Tên khách thuê trên cột biển, từ dưới lên; mặc định chọn ngẫu nhiên. `[]` để không có cột. */ signs?: string[];
  /** Cột biển nằm bên nào của mặt tiền. */ side?: -1 | 1;
  /** Biển lớn trên mái. */ board?: string; collide?: boolean;
}
const TILE_WALLS = ['#d8cfc0', '#b9b2a6', '#e6dfd0', '#a99684', '#c5b39a', '#9da3a4', '#c98f72', '#8d5f4e', '#dcd6cc', '#7d8488'];
const G_H = 3.75, F_H = 3.15;

/** Bồn nước mái nhà trên chân thép. */
export function roofTank(k: Kit, s = 1) {
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(STEEL_D, 0.08, 0.9 * s, 0.08, a * 0.7 * s, 0, b * 0.6 * s);
  k.box(STEEL_D, 1.7 * s, 0.08, 1.5 * s, 0, 0.86 * s, 0); k.box('#e9e4d4', 1.6 * s, 1.35 * s, 1.4 * s, 0, 0.94 * s, 0);
  for (const y of [1.35, 1.82]) k.box('#cfc9b8', 1.64 * s, 0.05, 1.44 * s, 0, y * s, 0); k.box('#cfc9b8', 0.05, 1.36 * s, 1.44 * s, 0, 0.94 * s, 0); k.cyl('#cfc9b8', 0.22, 0.22, 0.12, 0.3, 2.29 * s, 0, 8);
}
/** Nhà zakkyo mảnh: tầng trệt là quán, bên trên cho thuê, cột biển hiệu dọc chồng tầng. Mặt tiền hướng +Z, tâm chân nhà ở gốc. Trả về chiều cao. */
export function zakkyo(k: StreetKit, o: ZakkyoSpec = {}): number {
  const seed = o.seed ?? 1, r = rng(seed * 7919 + 3), pick = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  const w = o.w ?? 5 + r() * 3, d = o.d ?? 10, n = o.floors ?? 4 + Math.floor(r() * 4), f = d / 2, H = G_H + (n - 1) * F_H + 0.5, wall = o.wall ?? pick(TILE_WALLS), front = o.front ?? pick(['window', 'window', 'balcony', 'glass'] as const), side = o.side ?? (r() < 0.5 ? -1 : 1);
  const shade = new THREE.Color(wall).multiplyScalar(0.82), trim = new THREE.Color(wall).lerp(new THREE.Color('#ffffff'), 0.35), signs = o.signs ?? (() => { const own: Partial<Record<ShopKind, string[]>> = { ramen: ['ラーメン'], cafe: ['カフェ', '喫茶店'], izakaya: ['居酒屋', '焼き鳥'], books: ['本'], florist: ['花'], pharmacy: ['薬'] }, l = TENANTS.filter((t) => !own[o.shop ?? 'garage']?.includes(t)); return Array.from({ length: Math.min(n - 1, 5) }, () => l.splice(Math.floor(r() * l.length), 1)[0]); })(), lit = (p: number) => (r() < p ? pick([LIT.warm, LIT.soft, LIT.soft, LIT.cool]) : null);
  k.box(wall, w, H, d);
  k.box(shade, w + 0.06, 0.35, d + 0.06, 0, 0, 0);
  shopFrontAt(k, o.shop ?? pick(['izakaya', 'ramen', 'cafe', 'books', 'bakery', 'shutter', 'florist'] as const), w - 0.3, f, { name: o.name, seed });
  const sw = signs.length ? 1.15 : 0, fx = (-side * sw) / 2, fw = w - sw - 0.4, coolers: [number, number, number][] = [], banded = new Set<number>();
  for (let i = 1; i < n; i++) {
    const y = G_H + (i - 1) * F_H;
    if (front === 'balcony') {
      k.box(trim, w - 0.1, 0.16, 1.0, 0, y - 0.1, f + 0.45); k.box(i % 2 ? trim : wall, w - 0.1, 0.95, 0.09, 0, y + 0.05, f + 0.92); k.box(STEEL, w - 0.1, 0.05, 0.13, 0, y + 1.0, f + 0.92);
      for (const s of [-1, 1]) k.box(wall, 0.1, F_H, 0.98, s * (w / 2 - 0.05), y - 0.1, f + 0.45);
      const m = Math.max(1, Math.round((w - 0.6) / 2.3)); for (let j = 0; j < m; j++) { const x = -w / 2 + 0.3 + ((j + 0.5) * (w - 0.6)) / m, ww = (w - 0.6) / m - 0.35; k.box('#c9ccc8', ww + 0.1, 2.2, 0.05, x, y + 0.02, f); k.glassPane(ww, 2.05, x, y + 1.12, f + 0.04, { lit: lit(0.5) }); k.box('#c9ccc8', 0.06, 2.1, 0.05, x, y + 0.05, f + 0.05); }
      acUnit(k, (w / 2 - 0.6) * side, y + 0.06, f + 0.6);
      if (r() < 0.35) { k.rod(STEEL, 0.015, [-w * 0.3, y + 2.1, f + 0.7], [w * 0.15, y + 2.1, f + 0.7], 4); for (let j = 0; j < 4; j++) k.box(pick(['#f7f3ea', '#8fb0d0', '#f3c6cf', '#e9dfb5']), 0.42, 0.6, 0.02, -w * 0.26 + j * 0.52, y + 1.48, f + 0.7); }
    } else if (front === 'glass') {
      k.box('#59646b', w - sw - 0.2, F_H - 0.35, 0.08, fx, y + 0.1, f + 0.0); const m = Math.max(2, Math.round(fw / 1.25)), on = lit(0.7);
      for (let j = 0; j < m; j++) k.glassPane(fw / m - 0.09, F_H - 0.62, fx - fw / 2 + ((j + 0.5) * fw) / m, y + F_H / 2 - 0.05, f + 0.06, { lit: on, kind: 'office', tint: '#2f4653' });
      k.box(trim, w - 0.05, 0.3, 0.14, 0, y - 0.2, f + 0.03);
    } else {
      const m = Math.max(1, Math.round(fw / 1.9)), ww = Math.min(1.7, fw / m - 0.45);
      for (let j = 0; j < m; j++) { const x = fx - fw / 2 + ((j + 0.5) * fw) / m; k.box('#c4c7c3', ww + 0.12, 1.52, 0.07, x, y + 0.86, f); k.glassPane(ww, 1.4, x, y + 1.62, f + 0.045, { lit: lit(0.55), kind: r() < 0.5 ? 'office' : 'home' }); k.box('#c4c7c3', 0.05, 1.42, 0.06, x, y + 0.9, f + 0.03); k.box(trim, ww + 0.3, 0.08, 0.2, x, y + 0.78, f + 0.05); }
      k.box(shade, w + 0.02, 0.07, d + 0.02, 0, y - 0.12, 0);
      if (r() < 0.5) coolers.push([i - 1, fx + fw * (r() - 0.5) * 0.6, y + 0.1]);
    }
    // Cửa sổ con và ống nước hai bên hông
    for (const s of [-1, 1]) if (r() < 0.7) { const z = -f + 1.5 + r() * (d - 3); k.at(s * (w / 2 + 0.005), y + 1.5, z, (s * Math.PI) / 2, () => { k.box('#c4c7c3', 0.95, 0.95, 0.05, 0, -0.48, 0); k.glassPane(0.82, 0.82, 0, 0, 0.035, { lit: lit(0.3) }); }); if (r() < 0.5) acUnit(k, s * (w / 2 + 0.18), y + 0.4, z + 1.4, (s * Math.PI) / 2); }
  }
  for (const s of [-1, 1]) k.rod(shade, 0.05, [s * (w / 2 + 0.08), 0, f - 0.6], [s * (w / 2 + 0.08), H, f - 0.6], 5);
  // Cột biển hiệu: mỗi tầng một hộp đèn hai mặt, vươn ra khỏi mặt tiền
  if (signs.length) {
    const x = side * (w / 2 - 0.2), z = f + (front === 'balcony' ? 1.6 : 0.95), top = G_H + signs.length * F_H * 0.72;
    k.box(STEEL_D, 0.1, top - G_H + 0.5, 0.1, x, G_H - 0.55, z - 0.62); for (const y of [G_H + 0.2, top - 0.5]) k.box(STEEL_D, 0.08, 0.08, z - f - 0.5, x, y, (z + f) / 2 - 0.3);
    signs.forEach((t, i) => {
      const [bg, fg] = pick(SIGN_COLORS), h = F_H * 0.72 - 0.08, y = G_H - 0.45 + i * F_H * 0.72 + h / 2;
      k.box(INK, 0.2, h, 1.12, x, y - h / 2, z);
      for (const s of [-1, 1]) k.label({ text: t, sub: `${i + 2}F`, bg, fg, vertical: true, glow: 1.15, res: 110 }, 1.02, h - 0.08, x + s * 0.106, y, z, (s * Math.PI) / 2);
      if (front !== 'balcony' && r() < 0.65) { const [b2, f2] = pick(SIGN_COLORS), yy = G_H + i * F_H - 0.02; banded.add(i); k.box(INK, fw * 0.8, 0.52, 0.08, fx, yy + 0.02, f + 0.06); k.label({ text: t, bg: b2, fg: f2, glow: 1, res: 90 }, fw * 0.8 - 0.06, 0.46, fx, yy + 0.28, f + 0.11); }
    });
    k.lamp(x, (G_H + top) / 2, z, 3.4);
  }
  for (const [i, x, y] of coolers) if (!banded.has(i)) acUnit(k, x, y, f + 0.2); // tầng có biển ngang thì không treo cục nóng, kẻo che mất chữ
  // Mái: lan can, buồng thang, bồn nước, máy lạnh, ăng-ten
  for (const s of [-1, 1]) { k.box(trim, w + 0.1, 0.9, 0.14, 0, H - 0.05, s * f); k.box(trim, 0.14, 0.9, d, (s * w) / 2, H - 0.05, 0); }
  k.box(shade, Math.min(2.4, w * 0.45), 2.4, 2.6, -side * w * 0.2, H, -f + 1.8); if (r() < 0.75) k.at(side * w * 0.2, H, -f + 1.6, 0, () => roofTank(k, 0.9));
  for (let i = 0; i < 2; i++) acUnit(k, -w * 0.2 + i * 1.1, H, f - 1.6); k.rod(STEEL, 0.02, [w * 0.3, H, 0], [w * 0.3, H + 3.2, 0], 4); for (let i = 0; i < 4; i++) k.rod(STEEL, 0.012, [w * 0.3 - 0.5 + i * 0.04, H + 2.4 + i * 0.22, 0], [w * 0.3 + 0.5 - i * 0.04, H + 2.4 + i * 0.22, 0], 4);
  if (o.board) { const [bg, fg] = pick(SIGN_COLORS), bw = w * 0.94; for (const s of [-1, 0, 1]) k.box(STEEL_D, 0.1, 1.2, 0.1, s * bw * 0.42, H + 0.4, f - 0.5); k.box(INK, bw, 2.4, 0.22, 0, H + 1.1, f - 0.4); k.label({ text: o.board, bg, fg, glow: 1.2, res: 80 }, bw - 0.1, 2.3, 0, H + 2.3, f - 0.28); }
  if (o.collide !== false) k.block(w + 0.1, d + 0.1, 0, 0, H);
  return H;
}
const shopFrontAt = (k: StreetKit, kind: ShopKind, w: number, z: number, o: { name?: string; seed?: number }) => k.at(0, 0, z, 0, () => shopFront(k, kind, w, o));

/** Toà văn phòng nhỏ 8-14 tầng, cửa sổ băng ngang, sảnh kính. Mặt tiền +Z. Trả về chiều cao. */
export function towerBlock(k: StreetKit, o: { w?: number; d?: number; floors?: number; seed?: number; wall?: Color; name?: string } = {}): number {
  const { w = 16, d = 13, floors = 11, seed = 1, wall = '#cfc9be', name } = o, r = rng(seed * 331 + 9), fh = 3.6, base = 4.8, H = base + (floors - 1) * fh + 1, trim = new THREE.Color(wall).lerp(new THREE.Color('#fff'), 0.3), dark = new THREE.Color(wall).multiplyScalar(0.55);
  k.box(dark, w - 0.5, H, d - 0.5);
  for (let i = 0; i < floors - 1; i++) {
    const y = base + i * fh; k.box(i % 2 ? wall : trim, w, 1.25, d, 0, y - 0.3, 0);
    for (const [ry, L, D] of [[0, w, d], [Math.PI / 2, d, w], [Math.PI, w, d], [-Math.PI / 2, d, w]] as const) {
      const n = Math.round(L / 3.1); let on: Color | null = null;
      k.at(0, 0, 0, ry, () => { for (let j = 0; j < n; j++) { if (j % 2 === 0) on = r() < 0.58 ? (r() < 0.7 ? '#fff0d2' : '#dfeaff') : null; const x = -L / 2 + ((j + 0.5) * L) / n; k.glassPane(L / n - 0.16, fh - 1.3, x, y + 0.95 + (fh - 1.25) / 2, D / 2 - 0.2, { lit: on, kind: 'office', tint: '#34505f', power: 0.9 }); } });
    }
  }
  for (let j = 0; j <= Math.round(w / 3.1); j++) for (const s of [-1, 1]) k.box(trim, 0.2, H - base, 0.34, -w / 2 + (j * w) / Math.round(w / 3.1), base - 0.3, s * (d / 2 - 0.08));
  k.box(trim, w + 0.1, 1.1, d + 0.1, 0, H - 0.9, 0); k.box(dark, w * 0.4, 3, d * 0.5, 0, H, -d * 0.1); k.at(-w * 0.32, H, d * 0.2, 0, () => roofTank(k, 1.1)); for (let i = 0; i < 4; i++) acUnit(k, w * 0.12 + i * 1.1, H + 0.2, d * 0.3);
  // Sảnh
  for (const s of [-1, 1]) { k.box(wall, w * 0.27, base - 0.6, 0.3, s * w * 0.365, 0, d / 2 - 0.2); k.glassPane(w * 0.2, 2.6, s * w * 0.365, 1.9, d / 2 - 0.03, { lit: LIT.soft, kind: 'shop', tint: '#4a5a62' }); }
  k.label(interior('cafe', 2, w * 0.44, 3.4), w * 0.44, 3.4, 0, 1.75, d / 2 - 0.18); for (let i = 0; i <= 4; i++) k.box('#c9ccc8', 0.07, 3.5, 0.1, -w * 0.22 + i * w * 0.11, 0, d / 2 - 0.14); k.box(trim, w * 0.5, 0.25, 2.0, 0, 3.6, d / 2 + 0.7); k.lit('#fff0d2', w * 0.44, 0.04, 1.5, 0, 3.57, d / 2 + 0.7);
  if (name) k.label({ text: name, bg: null, fg: '#3a3f46', font: 'body', glow: 0.5 }, w * 0.42, 0.6, 0, 4.25, d / 2 + 0.06);
  k.lamp(0, 2.6, d / 2 + 0.6, 4); k.pool(0, d / 2 + 2, w * 0.4, '#ffd49a', 0.5); k.block(w, d, 0, 0, H);
  for (const s of [-1, 1]) k.at(s * w * 0.36, 0, d / 2 + 0.55, 0, () => planter(k, w * 0.24, 0.6));
  return H;
}
/** Chung cư gạch đỏ 4-7 tầng: ban công trắng, lối vào có mái, chỗ để xe đạp, hàng cây bụi. Mặt tiền +Z. */
export function brickApartment(k: StreetKit, o: { w?: number; d?: number; floors?: number; seed?: number; brick?: Color; name?: string } = {}): number {
  const { w = 17, d = 10, floors = 5, seed = 1, brick = '#a35f48', name = 'さくらハイツ' } = o, r = rng(seed * 211 + 1), fh = 2.95, H = floors * fh + 0.6, f = d / 2, bays = Math.round(w / 5.4), bw = w / bays, dark = new THREE.Color(brick).multiplyScalar(0.8), light = new THREE.Color(brick).lerp(new THREE.Color('#e9d5c0'), 0.22);
  k.box(brick, w, H, d);
  for (let y = 0.5; y < H; y += fh / 2) k.box(Math.round(y * 2) % 2 ? dark : light, w + 0.03, 0.09, d + 0.03, 0, y, 0);
  for (let i = 0; i < floors; i++) for (let j = 0; j < bays; j++) {
    const x = -w / 2 + (j + 0.5) * bw, y = i * fh + 0.35;
    if (i === 0 && j === Math.floor(bays / 2)) continue; // lối vào
    k.box('#efe9dc', bw - 0.5, 0.15, 1.15, x, y - 0.15, f + 0.55); for (let q = 0; q <= Math.round((bw - 0.6) / 0.18); q++) bar(k, '#f4f1ea', 0.045, 0.95, x - (bw - 0.6) / 2 + q * 0.18, y, f + 1.08); k.box('#f4f1ea', bw - 0.5, 0.06, 0.08, x, y + 0.95, f + 1.08); for (const s of [-1, 1]) k.box('#efe9dc', 0.08, 1.0, 1.1, x + s * (bw / 2 - 0.29), y, f + 0.55);
    const on = r() < 0.55 ? (r() < 0.6 ? LIT.warm : LIT.soft) : null; k.box('#f4f1ea', bw - 1.2, 2.2, 0.08, x, y, f); for (const s of [-1, 1]) k.glassPane((bw - 1.4) / 2 - 0.05, 2.05, x + (s * (bw - 1.4)) / 4, y + 1.08, f + 0.05, { lit: on });
    acUnit(k, x + bw * 0.3, y, f + 0.5); if (r() < 0.4) { k.rod(STEEL, 0.014, [x - bw * 0.3, y + 1.85, f + 0.8], [x + bw * 0.1, y + 1.85, f + 0.8], 4); for (let q = 0; q < 3; q++) k.box(['#f7f3ea', '#9db8d6', '#f3c6cf', '#d8e0b8'][Math.floor(r() * 4)], 0.44, 0.62, 0.02, x - bw * 0.26 + q * 0.55, y + 1.22, f + 0.8); }
    if (r() < 0.4) k.at(x - bw * 0.36, y, f + 0.75, 0, () => pot(k, 0.7, '#f3a3ba'));
  }
  for (const s of [-1, 1]) for (let i = 0; i < floors; i++) k.at(s * (w / 2 + 0.01), i * fh + 1.9, 0.5, (s * Math.PI) / 2, () => { k.box('#f4f1ea', 1.0, 1.1, 0.05, 0, -0.55, 0); k.glassPane(0.86, 0.96, 0, 0, 0.035, { lit: r() < 0.4 ? LIT.warm : null }); });
  const ex = -w / 2 + (Math.floor(bays / 2) + 0.5) * bw; // lối vào
  k.box('#4a3a34', bw - 1.4, 2.5, 0.1, ex, 0, f); k.label(interior('bakery', 3, 1.6, 2.2), 1.5, 2.1, ex, 1.1, f + 0.07); k.box('#f4f1ea', bw - 1, 0.18, 1.7, ex, 2.6, f + 0.8); for (const s of [-1, 1]) k.box('#f4f1ea', 0.18, 2.6, 0.18, ex + s * (bw / 2 - 0.75), 0, f + 1.45); k.label({ text: name, bg: null, fg: '#f7efe0', font: 'body', glow: 0.7 }, 2.4, 0.4, ex, 2.98, f + 0.08); k.lit('#ffe2b0', 0.4, 0.06, 0.4, ex, 2.54, f + 0.8); k.lamp(ex, 2.4, f + 0.8, 2.6); k.pool(ex, f + 1.6, 3, '#ffb35c', 0.5);
  k.box('#e9e1d2', w + 0.4, 0.3, d + 0.4, 0, H, 0); for (const s of [-1, 1]) { k.box(dark, w + 0.2, 0.7, 0.16, 0, H + 0.3, s * (f + 0.1)); k.box(dark, 0.16, 0.7, d, s * (w / 2 + 0.1), H + 0.3, 0); } k.at(w * 0.25, H + 0.3, -1, 0, () => roofTank(k)); k.box(brick, 2.8, 2.5, 3, -w * 0.2, H + 0.3, -1.6);
  for (const s of [-1, 1]) { const L = w / 2 - bw / 2 - 0.2; if (L > 1) for (let i = 0; i < Math.floor(L / 0.7); i++) k.ball(i % 2 ? '#5b8a4a' : '#6f9d55', 0.42, ex + s * (bw / 2 + 0.4 + i * 0.7), 0.32, f + 1.75, 1, 0.9, 0.8, 0); }
  k.block(w + 0.2, d + 2.6, 0, 0, H);
  return H;
}

// ——— Đường phố ———
export interface RoadSpec {
  /** Chiều dài dọc trục z, tâm ở gốc. */ len: number;
  /** Bề rộng mặt đường (hai làn mỗi làn 3 m là 6.4). */ width?: number;
  /** Bề rộng vỉa hè [bên x âm, bên x dương]; 0 để bỏ. */ walk?: [number, number];
  /** Độ cao theo z, cho đường dốc nhẹ. */ grade?: (z: number) => number;
  /** Tâm z các vạch sang đường. */ zebra?: number[];
  /** Có đèn giao thông ở vạch sang đường. */ signals?: boolean;
  /** Ngã ba: khoảng trống trên vỉa hè cho phố nhỏ nhập vào. */ gaps?: { z: number; w: number; side: -1 | 1 }[];
  guard?: boolean; lamps?: number; tactile?: boolean;
  /** Khoảng cách ô trồng cây; toạ độ trả về trong `trees` để trồng bằng Flora. */ trees?: number;
  /** Vạch giữa: vàng liền, trắng đứt hay không có. */ centre?: 'yellow' | 'dash' | 'none';
  planters?: boolean; name?: string; seed?: number;
}
export interface RoadPlan {
  /** Tim hai làn, theo chiều xe chạy (xe đi bên trái): `up` chạy về -z, `down` chạy về +z của đường. Toạ độ thế giới. */
  up: XZ[]; down: XZ[];
  /** Tim hai vỉa hè [bên x âm, bên x dương]. */ walks: [XZ[], XZ[]];
  trees: { x: number; z: number; y: number }[];
  /** Hai đầu vạch sang đường và chỗ xe phải dừng trên làn up, down. */ crossings: { a: XZ; b: XZ; stopUp: XZ; stopDown: XZ }[];
  /** Độ cao mặt đường hoặc vỉa hè tại (x, z) thế giới; null nếu ở ngoài con đường. */
  lift: (x: number, z: number) => number | null;
}
/** Gom các mảnh phẳng cùng lúc cho nhẹ. */
class Sheet {
  private pos: number[] = []; private col: number[] = [];
  constructor(private g: (z: number) => number) {}
  add(c: THREE.Color, x0: number, x1: number, z0: number, z1: number, y: number) { const a = this.g(z0) + y, b = this.g(z1) + y; for (const [x, h, z] of [[x0, b, z1], [x1, b, z1], [x1, a, z0], [x0, b, z1], [x1, a, z0], [x0, a, z0]]) { this.pos.push(x, h, z); this.col.push(c.r, c.g, c.b); } }
  /** Mặt đứng dọc theo z, quay về phía `s` của trục x. */
  wall(c: THREE.Color, x: number, z0: number, z1: number, y0: number, y1: number, s: number) { const a = this.g(z0), b = this.g(z1), q = s > 0 ? [[z1, b], [z0, a]] : [[z0, a], [z1, b]]; for (const [z, h] of [[q[0][0], q[0][1] + y0], [q[1][0], q[1][1] + y0], [q[1][0], q[1][1] + y1], [q[0][0], q[0][1] + y0], [q[1][0], q[1][1] + y1], [q[0][0], q[0][1] + y1]]) { this.pos.push(x, h, z); this.col.push(c.r, c.g, c.b); } }
  /** Mặt đứng ngang theo x, quay về phía `s` của trục z. */
  wallX(c: THREE.Color, x0: number, x1: number, z: number, y0: number, y1: number, s: number) { const h = this.g(z), [a, b] = s > 0 ? [x0, x1] : [x1, x0]; for (const [x, y] of [[a, y0], [b, y0], [b, y1], [a, y0], [b, y1], [a, y1]]) { this.pos.push(x, h + y, z); this.col.push(c.r, c.g, c.b); } }
  put(k: Kit) { if (!this.pos.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.computeVertexNormals(); k.put(g, null); }
}
const ROAD_Y = 0.04, KERB = 0.15, KERB_W = 0.18;
const PAINT = new THREE.Color('#efebdd'), YELLOW = new THREE.Color('#e6b422');

/** Nắp cống có hoa anh đào, đường kính 0.62 m. */
export function manhole(k: StreetKit, y = ROAD_Y + 0.022) {
  k.label({ key: 'manhole', bg: null, glow: 0, res: 220, draw: (c, w) => {
    const R = w / 2, ring = (r: number, f: string) => { c.fillStyle = f; c.beginPath(); c.arc(R, R, r, 0, 7); c.fill(); };
    ring(R * 0.98, '#6b6a68'); ring(R * 0.9, '#4a4a4c'); ring(R * 0.84, '#777572');
    for (let j = 0; j < 6; j++) { const x = R + (j ? Math.cos(j * 1.257) * R * 0.52 : 0), z = R + (j ? Math.sin(j * 1.257) * R * 0.52 : 0), s = R * (j ? 0.15 : 0.2); c.fillStyle = '#c98f9d'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(x + Math.cos(i * 1.257 + j) * s * 0.75, z + Math.sin(i * 1.257 + j) * s * 0.75, s * 0.52, 0, 7); c.fill(); } }
  } }, 0.62, 0.62, 0, y, 0, 0, -Math.PI / 2);
}
/** Vạch dừng, chữ 止まれ và biển tam giác đỏ ở đầu ngõ. Xe đi về phía -Z trên làn rộng `lane`, vạch dừng ở z = 0. */
export function stopMark(k: StreetKit, lane = 2.6, sign = true) {
  k.box(PAINT, lane, 0.012, 0.45, 0, ROAD_Y + 0.012, 0);
  k.label({ text: '止まれ', bg: null, fg: '#efebdd', vertical: true, font: 'body', glow: 0, size: 1.25, res: 70 }, 1.7, 6, 0, ROAD_Y + 0.024, 3.9, 0, -Math.PI / 2);
  if (sign) k.at(-lane / 2 - 0.45, 0, -0.1, 0, () => {
    k.cyl('#c9ccc8', 0.035, 0.035, 2.75, 0, 0, 0, 6);
    k.label({ key: 'tomare', res: 260, glow: 0.35, draw: (c, w, h) => { const tri = (m: number, f: string) => { c.fillStyle = f; c.strokeStyle = f; c.lineJoin = 'round'; c.lineWidth = w * 0.08; c.beginPath(); c.moveTo(w * (0.08 + m), h * (0.08 + m * 0.6)); c.lineTo(w * (0.92 - m), h * (0.08 + m * 0.6)); c.lineTo(w / 2, h * (0.92 - m * 1.25)); c.closePath(); c.fill(); c.stroke(); }; tri(0, '#f7f4ec'); tri(0.045, '#c4262e'); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = `800 ${h * 0.25}px ${FONT.body}`; c.fillText('止まれ', w / 2, h * 0.4); } }, 0.8, 0.72, 0, 2.35, 0.055);
    k.label({ key: 'tomareBack', res: 60, glow: 0, draw: (c, w, h) => { c.fillStyle = c.strokeStyle = '#aeb4b6'; c.lineJoin = 'round'; c.lineWidth = w * 0.08; c.beginPath(); c.moveTo(w * 0.08, h * 0.08); c.lineTo(w * 0.92, h * 0.08); c.lineTo(w / 2, h * 0.92); c.closePath(); c.fill(); c.stroke(); } }, 0.8, 0.72, 0, 2.35, 0.03, Math.PI);
    k.block(0.16, 0.16, 0, 0, 2.6);
  });
}
/**
 * Đường phố dọc trục z: mặt nhựa, bó vỉa, vỉa hè lát gạch, dải gạch nổi vàng, vạch sang đường kèm đèn, rào ống, đèn đường, ô cây.
 * Xe đi bên trái. Mặt nhựa cao hơn gốc 4 cm, vỉa hè cao thêm 15 cm và hạ thấp ở chỗ sang đường.
 */
export function road(k: StreetKit, o: RoadSpec): RoadPlan {
  const { len, width = 6.4, walk = [3, 3], grade = () => 0, zebra = [], signals = true, gaps = [], guard = true, lamps = 30, tactile = true, trees = 0, centre = zebra.length ? 'yellow' : 'dash', planters = false, name, seed = 1 } = o;
  const r = rng(seed * 401 + 7), hw = width / 2, half = len / 2, s = new Sheet((z) => grade(z)), C = (h: string, t = 0) => new THREE.Color(h).multiplyScalar(1 + t);
  const cross = (z: number, pad = 0) => zebra.some((c) => Math.abs(z - c) < 2.2 + pad), gap = (z: number, side: number, pad = 0) => gaps.some((g) => g.side === side && Math.abs(z - g.z) < g.w / 2 + pad);
  // Mặt nhựa loang màu nhẹ, có vệt bánh xe và vài miếng vá
  for (let z = -half; z < half - 0.01; z += 2.5) { const z1 = Math.min(z + 2.5, half); for (let i = 0; i < 6; i++) { const wheel = i === 1 || i === 4 ? -0.05 : 0; s.add(C('#626369', wheel + (r() - 0.5) * 0.07), -hw + (i * width) / 6, -hw + ((i + 1) * width) / 6, z, z1, ROAD_Y); } }
  for (let i = 0; i < len / 22; i++) { const z = (r() - 0.5) * (len - 8), x = (r() - 0.5) * width * 0.6; s.add(C(r() < 0.5 ? '#54555b' : '#6d6e73'), x - 0.5 - r() * 0.6, x + 0.5, z, z + 1.5 + r() * 3, ROAD_Y + 0.012); }
  // Vạch sơn
  if (centre === 'yellow') for (let z = -half; z < half; z += 4) { if (!cross(z + 2, 3.5)) s.add(YELLOW, -0.075, 0.075, z, Math.min(z + 4, half), ROAD_Y + 0.022); }
  if (centre === 'dash') for (let z = -half + 1; z < half - 3; z += 8) if (!cross(z + 1.5, 3)) s.add(PAINT, -0.075, 0.075, z, z + 4, ROAD_Y + 0.022);
  for (const e of [-1, 1]) for (let z = -half; z < half - 0.01; z += 2) if (!cross(z + 1, 0.6) && !gap(z + 1, e, 0.5)) s.add(PAINT, e * (hw - 0.42) - 0.07, e * (hw - 0.42) + 0.07, z, Math.min(z + 2, half), ROAD_Y + 0.022);
  for (const c of zebra) {
    for (let x = -hw + 0.3; x < hw - 0.3; x += 0.9) s.add(PAINT, x, x + 0.45, c - 2, c + 2, ROAD_Y + 0.024);
    s.add(PAINT, -hw + 0.35, -0.15, c + 3.6, c + 4.05, ROAD_Y + 0.024); s.add(PAINT, 0.15, hw - 0.35, c - 4.05, c - 3.6, ROAD_Y + 0.024);
    if (!signals) for (const [x, z] of [[-hw / 2, c + 11], [hw / 2, c - 11]]) k.label({ key: 'diamond', bg: null, glow: 0, res: 60, draw: (g, w, h) => { g.strokeStyle = '#efebdd'; g.lineWidth = w * 0.13; g.beginPath(); g.moveTo(w / 2, h * 0.05); g.lineTo(w * 0.92, h / 2); g.lineTo(w / 2, h * 0.95); g.lineTo(w * 0.08, h / 2); g.closePath(); g.stroke(); } }, 1.2, 4, x, grade(z) + ROAD_Y + 0.024, z, 0, -Math.PI / 2);
  }
  // Bó vỉa và vỉa hè
  const plan: [number, number][] = [];
  ([-1, 1] as const).forEach((e, q) => {
    const wk = walk[q], x0 = hw + KERB_W, X = (a: number, b: number): [number, number] => (e > 0 ? [a, b] : [-b, -a]);
    plan.push([e, wk]);
    if (!wk) return;
    for (let z = -half; z < half - 0.01; z += 1) {
      const z1 = Math.min(z + 1, half), m = z + 0.5, low = cross(m), hole = gap(m, e);
      if (hole) { s.add(C('#626369', (r() - 0.5) * 0.05), ...X(hw, x0 + wk), z, z1, ROAD_Y - 0.002); continue; }
      const top = low ? ROAD_Y + 0.03 : ROAD_Y + KERB;
      s.add(C('#a9a59b', (r() - 0.5) * 0.06), ...X(hw, x0), z, z1, top + 0.004); s.wall(C('#8f8b82'), e * hw, z, z1, ROAD_Y - 0.05, top + 0.004, -e);
      const cols = Math.max(2, Math.round(wk / 0.75)), band = Math.round(m) % 6 === 0;
      for (let i = 0; i < cols; i++) s.add(C(band ? '#a89a8c' : (i + Math.round(m)) % 2 ? '#c4bcae' : '#bbb2a3', (r() - 0.5) * 0.08), ...X(x0 + (i * wk) / cols, x0 + ((i + 1) * wk) / cols), z, z1, top);
      if (tactile && wk > 1.6) { const t = x0 + Math.min(wk * 0.62, 2.1); if (low) { if (Math.abs(m - zebra.reduce((a, c) => (Math.abs(c - m) < Math.abs(a - m) ? c : a), 1e9)) < 1.6) for (let i = 0; i < 4; i++) s.add(C('#e6b422', i % 2 ? 0 : -0.1), ...X(x0 + 0.3 + i * 0.15, x0 + 0.45 + i * 0.15), z, z1, top + 0.022); } for (let i = 0; i < 2; i++) s.add(C('#e6b422', i ? -0.1 : 0), ...X(t, t + 0.3), z + i * 0.5, z + 0.5 + i * 0.5, top + 0.022); }
      for (const [a, b] of [[m - 0.5, -1], [m + 0.5, 1]]) if (!low && (cross(a + b * 0.5) || gap(a + b * 0.5, e))) s.wallX(C('#b0a89b'), ...X(hw, x0 + wk), a, ROAD_Y - 0.05, top, b);
      s.wall(C('#8f8b82'), e * (x0 + wk), z, z1, -0.5, top, e);
    }
  });
  s.put(k);
  // Đồ dọc đường
  const out: XZ[][] = [], pt = (x: number, z: number): XZ => { const p = k.world(x, 0, z); return [p.x, p.z]; };
  const spots: RoadPlan['trees'] = [];
  plan.forEach(([e, wk], q) => {
    if (!wk) return;
    const x = e * (hw + KERB_W + 0.32), y = (z: number) => grade(z) + ROAD_Y + KERB, busy: number[] = [];
    if (lamps > 0) for (let z = -half + lamps * (q ? 0.75 : 0.25); z < half; z += lamps) { let zz = z; while (cross(zz, 1.2) || gap(zz, e, 1)) zz += 1; if (zz > half) continue; busy.push(zz); k.at(x, y(zz), zz, (-e * Math.PI) / 2, () => streetLamp(k)); }
    if (trees > 0) for (let z = -half + trees * 0.5; z < half - 1; z += trees) if (!cross(z, 2) && !gap(z, e, 2) && !busy.some((b) => Math.abs(b - z) < 2)) { busy.push(z); k.box(TREE_PIT, 1.1, 0.03, 1.1, e * (hw + KERB_W + 0.62), y(z) - 0.01, z); for (const a of [-1, 1]) { k.box('#a9a59b', 1.24, 0.07, 0.07, e * (hw + KERB_W + 0.62), y(z) - 0.02, z + a * 0.58); k.box('#a9a59b', 0.07, 0.07, 1.24, e * (hw + KERB_W + 0.62) + a * 0.58, y(z) - 0.02, z); } const p = k.world(e * (hw + KERB_W + 0.62), y(z), z); spots.push({ x: p.x, y: p.y, z: p.z }); }
    if (guard) for (let z = -half + 1; z < half - 2; z += 4) { const c = z + 1.6; if (cross(c, 2) || gap(c, e, 2) || busy.some((b) => Math.abs(b - c) < 2.3)) continue; k.at(x - e * 0.12, y(c), c, Math.PI / 2, () => guardPipe(k, 3.2)); }
    if (planters) for (let z = -half + 9; z < half - 4; z += 19) if (!cross(z, 2) && !gap(z, e, 2)) k.at(e * (hw + KERB_W + wk - 0.4), y(z), z, Math.PI / 2, () => planter(k, 1.8, 0.5, z % 2 ? '#f3a3ba' : '#e86a8a'));
    const mid = e * (hw + KERB_W + Math.min(wk * 0.46, 1.5)); out[q] = [pt(mid, -half), pt(mid, half)];
  });
  for (let i = 0; i < len / 26; i++) { const z = -half + 7 + i * 26 + r() * 6; if (z < half - 2 && !cross(z, 2)) k.at((i % 2 ? 1 : -1) * hw * 0.42, grade(z), z, r() * 6, () => manhole(k)); }
  if (signals) for (const c of zebra) {
    const wl = walk[0] ? KERB_W + 0.42 : 0.4, wr = walk[1] ? KERB_W + 0.42 : 0.4, y = grade(c) + ROAD_Y + KERB;
    k.at(-hw - wl, y, c - 2.7, 0, () => trafficLight(k, 0, Math.min(2.6, hw - 0.4), name)); k.at(hw + wr, y, c + 2.7, Math.PI, () => trafficLight(k, 0, Math.min(2.6, hw - 0.4), name));
    k.at(-hw - wl, y, c + 2.5, Math.PI / 2, () => walkLight(k, 0)); k.at(hw + wr, y, c - 2.5, -Math.PI / 2, () => walkLight(k, 0));
  }
  const inv = k.world(0, 0, 0), ax = k.world(1, 0, 0).sub(inv), az = k.world(0, 0, 1).sub(inv);
  return {
    up: [pt(-hw / 2, half), pt(-hw / 2, -half)], down: [pt(hw / 2, -half), pt(hw / 2, half)], walks: [out[0] ?? [], out[1] ?? []], trees: spots,
    crossings: zebra.map((c) => ({ a: pt(-hw - 1, c), b: pt(hw + 1, c), stopUp: pt(-hw / 2, c + 4.2), stopDown: pt(hw / 2, c - 4.2) })),
    lift: (x, z) => {
      const dx = x - inv.x, dz = z - inv.z, u = dx * ax.x + dz * ax.z, v = dx * az.x + dz * az.z;
      if (Math.abs(v) > half) return null;
      const e = u < 0 ? -1 : 1, wk = walk[u < 0 ? 0 : 1], a = Math.abs(u);
      if (a > hw + KERB_W + wk) return null;
      return inv.y + grade(v) + (a < hw || gap(v, e) ? ROAD_Y : cross(v) ? ROAD_Y + 0.03 : ROAD_Y + KERB);
    },
  };
}
