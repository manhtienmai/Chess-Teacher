import { Region } from '../region';

/** Bản nháp: sẽ được thay bằng cảnh thật. */
export default class Fuji extends Region {
  constructor(lite: boolean) { super(lite); this.stop(0, 4); }
  height() { return 0; }
  area() { return { id: 'fuji', ja: '河口湖', kana: 'かわぐちこ', romaji: 'Kawaguchiko', vi: '' }; }
}
