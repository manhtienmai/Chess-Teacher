# Khu quanh Tháp Tokyo theo bản đồ thật

Spec, số đo và bản đồ: [docs/specs/khu-thap-tokyo.md](../specs/khu-thap-tokyo.md). Mọi tọa độ dưới đây theo hệ trục mục 3 của spec.

**Trạng thái: đang thi công. Chủ dự án cho làm tiếp ngày 22/12/2026 (`/goal resume`).**

## Mục tiêu
Chùa Zōjō-ji, công viên và phố quanh Tháp Tokyo đúng vị trí, khoảng cách, hướng và độ dốc thật ở tỉ lệ 1:1, đi bộ được từ
ga Shibakōen tới chân tháp, giữ nguyên tiến trình người chơi, nằm trong ngân sách vẽ và phát hành được trên website.

Ngoài phạm vi: bốn vùng khác, bên trong các tòa nhà, chi tiết thép của tháp.

## Quyết định đã chốt
- Bố cục phải là thật, phát hành chủ yếu trên website (chủ dự án, 22/12/2026).
- Phạm vi đủ 25 mốc, vì chủ dự án bảo làm tiếp mà không thu hẹp.
- Không commit: chủ dự án chưa trả lời câu hỏi về commit. Mọi thay đổi để nguyên trong thư mục làm việc.
- Tỉ lệ 1:1, gốc tọa độ ở tâm tháp: tọa độ trong mã bằng đúng tọa độ đo được, dễ kiểm tra.
- La bàn đổi từ 304 sang 214 để mặt dài FootTown nhìn ra Tokyo Tower-dōri như thật.
- Vùng mới dựng trong thư mục riêng `src/world/regions/shiba/`. Vùng cũ vẫn chạy tới mốc M22, nên lúc nào game cũng chơi được.
- Thử vùng mới bằng `game.stage(...)` có sẵn trong bản dev, chưa cần đưa lên bản đồ tàu.
- File dùng chung (`kit.ts`, `region.ts`, `guide.ts`, `city.ts`, `nature.ts`) chỉ được thêm; bốn vùng khác phải cho kết quả y như cũ.
- `v-pond` chuyển thành vũng nước sau mưa vì ngoài đời không có ao nào soi trọn tháp.
- Tam quan vẽ nguyên vẹn dù ngoài đời đang bọc giàn giáo tới 11/2032.

## Mốc

### Giai đoạn A — Nền

- [x] M1 — Bộ kiểm chứng một lệnh
  - Phạm vi: dựng `npm run check:tower` với sáu phần ở spec mục 9, các phần độc lập chạy song song. Ghi số nền của năm vùng hiện tại để so về sau. Thêm `playwright-core` vào devDependencies.
  - File: `tools/tower/check.mjs`, `tools/tower/{map,walk,budget,views,others}.mjs`, `tools/tower/baseline.json`, `package.json`; lấy từ `docs/specs/khu-thap-tokyo-nguon/kiem-tra/`
  - Phụ thuộc: không
  - Kiểm chứng: `npm run check:tower -- types others` pass; `map` fail trên bố cục cũ (chứng tỏ nó bắt được lỗi)
- [x] M2 — Nướng dữ liệu bản đồ
  - Phạm vi: từ OSM, DEM, PLATEAU sinh ra một tệp gồm móng và chiều cao nhà, lưới độ cao 4 m, tim đường, lối đi, vùng cây, đa giác đi lại. Khớp chiều cao theo phần móng chồng nhau, không theo tâm gần nhất. Đo chiều cao Đại Điện và hội quán.
  - File: `tools/tower/bake.mjs`, `src/world/regions/shiba/map-data.ts`, `src/world/regions/shiba/map.ts` (đọc dữ liệu)
  - Phụ thuộc: M1
  - Kiểm chứng: `npm run check:tower -- map` pass phần dữ liệu; tệp ≤ 120 KB nén; nướng lại hai lần ra tệp giống hệt
- [x] M3 — Khối chặn xoay được và lưới ô
  - Phạm vi: `Collider` thêm góc xoay tùy chọn; `resolve`, `cameraRoom`, `veil`, `sidestep` tra theo ô thay vì quét hết. `Kit.block` nhận góc bất kỳ.
  - File: `src/world/kit.ts`, `src/world/region.ts`
  - Phụ thuộc: M1
  - Kiểm chứng: `npm run check:tower -- others` pass; test đi sát tường xoay 27,5° không lọt, không kẹt góc
- [x] M4 — Mặt đất thật
  - Phạm vi: `layout.ts` với hằng số spec mục 4; `height()` nội suy từ lưới, chỉnh phẳng ở sân, bậc thang, tường chắn; mặt đất chia mảnh có mức chi tiết.
  - File: `src/world/regions/shiba/{layout,ground,index}.ts`
  - Phụ thuộc: M2
  - Kiểm chứng: `npm run check:tower -- map` pass phần địa hình
- [x] M5 — Ranh giới đa giác
  - Phạm vi: `confine()` theo đa giác, trượt dọc mép; khối chặn ở tường và hàng rào thật.
  - File: `src/world/region.ts`, `src/world/regions/shiba/bounds.ts`
  - Phụ thuộc: M3, M4
  - Kiểm chứng: `npm run check:tower -- walk` pass phần "không lọt ra ngoài"
- [x] M6 — Bộ dựng đường
  - Phạm vi: đường gấp khúc có dốc, vỉa hè, bó vỉa, vạch sang đường, vạch làn, giao lộ. Dựng mọi đường ở spec mục 4.
  - File: `src/world/street.ts` (mới), `src/world/regions/shiba/streets.ts`
  - Phụ thuộc: M4
  - Kiểm chứng: `npm run check:tower -- map` pass phần tim đường; ảnh chụp từ trên trùng bản đồ
- [x] M7 — Mũi tên theo lối đi thật
  - Phạm vi: đồ thị lối đi từ dữ liệu bản đồ; quãng xa đi theo đồ thị, quãng gần vẫn dùng cách cũ.
  - File: `src/play/guide.ts`, `src/world/regions/shiba/ways.ts`
  - Phụ thuộc: M5, M6
  - Kiểm chứng: `walk` pass; đường ga A4 → chân tháp dài không quá 850 m, tìm trong dưới 10 ms
- [x] M8 — Nhà thật và thành phố xa
  - Phạm vi: nhà vòng ngoài dựng khối từ móng thật, gộp theo mảnh; khoét lỗ thảm thành phố; mặt tiền theo loại nhà cho nhà mặt phố.
  - File: `src/world/regions/shiba/buildings.ts`, `src/world/city.ts`
  - Phụ thuộc: M4
  - Kiểm chứng: `map` pass phần chiều cao; vòng ngoài ≤ 40 nghìn tam giác và ≤ 25 lệnh vẽ
- [x] M9 — Cây ít lệnh vẽ
  - Phạm vi: gộp cây theo mảnh và mức chi tiết, cây xa thành tấm phẳng; rải trong đúng vùng rừng và bãi cỏ thật.
  - File: `src/world/nature.ts`, `src/world/regions/shiba/trees.ts`
  - Phụ thuộc: M4
  - Kiểm chứng: cây ≤ 90 lệnh vẽ ở mọi chỗ đo trên điện thoại; `others` pass

### Giai đoạn B — Trục chính, từ tháp ra ga

- [x] M10 — Tháp vào chỗ thật, xoay la bàn
  - Phạm vi: tháp ở (0, 0), la bàn 214, biển chỉ hướng và tên địa danh trên đài, hướng núi Phú Sĩ, ô kính sàn nhìn xuống bản đồ thật.
  - File: `src/world/regions/shiba/index.ts`
  - Phụ thuộc: M8
  - Kiểm chứng: `views` cho bốn cảnh trên đài; núi Phú Sĩ hiện qua mặt 南西
- [x] M11 — Sân tháp và Tokyo Tower-dōri
  - Phạm vi: sân trước, bến taxi, trạm xe buýt, bãi xe, 34 bậc, cờ cá chép, mặt tiền nhà bên kia đường, bốt cảnh sát.
  - File: `src/world/regions/shiba/plaza.ts`
  - Phụ thuộc: M6, M10
  - Kiểm chứng: `map`, `walk`, `budget` pass cho khu này
- [x] M12 — Khe Momiji và dốc một chiều
  - Phạm vi: vách 15 m, thác đá, suối, lối bậc, điện Quan Âm Như Ý Luân, cầu thang bãi xe ngầm 23 bậc.
  - File: `src/world/regions/shiba/momiji.ts`
  - Phụ thuộc: M6, M9
  - Kiểm chứng: `map`, `walk` pass; ảnh điểm ngắm 7 và 9
- [x] M13 — Iwaida-dōri và Tokyo Prince
  - Phạm vi: đường hai dải, giao lộ dưới tháp, mặt khách sạn, đường cạnh chùa 301 m.
  - File: `src/world/regions/shiba/iwaida.ts`
  - Phụ thuộc: M6, M8
  - Kiểm chứng: `map`, `walk`, `budget` pass
- [x] M14 — Tam quan và sân chùa
  - Phạm vi: tam quan, cổng đen, tháp chuông, Kinh tàng, Từ Vân Các, đền Kumano, thông Grant, 9 cây bạch quả đúng chỗ.
  - File: `src/world/regions/shiba/temple-court.ts`, dùng `src/world/temple-kit.ts`
  - Phụ thuộc: M3, M4
  - Kiểm chứng: `map` ≤ 1,5 m và ≤ 2°; đi xuyên được lòng tam quan
- [x] M15 — Đại Điện và các điện
  - Phạm vi: Đại Điện, An Quốc Điện, Quang Nhiếp Điện, hội quán, các cầu thang quanh đó.
  - File: `src/world/regions/shiba/temple-halls.ts`, `src/world/temple-kit.ts`
  - Phụ thuộc: M14
  - Kiểm chứng: `map` pass; ảnh điểm ngắm 2 thấy tháp bên phải Đại Điện, lệch 14° ± 2°
- [x] M16 — Hàng Địa Tạng và lăng Tokugawa
  - Phạm vi: hàng tượng 76 m cầm chong chóng, Quan Âm hướng tây, cổng lăng, tường lăng, nghĩa trang nhìn từ ngoài.
  - File: `src/world/regions/shiba/jizo.ts`
  - Phụ thuộc: M14
  - Kiểm chứng: `map`, `budget` pass; ảnh điểm ngắm 3 và 4
- [x] M17 — Hibiya-dōri và hai ga
  - Phạm vi: đường 3 + 3 làn, dải công viên hai bên, cửa A4 là chỗ xuất phát, cửa Onarimon A1, tượng Perry, cổng Đài Đức Viện, Nhị Thiên Môn.
  - File: `src/world/regions/shiba/hibiya.ts`
  - Phụ thuộc: M6, M8
  - Kiểm chứng: `walk` đi liền từ A4 tới cửa tháp; `budget` pass

### Giai đoạn C — Công viên Prince và phố Đại Môn

- [x] M18 — Bãi cỏ công viên Prince
  - Phạm vi: bãi cỏ lớn, bãi cỏ tròn, 50 bậc sườn dốc, chân Park Tower, vũng nước soi tháp.
  - File: `src/world/regions/shiba/prince.ts`
  - Phụ thuộc: M9, M17
  - Kiểm chứng: `map`, `walk` pass; ảnh điểm ngắm 5 và 6 soi được từ 26 m tới ngọn
- [x] M19 — Gò Maruyama và hồ Benten
  - Phạm vi: gò mộ cổ cao 16,6 m có lối lên, hồ dài hẹp, cầu, lối vòng.
  - File: `src/world/regions/shiba/maruyama.ts`
  - Phụ thuộc: M18
  - Kiểm chứng: `map` pass; lên được đỉnh gò
- [x] M20 — Phố Đại Môn
  - Phạm vi: phố 240 m, cổng Đại Môn, mặt tiền cửa hàng.
  - File: `src/world/regions/shiba/daimon.ts`
  - Phụ thuộc: M17
  - Kiểm chứng: `map`, `budget` pass; ảnh điểm ngắm 1

### Giai đoạn D — Nội dung và chuyển sang vùng mới

- [x] M21 — Từ vựng, nhân vật, điểm ngắm, phim giới thiệu
  - Phạm vi: đặt lại 16 từ, Aoi, Haruto (đổi đáp án sang 右), 13 điểm ngắm, thang máy, xe cộ, người đi bộ, phim giới thiệu, âm thanh theo khu.
  - File: `src/learning/regions/tower.ts`, `src/world/regions/shiba/{index,life}.ts`
  - Phụ thuộc: M11 tới M20
  - Kiểm chứng: `walk` tới được cả 16 từ, 2 nhân vật, 13 điểm ngắm và các cổng; danh sách mã trùng với số nền
- [x] M22 — Thay vùng cũ
  - Phạm vi: trỏ `tower` sang vùng mới, thử với tệp lưu cũ, xóa các file `tower*.ts` cũ không còn dùng.
  - File: `src/world/regions/index.ts`, `src/world/regions/tower*.ts`
  - Phụ thuộc: M21
  - Kiểm chứng: `npm run check:tower` pass; tệp lưu cũ mở ra giữ nguyên từ, dấu, điểm ngắm, bưu ảnh

### Giai đoạn E — Phát hành

- [x] M23 — Điện thoại và thời gian tải
  - Phạm vi: ẩn hiện theo khu, hạ chi tiết khi vượt ngân sách, đo thời gian vào vùng.
  - File: `src/world/regions/shiba/*.ts`
  - Phụ thuộc: M22
  - Kiểm chứng: `budget` pass ở mọi chỗ, cả cầm dọc và cầm ngang; vào vùng không chậm hơn số nền quá 20%
- [x] M24 — Ghi nguồn bản đồ
  - Phạm vi: mục "Nguồn dữ liệu" trong Cài đặt và README; ghi giấy phép ODbL ở đầu tệp dữ liệu; chốt chuyện GSI.
  - File: `src/ui/ui.ts`, `src/ui/style.css`, `README.md`, `src/world/regions/shiba/map-data.ts`
  - Phụ thuộc: M2
  - Kiểm chứng: mở được từ Cài đặt ở cả hai cỡ màn hình, đủ ba nguồn
- [x] M25 — Kiểm tra cuối và tài liệu
  - Phạm vi: chạy đủ, xem từng ảnh, cập nhật README và TIEN-DO, bản một file.
  - File: `README.md`, `docs/TIEN-DO.md`
  - Phụ thuộc: M23, M24
  - Kiểm chứng: `npm run check:tower`, `npm run build`, `npm run build:single` đều pass

Các mốc có thể làm song song vì không sửa chung file: M3 với M2; M6, M8, M9 sau M4; M12, M13, M14, M17 khi xong giai đoạn A.

## Nhật ký

### M1
- Thêm `tools/tower/` (check, lib, map, walk, budget, views, others, reference.json, baseline.json), lệnh `npm run check:tower`, `playwright-core`, `.check` trong `.gitignore`; `game.stage(R, id)` nhận thêm mã vùng để thử vùng mới với nội dung `tower`.
- `reference.json` rút thẳng từ OSM, PLATEAU, DEM, không đi qua tệp nướng. Vùng mới phải khai báo `survey = { marks, roads, stairs }` và `boundary` để được so.
- Tối đa 4 trang cùng lúc: 15 trang làm trình duyệt sập. Đo lệnh vẽ ở độ phân giải 0,1 cho cùng con số, nhanh gấp 8 lần.
- Cờ: `--partial` chỉ xét những gì đã dựng; `--old` đo vùng cũ; phần `baseline` ghi lại số nền (chỉ khi cố ý).
- Kết quả trên bố cục cũ: `types`, `others`, `walk`, `views` pass; `map` fail như mong đợi (độ cao lệch 8,25 m); `budget` fail ở điện thoại (12/28 chỗ cầm ngang). Cả bộ 177 giây, chờ M3 rút ngắn.

### M2
- `tools/tower/{geo,plateau,heights,bake,sight}.mjs`, dữ liệu gốc ở `tools/tower/source/`. Kết quả: `src/world/regions/shiba/map-data.json` 116 KB, nén 66,5 KB; đọc bằng `src/world/regions/shiba/map.ts` (`houses`, `roads`, `ways`, `lines`, `areas`, `points`, `named`, `mark()`, `terrain()`, `box()`, `inside()`).
- Dùng tệp JSON (mã hoá VLQ) thay vì `map-data.ts`; thêm `resolveJsonModule` vào tsconfig.
- Đại Điện cao 35,1 m. PLATEAU gộp Đại Điện, hội quán, Quang Nhiếp Điện thành một khối nên thuộc tính chiều cao của khối không dùng được: đo mặt mái tại từng móng. Spec đã sửa: Quang Nhiếp Điện 20,2 m chứ không phải 35,3 m.
- Dữ liệu có sẵn cho các mốc sau: 34 bậc sân tháp (−74, 18)→(−77, 45), 50 bậc Prince (−422, −31)→(−455, −15), tường lăng cao 2 m, tường chắn Prince Park 184 m, 142 đoạn lan can.
- Kiểm chứng: `npm run check:tower -- types map --data` pass; nướng hai lần giống hệt.

### M3
- `Collider.a` (radian, cùng chiều `ry`), `Kit.oriented = true` để `block()` xoay đúng góc lẻ (mặc định tắt nên vùng cũ không đổi), `covers()` xuất từ `region.ts`.
- `src/world/field.ts`: lưới ô 8 m. `resolve` và `cameraRoom` chỉ hỏi ô đang đứng, giữ đúng thứ tự đẩy như quét cả danh sách.
- Thêm phần `engine` vào bộ kiểm chứng: 64 000 bước quanh khối xoay giống hệt khối song song trục (lệch dưới 1e-6 m), không kẹt.
- `sidestep` và các `veil` vẫn quét hết vì chỉ chạy một lần mỗi khung hình.
- Kiểm chứng: `npm run check:tower -- engine others` pass, bốn vùng khác trùng khít từng ô với số nền; `others` từ 126 xuống 60 giây.

### M4
- `src/world/regions/shiba/{layout,ground,index}.ts`, `src/core/path.ts` (hình học đường gấp khúc, đa giác: `along`, `offset`, `slice`, `resample`, `hold`…).
- `height()` = địa hình thật + mặt đường phẳng theo bề ngang + thềm FootTown + bậc thang (`FLIGHTS`, lấy từ bản đồ), lưới 1 m tính một lần. Nền vẽ từ ảnh nhìn trên xuống (`ground.ts` `paint`), cánh hoa và vũng đèn theo `scatter(trees, lights)`; vật liệu bất kỳ muốn có cánh hoa thì gọi `strew(...)`.
- Mảnh lưới 2 m gần lối đi, 5 m ở xa, 12 m dưới vành nhà. `sink` hạ nền dưới đường và bậc thang.
- Bậc leo lên thềm nhà (Quang Nhiếp Điện, Đại Điện) chưa san: làm ở M15.
- Kiểm chứng: `npm run check:tower -- map --partial` pass, 24 điểm lệch 0,16 m.

### M5
- Ranh giới 94 đỉnh trong `layout.ts` (`BOUNDARY`), diện tích 199 000 m², bám mép vỉa hè, mặt nhà, tường thật. `bounds.ts`: `keepIn` (trượt dọc mép, ô sâu bên trong khỏi xét), `reachable(x, z, pad)`, `edges()` dựng tường, kè, rào, lan can, bậc thang từ bản đồ.
- Không sửa `region.ts`: vùng tự ghi đè `confine`.
- Kiểm chứng: `walk --partial` pass, tới được 195 456 m², không lọt ra ngoài; 28 giây.

### M6
- `src/world/street.ts` (dùng chung): `Soup` (gom tam giác), `wall`, `fence`, `guard`, `steps`, `Streets` (mặt nhựa, bó vỉa, vỉa hè tự cắt ở giao lộ, vạch sơn, vạch sang đường, `lift`, `rise`, `aprons`). Mỗi ô 120 m một mesh, một vật liệu.
- `shiba/streets.ts`: 82 đoạn đường dựng nổi, bề rộng vỉa hè suy từ bản đồ; `network` là mạng đường. `shiba/parts.ts`: chia cảnh thành ô 90 m, `parts.at(x, z, reach)`.
- Đèn giao thông, đèn đường, biển báo đặt ở M13, M17.
- Kiểm chứng: `map --partial` pass 4 tim đường và 2 bậc thang; ảnh từ trên trùng bản đồ.

### M7
- `shiba/ways.ts` (`Trails`): đồ thị khoảng 3 800 nút từ vỉa hè, đường mòn, bậc thang, vạch sang đường, ngõ nhỏ, thêm lưới nút 8 m trên sân chùa trống. Đoạn nào chạm khối chặn thì tự bỏ, nên dựng thêm nhà hay tường không phải sửa đồ thị (`Trails` phải tạo sau khi đã thêm hết khối chặn).
- `region.ts`: thêm `wayTo(from, to)` (mặc định null, bốn vùng khác không đổi) và `clear(x, z, pad)`. `guide.ts`: xa hơn 45 m thì bám lối trên bản đồ, quãng đầu và quãng cuối vẫn tự dò như cũ.
- `walk` giờ kiểm luôn từng nút trên lối từ ga tới mọi điểm, và đường ga → tháp không quá 850 m.
- Kiểm chứng: `walk --partial` pass, ga → tháp 739 m; tìm đường thường 2–9 ms; `others` pass.

### M8
- `shiba/buildings.ts`: `cityBlocks(sky, skip, survey)` dựng khối từ móng thật cho mọi nhà chưa có bản dựng riêng (`skip` là danh sách trong `index.ts`, hằng `OWN`), `solid(móng, cao)` tạo khối chặn, `farCity` là thảm thành phố với lỗ khoét đúng khung `OUTER` và cao tốc C1 theo tim thật.
- `city.ts`: `FarKit.extrude` (đa giác bất kỳ), `FarKit.hipped` (mái dốc), `facades()` (gộp nhiều mảnh chung một vật liệu). `bake.mjs` nướng thêm `high` (mái của khối cao), tệp 67,7 KB nén.
- Mặt tiền tầng trệt mới là hình vẽ của shader; chi tiết nổi (mái hiên, biển, ban công) thêm theo từng phố ở M13, M17, M20.
- Kiểm chứng: `types map walk --partial` pass; vành nhà 34 nghìn tam giác, 21 lệnh vẽ. Vào vùng 4,5 giây, vùng cũ 4,6 giây trên cùng máy thử (mốc so cho M23).

### M9
- `src/world/woods.ts` (dùng chung): `Woods` chọn mức chi tiết theo khoảng cách (gần: đủ cành lá và bóng đổ; vừa: 1/4 số lá; xa: tấm ảnh quay về camera, cả khu một lệnh vẽ; trên đài cao: tán khối). `Carpet`: cỏ và bụi thấp chỉ mọc quanh camera.
- `shiba/raster.ts` (lưới 1 m, tô đa giác, vạch đường), `shiba/trees.ts`: `plant` (1 669 cây), `hedgerows`, `undergrowth`; `green` là loại đất xanh, `full` là chỗ không trồng được. `SIGHTS` là danh sách tầm nhìn tới tháp phải chừa: đổi điểm ngắm thì sửa ở đây.
- `parts.hang(o, x, z, reach)` cho mesh rời. Bản đồ cánh hoa có thêm kênh lam là bóng râm dưới tán.
- `ways.ts`: nối mẩu lối rời, bỏ mẩu không tới được. `walk` báo lỗi nếu đồ thị không dẫn được từ ga tới tháp. Loài cây phần lớn là phỏng đoán, ghi rõ trong `trees.ts`.
- Kiểm chứng: cây ≤ 35 lệnh và ≤ 92 nghìn tam giác trên điện thoại ở mọi điểm của tuyến; `others`, `map`, `walk --partial` pass.

### M10
- `shiba/summit.ts` (`Summit`): tháp gần/xa, hai tầng đài, khách, cờ cá chép, dòng đèn cao tốc; `see()` ẩn hiện, `ring()` thắp vương miện. `buildings.ts` xuất `EXPRESS` dùng chung cho cao tốc và dòng đèn.
- Biển trên đài theo +Z, +X, −Z, −X: 北東, 北西, 南西, 南東. `index.ts`: `lifts()` bốn cửa thang, `aloftViews()` bốn góc ngắm. `v-deck` giờ nhìn cao tốc C1 phía nam (không còn hướng Skytree), lời dịch đã đổi theo.
- Móng FootTown lệch 1,9 m vì thiếu cánh phụ phía sau: dựng ở M11.
- Kiểm chứng: `walk` pass (hai tầng đài tới được), `views` pass, ảnh cho thấy Phú Sĩ qua mặt 南西.

### M11
- File mới: `shiba/plaza.ts` (sân, bến taxi, bãi xe sau tháp, bốt cảnh sát, cánh phụ FootTown), `shiba/yards.ts` (mặt lát riêng, khai trong mảng `Yard[]`, ghép nhiều mảng khi tạo `Yards` ở `index.ts`), `shiba/fronts.ts` (`frontOf(nhà, x, z)` + `frontage(k, cạnh, [gian...], ground)` để đắp mặt tiền tầng trệt; M13, M17, M20 dùng lại), `shiba/furniture.ts` (đồ nhỏ). `street.ts` thêm `masonry` (tường đá xếp hàng, mặt quay về bên phải khi đi a → b).
- `layout.ts`: `PADS` san sân trước (nửa đông lõm dưới mặt đường, có tường kè), `LEG_BASE` là bệ chân tháp trước bên trái; lối tám bậc cạnh bệ dời ra 1,5 m.
- Cờ cá chép: 19 dây, tổng 333 con, từ FootTown ra giàn cột ở z = 40 (`KOI` trong `summit.ts`), không còn vắt qua đường. Giậu không mọc trên vỉa hè nữa.
- `survey.marks.foot` tính theo thân nhà cộng cánh phụ. 34 bậc xuống phố dưới đã có từ M6.
- Kiểm chứng: `types map walk views others budget --partial` pass (điện thoại nhiều nhất 240 lệnh vẽ, 668 nghìn tam giác); ảnh ngày và chiều tối đã xem.

### M12
- `shiba/momiji.ts`: hồ, suối, thác ba bậc, cầu đá phiến, đá trên sườn, miếu Như Ý Luân, cầu thang bãi xe ngầm 23 bậc có cửa sắt. `shiba/brook.ts` (`brook`, `cascade`) là nước chảy và thác dùng lại được.
- Hình khối nằm trong `layout.ts`: `BROOK`, `SLAB`, `WELL` (`inWell`, `wellAt`). `height()` tính cả đáy hố thang và mặt cầu; `bare()` thì không. Lưới đất khoét bằng `wellHole`, sân bê tông quanh hố che phần khoét dư.
- `map.ts` thêm bốn lối mòn bản đồ không ghi (biến `trail`), nên mũi tên chỉ đường, cây và nét vẽ nền tự tránh. Vị trí thác, hồ và hướng cầu thang là phỏng theo ảnh.
- `shiba/scenes.ts` (`groundViews`): góc ngắm dưới đất, mới có `v-exit`, `v-koi`, `v-momiji`; các mốc sau thêm vào đây.
- Kiểm chứng: `map walk views budget --partial` pass; ảnh ngày và chiều tối đã xem.

### M13
- `shiba/iwaida.ts`: đèn đường, đèn tín hiệu hai giao lộ (vị trí theo điểm `signal` của OSM), đèn đi bộ, biển xanh, hai trạm xe buýt, dải phân cách có đỗ quyên, mặt tiền thư viện Sankō, trường mẫu giáo và phía vườn của Tokyo Prince.
- `shiba/roadside.ts` dùng lại được cho M17, M20: `lamps`, `signals`, `crossingLights`, `guideSign`, `facing`, `at`. `lamps` tự nhích khỏi gốc cây và lòng đường qua `skip`.
- `streets.ts` xuất `pavements` (vỉa hè tách khỏi mép đường), `median`, `medianLine`. `Yards` nhận cả mạng đường: phần sân lấn vào đường thì chui xuống dưới.
- Cửa chính Tokyo Prince quay ra bãi xe phía sau, ngoài ranh giới đi bộ, nên chỉ dựng hông nhà. Vườn trước khách sạn và góc cỏ cạnh bốt cảnh sát là suy đoán vì bản đồ để trống (thêm trong `map.ts`).
- Kiểm chứng: `map walk budget views --partial` pass; nặng nhất máy bàn 1,16 triệu tam giác, 269 lệnh; điện thoại 699 nghìn, 280 lệnh.

### M14
- `shiba/temple-court.ts` (`templeCourt`, `COURT_YARDS`): tam quan, cổng đen, tháp chuông, Kinh tàng, Từ Vân Các, nhà nước tẩy tịnh, miếu Kumano, bia, đèn đá, lối đá. Mỗi công trình lớn một Kit riêng để ẩn theo khoảng cách; `site(id, hướng, …)` lấy tâm, cỡ, góc thẳng từ móng trên bản đồ.
- `shiba/temple-parts.ts` dùng tiếp cho M15–M17: `FRONT`, `SIDE` (hai hướng của chùa), `bronzeLantern`, `donationRack`, `pillar`, `stele`, `plate`, `timberHall`, `cover`.
- `index.ts`: `raise()` nhận cụm công trình, `floors` là sàn đi được của nền cao (đi xuyên lòng tam quan qua đó), `bell` đánh tiếng `bonsho`.
- Bậc lên sân Đại Điện rộng 17,6 m, 15 bậc (`GRAND` trong `layout.ts`): bản đồ chỉ có tim lối, bề rộng lấy theo khoảng trống giữa hai mảng cây; số bậc là ước lượng. Cây Tướng Grant đặt trong vòng rào ở (−402, 104,9).
- Kiểm chứng: `map walk budget --partial` pass (23 hạng mục đã so); ảnh ngày và chiều tối đã xem.

### M15
- `shiba/temple-halls.ts`: Đại Điện (`T.daiden` phóng theo móng thật), An Quốc Điện, Viên Quang Đại Sư Đường, Quang Nhiếp Điện, sân trên, sàn cao trước hội quán. `hallAt(u, f)` là hệ toạ độ sân trên (gốc ở tâm Đại Điện, u sang phải, f ra trước).
- Thẻ `incline` của OSM cho biết hai cầu thang 29 bậc đi lên một sàn cao, nên có `DECK`, `deckFloor` trong `layout.ts`; cầu thang 24 bậc đi xuống tầng dưới Đại Điện (`CRYPT`). `shiba/stairwell.ts` (`stairwell`, `apron`, `wellHole`) dùng chung cho hố này và hố bãi xe; `inWell`, `wellAt` nhận hố làm tham số đầu.
- `concreteHall`, `plot` dùng chung với sân dưới. Hướng mặt trước của An Quốc Điện và kiểu mái các điện phụ là phỏng đoán theo móng.
- Đã sửa: tách mã hố thang làm vách cuối rơi vào giữa bậc (phần `walk` bắt được).
- Kiểm chứng: `map` (30 hạng mục), `walk`, `budget`, `views` pass; góc `v-temple` có tháp bên phải Đại Điện, lệch 13,9°. Nặng nhất máy bàn 1,33 triệu, điện thoại 865 nghìn (sát mức 900 nghìn, trên đài): cần để ý ở M23.

### M16
- `shiba/jizo.ts` (`jizo(parts, ground, lite)`): hàng 千躰子育地蔵 dài 76 m chia 7 đoạn theo dốc (mỗi đoạn ẩn hiện riêng, điện thoại chỉ 2 hàng tượng), lầu 西向聖観音, cổng đồng 鋳抜門, 8 tháp mộ sau tường, nghĩa trang chùa trong `Parts`.
- Lưng hàng tượng quay ra đường, mặt nhìn vào An Quốc Điện. Ba mặt tường lăng không có trên bản đồ, vẽ theo đường bao khu mộ (`map.ts`). Hình rồng trên cổng và vị trí 8 tháp là vẽ phỏng.
- `trees.ts` có lớp `kerbside` để hàng anh đào hai bên đường sau chùa đứng được sát vỉa hè. `raise()` trong `index.ts` trả về các nhóm đã dựng.
- Thêm góc ngắm `v-jizo`, `v-tunnel` trong `scenes.ts`.
- Kiểm chứng: `map` (32 hạng mục), `walk`, `budget`, `views` pass. Nặng nhất máy bàn 1,34 triệu, điện thoại 871 nghìn (trên đài).

### M17
- `shiba/hibiya.ts` (đèn đường, tín hiệu, biển hướng, trạm xe buýt, tượng Perry, bia sứ thần, tượng sóc, giàn hoa), `shiba/station.ts` (hố thang A4, nhà che A3 và Onarimon A1, hộp thang máy, cầu vượt đi bộ), `shiba/gates.ts` (`guardGate`: cổng tám chân ba gian cho Đài Đức Viện và Nhị Thiên Môn).
- Chỗ xuất phát dời tới miệng hố A4 (−575,2; −163,2). Hướng hố thang và số bậc là phỏng đoán; hình dáng, màu hai cổng theo kiểu thức chung, không đo từng chi tiết. Cầu vượt chỉ để nhìn, không lên được (nền một độ cao).
- Tên ngã tư 芝公園グランド前, 増上寺前, 御成門 lấy từ tài liệu của Sở Cảnh sát Tokyo và quận Minato. Vị trí cửa ga, trạm, bia lấy từ OSM.
- `shiba/edges.ts` tách khỏi `bounds.ts` để hết nhập vòng; lan can được dời ra mép nhựa. `ways.ts`: lối đi biết lách qua cột đèn, gốc cây. `stairwell.ts` nhận `door`, có má bậc và ngưỡng.
- Trên điện thoại hai cổng ẩn khi đứng trên đài (cách 470 m) để giữ ngân sách.
- Kiểm chứng: cả `types engine map walk budget views others` pass. Ga → tháp 775 m. Nặng nhất máy bàn 1,36 triệu, điện thoại 878 nghìn.

### M18
- `shiba/prince.ts`: trục vườn có giậu, dải hoa, hai bồn tròn quanh gốc cây, đèn, ghế, khăn ngồi ngắm hoa trên bãi cỏ lớn và bãi cỏ tròn, mặt tiền tầng trệt Park Tower và dãy nhà thấp. Kiểu bồn hoa và mặt tiền là vẽ phỏng.
- `shiba/puddle.ts`: vũng nước 8,8 × 3,6 m soi cảnh thật; máy yếu và điện thoại dùng bóng tháp lật ngược cắt đúng mép vũng. `PUDDLE` trong `layout.ts` cũng san phẳng nền ở đó.
- Đổi so với đặc tả: `v-pond` từ (−400, −58) sang (−364,5; −62) vì chỗ cũ nằm trên sườn dốc; chỗ mới phẳng, thấy tháp từ 13 m tới ngọn (đo bằng `sight.mjs`).
- Kiểm chứng: `types map walk budget views` pass. Máy bàn 1,37 triệu tam giác, 429 lệnh khi có bóng nước; điện thoại 884 nghìn.

### M19
- `shiba/maruyama.ts`: hồ Benten (mặt nước, bờ đá, rùa), hai cầu đúng chỗ lối đi cắt mặt nước, miếu Inari 円山随身稲荷, bia Inō Tadataka, bia Ōno Banboku, biển tên, ghế, đèn. `layout.ts` thêm `BENTEN`, `SPANS` (cầu đi bộ được), `soil` (mặt đất dưới gầm cầu).
- Vẽ phỏng: kiểu cầu, màu cầu, mực nước, kích thước bia. Nguồn chỉ xác nhận có cầu và bia là bệ bậc với phiến đá có bản đồ Nhật.
- `Water.spare(root, near)` (file dùng chung, chỉ thêm): bỏ vật thấp ở xa khỏi ảnh soi. Trước đó chỗ (−520, −210) vẽ 1,84 triệu tam giác, vượt trần; sau còn 1,34 triệu. Trên điện thoại hồ không soi cảnh.
- `walk` kiểm thêm `survey.reach`: đỉnh gò, miếu, hai cầu, bờ hồ đều đi tới được theo lối trên bản đồ.
- Kiểm chứng: `types engine map walk budget views others` pass; ga → tháp 773 m; điện thoại 877 nghìn tam giác.

### M20
- `shiba/daimon.ts`: cổng Đại Môn (kiểu 高麗門, dựng lại 1937, hai trụ chính, hai trụ chống sau có mái nhỏ), mặt tiền 15 nhà hai bên, biển đứng, đèn, lan can, bồn hoa, ngã tư trước cổng, bia đá, bản đồ khu phố. Đủ 35/35 hạng mục bản đồ.
- Vẽ phỏng: màu cổng, chữ 増上寺 trên biển, tên cửa hàng và tên nhà. Nguồn chỉ ghi kiểu cổng, năm, vật liệu, mái ngói (tabi-mag.jp/tk1268).
- `v-street` nhìn từ lòng đường (−545, 170) về tam quan, tháp nhô bên phải; chỗ bấm đặt trên vỉa hè (−538, 159).
- Kiểm chứng: `types map walk budget views` pass; máy bàn nặng nhất 1,38 triệu, điện thoại 877 nghìn. `walk` báo một lần tìm đường 1,16 giây khi máy đang chạy bốn việc cùng lúc (các lần trước 8–60 ms); xem lại ở M21.

### M21
- Tệp mới `shiba/life.ts`: 11 tuyến xe chỉ rẽ trái (không cắt dòng ngược chiều), 10 nhóm người ẩn hiện theo khoảng cách, bồ câu, chim, tiếng nền theo chỗ đứng (`hear`). `shiba/index.ts`: 16 từ, Aoi, Haruto, ga, `inspect`, phim mở đầu 5 khung đi từ hàng anh đào dưới tháp ngược về cửa ga A4.
- Tệp dùng chung mở rộng: `traffic.ts` thêm `reach` (chỉ vẽ xe gần) và `wary` (nhường xe tuyến khác), mặc định tắt nên vùng khác không đổi; `audio.ts` tự cập nhật khi vùng đổi mức tiếng nền.
- Haruto đứng ở mép bãi cỏ tròn (−336, −107) chứ không ở bãi cỏ lớn: ở bãi cỏ lớn dãy nhà che mất mái chùa nên câu hỏi không trả lời được bằng mắt. Đáp án đổi sang 右; câu của Aoi về 南西 sửa lại theo la bàn mới.
- Ao khe Momiji cũng dùng `Water.spare`; điện thoại ẩn các nhà phụ của chùa khi đứng dưới đất cách quá 190 m (`Parts.hang` thêm `foot`). `walk` kiểm thêm lối người đi bộ (`survey.walkways`).
- Kiểm chứng đủ mã, không dùng `--partial`: `types map walk others budget views` pass; 36 hạng mục, máy bàn nặng nhất 1,46 triệu / 442 lệnh, điện thoại ngang 877 nghìn / 379, dọc 789 nghìn / 300. Tìm đường lâu nhất 9,5 ms, nên 1,16 giây ở M20 là do máy bận.

### M22
- `regions/index.ts` trỏ `tower` sang `./shiba`, danh sách chữ tải trước mở từ 78 lên 370 ký tự. Đã xóa `tower.ts`, `tower-{glen,ground,layout,park,street,temple}.ts` và các hàm chỉ chúng dùng trong `tower-shops.ts`, `tower-trees.ts`. Còn lại `tower-{life,props,shops,trees}.ts` vì vùng mới dùng.
- Bản lưu các tệp đã xóa (có cả phần sửa chưa commit của lần dựng lại tháp): `.check/vung-thap-cu/`, thư mục này git bỏ qua.
- Phần kiểm mới `tools/tower/save.mjs`: mở tệp lưu cũ, đi thẳng vào vùng mới, so từng mục. Người đã xem phim cũ sẽ không tự thấy phim mới, muốn xem thì bấm xem lại ở bản đồ tàu.
- Kiểm chứng: cả tám phần `types engine map walk save others budget views` pass, `npm run build` pass; gói vùng tháp 197 KB nén.
- Đo trước khi xóa, tính cả lúc vào thị trấn: máy bàn cũ 5,9–8,6 giây, mới 9,2–13,7; điện thoại ngang cũ 5,6–6,8, mới 7,8–11,5. Chậm hơn nhiều, M23 phải xử lý.

### M23
- Đo trên bản đóng gói, mỗi lượt một trang mới, xen kẽ với bản đã commit: từ lúc bấm đi tới lúc dựng xong, máy bàn 3,29 giây (bản đã commit 3,10, chậm hơn 6%), điện thoại ngang 2,83 (2,65, chậm hơn 7%). Cả hai bản đều chơi được sau 4,4 giây vì màn hình tàu dài tối thiểu chừng đó. Vào lại lần sau: chậm hơn 11% và 17%. Trước khi tối ưu, lần đầu trên điện thoại chậm hơn 65%.
- Chỗ tốn nhất và cách sửa, đều ở phần dùng chung nên cả năm vùng nhanh lên: mỗi cỡ chữ mới làm trình duyệt mất chừng 1 ms, nên biển hiệu dùng chung một cỡ rồi co lại (`write` trong `kit.ts`); `Kit` ghi thẳng vào mảng đỉnh thay vì tạo hàng vạn hình tạm; bản đồ khoảng cách của thành phố xa bỏ qua hình ở xa; ảnh lá cây vẽ bằng CPU để khỏi chờ GPU lúc đọc lại.
- `travel` tải mã vùng ngay khi màn hình tàu hiện ra, không đợi nửa giây.
- Đã băm từng lưới của cả năm vùng trước và sau: không đỉnh nào đổi. Biển hiệu và ảnh lá cây xem bằng mắt.
- Phần kiểm mới `load`: vùng tháp dựng không quá 1,6 lần Skytree trên cùng máy (đang là 1,38 và 1,34).
- Kiểm chứng: `types engine map walk save others budget views load` pass; mức nặng nhất vẫn 1,46 triệu / 877 nghìn / 789 nghìn tam giác. Ngân sách đã đạt từ M21 nên không phải hạ thêm chi tiết. Chưa thử trên điện thoại thật, chỉ có cửa sổ cỡ điện thoại trên máy này.

### M24
- Mục "Nguồn dữ liệu" ở cuối bảng Cài đặt (`CREDITS` trong `ui.ts`), mục cùng tên trong README, spec §10 cập nhật. ODbL đòi người chơi lấy được tệp dữ liệu rút từ OpenStreetMap nên có đường tải `map-data.json`; dòng giấy phép ở đầu tệp đã có từ M2.
- GSI: chốt giữ DEM5A. Danh sách tile của GSI xếp 標高タイル vào nhóm 2, ghi nguồn là dùng được, không cần xin phép (đã đối chiếu trên trang gốc). Mục hỏi đáp về số đo gốc 基盤地図情報 nói khác với bản đồ nổi, nên muốn chắc tuyệt đối thì chủ dự án hỏi GSI; ghi ở spec §10.
- Phần kiểm mới `credits`: mở Cài đặt ở ba cỡ màn hình, đủ ba nguồn, không tràn chữ, tệp tải về có dòng ODbL.
- Kiểm chứng: `types credits` pass, đã xem ảnh cả ba cỡ.

### M25
- Chơi thử bản đóng gói bằng chuột và phím tìm ra một lỗi mà các phần kiểm trước bỏ sót: biển tên vùng hiện nguyên ký hiệu furigana `{芝丸山古墳|…}`. Đã sửa trong `layout.ts` (`PLACE`) và thêm phép kiểm tên vùng vào `walk.mjs`.
- Quét camera quanh các điểm, 248 khung: ba bàn dù ở sân tháp che mảng lớn, đã khai tấm chắn (`PARASOLS`, `veil`). Còn 5 khung có vật chắn, game tự làm mờ nên vẫn thấy nhân vật. `game.eye()` là cửa hậu mới cho phép quét này.
- README, TIEN-DO, spec mục 11 (danh sách chỗ dựng phỏng) đã cập nhật; mọi con số trong đó khớp với kết quả đo.
- Thời gian vào vùng lần đầu, bản đóng gói, bộ đệm shader trống: máy tính 9,4 giây (bản cũ 9,2), điện thoại giả lập 8,1 giây (bản cũ 8,7).
- Kiểm chứng: `npm run check:tower` TẤT CẢ PASS trong 194 giây; `npm run build` và `npm run build:single` thành công; chơi thử cả hai bản không lỗi JavaScript, chỉ có 404 của `favicon.ico`.
- Mã vùng cũ, gồm cả phần sửa chưa commit, còn ở `.check/vung-thap-cu/` (git bỏ qua thư mục này).

## Vướng mắc / cần chủ dự án quyết
- Commit: có commit sau mỗi mốc không, trên nhánh nào. Phần dựng lại tháp của lần trước vẫn chưa commit.
- GSI: đã chốt ở M24, giữ địa hình DEM5A và ghi nguồn; danh sách tile của GSI nói bộ này không cần xin phép. Muốn chắc tuyệt đối thì chủ dự án có thể hỏi GSI qua mẫu liên hệ (spec §10).
