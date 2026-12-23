# Làm đẹp từng khu của Tokyo

Cả 23 quận đã dựng thô tự động từ dữ liệu đo thật. Muốn trau chuốt một khu, bạn viết **một tệp riêng** trong thư mục này. Tệp đó thay phần thô ở đúng chỗ của khu, và chỉ được tải khi người chơi tới gần. Phần còn lại của thành phố không bị đụng tới.

Khu mẫu: [`nihonbashi.ts`](nihonbashi.ts), cây cầu đá có cột mốc 0 km.

## Bốn bước

**1. Tìm toạ độ.** Chạy `npm run dev`, mở game, vào ga Tokyo, rồi đi tới khu cần làm. Mở bảng điều khiển của trình duyệt (F12) và gõ:

```js
game.info().pos          // [x, y, z] chỗ đang đứng, đơn vị mét
game.go(-6690, 2730)     // nhảy thẳng tới một điểm
game.world().height(x, z) // độ cao mặt đất
```

Gốc toạ độ là cột mốc 0 km trên cầu Nihonbashi. X tăng về phía đông, Z tăng về phía **nam**. Một đơn vị là một mét, đúng bằng ngoài đời.

**2. Khai báo khu** trong [`index.ts`](index.ts), thêm một dòng vào `DISTRICTS`:

```ts
{ id: 'hachiko', ja: 'ハチ公前', vi: 'Quảng trường Hachikō', at: [-6655, 2790], clear: [box(-6655, 2790, 60, 45, 0.3)], load: () => import('./hachiko') },
```

- `at` là tâm khu. Trong tệp của khu, mọi toạ độ tính từ tâm này.
- `clear` là các vòng dọn chỗ: nhà, cầu, cây, cột đèn thô nằm trong vòng sẽ biến mất. Mặt đất, lòng đường, vỉa hè và mặt nước vẫn còn. Vòng nào cũng được, không cần vuông: `[x, z, x, z, …]`. Nhà bị bỏ khi **tâm** của nó nằm trong vòng.
- `reach` (không bắt buộc) là khoảng cách bắt đầu dựng, mặc định 420 m, tối đa 560 m.

**3. Viết tệp của khu.** Khung tối thiểu:

```ts
import type { Site } from '.';

export default function hachiko(site: Site) {
  const k = site.kit;                       // bộ dựng hình, giống mọi vùng khác của game
  k.at(0, site.ground(0, 0), 0, 0.3, () => { // vẽ trong hệ toạ độ con: x, y, z, góc xoay
    k.box('#b9b1a2', 2, 1.2, 2);             // bệ đá
    k.ball('#56614f', 0.5, 0, 1.7, 0);
    k.block(2, 2, 0, 0, 2.2);                // khối chặn để người chơi không đi xuyên
  });
  return (dt, t) => { /* mỗi khung hình, nếu khu có vật chuyển động */ };
}
```

| Có sẵn trong `site` | Dùng để |
| --- | --- |
| `kit` | Hộp, trụ, cầu, ống, mái Nhật, đèn lồng, bảng hiệu. Xem `src/world/kit.ts` |
| `ground(x, z)` | Độ cao mặt đất thật so với tâm khu |
| `wet(x, z)` | Chỗ này có phải mặt nước không |
| `floor(f)` | Mặt sàn đi được cao hơn đất: cầu, thềm, sân thượng |
| `path(ax, az, bx, bz)` | Báo cho mũi tên chỉ đường biết chỗ này băng qua nước được |
| `post(x, z, r)` | Cột tròn chặn người |
| `lite` | Máy yếu: bỏ bớt chi tiết nhỏ |

Muốn dùng lại nhà, cổng, đèn đã có của các vùng khác thì gọi thẳng các hàm trong `src/world/` (`buildings.ts`, `street.ts`, `props.ts`, `temple-kit.ts`…), chúng đều nhận một `Kit`.

**4. Xem và kiểm tra.** Trang tự tải lại khi lưu tệp. Xong thì chạy:

```bash
npm run check:city -- walk budget covers
```

Lệnh này báo nếu khu mới làm kẹt đường đi, che mất nắp cống, hoặc nặng quá mức (750 lệnh vẽ, 1,8 triệu tam giác trên máy tính).

## Việc hay gặp

- **Thêm từ vựng của khu**: thêm từ vào `src/learning/regions/tokyo.ts`, rồi thêm một dòng vào `WORDS_AT` trong `../index.ts` với toạ độ thế giới.
- **Thêm nắp cống**: thêm một mục vào `COVERS` trong `src/covers/data.ts` (địa chỉ, hoa văn, hình vẽ), rồi chạy `node tools/city/covers.mjs <mã nắp>` để đặt nó lên vỉa hè gần địa chỉ nhất.
- **Khu quá rộng**: chia thành nhiều khu nhỏ, mỗi khu một tệp. Bán kính chừng 200 m là vừa.
- **Bản xa**: từ cách khoảng 600 m trở ra, thành phố vẫn hiện khối thô của khu. Công trình cao phải thấy từ xa thì thêm vào `../landmarks.ts`.
