import { plain } from '../learning/japanese';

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
    this.wind();
    this.nextNote = c.currentTime + 1;
    this.timer = window.setInterval(() => this.schedule(), 200);
    document.addEventListener('visibilitychange', () => { if (document.hidden) void c.suspend(); else void c.resume(); });
  }
  stop() { clearInterval(this.timer); }

  private wind() {
    const c = this.ctx!, b = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = b.getChannelData(0);
    let v = 0;
    for (let i = 0; i < d.length; i++) { v = v * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = v * 5; }
    const s = c.createBufferSource(); s.buffer = b; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.5;
    const g = c.createGain(); g.gain.value = 0.05;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 0.03;
    lfo.connect(lg).connect(g.gain); lfo.start();
    s.connect(f).connect(g).connect(this.out); s.start();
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
  stamp() { this.noise(0.16, 0.9, 500); this.tone(95, 0.22, 0.4, 'sine', 0, 0.6); }
  bell() { for (const [m, v] of [[1, 0.2], [2.76, 0.12], [5.4, 0.07], [8.9, 0.04]]) { this.tone(660 * m, 1.8 / m + 0.3, v); this.tone(655 * m, 1.6 / m + 0.3, v * 0.7, 'sine', 0.24); } }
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
