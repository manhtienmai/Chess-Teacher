import { Region } from '../region';

/** Bản nháp: sẽ được thay bằng cảnh thật. */
export default class Temple extends Region {
  constructor(lite: boolean) { super(lite); this.stop(0, 4); }
  height() { return 0; }
  area() { return { id: 'temple', ja: '桜寺', kana: 'さくらでら', romaji: 'Sakuradera', vi: '' }; }
}
