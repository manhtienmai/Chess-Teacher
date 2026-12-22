import * as THREE from 'three';
import { noMirror } from '../../../render/water';
import { Crowd } from '../../crowd';
import type { Collider } from '../../kit';
import { Koinobori, TOWER, TokyoTower, mainDeckInterior, type DeckInterior } from '../../landmarks/tokyo-tower';
import type { Region } from '../../region';
import type { Sky } from '../../sky';
import { lightRiver } from '../tower-life';
import { EXPRESS } from './buildings';
import { CITY_Y, TOWER_AT } from './layout';

/** Chữ hướng và tên cảnh cho các mặt +Z, +X, −Z, −X của đài, theo la bàn thật (34°, 304°, 214°, 124°). */
const FACING: [string, string, string, string] = ['北東', '北西', '南西', '南東'];
const SIGHTS: [string, string][] = [['東京駅・スカイツリー', 'Tokyo Stn.  Skytree'], ['新宿・麻布台', 'Shinjuku  Azabudai'], ['富士山・横浜', 'Mt. Fuji  Yokohama'], ['増上寺・お台場', 'Zōjō-ji  Odaiba']];
/** Đầu dây cờ cá chép phía đường, so với tâm tháp: nửa bề ngang, độ cao trên sàn FootTown, khoảng cách. */
export const KOI = { half: 21.5, y: 10.4, z: 40 };
type Pose = 'look' | 'photo' | 'point' | 'stand';

/** Tháp Tokyo ở đúng tâm toạ độ, hai tầng đài chính, cờ cá chép và dòng đèn cao tốc nhìn từ trên đài. */
export class Summit {
  readonly group = new THREE.Group();
  /** Tháp nhìn từ xa (bớt giằng nhỏ) và bản đủ chi tiết khi tới gần. */
  readonly tower: TokyoTower; private readonly close: TokyoTower | null;
  readonly koi: Koinobori;
  /** Đài chính: tầng 2 (Region.level 1, nơi thang máy đưa lên) và tầng 1 (level 2, ô kính sàn và thang đi xuống). */
  readonly deck: DeckInterior; readonly deckLow: DeckInterior;
  readonly solids: Collider[];
  private readonly guests: [Crowd, Crowd]; private readonly rivers: THREE.Mesh[]; private hour = 0;

  constructor(sky: Sky, host: Region, lite: boolean) {
    const { x: X, y: Y, z: Z } = TOWER_AT;
    this.tower = new TokyoTower(sky, { lite: true }); this.close = lite ? null : new TokyoTower(sky); this.tower.group.traverse((o) => { o.castShadow = lite; });
    for (const t of [this.tower, this.close]) if (t) { t.group.position.set(X, Y, Z); this.group.add(t.group); }
    // 333 con cá: 19 dây từ nóc tầng 4 FootTown ra giàn cột ở mép sân (giàn dựng trong plaza.ts)
    const rows = 19, lines = Array.from({ length: rows }, (_, i): [[number, number, number], [number, number, number]] => { const x = KOI.half * (i / (rows - 1) * 2 - 1), mid = Math.abs(x) < 7.8; return [[x * 0.95, 17.4, mid ? 24.5 : 23.7], [x, KOI.y, KOI.z]]; });
    this.koi = new Koinobori(sky, { cables: lines, each: lines.map((_, i) => (lite ? 9 : i % 2 ? 17 : 18)), wind: 0.2, sag: 1.5, length: [1.25, 1.95] }); noMirror(this.koi.group).position.set(X, Y, Z);
    const room = { x: X, y: Y, z: Z, labels: FACING, names: SIGHTS };
    this.deck = mainDeckInterior(sky, { ...room, storey: 2, level: 1 }); this.deckLow = mainDeckInterior(sky, { ...room, storey: 1, level: 2 });
    this.solids = [...this.tower.solids(X, Y, Z), ...this.deck.colliders, ...this.deckLow.colliders];
    this.rivers = EXPRESS.slice(0, 2).map((pts) => lightRiver(pts, CITY_Y + 15.3));
    /** Khách trên đài: [x, z so với tâm tháp, dáng]; đứng gần mặt nào thì nhìn ra mặt đó. */
    const visitors = (deck: DeckInterior, level: number, seed: number, list: [number, number, Pose][]) => {
      const c = new Crowd({ height: () => deck.floor, lite, seed, umbrella: 0, standers: list.map(([x, z, pose]) => ({ x: X + x, z: Z + z, face: Math.abs(x) > Math.abs(z) ? Math.sign(x) * 1.57 : z > 0 ? 0 : Math.PI, pose: pose as 'look' })) }); c.block(host, level); return c;
    };
    this.guests = [
      visitors(this.deck, 1, 12, [[-12.4, -7.2, 'look'], [-12.3, -8.2, 'photo'], [12.4, 6.4, 'photo'], [12.3, -4.4, 'look'], [4.4, 12.5, 'point'], [3.4, 12.6, 'stand'], [-3.6, -12.5, 'photo'], [6.2, -12.4, 'look'], [-7, 12.4, 'stand']]),
      visitors(this.deckLow, 2, 15, [[-12.4, 3.6, 'look'], [12.4, 1.2, 'photo'], [12.3, 2.3, 'look'], [7.4, 12.5, 'point'], [-7.6, 12.5, 'photo']]),
    ];
    this.group.add(this.koi.group, this.deck.group, this.deckLow.group, ...this.rivers, ...this.guests.map((g) => g.group));
  }
  /** Vương miện trên hai đài sáng trắng tinh. */
  ring() { this.tower.chime(16); this.close?.chime(16); }
  /** Ẩn những gì mắt không thể thấy từ chỗ camera. */
  see(eye: THREE.Vector3, up: boolean) {
    const inside = up && Math.max(Math.abs(eye.x - TOWER_AT.x), Math.abs(eye.z - TOWER_AT.z)) < TOWER.deckHalf - 0.3, below = eye.y < this.deck.floor - 0.4, d = Math.hypot(eye.x - TOWER_AT.x, eye.z - TOWER_AT.z), far = !up && d > 150;
    this.deck.group.visible = this.guests[0].group.visible = up && !below; this.deckLow.group.visible = this.guests[1].group.visible = up && below;
    for (const q of this.rivers) q.visible = up;
    this.tower.aloft(inside); this.close?.aloft(inside); this.koi.group.visible = up ? d < 30 : d < 230;
    if (this.close) { this.close.group.visible = !far; this.tower.group.visible = far; }
  }
  update(dt: number, t: number, p: THREE.Vector3) {
    this.tower.update(dt, t); this.close?.update(dt, t); for (const c of this.guests) if (c.group.visible) c.update(dt, p);
    const h = Math.floor(t / 240); if (h === this.hour) return false; this.hour = h; this.ring(); return true; // cứ bốn phút vương miện sáng báo giờ
  }
}
