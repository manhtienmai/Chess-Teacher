import * as THREE from 'three';

/** Pháo hoa bắn lên từ vùng `area` (tâm x, z và nửa bề rộng). */
export class Fireworks {
  private pts: THREE.Points;
  private n = 6000;
  private vel = new Float32Array(this.n * 3);
  private life = new Float32Array(this.n);
  private head = 0;
  private rockets: { p: THREE.Vector3; vy: number; top: number; c: THREE.Color; type: number }[] = [];
  private timer = 0;
  private left = 0;
  onBoom: (() => void) | null = null;

  constructor(scene: THREE.Scene, private area = { x: 5, z: -147, w: 60, base: 8 }) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.n * 3), 3));
    g.setAttribute('aLife', new THREE.BufferAttribute(this.life, 1));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      vertexShader: 'attribute float aLife; varying vec3 vC; varying float vL; void main(){ vC=color; vL=aLife; vec4 v=modelViewMatrix*vec4(position,1.); gl_PointSize=aLife>0.?clamp(900./-v.z,3.,16.):0.; gl_Position=projectionMatrix*v; }',
      fragmentShader: 'varying vec3 vC; varying float vL; void main(){ float d=length(gl_PointCoord-.5); if(d>.5||vL<=0.) discard; gl_FragColor=vec4(vC*smoothstep(.5,.0,d)*min(1.,vL*1.4)*1.6,1.); }',
    }));
    this.pts.frustumCulled = false;
    scene.add(this.pts);
  }

  start(count: number) { this.left = count; this.timer = 0.6; }
  get running() { return this.left > 0; }

  private emit(p: THREE.Vector3, vx: number, vy: number, vz: number, c: THREE.Color, life: number) {
    const i = this.head = (this.head + 1) % this.n;
    p.toArray(this.pts.geometry.attributes.position.array as Float32Array, i * 3);
    c.toArray(this.pts.geometry.attributes.color.array as Float32Array, i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.life[i] = life;
  }

  update(dt: number) {
    if (this.left > 0 && (this.timer -= dt) <= 0) {
      this.left--;
      this.timer = 0.3 + Math.random() * 0.65;
      const c = new THREE.Color(['#ff6b57', '#ffd15c', '#7fd0ff', '#ff9ac0', '#9df0a8', '#d9a6ff'][Math.floor(Math.random() * 6)]);
      this.rockets.push({ p: new THREE.Vector3(this.area.x + (Math.random() * 2 - 1) * this.area.w, this.area.base, this.area.z + (Math.random() * 2 - 1) * 12), vy: 44 + Math.random() * 10, top: this.area.base + 44 + Math.random() * 40, c, type: Math.floor(Math.random() * 3) });
    }
    this.rockets = this.rockets.filter((r) => {
      r.p.y += r.vy * dt;
      this.emit(r.p, (Math.random() - 0.5) * 2, -4, 0, new THREE.Color('#ffdf9e'), 0.5);
      if (r.p.y < r.top) return true;
      const gold = new THREE.Color('#ffe7ad');
      for (let i = 0; i < 300; i++) {
        const u = Math.random() * 2 - 1, a = Math.random() * 6.28, s = Math.sqrt(1 - u * u);
        const v = r.type === 1 ? (i % 2 ? 30 : 16) : r.type === 2 ? 14 + Math.random() * 18 : 27 + Math.random() * 2;
        this.emit(r.p, s * Math.cos(a) * v, u * v, s * Math.sin(a) * v, r.type === 1 && i % 2 === 0 ? gold : r.c, 1.5 + Math.random() * 0.8);
      }
      this.onBoom?.();
      return false;
    });
    const pos = this.pts.geometry.attributes.position.array as Float32Array;
    const drag = Math.exp(-1.15 * dt);
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = i * 3;
      this.vel[k] *= drag; this.vel[k + 1] = this.vel[k + 1] * drag - 5.2 * dt; this.vel[k + 2] *= drag;
      pos[k] += this.vel[k] * dt; pos[k + 1] += this.vel[k + 1] * dt; pos[k + 2] += this.vel[k + 2] * dt;
    }
    this.pts.geometry.attributes.position.needsUpdate = true;
    this.pts.geometry.attributes.color.needsUpdate = true;
    this.pts.geometry.attributes.aLife.needsUpdate = true;
  }
}
