// Ghi nhị phân gọn và đọc PNG, không cần thư viện ngoài. Bộ đọc tương ứng trong game: src/world/regions/tokyo/format.ts.
import { inflateSync } from 'node:zlib';

export class Writer {
  b = Buffer.alloc(1 << 16); n = 0;
  room(k) { if (this.n + k > this.b.length) { const c = Buffer.alloc(Math.max(this.b.length * 2, this.n + k)); this.b.copy(c, 0, 0, this.n); this.b = c; } }
  u8(v) { this.room(1); this.b[this.n++] = v; }
  /** Số nguyên không âm, 7 bit một byte. */
  u(v) { v = Math.round(v); if (v < 0) throw new Error(`âm: ${v}`); this.room(6); while (v > 127) { this.b[this.n++] = (v % 128) | 128; v = Math.floor(v / 128); } this.b[this.n++] = v; }
  /** Số nguyên có dấu. */
  i(v) { v = Math.round(v); this.u(v < 0 ? -v * 2 - 1 : v * 2); }
  text(s) { const t = Buffer.from(s, 'utf8'); this.u(t.length); this.room(t.length); t.copy(this.b, this.n); this.n += t.length; }
  /** Chuỗi điểm: điểm đầu rồi hiệu số, đơn vị `q` mét. */
  line(p, q, ox = 0, oz = 0) { let x = 0, z = 0; for (const v of p) { const a = Math.round((v[0] - ox) / q), b = Math.round((v[1] - oz) / q); this.i(a - x); this.i(b - z); x = a; z = b; } }
  done() { return this.b.subarray(0, this.n); }
}

/** PNG 8 bit RGB/RGBA/bảng màu, không xen kẽ → { w, h, rgb }. */
export function png(b) {
  let p = 8, w = 0, h = 0, type = 0, depth = 8, pal = null; const idat = [];
  while (p < b.length) { const n = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + n); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; } else if (t === 'PLTE') pal = d; else if (t === 'IDAT') idat.push(d); p += n + 12; }
  const ch = type === 2 ? 3 : type === 6 ? 4 : 1, raw = inflateSync(Buffer.concat(idat)), bpp = Math.max(1, (ch * depth) >> 3), row = Math.ceil((w * ch * depth) / 8), out = new Uint8Array(w * h * 3); let prev = new Uint8Array(row);
  for (let y = 0, q = 0; y < h; y++) {
    const f = raw[q++], c = new Uint8Array(raw.subarray(q, q + row)); q += row;
    for (let i = 0; i < row; i++) { const a = i >= bpp ? c[i - bpp] : 0, u = prev[i], v = i >= bpp ? prev[i - bpp] : 0; let k = 0; if (f === 1) k = a; else if (f === 2) k = u; else if (f === 3) k = (a + u) >> 1; else if (f === 4) { const s = a + u - v, da = Math.abs(s - a), du = Math.abs(s - u), dv = Math.abs(s - v); k = da <= du && da <= dv ? a : du <= dv ? u : v; } c[i] += k; }
    for (let x = 0; x < w; x++) { let r, g, l; if (type === 3) { const i = depth === 8 ? c[x] : (c[(x * depth) >> 3] >> (8 - depth - ((x * depth) & 7))) & ((1 << depth) - 1); r = pal[i * 3]; g = pal[i * 3 + 1]; l = pal[i * 3 + 2]; } else if (ch === 1) r = g = l = c[x]; else { r = c[x * ch]; g = c[x * ch + 1]; l = c[x * ch + 2]; } const o = (y * w + x) * 3; out[o] = r; out[o + 1] = g; out[o + 2] = l; }
    prev = c;
  }
  return { w, h, rgb: out };
}
