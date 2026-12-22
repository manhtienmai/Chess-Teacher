// Đọc khối nhà PLATEAU LOD2: mặt cao nhất tại một điểm bất kỳ. Khối tải về nằm trong .check/plateau (68 MB, không vào git).
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib.mjs';
import { LAT0, LON0, SEA, SOURCE, scene } from './geo.mjs';

const GEOID = 36.7, rad = Math.PI / 180, A = 6378137, E2 = 6.69437999014e-3, dir = path.join(ROOT, '.check/plateau'), list = JSON.parse(fs.readFileSync(path.join(SOURCE, 'plateau-tiles.json'), 'utf8'));
fs.mkdirSync(dir, { recursive: true });
for (const f of list.files) { const to = path.join(dir, f); if (fs.existsSync(to)) continue; const r = await fetch(list.base + f); if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); fs.writeFileSync(to, Buffer.from(await r.arrayBuffer())); }
const code = fs.readFileSync(path.join(ROOT, 'node_modules/three/examples/jsm/libs/draco/draco_decoder.js'), 'utf8'), box = { exports: {} };
new Function('module', 'exports', 'require', '__dirname', '__filename', code)(box, box.exports, () => ({}), '', ''); const D = await box.exports();
const ecef = (lat, lon) => { const s = Math.sin(lat * rad), c = Math.cos(lat * rad), N = A / Math.sqrt(1 - E2 * s * s); return [N * c * Math.cos(lon * rad), N * c * Math.sin(lon * rad), N * (1 - E2) * s]; };
const O = ecef(LAT0, LON0), sl = Math.sin(LAT0 * rad), cl = Math.cos(LAT0 * rad), so = Math.sin(LON0 * rad), co = Math.cos(LON0 * rad);
const place = (X, Y, Z) => { const x = X - O[0], y = Y - O[1], z = Z - O[2], [a, b] = scene(-so * x + co * y, -(sl * co * x + sl * so * y - cl * z)); return [a, cl * co * x + cl * so * y + sl * z - GEOID - SEA, b]; };

// Mọi tam giác, xếp vào ô 8 m
const CELL = 8, cells = new Map(), seen = new Map();
/** Thuộc tính của từng khối. */
export const info = [];
for (const f of list.files) {
  const b = fs.readFileSync(path.join(dir, f)), [a, bb, c, d] = [12, 16, 20, 24].map((k) => b.readUInt32LE(k)); let o = 28 + a + bb; const bt = JSON.parse(b.toString('utf8', o, o + c) || '{}'); o += c + d;
  const jl = b.readUInt32LE(o + 12), j = JSON.parse(b.toString('utf8', o + 20, o + 20 + jl)), bin = b.subarray(o + 20 + jl + 8), rtc = j.extensions?.CESIUM_RTC?.center ?? [0, 0, 0];
  const own = bt.gml_id.map((id, i) => { if (seen.has(id)) return -1; const t = bt.attributes?.[i] ?? {}; seen.set(id, info.length); return info.push({ use: t['bldg:usage'] ?? null, floors: +t['bldg:storeysAboveGround'] || 0, tall: +t['bldg:measuredHeight'] || 0 }) - 1; });
  for (const n of j.nodes ?? []) if (n.mesh !== undefined) for (const p of j.meshes[n.mesh].primitives) {
    const M = n.matrix, e = p.extensions.KHR_draco_mesh_compression, v = j.bufferViews[e.bufferView], buf = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength), db = new D.DecoderBuffer(); db.Init(new Int8Array(buf.buffer, buf.byteOffset, buf.length), buf.length);
    const dec = new D.Decoder(), m = new D.Mesh(); dec.DecodeBufferToMesh(db, m); const get = (id) => { const at = dec.GetAttributeByUniqueId(m, id), arr = new D.DracoFloat32Array(); dec.GetAttributeFloatForAllPoints(m, at, arr); const r = new Float32Array(arr.size()); for (let i = 0; i < r.length; i++) r[i] = arr.GetValue(i); D.destroy(arr); return r; };
    const P = get(e.attributes.POSITION), B = get(e.attributes._BATCHID), Q = []; for (let i = 0; i < P.length; i += 3) { let [x, y, z] = [P[i], P[i + 1], P[i + 2]]; if (M) [x, y, z] = [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]; Q.push(place(x + rtc[0], -z + rtc[1], y + rtc[2])); }
    const ia = new D.DracoInt32Array();
    for (let i = 0; i < m.num_faces(); i++) {
      dec.GetFaceFromMesh(m, i, ia); const k = [0, 1, 2].map((q) => ia.GetValue(q)), id = own[B[k[0]]]; if (id < 0) continue; const [p0, p1, p2] = k.map((q) => Q[q]), det = (p1[2] - p2[2]) * (p0[0] - p2[0]) + (p2[0] - p1[0]) * (p0[2] - p2[2]); if (Math.abs(det) < 0.02) continue; // mặt tường
      const t = { id, p0, p1, p2, det }; for (let u = Math.floor(Math.min(p0[0], p1[0], p2[0]) / CELL); u <= Math.floor(Math.max(p0[0], p1[0], p2[0]) / CELL); u++) for (let w = Math.floor(Math.min(p0[2], p1[2], p2[2]) / CELL); w <= Math.floor(Math.max(p0[2], p1[2], p2[2]) / CELL); w++) { const key = u * 10000 + w; (cells.get(key) ?? cells.set(key, []).get(key)).push(t); }
    }
    for (const q of [ia, m, dec, db]) D.destroy(q);
  }
}
/** Mặt cao nhất và thấp nhất của khối PLATEAU tại một điểm. */
export const probe = (x, z) => { let top = null, low = 0, id = -1; for (const { id: i, p0, p1, p2, det } of cells.get(Math.floor(x / CELL) * 10000 + Math.floor(z / CELL)) ?? []) { const a = ((p1[2] - p2[2]) * (x - p2[0]) + (p2[0] - p1[0]) * (z - p2[2])) / det, b = ((p2[2] - p0[2]) * (x - p2[0]) + (p0[0] - p2[0]) * (z - p2[2])) / det; if (a < -1e-6 || b < -1e-6 || a + b > 1 + 1e-6) continue; const y = a * p0[1] + b * p1[1] + (1 - a - b) * p2[1]; if (top === null || y > top) { top = y; id = i; } low = top === y && low === 0 ? y : Math.min(low, y); } return top === null ? null : { top, low, id }; };
