import * as THREE from 'three';
import { clamp, damp, lerp, smooth, turn } from '../core/math';
import type { Region, Shot, Viewpoint } from '../world/region';

const UP = new THREE.Vector3(0, 1, 0);
const v3 = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);

/** Đạo diễn hình ảnh: camera theo sau, camera trò chuyện, điểm ngắm cảnh và cảnh giới thiệu. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(52, 1, 0.12, 6000);
  yaw = 0;
  pitch = 0.2;
  dist = 6.4;
  /** Đang nhìn qua mắt nhân vật (thu phóng hết cỡ). */
  get firstPerson() { return this.dist < 1.05; }
  private pos = new THREE.Vector3();
  private at = new THREE.Vector3();
  private fresh = true;
  private fov = 52;
  private view: { v: Viewpoint; t: number; from: THREE.Vector3; at: THREE.Vector3; fov: number; pan: [number, number]; zoom: number } | null = null;
  private film: { shots: Shot[]; t: number; pos: THREE.CatmullRomCurve3; at: THREE.CatmullRomCurve3 } | null = null;
  /** Mỗi khung giới thiệu kéo dài bao lâu. */
  private static readonly SHOT = 4.4;

  get wide() { return innerWidth > 760 && innerWidth > innerHeight; }
  get baseFov() { return innerWidth < innerHeight ? 62 : 52; }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); }
  /** Lần cập nhật tới sẽ nhảy thẳng tới vị trí mới thay vì trượt. */
  cut() { this.fresh = true; }
  get position() { return this.camera.position; }
  forward() { return this.at.clone().sub(this.pos).setY(0).normalize(); }

  // ——— Điểm ngắm ———
  open(v: Viewpoint) { this.view = { v, t: 0, from: this.pos.clone(), at: this.at.clone(), fov: this.fov, pan: [0, 0], zoom: 0 }; }
  close() {
    if (!this.view) return;
    this.view = null;
    this.at.sub(this.pos).setLength(6).add(this.pos); // điểm nhìn đang ở rất xa: kéo về gần để camera xoay êm chứ không giật
    this.soft = 1.6;
  }
  /** Còn bao nhiêu giây camera được trôi chậm sau khi rời điểm ngắm. */
  private soft = 0;

  // ——— Cảnh giới thiệu ———
  play(shots: Shot[]) {
    this.film = { shots, t: 0, pos: new THREE.CatmullRomCurve3(shots.map((s) => v3(s.from)), false, 'centripetal'), at: new THREE.CatmullRomCurve3(shots.map((s) => v3(s.at)), false, 'centripetal') };
    this.fresh = true;
  }
  /** true khi đã chiếu xong. */
  get filmDone() { return !this.film || this.film.t >= (this.film.shots.length - 1) * CameraRig.SHOT; }
  stopFilm() { this.film = null; this.fresh = true; }

  /** Điện thoại cầm dọc: khi ngắm cảnh, nâng khung hình lên một chút để thanh điều khiển không che mất cảnh. */
  private raise = 0;
  /** Trả khung hình về giữa, dùng ngay trước khi chụp ảnh. */
  level() { this.raise = 0; this.camera.clearViewOffset(); }
  private lift(dt: number) {
    const want = this.view && innerWidth < innerHeight ? 0.12 : 0;
    this.raise = lerp(this.raise, want, damp(3, dt));
    if (this.raise > 0.002) this.camera.setViewOffset(innerWidth, innerHeight, 0, this.raise * innerHeight, innerWidth, innerHeight);
    else if (this.camera.view?.enabled) this.camera.clearViewOffset();
  }

  private apply(from: THREE.Vector3, at: THREE.Vector3, k: number, fov: number, kf = k) {
    if (this.fresh) { this.pos.copy(from); this.at.copy(at); this.fov = fov; this.fresh = false; }
    this.pos.lerp(from, k);
    this.at.lerp(at, k);
    this.fov = lerp(this.fov, fov, kf);
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.at);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
  }

  /** Màn hình rộng/hẹp khác nhau: giữ bề ngang của khung hình đã sắp đặt cho điện thoại dọc. */
  private frame(fov: number) {
    const a = this.camera.aspect;
    if (a >= 1.5) return fov;
    const h = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * 1.5);
    return clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(h / 2) / Math.max(a, 0.62))), fov, 88);
  }

  updateView(dt: number, look: { x: number; y: number; zoom: number }) {
    const s = this.view!;
    s.t += dt;
    this.lift(dt);
    const k = smooth(0, 2.2, s.t), drift = 0.5 - 0.5 * Math.cos(Math.max(0, s.t - 1.5) * 0.11);
    const from = v3(s.v.from).lerp(v3(s.v.to ?? s.v.from), drift), at = v3(s.v.at).lerp(v3(s.v.atTo ?? s.v.at), drift);
    s.pan[0] = clamp(s.pan[0] - look.x * 0.0018, -0.6, 0.6); s.pan[1] = clamp(s.pan[1] + look.y * 0.0014, -0.35, 0.35);
    s.zoom = clamp(s.zoom + look.zoom * 0.1, -0.55, 0.45);
    const d = at.sub(from), side = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize();
    d.applyAxisAngle(new THREE.Vector3(0, 1, 0), s.pan[0]).applyAxisAngle(side, -s.pan[1]);
    this.fresh = false;
    this.pos.copy(s.from).lerp(from, k);
    // Trộn hướng nhìn, không trộn điểm nhìn: hai điểm cách ống kính xa gần rất khác nhau
    const a = s.at.clone().sub(s.from), yaw = turn(Math.atan2(a.x, a.z), Math.atan2(d.x, d.z), k), tilt = (q: THREE.Vector3) => Math.atan2(q.y, Math.hypot(q.x, q.z)), pitch = lerp(tilt(a), tilt(d), k), c = Math.cos(pitch) * 10;
    this.at.set(this.pos.x + Math.sin(yaw) * c, this.pos.y + Math.sin(pitch) * 10, this.pos.z + Math.cos(yaw) * c);
    this.apply(this.pos.clone(), this.at.clone(), 1, lerp(s.fov, this.frame(s.v.fov ?? 50) * (1 + s.zoom), k));
  }

  updateFilm(dt: number) {
    const f = this.film!, n = f.shots.length - 1;
    f.t += dt;
    const u = clamp(f.t / (n * CameraRig.SHOT), 0, 1), e = u * u * (3 - 2 * u) * 0.35 + u * 0.65;
    const i = Math.min(n - 1, Math.floor(e * n)), k = e * n - i;
    this.fresh = true;
    this.apply(f.pos.getPoint(e), f.at.getPoint(e), 1, this.frame(lerp(f.shots[i].fov ?? 50, f.shots[i + 1].fov ?? 50, k)));
  }

  updateTitle(dt: number, p: THREE.Vector3) {
    const wide = this.wide, side = wide ? clamp(1.15 * this.camera.aspect * 0.5, 0.6, 1.5) : 0;
    // Nhân vật đứng trước phố và núi Phú Sĩ, lệch khỏi bảng tạo nhân vật
    this.apply(new THREE.Vector3(p.x - side * 0.9, p.y + 1.3, p.z + (wide ? 4.3 : 5.6)), new THREE.Vector3(p.x - side * 1.05, p.y + (wide ? 1.42 : 0.28), p.z), damp(3.6, dt), this.baseFov);
  }

  updateTalk(dt: number, region: Region, p: THREE.Vector3, n: THREE.Vector3) {
    const mx = (p.x + n.x) / 2, mz = (p.z + n.z) / 2, y = (p.y + n.y) / 2, a = Math.atan2(p.x - n.x, p.z - n.z), d = this.wide ? 4 : 5;
    const org = new THREE.Vector3(mx, y + 1.3, mz);
    // Chọn một lần cho cả cuộc trò chuyện: góc nào thoáng, không vướng nhà, cột đèn hay thân cây
    if (this.talk?.n !== n) {
      const heads = [p, n].map((q) => new THREE.Vector3(q.x, q.y + 1.3, q.z)), all: { o: number; base: THREE.Vector3; score: number }[] = [];
      for (const base of [org, heads[1], heads[0]]) for (const [i, o] of [0.95, -0.95, 0.6, -0.6, 1.35, -1.35, 1.9, -1.9].entries()) {
        const from = base.clone(), dir = new THREE.Vector3(Math.sin(a + o), 0.12, Math.cos(a + o)), room = region.cameraRoom(from, dir, d), eye = from.addScaledVector(dir, room);
        all.push({ o, base, score: Math.min(room, d) - heads.filter((h) => region.hidden(eye, h)).length * 2.2 - i * 0.1 - (base === org ? 0 : 0.5) });
      }
      const top = all.sort((x, y) => y.score - x.score)[0];
      this.talk = { n, o: top.o, shift: top.base.clone().sub(org) };
    }
    const dir = new THREE.Vector3(Math.sin(a + this.talk.o), 0.12, Math.cos(a + this.talk.o)), base = org.clone().add(this.talk.shift), best = { dir, room: region.cameraRoom(base, dir, d) };
    const from = base.addScaledVector(best.dir, best.room);
    from.y = Math.max(from.y, this.floor(region, from) + 0.4);
    this.yaw = turn(this.yaw, Math.atan2(best.dir.x, best.dir.z), damp(3, dt));
    this.apply(from, new THREE.Vector3(mx, y + (this.wide ? 0.72 : 0.25), mz), damp(3.6, dt), this.baseFov);
  }

  orbit(look: { x: number; y: number; zoom: number }, min = 0.6, max = 14) {
    this.yaw -= look.x * 0.0052;
    this.pitch = clamp(this.pitch + look.y * 0.004, -0.75, 1.15);
    // Đài quan sát giới hạn khoảng lùi, nhưng không xoá khoảng cách người chơi đã chọn ở dưới đất
    if (look.zoom) { const d = Math.min(this.dist, max); this.dist = clamp(d + look.zoom * (d < 3 ? 0.5 : 1), min, max); }
  }

  private talk: { n: THREE.Vector3; o: number; shift: THREE.Vector3 } | null = null;
  private lean = 0;
  /** Khoảng lùi đang dùng: co lại nhanh, nới ra chậm, để camera không giật ra giật vào khi chạy ngang hàng cây hay cột đèn. */
  private room = 6;
  private side = 1;

  /** Mặt đất cao nhất quanh chỗ đặt máy. Lưới địa hình vẽ ra thưa hơn công thức, nên ở sườn dốc phải chừa rộng hơn. */
  private floor(region: Region, p: THREE.Vector3) {
    const g = region.ground(p.x, p.z);
    if (region.level) return g;
    const top = Math.max(g, region.ground(p.x + 0.8, p.z), region.ground(p.x - 0.8, p.z), region.ground(p.x, p.z + 0.8), region.ground(p.x, p.z - 0.8));
    return Math.min(top, g + 0.7);
  }

  /** Nền đất phía sau cao hơn (bậc thềm, bờ kè): nâng camera cho thấy trọn người; vách đứng thì dừng trước vách. */
  private overGround(region: Region, at: THREE.Vector3, dir: THREE.Vector3, room: number) {
    const n = 14;
    let last = region.ground(at.x, at.z) - at.y;
    for (let i = 1; i <= n; i++) {
      const d = (room * i) / n, g = region.ground(at.x + dir.x * d, at.z + dir.z * d) - at.y, need = Math.max((g + 0.35) / d, (g + 0.9) / d - 0.75 / room);
      const step = g - last;
      last = g;
      if (need <= dir.y) continue;
      if (need > 0.85 || (step > 0.7 && d > 2)) return Math.max(0.7, d - 0.4);
      dir.y = need;
    }
    return room;
  }

  /** Chỗ chật: đứng chếch qua vai để gáy nhân vật không che mất cảnh. */
  private shoulder(region: Region, at: THREE.Vector3, dir: THREE.Vector3, from: THREE.Vector3, room: number) {
    const k = smooth(3, 1.7, room), flat = Math.hypot(dir.x, dir.z) || 1;
    if (k <= 0) return;
    const free = (s: number) => region.cameraRoom(from.clone(), new THREE.Vector3((dir.z / flat) * s, 0, (-dir.x / flat) * s), 1.1);
    let gap = free(this.side);
    if (gap < 0.9) { const other = free(-this.side); if (other > gap) { this.side = -this.side; gap = other; } }
    const m = Math.min(0.62, Math.max(0, gap - 0.35)) * k * this.side, x = (dir.z / flat) * m, z = (-dir.x / flat) * m;
    from.x += x; from.z += z; at.x += x * 0.9; at.z += z * 0.9;
    from.y += 0.14 * k; at.y += 0.08 * k;
  }

  /** `limit`: khoảng cách tối đa cho phép (trong nhà, trên thuyền). `free`: đang đi lại trên mặt đất. */
  updateFollow(dt: number, region: Region, p: THREE.Vector3, limit = Infinity, stiff = 14, free = true) {
    this.talk = null;
    this.lift(dt);
    const eye = 1.45, at = new THREE.Vector3(p.x, p.y + eye, p.z), c = Math.cos(this.pitch);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c);
    if (this.firstPerson) {
      const from = at.clone().setY(p.y + 1.42);
      this.apply(from, from.clone().addScaledVector(dir, -4), damp(24, dt), this.baseFov + 6);
      return;
    }
    const want = Math.min(this.dist, limit);
    if (free) {
      this.lean = lerp(this.lean, region.sidestep(at, dir, want, this.lean), this.fresh ? 1 : damp(5, dt));
      dir.applyAxisAngle(UP, this.lean);
    }
    let room = region.cameraRoom(at, dir, want);
    const staged = dir.lengthSq() > 2.2; // vùng đất đang tự sắp khung hình
    if (free && !staged && !region.level) room = this.overGround(region, at, dir, room);
    if (!staged) {
      if (this.fresh) this.room = room;
      room = this.room += clamp(room - this.room, -13 * dt, 3.6 * dt);
    }
    const from = at.clone().addScaledVector(dir, room);
    from.y = Math.max(from.y, (free ? this.floor(region, from) : region.ground(from.x, from.z)) + 0.35);
    if (free && !staged) this.shoulder(region, at, dir, from, room);
    if (this.soft > 0) { this.soft -= dt; stiff = lerp(14, 3, Math.min(1, this.soft)); }
    if (this.pitch < 0) at.y -= this.pitch * Math.min(want, room) * 1.1; // camera đã chạm đất: ngước nhìn trời thay vì hạ thấp thêm
    this.apply(from, at, damp(stiff, dt), this.baseFov);
  }
}
