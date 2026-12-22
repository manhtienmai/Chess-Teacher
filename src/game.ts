import * as THREE from 'three';
import { Avatar, type HairStyle, type Look, type Outfit } from './characters/avatar';
import { Sound } from './core/audio';
import { Input } from './core/input';
import { clamp, damp, lerp, turn } from './core/math';
import { STAMPS, load, store, wipe, type SaveData } from './core/save';
import { NPCS, type NpcSpec, type Talk } from './learning/dialogues';
import { ruby } from './learning/japanese';
import { WORDS, wordById } from './learning/words';
import { $, Left, UI } from './ui/ui';
import { DECOR, Garden, decorById, type DecorItem } from './world/garden';
import { BRIDGE, GARDEN, SPAWN, areaAt, groundAt, inRect, onBridge } from './world/layout';
import { PERIODS } from './world/sky';
import { World, type Spot } from './world/world';

const NPC_LOOKS: Record<string, { x: number; z: number; face: number; look: Look }> = {
  hana: { x: 2.3, z: 46.6, face: 0, look: { skin: '#f9dcc4', hair: 'bun', hairColor: '#3a2420', outfit: 'yukata', color: '#f08fa9', accent: '#8b3f75' } },
  kenji: { x: -3.1, z: 37.0, face: Math.PI / 2, look: { skin: '#e8bd96', hair: 'short', hairColor: '#231d22', outfit: 'hoodie', color: '#26355f', accent: '#3a3a44', hat: 'hachimaki', apron: '#f4efe4', scale: 1.1 } },
  sora: { x: 20.2, z: 2.4, face: -1.2, look: { skin: '#f3cba5', hair: 'short', hairColor: '#3a2a22', outfit: 'hoodie', color: '#57b3a5', accent: '#4a5f94', hat: 'cap', scale: 0.8 } },
  kannushi: { x: 3.0, z: -49.6, face: 0.3, look: { skin: '#ecc8a6', hair: 'short', hairColor: '#e9e6e0', outfit: 'hakama', color: '#fbf8f0', accent: '#7fb0c9', hat: 'eboshi', beard: true, scale: 1.05 } },
};

const CHOICES = {
  skin: ['#fbe0cb', '#f6d3b5', '#e3b48c', '#b98057', '#7d5238'],
  hairColor: ['#2f2430', '#5a3825', '#a8642f', '#e2b661', '#d9778f', '#5f7fb8'],
  color: ['#33549b', '#d2503f', '#3f8f74', '#f0a7bb', '#7657a5', '#f1ede2'],
  accent: ['#e4b33e', '#c43f58', '#2d3346', '#f3efe6', '#5fae9c'],
  hair: [['bun', 'Búi'], ['bob', 'Ngắn'], ['long', 'Dài'], ['short', 'Cộc']] as [HairStyle, string][],
  outfit: [['yukata', 'Yukata'], ['hakama', 'Hakama'], ['hoodie', 'Hoodie']] as [Outfit, string][],
};

type Mode = 'title' | 'play' | 'talk' | 'card' | 'sheet';

export class Game {
  private data: SaveData = load();
  private sound = new Sound();
  private ui = new UI(this.data, this.sound);
  private renderer: THREE.WebGLRenderer;
  private camera = new THREE.PerspectiveCamera(52, 1, 0.1, 1600);
  private world: World;
  private garden: Garden;
  private player: Avatar;
  private pos = new THREE.Vector3(SPAWN.x, 0, SPAWN.z);
  private vy = 0;
  private npcs = new Map<string, { spec: NpcSpec; av: Avatar; pos: THREE.Vector3; face: number }>();
  private input: Input;
  private mode: Mode = 'title';
  private yaw = 0;
  private pitch = 0.2;
  private dist = 6.4;
  private camPos = new THREE.Vector3();
  private camAt = new THREE.Vector3();
  private talkTo: string | null = null;
  private near: Spot | null = null;
  private areaId = '';
  private stepAcc = 0;
  private last = 0;
  private slow = 0;
  private ratio: number;
  private wasNight = false;

  constructor() {
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('view'), antialias: true, powerPreference: 'high-performance' });
    this.ratio = Math.min(devicePixelRatio, coarse ? 1.6 : 2);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.world = new World(coarse);
    this.garden = new Garden(this.world, this.data.decor);
    this.player = new Avatar(this.data.look);
    this.world.scene.add(this.player.root);
    for (const spec of NPCS) {
      const c = NPC_LOOKS[spec.id], av = new Avatar(c.look), p = new THREE.Vector3(c.x, groundAt(c.x, c.z), c.z);
      av.root.position.copy(p);
      av.facing = c.face;
      this.world.scene.add(av.root);
      this.world.addPost(c.x, c.z, 0.35);
      this.world.spots.push({ id: spec.id, kind: 'npc', x: c.x, z: c.z, y: p.y + 1.95 * (c.look.scale ?? 1), r: 2.9 });
      this.npcs.set(spec.id, { spec, av, pos: p, face: c.face });
    }
    this.input = new Input($('view'), $('stick'), $('knob'));
    this.input.onKey = (k) => this.key(k);
    this.world.fireworks.onBoom = () => this.sound.boom();
    addEventListener('resize', () => this.resize());
    this.resize();
    this.bindHud();
    this.buildCreator();
    this.refresh();
    this.enterTitle();
  }

  // ——— Vòng lặp ———
  run() {
    this.last = performance.now();
    this.renderer.setAnimationLoop((now) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.adapt((now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      if (this.debug.draw) this.renderer.render(this.world.scene, this.camera);
    });
  }

  /** Máy yếu: giảm dần độ phân giải, sau cùng mới tắt bóng đổ. */
  private adapt(raw: number) {
    if (document.hidden || raw > 0.5) return;
    this.slow = clamp(this.slow + (raw > 0.03 ? 1 : -0.6), 0, 90);
    if (this.slow < 90) return;
    this.slow = 0;
    if (this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.35); this.resize(); } else if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.enabled = false;
      this.world.sky.sun.castShadow = false;
      this.world.scene.traverse((o) => { if (o instanceof THREE.Mesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m: THREE.Material) => (m.needsUpdate = true)); });
    }
  }

  private resize() {
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.fov = innerWidth < innerHeight ? 62 : 52;
    this.camera.updateProjectionMatrix();
  }

  private update(dt: number) {
    const w = this.world, free = this.mode === 'play';
    w.sky.paused = !free;
    this.input.poll();
    this.movePlayer(dt, free);
    w.update(dt, this.pos);
    this.garden.update(this.pos, this.player.facing);
    for (const n of this.npcs.values()) {
      const d = Math.hypot(this.pos.x - n.pos.x, this.pos.z - n.pos.z);
      n.av.update(dt, 0, d < 7 && this.mode !== 'title' ? Math.atan2(this.pos.x - n.pos.x, this.pos.z - n.pos.z) : n.face);
    }
    this.moveCamera(dt);
    if (this.mode !== 'title') this.hud();
    const night = w.sky.period === 3;
    this.sound.night = w.sky.period >= 2;
    if (night && !this.wasNight && this.data.finale && this.mode !== 'title') w.fireworks.start(16);
    this.wasNight = night;
  }

  private movePlayer(dt: number, free: boolean) {
    const m = free ? this.input.move : { x: 0, y: 0 }, amount = Math.hypot(m.x, m.y);
    const speed = amount * (this.input.run ? 7.2 : 3.7);
    let heading: number | undefined;
    if (amount > 0.05) {
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      const dx = m.x * c - m.y * s, dz = -m.x * s - m.y * c;
      const to = new THREE.Vector3(this.pos.x + (dx / amount) * speed * dt, 0, this.pos.z + (dz / amount) * speed * dt);
      this.world.resolve(this.pos, to);
      this.pos.x = to.x; this.pos.z = to.z;
      heading = Math.atan2(dx, dz);
      this.yaw -= m.x * dt * 0.75;
      this.stepAcc += speed * dt;
      if (this.stepAcc > 1.5 && this.player.air < 0.05) { this.stepAcc = 0; this.sound.step(onBridge(this.pos.x, this.pos.z)); }
      if (this.data.started) $('keys').classList.add('gone');
    }
    if (this.talkTo) { const n = this.npcs.get(this.talkTo)!; heading = Math.atan2(n.pos.x - this.pos.x, n.pos.z - this.pos.z); }
    const g = groundAt(this.pos.x, this.pos.z);
    this.vy -= 17 * dt;
    this.player.air = Math.max(0, this.player.air + this.vy * dt);
    if (this.player.air === 0) this.vy = 0;
    this.pos.y = lerp(this.pos.y, g, damp(16, dt));
    this.player.root.position.set(this.pos.x, this.pos.y + this.player.air, this.pos.z);
    this.player.update(dt, speed, heading);
  }

  private moveCamera(dt: number) {
    const look = this.input.takeLook();
    const at = new THREE.Vector3(), from = new THREE.Vector3();
    const wide = innerWidth > 760 && innerWidth > innerHeight;
    if (this.mode === 'title') {
      this.player.facing += look.x * 0.01;
      // Nhân vật đứng trước phố và núi Phú Sĩ, lệch khỏi bảng tạo nhân vật
      const side = wide ? clamp(1.15 * this.camera.aspect * 0.5, 0.6, 1.5) : 0;
      from.set(this.pos.x - side * 0.9, this.pos.y + 1.3, this.pos.z + (wide ? 4.3 : 5.6));
      at.set(this.pos.x - side * 1.05, this.pos.y + (wide ? 1.42 : 0.28), this.pos.z);
    } else if (this.talkTo) {
      const n = this.npcs.get(this.talkTo)!, mx = (this.pos.x + n.pos.x) / 2, mz = (this.pos.z + n.pos.z) / 2;
      const a = Math.atan2(this.pos.x - n.pos.x, this.pos.z - n.pos.z);
      const y = (this.pos.y + n.pos.y) / 2, d = wide ? 4.0 : 5.0;
      // Chọn phía ít bị nhà che hơn
      const org = new THREE.Vector3(mx, y + 1.3, mz);
      const rooms = [0.95, -0.95].map((o) => { const dir = new THREE.Vector3(Math.sin(a + o), 0.12, Math.cos(a + o)); return { dir, room: this.world.cameraRoom(org, dir, d) }; });
      const best = rooms[1].room > rooms[0].room + 0.4 ? rooms[1] : rooms[0];
      from.copy(org).addScaledVector(best.dir, best.room);
      at.set(mx, y + (wide ? 0.72 : 0.25), mz);
      this.yaw = turn(this.yaw, Math.atan2(best.dir.x, best.dir.z), damp(3, dt));
    } else {
      this.yaw -= look.x * 0.0052;
      this.pitch = clamp(this.pitch + look.y * 0.004, -0.6, 1.15);
      this.dist = clamp(this.dist + look.zoom, 2.6, 13);
      at.set(this.pos.x, this.pos.y + 1.45, this.pos.z);
      const c = Math.cos(this.pitch), dir = new THREE.Vector3(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c);
      from.copy(at).addScaledVector(dir, this.world.cameraRoom(at, dir, this.dist));
      from.y = Math.max(from.y, groundAt(from.x, from.z) + 0.35);
      if (this.pitch < 0) at.y -= this.pitch * this.dist * 1.1; // camera đã chạm đất: ngước nhìn trời thay vì hạ thấp thêm
    }
    const k = damp(this.mode === 'play' ? 14 : 3.6, dt);
    if (this.camPos.lengthSq() === 0) { this.camPos.copy(from); this.camAt.copy(at); }
    this.camPos.lerp(from, k);
    this.camAt.lerp(at, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camAt);
  }

  // ——— Màn hình chính ———
  private enterTitle() {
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
    $('creator').addEventListener('submit', (e) => { e.preventDefault(); this.start(); });
  }

  private start() {
    this.data.name = $<HTMLInputElement>('f-name').value.trim() || this.data.name || 'Tabi';
    const first = !this.data.started;
    this.data.started = true;
    this.save();
    this.sound.music = this.data.settings.music;
    this.sound.voice = this.data.settings.voice;
    this.sound.start();
    (document.activeElement as HTMLElement | null)?.blur();
    $('title').hidden = true;
    $('hud').hidden = false;
    this.player.doWave();
    this.mode = 'play';
    this.wasNight = this.world.sky.period === 3;
    if (first) this.ui.toast('Hana đang đợi bạn trước nhà ga. Đi theo mũi tên nhé.', 5000);
  }

  // ——— HUD ———
  private bindHud() {
    $('btn-time').addEventListener('click', () => this.nextTime());
    $('btn-words').addEventListener('click', () => this.openNotebook());
    $('btn-stamps').addEventListener('click', () => this.openSheet(() => this.ui.stampBook()));
    $('btn-settings').addEventListener('click', () => this.openSettings());
    $('btn-jump').addEventListener('click', () => this.jump());
    $('quest').addEventListener('click', () => this.openSheet(() => this.ui.stampBook()));
    $('label').addEventListener('click', () => void this.interact());
    $('btn-garden').addEventListener('click', () => this.openShop());
  }

  private key(code: string) {
    if (this.mode === 'title') return;
    if (code === 'Escape') {
      if (this.garden.placing) { this.garden.cancel(); this.placer(); return; }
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
    else if (code === 'KeyR') this.garden.rotate();
    else if (code === 'KeyG') { if (this.inGarden) this.openShop(); }
    else if (code === 'KeyT') this.nextTime();
    else if (code === 'KeyB') this.openNotebook();
    else if (code === 'KeyM') this.openSheet(() => this.ui.stampBook());
    else if (code === 'KeyO') this.openSettings();
  }

  private jump() { if (this.mode === 'play' && this.player.air === 0) { this.vy = 6; this.player.air = 0.01; } }

  private nextTime() {
    const p = (this.world.sky.period + 1) % 4;
    this.world.sky.setPeriod(p);
    const n = PERIODS[p];
    this.ui.toast(`${n.ja} (${n.kana}, ${n.romaji}): ${n.vi}`);
    this.sound.speak(n.ja);
    this.refresh();
  }

  private shownPeriod = -1;
  /** Vẽ lại các con số trên HUD. Gọi khi dữ liệu đổi. */
  private refresh() {
    $('petals').querySelector('b')!.textContent = String(this.data.petals);
    $('btn-words').querySelector('small')!.textContent = `${Object.keys(this.data.words).length}/${WORDS.length} từ`;
    $('btn-stamps').querySelector('small')!.textContent = `${this.data.stamps.length}/4 dấu`;
    this.world.setUndiscovered(WORDS.filter((w) => !(w.id in this.data.words)).map((w) => w.id));
  }

  private goal(): { text: string; x?: number; z?: number } {
    if (this.data.stamps.includes('ike') && this.data.stamps.includes('men') && !this.data.stamps.includes('sha') && this.data.bell !== 'none')
      return this.data.bell === 'asked' ? { text: 'Làm theo lời thầy: 鈴を鳴らしてください' } : { text: 'Quay lại gặp thầy coi đền', x: 3, z: -49.6 };
    const next = STAMPS.find((s) => !this.data.stamps.includes(s.id));
    if (next) {
      const n = this.npcs.get(next.npc)!;
      return { text: { hana: 'Gặp Hana trước nhà ga', kenji: 'Gọi món ở quán ラーメン', sora: 'Tìm cậu bé Sora bên ao', kannushi: 'Viếng ngôi đền trên đồi' }[next.npc]!, x: n.pos.x, z: n.pos.z };
    }
    if (!this.data.decor.length) return { text: 'Trang trí khu vườn của bạn', x: (GARDEN.x0 + GARDEN.x1) / 2, z: GARDEN.z0 };
    const left = this.world.spots.filter((s) => s.kind === 'word' && !(s.id in this.data.words));
    if (!left.length) return { text: 'Bạn đã khám phá hết thị trấn' };
    left.sort((a, b) => Math.hypot(a.x - this.pos.x, a.z - this.pos.z) - Math.hypot(b.x - this.pos.x, b.z - this.pos.z));
    return { text: 'Từ mới gần nhất', x: left[0].x, z: left[0].z };
  }

  private hud() {
    const a = areaAt(this.pos.x, this.pos.z);
    if (a.id !== this.areaId) {
      this.areaId = a.id;
      $('where-ja').textContent = a.ja; $('where-romaji').textContent = `${a.kana} · ${a.romaji}`; $('where-vi').textContent = a.vi;
      $('where').classList.remove('swap'); void $('where').offsetWidth; $('where').classList.add('swap');
    }
    const p = this.world.sky.period;
    if (p !== this.shownPeriod) { this.shownPeriod = p; $('btn-time').querySelector('b')!.textContent = PERIODS[p].ja; $('btn-time').querySelector('small')!.textContent = PERIODS[p].vi; }

    const g = this.goal();
    if ($('quest-text').textContent !== g.text) $('quest-text').textContent = g.text;
    if (g.x !== undefined) {
      const dx = g.x - this.pos.x, dz = g.z! - this.pos.z, ang = Math.atan2(dx, -dz) + this.yaw;
      $('quest-arrow').style.transform = `rotate(${ang}rad)`;
      const t = `${Math.round(Math.hypot(dx, dz))} m`;
      if ($('quest-dist').textContent !== t) $('quest-dist').textContent = t;
      $('quest-arrow').style.display = '';
    } else { $('quest-dist').textContent = ''; $('quest-arrow').style.display = 'none'; }

    // Nhãn nổi trên vật ở gần
    const free = this.mode === 'play' && !this.garden.placing;
    $('btn-garden').hidden = !(free && this.inGarden);
    const decor = free ? this.garden.nearest(this.pos) : null;
    let spot = free ? this.world.nearest(this.pos) : null;
    if (decor && (!spot || spot.kind === 'garden')) spot = { id: `decor:${decor.type}`, kind: 'garden', x: decor.x, y: 1.9, z: decor.z, r: 1.7 };
    const el = $('label');
    if (spot?.id !== this.near?.id || !!spot === el.hidden) {
      el.hidden = !spot;
      if (spot) el.innerHTML = this.labelFor(spot);
    }
    this.near = spot;
    if (spot) {
      const v = new THREE.Vector3(spot.x, spot.y + 0.15, spot.z).project(this.camera), w = el.offsetWidth, h = el.offsetHeight;
      const behind = v.z > 1;
      const x = clamp(((v.x * (behind ? -1 : 1) + 1) / 2) * innerWidth, w / 2 + 12, innerWidth - w / 2 - 12);
      const y = clamp(((1 - v.y) / 2) * innerHeight, h + 90, innerHeight - 90);
      el.style.transform = `translate(${x - w / 2}px, ${y - h - 10}px)`;
    }
  }

  private labelFor(s: Spot): string {
    const key = '<kbd>E</kbd>';
    if (s.kind === 'npc') { const n = this.npcs.get(s.id)!.spec; return `<span lang="ja">${ruby(n.ja)}</span><small>${key}Trò chuyện</small>`; }
    if (s.id === 'garden') return `<span lang="ja">わたしの庭</span><small>${key}Trang trí vườn</small>`;
    if (s.id.startsWith('decor:')) return `<span lang="ja">${ruby(decorById.get(s.id.slice(6))!.ja)}</span><small>${key}Xem hoặc cất đi</small>`;
    return s.id in this.data.words ? `<span lang="ja">${ruby(wordById.get(s.id)!.ja)}</span><small>${key}Nghe lại</small>` : `？<small>${key}Đây là gì?</small>`;
  }

  private setMode(m: Mode) { this.mode = m; document.body.classList.toggle('busy', m !== 'play'); }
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
    if (this.garden.placing) { this.placeDecor(); return; }
    const s = this.near;
    if (!s) return;
    if (s.kind === 'npc') { await this.talk(s.id); return; }
    if (s.id === 'garden') { this.openShop(); return; }
    if (s.id.startsWith('decor:')) { await this.decorCard(); return; }
    await this.inspect(s);
  }

  private async inspect(s: Spot) {
    const w = wordById.get(s.id)!, isNew = !(s.id in this.data.words);
    if (s.id === 'suzu') { this.world.ringBell(); this.sound.bell(); }
    if (s.id === 'neko') this.sound.meow();
    let gain = '';
    if (isNew) { this.data.words[s.id] = 0; this.sound.discover(); this.earn(5); gain = 'Từ mới! +5 cánh hoa'; }
    this.setMode('card');
    this.ui.pitch = 1;
    await this.ui.wordCard(w, gain);
    this.setMode('play');
    if (this.data.bell === 'asked' && this.pos.z < -38) {
      if (s.id === 'suzu') { this.data.bell = 'rung'; this.save(); this.player.doBow(); this.ui.toast('Bạn đã hiểu lời thầy! Quay lại gặp thầy nhé.', 4000); } else this.ui.toast(`Thầy nhờ 鈴, còn đây là ${w.vi}. Thử tìm vật khác xem.`, 3600);
    }
  }

  private async talk(id: string) {
    const n = this.npcs.get(id)!, data = this.data, ui = this.ui;
    this.setMode('talk');
    this.talkTo = id;
    const reward = (wrong: number) => this.earn(wrong === 0 ? 3 : 1);
    const say = async (l: { ja: string; romaji: string; vi: string }, o?: { hideVi?: boolean }) => { ui.pitch = n.spec.pitch; await ui.say(n.spec.ja, l, !!o?.hideVi); };
    const self = this;
    const t: Talk = {
      say,
      choose: async (p, o) => { ui.pitch = 1; reward(await ui.choose(p, o)); },
      arrange: async (p, tiles, r) => { ui.pitch = 1; reward(await ui.arrange(p, tiles, r)); },
      explain: (vi) => ui.explain(vi),
      stamp: async (sid) => { if (data.stamps.includes(sid)) return; data.stamps.push(sid); this.sound.stamp(); this.earn(15); await ui.stampFx(sid); },
      bow: () => { this.player.doBow(); n.av.doBow(); },
      hasStamp: (sid) => data.stamps.includes(sid),
      player: data.name,
      get period() { return self.world.sky.period; },
      koi: this.world.koiCount,
      get bell() { return data.bell; },
      set bell(v) { data.bell = v; self.save(); },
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
    if (data.stamps.length === 4 && !data.finale) await this.finale();
  }

  /** Đủ bốn con dấu: đêm xuống và pháo hoa nở trên đền. */
  private async finale() {
    this.data.finale = true;
    this.save();
    this.ui.toast('Đủ 4 con dấu! Hãy nhìn về phía núi Phú Sĩ…', 5000);
    this.world.sky.setPeriod(3);
    this.wasNight = true;
    this.yaw = turn(this.yaw, 0, 1);
    this.pitch = -0.28;
    this.world.fireworks.start(30);
    await new Promise((r) => setTimeout(r, 9000));
    if (this.mode !== 'play') return;
    if (!('hanabi' in this.data.words)) {
      this.data.words.hanabi = 0;
      this.sound.discover();
      this.earn(20);
      this.setMode('card');
      await this.ui.wordCard(wordById.get('hanabi')!, 'Từ mới! +20 cánh hoa');
      this.setMode('play');
      this.ui.toast('Từ nay đêm nào cũng có pháo hoa. Khu vườn của bạn đang chờ được trang trí.', 6000);
    }
  }

  // ——— Bảng bên ———
  private openSheet(open: () => Promise<void>) {
    if (this.mode !== 'play') return;
    this.garden.cancel(); this.placer();
    this.setMode('sheet');
    void open().then(() => this.setMode('play'));
  }
  private openNotebook() {
    const hints = new Map(this.world.spots.filter((s) => s.kind === 'word').map((s) => [s.id, areaAt(s.x, s.z).vi]));
    this.openSheet(() => this.ui.notebook(hints, () => this.ui.review((id, ok) => {
      this.data.words[id] = clamp(this.data.words[id] + (ok ? 1 : -1), 0, 3);
      if (ok) this.earn(2); else this.save();
    })));
  }
  private openSettings() {
    this.openSheet(() => this.ui.settings(() => { this.sound.music = this.data.settings.music; this.sound.voice = this.data.settings.voice; this.save(); }, () => { wipe(); location.reload(); }));
  }

  // ——— Vườn ———
  private get inGarden() { return inRect(GARDEN, this.pos.x, this.pos.z); }
  private openShop() { this.openSheet(() => this.ui.shop(DECOR, (d) => { this.ui.closeSheet(); this.garden.start(d); this.placer(d); })); }

  private placer(d?: DecorItem) {
    const box = $('placer');
    box.hidden = !d;
    if (!d) return;
    box.innerHTML = `<span><span lang="ja">${ruby(d.ja)}</span> ${d.vi}</span><button class="primary" type="button" data-a="ok">Đặt (E)</button><button class="plain" type="button" data-a="turn">Xoay (R)</button><button class="plain" type="button" data-a="no">Thôi (Esc)</button>`;
    box.querySelector('[data-a=ok]')!.addEventListener('click', () => this.placeDecor());
    box.querySelector('[data-a=turn]')!.addEventListener('click', () => this.garden.rotate());
    box.querySelector('[data-a=no]')!.addEventListener('click', () => { this.garden.cancel(); this.placer(); });
  }
  private placeDecor() {
    const d = this.garden.confirm();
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
    const d = this.garden.nearest(this.pos);
    if (!d) return;
    const item = decorById.get(d.type)!;
    this.setMode('card');
    await this.ui.wordCard({ id: item.id, ja: item.ja, romaji: item.romaji, vi: item.vi, root: item.root, ex: { ja: '', romaji: '', vi: '' } }, '', {
      label: `Cất đi (+${item.cost} cánh hoa)`,
      run: () => { this.garden.remove(d); this.earn(item.cost); },
    });
    this.setMode('play');
  }

  /** Cửa hậu cho việc chụp ảnh và kiểm thử, chỉ có khi chạy `npm run dev`. */
  debug = {
    draw: true,
    go: (x: number, z: number, yaw = 0, pitch = 0.2, dist = 6.4) => { this.pos.set(x, groundAt(x, z), z); this.yaw = yaw; this.pitch = pitch; this.dist = dist; this.camPos.set(0, 0, 0); },
    data: this.data,
    time: (p: number) => { this.world.sky.setPeriod(p); },
    info: () => ({ ...this.renderer.info.render, ratio: this.ratio, mode: this.mode, pos: this.pos.toArray(), near: this.near?.id, bridge: BRIDGE.z }),
    tick: (s: number) => { for (let i = 0; i < s * 30; i++) this.update(1 / 30); },
    world: () => this.world,
    interact: () => this.interact(),
  };
}
