import { SWANS } from '../../world/regions/fuji-swans';
import { greet } from '../greet';
import type { NpcSpec, RegionContent, Word } from '../types';

/** Mỗi từ gắn với một vật có thật quanh hồ (xem Fuji.places). */
const words: Word[] = [
  { id: 'fj-mizuumi', ja: '{湖|みずうみ}', romaji: 'mizuumi', vi: 'hồ', root: 'Hán Việt: Hồ', ex: { ja: 'この {湖|みずうみ}は とても {広|ひろ}いです。', romaji: 'Kono mizuumi wa totemo hiroi desu.', vi: 'Hồ này rất rộng.' }, note: 'Đứng sau tên riêng, chữ 湖 đọc là こ (ko): 河口湖 (Kawaguchiko), hồ Kawaguchi.' },
  { id: 'fj-yama', ja: '{山|やま}', romaji: 'yama', vi: 'núi', root: 'Hán Việt: Sơn', ex: { ja: 'あの {山|やま}は {高|たか}いですね。', romaji: 'Ano yama wa takai desu ne.', vi: 'Ngọn núi kia cao nhỉ.' }, note: 'Trong 富士山 (Fujisan), chữ 山 đọc là さん chứ không đọc là やま.' },
  { id: 'fj-yuki', ja: '{雪|ゆき}', romaji: 'yuki', vi: 'tuyết', root: 'Hán Việt: Tuyết', ex: { ja: '{山|やま}の {上|うえ}に {雪|ゆき}が あります。', romaji: 'Yama no ue ni yuki ga arimasu.', vi: 'Trên núi có tuyết.' }, note: 'Tháng Tư, đỉnh Phú Sĩ vẫn phủ tuyết trắng, chỉ ở phần dưới tuyết mới tan thành từng vệt theo khe núi. Nhìn qua ống nhòm này thấy rất rõ.' },
  { id: 'fj-kumo', ja: '{雲|くも}', romaji: 'kumo', vi: 'mây', root: 'Hán Việt: Vân', ex: { ja: '{今日|きょう}は {雲|くも}が ありません。', romaji: 'Kyō wa kumo ga arimasen.', vi: 'Hôm nay trời không có mây.' }, note: 'Quán cà phê này tên là くも. Đám mây hình chiếc nón đậu trên đỉnh Phú Sĩ gọi là 笠雲 (kasagumo), thường báo trời sắp xấu.' },
  { id: 'fj-sora', ja: '{空|そら}', romaji: 'sora', vi: 'bầu trời', root: 'Hán Việt: Không', ex: { ja: '{空|そら}が {青|あお}いです。', romaji: 'Sora ga aoi desu.', vi: 'Bầu trời xanh.' }, note: 'Cổng này tên là 天空の鳥居 (Tenkū no torii), "cổng torii giữa trời". Trong 天空 và 空港 (kūkō, sân bay), chữ 空 đọc là くう.' },
  { id: 'fj-shima', ja: '{島|しま}', romaji: 'shima', vi: 'hòn đảo', root: 'Hán Việt: Đảo', ex: { ja: '{湖|みずうみ}の {中|なか}に {島|しま}が あります。', romaji: 'Mizuumi no naka ni shima ga arimasu.', vi: 'Giữa hồ có một hòn đảo.' }, note: 'Đảo nhỏ kia là うの島 (Unoshima), hòn đảo duy nhất trong năm hồ quanh núi Phú Sĩ.' },
  { id: 'fj-fune', ja: '{船|ふね}', romaji: 'fune', vi: 'thuyền, tàu thủy', root: 'Hán Việt: Thuyền', ex: { ja: '{赤|あか}い {船|ふね}に {乗|の}ります。', romaji: 'Akai fune ni norimasu.', vi: 'Tôi lên chiếc thuyền màu đỏ.' }, note: 'Lên phương tiện nào thì dùng trợ từ に: 船に乗ります (fune ni norimasu).' },
  { id: 'fj-hakucho', ja: '{白鳥|はくちょう}', romaji: 'hakuchō', vi: 'thiên nga', root: 'Hán Việt: Bạch điểu', ex: { ja: '{白鳥|はくちょう}の ボートは かわいいです。', romaji: 'Hakuchō no bōto wa kawaii desu.', vi: 'Chiếc thuyền thiên nga dễ thương quá.' }, note: '白 là trắng, 鳥 là chim. Thuyền đạp hình thiên nga gọi là スワンボート (suwan bōto).' },
  { id: 'fj-koen', ja: '{公園|こうえん}', romaji: 'kōen', vi: 'công viên', root: 'Hán Việt: Công viên', ex: { ja: '{公園|こうえん}で {写真|しゃしん}を {撮|と}ります。', romaji: 'Kōen de shashin o torimasu.', vi: 'Tôi chụp ảnh ở công viên.' }, note: 'Nơi này là 大石公園 (Ōishi Kōen). Nhớ kéo dài âm ō.' },
  { id: 'fj-mori', ja: '{森|もり}', romaji: 'mori', vi: 'rừng', root: 'Hán Việt: Sâm', ex: { ja: '{森|もり}の {中|なか}は {静|しず}かです。', romaji: 'Mori no naka wa shizuka desu.', vi: 'Trong rừng rất yên tĩnh.' }, note: 'Ba chữ 木 (cây) xếp lại thành 森, tức là rất nhiều cây.' },
  { id: 'fj-ryokan', ja: '{旅館|りょかん}', romaji: 'ryokan', vi: 'nhà trọ kiểu Nhật', root: 'Hán Việt: Lữ quán', ex: { ja: 'この {旅館|りょかん}は {古|ふる}いです。', romaji: 'Kono ryokan wa furui desu.', vi: 'Nhà trọ này lâu đời rồi.' }, note: 'Ở ryokan, khách thường ngủ trên nệm futon và mặc áo yukata.' },
  { id: 'fj-onsen', ja: '{温泉|おんせん}', romaji: 'onsen', vi: 'suối nước nóng', root: 'Hán Việt: Ôn tuyền', ex: { ja: '{旅館|りょかん}に {温泉|おんせん}が あります。', romaji: 'Ryokan ni onsen ga arimasu.', vi: 'Trong nhà trọ có suối nước nóng.' }, note: 'Bồn này là 足湯 (ashiyu), chỉ để ngâm chân. Trên bản đồ, suối nước nóng có ký hiệu ♨.' },
  { id: 'fj-sakasafuji', ja: '{逆|さか}さ{富士|ふじ}', romaji: 'sakasa-Fuji', vi: 'núi Phú Sĩ soi bóng ngược dưới hồ', root: 'Hán Việt: Nghịch Phú Sĩ', ex: { ja: '{朝|あさ}、{逆|さか}さ{富士|ふじ}を {見|み}ました。', romaji: 'Asa, sakasa-Fuji o mimashita.', vi: 'Buổi sáng, tôi đã thấy núi Phú Sĩ soi bóng ngược.' }, note: '逆さ nghĩa là lộn ngược. Bóng núi rõ nhất lúc sáng sớm, khi mặt hồ lặng gió.' },
];

/** Cách đếm đồ vật chung: năm, sáu, bảy cái. */
const COUNT: Record<number, [string, string]> = { 5: ['{五|いつ}つ', 'itsutsu'], 6: ['{六|むっ}つ', 'muttsu'], 7: ['{七|なな}つ', 'nanatsu'] };

/** Minato nhờ đếm thuyền; người chơi đã ra tận chỗ đàn thiên nga. */
const ASKED = 'fuji:asked', COUNTED = 'fuji:counted';

const npcs: NpcSpec[] = [
  {
    id: 'fj-minato', ja: 'みなと', vi: 'Minato, người trông bến thuyền', pitch: 0.95, stamp: 'fuji', goal: 'Gặp Minato ở bến thuyền thiên nga',
    async talk(t) {
      if (t.hasStamp('fuji')) { await minatoAgain(t); return; }
      if (!t.flag(ASKED)) {
        await greet(t, 'Minato');
        await t.say({ ja: '{河口湖|かわぐちこ}へ ようこそ。わたしは みなとです。', romaji: 'Kawaguchiko e yōkoso. Watashi wa Minato desu.', vi: 'Chào mừng bạn đến hồ Kawaguchi. Mình là Minato.' });
        await t.say({ ja: 'あの {白|しろ}い ボートを {見|み}てください。{白鳥|はくちょう}ですよ。', romaji: 'Ano shiroi bōto o mite kudasai. Hakuchō desu yo.', vi: 'Bạn nhìn mấy chiếc thuyền trắng kia xem. Là thiên nga đấy.' });
        await t.say({ ja: '{白|しろ}い ボートを {数|かぞ}えてください。', romaji: 'Shiroi bōto o kazoete kudasai.', vi: 'Bạn đếm giúp mình số thuyền trắng nhé.' });
        await t.explain('Đi hết cầu tàu rồi rẽ trái, tới cạnh đàn thiên nga và nhấn E, rồi đếm. Chỉ đếm thuyền trắng, đừng đếm chiếc màu hồng. Xong thì quay lại gặp Minato.');
        t.setFlag(ASKED);
        return;
      }
      if (!t.flag(COUNTED)) {
        await t.say({ ja: 'もう {数|かぞ}えましたか。', romaji: 'Mō kazoemashita ka.', vi: 'Bạn đếm xong chưa?' });
        await t.choose('Bạn chưa ra tới chỗ đàn thiên nga ở cuối cầu tàu.', [
          { ja: 'いいえ、まだです。', romaji: 'Iie, mada desu.', vi: 'Chưa, tôi chưa đếm.', ok: true },
          { ja: 'はい、いただきます。', romaji: 'Hai, itadakimasu.', vi: 'Vâng, tôi xin phép dùng bữa.', why: 'いただきます là câu nói trước khi ăn.' },
          { ja: 'さようなら。', romaji: 'Sayōnara.', vi: 'Tạm biệt.', why: 'さようなら là lời tạm biệt. Minato hỏi もう〜ましたか (đã... chưa).' },
        ]);
        await t.explain('まだです (mada desu) nghĩa là "vẫn chưa". Hãy ra cuối cầu tàu, rẽ trái tới cạnh đàn thiên nga, nhấn E, rồi quay lại.');
        return;
      }
      await t.say({ ja: 'おかえりなさい。{白|しろ}い ボートは いくつ ありましたか。', romaji: 'Okaerinasai. Shiroi bōto wa ikutsu arimashita ka.', vi: 'Bạn về rồi à. Có mấy chiếc thuyền trắng?' });
      await t.choose('Bạn đã đếm được mấy chiếc thuyền trắng ở cầu tàu?', Object.entries(COUNT).map(([n, [ja, romaji]]) => ({
        ja: `${ja} ありました。`, romaji: `${romaji[0].toUpperCase()}${romaji.slice(1)} arimashita.`, vi: `Có ${n} chiếc.`, ok: Number(n) === SWANS, why: `${ja} (${romaji}) là ${n} chiếc. Nhìn ra cầu tàu đếm lại thử xem.`,
      })));
      await t.explain('Đếm đồ vật nói chung thì dùng {一|ひと}つ (hitotsu), {二|ふた}つ (futatsu), {三|みっ}つ (mittsu)… cho tới {十|とお} (tō). Muốn hỏi "mấy cái", nói いくつ (ikutsu).');
      await t.say({ ja: '{湖|みずうみ}の {中|なか}に {島|しま}が ありますね。{富士山|ふじさん}の {右|みぎ}ですか、{左|ひだり}ですか。', romaji: 'Mizuumi no naka ni shima ga arimasu ne. Fujisan no migi desu ka, hidari desu ka.', vi: 'Giữa hồ có một hòn đảo nhỉ. Nó ở bên phải hay bên trái núi Phú Sĩ?' });
      await t.choose('Đứng ở đây nhìn ra hồ, hòn đảo nằm phía nào của ngọn núi?', [
        { ja: '{左|ひだり}です。', romaji: 'Hidari desu.', vi: 'Bên trái.', ok: true },
        { ja: '{右|みぎ}です。', romaji: 'Migi desu.', vi: 'Bên phải.', why: '{右|みぎ} (migi) là bên phải. Tìm hòn đảo phủ cây xanh rồi so với đỉnh núi xem.' },
        { ja: '{上|うえ}です。', romaji: 'Ue desu.', vi: 'Ở phía trên.', why: '{上|うえ} (ue) là phía trên. Minato hỏi {右|みぎ} (phải) hay {左|ひだり} (trái).' },
      ]);
      await t.say({ ja: 'そうです。じゃあ、{富士山|ふじさん}は {何|なん}メートルですか。', romaji: 'Sō desu. Jā, Fujisan wa nan-mētoru desu ka.', vi: 'Đúng rồi. Thế núi Phú Sĩ cao bao nhiêu mét?' });
      await t.say({ ja: 'さんぜん ななひゃく ななじゅうろくメートルですよ。', romaji: 'Sanzen nanahyaku nanajūroku mētoru desu yo.', vi: '' }, { hideVi: true });
      await t.choose('Minato vừa nói núi cao bao nhiêu mét?', [
        { ja: '3776 m', romaji: '', vi: 'Núi Phú Sĩ cao 3.776 mét.', ok: true },
        { ja: '3376 m', romaji: '', vi: '3.376 mét', why: '300 đọc là さんびゃく (sanbyaku). Minato nói ななひゃく (nanahyaku).' },
        { ja: '2776 m', romaji: '', vi: '2.776 mét', why: '2000 đọc là にせん (nisen). Minato nói さんぜん (sanzen).' },
      ]);
      await t.say({ ja: 'よく わかりましたね。{船|ふね}に {乗|の}りませんか。', romaji: 'Yoku wakarimashita ne. Fune ni norimasen ka.', vi: 'Bạn nghe giỏi lắm. Đi thuyền một chuyến không?' });
      await t.arrange('Xếp câu: "Tôi muốn lên thuyền."', [
        { ja: '{船|ふね}', romaji: 'fune', vi: 'thuyền' },
        { ja: 'に', romaji: 'ni', vi: 'trợ từ chỉ nơi bước lên' },
        { ja: '{乗|の}りたい', romaji: 'noritai', vi: 'muốn lên' },
        { ja: 'です', romaji: 'desu', vi: 'kết câu lịch sự' },
      ], { ja: '{船|ふね}に {乗|の}りたいです。', romaji: 'Fune ni noritai desu.', vi: 'Tôi muốn lên thuyền.' }, 'Chưa đúng thứ tự. Phương tiện đứng trước に, còn です đứng cuối câu.');
      await t.explain('Muốn làm gì, đổi đuôi ます thành たい: {乗|の}ります (lên) thành {乗|の}りたい (muốn lên), {見|み}ます (nhìn) thành {見|み}たい (muốn nhìn).');
      t.bow();
      await t.say({ ja: 'いいですね！ {赤|あか}い {船|ふね}に {乗|の}ってください。', romaji: 'Ii desu ne! Akai fune ni notte kudasai.', vi: 'Hay đấy! Bạn lên chiếc thuyền màu đỏ nhé.' });
      await t.stamp('fuji');
      await t.explain('Thuyền đỏ あっぱれ neo ở bến phía bên kia cầu gỗ. Lại gần rồi nhấn E để đi một vòng hồ.');
    },
  },
  {
    id: 'fj-haru', ja: 'はるさん', vi: 'Bà Haru, người vẽ tranh', pitch: 1.05,
    async talk(t) {
      await greet(t, 'bà Haru');
      if (t.flag('fuji:haru')) { await haruAgain(t); return; }
      await t.say({ ja: 'わたしは ここで {絵|え}を {描|か}いています。', romaji: 'Watashi wa koko de e o kaite imasu.', vi: 'Bà đang vẽ tranh ở đây.' });
      await t.say({ ja: '{見|み}てください。{山|やま}の {上|うえ}の {白|しろ}い ところは {何|なん}ですか。', romaji: 'Mite kudasai. Yama no ue no shiroi tokoro wa nan desu ka.', vi: 'Cháu xem này. Chỗ màu trắng trên núi là gì nào?' });
      await t.choose('Bà Haru chỉ vào phần màu trắng trên đỉnh núi trong tranh.', [
        { ja: '{雪|ゆき}です。', romaji: 'Yuki desu.', vi: 'Là tuyết ạ.', ok: true },
        { ja: '{花|はな}です。', romaji: 'Hana desu.', vi: 'Là hoa ạ.', why: '{花|はな} (hana) là hoa. Đỉnh núi cao và lạnh, trên đó không có hoa.' },
        { ja: '{島|しま}です。', romaji: 'Shima desu.', vi: 'Là hòn đảo ạ.', why: '{島|しま} (shima) là hòn đảo, nằm giữa hồ kia.' },
      ]);
      await t.say({ ja: 'そうですね。{何色|なにいろ}の {花|はな}が {好|す}きですか。', romaji: 'Sō desu ne. Naniiro no hana ga suki desu ka.', vi: 'Đúng rồi. Cháu thích hoa màu gì?' });
      await t.choose('Nhìn quanh vườn rồi chọn màu bạn thích.', [
        { ja: '{黄色|きいろ}い {花|はな}が {好|す}きです。', romaji: 'Kiiroi hana ga suki desu.', vi: 'Cháu thích hoa màu vàng.', ok: true },
        { ja: '{赤|あか}い {花|はな}が {好|す}きです。', romaji: 'Akai hana ga suki desu.', vi: 'Cháu thích hoa màu đỏ.', ok: true },
        { ja: 'はい、{好|す}きです。', romaji: 'Hai, suki desu.', vi: 'Vâng, cháu thích.', why: 'Câu hỏi có {何色|なにいろ} (màu gì) thì không trả lời bằng はい. Hãy nói tên màu.' },
      ]);
      await t.say({ ja: 'じゃあ、その {色|いろ}で {描|か}きましょう。', romaji: 'Jā, sono iro de kakimashō.', vi: 'Vậy bà sẽ vẽ bằng màu đó.' });
      t.setFlag('fuji:haru');
    },
  },
];

type Script = NpcSpec['talk'];
/** Đã có dấu: chuyện trò ngắn theo từng buổi. */
const minatoAgain: Script = async (t) => {
  await greet(t, 'Minato');
  if (t.period === 0) {
    await t.say({ ja: '{今朝|けさ}は {風|かぜ}が ありませんね。{逆|さか}さ{富士|ふじ}が きれいですよ。', romaji: 'Kesa wa kaze ga arimasen ne. Sakasa-Fuji ga kirei desu yo.', vi: 'Sáng nay lặng gió nhỉ. Bóng núi Phú Sĩ dưới hồ đẹp lắm.' });
    await t.choose('Bạn cũng thấy vậy.', [
      { ja: '{本当|ほんとう}ですね。', romaji: 'Hontō desu ne.', vi: 'Đúng thật nhỉ.', ok: true },
      { ja: 'いただきます。', romaji: 'Itadakimasu.', vi: 'Tôi xin phép dùng bữa.', why: 'いただきます là câu nói trước khi ăn.' },
      { ja: 'どういたしまして。', romaji: 'Dō itashimashite.', vi: 'Không có gì.', why: 'どういたしまして để đáp lại lời cảm ơn.' },
    ]);
  } else if (t.period === 3) {
    await t.say({ ja: '{夜|よる}は {白鳥|はくちょう}も {寝|ね}ています。', romaji: 'Yoru wa hakuchō mo nete imasu.', vi: 'Ban đêm, thiên nga cũng đang ngủ.' });
    await t.choose('Bạn chúc đàn thiên nga ngủ ngon.', [
      { ja: 'おやすみなさい。', romaji: 'Oyasuminasai.', vi: 'Chúc ngủ ngon.', ok: true },
      { ja: 'おはようございます。', romaji: 'Ohayō gozaimasu.', vi: 'Chào buổi sáng.', why: 'おはようございます chỉ dùng buổi sáng.' },
      { ja: 'ごちそうさまでした。', romaji: 'Gochisōsama deshita.', vi: 'Cảm ơn vì bữa ăn.', why: 'ごちそうさまでした nói sau khi ăn xong.' },
    ]);
  } else {
    await t.say({ ja: 'また {船|ふね}に {乗|の}りますか。', romaji: 'Mata fune ni norimasu ka.', vi: 'Bạn lại đi thuyền chứ?' });
    await t.choose('Trả lời Minato.', [
      { ja: 'はい、{乗|の}ります。', romaji: 'Hai, norimasu.', vi: 'Vâng, tôi đi.', ok: true },
      { ja: 'いいえ、また {今度|こんど}。', romaji: 'Iie, mata kondo.', vi: 'Không, để lần sau nhé.', ok: true },
      { ja: 'はい、{飲|の}みます。', romaji: 'Hai, nomimasu.', vi: 'Vâng, tôi uống.', why: '{飲|の}みます (nomimasu) là uống. Lên thuyền là {乗|の}ります (norimasu).' },
    ]);
  }
};
const haruAgain: Script = async (t) => {
  if (t.period === 2) {
    await t.say({ ja: '{山|やま}の {上|うえ}に {雲|くも}が ありますね。{明日|あした}は {雨|あめ}かもしれません。', romaji: 'Yama no ue ni kumo ga arimasu ne. Ashita wa ame kamo shiremasen.', vi: 'Trên đỉnh núi có mây kìa. Có khi mai mưa đấy.' });
    await t.explain('Đám mây hình chiếc nón gọi là {笠雲|かさぐも} (kasagumo). Dân quanh hồ nhìn nó để đoán thời tiết. かもしれません nghĩa là "có thể là".');
    return;
  }
  await t.say({ ja: '{絵|え}が できました。どうですか。', romaji: 'E ga dekimashita. Dō desu ka.', vi: 'Bà vẽ xong rồi. Cháu thấy sao?' });
  await t.choose('Bạn khen bức tranh của bà.', [
    { ja: 'とても きれいです。', romaji: 'Totemo kirei desu.', vi: 'Rất đẹp ạ.', ok: true },
    { ja: 'とても {広|ひろ}いです。', romaji: 'Totemo hiroi desu.', vi: 'Rất rộng ạ.', why: '{広|ひろ}い (hiroi) là rộng, hợp để tả mặt hồ hơn.' },
    { ja: 'ごめんなさい。', romaji: 'Gomennasai.', vi: 'Cháu xin lỗi.', why: 'ごめんなさい là lời xin lỗi.' },
  ]);
  await t.say({ ja: 'ありがとう。ゆっくり {見|み}ていってくださいね。', romaji: 'Arigatō. Yukkuri mite itte kudasai ne.', vi: 'Cảm ơn cháu. Cháu cứ thong thả ngắm nhé.' });
};

export const fuji: RegionContent = {
  words, npcs,
  goal: (t) => (t.hasStamp('fuji') || !t.flag(ASKED) ? null : t.flag(COUNTED) ? { text: 'Quay lại kể cho Minato: có mấy chiếc thuyền trắng?', npc: 'fj-minato' } : { text: 'Ra cuối cầu tàu, đếm những chiếc thuyền thiên nga trắng', spot: 'fj-hakucho' }),
  afterInspect: (w, t) => {
    if (w.id !== 'fj-hakucho' || !t.flag(ASKED) || t.flag(COUNTED)) return null;
    t.setFlag(COUNTED);
    return 'Đếm thử nào: ひとつ、ふたつ、みっつ… Đếm xong thì quay lại kể cho Minato.';
  },
};
