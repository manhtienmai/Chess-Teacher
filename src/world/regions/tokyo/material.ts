import * as THREE from 'three';
import { CITY_GLSL, FACADE, VARYINGS, cityUniforms } from '../../city';
import type { Sky } from '../../sky';
import { shared } from '../../kit';

/*
 * Vật liệu của thành phố thô. Tường nhà dùng lại shader mặt tiền của world/city.ts để khớp với khu Tháp Tokyo;
 * mặt đất, vạch đường, mặt nước viết riêng vì vẽ từ mặt nạ khoảng cách của từng ô.
 * Mọi đỉnh tính bằng toạ độ trong ô rồi nhân modelViewMatrix, nên cách gốc 20 km hình vẫn không rung.
 */

/** Tầm nhìn: tới đây cảnh tan khoảng 2/3 vào chân trời. */
export const REACH = 4200;
const PLACE = /* glsl */ `vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); gl_Position.z=min(gl_Position.z,gl_Position.w*.999999);`;
/** Nhà cao nhìn từ xa ẩn đi khi ô chứa nó đã được dựng: `tLoaded` là ảnh 1 điểm mỗi ô. */
const LOADED = /* glsl */ `uniform sampler2D tLoaded; uniform vec4 uGrid; float built(vec2 w){ return texture2D(tLoaded,(floor(w/1000.)-uGrid.xy+.5)/uGrid.zw).r; }`;

const BOX = /* glsl */ `
  attribute vec4 iA,iB,iC; attribute float iD,aFace; ${VARYINGS}
  #ifdef SKYLINE
  ${LOADED}
  #endif
  void main(){
    vec3 s=iB.xyz,p=position*s,n=normal; float c=cos(iA.w),k=sin(iA.w),st=floor(iC.w+.001);
    vNb=vec2(fract(iC.w)*250.,aFace>1.5?2.+mod(iA.w,6.28318)*.05:aFace); vCol=iC.rgb; vTall=s.y-iD;
    vDim=vec4(aFace>1.5?s.xz:vec2(aFace>.5?s.z:s.x,s.y-iD),iB.w,st); vUv=aFace>1.5?p.xz:vec2(aFace>.5?p.z*sign(normal.x):p.x*sign(normal.z),p.y-iD);
    p=vec3(p.x*c+p.z*k,p.y,-p.x*k+p.z*c)+iA.xyz; vN=vec3(n.x*c+n.z*k,n.y,-n.x*k+n.z*c); ${PLACE}
    #ifdef SKYLINE
    if(built(vW.xz)>.5) gl_Position=vec4(2.,2.,2.,1.);
    #endif
  }`;
/** Nhà ở mái dốc: tường như hộp, mái là bốn mặt có diềm nhô ra; nóc dài hết nhà thì thành mái hai chái. */
const HOME = /* glsl */ `
  attribute vec4 iA,iB,iC; attribute vec3 iD,iE; attribute float aFace; ${VARYINGS}
  void main(){
    vec3 s=iB.xyz,p=position*s,n=normal; float c=cos(iA.w),k=sin(iA.w),st=floor(iC.w+.001); vTall=s.y-iD.x; vCol=iC.rgb; vNb=vec2(fract(iC.w)*250.,aFace);
    vDim=vec4(aFace>.5?s.z:s.x,s.y-iD.x,iB.w,st); vUv=vec2(aFace>.5?p.z*sign(normal.x):p.x*sign(normal.z),p.y-iD.x);
    if(aFace>2.5){
      float ov=.38,R=iD.y,G=iD.z,sl=R/(s.z*.5); vCol=iE; p=position.y<.5?vec3(position.x*(s.x*.5+ov),s.y-ov*sl,position.z*(s.z*.5+ov)):vec3(position.x*(G+(G>s.x*.5-.01?ov:0.)),s.y+R,0.);
      n=aFace<3.1?normalize(vec3(0.,s.z*.5,normal.z*R)):normalize(vec3(normal.x*R,s.x*.5-G+.001,0.)); vUv=aFace<3.1?p.xz:p.zx; vDim.xy=s.xz;
    }
    p=vec3(p.x*c+p.z*k,p.y,-p.x*k+p.z*c)+iA.xyz; vN=vec3(n.x*c+n.z*k,n.y,-n.x*k+n.z*c); ${PLACE}
  }`;
const SOLID = /* glsl */ `
  attribute vec4 aDim; attribute vec2 aUv,aNb; attribute vec4 color; ${VARYINGS}
  void main(){ vNb=aNb; vCol=color.rgb; vDim=aDim; vTall=aDim.y; vUv=aUv; vN=normal; vec3 p=position; ${PLACE} }`;
const TREE = /* glsl */ `
  attribute vec4 iA; attribute vec2 iB; attribute float aTrunk; uniform vec3 uFocus; ${VARYINGS}
  void main(){
    float a=iB.x*6.283,c=cos(a),k=sin(a); vec3 p=position*iA.w; p.xz=vec2(p.x*c+p.z*k,-p.x*k+p.z*c); p+=iA.xyz; vec3 n=normal; vN=vec3(n.x*c+n.z*k,n.y,-n.x*k+n.z*c);
    vec3 g=mix(mix(vec3(.06,.13,.035),vec3(.11,.2,.05),iB.x),vec3(.16,.21,.06),step(.8,fract(iB.x*7.))); vCol=iB.y>.5?mix(vec3(.72,.4,.47),vec3(.86,.6,.64),iB.x):g; vNb=vec2(0.); vDim=vec4(1.,1.,iB.x,8.); vTall=1.; vUv=vec2(0.,aTrunk>.5?-9.:0.); ${PLACE}
    #ifdef HOLLOW
    if(distance((modelMatrix*vec4(iA.xyz,1.)).xz,uFocus.xy)<uFocus.z) gl_Position=vec4(2.,2.,2.,1.); // cây gần đã có bản nhiều tán riêng
    #endif
  }`;

/** Gỡ những gì chen giữa ống kính và người chơi (tán cây, cột, góc nhà), giống `seeThrough` của kit.ts nhưng tính bằng toạ độ thế giới. */
const LENS = /* glsl */ `
  #ifdef CLOSE
  uniform vec4 uHero;
  void lens(){
    if(uHero.w<.5) return; vec3 P=vW-cameraPosition,H=vec3(uHero.x,uHero.y-.4,uHero.z)-cameraPosition; float D=length(P); if(D>14.||vW.y<uHero.y-1.) return;
    float L=max(length(H),.01),t=dot(P,H)/L; if(t>L) return; float ring=.25+.95*clamp(t/L,0.,1.),aside=length(P-H*(t/L)),hide=max((1.-smoothstep(ring*.62,ring,aside))*step(0.,t)*(1.-smoothstep(L-.75,L-.45,t)),1.-smoothstep(.9,1.9,D));
    if(hide>.004&&hide>fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;
  }
  #endif
`;
/** Thêm ba kiểu vào shader mặt tiền: đường ray (12), mặt cầu đường bộ (13), lan can song sắt (14). */
const WALLS = (() => {
  const lead = 'float win=0.,sh=1.,gl=0.;', road = 'else if(st==9){', i = FACADE.indexOf(lead), j = FACADE.indexOf(road); if (i < 0 || j < 0) throw new Error('shader mặt tiền đã đổi, xem lại material.ts');
  return FACADE.slice(0, i).replace(/void main\(\)/, `${LENS}\n void main()`) + lead + /* glsl */ `
    #ifdef CLOSE
    lens();
    #endif
    if(st==14){ float b=max(max(bar(uv.x,.14,0.,.028,fw.x),bar(uv.x,2.1,0.,.07,fw.x)),max(smoothstep(.86,.88,uv.y),1.-smoothstep(.1,.13,abs(uv.y-.12)+.06))); if(b<.98&&b<=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))) discard; }` + FACADE.slice(i + lead.length, j) + /* glsl */ `
        else if(st==12){                                                         // đá ba-lát, tà vẹt, hai ray khổ 1 067 mm
          float x=abs(uv.x),bed=smoothstep(1.02+px,1.02-px,x)*bar(uv.y,.62,0.,.24,fw.y),steel=smoothstep(.055+px,.055-px*.4,abs(x-.55)); alb=vec3(.2,.18,.16)*(.75+.5*n2(vW.xz*7.)*smoothstep(.4,.05,px)+.25*smoothstep(.05,.4,px)); alb=mix(alb,vec3(.33,.32,.3),bed*.8); alb=mix(alb,vec3(.5,.42,.36),steel*.9);
        }
        else if(st==13){                                                         // mặt cầu đường bộ: nhựa đường, vạch tim, lề đi bộ
          float h=W*.5,x=abs(uv.x),side=h>4.6?1.9:.5; alb=vec3(.15,.15,.16)*(.85+.3*n2(vW.xz*.8)); alb=mix(alb,vec3(.44,.42,.39),smoothstep(h-side-px*.5,h-side+px*.5,x)); alb=mix(alb,vec3(.62),max(smoothstep(.08+px,.08-px*.4,x)*step(3.2,h),smoothstep(.08+px,.08-px*.4,abs(x-h+side+.3)))*.85); emi=vec3(1.,.66,.36)*.12;
        }
        ` + FACADE.slice(j);
})();

const MASK = /* glsl */ `
  uniform sampler2D tMask,tKind,tShade; uniform vec4 uMood; uniform float uRange;
  vec4 mask(vec2 p){ return (texture2D(tMask,(p+12.)/1024.)*255.-128.)/127.*uRange; }
  vec2 shade(vec2 p){
    #ifdef SHADE
    vec4 s=texture2D(tShade,(p+12.)/1024.); return vec2(dot(s.rgb,uMood.rgb)+uMood.a*.8,s.a);
    #else
    return vec2(.78,.8);
    #endif
  }`;
const LAY = /* glsl */ `varying vec3 vW,vN; varying vec2 vP; #include <common>
  #include <shadowmap_pars_vertex>`.replace('; #include', ';\n#include');
const SUN = /* glsl */ `#include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>`;
const LAID = /* glsl */ `vec3 transformedNormal=normalize(normalMatrix*normal); vec4 worldPosition=modelMatrix*vec4(p,1.); vW=worldPosition.xyz; vN=normal; vP=p.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); gl_Position.z=min(gl_Position.z,gl_Position.w*.999999);
  #include <shadowmap_vertex>
`;
const GROUND_VERT = `${LAY}\n void main(){ vec3 p=position; ${LAID} }`;

const GROUND = /* glsl */ `
  ${SUN}
  varying vec3 vW,vN; varying vec2 vP; ${CITY_GLSL} ${MASK}
  vec3 paving(vec2 w,float s,vec3 a,vec3 b,vec2 f){ vec2 id=floor(w/s); return mix(a,b,h2(id))*(1.-.2*max(bar(w.x,s,0.,s*.05,f.x),bar(w.y,s,0.,s*.05,f.y))); }
  void main(){
    vec4 m=mask(vP); if(m.b<0.) discard;
    float dist=length(vW-cameraPosition),near=smoothstep(140.,20.,dist); vec2 f=max(fwidth(vP),vec2(1e-3)); float px=max(f.x,f.y),e=px*.6+.012; vec2 W=vW.xz;
    float g1=n2(W*.13),g2=n2(W*.9),g3=near>0.?n2(W*6.3):.5; vec2 jit=(vec2(n2(W*.55+3.),n2(W*.55+17.))-.5)*3.2*smoothstep(4.,.5,px);
    int k=int(texture2D(tKind,(vP+jit+12.)/1024.).r*255.+.5);
    // Khoảng đất trống giữa các nhà: bê tông, sỏi, lối vào
    vec3 lot=mix(vec3(.3,.285,.265),vec3(.23,.225,.215),smoothstep(.35,.7,g1)); lot=mix(lot,vec3(.36,.33,.29),step(.72,h2(floor(W/7.)))*.6); lot*=.86+.2*g2+.1*(g3-.5);
    vec3 turf=mix(vec3(.105,.17,.045),vec3(.19,.26,.075),g2*.6+g1*.4)*(.8+.4*g3);
    vec3 c=lot; float grass=0.;
    if(k==1||k==10){ c=mix(turf,vec3(.36,.31,.22),smoothstep(.62,.75,g1)*(k==1?.75:0.)); grass=1.; } else if(k==2){ c=mix(vec3(.085,.11,.04),vec3(.2,.16,.09),g2)*(.8+.4*g3); grass=1.; } else if(k==3){ c=mix(turf,vec3(.4,.35,.27),smoothstep(.5,.62,g1)); grass=1.; }
    else if(k==4){ c=paving(W,2.4,vec3(.4,.39,.37),vec3(.33,.33,.32),f); c=mix(c,turf,step(.8,h2(floor(W/2.4)+5.))); } else if(k==5){ c=mix(vec3(.42,.3,.19),vec3(.47,.36,.25),g1); } else if(k==6||k==9){ c=mix(vec3(.5,.42,.31),vec3(.44,.37,.28),g1)*(.9+.2*g3); }
    else if(k==7){ c=mix(vec3(.2,.145,.09),turf,bar(W.x*.8+W.y*.6,1.3,0.,.7,px)*step(.35,h2(floor(W/26.)))); } else if(k==8){ c=vec3(.58,.51,.39)*(.85+.25*g2); } else if(k==11){ c=vec3(.25,.225,.2)*(.75+.5*g3); } else if(k==12){ c=turf*vec3(.8,.9,.8); } else if(k==13){ c=paving(W,7.5,vec3(.43),vec3(.4),f); } else if(k==14){ c=paving(W,.9,vec3(.49,.46,.42),vec3(.42,.4,.37),f); }
    bool soft=k>0&&k!=6&&k!=11&&k!=13&&k!=14; if(soft) c=mix(c,lot,smoothstep(-e,e,m.a)); if(!soft&&m.a<-.4) c=mix(c,turf,smoothstep(-.4,-1.6,m.a)*step(float(k),.5));
    if(soft) c=mix(c,vec3(.5,.48,.44),smoothstep(.1+e,.1-e,abs(m.a))*smoothstep(1.4,.3,px)*.8);                   // gờ bó cỏ
    // Vỉa hè: hàng gạch chạy song song với mép đường, dải gạch nổi màu vàng cho người khiếm thị
    float walk=smoothstep(e,-e,m.g),road=smoothstep(e,-e,m.r); vec3 slab=mix(vec3(.43,.405,.37),vec3(.38,.365,.345),h2(vec2(floor(m.r/.6),floor((W.x+W.y)/.9))))*(1.-.16*bar(m.r,.6,0.,.03,px))*(.92+.14*g2);
    slab=mix(slab,vec3(.62,.46,.06)*(.88+.22*g3),smoothstep(.15+e,.15-e,abs(m.r-1.45))*smoothstep(-1.,-1.6,m.g)*smoothstep(1.2,.3,px)); c=mix(c,slab,walk);
    // Lòng đường
    vec3 tar=mix(vec3(.125,.125,.132),vec3(.185,.182,.18),smoothstep(.3,.75,g1))*(.86+.18*g2+.16*(g3-.5)); tar=mix(tar,tar*.8,step(.86,h2(floor(W/vec2(3.7,5.1))))*near);
    tar=mix(tar,vec3(.36,.35,.33),smoothstep(-.34-e,-.34+e,m.r)*.75);                                              // rãnh thoát nước bê tông
    tar=mix(tar,vec3(.62,.62,.6),smoothstep(.075+e,.075-e*.5,abs(m.r+.62))*(.65+.35*g2)*smoothstep(3.,1.,px)); c=mix(c,tar,road);
    c=mix(c,vec3(.52,.51,.49),smoothstep(.09+e,.09-e,abs(m.r-.08))*walk*smoothstep(2.,.4,px));                     // bó vỉa
    vec2 sd=shade(vP); float sh=min(sd.x,mix(1.,getShadowMask(),step(dist,160.)));
    vec3 N=normalize(vN),lit=litBy(N,sh)*mix(.62,1.,sd.y);
    float lamp=exp(-abs(m.r-.4)*.28)*(.35+.65*n2(W*.045+3.))*(1.-grass*.7); vec3 emi=c*mix(vec3(1.,.63,.34),vec3(.82,.88,1.),step(.6,n2(W*.011)))*lamp*1.5+c*vec3(1.,.6,.32)*(1.-sd.y)*.9;
    gl_FragColor=vec4(aerial(c*lit,emi*smoothstep(.05,.9,uGlow)*1.35,vW),1.);
    #include <colorspace_fragment>
  }`;

const MARKS_VERT = `attribute vec3 aM; attribute vec4 color; varying vec3 vM; varying vec3 vC; ${LAY}\n void main(){ vec3 p=position; vM=aM; vC=color.rgb; ${LAID.replaceAll('*normal)', '*vec3(0.,1.,0.))').replace('vN=normal', 'vN=vec3(0.,1.,0.)')} }`;
const MARKS = /* glsl */ `
  ${SUN}
  varying vec3 vW,vN,vM,vC; varying vec2 vP; ${CITY_GLSL} ${MASK}
  void main(){
    float dist=length(vW-cameraPosition),a=1.; vec2 f=max(fwidth(vM.yz),vec2(1e-3)); vec3 c=pow(vC,vec3(2.2)); if(mask(vP).b<0.) discard;
    if(vM.x<.5) a=1.; else if(vM.x<1.5) a=bar(vM.z,10.,0.,5.,f.y); else if(vM.x<2.5) a=bar(vM.y+40.,.9,0.,.45,f.x);
    else { // nắp cống gang: vành, ô nổi so le
      float r=length(vM.yz); if(r>1.) discard; vec2 q=vM.yz*4.2; float line=max(bar(q.x+20.,1.,0.,.3,f.x*4.2),bar(q.y+20.,1.,0.,.3,f.y*4.2)); float ring=smoothstep(.05,.02,abs(r-.88))+smoothstep(.03,.01,abs(r-.64)); c*=.55+.75*clamp(line*step(r,.84)+ring,0.,1.); a=smoothstep(60.,30.,dist);
    }
    a*=.78+.22*smoothstep(.2,.6,n2(vW.xz*3.1)); if(a<.02) discard;
    vec2 sd=shade(vP); float sh=min(sd.x,mix(1.,getShadowMask(),step(dist,160.))); float glow=smoothstep(.05,.9,uGlow);
    gl_FragColor=vec4(aerial(c*litBy(vec3(0.,1.,0.),sh)*mix(.62,1.,sd.y),c*vec3(1.,.7,.42)*glow*.6,vW),a);
    #include <colorspace_fragment>
  }`;

const WATER = /* glsl */ `
  varying vec3 vW,vN; varying vec2 vP; ${CITY_GLSL} ${MASK} uniform float uSea;
  void main(){
    if(uSea<.5&&mask(vP).b>.5) discard;
    vec3 V=vW-cameraPosition; float dist=length(V); V/=dist; vec2 p=vW.xz; float px=length(fwidth(p)); vec3 L=normalize(uDir);
    float cm=.15*smoothstep(5.,.4,px)*(1.-uNight*.4); vec3 nn=normalize(vec3((n2(p*.33+uTime*.3)-.5)*cm+(n2(p*vec2(.021,.012)+uTime*.05)-.5)*.007,1.,(n2(p*.33+9.-uTime*.24)-.5)*cm)); vec3 r=reflect(V,nn); r.y=abs(r.y);
    float fr=.1+.9*pow(1.-max(-dot(V,nn),0.),2.1); vec3 deep=mix(vec3(.045,.13,.17),uMid*.35,.45)*mix(1.,.35,uNight); vec3 c=mix(deep,skyAt(r),clamp(fr*1.1,0.,1.)); c+=uSun*pow(max(dot(r,L),0.),220.)*1.2*(1.-uNight*.8);
    float an=atan(V.z,V.x)*240.,shore=uSea<.5?exp(min(mask(vP).b,0.)/6.):0.,gl=pow(n2(vec2(an,dist*.012-uTime*.25)),3.)*(.55+.45*n2(vec2(an*.3,dist*.15+uTime))); c+=mix(vec3(1.,.55,.2),vec3(1.,.8,.5),n2(vec2(an*.7,7.)))*gl*(.25+shore)*1.1*uGlow;
    gl_FragColor=vec4(aerial(c,vec3(0.),vW),1.);
    #include <colorspace_fragment>
  }`;

/** Nền xa cả thành phố: màu lấy từ ảnh 40 m một điểm (đỏ mật độ nhà, lục cây xanh, lam nước). */
const FAR = /* glsl */ `
  varying vec3 vW,vN; varying vec2 vP; ${CITY_GLSL} ${LOADED} uniform sampler2D tFar; uniform vec4 uFar;
  void main(){
    if(built(vW.xz)>.5) discard; vec2 uv=(vW.xz-uFar.xy)/uFar.zw; bool out1=uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.; vec3 t=out1?vec3(.55,.12,0.):texture2D(tFar,uv).rgb; if(out1&&vW.z>9000.&&vW.x>-9000.) t=vec3(0.,0.,1.);
    float px=length(fwidth(vW.xz)); vec2 c0=vec2(14.,12.)*exp2(floor(max(0.,log2(px/6.)))),id=floor(vW.xz/c0); float r=h2(id); vec3 roof=r<.3?vec3(.44,.42,.39):r<.55?vec3(.58,.55,.5):r<.68?vec3(.22,.25,.3):r<.8?vec3(.38,.24,.18):vec3(.68,.67,.64);
    vec3 land=mix(vec3(.27,.26,.25),roof,clamp(t.r*1.9,0.,1.)*.8); land=mix(land,vec3(.13,.19,.07)*(.8+.4*n2(vW.xz*.05)),smoothstep(.15,.7,t.g)); vec3 N=normalize(vN),c=land*litBy(N,.72); vec2 q=(fract(vW.xz/c0)-.5)*c0; vec3 emi=bulb(h2(id+7.))*step(h2(id+3.),.32)*smoothstep(c0.x*.24,0.,length(q))*t.r*1.6+vec3(1.,.62,.32)*.05*t.r;
    float w=smoothstep(.42,.58,t.b); if(w>0.){ vec3 V=normalize(vW-cameraPosition),R=reflect(V,vec3(0.,1.,0.)); c=mix(c,mix(mix(vec3(.045,.13,.17),uMid*.35,.45),skyAt(vec3(R.x,abs(R.y),R.z)),.35+.55*pow(1.-max(-V.y,0.),3.)),w); emi*=1.-w; }
    gl_FragColor=vec4(aerial(c,emi*smoothstep(.05,.9,uGlow)*1.3,vW),1.);
    #include <colorspace_fragment>
  }`;

const keep = <T extends THREE.Material>(m: T) => { m.userData.keep = true; return m; };
/** Bộ vật liệu dùng chung cho mọi ô. Vật liệu mặt đất phải nhân bản cho từng ô vì mỗi ô có ảnh mặt nạ riêng. */
export class Materials {
  readonly mood = { value: new THREE.Vector4(1, 0, 0, 0) };
  readonly loaded: { value: THREE.DataTexture | null } = { value: null };
  readonly grid = { value: new THREE.Vector4() };
  /** Tâm (x, z) và bán kính của vùng cây vẽ kỹ quanh người chơi. */
  readonly focus = { value: new THREE.Vector3(0, 0, 0) };
  private u: Record<string, THREE.IUniform>;
  /** Gọi mỗi khung hình: chép cường độ nắng sang shader. */
  readonly sync: () => void;
  readonly box; readonly home; readonly solid; readonly boxFar; readonly homeFar; readonly solidFar; readonly tree; readonly treeFar; readonly skyline;
  constructor(sky: Sky, reach = REACH) {
    const cu = cityUniforms(sky, reach), u = this.u = cu.uniforms as Record<string, THREE.IUniform>, make = (vertexShader: string, relief: boolean, defines: Record<string, string> = {}, extra = {}) => keep(new THREE.ShaderMaterial({ vertexShader, fragmentShader: WALLS, uniforms: { ...u, ...extra }, defines: { ...(relief ? { RELIEF: '' } : {}), ...defines } }));
    const close = [{ CLOSE: '' }, { uHero: shared.hero }] as const; this.box = make(BOX, true, ...close); this.home = make(HOME, true, ...close); this.solid = make(SOLID, true, ...close); this.boxFar = make(BOX, false); this.homeFar = make(HOME, false); this.solidFar = make(SOLID, false); this.tree = make(TREE, false, ...close); this.treeFar = make(TREE, false, { HOLLOW: '' }, { uFocus: this.focus }); this.skyline = make(BOX, false, { SKYLINE: '' }, { tLoaded: this.loaded, uGrid: this.grid }); this.sync = cu.sync;
  }
  private lit(vertexShader: string, fragmentShader: string, own: Record<string, THREE.IUniform>, shaded: boolean, more: THREE.ShaderMaterialParameters = {}) {
    return keep(new THREE.ShaderMaterial({ vertexShader, fragmentShader, lights: true, defines: shaded ? { SHADE: '' } : {}, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...this.u, uMood: this.mood, ...own }, ...more }));
  }
  ground(own: Record<string, THREE.IUniform>, shaded: boolean) { return this.lit(GROUND_VERT, GROUND, own, shaded); }
  marks(own: Record<string, THREE.IUniform>) { return this.lit(MARKS_VERT, MARKS, own, true, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -30 }); }
  water(own: Record<string, THREE.IUniform>, sea = false) { return keep(new THREE.ShaderMaterial({ vertexShader: `varying vec3 vW,vN; varying vec2 vP; void main(){ vec3 p=position; vP=p.xz; vN=vec3(0.,1.,0.); ${PLACE} }`, fragmentShader: WATER, uniforms: { ...this.u, uMood: this.mood, uSea: { value: sea ? 1 : 0 }, tMask: { value: null }, tKind: { value: null }, tShade: { value: null }, uRange: { value: 8 }, ...own } })); }
  far(own: Record<string, THREE.IUniform>) { return keep(new THREE.ShaderMaterial({ vertexShader: `varying vec3 vW,vN; varying vec2 vP; void main(){ vec3 p=position; vP=p.xz; vN=normal; ${PLACE} }`, fragmentShader: FAR, uniforms: { ...this.u, tLoaded: this.loaded, uGrid: this.grid, ...own }, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 })); }
}

// ——— Hình mẫu cho đồ vật lặp lại ———
const geo = (pos: number[], nor: number[], extra: Record<string, [number[], number]>, idx: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); for (const [k, [v, n]] of Object.entries(extra)) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(idx); g.userData.shared = true; return g; };
function shell(home: boolean) {
  const P: number[] = [], N: number[] = [], F: number[] = [], I: number[] = [], quad = (v: number[][], n: number[], f: number) => { const b = P.length / 3; for (const p of v) { P.push(...p); N.push(...n); F.push(f); } I.push(b, b + 1, b + 2); if (v.length > 3) I.push(b, b + 2, b + 3); };
  quad([[-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0.5], [-0.5, 1, 0.5]], [0, 0, 1], 0); quad([[0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, -0.5], [0.5, 1, -0.5]], [0, 0, -1], 0); quad([[0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, -0.5], [0.5, 1, 0.5]], [1, 0, 0], 1); quad([[-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0.5], [-0.5, 1, -0.5]], [-1, 0, 0], 1);
  if (!home) quad([[-0.5, 1, 0.5], [0.5, 1, 0.5], [0.5, 1, -0.5], [-0.5, 1, -0.5]], [0, 1, 0], 2);
  else { quad([[-1, 0, 1], [1, 0, 1], [1, 1, 0], [-1, 1, 0]], [0, 0, 1], 3); quad([[1, 0, -1], [-1, 0, -1], [-1, 1, 0], [1, 1, 0]], [0, 0, -1], 3); quad([[1, 0, 1], [1, 0, -1], [1, 1, 0]], [1, 0, 0], 3.2); quad([[-1, 0, -1], [-1, 0, 1], [-1, 1, 0]], [-1, 0, 0], 3.2); }
  return geo(P, N, { aFace: [F, 1] }, I);
}
export const BOX_GEO = shell(false), HOME_GEO = shell(true);
function tree(blobs: [number, number, number, number][], detail: number, trunk = true) {
  const P: number[] = [], N: number[] = [], T: number[] = [], I: number[] = [];
  for (const [x, y, z, r] of blobs) { const g = new THREE.IcosahedronGeometry(1, detail), p = g.getAttribute('position'), b = P.length / 3; for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i), w = p.getZ(i); P.push(x + u * r, y + v * r * 0.82, z + w * r); const l = Math.hypot(u, v / 0.82, w); N.push(u / l, v / 0.82 / l, w / l); T.push(0); I.push(b + i); } }
  const b = P.length / 3, S = 5; for (let i = 0; trunk && i <= S; i++) { const a = (i / S) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); P.push(c * 0.055, 0, s * 0.055, c * 0.04, 0.95, s * 0.04); N.push(c, 0, s, c, 0, s); T.push(1, 1); if (i) { const k = b + i * 2; I.push(k - 2, k - 1, k, k, k - 1, k + 1); } }
  return geo(P, N, { aTrunk: [T, 1] }, I);
}
export const TREE_NEAR = tree([[0, 1.5, 0, 0.62], [0.42, 1.22, 0.2, 0.46], [-0.36, 1.2, 0.28, 0.48], [0.02, 1.16, -0.44, 0.46]], 1), TREE_FAR = tree([[0, 1.36, 0, 0.84]], 0), TREE_DOT = tree([[0, 1.24, 0, 0.92]], 0, false);
export { shared };
