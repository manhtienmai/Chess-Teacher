import type { StampId } from '../core/save';

export interface Line { ja: string; romaji: string; vi: string }
export interface Option extends Line {
  ok?: boolean;
  /** Giải thích khi chọn sai. */
  why?: string;
}

/** Những gì kịch bản hội thoại được phép làm. Game cài đặt giao diện này. */
export interface Talk {
  say(line: Line, o?: { hideVi?: boolean }): Promise<void>;
  /** Hỏi đến khi trả lời đúng. */
  choose(prompt: string, options: Option[]): Promise<void>;
  /** Xếp các mảnh thành câu. */
  arrange(prompt: string, tiles: Line[], result: Line): Promise<void>;
  explain(vi: string): Promise<void>;
  stamp(id: StampId): Promise<void>;
  bow(): void;
  hasStamp(id: StampId): boolean;
  readonly player: string;
  /** 0 sáng, 1 trưa, 2 chiều tà, 3 đêm. */
  readonly period: number;
  readonly koi: number;
  /** Thầy coi đền đã nhờ rung chuông chưa, và đã rung chưa. */
  bell: 'none' | 'asked' | 'rung';
}

export interface NpcSpec { id: string; ja: string; vi: string; pitch: number; talk: (t: Talk) => Promise<void> }

const GREET: Line[] = [
  { ja: 'おはようございます。', romaji: 'Ohayō gozaimasu.', vi: 'Chào buổi sáng ạ.' },
  { ja: 'こんにちは。', romaji: 'Konnichiwa.', vi: 'Xin chào (ban ngày).' },
  { ja: 'こんばんは。', romaji: 'Konbanwa.', vi: 'Chào buổi tối.' },
];
const greetIndex = (period: number) => Math.min(period, 2);
const SKY = ['Trời đang buổi sáng', 'Mặt trời đang đứng bóng', 'Mặt trời sắp lặn', 'Trời đã tối'];

/** Chào hỏi theo giờ trong game: cảnh vật chính là gợi ý. */
async function greet(t: Talk, who: string) {
  const right = greetIndex(t.period);
  const why = ['おはようございます chỉ dùng buổi sáng.', 'こんにちは dùng khoảng từ gần trưa đến chiều.', 'こんばんは dùng khi trời bắt đầu tối.'];
  await t.choose(`${SKY[t.period]}. Bạn chào ${who} thế nào?`, GREET.map((g, i) => ({ ...g, ok: i === right, why: `${why[i]} Nhìn lên bầu trời thử xem.` })));
  t.bow();
  await t.say(GREET[right]);
}

export const NPCS: NpcSpec[] = [
  {
    id: 'hana', ja: 'はな', vi: 'Hana, cô bạn ở nhà ga', pitch: 1.25,
    async talk(t) {
      await greet(t, 'Hana');
      if (t.hasStamp('eki')) {
        await t.say({ ja: '{今日|きょう}も いい {天気|てんき}ですね。', romaji: 'Kyō mo ii tenki desu ne.', vi: 'Hôm nay trời cũng đẹp nhỉ.' });
        await t.choose('Bạn đồng ý với Hana.', [
          { ja: 'そうですね。', romaji: 'Sō desu ne.', vi: 'Đúng vậy nhỉ.', ok: true },
          { ja: 'いいえ、ラーメンです。', romaji: 'Iie, rāmen desu.', vi: 'Không, là mì ramen.', why: 'Câu này nghĩa là "Không, là mì ramen".' },
          { ja: 'おやすみなさい。', romaji: 'Oyasuminasai.', vi: 'Chúc ngủ ngon.', why: 'おやすみなさい nghĩa là "chúc ngủ ngon".' },
        ]);
        return;
      }
      await t.say({ ja: 'わたしは はなです。お{名前|なまえ}は？', romaji: 'Watashi wa Hana desu. Onamae wa?', vi: 'Mình là Hana. Bạn tên là gì?' });
      await t.choose('Hana hỏi tên bạn. Trả lời thế nào?', [
        { ja: `${t.player}です。`, romaji: `${t.player} desu.`, vi: `Mình là ${t.player}.`, ok: true },
        { ja: 'ありがとう。', romaji: 'Arigatō.', vi: 'Cảm ơn.', why: 'ありがとう nghĩa là "cảm ơn". Hana đang hỏi tên bạn: 名前 là "tên".' },
        { ja: 'いただきます。', romaji: 'Itadakimasu.', vi: 'Mời dùng bữa.', why: 'いただきます là câu nói trước khi ăn. 名前 là "tên".' },
      ]);
      t.bow();
      await t.say({ ja: `${t.player}さん、はじめまして！`, romaji: `${t.player}-san, hajimemashite!`, vi: `Rất vui được gặp ${t.player}!` });
      await t.say({ ja: 'この {町|まち}を {歩|ある}いて みてください。', romaji: 'Kono machi o aruite mite kudasai.', vi: 'Bạn hãy đi dạo quanh thị trấn này nhé.' });
      await t.explain('Trong thị trấn có 4 người giữ 4 con dấu. Trò chuyện bằng tiếng Nhật với họ để xin dấu. Đủ 4 dấu, đêm nay bầu trời sẽ có điều bất ngờ.');
      await t.stamp('eki');
      await t.explain('Những bông hoa sáng lơ lửng là từ vựng chờ bạn khám phá. Lại gần và nhấn E (hoặc chạm vào nhãn).');
    },
  },
  {
    id: 'kenji', ja: 'けんじ', vi: 'Kenji, chủ quán mì', pitch: 0.75,
    async talk(t) {
      t.bow();
      await t.say({ ja: 'いらっしゃいませ！', romaji: 'Irasshaimase!', vi: 'Kính chào quý khách!' });
      await t.say({ ja: 'ご{注文|ちゅうもん}は？', romaji: 'Go-chūmon wa?', vi: 'Quý khách dùng gì ạ?' });
      const again = t.hasStamp('men');
      await t.arrange(again ? 'Lần này gọi hai bát nhé: "Cho tôi hai bát ramen."' : 'Xếp câu: "Cho tôi một bát ramen."', [
        { ja: 'ラーメン', romaji: 'rāmen', vi: 'mì ramen' },
        { ja: 'を', romaji: 'o', vi: 'trợ từ tân ngữ' },
        again ? { ja: '{二|ふた}つ', romaji: 'futatsu', vi: 'hai cái' } : { ja: '{一|ひと}つ', romaji: 'hitotsu', vi: 'một cái' },
        { ja: 'ください', romaji: 'kudasai', vi: 'cho tôi xin' },
      ], again
        ? { ja: 'ラーメンを {二|ふた}つ ください。', romaji: 'Rāmen o futatsu kudasai.', vi: 'Cho tôi hai bát ramen.' }
        : { ja: 'ラーメンを {一|ひと}つ ください。', romaji: 'Rāmen o hitotsu kudasai.', vi: 'Cho tôi một bát ramen.' });
      if (again) {
        await t.say({ ja: 'はい！ {少々|しょうしょう} お{待|ま}ちください。', romaji: 'Hai! Shōshō omachi kudasai.', vi: 'Vâng! Xin chờ một lát.' });
        return;
      }
      await t.say({ ja: 'はい！ はっぴゃくえんです。', romaji: 'Hai! Happyaku-en desu.', vi: '' }, { hideVi: true });
      await t.choose('Anh Kenji vừa nói giá bao nhiêu?', [
        { ja: '¥300', romaji: 'sanbyaku-en', vi: '300 yên', why: '300 đọc là さんびゃく (sanbyaku).' },
        { ja: '¥600', romaji: 'roppyaku-en', vi: '600 yên', why: '600 đọc là ろっぴゃく (roppyaku).' },
        { ja: '¥800', romaji: 'happyaku-en', vi: '800 yên', ok: true },
      ].map((o) => ({ ...o, romaji: '' })));
      await t.say({ ja: 'はい、どうぞ！', romaji: 'Hai, dōzo!', vi: 'Vâng, mời dùng!' });
      await t.choose('Bát mì nóng hổi đã ở trước mặt. Trước khi ăn, người Nhật nói gì?', [
        { ja: 'いただきます。', romaji: 'Itadakimasu.', vi: 'Tôi xin phép dùng bữa.', ok: true },
        { ja: 'ごちそうさまでした。', romaji: 'Gochisōsama deshita.', vi: 'Cảm ơn vì bữa ăn.', why: 'ごちそうさまでした để dành cho lúc ăn xong.' },
        { ja: 'おやすみなさい。', romaji: 'Oyasuminasai.', vi: 'Chúc ngủ ngon.', why: 'おやすみなさい nghĩa là "chúc ngủ ngon".' },
      ]);
      await t.say({ ja: 'ありがとうございました！', romaji: 'Arigatō gozaimashita!', vi: 'Xin cảm ơn quý khách!' });
      await t.stamp('men');
    },
  },
  {
    id: 'sora', ja: 'そら', vi: 'Sora, cậu bé bên ao', pitch: 1.5,
    async talk(t) {
      if (t.hasStamp('ike')) {
        await t.say({ ja: '{鯉|こい}に なまえを つけたよ！', romaji: 'Koi ni namae o tsuketa yo!', vi: 'Em đặt tên cho mấy con cá rồi đó!' });
        await t.choose('Bạn khen Sora.', [
          { ja: 'すごい！', romaji: 'Sugoi!', vi: 'Giỏi quá!', ok: true },
          { ja: 'すみません。', romaji: 'Sumimasen.', vi: 'Xin lỗi.', why: 'すみません nghĩa là "xin lỗi".' },
          { ja: 'さようなら。', romaji: 'Sayōnara.', vi: 'Tạm biệt.', why: 'さようなら nghĩa là "tạm biệt".' },
        ]);
        return;
      }
      await t.say({ ja: 'ねえ、{池|いけ}を {見|み}て！', romaji: 'Nē, ike o mite!', vi: 'Này, nhìn xuống ao đi!' });
      await t.say({ ja: '{鯉|こい}が {何匹|なんびき} いる？', romaji: 'Koi ga nanbiki iru?', vi: 'Có mấy con cá chép vậy?' });
      const count: Record<number, [string, string]> = { 3: ['{三匹|さんびき}', 'sanbiki'], 5: ['{五匹|ごひき}', 'gohiki'], 7: ['{七匹|ななひき}', 'nanahiki'] };
      await t.choose('Đếm cá trong ao rồi trả lời. Muốn nhìn kỹ hơn, nhấn Esc để ra bờ ao đếm rồi quay lại.', Object.entries(count).map(([n, [ja, romaji]]) => ({
        ja, romaji, vi: `${n} con`, ok: Number(n) === t.koi, why: `Đó là ${n} con. Đếm lại thử xem.`,
      })));
      await t.say({ ja: 'せいかい！ じゃあ、あの {橋|はし}は {何色|なにいろ}？', romaji: 'Seikai! Jā, ano hashi wa naniiro?', vi: 'Đúng rồi! Thế cây cầu kia màu gì?' });
      await t.choose('Nhìn cây cầu bắc qua ao.', [
        { ja: '{赤|あか}！', romaji: 'Aka!', vi: 'Màu đỏ!', ok: true },
        { ja: '{青|あお}！', romaji: 'Ao!', vi: 'Màu xanh!', why: '青 (ao) là màu xanh dương.' },
        { ja: '{白|しろ}！', romaji: 'Shiro!', vi: 'Màu trắng!', why: '白 (shiro) là màu trắng.' },
      ]);
      await t.say({ ja: 'そう！ {赤|あか}い {橋|はし}だよ。', romaji: 'Sō! Akai hashi da yo.', vi: 'Đúng! Là cây cầu đỏ.' });
      await t.explain('赤 (aka) là danh từ "màu đỏ". Đứng trước danh từ khác thì thêm い: 赤い橋, cây cầu đỏ.');
      await t.stamp('ike');
    },
  },
  {
    id: 'kannushi', ja: '{神主|かんぬし}さん', vi: 'Thầy coi đền', pitch: 0.6,
    async talk(t) {
      if (t.hasStamp('sha')) {
        await greet(t, 'thầy');
        await t.say({ ja: 'また {来|き}てくださいね。', romaji: 'Mata kite kudasai ne.', vi: 'Con lại đến chơi nhé.' });
        return;
      }
      if (t.bell === 'none') {
        await greet(t, 'thầy');
        await t.say({ ja: 'ようこそ、お{参|まい}りくださいました。', romaji: 'Yōkoso, omairi kudasaimashita.', vi: 'Chào mừng con đến viếng đền.' });
        t.bell = 'asked';
        await t.say({ ja: '{鈴|すず}を {鳴|な}らしてください。', romaji: 'Suzu o narashite kudasai.', vi: '' }, { hideVi: true });
        await t.explain('Lần này không có lời dịch. Thầy vừa nhờ bạn một việc trong sân đền: tìm đúng vật được nhắc tới và nhấn E.');
        return;
      }
      if (t.bell === 'asked') {
        await t.say({ ja: '{鈴|すず}を {鳴|な}らしてください。', romaji: 'Suzu o narashite kudasai.', vi: '' }, { hideVi: true });
        await t.explain('Gợi ý: 〜を 鳴らす là "làm cho 〜 kêu". Vật đó treo ngay trước điện thờ.');
        return;
      }
      t.bow();
      await t.say({ ja: 'いい {音|おと}ですね。ありがとうございます。', romaji: 'Ii oto desu ne. Arigatō gozaimasu.', vi: 'Tiếng chuông hay quá. Cảm ơn con.' });
      await t.choose('Thầy vừa cảm ơn. Bạn đáp lại thế nào?', [
        { ja: 'どういたしまして。', romaji: 'Dō itashimashite.', vi: 'Không có gì ạ.', ok: true },
        { ja: 'ごめんなさい。', romaji: 'Gomennasai.', vi: 'Xin lỗi.', why: 'ごめんなさい nghĩa là "xin lỗi".' },
        { ja: 'いらっしゃいませ。', romaji: 'Irasshaimase.', vi: 'Kính chào quý khách.', why: 'いらっしゃいませ là câu chủ quán chào khách.' },
      ]);
      await t.stamp('sha');
    },
  },
];
