import * as THREE from 'three';
import type { Look } from '../characters/avatar';
import { clamp } from '../core/math';
import { DETAIL_LAYER } from '../render/quality';
import { Lids } from '../covers/lids';
import { Field, after } from './field';
import { seeThrough, shared, type Collider, type Kit } from './kit';
import { Petals } from './nature';
import { Sky, type SkyOptions } from './sky';

export interface Area { id: string; ja: string; kana: string; romaji: string; vi: string }

export type SpotKind = 'word' | 'npc' | 'garden' | 'view' | 'gate' | 'ride' | 'travel' | 'cover';
export interface Spot {
  id: string;
  kind: SpotKind;
  x: number; y: number; z: number;
  /** Bán kính tương tác. */
  r: number;
  /** Tầng (0 = mặt đất). Đài quan sát dùng tầng khác để có thể nằm chồng lên nhau. */
  level?: number;
}

export interface NpcPlace { id: string; x: number; z: number; face: number; look: Look; level?: number }

/** 絶景: điểm ngắm cảnh có khung hình được sắp đặt sẵn. */
export interface Viewpoint {
  id: string;
  /** Có ký hiệu furigana. */
  ja: string; romaji: string; vi: string;
  /** Chỗ đứng trong thế giới để mở điểm ngắm. */
  x: number; z: number; level?: number;
  /** Camera trôi rất chậm từ `from` sang `to` (nếu có) trong khi nhìn về `at`. */
  from: V3; to?: V3; at: V3; atTo?: V3;
  fov?: number;
  /** Buổi đẹp nhất 0..3; vào điểm ngắm sẽ gợi ý buổi này. */
  best: number;
  /** Nới vùng bóng đổ cho khung hình rộng. */
  shadow?: number;
}
export type V3 = [number, number, number];

/** Chỗ đứng. `pitch` âm: vừa tới đã ngước nhìn lên. */
export interface Place { x: number; z: number; yaw: number; level?: number; pitch?: number }

/** Cửa, thang máy: đưa người chơi tới chỗ khác trong cùng vùng. */
export interface Gate { id: string; ja: string; romaji: string; vi: string; to: Place; /** Câu thông báo khi đi, ví dụ thang máy. */ say?: { ja: string; romaji: string; vi: string }; seconds?: number; /** Đi bộ chứ không phải thang máy. */ foot?: boolean }

/** Chuyến đi ngắm cảnh (thuyền, cáp treo). Người chơi ngồi trên `object` đang chạy dọc `curve`. */
export interface Ride {
  id: string; ja: string; romaji: string; vi: string;
  object: THREE.Object3D;
  curve: THREE.Curve<THREE.Vector3>;
  seconds: number;
  /** Chỗ ngồi trong hệ toạ độ của object. */
  seat: V3;
  /** Chỗ đặt chân sau khi xuống. */
  end: Place;
  /** Hướng nhìn ban đầu so với mũi thuyền, radian. */
  yaw?: number;
  /** Khoảng cách camera khi ngồi trên thuyền. */
  dist?: number;
}

export interface Shot { from: V3; at: V3; fov?: number }
export interface Ambience { wind?: number; water?: number; city?: number; birds?: number; insects?: number; /** Chuông gió dưới mái tháp, mái chùa. */ chime?: number }
/** Hiệu ứng âm thanh khi khám phá một vật. */
export type Cue = 'bell' | 'bonsho' | 'meow' | 'train' | 'chime' | 'splash' | 'horn' | 'uguisu';

const BODY = 0.38; // bán kính thân nhân vật
/** Điểm (x, z) có nằm trong khối chặn, nới thêm `pad`, hay không. */
export const covers = (c: Collider, x: number, z: number, pad = 0) => {
  if (!c.a) return x >= c.x0 - pad && x <= c.x1 + pad && z >= c.z0 - pad && z <= c.z1 + pad;
  const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, s = Math.sin(c.a), o = Math.cos(c.a);
  return Math.abs((x - cx) * o - (z - cz) * s) <= c.x1 - cx + pad && Math.abs((x - cx) * s + (z - cz) * o) <= c.z1 - cz + pad;
};
/** Vùng bao song song trục của một khối chặn, nới thêm bán kính thân người. */
const reach = (c: Collider): [number, number, number, number] => {
  const x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2, w = (c.x1 - c.x0) / 2 + BODY, d = (c.z1 - c.z0) / 2 + BODY;
  if (!c.a) return [x, z, w + 0.01, d + 0.01];
  const s = Math.abs(Math.sin(c.a)), o = Math.abs(Math.cos(c.a));
  return [x, z, w * o + d * s + 0.01, w * s + d * o + 0.01];
};

/**
 * Một vùng đất có thể dạo chơi. Lớp con dựng cảnh trong constructor,
 * khai báo địa hình qua `height`, rồi đăng ký các điểm tương tác.
 */
export abstract class Region {
  readonly scene = new THREE.Scene();
  readonly sky: Sky;
  readonly spots: Spot[] = [];
  readonly npcs: NpcPlace[] = [];
  readonly views: Viewpoint[] = [];
  readonly gates = new Map<string, Gate>();
  readonly rides = new Map<string, Ride>();
  /** Các khung hình giới thiệu khi lần đầu tới đây (camera lướt qua lần lượt). */
  intro: Shot[] = [];
  spawn: Place = { x: 0, z: 0, yaw: 0 };
  /** Buổi khi vừa tới. */
  arrival = 0;
  /** Giới hạn đi lại trên mặt đất. */
  limits = { x0: -60, x1: 60, z0: -60, z1: 60 };
  ambience: Ambience = { wind: 1 };
  /** Phát một hiệu ứng âm thanh, trễ `delay` giây (tiếng chuông vang đúng lúc chày chạm). Game gắn vào khi tới vùng. */
  play: (cue: Cue, delay?: number) => void = () => {};
  /** Tầng hiện tại của người chơi. */
  level = 0;
  readonly petals: Petals;
  /** Nắp cống sưu tập nằm trên mặt đất của vùng. */
  readonly lids = new Lids(this);
  protected colliders: Collider[] = [];
  protected posts: { x: number; z: number; r: number; level?: number }[] = [];
  /** Khối chỉ chặn camera: mái hiên, lồng đèn lớn, tàu đang đậu. */
  private veils: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; level: number }[] = [];
  /** Đèn lồng, cột đèn mảnh: không cản bước chân, nhưng camera cần lách qua. */
  private slim: { x: number; z: number; r: number; level?: number }[] = [];
  private sparkles: THREE.Points | null = null;
  private pointTex: THREE.Texture | null = null;

  private wallGrid = new Field();
  private postGrid = new Field();

  constructor(readonly lite: boolean, sky: SkyOptions = {}) {
    this.sky = new Sky(this.scene, sky);
    this.petals = new Petals(lite ? 180 : 460);
    this.petals.mesh.layers.set(DETAIL_LAYER);
    this.scene.add(this.petals.mesh);
  }

  /** Độ cao địa hình. */
  abstract height(x: number, z: number): number;
  /** Tên khu vực hiển thị trên bảng tên ga. */
  abstract area(x: number, z: number): Area;
  /** Độ cao nơi đặt chân, tính cả cầu, bậc thềm, đài quan sát (`this.level`). */
  ground(x: number, z: number): number { return this.height(x, z); }
  /** Camera được lùi xa nhân vật tối đa bao nhiêu mét. */
  cameraMax(): number { return this.level ? 4.5 : 14; }
  /** Chất liệu dưới chân, để chọn tiếng bước. */
  surface(_x: number, _z: number): 'stone' | 'wood' | 'grass' { return 'stone'; }
  /** Lượng cánh hoa rơi 0..1 quanh người chơi. */
  petalRain(_focus: THREE.Vector3): number { return 1; }
  /** Ràng buộc riêng (bờ nước, lan can cầu…). Sửa `to` tại chỗ. */
  protected confine(_from: { x: number; z: number }, _to: { x: number; z: number }): void {}
  /** Phản ứng khi người chơi xem một từ hay đồ vật. */
  inspect(_id: string): Cue | null { return null; }
  /** Hoạt cảnh riêng mỗi khung hình. */
  protected tick(_dt: number, _t: number, _focus: THREE.Vector3): void {}
  /** Đợi dữ liệu quanh chỗ sắp đứng, cho vùng phải tải dần theo ô. Game gọi trước khi đặt người chơi xuống. */
  async prepare(_at: Place): Promise<void> {}
  /** Gọi khi người chơi đổi tầng (lên đài quan sát chẳng hạn). */
  onLevel(_level: number): void {}

  // ——— Đăng ký nội dung ———
  protected word(id: string, x: number, z: number, y = 1.6, r = 3, level = 0) {
    const keep = this.level;
    this.level = level;
    this.spots.push({ id, kind: 'word', x, y: this.ground(x, z) + y, z, r, level });
    this.level = keep;
  }
  protected view(v: Viewpoint, r = 2.6) {
    this.views.push(v);
    this.place({ id: v.id, kind: 'view', x: v.x, z: v.z, r, level: v.level }, 1.7);
  }
  protected gate(g: Gate, x: number, z: number, r = 2.4, level = 0) { this.gates.set(g.id, g); this.place({ id: g.id, kind: 'gate', x, z, r, level }, 1.9); }
  protected ride(g: Ride, x: number, z: number, r = 2.6) { this.rides.set(g.id, g); this.place({ id: g.id, kind: 'ride', x, z, r }, 1.9); }
  /** Nắp cống sưu tập. Mã trùng với src/covers/data.ts. */
  cover(id: string, x: number, z: number, yaw = 0, lift = 0) { const s: Spot = { id, kind: 'cover', x, y: this.height(x, z) + 0.9, z, r: 2.1 }; this.spots.push(s); this.lids.add(s, yaw, lift); }
  /** Ga tàu của vùng: nơi mở bản đồ tuyến. */
  protected stop(x: number, z: number, r = 3) { this.place({ id: 'travel', kind: 'travel', x, z, r }, 2); }
  private place(s: Omit<Spot, 'y'>, y: number) {
    const keep = this.level;
    this.level = s.level ?? 0;
    this.spots.push({ ...s, y: this.ground(s.x, s.z) + y });
    this.level = keep;
  }

  /** Thêm một bộ dựng hình đã hoàn tất: mesh, khối va chạm và quầng đèn. */
  protected addKit(k: Kit, level = 0): THREE.Group {
    const g = k.finish();
    this.scene.add(g);
    this.colliders.push(...k.colliders.map((c) => ({ ...c, level: c.level ?? level })));
    if (k.lamps.length) { this.glows(k.lamps); this.slim.push(...k.lamps.map((l) => ({ x: l.p.x, z: l.p.z, r: 0.2, level }))); }
    return g;
  }
  /** Như `addKit` nhưng gốc của bộ dựng hình nằm ở (x, y, z), và gỡ ra được: cho khu dựng dần theo bước chân. Trả về hàm gỡ. */
  protected mount(k: Kit, x: number, y: number, z: number, posts: { x: number; z: number; r: number }[] = []): () => void {
    const g = k.finish(), walls = k.colliders.map((c) => ({ ...c, x0: c.x0 + x, x1: c.x1 + x, z0: c.z0 + z, z1: c.z1 + z, h: c.h + y })), lamps = k.lamps.map((l) => ({ p: l.p.clone().add(new THREE.Vector3(x, y, z)), r: l.r })), slim = lamps.map((l) => ({ x: l.p.x, z: l.p.z, r: 0.2 })), round = posts.map((p) => ({ x: p.x + x, z: p.z + z, r: p.r }));
    g.position.set(x, y, z); this.scene.add(g); seeThrough(g); this.colliders.push(...walls); this.posts.push(...round); this.slim.push(...slim); const halo = lamps.length ? this.glows(lamps) : null;
    return () => {
      this.colliders = this.colliders.filter((c) => !walls.includes(c)); this.posts = this.posts.filter((p) => !round.includes(p)); this.slim = this.slim.filter((p) => !slim.includes(p)); g.removeFromParent(); if (halo) { halo.removeFromParent(); halo.geometry.dispose(); (halo.material as THREE.Material).dispose(); }
      g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const q of m.material ? [m.material].flat() : []) if (!q.userData.shared) { (q as THREE.MeshLambertMaterial).map?.dispose(); q.dispose(); } });
    };
  }
  /**
   * Khối mà camera không được chui vào nhưng người vẫn đi qua được: lồng đèn treo, mái hiên, dù, mái đình.
   * Còn đủ chỗ bên dưới (`y0`) thì camera hạ xuống chui qua, không thì dừng lại phía trước. Độ cao tính theo thế giới.
   */
  protected veil(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, level = 0) { const v = { x0, x1, y0, y1, z0, z1, level }; this.veils.push(v); return v; }
  addPost(x: number, z: number, r: number, level = 0) { const p = { x, z, r, level }; this.posts.push(p); return () => { this.posts = this.posts.filter((q) => q !== p); }; }

  private pointTexture() {
    if (this.pointTex) return this.pointTex;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (let i = 0; i <= 16; i++) { const t = i / 16; g.addColorStop(t, `rgba(255,255,255,${(Math.exp(-t * 6.5) * (1 - t) * (1 - t * 0.2)).toFixed(4)})`); } // lõi nóng rồi tắt rất nhanh, đuôi dài mờ dần
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return (this.pointTex = new THREE.CanvasTexture(c));
  }

  /** Quầng sáng ấm quanh đèn ban đêm. Màu mặc định là vàng cam của giấy dầu. */
  protected glows(lamps: { p: THREE.Vector3; r: number }[], color: THREE.ColorRepresentation = '#ffb25e', power = 0.8) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap((l) => l.p.toArray()), 3));
    g.setAttribute('aSize', new THREE.Float32BufferAttribute(lamps.map((l) => l.r), 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uMap: { value: this.pointTexture() }, uGlow: shared.glow, uScale: shared.pointScale, uColor: { value: new THREE.Color(color) }, uPower: { value: power } },
      vertexShader: 'attribute float aSize; uniform float uScale; void main(){ vec4 v=modelViewMatrix*vec4(position,1.); gl_PointSize=min(aSize*uScale/-v.z,uScale*.6); v.xyz*=1.-min(aSize*.3,.9)/max(-v.z,1.); gl_Position=projectionMatrix*v; }',
      fragmentShader: 'uniform sampler2D uMap; uniform float uGlow,uPower; uniform vec3 uColor; void main(){ float a=texture2D(uMap,gl_PointCoord).a; gl_FragColor=vec4(uColor*a*uGlow*uPower,1.); }',
    });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 4;
    this.scene.add(pts);
    return pts;
  }

  /** Đốm hoa sáng báo hiệu từ chưa khám phá. */
  setUndiscovered(ids: string[]) {
    if (this.sparkles) { this.scene.remove(this.sparkles); this.sparkles.geometry.dispose(); (this.sparkles.material as THREE.Material).dispose(); this.sparkles = null; }
    const list = this.spots.filter((s) => (s.kind === 'word' || s.kind === 'cover') && ids.includes(s.id));
    this.marked = list; if (!list.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((s) => [s.x, s.y + 0.25, s.z]), 3));
    g.setAttribute('aLid', new THREE.Float32BufferAttribute(list.map((s) => Number(s.kind === 'cover')), 1)); // nắp cống: hoa xanh lam, từ vựng: hoa hồng
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: shared.time, uScale: shared.pointScale },
      vertexShader: 'attribute float aLid; varying float vL; uniform float uTime,uScale; varying float vP; varying float vF; void main(){ vec3 p=position; vL=aLid; vP=mod(position.x*3.+position.z,6.2832); p.y+=sin(uTime*2.+vP)*.1; vec4 v=modelViewMatrix*vec4(p,1.); vF=smoothstep(75.,45.,-v.z); gl_PointSize=clamp(uScale*.34/-v.z,uScale*.008,uScale*.066); gl_Position=projectionMatrix*v; }',
      fragmentShader: `uniform float uTime; varying float vP,vF,vL; void main(){ vec2 p=gl_PointCoord*2.-1.; float a=atan(p.y,p.x)+uTime*.5, r=length(p);
        float petal=.5+.32*abs(cos(a*mix(2.5,4.,vL))); float s=smoothstep(petal+.06,petal-.02,r)*vF; float core=smoothstep(.2,.14,r); if(s<.05) discard;
        gl_FragColor=vec4(mix(mix(vec3(1.,.45,.58),vec3(.24,.72,.95),vL),vec3(1.,.93,.6),core),s);
        #include <colorspace_fragment>
        }`,
    });
    this.sparkles = new THREE.Points(g, mat);
    this.sparkles.frustumCulled = false;
    this.sparkles.renderOrder = 5;
    this.sparkles.layers.set(DETAIL_LAYER);
    this.sparkles.visible = this.markers;
    this.scene.add(this.sparkles);
  }
  /** Ẩn các dấu hiệu trò chơi khi đang ngắm cảnh. */
  setMarkers(on: boolean) { this.markers = on; if (this.sparkles) this.sparkles.visible = on; }
  private markers = true;
  private marked: Spot[] = [];
  private pulse = 0;
  /** Địa hình tải dần theo ô nên độ cao của điểm tương tác có thể đổi: dời đốm hoa theo. */
  private reseat() { const a = this.sparkles?.geometry.attributes.position as THREE.BufferAttribute | undefined; if (!a) return; let moved = false; this.marked.forEach((s, i) => { if (Math.abs(a.getY(i) - s.y - 0.25) > 0.01) { a.setY(i, s.y + 0.25); moved = true; } }); if (moved) a.needsUpdate = true; }

  /** Đẩy vị trí mới ra khỏi vật cản. `from` là vị trí trước đó. */
  resolve(from: { x: number; z: number }, to: { x: number; z: number }) {
    const L = this.level;
    if (L === 0) { to.x = clamp(to.x, this.limits.x0, this.limits.x1); to.z = clamp(to.z, this.limits.z0, this.limits.z1); }
    // Vách dựng đứng: trượt dọc theo chân vách thay vì leo thẳng lên
    if (this.steep(from, to)) {
      if (!this.steep(from, { x: to.x, z: from.z })) to.z = from.z;
      else if (!this.steep(from, { x: from.x, z: to.z })) to.x = from.x;
      else { to.x = from.x; to.z = from.z; }
    }
    for (let pass = 0; pass < 2; pass++) {
      this.confine(from, to);
      let { x, z } = to;
      // Chỉ hỏi ô đang đứng. Bị đẩy sang ô khác thì xét tiếp danh sách ô đó, từ vật kế sau trở đi: đúng thứ tự như quét cả danh sách.
      this.wallGrid.sync(this.colliders, reach);
      let key = this.wallGrid.key(x, z), near = this.wallGrid.at(key);
      const hop = (F: Field, i: number, n: number) => { const k = F.key(x, z); if (k === key) return i; key = k; near = F.at(k); return after(near, n) - 1; };
      for (let i = 0; i < near.length; i++) {
        const n = near[i], c = this.colliders[n];
        if ((c.level ?? 0) !== L) continue;
        if (c.a) {
          const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, w = c.x1 - cx + BODY, d = c.z1 - cz + BODY, s = Math.sin(c.a), o = Math.cos(c.a);
          let u = (x - cx) * o - (z - cz) * s, v = (x - cx) * s + (z - cz) * o;
          if (Math.abs(u) > w || Math.abs(v) > d) continue;
          if (w - Math.abs(u) < d - Math.abs(v)) u = u < 0 ? -w : w; else v = v < 0 ? -d : d;
          x = cx + u * o + v * s; z = cz - u * s + v * o;
          i = hop(this.wallGrid, i, n); continue;
        }
        if (x < c.x0 - BODY || x > c.x1 + BODY || z < c.z0 - BODY || z > c.z1 + BODY) continue;
        const a = x - (c.x0 - BODY), b = c.x1 + BODY - x, e = z - (c.z0 - BODY), f = c.z1 + BODY - z, m = Math.min(a, b, e, f);
        if (m === a) x = c.x0 - BODY; else if (m === b) x = c.x1 + BODY; else if (m === e) z = c.z0 - BODY; else z = c.z1 + BODY;
        i = hop(this.wallGrid, i, n);
      }
      this.postGrid.sync(this.posts, (p) => [p.x, p.z, p.r + BODY, p.r + BODY]);
      key = this.postGrid.key(x, z); near = this.postGrid.at(key);
      for (let i = 0; i < near.length; i++) {
        const n = near[i], p = this.posts[n];
        if ((p.level ?? 0) !== L) continue;
        const dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz), min = p.r + BODY * 0.8;
        if (l < min && l > 1e-4) { x = p.x + (dx / l) * min; z = p.z + (dz / l) * min; i = hop(this.postGrid, i, n); }
      }
      to.x = x; to.z = z;
    }
    this.confine(from, to);
  }

  /** Đứng được ở (x, z) mà không chạm khối chặn hay cột nào của tầng hiện tại. */
  protected clear(x: number, z: number, pad = 0.42): boolean {
    this.wallGrid.sync(this.colliders, reach); this.postGrid.sync(this.posts, (p) => [p.x, p.z, p.r + BODY, p.r + BODY]);
    return !this.wallGrid.at(this.wallGrid.key(x, z)).some((n) => (this.colliders[n].level ?? 0) === this.level && covers(this.colliders[n], x, z, pad)) && !this.postGrid.at(this.postGrid.key(x, z)).some((n) => (this.posts[n].level ?? 0) === this.level && Math.hypot(this.posts[n].x - x, this.posts[n].z - z) < this.posts[n].r + pad);
  }
  /** Lối đi bộ thật cho quãng xa, nếu vùng có bản đồ lối đi. Mũi tên chỉ đường sẽ bám theo; quãng gần vẫn tự dò. */
  wayTo(_from: { x: number; z: number }, _to: { x: number; z: number }): [number, number][] | null { return null; }

  /** Phía trước 0,6 m có vách cao quá hông hoặc hố sâu hay không. */
  private steep(from: { x: number; z: number }, to: { x: number; z: number }) {
    const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz);
    if (l < 1e-5) return false;
    const rise = this.ground(from.x + (dx / l) * 0.6, from.z + (dz / l) * 0.6) - this.ground(from.x, from.z);
    return rise > 0.95 || rise < -2.2;
  }

  /**
   * Khoảng cách camera tối đa trước khi đâm vào nhà. Được phép sửa `origin` và `dir` tại chỗ để uốn khung hình:
   * gặp tường thì dừng lại phía trước; tường thấp ở quá sát lưng thì nâng camera nhìn qua đầu tường.
   */
  cameraRoom(origin: THREE.Vector3, dir: THREE.Vector3, want: number): number {
    const steps = 24, M = 0.3; // nhỏ hơn bán kính thân người, để bức tường mình đang chạm vai không tính là vật cản
    this.wallGrid.sync(this.colliders, reach);
    for (let i = 1; i <= steps; i++) {
      const t = (want * i) / steps, x = origin.x + dir.x * t, z = origin.z + dir.z * t;
      for (const v of this.veils) {
        if (v.level !== this.level || x < v.x0 - M || x > v.x1 + M || z < v.z0 - M || z > v.z1 + M) continue;
        const y = origin.y + dir.y * t, under = (v.y0 - 0.35 - origin.y) / t;
        if (y < v.y0 - 0.3 || y > v.y1 + 0.3 || (origin.y > v.y0 && origin.y < v.y1 && t < 0.5)) continue;
        if (origin.y < v.y0 && under > -0.12) { dir.y = Math.min(dir.y, under); continue; }
        return Math.max(0.6, (want * (i - 1)) / steps);
      }
      for (const n of this.wallGrid.at(this.wallGrid.key(x, z))) {
        const c = this.colliders[n];
        if (Math.max(c.x1 - c.x0, c.z1 - c.z0) < 0.9) continue; // cột mảnh: lách qua (sidestep) chứ không dừng
        if (!covers(c, x, z, M) || (c.level ?? 0) !== this.level || origin.y + dir.y * t > c.h + 0.3) continue;
        const low = c.h < origin.y + 1;
        if (low && (c.h < origin.y - 0.15 || Math.max(c.x1 - c.x0, c.z1 - c.z0) < 2.4)) continue; // ghế, quầy, đồ vật nhỏ: không che được người
        const over = (c.h + 0.9 - origin.y) / t - 0.75 / want; // đủ cao để thấy người từ thắt lưng trở lên
        if (t < 2 && c.h < origin.y + 1.7 && over < 0.85) { dir.y = Math.max(dir.y, over); continue; }
        if (i === 1 && low) continue;
        return Math.max(0.6, (want * (i - 1)) / steps);
      }
    }
    return want;
  }

  private thin: { x: number; z: number; r: number; level?: number }[] = [];
  private known = -1;
  /** Góc cần lách sang để cột đèn, thân cây, người đứng yên không chắn giữa camera và nhân vật. `was`: góc đang lách, để không đổi bên liên tục. */
  sidestep(origin: THREE.Vector3, dir: THREE.Vector3, room: number, was = 0): number {
    const flat = Math.hypot(dir.x, dir.z);
    if (flat < 0.4) return 0;
    const ux = dir.x / flat, uz = dir.z / flat;
    let out = 0;
    if (this.known !== this.colliders.length) { // cột vuông khai bằng khối va chạm cũng lách như cột tròn
      this.known = this.colliders.length;
      this.thin = this.colliders.filter((c) => c.h > 1.6 && Math.max(c.x1 - c.x0, c.z1 - c.z0) < 0.9).map((c) => ({ x: (c.x0 + c.x1) / 2, z: (c.z0 + c.z1) / 2, r: Math.max(c.x1 - c.x0, c.z1 - c.z0) / 2, level: c.level }));
    }
    for (const list of [this.posts, this.slim, this.thin]) for (const p of list) {
      if (p.r > 0.9 || (p.level ?? 0) !== this.level) continue;
      const dx = p.x - origin.x, dz = p.z - origin.z, along = dx * ux + dz * uz;
      if (along < 0.75 || along > room * flat + 0.4) continue;
      const side = dx * uz - dz * ux, need = p.r + 0.4;
      if (Math.abs(side) >= need) continue;
      const away = Math.abs(side) < 0.12 && was ? Math.sign(was) : side > 0 ? -1 : 1, turn = Math.min(0.5, Math.atan((need - side * -away) / along));
      if (turn > Math.abs(out)) out = away * turn;
    }
    return out;
  }

  /** Từ `eye` nhìn tới `head` có bị cột, thân cây, tượng hay tường che không. */
  hidden(eye: THREE.Vector3, head: THREE.Vector3): boolean {
    const dx = head.x - eye.x, dz = head.z - eye.z, l = Math.hypot(dx, dz);
    if (l < 0.3) return false;
    for (const list of [this.posts, this.slim]) for (const p of list) {
      if ((p.level ?? 0) !== this.level) continue;
      const along = ((p.x - eye.x) * dx + (p.z - eye.z) * dz) / l, side = Math.abs((p.x - eye.x) * dz - (p.z - eye.z) * dx) / l;
      if (along > -0.3 && along < l - 0.55 && side < p.r + 0.2) return true;
    }
    return this.colliders.some((c) => {
      if ((c.level ?? 0) !== this.level || c.h < Math.min(eye.y, head.y) - 0.6) return false;
      const [cx, cz, rx, rz] = reach(c); // khối ở xa đường nhìn thì khỏi xét từng điểm
      if (Math.min(eye.x, head.x) > cx + rx || Math.max(eye.x, head.x) < cx - rx || Math.min(eye.z, head.z) > cz + rz || Math.max(eye.z, head.z) < cz - rz) return false;
      for (let t = 0.05; t < 1 - 0.5 / l; t += 0.08) { const x = eye.x + dx * t, z = eye.z + dz * t, y = eye.y + (head.y - eye.y) * t; if (y < c.h + 0.9 && covers(c, x, z, 0.1)) return true; }
      return false;
    });
  }

  nearest(p: { x: number; z: number }): Spot | null {
    let best: Spot | null = null, bd = Infinity;
    for (const s of this.spots) {
      if ((s.level ?? 0) !== this.level) continue;
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d >= s.r) continue;
      const w = d - (s.kind === 'npc' ? 0.8 : s.kind === 'gate' || s.kind === 'ride' ? 0.4 : 0);
      if (w < bd) { bd = w; best = s; }
    }
    return best;
  }

  /** Bước đầu tiên để tới `to`: chính nó, hoặc thang máy, thuyền, lối đi phải qua trước. */
  route(from: { x: number; z: number }, to: Spot): Spot { return this.routeTo(from, to).first; }
  /** Quãng đường tới `to`, tính cả thang máy và thuyền. */
  distance(from: { x: number; z: number }, to: Spot): number { return this.routeTo(from, to).cost; }
  private routeTo(from: { x: number; z: number }, to: Spot): { first: Spot; cost: number } {
    const far = (a: { x: number; z: number }, la: number, s: Spot) => (la === (s.level ?? 0) ? Math.hypot(a.x - s.x, a.z - s.z) : Infinity);
    const doors = this.spots.flatMap((s) => { const end = s.kind === 'gate' ? this.gates.get(s.id)?.to : s.kind === 'ride' ? this.rides.get(s.id)?.end : null; return end ? [{ s, end, cost: Infinity, first: s, done: false }] : []; });
    for (const d of doors) d.cost = far(from, this.level, d.s) + 12;
    let best = { first: to, cost: far(from, this.level, to) };
    for (;;) {
      const d = doors.filter((q) => !q.done && q.cost < best.cost).sort((a, b) => a.cost - b.cost)[0];
      if (!d) return best;
      d.done = true;
      const l = d.end.level ?? 0, last = d.cost + far(d.end, l, to);
      if (last < best.cost) best = { first: d.first, cost: last };
      for (const q of doors) { const c = d.cost + far(d.end, l, q.s) + 12; if (!q.done && c < q.cost) { q.cost = c; q.first = d.first; } }
    }
  }

  /** `player`: vị trí người chơi. `focus`: tâm vùng cần bóng đổ. `eye`: vị trí camera. */
  update(dt: number, player: THREE.Vector3, focus: THREE.Vector3 = player, eye: THREE.Vector3 = player) {
    shared.time.value += dt;
    this.sky.update(dt, focus, eye);
    this.petals.update(eye.distanceTo(player) < 25 ? player : eye, this.petalRain(player));
    this.lids.update(player); if (this.pulse++ % 30 === 0) this.reseat();
    this.tick(dt, shared.time.value, player);
  }

  /** Giải phóng bộ nhớ GPU khi rời vùng. */
  dispose() {
    const mats = new Set<THREE.Material>(), geos = new Set<THREE.BufferGeometry>();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) geos.add(m.geometry);
      if (m.material) for (const x of Array.isArray(m.material) ? m.material : [m.material]) mats.add(x);
      if (m.customDepthMaterial) mats.add(m.customDepthMaterial);
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (o instanceof THREE.Light) o.dispose();
      if ('rt' in o) (o as unknown as { dispose(): void }).dispose();
    });
    geos.forEach((g) => { if (!g.userData.shared) g.dispose(); });
    mats.forEach((m) => {
      if (m.userData.shared) return;
      const maps = [...Object.values(m), ...Object.values((m as THREE.ShaderMaterial).uniforms ?? {}).map((u) => u?.value)];
      for (const t of maps) if (t instanceof THREE.Texture && !t.userData.shared) t.dispose();
      m.dispose();
    });
    this.pointTex?.dispose();
    this.scene.clear();
  }
}
