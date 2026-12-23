# Thành phố Tokyo tỉ lệ 1:1 và nắp cống: số đo, dữ liệu, cách dựng

Kế hoạch và nhật ký: [docs/plans/thanh-pho-tokyo.md](../plans/thanh-pho-tokyo.md). Cách làm đẹp từng khu: [districts/README.md](../../src/world/regions/tokyo/districts/README.md).

## 1. Hệ toạ độ

- Một đơn vị là một mét. **Gốc (0, 0)** là cột mốc 日本国道路元標 trên cầu Nihonbashi: 35,684068° B, 139,774503° Đ.
- +X là đông, −Z là bắc (thật, không phải bắc từ), y là cao độ so với mực nước biển Tokyo (T.P.).
- Phép chiếu: Mercator ngang trên elip WGS84, kinh tuyến giữa đi qua gốc, hệ số 1 (`tools/city/geo.mjs`: `project`, `unproject`). Sai số tỉ lệ trên khắp 23 quận dưới 0,001%. `npm run check:city -- data` tính lại bằng một công thức độc lập.
- Vài mốc: ga Tokyo (−738, 314) · Tháp Tokyo (−2631, 2827) · Skytree (3276, −2885) · ga Shinjuku (−6763, −697) · ga Shibuya (−6595, 2888).

## 2. Nguồn dữ liệu

| Phần | Nguồn | Giấy phép |
| --- | --- | --- |
| Đường, sông, ga, công viên, đường sắt, cầu | OpenStreetMap, ô vector cấp 14 của OpenFreeMap (lược đồ OpenMapTiles) | ODbL 1.0 |
| Ranh giới 23 quận | OpenStreetMap qua Nominatim | ODbL 1.0 |
| Móng và chiều cao nhà | PLATEAU 東京都23区 2020, ô vector của indigo-lab | CC BY 4.0 |
| Tháp chưa có trong đợt đo 2020 | OpenStreetMap (`render_height` từ 70 m) | ODbL 1.0 |
| Độ cao mặt đất | DEM5A của Cục Địa lý Nhật (地理院タイル) | ghi nguồn |
| Cách đọc tên khu | 郵便番号データ của Bưu chính Nhật | tự do |
| Địa chỉ nắp cống | Trang nắp cống thiết kế của 東京都下水道局 và trang của các quận | chỉ dùng địa chỉ |
| Địa chỉ ra toạ độ | API tra địa chỉ của Cục Địa lý Nhật | ghi nguồn |

Ghi nguồn cho người chơi nằm ở cuối bảng Cài đặt, và trong `public/tokyo/LICENSE.txt`. **Không được bỏ hai chỗ này khi phát hành.**

## 3. Nướng lại dữ liệu

```bash
node tools/city/fetch.mjs                               # tải nguồn vào .check/tokyo-raw (khoảng 350 MB, tải tiếp được khi đứt mạng)
node tools/city/buildings.mjs                           # gộp 1,98 triệu nhà
node --max-old-space-size=8000 tools/city/bake.mjs      # ghi public/tokyo/, khoảng 2 phút
node tools/city/covers.mjs                              # đặt nắp cống lên vỉa hè, khoảng 4 phút
npm run check:city
```

`.check/` không đưa vào git. `public/tokyo/` (khoảng 31 MB) thì phải đưa, vì game cần nó khi chạy.

## 4. Tệp trong `public/tokyo/`

- `city.bin`: JSON nén gzip. Danh sách ô, 23 quận (ranh giới, tâm), 499 ga (tên, kana, romaji, toạ độ, số tuyến), 3 150 tên khu, đường nét cho bản đồ, lưới độ cao thưa 200 m.
- `far.png`: ảnh nền 40 m một điểm cho phần thành phố ở xa. Đỏ là mật độ nhà, lục là cây, lam là nước.
- `sky.bin`: khối của mọi nhà từ 31 m trở lên, để thấy đường chân trời từ bất cứ đâu.
- `t/<i>_<j>.bin`: 979 ô 1 km, góc tây bắc ở (i × 1000, j × 1000). Nén gzip, số nguyên độ dài thay đổi, ghi hiệu với giá trị trước. Bộ ghi là `tools/city/bake.mjs`, bộ đọc là `src/world/regions/tokyo/format.ts`; hai bên phải khớp nhau từng byte. Đổi định dạng thì tăng số phiên bản ở byte đầu.

Thứ tự trong một ô: độ cao mặt đất (lưới 20 m, bước 5 cm) → nước (kèm mực nước lưới 100 m) → loại đất → đường (loại, nửa bề rộng, vỉa hè) → đường băng → cầu và đường trên cao (kèm độ cao từng điểm) → đường ray → ngã tư lớn → nhà gần vuông vức (tâm, hai cạnh, góc, chiều cao) → nhà hình đa giác.

## 5. Dựng hình

| Tệp trong `src/world/regions/tokyo/` | Việc |
| --- | --- |
| `index.ts` | Lớp `Tokyo`: đi lại, va chạm, chỗ xuống tàu, từ vựng |
| `stream.ts`, `tile.worker.ts` | Tải và bỏ ô theo bước chân; dựng trong hai worker |
| `build.ts`, `raster.ts` | Một ô thô thành hình: nhà theo loại, đường, vạch, cầu, trụ, cây, bóng nắng của bốn buổi, khối chặn |
| `material.ts` | Chất liệu: mặt tiền theo loại nhà, mặt đất, nước, cây |
| `tile.ts` | Một ô đã lên GPU, và các hàm hỏi độ cao, nước, tường, mặt cầu |
| `props.ts` | Cột điện, đèn đường, đèn tín hiệu, cây quanh người chơi |
| `landmarks.ts` | Tháp Tokyo, Skytree, cầu Rainbow, cầu Gate |
| `way.ts` | Lối đi bộ cho mũi tên chỉ đường, dò trên lưới 3 tới 6 m, tránh tường nhà |
| `districts/` | Khu dựng tay, thay phần thô tại chỗ |

- Ô trong vòng 620 m có đủ mặt tiền, va chạm và đồ vật nhỏ; tới 2,9 km là khối đơn giản; xa hơn là ảnh nền và các nhà từ 31 m trở lên. Máy yếu: 240 m và 1,15 km, cây thưa hơn.
- Trần mỗi khung hình: 750 lệnh vẽ và 1,8 triệu tam giác trên máy tính; 420 và 900 nghìn trên điện thoại.
- Cầu và đường trên cao: OSM chỉ ghi tầng, không ghi độ cao. Độ cao được suy từ tầng rồi vuốt dốc cho liền mạch; hai cầu lớn ở vịnh đặt tay (`HIGH` trong `bake.mjs`).

## 6. Nắp cống

- 128 nắp trong 23 quận (mỗi quận từ 4 tới 10 nắp) và 10 nắp ở năm vùng khác, khai báo trong `src/covers/data.ts`. **92 nắp đặt đúng chỗ ngoài đời có nắp cống thiết kế.** 36 nắp còn lại ở chỗ do game chọn, và thẻ của nắp ghi rõ như vậy. Quận Chūō, Bunkyō và Meguro không có nắp thiết kế nào công bố, nên cả ba dùng vị trí do game chọn.
- Vị trí tính từ địa chỉ rồi dời ra vỉa hè gần nhất đứng được, trong đúng quận đó (`tools/city/covers.mjs`, kết quả ở `src/covers/places.json`). Địa chỉ của Nhật chỉ chính xác tới số nhà, nên nắp có thể lệch vài chục mét so với nắp thật.
- **Hình vẽ là của game.** Nhiều nắp thật in nhân vật có bản quyền; game vẽ phong cảnh, hoa, lễ hội, nghề của chính khu đó. Mỗi nắp ghép từ hoa văn nền (`patterns.ts`, 16 hoa văn truyền thống), hình (`motifs.ts`, 84 hình) và cảnh (`draw.ts`).
- Mỗi nắp có hai mặt: nắp men màu và bản rập mực. Độ nổi của gang tính từ chính hình vẽ.
- Thưởng: 10 cánh hoa mỗi nắp, thêm 30 khi đủ một quận, 100 khi gặp đủ 16 hoa văn, 300 khi đủ cả 138 nắp.

## 7. Sai khác đã biết so với ngoài đời

- Nhà là khối theo móng và chiều cao thật; mặt tiền, màu và loại nhà do máy đoán theo chiều cao và diện tích. Mái dốc chỉ có ở nhà thấp.
- PLATEAU đo năm 2020. Tháp từ 70 m xây sau đó (103 tòa) lấy từ OpenStreetMap; tòa có đường bao rất lớn được thu thành một tháp 3 000 m² trên khối đế 26 m. Nhà thấp xây sau 2020 chưa có.
- Mặt tiền có biển hiệu chung chung, không có tên cửa hàng thật.
- Đường vẽ phẳng trên địa hình: không có bó vỉa cao, dải phân cách, đường hầm. Tàu điện ngầm và lòng đất không có; ga chỉ là điểm xuống tàu, chưa có nhà ga.
- Bề rộng đường suy từ loại đường của OSM, trừ chỗ bị nhà ép hẹp lại.
- Đường trên cao và trụ của nó cao thấp theo tầng, có thể lệch vài mét. Cao tốc trên cầu Nihonbashi trong game cao hơn ngoài đời.
- Phía ngoài 23 quận chỉ có nhà thưa để rìa thành phố không trống, và không đi ra đó được.
