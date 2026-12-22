import type { Region } from '../region';

export type RegionId = 'town' | 'fuji' | 'temple' | 'tower' | 'skytree';
export interface RegionInfo {
  id: RegionId; ja: string; kana: string; romaji: string; vi: string;
  /** Một câu giới thiệu trên bản đồ tuyến. */
  blurb: string;
  load: () => Promise<{ default: new (lite: boolean) => Region }>;
}

/** Tuyến tàu, theo thứ tự ga. Mỗi vùng chỉ được tải khi người chơi đi tới. */
export const LINE: RegionInfo[] = [
  { id: 'town', ja: '桜町', kana: 'さくらまち', romaji: 'Sakuramachi', vi: 'Thị trấn Hoa Anh Đào', blurb: 'Nhà, khu vườn của bạn và phố nhỏ dưới tán hoa.', load: () => import('./town') },
  { id: 'fuji', ja: '河口湖', kana: 'かわぐちこ', romaji: 'Kawaguchiko', vi: 'Hồ Kawaguchi và núi Phú Sĩ', blurb: 'Ngọn núi soi bóng xuống mặt hồ phẳng lặng.', load: () => import('./fuji') },
  { id: 'temple', ja: '桜寺', kana: 'さくらでら', romaji: 'Sakuradera', vi: 'Chùa Sakura', blurb: 'Tháp năm tầng đỏ son giữa rừng hoa anh đào.', load: () => import('./temple') },
  { id: 'tower', ja: '東京タワー', kana: 'とうきょうタワー', romaji: 'Tōkyō Tawā', vi: 'Tháp Tokyo', blurb: 'Tháp thép đỏ cam 333 m bên công viên Shiba.', load: () => import('./tower') },
  { id: 'skytree', ja: 'スカイツリー', kana: 'スカイツリー', romaji: 'Sukaitsurī', vi: 'Tokyo Skytree', blurb: 'Ngọn tháp 634 m bên bờ sông Sumida rợp hoa.', load: () => import('./skytree') },
];
export const regionById = Object.fromEntries(LINE.map((r) => [r.id, r])) as Record<RegionId, RegionInfo>;
if (import.meta.env.DEV) Object.assign(regionById, { lab: { ...LINE[0], id: 'lab', load: () => import('./lab') } }); // sân khấu thử nghiệm
