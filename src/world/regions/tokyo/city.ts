import * as THREE from 'three';
import { TILE, unzip } from './format';
import { BOX_GEO, type Materials } from './material';
import { within } from './build';

/** Dữ liệu chung của cả thành phố, nạp một lần: danh sách ô, 23 quận, ga, tên khu, nét bản đồ, nhà cao nhìn từ xa. */
export interface Station { ja: string; kana: string; romaji: string; x: number; z: number; /** Thứ tự quận 0…22. */ w: number; /** Số tuyến xấp xỉ: càng lớn càng là ga chính. */ n: number }
export interface Ward { ja: string; kana: string; romaji: string; vi: string; x: number; z: number; rings: Float32Array[] }
export interface Quarter { x: number; z: number; ja: string; kana: string; no: string; noKana: string; w: number }
export interface MapLines { water: Float32Array[][]; park: Float32Array[][]; rail: Float32Array[]; motor: Float32Array[]; road: Float32Array[]; minor: Float32Array[] }
export interface City { base: string; tiles: Map<string, [number, number, number, number]>; wards: Ward[]; stations: Station[]; quarters: Quarter[]; map: MapLines; far: { x0: number; z0: number; step: number; w: number; h: number; y: Float32Array }; sky: Uint8Array; image: HTMLImageElement }

/** Tên 23 quận: hiragana, rōmaji. Thứ tự theo mã hành chính, trùng với tools/city/geo.mjs. */
export const WARDS: readonly [string, string, string][] = [
  ['千代田区', 'ちよだく', 'Chiyoda'], ['中央区', 'ちゅうおうく', 'Chūō'], ['港区', 'みなとく', 'Minato'], ['新宿区', 'しんじゅくく', 'Shinjuku'], ['文京区', 'ぶんきょうく', 'Bunkyō'], ['台東区', 'たいとうく', 'Taitō'], ['墨田区', 'すみだく', 'Sumida'], ['江東区', 'こうとうく', 'Kōtō'], ['品川区', 'しながわく', 'Shinagawa'], ['目黒区', 'めぐろく', 'Meguro'], ['大田区', 'おおたく', 'Ōta'], ['世田谷区', 'せたがやく', 'Setagaya'], ['渋谷区', 'しぶやく', 'Shibuya'], ['中野区', 'なかのく', 'Nakano'], ['杉並区', 'すぎなみく', 'Suginami'], ['豊島区', 'としまく', 'Toshima'], ['北区', 'きたく', 'Kita'], ['荒川区', 'あらかわく', 'Arakawa'], ['板橋区', 'いたばしく', 'Itabashi'], ['練馬区', 'ねりまく', 'Nerima'], ['足立区', 'あだちく', 'Adachi'], ['葛飾区', 'かつしかく', 'Katsushika'], ['江戸川区', 'えどがわく', 'Edogawa'],
];

let pending: Promise<City> | null = null;
/** Nạp tệp chung; gọi lại thì dùng bản đã nạp. Lỗi mạng thì lần sau thử lại. */
export function loadCity(base = `${import.meta.env.BASE_URL}tokyo/`): Promise<City> {
  pending ??= (async () => {
    const [raw, sky, image] = await Promise.all([unzip(`${base}city.bin`), unzip(`${base}sky.bin`), new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('far.png')); i.src = `${base}far.png`; })]), d = JSON.parse(new TextDecoder().decode(raw));
    const line = (a: number[]) => { const o = new Float32Array(a.length); let x = 0, z = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; o[i] = x * 10; o[i + 1] = z * 10; } return o; }, y = new Float32Array(d.far.y.length); let v = 0; d.far.y.forEach((q: number, i: number) => { v += q; y[i] = v / 10; });
    return {
      base, sky, image, tiles: new Map(d.tiles.map((t: [number, number, number, number]) => [`${t[0]}_${t[1]}`, t])), stations: d.stations.map((s: Station) => ({ ...s, ja: s.ja.replace(/\s*[(（].*$/, ''), kana: s.kana.replace(/\s*[(（].*$/, ''), romaji: s.romaji.replace(/\s*[(（].*$/, '') })), far: { ...d.far, y },
      wards: d.wards.map((w: { ja: string; x: number; z: number; rings: number[][] }, i: number) => ({ ja: w.ja, kana: WARDS[i][1], romaji: WARDS[i][2], vi: `quận ${WARDS[i][2]}`, x: w.x, z: w.z, rings: w.rings.map(line) })),
      quarters: d.areas.map((a: [number, number, string, string, string, string, number]) => ({ x: a[0], z: a[1], ja: a[2], kana: a[3], no: a[4], noKana: a[5], w: a[6] })),
      map: { water: d.map.water.map((l: number[][]) => l.map(line)), park: d.map.park.map((l: number[][]) => l.map(line)), rail: d.map.rail.map(line), motor: d.map.motor.map(line), road: d.map.road.map(line), minor: d.map.minor.map(line) },
    };
  })();
  pending.catch(() => { pending = null; }); return pending;
}

/** Quận chứa một điểm; −1 nếu ở ngoài 23 quận. */
export const wardAt = (c: City, x: number, z: number) => c.wards.findIndex((w) => w.rings.some((r) => within(r, x, z)));
export const farHeight = (c: City, x: number, z: number) => { const f = c.far, a = Math.min(f.w - 1.001, Math.max(0, (x - f.x0) / f.step)), b = Math.min(f.h - 1.001, Math.max(0, (z - f.z0) / f.step)), i = Math.floor(a), j = Math.floor(b), s = a - i, t = b - j, k = j * f.w + i; return (f.y[k] * (1 - s) + f.y[k + 1] * s) * (1 - t) + (f.y[k + f.w] * (1 - s) + f.y[k + f.w + 1] * s) * t; };

/** Phông xa: mặt đất thô cả vùng và mọi nhà từ 31 m trở lên. Phần nằm trong ô đã dựng chi tiết tự ẩn. */
export function backdrop(c: City, m: Materials): THREE.Group {
  const g = new THREE.Group(), f = c.far, pos: number[] = [], nor: number[] = [], idx: number[] = [], tex = new THREE.Texture(c.image); tex.flipY = false; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 8; tex.needsUpdate = true;
  for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) { pos.push(f.x0 + i * f.step, f.y[j * f.w + i] - 0.6, f.z0 + j * f.step); const at = (a: number, b: number) => f.y[Math.min(f.h - 1, Math.max(0, b)) * f.w + Math.min(f.w - 1, Math.max(0, a))], n = new THREE.Vector3(at(i - 1, j) - at(i + 1, j), f.step * 2, at(i, j - 1) - at(i, j + 1)).normalize(); nor.push(n.x, n.y, n.z); if (i && j) { const d = j * f.w + i; idx.push(d - f.w - 1, d - 1, d - f.w, d - f.w, d - 1, d); } }
  const E = 60000, x1 = f.x0 + (f.w - 1) * f.step, z1 = f.z0 + (f.h - 1) * f.step; for (const [a, b, p, q] of [[f.x0 - E, x1 + E, f.z0 - E, f.z0], [f.x0 - E, x1 + E, z1, z1 + E], [f.x0 - E, f.x0, f.z0, z1], [x1, x1 + E, f.z0, z1]]) { const b0 = pos.length / 3; for (const [x, z] of [[a, p], [b, p], [a, q], [b, q]]) { pos.push(x, 0, z); nor.push(0, 1, 0); } idx.push(b0, b0 + 2, b0 + 1, b0 + 1, b0 + 2, b0 + 3); }
  const land = new THREE.BufferGeometry(); land.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); land.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); land.setIndex(idx);
  const mesh = new THREE.Mesh(land, m.far({ tFar: { value: tex }, uFar: { value: new THREE.Vector4(f.x0, f.z0, x1 - f.x0, z1 - f.z0) } })); mesh.frustumCulled = false; mesh.renderOrder = -6; mesh.name = 'far-ground'; g.add(mesh);
  let p = 0; const b = c.sky, u = () => { let r = 0, k = 1, q; do { q = b[p++]; r += (q & 127) * k; k *= 128; } while (q & 128); return r; }, s = () => { const v = u(); return v & 1 ? -(v + 1) / 2 : v / 2; };
  for (let k = u(); k > 0; k--) {
    const i = s(), j = s(), n = u(), A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 4); let x = 0, z = 0;
    for (let q = 0; q < n; q++) { x += s(); z += s(); const w = u(), d = u(), a = (b[p++] / 256) * Math.PI, h = u(), y = s(), e = b[p++], t = (e * 0.37) % 1, c0 = 0.36 + ((e * 0.61) % 1) * 0.42, warm = ((e * 0.23) % 1) * 0.1, st = h > 68 ? (t < 0.5 ? 7 : w * d > 1400 ? 4 : 0) : t < 0.55 ? 0 : 1; A.set([x, y - 1, z, -a], q * 4); B.set([w, h + 1, d, 0.02 + e / 262], q * 4); C.set([c0, c0 * (1 - warm * 0.4), c0 * (1 - warm), st + 0.12], q * 4); }
    const o = many(BOX_GEO, { iA: [A, 4], iB: [B, 4], iC: [C, 4], iD: [new Float32Array(n), 1] }, n, new THREE.Sphere(new THREE.Vector3(2000, 100, 2000), 3100)), sm = new THREE.Mesh(o, m.skyline); sm.position.set(i * 4000, 0, j * 4000); sm.renderOrder = -5; sm.name = 'skyline'; g.add(sm);
  }
  return g;
}

/** Hình mẫu lặp lại theo từng nhà, cây. */
export function many(base: THREE.BufferGeometry, attrs: Record<string, [Float32Array, number] | THREE.InterleavedBufferAttribute>, n: number, sphere: THREE.Sphere) {
  const g = new THREE.InstancedBufferGeometry(); g.index = base.index; for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a as THREE.BufferAttribute); for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, Array.isArray(a) ? new THREE.InstancedBufferAttribute(a[0], a[1]) : a); g.instanceCount = n; g.boundingSphere = sphere; return g;
}
export { TILE };
