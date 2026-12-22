# Spec: khu quanh Tháp Tokyo theo bản đồ thật

Ngày 22/12/2026. Kế hoạch thi công chia theo mốc: [docs/plans/khu-thap-tokyo.md](../plans/khu-thap-tokyo.md).

![Bản đồ khu quanh tháp trong hệ trục của game](khu-thap-tokyo-ban-do.png)

## 1. Kết quả cần đạt

Người chơi bước ra khỏi ga Shibakōen, đi bộ qua chùa Zōjō-ji, lên tới chân Tháp Tokyo, và gặp đúng những gì
ngoài đời có, ở đúng chỗ, đúng khoảng cách, đúng độ dốc. Người từng tới đó nhận ra được đường đi.

- Tỉ lệ 1:1. Tháp đã đúng số đo thật nên khu xung quanh cũng phải 1:1 thì nhìn từ đài xuống mới khớp.
- Phát hành chủ yếu trên website: dữ liệu tải thêm phải nhỏ, và phải ghi nguồn bản đồ.
- Người chơi cũ giữ nguyên tiến trình: mã của 16 từ vựng, 13 điểm ngắm, 2 nhân vật và con dấu không đổi.

Ngoài phạm vi: bốn vùng còn lại, bên trong các tòa nhà (trừ đài quan sát đã có), chi tiết thép của tháp.

## 2. Bố cục hiện tại sai ở đâu

| | Trong game bây giờ | Ngoài đời |
| --- | --- | --- |
| Kích thước khu đi lại | khoảng 153 × 363 m, tự nghĩ ra | khoảng 770 × 620 m, diện tích đi lại 0,2 km² |
| Từ ga tới chân tháp | đi thẳng một trục | 793 m, rẽ qua sân chùa, sau chùa rồi lên dốc |
| Chênh lệch độ cao | 2,4 m | 21 m (Hibiya-dōri 0,1 → bãi xe sau tháp 21,4) |
| Trục chùa so với tháp | song song | lệch 27,3° |
| Khe Momiji | ở bên hông tháp | bám sườn đông nam, sâu 15 m ngay dưới chân tháp |
| Mặt tiền FootTown | quay về 124° | mặt dài 76 m quay về 34°, nhìn thẳng ra Tokyo Tower-dōri |
| Phố quanh tháp | nhà dựng theo cảm tính | có móng và chiều cao thật của từng nhà |

## 3. Hệ trục

- Gốc (0, 0) là tâm tháp, 1 đơn vị = 1 m.
- **+Z = phương vị 34°** (đông bắc, phía Tokyo Tower-dōri và cửa chính), **−Z = 214°**, **+X = 304°**, **−X = 124°**
  (đông nam, phía chùa và ga).
- Độ cao `y` = độ cao so với mực nước biển − 3 m. Sân trước tháp ở y ≈ 15,9.
- Đổi từ kinh vĩ độ: gốc 35,65858° B, 139,74543° Đ. Với e, n là mét về phía đông và bắc:
  `x = e·sin 304° + n·cos 304°`, `z = e·sin 34° + n·cos 34°`.
- Hằng số la bàn trong `tower.ts` đổi từ 304 sang **214**. Biển chỉ hướng trên đài đổi theo thứ tự +Z, +X, −Z, −X:
  北東, 北西, 南西, 南東.
- Chùa có lưới riêng: đi từ tam quan lên Đại Điện là đi theo +X, lệch 27,3° về phía −Z.

Hệ trục này thay cho quyết định "−Z = 304°" trong plan `thap-tokyo-that.md`. Lý do cũ (để chùa tự nghĩ ra nằm đúng
phía) không còn khi chùa đã ở đúng chỗ.

## 4. Số đo thật

Cỡ ghi theo (dọc trục chính × ngang). Cột "góc" là độ lệch so với trục game. `y` là mặt đất tại tâm. Chiều cao công trình của chùa đo từ `y` tới điểm
cao nhất của mái trên khối PLATEAU LOD2.

### Công trình

| Công trình | Tâm (x, z) | Cỡ (m) | Góc | y | Cao (m) |
| --- | --- | --- | --- | --- | --- |
| FootTown | −0,2, −1,9 | 76,6 × 52,5 | 0° | 15,5 | giữ như đã dựng |
| Tam quan 三解脱門 | −424,5, 109,8 | 16,8 × 28,3 | 27,2° | 0,4 | 21,8 |
| Đại Điện 大殿 | −286,1, 38,5 | 54,7 × 51,5 | 27,5° | 4,3 | 35,1 |
| An Quốc Điện 安国殿 | −262, 78 | 33,7 × 22,9 | 27,4° | 4,2 | 14,9 |
| Tháp chuông 鐘楼堂 | −370,5, 110,9 | 11,4 × 10,7 | 26,5° | 1,4 | 10,3 |
| Kinh tàng 経蔵 | −419,6, 15,5 | 18,6 × 18,8 | 27,2° | 2,7 | 12,5 |
| Quang Nhiếp Điện 光摂殿 | −315,2, 2,2 | 31,7 × 22 | 26,7° | 1,1 | 20,2 |
| Hội quán 増上寺会館 | −348,7, −12,4 | 85,5 × 38,4 | 27,1° | 1,3 | 17,8 |
| Từ Vân Các 慈雲閣 | −448,3, 29,4 | 21,6 × 32,4 | 27,6° | 0,7 | 16,5 |
| Cổng đen 黒門 | −447, 63,9 | 9,4 × 10,1 | 26,5° | 0,8 | 8,2 |
| Quan Âm hướng tây 西向聖観音 | −288,3, 106,2 | 5 × 5,7 | 28,6° | 3,9 | 4,5 |
| Đền Kumano 熊野神社 | −398,9, 159,9 (torii −370, 146) | 2,8 × 3,1 | 27,4° | 1,4 | 2,7 |
| Cổng lăng 鋳抜門 | −228,2, 63,4 | 1,9 × 5 | 27,5° | 6,1 | 3,3 |
| Cổng lăng Đài Đức Viện 惣門 | −469,8, −7,3 | 12,9 × 16,1 | 26,8° | 0,5 | 11,6 |
| Cổng Đại Môn 大門 | −633,1, 216,8 | 5,5 × 13 | 26,8° | −0,7 | 8,7 |
| Quan Âm Như Ý Luân 如意輪観音堂 | −71,8, −37 | 3,4 × 3,7 | 43,9° | 21,7 | 4 |
| Bốt cảnh sát trước tháp | −99, 76,8 | 3,7 × 5,6 | 43,5° | 9,5 | 5,5 |
| Tokyo Prince Hotel | −172,4, 164 | 100 × 149 | 5,8° | 5,1 | 46,9 |
| The Prince Park Tower | −320,7, −207,5 | 52,9 × 46,3 | 25,5° | 8 | 105,6 |
| Kikai Shinkō Kaikan 機械振興会館 | 77, 102,2 | 48 × 76,4 | 11,6° | 18,1 | 25,1 (chưa kể nền dốc) |
| Nhị Thiên Môn 有章院二天門 | −333,3, 304,5 | 9 × 12,5 | 26,2° | 1,2 | 9,1 |

Các điểm nhỏ: hàng Địa Tạng chạy từ (−280, 108) tới (−212, 74); lăng Tokugawa (−208, 54), 45 × 18 m; nghĩa trang chùa
(−210, 26); anh đào 祐天桜 (−352, 46); anh đào rủ (−377, 106); cây thông Grant (−403, 115); tượng Perry (−504, 90).

### Đường phố

| Đường | Các điểm tim đường (x, z) | Mặt đường |
| --- | --- | --- |
| Tokyo Tower-dōri | (−133, 71) → (−64, 57) → (0, 50) → (205, 29) | 2 làn, dốc lên từ y 7,9 tới 17,5 |
| Dốc một chiều trước tháp | (−61, 13) → (−114, −104) → (−154, −135) | rộng 6 m, xuống tới y 2,8 |
| Iwaida-dōri 祝田通り | (−154, −135) → (−147, 41) → (−133, 71) → (−101, 174) → (−133, 262) → (−167, 320) | hai chiều tách dải, mỗi chiều 2–3 làn |
| Đường cạnh chùa | (−147, 41) → (−414, 177) | dài 301 m |
| Hibiya-dōri 日比谷通り | (−651, −279) → (−565, −95) → (−450, 122) → (−414, 177) → (−352, 304) → (−334, 359) | 3 + 3 làn |
| Phố Đại Môn 大門通り | (−441, 118) → (−656, 228) | 2 làn |

Cửa ga: Shibakōen A4 (−573, −160), A2 (−561, −126), A3 (−584, −101); Onarimon A1 (−328, 328).

### Bậc thang

| Chỗ | Vị trí (x, z) | Số bậc |
| --- | --- | --- |
| Sân tháp xuống phố dưới | (−75, 32) | 34 |
| Bãi xe ngầm (chỗ chụp tháp nổi tiếng) | trong khoảng (−110…−125, −70…−95) | 23 |
| Sườn công viên Prince | (−439, −23) | 50 |
| Quanh Quang Nhiếp Điện | (−376, 28), (−371, 37), (−327, 30) | 29, 29, 24 |
| Cạnh Đại Điện | (−316, 53) | 25 |

### Độ cao mặt đất

Sân trước tháp 15,9 · mép Tokyo Tower-dōri 17,5 · bãi xe sau tháp 21,4 · đỉnh vách Momiji 20,5 · đáy khe 5,6 ·
Iwaida-dōri 4,4 · sân Đại Điện 4,3 · tam quan 0,4 · Hibiya-dōri 0,1 · cổng Đại Môn −0,7 · cửa ga A4 0,5 · bãi cỏ lớn 1,8 ·
bãi cỏ tròn 8,7 · đỉnh gò Maruyama 16,6 · hồ Benten 1,1.

## 5. Khu đi lại

Đa giác khoảng 0,2 km² vẽ đỏ trên bản đồ, tọa độ nằm trong `khu-thap-tokyo-nguon/du-lieu/bound.json` (ghi theo hệ trục
đo đạc cũ; điểm (a, b) đổi sang hệ trục game là (−b, a)). Ranh giới bám vào tường, hàng rào, mép đường thật, không dựng
tường vô hình giữa vỉa hè. Trong đó có:

- Tháp, bãi xe, Tokyo Tower-dōri tới hết khối Kikai Shinkō Kaikan.
- Khe Momiji, dốc một chiều, Iwaida-dōri.
- Toàn bộ sân chùa Zōjō-ji, hàng Địa Tạng, phía trước lăng Tokugawa.
- Công viên Prince Shiba, gò Maruyama, hồ Benten.
- Hibiya-dōri từ ga Shibakōen tới ga Onarimon, và phố Đại Môn tới sau cổng.

Ngoài đa giác có ba lớp: nhà thật dựng khối theo móng và chiều cao thật (tới x −860…330, z −480…560), rồi thảm thành phố
có sẵn, rồi chân trời.

Đi bộ từ ga tới tháp mất khoảng 3,6 phút, chạy mất 1,7 phút. Mũi tên chỉ đường và ga Onarimon giúp người không muốn đi xa.

## 6. Điểm ngắm và nội dung học

"Thấy từ" là độ cao thấp nhất của tháp nhìn thấy được, tính bằng nhà và địa hình thật, chưa kể cây.

| Số | Mã giữ nguyên | Chỗ đứng mới (x, z) | Cảnh | Thấy từ |
| --- | --- | --- | --- | --- |
| 1 | `v-street` | (−538,2, 159,4) | Phố Đại Môn, tháp nhô bên phải tam quan | 22 m |
| 2 | `v-temple` | (−395, 95) | Sân chùa, tháp sau Đại Điện, lệch phải 14° | 44 m |
| 3 | `v-jizo` | (−280, 108) | Hàng Địa Tạng cầm chong chóng, tháp gần trọn | 5 m |
| 4 | `v-tunnel` | (−235, 100) | Đường cạnh chùa dưới tán anh đào | 6 m |
| 5 | `v-lawn` | (−425, −85) | Bãi cỏ lớn công viên Prince | 26 m |
| 6 | `v-pond` | (−364,5, −62) | Tháp soi trong vũng nước sau mưa, trên sân nhỏ cuối vườn Prince | 13 m |
| 7 | `v-exit` | (−112, −85) | Tháp giữa hai vách cầu thang bãi xe ngầm | 23 m |
| 8 | `v-koi` | (0, 40) | Cờ cá chép ngay dưới chân tháp | trọn tháp |
| 9 | `v-momiji` | (−120, −45) | Đáy khe Momiji, ngước 69° | 26 m |
| – | `v-fuji`, `v-below`, `v-deck`, `v-floor` | trên đài | tính lại hướng theo la bàn mới | – |

- Điểm 6: ngoài đời không có ao nào soi trọn tháp. Hồ Benten chỉ thấy tháp từ khoảng 112 m trở lên. Thay bằng vũng nước trên lối đi
  công viên. Máy ảnh phải hạ xuống khoảng 0,35 m và vũng dài ít nhất 4 m thì mới soi được từ 25 m tới ngọn.
- Điểm 4: bản đồ không ghi loài cây ở đây. Hàng anh đào là phỏng đoán, phải ghi rõ trong tài liệu.
- 16 từ vựng giữ mã và nghĩa, đặt lại vào chỗ có thật (`tk-takushi` ở bến taxi trước tháp, `tk-basutei` ở trạm xe buýt
  (−66, 14), `tk-momiji` trong khe Momiji, `tk-omamori` ở An Quốc Điện, `tk-deguchi` ở cửa ga A4…).
- Haruto đứng cạnh tấm trải ở mép bãi cỏ tròn (−336, −107), chỗ thấy trọn cả tháp lẫn mái Đại Điện. Từ đó nhìn về tháp thì chùa ở **bên phải**, nên đáp án, lời giải thích và mẹo nhớ phải đổi
  từ 左 sang 右.
- Aoi đứng trước cửa chính ở phía 34°. Câu "nhìn thẳng qua cửa kính phía 南西" phải kiểm tra lại theo cửa thang mới.
- Phim giới thiệu đi theo tuyến thật: cửa ga, tam quan, hàng Địa Tạng, chân tháp.

## 7. Mức giống thật và sai số cho phép

| Hạng mục | Sai số tối đa |
| --- | --- |
| Tâm công trình trong mục 4 | 1,5 m |
| Hướng công trình | 2° |
| Tim đường | 2 m |
| Độ cao mặt đất trong khu đi lại | trung bình bình phương 0,5 m, không chỗ nào quá 1,5 m (trừ bậc thang và tường chắn) |
| Đỉnh mái | 2 m với công trình có số đo |
| Vị trí bậc thang | 3 m, đúng số bậc |

Ba mức chi tiết: công trình có tên trong mục 4 dựng riêng; nhà mặt phố trong khu đi lại có móng thật, mặt tiền theo loại
nhà; nhà ngoài khu là khối đơn giản.

Tam quan đang được bọc giàn giáo trùng tu tới tháng 11/2032. Game vẽ tam quan nguyên vẹn, và ghi điều này trong README.

## 8. Ràng buộc kỹ thuật

- **Ngân sách** (như README): máy tính ≤ 750 lệnh vẽ và 1,8 triệu tam giác; điện thoại ≤ 420 lệnh và 900 nghìn tam giác.
  Đo ngày 22/12/2026 trên bố cục cũ, năm chỗ đứng, điện thoại cầm ngang: 505–888 nghìn tam giác, 177–452 lệnh. Riêng cây chiếm tới 258 lệnh, nên cây
  là chỗ phải sửa đầu tiên.
- **Dữ liệu tải thêm** ≤ 120 KB nén, chỉ tải khi vào vùng này. Đã đo: 66,5 KB.
- **Khối chặn** hiện chỉ song song trục. Cần thêm góc xoay tùy chọn, không đổi kết quả của bốn vùng khác.
- **Tìm đường** hiện quét lưới 1,2 m, tối đa 60 000 ô mỗi phía. Khu mới rộng hơn nhiều nên phải đi theo đồ thị lối đi thật.
- **Đường** hiện chỉ dựng được đoạn thẳng. Cần bộ dựng theo đường gấp khúc có dốc.
- Không gọi mạng khi chơi: mọi dữ liệu bản đồ được xử lý sẵn và đóng gói cùng game.

## 9. Kiểm chứng

Một lệnh duy nhất, dựng ở mốc đầu tiên:

```
npm run check:tower            # mọi phần, chạy song song, nhắm khoảng một phút
npm run check:tower -- map     # chỉ một phần
```

| Phần | Kiểm tra gì |
| --- | --- |
| `types` | `tsc --noEmit` |
| `map` | so tâm, hướng, tim đường, độ cao, bậc thang với mục 4 theo sai số mục 7 |
| `walk` | từ cửa ga đi bộ tới được mọi từ, nhân vật, điểm ngắm, cổng; không lọt ra ngoài đa giác; mũi tên dẫn tới nơi |
| `budget` | lệnh vẽ và tam giác ở mọi điểm ngắm và 30 chỗ dọc tuyến, 8 hướng, máy tính và điện thoại dọc, ngang |
| `views` | chụp 13 điểm ngắm và ảnh nhìn thẳng từ trên xuống chồng lên bản đồ thật |
| `others` | bốn vùng khác: tới được đúng những điểm như trước, lệnh vẽ và tam giác không tăng |

Script dùng lại máy chủ `npm run dev` đang chạy nếu có, không thì tự mở và tự tắt. Ảnh vẫn phải có người xem: "pass" chỉ
nói rằng số đo đúng, không nói rằng cảnh đẹp.

## 10. Nguồn dữ liệu và giấy phép

| Nguồn | Dùng cho | Điều kiện |
| --- | --- | --- |
| OpenStreetMap | móng nhà, đường, lối đi, bậc thang | ODbL: ghi "© OpenStreetMap contributors"; tệp dữ liệu rút ra từ đó cũng theo ODbL, mã game thì không |
| PLATEAU 港区 2025 (Bộ Đất đai Nhật) | chiều cao nhà | ghi nguồn và ghi rõ đã xử lý |
| GSI 標高タイル DEM5A | địa hình | ghi nguồn và ghi rõ đã xử lý. Không cần xin phép: [danh sách tile của GSI](https://maps.gsi.go.jp/development/ichiran.html) xếp bộ này vào nhóm 2, 「基本測量成果以外で出典の記載のみで利用可能なもの」, 「出典を記載いただくことで、申請なくご利用いただけます」 |

Ba nguồn ghi ở cuối bảng Cài đặt trong game (`CREDITS` trong `src/ui/ui.ts`), trong README và ở dòng đầu tệp dữ liệu. Theo ODbL, người chơi phải lấy được tệp dữ liệu rút từ OpenStreetMap, nên bảng Cài đặt có nút tải `map-data.json`.

Một điểm trang GSI chưa nói hẳn: mục hỏi đáp về luật đo đạc (Q2-4) lấy ví dụ bản đồ nổi làm từ số đo gốc 基盤地図情報 thì phải xin phép theo điều 30. Game dùng tile đã làm mượt chứ không dùng số đo gốc, nên theo danh sách tile. Muốn chắc hẳn thì hỏi GSI qua mẫu liên hệ trong trang danh sách; nếu họ yêu cầu, thủ tục làm trên mạng, miễn phí, 7–14 ngày làm việc.

Trang tham khảo: [Tháp và chùa, Go Tokyo](https://www.gotokyo.org/jp/spot/47/index.html) ·
[thông báo trùng tu của chùa](https://www.zojoji.or.jp/news/1300.html) ·
[cầu thang bãi xe ngầm](https://tabi-mag.jp/tokyotower-viewstairs/) ·
[khe Momiji](https://koyo.walkerplus.com/detail/ar0313e154517) ·
[điều khoản PLATEAU](https://www.mlit.go.jp/plateau/site-policy/) ·
[điều khoản GSI](https://www.gsi.go.jp/kikakuchousei/kikakuchousei40182.html) ·
[hỏi đáp giấy phép OSM](https://osmfoundation.org/wiki/Licence_and_Legal_FAQ).

Dữ liệu gốc nằm ở `tools/tower/source/`. `node tools/tower/heights.mjs` đo mái nhà từ khối PLATEAU,
`node tools/tower/bake.mjs` sinh tệp dữ liệu cho game, `node tools/tower/sight.mjs x,z` tính tầm nhìn tới tháp.
`khu-thap-tokyo-nguon/do-dac/` là script đo ban đầu, giữ để tra lại cách ra số.

## 11. Điều chưa chắc

- Vị trí chính xác của cầu thang bãi xe ngầm: mới biết trong khoảng 25 m.
- Cửa chính FootTown quay về 34°: suy từ mặt bằng, bến xe và ảnh hàng không, chưa có trang nào nói thẳng.
- Loài và vị trí phần lớn cây: rải theo vùng rừng, bãi cỏ thật, không phải từng cây thật.
- Tầm nhìn chưa tính cây. Điểm ngắm nào bị cây che thì dời chỗ đứng hoặc tỉa cây, không dời công trình.

Những chỗ đúng vị trí nhưng hình dáng dựng phỏng, vì bản đồ và số đo không ghi:

- **Phố và nhà:** mặt tiền, màu tường, tên cửa hàng và tên nhà. Móng và chiều cao là thật.
- **Đại Môn và các cổng:** màu sơn, chữ trên biển. Kiểu cổng, năm dựng, vật liệu là thật.
- **Chùa Zōjō-ji:** hướng mặt trước của An Quốc Điện và kiểu mái các điện phụ suy từ móng. Ba mặt tường lăng Tokugawa, hình rồng trên cổng và vị trí tám tháp mộ là vẽ phỏng.
- **Khe Momiji:** vị trí thác, hồ, kiểu và màu cầu, mực nước, hướng cầu thang theo ảnh. Bốn lối mòn bản đồ không ghi.
- **Cửa ga Shibakōen A4:** hướng hố thang, số bậc, màu cổng.
- **Công viên Prince:** kiểu bồn hoa, đèn, mặt tiền tầng trệt Park Tower.
- **Gò Maruyama:** kích thước bia trên đỉnh.
- Cầu vượt đi bộ chỉ để nhìn, không lên được, vì game chỉ có một độ cao mặt đất tại mỗi chỗ.
