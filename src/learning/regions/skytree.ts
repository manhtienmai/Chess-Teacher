import { greet } from '../greet';
import type { NpcSpec, RegionContent, Word } from '../types';

/** Mỗi từ gắn với một vật có thật trong vùng (xem SkytreeRegion.buildSpots). */
const words: Word[] = [
  { id: 'chizu', ja: '{地図|ちず}', romaji: 'chizu', vi: 'bản đồ', root: 'Hán Việt: Địa đồ', ex: { ja: '{地図|ちず}を {見|み}せてください。', romaji: 'Chizu o misete kudasai.', vi: 'Cho tôi xem bản đồ với ạ.' }, note: 'Chấm đỏ 現在地 (genzaichi) trên bảng là chỗ bạn đang đứng.' },
  { id: 'kaminari', ja: '{雷|かみなり}', romaji: 'kaminari', vi: 'sấm sét', root: 'Hán Việt: Lôi', ex: { ja: '{雷|かみなり}の {音|おと}が {大|おお}きいです。', romaji: 'Kaminari no oto ga ōkii desu.', vi: 'Tiếng sấm to.' }, note: '雷門 (Kaminarimon) nghĩa là "cổng Sấm". Pho tượng bên trái là thần Sấm, đeo vòng trống sau lưng.' },
  { id: 'kaze', ja: '{風|かぜ}', romaji: 'kaze', vi: 'gió', root: 'Hán Việt: Phong', ex: { ja: '{今日|きょう}は {風|かぜ}が {強|つよ}いです。', romaji: 'Kyō wa kaze ga tsuyoi desu.', vi: 'Hôm nay gió mạnh.' }, note: 'Pho tượng bên phải cổng là thần Gió, ôm một chiếc túi căng đầy gió.' },
  { id: 'mise', ja: '{店|みせ}', romaji: 'mise', vi: 'cửa hàng', root: 'Hán Việt: Điếm', ex: { ja: 'あの {店|みせ}は {何時|なんじ}までですか。', romaji: 'Ano mise wa nan-ji made desu ka.', vi: 'Cửa hàng kia mở đến mấy giờ ạ?' }, note: 'Tên phố Nakamise có chính từ này: các cửa hàng nằm trên lối vào chùa.' },
  { id: 'inoru', ja: '{祈|いの}る', romaji: 'inoru', vi: 'cầu nguyện', root: 'Hán Việt: Kỳ', ex: { ja: '{家族|かぞく}の {健康|けんこう}を {祈|いの}ります。', romaji: 'Kazoku no kenkō o inorimasu.', vi: 'Tôi cầu cho gia đình khoẻ mạnh.' }, note: 'Ở chùa chỉ chắp tay rồi cúi đầu, không vỗ tay. Vỗ tay hai cái là cách lễ ở đền Thần đạo.' },
  { id: 'okashi', ja: 'お{菓子|かし}', romaji: 'okashi', vi: 'bánh kẹo', root: 'Hán Việt: Quả tử', ex: { ja: 'お{菓子|かし}を {二|ふた}つ {買|か}いました。', romaji: 'Okashi o futatsu kaimashita.', vi: 'Tôi đã mua hai cái bánh.' }, note: 'Món nổi tiếng ở đây là 人形焼 (ningyōyaki), bánh nướng nhân đậu đỏ hình đèn lồng, chim bồ câu, ngôi tháp.' },
  { id: 'hanami', ja: '{花見|はなみ}', romaji: 'hanami', vi: 'ngắm hoa anh đào', root: 'Hán Việt: Hoa kiến', ex: { ja: '{友|とも}だちと {花見|はなみ}を します。', romaji: 'Tomodachi to hanami o shimasu.', vi: 'Tôi đi ngắm hoa với bạn.' }, note: 'Bờ sông Sumida là nơi ngắm hoa nổi tiếng từ thời Edo.' },
  { id: 'kawa', ja: '{川|かわ}', romaji: 'kawa', vi: 'con sông', root: 'Hán Việt: Xuyên', ex: { ja: '{川|かわ}の {水|みず}は {冷|つめ}たいです。', romaji: 'Kawa no mizu wa tsumetai desu.', vi: 'Nước sông lạnh.' }, note: 'Ba nét chữ 川 vẽ dòng nước chảy. Trong nhiều tên sông, kawa đổi thành gawa: 隅田川 (Sumidagawa).' },
  { id: 'yakatabune', ja: '{屋形船|やかたぶね}', romaji: 'yakatabune', vi: 'thuyền có mui, treo đèn lồng', root: 'Hán Việt: Ốc hình thuyền', ex: { ja: '{屋形船|やかたぶね}で {晩|ばん}ご{飯|はん}を {食|た}べます。', romaji: 'Yakatabune de bangohan o tabemasu.', vi: 'Tôi ăn tối trên thuyền.' }, note: '船 đứng một mình đọc là fune, ghép sau từ thuần Nhật thì thường đổi thành bune. Trong từ Hán Nhật như 遊覧船 (yūransen), nó đọc là sen.' },
  { id: 'hikari', ja: '{光|ひかり}', romaji: 'hikari', vi: 'ánh sáng', root: 'Hán Việt: Quang', ex: { ja: '{塔|とう}の {光|ひかり}が きれいです。', romaji: 'Tō no hikari ga kirei desu.', vi: 'Ánh sáng của tháp đẹp quá.' }, note: 'Buổi tối, đứng trên cầu một lúc sẽ thấy tháp đổi màu: hồng, xanh, tím rồi cam.' },
  { id: 'shashin', ja: '{写真|しゃしん}', romaji: 'shashin', vi: 'bức ảnh', root: 'Hán Việt: Tả chân', ex: { ja: 'ここで {写真|しゃしん}を {撮|と}りましょう。', romaji: 'Koko de shashin o torimashō.', vi: 'Mình chụp ảnh ở đây nhé.' }, note: 'Số 634 trên bảng đọc là mu-sa-shi, trùng với Musashi, tên cũ của vùng đất này.' },
  { id: 'ue', ja: '{上|うえ}', romaji: 'ue', vi: 'phía trên', root: 'Hán Việt: Thượng', ex: { ja: '{橋|はし}の {上|うえ}から {塔|とう}が {見|み}えます。', romaji: 'Hashi no ue kara tō ga miemasu.', vi: 'Từ trên cầu nhìn thấy ngọn tháp.' }, note: 'Nhân viên thang máy nói 上へまいります (ue e mairimasu): thang máy đi lên ạ. Trợ từ へ đọc là "e".' },
  { id: 'shita', ja: '{下|した}', romaji: 'shita', vi: 'phía dưới', root: 'Hán Việt: Hạ', ex: { ja: '{下|した}に {川|かわ}が {見|み}えます。', romaji: 'Shita ni kawa ga miemasu.', vi: 'Phía dưới nhìn thấy con sông.' }, note: 'Ô sàn này bằng kính. 上 và 下 là một cặp trái nghĩa dễ nhớ.' },
  { id: 'machi', ja: '{町|まち}', romaji: 'machi', vi: 'thị trấn, khu phố', root: 'Hán Việt: Đinh', ex: { ja: '{夜|よる}の {町|まち}は きれいです。', romaji: 'Yoru no machi wa kirei desu.', vi: 'Phố phường về đêm rất đẹp.' }, note: 'Khu Asakusa thuộc 下町 (shitamachi), khu phố bình dân lâu đời của Tokyo.' },
  { id: 'saka', ja: '{坂|さか}', romaji: 'saka', vi: 'con dốc', root: 'Hán Việt: Phản', ex: { ja: '{坂|さか}を ゆっくり {上|のぼ}ります。', romaji: 'Saka o yukkuri noborimasu.', vi: 'Tôi chậm rãi đi lên dốc.' }, note: 'Hành lang kính này là một con dốc thoải dài 110 m, từ tầng 445 lên tầng 450.' },
];

const npcs: NpcSpec[] = [
  {
    id: 'sendo', ja: '{船頭|せんどう}さん', vi: 'Bác Gen, người lái đò', pitch: 0.65, stamp: 'sumida', goal: 'Gặp bác lái đò ở bến thuyền bên sông',
    async talk(t) {
      await greet(t, 'bác Gen');
      if (t.hasStamp('sumida')) {
        const other = t.flag('sendo:turn');
        t.setFlag('sendo:turn', !other);
        if (other) {
          await t.say({ ja: '{私|わたし}の {船|ふね}の ちょうちんは {何色|なにいろ}ですか。', romaji: 'Watashi no fune no chōchin wa naniiro desu ka.', vi: 'Đèn lồng trên thuyền của tôi màu gì nào?' });
          await t.choose('Nhìn chiếc thuyền đang đậu ở bến.', [
            { ja: '{赤|あか}です。', romaji: 'Aka desu.', vi: 'Màu đỏ ạ.', ok: true },
            { ja: '{青|あお}です。', romaji: 'Ao desu.', vi: 'Màu xanh ạ.', why: '青 (ao) là màu xanh dương.' },
            { ja: '{黒|くろ}です。', romaji: 'Kuro desu.', vi: 'Màu đen ạ.', why: '黒 (kuro) là màu đen.' },
          ]);
          await t.say({ ja: 'そうです。{夜|よる}は もっと きれいですよ。', romaji: 'Sō desu. Yoru wa motto kirei desu yo.', vi: 'Đúng rồi. Ban đêm còn đẹp hơn nữa đấy.' });
          return;
        }
        await t.say({ ja: '{今日|きょう}は どこへ {行|い}きますか。', romaji: 'Kyō wa doko e ikimasu ka.', vi: 'Hôm nay bạn đi đâu?' });
        await t.choose('Bạn muốn sang bên kia sông, tới ngọn tháp.', [
          { ja: 'スカイツリーへ {行|い}きます。', romaji: 'Sukaitsurī e ikimasu.', vi: 'Tôi đi tới Skytree.', ok: true },
          { ja: 'スカイツリーで {行|い}きます。', romaji: 'Sukaitsurī de ikimasu.', vi: 'Tôi đi bằng Skytree.', why: 'で chỉ phương tiện, như バスで 行きます là đi bằng xe buýt. Nơi muốn tới thì dùng へ.' },
          { ja: 'スカイツリーから {来|き}ました。', romaji: 'Sukaitsurī kara kimashita.', vi: 'Tôi từ Skytree tới.', why: 'から là "từ". Muốn nói nơi mình đi tới thì dùng へ.' },
        ]);
        await t.say({ ja: 'いいですね。{気|き}を つけて！', romaji: 'Ii desu ne. Ki o tsukete!', vi: 'Hay đấy. Đi cẩn thận nhé!' });
        return;
      }
      await t.say({ ja: '{私|わたし}は {船頭|せんどう}の げんです。', romaji: 'Watashi wa sendō no Gen desu.', vi: 'Tôi là Gen, người lái đò.' });
      await t.say({ ja: '{川|かわ}の むこうを {見|み}てください。あの {塔|とう}は {何|なん}ですか。', romaji: 'Kawa no mukō o mite kudasai. Ano tō wa nan desu ka.', vi: 'Hãy nhìn sang bên kia sông. Ngọn tháp kia là gì nào?' });
      await t.choose('Nhìn sang bờ bên kia rồi trả lời.', [
        { ja: 'スカイツリーです。', romaji: 'Sukaitsurī desu.', vi: 'Là Skytree ạ.', ok: true },
        { ja: 'お{寺|てら}です。', romaji: 'Otera desu.', vi: 'Là ngôi chùa ạ.', why: 'お寺 (otera) là ngôi chùa. Chùa Sensō-ji nằm phía sau lưng bạn.' },
        { ja: '{橋|はし}です。', romaji: 'Hashi desu.', vi: 'Là cây cầu ạ.', why: '橋 (hashi) là cây cầu. Cây cầu đỏ nằm bên tay phải khi nhìn ra sông.' },
      ]);
      await t.say({ ja: 'そうです。じゃあ、{赤|あか}い {橋|はし}に アーチが いくつ ありますか。', romaji: 'Sō desu. Jā, akai hashi ni āchi ga ikutsu arimasu ka.', vi: 'Đúng rồi. Thế cây cầu đỏ có mấy nhịp vòm?' });
      await t.choose('Đếm số vòm dưới cầu. Muốn nhìn kỹ, nhấn Esc ra lan can đếm rồi quay lại.', [
        { ja: '{二|ふた}つです。', romaji: 'Futatsu desu.', vi: 'Hai ạ.', why: '二つ (futatsu) là hai. Giữa sông có hai trụ, vậy có mấy vòm?' },
        { ja: '{三|みっ}つです。', romaji: 'Mittsu desu.', vi: 'Ba ạ.', ok: true },
        { ja: '{五|いつ}つです。', romaji: 'Itsutsu desu.', vi: 'Năm ạ.', why: '五つ (itsutsu) là năm. Đếm lại thử xem.' },
      ]);
      await t.say({ ja: 'スカイツリーは ろっぴゃくさんじゅうよん メートルです。', romaji: 'Sukaitsurī wa roppyaku sanjūyon mētoru desu.', vi: '' }, { hideVi: true });
      await t.choose('Bác Gen vừa nói tháp cao bao nhiêu?', [
        { ja: '333 m', romaji: '', vi: '333 mét', why: '333 đọc là さんびゃくさんじゅうさん. Đó là chiều cao của Tháp Tokyo.' },
        { ja: '634 m', romaji: '', vi: '634 mét', ok: true },
        { ja: '364 m', romaji: '', vi: '364 mét', why: '364 đọc là さんびゃくろくじゅうよん. Con số bác nói bắt đầu bằng ろっぴゃく, sáu trăm.' },
      ]);
      await t.arrange('Bạn nhìn chiếc thuyền ở bến. Xếp câu: "Tôi lên thuyền này được không ạ?"', [
        { ja: 'この', romaji: 'kono', vi: 'này' },
        { ja: '{船|ふね}', romaji: 'fune', vi: 'thuyền' },
        { ja: 'に', romaji: 'ni', vi: 'trợ từ, dùng khi lên phương tiện' },
        { ja: '{乗|の}っても', romaji: 'notte mo', vi: 'dù có lên' },
        { ja: 'いいですか', romaji: 'ii desu ka', vi: 'có được không' },
      ], { ja: 'この {船|ふね}に {乗|の}っても いいですか。', romaji: 'Kono fune ni notte mo ii desu ka.', vi: 'Tôi lên thuyền này được không ạ?' }, 'この đứng ngay trước danh từ, tên phương tiện đứng trước に.');
      await t.say({ ja: 'いいですよ。どうぞ、お{乗|の}りください。', romaji: 'Ii desu yo. Dōzo, onori kudasai.', vi: 'Được chứ. Mời bạn lên thuyền.' });
      await t.explain('Xin phép thì dùng thể て rồi thêm も いいですか: 乗ります thành 乗っても いいですか, 食べます thành 食べても いいですか.');
      await t.stamp('sumida');
      await t.explain('Thuyền đậu ở cầu phao, đi xuống bậc thang bên lan can. Thuyền chạy qua gầm cầu đỏ rồi cập bờ đông. Từ đó đi bộ một đoạn là tới chân tháp, rồi đi thang máy lên đài ngắm cảnh.');
    },
  },
  {
    id: 'fumi', ja: 'ふみさん', vi: 'Cô Fumi, chủ quầy bánh', pitch: 1.12,
    async talk(t) {
      t.bow();
      if (t.flag('fumi:met')) {
        await t.say({ ja: 'お{菓子|かし}は おいしかったですか。', romaji: 'Okashi wa oishikatta desu ka.', vi: 'Bánh hôm trước có ngon không?' });
        await t.choose('Bánh rất ngon. Bạn trả lời thế nào?', [
          { ja: 'はい、おいしかったです。', romaji: 'Hai, oishikatta desu.', vi: 'Vâng, ngon lắm ạ.', ok: true },
          { ja: 'はい、おいしいでした。', romaji: 'Hai, oishii deshita.', vi: '(câu sai ngữ pháp)', why: 'Tính từ đuôi い ở quá khứ đổi い thành かった: おいしい thành おいしかった.' },
          { ja: 'いただきます。', romaji: 'Itadakimasu.', vi: 'Tôi xin phép dùng bữa.', why: 'いただきます nói trước khi ăn. Cô Fumi đang hỏi chuyện đã qua.' },
        ]);
        await t.say({ ja: 'よかった！ また {来|き}てくださいね。', romaji: 'Yokatta! Mata kite kudasai ne.', vi: 'Tốt quá! Lại ghé nhé.' });
        return;
      }
      await t.say({ ja: 'いらっしゃいませ！ {人形焼|にんぎょうやき}は いかがですか。', romaji: 'Irasshaimase! Ningyōyaki wa ikaga desu ka.', vi: 'Kính chào quý khách! Quý khách dùng bánh ningyōyaki không ạ?' });
      await t.choose('Bánh vừa ra khuôn, thơm mùi mật. Bạn hỏi giá thế nào?', [
        { ja: 'これは いくつですか。', romaji: 'Kore wa ikutsu desu ka.', vi: 'Cái này có mấy cái ạ?', why: 'いくつ (ikutsu) hỏi số lượng: mấy cái. Hỏi giá thì dùng いくら, chỉ khác âm cuối.' },
        { ja: 'これは いくらですか。', romaji: 'Kore wa ikura desu ka.', vi: 'Cái này bao nhiêu tiền ạ?', ok: true },
        { ja: 'これは どこですか。', romaji: 'Kore wa doko desu ka.', vi: 'Đây là ở đâu ạ?', why: 'どこ (doko) là "ở đâu". Hỏi giá thì dùng いくら.' },
      ]);
      await t.say({ ja: '{一|ひと}つ ひゃくえんです。', romaji: 'Hitotsu hyaku-en desu.', vi: '' }, { hideVi: true });
      await t.choose('Một chiếc bánh giá bao nhiêu?', [
        { ja: '¥100', romaji: '', vi: '100 yên', ok: true },
        { ja: '¥600', romaji: '', vi: '600 yên', why: '600 đọc là ろっぴゃく (roppyaku).' },
        { ja: '¥800', romaji: '', vi: '800 yên', why: '800 đọc là はっぴゃく (happyaku).' },
      ]);
      await t.say({ ja: 'はい、どうぞ。{熱|あつ}いですよ。', romaji: 'Hai, dōzo. Atsui desu yo.', vi: 'Vâng, mời quý khách. Còn nóng lắm đấy ạ.' });
      t.setFlag('fumi:met');
    },
  },
];

/** Đã sang tới chân tháp: xem một từ chỉ có ở bờ bên kia. */
const ACROSS = ['ue', 'shashin', 'shita', 'machi', 'saka'];
export const skytree: RegionContent = {
  words, npcs,
  afterInspect: (w, t) => { if (ACROSS.includes(w.id)) t.setFlag('skytree:across'); return null; },
  afterGate: (id, t) => { if (id === 'g-up') t.setFlag('skytree:across'); },
  goal: (t) => (t.hasStamp('sumida') && !t.flag('skytree:across') ? { text: 'Đi thuyền qua sông rồi lên tháp Skytree', spot: 'g-up' } : null),
};
