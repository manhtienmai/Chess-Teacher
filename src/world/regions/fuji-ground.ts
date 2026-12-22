import * as THREE from 'three';
import { lerp, noise2, rng, smooth } from '../../core/math';
import { DETAIL_LAYER } from '../../render/quality';
import { FONT, canvasTexture } from '../kit';
import type { Path } from '../nature';
import { bedColor, sakuraSpots } from './fuji-flora';
import { AVENUE, PATHS, TUNNEL_X, beach, clearing, foot, height, shore, shoreDist, trailAt, wayDist } from './fuji-layout';

const C = (h: string) => new THREE.Color(h);
/** Mật độ cánh hoa rụng dưới các gốc anh đào, 0..1. */
const fallen = (() => { let trees: ReturnType<typeof sakuraSpots> | null = null; return (x: number, z: number) => { trees ??= sakuraSpots(); let d = 0; for (const t of trees) { const r = Math.hypot(t.x - x, t.z - z) / (5.2 * t.s); if (r < 1) d = Math.max(d, (1 - r * r) * 0.5); } return d; }; })();
/** Nhiễu và cánh hoa rụng vẽ ngay trong shader mặt đất: gần thì thấy từng cánh, xa thì thành màu hồng loang. */
const GROUND = /* glsl */ `
  float hf(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float nf(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hf(i),hf(i+vec2(1,0)),f.x),mix(hf(i+vec2(0,1)),hf(i+vec2(1,1)),f.x),f.y); }
  void strew(inout vec3 col,vec2 q,float k,float dens,float dist,vec3 a,vec3 b){
    if(dens<.01) return; vec2 c=q*k,id=floor(c),o=vec2(hf(id),hf(id+7.3))-.5,f=fract(c)-.5-o*.5; float t=hf(id+3.1)*6.28; f=mat2(cos(t),-sin(t),sin(t),cos(t))*f;
    float w=mix(smoothstep(.36,.27,length(f*vec2(1.,1.6)))*step(hf(id+1.7),dens),dens*.5,smoothstep(9.,26.,dist)); col=mix(col,mix(a,b,hf(id+5.)),w*.95); }
  const vec3 PETAL_A=vec3(.90,.52,.62), PETAL_B=vec3(.97,.76,.81);`;

/** Mặt đất ven hồ. Hàng lưới chạy song song mép nước nên đường bờ luôn mịn, càng xa chỗ chơi càng thưa. */
export function land(lite: boolean): THREE.Group {
  const xs: number[] = [], vs: number[] = [], step = 1.5, out = lite ? 1.3 : 1.18; // mũi đá và lối mòn cần lưới mịn (camera đi sát sườn dốc), phần bờ phẳng thì thưa hơn
  for (let x = 0, s = step; x < 720; s *= out, x += s) xs.unshift(-216 - x);
  for (let x = -216; x < 170; x += x < -90 ? step : lite ? 4 : 3) xs.push(x);
  for (let x = 0, s = 3; x < 730; s *= out, x += s) xs.push(170 + x);
  // Đáy hồ trải hết mặt nước, để nhìn thẳng xuống không lộ mép
  vs.push(-1300, -620, -300, -140, -70, -36, -20, -12, -7.5, -4.6, -2.8, -1.6, -0.9, -0.4, -0.1, 0.12, 0.4, 0.75, 1.2, 1.7, 2.3, 3, 3.9, 5, 6.2, 7.5, 9);
  for (let v = 9 + step; v < 162; v += step * 1.12) vs.push(v); // mịn tới hết khúc quanh cuối của lối mòn: lưới thưa sẽ trồi lên cao hơn mặt đất thật
  for (let v = 166, s = 7; v < 560; s *= 1.16, v += s) vs.push(v);
  const grassA = C('#86a95b'), grassB = C('#a8c26e'), grassC = C('#739a52'), moss = C('#78995c'), mould = C('#948459'), sand = C('#b9ad97'), wet = C('#7d766a'), silt = C('#4c6468'), gravel = C('#c9bfae'), lawn = C('#98ba66'), rock = C('#77716b'), needle = C('#8c7a55'), floor = C('#4c6238'), c = C('#fff'), q = C('#fff');
  const paint = (x: number, z: number) => {
    const d = shoreDist(x, z), e = z - foot(x), n = noise2(x * 0.11, z * 0.11);
    c.copy(grassA).lerp(grassB, n).lerp(grassC, 0.55 * smooth(0.55, 0.8, noise2(x * 0.045 + 30, z * 0.06))); c.lerp(lawn, 0.4 * smooth(48, 56, x) * smooth(4, 10, d));
    c.lerp(moss, smooth(-4, 14, e) * 0.8); c.lerp(mould, smooth(2, 12, e) * smooth(0.4, 0.68, noise2(x * 0.13, z * 0.13 + 9)) * 0.7);
    const b = beach(x); c.lerp(sand, smooth(1.6 + b * 4.6, 0.5 + b * 2.8, d)); c.lerp(wet, smooth(0.5, 0.05, d)); c.lerp(silt, smooth(-0.4, -3.4, d));
    const cape = smooth(-146, -154, x) * smooth(-204, -198, x) * smooth(16, 8, z); c.lerp(needle, cape * smooth(0.32, 0.6, noise2(x * 0.17, z * 0.17 + 3)) * 0.75); c.lerp(rock, cape * Math.max(smooth(6.5, 1.5, d) * 0.85, smooth(0.56, 0.7, noise2(x * 0.23 + 8, z * 0.23)) * 0.6));
    if (z > 52 && z < 63.5 && x > -30 && x < TUNNEL_X + 4) c.lerp(gravel, smooth(63.5, 62, z) * 0.85);
    // Đường cắt cỏ lượn theo bờ trên bãi cỏ rộng, nền rừng tối dưới tán
    if (z < 50 && x > 14) c.multiplyScalar(1 + 0.05 * smooth(20, 34, x) * smooth(9, 14, d) * Math.sign(Math.sin((d + 5 * Math.sin(x * 0.05)) * 1.15)));
    c.lerp(floor, smooth(5, 16, e) * smooth(1.5, 2.2, clearing(x, z)) * 0.55);
    const bed = d > 0 ? bedColor(x, z) : null; if (bed) c.copy(q.set(bed));
    if (x < -90 && z > 30) { const [t] = trailAt(x, z); c.lerp(mould, smooth(3.4, 1.4, t) * 0.6); const g = clearing(x, z); if (g < 1.3) c.lerp(q.set('#b3a77f'), smooth(1.25, 0.5, g) * 0.5); }
    return c;
  };
  const pos: number[] = [], col: number[] = [], uv: number[] = [], fine: number[] = [], rest: number[] = [], bed: number[] = [], extra: number[] = [], w = xs.length;
  vs.forEach((v, j) => xs.forEach((x, i) => {
    const far = smooth(60, 300, v), z = lerp(shore(x), foot(x) - 58, far) + v;
    let y = height(x, z);
    if (v > 0 && v < 0.3) y = Math.max(y, 0.02);
    if (z > 30 && x < -90 && trailAt(x, z)[0] < 1.6) y -= 0.05; // hạ nhẹ để mặt lối mòn không bị đất trồi qua
    pos.push(x, y, z); uv.push(x / 4.2, z / 4.2); paint(x, z).toArray(col, col.length);
    const near = v > 1 && v < 60, d = near ? shoreDist(x, z) : 0; extra.push(near && d > 1 ? fallen(x, z) : 0, near && x > -196 && x < 142 && !bedColor(x, z) ? smooth(1.4, 3, d) * smooth(2, -4, z - foot(x)) * smooth(0.1, 1.2, wayDist(x, z)) : 0);
    if (i < w - 1 && j < vs.length - 1) { const k = j * w + i; (v < -0.9 ? bed : x >= -216 && x < -90 ? fine : rest).push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex([...fine, ...rest, ...bed]); g.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: turf() }); mat.userData.keep = true; // mặt đất không bao giờ bị khoét (xem seeThrough)
  g.setAttribute('aG', new THREE.Float32BufferAttribute(extra, 2));
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aG; varying vec2 vG; varying vec3 vWp,vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=aG; vWp=position; vWn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vG; varying vec3 vWp,vWn; ${GROUND}`)
      .replace('#include <map_fragment>', `
        vec3 wn=normalize(vWn); float steep=smoothstep(.86,.66,wn.y), dist=length(vViewPosition);
        vec3 tx=texture2D(map,vWp.xz/3.3).rgb*texture2D(map,mat2(.8,.6,-.6,.8)*vWp.xz/11.).rgb*1.12; // hai cỡ hoa văn lệch góc nhau, mắt không bắt được nhịp lặp
        if(steep>.01){ vec2 w=wn.zx*wn.zx; w/=w.x+w.y+1e-4; tx=mix(tx,(texture2D(map,vWp.xy/2.7).rgb*w.x+texture2D(map,vWp.zy/2.7).rgb*w.y)*1.02,steep); }
        diffuseColor.rgb*=tx;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Vách dốc: đất lộ thành vỉa giữa những mảng rêu
        float vein=nf(vec2((vWp.x+vWp.z)*.5,vWp.y*.8))*.6+nf(vec2((vWp.x-vWp.z)*1.9,vWp.y*2.6))*.4;
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.24,.19,.11),vec3(.17,.25,.10),smoothstep(.34,.5,vein))*(.8+vein*.4),steep*smoothstep(1.6,3.,vWp.y)*.55);
        // Cỏ ba lá, bồ công anh lẫn trong thảm cỏ
        float patch_=smoothstep(.56,.8,nf(vWp.xz*.13+31.))*vG.y; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.78,.98,.82),patch_*.6);
        strew(diffuseColor.rgb,vWp.xz,15.,patch_*.09,dist,vec3(.86,.87,.78),vec3(.96)); strew(diffuseColor.rgb,vWp.xz+3.3,14.,smoothstep(.62,.8,nf(vWp.xz*.17+7.))*vG.y*.06,dist,vec3(1.,.72,.10),vec3(1.,.82,.22));
        strew(diffuseColor.rgb,vWp.xz,12.,vG.x*(.25+.95*smoothstep(.3,.75,nf(vWp.xz*.55))),dist,PETAL_A,PETAL_B);`);
  };
  // Lưới mịn của mũi đá và lối mòn là một mảnh riêng: quay lưng lại thì khỏi vẽ. Đáy hồ không cần soi bóng
  const land = new THREE.Group(), v = new THREE.Vector3();
  for (const list of [fine, rest, bed]) {
    const part = new THREE.BufferGeometry(), box = new THREE.Box3(); for (const n in g.attributes) part.setAttribute(n, g.attributes[n]); part.setIndex(list);
    for (const i of list) box.expandByPoint(v.fromArray(pos, i * 3)); part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(part, mat); m.receiveShadow = true; m.name = 'đất'; if (list === bed) m.layers.set(DETAIL_LAYER); land.add(m);
  }
  return land;
}
/** Thảm cỏ mịn: ngọn cỏ li ti trên nền loang rất nhẹ. */
const turf = () => tiled(512, 5, '#e6e6e6', (c, r, dab) => {
  for (let i = 0; i < 160; i++) { const v = 214 + Math.round(r() * 34), R = 14 + r() * 26; dab(r() * 512, r() * 512, () => { const g = c.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, `rgba(${v},${v},${v},.5)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); c.fillStyle = g; c.fillRect(-R, -R, R * 2, R * 2); }); }
  for (let i = 0; i < 9000; i++) { const v = Math.round(188 + r() * 67); c.strokeStyle = `rgba(${v},${v},${v},.55)`; c.lineWidth = 0.9 + r() * 0.7; const x = r() * 512, y = r() * 512, a = r() * 6.28, L = 2 + r() * 4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke(); }
});

/** Vẽ hoạ tiết lặp kín bốn cạnh: mỗi nét ở sát mép được vẽ lại ở phía đối diện. */
function tiled(px: number, seed: number, base: string, draw: (c: CanvasRenderingContext2D, r: () => number, dab: (x: number, y: number, fn: () => void) => void) => void) {
  const t = canvasTexture(px, px, (c) => {
    c.fillStyle = base; c.fillRect(0, 0, px, px);
    const dab = (x: number, y: number, fn: () => void) => { for (const ox of [0, x < 40 ? px : x > px - 40 ? -px : 0]) for (const oy of [0, y < 40 ? px : y > px - 40 ? -px : 0]) { c.save(); c.translate(x + ox, y + oy); fn(); c.restore(); if (!oy) break; } };
    draw(c, rng(seed), dab);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
/** Đá lát chữ nhật nhỏ, so le, lẫn vài viên hồng đào. */
const pavers = () => tiled(512, 31, '#a89c8b', (c, r) => {
  const rows = 11, cols = 6, h = 512 / rows, w = 512 / cols, tones = ['#d3c9b9', '#cbc0af', '#dbd2c4', '#c5baa9', '#d6cbb8', '#cfc6ba'];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = i * w + ((j * 0.47) % 1) * w, tone = r() < 0.06 ? '#dbc3b8' : r() < 0.08 ? '#b5aa9c' : tones[Math.floor(r() * 6)];
    for (const o of [0, -512]) { c.fillStyle = tone; c.beginPath(); c.roundRect(x + o + 2.2, j * h + 2.2, w - 4.4, h - 4.4, 5); c.fill(); c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(x + o + 6, j * h + 4, w - 14, 2.5); }
  }
  for (let i = 0; i < 2600; i++) { c.fillStyle = r() < 0.5 ? 'rgba(80,66,52,.10)' : 'rgba(255,255,255,.12)'; c.fillRect(r() * 512, r() * 512, 2 + r() * 2, 2); }
});
/** Sỏi mịn rải cánh hoa rụng. */
const gravel = () => tiled(512, 47, '#c9b795', (c, r, dab) => {
  for (let i = 0; i < 5200; i++) { c.fillStyle = ['#d9caab', '#b8a481', '#e3d7bd', '#a9967a', '#cdbd9d'][i % 5]; c.globalAlpha = 0.55; c.beginPath(); c.ellipse(r() * 512, r() * 512, 1.6 + r() * 3.2, 1.3 + r() * 2.2, r() * 3, 0, 6.3); c.fill(); }
  c.globalAlpha = 1;
  for (let i = 0; i < 190; i++) { const s = 4 + r() * 3.4, a = r() * 6.3, col = ['#f7d3dc', '#f1bccb', '#fbe6eb'][i % 3]; dab(r() * 512, r() * 512, () => { c.rotate(a); c.fillStyle = 'rgba(120,90,70,.22)'; c.beginPath(); c.ellipse(1.2, 1.6, s, s * 0.62, 0, 0, 6.3); c.fill(); c.fillStyle = col; c.beginPath(); c.ellipse(0, 0, s, s * 0.62, 0, 0, 6.3); c.fill(); }); }
});
/** Đất rừng nện chặt lẫn lá khô và rễ cây. */
const earth = () => tiled(512, 83, '#a08a68', (c, r, dab) => {
  for (let i = 0; i < 260; i++) { const s = 12 + r() * 34; dab(r() * 512, r() * 512, () => { c.fillStyle = r() < 0.5 ? 'rgba(122,98,70,.16)' : 'rgba(190,168,130,.18)'; c.beginPath(); c.ellipse(0, 0, s, s * 0.6, r() * 3, 0, 6.3); c.fill(); }); }
  for (let i = 0; i < 1500; i++) { c.fillStyle = ['rgba(92,72,50,.4)', 'rgba(205,184,146,.5)', 'rgba(120,98,70,.45)'][i % 3]; c.beginPath(); c.ellipse(r() * 512, r() * 512, 1.2 + r() * 2.6, 1 + r() * 1.8, 0, 0, 6.3); c.fill(); }
  for (let i = 0; i < 120; i++) { const s = 7 + r() * 5, a = r() * 6.3, col = ['#8a5f3a', '#a87a45', '#6f6a3f', '#93804d'][i % 4]; dab(r() * 512, r() * 512, () => { c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * 0.55, s, 0); c.quadraticCurveTo(0, s * 0.55, -s, 0); c.fill(); }); }
});

/** Dải đường uốn theo mặt đất. `width(t)` cho phép thu hẹp dần, `rough` là độ lởm chởm của mép (m). */
function ribbon(paths: Path[], map: THREE.Texture, { width = (p: Path, _s: number, _len: number) => p.w, rough = 0, lift = 0.035, name = 'lối đi' } = {}) {
  const pos: number[] = [], uv: number[] = [], g: number[] = [], idx: number[] = [], cols = 6;
  paths.forEach((p, k) => {
    const curve = new THREE.CatmullRomCurve3(p.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.2), len = curve.getLength(), n = Math.ceil(len / 0.7), base = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const c = curve.getPointAt(i / n), t = curve.getTangentAt(i / n), s = (i / n) * len, W = width(p, s, len) + rough * 1.2;
      for (let j = 0; j <= cols; j++) {
        const o = (j / cols - 0.5) * W, x = c.x - t.z * o, z = c.z + t.x * o; pos.push(x, height(x, z) + lift + (paths.length - k) * 0.003, z); uv.push(o / 3.2, s / 3.2);
        g.push(rough ? Math.min(W / 2 - Math.abs(o), s + 0.12, len - s + 0.12) : 9, x < 40 && x > -146 ? fallen(x, z) * 0.8 : 0);
        if (i < n && j < cols) { const a = base + i * (cols + 1) + j, b = a + cols + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      }
    }
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('aG', new THREE.Float32BufferAttribute(g, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); mat.userData.keep = true;
  mat.customProgramCacheKey = () => `fuji-way:${rough}`;
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aG; varying vec2 vG; varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=aG; vWp=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vG; varying vec3 vWp; ${GROUND}`).replace('#include <map_fragment>', `
      ${rough ? `if(vG.x<${rough.toFixed(2)}*(nf(vWp.xz*1.7)*.75+nf(vWp.xz*7.)*.55)) discard; // mép đường bị cỏ gặm lởm chởm` : ''}
      #include <map_fragment>
      ${rough ? 'diffuseColor.rgb*=mix(.8,1.,smoothstep(.0,.5,vG.x));' : ''}
      strew(diffuseColor.rgb,vWp.xz,12.,vG.y*(.2+1.05*smoothstep(.35,.75,nf(vWp.xz*.6))),length(vViewPosition),PETAL_A,PETAL_B);`);
  };
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.name = name; m.layers.set(DETAIL_LAYER); // mặt đường ngửa lên trời: dưới nước không soi thấy
  return m;
}

/** Trục từ ga ra cầu gỗ: viền đá sẫm, rãnh thoát nước, dải đá sáng ở giữa dẫn mắt thẳng tới đỉnh núi. Một ô vẽ dài bằng bề rộng. */
const avenueSheet = () => { const t = canvasTexture(1024, 1024, (c, S) => {
  const m = S / AVENUE.w, r = rng(88), stone = (x: number, y: number, w: number, h: number, tones: string[], gap = 1.6) => { c.fillStyle = tones[Math.floor(r() * tones.length)]; c.beginPath(); c.roundRect(x + gap, y + gap, w - gap * 2, h - gap * 2, 3.5); c.fill(); c.fillStyle = 'rgba(255,255,255,.13)'; c.fillRect(x + gap + 3, y + gap + 1.5, w - gap * 2 - 6, 1.6); };
  c.fillStyle = '#8d8375'; c.fillRect(0, 0, S, S);
  const warm = ['#cdbfab', '#c4b49e', '#d5c9b7', '#bdad97', '#d0c3ae', '#c9bba9', '#d9b9a9'], dark = ['#6c6a6c', '#747274', '#646266'], pale = ['#e4ded1', '#dcd5c6', '#eae5da', '#d8d0c2'];
  for (const side of [0, 1]) {
    const X = (a: number, w: number) => (side ? S - (a + w) * m : a * m);
    for (let i = 0; i < 10; i++) stone(X(0, 0.24), (i * S) / 10, 0.24 * m, S / 10, pale); for (let i = 0; i < 7; i++) stone(X(0.24, 0.52), (i * S) / 7, 0.52 * m, S / 7, dark);
    c.fillStyle = '#3f3d40'; c.fillRect(X(0.78, 0.1), 0, 0.1 * m, S); c.fillStyle = '#8b8a8a'; for (let i = 0; i < 84; i++) c.fillRect(X(0.78, 0.1), (i * S) / 84, 0.1 * m, S / 84 / 2.6);
    const rows = 40, h = S / rows, w = 0.41 * m; for (let j = 0; j < rows; j++) for (let i = -1; i < 7; i++) { const x0 = 0.92 * m + i * w + ((j % 2) * w) / 2, a = Math.max(x0, 0.92 * m), b = Math.min(x0 + w, 3.18 * m); if (b - a > 6) stone(side ? S - b : a, j * h, b - a, h, warm); }
    for (let i = 0; i < 9; i++) stone(X(3.2, 0.17), (i * S) / 9, 0.17 * m, S / 9, dark);
  }
  const band = AVENUE.w - 3.37 * 2; for (let j = 0; j < 14; j++) { const y = (j * S) / 14, n = j % 2 ? 2 : 3; for (let i = 0; i < n; i++) stone((3.37 + (band * i) / n) * m, y, (band / n) * m, S / 14, pale, 1.8); }
  for (let i = 0; i < 5200; i++) { c.fillStyle = r() < 0.5 ? 'rgba(70,58,48,.09)' : 'rgba(255,255,255,.10)'; c.fillRect(r() * S, r() * S, 1.5 + r() * 2, 1.5 + r()); }
  for (let i = 0; i < 26; i++) { const x = r() * S, y = r() * S, R = 50 + r() * 90, g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, 'rgba(96,82,70,.13)'); g.addColorStop(1, 'rgba(96,82,70,0)'); for (const oy of [0, S, -S]) { c.save(); c.translate(0, oy); c.fillStyle = g; c.fillRect(x - R, y - R, R * 2, R * 2); c.restore(); } }
}); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
/** Tranh khảm đá tròn: Phú Sĩ, mặt hồ, vòng hoa anh đào và tên hồ. */
const mosaic = () => canvasTexture(768, 768, (c, S) => {
  const R = S / 2, r = rng(19); c.translate(R, R);
  const disc = (k: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(0, 0, R * k, 0, 7); c.fill(); };
  disc(1, '#5f5d61'); disc(0.965, '#e6dfd0'); disc(0.93, '#5b6f86'); disc(0.72, '#e6dfd0'); c.save(); c.beginPath(); c.arc(0, 0, R * 0.7, 0, 7); c.clip();
  c.fillStyle = '#9fc0d3'; c.fillRect(-R, -R, S, S); c.fillStyle = '#f2c9bd'; c.fillRect(-R, -R * 0.12, S, R * 0.4); c.fillStyle = '#d8574a'; c.beginPath(); c.arc(R * 0.36, -R * 0.38, R * 0.11, 0, 7); c.fill();
  const peak = (dir: number, body: string, cap: string) => { const y = R * 0.2, q = (v: number) => y - v * R * 0.62 * dir; c.fillStyle = body; c.beginPath(); c.moveTo(-R * 0.8, q(0)); c.quadraticCurveTo(-R * 0.26, q(0.24), -R * 0.09, q(1)); c.lineTo(R * 0.09, q(1)); c.quadraticCurveTo(R * 0.26, q(0.24), R * 0.8, q(0)); c.fill(); c.fillStyle = cap; c.beginPath(); c.moveTo(-R * 0.09, q(1)); c.lineTo(R * 0.09, q(1)); c.lineTo(R * 0.2, q(0.58)); c.lineTo(R * 0.1, q(0.68)); c.lineTo(R * 0.02, q(0.5)); c.lineTo(-R * 0.07, q(0.7)); c.lineTo(-R * 0.19, q(0.57)); c.fill(); };
  c.fillStyle = '#7fa3b8'; c.fillRect(-R, R * 0.2, S, R); peak(1, '#44607e', '#fbf7ee'); peak(-0.62, '#5b7b96', '#cfdce2'); c.strokeStyle = 'rgba(240,246,246,.55)'; c.lineWidth = 5; for (let i = 0; i < 6; i++) { const y = R * (0.27 + i * 0.075); c.beginPath(); for (let x = -R; x <= R; x += 12) c.lineTo(x, y + Math.sin(x * 0.045 + i * 2) * 4); c.stroke(); } c.restore();
  for (let i = 0; i < 5; i++) { c.save(); c.rotate(i * 1.2566 + 0.63); c.translate(0, -R * 0.825); for (let k = 0; k < 5; k++) { c.rotate(1.2566); c.fillStyle = k % 2 ? '#f6cfd8' : '#f1b9c6'; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-26, -14, -22, -42, -5, -44); c.lineTo(0, -37); c.lineTo(5, -44); c.bezierCurveTo(22, -42, 26, -14, 0, 0); c.fill(); } c.fillStyle = '#d9a93f'; c.beginPath(); c.arc(0, 0, 6, 0, 7); c.fill(); c.restore(); }
  c.fillStyle = '#f4ecdc'; c.font = `50px ${FONT.display}`; c.textAlign = 'center'; c.textBaseline = 'middle'; [...'河口湖'].forEach((ch, i) => { c.save(); c.rotate((i - 1) * 0.2); c.fillText(ch, 0, -R * 0.825); c.restore(); });
  c.setTransform(1, 0, 0, 1, 0, 0); c.strokeStyle = 'rgba(48,42,40,.30)'; c.lineWidth = 1.6; // mạch đá khảm
  for (let k = 1; k < 26; k++) { const q = (k / 26) * R, n = Math.max(6, Math.round(k * 6.2)), a0 = r() * 6; c.beginPath(); c.arc(R, R, q, 0, 7); c.stroke(); for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283; c.beginPath(); c.moveTo(R + Math.cos(a) * q, R + Math.sin(a) * q); c.lineTo(R + Math.cos(a) * (q + R / 26), R + Math.sin(a) * (q + R / 26)); c.stroke(); } }
}, '河口湖');
/** Tranh khảm giữa quảng trường, và nắp cống nhỏ cùng hoạ tiết ngay trước ga. */
export const MOSAIC = { x: 0, z: 21.5, r: 2.05 };
function avenue(): THREE.Object3D[] {
  const [z1, z0] = [AVENUE.pts[0][1], 7.4], n = 40, pos: number[] = [], uv: number[] = [], g: number[] = [], idx: number[] = [], cols = 8, W = AVENUE.w;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= cols; j++) { const z = lerp(z1, z0, i / n), x = (j / cols - 0.5) * W; pos.push(x, height(x, z) + 0.05, z); uv.push(j / cols, (z1 - z) / W); g.push(9, Math.max(fallen(x, z), 0.75 * smooth(2.9, 4.1, Math.abs(x)) * smooth(0.35, 0.7, noise2(z * 0.23 + (x > 0 ? 9 : 0), 5)))); if (i < n && j < cols) { const a = i * (cols + 1) + j, b = a + cols + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } }
  const strip = ribbon([], avenueSheet(), { rough: 0, name: 'trục ga' }), geo = strip.geometry; geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('aG', new THREE.Float32BufferAttribute(g, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const art = new THREE.MeshLambertMaterial({ map: mosaic(), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); art.userData.keep = true;
  const disc = (x: number, z: number, r: number) => { const d = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), art); d.position.set(x, height(x, z) + 0.066, z); d.receiveShadow = true; const p = d.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, height(x + p.getX(i), z + p.getZ(i)) - height(x, z)); return d; };
  return [strip, disc(MOSAIC.x, MOSAIC.z, MOSAIC.r), disc(1.9, 35.6, 0.36)];
}

/** Mọi lối đi của vùng. */
export function ways(): THREE.Group {
  const g = new THREE.Group();
  g.add(ribbon(PATHS.stone.filter((p) => p !== AVENUE), pavers()), ribbon(PATHS.gravel, gravel(), { rough: 0.2 }), ribbon(PATHS.earth, earth(), { rough: 0.42 }), ...avenue());
  // Lối ra mũi đá: rộng bằng lối hoa ở chỗ nối, rồi thu dần trong mười mét
  g.add(ribbon(PATHS.cape, earth(), { rough: 0.45, lift: 0.028, width: (p, s) => lerp(3.1, p.w, smooth(1, 11, s)) }));
  return g;
}
