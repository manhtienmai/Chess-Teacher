# Tiến độ Sakura Machi

Cập nhật: 22/12/2026, ngay sau khi tạm dừng việc tinh chỉnh bốn danh thắng.

## Mở game

- **Không cài gì:** mở trang chơi thử <https://claude.ai/artifact/R8Ei3eJgcoPW3tbzw8jEws>. Trang này đang để riêng tư, chỉ tài khoản của chủ dự án mở được.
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
| Tháp Tokyo | 16 | 2 | 13 | Phố đèn, công viên, chùa cổ, khe phong, đài 150 m có sàn kính |
| Tokyo Skytree | 15 | 2 | 7 | Kaminarimon, Nakamise, thuyền đèn, đài 350 m, hành lang kính 450 m |
| **Tổng** | **87** | **13** | **35** | 8 con dấu, 4 buổi trong ngày |

### Tính năng

- Tạo nhân vật, đi lại, trò chuyện, thẻ từ có furigana, romaji và âm Hán Việt, ôn tập, con dấu, trang trí vườn.
- Đi tàu giữa năm ga, hai chuyến thuyền, thang máy lên đài quan sát, phim giới thiệu mỗi vùng.
- Điểm ngắm cảnh có khung hình dựng sẵn, chụp thành bưu ảnh ngang hoặc dọc.
- Mũi tên chỉ đường dẫn theo lối đi thật, biết chỉ tới thuyền và thang máy.
- Camera lách cột đèn, chui dưới mái hiên, và làm mờ vật cản để luôn thấy nhân vật.
- Ba mức đồ họa; điện thoại dùng được khi cầm dọc và cầm ngang.

### Đã kiểm tra

Tất cả đều chạy trên trình duyệt trong máy ảo, dùng card đồ họa giả lập.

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
- Phim giới thiệu Tháp Tokyo ở giây 14 (cục điều hòa từng che biển hiệu).

### Điểm yếu còn lại

- Đứng tựa lưng sát tường hoặc sát gian lư hương thì camera rất gần, đầu nhân vật chiếm một góc màn hình.
- Trên đường hoa ven hồ Kawaguchi có hai chỗ thân cây che mất đỉnh núi Phú Sĩ.
- Ba chiếc dù ở quảng trường Tháp Tokyo chưa có khối chặn camera.
- Ở hồ Kawaguchi, mũi tên có thể hiện "Đang tìm đường…" vài giây với những điểm xa trên núi.
- Mức điện thoại ở hồ Kawaguchi và Tháp Tokyo đã dùng 99% ngân sách hình khối. Muốn thêm cảnh vật ở đó thì phải bớt chỗ khác.
- Thị trấn khởi đầu chưa được trau chuốt bằng bốn danh thắng.

### Chưa có

- Đồng bộ tiến trình giữa các máy: hiện chỉ lưu trong trình duyệt đang chơi.
- Kiểm thử tự động trong kho mã: các script kiểm tra ở trên là công cụ tạm, không nằm trong dự án.
- Địa chỉ web công khai. `npm run build` tạo thư mục `dist/` đưa lên host tĩnh nào cũng được.

## Nên làm tiếp

1. Chơi thử trên một máy tính và một điện thoại thật, ghi lại chỗ giật và nghe thử âm thanh.
2. Nhờ giáo viên tiếng Nhật đọc lại `src/learning/`.
3. Xem lại bốn chỗ ở mục "Đã sửa nhưng chưa xem lại kỹ".
4. Chọn nơi đặt web công khai nếu muốn cho người khác chơi.
