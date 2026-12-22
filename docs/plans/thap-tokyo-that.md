# Tháp Tokyo đúng thực tế

## Mục tiêu
Công trình Tháp Tokyo trong game khớp với tháp thật: đường viền, các tầng đài, FootTown, cầu thang, cột ăng-ten,
bên trong đài ngắm, và hướng nhìn từ trên đài.

Phạm vi theo lời chủ dự án ngày 22/12/2026: "chỉ chỉnh sửa lại tháp tokyo là được".
Ngoài phạm vi: chùa Zōjō-ji, công viên, phố quanh tháp, và mọi vùng khác. File dùng chung chỉ được thêm, không đổi
hành vi của vùng khác.

## Quyết định đã chốt
- Chưa commit: chủ dự án chưa yêu cầu.
- Tháp giữ song song với trục của game (khối chặn chỉ nhận góc vuông). Hướng thật được sửa bằng cách xoay la bàn của
  thành phố và biển chỉ hướng, không xoay tháp.
- La bàn: trục -Z của cảnh ứng với phương vị thật 304°, nên bốn mặt đài là +Z 南東, +X 北東, -Z 北西, -X 南西 (hằng số
  `NORTHWEST` trong `src/world/regions/tower.ts`). Chọn vậy để chùa trong game nằm đúng phía với chùa Zōjō-ji thật (116°).
- Cửa chính FootTown vẫn ở mặt trước +Z cho tiện chơi. Suy từ ảnh hàng không thì cửa thật quay về đông bắc, nhưng tôi
  chưa tìm được nguồn nào xác nhận.
- Đi lại như tháp thật: thang máy lên tầng 2, còn đi xuống thì từ tầng 1. Bỏ 12 ống nhòm trả tiền vì tháp thật đã gỡ,
  thay bằng quầy cho mượn ống nhòm.
- Thép nhìn từ ô kính sàn chỉ nhạt nhẹ theo độ sâu; trước đó nhạt quá tay.
- Số đo lấy từ PLATEAU 港区 2025 (Bộ Đất đai Nhật, khối nhà LOD2), OpenStreetMap (ODbL), ảnh hàng không GSI,
  và bài 東京タワー trên Wikipedia tiếng Nhật. Chỉ dùng số đo, không chép dữ liệu vào game.

## Số đo thật (độ cao tính từ mặt đất chân tháp)
| | Thật | Trong game trước khi sửa |
| --- | --- | --- |
| Phương vị bốn mặt | khoảng 34°, 124°, 214°, 304° | 0°, 90°, 180°, 270° |
| FootTown | 76 × 46 m, cao 23,5 m | 58 × 46 m, cao 22 m |
| Bề rộng khung ở 30 / 40 / 50 / 60 / 80 / 100 / 119 m | 64,7 / 54 / 47,2 / 41,5 / 30,4 / 24,5 / 19 | 64 / 58 / 52 / 47 / 38 / 31 / 25 |
| Đài chính | 119,5 → 130 m, rộng 29,7 (dưới) → 30,8 (trên), bo góc | 121,2 → 135 m, rộng 28 |
| Khung ở 131 / 160 / 200 / 223 m | 18,9 / 15,1 / 10 / 7 | 22,4 / 16,7 / 11 / 8,7 |
| Đài trên | 223,3 → 229,1 m, rộng khoảng 15, phình ở 225,9 m | 220,4 → 228,9 m, rộng 12,8 |
| Vành tròn trên đài trên | 239,2 → 251,4 m, rộng khoảng 13 | không có |
| Cột | 3,9 m ở 255 m; 3,1 m ở 300 m; đỉnh 332,1 m (công bố 333) | 5 m ở 254 m, trên đó mảnh hơn |
| Cầu thang ngoài trời | 590–600 bậc | khoảng 530 bậc |
| Đài chính bên trong | 2 tầng; cửa sổ sàn 160 × 60 cm ở 1F; đền Daijingū ở 2F | 1 tầng; cửa sổ sàn 2,8 × 1,4 m |

## Mốc
- [x] M1 — Khung, đài chính, đài trên, cột đúng đường viền thật
- [x] M2 — FootTown đúng kích thước, cầu thang đúng số bậc
- [x] M3 — Bên trong đài chính hai tầng
- [x] M4 — La bàn: thành phố, biển chỉ hướng, tên địa danh từng mặt
- [x] M5 — Kiểm tra: tsc, ảnh chụp ngày/đêm, thang máy và từ vựng còn tới được, ngân sách vẽ
- [x] M6 — README, TIEN-DO

## Nhật ký
22/12/2026, xong cả sáu mốc.
- `src/world/landmarks/tokyo-tower.ts`: khung, hai đài, cột ăng-ten, FootTown, cầu thang 590 bậc, phòng đài hai tầng.
- `src/world/regions/tower.ts`, `tower-layout.ts`: nối hai tầng (Region.level 1 = tầng 2, level 2 = tầng 1), la bàn, góc ngắm.
- `tower-park.ts`: rút hai hàng rào cây bị cánh FootTown đè lên, xoay hoa thị la bàn. `regions/index.ts`: thêm chữ cho biển.
  `src/learning/regions/tower.ts`: sửa hai câu chỉ đường.
- Kiểm chứng: `npx tsc --noEmit` không lỗi. Tô loang bằng hàm va chạm của game: mọi từ, cửa và góc ngắm trên hai tầng đều
  tới được. Đi thật sân → tầng 2 → tầng 1 → tầng 2 → tầng 1 → sân đều đúng. Khối lượng vẽ không tăng so với bản cũ
  (máy tính 1.434 → 1.430 nghìn tam giác, điện thoại 1.157 → 1.145 nghìn, số lệnh vẽ cao nhất giữ nguyên).

## Vướng mắc / cần chủ dự án quyết
- Có dựng lại khu xung quanh (chùa Zōjō-ji, Momiji-dani, đường, nhà) theo bản đồ thật không? Dữ liệu có sẵn:
  2.608 toà nhà thật quanh tháp trong PLATEAU. Trong game chùa nằm phía trước tháp và quay về nam; ngoài đời chính
  điện cách tháp khoảng 289 m ở phương vị 116° và quay về đông.
