import * as THREE from 'three';
import type { XZ } from '../../../core/path';
import { noMirror } from '../../../render/water';
import { CITY_SKY, bearing } from '../../city';
import { Region, type Cue, type NpcPlace } from '../../region';
import type { Look } from '../../../characters/avatar';
import type { SkyOptions } from '../../sky';
import { SIZE, type Carpet, type Woods } from '../../woods';
import { keepIn } from './bounds';
import { edges } from './edges';
import { cityBlocks, farCity } from './buildings';
import { ground, scatter, soft, strew } from './ground';
import { A4, BOUNDARY, COMPASS, FLIGHTS, INNER, TEMPLE_TURN, TOWER_AT, areaAt, height, onStair, wellAt } from './layout';
import { named, type Mark } from './map';
import { dressed } from './fronts';
import { relief, type Relief } from './relief';
import { IWAIDA_YARDS, iwaida } from './iwaida';
import { HIBIYA_YARDS, hibiya } from './hibiya';
import { JIZO_YARDS, jizo, type Jizo } from './jizo';
import { daimon } from './daimon';
import { maruyama } from './maruyama';
import { MOMIJI_YARDS, momiji } from './momiji';
import { Parts } from './parts';
import { PARASOLS, PLAZA_YARDS, plaza } from './plaza';
import { PRINCE_YARDS, SHEETS, prince } from './prince';
import { puddle } from './puddle';
import { groundViews } from './scenes';
import { wellHole } from './stairwell';
import { network, pavements } from './streets';
import { Summit } from './summit';
import { hedgerows, plant, undergrowth } from './trees';
import { Life } from './life';
import { COURT_YARDS, templeCourt, type Court } from './temple-court';
import { HALL_YARDS, hallAt, templeHalls } from './temple-halls';
import { Trails } from './ways';
import { Yards } from './yards';

/** Chiều tà ở đây là "giờ xanh" sau lúc mặt trời lặn: trời chàm tím, tháp đã lên đèn cam. */
const SKY: SkyOptions = {
  ...CITY_SKY, fog: [160, 1500],
  moods: [
    {}, {},
    { top: '#1f3a7c', mid: '#8468a2', low: '#ffab84', sun: '#ff9d72', sunPower: 1.55, amb: '#b9bae6', ground: '#7d6478', ambPower: 1.5, hill: '#51528c', glow: 0.86, night: 0.2, cloud: 0.55 },
    { top: '#0a1434', mid: '#1c2f66', low: '#4c5794', sunPower: 1.1, ambPower: 1.2 },
  ],
};

/** Công trình đã có bản dựng riêng. */
const OWN: ReadonlySet<Mark> = new Set<Mark>(['koban', 'nyoirin', 'daiden', 'ankoku', 'sanmon', 'bell', 'kyozo', 'kosho', 'kuromon', 'taitoku', 'jiun', 'kumano', 'enko', 'inuki', 'nishimuki', 'niten', 'daimon']);

/** Đại Điện và Tam quan: thấy từ rất xa nên điện thoại cũng vẽ. Các nhà khác của chùa ẩn đi khi cách quá 190 m dưới đất. */
const KEY: readonly XZ[] = [[-286.1, 38.6], [-424, 109]];
const LOOKS: Record<'aoi' | 'haruto', Look> = {
  aoi: { skin: '#f6d5bb', hair: 'bob', hairColor: '#2c2024', outfit: 'hoodie', color: '#e0492a', accent: '#24315c', hat: 'cap', scale: 1.02 },
  haruto: { skin: '#f0c8a2', hair: 'short', hairColor: '#4a3428', outfit: 'hoodie', color: '#7fb28a', accent: '#5a4a3c', scale: 1.06 },
};

/** Những gì đã dựng, ở đúng chỗ đã dựng: bộ kiểm chứng so với số đo thật (tools/tower/map.mjs). `rot` tính bằng độ. */
export interface Survey { /** Lối người đi bộ và bề rộng: không được chạm tường, cột, gốc cây. */ walkways?: { pts: XZ[]; w: number }[];
  /** Những chỗ phải đi bộ tới được dù không có điểm bấm. */ reach?: Record<string, XZ>;
  marks: Record<string, { x: number; z: number; rot: number; top?: number }>;
  roads: Record<string, XZ[]>;
  stairs: Record<string, { x: number; z: number; steps: number }>;
}

/** Khu quanh Tháp Tokyo theo bản đồ thật: ga Shibakōen, chùa Zōjō-ji, công viên, khe Momiji, chân tháp. */
export default class Shiba extends Region {
  readonly survey: Survey = { marks: {}, roads: {}, stairs: {} };
  readonly boundary = BOUNDARY;
  private readonly parts = new Parts();
  readonly summit: Summit;
  private readonly trails: Trails;
  private readonly woods: Woods;
  private readonly carpets: Carpet[];
  /** Sàn đi được của các công trình có nền cao. */
  private readonly floors: Court['floors'] = [];
  private readonly bell: Court['bell'];
  private readonly jizo: Jizo['rows'];
  private readonly pool: ReturnType<typeof puddle>;
  private readonly life: Life;
  /** Chi tiết nổi trên mặt đứng nhà. Bản nhẹ không có. */
  readonly relief?: Relief;
  readonly npcs: NpcPlace[] = [
    { id: 'aoi', x: 5.4, z: 31.4, face: 0.35, look: LOOKS.aoi },
    { id: 'haruto', x: -336.2, z: -107.4, face: -2.2, look: LOOKS.haruto },
  ];

  constructor(lite: boolean) {
    super(lite, SKY);
    this.limits = { x0: INNER.x0 + 8, x1: INNER.x1 - 8, z0: INNER.z0 + 8, z1: INNER.z1 - 8 };
    this.spawn = { x: -575.2, z: -163.2, yaw: -1.85, pitch: -0.12 };
    this.arrival = 2;
    this.ambience = { wind: 0.6, city: 0.7, birds: 0.35 };
    const { woods, posts } = plant(this.sky, lite), pink = woods.spots.filter((t) => t.kind === 'sakura' || t.kind === 'weeping'); this.woods = woods; this.posts.push(...posts); this.scene.add(woods.build());
    const petals = scatter(pink, [], lite, woods.spots.map((t) => ({ x: t.x, z: t.z, s: SIZE[t.kind][1] * t.s * 1.15 })));
    this.carpets = undergrowth(this.sky, lite); this.scene.add(...this.carpets.map((c) => noMirror(c.mesh)));
    hedgerows(this.sky, this.parts, (o, x, z, reach) => { this.scene.add(o); this.parts.hang(o, x, z, reach); });
    const yards = new Yards([...pavements, ...PLAZA_YARDS, ...MOMIJI_YARDS, ...IWAIDA_YARDS, ...COURT_YARDS, ...HALL_YARDS, ...JIZO_YARDS, ...HIBIYA_YARDS, ...PRINCE_YARDS], network);
    this.scene.add(ground(this.sky, { petals, lite, hole: wellHole, aprons: network.aprons(FLIGHTS.map((f) => ({ pts: f.pts, half: f.w / 2 + 0.2 }))), sink: (x, z) => (network.lift(x, z) !== null ? 0.25 : onStair(x, z, 0.2) ? 0.5 : (yards.has(x, z) ? 0.09 : 0) - network.rise(x, z)) }));
    this.scene.add(noMirror(network.build(strew(new THREE.MeshLambertMaterial({ vertexColors: true }), petals, this.sky, { street: TEMPLE_TURN }))));
    this.scene.add(yards.build(strew(new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), petals, this.sky, { street: 0 })));
    const blocks = cityBlocks(this.sky, OWN, this.survey.marks, lite); blocks.group.name = 'blocks'; this.scene.add(noMirror(blocks.group), noMirror(farCity(this.sky, lite))); this.colliders.push(...blocks.walls);
    this.summit = new Summit(this.sky, this, lite); this.scene.add(this.summit.group); this.colliders.push(...this.summit.solids);
    const front = plaza(this.sky, this.parts, (x, z) => this.surfaceAt(x, z)); this.scene.add(front.group); front.kits.forEach((k) => this.addKit(k)); Object.assign(this.survey.marks, front.marks);
    for (const [x, z] of PARASOLS) { const y = this.surfaceAt(x, z); this.veil(x - 1.3, x + 1.3, y + 2.15, y + 2.75, z - 1.3, z + 1.3); } // camera cúi xuống chui qua vành dù
    this.addKit(iwaida(this.parts, (x, z) => this.surfaceAt(x, z), woods.spots));
    const court = templeCourt((x, z) => this.surfaceAt(x, z), lite); this.raise(court); this.bell = court.bell; this.bell.beam.onHit = () => this.play('bonsho');
    const halls = templeHalls(this.sky, this.parts, (x, z) => this.surfaceAt(x, z), lite); this.raise(halls); Object.assign(this.survey.stairs, halls.stairs);
    const row = jizo(this.parts, (x, z) => this.surfaceAt(x, z), lite); const from = this.raise(row); this.jizo = row.rows; this.jizo.forEach((q, i) => { q.group = from[i]; });
    this.raise(hibiya(this.parts, (x, z) => this.surfaceAt(x, z), woods.spots, lite));
    this.raise({ ...prince(this.parts, (x, z) => this.surfaceAt(x, z), woods.spots, lite), extra: [], floors: [], marks: {} }); this.pool = puddle(this.sky, this.summit.tower, lite); this.scene.add(this.pool.group);
    this.raise({ ...daimon(this.parts, (x, z) => this.surfaceAt(x, z), woods.spots, lite), extra: [], floors: [] });
    const mound = maruyama(this.sky, this.parts, (x, z) => this.surfaceAt(x, z), woods.spots, lite); this.scene.add(mound.group); this.raise({ ...mound, extra: [], floors: [], marks: {} }); this.survey.reach = mound.reach;
    const glen = momiji(this.sky, this.parts, (x, z) => this.surfaceAt(x, z), lite); this.scene.add(glen.group); this.addKit(glen.kit); Object.assign(this.survey.marks, glen.marks); Object.assign(this.survey.stairs, glen.stairs);
    this.survey.marks.foot = { x: TOWER_AT.x, z: TOWER_AT.z - 2.6, rot: 0 }; // thân 76 × 46 m quanh tâm tháp, cộng cánh phụ phía sau
    if (!lite) { this.relief = relief(this.sky, blocks.fronts, blocks.tops, dressed); this.scene.add(noMirror(this.relief.group)); }
    edges(this.parts, (x, z) => this.surfaceAt(x, z));
    this.parts.finish((k) => this.addKit(k));
    mound.water.spare(this.scene, 45); glen.water.spare(this.scene, 45);
    this.life = new Life(this, (x, z) => this.surfaceAt(x, z), lite); this.scene.add(this.life.group); this.survey.walkways = this.life.walkways;
    this.trails = new Trails((x, z) => this.clear(x, z));
    this.lifts(); this.aloftViews(); this.stop(...wellAt(A4, 4, 0), 3.2); this.words(); for (const v of groundViews((x, z) => this.surfaceAt(x, z))) this.view(v);
    // Phim mở đầu đi ngược con đường người chơi sắp đi: từ hàng anh đào dưới chân tháp, qua sân chùa, Tam quan, dọc Hibiya-dōri rồi dừng đúng khung hình đầu tiên ở cửa ga
    this.intro = [
      { from: [-236, 13, 97], at: [-20, 150, 6], fov: 66 },
      { from: [-352, 26, 122], at: [-190, 62, 40], fov: 62 },
      { from: [-470, 17, 141], at: [-330, 26, 78], fov: 58 },
      { from: [-540, 25, 0], at: [-300, 66, 0], fov: 58 },
      { from: [-581.3, 1.1, -165], at: [-575.7, 2.57, -163.4], fov: 52 },
    ];
    for (const id of ['tower', 'drop', 'slope', 'back'] as const) this.survey.roads[id] = named[id];
    for (const [id, x, z] of [['plaza', -75, 32], ['prince', -439, -23]] as const) { const f = FLIGHTS.find((q) => q.pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < 22) && q.steps > 30); if (f) this.survey.stairs[id] = { x: (f.pts[0][0] + f.pts[f.pts.length - 1][0]) / 2, z: (f.pts[0][1] + f.pts[f.pts.length - 1][1]) / 2, steps: f.steps }; }
  }

  /** Nhận một cụm công trình chùa: mỗi bộ dựng ẩn hiện theo khoảng cách riêng. */
  private raise(c: Pick<Court, 'kits' | 'extra' | 'floors' | 'marks'>) { const groups = c.kits.map(({ k, x, z, reach }) => { const g = this.addKit(k); this.parts.hang(g, x, z, reach, this.lite && reach >= 300 && !KEY.some(([a, b]) => Math.hypot(a - x, b - z) < 20) ? 190 : reach); return g; }); for (const o of c.extra) this.scene.add(o); this.floors.push(...c.floors); Object.assign(this.survey.marks, c.marks); return groups; }

  /** Thang máy và cầu thang giữa mặt đất và hai tầng đài. */
  private lifts() {
    const { x: X, z: Z } = TOWER_AT, { deck, deckLow, tower } = this.summit, D = deck.spots, L = deckLow.spots, door = Z + tower.entrance[2];
    this.gate({ id: 'g-up', ja: 'エレベーターに {乗|の}る', romaji: 'Erebētā ni noru', vi: 'Lên đài quan sát', say: { ja: '{上|うえ}へ まいります。', romaji: 'Ue e mairimasu.', vi: 'Thang máy đi lên ạ.' }, to: { x: X - 11.4, z: Z + 4.2, yaw: 0.95, pitch: 0.03, level: 1 }, seconds: 4 }, X, door, 2.2);
    this.gate({ id: 'g-down', ja: '{下|した}へ {降|お}りる', romaji: 'Shita e oriru', vi: 'Xuống mặt đất', say: { ja: '{下|した}へ まいります。', romaji: 'Shita e mairimasu.', vi: 'Thang máy đi xuống ạ.' }, to: { x: X, z: door + 3, yaw: Math.PI }, seconds: 4 }, L.lift[0], L.lift[1], 2.2, 2);
    // Như tháp thật: thang máy lên tới tầng 2, còn đi xuống thì phải ra tầng 1
    this.gate({ id: 'g-1f', ja: '{下|した}の {階|かい}へ', romaji: 'Shita no kai e', vi: 'Xuống tầng 1 của đài: ô kính sàn, thang máy về mặt đất', to: { x: L.stair[0], z: L.stair[1] - 0.6, yaw: 0, level: 2 }, foot: true }, D.stair[0], D.stair[1], 1.7, 1);
    this.gate({ id: 'g-2f', ja: '{上|うえ}の {階|かい}へ', romaji: 'Ue no kai e', vi: 'Lên tầng 2 của đài', to: { x: D.stair[0], z: D.stair[1] + 0.6, yaw: Math.PI, level: 1 }, foot: true }, L.stair[0], L.stair[1], 1.7, 2);
  }

  /** Mười sáu từ, mỗi từ gắn với một vật có thật trên đường từ ga tới đài quan sát. */
  private words() {
    const { x: X, z: Z } = TOWER_AT, [wx, wz] = this.summit.deckLow.spots.floorWindows[0], [ox, oz] = hallAt(36.4, 20.4), [bx, bz, a] = SHEETS[0];
    this.word('tk-deguchi', ...wellAt(A4, -0.4, 2.7), 2, 2.6);
    this.word('tk-bento', bx - 0.6 * Math.cos(a) + 0.2 * Math.sin(a), bz + 0.6 * Math.sin(a) + 0.2 * Math.cos(a), 1.1, 2.6);
    this.word('tk-shingo', -439.4, 102.4, 2.5, 2.8);
    this.word('tk-omamori', ox, oz, 2, 2.6);
    this.word('tk-oto', -366.9, 107.6, 1.9, 3.2);
    this.word('tk-kazaguruma', -263.0, 98.2, 1.2, 2.6);
    this.word('tk-tawa', -227.2, 90.2, 2.2, 3);
    this.word('tk-momiji', -117.4, -30.4, 1.9, 2.8);
    this.word('tk-basutei', -65.4, 14.8, 2.2, 2.6);
    this.word('tk-takushi', -21, 41.4, 1.5, 2.6);
    this.word('tk-koinobori', 2.4, 37.6, 2.6, 3);
    this.word('tk-omiyage', X + 10.4, Z + 24.8, 2, 2.4);
    this.word('tk-erebeta', X - 3.6, Z + 27.8, 1.9, 2.2);
    this.word('tk-tenbodai', X - 11.8, Z - 3.2, 1.7, 2.4, 1);
    this.word('tk-mado', wx, wz, 0.9, 2.2, 2);
    this.word('tk-biru', X + 0.2, Z + 12.2, 1.7, 2.4, 1);
  }

  override inspect(id: string): Cue | null {
    if (id === 'tk-oto') { this.bell.beam.strike(); return null; } // tiếng chuông vang đúng lúc chày chạm, xem onHit
    if (id === 'tk-tawa') { this.summit.ring(); return 'chime'; }
    if (id === 'tk-takushi') return 'horn';
    return null;
  }

  /** Bốn góc ngắm trên đài. Hướng tính theo la bàn thật: Phú Sĩ 251°, nhìn qua mặt 南西. */
  private aloftViews() {
    const { x: X, z: Z } = TOWER_AT, { deck, deckLow } = this.summit, F = deck.floor, F1 = deckLow.floor, [fx, fz] = deckLow.spots.floorWindows[1];
    const toward = (deg: number, dist: number, y: number, [x, z]: XZ): [number, number, number] => { const [dx, dz] = bearing(deg, dist, COMPASS); return [x + dx, F + y, z + dz]; };
    this.view({ id: 'v-fuji', ja: '{展望台|てんぼうだい}から {見|み}る {富士山|ふじさん}', romaji: 'Tenbōdai kara miru Fujisan', vi: 'Núi Phú Sĩ ở chân trời phía tây', x: X + 1.6, z: Z - 12.2, level: 1, from: [X - 0.8, F + 1.7, Z - 15.9], to: [X + 1, F + 1.8, Z - 15.9], at: toward(251, 100, -0.6, [X, Z - 15.9]), fov: 31, best: 2 });
    this.view({ id: 'v-below', ja: '{空|そら}から {見|み}る お{寺|てら}', romaji: 'Sora kara miru otera', vi: 'Chùa và hàng hoa nhìn từ trên cao', x: X - 12.2, z: Z + 2.8, level: 1, from: [X - 15.9, F + 1.8, Z + 7], to: [X - 15.9, F + 1.8, Z + 4], at: [-322, 4, 66], fov: 47, best: 2 });
    this.view({ id: 'v-deck', ja: '{光|ひかり}の {川|かわ}', romaji: 'Hikari no kawa', vi: 'Dòng sông ánh đèn của cao tốc vòng C1', x: X - 5.2, z: Z - 12.2, level: 1, from: [X - 9, F + 1.8, Z - 15.9], to: [X - 6, F + 1.8, Z - 15.9], at: [-150, 14, -440], fov: 56, best: 3 });
    this.view({ id: 'v-floor', ja: '{足|あし}の {下|した}の {窓|まど}', romaji: 'Ashi no shita no mado', vi: 'Nhìn thẳng xuống qua ô kính dưới sàn', x: fx - 1.9, z: fz, level: 2, from: [fx, F1 + 0.62, fz - 0.03], to: [fx, F1 + 0.5, fz], at: [fx, F1 - 100, fz + 9], fov: 64, best: 1 });
  }

  height(x: number, z: number) { return height(x, z); }
  /** Chỗ đặt chân dưới mặt đất, không phụ thuộc tầng của người chơi (xe và người đi bộ cũng dùng). */
  private surfaceAt(x: number, z: number) { let y = height(x, z) + (network.lift(x, z) ?? network.rise(x, z)); for (const f of this.floors) if (Math.abs(x - f.x) < f.r && Math.abs(z - f.z) < f.r) y = Math.max(y, f.at(x, z)); return y; }
  override ground(x: number, z: number) { return this.level === 1 ? this.summit.deck.floor : this.level === 2 ? this.summit.deckLow.floor : this.surfaceAt(x, z); }
  protected override confine(from: { x: number; z: number }, to: { x: number; z: number }) { if (this.level) return; this.life.traffic.push(to); keepIn(from, to); }
  override wayTo(from: { x: number; z: number }, to: { x: number; z: number }) { return this.trails.path(from, to); }
  area(x: number, z: number) { return areaAt(x, z, this.level); }
  override surface(x: number, z: number) { return this.level ? 'wood' as const : soft(x, z) ? 'grass' as const : 'stone' as const; }
  override petalRain(_: THREE.Vector3) { return this.level ? 0 : 0.6; }
  override update(dt: number, player: THREE.Vector3, focus: THREE.Vector3 = player, eye: THREE.Vector3 = player) { const up = eye.y > 90; this.parts.see(eye, up); this.summit.see(eye, up); this.pool.see(eye); this.life.see(eye, up); this.relief?.see(eye, up); this.woods.update(eye, focus.x - eye.x, focus.z - eye.z, up); for (const c of this.carpets) c.update(eye, !up); super.update(dt, player, focus, eye); }
  protected override tick(dt: number, t: number, p: THREE.Vector3) { this.life.update(dt, p, this.sky, this.level); this.life.hear(this.ambience, p, this.level); this.bell.beam.update(dt); for (const j of this.jizo) if (j.group.visible) j.row.update(dt); if (this.summit.update(dt, t, p) && this.sky.period > 1) this.play('chime'); }
}
