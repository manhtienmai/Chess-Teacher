import * as THREE from 'three';
import { Avatar, type HairStyle, type Look, type Outfit } from './characters/avatar';
import { Sound } from './core/audio';
import { Input } from './core/input';
import { clamp, damp, lerp, turn } from './core/math';
import { ALL, WARDS, coverById, type Cover } from './covers/data';
import { STAMPS, TOWN_STAMPS, load, loadAlbum, store, storeAlbum, wipe, type SaveData } from './core/save';
import { CONTENT, WORDS, npcById, wordById } from './learning/content';
import { plain, ruby } from './learning/japanese';
import type { Flags, NpcSpec, Talk } from './learning/types';
import { CameraRig } from './play/camera';
import { Guide } from './play/guide';
import { Post } from './render/post';
import { DETAIL_LAYER, quality } from './render/quality';
import { cityMap, type MapPick } from './ui/city-map';
import { coverBook, coverCard, type Taken } from './ui/covers';
import { $, Left, UI } from './ui/ui';
import { DECOR, Garden, decorById, type DecorItem } from './world/garden';
import { FONT, seeThrough, shared } from './world/kit';
import type { Place, Region, Ride, Spot, Viewpoint } from './world/region';
import { LINE, regionById, type RegionId } from './world/regions';
import type Town from './world/regions/town';
import type Tokyo from './world/regions/tokyo';
import { GARDEN } from './world/regions/town-layout';
import { inRect } from './world/nature';
import { PERIODS } from './world/sky';

const CHOICES = {
  skin: ['#fbe0cb', '#f6d3b5', '#e3b48c', '#b98057', '#7d5238'],
  hairColor: ['#2f2430', '#5a3825', '#a8642f', '#e2b661', '#d9778f', '#5f7fb8'],
  color: ['#33549b', '#d2503f', '#3f8f74', '#f0a7bb', '#7657a5', '#f1ede2'],
  accent: ['#e4b33e', '#c43f58', '#2d3346', '#f3efe6', '#5fae9c'],
  hair: [['bun', 'Búi'], ['bob', 'Ngắn'], ['long', 'Dài'], ['short', 'Cộc']] as [HairStyle, string][],
  outfit: [['yukata', 'Yukata'], ['hakama', 'Hakama'], ['hoodie', 'Hoodie']] as [Outfit, string][],
};

/** Một ga xuống tàu trong thành phố. */
type Stop = { ja: string; kana: string; romaji: string; x: number; z: number };
type Mode = 'title' | 'play' | 'talk' | 'card' | 'sheet' | 'trip' | 'film' | 'view' | 'ride';
/** Tải trước phông cho chữ trên biển hiệu của một vùng, chờ tối đa 2,5 giây. */
const glyphs = (text = '') => text ? Promise.race([Promise.allSettled([`48px ${FONT.display}`, `700 32px ${FONT.body}`].map((f) => document.fonts.load(f, text))), wait(2500)]) : null;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class Game {
  private data: SaveData = load();
  private album = loadAlbum();
  private sound = new Sound();
  private ui = new UI(this.data, this.sound);
  private renderer: THREE.WebGLRenderer;
  private post: Post;
  private rig = new CameraRig();
  private region!: Region;
  private here: RegionId = 'town';
  private garden: Garden | null = null;
  private guide!: Guide;
  private player: Avatar;
  private pos = new THREE.Vector3();
  private vy = 0;
  private npcs = new Map<string, { spec: NpcSpec; av: Avatar; pos: THREE.Vector3; face: number; level: number }>();
  private input: Input;
  private mode: Mode = 'title';
  private talkTo: string | null = null;
  private near: Spot | null = null;
  private view: Viewpoint | null = null;
  private riding: { r: Ride; t: number; rest: THREE.Vector3; turn: number; dist: number } | null = null;
  private areaId = '';
  private stepAcc = 0;
  private last = 0;
  private slow = 0;
  private coarse = matchMedia('(pointer: coarse)').matches;
  private ratio = Math.min(devicePixelRatio, this.coarse ? 1.5 : 2);
  private wasNight = false;
  private wantPhoto = false;
  private flags: Flags = {
    flag: (k) => !!this.data.flags[k],
    setFlag: (k, on = true) => { this.data.flags[k] = on; this.save(); },
  };

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('view'), antialias: true, powerPreference: 'high-performance' });
    this.renderer.info.autoReset = false; // đếm trọn một khung hình: bóng đổ, ảnh soi nước và cảnh chính
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.post = new Post(this.renderer);
    this.rig.camera.layers.enable(DETAIL_LAYER);
    this.applyGraphics();
    this.player = new Avatar(this.data.look);
    this.input = new Input($('view'), $('stick'), $('knob'));
    this.input.onKey = (k) => this.key(k);
    this.input.walking = () => this.mode === 'play';
    this.input.onClick = (touch) => { if (touch && this.mode === 'view') $('scene').classList.toggle('quiet'); };
    this.input.onTap = () => { if (this.mode === 'film') this.endFilm(); };
    addEventListener('resize', () => this.resize());
    this.bindHud();
  }

  /** Dựng thị trấn và mở màn hình chính. */
  async open() {
    await this.enter('town');
    this.resize();
    this.buildCreator();
    this.refresh();
    this.enterTitle();
  }

  // ——— Vòng lặp ———
  /** Ngừng vẽ khi màn hình tàu đang che kín: vẽ lúc này sẽ bắt máy biên dịch shader lần lượt thay vì song song. */
  private hold = false;
  run() {
    this.last = performance.now();
    this.renderer.setAnimationLoop((now) => {
      const raw = (now - this.last) / 1000;
      this.adapt(raw);
      this.last = now;
      this.update(Math.min(0.05, raw));
      if (this.debug.draw && !this.hold) this.draw();
    });
  }

  private draw() {
    this.renderer.info.reset();
    if (this.wantPhoto) this.rig.level();
    if (quality.post) this.post.render(this.region.scene, this.rig.camera);
    else { this.renderer.setRenderTarget(null); this.renderer.render(this.region.scene, this.rig.camera); }
    if (this.wantPhoto) { this.wantPhoto = false; this.developPhoto(); }
  }

  /** Máy yếu: giảm dần độ phân giải, rồi tới hiệu ứng. Chỉ chạy ở chế độ Tự động. */
  private adapt(raw: number) {
    if (document.hidden || raw > 0.5 || this.mode === 'trip' || this.data.settings.graphics !== 'auto' || this.debug.fixed) return;
    // Màn hình khóa ở 30 khung/giây (chế độ tiết kiệm pin) không phải là máy yếu
    this.slow = clamp(this.slow + (raw > 0.037 ? 1 : -0.6), 0, 80);
    if (this.slow < 80) return;
    this.slow = 0;
    if (this.ratio > 1.2) this.ratio = Math.max(1, this.ratio - 0.35);
    else if (quality.tier > 0) quality.tier = (quality.tier - 1) as 0 | 1;
    else if (this.ratio > 0.75) this.ratio = 0.75;
    else return;
    this.resize();
  }

  private applied: SaveData['settings']['graphics'] = 'auto';
  private applyGraphics() {
    const g = this.applied = this.data.settings.graphics;
    quality.tier = g === 'high' ? 2 : g === 'low' ? 0 : this.coarse ? 1 : 2;
    this.ratio = Math.min(devicePixelRatio, g === 'low' ? 1 : this.coarse && g !== 'high' ? 1.5 : 2);
    this.resize();
  }

  private resize() {
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.post.resize();
    shared.pointScale.value = innerHeight * this.ratio;
    this.rig.resize();
  }

  private update(dt: number) {
    const w = this.region, free = this.mode === 'play';
    w.sky.paused = !free && this.mode !== 'ride';
    this.input.poll();
    if (this.riding) this.updateRide(dt); else this.movePlayer(dt, free);
    this.garden?.update(this.pos, this.player.facing);
    for (const n of this.npcs.values()) {
      const d = Math.hypot(this.pos.x - n.pos.x, this.pos.z - n.pos.z), aware = d < 7 && n.level === w.level && this.mode !== 'title' && !this.view;
      n.av.root.visible = Math.hypot(this.rig.position.x - n.pos.x, this.rig.position.z - n.pos.z) < 130;
      if (n.av.root.visible) n.av.update(dt, 0, aware ? Math.atan2(this.pos.x - n.pos.x, this.pos.z - n.pos.z) : n.face);
    }
    this.moveCamera(dt);
    const s = this.view?.shadow ?? this.shadowHome, f = this.rig.forward();
    w.sky.shadowRange = s;
    shared.hero.value.set(this.pos.x, this.pos.y + 1.25, this.pos.z, this.view || this.mode === 'film' ? 0 : 1);
    const eye = this.rig.position, base = this.view || this.mode === 'film' ? eye : this.pos;
    w.update(dt, this.pos, base.clone().addScaledVector(f, s * 0.62).setY(this.view && !w.level ? w.height(eye.x, eye.z) : this.pos.y), eye);
    if (this.mode === 'play') this.hud();
    const night = w.sky.period === 3;
    this.sound.night = w.sky.period >= 2;
    if (night && !this.wasNight && this.data.finale && this.here === 'town' && this.mode !== 'title') { (w as Town).fireworks.start(16); void wait(5000).then(() => this.hanabi()); }
    this.wasNight = night;
  }
  private shadowHome = 42;

  private movePlayer(dt: number, free: boolean) {
    const m = free ? this.input.move : { x: 0, y: 0 }, amount = Math.hypot(m.x, m.y);
    const speed = amount * (this.input.run ? 7.6 : 3.7), yaw = this.rig.yaw;
    let heading: number | undefined;
    if (amount > 0.05) {
      const s = Math.sin(yaw), c = Math.cos(yaw), dx = m.x * c - m.y * s, dz = -m.x * s - m.y * c;
      const to = { x: this.pos.x + (dx / amount) * speed * dt, z: this.pos.z + (dz / amount) * speed * dt };
      this.region.resolve(this.pos, to);
      this.pos.x = to.x; this.pos.z = to.z;
      heading = Math.atan2(dx, dz);
      if (!this.rig.firstPerson) this.rig.yaw -= m.x * dt * 0.75;
      this.stepAcc += speed * dt;
      if (this.stepAcc > 1.5 && this.player.air < 0.05) { this.stepAcc = 0; this.sound.step(this.region.surface(this.pos.x, this.pos.z) === 'wood'); }
      if (this.data.started) $('keys').classList.add('gone');
    }
    if (this.talkTo) { const n = this.npcs.get(this.talkTo)!; heading = Math.atan2(n.pos.x - this.pos.x, n.pos.z - this.pos.z); }
    const g = this.region.ground(this.pos.x, this.pos.z);
    this.vy -= 17 * dt;
    this.player.air = Math.max(0, this.player.air + this.vy * dt);
    if (this.player.air === 0) this.vy = 0;
    this.pos.y = lerp(this.pos.y, g, damp(16, dt));
    this.player.root.position.set(this.pos.x, this.pos.y + this.player.air, this.pos.z);
    this.player.root.visible = !this.view && this.mode !== 'film' && !(this.mode === 'play' && (this.rig.firstPerson || this.rig.position.distanceTo(this.player.root.position.clone().setY(this.pos.y + 1.25)) < 0.95));
    this.player.update(dt, speed, heading);
  }

  private moveCamera(dt: number) {
    const look = this.input.takeLook(), r = this.rig;
    if (this.mode === 'title') { this.player.facing += look.x * 0.01; r.updateTitle(dt, this.pos); return; }
    if (this.mode === 'film') { r.updateFilm(dt); if (r.filmDone) this.endFilm(); return; }
    if (this.view) { r.updateView(dt, look); return; }
    if (this.talkTo) { r.updateTalk(dt, this.region, this.pos, this.npcs.get(this.talkTo)!.pos); return; }
    const far = this.region.cameraMax();
    r.orbit(look, 0.6, far);
    r.updateFollow(dt, this.region, this.pos, far, this.riding ? 30 : this.mode === 'play' ? 14 : 3.6, !this.riding);
  }

  // ——— Vùng đất ———
  /** Dỡ vùng cũ, dựng vùng mới và đặt người chơi vào ga. */
  private async enter(id: RegionId, stage?: new (lite: boolean) => Region, at?: { x: number; z: number }) {
    const Build = stage ?? (await regionById[id].load()).default;
    await glyphs(regionById[id].glyphs);
    this.region?.scene.remove(this.player.root);
    for (const n of this.npcs.values()) n.av.release();
    this.npcs.clear();
    this.garden = null;
    this.region?.dispose();
    const w = this.region = new Build(this.coarse && this.data.settings.graphics !== 'high');
    seeThrough(w.scene);
    this.here = id;
    this.shadowHome = w.sky.shadowRange;
    w.scene.add(this.player.root);
    if (id === 'town' && !stage) this.garden = new Garden(w, this.data.decor);
    for (const c of w.npcs) {
      const spec = npcById.get(c.id);
      if (!spec) { console.warn('NPC chưa có lời thoại:', c.id); continue; }
      const keep = w.level;
      w.level = c.level ?? 0;
      const av = new Avatar(c.look), p = new THREE.Vector3(c.x, w.ground(c.x, c.z), c.z);
      w.level = keep;
      av.root.position.copy(p);
      av.facing = c.face;
      w.scene.add(av.root);
      w.addPost(c.x, c.z, 0.35, c.level ?? 0);
      w.spots.push({ id: c.id, kind: 'npc', x: c.x, z: c.z, y: p.y + 1.95 * (c.look.scale ?? 1), r: 2.9, level: c.level });
      this.npcs.set(c.id, { spec, av, pos: p, face: c.face, level: c.level ?? 0 });
    }
    await this.lay(id, w);
    w.sky.snap(w.arrival);
    this.guide = new Guide(w);
    const spot = at && id === 'tokyo' ? await this.footing(w as Tokyo, at) : null;
    if (!spot) await w.prepare(w.spawn);
    this.place(spot ?? w.spawn);
    this.areaId = '';
    this.near = null;
    this.sound.ambience(w.ambience);
    w.play = (cue, delay = 0) => { if (delay) setTimeout(() => { if (this.region === w) this.sound.cue(cue); }, delay * 1000); else this.sound.cue(cue); };
    this.markWords();
  }

  /** Đặt nắp cống sưu tập của một vùng xuống mặt đất. */
  private async lay(id: RegionId, w: Region) {
    if (id === 'tokyo') { for (const [k, [x, z, yaw]] of Object.entries(await this.places())) if (coverById[k]) w.cover(k, x, z, yaw); }
    else for (const v of ALL) if (v.at?.region === id) w.cover(v.id, v.at.x, v.at.z, v.at.yaw, v.at.lift);
  }

  /** Chỗ đứng được trên vỉa hè gần một điểm của thành phố nhất. Tải dữ liệu quanh đó trước. */
  private async footing(w: Tokyo, at: { x: number; z: number }): Promise<Place | null> {
    await w.prepare({ ...at, yaw: 0 });
    const p = w.settle(at.x, at.z, 90) ?? w.settle(at.x, at.z, 220);
    if (p) await w.prepare(p);
    return p;
  }

  private place(p: Place) {
    this.region.level = p.level ?? 0;
    this.region.onLevel(this.region.level);
    this.pos.set(p.x, this.region.ground(p.x, p.z), p.z);
    this.player.facing = p.yaw + Math.PI;
    this.rig.yaw = p.yaw;
    this.rig.pitch = p.pitch ?? 0.16;
    this.rig.cut();
  }

  /** Đi tàu sang vùng khác. `stop`: ga xuống trong thành phố Tokyo. */
  private async travel(id: RegionId, stop?: Stop) {
    if (!['play', 'sheet'].includes(this.mode) || id === this.here) return;
    const to = regionById[id], t0 = performance.now(), period = this.region.sky.period;
    this.setMode('trip');
    this.ui.trip(stop ? { ...stop, vi: stop.romaji } : to, period);
    this.sound.rail(4.2);
    to.load().catch(() => {}); // tải mã và chữ trong lúc đoàn tàu chạy; lỗi mạng thì `enter` báo bên dưới
    void glyphs(to.glyphs);
    await wait(500); // để màn hình tàu kịp hiện trước khi máy bận dựng cảnh
    this.hold = true;
    try {
      await this.enter(id, undefined, stop);
    } catch (e) { // mất mạng, hoặc trang đã cũ so với bản mới trên máy chủ
      console.error(e);
      this.hold = false;
      this.ui.arrive();
      this.setMode('play');
      this.ui.toast('Không tải được ga này. Hãy kiểm tra mạng rồi thử lại, hoặc tải lại trang.', 6000);
      return;
    }
    this.data.region = id;
    this.data.cityAt = stop ? [stop.x, stop.z] : null;
    if (!this.data.visited.includes(id)) this.data.visited.push(id);
    this.save();
    if (quality.post) await this.post.warm(this.region.scene, this.rig.camera);
    this.hold = false;
    await wait(Math.max(200, 4400 - (performance.now() - t0)));
    this.ui.arrive();
    this.refresh();
    if (!this.data.flags[`film:${id}`] && this.region.intro.length > 1) this.startFilm(); else this.setMode('play');
  }

  /** Đi tàu giữa hai ga trong thành phố: vẫn ở vùng `tokyo`, chỉ đổi chỗ đứng. */
  private async hop(stop: Stop) {
    if (this.here !== 'tokyo') return this.travel('tokyo', stop);
    if (!['play', 'sheet'].includes(this.mode)) return;
    const w = this.region as Tokyo, t0 = performance.now();
    this.setMode('trip');
    this.ui.trip({ ...stop, vi: stop.romaji }, w.sky.period);
    this.sound.rail(3);
    await wait(420);
    this.hold = true;
    let p: Place | null = null;
    try { p = await this.footing(w, stop); } catch (e) { console.error(e); }
    if (p) { this.place(p); this.data.cityAt = [p.x, p.z]; this.areaId = ''; this.guide = new Guide(w); this.save(); w.update(0.016, this.pos, this.pos, this.rig.position); if (quality.post) await this.post.warm(w.scene, this.rig.camera); }
    else { await w.prepare({ x: this.pos.x, z: this.pos.z, yaw: 0 }).catch(() => {}); this.ui.toast('Không tải được khu quanh ga này. Hãy kiểm tra mạng rồi thử lại.', 5000); }
    this.hold = false;
    await wait(Math.max(200, 3200 - (performance.now() - t0)));
    this.ui.arrive();
    this.setMode('play');
  }

  private startFilm() {
    this.setMode('film');
    this.region.setMarkers(false);
    this.rig.play(this.region.intro);
    this.ui.filmCard(regionById[this.here], () => this.endFilm());
  }
  private endFilm() {
    if (this.mode !== 'film') return;
    this.flags.setFlag(`film:${this.here}`); // tải lại trang giữa chừng thì lần sau được xem lại
    this.rig.stopFilm();
    this.ui.endFilm();
    this.region.setMarkers(true);
    this.setMode('play');
  }

  private openLine() {
    this.openSheet(() => this.ui.lineMap(this.here, (r) => {
      const w = CONTENT[r.id].words, n = w.filter((x) => x.id in this.data.words).length, mark = STAMPS.filter((s) => s.region === r.id), got = mark.filter((s) => this.data.stamps.includes(s.id)).length;
      return `${n}/${w.length} từ, ${got}/${mark.length} con dấu`;
    }, (id) => void this.travel(id), this.region.intro.length > 1 ? () => setTimeout(() => { if (this.mode === 'play') this.startFilm(); }) : null));
  }

  /** Bản đồ thành phố. `focus`: mở ngay chỗ một nắp cống. */
  private openMap(focus?: string) {
    this.openSheet(async () => {
      const [{ loadCity }, places] = await Promise.all([import('./world/regions/tokyo/city'), this.places()]).catch(() => [{ loadCity: null }, {}] as const), city = await loadCity?.().catch(() => null);
      if (!city) { this.ui.toast('Không tải được bản đồ. Hãy kiểm tra mạng rồi thử lại.', 5000); return; }
      const inside = this.here === 'tokyo', go = (f: () => void) => { this.ui.closeSheet(); f(); };
      await cityMap(this.ui, city, { me: inside ? { x: this.pos.x, z: this.pos.z, yaw: this.player.facing } : null, covers: Object.entries(places).filter(([k]) => coverById[k]).map(([k, [x, z]]) => ({ v: coverById[k], x, z, got: this.data.covers.includes(k) })), pinned: this.pin, focus },
        (q: MapPick) => go(() => { if (q.to === 'station') { if (q.pin) this.pin = q.pin; void this.hop(q.stop); } else if (q.to === 'cover') { this.pin = q.id; if (inside) this.ui.toast('Mũi tên đang chỉ tới nắp cống này.'); } else if (q.to === 'line') setTimeout(() => this.openLine()); else void this.travel(q.region); }));
    });
  }
  private places = async () => (await import('./covers/places.json')).default as unknown as Record<string, [number, number, number]>;

  // ——— Ngắm cảnh, chụp ảnh ———
  private openView(v: Viewpoint) {
    this.view = v;
    this.setMode('view');
    this.region.setMarkers(false);
    this.rig.open(v);
    this.ui.viewBar(v, this.region.sky.period, { time: (p) => this.region.sky.setPeriod(p), photo: () => { this.wantPhoto = true; }, close: () => this.closeView() });
    if (!this.seen(v.id)) { this.data.views.push(this.viewKey(v.id)); this.earn(8); this.sound.discover(); }
  }
  /** Mã điểm ngắm chỉ cần khác nhau trong một vùng. */
  private viewKey(id: string) { return `${this.here}:${id}`; }
  private seen = (id: string) => this.data.views.includes(this.viewKey(id));
  private closeView() {
    if (!this.view) return false;
    this.view = null;
    this.rig.close();
    this.ui.endScene();
    this.region.setMarkers(true);
    this.setMode('play');
    return true;
  }
  /** Lấy ngay khung hình vừa vẽ, thu nhỏ thành bưu ảnh ngang hoặc dọc theo màn hình. */
  private developPhoto() {
    const src = this.renderer.domElement, c = document.createElement('canvas'), [w, h] = src.height > src.width ? [400, 600] : [560, 350];
    c.width = w; c.height = h;
    const k = Math.max(w / src.width, h / src.height), dw = src.width * k, dh = src.height * k;
    c.getContext('2d')!.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
    this.sound.shutter();
    this.ui.flash();
    if (!this.view) return;
    this.album[this.viewKey(this.view.id)] = { src: c.toDataURL('image/jpeg', 0.82), vi: this.view.vi, place: regionById[this.here].vi };
    storeAlbum(this.album);
    this.ui.toast('Đã cất bưu ảnh vào sổ kỷ niệm (nút 印).');
  }

  // ——— Thuyền, cáp treo ———
  private startRide(r: Ride) {
    this.riding = { r, t: 0, rest: r.object.position.clone(), turn: r.object.rotation.y, dist: this.rig.dist };
    this.player.sitting = true;
    this.setMode('ride');
    this.ui.rideBar(r, this.region.sky.period, (p) => this.region.sky.setPeriod(p), () => this.endRide());
    this.rig.dist = r.dist ?? 6;
    if (r.yaw !== undefined) { const g = r.curve.getTangentAt(0); this.rig.yaw = Math.atan2(-g.x, -g.z) + r.yaw; }
    this.rig.pitch = 0.14;
  }
  private updateRide(dt: number) {
    const s = this.riding!, { r } = s;
    s.t += dt;
    const u = clamp(s.t / r.seconds, 0, 1), e = clamp(u + Math.sin(u * Math.PI * 2) * -0.06, 0, 1);
    const p = r.curve.getPointAt(e), g = r.curve.getTangentAt(e);
    r.object.position.copy(p);
    r.object.rotation.y = Math.atan2(g.x, g.z);
    r.object.updateMatrixWorld();
    this.pos.copy(r.object.localToWorld(new THREE.Vector3(...r.seat)));
    this.player.root.position.copy(this.pos);
    this.player.root.visible = !this.rig.firstPerson;
    this.player.update(dt, 0, r.object.rotation.y);
    if (u >= 1) this.endRide();
  }
  private endRide() {
    const s = this.riding;
    if (!s) return false;
    this.riding = null;
    this.player.sitting = false;
    this.rig.dist = s.dist;
    s.r.object.position.copy(s.rest);
    s.r.object.rotation.y = s.turn;
    this.ui.endScene();
    this.place(s.r.end);
    this.setMode('play');
    return true;
  }

  private async goGate(id: string) {
    const g = this.region.gates.get(id)!;
    if (g.say) {
      this.setMode('trip');
      this.sound.chime();
      this.ui.gateScreen(g);
      await wait((g.seconds ?? 3.4) * 1000);
    }
    this.place(g.to);
    CONTENT[this.here].afterGate?.(id, this.flags);
    this.areaId = '';
    if (g.say) { this.sound.chime(); this.ui.arrive(); this.setMode('play'); }
  }

  // ——— Màn hình chính ———
  private enterTitle() {
    this.mode = 'title';
    $('title').hidden = false;
    $('hud').hidden = true;
    this.player.facing = 0.12;
    $<HTMLInputElement>('f-name').value = this.data.name;
    if (this.data.started) $('btn-start').innerHTML = '<span lang="ja">つづける</span> Chơi tiếp';
  }

  private buildCreator() {
    const L = this.data.look, box = $('creator-rows');
    const dots = (key: 'skin' | 'hairColor' | 'color' | 'accent', name: string) =>
      `<div class="row" role="group" aria-label="${name}"><span>${name}</span><div>${CHOICES[key].map((c, i) => `<button type="button" class="dot" style="--c:${c}" data-k="${key}" data-v="${c}" aria-label="${name} ${i + 1}" aria-pressed="${L[key] === c}"></button>`).join('')}</div></div>`;
    const opts = (key: 'hair' | 'outfit', name: string) =>
      `<div class="row" role="group" aria-label="${name}"><span>${name}</span><div>${CHOICES[key].map(([v, t]) => `<button type="button" class="opt" data-k="${key}" data-v="${v}" aria-pressed="${L[key] === v}">${t}</button>`).join('')}</div></div>`;
    let tab = 0; // trên điện thoại chỉ hiện một nhóm mỗi lần để còn chỗ ngắm nhân vật
    const draw = () => {
      const accent = L.outfit === 'yukata' ? 'Màu đai' : 'Màu quần', names = ['Trang phục', 'Màu áo', accent, 'Kiểu tóc', 'Màu tóc', 'Màu da'];
      box.innerHTML = `<div class="tabs">${names.map((n, i) => `<button type="button" data-tab="${i}" aria-pressed="${i === tab}">${n}</button>`).join('')}</div>`
        + opts('outfit', names[0]) + dots('color', names[1]) + dots('accent', accent) + opts('hair', names[3]) + dots('hairColor', names[4]) + dots('skin', names[5]);
      box.querySelectorAll('.row').forEach((r, i) => r.classList.toggle('now', i === tab));
      box.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = Number(b.dataset.tab); const x = box.firstElementChild!.scrollLeft; draw(); box.firstElementChild!.scrollLeft = x; }));
      box.querySelectorAll<HTMLButtonElement>('.row button').forEach((b) => b.addEventListener('click', () => {
        const key = b.dataset.k as keyof Look;
        Object.assign(L, { [key]: b.dataset.v });
        this.player.setLook(L);
        draw();
        box.querySelector<HTMLButtonElement>(`[data-k="${key}"][data-v="${b.dataset.v}"]`)?.focus();
      }));
    };
    draw();
    $('btn-random').addEventListener('click', () => {
      const any = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
      Object.assign(L, { skin: any(CHOICES.skin), hairColor: any(CHOICES.hairColor), color: any(CHOICES.color), accent: any(CHOICES.accent), hair: any(CHOICES.hair)[0], outfit: any(CHOICES.outfit)[0] });
      this.player.setLook(L);
      this.player.doWave();
      draw();
    });
    $('creator').addEventListener('submit', (e) => { e.preventDefault(); void this.start(); });
  }

  private async start() {
    if (this.mode !== 'title') return;
    this.data.name = $<HTMLInputElement>('f-name').value.trim() || this.data.name || 'Tabi';
    const first = !this.data.started, back = this.data.region;
    this.data.started = true;
    if (!this.data.visited.includes('town')) this.data.visited.push('town');
    this.save();
    this.sound.music = this.data.settings.music;
    this.sound.voice = this.data.settings.voice;
    this.sound.start();
    (document.activeElement as HTMLElement | null)?.blur();
    $('title').hidden = true;
    $('hud').hidden = false;
    this.player.doWave();
    this.setMode('play');
    this.wasNight = this.region.sky.period === 3;
    if (back !== 'town' && regionById[back]) { const p = back === 'tokyo' && this.data.cityAt; await this.travel(back, p ? { ja: regionById.tokyo.ja, kana: regionById.tokyo.kana, romaji: regionById.tokyo.romaji, x: p[0], z: p[1] } : undefined); return; }
    if (first) this.ui.toast('Hana đang đợi bạn trước nhà ga. Đi theo mũi tên nhé.', 5000);
  }

  // ——— HUD ———
  private bindHud() {
    $('btn-time').addEventListener('click', () => this.nextTime());
    $('btn-travel').addEventListener('click', () => this.openLine());
    $('btn-words').addEventListener('click', () => this.openNotebook());
    $('btn-stamps').addEventListener('click', () => this.openStamps());
    $('btn-covers').addEventListener('click', () => this.openCovers());
    $('btn-map').addEventListener('click', () => this.openMap());
    $('btn-settings').addEventListener('click', () => this.openSettings());
    // Ngón trái đang giữ cần điều khiển thì trình duyệt không tạo `click` cho ngón thứ hai: nghe thẳng lúc chạm
    for (const id of ['btn-jump', 'label', 'btn-garden']) {
      const b = $(id), run = id === 'btn-jump' ? () => this.jump() : id === 'label' ? () => void this.interact() : () => this.openShop();
      let touched = -1e9;
      b.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { touched = performance.now(); run(); } });
      b.addEventListener('click', () => { if (performance.now() - touched > 700) run(); });
    }
    $('quest').addEventListener('click', () => { if (this.here === 'tokyo') this.openMap(); else this.openStamps(); });
    // Bấm chuột xong thì trả bàn phím cho nhân vật, nếu không phím Space sẽ bấm lại nút vừa rồi
    $('hud').addEventListener('click', (e) => { if (e.detail) (e.target as HTMLElement).closest('button')?.blur(); });
  }

  private key(code: string) {
    if (this.mode === 'title' || this.mode === 'trip') return;
    if (this.mode === 'film') { if (['Escape', 'KeyE', 'Space', 'Enter'].includes(code)) this.endFilm(); return; }
    if (this.mode === 'view') {
      if (code === 'Escape' || code === 'KeyE') this.closeView();
      else if (code === 'KeyP' || code === 'Enter') this.wantPhoto = true;
      else if (code === 'KeyT') this.pressTime();
      return;
    }
    if (this.mode === 'ride') { if (code === 'Escape' || code === 'KeyE') this.endRide(); else if (code === 'KeyT') this.pressTime(); return; }
    if (this.mode === 'sheet' && code === this.sheetKey) { this.ui.closeSheet(); return; }
    if (code === 'Escape') {
      if (this.garden?.placing) { this.garden.cancel(); this.placer(); return; }
      if (!this.ui.closeSheet()) this.ui.quitTalk();
      return;
    }
    if (/^(Digit|Numpad)[1-9]$/.test(code) && this.mode !== 'play') { this.ui.pick(Number(code.at(-1)) - 1); return; }
    if (this.mode === 'talk' || this.mode === 'card') {
      const typing = document.activeElement instanceof HTMLButtonElement && document.activeElement.closest('#talk, #card');
      if (code === 'KeyE' || ((code === 'Space' || code === 'Enter') && !typing)) this.ui.next();
      return;
    }
    if (this.mode !== 'play') return;
    if (code === 'KeyE') void this.interact();
    else if (code === 'Space') this.jump();
    else if (code === 'KeyR') this.garden?.rotate();
    else if (code === 'KeyG') { if (this.inGarden) this.openShop(); }
    else if (code === 'KeyT') this.nextTime();
    else if (code in this.sheets) { this.sheets[code](); this.sheetKey = code; }
  }
  private sheets: Record<string, () => void> = { KeyV: () => this.openLine(), KeyB: () => this.openNotebook(), KeyM: () => this.openStamps(), KeyC: () => this.openCovers(), KeyN: () => this.openMap(), KeyO: () => this.openSettings() };
  /** Phím đã mở bảng đang xem: bấm lần nữa để đóng. */
  private sheetKey = '';
  /** Phím T khi đang ngắm cảnh hoặc ngồi thuyền: bấm hộ nút buổi kế tiếp. */
  private pressTime() { document.querySelector<HTMLButtonElement>(`#scene [data-p="${(this.region.sky.period + 1) % 4}"]`)?.click(); }

  private jump() { if (this.mode === 'play' && this.player.air === 0) { this.vy = 6; this.player.air = 0.01; } }

  private nextTime() {
    const p = (this.region.sky.period + 1) % 4;
    this.region.sky.setPeriod(p);
    const n = PERIODS[p];
    this.ui.toast(`${n.ja} (${n.kana}, ${n.romaji}): ${n.vi}`);
    this.sound.speak(n.ja);
  }

  private shownPeriod = -1;
  /** Vẽ lại các con số trên HUD. Gọi khi dữ liệu đổi. */
  private refresh() {
    $('petals').querySelector('b')!.textContent = String(this.data.petals);
    $('btn-words').querySelector('small')!.textContent = `${WORDS.filter((w) => w.id in this.data.words).length}/${WORDS.length} từ`;
    $('btn-stamps').querySelector('small')!.textContent = `${this.data.stamps.length}/${STAMPS.length} dấu`;
    $('btn-covers').querySelector('small')!.textContent = `${this.data.covers.length}/${ALL.length} nắp`;
    $('btn-map').hidden = this.here !== 'tokyo';
    this.markWords();
  }
  private markWords() { this.region?.setUndiscovered([...(CONTENT[this.here]?.words ?? []).filter((w) => !(w.id in this.data.words)).map((w) => w.id), ...this.region.spots.filter((s) => s.kind === 'cover' && !this.data.covers.includes(s.id)).map((s) => s.id)]); }

  private hasStamp = (id: SaveData['stamps'][number]) => this.data.stamps.includes(id);

  /** Điểm mũi tên đang chỉ tới: chỉ đổi sang điểm khác khi điểm đó gần hơn hẳn. */
  private aim = '';
  private arrow = 0;
  /** Nắp cống người chơi nhờ mũi tên dẫn tới. */
  private pin = '';
  private want = '';
  /** Trong thành phố: nắp cống đã ghim, không thì nắp hoặc từ mới gần nhất. Xa quá tầm đi bộ thì chỉ ra ga. */
  private cityGoal(): { text: string; to?: Spot } {
    let to: Spot | undefined, best = Infinity, stop: Spot | undefined, near = Infinity;
    for (const s of this.region.spots) {
      const d = Math.hypot(s.x - this.pos.x, s.z - this.pos.z);
      if (s.kind === 'travel') { if (d < near) { near = d; stop = s; } continue; }
      if (s.kind === 'cover' ? this.data.covers.includes(s.id) : s.kind !== 'word' || s.id in this.data.words) continue;
      const w = s.id === this.pin ? -1 : d * (s.id === this.want ? 0.6 : 1);
      if (w < best) { best = w; to = s; }
    }
    this.want = to?.id ?? '';
    if (!to) return { text: 'Bạn đã tìm hết nắp cống của Tokyo', to: stop };
    const v = to.kind === 'cover' ? coverById[to.id] : null;
    if (Math.hypot(to.x - this.pos.x, to.z - this.pos.z) < 2600) return { text: v ? `Nắp cống: ${v.where}` : 'Tìm từ mới', to };
    const g = (this.region as Tokyo).station(to.x, to.z);
    return { text: `Đi tàu tới ga ${g.romaji}${v ? `, ${v.where}` : ''}`, to: stop };
  }
  /** Việc nên làm tiếp theo và điểm cần tới. */
  private goal(): { text: string; to?: Spot } {
    if (this.here === 'tokyo') return this.cityGoal();
    // Người và từ vựng có thể trùng mã (Hana và 花), nên phải tìm theo cả loại
    const at = (id?: string) => ({ to: this.region.spots.find((s) => s.kind !== 'npc' && s.id === id) }), who = (id: string) => ({ to: this.region.spots.find((s) => s.kind === 'npc' && s.id === id) });
    const c = CONTENT[this.here] ?? { words: [], npcs: [] }, own = c.goal?.({ ...this.flags, hasStamp: this.hasStamp });
    if (own) return { text: own.text, ...(own.npc ? who(own.npc) : at(own.spot)) };
    for (const s of STAMPS.filter((x) => x.region === this.here && !this.hasStamp(x.id))) {
      const n = c.npcs.find((x) => x.stamp === s.id);
      if (n) return { text: n.goal ?? `Trò chuyện với ${n.vi}`, ...who(n.id) };
    }
    if (this.here === 'town' && !this.data.decor.length) return { text: 'Trang trí khu vườn của bạn', ...at('garden') };
    const left = (kind: Spot['kind'], done: (id: string) => boolean) => this.region.spots.filter((s) => s.kind === kind && !done(s.id)).map((s) => ({ s, d: this.region.distance(this.pos, s) * (s.id === this.aim ? 0.6 : 1) })).sort((a, b) => a.d - b.d);
    const lid = left('cover', (id) => this.data.covers.includes(id)), pinned = lid.find((x) => x.s.id === this.pin);
    if (pinned) return { text: `Nắp cống: ${coverById[this.pin].where}`, to: pinned.s };
    const v = left('view', this.seen);
    if (v.length) return { text: v.length > 1 ? `Ngắm cảnh đẹp: còn ${v.length} điểm` : 'Còn một điểm ngắm cảnh', to: v[0].s };
    const w = left('word', (id) => id in this.data.words);
    if (w.length) return { text: w.length > 1 ? `Tìm từ mới: còn ${w.length} từ` : 'Còn một từ chưa tìm thấy', to: w[0].s };
    if (lid.length) return { text: `Tìm nắp cống: ${coverById[lid[0].s.id].where}`, to: lid[0].s };
    const next = LINE.find((r) => !this.data.visited.includes(r.id));
    return next ? { text: `Đi tàu tới ${next.vi}`, ...at('travel') } : { text: 'Bạn đã khám phá hết nơi này' };
  }

  private hud() {
    const a = this.region.area(this.pos.x, this.pos.z);
    if (a.id !== this.areaId) {
      this.areaId = a.id;
      $('where-ja').textContent = a.ja; $('where-romaji').textContent = `${a.kana} · ${a.romaji}`; $('where-vi').textContent = a.vi;
      $('where').classList.remove('swap'); void $('where').offsetWidth; $('where').classList.add('swap');
    }
    const p = this.region.sky.period;
    if (p !== this.shownPeriod) { this.shownPeriod = p; $('btn-time').querySelector('b')!.textContent = PERIODS[p].ja; $('btn-time').querySelector('small')!.textContent = PERIODS[p].vi; }

    const g = this.goal(), way = g.to && this.region.route(this.pos, g.to);
    this.aim = g.to?.id ?? '';
    if ($('quest-text').textContent !== g.text) $('quest-text').textContent = g.text;
    if (way) {
      const n = this.guide.next(this.pos, way), dx = (n?.x ?? 0) - this.pos.x, dz = (n?.z ?? 0) - this.pos.z;
      if (n) this.arrow = turn(this.arrow, Math.atan2(dx, -dz) + this.rig.yaw, 0.18);
      $('quest-arrow').style.transform = `rotate(${this.arrow}rad)`;
      // Phải đi thang máy, thuyền hay lối khác trước: nói rõ
      const by = way === g.to ? '' : this.region.gates.get(way.id)?.vi ?? this.region.rides.get(way.id)?.vi ?? '', t = n ? `${Math.round(n.left)} m${by ? `: ${by}` : ''}` : 'Đang tìm đường…';
      if ($('quest-dist').textContent !== t) $('quest-dist').textContent = t;
      $('quest-arrow').style.display = n ? '' : 'none';
    } else { $('quest-dist').textContent = ''; $('quest-arrow').style.display = 'none'; }

    // Nhãn nổi trên vật ở gần
    const placing = !!this.garden?.placing;
    $('btn-garden').hidden = placing || !this.inGarden;
    const decor = placing ? null : this.garden?.nearest(this.pos) ?? null;
    let spot = placing ? null : this.region.nearest(this.pos);
    if (decor && (!spot || spot.kind === 'garden')) spot = { id: `decor:${decor.type}`, kind: 'garden', x: decor.x, y: 1.9, z: decor.z, r: 1.7 };
    const el = $('label');
    if (spot?.id !== this.near?.id || !!spot === el.hidden) {
      el.hidden = !spot;
      if (spot) el.innerHTML = this.labelFor(spot);
    }
    this.near = spot;
    if (spot) {
      const v = new THREE.Vector3(spot.x, spot.y + 0.15, spot.z).project(this.rig.camera), w = el.offsetWidth, h = el.offsetHeight;
      const behind = v.z > 1;
      let x = clamp(((v.x * (behind ? -1 : 1) + 1) / 2) * innerWidth, w / 2 + 12, innerWidth - w / 2 - 12), y = clamp(((1 - v.y) / 2) * innerHeight, h + 20, innerHeight - 90);
      // Không đè lên bảng tên ga, nhiệm vụ và hàng nút: màn hình rộng thì né sang bên, hẹp thì né xuống dưới
      const corner = $('corner').getBoundingClientRect(), bar = $('bar').getBoundingClientRect(), over = (r: DOMRect) => x - w / 2 < r.right + 8 && x + w / 2 > r.left - 8 && y - h - 10 < r.bottom + 8;
      if (over(corner) && corner.right + w + 24 < innerWidth) x = Math.max(x, corner.right + 12 + w / 2);
      for (const r of [corner, bar]) if (over(r)) y = Math.min(r.bottom + h + 20, innerHeight - 20);
      el.style.transform = `translate(${x - w / 2}px, ${y - h - 10}px)`;
    }
  }

  private labelFor(s: Spot): string {
    const key = '<kbd>E</kbd>', two = (ja: string, vi: string) => `<span lang="ja">${ruby(ja)}</span><small>${key}${vi}</small>`;
    if (s.kind === 'npc') return two(this.npcs.get(s.id)!.spec.ja, 'Trò chuyện');
    if (s.kind === 'view') return `<span class="zekkei" lang="ja">絶景</span><span>${this.region.views.find((v) => v.id === s.id)!.vi}</span><small>${key}Ngắm cảnh</small>`;
    if (s.kind === 'gate') { const g = this.region.gates.get(s.id)!; return two(g.ja, g.vi); }
    if (s.kind === 'ride') { const g = this.region.rides.get(s.id)!; return two(g.ja, g.vi); }
    if (s.kind === 'cover') return this.data.covers.includes(s.id) ? two(coverById[s.id].ja, 'Xem lại nắp cống') : two('マンホール？', 'Xem nắp cống');
    if (s.kind === 'travel') { const g = this.here === 'tokyo' ? (this.region as Tokyo).city.stations[Number(s.id.slice(7))] : null; return g ? two(`{${g.ja}|${g.kana}}{駅|えき}`, 'Đi tàu') : two('{電車|でんしゃ}に {乗|の}る', 'Đi tàu tới nơi khác'); }
    if (s.id === 'garden') return two('わたしの庭', 'Trang trí vườn');
    if (s.id.startsWith('decor:')) return two(decorById.get(s.id.slice(6))!.ja, 'Xem hoặc cất đi');
    return s.id in this.data.words ? two(wordById.get(s.id)!.ja, 'Nghe lại') : `？<small>${key}Đây là gì?</small>`;
  }

  private setMode(m: Mode) {
    this.mode = m;
    if (m === 'play') { this.near = null; this.sheetKey = ''; } // vẽ lại nhãn: từ vừa học không còn là dấu hỏi
    document.body.classList.toggle('busy', m !== 'play');
    document.body.classList.toggle('scenic', m === 'view' || m === 'film' || m === 'ride' || m === 'trip');
  }
  private save() { store(this.data); }
  private earn(n: number) {
    if (n <= 0) return;
    this.data.petals += n;
    const p = $('petals');
    p.classList.remove('pop'); void p.offsetWidth; p.classList.add('pop');
    this.refresh();
    this.save();
  }

  // ——— Tương tác ———
  private async interact() {
    if (this.mode !== 'play') return;
    if (this.garden?.placing) { this.placeDecor(); return; }
    const s = this.near;
    if (!s) return;
    switch (s.kind) {
      case 'npc': await this.talk(s.id); return;
      case 'view': this.openView(this.region.views.find((v) => v.id === s.id)!); return;
      case 'gate': await this.goGate(s.id); return;
      case 'ride': this.startRide(this.region.rides.get(s.id)!); return;
      case 'travel': if (this.here === 'tokyo') this.openMap(); else this.openLine(); return;
      case 'cover': await this.lid(coverById[s.id]); return;
      case 'garden': if (s.id === 'garden') this.openShop(); else await this.decorCard(); return;
      case 'word': await this.inspect(s); return;
    }
  }

  private async inspect(s: Spot) {
    const w = wordById.get(s.id);
    if (!w) { console.warn('Từ chưa có trong nội dung học:', s.id); return; }
    const cue = this.region.inspect(s.id);
    if (cue) this.sound.cue(cue);
    let gain = '';
    if (!(s.id in this.data.words)) { this.data.words[s.id] = 0; this.sound.discover(); this.earn(5); gain = 'Từ mới! +5 cánh hoa'; }
    this.setMode('card');
    this.ui.pitch = 1;
    await this.ui.wordCard(w, gain);
    this.setMode('play');
    const note = CONTENT[this.here].afterInspect?.(w, this.flags);
    if (note) this.ui.toast(note, 4000);
  }

  /** Xem một nắp cống và lấy bản rập. */
  private async lid(v: Cover) {
    this.setMode('card');
    const book = await coverCard(this.ui, this.sound, v, this.data.covers.includes(v.id), () => this.keep(v));
    this.setMode('play');
    if (book) this.openCovers(v.id);
  }
  /** Cất bản rập vào sổ: 10 cánh hoa mỗi nắp, thêm 30 khi đủ một quận, 100 khi gặp đủ hoa văn, 300 khi đủ cả bộ. */
  private keep(v: Cover): Taken {
    const d = this.data, has = (x: Cover) => d.covers.includes(x.id), mons = new Set(ALL.flatMap((x) => (x.d.pat ? [x.d.pat[0]] : []))), notes: string[] = [];
    if (!has(v)) d.covers.push(v.id);
    if (this.pin === v.id) this.pin = '';
    let n = 10;
    if (ALL.every((x) => x.w !== v.w || has(x))) { n += 30; notes.push(v.w >= 0 ? `Đủ bộ nắp cống quận ${WARDS[v.w].romaji}! +30 cánh hoa.` : 'Đủ bộ nắp cống ngoài thành phố! +30 cánh hoa.'); }
    if (!d.flags['covers:mon'] && [...mons].every((m) => ALL.some((x) => x.d.pat?.[0] === m && has(x)))) { d.flags['covers:mon'] = true; n += 100; notes.push('Bạn đã gặp đủ mọi hoa văn truyền thống! +100 cánh hoa.'); }
    if (!d.flags['covers:all'] && ALL.every(has)) { d.flags['covers:all'] = true; n += 300; notes.push(`Đủ cả ${ALL.length} nắp cống! +300 cánh hoa.`); }
    if (this.here === 'tokyo') d.cityAt = [this.pos.x, this.pos.z];
    this.earn(n);
    return { gain: `Nắp thứ ${d.covers.length} trên ${ALL.length}. +${n} cánh hoa`, note: notes.join(' ') };
  }
  private openCovers(open?: string) {
    this.openSheet(() => coverBook(this.ui, this.data, { pinned: this.pin, pin: (id) => {
      const v = coverById[id], to = v.at?.region ?? 'tokyo';
      this.pin = id;
      if (to === 'tokyo') setTimeout(() => this.openMap(id));
      else if (to === this.here) this.ui.toast('Mũi tên đang chỉ tới nắp cống này.');
      else this.ui.toast(`Nắp này ở ${regionById[to].vi}. Mở bản đồ tuyến (nút 旅) để đi tàu tới đó.`, 5000);
    } }, open));
  }

  private async talk(id: string) {
    const n = this.npcs.get(id)!, data = this.data, ui = this.ui, self = this;
    this.setMode('talk');
    this.talkTo = id;
    const reward = (wrong: number) => this.earn(wrong === 0 ? 3 : 1);
    const t: Talk = {
      ...this.flags,
      say: async (l, o) => { ui.pitch = n.spec.pitch; await ui.say(n.spec.ja, l, !!o?.hideVi); },
      choose: async (p, o) => { ui.pitch = 1; reward(await ui.choose(p, o)); },
      arrange: async (p, tiles, r, hint) => { ui.pitch = 1; reward(await ui.arrange(p, tiles, r, hint)); },
      explain: (vi) => ui.explain(vi),
      stamp: async (sid) => { if (data.stamps.includes(sid)) return; data.stamps.push(sid); this.sound.stamp(); this.earn(15); await ui.stampFx(sid); },
      bow: () => { this.player.doBow(); n.av.doBow(); },
      hasStamp: this.hasStamp,
      player: data.name,
      get period() { return self.region.sky.period; },
    };
    try {
      await n.spec.talk(t);
    } catch (e) {
      if (!(e instanceof Left)) throw e;
    } finally {
      ui.endTalk();
      ui.pitch = 1;
      this.talkTo = null;
      this.setMode('play');
      this.save();
    }
    if (!data.finale && TOWN_STAMPS.every(this.hasStamp)) await this.finale();
    if (!data.flags['stamps:all'] && STAMPS.every((s) => this.hasStamp(s.id))) this.complete();
  }

  /** Đủ bốn con dấu của thị trấn: đêm xuống và pháo hoa nở trên đền. */
  private async finale() {
    if (this.here !== 'town') return;
    this.data.finale = true;
    this.save();
    this.ui.toast('Đủ 4 con dấu của thị trấn! Hãy nhìn về phía núi Phú Sĩ…', 5000);
    this.region.sky.setPeriod(3);
    this.wasNight = true;
    this.rig.yaw = 0;
    this.rig.pitch = -0.28;
    (this.region as Town).fireworks.start(30);
    await wait(9000);
    await this.hanabi();
  }
  /** Tặng từ 花火 khi pháo hoa đang nở. Đang bận xem thẻ hay sổ thì chờ xong mới tặng; lỡ mất thì đêm sau có lại. */
  private async hanabi() {
    if ('hanabi' in this.data.words) return;
    while (this.mode !== 'play') await wait(400);
    if (this.here !== 'town' || 'hanabi' in this.data.words) return;
    this.data.words.hanabi = 0;
    this.sound.discover();
    this.earn(20);
    this.setMode('card');
    await this.ui.wordCard(wordById.get('hanabi')!, 'Từ mới! +20 cánh hoa');
    this.setMode('play');
    this.ui.toast('Từ nay đêm nào cũng có pháo hoa. Hãy ra ga và đi tàu khám phá những danh thắng khác.', 6000);
  }

  /** Đủ tám con dấu của cả tuyến. */
  private complete() {
    this.data.flags['stamps:all'] = true;
    this.sound.stamp();
    this.earn(50);
    this.ui.toast('Bạn đã có đủ 8 con dấu của cả tuyến tàu! +50 cánh hoa. Tối nay hãy về Sakuramachi xem pháo hoa nhé.', 7000);
  }

  // ——— Bảng bên ———
  private openSheet(open: () => Promise<void>) {
    if (this.mode !== 'play') return;
    this.garden?.cancel(); this.placer();
    this.setMode('sheet');
    void open().then(() => { if (this.mode === 'sheet') this.setMode('play'); });
  }
  private openNotebook() {
    const hints = new Map(this.region.spots.filter((s) => s.kind === 'word').map((s) => {
      const keep = this.region.level;
      this.region.level = s.level ?? 0;
      const a = this.region.area(s.x, s.z).vi;
      this.region.level = keep;
      return [s.id, a];
    }));
    if (this.here === 'town') hints.set('hanabi', 'gom đủ 4 con dấu của thị trấn');
    this.openSheet(() => this.ui.notebook(this.here, hints, () => this.ui.review((id, ok) => {
      this.data.words[id] = clamp(this.data.words[id] + (ok ? 1 : -1), 0, 3);
      if (ok) this.earn(2); else this.save();
    })));
  }
  private openStamps() {
    this.openSheet(() => this.ui.stampBook(this.album));
  }
  private openSettings() {
    this.openSheet(() => this.ui.settings(() => {
      this.sound.music = this.data.settings.music; this.sound.voice = this.data.settings.voice;
      if (this.data.settings.graphics !== this.applied) this.applyGraphics();
      this.save();
    }, () => { wipe(); location.reload(); }));
  }

  // ——— Vườn ———
  private get inGarden() { return this.here === 'town' && inRect(GARDEN, this.pos.x, this.pos.z); }
  private openShop() { this.openSheet(() => this.ui.shop(DECOR, (d) => { this.ui.closeSheet(); this.garden?.start(d); this.placer(d); })); }

  private placer(d?: DecorItem) {
    const box = $('placer');
    box.hidden = !d;
    if (!d) return;
    box.innerHTML = `<span><span lang="ja">${ruby(d.ja)}</span> ${d.vi}</span><button class="primary" type="button" data-a="ok"><kbd>E</kbd>Đặt</button><button class="plain" type="button" data-a="turn"><kbd>R</kbd>Xoay</button><button class="plain" type="button" data-a="no"><kbd>Esc</kbd>Thôi</button>`;
    box.querySelector('[data-a=ok]')!.addEventListener('click', () => this.placeDecor());
    box.querySelector('[data-a=turn]')!.addEventListener('click', () => this.garden?.rotate());
    box.querySelector('[data-a=no]')!.addEventListener('click', () => { this.garden?.cancel(); this.placer(); });
  }
  private placeDecor() {
    const d = this.garden?.confirm();
    if (!d) { this.sound.bad(); this.ui.toast(inRect(GARDEN, this.pos.x, this.pos.z, 1) ? 'Chỗ này vướng rồi, nhích sang một chút.' : 'Hãy đặt bên trong hàng rào khu vườn.'); return; }
    this.data.petals -= d.cost;
    this.sound.stamp();
    this.sound.speak(d.ja);
    this.ui.toast(`Đã đặt ${d.vi} vào vườn.`);
    this.placer();
    this.refresh();
    this.save();
  }
  private async decorCard() {
    const d = this.garden?.nearest(this.pos);
    if (!d) return;
    const item = decorById.get(d.type)!;
    this.setMode('card');
    await this.ui.wordCard({ id: item.id, ja: item.ja, romaji: item.romaji, vi: item.vi, root: item.root, ex: { ja: '', romaji: '', vi: '' } }, '', {
      label: `Cất đi (+${item.cost} cánh hoa)`,
      run: () => { this.garden?.remove(d); this.earn(item.cost); },
    });
    this.setMode('play');
  }

  /** Cửa hậu cho việc chụp ảnh và kiểm thử, chỉ có khi chạy `npm run dev`. */
  debug = {
    draw: true, fixed: false,
    data: this.data,
    world: () => this.region,
    /** Tới thẳng một vùng, bỏ qua màn hình chính, chuyến tàu và cảnh giới thiệu. */
    visit: async (id: RegionId, period?: number) => {
      this.data.started = true; $('title').hidden = true; $('hud').hidden = false;
      this.hold = true;
      try { await this.enter(id); if (quality.post) await this.post.warm(this.region.scene, this.rig.camera); } finally { this.hold = false; }
      if (period !== undefined) this.region.sky.snap(period);
      this.refresh(); this.setMode('play');
    },
    /** Vào vùng như khi đi tàu, trả về số mili giây dựng cảnh và biên dịch shader. */
    enter: async (id: RegionId, R?: new (lite: boolean) => Region) => { const t = performance.now(); await this.enter(id, R); const a = performance.now(); if (quality.post) await this.post.warm(this.region.scene, this.rig.camera); return { build: a - t, warm: performance.now() - a, programs: this.renderer.info.programs?.length ?? 0 }; },
    /** Dựng một lớp Region bất kỳ làm sân khấu thử. */
    stage: async (R: new (lite: boolean) => Region, id: RegionId = 'town') => { await this.enter(id, R); this.refresh(); this.setMode('play'); },
    go: (x: number, z: number, yaw = 0, pitch = 0.2, dist = 6.4, level = 0) => { this.place({ x, z, yaw, level }); this.rig.pitch = pitch; this.rig.dist = dist; },
    time: (p: number) => { this.region.sky.snap(p); },
    /** Camera tự do: giống hệt một điểm ngắm. */
    look: (from: [number, number, number], at: [number, number, number], fov = 50, shadow?: number) => {
      this.view = { id: 'dev', ja: '', romaji: '', vi: '', x: 0, z: 0, best: 0, from, at, fov, shadow };
      this.setMode('view'); this.region.setMarkers(false); this.rig.open(this.view); this.rig.updateView(3, { x: 0, y: 0, zoom: 0 });
    },
    view: (id: string) => { const v = this.region.views.find((x) => x.id === id)!; this.view = v; this.setMode('view'); this.region.setMarkers(false); this.rig.open(v); this.rig.updateView(3, { x: 0, y: 0, zoom: 0 }); },
    leave: () => { this.closeView(); },
    film: (t: number) => { if (this.mode !== 'film') this.startFilm(); this.rig.updateFilm(t); },
    ride: (id: string, t: number) => { if (!this.riding) this.startRide(this.region.rides.get(id)!); this.riding!.t = t; },
    tier: (t: 0 | 1 | 2) => { quality.tier = t; this.resize(); },
    ratio: (r: number) => { this.ratio = r; this.resize(); },
    hud: (on: boolean) => { document.body.classList.toggle('scenic', !on); },
    tick: (s: number) => { for (let i = 0; i < s * 30; i++) this.update(1 / 30); },
    info: () => ({ mode: this.mode, here: this.here, level: this.region.level, pos: this.pos.toArray().map((v) => +v.toFixed(2)), near: this.near?.id, tier: quality.tier, ratio: this.ratio, calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures }),
    eye: () => this.rig.position.toArray(),
    interact: () => this.interact(),
    travel: (id: RegionId, stop?: Stop) => this.travel(id, stop), hop: (s: Stop) => this.hop(s), goal: () => this.goal(), pin: (id: string) => { this.pin = id; }, footing: (x: number, z: number) => this.footing(this.region as Tokyo, { x, z }),
    /** Điểm mũi tên đang bảo đi tới. */
    lead: (ms = 1e4) => { const g = this.goal(); return g.to ? { text: g.text, id: g.to.id, ...this.guide.next(this.pos, this.region.route(this.pos, g.to), ms) } : null; },
    walk: (x: number, z: number) => { const to = { x, z }; this.region.resolve(this.pos, to); this.pos.x = to.x; this.pos.z = to.z; this.pos.y = this.region.ground(to.x, to.z); this.region.update(1 / 30, this.pos, this.pos, this.pos); return [to.x, to.z]; },
    text: plain,
  };
}
