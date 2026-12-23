import * as THREE from 'three';
import { quality } from '../../../render/quality';
import { CITY_SKY } from '../../city';
import { Region, type Area, type Place } from '../../region';
import { backdrop, loadCity, wardAt, type City } from './city';
import { DISTRICTS, Site, type District } from './districts';
import { TILE } from './format';
import { Landmarks } from './landmarks';
import { Materials, REACH } from './material';
import { Props } from './props';
import { Stream } from './stream';
import { roamer, route } from './way';

const BODY = 0.38, STEP_UP = 0.95;
/** Chỗ đặt từ vựng, đo bằng kinh vĩ độ thật rồi dời ra chỗ đứng được. */
const WORDS_AT: Record<string, [number, number]> = {
  'tc-manhoru': [-8.5, 64.4], 'tc-hashi': [0, 2], 'tc-eki': [-822.2, 321], 'tc-hori': [-1154.5, 157.3], 'tc-kosaten': [-6690.3, 2730.7], 'tc-kawa': [2173.4, -2943],
  'tc-biru': [-7454.3, -598.7], 'tc-kosoku': [204, 13.7], 'tc-denchu': [-465.7, -4612.1], 'tc-ku': [-1871.6, -1117.7], 'tc-roji': [-3074.1, -1955.8], 'tc-umi': [109.2, 5997.4],
};
let city: City;
/** Nạp dữ liệu chung trước khi dựng vùng: `Region` phải dựng xong ngay trong hàm khởi tạo. */
export async function preload() { city = await loadCity(); }

/**
 * Tokyo tỉ lệ 1:1, đủ 23 quận. Gốc toạ độ là cột mốc 0 km trên cầu Nihonbashi, +X đông, −Z bắc, y là cao độ so với mực nước biển.
 * Nhà, đường, sông dựng tự động theo ô 1 km từ dữ liệu đo thật; khu nào dựng tay thì khai báo trong `districts/`.
 */
export default class Tokyo extends Region {
  readonly city = city;
  readonly stream: Stream;
  private mats: Materials;
  private props: Props;
  private marks: Landmarks;
  /** Khu dựng tay đang có mặt quanh người chơi. `null`: đang tải mã của khu. */
  private sites = new Map<District, { site: Site; drop: () => void } | null>();
  /** Độ cao chỗ người chơi đang đứng, để biết đang ở trên cầu hay dưới gầm cầu. */
  private stand = -999; private foot = { x: 0, z: 0 };

  constructor(lite: boolean) {
    super(lite, { ...CITY_SKY, shadow: 46, fog: [220, REACH * 1.5] });
    this.limits = { x0: -20000, x1: 14000, z0: -16000, z1: 19000 };
    this.mats = new Materials(this.sky, lite ? REACH * 0.62 : REACH);
    this.scene.add(backdrop(city, this.mats));
    this.stream = new Stream(city, this.mats, this.sky, lite, DISTRICTS.flatMap((d) => d.clear.map((r) => Float32Array.from(r))), quality.tier > 1 ? 8 : 4);
    this.props = new Props(this.mats, lite, (l) => this.glows(l));
    this.marks = new Landmarks(this.sky, lite); const solid = this.marks.solids(); this.colliders.push(...solid.walls); this.posts.push(...solid.posts);
    this.scene.add(this.stream.group, this.props.group, this.marks.group);
    this.ambience = { city: 0.8, wind: 0.35, birds: 0.25 };
    this.spawn = { x: -31.5, z: 62, yaw: -0.5 };
    for (const [id, [x, z]] of Object.entries(WORDS_AT)) this.word(id, x, z, 1.7, 4);
    city.stations.forEach((s, i) => this.spots.push({ id: `travel:${i}`, kind: 'travel', x: s.x, y: this.height(s.x, s.z) + 3, z: s.z, r: 34 }));
  }

  /** Tải đủ quanh một chỗ, gồm cả khu dựng tay ở đó. Suốt lúc chờ, phần đang tải không bị kéo về chỗ người chơi đang đứng. */
  override async prepare(at: Place) { await this.stream.ready(at.x, at.z, this.lite ? 120 : 260, () => Promise.all(this.nearby(at.x, at.z))); this.stand = -999; this.seat(at.x, at.z); this.props.update(this.stream.tiles, this.stream.version, at.x, at.z); }

  /** Dựng các khu ở gần, gỡ các khu đã ở xa. Khu chỉ dựng khi ô đất dưới chân nó đã đủ chi tiết, vì cần độ cao thật. Trả về những khu đang dựng dở. */
  private nearby(x: number, z: number): Promise<void>[] {
    const busy: Promise<void>[] = []; for (const d of DISTRICTS) {
      const far = Math.hypot(d.at[0] - x, d.at[1] - z), reach = Math.min(d.reach ?? 420, this.lite ? 240 : 560), had = this.sites.get(d);
      if (had && far > reach + 160) { had.drop(); this.sites.delete(d); this.stream.version++; }
      if (had === undefined && far <= reach && this.stream.at(...d.at)?.lod === 0) busy.push(this.raise(d));
    } return busy;
  }
  private async raise(d: District) {
    this.sites.set(d, null); const [ox, oz] = d.at;
    try {
      const make = (await d.load()).default; if (this.gone) return; const site = new Site(d, this.sky, this.lite, (a, b) => this.height(a, b), (a, b) => this.wet(a, b)); site.tick = make(site) ?? null;
      const paths = site.paths.map(([a, b, c, e]) => [a + ox, b + oz, c + ox, e + oz]), off = this.mount(site.kit, ox, site.y, oz, site.posts); for (const p of paths) this.stream.paths.add(p);
      this.sites.set(d, { site, drop: () => { off(); for (const p of paths) this.stream.paths.delete(p); } }); this.stream.version++;
    } catch (e) { console.warn('Khu', d.id, e); setTimeout(() => { if (this.sites.get(d) === null) this.sites.delete(d); }, 8000); } // có thể do đứt mạng: lát nữa thử lại
  }
  private gone = false;

  private seen = -1;
  /** Ô mới nạp xong: đặt lại độ cao các điểm tương tác quanh đó theo địa hình thật. */
  private seat(x: number, z: number) { this.seen = this.stream.version; for (const s of this.spots) if (s.kind !== 'cover' && Math.hypot(s.x - x, s.z - z) < 700) s.y = this.rest(s.x, s.z) + (s.kind === 'travel' ? 3 : 1.7); }

  height(x: number, z: number) { return this.stream.height(x, z); }
  /** Mặt cầu đi được tại một điểm, trong tầm bước chân từ độ cao `y`; −999 nếu không có. */
  private deck(x: number, z: number, y: number) {
    let best = -999; this.around(x, z, (t, u, w) => t.near(u, w, (kind, v, k) => {
      if (kind !== 2) return; const ax = v[k], az = v[k + 1], dx = v[k + 2] - ax, dz = v[k + 3] - az, q = Math.max(0, Math.min(1, ((u - ax) * dx + (w - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(u - ax - dx * q, w - az - dz * q) > v[k + 6] - 0.25) return; const h = v[k + 4] + (v[k + 5] - v[k + 4]) * q; if (h <= y + STEP_UP && h > best) best = h;
    }));
    for (const s of this.sites.values()) if (s) { const h = s.site.floorAt(x, z); if (h <= y + STEP_UP && h > best) best = h; } return best;
  }
  /** Ô chứa điểm và các ô kề bên khi điểm nằm sát mép (nhà và cầu có thể lấn sang). */
  private around(x: number, z: number, f: (t: Stream['tiles'] extends Map<string, infer T> ? T : never, u: number, w: number) => void) {
    const i = Math.floor(x / TILE), j = Math.floor(z / TILE), u = x - i * TILE, w = z - j * TILE, a = u < 70 ? -1 : 0, b = u > TILE - 70 ? 1 : 0, c = w < 70 ? -1 : 0, d = w > TILE - 70 ? 1 : 0;
    for (let q = c; q <= d; q++) for (let p = a; p <= b; p++) { const t = this.stream.tiles.get(`${i + p}_${j + q}`); if (t && t.lod === 0) f(t, u - p * TILE, w - q * TILE); }
  }
  override ground(x: number, z: number) { const g = this.height(x, z), d = this.deck(x, z, this.stand < -900 ? g + 1 : this.stand); return Math.max(g, d); }
  /** Có phải mặt nước, và không có cầu nào đỡ bên trên. */
  wet(x: number, z: number) { const t = this.stream.at(x, z); return !!t && t.lod === 0 && t.field(x - t.p.i * TILE, z - t.p.j * TILE, 2) < 0.35; }

  override resolve(from: { x: number; z: number }, to: { x: number; z: number }) {
    // Bộ tìm đường cũng gọi hàm này từ những chỗ không phải nơi người chơi đứng, nên không được nhớ gì ở đây
    const mine = this.stand > -900 && Math.hypot(from.x - this.foot.x, from.z - this.foot.z) < 0.02, here = mine ? this.stand : this.rest(from.x, from.z), clear = (x: number, z: number) => { const g = this.height(x, z), d = this.deck(x, z, here); if (this.wet(x, z)) return d > -900; return Math.max(g, d) > here - 1.6 && g < here + STEP_UP + 0.4; };
    super.resolve(from, to);
    for (let pass = 0; pass < 2; pass++) this.around(to.x, to.z, (t, u0, w0) => {
      let u = u0, w = w0; const foot = here + 0.3;
      t.near(u, w, (kind, v, k) => {
        if (kind === 0) { if (v[k + 6] < foot) return; const c = v[k + 4], s = v[k + 5], dx = u - v[k], dz = w - v[k + 1], a = dx * c + dz * s, b = -dx * s + dz * c, W = v[k + 2] + BODY, D = v[k + 3] + BODY; if (Math.abs(a) >= W || Math.abs(b) >= D) return; let p = a, q = b; if (W - Math.abs(a) < D - Math.abs(b)) p = a < 0 ? -W : W; else q = b < 0 ? -D : D; u = v[k] + p * c - q * s; w = v[k + 1] + p * s + q * c; }
        else if (kind === 1) { if (v[k + 4] < foot) return; const ax = v[k], az = v[k + 1], dx = v[k + 2] - ax, dz = v[k + 3] - az, q = Math.max(0, Math.min(1, ((u - ax) * dx + (w - az) * dz) / (dx * dx + dz * dz || 1))), nx = u - ax - dx * q, nz = w - az - dz * q, l = Math.hypot(nx, nz); if (l >= BODY || l < 1e-5) return; u = ax + dx * q + (nx / l) * BODY; w = az + dz * q + (nz / l) * BODY; }
      });
      to.x += u - u0; to.z += w - w0;
    });
    // Kẹp giữa hai nhà, lực đẩy của nhà này có thể ép người chơi xuyên tường nhà kia: gặp vậy thì trượt theo một trục, không được nữa thì đứng yên
    const held = this.inside(from.x, from.z, here + 0.3), fine = (x: number, z: number) => clear(x, z) && (held || (!this.inside(x, z, here + 0.3) && !this.crosses(from.x, from.z, x, z, here + 0.3)));
    if (!fine(to.x, to.z)) { if (fine(to.x, from.z)) to.z = from.z; else if (fine(from.x, to.z)) to.x = from.x; else { to.x = from.x; to.z = from.z; } }
    if (wardAt(this.city, to.x, to.z) < 0 && wardAt(this.city, from.x, from.z) >= 0) { to.x = from.x; to.z = from.z; }
  }
  /** Tâm người đang lún vào một khối nhà vuông. */
  private inside(x: number, z: number, foot: number) { let hit = false; this.around(x, z, (t, u, w) => t.near(u, w, (kind, v, k) => { if (hit || kind !== 0 || v[k + 6] < foot) return; const c = v[k + 4], s = v[k + 5], dx = u - v[k], dz = w - v[k + 1]; hit = Math.abs(dx * c + dz * s) < v[k + 2] + 0.1 && Math.abs(-dx * s + dz * c) < v[k + 3] + 0.1; })); return hit; }
  /** Đoạn đường từ a tới b có cắt qua một bức tường không. */
  private crosses(ax: number, az: number, bx: number, bz: number, foot: number) {
    let hit = false; this.around(bx, bz, (t, u, w) => { const p = u + ax - bx, q = w + az - bz; t.near(u, w, (kind, v, k) => { if (hit || kind !== 1 || v[k + 4] < foot) return; const cx = v[k], cz = v[k + 1], dx = v[k + 2] - cx, dz = v[k + 3] - cz, s0 = dx * (q - cz) - dz * (p - cx), s1 = dx * (w - cz) - dz * (u - cx); if (s0 > 0 === s1 > 0) return; const ex = u - p, ez = w - q, r0 = ex * (cz - q) - ez * (cx - p), r1 = ex * (cz + dz - q) - ez * (cx + dx - p); hit = r0 > 0 !== r1 > 0; }); }); return hit;
  }
  /** Độ cao mặc nhiên của một chỗ: mặt cầu nếu bên dưới là nước, không thì mặt đất. */
  private rest(x: number, z: number) { const g = this.height(x, z); return this.wet(x, z) ? Math.max(g, this.deck(x, z, g + 14)) : g; }

  /** Nằm trong lòng một ngôi nhà, kể cả dải sát mép tường mà `solid` bỏ qua cho người đi ngoài phố. */
  private under(x: number, z: number) { const t = this.stream.at(x, z); return !!t && t.tall(x - t.p.i * TILE, z - t.p.j * TILE) > 0; }
  /** Trống đủ chỗ đứng: không phải nước, không chạm nhà, tường, cột. */
  private open(x: number, z: number, pad = 0.55) { return !this.wet(x, z) && !this.under(x, z) && !this.solid(x, z, this.height(x, z) + 0.4, pad) && this.clear(x, z, pad); }
  /** Từ một điểm đi bộ được ra xa `far` mét không (chứ không phải kẹt trong sân kín). `dead`: các chỗ đã biết là kín, dùng chung giữa nhiều lần hỏi. */
  private free(x0: number, z0: number, far = 80, dead = new Set<number>()) {
    const S = 1.2, i0 = Math.round(x0 / S), j0 = Math.round(z0 / S), key = (i: number, j: number) => (i + 20000) * 40000 + j + 20000, seen = new Set<number>([key(i0, j0)]), q: [number, number][] = [[i0, j0]];
    while (q.length && seen.size < 12000) {
      const [i, j] = q.pop()!; if (dead.has(key(i, j))) break; if (Math.hypot(i - i0, j - j0) * S > far) return true; const h = this.height(i * S, j * S), next: [number, number][] = [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]; next.sort((a, b) => Math.hypot(a[0] - i0, a[1] - j0) - Math.hypot(b[0] - i0, b[1] - j0));
      for (const [a, b] of next) { const k = key(a, b), x = a * S, z = b * S; if (seen.has(k)) continue; seen.add(k); if (Math.abs(this.height(x, z) - h) < 0.7 && this.open(x, z, 0.4)) q.push([a, b]); }
    }
    for (const k of seen) dead.add(k); return false;
  }
  /** Khoảng trống phía trước theo một hướng, tối đa `max` mét. */
  private sight(x: number, z: number, dx: number, dz: number, max: number) { const y = this.height(x, z) + 1.5; for (let t = 1.5; t < max; t += 1.5) if (this.solid(x + dx * t, z + dz * t, y, 0.3)) return t; return max; }
  /**
   * Chỗ đứng được gần một điểm nhất: ưu tiên vỉa hè, rồi mép đường nhỏ, rồi sân trống. Quay mặt về phía thoáng nhất, sau lưng còn chỗ cho camera.
   * Cần dữ liệu quanh đó đã nạp (`prepare`). `ward`: phải nằm trong quận này. null nếu quanh đó không có chỗ nào.
   */
  settle(x: number, z: number, reach = 60, ward = -1): Place | null {
    let best: [number, number] | null = null, cost = Infinity; const dead = new Set<number>(), roams = roamer(this.stream, x, z, 260);
    for (let r = 0; r <= reach && r < cost; r += r < 12 ? 0.8 : 1.6) for (let k = 0, n = Math.max(1, Math.round((r * 6.283) / (r < 12 ? 0.9 : 1.8))); k < n; k++) {
      const a = (k / n) * 6.283, u = x + Math.sin(a) * r, w = z + Math.cos(a) * r, t = this.stream.at(u, w); if (!t || t.lod) continue; const i = u - t.p.i * TILE, j = w - t.p.j * TILE, road = t.field(i, j, 0), paved = t.field(i, j, 1);
      const price = r + (paved < -0.35 && road > 0.45 ? 0 : road < -0.6 && road > -1.9 ? 6 : paved < 0 && road > 0 ? 7 : road <= 0 ? 46 : 26); if (price >= cost || !this.open(u, w, 0.75) || (ward >= 0 && wardAt(this.city, u, w) !== ward) || !roams(u, w) || !this.free(u, w, 80, dead)) continue; cost = price; best = [u, w];
    }
    if (!best) return null; const [u, w] = best; let yaw = 0, top = -1;
    for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.283, dx = -Math.sin(a), dz = -Math.cos(a), v = this.sight(u, w, dx, dz, 70) + Math.min(9, this.sight(u, w, -dx, -dz, 9)) * 3; if (v > top) { top = v; yaw = a; } }
    return { x: +u.toFixed(2), z: +w.toFixed(2), yaw: +yaw.toFixed(2) };
  }

  /** Ga gần một điểm nhất. */
  station(x: number, z: number) { return this.city.stations.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)); }

  override wayTo(from: { x: number; z: number }, to: { x: number; z: number }) { return route(this.stream, from, to); }

  /** Điểm (x, z) ở độ cao y có nằm trong nhà không, nới thêm `pad`. */
  solid(x: number, z: number, y: number, pad = 0.3) {
    let hit = false; this.around(x, z, (t, u, w) => { if (hit) return; t.near(u, w, (kind, v, k) => {
      if (hit) return; if (kind === 0) { if (v[k + 6] < y) return; const c = v[k + 4], s = v[k + 5], dx = u - v[k], dz = w - v[k + 1]; hit = Math.abs(dx * c + dz * s) < v[k + 2] + pad && Math.abs(-dx * s + dz * c) < v[k + 3] + pad; }
      else if (kind === 1) { if (v[k + 4] < y) return; const ax = v[k], az = v[k + 1], dx = v[k + 2] - ax, dz = v[k + 3] - az, q = Math.max(0, Math.min(1, ((u - ax) * dx + (w - az) * dz) / (dx * dx + dz * dz || 1))); hit = Math.hypot(u - ax - dx * q, w - az - dz * q) < pad; }
    }); if (!hit) { const h = t.tall(u, w); hit = h > 0 && this.stream.height(x, z) + h > y && t.tall(u + 1, w) > 0 && t.tall(u - 1, w) > 0 && t.tall(u, w + 1) > 0 && t.tall(u, w - 1) > 0; } }); return hit;
  }
  override cameraRoom(origin: THREE.Vector3, dir: THREE.Vector3, want: number) {
    const room = super.cameraRoom(origin, dir, want), n = Math.max(6, Math.ceil(room / 0.3)); for (let i = 1; i <= n; i++) { const t = (room * i) / n, x = origin.x + dir.x * t, z = origin.z + dir.z * t, y = origin.y + dir.y * t; if (this.solid(x, z, y, 0.28) || y < this.height(x, z) + 0.12) return Math.max(0.6, (room * (i - 1)) / n - 0.05); } return room;
  }
  override surface(x: number, z: number) { const t = this.stream.at(x, z); return t && t.lod === 0 && t.field(x - t.p.i * TILE, z - t.p.j * TILE, 3) < 0 ? 'grass' as const : 'stone' as const; }
  override petalRain() { return 0.25; }
  area(x: number, z: number): Area { let best = this.city.quarters[0], d = Infinity; for (const q of this.city.quarters) { const e = (q.x - x) ** 2 + (q.z - z) ** 2; if (e < d) { d = e; best = q; } } const w = this.city.wards[best.w]; return { id: `${best.ja}-${best.w}`, ja: best.ja, kana: best.kana, romaji: w.romaji, vi: w.vi }; }

  protected override tick(dt: number, t: number, player: THREE.Vector3) {
    const p = this.sky.phase, m = this.mats.mood.value.set(0, 0, 0, 0); m.setComponent(p.a, 1 - p.f); m.setComponent(p.b, m.getComponent(p.b) + p.f); this.mats.sync();
    this.stand = this.ground(player.x, player.z); this.foot.x = player.x; this.foot.z = player.z;
    this.stream.update(player.x, player.z); if (!this.stream.held) this.nearby(player.x, player.z); for (const s of this.sites.values()) s?.site.tick?.(dt, t, player); if (this.stream.version !== this.seen) this.seat(player.x, player.z); this.props.update(this.stream.tiles, this.stream.version, player.x, player.z);
    this.marks.update(player.x, player.z, (a, b) => this.stream.height(a, b), dt, t);
  }
  override dispose() { this.gone = true; this.stream.dispose(); super.dispose(); }
}
