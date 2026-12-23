# Tiến độ Sakura Machi

Cập nhật: 23/12/2026, sau khi dựng thô cả thành phố Tokyo và thêm bộ sưu tập nắp cống.

## Mở game

- **Không cài gì:** mở trang chơi thử <https://claude.ai/artifact/R8Ei3eJgcoPW3tbzw8jEws>. Trang này đang để riêng tư, chỉ tài khoản của chủ dự án mở được, và vẫn là bản cũ: chưa có khu Tháp Tokyo mới.
- **Chạy trên máy mình** (cần Node 20.19 trở lên):

```bash
git clone https://github.com/manhtienmai/Chess-Teacher.git
cd Chess-Teacher
npm install
npm run dev        # rồi mở http://localhost:5173
```

## Đã làm

### Nội dung

| Vùng | Từ vựng | Nhân vật | Điểm ngắm cảnh | Điểm nhấn |
| --- | --- | --- | --- | --- |
| Thị trấn Hoa Anh Đào | 29 | 4 | 2 | Phố nhỏ, ao cá chép, đền Inari, vườn riêng, pháo hoa |
| Hồ Kawaguchi và núi Phú Sĩ | 13 | 2 | 6 | Núi soi bóng xuống hồ, đường hoa, cổng torii giữa trời, du thuyền |
| Chùa Sakura | 14 | 3 | 7 | Hội hoa, thềm đá, vườn đá, tháp năm tầng cùng núi Phú Sĩ |
| Tháp Tokyo | 16 | 2 | 13 | Phố, chùa Zōjō-ji, công viên Shiba, khe Momiji theo bản đồ thật tỉ lệ 1:1; tháp theo số đo thật, đài hai tầng 145 m và 150 m có ô kính sàn |
| Tokyo Skytree | 15 | 2 | 7 | Kaminarimon, Nakamise, thuyền đèn, đài 350 m, hành lang kính 450 m |
| Thành phố Tokyo | 12 | 0 | 0 | 23 quận tỉ lệ 1:1, 499 ga, 128 nắp cống |
| **Tổng** | **99** | **13** | **35** | 8 con dấu, 138 nắp cống, 4 buổi trong ngày |

### Thành phố Tokyo và nắp cống

- Cả 23 quận (627 km²) đúng tỉ lệ: gần 2 triệu nhà, đường, sông, cầu, cao tốc và đường sắt trên cao, cây, đèn. Dữ liệu 30 MB, chỉ tải ô quanh người chơi. Đây là **bản thô**: vị trí, móng và chiều cao là thật, còn mặt tiền do máy đoán.
- Bản đồ 23 quận (phím `N`): kéo, phóng, bấm ga để tới.
- Khung làm đẹp từng khu (`districts/`), khu mẫu là cầu Nihonbashi.
- 128 nắp cống trong 23 quận, 92 nắp ở đúng địa chỉ có nắp cống thiết kế ngoài đời, thêm 10 nắp ở năm vùng khác. 16 hoa văn truyền thống. Sổ sưu tập (phím `C`), lấy bản rập, thưởng theo quận và theo hoa văn.
- Số đo, nguồn, định dạng dữ liệu: `docs/specs/thanh-pho-tokyo.md`. Việc làm tiếp từng khu: `docs/plans/thanh-pho-tokyo.md`.

### Khu quanh Tháp Tokyo

- Vị trí tháp, chùa, công viên, 1.710 nhà, 365 đoạn đường và 390 lối đi lấy từ OpenStreetMap; chiều cao nhà từ PLATEAU; độ cao mặt đất từ Cục Địa lý Nhật. Từ cửa ga Shibakōen A4 đi bộ tới chân tháp là 773 m.
- Phần bản đồ không ghi (mặt tiền nhà, thác và suối trong khe Momiji, số bậc cửa ga) dựng phỏng theo ảnh. Danh sách đầy đủ ở mục 11 của `docs/specs/khu-thap-tokyo.md`.
- Tệp lưu cũ mở ra vẫn còn đủ từ, con dấu, điểm ngắm và bưu ảnh.
- Nguồn dữ liệu ghi trong bảng Cài đặt và README; khi phát hành phải giữ.
- Mặt đứng nhà quanh khu đi lại có chi tiết nổi (`shiba/relief.ts`, gần 100 nghìn mảnh): gờ tầng, khung cửa, ban công, cục nóng, ống nước, đồ trên mái, cửa và mái hiên tầng trệt. Chỉ có ở bản máy tính, ẩn khi cách quá 170 m và khi đứng trên đài. Số đo ô cửa phải khớp với shader `FACADE` trong `city.ts`.
- Chủ dự án chốt ngày 23/12/2026: ưu tiên bản đồ chi tiết trên web máy tính, không cần tối ưu thêm cho điện thoại.

### Tính năng

- Tạo nhân vật, đi lại, trò chuyện, thẻ từ có furigana, romaji và âm Hán Việt, ôn tập, con dấu, trang trí vườn.
- Đi tàu giữa sáu ga, hai chuyến thuyền, thang máy lên đài quan sát, phim giới thiệu mỗi vùng.
- Điểm ngắm cảnh có khung hình dựng sẵn, chụp thành bưu ảnh ngang hoặc dọc.
- Mũi tên chỉ đường dẫn theo lối đi thật, biết chỉ tới thuyền và thang máy.
- Camera lách cột đèn, chui dưới mái hiên, và làm mờ vật cản để luôn thấy nhân vật.
- Ba mức đồ họa; điện thoại dùng được khi cầm dọc và cầm ngang.

### Đã kiểm tra

Thành phố Tokyo và nắp cống, ngày 23/12/2026, bằng `npm run check:city` trên Chrome của máy đang phát triển:

- 979 ô 1 km, 1 977 552 nhà; chiều cao bảy tòa đã biết đều đúng; sai số tỉ lệ dưới 0,001%.
- 736 lượt đi thử quanh ga lớn nhất của 23 quận không xuyên nhà, không rơi xuống nước; đi theo mũi tên 15 chặng, cộng 10,1 km.
- Xuống tàu được ở cả 499 ga.
- Tốc độ trên máy đang phát triển (đồ họa tích hợp AMD Radeon, cửa sổ 1440×900): 27 tới 53 hình một giây, chậm nhất ở Nihonbashi và Asakusa.
- Cả 138 nắp cống đi bộ tới được. Lấy bản rập, thưởng, tải lại trang, mở tệp lưu cũ đều chạy.
- Nặng nhất: máy tính 1,62 triệu tam giác (Akihabara), điện thoại cầm ngang 880 nghìn (Nihonbashi).

Khu Tháp Tokyo mới, ngày 23/12/2026, bằng `npm run check:tower` trên Chrome của máy đang phát triển:

- 36 hạng mục so vị trí với bản đồ; tới được cả 36 điểm tương tác; 54 chỗ đứng đo khối lượng vẽ, cả ba cỡ màn hình đều trong ngân sách. Nặng nhất: máy tính 1,46 triệu tam giác, điện thoại cầm ngang 877 nghìn, cầm dọc 789 nghìn.
- Bốn vùng còn lại giữ nguyên lối đi và điểm tương tác như trước.
- Từ lúc bấm đi tới lúc vào chơi, bản đóng gói, trình duyệt vừa mở lần đầu: máy tính 9,4 giây (bản cũ 9,2), điện thoại giả lập cầm ngang 8,1 giây (bản cũ 8,7). Những lần sau khoảng 4,4 giây.
- Chơi thử hai bản đóng gói (thư mục web và một tệp) như người chơi: tạo nhân vật, đi tàu tới tháp, xem phim giới thiệu, đi bộ, mở Cài đặt, tải tệp bản đồ. Không lỗi JavaScript.

Các mục dưới đây kiểm tra trước đó, trên trình duyệt trong máy ảo, dùng card đồ họa giả lập.

- Cả năm vùng, ở mức máy tính lẫn mức điện thoại: tới được mọi từ vựng, nhân vật, điểm ngắm; không lỗi JavaScript; khối lượng vẽ nằm trong ngân sách ghi ở README.
- Đi theo mũi tên từ ga tới được cả 123 điểm có thể đi bộ tới.
- Một lượt chơi thử bằng bàn phím và chuột thật lấy đủ 8 con dấu, đi cả hai chuyến thuyền và hai thang máy. Lượt này chạy trước đợt sửa cuối cùng.
- Bản đóng gói một file: đi tàu hết tuyến, không lỗi.
- 39 khung hình trò chuyện, đủ 13 nhân vật: đều thấy mặt hai người.

## Chưa làm được

### Chưa kiểm tra bao giờ

- **Máy thật.** Chưa đo số khung hình mỗi giây trên máy tính có card đồ họa, chưa thử trên iPhone hay Android thật.
- **Âm thanh.** Chưa ai nghe nhạc nền, tiếng chuông, tiếng chim hay giọng đọc tiếng Nhật.
- **Hình khi chuyển động.** Mới duyệt trên ảnh tĩnh, nên chưa biết lá và đèn có nhấp nháy khi đi hay không.
- **Nội dung tiếng Nhật.** Đã tự rà một vòng nhưng chưa có giáo viên tiếng Nhật đọc lại.

### Đã sửa nhưng chưa xem lại kỹ

Ba người sửa vùng Phú Sĩ, chùa Sakura và Skytree bị dừng khi đang chụp ảnh nghiệm thu. Phần lớn vị trí đã được xem lại sau đó, trừ:

- Bờ ao vườn chùa ở Skytree (trước đây bị gãy thành bậc vuông).
- Kéo chuột để tự ngắm khi vừa lên đài sau tháp ở chùa Sakura.
- Vài góc nhỏ ở chùa Sakura: giá treo quẻ omikuji, giá ema, bảng bản đồ.

### Điểm yếu còn lại

- Đứng tựa lưng sát tường hoặc sát gian lư hương thì camera rất gần, đầu nhân vật chiếm một góc màn hình.
- Trên đường hoa ven hồ Kawaguchi có hai chỗ thân cây che mất đỉnh núi Phú Sĩ.
- Ở hồ Kawaguchi, mũi tên có thể hiện "Đang tìm đường…" vài giây với những điểm xa trên núi.
- Mức điện thoại ở hồ Kawaguchi đã dùng 99% ngân sách hình khối. Muốn thêm cảnh vật ở đó thì phải bớt chỗ khác.
- Khu Tháp Tokyo cũng sát ngân sách trên điện thoại: 97% khi đứng trên đài, cầm ngang.
- Khu Tháp Tokyo: lúc chiều tà đèn lồng trước Ankokuden hơi chói; quầng sáng dưới chân tháp vẽ như trên đất phẳng; nhìn từ đài xuống, tán cây hơi rực.
- Thị trấn khởi đầu chưa được trau chuốt bằng bốn danh thắng.

### Chưa có

- Đồng bộ tiến trình giữa các máy: hiện chỉ lưu trong trình duyệt đang chơi.
- Kiểm thử tự động cho bốn vùng còn lại: `npm run check:tower` chỉ xét kỹ khu Tháp Tokyo, với vùng khác thì chỉ so lối đi và điểm tương tác với bản trước.
- Biểu tượng trang (favicon): trình duyệt báo 404 khi tìm, không ảnh hưởng trò chơi.
- Địa chỉ web công khai. `npm run build` tạo thư mục `dist/` đưa lên host tĩnh nào cũng được.

## Nên làm tiếp

1. Chơi thử trên một máy tính và một điện thoại thật, ghi lại chỗ giật và nghe thử âm thanh.
2. Nhờ giáo viên tiếng Nhật đọc lại `src/learning/`.
3. Xem lại ba chỗ ở mục "Đã sửa nhưng chưa xem lại kỹ".
4. Chọn nơi đặt web công khai nếu muốn cho người khác chơi.
