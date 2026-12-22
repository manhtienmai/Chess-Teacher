import * as THREE from 'three';
import { CITY_GLSL } from '../city';

/** Phương vị thật của núi Phú Sĩ nhìn từ Skytree, và độ cao biểu kiến (thật khoảng 1,5°, vẽ lớn hơn theo lối tranh shin-hanga). */
export const FUJI = { bearing: 249, deg: 3.7 };

/*
 * Chân trời của đài quan sát: núi Phú Sĩ trọn khối từ đỉnh tới chân, dãy Tanzawa và Chichibu thấp phía trước, chân núi tan vào
 * sương thành phố. Chiều tà cả khối ngả tím sẫm trên nền trời cam, tuyết chỉ còn là một sắc hồng nhạt.
 */
const HORIZON = /* glsl */ `
  varying vec3 vD; ${CITY_GLSL} uniform vec4 uRim; uniform vec2 uHills;
  float range(float a,float k){ return .16+.62*n2(vec2(a*.12+k*13.,k))+.26*n2(vec2(a*.5,k+4.))+.09*n2(vec2(a*2.1,k+8.))+.03*n2(vec2(a*7.,k+2.)); }
  void main(){
    vec3 d=normalize(vD); float az=degrees(atan(d.x,-d.z)),el=degrees(asin(d.y)),w=max(fwidth(el),.004);
    vec3 sky=cityGlow(skyAt(d)),hz=cityGlow(skyAt(vec3(d.x,0.,d.z))); vec4 c=vec4(sky,uNight*exp(-max(el,0.)/2.6));
    float dusk=smoothstep(.55,.85,uSun.r-uSun.b),span=mod(uHills.y-uHills.x+360.,360.),a=mod(az-uHills.x+720.,360.),env=smoothstep(0.,26.,a)*smoothstep(span,span-26.,a)*step(a,span);
    vec3 far=mix(uHill,uTop,.42),near=mix(uHill,uTop,.18); // đá xa ngả màu đỉnh trời, đồi gần giữ màu núi
    float veil=mix(.42,.13,dusk)*(1.-.3*uNight);
    float x=(mod(az-uRim.x+540.,360.)-180.)/uRim.y,r=abs(x);
    float crater=.985+.018*sin(x*26.+.6)+.012*sin(x*51.),cone=min(crater,1.03*exp(-max(r-.1,0.)*(x>0.?1.04:.98))-.035),t=el/uRim.y;
    if(uRim.y>0.&&cone>0.){
      float rib=.5+.5*sin(x*15.+sin(x*37.)*1.2+t*3.),line=.63+.07*sin(x*13.)+.05*sin(x*29.+2.)+.03*sin(x*61.); // tuyết chảy xuống theo khe núi
      float snow=smoothstep(-.03,.03,t-line-rib*.05),sunSide=smoothstep(-.7,.7,(cos(radians(uRim.x))*uDir.x+sin(radians(uRim.x))*uDir.z>0.?1.:-1.)*x*1.6);
      vec3 rock=mix(far*mix(.86,1.08,rib*.5+sunSide*.5),hz,veil+.34*(1.-dusk)*smoothstep(.7,.0,t)),white=mix(mix(uMid,vec3(1.),.7),uSun,.25)*mix(.72,1.05,sunSide);
      white=mix(white,mix(far,uLow,.55)*mix(.92,1.25,sunSide),dusk*.8)*mix(1.,.42,uNight);
      vec3 f=mix(rock,mix(white,hz,veil*.35),snow*mix(1.,.8,dusk)); f=mix(f,hz,smoothstep(.16,.0,t)*.55);
      c=mix(c,vec4(f,1.),smoothstep(w,-w,el-cone*uRim.y));
    }
    for(int k=0;k<2;k++){
      float kk=float(k),h=range(a+90.*kk,kk)*env*(kk<.5?1.35:.8); vec3 f=mix(kk<.5?mix(far,near,.4):near,hz,(kk<.5?.52:.34)*mix(1.,.55,dusk));
      f=mix(f,hz,smoothstep(.55,.0,el/max(h,.05))*.6); c=mix(c,vec4(f,1.),smoothstep(w,-w,el-h)*smoothstep(.02,.4,env));
    }
    c=mix(c,vec4(hz,1.),smoothstep(1.05,-.05,el)*env);
    if(c.a<.004) discard;
    gl_FragColor=c;
    #include <colorspace_fragment>
  }`;

/** Thay phông chân trời của thảm thành phố, và làm các đại lộ xa thành chuỗi đốm đèn rời thay vì vệt đặc. */
export function paintHorizon(city: THREE.Group, bearing: number) {
  city.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
    if (o.name === 'city-rim' && m) { m.fragmentShader = HORIZON; (m.uniforms.uRim.value as THREE.Vector4).set(bearing, FUJI.deg, 0, 0); }
    if (o.name === 'city-ground' && m) m.fragmentShader = m.fragmentShader
      // Đoạn sông vẽ nối tiếp sông thật: cùng ánh vàng buổi chiều, vệt đèn ngắn lại sát bờ
      .replace('*gl*exp(m.x/85.)*1.5*uGlow;', '*gl*exp(m.x/22.)*1.2*uGlow; float dusk=smoothstep(.55,.85,uSun.r-uSun.b); c=mix(c,mix(uLow,uSun,.5),.62*dusk); c=mix(c,vec3(1.,.5,.16)*.95,dusk*smoothstep(.45,.97,dot(normalize(V.xz),normalize(uDir.xz)))*.7);')
      .replace('emi=tone*mix(d1*2.3+mean*.05,mean,smoothstep(8.,22.,ws))*(1.-green);', `
        float farRoad=smoothstep(3.,9.,ws),gapL=max(26.,ws*3.2),bead=smoothstep(.42,.12,length(vec2((fract(s/gapL+h2(vec2(ln,pair*9.)))-.5)*1.5,u/max(3.4,wq*1.1)))),joint=smoothstep(4.,46.,min(abs(e),90.)+20.*n2(p*.012)); // đốm rời nhau, tắt dần gần đầu đường
        emi=mix(tone,vec3(1.,.62,.32),farRoad*.55)*mix(d1*2.3+mean*.05,bead*step(.35,h2(vec2(floor(s/gapL),ln+pair*17.)))*.75*mix(.5,1.,joint),smoothstep(5.,16.,ws))*(1.-green);`);
  });
}
