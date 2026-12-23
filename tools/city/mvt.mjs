// Đọc Mapbox Vector Tile: vừa đủ cho lớp nhà `bldg` của PLATEAU, không cần thư viện ngoài.
import { gunzipSync } from 'node:zlib';

class Pbf {
  constructor(b, p = 0, e = b.length) { this.b = b; this.p = p; this.e = e; }
  int() { let r = 0, m = 1, c; do { c = this.b[this.p++]; r += (c & 127) * m; m *= 128; } while (c & 128); return r; }
  sub() { const n = this.int(), s = new Pbf(this.b, this.p, this.p + n); this.p += n; return s; }
  skip(t) { if (t === 0) this.int(); else if (t === 1) this.p += 8; else if (t === 2) this.p += this.int(); else if (t === 5) this.p += 4; }
  *fields() { while (this.p < this.e) { const k = this.int(); yield [Math.floor(k / 8), k & 7]; } }
}
const text = (s) => Buffer.from(s.b.buffer, s.b.byteOffset + s.p, s.e - s.p).toString('utf8');
const value = (s) => { let v = null; for (const [f, t] of s.fields()) { if (f === 1) v = text(s.sub()); else if (f === 2) { v = s.b.readFloatLE(s.p); s.p += 4; } else if (f === 3) { v = s.b.readDoubleLE(s.p); s.p += 8; } else if (f === 4 || f === 5) v = s.int(); else if (f === 6) { const z = s.int(); v = z % 2 ? -(z + 1) / 2 : z / 2; } else if (f === 7) v = !!s.int(); else s.skip(t); } return v; };

/** Trả về { extent, features: [{ tags, rings }] } của một lớp; toạ độ vòng tính theo ô (0…extent). */
export function layer(buf, name) {
  if (!buf.length) return { extent: 4096, features: [] };
  const b = buf[0] === 0x1f ? gunzipSync(buf) : buf, root = new Pbf(b);
  for (const [f, t] of root.fields()) {
    if (f !== 3) { root.skip(t); continue; }
    const L = root.sub(), keys = [], values = [], feats = []; let title = '', extent = 4096;
    for (const [g, u] of L.fields()) { if (g === 1) title = text(L.sub()); else if (g === 2) feats.push(L.sub()); else if (g === 3) keys.push(text(L.sub())); else if (g === 4) values.push(value(L.sub())); else if (g === 5) extent = L.int(); else L.skip(u); }
    if (title !== name) continue;
    return { extent, features: feats.map((F) => {
      const tags = {}, rings = []; let type = 0;
      for (const [g, u] of F.fields()) {
        if (g === 2) { const s = F.sub(); while (s.p < s.e) { const k = s.int(), v = s.int(); tags[keys[k]] = values[v]; } }
        else if (g === 3) type = F.int();
        else if (g === 4) { const s = F.sub(); let x = 0, y = 0, ring = null; const zz = () => { const v = s.int(); return v % 2 ? -(v + 1) / 2 : v / 2; }; while (s.p < s.e) { const c = s.int(), id = c & 7, n = c >> 3; if (id === 7) continue; for (let i = 0; i < n; i++) { x += zz(); y += zz(); if (id === 1) rings.push(ring = [[x, y]]); else ring.push([x, y]); } } }
        else F.skip(u);
      }
      return { type, tags, rings };
    }) };
  }
  return { extent: 4096, features: [] };
}
