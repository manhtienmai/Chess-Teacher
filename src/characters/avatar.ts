import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { damp, turn } from '../core/math';
import { shared } from '../world/kit';

export type HairStyle = 'short' | 'bob' | 'long' | 'bun';
export type Outfit = 'yukata' | 'hakama' | 'hoodie';
export interface Look {
  skin: string; hair: HairStyle; hairColor: string; outfit: Outfit; color: string; accent: string;
  hat?: 'hachimaki' | 'eboshi' | 'cap'; scale?: number; beard?: boolean; apron?: string;
}

const ramp = (() => {
  const t = new THREE.DataTexture(new Uint8Array([150, 215, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  t.userData.shared = true;
  return t;
})();
/** Mọi bộ phận sau khi gộp dùng chung một vật liệu tô theo màu đỉnh. */
const baked = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: THREE.DoubleSide });
baked.userData.shared = true;
baked.onBeforeCompile = (s) => { // đêm xuống, người vẫn giữ sắc da và màu áo thay vì xám xịt
  s.uniforms.uGlow = shared.glow;
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(.3, .2, .14) * uGlow;');
};

const mat = (c: THREE.ColorRepresentation) => new THREE.MeshToonMaterial({ color: c, gradientMap: ramp });
const V2 = (x: number, y: number) => new THREE.Vector2(x, y);

/** Nhân vật kiểu chibi dựng hoàn toàn bằng khối cơ bản, có khớp để hoạt hình. */
export class Avatar {
  readonly root = new THREE.Group();
  private rig = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private arms: THREE.Group[] = [];
  private legs: THREE.Group[] = [];
  private skirt: THREE.Group | null = null;
  private lids: THREE.Object3D[] = [];
  private phase = 0;
  private speed = 0;
  private bow = 0;
  private bowGoal = 0;
  private wave = 0;
  private clock = Math.random() * 10;
  facing = 0;
  /** Độ cao đang nhảy. */
  air = 0;
  /** Ngồi trên thuyền, ghế. */
  sitting = false;

  constructor(public look: Look) {
    this.root.add(this.rig);
    this.build();
  }

  release() { this.rig.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); if (o.material !== baked) (o.material as THREE.Material).dispose(); } }); }

  /** Gộp các khối cùng một khớp thành một mesh: từ ~70 xuống ~10 lệnh vẽ mỗi nhân vật. */
  private bake(joint: THREE.Object3D) {
    const parts = joint.children.filter((c): c is THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial> => c instanceof THREE.Mesh && c.material instanceof THREE.MeshToonMaterial && c.children.length === 0);
    if (!parts.length) return;
    const geos = parts.map((m) => {
      m.updateMatrix();
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(), n = g.attributes.position.count, col = new Float32Array(n * 3);
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      for (let i = 0; i < n; i++) m.material.color.toArray(col, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      m.geometry.dispose(); m.material.dispose();
      return g.applyMatrix4(m.matrix);
    });
    joint.remove(...parts);
    const mesh = new THREE.Mesh(mergeGeometries(geos)!, baked);
    mesh.castShadow = true;
    geos.forEach((g) => g.dispose());
    joint.add(mesh);
  }

  setLook(look: Look) { this.look = look; this.build(); }

  private mesh(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    o.castShadow = true;
    parent.add(o);
    return o;
  }

  private build() {
    this.release();
    this.rig.clear();
    this.torso = new THREE.Group(); this.head = new THREE.Group();
    this.arms = []; this.legs = []; this.lids = []; this.skirt = null;
    const L = this.look;
    const skin = mat(L.skin), cloth = mat(L.color), accent = mat(L.accent), hair = mat(L.hairColor), dark = mat('#2b2530'), white = mat('#fbf7ef');
    const shade = mat(new THREE.Color(L.color).multiplyScalar(0.82));
    this.rig.add(this.torso);
    this.torso.position.y = 0.52;
    const ball = (r: number) => new THREE.SphereGeometry(r, 20, 14);

    // Thân
    const long = L.outfit !== 'hoodie';
    this.mesh(this.torso, new THREE.LatheGeometry([V2(0.001, 0), V2(0.185, 0), V2(0.2, 0.14), V2(0.185, 0.3), V2(0.12, 0.4), V2(0.07, 0.43)], 18), cloth, 0, 0, 0, 1, 1, 0.86);
    this.mesh(this.torso, new THREE.CylinderGeometry(0.066, 0.075, 0.12, 10), skin, 0, 0.44, 0);
    if (long) {
      // Cổ áo chéo chữ V: vạt trái đè lên vạt phải, đúng cách mặc kimono
      for (const s of [1, -1]) {
        const c = this.mesh(this.torso, new THREE.BoxGeometry(0.052, 0.33, 0.03), white, s * 0.052, 0.29, 0.138 + (s > 0 ? 0.008 : 0));
        c.rotation.set(-0.3, 0, s * -0.42);
      }
      this.mesh(this.torso, new THREE.CylinderGeometry(0.212, 0.206, 0.15, 20), accent, 0, 0.1, 0, 1, 1, 0.88);
      if (L.outfit === 'yukata') {
        this.mesh(this.torso, new THREE.BoxGeometry(0.2, 0.14, 0.07), accent, 0, 0.12, -0.2);
        for (const s of [-1, 1]) { const b = this.mesh(this.torso, new THREE.BoxGeometry(0.16, 0.1, 0.05), accent, s * 0.12, 0.17, -0.21); b.rotation.z = s * 0.5; }
      }
    } else {
      this.mesh(this.torso, new THREE.TorusGeometry(0.115, 0.045, 8, 18), shade, 0, 0.4, -0.02, 1, 1, 1).rotation.x = Math.PI / 2 - 0.2;
      this.mesh(this.torso, new THREE.BoxGeometry(0.22, 0.1, 0.04), shade, 0, 0.09, 0.158);
      for (const s of [-1, 1]) this.mesh(this.torso, new THREE.CylinderGeometry(0.008, 0.008, 0.13, 5), white, s * 0.045, 0.31, 0.158);
      this.mesh(this.torso, new THREE.CylinderGeometry(0.192, 0.186, 0.05, 18), shade, 0, 0.0, 0, 1, 1, 0.88);
    }
    if (L.apron) { const a = this.mesh(this.torso, new THREE.CylinderGeometry(0.218, 0.262, 0.42, 18, 1, true, -0.95, 1.9), mat(L.apron), 0, -0.06, 0, 1, 1, 0.92); (a.material as THREE.Material).side = THREE.DoubleSide; }

    // Chân
    const legMat = L.outfit === 'hoodie' ? accent : L.outfit === 'yukata' ? skin : white;
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(s * 0.09, 0.54, 0);
      this.mesh(leg, new THREE.CylinderGeometry(0.075, 0.062, 0.44, 10), legMat, 0, -0.23, 0);
      if (long) {
        this.mesh(leg, ball(0.07), white, 0, -0.455, 0.025, 1, 0.62, 1.45);
        this.mesh(leg, new THREE.BoxGeometry(0.13, 0.03, 0.235), mat('#8a5f3e'), 0, -0.51, 0.03);
      } else {
        this.mesh(leg, ball(0.078), white, 0, -0.475, 0.035, 1, 0.72, 1.55);
        this.mesh(leg, new THREE.BoxGeometry(0.145, 0.03, 0.24), dark, 0, -0.525, 0.035);
      }
      this.rig.add(leg);
      this.legs.push(leg);
    }
    if (L.outfit === 'yukata') {
      this.skirt = new THREE.Group();
      this.skirt.position.y = 0.12;
      this.rig.add(this.skirt);
      this.mesh(this.skirt, new THREE.LatheGeometry([V2(0.2, 0.46), V2(0.215, 0.3), V2(0.225, 0.12), V2(0.235, 0)], 18), cloth);
      this.mesh(this.skirt, new THREE.BoxGeometry(0.03, 0.42, 0.015), shade, 0.06, 0.22, 0.225).rotation.set(-0.07, 0.2, 0.05);
      for (let i = 0; i < 7; i++) { const a = i * 2.4, f = this.mesh(this.skirt, new THREE.CircleGeometry(0.032, 5), white, Math.sin(a) * 0.236, 0.06 + (i % 4) * 0.085, Math.cos(a) * 0.236); f.rotation.y = a; f.castShadow = false; }
    } else if (L.outfit === 'hakama') {
      for (const leg of this.legs) { const h = this.mesh(leg, new THREE.CylinderGeometry(0.12, 0.17, 0.42, 12, 1, true), accent, 0, -0.18, 0); (h.material as THREE.Material).side = THREE.DoubleSide; }
      this.mesh(this.rig, new THREE.CylinderGeometry(0.2, 0.225, 0.16, 18), accent, 0, 0.5, 0, 1, 1, 0.88);
    }

    // Tay
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.185, 0.345, 0);
      if (long) {
        this.mesh(arm, new THREE.CylinderGeometry(0.06, 0.09, 0.27, 10), cloth, 0, -0.12, 0);
        this.mesh(arm, new THREE.BoxGeometry(0.085, L.outfit === 'yukata' ? 0.24 : 0.17, 0.2), cloth, 0, L.outfit === 'yukata' ? -0.25 : -0.2, -0.02);
      } else {
        this.mesh(arm, new THREE.CylinderGeometry(0.062, 0.066, 0.3, 10), cloth, 0, -0.13, 0);
        this.mesh(arm, new THREE.CylinderGeometry(0.07, 0.066, 0.045, 10), shade, 0, -0.28, 0);
      }
      this.mesh(arm, ball(0.06), cloth, 0, 0.0, 0);
      this.mesh(arm, ball(0.054), skin, 0, -0.33, 0.02, 1, 1.1, 1);
      this.torso.add(arm);
      this.arms.push(arm);
    }

    // Đầu
    this.head.position.y = 0.7;
    this.torso.add(this.head);
    this.mesh(this.head, ball(0.262), skin, 0, 0, 0, 1, 0.95, 0.96);
    for (const s of [-1, 1]) {
      this.mesh(this.head, ball(0.045), skin, s * 0.255, -0.035, 0, 0.6, 1, 1);
      const eye = new THREE.Group();
      eye.position.set(s * 0.098, -0.025, 0.232);
      eye.rotation.y = s * 0.36;
      this.mesh(eye, ball(0.036), dark, 0, 0, 0, 0.86, 1.32, 0.42);
      this.mesh(eye, ball(0.0125), mat('#ffffff'), 0.012, 0.018, 0.014);
      this.head.add(eye);
      this.lids.push(eye);
      const brow = this.mesh(this.head, new THREE.CapsuleGeometry(0.0085, 0.05, 3, 6), hair, s * 0.1, 0.062, 0.236);
      brow.rotation.set(0, s * 0.36, Math.PI / 2 + s * -0.14);
      const blush = this.mesh(this.head, new THREE.CircleGeometry(0.034, 14), new THREE.MeshBasicMaterial({ color: '#f2917f', transparent: true, opacity: 0.45, depthWrite: false }), s * 0.152, -0.09, 0.212);
      blush.rotation.set(0.24, s * 0.62, 0); blush.castShadow = false;
    }
    const mouth = this.mesh(this.head, new THREE.TorusGeometry(0.026, 0.0065, 5, 10, Math.PI), mat('#a3473f'), 0, -0.098, 0.236);
    mouth.rotation.set(0.25, 0, Math.PI);

    // Tóc: chỏm cầu nghiêng về sau, cộng tóc mái
    const cap = this.mesh(this.head, new THREE.SphereGeometry(0.287, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hair, 0, 0.018, -0.014, 1.02, 1, 1.02);
    cap.rotation.x = -0.42;
    (cap.material as THREE.Material).side = THREE.DoubleSide;
    const bangs = L.hair === 'bob' ? [-0.18, -0.09, 0, 0.09, 0.18] : [-0.17, -0.07, 0.05, 0.16];
    bangs.forEach((x, i) => {
      const b = this.mesh(this.head, ball(0.075), hair, x, 0.128 - Math.abs(x) * 0.12, 0.222 - Math.abs(x) * 0.42, 0.92, 1.02, 0.5);
      b.rotation.set(-0.35, x * 2.2, L.hair === 'short' ? 0.5 : (i % 2 ? 0.12 : -0.12));
    });
    if (L.hair === 'short') {
      for (const [x, y, z] of [[0.1, 0.27, -0.05], [-0.08, 0.28, 0.02], [0, 0.25, -0.16]]) { const t = this.mesh(this.head, new THREE.ConeGeometry(0.075, 0.13, 6), hair, x, y, z); t.rotation.set(-0.5, 0, x * -4); }
      for (const s of [-1, 1]) this.mesh(this.head, ball(0.07), hair, s * 0.24, 0.0, 0.05, 0.5, 1, 0.9);
    } else {
      for (const s of [-1, 1]) this.mesh(this.head, ball(0.1), hair, s * 0.235, -0.07, 0.03, 0.5, L.hair === 'bob' ? 1.75 : 1.5, 1.05);
      if (L.hair === 'bob') this.mesh(this.head, ball(0.25), hair, 0, -0.07, -0.075, 1.06, 0.8, 0.85);
      if (L.hair === 'long') this.mesh(this.head, new THREE.CapsuleGeometry(0.17, 0.36, 6, 14), hair, 0, -0.24, -0.15, 1.25, 1, 0.62);
      if (L.hair === 'bun') {
        this.mesh(this.head, ball(0.125), hair, 0, 0.27, -0.14);
        this.mesh(this.head, ball(0.2), hair, 0, -0.06, -0.12, 1.1, 0.8, 0.75);
        const pin = this.mesh(this.head, new THREE.CylinderGeometry(0.009, 0.009, 0.36, 6), mat('#e0ad3d'), 0.02, 0.29, -0.14); pin.rotation.z = 1.25;
        for (let i = 0; i < 5; i++) this.mesh(this.head, ball(0.028), mat('#ff9fb5'), 0.17 + Math.cos(i * 1.256) * 0.036, 0.225 + Math.sin(i * 1.256) * 0.036, 0.09);
        this.mesh(this.head, ball(0.02), mat('#ffd95c'), 0.175, 0.225, 0.112);
      }
    }
    if (L.hat === 'hachimaki') { const h = this.mesh(this.head, new THREE.TorusGeometry(0.278, 0.03, 8, 24), white, 0, 0.1, -0.01); h.rotation.x = Math.PI / 2 - 0.12; this.mesh(this.head, ball(0.045), mat('#d8432c'), 0, 0.128, 0.278, 1, 1, 0.4); }
    if (L.hat === 'eboshi') { this.mesh(this.head, new THREE.CylinderGeometry(0.13, 0.2, 0.36, 14), dark, 0, 0.36, -0.05).rotation.x = -0.16; }
    if (L.hat === 'cap') {
      const c = this.mesh(this.head, new THREE.SphereGeometry(0.302, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.44), mat('#f2c230'), 0, 0.045, -0.01); c.rotation.x = -0.16;
      const brim = this.mesh(this.head, new THREE.CylinderGeometry(0.2, 0.2, 0.022, 20), mat('#e3b022'), 0, 0.125, 0.2, 1, 1, 0.85); brim.rotation.x = 0.18;
    }
    if (L.beard) { const b = this.mesh(this.head, new THREE.ConeGeometry(0.1, 0.24, 10), white, 0, -0.24, 0.15, 1.15, 1, 0.65); b.rotation.x = Math.PI - 0.15; for (const s of [-1, 1]) { const m = this.mesh(this.head, ball(0.04), white, s * 0.045, -0.085, 0.24, 1.3, 0.5, 0.6); m.rotation.z = s * -0.3; } }
    this.root.scale.setScalar(L.scale ?? 1);
    for (const j of [this.torso, this.head, ...this.arms, ...this.legs, ...this.lids, this.rig]) this.bake(j);
    if (this.skirt) this.bake(this.skirt);
  }

  /** Cúi chào kiểu Nhật (ojigi). */
  doBow() { this.bowGoal = 1; setTimeout(() => (this.bowGoal = 0), 900); }
  doWave() { this.wave = 1.6; }

  /** `v` là tốc độ hiện tại (m/s), dùng để chọn nhịp bước. */
  update(dt: number, v: number, heading?: number) {
    this.clock += dt;
    this.speed += (v - this.speed) * damp(12, dt);
    if (heading !== undefined) this.facing = turn(this.facing, heading, damp(11, dt));
    this.root.rotation.y = this.facing;
    this.phase += dt * (3.2 + this.speed * 1.55);
    const k = Math.min(1, this.speed / 3), run = Math.min(1, Math.max(0, this.speed - 4) / 3), s = Math.sin(this.phase);
    const stride = (this.look.outfit === 'yukata' ? 0.5 : 0.72) * k * (1 + run * 0.35);
    this.legs[0].rotation.x = s * stride; this.legs[1].rotation.x = -s * stride;
    this.bow += (this.bowGoal - this.bow) * damp(7, dt);
    this.wave = Math.max(0, this.wave - dt);
    const idle = Math.sin(this.clock * 1.9);
    this.arms[0].rotation.set(-s * stride * 0.95 - run * 0.4 - this.bow * 0.35, 0, -0.16 - idle * 0.02);
    this.arms[1].rotation.set(s * stride * 0.95 - run * 0.4 - this.bow * 0.35, 0, 0.16 + idle * 0.02);
    if (this.wave > 0) this.arms[1].rotation.set(0, 0, 2.55 + Math.sin(this.clock * 13) * 0.28);
    if (this.air > 0.02) { this.arms[0].rotation.z = -0.9; this.arms[1].rotation.z = 0.9; }
    this.rig.position.y = Math.abs(Math.cos(this.phase)) * 0.045 * k * (1 + run);
    this.torso.rotation.x = this.bow * 0.75 + k * 0.05 + run * 0.12;
    this.torso.rotation.y = s * 0.07 * k;
    this.torso.scale.y = 1 + idle * 0.008;
    this.head.rotation.x = this.bow * 0.3 - run * 0.08;
    this.head.rotation.z = Math.sin(this.clock * 0.8) * 0.025;
    if (this.skirt) { this.skirt.rotation.x = s * 0.07 * k; this.skirt.scale.z = 0.9 + Math.abs(s) * 0.28 * k; }
    if (this.sitting) {
      for (const l of this.legs) l.rotation.x = -1.45;
      this.arms[0].rotation.set(-0.7, 0, 0.12); this.arms[1].rotation.set(-0.7, 0, -0.12);
      this.rig.position.y = -0.36;
      if (this.skirt) { this.skirt.rotation.x = -1.2; this.skirt.position.set(0, 0.36, 0.12); }
    } else if (this.skirt) this.skirt.position.set(0, 0.12, 0);
    const blink = this.clock % 3.7 < 0.11 ? 0.12 : 1;
    for (const e of this.lids) e.scale.y = blink;
  }
}
