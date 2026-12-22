import { pathToFileURL } from 'node:url'; import fs from 'node:fs';
const { buildings } = await import(pathToFileURL('D:/Dev/FlutterTemp/claude/s/772524887636/scratchpad/bake/plateau.mjs').href);
const a = 34 * Math.PI / 180, r = 304 * Math.PI / 180;
const sc = (e, s) => { const n = -s; return [e * Math.sin(a) + n * Math.cos(a), -(e * Math.sin(r) + n * Math.cos(r))]; };
const L = buildings('../geo/t_b2', (b) => b.x1 > -1100 && b.x0 < 1100 && b.z1 > -1100 && b.z0 < 1100);
const rows = L.map((b) => { const [x, z] = sc((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2); return { x, z, tris: b.t.length / 9, h: +(b.attr['bldg:measuredHeight'] ?? (b.y1 - b.y0)), top: b.y1 - 36.7, base: b.y0 - 36.7, lod: b.attr['uro:DataQualityAttribute']?.[0]?.['uro:lodType'], name: b.attr['gml:name'], st: b.attr['bldg:storeysAboveGround'], use: b.attr['bldg:usage'] }; });
const inBox = (q, x0, x1, z0, z1) => q.x > x0 && q.x < x1 && q.z > z0 && q.z < z1;
const S = (l) => `${l.length} nhà, ${l.reduce((s, q) => s + q.tris, 0)} tam giác LOD2`;
console.log('tất cả', S(rows));
console.log('khu chơi', S(rows.filter((q) => inBox(q, -260, 340, -115, 660))));
console.log('vành đệm tới -480..560 × -330..860', S(rows.filter((q) => inBox(q, -480, 560, -330, 860) && !inBox(q, -260, 340, -115, 660))));
const near = [['大殿', 38, 286], ['安国殿', 78, 262], ['三解脱門', 110, 424], ['会館', -12, 349], ['光摂殿', 2, 315], ['プリンスH', 164, 172], ['パークタワー', -207, 320], ['大門', 217, 633], ['鐘楼', 111, 370], ['経蔵', 15, 420], ['機械振興', 102, -77], ['慈雲閣', 29, 448], ['惣門', -7, 470], ['二天門', 304, 333], ['黒門', 64, 447], ['幼稚園', -58, 195], ['圓光', -17, 256]];
for (const [n, x, z] of near) { const q = rows.map((w) => ({ w, d: Math.hypot(w.x - x, w.z - z) })).sort((p, q) => p.d - q.d)[0]; console.log(n, 'd', q.d.toFixed(1), 'cao', q.w.h, 'đáy', q.w.base.toFixed(1), 'đỉnh', q.w.top.toFixed(1), 'tris', q.w.tris, 'tầng', q.w.st); }
fs.writeFileSync('D:/Dev/FlutterTemp/claude/s/038974409745/scratchpad/bld.json', JSON.stringify(rows));
