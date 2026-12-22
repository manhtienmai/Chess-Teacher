import type { Line, Talk } from './types';

export const GREET: Line[] = [
  { ja: 'おはようございます。', romaji: 'Ohayō gozaimasu.', vi: 'Chào buổi sáng ạ.' },
  { ja: 'こんにちは。', romaji: 'Konnichiwa.', vi: 'Xin chào (ban ngày).' },
  { ja: 'こんばんは。', romaji: 'Konbanwa.', vi: 'Chào buổi tối.' },
];
const SKY = ['Đang là buổi sáng', 'Mặt trời đã lên đỉnh đầu', 'Trời sắp tối, đèn đã lên', 'Trời đã tối'];
const WHY = ['おはようございます chỉ dùng buổi sáng.', 'こんにちは dùng ban ngày, khi trời còn sáng.', 'こんばんは dùng khi trời bắt đầu tối.'];

/** Câu chào đúng với giờ hiện tại trong game. */
export const greeting = (t: Talk): Line => GREET[Math.min(t.period, 2)];

/** Chào hỏi theo giờ trong game: cảnh vật chính là gợi ý. */
export async function greet(t: Talk, who: string) {
  const right = Math.min(t.period, 2);
  await t.choose(`${SKY[t.period]}. Bạn chào ${who} thế nào?`, GREET.map((g, i) => ({ ...g, ok: i === right, why: `${WHY[i]} Nhìn lên bầu trời thử xem.` })));
  t.bow();
  await t.say(GREET[right]);
}
