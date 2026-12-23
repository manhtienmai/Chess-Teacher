import { plain } from '../learning/japanese';
import type { Ambience, Cue } from '../world/region';

/**
 * Âm thanh tổng hợp hoàn toàn bằng Web Audio (không cần tải file),
 * còn giọng đọc tiếng Nhật dùng giọng có sẵn của trình duyệt.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private wet!: GainNode;
  private musicGain!: GainNode;
  private notes = new Map<number, AudioBuffer>();
  private nextNote = 0;
  private degree = 5;
  private rest = 0;
  private timer = 0;
  music = true;
  voice = true;
  night = false;
  private ja: SpeechSynthesisVoice | null = null;

  constructor() {
    if ('speechSynthesis' in window) {
      const pick = () => {
        const all = speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('ja'));
        this.ja = all.find((v) => /natural|premium|enhanced|google/i.test(v.name)) ?? all[0] ?? null;
      };
      pick();
      speechSynthesis.addEventListener?.('voiceschanged', pick);
    }
  }

  get hasJapaneseVoice() { return this.ja !== null; }

  /** Phải gọi từ một cú nhấp chuột: trình duyệt yêu cầu vậy. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try {
      this.ctx = new AudioContext();
    } catch { return; }
    const c = this.ctx;
    this.out = c.createGain(); this.out.gain.value = 0.55; this.out.connect(c.destination);
    const conv = c.createConvolver(), len = c.sampleRate * 2.2, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    conv.buffer = ir;
    this.wet = c.createGain(); this.wet.gain.value = 0.35; this.wet.connect(conv); conv.connect(this.out);
    this.musicGain = c.createGain(); this.musicGain.gain.value = 0.5; this.musicGain.connect(this.out); this.musicGain.connect(this.wet);
    this.beds();
    this.ambience(this.levels);
    this.nextNote = c.currentTime + 1;
    this.timer = window.setInterval(() => this.schedule(), 200);
    document.addEventListener('visibilitychange', () => { if (document.hidden) void c.suspend(); else void c.resume(); });
  }
  stop() { clearInterval(this.timer); }

  private levels: Ambience = { wind: 1 };
  private heard = '';
  private bed: Partial<Record<keyof Ambience, GainNode>> = {};
  /** Đổi tiếng nền theo vùng: gió, nước, phố xá, chim, côn trùng đêm. */
  ambience(a: Ambience) {
    this.levels = a; this.heard = `${a.wind},${a.water},${a.city}`;
    if (!this.ctx) return;
    const top = { wind: 0.055, water: 0.07, city: 0.075 };
    for (const k of ['wind', 'water', 'city'] as const) this.bed[k]?.gain.setTargetAtTime((a[k] ?? 0) * top[k], this.ctx.currentTime, 1.2);
  }

  private beds() {
    const c = this.ctx!, make = (key: keyof Ambience, smoothing: number, type: BiquadFilterType, hz: number, q: number, lfoHz: number, depth: number) => {
      const b = c.createBuffer(1, c.sampleRate * 5, c.sampleRate), d = b.getChannelData(0);
      let v = 0;
      for (let i = 0; i < d.length; i++) { v = v * smoothing + (Math.random() * 2 - 1) * (1 - smoothing); d[i] = v * 5; }
      for (let i = 0; i < 2000; i++) { const t = i / 2000; d[i] = d[i] * t + d[d.length - 2000 + i] * (1 - t); } // nối vòng êm
      const s = c.createBufferSource(); s.buffer = b; s.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q;
      const swell = c.createGain(); swell.gain.value = 1 - depth / 2;
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = lfoHz; lg.gain.value = depth / 2;
      lfo.connect(lg).connect(swell.gain); lfo.start();
      const g = c.createGain(); g.gain.value = 0;
      s.connect(f).connect(swell).connect(g).connect(this.out); s.start();
      this.bed[key] = g;
    };
    make('wind', 0.985, 'bandpass', 420, 0.5, 0.07, 1);
    make('water', 0.6, 'bandpass', 900, 0.4, 0.13, 0.7);
    make('city', 0.995, 'lowpass', 260, 0.3, 0.05, 0.5);
    // Chim hót và dế đêm: những tiếng rời rạc, không phải tiếng nền
    window.setInterval(() => {
      if (c.state !== 'running') return;
      const a = this.levels; if (this.heard !== `${a.wind},${a.water},${a.city}`) this.ambience(a); // vùng đổi mức tiếng nền theo chỗ đứng
      if (Math.random() < 0.16 * (this.levels.chime ?? 0)) { const hz = [1568, 1760, 2093, 2349][Math.floor(Math.random() * 4)]; this.tone(hz, 1.8, 0.018); this.tone(hz * 2.76, 0.7, 0.007); }
      if (!this.night && Math.random() < 0.3 * (this.levels.birds ?? 0)) this.chirp();
      if (this.night && Math.random() < 0.55 * (this.levels.insects ?? 0)) for (let i = 0; i < 3; i++) this.tone(4100 + Math.random() * 60, 0.06, 0.012, 'triangle', i * 0.09);
    }, 900);
  }
  /** Chim chích bụi: ホーホケキョ. */
  private chirp() {
    if (Math.random() < 0.35) { this.uguisu(); return; }
    const n = 2 + Math.floor(Math.random() * 3), hz = 2600 + Math.random() * 1200;
    for (let i = 0; i < n; i++) this.tone(hz * (1 + Math.random() * 0.15), 0.07, 0.022, 'sine', i * 0.11, 1.35);
  }

  /** Dây đàn koto theo thuật toán Karplus–Strong. */
  private pluck(midi: number): AudioBuffer {
    const hit = this.notes.get(midi);
    if (hit) return hit;
    const c = this.ctx!, hz = 440 * Math.pow(2, (midi - 69) / 12), n = Math.round(c.sampleRate / hz), len = Math.floor(c.sampleRate * 2.6);
    const b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0), ring = new Float32Array(n);
    let lp = 0;
    for (let i = 0; i < n; i++) { lp = lp * 0.45 + (Math.random() * 2 - 1) * 0.55; ring[i] = lp; }
    for (let i = 0, p = 0; i < len; i++) { const q = (p + 1) % n; d[i] = ring[p]; ring[p] = (ring[p] * 0.52 + ring[q] * 0.48) * 0.9965; p = q; }
    this.notes.set(midi, b);
    return b;
  }

  private play(midi: number, at: number, vol: number, dest: AudioNode = this.musicGain) {
    const c = this.ctx!, s = c.createBufferSource(), g = c.createGain();
    s.buffer = this.pluck(midi); g.gain.value = vol;
    s.connect(g).connect(dest); s.start(at);
  }

  /** Nhạc nền ngẫu hứng: thang âm yō ban ngày, hirajōshi ban đêm. */
  private schedule() {
    const c = this.ctx!;
    if (!this.music || c.state !== 'running') { this.nextNote = Math.max(this.nextNote, c.currentTime + 0.3); return; }
    const scale = this.night ? [0, 2, 3, 7, 8] : [0, 2, 5, 7, 9];
    const pitch = (d: number) => 50 + Math.floor(d / 5) * 12 + scale[((d % 5) + 5) % 5];
    while (this.nextNote < c.currentTime + 0.5) {
      const beat = 0.42;
      if (this.rest > 0) { this.rest--; this.nextNote += beat; continue; }
      this.degree = Math.min(13, Math.max(2, this.degree + [-2, -1, -1, 1, 1, 2, 3, -3][Math.floor(Math.random() * 8)]));
      this.play(pitch(this.degree), this.nextNote, 0.2 + Math.random() * 0.12);
      if (Math.random() < 0.22) this.play(pitch(this.degree - 5), this.nextNote + 0.03, 0.2);
      this.nextNote += beat * (Math.random() < 0.3 ? 0.5 : Math.random() < 0.35 ? 2 : 1);
      if (Math.random() < 0.14) this.rest = 2 + Math.floor(Math.random() * 5);
    }
  }

  private tone(hz: number, dur: number, vol: number, type: OscillatorType = 'sine', at = 0, slide = 1) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(hz * slide, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out); g.connect(this.wet); o.start(t); o.stop(t + dur + 0.05);
  }

  private noise(dur: number, vol: number, hz: number) {
    if (!this.ctx) return;
    const c = this.ctx, b = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.5);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; f.type = 'lowpass'; f.frequency.value = hz; g.gain.value = vol;
    s.connect(f).connect(g); g.connect(this.out); g.connect(this.wet); s.start();
  }

  discover() { if (this.ctx) [74, 79, 81, 86].forEach((m, i) => this.play(m, this.ctx!.currentTime + i * 0.075, 0.42, this.out)); }
  good() { this.tone(784, 0.16, 0.14, 'triangle'); this.tone(1175, 0.3, 0.14, 'triangle', 0.09); }
  bad() { this.tone(220, 0.22, 0.13, 'triangle', 0, 0.82); }
  tap() { this.tone(620, 0.07, 0.06, 'triangle'); }
  /** Nùi vải xoa trên giấy. */
  rub() { this.noise(0.11, 0.07, 1900 + Math.random() * 900); }
  stamp() { this.noise(0.16, 0.9, 500); this.tone(95, 0.22, 0.4, 'sine', 0, 0.6); }
  bell() { for (const [m, v] of [[1, 0.2], [2.76, 0.12], [5.4, 0.07], [8.9, 0.04]]) { this.tone(660 * m, 1.8 / m + 0.3, v); this.tone(655 * m, 1.6 / m + 0.3, v * 0.7, 'sine', 0.24); } }
  /** Đại hồng chung: tiếng trầm ngân dài. */
  bonsho() { for (const [m, v, d] of [[1, 0.42, 7], [1.51, 0.12, 4.5], [2.02, 0.16, 4], [2.74, 0.09, 2.6], [4.1, 0.05, 1.4]]) { this.tone(98 * m, d, v); this.tone(98.9 * m, d * 0.9, v * 0.5); } this.noise(0.12, 0.35, 420); }
  chime() { [659, 784, 988, 1319].forEach((f, i) => this.tone(f, 0.55, 0.1, 'sine', i * 0.16)); }
  /** Chim oanh Nhật 鶯 hót "hō-hokekyo", tiếng báo xuân. */
  uguisu(vol = 0.03) { this.tone(1500, 0.75, vol, 'sine', 0, 1.02); this.tone(2100, 0.1, vol * 1.2, 'sine', 0.8, 1.5); this.tone(3000, 0.09, vol * 1.2, 'sine', 0.92, 0.75); this.tone(2300, 0.2, vol, 'sine', 1.03, 0.7); }
  horn() { this.tone(311, 0.9, 0.09, 'sawtooth'); this.tone(392, 0.9, 0.07, 'sawtooth'); }
  splash() { this.noise(0.5, 0.25, 1400); }
  shutter() { this.noise(0.035, 0.5, 5000); setTimeout(() => this.noise(0.05, 0.35, 3500), 70); }
  /** Tiếng tàu chạy qua mối nối ray: gọi khi đang di chuyển giữa các ga. */
  rail(seconds: number) { for (let t = 0.2; t < seconds; t += 0.62) setTimeout(() => { this.noise(0.09, 0.28, 240); setTimeout(() => this.noise(0.09, 0.2, 240), 130); }, t * 1000); }
  cue(c: Cue) { ({ bell: () => this.bell(), bonsho: () => this.bonsho(), meow: () => this.meow(), train: () => this.horn(), chime: () => this.chime(), splash: () => this.splash(), horn: () => this.horn(), uguisu: () => this.uguisu(0.06) })[c](); }
  boom() { this.noise(1.1, 0.32, 260); }
  meow() { this.tone(620, 0.36, 0.1, 'sawtooth', 0, 1.35); this.tone(830, 0.3, 0.07, 'sawtooth', 0.2, 0.7); }
  step(wood: boolean) { this.noise(0.05, wood ? 0.09 : 0.05, wood ? 900 : 1500); }

  /** Đọc tiếng Nhật. Trả về false nếu máy không có giọng Nhật. */
  speak(ja: string, o: { rate?: number; pitch?: number; force?: boolean } = {}): boolean {
    if (!('speechSynthesis' in window) || (!this.voice && !o.force)) return false;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(plain(ja).replace(/¥/g, ''));
    u.lang = 'ja-JP';
    if (this.ja) u.voice = this.ja;
    u.rate = o.rate ?? 0.88;
    u.pitch = o.pitch ?? 1;
    speechSynthesis.speak(u);
    return this.ja !== null;
  }
}
