import { greet } from '../greet';
import type { NpcSpec, RegionContent, Word } from '../types';

/** Mỗi từ gắn với một vật có thật trong chùa Sakura (xem các hàm build… của Temple). */
const words: Word[] = [
  { id: 'tr-hanabira', ja: '{花|はな}びら', romaji: 'hanabira', vi: 'cánh hoa', root: '花 là Hoa; びら là từ thuần Nhật', ex: { ja: '{川|かわ}に {花|はな}びらが たくさん あります。', romaji: 'Kawa ni hanabira ga takusan arimasu.', vi: 'Trên sông có rất nhiều cánh hoa.' }, note: 'Nhìn xuống dòng suối dưới cầu. Cánh hoa trôi thành dải trên mặt nước gọi là 花筏 (hanaikada), nghĩa là "bè hoa".' },
  { id: 'tr-dango', ja: '{団子|だんご}', romaji: 'dango', vi: 'bánh dango (bánh nếp viên xiên que)', root: 'Hán Việt: Đoàn tử', ex: { ja: 'お{団子|だんご}を {二本|にほん} ください。', romaji: 'Odango o nihon kudasai.', vi: 'Cho tôi hai xiên dango.' }, note: 'Đếm xiên dùng 本: một xiên là いっぽん, hai xiên là にほん, ba xiên là さんぼん.' },
  { id: 'tr-mon', ja: '{門|もん}', romaji: 'mon', vi: 'cổng', root: 'Hán Việt: Môn', ex: { ja: 'お{寺|てら}の {門|もん}は {大|おお}きいです。', romaji: 'Otera no mon wa ōkii desu.', vi: 'Cổng chùa to lắm.' }, note: 'Cổng này tên là 仁王門 (Niōmon). Hai ông hộ pháp đứng hai bên: một ông há miệng, một ông ngậm miệng.' },
  { id: 'tr-kane', ja: '{鐘|かね}', romaji: 'kane', vi: 'chuông lớn, chuông chùa', root: 'Hán Việt: Chung', ex: { ja: '{鐘|かね}の {音|おと}が {聞|き}こえます。', romaji: 'Kane no oto ga kikoemasu.', vi: 'Nghe thấy tiếng chuông.' }, note: '鐘 đánh bằng khúc gỗ từ bên ngoài, còn 鈴 (suzu) là chuông nhỏ lắc để kêu. Đêm giao thừa, chùa Nhật đánh 108 tiếng.' },
  { id: 'tr-kemuri', ja: '{煙|けむり}', romaji: 'kemuri', vi: 'khói', root: 'Hán Việt: Yên', ex: { ja: '{白|しろ}い {煙|けむり}が {見|み}えます。', romaji: 'Shiroi kemuri ga miemasu.', vi: 'Tôi nhìn thấy khói trắng.' }, note: 'Người Nhật hay phẩy khói hương vào chỗ đang đau trên người để cầu mau khỏe.' },
  { id: 'tr-senko', ja: '{線香|せんこう}', romaji: 'senkō', vi: 'nhang, hương', root: 'Hán Việt: Tuyến hương', ex: { ja: 'お{線香|せんこう}は いくらですか。', romaji: 'Osenkō wa ikura desu ka.', vi: 'Nhang bao nhiêu tiền ạ?' }, note: '線 là sợi, 香 là hương: hương dạng sợi. Thêm お ở đầu thì nghe lịch sự hơn.' },
  { id: 'tr-omikuji', ja: 'おみくじ', romaji: 'omikuji', vi: 'quẻ xăm', root: 'Từ thuần Nhật', ex: { ja: 'おみくじを {引|ひ}きます。', romaji: 'Omikuji o hikimasu.', vi: 'Tôi rút quẻ.' }, note: '"Rút quẻ" dùng động từ 引く. Gặp quẻ xấu thì buộc tờ giấy lên giá này rồi để lại chùa.' },
  { id: 'tr-otera', ja: 'お{寺|てら}', romaji: 'otera', vi: 'chùa', root: 'Hán Việt: Tự', ex: { ja: 'この お{寺|てら}は とても {古|ふる}いです。', romaji: 'Kono otera wa totemo furui desu.', vi: 'Ngôi chùa này rất cổ.' }, note: 'Vào đền Thần đạo thì vỗ tay hai cái, còn ở chùa thì chỉ chắp tay lặng lẽ, không vỗ.' },
  { id: 'tr-yane', ja: '{屋根|やね}', romaji: 'yane', vi: 'mái nhà', root: 'Hán Việt: Ốc căn', ex: { ja: '{屋根|やね}の {上|うえ}に {鳥|とり}が います。', romaji: 'Yane no ue ni tori ga imasu.', vi: 'Trên mái nhà có con chim.' }, note: 'Ngước lên mái chính điện xem: nó cao hơn cả phần tường bên dưới.' },
  { id: 'tr-niwa', ja: '{庭|にわ}', romaji: 'niwa', vi: 'khu vườn', root: 'Hán Việt: Đình', ex: { ja: 'この {庭|にわ}は とても {静|しず}かです。', romaji: 'Kono niwa wa totemo shizuka desu.', vi: 'Khu vườn này rất yên tĩnh.' }, note: 'Vườn chỉ có đá và sỏi, không có nước, gọi là 枯山水 (karesansui). Chữ 庭 cũng có trong 家庭 (katei), gia đình.' },
  { id: 'tr-suna', ja: '{砂|すな}', romaji: 'suna', vi: 'cát', root: 'Hán Việt: Sa', ex: { ja: '{砂|すな}の {上|うえ}を {歩|ある}かないでください。', romaji: 'Suna no ue o arukanaide kudasai.', vi: 'Xin đừng đi lên cát.' }, note: 'Các nhà sư cào sỏi trắng mịn thành đường mỗi sáng, gợi hình sóng nước.' },
  { id: 'tr-ishi', ja: '{石|いし}', romaji: 'ishi', vi: 'đá, hòn đá', root: 'Hán Việt: Thạch', ex: { ja: '{庭|にわ}に {大|おお}きい {石|いし}が あります。', romaji: 'Niwa ni ōkii ishi ga arimasu.', vi: 'Trong vườn có hòn đá lớn.' }, note: 'Vườn có 15 hòn đá. Đi dọc hiên đếm thử xem, ngồi ở đâu cũng có hòn bị khuất.' },
  { id: 'tr-kaidan', ja: '{階段|かいだん}', romaji: 'kaidan', vi: 'bậc thềm, cầu thang', root: 'Hán Việt: Giai đoạn', ex: { ja: '{階段|かいだん}を ゆっくり {上|のぼ}ります。', romaji: 'Kaidan o yukkuri noborimasu.', vi: 'Tôi thong thả bước lên các bậc thềm.' }, note: 'Từ đây lên tháp có 240 bậc. Hai cọc gỗ ghi 100 và 200 cho biết bạn đã leo tới đâu. Tới mỗi chiếu nghỉ nhớ ngoảnh lại (うしろ).' },
  { id: 'tr-tou', ja: '{塔|とう}', romaji: 'tō', vi: 'ngọn tháp', root: 'Hán Việt: Tháp', ex: { ja: 'あの {赤|あか}い {塔|とう}は {高|たか}いです。', romaji: 'Ano akai tō wa takai desu.', vi: 'Ngọn tháp đỏ kia cao.' }, note: 'Tháp năm tầng gọi là 五重塔 (gojū-no-tō). Thử đếm các vòng đồng trên đỉnh: có đúng chín vòng.' },
];

const npcs: NpcSpec[] = [
  {
    id: 'shokei', ja: '{和尚|おしょう}さん', vi: 'Thầy trụ trì chùa Sakura', pitch: 0.62, stamp: 'tera', goal: 'Leo thềm đá, gặp thầy trụ trì dưới chân tháp',
    async talk(t) {
      if (t.hasStamp('tera')) {
        await greet(t, 'thầy');
        const other = t.flag('shokei:again');
        t.setFlag('shokei:again', !other);
        if (other) {
          await t.say({ ja: '{下|した}の {鐘|かね}は もう {鳴|な}らしましたか。', romaji: 'Shita no kane wa mō narashimashita ka.', vi: 'Con đã đánh quả chuông ở dưới sân chưa?' });
          await t.choose('Trả lời thầy.', [
            { ja: 'いいえ、まだです。', romaji: 'Iie, mada desu.', vi: 'Dạ, con chưa ạ.', ok: true },
            { ja: 'はい、{鳴|な}らしました。', romaji: 'Hai, narashimashita.', vi: 'Dạ, con đánh rồi ạ.', ok: true },
            { ja: 'はい、いただきます。', romaji: 'Hai, itadakimasu.', vi: 'Vâng, con xin phép ăn ạ.', why: 'いただきます là câu nói trước khi ăn. もう 〜ましたか nghĩa là "đã … chưa".' },
          ]);
          await t.say({ ja: 'いい {音|おと}ですよ。{町|まち}まで {聞|き}こえます。', romaji: 'Ii oto desu yo. Machi made kikoemasu.', vi: 'Tiếng hay lắm. Dưới thị trấn cũng nghe thấy.' });
          return;
        }
        await t.say({ ja: '{門|もん}と {塔|とう}と、どちらが {高|たか}いですか。', romaji: 'Mon to tō to, dochira ga takai desu ka.', vi: 'Cổng và tháp, cái nào cao hơn?' });
        await t.choose('Bạn đã đi qua cả hai rồi. Cái nào cao hơn?', [
          { ja: '{塔|とう}の ほうが {高|たか}いです。', romaji: 'Tō no hō ga takai desu.', vi: 'Tháp cao hơn ạ.', ok: true },
          { ja: '{門|もん}の ほうが {高|たか}いです。', romaji: 'Mon no hō ga takai desu.', vi: 'Cổng cao hơn ạ.', why: '門 là cổng, cao 12 m. Ngọn tháp trước mặt bạn cao gần 20 m.' },
          { ja: '{塔|とう}の ほうが {低|ひく}いです。', romaji: 'Tō no hō ga hikui desu.', vi: 'Tháp thấp hơn ạ.', why: '低い (hikui) là thấp, trái nghĩa với 高い (takai).' },
        ]);
        await t.explain('A の ほうが … です: "A thì … hơn". Thay 高い bằng tính từ khác để so sánh mọi thứ.');
        return;
      }
      await greet(t, 'thầy');
      await t.say({ ja: 'よく いらっしゃいました。{階段|かいだん}は {大変|たいへん}でしたか。', romaji: 'Yoku irasshaimashita. Kaidan wa taihen deshita ka.', vi: 'Quý hóa quá, con đã tới nơi. Leo bậc thềm có vất vả không?' });
      await t.choose('Bạn vừa leo 240 bậc. Trả lời thầy thế nào?', [
        { ja: 'はい、{少|すこ}し {疲|つか}れました。', romaji: 'Hai, sukoshi tsukaremashita.', vi: 'Dạ, con hơi mệt ạ.', ok: true },
        { ja: 'いいえ、まだです。', romaji: 'Iie, mada desu.', vi: 'Dạ, con chưa ạ.', why: 'まだです nghĩa là "chưa". Bạn đã leo tới nơi rồi, thầy hỏi có vất vả (大変) không.' },
        { ja: 'いいえ、{学生|がくせい}です。', romaji: 'Iie, gakusei desu.', vi: 'Không, con là học sinh ạ.', why: '学生 là học sinh. Thầy đang hỏi về 階段 (kaidan), bậc thềm.' },
      ]);
      await t.say({ ja: '{上|うえ}を {見|み}てください。この {塔|とう}の {屋根|やね}は いくつ ありますか。', romaji: 'Ue o mite kudasai. Kono tō no yane wa ikutsu arimasu ka.', vi: 'Con nhìn lên đi. Tháp này có mấy lớp mái?' });
      await t.choose('Đếm mái tháp rồi trả lời. Muốn nhìn kỹ hơn thì nhấn Esc, ra ngắm rồi quay lại.', [
        { ja: '{三|みっ}つ あります。', romaji: 'Mittsu arimasu.', vi: 'Có ba ạ.', why: '三つ (mittsu) là ba cái. Đếm lại từ dưới lên thử xem.' },
        { ja: '{五|いつ}つ あります。', romaji: 'Itsutsu arimasu.', vi: 'Có năm ạ.', ok: true },
        { ja: '{七|なな}つ あります。', romaji: 'Nanatsu arimasu.', vi: 'Có bảy ạ.', why: '七つ (nanatsu) là bảy cái, hơi nhiều rồi.' },
      ]);
      await t.say({ ja: 'そうです。だから {五重塔|ごじゅうのとう}と いいます。', romaji: 'Sō desu. Dakara gojū-no-tō to iimasu.', vi: 'Đúng vậy. Vì thế gọi là tháp năm tầng.' });
      await t.say({ ja: 'では、うしろを {見|み}てください。', romaji: 'Dewa, ushiro o mite kudasai.', vi: '' }, { hideVi: true });
      await t.choose('Lần này không có lời dịch. Thầy bảo bạn nhìn về phía nào?', [
        { ja: 'うしろ', romaji: '', vi: 'phía sau', ok: true },
        { ja: '{上|うえ}', romaji: '', vi: 'phía trên', why: '上 đọc là うえ (ue). Thầy vừa nói một từ dài hơn: u-shi-ro.' },
        { ja: '{右|みぎ}', romaji: '', vi: 'bên phải', why: '右 đọc là みぎ (migi). Nhấn nút loa để nghe lại câu của thầy.' },
      ]);
      await t.say({ ja: '{何|なに}が {見|み}えますか。', romaji: 'Nani ga miemasu ka.', vi: 'Con nhìn thấy gì?' });
      await t.choose('Từ sân tháp quay lại nhìn xuống thung lũng, xa xa có gì?', [
        { ja: '{富士山|ふじさん}が {見|み}えます。', romaji: 'Fujisan ga miemasu.', vi: 'Con thấy núi Phú Sĩ ạ.', ok: true },
        { ja: '{海|うみ}が {見|み}えます。', romaji: 'Umi ga miemasu.', vi: 'Con thấy biển ạ.', why: '海 (umi) là biển. Ở đây bốn bề là núi, dưới kia là thị trấn.' },
        { ja: '{空港|くうこう}が {見|み}えます。', romaji: 'Kūkō ga miemasu.', vi: 'Con thấy sân bay ạ.', why: '空港 (kūkō) là sân bay. Hãy nhìn phía chân trời.' },
      ]);
      await t.arrange('Cảnh đẹp quá. Trước khi chụp ảnh trong chùa, bạn xin phép thầy: "Con chụp ảnh có được không ạ?"', [
        { ja: '{写真|しゃしん}', romaji: 'shashin', vi: 'ảnh' },
        { ja: 'を', romaji: 'o', vi: 'trợ từ tân ngữ' },
        { ja: '{撮|と}っても', romaji: 'totte mo', vi: 'dù có chụp' },
        { ja: 'いいですか', romaji: 'ii desu ka', vi: 'có được không' },
      ], { ja: '{写真|しゃしん}を {撮|と}っても いいですか。', romaji: 'Shashin o totte mo ii desu ka.', vi: 'Con chụp ảnh có được không ạ?' });
      t.bow();
      await t.say({ ja: 'ええ、どうぞ。', romaji: 'Ē, dōzo.', vi: 'Được chứ, con cứ tự nhiên.' });
      await t.explain('〜ても いいですか là câu xin phép dùng được ở khắp nơi. Trong chùa thường không được chụp bên trong chính điện, nên hỏi trước là lịch sự nhất.');
      await t.say({ ja: 'これは {御朱印|ごしゅいん}です。', romaji: 'Kore wa goshuin desu.', vi: 'Đây là goshuin, dấu son của chùa.' });
      await t.stamp('tera');
      await t.say({ ja: '{展望台|てんぼうだい}へは、{塔|とう}の {右|みぎ}の {階段|かいだん}を {上|のぼ}ってください。', romaji: 'Tenbōdai e wa, tō no migi no kaidan o nobotte kudasai.', vi: 'Muốn lên đài ngắm cảnh, con đi bậc thềm bên phải tháp nhé.' });
      await t.explain('Trên đài ngắm, quay lại nhìn: ngọn tháp, rừng hoa và núi Phú Sĩ nằm trong cùng một khung hình. Buổi nào lên cũng đáng.');
    },
  },
  {
    id: 'kiku', ja: '{菊|きく}さん', vi: 'Bà Kiku, quán bánh dango', pitch: 1.05,
    async talk(t) {
      if (t.flag('kiku:met')) {
        await t.say({ ja: 'あら、また {来|き}て くれたの。うれしい！', romaji: 'Ara, mata kite kureta no. Ureshii!', vi: 'Ơ kìa, cháu lại tới à. Bà vui quá!' });
        await t.choose('Bà gói cho bạn một xiên bánh. Bạn nói gì?', [
          { ja: 'ありがとうございます。', romaji: 'Arigatō gozaimasu.', vi: 'Cháu cảm ơn bà ạ.', ok: true },
          { ja: 'おやすみなさい。', romaji: 'Oyasuminasai.', vi: 'Chúc bà ngủ ngon.', why: 'おやすみなさい là lời chúc trước khi đi ngủ.' },
          { ja: 'いらっしゃいませ。', romaji: 'Irasshaimase.', vi: 'Kính chào quý khách.', why: 'いらっしゃいませ là câu người bán nói với khách. Bạn đang là khách mà.' },
        ]);
        await t.say(t.period >= 2 ? { ja: '{夜|よる}の {桜|さくら}も きれいよ。', romaji: 'Yoru no sakura mo kirei yo.', vi: 'Hoa ban đêm cũng đẹp lắm đấy.' } : { ja: '{気|き}を つけてね。', romaji: 'Ki o tsukete ne.', vi: 'Đi cẩn thận cháu nhé.' });
        return;
      }
      await t.say({ ja: 'いらっしゃい！ お{花見|はなみ}ですか。', romaji: 'Irasshai! Ohanami desu ka.', vi: 'Mời vào! Cháu đi ngắm hoa à?' });
      await t.say({ ja: 'お{団子|だんご}を {見|み}て。{一番|いちばん} {上|うえ}は {何色|なにいろ}？', romaji: 'Odango o mite. Ichiban ue wa naniiro?', vi: 'Nhìn xiên bánh xem. Viên trên cùng màu gì nào?' });
      await t.choose('Xiên bánh ba màu cắm trên quầy phía sau bà. Viên trên cùng màu gì?', [
        { ja: 'ピンクです。', romaji: 'Pinku desu.', vi: 'Màu hồng ạ.', ok: true },
        { ja: '{緑|みどり}です。', romaji: 'Midori desu.', vi: 'Màu xanh lá ạ.', why: '緑 (midori) là xanh lá, đó là viên dưới cùng.' },
        { ja: '{白|しろ}です。', romaji: 'Shiro desu.', vi: 'Màu trắng ạ.', why: '白 (shiro) là trắng, đó là viên ở giữa.' },
      ]);
      await t.say({ ja: 'そう！ {桜|さくら}の {色|いろ}ね。{何本|なんぼん} いりますか。', romaji: 'Sō! Sakura no iro ne. Nanbon irimasu ka.', vi: 'Đúng rồi, màu hoa anh đào đấy. Cháu lấy mấy xiên?' });
      await t.choose('Bạn muốn mua hai xiên. Vật dài như xiên, bút, ô thì đếm bằng 本.', [
        { ja: '{二本|にほん} ください。', romaji: 'Nihon kudasai.', vi: 'Cho cháu hai xiên ạ.', ok: true },
        { ja: '{二人|ふたり} ください。', romaji: 'Futari kudasai.', vi: 'Cho cháu hai người ạ.', why: '二人 là "hai người".' },
        { ja: '{二枚|にまい} ください。', romaji: 'Nimai kudasai.', vi: 'Cho cháu hai tờ ạ.', why: '枚 dùng đếm vật mỏng dẹt như vé, tờ giấy, cái đĩa.' },
      ]);
      t.setFlag('kiku:met');
      await t.say({ ja: 'はい、どうぞ。{塔|とう}まで がんばってね！', romaji: 'Hai, dōzo. Tō made ganbatte ne!', vi: 'Của cháu đây. Cố leo tới ngọn tháp nhé!' });
    },
  },
  {
    id: 'minami', ja: '{南|みなみ}さん', vi: 'Chị Minami, người chụp ảnh trên đài ngắm', pitch: 1.16,
    async talk(t) {
      if (t.flag('minami:met')) {
        await t.say(t.period === 3
          ? { ja: '{夜|よる}の {塔|とう}は {明|あか}るくて、きれいですね。', romaji: 'Yoru no tō wa akarukute, kirei desu ne.', vi: 'Tháp ban đêm sáng đèn, đẹp nhỉ.' }
          : t.period === 2 ? { ja: 'もうすぐ {夜|よる}です。{塔|とう}に {明|あ}かりが つきますよ。', romaji: 'Mō sugu yoru desu. Tō ni akari ga tsukimasu yo.', vi: 'Sắp tối rồi. Tháp sẽ lên đèn đấy.' }
            : { ja: '{今日|きょう}は {富士山|ふじさん}が よく {見|み}えますね。', romaji: 'Kyō wa Fujisan ga yoku miemasu ne.', vi: 'Hôm nay nhìn núi Phú Sĩ rõ nhỉ.' });
        await t.choose('Đáp lại để đồng tình với chị ấy.', [
          { ja: 'そうですね。', romaji: 'Sō desu ne.', vi: 'Đúng vậy nhỉ.', ok: true },
          { ja: 'そうですか。', romaji: 'Sō desu ka.', vi: 'Vậy à.', why: 'そうですか là phản ứng khi vừa nghe một điều mới. Muốn đồng tình thì kết thúc bằng ね: そうですね。' },
          { ja: 'どういたしまして。', romaji: 'Dō itashimashite.', vi: 'Không có gì.', why: 'どういたしまして dùng để đáp lại lời cảm ơn.' },
        ]);
        return;
      }
      await greet(t, 'chị Minami');
      await t.say({ ja: 'すごい {景色|けしき}でしょう？ {写真|しゃしん}を {撮|と}りましょうか。', romaji: 'Sugoi keshiki deshō? Shashin o torimashō ka.', vi: 'Cảnh tuyệt chứ? Để tôi chụp ảnh cho bạn nhé?' });
      await t.choose('Chị ấy ngỏ ý chụp giúp bạn. Nhận lời thế nào cho lịch sự?', [
        { ja: 'はい、お{願|ねが}いします。', romaji: 'Hai, onegai shimasu.', vi: 'Vâng, nhờ chị ạ.', ok: true },
        { ja: 'はい、{撮|と}りました。', romaji: 'Hai, torimashita.', vi: 'Vâng, tôi đã chụp rồi.', why: '撮りました là thì quá khứ: "đã chụp". Nhận lời giúp đỡ thì nói お願いします.' },
        { ja: 'いいえ、{写真|しゃしん}です。', romaji: 'Iie, shashin desu.', vi: 'Không, đây là bức ảnh.', why: 'Câu này nghĩa là "không, là ảnh", chưa trả lời lời mời 〜ましょうか.' },
      ]);
      await t.explain('Động từ ở dạng 〜ましょうか dùng để ngỏ ý giúp: 撮りましょうか "để tôi chụp giúp nhé", 持ちましょうか "để tôi xách giúp nhé".');
      await t.say({ ja: 'はい、チーズ！', romaji: 'Hai, chīzu!', vi: 'Nào, cười lên!' });
      await t.say({ ja: '{左|ひだり}は {富士山|ふじさん}、{右|みぎ}は {五重塔|ごじゅうのとう}。{最高|さいこう}です！', romaji: 'Hidari wa Fujisan, migi wa gojū-no-tō. Saikō desu!', vi: 'Bên trái là núi Phú Sĩ, bên phải là tháp năm tầng. Tuyệt vời!' });
      t.setFlag('minami:met');
      await t.explain('Đứng cạnh lan can rồi nhấn E ở chữ 絶景 để mở khung hình đẹp nhất của chùa. Thử đổi buổi trong ngày và chụp một tấm bưu ảnh.');
    },
  },
];

export const temple: RegionContent = {
  words, npcs,
  // Nhận dấu xong thì mời lên đài ngắm trước, thay vì chỉ tới điểm ngắm nào gần nhất
  goal: (t) => (t.hasStamp('tera') && !t.flag('minami:met') ? { text: 'Lên đài ngắm cảnh sau tháp, xem tháp và núi Phú Sĩ chung một khung hình', npc: 'minami' } : null),
  afterInspect: (w, t) => {
    if (w.id !== 'tr-kane' || t.flag('tera:kane')) return null;
    t.setFlag('tera:kane');
    return 'Bạn vừa đánh chuông chùa. Tiếng ngân còn vọng xuống tận thung lũng.';
  },
};
