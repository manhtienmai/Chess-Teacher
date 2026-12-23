import type { Region } from '../region';

export type RegionId = 'town' | 'fuji' | 'temple' | 'tower' | 'skytree' | 'tokyo';
export interface RegionInfo {
  id: RegionId; ja: string; kana: string; romaji: string; vi: string;
  /** Một câu giới thiệu trên bản đồ tuyến. */
  blurb: string;
  /** Chữ Hán trên biển hiệu, để tải phông trước khi dựng. */
  glyphs?: string;
  load: () => Promise<{ default: new (lite: boolean) => Region }>;
}

/** Bản một tệp (`npm run build:single`) không có thành phố Tokyo, vì dữ liệu thành phố phải tải theo ô từ máy chủ. */
export const HAS_CITY = import.meta.env.MODE !== 'single';
/** Tuyến tàu, theo thứ tự ga. Mỗi vùng chỉ được tải khi người chơi đi tới. */
export const LINE: RegionInfo[] = [
  { id: 'town', ja: '桜町', kana: 'さくらまち', romaji: 'Sakuramachi', vi: 'Thị trấn Hoa Anh Đào', blurb: 'Nhà, khu vườn của bạn và phố nhỏ dưới tán hoa.', load: () => import('./town') },
  { id: 'fuji', ja: '河口湖', kana: 'かわぐちこ', romaji: 'Kawaguchiko', vi: 'Hồ Kawaguchi và núi Phú Sĩ', blurb: 'Ngọn núi soi bóng xuống mặt hồ phẳng lặng.', glyphs: '河口湖駅月館旅足湯遊覧船貸桜産屋崎天空鳥居徒歩分森富士山遥拝所大石公園奉納', load: () => import('./fuji') },
  { id: 'temple', ja: '桜寺', kana: 'さくらでら', romaji: 'Sakuradera', vi: 'Chùa Sakura', blurb: 'Tháp năm tầng đỏ son giữa rừng hoa anh đào.', glyphs: '桜寺仁王門本堂授与所洗心展望台浄財お守抹茶花見団子手焼開運人形扇玩具祭甘味南無観世音菩薩', load: () => import('./temple') },
  { id: 'tower', ja: '東京タワー', kana: 'とうきょうタワー', romaji: 'Tōkyō Tawā', vi: 'Tháp Tokyo', blurb: 'Tháp thép đỏ cam 333 m bên công viên Shiba.', glyphs: '▲▼あいうえおかがきくぐげこごさざしじすずせそぞただちっつてとどなにのはばひびふへべぺぼまみめもゃやゅゆょらりるれわんイェエカガキクグケコザシジスセタチッツテデトドニネノパヒビフプベペホメャラリルレロワン・ー一丁三上下与中丸乗事二交京人仏伊会伴使像先光入全公具内円写出前力功動北匹十千協南双口古台向周味和喫営噌四団図国園土在地坂堂場塚墓増墳士外夜大天如子守安宗宮家宿富寺将小局居屋展山岸川工布師幸幼床店康廟弥形御徳忠念惣意慈成房所扇手抹振授提摂敬新日旧明時書有望本東松案桜梅械森業横橋機正段殿比水法流浄浅浜海測港灯無然焼熊献玄玩珈現琲甘生田町番百盤目真眼督睦石碑祝神祭福稚稲空窓章竹第節米約紙経絵線縁羽聖育能腐自興舎舟芝花茶草荷菓蔵薬表西見観記谷豆貝財赤足身躰車軍輪辺通運道遣遺都酒野金鏡門開間関閣阿陀降院階随雨雲雷霊面音風館駅駐鯉鯛鳥麻龍', load: () => import('./shiba') },
  { id: 'skytree', ja: 'スカイツリー', kana: 'スカイツリー', romaji: 'Sukaitsurī', vi: 'Tokyo Skytree', blurb: 'Ngọn tháp 634 m bên bờ sông Sumida rợp hoa.', glyphs: '雷門風神浅草仲見世隅田吾妻橋屋形船川遊花見丸夜桜煎餅寿司茶寮団子天望回廊駅地下鉄酒金龍山小舟町', load: () => import('./skytree') },
  ...(HAS_CITY ? [{ id: 'tokyo', ja: '東京', kana: 'とうきょう', romaji: 'Tōkyō', vi: 'Thành phố Tokyo', blurb: 'Cả 23 quận tỉ lệ thật. Đi tàu giữa các ga và tìm nắp cống.', load: () => import('./tokyo').then(async (m) => { await m.preload(); return m; }) } satisfies RegionInfo] : []),
];
export const regionById = Object.fromEntries(LINE.map((r) => [r.id, r])) as Record<RegionId, RegionInfo>;
