import * as THREE from 'three';
import type { Look } from '../../characters/avatar';
import { clamp, damp, lerp, noise2, smooth } from '../../core/math';
import { DETAIL_LAYER, quality } from '../../render/quality';
import { Water } from '../../render/water';
import { Crowd, type Stander, type Walkway } from '../crowd';
import { Kit } from '../kit';
import { FUJI_SKY, MountFuji } from '../landmarks/fuji';
import { Region, type Cue, type NpcPlace, type V3 } from '../region';
import { Smoke } from '../temple-kit';
import { Train } from '../train';
import * as B from './fuji-build';
import * as H from './fuji-hanami';
import { buildFlora, type Trunk } from './fuji-flora';
import { land, ways } from './fuji-ground';
import { BOAT_DOCK, BONBORI, CAFE, CAPE_TORII, CLEARING, FLOORS, GATE, HOKORA_AT, PIER, PLATFORM, PLAZA_Y, RAIL_Z, SHUTTERBUG, TRAIL_STEPS, TUNNEL_X, WINDOWS, areaAt, gardenWalk, groundAt, height, onWood, outside, sakuraWalk, wayDist } from './fuji-layout';
import { plantStandees, standeeMaterial, veil, type Detail, type Standee } from './fuji-leaf';
import { BridgeCars, Swans, Trail, Wake, birds, lakeMist, lampLight, lightPools, milkyWay, paintedReflection, steady } from './fuji-life';

const LOOKS: Record<string, Look> = {
  minato: { skin: '#eec39c', hair: 'bob', hairColor: '#2b2126', outfit: 'hoodie', color: '#f4efe4', accent: '#2f5f8a', hat: 'cap', scale: 1.04 },
  haru: { skin: '#f3d3b8', hair: 'bun', hairColor: '#d8d3cd', outfit: 'yukata', color: '#6f7fae', accent: '#e7c9a0', scale: 0.96 },
};
/** Máy yếu: những cụm nhà ở sâu trong bờ không cần soi bóng xuống hồ. */
const DRY = new Set(['station', 'trail', 'skyGate', 'hanami', 'park', 'promenade']);
/** Màn hình dọc (điện thoại): khung ngắm hẹp ngang nên cần hướng máy riêng. */
const upright = () => innerWidth < innerHeight;
/** Chỗ bà Haru đặt giá vẽ. */
const EASEL = { x: 76.6, z: 19.8 };
const BATH = { x: -26.6, z: 39.8 };

/** Hồ Kawaguchi: ga nhỏ, cầu gỗ hướng thẳng về đỉnh Phú Sĩ, vòm anh đào, vườn hoa Oishi, mũi Ubuyagasaki và cổng trời. */
export default class Fuji extends Region {
  readonly npcs: NpcPlace[] = [
    { id: 'fj-minato', x: -31.6, z: 5.2, face: 0.35, look: LOOKS.minato },
    { id: 'fj-haru', x: EASEL.x + 1.15, z: EASEL.z + 0.75, face: -2.5, look: LOOKS.haru },
  ];
  readonly fuji: MountFuji;
  private water: Water;
  private mist: ReturnType<typeof lakeMist>;
  private swans = new Swans();
  private boat = new THREE.Group();
  private wake: Wake;
  private trail: Trail;
  private riders!: Crowd;
  /** Cơn gió cánh hoa khi bước qua hai cây lớn trước ga. */
  private gust = 0;
  private wasNorth = true;
  private cars: BridgeCars;
  private train = new Train(RAIL_Z, { y: PLAZA_Y + 0.2, band: '#2f6fa8', body: '#f3efe4', cars: 2 });
  /** Người chia theo ba khúc bờ hồ; khúc nào ở xa thì khỏi vẽ. */
  private crowds: { crowd: Crowd; x0: number; x1: number }[];
  /** Vật đứng yên có đổ bóng: chỉ bật khi ở gần vùng bóng quanh người chơi. */
  private casters: { m: THREE.Mesh; at: THREE.Vector3; r: number }[] = [];
  /** Thuyền, tàu, đàn thiên nga: đổ bóng khi ở gần vùng bóng. */
  private movers: { at: THREE.Object3D | THREE.Vector3; list: THREE.Mesh[] }[] = [];
  /** Chữ trên biển: ở xa nhỏ hơn vài điểm ảnh nên khỏi vẽ. */
  private signs: { m: THREE.Mesh; at: THREE.Vector3; far: number }[] = [];
  private folk: { root: THREE.Object3D; x: number; z: number }[] | null = null;
  private clock = 0;
  private painted: THREE.Mesh;
  /** Cỏ, dương xỉ, cánh hoa rụng theo từng ô: ở xa nhỏ hơn một điểm ảnh nên khỏi vẽ. */
  private fine: THREE.InstancedMesh[] = [];
  /** Cây có bản gần và bản xa. */
  private detail!: Detail;
  private trunks: Trunk[] = [];
  /** Thân thuyền đang đậu, chỉ chặn camera của người đứng dưới bến. */
  private hull = this.veil(27.6, 43, -1, B.APPARE.deck + 0.9, BOAT_DOCK.tee.z0 - 5.8, BOAT_DOCK.tee.z0 - 0.3);

  constructor(lite: boolean) {
    super(lite, FUJI_SKY);
    this.spawn = { x: 0, z: 39, yaw: 0, pitch: upright() ? -0.07 : 0.03 };
    this.arrival = 0;
    this.limits = { x0: -196, x1: 140, z0: -40, z1: 136 };
    this.ambience = { wind: 0.5, water: 0.75, birds: 1, insects: 0.8 };
    this.fuji = new MountFuji(this.sky, { lite });
    const mountain = this.fuji.group.children[0] as THREE.Mesh;
    mountain.frustumCulled = true; // thân núi không đổi hình trong shader, quay lưng lại thì khỏi vẽ
    this.scene.add(this.painted = paintedReflection(mountain)); this.groves(this.fuji.group.children[1] as THREE.Mesh);
    this.scene.add(this.fuji.group, milkyWay(this.sky));
    this.water = new Water(new THREE.PlaneGeometry(6000, 1240).rotateX(-Math.PI / 2), this.sky.colors, { deep: '#2c5f78', alpha: 0.75, ripple: 0.15, mirror: 0.92, scale: 0.75, flow: [0.04, 0.02] });
    this.water.position.set(0, 0, -590);
    // Tam giác quá mảnh ở xa có thể cho ra điểm ảnh NaN trong ảnh soi bóng: thay bằng màu trời
    this.water.material.fragmentShader = this.water.material.fragmentShader.replace('float k=clamp(mix(.32', 'if(!(dot(refl,refl)<1e5)) refl=sky; float k=clamp(mix(.32');
    this.mist = lakeMist(this.sky);
    this.scene.add(this.water, this.mist.mesh, birds(this.sky, lite));
    this.scene.add(land(lite), ways());
    this.cars = this.buildings();
    this.scene.add(this.cars.group, this.swans.group, this.train.group);
    this.wake = new Wake(this.sky); this.trail = new Trail(this.sky); this.scene.add(this.trail.mesh);
    this.buildBoats();
    const flora = buildFlora(this.sky, lite, (x, z, pad) => this.colliders.some((c) => x > c.x0 - pad && x < c.x1 + pad && z > c.z0 - pad && z < c.z1 + pad) || FLOORS.some((c) => x > c.x0 - pad && x < c.x1 + pad && z > c.z0 - pad && z < c.z1 + pad) || this.npcs.some((n) => Math.hypot(n.x - x, n.z - z) < 1.2 + pad));
    this.posts.push(...flora.posts); this.trunks = flora.trunks; this.detail = flora.detail;
    this.scene.add(flora.group);
    flora.group.traverse((o) => { if (o instanceof THREE.InstancedMesh && o.layers.isEnabled(DETAIL_LAYER) && o.boundingSphere && !['luống hoa', 'bụi', 'đỗ quyên'].includes(o.name)) this.fine.push(o); });
    this.nightLights();
    this.crowds = this.people(lite);
    for (const { crowd } of this.crowds) { this.scene.add(crowd.group); crowd.block(this); }
    const cast = (g: THREE.Object3D) => { const l: THREE.Mesh[] = []; g.traverse((o) => { if (o instanceof THREE.Mesh && o.castShadow) l.push(o); }); return l; };
    this.movers = [{ at: this.boat, list: cast(this.boat) }, { at: this.train.group, list: cast(this.train.group) }, { at: new THREE.Vector3(-34, 0, -17), list: cast(this.swans.group) }];
    this.scene.updateMatrixWorld();
    const moving = [this.boat, this.train.group, this.swans.group, this.cars.group, ...this.crowds.map((c) => c.crowd.group)];
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.castShadow || moving.some((g) => { let q: THREE.Object3D | null = o; while (q && q !== g) q = q.parent; return !!q; })) return;
      const g = o instanceof THREE.InstancedMesh ? o.boundingSphere : (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere); if (g) { const c = g.clone().applyMatrix4(o.matrixWorld); this.casters.push({ m: o, at: c.center, r: c.radius }); }
    });
    for (const [x, z] of H.PICNICS) this.addPost(x, z, 1.1);
    this.shelters();
    this.places();
    this.composeViews();
  }

  height(x: number, z: number) { return height(x, z); }
  ground(x: number, z: number) { return groundAt(x, z); }
  area(x: number, z: number) { return areaAt(x, z); }
  surface(x: number, z: number) { return onWood(x, z) ? 'wood' as const : wayDist(x, z) < 0 || z > PLATFORM.z0 ? 'stone' as const : 'grass' as const; }
  petalRain(p: THREE.Vector3) { return this.gust > 0.02 ? Math.max(0.45, this.gust) : p.z > 45 && p.x < -90 ? 0.12 : p.x < -143 ? 0.3 : p.x < -21 ? 1 : p.x > 48 ? 0.14 : p.z < 2 ? 0.1 : 0.42; }
  inspect(id: string): Cue | null { return id === 'fj-fune' ? 'horn' : id === 'fj-mizuumi' ? 'splash' : id === 'fj-sora' ? 'bell' : null; }

  /** Đẩy người chơi trở lại phần đất, cầu gỗ hay lối mòn được phép đi. */
  protected confine(from: { x: number; z: number }, to: { x: number; z: number }) {
    for (let i = 0; i < 3; i++) {
      const o = outside(to.x, to.z);
      if (o <= 0) return;
      const e = 0.05, gx = outside(to.x + e, to.z) - outside(to.x - e, to.z), gz = outside(to.x, to.z + e) - outside(to.x, to.z - e), l = Math.hypot(gx, gz);
      if (l < 1e-6) break;
      to.x -= (gx / l) * (o + 0.004); to.z -= (gz / l) * (o + 0.004);
    }
    if (outside(to.x, to.z) > 0.08) { to.x = from.x; to.z = from.z; }
  }

  /** Mái, dù, biển ở ngang tầm ống kính: người đi qua bên dưới, camera hạ xuống chui theo hoặc dừng phía trước. Cột mảnh thì lách qua. */
  private shelters() {
    const over = (x: number, z: number, w: number, d: number, y: number, lo: number, hi: number) => this.veil(x - w, x + w, y + lo, y + hi, z - d, z + d);
    for (const [x, z, y] of [[H.PARASOL.x, H.PARASOL.z, height(H.PARASOL.x, H.PARASOL.z)], ...[-3.6, 0.1, 3.7].map((u) => [CAFE.x - u, CAFE.z - 5.7, CAFE.y])]) over(x, z, 1.35, 1.35, y, 2.1, 2.8);
    over(-36.5, 5.2, 0.8, 0.2, height(-36.5, 5.2), 0.4, 1.35); // biển thuê thuyền ngay sau chỗ trò chuyện với Minato
    over(BATH.x, BATH.z, 2.9, 2.3, height(BATH.x, BATH.z), 2.3, 3.8);
    this.colliders.push({ x0: H.STALL.x - 1.75, x1: H.STALL.x + 1.75, z0: H.STALL.z - 1.4, z1: H.STALL.z + 1.4, h: height(H.STALL.x, H.STALL.z) + 2.8 }); // quầy đứng xéo: khối chặn vừa trọn thân quầy
    this.addPost(H.PARASOL.x, H.PARASOL.z, 0.08);
    for (const s of [-1, 1]) this.addPost(CAPE_TORII.x + (s * CAPE_TORII.w * Math.cos(CAPE_TORII.ry)) / 2, CAPE_TORII.z - (s * CAPE_TORII.w * Math.sin(CAPE_TORII.ry)) / 2, 0.16);
  }

  /** Tàu đang đậu thì camera dừng lại bên này thân tàu. Gặp gốc cây, camera lướt êm lên trước thân thay vì nhìn xuyên qua gỗ. */
  cameraRoom(origin: THREE.Vector3, dir: THREE.Vector3, want: number) {
    this.hull.y1 = origin.y < B.APPARE.deck ? B.APPARE.deck + 0.9 : -999;
    let room = super.cameraRoom(origin, dir, want); const side = RAIL_Z - 1.6, flat = Math.max(Math.hypot(dir.x, dir.z), 0.05);
    if (origin.z < side && origin.z > PLATFORM.z0 - 4 && dir.z > 0.05 && Math.abs(this.train.group.position.x - origin.x) < 18) room = Math.max(0.6, Math.min(room, (side - origin.z) / dir.z));
    // Trên thuyền: dừng trước vọng lâu thay vì chui vào mái ngói
    if (this.boat.position.distanceTo(origin) < 9 && origin.y > B.APPARE.deck) {
      const o = this.boat.worldToLocal(origin.clone()), d = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -this.boat.rotation.y); let near = 0, far = want + 1;
      for (const [p, q, lo, hi] of [[o.x, d.x, -2.75, 2.75], [o.y, d.y, 2, 7.9], [o.z, d.z, -7.2, -1]]) { if (Math.abs(q) < 1e-5) { if (p < lo || p > hi) far = -1; continue; } const a = (lo - p) / q, b = (hi - p) / q; near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b)); }
      if (near < far && near < want) room = Math.min(room, Math.max(1.6, near - 0.3));
    }
    for (const t of this.trunks) {
      const dx = t.x - origin.x, dz = t.z - origin.z, along = (dx * dir.x + dz * dir.z) / flat, hit = (along - t.r - 0.45) / flat;
      if (along < 0.7 || hit > want || origin.y + dir.y * hit > t.top) continue;
      const miss = Math.abs(dx * dir.z - dz * dir.x) / flat;
      room = Math.min(room, lerp(want, Math.max(0.9, hit), smooth(t.r + 0.95, t.r + 0.25, miss)));
    }
    return room;
  }

  /** Anh đào ở bờ bên kia mọc thành vài khóm mờ sát mép nước, thay cho những chấm trắng rải rác khắp rừng. */
  private groves(hills: THREE.Mesh) {
    const m = hills.material as THREE.ShaderMaterial, before = m.fragmentShader;
    m.fragmentShader = before.replace(/pink=step\([^;]*,kind\);/, '')
      .replace('pink*=lod;', 'pink=smoothstep(.62,.70,n2(vec2(p.x*.05+2.3,4.7)))*step(vT.z,.24);')
      .replace('pink*(1.-smoothstep(.2,.6,vT.z))*(1.-gap)*.85', 'pink*(.86-gap*.12)')
      .replace(/vec3 bloom=mix\([^;]*;/, 'vec3 bloom=mix(mix(vec3(.66,.42,.50),vec3(.95,.72,.77),clamp(.1+lit*1.05,0.,1.)),mix(uLow,uMid,.4),.24)*mix(vec3(1.),uMid*.9,uNight);');
    if (m.fragmentShader === before) console.warn('Hồ Kawaguchi: không tìm thấy anh đào trong shader rừng xa');
  }

  // ——— Công trình ———
  private buildings() {
    type Extra = [number, number, number, number][];
    const kit = (fn: (k: Kit) => void, extra: Extra | null = []) => {
      const k = new Kit(); fn(k);
      const g = this.addKit(k); g.updateMatrixWorld(true);
      for (const m of g.children) {
        m.name ||= fn.name || 'kit'; const mesh = m as THREE.Mesh, f = mesh.geometry as THREE.PlaneGeometry;
        if (f.type === 'PlaneGeometry') { mesh.layers.set(DETAIL_LAYER); this.signs.push({ m: mesh, at: mesh.getWorldPosition(new THREE.Vector3()), far: 26 + 24 * Math.max(f.parameters.width, f.parameters.height) }); } // chữ soi ngược dưới nước không ai đọc, khỏi vẽ
        else if (this.lite && DRY.has(fn.name)) mesh.layers.set(DETAIL_LAYER);
      } if (!extra) steady(g, fn === B.island ? this.sky.colors.night : undefined); else lampLight(g, [...extra.map(([x, y, z, r]) => ({ p: new THREE.Vector3(x, y, z), r })), ...k.lamps.map((l) => ({ p: l.p, r: Math.max(1.6, l.r * 1.3) }))]);
    };
    kit(B.station, [[-13.4, PLAZA_Y + 1.2, 41.5, 5]]); kit(B.ryokan, [[-52.5, 4, 42.5, 5], ...[3.6, 6.5, 9.5, 12.4].flatMap((y): Extra => [[-59, y, 46.4, 3.4], [-45, y, 46.4, 3.4]])]); kit(B.promenade); kit(B.cherryWalk); kit(B.cape); kit(B.trail);
    kit(B.skyGate, [[GATE.x - 1.9, GATE.y + 0.5, GATE.z + 2.2, 5], [GATE.x + 1.9, GATE.y + 0.5, GATE.z + 2.2, 5]]); kit(B.park); kit(H.hanami);
    kit((k) => { B.mainPier(k); B.boatDock(k); }); kit(B.swanDock);
    kit((k) => { const { x, z } = SHUTTERBUG; k.at(x - 0.1, height(x - 0.1, z - 0.8) - 0.02, z - 0.8, -0.1, () => H.tripod(k)); });
    kit((k) => { k.at(EASEL.x, height(EASEL.x, EASEL.z), EASEL.z, 0.3, () => B.easel(k)); k.block(0.9, 0.7, EASEL.x, EASEL.z, 1.5); });
    let bath = new THREE.Vector3(); kit((k) => { bath = B.footbath(k, BATH.x, BATH.z); });
    const S = H.STALL, grill = new THREE.Vector3(S.x + 0.68 * Math.sin(S.ry) - 0.35 * Math.cos(S.ry), height(S.x, S.z) + 1.15, S.z + 0.68 * Math.cos(S.ry) + 0.35 * Math.sin(S.ry));
    this.scene.add(new Smoke([grill], this.sky.uniforms(), { puffs: 14, height: 2.6, width: 1, alpha: 0.4 }).mesh);
    this.scene.add(new Smoke([bath, bath.clone().add(new THREE.Vector3(0.9, 0, 0.2)), bath.clone().add(new THREE.Vector3(-0.9, 0, -0.2))], this.sky.uniforms(), { puffs: 12, height: 2.4, width: 1.2, alpha: 0.42 }).mesh);
    let road!: THREE.CatmullRomCurve3; kit((k) => { road = B.greatBridge(k); }, null); kit(B.island, null);
    // Rừng trên đảo, về đêm chìm cùng màu với bờ bên kia
    const trees: Standee[] = [], I = B.ISLAND;
    for (let i = 0; i < 420; i++) { const a = i * 2.399, d = Math.sqrt(i / 420) * 0.9, x = I.x + Math.cos(a) * d * I.rx, z = I.z + Math.sin(a) * d * I.rz, y = B.islandHeight(x, z), n = noise2(x * 0.13, z * 0.13); if (y < 0.9 || i % 5 < 2 || (Math.abs(x - I.x - 8) < 5 && z > I.z + 4)) continue; trees.push({ x, z, y: y - 0.4, s: 0.66 + n * 0.45, round: n > 0.42, cell: i % 4, tint: n > 0.42 ? (i % 11 === 0 ? '#f4cdd6' : ['#7fa35c', '#6f9a5c', '#8aa963'][i % 3]) : ['#476f5a', '#3f6552', '#517a5e'][i % 3] }); }
    plantStandees(this.scene, standeeMaterial(this.sky, this.lite, 1), trees, 900, 'rừng trên đảo');
    return new BridgeCars(road);
  }

  // ——— Thuyền ———
  private buildBoats() {
    const k = new Kit(); B.appare(k);
    const body = k.finish(); this.boat.add(body, this.wake.mesh);
    const halo = this.glows(k.lamps); halo.removeFromParent(); this.boat.add(halo);
    this.boat.position.set(35, 0, BOAT_DOCK.tee.z0 - 2.95); this.boat.rotation.y = -Math.PI / 2;
    this.scene.add(this.boat);
    this.riders = new Crowd({ height: () => B.APPARE.deck, seed: 9, yukata: 0.35, umbrella: 0, standers: [{ x: 0, z: -2.05, face: 0, pose: 'stand', yukata: false }, { x: -0.9, z: 1.12, face: 0.1, pose: 'sit', lift: 0.28 }, { x: -0.2, z: 1.12, face: 0, pose: 'sit', lift: 0.28, yukata: true }, { x: 1.95, z: 2.3, face: 1.35, pose: 'photo' }, { x: 2, z: 1.35, face: 1.6, pose: 'point' }, { x: -2, z: 3.9, face: -1.1, pose: 'look', yukata: true }, { x: -1.95, z: -0.4, face: -1.6, pose: 'photo' }] });
    this.boat.add(this.riders.group);
    const petal = new Kit(); H.petalBoat(petal, (q) => B.rowboat(q, '#7d5f45', '#a5855f')); const pb = petal.finish(); pb.position.set(H.PETAL_BOAT.x, 0.02, H.PETAL_BOAT.z); pb.rotation.y = H.PETAL_BOAT.yaw; this.scene.add(pb); this.petalBoat = pb;
    const row = new Kit(); B.rowboat(row); const g = row.finish(); g.position.set(PIER.end.x0 - 1.15, 0.02, PIER.end.z0 + 2.1); g.rotation.y = Math.PI - 0.16; g.name = 'rowboat';
    this.scene.add(g); this.rowboat = g;
    const P = (x: number, z: number) => new THREE.Vector3(x, 0, z), Z = BOAT_DOCK.tee.z0 - 2.95;
    this.ride({
      id: 'fj-appare', ja: '{遊覧船|ゆうらんせん} あっぱれ', romaji: 'Yūransen Appare', vi: 'Lên thuyền ngắm cảnh', object: this.boat, seconds: 46, seat: B.APPARE.seat, dist: 7.4, yaw: -1.1, end: { x: 33, z: -16, yaw: 0 },
      curve: new THREE.CatmullRomCurve3([P(35, Z), P(14, -30), P(-14, -52), P(-52, -66), P(-92, -84), P(-116, -124), P(-104, -172), P(-58, -206), P(6, -214), P(66, -194), P(106, -148), P(112, -92), P(88, -46), P(60, -25), P(35, Z)], false, 'centripetal'),
    }, 35.2, -16.1);
  }
  private rowboat = new THREE.Object3D();
  private petalBoat = new THREE.Object3D();

  // ——— Đèn đêm ———
  private nightLights() {
    const list: { x: number; z: number; r: number; power?: number; y?: number }[] = [];
    for (const [x, z] of BONBORI) list.push({ x, z: z + (z > sakuraWalk(x) ? -0.3 : 0.3), r: 3.4 });
    for (const [x, z] of B.PLAZA_LAMPS) list.push({ x, z, r: 7.4, power: 1.15 });
    const L = WINDOWS[6]; for (const x of [L - 3.6, L, L + 3.6]) list.push({ x, z: sakuraWalk(x) - 3.4, r: 2.6 });
    list.push({ x: H.STALL.x, z: H.STALL.z - 1.8, r: 4.6, power: 1.2 }, { x: -13.4, z: 42.4, r: 6.5, power: 1.3 }, { x: -52.5, z: 43, r: 7, power: 1.4 }, { x: -60, z: 45.6, r: 4.4 }, { x: -44, z: 45.8, r: 4.4 }, { x: 27.2, z: 6.6, r: 3.6 }, { x: 99.7, z: 34.5, r: 8, power: 1.2 }, { x: -26.6, z: 37.2, r: 3.8 }, { x: GATE.x - 3.1, z: GATE.z + 1.1, r: 2.4, y: GATE.y }, { x: GATE.x + 3.1, z: GATE.z + 1.1, r: 2.4, y: GATE.y }, { x: GATE.x, z: CLEARING.z + 10.6, r: 3.2, y: CLEARING.y });
    for (const [x, z] of [[-147.4, -2.4], [-158.6, -14.6]]) list.push({ x, z, r: 3 });
    for (const { x, z } of B.footLights()) list.push({ x, z, r: 3.2, power: 1.25 });
    for (const [x, d] of [[58, 1.7], [70, 1.7], [92, -1.62], [106, -1.62], [118, 1.7]]) list.push({ x, z: gardenWalk(x) + d, r: 3.2 });
    list.push({ x: HOKORA_AT.x - 0.4, z: HOKORA_AT.z + 1.6, r: 2.6 });
    for (const x of [9.8, 14.6, 19.4]) list.push({ x, z: 55.2, r: 3.4, y: PLATFORM.y });
    list.push({ x: PIER.end.x1 - 0.5, z: PIER.end.z0 + 1, r: 1.7, power: 1.2, y: PIER.y - 0.06 });
    this.scene.add(lightPools(list));
  }

  // ——— Người ———
  private people(lite: boolean): { crowd: Crowd; x0: number; x1: number }[] {
    const at = (x: number, z: number, face: number, pose: Stander['pose'], lift = 0, yukata?: boolean): Stander => ({ x, z, face, pose, lift, yukata }), N = Math.PI, SEAT = 0.29, bench = WINDOWS[2] + 1.5;
    // Mỗi tấm bạt ba bốn người ngồi quây quanh hộp cơm
    const picnics = H.PICNICS.flatMap(([x, z, ry, w, d], k) => [0, 1, 2, 3].filter((i) => i < 3 || k % 2 === 0).map((i) => { const lx = (i % 2 ? 1 : -1) * (w / 2 - 0.42), lz = (i < 2 ? 1 : -1) * (d / 2 - 0.42), c = Math.cos(ry), s = Math.sin(ry); return at(x + lx * c + lz * s, z - lx * s + lz * c, Math.atan2(-lx, -lz) + ry, 'sit', -0.06); }));
    const walks: Walkway[] = [
      { pts: [[-2.8, 29], [-2.7, 21], [-2.6, 12]], count: 2, w: 1.4 }, { pts: [[2.8, 27], [2.8, 20], [2.6, 11.5]], count: 2, w: 1.4 },
      { pts: [[-22, 8], [-6, 7.2], [10, 7.4], [28, 5.6], [46, 5.6]], count: 3, w: 2.6 },
      { pts: [[-27, sakuraWalk(-27)], [-48, sakuraWalk(-48)], [-72, sakuraWalk(-72)], [-96, sakuraWalk(-96)], [-116, sakuraWalk(-116)]], count: 6, w: 2 },
      { pts: Array.from({ length: 9 }, (_, i): [number, number] => { const x = 54 + i * 9; return [x, gardenWalk(x)]; }), count: 5, w: 2 },
    ];
    const standers = [
      at(13.4, 6.6, N, 'photo'), at(12.2, 7, N + 0.2, 'look', 0, true), at(-16.2, 6, N - 0.1, 'photo'), at(-78, sakuraWalk(-78) - 2.6, N - 0.3, 'look'), at(-77, sakuraWalk(-77) - 2.7, N - 0.5, 'point', 0, true), at(104.4, 31.9, N, 'photo'), at(79.4, gardenWalk(79.4) + 1.1, N, 'look'), at(12.4, 55.3, N, 'stand'),
      // Đôi bạn trên ghế sát mép nước, người chụp ảnh ở mũi đá, chủ quầy và khách
      at(bench - 0.38, sakuraWalk(bench) - 2.6, N - 0.1, 'sit', SEAT), at(bench + 0.36, sakuraWalk(bench) - 2.68, N + 0.15, 'sit', SEAT, true), at(SHUTTERBUG.x, SHUTTERBUG.z, N - 0.1, 'photo'), at(-56.7, sakuraWalk(-56.7) + 3.22, N, 'sit', SEAT, true), at(96.4, 35.2, N + 0.4, 'sit', 0.05),
      at(H.STALL.x + 0.1, H.STALL.z + 0.1, H.STALL.ry, 'stand', 0.1, true), at(H.STALL.x - 1.2, H.STALL.z - 2.5, 0.5, 'look'), at(H.STALL.x - 0.4, H.STALL.z - 2.8, 0.2, 'stand', 0, true), ...picnics.flat(),
    ];
    return ([[-200, -21], [-21, 51], [51, 140]] as const).map(([x0, x1], i) => {
      const mine = (x: number) => x >= x0 && x < x1, mid = (w: Walkway) => { const p = w.pts; return p[Math.floor(p.length / 2)][0]; };
      return { x0, x1, crowd: new Crowd({ height: groundAt, lite, seed: 5 + i, yukata: 0.3, umbrella: 0.14, walks: walks.filter((w) => mine(mid(w))), standers: standers.filter((p) => mine(p.x)) }) };
    });
  }

  // ——— Nội dung học ———
  private places() {
    this.stop(5.9, 55.4, 3);
    this.word('fj-mizuumi', 14, 3.2, 1.1, 2.8);
    this.word('fj-yama', -6.8, 4.9, 1.5, 2.4);
    this.word('fj-sakasafuji', -0.6, -26, 1.3, 2.4);
    this.word('fj-hakucho', -40, -14.6, 2.0, 2.8);
    this.word('fj-fune', 28.6, -16, 2.6, 2.8);
    this.word('fj-shima', -63, sakuraWalk(-63) - 1.6, 1.4, 2.4);
    this.word('fj-ryokan', -52.5, 41.2, 2.3, 3);
    this.word('fj-onsen', -26.6, 37.3, 1.7, 2.6);
    this.word('fj-mori', TRAIL_STEPS[42].x, TRAIL_STEPS[42].z, 1.7, 2.6);
    this.word('fj-sora', GATE.x, GATE.z + 1.1, 2.9, 2.2);
    this.word('fj-koen', 53.2, 13.6, 1.5, 2.6);
    this.word('fj-kumo', 99.8, 34.6, 3.0, 2.8);
    this.word('fj-yuki', 129.7, 1.5, 1.7, 2.2);
  }

  // ——— Khung cảnh ———
  private composeViews() {
    const S = this.fuji.summit;
    /** Điểm nhìn cách máy 900 m, lệch trái đỉnh núi `left` độ và cao `y`. */
    const beside = (from: V3, left: number, y: number): V3 => { const b = Math.atan2(S.x - from[0], from[2] - S.z) - (left * Math.PI) / 180; return [from[0] + Math.sin(b) * 900, y, from[2] - Math.cos(b) * 900]; };
    /** Màn hình ngang dùng `wide`; màn hình dọc quay máy riêng. Các điểm ngắm đọc lại mỗi khung hình nên xoay điện thoại là đổi theo. */
    const aim = (from: V3, wide: V3, left: number, y: number): V3 => (upright() ? beside(from, left, y) : wide);
    this.view({ id: 'v-sakasa', ja: '{逆|さか}さ{富士|ふじ}', romaji: 'Sakasa-Fuji', vi: 'Núi Phú Sĩ soi bóng ngược', x: 0, z: -22, from: [0.5, 2.75, -21.4], to: [-0.5, 2.6, -22.3], at: [S.x + 60, 170, S.z], fov: 43, best: 0, shadow: 40 }, 2.2);
    const sak: V3 = [-113.4, 3.3, 21.4]; this.view({ id: 'v-sakura', ja: '{桜|さくら}と {富士山|ふじさん}', romaji: 'Sakura to Fujisan', vi: 'Hoa anh đào ven hồ và núi Phú Sĩ', x: -113, z: sakuraWalk(-113), from: sak, to: [-114.4, 3.1, 20.8], get at() { return aim(sak, [-440, 118, -900], 4, 165); }, fov: 50, best: 0, shadow: 60 }, 2.6);
    const han: V3 = [121.6, 2.95, 4.6]; this.view({ id: 'v-hana', ja: '{花|はな}の {大石公園|おおいしこうえん}', romaji: 'Hana no Ōishi Kōen', vi: 'Dải hoa ở công viên Ōishi', x: 117.4, z: gardenWalk(117.4) - 0.2, from: han, to: [118.6, 2.75, 5], get at() { return aim(han, [-190, 24, -800], 5, 80); }, fov: 50, best: 1, shadow: 60 });
    // Máy đặt sao cho đỉnh núi nằm dưới thanh xà một khoảng trời bằng nửa bề dày xà
    this.view({ id: 'v-torii', ja: '{天空|てんくう}の {鳥居|とりい}', romaji: 'Tenkū no torii', vi: 'Cổng torii giữa trời', x: GATE.x, z: 124.4, from: [GATE.x - 0.05, CLEARING.y + 2.5, 129.4], to: [GATE.x + 0.02, CLEARING.y + 2.72, 128.4], at: [S.x, 175, S.z], fov: 46, best: 1, shadow: 34 }, 2.4);
    const oha: V3 = [-181.6, 7.2, -12.6]; this.view({ id: 'v-ohashi', ja: '{産屋ヶ崎|うぶやがさき}と {大橋|おおはし}', romaji: 'Ubuyagasaki to Ōhashi', vi: 'Mũi Ubuyagasaki và cây cầu lớn', x: -180.4, z: -13.4, from: oha, to: [-181, 6.9, -13.6], get at() { return aim(oha, [-255, 40, -900], 11, 110); }, fov: 50, best: 2, shadow: 46 }, 2.4);
    const yoz: V3 = [-47.2, 2, 11.8]; this.view({ id: 'v-yozakura', ja: '{夜桜|よざくら}と {白鳥|はくちょう}', romaji: 'Yozakura to hakuchō', vi: 'Hoa đêm và đàn thiên nga ngủ', x: -46.6, z: sakuraWalk(-46.6), from: yoz, to: [-46.7, 1.95, 12.2], get at() { return aim(yoz, [128, 142, -800], -6, 170); }, fov: 53, best: 3, shadow: 50 }, 2.4);
    // Lướt dọc bờ hoa soi bóng, qua đàn thiên nga và thuyền đỏ, rồi mới quay ra ngọn núi và lùi về trước ga.
    // Các điểm nhìn đặt gần (dưới 100 m) để máy quay lia đều tay.
    this.intro = [
      { from: [-97, 3.4, -7], at: [-128, 7, 9], fov: 46 },
      { from: [-59, 2.4, -31], at: [-30, 3.4, -11], fov: 46 },
      { from: [10, 3.8, -43], at: [58, 6, -8], fov: 48 },
      { from: [1.2, 2.9, -13], at: [-0.5, 13.5, -95], fov: 44 },
      { from: [0, 5.1, 45.4], at: [0, 1.5, -20], fov: 52 },
    ];
  }

  // ——— Hoạt cảnh ———
  update(dt: number, player: THREE.Vector3, focus: THREE.Vector3 = player, eye: THREE.Vector3 = player) {
    super.update(dt, player, focus, eye);
    // Ở điểm ngắm và trong phim, vùng bóng đổ bám theo ống kính chứ không theo người: lúc ấy không vén lá
    const reach = this.sky.shadowRange * 0.62, off = (p: THREE.Vector3) => Math.abs(Math.hypot(focus.x - p.x, focus.z - p.z) - reach);
    veil.uClear.value = off(eye) < off(player) ? 0 : 1; veil.uMan.value.set(player.x, player.y + 1.1, player.z);
    this.detail.update(eye);
    for (const m of this.fine) m.visible = eye.distanceTo(m.boundingSphere!.center) < m.boundingSphere!.radius + 60;
    const lit = this.sky.shadowRange + (this.lite ? 0 : 14); for (const c of this.casters) c.m.castShadow = Math.hypot(c.at.x - focus.x, c.at.z - focus.z) < lit + c.r;
    for (const { at, list } of this.movers) { const p = at instanceof THREE.Vector3 ? at : at.position, on = Math.hypot(p.x - focus.x, p.z - focus.z) < lit + 16; for (const m of list) m.castShadow = on; }
    for (const q of this.signs) q.m.visible = eye.distanceTo(q.at) < q.far;
    for (const { crowd, x0, x1 } of this.crowds) {
      crowd.group.visible = Math.hypot(Math.max(x0 - eye.x, 0, eye.x - x1), eye.z - 12) < 105; if (!crowd.group.visible) continue;
      if (this.lite) for (const m of crowd.group.children) m.castShadow = focus.x > x0 - 20 && focus.x < x1 + 20;
    }
    this.riders.group.visible = eye.distanceTo(this.boat.position) < 95;
    // Hai người có lời thoại: đứng quá xa thì chỉ còn vài điểm ảnh
    this.folk ??= this.npcs.flatMap((n) => { const root = this.scene.children.find((c) => c.position.x === n.x && c.position.z === n.z); return root ? [{ root, x: n.x, z: n.z }] : []; });
    for (const f of this.folk) if (Math.hypot(f.x - eye.x, f.z - eye.z) > 70) f.root.visible = false;
  }
  protected tick(dt: number, t: number, focus: THREE.Vector3) {
    this.clock += dt;
    this.fuji.update(dt, t);
    const night = this.sky.colors.night.value;
    // Sương sớm tan dần tới trưa, chiều muộn lại phảng phất; gió trưa làm mặt hồ gợn thêm
    const want = [1, 0.12, 0.42, 0.55][this.sky.period], wind = [0.11, 0.24, 0.16, 0.13][this.sky.period], k = dt > 0.5 || this.clock < 0.2 ? 1 : damp(0.7, dt);
    this.mist.amount.value += (want - this.mist.amount.value) * k;
    this.water.material.uniforms.uRipple.value += (wind - this.water.material.uniforms.uRipple.value) * k;
    this.fuji.cap += ((this.sky.period === 2 ? 0.85 : 0) - this.fuji.cap) * k;
    this.painted.visible = !quality.mirror;
    this.swans.update(dt, t, night > 0.6);
    this.wake.update(dt, this.boat);
    this.cars.update(t);
    this.ambience.chime = focus.y > CLEARING.y - 1 && focus.x > -116 ? 1 : 0; // chuông gió trên giá ema
    this.trail.update(dt, this.boat, B.APPARE.stern); this.riders.update(dt);
    // Bước ra khỏi vòm hoa trước ga: núi hiện trọn cùng một cơn gió cánh hoa
    const north = focus.z > 29; if (this.wasNorth && !north && Math.abs(focus.x) < 9) { this.gust = 1; this.play('uguisu', 0.8); } this.wasNorth = north; this.gust = Math.max(0, this.gust - dt / 7);
    this.petalBoat.position.y = 0.02 + Math.sin(t * 0.9 + 2) * 0.016; this.petalBoat.rotation.z = Math.sin(t * 0.7) * 0.02;
    this.rowboat.position.y = 0.02 + Math.sin(t * 1.1) * 0.018; this.rowboat.rotation.z = Math.sin(t * 0.8) * 0.022;
    for (const c of this.crowds) if (c.crowd.group.visible) c.crowd.update(dt, focus);
    this.runTrain(t);
  }
  /** Tàu hai toa: chui khỏi hầm, dừng ở ga cuối rồi quay lại. Một vòng 70 giây. */
  private runTrain(t: number) {
    const q = (t + 14) % 70, away = TUNNEL_X + 40, stop = 8.5, ease = (v: number) => 1 - Math.pow(1 - clamp(v, 0, 1), 2.4);
    const x = q < 16 ? lerp(away, stop, ease(q / 16)) : q < 34 ? stop : lerp(away, stop, ease(1 - (q - 34) / 16));
    this.train.group.position.x = x; this.train.group.visible = x < TUNNEL_X + 26;
  }
}
