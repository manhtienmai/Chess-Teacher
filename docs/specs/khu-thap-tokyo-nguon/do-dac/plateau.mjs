import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const D = await require('./draco_decoder.cjs')();
export const LAT0 = 35.65858, LON0 = 139.74543;
const rad = Math.PI / 180, A = 6378137, E2 = 6.69437999014e-3;
const ecef = (lat, lon, h) => { const s = Math.sin(lat * rad), c = Math.cos(lat * rad), N = A / Math.sqrt(1 - E2 * s * s); return [(N + h) * c * Math.cos(lon * rad), (N + h) * c * Math.sin(lon * rad), (N * (1 - E2) + h) * s]; };
const O = ecef(LAT0, LON0, 0), sl = Math.sin(LAT0 * rad), cl = Math.cos(LAT0 * rad), so = Math.sin(LON0 * rad), co = Math.cos(LON0 * rad);
/** ECEF -> [đông, cao, nam] */
export const enu = (X, Y, Z) => { const x = X - O[0], y = Y - O[1], z = Z - O[2]; return [-so * x + co * y, cl * co * x + cl * so * y + sl * z, sl * co * x + sl * so * y - cl * z]; };
export function tile(file) {
  const b = fs.readFileSync(file), a = b.readUInt32LE(12), bb = b.readUInt32LE(16), c = b.readUInt32LE(20), d = b.readUInt32LE(24);
  let o = 28; const ft = JSON.parse(b.toString('utf8', o, o + a) || '{}'); o += a + bb; const bt = JSON.parse(b.toString('utf8', o, o + c) || '{}'); o += c + d;
  const jl = b.readUInt32LE(o + 12), j = JSON.parse(b.toString('utf8', o + 20, o + 20 + jl)), bin = b.subarray(o + 20 + jl + 8);
  const rtc = j.extensions?.CESIUM_RTC?.center ?? [0, 0, 0], out = [];
  const nodes = j.nodes ?? [];
  for (const n of nodes) {
    if (n.mesh === undefined) continue; const M = n.matrix;
    for (const p of j.meshes[n.mesh].primitives) {
      const e = p.extensions.KHR_draco_mesh_compression, v = j.bufferViews[e.bufferView], buf = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
      const db = new D.DecoderBuffer(); db.Init(new Int8Array(buf.buffer, buf.byteOffset, buf.length), buf.length); const dec = new D.Decoder(), m = new D.Mesh(); dec.DecodeBufferToMesh(db, m);
      const np = m.num_points(), nf = m.num_faces(), get = (id) => { const at = dec.GetAttributeByUniqueId(m, id), arr = new D.DracoFloat32Array(); dec.GetAttributeFloatForAllPoints(m, at, arr); const r = new Float32Array(arr.size()); for (let i = 0; i < r.length; i++) r[i] = arr.GetValue(i); D.destroy(arr); return r; };
      const P = get(e.attributes.POSITION), B = get(e.attributes._BATCHID), idx = new Uint32Array(nf * 3), ia = new D.DracoInt32Array();
      for (let i = 0; i < nf; i++) { dec.GetFaceFromMesh(m, i, ia); for (let k = 0; k < 3; k++) idx[i * 3 + k] = ia.GetValue(k); }
      const Q = new Float64Array(np * 3);
      for (let i = 0; i < np; i++) { let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (M) [x, y, z] = [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]; const q = enu(x + rtc[0], -z + rtc[1], y + rtc[2]); Q[i * 3] = q[0]; Q[i * 3 + 1] = q[1]; Q[i * 3 + 2] = q[2]; }
      out.push({ Q, B, idx }); for (const q of [ia, m, dec, db]) D.destroy(q);
    }
  }
  return { ft, bt, out, j };
}
/** Mọi toà nhà trong thư mục: {id, attr, tris:[[x,y,z]*3...]} */
export function buildings(dir, keep = () => true) {
  const all = new Map();
  for (const f of fs.readdirSync(dir)) {
    const t = tile(path.join(dir, f)), list = t.bt.gml_id.map((id, i) => ({ id, attr: t.bt.attributes?.[i] ?? {}, t: [] }));
    for (const { Q, B, idx } of t.out) for (let i = 0; i < idx.length; i += 3) { const r = list[B[idx[i]]].t; for (let k = 0; k < 3; k++) { const p = idx[i + k] * 3; r.push(Q[p], Q[p + 1], Q[p + 2]); } }
    for (const b of list) { if (!b.t.length || all.has(b.id)) continue; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < b.t.length; i += 3) { x0 = Math.min(x0, b.t[i]); x1 = Math.max(x1, b.t[i]); y0 = Math.min(y0, b.t[i + 1]); y1 = Math.max(y1, b.t[i + 1]); z0 = Math.min(z0, b.t[i + 2]); z1 = Math.max(z1, b.t[i + 2]); } Object.assign(b, { x0, x1, y0, y1, z0, z1 }); if (keep(b)) all.set(b.id, b); }
  }
  return [...all.values()];
}
