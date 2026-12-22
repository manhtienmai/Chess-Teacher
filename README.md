# さくら町 Sakura Machi

Game web 3D học tiếng Nhật. Bạn tạo nhân vật, dạo chơi trong một thị trấn dưới chân núi Phú Sĩ, trò chuyện với người dân bằng tiếng Nhật và trang trí khu vườn của riêng mình. Chạy ngay trên trình duyệt (máy tính và điện thoại), không cần cài đặt.

## Chạy thử

```bash
npm install
npm run dev            # mở http://localhost:5173
npm run build          # bản web trong dist/, đưa lên bất kỳ host tĩnh nào
npm run build:single   # gom thành một file HTML duy nhất trong dist-single/
```

| Phím | Tác dụng |
| --- | --- |
| `W A S D` / mũi tên | Đi (giữ `Shift` để chạy) |
| `Space` | Nhảy |
| `E` | Khám phá, trò chuyện, đặt đồ |
| Kéo chuột, lăn chuột | Xoay, phóng to |
| `T` `B` `M` `O` `G` | Đổi buổi, sổ từ vựng, con dấu, cài đặt, trang trí vườn |

Trên điện thoại: kéo nửa trái màn hình để đi, nửa phải để xoay.

## Cách học trong game

- **Từ vựng gắn với vật thật**: 28 từ nằm ngay trên cảnh vật (cổng torii, đèn lồng, cá chép...), thêm 1 từ mở ra khi gom đủ con dấu. Thẻ từ có furigana, romaji, câu ví dụ, phát âm và **âm Hán Việt**, giúp người Việt nhớ kanji nhanh hơn.
- **Cảnh vật là đề bài**: chào hỏi phải đúng theo giờ trong game, đếm cá phải nhìn xuống ao, và có lúc phải nghe hiểu lời nhờ để làm theo.
- **Bốn cuộc trò chuyện**: Hana (chào hỏi, giới thiệu), Kenji (gọi món, giá tiền), Sora (đếm, màu sắc), thầy coi đền (nghe và làm theo).
- **Ôn tập**: câu hỏi ưu tiên từ còn yếu. Trả lời đúng nhận cánh hoa để mua đồ trang trí vườn.

## Công nghệ

Three.js + TypeScript + Vite. Toàn bộ mô hình, chất liệu và âm thanh được tạo bằng code, không có file 3D hay nhạc cần tải. Giọng đọc dùng Web Speech API của trình duyệt.

```
src/
  game.ts               vòng lặp, camera, nhiệm vụ, HUD
  characters/avatar.ts  nhân vật và hoạt hình
  world/                địa hình, bầu trời, cây cối, nhà cửa, vườn
  world/layout.ts       bản đồ: vị trí, đường đi, độ cao
  learning/words.ts     từ vựng
  learning/dialogues.ts kịch bản hội thoại
  core/                 âm thanh, điều khiển, lưu tiến trình
  ui/                   giao diện
```

### Thêm nội dung

- **Từ mới**: thêm một mục vào `learning/words.ts`, rồi đặt vị trí bằng `this.word('id', x, z)` trong `world/world.ts`. Furigana viết dạng `{駅|えき}`.
- **Hội thoại mới**: thêm một NPC vào `learning/dialogues.ts` và ngoại hình của họ vào `NPC_LOOKS` trong `game.ts`.
- **Đồ trang trí mới**: thêm một dòng vào `DECOR` trong `world/garden.ts`.

## Giới hạn hiện tại

- Tiến trình lưu trong trình duyệt đang dùng, chưa đồng bộ giữa các máy.
- Giọng đọc phụ thuộc vào giọng tiếng Nhật có sẵn trên thiết bị.
- Nội dung ở mức sơ cấp (N5) và nên được giáo viên tiếng Nhật rà lại trước khi phát hành.
