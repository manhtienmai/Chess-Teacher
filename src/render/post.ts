import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { shared } from '../world/kit';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const LEVELS = 5;

/**
 * Hậu kỳ: vẽ cảnh ở dải sáng rộng (HDR) có khử răng cưa, lan quầng sáng từ những chỗ thật sự chói
 * (mặt trời, đèn lồng, cửa sổ đêm), rồi chỉnh màu, làm tối nhẹ bốn góc và thêm hạt mịn chống sọc màu trời.
 */
export class Post {
  private scene: THREE.WebGLRenderTarget;
  private down: THREE.WebGLRenderTarget[] = [];
  private up: THREE.WebGLRenderTarget[] = [];
  private quad = new FullScreenQuad();
  private bright = this.pass(`
    uniform sampler2D tMap; uniform vec2 uPx; varying vec2 vUv;
    vec3 pick(vec2 o){ vec3 c=texture2D(tMap,vUv+o*uPx).rgb; if(!(dot(c,c)<1e8)) return vec3(0.); c=min(c,vec3(12.)); float m=max(c.r,max(c.g,c.b)); return c*max(m-1.02,0.)/max(m,1e-4)/(1.+m*.25); }
    void main(){ gl_FragColor=vec4((pick(vec2(0.))*2.+pick(vec2(1.,1.))+pick(vec2(-1.,1.))+pick(vec2(1.,-1.))+pick(vec2(-1.,-1.)))/6.,1.); }`);
  private shrink = this.pass(`
    uniform sampler2D tMap; uniform vec2 uPx; varying vec2 vUv;
    vec3 s(float x,float y){ return texture2D(tMap,vUv+vec2(x,y)*uPx).rgb; }
    void main(){ vec3 c=s(0.,0.)*.125; c+=(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125; c+=(s(-2.,0.)+s(2.,0.)+s(0.,-2.)+s(0.,2.))*.0625; c+=(s(-2.,-2.)+s(2.,-2.)+s(-2.,2.)+s(2.,2.))*.03125; gl_FragColor=vec4(c,1.); }`);
  private grow = this.pass(`
    uniform sampler2D tMap,tAdd; uniform vec2 uPx; varying vec2 vUv;
    vec3 s(float x,float y){ return texture2D(tMap,vUv+vec2(x,y)*uPx).rgb; }
    void main(){ vec3 c=s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*2.+s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.); gl_FragColor=vec4(c/16.+texture2D(tAdd,vUv).rgb,1.); }`, { tAdd: { value: null } });
  private final = this.pass(`
    uniform sampler2D tMap,tAdd; uniform vec2 uPx; uniform float uBloom,uTime,uNight; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec3 c=texture2D(tMap,vUv).rgb; if(!(dot(c,c)<1e8)) c=texture2D(tMap,vUv+uPx*1.5).rgb; if(!(dot(c,c)<1e8)) c=vec3(.2); // điểm ảnh hỏng: lấy màu bên cạnh
      c+=texture2D(tAdd,vUv).rgb*uBloom;
      float g=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(g),c,1.07),0.);
      vec3 k=max(c-.76,0.); c=min(c,.76)+.24*(1.-exp(-k/.24));      // vai sáng mềm, không cháy trắng
      vec2 q=vUv-.5; c*=1.-dot(q,q)*mix(.2,.34,uNight);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(h(vUv*917.+fract(uTime))-.5)/170.;
    }`, { tAdd: { value: null }, uBloom: { value: 0.5 }, uTime: shared.time, uNight: shared.glow });

  constructor(private renderer: THREE.WebGLRenderer) {
    const o = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    for (let i = 0; i < LEVELS; i++) { this.down.push(new THREE.WebGLRenderTarget(4, 4, o)); this.up.push(new THREE.WebGLRenderTarget(4, 4, o)); }
  }

  private pass(frag: string, extra: Record<string, THREE.IUniform> = {}) {
    return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, uniforms: { tMap: { value: null }, uPx: { value: new THREE.Vector2() }, ...extra } });
  }

  resize() {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.scene.setSize(s.x, s.y);
    let w = s.x, h = s.y;
    for (let i = 0; i < LEVELS; i++) {
      w = Math.max(2, w >> 1); h = Math.max(2, h >> 1);
      this.down[i].setSize(w, h); this.up[i].setSize(w, h);
    }
  }

  private blit(m: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget | null, add?: THREE.Texture) {
    m.uniforms.tMap.value = from.texture;
    m.uniforms.uPx.value.set(1 / from.width, 1 / from.height);
    if (add) m.uniforms.tAdd.value = add;
    this.quad.material = m;
    this.renderer.setRenderTarget(to);
    this.quad.render(this.renderer);
  }

  /** Biên dịch trước mọi shader của một cảnh, đúng với bộ đệm HDR sẽ vẽ vào, để khung hình đầu không khựng. */
  async warm(scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer.setRenderTarget(this.scene);
    const done = this.renderer.compileAsync(scene, camera);
    this.renderer.setRenderTarget(null);
    await Promise.race([done, new Promise((r) => setTimeout(r, 6000))]);
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    const r = this.renderer;
    r.setRenderTarget(this.scene);
    r.render(scene, camera);
    this.blit(this.bright, this.scene, this.down[0]);
    for (let i = 1; i < LEVELS; i++) this.blit(this.shrink, this.down[i - 1], this.down[i]);
    let last = this.down[LEVELS - 1];
    for (let i = LEVELS - 2; i >= 0; i--) { this.blit(this.grow, last, this.up[i], this.down[i].texture); last = this.up[i]; }
    this.final.uniforms.uBloom.value = 0.34 + shared.glow.value * 0.4;
    this.blit(this.final, this.scene, null, last.texture);
  }
}
