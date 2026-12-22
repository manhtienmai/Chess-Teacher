import * as THREE from 'three';
import { along, lengthOf, offset, pointAt, slice, type XZ } from '../../../core/path';
import { smooth } from '../../../core/math';
import { noMirror } from '../../../render/water';
import { Crowd, gazers, type CrowdOptions, type Pose, type Stander, type Walkway } from '../../crowd';
import type { Ambience } from '../../region';
import type { Sky } from '../../sky';
import { Traffic, Track, type Route } from '../../traffic';
import { Pigeons, flock, pairUp } from '../tower-life';
import { NORTHBOUND, SOUTHBOUND } from './hibiya';
import { TOWER_AT } from './layout';
import { roads } from './map';
import { SHEETS } from './prince';
import { hallAt } from './temple-halls';

type Height = (x: number, z: number) => number;
const TOWER: XZ = [TOWER_AT.x, TOWER_AT.z];

// ——— Tuyến xe ———
const road = (a: XZ, b: XZ): XZ[] => {
  const near = (p: XZ, q: XZ) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.2;
  for (const { pts: p } of roads) { if (near(p[0], a) && near(p[p.length - 1], b)) return p; if (near(p[0], b) && near(p[p.length - 1], a)) return [...p].reverse(); }
  throw new Error(`bản đồ không có đoạn đường ${a} → ${b}`);
};
const chain = (...at: XZ[]): XZ[] => at.slice(1).flatMap((b, i) => road(at[i], b).slice(i ? 1 : 0));
/** Phần đường từ chỗ gần `a` tới chỗ gần `b`, dạt sang trái `left` mét theo chiều chạy (xe Nhật đi bên trái). */
const lane = (pts: XZ[], a: XZ, b: XZ, left: number): XZ[] => offset(slice(pts, along(pts, ...a).s, along(pts, ...b).s), -left);
/** Chỗ hai làn cắt nhau, tính bằng quãng đường trên từng làn. */
function meet(a: XZ[], b: XZ[]): [number, number] | null {
  let sa = 0;
  for (let i = 1; i < a.length; i++) {
    const [px, pz] = a[i - 1], ux = a[i][0] - px, uz = a[i][1] - pz, la = Math.hypot(ux, uz); let sb = 0;
    for (let j = 1; j < b.length; j++) {
      const [qx, qz] = b[j - 1], vx = b[j][0] - qx, vz = b[j][1] - qz, lb = Math.hypot(vx, vz), c = ux * vz - uz * vx;
      if (Math.abs(c) > 1e-6) { const t = ((qx - px) * vz - (qz - pz) * vx) / c, u = ((qx - px) * uz - (qz - pz) * ux) / c; if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return [sa + t * la, sb + u * lb]; }
      sb += lb;
    }
    sa += la;
  }
  return null;
}
/** Nối các làn: hai làn cắt nhau thì cắt bớt `trim` mét mỗi bên rồi bo góc, không cắt nhau thì chạy thẳng sang. */
function join(runs: XZ[][], trim = 6.5, closed = false): XZ[] {
  const n = runs.length, from = runs.map(() => 0), to = runs.map(lengthOf), arcs: XZ[][] = runs.map(() => []);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = runs[i], b = runs[(i + 1) % n], m = meet(a, b); if (!m) continue;
    to[i] = m[0] - trim; from[(i + 1) % n] = m[1] + trim; const p = pointAt(a, to[i]), c = pointAt(a, m[0]), q = pointAt(b, m[1] + trim);
    for (let k = 1; k < 7; k++) { const u = k / 7, v = 1 - u; arcs[i].push([v * v * p.x + 2 * u * v * c.x + u * u * q.x, v * v * p.z + 2 * u * v * c.z + u * u * q.z]); }
  }
  return runs.flatMap((r, i) => [...slice(r, from[i], to[i]), ...arcs[i]]);
}
const back = (p: XZ[]) => [...p].reverse();

/**
 * Các tuyến chỉ rẽ trái, nên không tuyến nào cắt ngang dòng xe ngược chiều: vòng quanh đồi tháp, hai chiều phố trước tháp,
 * hai chiều đại lộ dưới dốc, đường sau chùa, hai chiều Hibiya-dōri và hai chiều phố Đại Môn.
 */
function routes(): Route[] {
  const down = chain([-176.6, 288], [-100.7, 173.5], [-133.3, 71], [-146.6, 40.6], [-163.8, -127.2], [-164.8, -132.6], [-221.1, -272.6]), up = chain([-210.8, -272.4], [-154.3, -135], [-133.1, 262.4]);
  const east = chain([-133.3, 71], [-63.8, 56.5], [205.2, 29], [215, 23], [250, -21]), west = back(chain([-133.3, 71], [-63.8, 56.5], [205.2, 29])), slope = chain([-63.8, 56.5], [-62, 27.9], [-61.4, 13.2], [-114.1, -103.9], [-154.3, -135]);
  const rear = road([-146.6, 40.6], [-414, 176.9]), gate = chain([-797, 301], [-728, 265], [-656, 228], [-489, 142], [-457, 126], [-441.3, 118]), NB = NORTHBOUND, SB = SOUTHBOUND, end = (p: XZ[]) => p[p.length - 1];
  const light = (x: number, z: number, group: 0 | 1 = 0) => ({ at: [x, z] as XZ, group }), upStop = light(-131.6, 50), upLow = light(-158.4, -152), downTop = light(-126.6, 84), downLow = light(-163.4, -117);
  const nb = [light(-625.5, -229), light(-449.5, 101), light(-374, 257)], sb = [light(-367.5, 292), light(-441, 139), light(-608, -177)];
  const town = { taxi: 0.42, sedan: 0.3, van: 0.2, bicycle: 0.08 }, avenue = { taxi: 0.4, sedan: 0.32, van: 0.2, bus: 0.08 }, whole = (p: XZ[], left: number) => lane(p, p[0], end(p), left);
  const upL = whole(up, 1.75), eastL = whole(east, 1.65), westL = whole(west, 1.65), downL = whole(down, 1.9), rearL = whole(rear, 1.5), rearR = whole(back(rear), 1.5), nbL = whole(NB, 3.2), sbL = whole(SB, 3.2), gateL = lane(gate, [-686, 243], end(gate), 1.75), gateR = lane(back(gate), gate[gate.length - 1], [-686, 243], 1.75);
  const drop = lane(slope, slope[0], [-62, 28], 1.4), hill = lane(slope, [-61.2, 9], [-112, -102], 0), foot = lane(slope, [-118, -107.6], end(slope), 1.5);
  return [
    { pts: join([upL, eastL, drop, hill, foot], 6.5, true), closed: true, count: 6, speed: 7.5, kinds: { taxi: 0.45, sedan: 0.3, van: 0.15, bus: 0.1 }, stops: [upStop, light(-138, -126, 1)] },
    { pts: join([upL, eastL]), closed: false, count: 6, speed: 9, kinds: town, stops: [upLow, upStop] },
    { pts: join([westL, upL]), closed: false, count: 5, speed: 8.5, kinds: town, stops: [light(-111, 63, 1)] },
    { pts: whole(down, -1.9), closed: false, count: 6, speed: 11, kinds: avenue, stops: [downTop, downLow] },
    { pts: whole(up, -1.75), closed: false, count: 5, speed: 11, kinds: avenue, stops: [upLow, upStop] },
    { pts: join([downL, rearL, nbL]), closed: false, count: 4, speed: 8, kinds: town, stops: [downTop] },
    { pts: join([nbL, rearR, downL]), closed: false, count: 5, speed: 8.5, kinds: town, stops: [nb[0], nb[1], light(-158, 48.4, 1), downLow] },
    { pts: whole(NB, 0), closed: false, count: 7, speed: 12, kinds: avenue, stops: nb },
    { pts: whole(SB, 0), closed: false, count: 7, speed: 12, kinds: avenue, stops: sb },
    { pts: join([sbL, gateR]), closed: false, count: 4, speed: 8.5, kinds: town, stops: [sb[0], sb[1], light(-640, 219.6)] },
    { pts: join([gateL, sbL]), closed: false, count: 4, speed: 8.5, kinds: avenue, stops: [light(-673.5, 237), light(-463, 129), sb[2]] },
  ];
}

// ——— Người ———
/** Lối đi bộ lấy từ bản đồ lối đi của vùng (tools/tower/walk.mjs kiểm lại là không chạm tường, cột, gốc cây). */
const PATHS = {
  park: [[-569.6, -137.6], [-555.2, -108.6], [-539.4, -83.5], [-495.8, -6.8], [-475.5, 32.5], [-444.8, 93.6]],
  across: [[-598, -140.3], [-571, -86.7], [-560.7, -69.2], [-558.7, -63.3], [-542.1, -37.7], [-521.5, -2.7], [-504.1, 29.2], [-470.3, 97.7]],
  north: [[-421.5, 140.8], [-407.4, 170.6], [-399.3, 192.2], [-355.9, 278], [-347.7, 296.3]],
  approach: [[-432.2, 118.7], [-432.3, 113], [-379, 85.7], [-356, 84]],
  court: [[-348, 84], [-332, 84], [-324, 76], [-316, 92], [-290.4, 96.1]],
  jizo: [[-290.4, 96.1], [-279.1, 104.2], [-219.4, 73.8]],
  axis: [[-462.3, -113.6], [-446.7, -125.6], [-432.2, -130.3], [-418.7, -140.4], [-399, -142], [-382.4, -135.7], [-364.3, -110.1], [-360.3, -83.5], [-354.6, -68.1]],
  glen: [[-123.5, -45.5], [-131, -48.5], [-139.4, -50], [-136.5, -28.8], [-113, 4]],
  mound: [[-517.3, -195.6], [-517.8, -199.8], [-492.8, -203.4]],
  door: [[-1.1, 44.6], [-1.7, 32.2]],
} satisfies Record<string, XZ[]>;
const avenue = chain([-656, 228], [-489, 142], [-457, 126]), tower = road([-133.3, 71], [-63.8, 56.5]), front = road([-63.8, 56.5], [205.2, 29]);

/** Sang đường theo vòng khép kín: đi một bên vạch, về bên kia, nên chỉ chờ đèn ở mép vỉa hè chứ không bao giờ đứng lại giữa đường. */
function cross(a: XZ, b: XZ, count: number, group: 0 | 1 = 0): Walkway {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, P = (t: number, s: number): XZ => [a[0] + dx * t - dz * s, a[1] + dz * t + dx * s];
  return { pts: [P(-0.1, -1.05), P(l * 0.33, -1.05), P(l * 0.67, -1.05), P(l + 0.1, -1.05), P(l + 1.1, -0.5), P(l + 1.1, 0.5), P(l + 0.1, 1.05), P(l * 0.67, 1.05), P(l * 0.33, 1.05), P(-0.1, 1.05), P(-1.1, 0.5), P(-1.1, -0.5)], w: 1.7, count, closed: true, waits: [{ at: P(0.1, -1.05), group }, { at: P(l - 0.1, 1.05), group }] };
}
/** Người ngồi quanh tấm trải: `n` người ở bốn góc, quay mặt vào hộp cơm. */
const seated = (i: number, n: number): Stander[] => { const [x, z, a] = SHEETS[i], c = Math.cos(a), s = Math.sin(a); return ([[1.05, 0.75], [-1.35, -0.75], [0.35, -0.95], [-0.4, 1.05]] as const).slice(0, n).map(([u, v], k) => ({ x: x + u * c + v * s, z: z - u * s + v * c, face: Math.atan2((-0.4 - u) * c - v * s, -(-0.4 - u) * s - v * c), pose: 'sit' as Pose, lift: 0.07, yukata: (k + i) % 3 === 0 })); };
const at = (u: number, f: number, face: XZ, pose: Pose = 'stand', o: Partial<Stander> = {}): Stander => { const [x, z] = hallAt(u, f), [tx, tz] = hallAt(...face); return { x, z, face: Math.atan2(tx - x, tz - z), pose, ...o }; };
const toward = (x: number, z: number, [tx, tz]: XZ, pose: Pose = 'stand', o: Partial<Stander> = {}): Stander => ({ x, z, face: Math.atan2(tx - x, tz - z), pose, ...o });

interface Zone { c: Crowd; reach: number }

/** Người, xe, bồ câu, chim và tiếng động của cả khu. */
export class Life {
  readonly traffic: Traffic;
  readonly group = new THREE.Group();
  /** Lối đi bộ và bề rộng, cho bộ kiểm chứng. */
  readonly walkways: { pts: XZ[]; w: number }[] = [];
  private readonly zones: Zone[] = [];
  private readonly pigeons: Pigeons;

  constructor(private readonly region: { addPost(x: number, z: number, r: number, level?: number): unknown }, private readonly ground: Height, private readonly lite: boolean) {
    this.group.name = 'nguoi-xe';
    this.traffic = new Traffic(routes(), { height: ground, seed: 4, lite, reach: lite ? 120 : 270, wary: true });
    for (const m of this.traffic.group.children) m.castShadow = false; // xe đã có sẵn bóng dưới gầm
    this.group.add(noMirror(this.traffic.group));
    const P = PATHS, walk = (pts: XZ[], w: number, count: number): Walkway => ({ pts, w, count });
    // Từng khu một, theo đường từ ga tới tháp
    this.people({ walks: [walk(P.park, 1.6, 10), walk(P.across, 1.5, 9)], yukata: 0 });
    this.people({ walks: [walk(P.mound, 1.2, 2)], standers: [...gazers(2, -486.4, -199.6, 1.2, [-505, -215], 5)], yukata: 0 });
    this.people({ walks: [walk(P.axis, 2, 6)], standers: [...seated(0, 2), ...seated(1, 3), ...seated(2, 4), ...seated(3, 2), ...seated(4, 3), ...seated(5, 3), ...seated(6, 3), ...seated(7, 2), ...gazers(2, -417, -80, 1.6, TOWER, 3)] });
    this.people({ walks: [walk(lane(avenue, [-628, 214], [-468, 131], -5.9), 1.1, 11), walk(lane(avenue, [-630, 215], [-562, 180], 6.6), 1.1, 6), cross([-642.8, 226.2], [-647.5, 218.8], 2)], standers: gazers(2, -616.4, 214.6, 1, [-645, 222], 8), yukata: 0 });
    this.people({ walks: [cross([-440, 103.6], [-461.7, 115.1], 5), cross([-428.6, 125.9], [-449.7, 135.3], 4), walk(P.north, 1.5, 6)], standers: gazers(3, -434.6, 111, 1.4, [-415, 104], 4), yukata: 0 });
    this.people({
      walks: [walk(P.approach, 2.2, 7), walk(P.court, 1.6, 5)],
      standers: [at(-1.4, 48.4, [0, 46.5]), at(1.3, 48.6, [0, 46.5], 'stand', { yukata: true }), at(0.4, 27, [0, 0], 'look'), at(-12, 52, [-60, 0], 'photo'), at(-13.2, 51.2, [-60, 0], 'look'), at(37.2, 21.2, [34.6, 20.4]), at(37.6, 19.8, [34.6, 20.4], 'stand', { yukata: true }), at(55.4, 20.6, [57.4, 20]), ...gazers(3, -385, 85, 1.6, TOWER, 9)],
    });
    this.people({ walks: [walk(P.jizo, 1.2, 5)], standers: [toward(-270.5, 101.2, [-269.7, 102.8]), toward(-269.5, 100.8, [-268.7, 102.3], 'stand', { yukata: true }), toward(-254.6, 92.7, [-253.7, 94.6], 'photo')] });
    this.people({ walks: [cross([-126.1, 53.5], [-144.5, 62.2], 4), walk(lane(tower, [-114, 64], [-72, 57.6], 5), 1.3, 4), walk(lane(tower, [-114, 64], [-72, 57.6], -5), 1.3, 4)], yukata: 0 });
    this.people({ walks: [walk(P.glen, 0.9, 4)], standers: [toward(-125.6, -36, [-112, -40], 'photo'), toward(-126.4, -34.8, [-112, -40], 'look')], yukata: 0 });
    this.people({
      walks: [walk(P.door, 2.6, 5), walk([[-46, 34], [-12, 30.4], [-4, 38.6]], 2, 6), walk(lane(front, [-34, 55], [32, 53], 4.6), 1.1, 5), walk(lane(front, [-36, 55], [88, 50], -6.2), 1.2, 7)],
      standers: [...gazers(3, -6.4, 41.6, 1.5, TOWER, 2), toward(-8.4, 37.4, [-7.2, 35.4]), toward(-6.6, 37.8, [-7.2, 35.4], 'stand', { child: true }), toward(12.6, 37.4, [12.4, 39.7]), toward(16.2, 37.2, [16.8, 39.7], 'stand', { yukata: true }), toward(26.2, 37.3, [26.4, 39.7]), toward(30.4, 37.2, [30.9, 39.7]), toward(-34.4, 27.4, [-33.6, 28.8]), toward(22, 30.6, [21.5, 33.2], 'point'), { x: -14.9, z: 33.6, face: 0, pose: 'sit', lift: 0.44 }, { x: 21.1, z: 28.4, face: 0, pose: 'sit', lift: 0.44 }, toward(-19.4, 39.4, [-21, 43]), toward(-22.4, 39.4, [-24, 43])],
    });
    const [px, pz] = hallAt(-14, 58); this.pigeons = new Pigeons([[px, pz, 10, 2.8], [px + 9, pz + 5, 7, 2.4]], ground(px, pz) + 0.05); this.group.add(noMirror(this.pigeons.mesh));
    this.group.add(flock([-330, 40, 40], lite ? 7 : 13, 42), flock([-90, 46, -30], 6, 24, '#efe9dd'));
  }

  private people(o: CrowdOptions) {
    const c = new Crowd({ height: this.ground, lite: this.lite, seed: 3 + this.zones.length, ...o }), walks = o.walks ?? []; c.block(this.region); this.group.add(noMirror(c.group)); this.zones.push({ c, reach: this.lite ? 48 : 105 });
    this.walkways.push(...walks.filter((w) => !w.closed).map((w) => ({ pts: w.pts, w: w.w ?? 2.2 }))); pairUp(c, 1.5, walks.map((w) => (w.closed ? 1 : w.w ?? 2.2)));
    walks.forEach((w, i) => { // hai nhóm chờ ở hai đầu vạch, xếp hàng trên vỉa hè
      if (!w.closed) return; const half = new Track(w.pts, true, 0.5).len / 2;
      c.people.filter((b) => b.walk === i).forEach((b, n) => { b.dir = 1; b.v0 = 1.45 + (n % 3) * 0.08; b.reach *= 0.35; b.s = (n % 2 ? half : half * 2) - 0.5 - Math.floor(n / 2) * 1.05; });
    });
  }

  /** `up`: camera ở trên đài, chỉ còn thấy xe. */
  see(eye: THREE.Vector3, up: boolean) {
    this.traffic.look(eye);
    for (const { c, reach } of this.zones) c.group.visible = !up && c.people.some((p) => Math.abs(p.x - eye.x) < reach && Math.abs(p.z - eye.z) < reach);
    this.pigeons.mesh.visible = !up && Math.hypot(eye.x + 372, eye.z - 96) < (this.lite ? 60 : 110);
  }

  update(dt: number, p: THREE.Vector3, sky: Sky, floor: number) {
    this.traffic.update(dt, floor ? undefined : p);
    for (const { c } of this.zones) if (c.group.visible) c.update(dt, p);
    if (this.pigeons.mesh.visible) this.pigeons.update(p, sky);
  }

  /** Tiếng nền tại chỗ đang đứng: phố xá gần đại lộ, nước ở khe suối và ao, chuông gió dưới mái chùa. */
  hear(a: Ambience, { x, z }: { x: number; z: number }, floor: number) {
    if (floor) { a.city = 0.12; a.water = 0; a.birds = 0; a.insects = 0; a.chime = 0; a.wind = 0.5; return; }
    const d = Math.min(...LOUD.map((r) => along(r, x, z).d)), quiet = smooth(20, 75, d), glen = Math.max(smooth(26, 5, Math.hypot(x + 121, z + 38)), smooth(30, 9, Math.hypot(x + 505, z + 218)));
    a.city = 1 - 0.72 * quiet; a.water = glen; a.wind = 0.5 + 0.3 * quiet; a.birds = 0.25 + 0.75 * quiet; a.insects = 0.2 + 0.7 * quiet; a.chime = 0.8 * smooth(46, 20, Math.hypot(x - HALL[0], z - HALL[1]));
  }
}
const HALL = hallAt(0, 12);
const LOUD = [NORTHBOUND, SOUTHBOUND, chain([-133.3, 71], [-146.6, 40.6], [-163.8, -127.2]), front];
