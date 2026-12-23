import { FONT } from '../world/kit';
import { WARDS, type Cover } from './data';
import { MOTIFS, type MotifId } from './motifs';
import { PATTERNS } from './patterns';
import { circle, IRON, Plate, press, pressing, type Finish } from './plate';

/*
 * Đọc bản thiết kế trong data.ts rồi vẽ ra nắp cống. Nắp nào cũng theo một khung:
 * vành men có tên quận nổi (chữ Hán ở trên, romaji ở dưới), hai lỗ móc hai bên, bốn bông hoa của quận, và vùng hình bán kính 0,79 ở giữa.
 */
export type SceneId = 'sky' | 'night' | 'dusk' | 'sea' | 'river' | 'field';
const F = 0.79, big = () => circle(0, 0, 1.2), RAD = Math.PI / 180;
/** Nửa dưới của nắp, từ đường chân trời `y` trở xuống. `bend`: độ cong của chân trời. */
const below = (y: number, bend = 0) => new Path2D(`M-1.2,${y} Q0,${y - bend} 1.2,${y} L1.2,1.2 L-1.2,1.2Z`);
const puff = (p: Plate, x: number, y: number, s: number) => p.at(x, y, s, 0, () => p.cloud([[-0.6, 0.1, 0.32], [0, -0.1, 0.46], [0.6, 0.1, 0.34], [0.2, 0.2, 0.3], [-0.25, 0.2, 0.3]], '#fbf8ef', 0.8));

const SCENE: Record<SceneId, (p: Plate, c: readonly string[]) => void> = {
  sky: (p, [a = '#a9d8ee', b = '#a9c98a']) => { p.fill(big(), a); puff(p, -0.5, -0.4, 0.17); puff(p, 0.54, -0.3, 0.14); p.shape(below(0.42, 0.12), b); for (const y of [0.56, 0.68]) p.vein(`M-.7,${y} Q0,${y - 0.06} .7,${y}`, IRON, 0.5, 0.6); },
  night: (p, [a = '#22305e']) => { p.fill(big(), a); let s = 41; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { const t = r() * 6.283, q = Math.sqrt(r()) * 0.76; p.dot(Math.sin(t) * q, Math.cos(t) * q, 0.007 + r() * 0.011, i % 4 ? '#e9e6cf' : '#8fd0e8', 0, 0.55); } },
  dusk: (p, c) => { p.fill(big(), c[c.length - 1]); for (let i = c.length - 2; i >= 0; i--) p.shape(circle(0, 0.5, 0.42 + i * 0.33), c[i], 0.5); p.shape(circle(0, 0.5, 0.2), '#fbe7b0', 0.5); },
  sea: (p, [a = '#dbeaf0', b = '#5f9fc6']) => { p.fill(big(), a); p.shape(below(0.26), b); for (let i = 0; i < 4; i++) for (let j = -4; j <= 4; j++) { const x = j * 0.24 + (i & 1 ? 0.12 : 0), y = 0.37 + i * 0.12; p.vein(`M${x - 0.08},${y} Q${x - 0.04},${y - 0.045} ${x},${y} T${x + 0.08},${y}`, '#f2f6f4', 0.75, 0.62); } },
  river: (p, [a = '#dcebee', b = '#9cbf74', w = '#7fbcd8']) => { p.fill(big(), a); p.shape(below(-0.02, 0.1), b); p.shape('M.16,-.06 C.5,.12 -.5,.22 -.36,.46 C-.28,.62 .1,.7 -.1,1.1 L1,1.1 C.7,.7 .24,.6 .16,.42 C.1,.24 .72,.14 .3,-.06Z', w); for (const [x, y] of [[-0.12, 0.4], [0.12, 0.6], [0.28, 0.12], [0.3, 0.74]]) p.vein(`M${x - 0.09},${y} Q${x - 0.045},${y - 0.05} ${x},${y} T${x + 0.09},${y}`, '#f2f6f4', 0.75, 0.62); },
  field: (p, [a = '#cfe6f0', b = '#9cc06a']) => { p.fill(big(), a); puff(p, -0.5, -0.46, 0.13); puff(p, 0.5, -0.5, 0.15); p.shape(below(0.3, 0.3), b); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 22; i++) { const x = r() * 1.5 - 0.75, y = 0.34 + r() * 0.42; p.vein(`M${x - 0.02},${y} L${x - 0.035},${y - 0.05} M${x},${y} L${x},${y - 0.06} M${x + 0.02},${y} L${x + 0.035},${y - 0.05}`, IRON, 0.4, 0.55); } },
};

/** Màu chữ trên vành: sáng trên nền tối. */
const TEXT = '#f1ead8', FACE = `$ ${FONT.display}`;
export function draw(p: Plate, v: Cover) {
  const { d } = v, w = v.w >= 0 ? WARDS[v.w] : null, ja = v.place?.[0] ?? w!.ja, en = v.place?.[1] ?? w!.romaji, flower: MotifId = v.place?.[2] ?? w!.flower;
  // Vành: gang, men, gang
  p.fill(circle(0, 0, 0.965), d.rim, 0.28); p.line(circle(0, 0, 0.965), 0.9); p.line(circle(0, 0, 0.99), 1.4, 0.92);
  p.within(circle(0, 0, F), () => {
    if (d.pat) PATTERNS[d.pat[0]].draw(p, d.pat[1], d.pat[2]); if (d.scene) SCENE[d.scene[0]](p, d.scene.slice(1) as string[]);
    if (d.ring) { const [m, n, s, r, a = 0, ...c] = d.ring; p.around(n, () => p.at(0, -r, s, 0, () => MOTIFS[m](p, ...c)), a * RAD); }
    if (d.disc) { const [r, a, ...c] = d.disc; p.line(circle(0, 0, r), 5, 0.8); p.vein(circle(0, 0, r), d.rim, 2.6, 0.5); if (a in SCENE) p.within(circle(0, 0, r - 0.02), () => SCENE[a as SceneId](p, c)); else p.fill(circle(0, 0, r - 0.02), a); }
    for (const [m, x, y, s, rot = 0, ...c] of d.put) p.at(x, y, s, rot * RAD, () => MOTIFS[m](p, ...c));
    for (const [t, x, y, h, c] of d.say ?? []) p.text(t, x, y, h, FACE, c, false);
  });
  p.line(circle(0, 0, F + 0.012), 2.6, 0.92);
  p.arc(ja, 0.88, 0.118, 0, FACE, TEXT, false, 1.24); p.arc(en.toUpperCase(), 0.88, 0.088, Math.PI, FACE, TEXT, true, 0.86);
  for (const s of [-1, 1]) { const x = s * 0.885; p.fill(circle(x, 0, 0.066), IRON, 0.85, true); p.fill(`M${x - 0.02},-.034 L${x + 0.02},-.034 L${x + 0.02},.034 L${x - 0.02},.034Z`, '#17191c', 0.05); for (const a of [-1, 1]) p.at(x * Math.cos(0.42), a * 0.885 * Math.sin(0.42), 0.058, 0, () => MOTIFS[flower](p)); }
}
/** Nắp cống hoàn chỉnh, đường kính `size` điểm ảnh. */
export function plate(v: Cover, size = 512, finish: Finish = 'enamel', ink?: string) { const p = new Plate(size); draw(p, v); return press(p, finish, ink); }
const queue: (() => boolean)[] = []; let busy = false;
/** Làm dần mỗi khung hình vài mili giây. */
function pump() { const t = performance.now(); while (queue.length && performance.now() - t < 5) if (queue[0]()) queue.shift(); if (queue.length) requestAnimationFrame(pump); else busy = false; }
/** Vẽ nắp cống mà không làm khựng game. `keep` trả về false thì bỏ dở (đã đi xa, đã đóng sổ). */
export function soft(v: Cover, size: number, finish: Finish = 'enamel', keep: () => boolean = () => true): Promise<HTMLCanvasElement | null> {
  return new Promise((ok) => { let work: ReturnType<typeof pressing> | null = null; queue.push(() => { if (!keep()) { ok(null); return true; } if (!work) { const p = new Plate(size); draw(p, v); work = pressing(p, finish); return false; } const r = work.next(); if (r.done) ok(r.value); return !!r.done; }); if (!busy) { busy = true; requestAnimationFrame(pump); } });
}
/** Tải sẵn nét chữ dùng trên vành nắp. */
export const glyphs = (list: readonly Cover[]) => document.fonts.load(`40px ${FONT.display}`, [...new Set(list.map((v) => (v.place?.[0] ?? WARDS[v.w].ja) + (v.place?.[1] ?? WARDS[v.w].romaji).toUpperCase() + '王将飛車角行金銀桂馬香歩兵').join(''))].join('')).catch(() => []);
