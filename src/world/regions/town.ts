import * as THREE from 'three';
import type { Look } from '../../characters/avatar';
import { clamp, damp, noise2, rng, smooth } from '../../core/math';
import { Water } from '../../render/water';
import * as B from '../buildings';
import { lanternLit } from '../blossom';
import { Fireworks } from '../fireworks';
import { Kit } from '../kit';
import { MountFuji } from '../landmarks/fuji';
import { Flora, inRect, pathMesh, terrain, type TreeSpot } from '../nature';
import * as P from '../props';
import { Region, type Cue, type NpcPlace } from '../region';
import { Train } from '../train';
import { KOI } from './town-koi';
import { BAMBOO, BRIDGE, GARDEN, PADDIES, PATHS, POND, SHRINE, SPAWN, areaAt, groundAt, height, onBridge, pathDist, pondDist } from './town-layout';

const LOOKS: Record<string, Look> = {
  hana: { skin: '#f9dcc4', hair: 'bun', hairColor: '#3a2420', outfit: 'yukata', color: '#f08fa9', accent: '#8b3f75' },
  kenji: { skin: '#e8bd96', hair: 'short', hairColor: '#231d22', outfit: 'hoodie', color: '#26355f', accent: '#3a3a44', hat: 'hachimaki', apron: '#f4efe4', scale: 1.1 },
  sora: { skin: '#f3cba5', hair: 'short', hairColor: '#3a2a22', outfit: 'hoodie', color: '#57b3a5', accent: '#4a5f94', hat: 'cap', scale: 0.8 },
  kannushi: { skin: '#ecc8a6', hair: 'short', hairColor: '#e9e6e0', outfit: 'hakama', color: '#fbf8f0', accent: '#7fb0c9', hat: 'eboshi', beard: true, scale: 1.05 },
};

/** Thị trấn Sakuramachi: điểm khởi đầu, nơi có nhà và vườn của người chơi. */
export default class Town extends Region {
  readonly npcs: NpcPlace[] = [
    { id: 'hana', x: 2.3, z: 46.6, face: 0, look: LOOKS.hana },
    { id: 'kenji', x: -3.1, z: 37.0, face: Math.PI / 2, look: LOOKS.kenji },
    { id: 'sora', x: 20.2, z: 2.4, face: -1.2, look: LOOKS.sora },
    { id: 'kannushi', x: 3.0, z: -49.6, face: 0.3, look: LOOKS.kannushi },
  ];
  private koi: { g: THREE.Group; tail: THREE.Object3D; phase: number; speed: number; rad: number; cx: number; cz: number }[] = [];
  private train = new Train(69.6);
  private cat = new THREE.Group();
  readonly fireworks: Fireworks;
  private bell = new THREE.Group();
  private bellSwing = 0;
  private fuji: MountFuji;

  constructor(lite: boolean) {
    super(lite, { fuji: null, ridges: [], fog: [70, 420] });
    this.fuji = new MountFuji(this.sky, { distance: 1500, foot: 'plain', turn: -0.1, scale: 1.7, lite: true, z: 50, y: -4 });
    this.scene.add(this.fuji.group);
    this.spawn = { ...SPAWN, yaw: 0 };
    this.limits = { x0: -61, x1: 63, z0: -73, z1: 65.1 };
    this.scene.add(this.land(), pathMesh(PATHS, height));
    this.buildWater();
    this.buildTown();
    this.buildFlora(lite);
    this.buildKoi();
    this.scene.add(this.train.group);
    this.fireworks = new Fireworks(this.scene);
    this.stop(0, 63.6, 3.4);
    this.view({ id: 'v-street', ja: '{桜通|さくらどお}りと {富士山|ふじさん}', romaji: 'Sakura-dōri to Fujisan', vi: 'Phố hoa anh đào và núi Phú Sĩ', x: -1.9, z: 50.2, from: [-0.5, 1.6, 45], to: [-0.3, 2.3, 37], at: [7, 13.5, -60], fov: 44, best: 0, shadow: 60 });
    this.view({ id: 'v-bridge', ja: '{赤|あか}い {橋|はし}', romaji: 'Akai hashi', vi: 'Cầu đỏ trên ao cá chép', x: 24.5, z: 13.4, from: [23, 1.7, 15.5], to: [27, 1.5, 15], at: [36, 1.6, -8], fov: 46, best: 2, shadow: 46 });
  }

  height(x: number, z: number) { return height(x, z); }
  ground(x: number, z: number) { return groundAt(x, z); }
  area(x: number, z: number) { return areaAt(x, z); }
  surface(x: number, z: number) { return onBridge(x, z) ? 'wood' as const : pathDist(x, z) < 0 || z < -40 || z > 59 ? 'stone' as const : 'grass' as const; }
  petalRain(p: THREE.Vector3) { return p.x < -16 && p.z < 0 ? 0.25 : 1; }

  inspect(id: string): Cue | null {
    if (id === 'suzu') { this.bellSwing = 1; return 'bell'; }
    return id === 'neko' ? 'meow' : null;
  }

  protected confine(from: { x: number; z: number }, to: { x: number; z: number }) {
    if (to.z > 59.2) { if (Math.abs(from.x) > 13.6) to.z = 59.2; else to.x = clamp(to.x, -13.4, 13.4); }
    if (onBridge(from.x, from.z) && to.x > BRIDGE.x0 + 0.4 && to.x < BRIDGE.x1 - 0.4) to.z = clamp(to.z, BRIDGE.z - BRIDGE.half + 0.15, BRIDGE.z + BRIDGE.half - 0.15);
    if (!onBridge(to.x, to.z)) {
      const p = pondDist(to.x, to.z);
      if (p < 1.05) { to.x = POND.x + (to.x - POND.x) * (1.05 / p); to.z = POND.z + (to.z - POND.z) * (1.05 / p); }
    }
  }

  private land() {
    const C = (h: string) => new THREE.Color(h);
    const grassA = C('#8fb25d'), grassB = C('#a7c36d'), wood = C('#5f8f55'), sand = C('#dccfb2'), gravel = C('#d9d2c2'), mud = C('#8d7a5e');
    return terrain({ height, paint: (x, z, c) => {
      c.copy(grassA).lerp(grassB, noise2(x * 0.12, z * 0.12));
      c.lerp(wood, smooth(60, 76, Math.max(Math.abs(x), -z - 14)) * 0.8);
      c.lerp(gravel, smooth(-40.5, -42, z) * (1 - smooth(11, 13.5, Math.abs(x))) * smooth(-73, -71, z));
      c.lerp(sand, smooth(1.22, 1.06, pondDist(x, z)) * 0.9);
      if (z > 62) c.lerp(mud, 0.45 * smooth(62, 64, z) * smooth(86, 78, z));
      for (const p of PADDIES) if (inRect(p, x, z, 0.4)) c.lerp(mud, 0.8);
      if (inRect(GARDEN, x, z)) c.lerp(grassB, 0.6);
    } });
  }

  private buildWater() {
    const pond = new Water(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), this.sky.colors, { deep: '#2f7f86', alpha: 0.42, ripple: 0.5, mirror: 0.8, petals: 0.16, flow: [0.05, 0.03], reach: 26 });
    pond.scale.set(POND.rx * 1.05, 1, POND.rz * 1.05);
    pond.position.set(POND.x, POND.level, POND.z);
    this.scene.add(pond);
    for (const p of PADDIES) {
      const m = new Water(new THREE.PlaneGeometry(p.x1 - p.x0, p.z1 - p.z0).rotateX(-Math.PI / 2), this.sky.colors, { deep: '#7b8f6a', alpha: 0.5, ripple: 0.35, mirror: 0, flow: [0.03, 0] });
      m.position.set((p.x0 + p.x1) / 2, 0.08, (p.z0 + p.z1) / 2);
      this.scene.add(m);
    }
  }

  private buildTown() {
    const k = new Kit();
    const west = Math.PI / 2, east = -Math.PI / 2;

    // ——— Phố chính ———
    k.at(-7.7, 0, 36, west, () => B.machiya(k, { w: 9, d: 6.4, wall: '#f3e6cc', noren: { text: 'ラーメン', bg: '#c8321f' }, sign: { text: 'らーめん けんじ' }, banner: { text: 'ラーメン', bg: '#c8321f' }, lanterns: '#e6492f' }));
    k.at(-7.7, 0, 21.5, west, () => B.machiya(k, { w: 8.4, d: 6.4, tile: ['#4f6a5c', '#435b4f'], noren: { text: 'お茶', bg: '#3f6f4d' }, sign: { text: '茶房みどり', bg: '#dfe6c8' }, lanterns: '#fff0c9' }));
    k.at(8.2, 0, 36.4, east, () => B.konbini(k));
    k.at(7.7, 0, 20.5, east, () => B.machiya(k, { w: 8.4, d: 6.4, wall: '#efe0d4', tile: ['#6b4a57', '#5c3f4b'], noren: { text: '花', bg: '#8b4a78' }, sign: { text: '花屋はなこ', bg: '#f4dbe2' }, lanterns: '#ffd2dc' }));
    k.at(-7.9, 0, -1.5, west, () => B.machiya(k, { w: 8, d: 6, tall: true, noren: { text: '湯', bg: '#2f5597' }, sign: { text: '桜の湯' }, tile: ['#46536a', '#3a4559'], lanterns: '#fff0c9' }));
    k.at(8.4, 0, -4.5, east, () => B.machiya(k, { w: 7.4, d: 6, tall: false, wall: '#efe5d2', noren: { text: '傘', bg: '#35568f' }, sign: { text: '和傘屋' }, tile: ['#59627a', '#4b5369'] }));
    B.powerLines(k, k.group);
    k.at(3.75, 0, 29.6, east, () => { P.vending(k, '#d8432c', 'つめたい'); k.block(1.2, 0.9, 0, 0, 2); });
    k.at(3.75, 0, 28.3, east, () => { P.vending(k, '#2f6fb5', 'あたたかい'); k.block(1.2, 0.9, 0, 0, 2); });
    k.at(-3.35, 0, 43.6, west, () => P.postbox(k));
    k.at(-3.3, 0, 28.7, 0, () => P.lanternPost(k));
    k.at(-3.3, 0, 14.6, 0, () => P.lanternPost(k));
    k.at(3.4, 0, 14.6, Math.PI, () => P.lanternPost(k));
    k.at(3.4, 0, 6.2, Math.PI, () => P.lanternPost(k));
    k.at(-3.3, 0, 6.2, 0, () => P.lanternPost(k));
    // Hoa bày trước tiệm hoa
    const r = rng(8);
    for (let i = 0; i < 9; i++) {
      const z = 21.6 + (i % 5) * 0.62, x = 3.55 + Math.floor(i / 5) * 0.5, c = ['#e94f6b', '#f7c948', '#ffffff', '#b78bdc', '#f49ab4'][i % 5];
      k.cyl('#9a6a48', 0.17, 0.13, 0.3, x, 0, z, 8);
      for (let j = 0; j < 7; j++) k.ball(j % 3 ? c : '#5f9a55', 0.075, x + (r() - 0.5) * 0.28, 0.4 + r() * 0.17, z + (r() - 0.5) * 0.28);
    }
    this.posts.push({ x: 3.8, z: 22.9, r: 1.0 }, { x: -3.35, z: 43.6, r: 0.4 });
    this.word('ramen', -4.0, 33.7, 2.1, 3);
    this.word('ocha', -4.0, 19.4, 2.1, 3);
    this.word('konbini', 3.9, 38.2, 2.3, 3);
    this.word('hana', 3.7, 22.8, 1.1, 2.4);
    this.word('jihanki', 3.4, 28.9, 1.9, 2.4);
    this.word('posuto', -3.35, 43.6, 1.7, 2.2);
    this.word('chochin', -2.8, 14.6, 2.3, 2.4);

    // ——— Nhà ga ———
    B.station(k); B.rails(k);
    this.word('eki', -3.2, 55.4, 2.4, 3.2);
    this.word('densha', 0, 65.4, 1.8, 3.4);

    // ——— Nhà và vườn ———
    k.at(-35, 0, 3, 0, () => B.home(k));
    B.gardenFence(k);
    this.word('ie', -33, 7.2, 1.9, 3);
    this.word('jitensha', -30.7, 7.7, 1.2, 2.2);
    this.word('neko', -37.3, 8.0, 1.0, 2.2);
    this.spots.push({ id: 'garden', kind: 'garden', x: (GARDEN.x0 + GARDEN.x1) / 2, y: 1.6, z: GARDEN.z0 + 1.6, r: 2.4 });
    k.at(-29.5, 0, 12.2, 0, () => P.lanternPost(k));

    // ——— Ruộng lúa ———
    for (const p of PADDIES) {
      const w = p.x1 - p.x0, d = p.z1 - p.z0, cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2;
      for (const s of [-1, 1]) { k.box('#93835f', w + 1, 0.24, 0.5, cx, -0.02, cz + (s * d) / 2); k.box('#93835f', 0.5, 0.24, d + 0.6, cx + (s * w) / 2, -0.02, cz); }
      k.block(w, d, cx, cz, 0.6);
    }
    k.at(-28, 0.1, 42, Math.PI * 0.03, () => P.kakashi(k));
    this.word('tanbo', -40, 44.3, 1.1, 3.4);
    this.word('kakashi', -28, 43.6, 1.9, 3.2);

    // ——— Công viên hoa anh đào ———
    k.at(31, 0, 45.5, 0.4, () => P.picnic(k));
    k.at(22.5, 0, 50.5, Math.PI * 0.85, () => P.teaBench(k));
    k.at(38, 0, 32.6, 0.2, () => P.teaBench(k));
    k.at(19.5, 0, 41.6, 0, () => P.stoneLantern(k));
    this.word('sakura', 26, 43.6, 1.9, 3.2);

    // ——— Ao và cầu ———
    B.bridge(k); B.pondEdge(k, rng(31));
    this.posts.push({ x: BRIDGE.x0, z: BRIDGE.z - 1.6, r: 0.25 }, { x: BRIDGE.x0, z: BRIDGE.z + 1.6, r: 0.25 }, { x: BRIDGE.x1, z: BRIDGE.z - 1.6, r: 0.25 }, { x: BRIDGE.x1, z: BRIDGE.z + 1.6, r: 0.25 });
    k.at(18.2, 0, -8.4, 0, () => P.stoneLantern(k)); k.at(50.2, 0, -8.2, 0, () => P.stoneLantern(k)); k.at(21, 0, 11, 0, () => P.stoneLantern(k));
    k.at(57.5, 0, 7.5, -Math.PI / 2, () => { P.teaBench(k); P.wagasa(k, 1.35, -0.3); k.at(-0.3, 0.5, 0, 0, () => P.teaSet(k)); k.block(1.9, 0.9, 0, 0, 0.8); });
    this.word('hashi', 21.4, -4, 1.9, 2.6);
    this.word('ike', 22.6, 5.6, 1.0, 2.6);
    this.word('koi', 34, -4, 1.4, 3.2);
    this.word('kasa', 56.6, 8.4, 2.0, 2.8);

    // ——— Rừng tre ———
    k.at(-44, height(-44, -27), -27, 0.5, () => { P.jizo(k, 1.25); k.at(0.85, 0, 0.1, -0.1, () => P.jizo(k, 0.8)); k.at(-0.75, 0, 0.15, 0.15, () => P.jizo(k, 0.7)); });
    for (const [x, z] of [[-21, -14.2], [-28.5, -24.3], [-39, -28.6]]) { k.at(x, height(x, z), z, 0, () => P.stoneLantern(k)); this.posts.push({ x, z, r: 0.5 }); }
    this.posts.push({ x: -44, z: -27, r: 1.1 });
    this.word('take', -33, -26.6, 1.7, 2.6);
    this.word('jizo', -43.6, -26, 1.6, 2.8);

    // ——— Đường torii lên đền ———
    k.at(0, 0, -13.2, 0, () => P.torii(k, 5.2, 5.4, 0.25));
    this.posts.push({ x: -2.6, z: -13.2, r: 0.4 }, { x: 2.6, z: -13.2, r: 0.4 });
    for (let z = -16; z > -40.4; z -= 0.9) k.box(Math.round(z / 0.9) % 2 ? '#c2bfb5' : '#b5b2a8', 4.6, 0.6, 0.92, 0, height(0, z - 0.45) - 0.57, z - 0.45);
    for (let i = 0; i < 13; i++) { const z = -17.6 - i * 1.75; k.at(0, height(0, z) - 0.05, z, 0, () => P.torii(k, 3.5, 3.5, 0.15)); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = -19 - i * 6; k.at(s * 3.6, height(s * 3.6, z), z, 0, () => P.stoneLantern(k)); }
    this.word('torii', 1.7, -12.2, 2.3, 3);

    // ——— Đền Inari ———
    k.at(SHRINE.x, height(0, -59), SHRINE.z, 0, () => B.shrine(k));
    const Y = height(0, -45);
    for (const s of [-1, 1]) {
      k.at(s * 4.4, Y, -45.6, -s * 0.25, () => { P.fox(k, s); });
      this.posts.push({ x: s * 4.4, z: -45.6, r: 0.75 });
      for (const z of [-49.5, -52.4]) { k.at(s * 5.2, Y, z, 0, () => P.stoneLantern(k)); this.posts.push({ x: s * 5.2, z, r: 0.5 }); }
    }
    k.at(9.4, Y, -47.2, -0.7, () => P.emaRack(k)); this.posts.push({ x: 9.4, z: -47.2, r: 1.0 });
    k.at(-9.4, Y, -47.6, 0.5, () => P.temizuya(k)); this.posts.push({ x: -9.4, z: -47.6, r: 1.35 });
    k.box('#a4794f', 0.12, 1.0, 6, 13.2, Y, -56); for (const z of [-58.8, -56, -53.2]) k.box('#8d6b43', 0.16, 1.15, 0.16, 13.2, Y, z);
    k.at(11.6, Y, -56, -Math.PI / 2, () => P.teaBench(k));
    this.word('jinja', -2.9, -51.2, 2.2, 2.4);
    this.word('suzu', 0, -53.9, 2.2, 1.9);
    this.word('kitsune', 4.0, -44.4, 1.9, 2.4);
    this.word('ema', 8.6, -46.2, 1.6, 2.4);
    this.word('mizu', -8.5, -46.0, 1.4, 2.6);
    this.word('fujisan', 11.8, -61.5, 1.9, 3.4);

    this.addKit(k);

    // Chuông đền, tách riêng để đung đưa được
    const b = new Kit();
    b.ball('#e0ad3d', 0.27, 0, -0.35, 0, 1, 1, 1, 2);
    b.box('#5c4312', 0.34, 0.03, 0.05, 0, -0.52, 0.24);
    b.rod('#d8432c', 0.055, [0, -0.6, 0], [0, -2.35, 0.1]); b.rod('#f4efe2', 0.05, [0.07, -0.6, 0], [0.07, -2.3, 0.1]);
    b.ball('#d8432c', 0.1, 0.02, -2.4, 0.1);
    this.bell.add(b.finish());
    this.bell.position.set(0, Y + 3.72, -53.9);
    this.scene.add(this.bell);

    const c = new Kit();
    P.cat(c);
    this.cat.add(c.finish());
    this.cat.position.set(-37.3, 0.42, 6.9);
    this.scene.add(this.cat);
  }

  private buildFlora(lite: boolean) {
    const f = new Flora(height);
    const sakura: TreeSpot[] = [
      // Hai hàng anh đào dọc phố
      { x: -5.4, z: 48.6, s: 1.1 }, { x: 5.8, z: 48.2, s: 1.05 }, { x: -6.3, z: 28.9, s: 1.05 }, { x: 7.0, z: 28.7, s: 0.95 }, { x: -5.6, z: 13.6, s: 1.1 }, { x: 6.1, z: 13.8, s: 1.1 },
      { x: 5.9, z: 4.2, s: 1.0 }, { x: -5.8, z: -8.6, s: 1.1 }, { x: 6.2, z: -11.6, s: 1.15 }, { x: -6.6, z: -14.2, s: 1.0 }, { x: 8.6, z: -17, s: 1.1 }, { x: -9.4, z: -18, s: 1.0 },
      // Công viên
      { x: 26, z: 47, s: 1.55 }, { x: 34.5, z: 49.5, s: 1.3 }, { x: 40, z: 43, s: 1.25 }, { x: 19, z: 53.5, s: 1.2 }, { x: 44.5, z: 51.5, s: 1.3 }, { x: 24.5, z: 34, s: 1.15 }, { x: 35, z: 30, s: 1.2 }, { x: 46, z: 31, s: 1.25 }, { x: 16.5, z: 37, s: 1.1 }, { x: 52, z: 40, s: 1.3 }, { x: 29, z: 56, s: 1.2 },
      // Quanh ao
      { x: 20, z: 14.5, s: 1.2 }, { x: 30, z: 16.5, s: 1.25 }, { x: 42, z: 15, s: 1.2 }, { x: 52, z: -14, s: 1.25 }, { x: 40, z: -24, s: 1.3 }, { x: 27, z: -23.5, s: 1.2 }, { x: 17, z: -15, s: 1.15 }, { x: 60.5, z: 1, s: 1.1 },
      // Nhà, đền
      { x: -25, z: 4, s: 1.15 }, { x: -44.5, z: 6.4, s: 1.15 }, { x: -11.8, z: -54, s: 1.1 }, { x: -12.2, z: -66, s: 1.2 }, { x: 12.3, z: -42, s: 1.05 }, { x: -12.6, z: -41, s: 1.05 }, { x: -19, z: 28, s: 1.2 }, { x: -58, z: 28, s: 1.2 },
    ];
    lanternLit(f.leafMaterial());
    f.sakura(sakura);
    for (const s of sakura) this.posts.push({ x: s.x, z: s.z, r: 0.42 * s.s });

    const pines: TreeSpot[] = [{ x: 48, z: 8, s: 1.1 }, { x: 22, z: -17, s: 1.05 }, { x: 47, z: -19, s: 1.2 }, { x: -9.5, z: -70, s: 1.4 }, { x: -4, z: -71.5, s: 1.3 }, { x: -13, z: -48, s: 1.1 }, { x: -48, z: 0, s: 1.2 }, { x: 13.4, z: -49, s: 0.9 }, { x: -27.5, z: -1, s: 1.0 }];
    f.pine(pines);
    for (const s of pines) this.posts.push({ x: s.x, z: s.z, r: 0.35 * s.s });

    const r = rng(77), wood: TreeSpot[] = [];
    const blocked = (x: number, z: number) =>
      pathDist(x, z) < 1.2 || pondDist(x, z) < 1.25 || this.colliders.some((c) => inRect(c, x, z, 1.2)) || PADDIES.some((p) => inRect(p, x, z, 1.5)) || inRect(GARDEN, x, z, 1.5);
    for (let i = 0; i < 2600 && wood.length < (lite ? 150 : 260); i++) {
      const x = (r() - 0.5) * 230, z = -118 + r() * 176;
      const rim = Math.max(Math.abs(x) - 60, -z - 73);
      if (z < -58 && x > 3 && x < 44) continue; // chừa tầm nhìn ra núi Phú Sĩ
      const slope = Math.abs(x) > 15 && z < -34 && z > -76 && Math.abs(x) < 60;
      if ((rim < 1 && !slope) || blocked(x, z)) continue;
      if (Math.hypot((x - BAMBOO.x) / BAMBOO.rx, (z - BAMBOO.z) / BAMBOO.rz) < 1.15) continue;
      if (wood.some((s) => Math.hypot(s.x - x, s.z - z) < 3)) continue;
      wood.push({ x, z, s: 1.0 + r() * 0.8, tint: r() < 0.16 ? '#fbc0d0' : undefined });
    }
    f.broadleaf(wood);
    for (const s of wood) this.posts.push({ x: s.x, z: s.z, r: 0.35 });

    const bushes: TreeSpot[] = [];
    for (let i = 0; i < 900 && bushes.length < 90; i++) {
      const x = (r() - 0.5) * 118, z = -72 + r() * 128, d = pathDist(x, z);
      if (d < 0.6 || d > 3.4 || pondDist(x, z) < 1.15 || inRect(GARDEN, x, z, 1) || this.colliders.some((c) => inRect(c, x, z, 0.7)) || PADDIES.some((p) => inRect(p, x, z, 1)) || (Math.abs(x) < 12 && z < -38) || this.spots.some((s) => Math.hypot(s.x - x, s.z - z) < 2.2)) continue;
      bushes.push({ x, z, s: 0.8 + r() * 0.6 });
    }
    f.bushes(bushes);
    const canes: TreeSpot[] = [], rb = rng(42);
    for (let i = 0; i < 900 && canes.length < 190; i++) {
      const a = rb() * 6.28, d = Math.sqrt(rb()), x = BAMBOO.x + Math.cos(a) * d * BAMBOO.rx, z = BAMBOO.z + Math.sin(a) * d * BAMBOO.rz;
      if (pathDist(x, z) < 0.5 || Math.hypot(x + 44, z + 27) < 2.5 || canes.some((s) => Math.hypot(s.x - x, s.z - z) < 0.85)) continue;
      canes.push({ x, z, s: 0.8 + rb() * 0.45 });
    }
    f.bamboo(canes);
    for (const s of canes) this.posts.push({ x: s.x, z: s.z, r: 0.12 });
    f.rice(PADDIES);
    f.meadow(lite ? 4200 : 11000, { x0: -64, x1: 64, z0: -78, z1: 62 }, (x, z) =>
      pathDist(x, z) < 0.12 || pondDist(x, z) < 1.1 || this.colliders.some((c) => inRect(c, x, z, 0.1)) || PADDIES.some((p) => inRect(p, x, z, 0.4)) ||
      (Math.abs(x) < 12.5 && z < -40 && z > -72) || (Math.abs(x) < 2.5 && z < -13 && z > -42) || (z > 59 && Math.abs(x) < 15));
    this.scene.add(f.group);
  }

  private buildKoi() {
    const looks: [string, string][] = [['#f4f1ea', '#e8572f'], ['#ef7a35', '#f7f2e8'], ['#f7f2e8', '#e8572f'], ['#f2b53d', '#ffffff'], ['#f4f1ea', '#33343c']];
    looks.slice(0, KOI).forEach(([a, b], i) => {
      const k = new Kit(), g = new THREE.Group();
      k.ball(a, 0.3, 0, 0, 0, 0.62, 0.5, 1.9, 2);
      k.ball(b, 0.2, 0.02, 0.07, 0.2, 0.75, 0.45, 1.1, 2); k.ball(b, 0.17, -0.02, 0.06, -0.28, 0.75, 0.45, 1, 2);
      for (const s of [-1, 1]) k.boxr(a, 0.26, 0.02, 0.15, s * 0.23, -0.02, 0.22, 0, s * 0.5, s * -0.2);
      g.add(k.finish());
      const t = new Kit();
      t.boxr(b, 0.03, 0.24, 0.36, 0, 0, -0.17, 0, 0, 0.9); t.boxr(a, 0.03, 0.24, 0.36, 0, 0, -0.17, 0, 0, -0.9);
      const tail = t.finish();
      tail.position.z = -0.52;
      g.add(tail);
      g.scale.setScalar(1.35);
      this.scene.add(g);
      this.koi.push({ g, tail, phase: (i / KOI) * 6.28, speed: 0.2 + i * 0.022, rad: 2.6 + (i % 3) * 1.25, cx: 28.4 + (i % 2) * 1.2, cz: 0.6 + (i % 3) * 0.6 });
    });
  }

  protected tick(dt: number, t: number) {
    for (const k of this.koi) {
      k.phase += k.speed * dt;
      const a = k.phase, x = k.cx + Math.cos(a) * k.rad, z = k.cz + Math.sin(a) * k.rad * 1.25;
      const nx = k.cx + Math.cos(a + 0.05) * k.rad, nz = k.cz + Math.sin(a + 0.05) * k.rad * 1.25;
      k.g.position.set(x, POND.level - 0.12 + Math.sin(t + k.phase * 3) * 0.04, z);
      k.g.rotation.y = Math.atan2(nx - x, nz - z) + Math.sin(t * 5 + k.phase) * 0.12;
      k.tail.rotation.y = Math.sin(t * 7 + k.phase) * 0.5;
    }
    this.fuji.update(dt, t);
    this.train.update(dt);
    this.cat.rotation.y = 0.3 + Math.sin(t * 0.5) * 0.35;
    this.cat.scale.y = 1 + Math.sin(t * 2.2) * 0.012;
    this.bellSwing *= 1 - damp(0.9, dt);
    this.bell.rotation.z = Math.sin(t * 9) * 0.22 * this.bellSwing;
    this.bell.rotation.x = Math.sin(t * 7) * 0.12 * this.bellSwing;
    this.fireworks.update(dt);
  }
}
