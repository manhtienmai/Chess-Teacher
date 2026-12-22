import { Region } from '../region';

/** Bản nháp: sẽ được thay bằng cảnh thật. */
export default class Tower extends Region {
  constructor(lite: boolean) { super(lite); this.stop(0, 4); }
  height() { return 0; }
  area() { return { id: 'tower', ja: '東京タワー', kana: 'とうきょうタワー', romaji: 'Tōkyō Tawā', vi: '' }; }
}
