import * as THREE from 'three';
import type { Look } from '../../characters/avatar';
import { clamp, damp, lerp, noise2 } from '../../core/math';
import { DETAIL_LAYER, quality } from '../../render/quality';
import { Water } from '../../render/water';
import { Crowd, type Stander } from '../crowd';
import { Kit } from '../kit';
import { FUJI_SKY, MountFuji } from '../landmarks/fuji';
import { Region, type Cue, type NpcPlace } from '../region';
import { Smoke } from '../temple-kit';
import { Train } from '../train';
import * as B from './fuji-build';
import { buildFlora, farTrees, type Item } from './fuji-flora';
import { land, ways } from './fuji-ground';
import { BOAT_DOCK, CLEARING, FLOORS, GATE, HOKORA_AT, PIER, PLATFORM, PLAZA_Y, RAIL_Z, TRAIL_STEPS, TUNNEL_X, areaAt, gardenWalk, groundAt, height, onWood, outside, sakuraWalk, wayDist } from './fuji-layout';
import { BridgeCars, Swans, Wake, birds, lakeMist, lampLight, lightPools, milkyWay, paintedReflection, steady } from './fuji-life';

const LOOKS: Record<string, Look> = {
  minato: { skin: '#eec39c', hair: 'bob', hairColor: '#2b2126', outfit: 'hoodie', color: '#f4efe4', accent: '#2f5f8a', hat: 'cap', scale: 1.04 },
  haru: { skin: '#f3d3b8', hair: 'bun', hairColor: '#d8d3cd', outfit: 'yukata', color: '#6f7fae', accent: '#e7c9a0', scale: 0.96 },
};
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
/** Chỗ bà Haru đặt giá vẽ. */
const EASEL = { x: 76.6, z: 19.8 };

/** Hồ Kawaguchi: ga nhỏ, cầu gỗ hướng thẳng về đỉnh Phú Sĩ, vòm anh đào, vườn hoa Oishi, mũi Ubuyagasaki và cổng trời. */
export default class Fuji extends Region {
  readonly npcs: NpcPlace[] = [
    { id: 'fj-minato', x: -30.4, z: 5.4, face: 0.35, look: LOOKS.minato },
    { id: 'fj-haru', x: EASEL.x + 1.15, z: EASEL.z + 0.75, face: -2.5, look: LOOKS.haru },
  ];
  readonly fuji: MountFuji;
  private water: Water;
  private mist: ReturnType<typeof lakeMist>;
  private swans = new Swans();
  private boat = new THREE.Group();
  private wake: Wake;
  private cars: BridgeCars;
  private train = new Train(RAIL_Z, { y: PLAZA_Y + 0.2, band: '#2f6fa8', body: '#f3efe4', cars: 2 });
  private crowd: Crowd;
  private clock = 0;
  private painted: THREE.Mesh;
  /** Cỏ, dương xỉ, cánh hoa rụng theo từng ô: ở xa nhỏ hơn một điểm ảnh nên khỏi vẽ. */
  private fine: THREE.InstancedMesh[] = [];

  constructor(lite: boolean) {
    super(lite, FUJI_SKY);
    this.petals.mesh.renderOrder = 4; // cánh hoa bay vẽ sau mặt nước, nếu không sẽ hoà với đáy hồ tối
    this.spawn = { x: 0, z: 39, yaw: 0 };
    this.arrival = 0;
    this.limits = { x0: -196, x1: 140, z0: -40, z1: 136 };
    this.ambience = { wind: 0.5, water: 0.75, birds: 1, insects: 0.8 };
    this.fuji = new MountFuji(this.sky, { lite });
    const mountain = this.fuji.group.children[0] as THREE.Mesh;
    mountain.frustumCulled = true; // thân núi không đổi hình trong shader, quay lưng lại thì khỏi vẽ
    this.scene.add(this.painted = paintedReflection(mountain));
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
    this.wake = new Wake(this.sky);
    this.buildBoats();
    const flora = buildFlora(this.sky, lite, (x, z, pad) => this.colliders.some((c) => x > c.x0 - pad && x < c.x1 + pad && z > c.z0 - pad && z < c.z1 + pad) || FLOORS.some((c) => x > c.x0 - pad && x < c.x1 + pad && z > c.z0 - pad && z < c.z1 + pad) || this.npcs.some((n) => Math.hypot(n.x - x, n.z - z) < 1.2 + pad));
    this.posts.push(...flora.posts);
    this.scene.add(flora.group);
    flora.group.traverse((o) => { if (o instanceof THREE.InstancedMesh && o.layers.isEnabled(DETAIL_LAYER) && o.boundingSphere) this.fine.push(o); });
    this.nightLights();
    this.crowd = this.people(lite);
    this.scene.add(this.crowd.group);
    this.crowd.block(this);
    this.places();
    this.composeViews();
  }

  height(x: number, z: number) { return height(x, z); }
  ground(x: number, z: number) { return groundAt(x, z); }
  area(x: number, z: number) { return areaAt(x, z); }
  surface(x: number, z: number) { return onWood(x, z) ? 'wood' as const : wayDist(x, z) < 0 || z > PLATFORM.z0 ? 'stone' as const : 'grass' as const; }
  petalRain(p: THREE.Vector3) { return p.z > 45 && p.x < -90 ? 0.12 : p.x < -143 ? 0.3 : p.x < -21 ? 1 : p.x > 48 ? 0.14 : p.z < 2 ? 0.1 : 0.42; }
  inspect(id: string): Cue | null { return id === 'fj-fune' ? 'horn' : id === 'fj-mizuumi' ? 'splash' : null; }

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

  /** Tàu đang đậu thì camera dừng lại bên này thân tàu. */
  cameraRoom(origin: THREE.Vector3, dir: THREE.Vector3, want: number) {
    const room = super.cameraRoom(origin, dir, want), side = RAIL_Z - 1.6;
    return origin.z < side && origin.z > PLATFORM.z0 - 4 && dir.z > 0.05 && Math.abs(this.train.group.position.x - origin.x) < 18 ? Math.max(0.6, Math.min(room, (side - origin.z) / dir.z)) : room;
  }

  // ——— Công trình ———
  private buildings() {
    type Extra = [number, number, number, number][];
    const kit = (fn: (k: Kit) => void, extra: Extra | null = []) => {
      const k = new Kit(); fn(k);
      const g = this.addKit(k); if (!extra) steady(g); else lampLight(g, [...extra.map(([x, y, z, r]) => ({ p: new THREE.Vector3(x, y, z), r })), ...k.lamps.map((l) => ({ p: l.p, r: Math.max(1.6, l.r * 1.3) }))]);
    };
    const T = CLEARING.y;
    kit(B.station, [[-13.4, PLAZA_Y + 1.2, 41.5, 5]]); kit(B.ryokan, [[-52.5, 4, 42.5, 6]]); kit(B.promenade); kit(B.cherryWalk); kit(B.cape); kit(B.trail);
    kit(B.skyGate, [[GATE.x - 1.5, T + 0.5, GATE.z + 2.6, 4.6], [GATE.x + 1.5, T + 0.5, GATE.z + 2.6, 4.6]]); kit(B.park);
    kit((k) => { B.mainPier(k); B.boatDock(k); }); kit(B.swanDock);
    kit((k) => { k.at(EASEL.x, height(EASEL.x, EASEL.z), EASEL.z, 0.3, () => B.easel(k)); k.block(0.9, 0.7, EASEL.x, EASEL.z, 1.5); });
    let bath = new THREE.Vector3(); kit((k) => { bath = B.footbath(k, -26.6, 39.8); });
    this.scene.add(new Smoke([bath, bath.clone().add(new THREE.Vector3(0.9, 0, 0.2)), bath.clone().add(new THREE.Vector3(-0.9, 0, -0.2))], this.sky.uniforms(), { puffs: 12, height: 2.4, width: 1.2, alpha: 0.42 }).mesh);
    let road!: THREE.CatmullRomCurve3; kit((k) => { road = B.greatBridge(k); }, null); kit(B.island, null);
    // Rừng trên đảo
    const trees: (Item & { round: boolean })[] = [], I = B.ISLAND;
    for (let i = 0; i < 420; i++) { const a = i * 2.399, d = Math.sqrt(i / 420) * 0.9, x = I.x + Math.cos(a) * d * I.rx, z = I.z + Math.sin(a) * d * I.rz, y = B.islandHeight(x, z); if (y < 0.9 || (i % 5 < 2) || (Math.abs(x - I.x - 8) < 5 && z > I.z + 4)) continue; const n = noise2(x * 0.13, z * 0.13); trees.push({ x, z, y: y - 0.4, ry: a, s: 0.72 + n * 0.5, round: n > 0.42, tint: n > 0.42 ? (i % 11 === 0 ? '#f4cdd6' : ['#7fa35c', '#6f9a5c', '#8aa963'][i % 3]) : ['#476f5a', '#3f6552', '#517a5e'][i % 3] }); }
    farTrees(this.scene, trees, 900);
    return new BridgeCars(road);
  }

  // ——— Thuyền ———
  private buildBoats() {
    const k = new Kit(); B.appare(k);
    const body = k.finish(); this.boat.add(body, this.wake.mesh);
    const halo = this.glows(k.lamps); halo.removeFromParent(); this.boat.add(halo);
    this.boat.position.set(35, 0, BOAT_DOCK.tee.z0 - 2.95); this.boat.rotation.y = -Math.PI / 2;
    this.scene.add(this.boat);
    const row = new Kit(); B.rowboat(row); const g = row.finish(); g.position.set(PIER.end.x0 - 1.15, 0.02, PIER.end.z0 + 2.1); g.rotation.y = Math.PI - 0.16; g.name = 'rowboat';
    this.scene.add(g); this.rowboat = g;
    const P = (x: number, z: number) => new THREE.Vector3(x, 0, z), Z = BOAT_DOCK.tee.z0 - 2.95;
    this.ride({
      id: 'fj-appare', ja: '{遊覧船|ゆうらんせん} あっぱれ', romaji: 'Yūransen Appare', vi: 'Lên thuyền ngắm cảnh', object: this.boat, seconds: 46, seat: B.APPARE.seat, dist: 8.2, end: { x: 33, z: -16, yaw: 0 },
      curve: new THREE.CatmullRomCurve3([P(35, Z), P(14, -30), P(-14, -52), P(-52, -66), P(-92, -84), P(-116, -124), P(-104, -172), P(-58, -206), P(6, -214), P(66, -194), P(106, -148), P(112, -92), P(88, -46), P(60, -25), P(35, Z)], false, 'centripetal'),
    }, 35.2, -16.1);
  }
  private rowboat = new THREE.Object3D();

  // ——— Đèn đêm ———
  private nightLights() {
    const list: { x: number; z: number; r: number; power?: number; y?: number }[] = [];
    for (let x = -29.5, i = 0; x > -138; x -= 6.4, i++) if (Math.abs(x + 34) > 2.6 || i % 2) list.push({ x, z: sakuraWalk(x) + (i % 2 ? 1.7 : -1.7), r: 3.4 });
    for (const [x, z] of [[-5.4, 14], [5.4, 14], [-5.4, 24.5], [5.4, 24.5], [-5.6, 41], [6.2, 41], [-20.6, 9.2], [21.5, 9.2], [46, 7.4]]) list.push({ x, z, r: 7.4, power: 1.15 });
    list.push({ x: -13.4, z: 42.4, r: 6.5, power: 1.3 }, { x: -52.5, z: 43, r: 7, power: 1.4 }, { x: 27.2, z: 6.6, r: 3.6 }, { x: 99.7, z: 34.5, r: 8, power: 1.2 }, { x: -26.6, z: 37.2, r: 3.8 }, { x: GATE.x - 2.9, z: GATE.z + 1.4, r: 3.4, y: CLEARING.y }, { x: GATE.x + 2.9, z: GATE.z + 1.4, r: 3.4, y: CLEARING.y });
    for (const [x, z] of [[-147.4, -2.4], [-158.6, -14.6]]) list.push({ x, z, r: 3 });
    for (const { x, z } of B.footLights()) list.push({ x, z, r: 3.2, power: 1.25 });
    for (const [x, d] of [[58, 1.7], [70, 1.7], [92, -1.62], [106, -1.62], [120, 1.7]]) list.push({ x, z: gardenWalk(x) + d, r: 3.2 });
    list.push({ x: HOKORA_AT.x + 1, z: HOKORA_AT.z + 0.6, r: 2.6 });
    for (const x of [9.8, 14.6, 19.4]) list.push({ x, z: 55.2, r: 3.4, y: PLATFORM.y });
    list.push({ x: PIER.end.x1 - 0.5, z: PIER.end.z0 + 1, r: 1.7, power: 1.2, y: PIER.y - 0.06 });
    this.scene.add(lightPools(list));
  }

  // ——— Người ———
  private people(lite: boolean) {
    const at = (x: number, z: number, face: number, pose: Stander['pose'], lift = 0, yukata?: boolean): Stander => ({ x, z, face, pose, lift, yukata }), N = Math.PI;
    return new Crowd({
      height: groundAt, lite, seed: 5, yukata: 0.3, umbrella: 0.14,
      walks: [
        { pts: [[-22, 8], [-6, 7.2], [10, 7.4], [28, 5.6], [46, 5.6]], count: 3, w: 2.6 },
        { pts: [[-27, sakuraWalk(-27)], [-48, sakuraWalk(-48)], [-72, sakuraWalk(-72)], [-96, sakuraWalk(-96)], [-116, sakuraWalk(-116)]], count: 6, w: 2 },
        { pts: Array.from({ length: 9 }, (_, i): [number, number] => { const x = 54 + i * 9; return [x, gardenWalk(x)]; }), count: 5, w: 2 },
      ],
      standers: [at(13.4, 6.6, N, 'photo'), at(12.2, 7, N + 0.2, 'look', 0, true), at(-16.2, 6, N - 0.1, 'photo'), at(-56, sakuraWalk(-56) + 2.42, N, 'sit', 0.02, true), at(-78, sakuraWalk(-78) + 1.2, 0.4, 'look'), at(-77, sakuraWalk(-77) + 1.4, -0.2, 'point', 0, true), at(104.4, 31.9, N, 'photo'), at(79.4, gardenWalk(79.4) + 1.1, N, 'look'), at(96.4, 35.2, N + 0.4, 'sit', 0.05), at(12.4, 55.3, N, 'stand')],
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
    this.word('fj-sora', GATE.x, GATE.z + 1.6, 2.9, 2.4);
    this.word('fj-koen', 53.2, 13.6, 1.5, 2.6);
    this.word('fj-kumo', 99.8, 34.6, 3.0, 2.8);
    this.word('fj-yuki', 129.7, 1.5, 1.7, 2.2);
  }

  // ——— Khung cảnh ———
  private composeViews() {
    const S = this.fuji.summit;
    this.view({ id: 'v-sakasa', ja: '{逆|さか}さ{富士|ふじ}', romaji: 'Sakasa-Fuji', vi: 'Núi Phú Sĩ soi bóng ngược', x: 0, z: -22, from: [0.5, 2.5, -20.4], to: [-0.5, 2.3, -21.6], at: [S.x + 60, 170, S.z], fov: 43, best: 0, shadow: 40 }, 2.2);
    this.view({ id: 'v-sakura', ja: '{桜|さくら}と {富士山|ふじさん}', romaji: 'Sakura to Fujisan', vi: 'Hoa anh đào ven hồ và núi Phú Sĩ', x: -113, z: sakuraWalk(-113), from: [-108, 3.2, 20.6], to: [-109.2, 3, 20], at: [-440, 118, -900], fov: 50, best: 0, shadow: 60 }, 2.6);
    this.view({ id: 'v-hana', ja: '{花|はな}の {大石公園|おおいしこうえん}', romaji: 'Hana no Ōishi kōen', vi: 'Dải hoa ở công viên Oishi', x: 119, z: gardenWalk(119) - 0.4, from: [121.6, 2.95, 4.6], to: [118.6, 2.75, 5], at: [-190, 24, -800], fov: 50, best: 1, shadow: 60 });
    this.view({ id: 'v-torii', ja: '{天空|てんくう}の {鳥居|とりい}', romaji: 'Tenkū no torii', vi: 'Cổng torii giữa trời', x: GATE.x, z: 123.8, from: [GATE.x - 0.17, CLEARING.y + 1.36, 124], to: [GATE.x - 0.1, CLEARING.y + 1.4, 123], at: [S.x, 330, S.z], fov: 46, best: 1, shadow: 34 }, 2.4);
    this.view({ id: 'v-ohashi', ja: '{産屋ヶ崎|うぶやがさき}と {大橋|おおはし}', romaji: 'Ubuyagasaki to Ōhashi', vi: 'Mũi Ubuyagasaki và cây cầu lớn', x: -180.4, z: -13.4, from: [-181.6, 6.3, -11.4], to: [-181, 5.9, -12.8], at: [-255, 58, -900], fov: 50, best: 2, shadow: 46 }, 2.4);
    this.view({ id: 'v-yozakura', ja: '{夜桜|よざくら}と {白鳥|はくちょう}', romaji: 'Yozakura to hakuchō', vi: 'Hoa đêm và đàn thiên nga ngủ', x: -46.6, z: sakuraWalk(-46.6), from: [-47.2, 2, 11.8], to: [-46.7, 1.95, 12.2], at: [150, 95, -800], fov: 46, best: 3, shadow: 50 }, 2.4);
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
    for (const m of this.fine) m.visible = eye.distanceTo(m.boundingSphere!.center) < m.boundingSphere!.radius + 60;
    // Khách đi ngang sát ống kính thì tạm ẩn, để không che mất khung cảnh
    for (const b of this.crowd.people) if (Math.hypot(b.x - eye.x, b.z - eye.z) < 3) (this.crowd.group.getObjectByName(b.set ? 'crowd-yukata' : 'crowd-casual') as THREE.InstancedMesh).setMatrixAt(b.slot, GONE);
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
    this.rowboat.position.y = 0.02 + Math.sin(t * 1.1) * 0.018; this.rowboat.rotation.z = Math.sin(t * 0.8) * 0.022;
    this.crowd.update(dt, focus);
    this.runTrain(t);
  }
  /** Tàu hai toa: chui khỏi hầm, dừng ở ga cuối rồi quay lại. Một vòng 70 giây. */
  private runTrain(t: number) {
    const q = (t + 14) % 70, away = TUNNEL_X + 40, stop = 8.5, ease = (v: number) => 1 - Math.pow(1 - clamp(v, 0, 1), 2.4);
    const x = q < 16 ? lerp(away, stop, ease(q / 16)) : q < 34 ? stop : lerp(away, stop, ease(1 - (q - 34) / 16));
    this.train.group.position.x = x; this.train.group.visible = x < TUNNEL_X + 26;
  }
}
