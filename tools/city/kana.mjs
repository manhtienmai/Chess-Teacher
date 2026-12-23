// Hiragana → rōmaji Hepburn có dấu trường âm, và phần hiragana mà OpenStreetMap còn thiếu.
const K = { あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko', さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so', た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to', な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no', は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho', ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo', や: 'ya', ゆ: 'yu', よ: 'yo', ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro', わ: 'wa', を: 'o', ん: 'n', が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go', ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo', だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do', ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo', ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po', ゔ: 'vu', ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o' };
const Y = { ゃ: 'a', ゅ: 'u', ょ: 'o' }, SMALL = { ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o' };
export const hira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
export function romaji(kana) {
  const s = [...hira(kana)]; let r = '', dbl = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]; if (c === 'っ') { dbl = true; continue; } if (c === 'ー') { r = r.replace(/[aiueo]$/, (v) => ({ a: 'ā', i: 'ī', u: 'ū', e: 'ē', o: 'ō' })[v]); continue; }
    let k = K[c]; if (!k) { r += c === ' ' || c === '　' ? ' ' : c === '・' ? ' ' : /[a-z0-9-]/i.test(c) ? c : ''; continue; }
    if (Y[s[i + 1]]) { const y = Y[s[++i]]; k = /^(shi|chi|ji)$/.test(k) ? k.slice(0, -1) + y : k.slice(0, -1) + 'y' + y; } else if (SMALL[s[i + 1]] && /[iuo]$/.test(k)) k = k.slice(0, -1) + SMALL[s[++i]];
    if (dbl) { r += k.startsWith('ch') ? 't' : k[0]; dbl = false; } r += k;
  }
  r = r.replace(/ou/g, 'ō').replace(/oo/g, 'ō').replace(/uu/g, 'ū').replace(/n([bmp])/g, 'n$1'); return r.charAt(0).toUpperCase() + r.slice(1);
}
/** Ga thiếu hiragana trong OSM. */
export const STATION_KANA = { 新線新宿: 'しんせんしんじゅく', 中野島: 'なかのしま', 千歳烏山: 'ちとせからすやま', 地下鉄成増: 'ちかてつなります', 上北沢: 'かみきたざわ', 新綱島: 'しんつなしま', 地下鉄赤塚: 'ちかてつあかつか', 平和台: 'へいわだい', 氷川台: 'ひかわだい', 中目黒: 'なかめぐろ', 赤羽岩淵: 'あかばねいわぶち', 東池袋: 'ひがしいけぶくろ', 大塚: 'おおつか', 四ツ谷: 'よつや', 新大塚: 'しんおおつか', 千石: 'せんごく', 神楽坂: 'かぐらざか', 市ケ谷: 'いちがや', 六本木一丁目: 'ろっぽんぎいっちょうめ', 高輪ゲートウェイ: 'たかなわげーとうぇい', 流通センター: 'りゅうつうせんたー', 昭和島: 'しょうわじま', 荒川遊園地前: 'あらかわゆうえんちまえ', 本駒込: 'ほんこまごめ', 白山: 'はくさん', 京成上野: 'けいせいうえの', 人形町: 'にんぎょうちょう', 新柴又: 'しんしばまた', 北小金: 'きたこがね', 新線新宿: 'しんせんしんじゅく', 早稲田: 'わせだ' };
const NUM = { 一: 'いっ', 二: 'に', 三: 'さん', 四: 'よん', 五: 'ご', 六: 'ろく', 七: 'なな', 八: 'はっ', 九: 'きゅう', 十: 'じゅっ' };
/** Tách 丁目: 丸の内一丁目 → [丸の内, 一丁目, いっちょうめ]. */
export const chome = (s) => { const m = /^(.+?)([一二三四五六七八九十]+)丁目$/.exec(s); if (!m) return [s, '', '']; const n = m[2], k = n.length === 1 ? NUM[n] : n === '十一' ? 'じゅういっ' : 'じゅう' + (NUM[n[1]] ?? ''); return [m[1], n + '丁目', k + 'ちょうめ']; };
