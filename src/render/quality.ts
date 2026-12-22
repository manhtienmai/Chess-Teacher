/** Mức đồ hoạ. 2: đầy đủ, 1: giảm nhẹ, 0: tối giản cho máy yếu. */
export type Tier = 0 | 1 | 2;
export const quality = {
  tier: 2 as Tier,
  /** Nước phản chiếu cảnh thật. */
  get mirror() { return this.tier > 0; },
  /** Quầng sáng và chỉnh màu. */
  get post() { return this.tier > 0; },
  get shadowMap() { return this.tier === 2 ? 4096 : 2048; },
};
/** Lớp vẽ chỉ dành cho camera chính: cỏ, cánh hoa, đốm sáng… không cần soi bóng xuống nước. */
export const DETAIL_LAYER = 1;
