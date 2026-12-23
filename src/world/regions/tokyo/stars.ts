/** Hai ngọn tháp trong thành phố: chỗ đứng (mét) và góc xoay. Tháp Tokyo có bốn chân nằm trên đường chéo đông tây nam bắc, cửa FootTown nhìn về hướng la bàn 34°. Mỗi ngọn cũng là một vùng dựng tay riêng, bản đồ thành phố đánh dấu sao. */
export const TOWER = { x: -2631, z: 2826.6, ry: (-214 * Math.PI) / 180 }, SKYTREE = { x: 3275.6, z: -2884.8, ry: 0 };
export const STARS = [{ region: 'tower', ...TOWER }, { region: 'skytree', ...SKYTREE }] as const;
