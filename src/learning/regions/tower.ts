import { greet } from '../greet';
import type { NpcSpec, RegionContent, Word } from '../types';

/** Mỗi từ gắn với một vật có thật quanh Tháp Tokyo (xem Tower.register). */
const words: Word[] = [
  { id: 'tk-takushi', ja: 'タクシー', romaji: 'takushī', vi: 'xe taxi', root: 'Từ mượn: taxi', ex: { ja: 'タクシーで ホテルへ {帰|かえ}ります。', romaji: 'Takushī de hoteru e kaerimasu.', vi: 'Tôi về khách sạn bằng taxi.' }, note: 'Cửa sau bên trái do tài xế đóng mở, khách không cần chạm vào.' },
  { id: 'tk-shingo', ja: '{信号|しんごう}', romaji: 'shingō', vi: 'đèn giao thông', root: 'Hán Việt: Tín hiệu', ex: { ja: '{信号|しんごう}が {青|あお}です。{道|みち}を {渡|わた}りましょう。', romaji: 'Shingō ga ao desu. Michi o watarimashō.', vi: 'Đèn xanh rồi. Mình qua đường thôi.' }, note: 'Người Nhật gọi đèn xanh lá là 青 (ao). Ngày xưa từ này chỉ chung cả xanh lá lẫn xanh dương.' },
  { id: 'tk-bento', ja: 'お{弁当|べんとう}', romaji: 'obentō', vi: 'cơm hộp', root: 'Hán Việt: Biện đương', ex: { ja: '{公園|こうえん}で お{弁当|べんとう}を {食|た}べます。', romaji: 'Kōen de obentō o tabemasu.', vi: 'Tôi ăn cơm hộp ở công viên.' }, note: 'Chiếc hộp sơn đen giữa tấm bạt đựng cơm nắm, cá hồi và rau. Cơm hộp mang đi ngắm hoa gọi là 花見弁当 (hanami bentō).' },
  { id: 'tk-tawa', ja: 'タワー', romaji: 'tawā', vi: 'tháp cao kiểu hiện đại', root: 'Từ mượn: tower', ex: { ja: 'あの {赤|あか}い タワーは とても {高|たか}いです。', romaji: 'Ano akai tawā wa totemo takai desu.', vi: 'Tòa tháp màu đỏ kia rất cao.' }, note: 'Tháp Tokyo cao 333 m. Dấu ー kéo dài âm cuối: tawā.' },
  { id: 'tk-basutei', ja: 'バス{停|てい}', romaji: 'basutei', vi: 'trạm xe buýt', root: 'Từ mượn: bus; 停 là Đình', ex: { ja: 'バス{停|てい}で バスを {待|ま}ちます。', romaji: 'Basutei de basu o machimasu.', vi: 'Tôi chờ xe buýt ở trạm.' }, note: 'Bảng giờ dưới tấm biển tròn đọc từ trái sang: số đầu là giờ, các số sau là phút. Chữ 停 nghĩa là dừng lại, như trong "đình chỉ".' },
  { id: 'tk-omamori', ja: 'お{守|まも}り', romaji: 'omamori', vi: 'bùa cầu may', root: 'Hán Việt: Thủ (chữ 守)', ex: { ja: 'この お{守|まも}りを {一|ひと}つ ください。', romaji: 'Kono omamori o hitotsu kudasai.', vi: 'Cho tôi một lá bùa này ạ.' }, note: 'Quầy này là 授与所 (juyosho), nơi chùa 増上寺 (Zōjō-ji) trao bùa. Người Nhật thường giữ bùa khoảng một năm rồi mang trả lại chùa.' },
  { id: 'tk-deguchi', ja: '{出口|でぐち}', romaji: 'deguchi', vi: 'lối ra, cửa ra', root: 'Hán Việt: Xuất khẩu', ex: { ja: '{出口|でぐち}は どこですか。', romaji: 'Deguchi wa doko desu ka.', vi: 'Lối ra ở đâu ạ?' }, note: 'Đây là lối ra A4 của ga 芝公園. Dưới chân cầu thang có tấm biển 夜間は A3 出口へ: ban đêm, xin dùng lối ra A3. Âm Hán Việt là "xuất khẩu" nhưng tiếng Nhật chỉ có nghĩa là lối ra.' },
  { id: 'tk-oto', ja: '{音|おと}', romaji: 'oto', vi: 'âm thanh, tiếng động', root: 'Hán Việt: Âm', ex: { ja: '{鐘|かね}の {音|おと}が {聞|き}こえます。', romaji: 'Kane no oto ga kikoemasu.', vi: 'Tôi nghe thấy tiếng chuông.' }, note: 'Bạn vừa làm chày gỗ đung đưa: đợi một nhịp rồi nghe chuông ngân. Quả chuông đồng này đúc năm 1673, nặng khoảng 15 tấn.' },
  { id: 'tk-kazaguruma', ja: '{風車|かざぐるま}', romaji: 'kazaguruma', vi: 'chong chóng', root: 'Hán Việt: Phong xa', ex: { ja: '{風|かぜ}で {風車|かざぐるま}が {回|まわ}ります。', romaji: 'Kaze de kazaguruma ga mawarimasu.', vi: 'Chong chóng quay trong gió.' }, note: 'Ở chùa này, cha mẹ đặt chong chóng bên tượng Địa Tạng để tưởng nhớ và cầu bình an cho con.' },
  { id: 'tk-momiji', ja: 'もみじ', romaji: 'momiji', vi: 'cây phong, lá phong', root: 'Hán Việt: Hồng diệp (chữ 紅葉)', ex: { ja: 'もみじの {葉|は}は {小|ちい}さいです。', romaji: 'Momiji no ha wa chiisai desu.', vi: 'Lá phong thì nhỏ.' }, note: 'Khe suối này tên là もみじ谷 (Momiji-dani), "khe lá phong". Mùa xuân lá xanh non, có vài cây lá đỏ sẵn; đến cuối tháng 11 cả khe mới đỏ rực.' },
  { id: 'tk-koinobori', ja: '{鯉|こい}のぼり', romaji: 'koinobori', vi: 'cờ cá chép', root: 'Hán Việt: Lý (chữ 鯉); のぼり là thuần Nhật', ex: { ja: '{鯉|こい}のぼりが たくさん あります。', romaji: 'Koinobori ga takusan arimasu.', vi: 'Có rất nhiều cờ cá chép.' }, note: 'Treo dịp Tết Thiếu nhi 5/5 để mong trẻ khỏe mạnh. Ở đây có 333 con, bằng số mét của tháp.' },
  { id: 'tk-omiyage', ja: 'お{土産|みやげ}', romaji: 'omiyage', vi: 'quà mang về', root: 'Hán Việt: Thổ sản', ex: { ja: '{母|はは}に お{土産|みやげ}を {買|か}います。', romaji: 'Haha ni omiyage o kaimasu.', vi: 'Tôi mua quà cho mẹ.' }, note: 'Cách đọc みやげ là đặc biệt, phải nhớ cả cụm. Người Nhật đi chơi xa thường mua quà cho gia đình và đồng nghiệp.' },
  { id: 'tk-erebeta', ja: 'エレベーター', romaji: 'erebētā', vi: 'thang máy', root: 'Từ mượn: elevator', ex: { ja: 'エレベーターで {上|うえ}へ {行|い}きます。', romaji: 'Erebētā de ue e ikimasu.', vi: 'Tôi đi lên trên bằng thang máy.' }, note: 'Trợ từ で chỉ phương tiện: "bằng thang máy".' },
  { id: 'tk-tenbodai', ja: '{展望台|てんぼうだい}', romaji: 'tenbōdai', vi: 'đài quan sát', root: 'Hán Việt: Triển vọng đài', ex: { ja: '{展望台|てんぼうだい}から {海|うみ}が {見|み}えます。', romaji: 'Tenbōdai kara umi ga miemasu.', vi: 'Từ đài quan sát nhìn thấy được biển.' }, note: 'Chữ 台 là "đài" trong "đài quan sát". Biển ở phía đông nam, sau dãy nhà cao tầng.' },
  { id: 'tk-mado', ja: '{窓|まど}', romaji: 'mado', vi: 'cửa sổ', root: 'Hán Việt: Song', ex: { ja: '{窓|まど}の {下|した}に {車|くるま}が {見|み}えます。', romaji: 'Mado no shita ni kuruma ga miemasu.', vi: 'Phía dưới cửa sổ nhìn thấy ô tô.' }, note: 'Chữ "song" có trong "song cửa". Ô kính dưới sàn này nhìn thẳng xuống chân tháp.' },
  { id: 'tk-biru', ja: 'ビル', romaji: 'biru', vi: 'tòa nhà cao tầng', root: 'Từ mượn: building', ex: { ja: 'あの ビルは タワーより {低|ひく}いです。', romaji: 'Ano biru wa tawā yori hikui desu.', vi: 'Tòa nhà kia thấp hơn tháp.' }, note: 'Đừng nhầm với ビール (bīru) nghĩa là bia: chỉ khác nhau một dấu ー.' },
];

const npcs: NpcSpec[] = [
  {
    id: 'aoi', ja: 'あおい', vi: 'Aoi, hướng dẫn viên của tháp', pitch: 1.2, stamp: 'tawa', goal: 'Gặp Aoi trước cửa Tháp Tokyo',
    async talk(t) {
      if (t.hasStamp('tawa')) {
        t.bow();
        if (t.period >= 2) {
          await t.say({ ja: 'タワーの {光|ひかり}、きれいですね。', romaji: 'Tawā no hikari, kirei desu ne.', vi: 'Ánh đèn của tháp đẹp nhỉ.' });
          await t.choose('Aoi đang ngước nhìn tháp. Bạn đáp lại thế nào?', [
            { ja: 'ええ、とても きれいです。', romaji: 'Ē, totemo kirei desu.', vi: 'Vâng, đẹp lắm ạ.', ok: true },
            { ja: 'いいえ、{結構|けっこう}です。', romaji: 'Iie, kekkō desu.', vi: 'Thôi, không cần đâu ạ.', why: 'いいえ、結構です dùng để từ chối khi được mời. Ở đây Aoi chỉ đang khen cảnh đẹp.' },
            { ja: 'おはようございます。', romaji: 'Ohayō gozaimasu.', vi: 'Chào buổi sáng ạ.', why: 'おはようございます chỉ dùng buổi sáng, mà đèn thì đã sáng rồi.' },
          ]);
        } else {
          await t.say({ ja: '{今日|きょう}は {上|うえ}から {富士山|ふじさん}が {見|み}えますよ。', romaji: 'Kyō wa ue kara Fujisan ga miemasu yo.', vi: 'Hôm nay từ trên cao nhìn thấy núi Phú Sĩ đấy.' });
          await t.choose('Tin vui! Bạn đáp lại thế nào?', [
            { ja: 'ほんとうですか。{見|み}たいです！', romaji: 'Hontō desu ka. Mitai desu!', vi: 'Thật ạ? Tôi muốn xem!', ok: true },
            { ja: 'ごちそうさまでした。', romaji: 'Gochisōsama deshita.', vi: 'Cảm ơn vì bữa ăn.', why: 'ごちそうさまでした là câu nói sau khi ăn xong.' },
            { ja: 'お{大事|だいじ}に。', romaji: 'Odaiji ni.', vi: 'Giữ gìn sức khỏe nhé.', why: 'お大事に là lời chúc dành cho người đang ốm.' },
          ]);
          await t.explain('Ra khỏi thang máy, bạn sang dãy cửa kính bên phải có chữ 南西 (tây nam) rồi nhìn ra tận chân trời.');
        }
        return;
      }
      await greet(t, 'cô hướng dẫn viên');
      await t.say({ ja: '{東京|とうきょう}タワーへ ようこそ。', romaji: 'Tōkyō Tawā e yōkoso.', vi: 'Chào mừng bạn đến với Tháp Tokyo.' });
      await t.say({ ja: '{鯉|こい}のぼりを {見|み}てください。{全部|ぜんぶ}で {何匹|なんびき}ですか。', romaji: 'Koinobori o mite kudasai. Zenbu de nanbiki desu ka.', vi: 'Bạn nhìn đàn cờ cá chép xem. Có tất cả bao nhiêu con?' });
      await t.choose('Số cá đúng bằng số mét của tháp. Chưa nhớ thì nhấn Esc, ra xem tấm bảng khung đỏ ở quảng trường rồi quay lại.', [
        { ja: '{三十三匹|さんじゅうさんびき}です。', romaji: 'Sanjūsan-biki desu.', vi: '33 con ạ.', why: '三十三 là 33. Tháp cao hơn thế nhiều: số trăm là 百 (hyaku).' },
        { ja: '{百三十三匹|ひゃくさんじゅうさんびき}です。', romaji: 'Hyaku sanjūsan-biki desu.', vi: '133 con ạ.', why: '百三十三 là 133. Thử xem lại con số ở đỉnh tháp trên tấm bảng.' },
        { ja: '{三百三十三匹|さんびゃくさんじゅうさんびき}です。', romaji: 'Sanbyaku sanjūsan-biki desu.', vi: '333 con ạ.', ok: true },
      ]);
      await t.explain('百 là hyaku, nhưng 三百 đọc là sanbyaku. Con cá đếm bằng 匹: 一匹 (ippiki), 二匹 (nihiki), 三匹 (sanbiki).');
      await t.say({ ja: 'はい、そうです！ では、タワーは {何色|なにいろ}ですか。', romaji: 'Hai, sō desu! Dewa, tawā wa naniiro desu ka.', vi: 'Vâng, đúng rồi! Thế tháp màu gì ạ?' });
      await t.choose('Ngước lên nhìn tháp rồi trả lời.', [
        { ja: '{青|あお}と {白|しろ}です。', romaji: 'Ao to shiro desu.', vi: 'Xanh dương và trắng ạ.', why: '青 (ao) là màu xanh dương, màu của bầu trời.' },
        { ja: '{赤|あか}と {白|しろ}です。', romaji: 'Aka to shiro desu.', vi: 'Đỏ và trắng ạ.', ok: true },
        { ja: '{黒|くろ}と {黄色|きいろ}です。', romaji: 'Kuro to kiiro desu.', vi: 'Đen và vàng ạ.', why: '黒 (kuro) là màu đen, 黄色 (kiiro) là màu vàng.' },
      ]);
      await t.explain('Màu sơn thật tên là "cam quốc tế", được chọn để máy bay dễ nhìn thấy tháp. Dù vậy, người Nhật vẫn quen gọi là 赤い タワー.');
      await t.arrange('Bạn muốn lên đài quan sát. Xếp câu: "Tôi muốn đi lên trên."', [
        { ja: '{上|うえ}', romaji: 'ue', vi: 'phía trên' },
        { ja: 'へ', romaji: 'e', vi: 'trợ từ chỉ hướng' },
        { ja: '{行|い}きたい', romaji: 'ikitai', vi: 'muốn đi' },
        { ja: 'です', romaji: 'desu', vi: 'ạ (lịch sự)' },
      ], { ja: '{上|うえ}へ {行|い}きたいです。', romaji: 'Ue e ikitai desu.', vi: 'Tôi muốn đi lên trên.' }, '行きます là "đi", đổi ます thành たい thì thành "muốn đi".');
      await t.say({ ja: 'エレベーターが まいります。{上|うえ}へ まいります。', romaji: 'Erebētā ga mairimasu. Ue e mairimasu.', vi: '' }, { hideVi: true });
      await t.choose('Aoi vừa nói thử câu thông báo trong thang máy. Thang sẽ đi hướng nào?', [
        { ja: '↓', romaji: '', vi: 'đi xuống', why: 'Đi xuống là {下|した}へ まいります (shita e mairimasu). Câu vừa rồi có chữ ue.' },
        { ja: '↑', romaji: '', vi: 'đi lên', ok: true },
        { ja: '→', romaji: '', vi: 'rẽ phải', why: 'Bên phải là {右|みぎ} (migi). Câu vừa rồi có chữ ue, nghĩa là phía trên.' },
      ]);
      await t.explain('まいります là cách nói khiêm nhường của 行きます và 来ます. Bạn sẽ nghe câu này trong thang máy và nhà ga khắp Nhật Bản.');
      t.bow();
      await t.say({ ja: 'エレベーターは あちらです。{行|い}ってらっしゃい！', romaji: 'Erebētā wa achira desu. Itterasshai!', vi: 'Thang máy ở đằng kia ạ. Chúc bạn đi vui!' });
      await t.stamp('tawa');
      await t.explain('Cửa thang máy nằm giữa mặt tiền, dưới hàng chữ 東京タワー. Lên tới nơi, nhớ đi cầu thang xuống tầng dưới của đài: ở đó có ô kính dưới sàn, và thang máy đưa bạn về mặt đất.');
    },
  },
  {
    id: 'haruto', ja: 'はると', vi: 'Haruto, anh sinh viên ngắm hoa', pitch: 0.85,
    async talk(t) {
      if (t.flag('haruto:met')) {
        await t.say({ ja: 'さくらは もうすぐ {終|お}わりですね。', romaji: 'Sakura wa mō sugu owari desu ne.', vi: 'Hoa anh đào sắp tàn rồi nhỉ.' });
        await t.choose('Haruto nhìn cánh hoa rơi, giọng hơi tiếc. Bạn đáp lại thế nào?', [
          { ja: 'そうですね。{少|すこ}し さびしいです。', romaji: 'Sō desu ne. Sukoshi sabishii desu.', vi: 'Đúng vậy nhỉ. Hơi buồn một chút.', ok: true },
          { ja: 'おめでとうございます。', romaji: 'Omedetō gozaimasu.', vi: 'Xin chúc mừng.', why: 'おめでとうございます là lời chúc mừng, không hợp lúc người ta đang tiếc.' },
          { ja: 'いらっしゃいませ。', romaji: 'Irasshaimase.', vi: 'Kính chào quý khách.', why: 'いらっしゃいませ là câu chủ quán chào khách.' },
        ]);
        await t.say({ ja: 'また {来年|らいねん}、{見|み}ましょう。', romaji: 'Mata rainen, mimashō.', vi: 'Sang năm mình lại cùng ngắm nhé.' });
        return;
      }
      await greet(t, 'Haruto');
      await t.say({ ja: 'いっしょに お{花見|はなみ}を しませんか。', romaji: 'Issho ni ohanami o shimasen ka.', vi: 'Bạn ngồi ngắm hoa cùng mình không?' });
      await t.choose('Haruto đang rủ bạn: 〜ませんか là lời mời. Nhận lời thế nào?', [
        { ja: 'はい、ありがとうございます。', romaji: 'Hai, arigatō gozaimasu.', vi: 'Vâng, cảm ơn anh.', ok: true },
        { ja: 'はい、さようなら。', romaji: 'Hai, sayōnara.', vi: 'Vâng, tạm biệt.', why: 'さようなら là lời chào khi chia tay.' },
        { ja: 'すみません、いくらですか。', romaji: 'Sumimasen, ikura desu ka.', vi: 'Xin lỗi, bao nhiêu tiền ạ?', why: 'いくらですか dùng để hỏi giá. Haruto đang mời bạn, không bán gì cả.' },
      ]);
      await t.say({ ja: 'お{団子|だんご}を どうぞ。', romaji: 'Odango o dōzo.', vi: 'Mời bạn ăn bánh dango.' });
      await t.say({ ja: 'ところで、タワーを {見|み}てください。お{寺|てら}は {右|みぎ}ですか、{左|ひだり}ですか。', romaji: 'Tokoro de, tawā o mite kudasai. Otera wa migi desu ka, hidari desu ka.', vi: 'À này, bạn nhìn về phía tháp xem. Chùa ở bên phải hay bên trái?' });
      await t.choose('Quay mặt về phía tháp. Mái chùa nằm bên nào?', [
        { ja: '{右|みぎ}です。', romaji: 'Migi desu.', vi: 'Bên phải ạ.', ok: true },
        { ja: '{左|ひだり}です。', romaji: 'Hidari desu.', vi: 'Bên trái ạ.', why: '左 (hidari) là bên trái, phía đó chỉ có hàng cây xanh. Mái ngói lớn nằm phía bên kia.' },
      ]);
      await t.say({ ja: 'そう、{右|みぎ}です。{夜|よる}の お{寺|てら}も きれいですよ。', romaji: 'Sō, migi desu. Yoru no otera mo kirei desu yo.', vi: 'Đúng, bên phải. Chùa buổi tối cũng đẹp lắm đó.' });
      t.setFlag('haruto:met');
      await t.explain('Mẹo nhớ: chữ 右 có 口 (cái miệng), tay phải cầm đũa đưa thức ăn vào miệng.');
    },
  },
];

/** Đã lên tới đài: xem một từ chỉ có ở trên cao. */
const ALOFT = ['tk-tenbodai', 'tk-mado', 'tk-biru'];
export const tower: RegionContent = {
  words, npcs,
  afterInspect: (w, t) => { if (ALOFT.includes(w.id)) t.setFlag('tower:aloft'); return null; },
  // Lời chia tay của Aoi là "lên trên nhé": nhiệm vụ kế tiếp đưa người chơi vào thang máy ngay sau lưng cô
  afterGate: (id, t) => { if (id === 'g-up') t.setFlag('tower:aloft'); },
  goal: (t) => (t.hasStamp('tawa') && !t.flag('tower:aloft') ? { text: 'Vào thang máy cạnh Aoi, lên đài quan sát 150 m', spot: 'g-up' } : null),
};
