/** Ký hiệu furigana trong nội dung: "{駅|えき}は どこですか。" */
const RUBY = /\{([^|}]+)\|([^}]+)\}/g;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** HTML có furigana. */
export const ruby = (s: string) => esc(s).replace(RUBY, '<ruby>$1<rt>$2</rt></ruby>');
/** Chữ viết thường, dùng cho giọng đọc. */
export const plain = (s: string) => s.replace(RUBY, '$1');
/** Toàn bộ bằng kana. */
export const kana = (s: string) => s.replace(RUBY, '$2');
