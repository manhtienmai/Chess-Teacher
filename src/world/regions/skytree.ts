import * as THREE from 'three';
import { rng } from '../../core/math';
import { shared } from '../kit';
import { Skytree, galleriaInterior, temboInterior, type RingDeck } from '../landmarks/skytree';
import { Flora } from '../nature';
import { Region } from '../region';

/** Sân khấu thử của tháp Skytree: thành phố tạm, một dòng sông và quảng trường. Sẽ được thay bằng cảnh thật. */
export default class SkytreeStage extends Region {
  readonly tower: Skytree;
  readonly decks: RingDeck[] = [];
  constructor(lite: boolean) {
    super(lite, { fuji: null, ridges: [[5400, 260, 0.86], [5000, 150, 0.7]], fog: [500, 4600], shadow: 70 });
    this.limits = { x0: -180, x1: 180, z0: -120, z1: 160 };
    this.spawn = { x: 0, z: 78, yaw: 0 };
    this.stop(0, 90);
    const q = new URLSearchParams(location.search).get('far');
    this.tower = new Skytree(this.sky, { detail: q ? 'far' : 'near' });
    this.scene.add(this.tower.group);
    this.colliders.push(...this.tower.blocks());
    this.tower.posts().forEach((p) => this.addPost(p.x, p.z, p.r));
    const ground = new THREE.Mesh(new THREE.CircleGeometry(6500, 64).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#9b9d92' }));
    ground.position.y = -0.12; ground.receiveShadow = true;
    this.scene.add(ground);
    const flora = new Flora(() => 0);
    flora.sakura(this.tower.treeSpots);
    this.scene.add(flora.group);
    this.city();
    this.decks.push(temboInterior(this.sky), galleriaInterior(this.sky));
    for (const d of this.decks) { this.scene.add(d.group); this.colliders.push(...d.colliders); d.posts.forEach((p) => this.addPost(p.x, p.z, p.r, p.level)); }
  }
  private city() {
    const r = rng(4), n = 9000, mat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uGlow = shared.glow;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=(instanceMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ; uniform float uGlow; float hh(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nvec3 cc=floor(vQ/vec3(3.,3.4,3.)); vec3 ff=fract(vQ/vec3(3.,3.4,3.)); float far2=smoothstep(200.,900.,-vViewPosition.z*-1.); totalEmissiveRadiance+=vec3(1.,.72,.4)*uGlow*mix(step(.6,hh(cc))*step(.25,ff.y)*step(ff.y,.8)*.9,.16,far2);');
    };
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat, n), m = new THREE.Matrix4(), tints = ['#cfc8bc', '#b9bdbe', '#d8cdbb', '#a9adb0', '#c4b8a8'].map((c) => new THREE.Color(c));
    let i = 0;
    while (i < n) {
      const d = 260 + r() ** 0.7 * 4300, a = r() * 6.283, x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (Math.abs(x) < 170 && z > 0 && z < 900) continue;
      if (Math.abs(z - 900 - x * 0.12) < 95) continue;
      const w = 12 + r() * 22, h = 8 + r() * r() * 46 + (r() < 0.02 ? 60 : 0);
      m.makeScale(w, h, 12 + r() * 20); m.setPosition(Math.round(x / 14) * 14, -0.1, Math.round(z / 14) * 14);
      mesh.setMatrixAt(i, m); mesh.setColorAt(i, tints[Math.floor(r() * 5)]); i++;
    }
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }
  protected tick(dt: number, t: number) { this.tower.update(dt, t); }
  petalRain() { return this.level ? 0 : 0.3; }
  ground(x: number, z: number) { return this.decks[this.level - 1]?.floorAt(x, z) ?? 0; }
  protected confine(_: { x: number; z: number }, to: { x: number; z: number }) { this.decks[this.level - 1]?.confine(to); }
  cameraRoom(o: THREE.Vector3, d: THREE.Vector3, want: number) { return this.decks[this.level - 1]?.cameraRoom(o, d, want) ?? super.cameraRoom(o, d, want); }
  height() { return this.decks[this.level - 1]?.floorAt(0, 0) ?? 0; }
  area() { return { id: 'skytree', ja: 'スカイツリー', kana: 'スカイツリー', romaji: 'Sukaitsurī', vi: '' }; }
}
