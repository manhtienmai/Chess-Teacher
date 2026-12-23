# さくら町 Sakura Machi

Game web 3D học tiếng Nhật. Bạn tạo nhân vật, sống trong một thị trấn dưới chân núi Phú Sĩ, rồi lên tàu đi thăm những phong cảnh nổi tiếng của Nhật Bản. Chạy ngay trên trình duyệt (máy tính và điện thoại), không cần cài đặt.

## Tuyến tàu

| Ga | Có gì |
| --- | --- |
| 桜町 Thị trấn Hoa Anh Đào | Phố nhỏ, quán mì, ao cá chép, đền Inari, khu vườn của bạn, pháo hoa |
| 河口湖 Hồ Kawaguchi và núi Phú Sĩ | Núi soi bóng xuống hồ, đường hoa ven hồ, cổng torii giữa trời, du thuyền 遊覧船 |
| 桜寺 Chùa Sakura | Hội hoa trước cổng chùa, thềm đá, vườn đá, tháp năm tầng và núi Phú Sĩ trong một khung hình |
| 東京タワー Tháp Tokyo | Khu quanh tháp theo bản đồ thật, tỉ lệ 1:1: phố Daimon, chùa Zōjō-ji, công viên Shiba, gò mộ cổ Maruyama, khe Momiji; tháp theo số đo thật, đài quan sát hai tầng 145 m và 150 m có ô kính sàn |
| スカイツリー Tokyo Skytree | Cổng Kaminarimon, phố Nakamise, thuyền đèn trên sông Sumida, đài 350 m và hành lang kính 450 m |
| 東京 Thành phố Tokyo | Cả 23 quận tỉ lệ 1:1 dựng thô từ dữ liệu đo thật: gần 2 triệu ngôi nhà đúng móng và đúng chiều cao, đường, sông, cầu, cao tốc trên cao, 499 ga. Có 128 nắp cống hoa văn đặt ở từng quận để đi tìm và sưu tập |

Tổng cộng 99 từ vựng, 138 nắp cống, 13 nhân vật trò chuyện được, 35 điểm ngắm cảnh 絶景 và 8 con dấu. Cảnh nào cũng có bốn buổi: sáng, trưa, chiều tà và đêm.

## Chạy thử

```bash
npm install
npm run dev            # mở http://localhost:5173
npm run build          # bản web trong dist/, đưa lên bất kỳ host tĩnh nào
npm run build:single   # gom thành một file HTML duy nhất trong dist-single/
npm run check:tower    # kiểm tra vùng Tháp Tokyo và bốn vùng còn lại, cần Chrome, khoảng 4 phút
npm run check:city     # kiểm tra thành phố Tokyo và nắp cống, cần Chrome, khoảng 12 phút
```

| Phím | Tác dụng |
| --- | --- |
| `W A S D` / mũi tên | Đi (giữ `Shift` để chạy) |
| `Space` | Nhảy |
| `E` | Khám phá, trò chuyện, ngắm cảnh, đặt đồ |
| Kéo chuột, lăn chuột | Xoay, phóng to. Phóng hết cỡ để nhìn qua mắt nhân vật |
| `P` | Chụp bưu ảnh khi đang ngắm cảnh |
| `V` `T` `B` `M` `O` `G` | Bản đồ tuyến tàu, đổi buổi, sổ từ vựng, con dấu và bưu ảnh, cài đặt, trang trí vườn |
| `N` `C` | Bản đồ 23 quận (khi ở Tokyo), sổ sưu tập nắp cống |

Trên điện thoại: kéo nửa trái màn hình để đi, nửa phải để xoay, chụm hai ngón để phóng to.

Phần Cài đặt có ba mức đồ họa. "Tự động" chọn mức vừa phải cho điện thoại và tự giảm hiệu ứng khi máy chạy chậm.

## Cách học trong game

- **Từ vựng gắn với vật thật**: mỗi từ nằm ngay trên cảnh vật (cổng torii, đèn lồng, thuyền, thang máy...). Thẻ từ có furigana, romaji, câu ví dụ, phát âm và **âm Hán Việt**, giúp người Việt nhớ kanji nhanh hơn.
- **Cảnh vật là đề bài**: chào hỏi phải đúng theo giờ trong game, đếm cá phải nhìn xuống ao, đếm thuyền phải ra tận cầu tàu, và có lúc phải nghe hiểu lời nhờ để làm theo.
- **Ôn tập**: câu hỏi ưu tiên từ còn yếu. Trả lời đúng nhận cánh hoa để mua đồ trang trí vườn.
- **Nắp cống**: mỗi nắp mang một từ của khu phố đó (hoa của quận, lễ hội, nghề cũ). Đứng cạnh nắp bấm `E`, chà để lấy bản rập, cất vào sổ. Đủ một quận hay đủ 16 hoa văn truyền thống thì được thưởng cánh hoa.
- **Mũi tên chỉ đường** dẫn theo lối đi thật tới việc nên làm tiếp, kể cả khi phải đi thuyền hay thang máy.

## Công nghệ

Three.js, TypeScript và Vite. Toàn bộ mô hình, chất liệu và âm thanh được tạo bằng code, không có file 3D hay nhạc cần tải; mỗi vùng đất chỉ được tải khi người chơi đi tới. Giọng đọc dùng Web Speech API của trình duyệt.

```
src/
  game.ts                 vòng lặp chính, chế độ chơi, nhiệm vụ, HUD
  play/                   camera (đi theo, trò chuyện, ngắm cảnh, giới thiệu) và người dẫn đường
  render/                 hậu kỳ HDR, mặt nước soi bóng, mức đồ họa
  characters/avatar.ts    nhân vật và hoạt hình
  world/region.ts         lớp nền của một vùng đất: va chạm, điểm tương tác, thang máy, thuyền
  world/regions/          sáu vùng đất và tuyến tàu (index.ts); shiba/ là khu Tháp Tokyo, dựng từ map-data.json
  world/regions/tokyo/    thành phố Tokyo: tải ô 1 km từ public/tokyo/, dựng trong worker; districts/ là các khu dựng tay
  covers/                 nắp cống: danh sách, hoa văn, hình vẽ, khuôn dập gang
  world/landmarks/        núi Phú Sĩ, tháp năm tầng, Tháp Tokyo, Skytree
  world/                  bầu trời, cây cối, thành phố, đám đông, xe cộ, tàu, pháo hoa, bộ dựng hình
  learning/regions/       từ vựng và hội thoại của từng vùng
  core/                   âm thanh, điều khiển, lưu tiến trình
  ui/                     giao diện
```

### Thêm nội dung

- **Làm đẹp một khu của Tokyo**: viết một tệp trong `world/regions/tokyo/districts/`, phần thô ở đúng chỗ đó tự nhường chỗ. Hướng dẫn từng bước: [districts/README.md](src/world/regions/tokyo/districts/README.md).
- **Nắp cống mới**: thêm một dòng vào `covers/data.ts` rồi chạy `node tools/city/covers.mjs <mã nắp>` để đặt nó lên vỉa hè.
- **Từ mới**: thêm một mục vào `learning/regions/<vùng>.ts`, rồi đặt vị trí bằng `this.word('id', x, z)` trong file cùng tên ở `world/regions/`. Furigana viết dạng `{駅|えき}`. Mã từ không được trùng giữa các vùng.
- **Hội thoại mới**: thêm một `NpcSpec` vào cùng file học, rồi đặt chỗ đứng và ngoại hình bằng `this.npcs.push({ id, x, z, face, look })`.
- **Điểm ngắm cảnh**: gọi `this.view({ id, ja, romaji, vi, x, z, from, at, fov, best })`. `from` là chỗ đặt máy, `at` là điểm nhìn, `best` là buổi đẹp nhất (0 sáng, 1 trưa, 2 chiều, 3 đêm).
- **Vùng đất mới**: viết một lớp kế thừa `Region` với `height()` và `area()`, thêm một dòng vào `LINE` trong `world/regions/index.ts` và một mục vào `CONTENT` trong `learning/content.ts`.
- **Đồ trang trí mới**: thêm một dòng vào `DECOR` trong `world/garden.ts`.

Ngân sách mỗi khung hình (tính cả bóng đổ và ảnh soi nước): tối đa 750 lệnh vẽ và 1,8 triệu tam giác trên máy tính; 420 lệnh và 900 nghìn tam giác trên điện thoại.

Những gì đã làm, chưa làm và nên làm tiếp: xem [docs/TIEN-DO.md](docs/TIEN-DO.md).

## Nguồn dữ liệu

Khu quanh Tháp Tokyo và thành phố Tokyo dựng theo bản đồ thật. Các nguồn dưới đây cũng ghi ở cuối bảng Cài đặt trong game; khi phát hành phải giữ nguyên.

| Nguồn | Dùng cho |
| --- | --- |
| [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | Đường, lối đi, bậc thang, móng nhà |
| [3D都市モデル（Project PLATEAU）港区（2025年度）](https://www.mlit.go.jp/plateau/)（国土交通省）を加工して作成 | Chiều cao nhà |
| [地理院タイル（標高タイル（基盤地図情報数値標高モデル））](https://maps.gsi.go.jp/development/ichiran.html)（国土地理院）を加工して作成 | Địa hình |
| [OpenFreeMap](https://openfreemap.org/), [© OpenMapTiles](https://openmaptiles.org/) | Ô vector OpenStreetMap của 23 quận |
| [3D都市モデル（Project PLATEAU）東京都23区（2020年度）](https://www.mlit.go.jp/plateau/)（国土交通省）を加工して作成, bản ô vector của indigo-lab | Móng và chiều cao nhà của 23 quận |
| [郵便番号データ](https://www.post.japanpost.jp/zipcode/download.html)（日本郵便） | Cách đọc tên khu |
| [東京都下水道局](https://www.gesui.metro.tokyo.lg.jp/) và trang của các quận | Địa chỉ nắp cống thiết kế (chỉ địa chỉ, hình là của game) |

Tệp `src/world/regions/shiba/map-data.json` và dữ liệu gốc `tools/tower/source/osm-area.json.gz` rút từ OpenStreetMap nên theo giấy phép ODbL; mã nguồn của game thì không. Cách sinh lại tệp này: `node tools/tower/bake.mjs`.

## Giới hạn hiện tại

- Thành phố Tokyo mới là bản thô: mặt tiền và màu nhà do máy đoán, chưa có nhà ga, lòng đất và biển hiệu thật. Khu dựng tay đầu tiên là cầu Nihonbashi. Bản gom một tệp (`build:single`) không có thành phố.
- Tiến trình lưu trong trình duyệt đang dùng, chưa đồng bộ giữa các máy.
- Giọng đọc phụ thuộc vào giọng tiếng Nhật có sẵn trên thiết bị.
- Chỉ khu quanh Tháp Tokyo và thành phố Tokyo theo bản đồ thật, đúng tỉ lệ (sai khác đã biết: xem mục 11 của `docs/specs/khu-thap-tokyo.md`). Bốn vùng kia được thu gọn cho dễ dạo chơi. Chùa Sakura là nơi hư cấu, lấy cảm hứng từ chùa Chureito.
- Nội dung ở mức sơ cấp (N5, có vài mẫu câu N4) và nên được giáo viên tiếng Nhật rà lại trước khi phát hành.
