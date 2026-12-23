import type { Look } from '../characters/avatar';
import type { RegionId } from '../world/regions';

export type StampId = 'eki' | 'men' | 'ike' | 'sha' | 'fuji' | 'tera' | 'tawa' | 'sumida';
export const STAMPS: { id: StampId; mark: string; vi: string; region: RegionId }[] = [
  { id: 'eki', mark: '駅', vi: 'Nhà ga', region: 'town' },
  { id: 'men', mark: '麺', vi: 'Quán mì', region: 'town' },
  { id: 'ike', mark: '池', vi: 'Ao cá chép', region: 'town' },
  { id: 'sha', mark: '社', vi: 'Đền Inari', region: 'town' },
  { id: 'fuji', mark: '富', vi: 'Hồ Kawaguchi', region: 'fuji' },
  { id: 'tera', mark: '寺', vi: 'Chùa Sakura', region: 'temple' },
  { id: 'tawa', mark: '塔', vi: 'Tháp Tokyo', region: 'tower' },
  { id: 'sumida', mark: '空', vi: 'Skytree', region: 'skytree' },
];
export const TOWN_STAMPS = STAMPS.filter((s) => s.region === 'town').map((s) => s.id);

export interface Decor { type: string; x: number; z: number; ry: number }
export type Graphics = 'auto' | 'high' | 'low';
export interface SaveData {
  name: string;
  look: Look;
  started: boolean;
  petals: number;
  /** Mức nhớ của từng từ: 0 mới gặp … 3 đã thuộc. */
  words: Record<string, number>;
  stamps: StampId[];
  flags: Record<string, boolean>;
  finale: boolean;
  decor: Decor[];
  /** Vùng đang ở và các vùng đã tới. */
  region: RegionId;
  visited: RegionId[];
  /** Các điểm ngắm cảnh đã mở, dạng "vùng:mã". */
  views: string[];
  /** Nắp cống đã lấy bản rập, theo thứ tự tìm được. */
  covers: string[];
  /** Chỗ đứng gần nhất trong thành phố Tokyo, để lần sau vào lại đúng đó. */
  cityAt: [number, number] | null;
  settings: { romaji: boolean; furigana: boolean; voice: boolean; music: boolean; graphics: Graphics };
}

const KEY = 'sakura-machi:v1', ALBUM = 'sakura-machi:album';

export const fresh = (): SaveData => ({
  name: '',
  look: { skin: '#f6d3b5', hair: 'bun', hairColor: '#2f2430', outfit: 'yukata', color: '#33549b', accent: '#e4b33e' },
  started: false,
  petals: 20,
  words: {},
  stamps: [],
  flags: {},
  finale: false,
  decor: [],
  region: 'town',
  visited: [],
  views: [],
  covers: [],
  cityAt: null,
  settings: { romaji: true, furigana: true, voice: true, music: true, graphics: 'auto' },
});

export function load(): SaveData {
  const base = fresh();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const d = JSON.parse(raw) as Partial<SaveData> & { bell?: string };
    const out = { ...base, ...d, look: { ...base.look, ...d.look }, settings: { ...base.settings, ...d.settings }, flags: { ...d.flags } };
    // Bản đầu tiên lưu trạng thái chuông đền riêng
    if (d.bell === 'asked' || d.bell === 'rung') out.flags['bell:asked'] = true;
    if (d.bell === 'rung') out.flags['bell:rung'] = true;
    if (out.started && !out.visited.length) out.visited = ['town'];
    return out;
  } catch {
    return base; // trình duyệt chặn lưu trữ hoặc dữ liệu hỏng: chơi lại từ đầu
  }
}

export function store(d: SaveData) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* chế độ riêng tư: bỏ qua */ }
}

/** Bưu ảnh: ảnh JPEG nhỏ kèm tên cảnh và tên vùng. */
export interface Postcard { src: string; vi: string; place: string }
/** Mã "vùng:điểm ngắm" → bưu ảnh. Lưu riêng để không làm nặng tiến trình. */
export type Album = Record<string, Postcard>;
export function loadAlbum(): Album {
  try { return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(ALBUM) ?? '{}') as Album).filter(([, p]) => p?.src)); } catch { return {}; }
}
export function storeAlbum(a: Album) {
  try { localStorage.setItem(ALBUM, JSON.stringify(a)); } catch { /* hết chỗ: ảnh vẫn xem được trong phiên này */ }
}

export function wipe() {
  try { localStorage.removeItem(KEY); localStorage.removeItem(ALBUM); } catch { /* như trên */ }
}
