import type { StampId } from '../core/save';

export interface Word {
  id: string;
  /** Có ký hiệu furigana. */
  ja: string;
  romaji: string;
  vi: string;
  /** Âm Hán Việt, hoặc nguồn gốc nếu là từ mượn katakana. */
  root: string;
  ex: { ja: string; romaji: string; vi: string };
  note?: string;
}

export interface Line { ja: string; romaji: string; vi: string }
export interface Option extends Line {
  ok?: boolean;
  /** Giải thích khi chọn sai. */
  why?: string;
}

/** Cờ ghi nhớ tiến triển câu chuyện, lưu cùng tiến trình chơi. */
export interface Flags { flag(key: string): boolean; setFlag(key: string, on?: boolean): void }

/** Những gì kịch bản hội thoại được phép làm. Game cài đặt giao diện này. */
export interface Talk extends Flags {
  say(line: Line, o?: { hideVi?: boolean }): Promise<void>;
  /** Hỏi đến khi trả lời đúng. Mỗi lựa chọn sai nên có `why`. */
  choose(prompt: string, options: Option[]): Promise<void>;
  /** Xếp các mảnh thành câu. `tiles` khai báo theo đúng thứ tự đáp án. */
  arrange(prompt: string, tiles: Line[], result: Line, hint?: string): Promise<void>;
  /** Lời dẫn bằng tiếng Việt. */
  explain(vi: string): Promise<void>;
  stamp(id: StampId): Promise<void>;
  /** Cả hai cùng cúi chào. */
  bow(): void;
  hasStamp(id: StampId): boolean;
  readonly player: string;
  /** 0 sáng, 1 trưa, 2 chiều tà, 3 đêm. */
  readonly period: number;
}

export interface NpcSpec {
  id: string; ja: string; vi: string; pitch: number;
  /** Con dấu người này giữ. */
  stamp?: StampId;
  /** Lời nhắc nhiệm vụ trên HUD. */
  goal?: string;
  talk: (t: Talk) => Promise<void>;
}

/** Phần nội dung học của một vùng. */
export interface RegionContent {
  words: Word[];
  npcs: NpcSpec[];
  /** Chạy sau khi người chơi đóng thẻ của một từ. Trả về lời nhắn nếu có. */
  afterInspect?: (word: Word, t: Flags) => string | null;
  /** Chạy khi người chơi vừa qua một cửa hay thang máy. */
  afterGate?: (gate: string, t: Flags) => void;
  /** Ghi đè nhiệm vụ đang hiển thị. */
  goal?: (t: Flags & { hasStamp(id: StampId): boolean }) => { text: string; npc?: string; /** Mã một điểm tương tác bất kỳ của vùng (từ, thang máy, thuyền, điểm ngắm). */ spot?: string } | null;
}
