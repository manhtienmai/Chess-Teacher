import type { Look } from '../characters/avatar';

export type StampId = 'eki' | 'men' | 'ike' | 'sha';
export const STAMPS: { id: StampId; mark: string; vi: string; npc: string }[] = [
  { id: 'eki', mark: '駅', vi: 'Nhà ga', npc: 'hana' },
  { id: 'men', mark: '麺', vi: 'Quán mì', npc: 'kenji' },
  { id: 'ike', mark: '池', vi: 'Ao cá chép', npc: 'sora' },
  { id: 'sha', mark: '社', vi: 'Đền Inari', npc: 'kannushi' },
];

export interface Decor { type: string; x: number; z: number; ry: number }
export interface SaveData {
  name: string;
  look: Look;
  started: boolean;
  petals: number;
  /** Mức nhớ của từng từ: 0 mới gặp … 3 đã thuộc. */
  words: Record<string, number>;
  stamps: StampId[];
  bell: 'none' | 'asked' | 'rung';
  finale: boolean;
  decor: Decor[];
  settings: { romaji: boolean; furigana: boolean; voice: boolean; music: boolean };
}

const KEY = 'sakura-machi:v1';

export const fresh = (): SaveData => ({
  name: '',
  look: { skin: '#f6d3b5', hair: 'bun', hairColor: '#2f2430', outfit: 'yukata', color: '#33549b', accent: '#e4b33e' },
  started: false,
  petals: 20,
  words: {},
  stamps: [],
  bell: 'none',
  finale: false,
  decor: [],
  settings: { romaji: true, furigana: true, voice: true, music: true },
});

export function load(): SaveData {
  const base = fresh();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const d = JSON.parse(raw) as Partial<SaveData>;
    return { ...base, ...d, look: { ...base.look, ...d.look }, settings: { ...base.settings, ...d.settings } };
  } catch {
    return base; // trình duyệt chặn lưu trữ hoặc dữ liệu hỏng: chơi lại từ đầu
  }
}

export function store(d: SaveData) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* chế độ riêng tư: bỏ qua */ }
}

export function wipe() {
  try { localStorage.removeItem(KEY); } catch { /* như trên */ }
}
