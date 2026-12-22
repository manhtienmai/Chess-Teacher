import type { Viewpoint } from '../../region';
import { PUDDLE, WELL, wellAt } from './layout';

/** Các góc ngắm dưới mặt đất. Mã giữ nguyên để tệp lưu cũ vẫn khớp; chỗ đứng theo bảng ở mục 6 của docs/specs/khu-thap-tokyo.md. */
export function groundViews(height: (x: number, z: number) => number): Viewpoint[] {
  const eye = (x: number, z: number, up = 1.55): [number, number, number] => [x, height(x, z) + up, z], [ex, ez] = wellAt(WELL, 8.6, 0), [e2, f2] = wellAt(WELL, 7.9, 0);
  return [
    { id: 'v-temple', ja: '{古|ふる}い お{寺|てら}、{新|あたら}しい タワー', romaji: 'Furui otera, atarashii tawā', vi: 'Chùa cổ và tháp mới', x: -395, z: 95, from: eye(-397.5, 96.3, 1.55), to: eye(-394, 94.5, 1.7), at: [-232, 58, 32], fov: 56, best: 2, shadow: 60 },
    { id: 'v-jizo', ja: '{風車|かざぐるま}と お{地蔵|じぞう}さん', romaji: 'Kazaguruma to Ojizō-san', vi: 'Chong chóng và tượng Địa Tạng', x: -278.6, z: 102.4, from: eye(-281.8, 105.2, 0.95), to: eye(-279.8, 104, 1.1), at: [-215, 17, 74], fov: 64, best: 2, shadow: 50 },
    { id: 'v-tunnel', ja: '{桜|さくら}の トンネル', romaji: 'Sakura no tonneru', vi: 'Đường anh đào dẫn tới tháp', x: -236.4, z: 92.4, from: eye(-233.4, 95.8, 1.3), to: eye(-230, 94.4, 1.6), at: [-150, 34, 62], fov: 66, best: 2, shadow: 60 },
    { id: 'v-street', ja: '{通|とお}りの {先|さき}の タワー', romaji: 'Tōri no saki no tawā', vi: 'Tháp ở cuối phố', x: -538.2, z: 159.4, from: eye(-545, 170.4, 1.5), to: eye(-540, 167.8, 1.7), at: [-349, 44, 92], fov: 58, best: 3, shadow: 60 },
    { id: 'v-lawn', ja: '{芝生|しばふ}と {東京|とうきょう}タワー', romaji: 'Shibafu to Tōkyō Tawā', vi: 'Bãi cỏ công viên Prince và tháp', x: -425, z: -85, from: eye(-429, -87.4, 1.3), to: eye(-424.4, -86.2, 1.5), at: [-230, 78, -46], fov: 58, best: 1, shadow: 70 },
    { id: 'v-pond', ja: '{雨|あめ}の あとの {水|みず}たまり', romaji: 'Ame no ato no mizutamari', vi: 'Tháp soi trong vũng nước sau mưa', x: PUDDLE.x - 5.6, z: PUDDLE.z - 1.6, from: [PUDDLE.x - 4.55, PUDDLE.y + 0.36, PUDDLE.z - 0.8], to: [PUDDLE.x - 4.4, PUDDLE.y + 0.4, PUDDLE.z - 0.72], at: [-300, 12, -51], fov: 84, best: 2, shadow: 50 },
    { id: 'v-exit', ja: '{階段|かいだん}の {上|うえ}の タワー', romaji: 'Kaidan no ue no tawā', vi: 'Tháp giữa hai vách cầu thang bãi xe ngầm', x: ex, z: ez, from: eye(ex, ez, 1.35), to: eye(e2, f2, 1.45), at: [-30, 104, -22], fov: 76, best: 2, shadow: 40 },
    { id: 'v-koi', ja: '{三百三十三匹|さんびゃくさんじゅうさんびき}の {鯉|こい}のぼり', romaji: 'Sanbyaku sanjūsan-biki no koinobori', vi: '333 cờ cá chép dưới chân tháp', x: 0, z: 40.4, from: eye(-1.6, 45, 1.5), to: eye(1.2, 43, 1.6), at: [2, 58, 0], fov: 84, best: 1, shadow: 70 },
    { id: 'v-momiji', ja: 'もみじ{谷|だに}の {流|なが}れ', romaji: 'Momiji-dani no nagare', vi: 'Khe phong dưới chân tháp', x: -120.2, z: -41.6, from: eye(-119.8, -34.5, 1.5), to: eye(-119.3, -31.5, 1.6), at: [-60, 48, -20], fov: 80, best: 1, shadow: 60 },
  ];
}
