import * as THREE from 'three';
import { shared } from '../world/kit';
import type { SkyColors } from '../world/sky';
import { DETAIL_LAYER, quality } from './quality';

export interface WaterOptions {
  /** Màu nước nhìn thẳng xuống. */
  deep?: THREE.ColorRepresentation;
  /** Độ đục khi nhìn thẳng xuống; thấp thì thấy được cá và đáy. */
  alpha?: number;
  /** Độ gợn: 0 phẳng như gương, 1 mặt sông có gió. */
  ripple?: number;
  /** Mức soi bóng tối đa 0..1. */
  mirror?: number;
  /** Mật độ thảm cánh hoa trôi (花筏) 0..1. */
  petals?: number;
  /** Tỉ lệ ảnh phản chiếu so với màn hình. */
  scale?: number;
  /** Hướng dòng chảy (m/s) theo x, z. */
  flow?: [number, number];
  /** Đứng xa bờ hơn chừng này mét thì chỉ phản chiếu màu trời, khỏi vẽ lại cảnh. */
  reach?: number;
}

/**
 * Mặt nước soi bóng cảnh thật (núi, tháp, đèn). Hình học phải nằm ngang trong mặt phẳng XZ, y = 0 cục bộ.
 * Mỗi vùng chỉ nên có một mặt nước `mirror` lớn vì phải vẽ lại cảnh thêm một lần.
 */
export class Water extends THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  private rt: THREE.WebGLRenderTarget;
  private cam = new THREE.PerspectiveCamera();
  private opts: Required<WaterOptions>;
  private busy = false;
  private away: THREE.Object3D[] = [];

  constructor(geometry: THREE.BufferGeometry, sky: SkyColors, o: WaterOptions = {}) {
    const opts = { deep: '#2f7f86', alpha: 0.6, ripple: 0.4, mirror: 0.85, petals: 0, scale: 0.5, flow: [0.25, 0.1] as [number, number], reach: Infinity, ...o };
    const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: 0 });
    super(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        uTop: { value: sky.top }, uMid: { value: sky.mid }, uLow: { value: sky.low }, uSun: { value: sky.sun }, uDir: sky.dir, uNight: sky.night, uTime: shared.time,
        uDeep: { value: new THREE.Color(opts.deep) }, uAlpha: { value: opts.alpha }, uRipple: { value: opts.ripple }, uMirror: { value: opts.mirror }, uPetals: { value: opts.petals },
        uFlow: { value: new THREE.Vector2(...opts.flow) }, uHas: { value: 0 }, tMirror: { value: rt.texture }, uMat: { value: new THREE.Matrix4() },
      },
      vertexShader: 'uniform mat4 uMat; varying vec3 vW; varying vec4 vM; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vM=uMat*w; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vW; varying vec4 vM;
        uniform vec3 uTop,uMid,uLow,uSun,uDir,uDeep; uniform float uTime,uNight,uAlpha,uRipple,uMirror,uPetals,uHas; uniform vec2 uFlow; uniform sampler2D tMirror;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        vec2 slope(vec2 p,float e){ float a=n(p); return vec2(n(p+vec2(e,0.))-a,n(p+vec2(0.,e))-a)/e; }
        void main(){
          vec3 v=cameraPosition-vW; float dist=length(v); v/=dist;
          vec2 p=vW.xz-uFlow*uTime;
          float calm=1./(1.+dist*.012);
          vec2 g=slope(p*vec2(.55,.9)+uTime*.12,.35)*.55+slope(p*1.9-uTime*.2,.3)*.3+slope(p*vec2(.07,.13)+uTime*.03,.4)*.35;
          vec3 nn=normalize(vec3(-g.x*.32*uRipple,1.,-g.y*.32*uRipple));
          float fr=.04+.96*pow(1.-max(dot(v,nn),0.),4.2);
          vec3 sky=mix(uLow,uMid,smoothstep(.02,.3,1.-fr)); sky=mix(sky,uTop,smoothstep(.45,1.,1.-fr)*.6);
          vec3 refl=sky;
          if(uHas>.5){
            vec2 m=vM.xy/vM.w; vec2 off=g*vec2(.018,.05)*uRipple*(.35+calm);
            refl=texture2D(tMirror,clamp(m+off,.001,.999)).rgb;
            // Nhoè dọc nhẹ, kiểu bóng nước trong tranh khắc gỗ
            float s=.006*uRipple+.0015; refl=refl*.4+(texture2D(tMirror,clamp(m+off+vec2(0.,s),.001,.999)).rgb+texture2D(tMirror,clamp(m+off-vec2(0.,s),.001,.999)).rgb)*.3;
          }
          if(!(dot(refl,refl)<1e5)) refl=sky; // điểm ảnh hỏng trong ảnh soi bóng
          float k=clamp(mix(.32,1.,fr)*uMirror*(uHas>.5?1.15:1.),0.,1.);
          vec3 deep=uDeep*mix(vec3(1.),uLow*.45+.15,uNight*.85);
          vec3 c=mix(deep,refl,k);
          float cell=abs(n(p*.8+uTime*.1)*n(p*1.45-uTime*.13)-.27); c+=mix(vec3(1.),uLow,.5)*smoothstep(.022,.0,cell)*.14*calm*uRipple*(1.-uNight*.7);
          float gl=pow(max(dot(reflect(-v,normalize(nn+vec3(g.x,0.,g.y)*.25*uRipple)),normalize(uDir)),0.),160.); c+=uSun*gl*(1.2-uNight*.7);
          float a=clamp(uAlpha+fr*(1.-uAlpha)+k*.3,0.,1.);
          if(uPetals>.001){
            vec2 q=vW.xz-uFlow*uTime*.6; float raft=smoothstep(1.-uPetals,1.12-uPetals*.75,n(q*.16)*.65+n(q*.55+9.)*.35+.12);
            vec2 cq=q*7.; vec2 id=floor(cq); vec2 o=vec2(h(id),h(id+7.3))-.5; vec2 f=fract(cq)-.5-o*.55; float ang=h(id+3.1)*6.28; f=mat2(cos(ang),-sin(ang),sin(ang),cos(ang))*f;
            float pet=smoothstep(.34,.27,length(f*vec2(1.,1.55)))*step(h(id+1.7),raft*1.05); pet*=smoothstep(90.,30.,dist); float far=raft*.62*smoothstep(25.,80.,dist);
            vec3 pc=mix(vec3(1.,.72,.80),vec3(1.,.88,.91),h(id+5.))*mix(vec3(1.),uMid*.7+.12,uNight*.8); float w=max(pet,far); c=mix(c,pc,w*.92); a=max(a,w*.95);
          }
          gl_FragColor=vec4(c,a);
          #include <colorspace_fragment>
        }`,
    }));
    this.rt = rt;
    this.opts = opts;
    this.renderOrder = 2;
    this.onBeforeRender = (r, scene, camera) => this.reflect(r as THREE.WebGLRenderer, scene as THREE.Scene, camera as THREE.PerspectiveCamera);
  }

  private reflect(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const u = this.material.uniforms;
    if (this.busy || this.opts.mirror <= 0 || !quality.mirror) { if (!this.busy) u.uHas.value = 0; return; }
    const y = this.getWorldPosition(new THREE.Vector3()).y, eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    if (eye.y < y) { u.uHas.value = 0; return; }
    if (this.opts.reach < Infinity) {
      if (!this.geometry.boundingSphere) this.geometry.computeBoundingSphere();
      const s = this.geometry.boundingSphere!.clone().applyMatrix4(this.matrixWorld);
      if (s.distanceToPoint(eye) > this.opts.reach) { u.uHas.value = 0; return; }
    }
    const size = r.getDrawingBufferSize(new THREE.Vector2()), k = this.opts.scale * (quality.tier === 2 ? 1 : 0.6);
    const w = Math.max(8, Math.floor(size.x * k)), h = Math.max(8, Math.floor(size.y * k));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);

    // Camera đối xứng qua mặt nước
    const flip = (v: THREE.Vector3) => { v.y = 2 * y - v.y; return v; };
    const rot = new THREE.Matrix4().extractRotation(camera.matrixWorld);
    const at = flip(new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(eye));
    const c = this.cam;
    c.up.set(0, 1, 0).applyMatrix4(rot); c.up.y *= -1;
    c.position.copy(flip(eye.clone()));
    c.lookAt(at);
    c.near = camera.near; c.far = camera.far;
    c.updateMatrixWorld();
    c.projectionMatrix.copy(camera.projectionMatrix);
    u.uMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);

    // Cắt mọi thứ nằm dưới mặt nước (oblique near plane)
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y - 0.02).applyMatrix4(c.matrixWorldInverse);
    const cp = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), e = c.projectionMatrix.elements, q = new THREE.Vector4();
    q.x = (Math.sign(cp.x) + e[8]) / e[0]; q.y = (Math.sign(cp.y) + e[9]) / e[5]; q.z = -1; q.w = (1 + e[10]) / e[14];
    cp.multiplyScalar(2 / cp.dot(q));
    e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();

    this.busy = true;
    const following = shared.hero.value.w;
    shared.hero.value.w = 0; // ảnh soi nước không khoét lỗ quanh nhân vật
    const target = r.getRenderTarget(), shadows = r.shadowMap.autoUpdate;
    this.visible = false;
    r.shadowMap.autoUpdate = false;
    c.layers.set(0);
    r.setRenderTarget(this.rt);
    r.state.buffers.depth.setMask(true);
    r.clear();
    const hid = this.away.filter((o) => o.visible); for (const o of hid) o.visible = false;
    r.render(scene, c);
    for (const o of hid) o.visible = true;
    this.visible = true;
    shared.hero.value.w = following;
    r.shadowMap.autoUpdate = shadows;
    r.setRenderTarget(target);
    u.uHas.value = 1;
    this.busy = false;
  }

  /** Bỏ khỏi ảnh soi những vật tĩnh trong `root` ở xa mặt nước hơn `near` mét và thấp, vì trong nước không thấy được. Tháp cao thì vẫn giữ. */
  spare(root: THREE.Object3D, near: number) {
    root.updateMatrixWorld(true); this.updateMatrixWorld(true); if (!this.geometry.boundingBox) this.geometry.computeBoundingBox(); const pool = this.geometry.boundingBox!.clone().applyMatrix4(this.matrixWorld), box = new THREE.Box3();
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || o === this) return; const g = o.geometry as THREE.BufferGeometry; if (!g.boundingBox) frame(g); box.copy(g.boundingBox!).applyMatrix4(o.matrixWorld);
      const d = Math.hypot(Math.max(box.min.x - pool.max.x, pool.min.x - box.max.x, 0), Math.max(box.min.z - pool.max.z, pool.min.z - box.max.z, 0)); if (d > near && box.max.y - pool.min.y < d * 0.22) this.away.push(o);
    });
  }

  dispose() { this.rt.dispose(); this.geometry.dispose(); this.material.dispose(); }
}

/** Như `computeBoundingBox`, nhanh hơn nhiều lần vì đọc thẳng mảng đỉnh: `spare` phải xét mọi vật trong vùng. */
function frame(g: THREE.BufferGeometry) {
  const p = g.attributes.position; if (!(p instanceof THREE.BufferAttribute) || p.itemSize !== 3 || g.morphAttributes.position) { g.computeBoundingBox(); return; }
  const a = p.array, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < 3; k++) { let u = Infinity, v = -Infinity; for (let i = k; i < a.length; i += 3) { const q = a[i]; if (q < u) u = q; if (q > v) v = q; } lo[k] = u; hi[k] = v; }
  g.boundingBox = new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi));
}

/** Đưa vật thể ra khỏi ảnh phản chiếu để tiết kiệm. */
export function noMirror<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => c.layers.set(DETAIL_LAYER));
  return o;
}
