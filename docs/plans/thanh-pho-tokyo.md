# Thành phố Tokyo tỉ lệ 1:1 và bộ sưu tập nắp cống

Spec, số đo, định dạng dữ liệu: [docs/specs/thanh-pho-tokyo.md](../specs/thanh-pho-tokyo.md).

**Trạng thái: bản thô xong ngày 23/12/2026 (chủ dự án giao bằng `/goal`). Phần làm đẹp từng khu là việc tiếp theo, xem mục "Làm tiếp sau bản thô".**

## Mục tiêu

1. **Bản thô của cả Tokyo**: đủ 23 quận, tỉ lệ 1:1, đi bộ được, nhà đúng móng và đúng chiều cao, đường, sông, vịnh, đường sắt, cao tốc trên cao đúng chỗ. Người chơi đi tàu giữa các ga thật.
2. **Khung để hoàn thiện dần**: mỗi khu phố có một tệp riêng, thêm vào thì thay phần thô ở đúng chỗ đó, không đụng phần còn lại của thành phố.
3. **Nắp cống**: mỗi quận có bộ nắp cống riêng với hoa văn truyền thống Nhật và biểu tượng của quận, đặt ở đúng nơi ngoài đời có nắp cống thiết kế. Người chơi đi tìm, lấy bản rập và cất vào sổ sưu tập.

Ngoài phạm vi của lượt này: chi tiết từng khu (chủ dự án làm dần), bên trong các tòa nhà, dưới lòng đất, 26 thành phố phía tây (Tama) và các đảo của Tokyo.

## Quyết định đã chốt

- **Phạm vi là 23 quận (627 km²)**, không phải cả tỉnh Tokyo: PLATEAU có chiều cao nhà đồng nhất cho đúng phần này, và đây là phần mọi người gọi là "thành phố Tokyo".
- **Tỉ lệ 1:1**, một đơn vị là một mét. Gốc toạ độ là cột mốc 0 km 日本国道路元標 trên cầu Nihonbashi, nơi mọi con đường của Nhật bắt đầu đo. +X là đông, −Z là bắc, y là cao độ so với mực nước biển Tokyo (T.P.).
- **Vùng mới tên `tokyo`** trên tuyến tàu. Khu Tháp Tokyo (`shiba/`) và Skytree đã trau chuốt vẫn là vùng riêng; bản đồ thành phố đánh dấu sao ở hai chỗ đó và đưa người chơi sang bản chi tiết.
- **Nhà lấy từ PLATEAU 2020** (móng và chiều cao đo từ trên không của cả 23 quận), **đường, sông, ga, công viên lấy từ OpenStreetMap** (qua ô vector OpenFreeMap cấp 14; máy chủ Overpass quá tải), **địa hình từ DEM5A của Cục Địa lý Nhật**. Giống bộ nguồn khu Tháp Tokyo đang dùng.
- **Dữ liệu cắt ô 1 km**, nén sẵn, nằm trong `public/tokyo/`, chỉ tải ô quanh người chơi. Dựng hình trong Web Worker để không khựng.
- **Đường, sông vẽ theo thứ tự lớp** (nền, công viên, nước, vỉa hè, mặt đường, vạch) trên cùng một mặt đất, không đắp khối. Đủ cho bản thô, và rẻ.
- **Không vẽ lại nhân vật có bản quyền.** Nhiều nắp cống thật in hình Sailor Moon, Astro Boy, Ultraman, Kochikame… Game giữ đúng **vị trí**, nhưng hình trên nắp là thiết kế mới của game, vẽ theo phong cảnh, lễ hội, hoa, cây và nghề của chính khu đó.
- Quận chưa có nắp cống thiết kế ngoài đời (Chūō, Bunkyō, Meguro) dùng nắp cống do game đặt ở địa danh của quận, và **ghi rõ "vị trí do game chọn"**.
- Ưu tiên web máy tính như chủ dự án đã chốt ngày 23/12/2026. Điện thoại chạy được nhưng tầm nhìn ngắn hơn.
- Bản một tệp (`build:single`) không có thành phố, vì dữ liệu thành phố phải tải theo ô.
- **Mỗi quận ít nhất 4 nắp cống.** Quận nào ngoài đời ít hơn thì thêm nắp do game chọn chỗ. `real` trong `src/covers/data.ts` cho biết nắp nào ở đúng chỗ thật.
- **Đứng được nghĩa là đi ra phố được**: chỗ xuống tàu và nắp cống phải đi bộ ra xa ít nhất 260 m mà không bị nhà bao kín. Không chỉ đơn giản là "không chạm tường".
- **Mũi tên chỉ đường** đi theo bản đồ lối đi lưới 3 tới 6 m, bị vướng thì dò vòng bằng đúng luật va chạm của người chơi. Ô bản đồ chưa tải xong được coi là qua được, tới gần thì dò lại.
- Điện thoại: tầm chi tiết 240 m, tầm xa 1,15 km, cây thưa hơn, để giữ dưới 900 nghìn tam giác.
- **`public/tokyo/` (khoảng 31 MB) nằm trong git**, chủ dự án chốt ngày 23/12/2026. `.gitattributes` đánh dấu `*.bin` là nhị phân để git không đổi xuống dòng làm hỏng ô nhỏ.

## Mốc

### Giai đoạn A — Dữ liệu

- [x] M1 — Tải và chiếu dữ liệu
  - Phạm vi: phép chiếu dùng chung, script tải OSM, PLATEAU, DEM, địa chỉ nắp cống, ghi vào `.check/tokyo-raw`.
  - File: `tools/city/{geo,fetch}.mjs`
  - Phụ thuộc: không
  - Kiểm chứng: khoảng cách giữa các mốc đã biết (Tháp Tokyo, Skytree, ga Tokyo) sai dưới 0,1%
- [x] M2 — Nướng ô dữ liệu
  - Phạm vi: địa hình lưới 20 m, nước, cây xanh, đường, đường sắt, nhà, cây; tệp chung (quận, ga, tên khu, nhà cao nhìn từ xa, bản đồ thu nhỏ).
  - File: `tools/city/bake.mjs`, `public/tokyo/`
  - Phụ thuộc: M1
  - Kiểm chứng: `npm run check:city -- data`: đủ ô, số nhà, chiều cao các tòa đã biết, tổng dung lượng

### Giai đoạn B — Thành phố thô

- [x] M3 — Tải ô và dựng mặt đất
  - Phạm vi: đọc ô trong worker; địa hình, nước, công viên, đường có vạch, đường sắt; tải và bỏ ô theo người chơi.
  - File: `src/world/regions/tokyo/{index,stream,tile.worker,tile,format,build,raster,material}.ts`
  - Phụ thuộc: M2
  - Kiểm chứng: `check:city -- walk` ở 23 quận: đứng đúng độ cao, không rơi xuống nước
- [x] M4 — Nhà ba mức chi tiết, va chạm, camera
  - Phạm vi: gần có mặt tiền theo loại nhà; vừa là khối; xa chỉ còn nhà cao. Không đi xuyên nhà, camera không chui vào nhà.
  - File: `src/world/regions/tokyo/{build,tile,index,material}.ts`
  - Phụ thuộc: M3
  - Kiểm chứng: `check:city -- budget`: tối đa 750 lệnh vẽ, 1,8 triệu tam giác trên máy tính
- [x] M5 — Cao tốc, cầu, cây, công trình biểu tượng, khung khu phố
  - Phạm vi: đường và ray trên cao có trụ; cầu qua sông đi được; cây; Tháp Tokyo, Skytree, cầu Rainbow bản thô; cơ chế `districts/`.
  - File: `src/world/regions/tokyo/{build,props,landmarks}.ts`, `src/world/regions/tokyo/districts/`
  - Phụ thuộc: M4
  - Kiểm chứng: ảnh 12 góc đã biết; một khu mẫu thay được phần thô
- [x] M6 — Ga, bản đồ thành phố, tên khu, mũi tên
  - Phạm vi: bản đồ 23 quận kéo và phóng được; bấm ga để tới; tên khu theo chỗ đứng; mũi tên theo đường thật.
  - File: `src/ui/city-map.ts`, `src/world/regions/tokyo/way.ts`, `src/play/guide.ts`, `src/game.ts`, `src/world/region.ts` (chỉ thêm)
  - Phụ thuộc: M3
  - Kiểm chứng: `check:city -- travel`: tới được mọi ga chính

### Giai đoạn C — Nắp cống

- [x] M7 — Thư viện hoa văn và bộ vẽ nắp cống
  - Phạm vi: hoa văn truyền thống (青海波, 麻の葉, 七宝…), biểu tượng (hoa, cây, chim, công trình, lễ hội), bộ vẽ ra màu men và độ nổi của gang.
  - File: `src/covers/{plate,patterns,motifs,draw,lids}.ts`
  - Phụ thuộc: không
  - Kiểm chứng: xem từng nắp trên một tờ in chung
- [x] M8 — Danh sách nắp cống và vị trí
  - Phạm vi: địa chỉ thật từ Cục Thoát nước Tokyo và trang của các quận, đổi ra toạ độ, dời ra đúng vỉa hè; nắp cống gang thường rải trên mọi con phố.
  - File: `src/covers/data.ts`, `src/covers/places.json`, `tools/city/covers.mjs`
  - Phụ thuộc: M2, M7
  - Kiểm chứng: `check:city -- covers`: đủ 23 quận, nắp nào cũng nằm trong đúng quận và đi bộ tới được
- [x] M9 — Sưu tập
  - Phạm vi: xem nắp cống, lấy bản rập, sổ sưu tập theo quận, bảng hoa văn đã gặp, thưởng khi đủ quận, nắp cống ở năm vùng cũ.
  - File: `src/ui/covers.ts`, `src/game.ts`, `src/core/save.ts`, `src/world/regions/*`
  - Phụ thuộc: M6, M8
  - Kiểm chứng: `check:city -- collect`: chơi thử lấy một nắp, tải lại trang vẫn còn; tệp lưu cũ mở bình thường

### Giai đoạn D — Kết

- [x] M10 — Kiểm tra đủ, ghi nguồn, tài liệu
  - Phạm vi: `npm run check:city`, `npm run check:tower` vẫn pass, README, TIEN-DO, spec, bảng ghi nguồn trong Cài đặt.
  - Phụ thuộc: M1 tới M9
  - Kiểm chứng: hai lệnh trên và `npm run build` đều pass

## Làm tiếp sau bản thô

Đây là việc của chủ dự án, làm từng khu một. Cách làm: xem `src/world/regions/tokyo/districts/README.md`. Thứ tự gợi ý, theo mức nổi tiếng và khoảng trống lớn nhất so với bản thô:

| Khu | Cần dựng tay |
| --- | --- |
| Asakusa (Taitō) | Kaminarimon, Nakamise, Sensō-ji; lấy lại từ vùng Skytree |
| Shibuya | Ngã tư Scramble, tượng Hachikō, màn hình lớn |
| Shinjuku | Kabukichō, Golden Gai, tòa thị chính |
| Ga Tokyo và Marunouchi (Chiyoda) | Mặt gạch đỏ, quảng trường, hào Hoàng cung |
| Akihabara (Chiyoda) | Biển hiệu điện tử, cầu Mansei |
| Ueno (Taitō) | Công viên, ao Shinobazu, chợ Ameyoko |
| Odaiba (Minato, Kōtō) | Cầu Rainbow, bờ biển |
| Ginza, Tsukiji (Chūō) | Mặt phố lớn, chợ cá |

## Nhật ký

- **M1 (23/12/2026)**: `tools/city/{geo,mvt,fetch}.mjs`. Bốn nguồn: `osm` (324 ô, 88 MB), `ward` (23 đa giác quận), `plateau` (4 692 ô, 193 MB), `dem` (1 225 ô, 63 MB). Chạy `node tools/city/fetch.mjs`, tải lại được từ chỗ dở. Kiểm: Tháp Tokyo tới Skytree 8,2 km, ga Tokyo cách gốc 738 m, chiếu đi chiếu về không sai lệch.
- OpenFreeMap có sẵn `name:ja-Hira` cho hầu hết ga và khu. 28 ga thiếu được điền trong `kana.mjs`.
- **M2**: `tools/city/{buildings,bake,kana,bin}.mjs`, ra `public/tokyo/` 29,9 MB: 979 ô 1 km, 1 977 552 nhà, 499 ga, 3 150 tên khu có cách đọc (từ dữ liệu của Bưu chính Nhật). PLATEAU đo năm 2020 nên thiếu tháp mới: thêm 103 tòa từ 70 m trở lên lấy ở OSM, và lấp các hố móng còn trong bản đồ độ cao. Độ cao cầu lớn ở vịnh đặt tay (`HIGH`). Sửa nguồn xong thì chạy lại `bake.mjs`, rồi `covers.mjs`.
- **M3, M4**: mọi ô dựng trong hai worker rồi đưa lên GPU mỗi khung hình một ô. Nhà gần có mặt tiền theo loại, xa là khối, xa nữa là ảnh nền và nhà từ 31 m. Va chạm có hai kiểu: hộp (nhà vuông) và đoạn tường (nhà nhiều cạnh). Bị ép giữa hai nhà thì đứng yên chứ không xuyên tường.
- **M5**: cầu, cao tốc, đường sắt trên cao có trụ; cây, cột điện, đèn; Tháp Tokyo, Skytree, cầu Rainbow, cầu Gate bản thô. Khung `districts/` cùng khu mẫu là cầu Nihonbashi (`districts/nihonbashi.ts`): cầu đá hai nhịp, sư tử, kỳ lân, cột mốc 0 km. Khu dựng tay chỉ dọn phần thô trong vòng `clear` của nó.
- **M6**: phím `N` mở bản đồ 23 quận, kéo và phóng được, bấm ga nào cũng tới được. Ngôi sao mở vùng riêng (Tháp Tokyo, Skytree), hình thoi là khu dựng tay. Tên khu hiện theo chỗ đứng.
- **M7, M8**: 16 hoa văn truyền thống, 90 hình, 128 nắp trong 23 quận và 10 nắp ở năm vùng khác. 92 nắp đặt đúng địa chỉ có nắp cống thiết kế ngoài đời, cách địa chỉ trung bình 9 m, xa nhất 41 m. Nắp gang thường rải trên mọi con phố.
- **M9**: đứng cạnh nắp bấm `E`, chà để lấy bản rập, được 10 cánh hoa. Phím `C` mở sổ: theo quận, theo vùng, bảng hoa văn đã gặp. Đủ một quận thưởng 30, đủ 16 hoa văn thưởng 100, đủ cả bộ thưởng 300. Tệp lưu cũ mở bình thường.
- **M10**: `tools/city/check.mjs` tìm ra bốn lỗi đã sửa: chỗ xuống tàu nằm trong lòng nhà (新橋, 両国, 荻窪, 池袋), chỗ xuống tàu trong sân kín (渋谷), mũi tên dẫn cắt góc nhà, và quá tải trên điện thoại.
- Thử đủ 499 ga (`node tools/city/check.mjs travel --all`) lộ thêm một lỗi mà 30 ga chính không chạm tới: đi từ xa về ga 日本橋 thì trong lúc chờ dựng cầu, thành phố quanh ga bị bỏ mất. Đã sửa ở `Stream.ready` và `Tokyo.prepare`; phần `travel` giờ thử đi từ xa tới mọi khu trong `DISTRICTS`.
- **Kết quả kiểm chứng cuối (23/12/2026)**: `npm run check:city -- --all` TẤT CẢ PASS (6 phần, đủ 499 ga, 1534 giây); `npm run check:tower` TẤT CẢ PASS (10 phần, 210 giây); `npm run build` và `build:single` xong không lỗi. Chơi thử bản đóng gói: đi tàu tới Tokyo, đi bộ, thấy nắp cống, không lỗi JavaScript, không thiếu tệp. Bản một tệp đúng là không có ga Tokyo.
- Tốc độ trên máy của chủ dự án (đồ họa tích hợp AMD Radeon, cửa sổ 1440×900): thành phố 19 tới 37 ms mỗi khung hình (27 tới 53 hình một giây), nặng nhất ở Nihonbashi và Asakusa; các vùng cũ 17 tới 23 ms.
- Hai chỗ đã đổi trong `tools/tower/`: `others.mjs` ẩn nắp cống khi so với số nền cũ (nắp cống là phần thêm có chủ ý; mọi thứ khác vẫn so chặt như trước), và `credits.mjs` chờ bảng Cài đặt mở tối đa 20 giây thay vì 5 (máy chạy nhiều trình duyệt cùng lúc thì 5 giây không đủ).

## Vướng mắc / cần chủ dự án quyết

- Hình trên nắp là thiết kế của game, không phải bản sao nắp thật. Muốn dùng hình thật thì phải xin phép từng đơn vị giữ bản quyền.
