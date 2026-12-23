import type * as THREE from 'three';
import { Kit } from '../../../kit';
import type { Sky } from '../../../sky';

/**
 * Khu dựng tay trong thành phố. Muốn làm đẹp một vùng: thêm một dòng vào `DISTRICTS`, viết một file cạnh file này. Cách làm nằm ở README.md cùng thư mục.
 * Toạ độ thế giới: mét, gốc là cột mốc 0 km trên cầu Nihonbashi, +X đông, −Z bắc.
 */
export interface District {
  id: string;
  /** Tên ghi trên bản đồ thành phố. */
  ja: string; vi: string;
  /** Tâm khu: gốc toạ độ khi dựng. */
  at: [number, number];
  /** Bán kính bắt đầu dựng, mét. Mặc định 420, tối đa 560. */
  reach?: number;
  /** Các vòng [x, z, x, z, …] theo toạ độ thế giới. Nhà, cầu, cây, cột đèn dựng tự động nằm trong vòng sẽ bị bỏ; mặt đất, mặt đường, mặt nước vẫn còn. */
  clear: number[][];
  load: () => Promise<{ default: (s: Site) => Tick | void }>;
}
export type Tick = (dt: number, t: number, player: THREE.Vector3) => void;

export const DISTRICTS: District[] = [
  { id: 'nihonbashi', ja: '日本橋', vi: 'Cầu Nihonbashi', at: [0, 0], clear: [box(0, 0, 31, 50, -0.197)], load: () => import('./nihonbashi') },
];

/** Vòng hình chữ nhật: tâm, bề ngang, bề dọc, góc xoay (cùng chiều với `ry` của `Kit.at`). */
export function box(x: number, z: number, w: number, d: number, ry = 0): number[] {
  const c = Math.cos(ry), s = Math.sin(ry); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => { const u = (a * w) / 2, v = (b * d) / 2; return [x + u * c + v * s, z - u * s + v * c]; });
}

/** Mặt bằng thi công của một khu. Mọi toạ độ tính từ tâm khu; y = 0 là mặt đất ngay tâm khu. */
export class Site {
  /** Bộ dựng hình. Khối chặn khai bằng `kit.block` xoay theo hệ toạ độ con, đèn khai bằng `kit.lamp` tự có quầng sáng ban đêm. */
  readonly kit = new Kit();
  /** Cao độ của tâm khu so với mực nước biển. */
  readonly y: number;
  readonly posts: { x: number; z: number; r: number }[] = [];
  readonly paths: [number, number, number, number][] = [];
  tick: Tick | null = null;
  private floors: ((x: number, z: number) => number | null)[] = [];
  constructor(readonly of: District, readonly sky: Sky, /** Máy yếu: bớt chi tiết nhỏ. */ readonly lite: boolean, private land: (x: number, z: number) => number, private water: (x: number, z: number) => boolean) { this.kit.oriented = true; this.y = land(...of.at); }
  /** Độ cao mặt đất thật tại một điểm, so với tâm khu. */
  ground(x: number, z: number) { return this.land(x + this.of.at[0], z + this.of.at[1]) - this.y; }
  /** Điểm này có phải mặt nước không. */
  wet(x: number, z: number) { return this.water(x + this.of.at[0], z + this.of.at[1]); }
  /** Cột tròn chặn người đi. */
  post(x: number, z: number, r: number) { this.posts.push({ x, z, r }); }
  /** Mặt sàn đi được nằm cao hơn đất: cầu, thềm, sân thượng. `f` trả về độ cao so với tâm khu, hoặc null nếu ngoài sàn. */
  floor(f: (x: number, z: number) => number | null) { this.floors.push(f); }
  /** Lối băng qua nước để mũi tên chỉ đường biết mà đi. */
  path(ax: number, az: number, bx: number, bz: number) { this.paths.push([ax, az, bx, bz]); }
  /** Độ cao sàn cao nhất tại một điểm của thế giới; −999 nếu không có. */
  floorAt(x: number, z: number) { let h = -999; for (const f of this.floors) { const v = f(x - this.of.at[0], z - this.of.at[1]); if (v !== null) h = Math.max(h, v + this.y); } return h; }
}
