import * as THREE from 'three';
import type { Look } from '../../characters/avatar';
import { noMirror, type Water } from '../../render/water';
import { CITY_SKY, StreetKit, cityCarpet, towerCity, type RoadPlan } from '../city';
import { Crowd, gazers, type CrowdOptions } from '../crowd';
import { Kit, shared } from '../kit';
import { Koinobori, TokyoTower, mainDeckInterior, type DeckInterior } from '../landmarks/tokyo-tower';
import { pathMesh, inRect } from '../nature';
import { Region, type Cue, type NpcPlace } from '../region';
import type { SkyOptions } from '../sky';
import type { Stair } from '../temple-kit';
import { Traffic, parked } from '../traffic';
import { PLAZA_Y, land, paved, petalMap, strew, wetRoad } from './tower-ground';
import { AXIS, HALL, PATHS, POND, STEPS, STREET, TOWER_AT, areaAt, height, inCourt, inPit, onRoad, pathDist, pitY, pondDist } from './tower-layout';
import { flock } from './tower-life';
import { PLAZA_PEOPLE, SAKURA, WEEPING, inPlaza, park, parkStone, plaza, planting, pond } from './tower-park';
import { avenueProps, avenueRow, roads, sideStreet, subwayExit, type Roads } from './tower-street';
import { temple, type Temple } from './tower-temple';

/** Chiều tà ở đây là "giờ xanh" sau lúc mặt trời lặn: trời chàm tím, tháp đã lên đèn cam. */
const SKY: SkyOptions = {
  ...CITY_SKY, fog: [160, 1500],
  moods: [
    {}, {},
    { top: '#1f3a7c', mid: '#8468a2', low: '#ffab84', sun: '#ff9d72', sunPower: 1.55, amb: '#b9bae6', ground: '#7d6478', ambPower: 1.5, hill: '#51528c', glow: 0.86, night: 0.2, cloud: 0.55 },
    { top: '#0a1434', mid: '#1c2f66', low: '#4c5794', sunPower: 1.1, ambPower: 1.2 },
  ],
};

const LOOKS: Record<string, Look> = {
  aoi: { skin: '#f6d5bb', hair: 'bob', hairColor: '#2c2024', outfit: 'hoodie', color: '#e0492a', accent: '#24315c', hat: 'cap', scale: 1.02 },
  haruto: { skin: '#f0c8a2', hair: 'short', hairColor: '#4a3428', outfit: 'hoodie', color: '#7fb28a', accent: '#5a4a3c', scale: 1.06 },
};

export default class Tower extends Region {
  readonly npcs: NpcPlace[] = [
    { id: 'aoi', x: 57.4, z: -118.6, face: -0.35, look: LOOKS.aoi },
    { id: 'haruto', x: 55.8, z: 119.8, face: -0.5, look: LOOKS.haruto },
  ];
  /** Tháp nhìn từ xa (bớt giằng nhỏ) và bản đủ chi tiết khi tới gần. */
  readonly tower: TokyoTower;
  private readonly close: TokyoTower | null;
  private readonly koi: Koinobori;
  private readonly deck: DeckInterior;
  /** Người ở phố ga, ở chùa và công viên, ở quảng trường; khu nào khuất thì khỏi vẽ. */
  private readonly crowds: { c: Crowd; z0: number; z1: number }[] = [];
  private readonly guests: Crowd;
  private readonly traffic: Traffic;
  private readonly temple: Temple;
  private readonly roads: Roads;
  private readonly stair: Stair;
  private readonly pond: { near: Water; far: Water };
  private readonly small: THREE.Object3D[] = [];
  /** Vật đổ bóng: chỉ bật khi camera ở trong tầm `r`, vì ở xa hơn bóng quá nhỏ để thấy. */
  private readonly casters: { m: THREE.Object3D; x: number; z: number; r: number }[] = [];
  private readonly petalTex: THREE.Texture;
  private hour = 0;

  constructor(lite: boolean) {
    super(lite, SKY);
    const add = (k: Kit) => this.addKit(k), { x: X, y: Y, z: Z } = TOWER_AT;
    this.limits = { x0: -43.9, x1: 109.4, z0: -128, z1: 235 };
    this.spawn = { x: 51.4, z: 228.6, yaw: 0 };
    this.arrival = 2;
    this.ambience = { wind: 0.6, city: 0.7, birds: 0.35 };

    // ——— Thành phố tới chân trời ———
    this.scene.add(cityCarpet(this.sky, towerCity({
      rot: 0, at: [X, Z], y: -0.14, lod: [290, 700, 1900, 4600], lite,
      zones: [
        { kind: 'empty', shape: { x0: -60, x1: 126, z0: -230, z1: 182 } }, { kind: 'empty', shape: { x0: 28, x1: 76, z0: 180, z1: 257 } },
        { kind: 'park', shape: { x0: -150, x1: -58, z0: -60, z1: 150 } }, { kind: 'park', shape: { x0: -70, x1: 130, z0: -300, z1: -222 } },
      ],
    })).group);

    // ——— Tháp ———
    this.tower = new TokyoTower(this.sky, { lite: true });
    this.close = lite ? null : new TokyoTower(this.sky);
    this.tower.group.traverse((o) => { o.castShadow = lite; });
    for (const t of [this.tower, this.close]) if (t) { t.group.position.set(X, Y, Z); this.scene.add(t.group); }
    this.koi = new Koinobori(this.sky, { each: lite ? 18 : 37 });
    noMirror(this.koi.group).position.set(X, Y, Z);
    this.deck = mainDeckInterior(this.sky, { x: X, y: Y, z: Z, level: 1 });
    this.scene.add(this.koi.group, this.deck.group);
    this.colliders.push(...this.tower.solids(X, Y, Z), ...this.deck.colliders);
    for (const p of this.koi.posts) this.addPost(X + p.x, Z + p.z, p.r);

    // ——— Đường phố ———
    const south = new StreetKit(), north = new StreetKit(); this.roads = roads(south, north, lite); avenueProps(south); subwayExit(south);
    for (const k of [south, north]) for (const m of add(k).children) m.castShadow = false;
    const street = new StreetKit(); sideStreet(street); add(street);
    for (const part of ['west', 'east'] as const) { const k = new StreetKit(); avenueRow(k, part); add(k); }

    // ——— Chùa, công viên, quảng trường ———
    this.temple = temple(this.scene, this.sky, add, lite);
    const props = new StreetKit(), picnic = park(props); add(props);
    const stone = new Kit(); this.stair = parkStone(stone).stair; add(stone);
    const square = new StreetKit(); plaza(square); add(square);
    const petals = this.petalTex = petalMap([...SAKURA, ...WEEPING]);
    this.scene.add(
      strew(land(), petals, { x0: -31, x1: 31, z0: 78, z1: 131.5 }), strew(pathMesh(PATHS, height), petals),
      strew(paved('temple', [{ x0: -3.4, x1: 3.4, z0: 77, z1: 131.9, y: 0.06 }, { x0: -14.5, x1: 14.5, z0: 72, z1: 77.2, y: 0.05 }, { x0: -8, x1: 8, z0: 87, z1: 99, y: 0.055 }, { x0: -45.5, x1: 38.6, z0: 146.8, z1: 152, y: 0.06 }], 5.2), petals),
      strew(paved('plaza', [{ x0: -5.4, x1: 109.4, z0: -128, z1: -74.38, y: PLAZA_Y }, { x0: 45, x1: 59, z0: -61.7, z1: -54.3, y: PLAZA_Y - 0.13 }], 7.2), petals),
    );
    this.scene.add(wetRoad({ x0: AXIS - 2.8, x1: AXIS + 2.8, z0: 164.6, z1: 236 }, 0.075, TOWER_AT));
    this.pond = pond(this.sky); this.scene.add(this.pond.near, this.pond.far);
    const planted = planting(this.scene, shared.glow, (x, z, pad) => this.colliders.some((c) => !c.level && inRect(c, x, z, pad)), lite);
    this.posts.push(...planted.posts);
    this.small.push(planted.tufts);
    this.scene.add(flock([2, 34, 40], lite ? 7 : 13, 34), flock([AXIS, 12, -10], 6, 22, '#efe9dd'));

    // ——— Người và xe ———
    const at = (x: number, z: number) => this.surfaceAt(x, z), R = this.roads, [c0, c1] = R.avenue.crossings, n0 = R.north.crossings[0], cross = (c: RoadPlan['crossings'][number], count: number) => ({ pts: [c.a, c.b], w: 3, count, waits: [{ at: c.a, group: 0 as const }, { at: c.b, group: 0 as const }] });
    this.traffic = new Traffic(R.routes, { height: at, seed: 4, lite });
    const taxis = [{ x: 78.4, z: -76.3, ry: Math.PI / 2 }, { x: 83.8, z: -76.3, ry: Math.PI / 2 }, { x: 89.2, z: -76.3, ry: Math.PI / 2, paint: '#f2c200' }], waiting = { x: 50.35, z: 189.6, ry: Math.PI };
    for (const m of this.traffic.group.children) m.castShadow = false; // xe đã có sẵn bóng dưới gầm
    this.scene.add(noMirror(this.traffic.group), parked('taxi', [...taxis.map((t) => ({ ...t, y: PLAZA_Y })), { ...waiting, y: 0.04 }]));
    for (const t of taxis) this.colliders.push({ x0: t.x - 2.25, x1: t.x + 2.25, z0: t.z - 0.9, z1: t.z + 0.9, h: PLAZA_Y + 1.7 });
    this.colliders.push({ x0: waiting.x - 0.9, x1: waiting.x + 0.9, z0: waiting.z - 2.25, z1: waiting.z + 2.25, h: 1.7 });
    const people = (z0: number, z1: number, o: Partial<CrowdOptions>) => { const c = new Crowd({ height: at, lite, seed: 3 + this.crowds.length, ...o }); c.block(this); this.scene.add(noMirror(c.group)); this.crowds.push({ c, z0, z1 }); };
    people(100, 260, { walks: [{ pts: R.street.walks[0], w: 1.3, count: 8 }, { pts: R.street.walks[1], w: 1.3, count: 8 }, { pts: R.avenue.walks[0], w: 1.8, count: 9 }, { pts: R.avenue.walks[1], w: 1.8, count: 7 }, cross(c0, 3), cross(c1, 4)], standers: gazers(3, 47.4, 171.2, 0.9, [X, Z], 8) });
    people(-58, 184, {
      walks: [{ pts: [[2.6, 128], [2.6, 100], [5, 93], [2.8, 85], [2.4, 79]], w: 1.6, count: 4 }, { pts: [[39.6, 103], [39.6, 40], [34, 20]], w: 2, count: 6 }],
      standers: [...picnic, ...gazers(3, 57.2, 138, 2, [X, Z], 2), ...gazers(4, 8.5, 111, 2.4, [X, Z], 4), ...gazers(2, 34.4, 5.4, 1.2, [X, Z], 6)],
    });
    people(-140, 24, { walks: [{ pts: [[52, -76], [52, -100], [48, -118]], w: 3.4, count: 7 }, cross(n0, 4)], standers: PLAZA_PEOPLE });
    const w0 = this.deck.spots.binoculars[0], F = this.deck.floor;
    this.guests = new Crowd({
      height: () => F, lite, seed: 12, umbrella: 0,
      standers: [[X - 10.8, Z + 4.2, 'look'], [X - 10.9, Z + 5.2, 'photo'], [X + 11, Z + 3.4, 'photo'], [X + 10.9, Z - 4.4, 'look'], [X + 4.4, Z + 11.2, 'point'], [X + 3.4, Z + 11.3, 'stand'], [X - 3.6, Z - 11.2, 'photo'], [X + 6.2, Z - 11.1, 'look'], [w0[0] + 0.9, w0[1] - 0.3, 'stand']].map(([x, z, pose]) => ({ x: x as number, z: z as number, face: Math.abs((x as number) - X) > Math.abs((z as number) - Z) ? Math.sign((x as number) - X) * 1.57 : (z as number) > Z ? 0 : Math.PI, pose: pose as 'look' })),
    });
    this.guests.block(this, 1);
    this.scene.add(this.guests.group);

    this.scene.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh || !m.castShadow || m.name.startsWith('traffic') || m.name.startsWith('crowd')) return;
      const b = m instanceof THREE.InstancedMesh ? m.boundingSphere : (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere);
      if (!b || b.radius <= 0) return;
      const c = b.center.clone().applyMatrix4((m.updateWorldMatrix(true, false), m.matrixWorld)); this.casters.push({ m, x: c.x, z: c.z, r: Math.min(b.radius, 60) + (this.temple.group.getObjectById(m.id) ? 40 : 28) });
    });
    this.register();
    this.see(new THREE.Vector3(this.spawn.x, 2, this.spawn.z));
  }

  private register() {
    const { x: X, z: Z } = TOWER_AT, D = this.deck.spots;
    this.stop(AXIS, 234, 3.2);
    this.gate({ id: 'g-up', ja: 'エレベーターに {乗|の}る', romaji: 'erebētā ni noru', vi: 'Lên đài quan sát', say: { ja: '{上|うえ}へ まいります。', romaji: 'Ue e mairimasu.', vi: 'Thang máy đi lên ạ.' }, to: this.deck.spawn, seconds: 4 }, AXIS, Z + this.tower.entrance[2], 2.2);
    this.gate({ id: 'g-down', ja: '{下|した}へ {降|お}りる', romaji: 'shita e oriru', vi: 'Xuống mặt đất', say: { ja: '{下|した}へ まいります。', romaji: 'Shita e mairimasu.', vi: 'Thang máy đi xuống ạ.' }, to: { x: AXIS, z: Z + this.tower.entrance[2] + 3, yaw: Math.PI }, seconds: 4 }, D.lift[0], D.lift[1], 2.2, 1);

    this.view({ id: 'v-street', ja: '{通|とお}りの {先|さき}の タワー', romaji: 'Tōri no saki no tawā', vi: 'Tháp ở cuối phố', x: 53.6, z: 200.5, from: [53.5, 1.5, 200], to: [53.1, 1.75, 196], at: [52.4, 47, 20], fov: 62, best: 3, shadow: 52 });
    this.view({ id: 'v-temple', ja: '{古|ふる}い お{寺|てら}、{新|あたら}しい タワー', romaji: 'Furui otera, atarashii tawā', vi: 'Chùa cổ và tháp mới', x: 12.6, z: 125.6, from: [12.6, 1.6, 129], to: [13.6, 2.1, 127], at: [16, 32, 50], fov: 62, best: 2, shadow: 44 });
    this.view({ id: 'v-jizo', ja: '{風車|かざぐるま}と お{地蔵|じぞう}さん', romaji: 'Kazaguruma to Ojizō-san', vi: 'Chong chóng và tượng Địa Tạng', x: -35.4, z: 36.4, from: [-36.5, 1.0, 36.8], to: [-36.3, 1.1, 34], at: [-34, 11.2, 0], fov: 64, best: 0, shadow: 46 });
    this.view({ id: 'v-tunnel', ja: '{桜|さくら}の トンネル', romaji: 'Sakura no tonneru', vi: 'Hầm hoa dẫn tới tháp', x: 39.6, z: 108.6, from: [39.4, 1.4, 112.8], to: [39.5, 1.65, 110.8], at: [41.6, 11, 60], fov: 54, best: 2, shadow: 56 });
    this.view({ id: 'v-pond', ja: '{池|いけ}に {映|うつ}る タワー', romaji: 'Ike ni utsuru tawā', vi: 'Tháp soi bóng xuống ao', x: 43.6, z: 2.2, from: [43.6, 0.68, -0.2], to: [46.2, 0.85, -0.4], at: [47.6, 18, -60], fov: 74, best: 3, shadow: 56 });
    this.view({ id: 'v-exit', ja: '{階段|かいだん}の {上|うえ}の タワー', romaji: 'Kaidan no ue no tawā', vi: 'Tháp ở đầu cầu thang ga', x: AXIS, z: 141.4, from: [AXIS, -1.78, 142.6], to: [AXIS, -1.6, 141.4], at: [AXIS, 4.2, 132], fov: 72, best: 2, shadow: 40 });
    this.view({ id: 'v-koi', ja: '{三百三十三匹|さんびゃくさんじゅうさんびき}の {鯉|こい}のぼり', romaji: 'Sanbyaku sanjūsan-biki no koinobori', vi: '333 cờ cá chép dưới chân tháp', x: 47.4, z: -91.5, from: [38, 4.3, -91], to: [40, 4.1, -94], at: [62, 26, -132], fov: 74, best: 1, shadow: 70 });
    const F = this.deck.floor, [fx, fz] = D.floorWindows[0];
    this.view({ id: 'v-deck', ja: '{光|ひかり}の {川|かわ}', romaji: 'Hikari no kawa', vi: 'Dòng sông ánh đèn từ đài quan sát', x: X - 4, z: Z - 11, level: 1, from: [X - 5.4, F + 1.85, Z - 12.5], to: [X - 2.6, F + 1.75, Z - 12.4], at: [X - 34, F - 22, Z - 160], fov: 60, best: 3 });
    this.view({ id: 'v-floor', ja: '{足|あし}の {下|した}の {窓|まど}', romaji: 'Ashi no shita no mado', vi: 'Nhìn thẳng xuống qua ô kính dưới sàn', x: fx + 2.6, z: fz - 1.2, level: 1, from: [fx, F + 1.45, fz + 0.4], to: [fx, F + 1.2, fz + 0.15], at: [fx, F - 40, fz - 7], fov: 60, best: 2 });

    this.intro = [
      { from: [122, 92, 84], at: [46, 52, -110], fov: 52 },
      { from: [66, 22, 98], at: [50, 46, -120], fov: 54 },
      { from: [9, 10.5, 127], at: [27, 40, -60], fov: 58 },
      { from: [50.4, 27, 188], at: [52, 74, -150], fov: 54 },
      { from: [51.6, 2.6, 235], at: [51.7, 6.4, 214], fov: 54 },
    ];

    this.word('tk-takushi', 48.9, 188.6, 1.5, 2.6);
    this.word('tk-shingo', 46.9, 166.9, 2.2, 2.6);
    this.word('tk-mon', 5.2, 150.6, 2.4, 3);
    this.word('tk-tera', 4.4, 109, 2.0, 2.8);
    this.word('tk-kaidan', 7.4, 77.4, 1.4, 3);
    this.word('tk-kazaguruma', -36.7, 27.6, 1.2, 2.6);
    this.word('tk-koen', 50, 150.2, 1.5, 2.6);
    this.word('tk-tawa', 53.4, 108, 2.2, 3);
    this.word('tk-koinobori', 48.6, -98.4, 2.6, 3);
    this.word('tk-omiyage', 62.4, -125.4, 2.0, 2.4);
    this.word('tk-erebeta', 48.4, -122.2, 1.9, 2.2);
    this.word('tk-tenbodai', X, Z + 10.4, 1.7, 2.4, 1);
    this.word('tk-mado', D.floorWindows[0][0], D.floorWindows[0][1], 0.9, 2.2, 1);
    this.word('tk-biru', X - 10.8, Z - 3.4, 1.7, 2.4, 1);
  }

  height(x: number, z: number) { return height(x, z); }
  /** Độ cao đặt chân ở dưới đất, không phụ thuộc người chơi đang ở tầng nào (xe và người đi bộ cũng dùng). */
  private surfaceAt(x: number, z: number): number {
    const r = this.roads?.lift(x, z); if (r !== null && r !== undefined) return r;
    if (inPit(x, z)) return pitY(z);
    if (inPlaza(x, z)) return PLAZA_Y;
    let h = height(x, z);
    if (Math.abs(x - STEPS.x) < STEPS.w / 2 && z < STEPS.z0 && z > STEPS.z1 && this.stair) h = Math.max(0, this.stair.floor(x, z));
    if (Math.abs(x) < 26 && z > 20 && z < 152) for (const f of this.temple?.floors ?? []) h = Math.max(h, f(x, z));
    return h;
  }
  override ground(x: number, z: number) { return this.level === 1 ? this.deck.floor : this.surfaceAt(x, z); }
  area(x: number, z: number) { return areaAt(x, z, this.level); }
  override surface(x: number, z: number) {
    if (this.level) return 'wood' as const;
    if (Math.abs(x - HALL.x) < 23 && z > 28 && z < 62) return 'wood' as const;
    return z < 150 && z > -60 && (x > 34 || z < 14) && pathDist(x, z) > 0 && !onRoad(x, z) && !inPit(x, z) ? 'grass' as const : 'stone' as const;
  }
  override petalRain(p: THREE.Vector3) { return this.level ? 0 : p.z > 168 ? 0.22 : p.z < -74 ? 0.5 : 1; }

  protected override confine(_from: { x: number; z: number }, to: { x: number; z: number }) {
    if (this.level) return;
    this.traffic.push(to);
    const p = pondDist(to.x, to.z);
    if (p < 1.14) { const k = 1.14 / Math.max(p, 0.05); to.x = POND.x + (to.x - POND.x) * k; to.z = POND.z + (to.z - POND.z) * k; }
    if (to.z > STREET.z0 + 0.3) to.x = Math.min(Math.max(to.x, AXIS - 5.4), AXIS + 5.4);
  }

  /** Trong hầm thang, giữ camera nằm trong lòng hầm để ngước lên vẫn thấy tháp giữa hai vách. */
  override cameraRoom(origin: THREE.Vector3, dir: THREE.Vector3, want: number) {
    const room = super.cameraRoom(origin, dir, want);
    if (this.level || !inPit(origin.x, origin.z) || origin.y > 0.4) return room;
    for (let d = 0.6; d < room; d += 0.2) { const y = origin.y + dir.y * d; if (y < 1.2 && !inPit(origin.x + dir.x * d, origin.z + dir.z * d, -0.22)) return Math.max(0.6, d - 0.2); }
    return room;
  }

  override inspect(id: string): Cue | null {
    if (id === 'tk-tera') { this.temple.bell.beam.strike(); return 'bonsho'; }
    if (id === 'tk-tawa') { this.ring(); return 'chime'; }
    if (id === 'tk-takushi') return 'horn';
    return null;
  }

  /** Vương miện trên hai đài sáng trắng tinh. */
  private ring() { this.tower.chime(16); this.close?.chime(16); }

  override update(dt: number, player: THREE.Vector3, focus: THREE.Vector3 = player, eye: THREE.Vector3 = player) { this.see(eye); super.update(dt, player, focus, eye); }
  /** Ẩn những gì mắt không thể thấy từ chỗ camera: trong phòng khi ở dưới đất, cỏ và người khi ở trên cao. */
  private see(eye: THREE.Vector3) {
    const pit = eye.y < 0.4 && inPit(eye.x, eye.z); // dưới hầm thang chỉ còn thấy trời và tháp
    for (const q of this.casters) q.m.castShadow = Math.hypot(eye.x - q.x, eye.z - q.z) < q.r && eye.y < 70;
    const up = eye.y > 60, near = (x: number, z: number, d: number) => !up && Math.hypot(eye.x - x, eye.z - z) < d;
    this.deck.group.visible = this.guests.group.visible = up;
    for (const q of this.crowds) q.c.group.visible = eye.y < 90 && eye.z > q.z0 && eye.z < q.z1 && !pit;
    const walled = eye.y < 3 && eye.z > 72 && inCourt(eye.x, eye.z); // tường sân chùa che hết cỏ công viên
    for (const o of this.small) o.visible = eye.y < 40 && eye.z < 176 && !pit && !walled;
    this.temple.shy.visible = near(-38, 24, 72);
    const d = Math.hypot(eye.x - TOWER_AT.x, eye.z - TOWER_AT.z), far = !up && d > 142;
    this.koi.group.visible = !up && eye.z < 74 || up && d < 30;
    if (this.close) { this.close.group.visible = !far; this.tower.group.visible = far; }
    this.temple.group.visible = !pit && (eye.z < 184 || eye.y > 12);
    this.pond.near.visible = near(POND.x, POND.z, 52); this.pond.far.visible = !this.pond.near.visible;
  }

  override dispose() { super.dispose(); this.petalTex.dispose(); }

  protected override tick(dt: number, t: number, p: THREE.Vector3) {
    this.tower.update(dt, t); this.close?.update(dt, t);
    this.traffic.update(dt, this.level ? undefined : p);
    for (const q of this.crowds) if (q.c.group.visible) q.c.update(dt, p);
    if (this.guests.group.visible) this.guests.update(dt, p);
    if (this.temple.shy.visible) this.temple.jizo.update(dt, 1);
    this.temple.bell.beam.update(dt);
    // Cứ bốn phút, vương miện trên hai đài sáng trắng báo giờ
    const h = Math.floor(t / 240); if (h !== this.hour) { this.hour = h; this.ring(); }
  }
}
