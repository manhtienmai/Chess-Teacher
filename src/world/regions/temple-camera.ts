import * as THREE from 'three';
import { clamp, lerp, smooth, turn } from '../../core/math';
import { inRect } from '../nature';
import type { V3 } from '../region';
import { COURT, GARDEN, PLATE, SKYSTAIR, STAIR, stairHeight } from './temple-layout';

const UP = new THREE.Vector3(0, 1, 0);

/*
 * Luật camera riêng của chùa. `Region.cameraRoom` nhận điểm nhìn `o`, hướng lùi `dir` và khoảng lùi `want` của camera đi theo.
 * Các hàm ở đây sửa thẳng `o` và `dir` để uốn khung hình theo địa thế; CameraRig đặt máy ở `o + dir × khoảng lùi` và nhìn vào `o`.
 */

/**
 * Thềm đá dốc 26°: camera nghiêng theo dốc. Nhìn lên thì hạ máy cho ngọn tháp lớn dần ở cuối mỗi nhịp;
 * nhìn xuống thì nâng máy qua các bậc phía sau lưng và ngước lên cho núi Phú Sĩ vào khung.
 */
export function followSlope(o: THREE.Vector3, dir: THREE.Vector3, want: number) {
  const on = smooth(4.6, 2.4, Math.abs(o.x - STAIR.x)) * smooth(STAIR.z0 + 3, STAIR.z0 - 1.5, o.z) * smooth(STAIR.z1 - 3, STAIR.z1 + 2, o.z);
  if (on <= 0) return;
  const slope = (stairHeight(o.z - 6.5) - stairHeight(o.z + 6.5)) / 13, k = on * Math.abs(dir.z); // độ dốc trung bình quanh chỗ đứng, để qua chiếu nghỉ máy không giật
  if (dir.z > 0) { dir.y -= slope * k * 0.9; o.y += slope * k * want * 0.1; } else { dir.y += slope * k * 0.12; o.y += slope * k * want * 0.52; }
}

/** Dưới lầu cổng: hạ máy thấp hơn chiếc đèn lồng lớn, để lối đi thành khung tranh ôm lấy chính điện. */
export function underGate(o: THREE.Vector3, dir: THREE.Vector3, want: number) {
  const on = smooth(3.4, 2.2, Math.abs(o.x)) * smooth(9.5, 5, Math.abs(o.z));
  if (on <= 0 || dir.y <= 0) return;
  const cap = (COURT + 1.7 - o.y) / Math.max(want, 0.5);
  if (dir.y > cap) dir.y = lerp(dir.y, cap, on);
}

/** Hiên thư viện bên vườn đá: máy ở dưới mái, không chui vào tường; đi dọc hiên thì lách ra phía vườn. Trả về khoảng lùi, hoặc null khi ở ngoài hiên. */
export function underEaves(o: THREE.Vector3, dir: THREE.Vector3, want: number): number | null {
  if (o.x < 15.4 || o.x > 34.6 || o.z > -51 || o.z < -53.4) return null;
  const flat = Math.hypot(dir.x, dir.z) || 1, inward = -dir.z / flat, p = o.clone().addScaledVector(dir, Math.min(want, 5.2)), deep = smooth(0.6, 0.85, inward);
  p.z = Math.max(p.z, lerp(-52.7, -55.3, deep)) + 1.9 * (1 - smooth(0.35, 0.9, Math.abs(dir.z) / flat));
  const [x0, x1] = p.z < -52.9 ? [GARDEN.x - 7.8, GARDEN.x + 7.8] : o.x > 17 ? [18, 31.6] : [13, 31.6];
  p.x = clamp(p.x, x0, x1);
  if (inward < 0.6) p.z = Math.max(p.z, o.z + Math.sqrt(Math.max(0, 2.4 ** 2 - (p.x - o.x) ** 2)));
  if (p.z < -49.2) p.y = Math.min(p.y, COURT + 2.32);
  dir.copy(p).sub(o);
  const l = Math.max(0.6, dir.length());
  dir.divideScalar(l);
  return l;
}

/**
 * Phần thưởng của cuộc leo: lần đầu đứng lại trên đài ngắm, máy vòng ra trước lan can rồi dừng ở khung hình tháp và núi Phú Sĩ,
 * và ở yên đó cho tới khi người chơi bước tiếp hoặc tự đưa mắt ngắm.
 */
export class Reveal {
  private w = 0;
  private held = 0;
  private last = new THREE.Vector3();
  /** Hướng nhìn và khoảng lùi lúc vừa dừng chân; null khi đang bước. */
  private mark: { dir: THREE.Vector3; want: number } | null = null;
  /** Người chơi đã tự đưa mắt: `side` là góc giữa hướng người chơi và khung dàn dựng, `from` là độ mở lúc đó. */
  private free: { side: number; from: number } | null = null;
  constructor(private eye: V3, private at: V3) {}
  /** Độ mở 0..1, để làn gió mang cánh hoa thổi cùng nhịp. */
  get amount() { return smooth(0, 1, this.w); }
  /**
   * Nhận hướng lùi do người chơi chọn, trước mọi luật camera. Kéo chuột hay cuộn phím là muốn tự ngắm: khung dàn dựng nhường chỗ,
   * và máy theo sau vẫn quay về phía đang nhìn cho tới bước chân kế tiếp, chứ không ngoắt ra sau lưng.
   */
  aim(dir: THREE.Vector3, want: number) {
    this.mark ??= { dir: dir.clone(), want };
    const k = this.amount;
    if (!this.free && this.w > 0 && (dir.distanceTo(this.mark.dir) > 0.03 || Math.abs(want - this.mark.want) > 0.3)) {
      const a = Math.atan2(-dir.x, -dir.z);
      this.free = { side: turn(a, Math.atan2(this.at[0] - this.eye[0], this.at[2] - this.eye[2]), 1) - a, from: k };
      if (k > 0.5) this.held = 3;
    }
    if (this.free && k < 1) dir.applyAxisAngle(UP, (this.free.side * (this.free.from - k)) / (1 - k));
  }
  step(dt: number, player: THREE.Vector3, follow: boolean) {
    const moving = Math.hypot(player.x - this.last.x, player.z - this.last.z) > 0.25 * dt, here = inRect(PLATE, player.x, player.z) || (Math.abs(player.x - SKYSTAIR.x) < 1.4 && player.z < -193.2);
    if (this.last.distanceTo(player) > 4) this.w = 0; // vừa được đưa tới nơi khác
    this.last.copy(player);
    if (!follow) { this.mark = null; if (this.free) this.free.side = 0; } // trò chuyện, ngắm cảnh xong thì theo hướng mới của máy
    if (!follow || dt <= 0) return;
    if (moving) { this.mark = null; if (this.free) { this.free.side *= Math.exp(-6 * dt); if (Math.abs(this.free.side) < 0.01) this.free = null; } }
    const open = here && !moving && !this.free && (this.w > 0 || this.held < 3);
    this.w = clamp(this.w + (open ? dt / 2.6 : -dt / 0.7), 0, 1);
    if (this.w >= 1) this.held += dt;
  }
  /** Sửa khung hình đi theo; trả về khoảng lùi mới, hoặc null khi chưa tới lúc. */
  frame(o: THREE.Vector3, dir: THREE.Vector3, want: number): number | null {
    const k = this.amount;
    if (k <= 0) return null;
    const base = o.clone().addScaledVector(dir, want), eye = new THREE.Vector3(...this.eye), look = new THREE.Vector3(...this.at).sub(eye).normalize();
    const pos = base.clone().lerp(eye, k); pos.y += Math.sin(k * Math.PI) * 1.1;
    const yaw = turn(Math.atan2(-dir.x, -dir.z), Math.atan2(look.x, look.z), k), pitch = lerp(-Math.asin(clamp(dir.y, -1, 1)), Math.asin(look.y), k), c = Math.cos(pitch);
    // Vectơ lùi dài hơn 1,5 m báo cho CameraRig biết khung hình này đã dàn dựng, đừng chỉnh thêm
    dir.set(-Math.sin(yaw) * c, -Math.sin(pitch), -Math.cos(yaw) * c).multiplyScalar(12);
    o.copy(pos).sub(dir);
    return 1;
  }
}
