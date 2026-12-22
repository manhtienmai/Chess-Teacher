import { Region } from '../region';

/** Bản nháp: sẽ được thay bằng cảnh thật. */
export default class Skytree extends Region {
  constructor(lite: boolean) { super(lite); this.stop(0, 4); }
  height() { return 0; }
  area() { return { id: 'skytree', ja: 'スカイツリー', kana: 'スカイツリー', romaji: 'Sukaitsurī', vi: '' }; }
}
