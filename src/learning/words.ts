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

/** Mỗi từ gắn với một vật có thật trong thị trấn (xem World.word). */
export const WORDS: Word[] = [
  { id: 'eki', ja: '{駅|えき}', romaji: 'eki', vi: 'nhà ga', root: 'Hán Việt: Dịch', ex: { ja: '{駅|えき}は どこですか。', romaji: 'Eki wa doko desu ka.', vi: 'Nhà ga ở đâu ạ?' }, note: 'Cùng gốc với chữ "dịch" trong "dịch trạm", nơi đổi ngựa ngày xưa.' },
  { id: 'densha', ja: '{電車|でんしゃ}', romaji: 'densha', vi: 'tàu điện', root: 'Hán Việt: Điện xa', ex: { ja: '{電車|でんしゃ}が {来|き}ました。', romaji: 'Densha ga kimashita.', vi: 'Tàu điện đến rồi.' }, note: 'Đứng chờ một chút, tàu ghé ga đều đặn.' },
  { id: 'posuto', ja: 'ポスト', romaji: 'posuto', vi: 'hòm thư', root: 'Từ mượn: post', ex: { ja: '{手紙|てがみ}を ポストに {入|い}れます。', romaji: 'Tegami o posuto ni iremasu.', vi: 'Tôi bỏ thư vào hòm thư.' }, note: 'Dấu 〒 là biểu tượng bưu điện Nhật Bản.' },
  { id: 'ramen', ja: 'ラーメン', romaji: 'rāmen', vi: 'mì ramen', root: 'Từ mượn: tiếng Trung', ex: { ja: 'ラーメンを {食|た}べます。', romaji: 'Rāmen o tabemasu.', vi: 'Tôi ăn mì ramen.' }, note: 'Dấu ー kéo dài nguyên âm: rā, không phải ra.' },
  { id: 'konbini', ja: 'コンビニ', romaji: 'konbini', vi: 'cửa hàng tiện lợi', root: 'Từ mượn: convenience', ex: { ja: 'コンビニで おにぎりを {買|か}います。', romaji: 'Konbini de onigiri o kaimasu.', vi: 'Tôi mua cơm nắm ở cửa hàng tiện lợi.' } },
  { id: 'jihanki', ja: '{自販機|じはんき}', romaji: 'jihanki', vi: 'máy bán hàng tự động', root: 'Hán Việt: Tự phiến cơ', ex: { ja: '{自販機|じはんき}で {水|みず}を {買|か}います。', romaji: 'Jihanki de mizu o kaimasu.', vi: 'Tôi mua nước ở máy bán hàng tự động.' }, note: 'Nói tắt của 自動販売機 (jidōhanbaiki). Máy đỏ bán đồ lạnh, máy xanh bán đồ nóng.' },
  { id: 'hana', ja: '{花|はな}', romaji: 'hana', vi: 'bông hoa', root: 'Hán Việt: Hoa', ex: { ja: '{花|はな}を {買|か}います。', romaji: 'Hana o kaimasu.', vi: 'Tôi mua hoa.' }, note: 'Cô bạn ở nhà ga cũng tên là Hana.' },
  { id: 'ocha', ja: 'お{茶|ちゃ}', romaji: 'ocha', vi: 'trà', root: 'Hán Việt: Trà', ex: { ja: 'お{茶|ちゃ}を {飲|の}みます。', romaji: 'Ocha o nomimasu.', vi: 'Tôi uống trà.' }, note: 'Chữ お đứng đầu làm từ nghe lịch sự hơn.' },
  { id: 'chochin', ja: '{提灯|ちょうちん}', romaji: 'chōchin', vi: 'đèn lồng giấy', root: 'Hán Việt: Đề đăng', ex: { ja: '{提灯|ちょうちん}は {赤|あか}いです。', romaji: 'Chōchin wa akai desu.', vi: 'Đèn lồng màu đỏ.' }, note: 'Thử đổi sang buổi tối để xem đèn sáng.' },
  { id: 'ie', ja: '{家|いえ}', romaji: 'ie', vi: 'ngôi nhà', root: 'Hán Việt: Gia', ex: { ja: 'ここは わたしの {家|いえ}です。', romaji: 'Koko wa watashi no ie desu.', vi: 'Đây là nhà của tôi.' } },
  { id: 'jitensha', ja: '{自転車|じてんしゃ}', romaji: 'jitensha', vi: 'xe đạp', root: 'Hán Việt: Tự chuyển xa', ex: { ja: '{自転車|じてんしゃ}に {乗|の}ります。', romaji: 'Jitensha ni norimasu.', vi: 'Tôi đi xe đạp.' }, note: 'Chữ 車 (xa) cũng có trong 電車, tàu điện.' },
  { id: 'neko', ja: '{猫|ねこ}', romaji: 'neko', vi: 'con mèo', root: 'Hán Việt: Miêu', ex: { ja: '{猫|ねこ}が {座|すわ}っています。', romaji: 'Neko ga suwatte imasu.', vi: 'Con mèo đang ngồi.' }, note: 'Mèo Nhật kêu にゃー (nyā).' },
  { id: 'tanbo', ja: '{田|た}んぼ', romaji: 'tanbo', vi: 'ruộng lúa', root: 'Hán Việt: Điền', ex: { ja: '{田|た}んぼに {水|みず}が あります。', romaji: 'Tanbo ni mizu ga arimasu.', vi: 'Trong ruộng có nước.' } },
  { id: 'kakashi', ja: 'かかし', romaji: 'kakashi', vi: 'bù nhìn', root: 'Thuần Nhật', ex: { ja: 'かかしが {田|た}んぼに {立|た}っています。', romaji: 'Kakashi ga tanbo ni tatte imasu.', vi: 'Bù nhìn đứng giữa ruộng.' }, note: 'Mặt bù nhìn thường vẽ bằng chính các chữ へのへのもへじ.' },
  { id: 'sakura', ja: '{桜|さくら}', romaji: 'sakura', vi: 'hoa anh đào', root: 'Hán Việt: Anh', ex: { ja: '{桜|さくら}が きれいですね。', romaji: 'Sakura ga kirei desu ne.', vi: 'Hoa anh đào đẹp nhỉ.' }, note: 'Ngồi ngắm hoa dưới gốc cây gọi là 花見 (hanami).' },
  { id: 'ike', ja: '{池|いけ}', romaji: 'ike', vi: 'cái ao', root: 'Hán Việt: Trì', ex: { ja: '{池|いけ}に {鯉|こい}が います。', romaji: 'Ike ni koi ga imasu.', vi: 'Trong ao có cá chép.' }, note: 'います dùng cho người và con vật, あります dùng cho đồ vật.' },
  { id: 'koi', ja: '{鯉|こい}', romaji: 'koi', vi: 'cá chép', root: 'Hán Việt: Lý', ex: { ja: '{鯉|こい}が {泳|およ}いでいます。', romaji: 'Koi ga oyoide imasu.', vi: 'Cá chép đang bơi.' } },
  { id: 'hashi', ja: '{橋|はし}', romaji: 'hashi', vi: 'cây cầu', root: 'Hán Việt: Kiều', ex: { ja: '{橋|はし}を {渡|わた}ります。', romaji: 'Hashi o watarimasu.', vi: 'Tôi đi qua cầu.' }, note: 'Đôi đũa cũng đọc là はし, chỉ khác ngữ điệu.' },
  { id: 'kasa', ja: '{傘|かさ}', romaji: 'kasa', vi: 'cái ô, cái dù', root: 'Hán Việt: Tán', ex: { ja: '{雨|あめ}の {日|ひ}に {傘|かさ}を さします。', romaji: 'Ame no hi ni kasa o sashimasu.', vi: 'Ngày mưa tôi che ô.' }, note: 'Nhìn chữ 傘 xem: đúng hình một chiếc ô đang mở.' },
  { id: 'take', ja: '{竹|たけ}', romaji: 'take', vi: 'cây tre', root: 'Hán Việt: Trúc', ex: { ja: '{竹|たけ}の {音|おと}が します。', romaji: 'Take no oto ga shimasu.', vi: 'Nghe thấy tiếng tre.' } },
  { id: 'jizo', ja: '{地蔵|じぞう}', romaji: 'jizō', vi: 'tượng Địa Tạng', root: 'Hán Việt: Địa Tạng', ex: { ja: 'お{地蔵|じぞう}さんに {花|はな}を あげます。', romaji: 'Ojizō-san ni hana o agemasu.', vi: 'Tôi dâng hoa cho tượng Địa Tạng.' }, note: 'Người ta đội mũ và đeo yếm đỏ cho tượng để cầu bình an cho trẻ nhỏ.' },
  { id: 'torii', ja: '{鳥居|とりい}', romaji: 'torii', vi: 'cổng đền Thần đạo', root: 'Hán Việt: Điểu cư', ex: { ja: '{鳥居|とりい}を くぐります。', romaji: 'Torii o kugurimasu.', vi: 'Tôi đi qua cổng torii.' }, note: 'Cổng đánh dấu ranh giới giữa đời thường và đất của thần.' },
  { id: 'kitsune', ja: '{狐|きつね}', romaji: 'kitsune', vi: 'con cáo', root: 'Hán Việt: Hồ', ex: { ja: '{狐|きつね}は {神様|かみさま}の {使|つか}いです。', romaji: 'Kitsune wa kamisama no tsukai desu.', vi: 'Cáo là sứ giả của thần linh.' }, note: 'Đền thờ thần Inari luôn có tượng cáo canh cửa.' },
  { id: 'mizu', ja: '{水|みず}', romaji: 'mizu', vi: 'nước', root: 'Hán Việt: Thủy', ex: { ja: '{水|みず}で {手|て}を {洗|あら}います。', romaji: 'Mizu de te o araimasu.', vi: 'Tôi rửa tay bằng nước.' }, note: 'Trước khi viếng đền, người Nhật rửa tay ở đây. Nơi này gọi là 手水舎 (temizuya).' },
  { id: 'ema', ja: '{絵馬|えま}', romaji: 'ema', vi: 'thẻ gỗ ghi điều ước', root: 'Hán Việt: Hội mã', ex: { ja: '{絵馬|えま}に {願|ねが}いを {書|か}きます。', romaji: 'Ema ni negai o kakimasu.', vi: 'Tôi viết điều ước lên thẻ ema.' } },
  { id: 'jinja', ja: '{神社|じんじゃ}', romaji: 'jinja', vi: 'đền Thần đạo', root: 'Hán Việt: Thần xã', ex: { ja: '{神社|じんじゃ}へ {行|い}きます。', romaji: 'Jinja e ikimasu.', vi: 'Tôi đi đến đền.' }, note: 'Trợ từ へ viết là "he" nhưng đọc là "e".' },
  { id: 'suzu', ja: '{鈴|すず}', romaji: 'suzu', vi: 'cái chuông', root: 'Hán Việt: Linh', ex: { ja: '{鈴|すず}を {鳴|な}らします。', romaji: 'Suzu o narashimasu.', vi: 'Tôi rung chuông.' }, note: 'Cách viếng đền: cúi 2 lần, vỗ tay 2 lần, cúi thêm 1 lần.' },
  { id: 'fujisan', ja: '{富士山|ふじさん}', romaji: 'Fujisan', vi: 'núi Phú Sĩ', root: 'Hán Việt: Phú Sĩ sơn', ex: { ja: '{富士山|ふじさん}は {高|たか}いです。', romaji: 'Fujisan wa takai desu.', vi: 'Núi Phú Sĩ cao.' }, note: 'さん ở đây là chữ 山 (sơn), không phải "san" gọi tên người. Núi cao 3.776 m.' },
  { id: 'hanabi', ja: '{花火|はなび}', romaji: 'hanabi', vi: 'pháo hoa', root: 'Hán Việt: Hoa hỏa', ex: { ja: '{花火|はなび}を {見|み}ます。', romaji: 'Hanabi o mimasu.', vi: 'Tôi xem pháo hoa.' }, note: '花 là hoa, 火 là lửa.' },
];
export const wordById = new Map(WORDS.map((w) => [w.id, w]));
