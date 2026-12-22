import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise2, rng, smooth } from '../core/math';
import { canvasTexture, shared, solidMaterial } from './kit';
import { BAMBOO, GARDEN, PADDIES, PLATEAU, POND, height, inRect, pathDist, pondDist, type Path } from './layout';

type Foliage = { sway?: number; fade?: boolean };

/** Lá/hoa đung đưa theo gió, và tan dần khi che trước ống kính. */
function windy<T extends THREE.MeshLambertMaterial>(mat: T, { sway = 1, fade = false }: Foliage = {}): T {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec4 wPos = modelMatrix * instanceMatrix * vec4(position, 1.);
        #else
          vec4 wPos = modelMatrix * vec4(position, 1.);
        #endif
        float bend = max(position.y, 0.) * ${(0.028 * sway).toFixed(4)};
        transformed.x += (sin(uTime * 1.5 + wPos.x * .35 + wPos.z * .2) + .4 * sin(uTime * 3.7 + wPos.x * 1.7)) * bend;
        transformed.z += cos(uTime * 1.2 + wPos.z * .4) * bend * .7;`);
    // Tán lá là các tấm phẳng hai mặt: giữ nguyên pháp tuyến để tán cây sáng mềm như một khối.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    if (fade) {
      s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        float nearness = length(vViewPosition);
        if (nearness < 5.5 && nearness < 1.8 + 3.7 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))))) discard;`);
    }
  };
  return mat;
}

let leafTex: THREE.Texture | null = null;
/** Một chùm cánh hoa/lá trắng; màu thật đến từ màu đỉnh. */
function leafTexture() {
  if (leafTex) return leafTex;
  const r = rng(7);
  leafTex = canvasTexture(128, 128, (c) => {
    for (let i = 0; i < 46; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 48, s = 9 + r() * 8;
      const g = Math.round(205 + r() * 50);
      c.save();
      c.translate(64 + Math.cos(a) * d, 64 + Math.sin(a) * d);
      c.rotate(r() * 6.3);
      c.fillStyle = `rgb(${g},${g},${g})`;
      c.beginPath();
      c.ellipse(0, 0, s, s * 0.66, 0, 0, 6.3);
      c.fill();
      c.restore();
    }
  });
  return leafTex;
}

interface Blob { x: number; y: number; z: number; r: number }

function crown(blobs: Blob[], cards: number, size: number, seed: number, flat = 1): THREE.BufferGeometry {
  const r = rng(seed), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [];
  const total = blobs.reduce((s, b) => s + b.r * b.r, 0);
  const lo = Math.min(...blobs.map((b) => b.y - b.r)), hi = Math.max(...blobs.map((b) => b.y + b.r));
  const n = new THREE.Vector3(), t = new THREE.Vector3(), b2 = new THREE.Vector3(), q = new THREE.Quaternion();
  for (let i = 0; i < cards; i++) {
    let pick = r() * total, b = blobs[0];
    for (const k of blobs) { pick -= k.r * k.r; if (pick <= 0) { b = k; break; } }
    n.set(r() * 2 - 1, r() * 2 - 0.85, r() * 2 - 1).normalize();
    const rad = b.r * (0.72 + r() * 0.3);
    const cx = b.x + n.x * rad, cy = b.y + n.y * rad * flat, cz = b.z + n.z * rad;
    t.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize();
    b2.crossVectors(n, t);
    q.setFromAxisAngle(t, (r() - 0.5) * 1.1);
    b2.applyQuaternion(q);
    const s = size * (0.75 + r() * 0.5);
    const shade = 0.8 + 0.2 * ((cy - lo) / (hi - lo)) + (r() - 0.5) * 0.08;
    const corner = (u: number, v: number) => {
      pos.push(cx + (t.x * u + b2.x * v) * s, cy + (t.y * u + b2.y * v) * s, cz + (t.z * u + b2.z * v) * s);
      nor.push(n.x * 0.75, n.y * 0.7 + 0.75, n.z * 0.75);
      uv.push(u * 0.5 + 0.5, v * 0.5 + 0.5);
      col.push(shade, shade * 0.985, shade);
    };
    corner(-1, -1); corner(1, -1); corner(1, 1); corner(-1, -1); corner(1, 1); corner(-1, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function limb(parts: THREE.BufferGeometry[], a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, color: string, seg = 7, open = false) {
  const g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), seg, 1, open).toNonIndexed();
  g.deleteAttribute('uv');
  const c = new THREE.Color(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  parts.push(g);
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function sakuraTrunk() {
  const p: THREE.BufferGeometry[] = [], k = '#5b4140';
  limb(p, V(0, -0.3, 0), V(0.12, 1.3, 0.05), 0.34, 0.25, k);
  limb(p, V(0.12, 1.25, 0.05), V(-0.1, 2.5, -0.1), 0.25, 0.19, k);
  limb(p, V(-0.1, 2.4, -0.1), V(1.5, 3.7, 0.4), 0.17, 0.08, k);
  limb(p, V(-0.1, 2.4, -0.1), V(-1.6, 3.6, 0.3), 0.17, 0.08, k);
  limb(p, V(-0.1, 2.4, -0.1), V(0.1, 4.2, -1.1), 0.17, 0.08, k);
  limb(p, V(0.05, 1.8, 0), V(0.7, 3.1, 1.3), 0.12, 0.06, k);
  return mergeGeometries(p)!;
}
const SAKURA_BLOBS: Blob[] = [
  { x: 0, y: 4.5, z: 0, r: 1.75 }, { x: 1.7, y: 4.0, z: 0.5, r: 1.35 }, { x: -1.8, y: 3.9, z: 0.4, r: 1.4 },
  { x: 0.2, y: 4.3, z: -1.6, r: 1.4 }, { x: 0.8, y: 3.6, z: 1.7, r: 1.15 }, { x: -0.9, y: 3.7, z: 1.6, r: 1.05 },
];

export interface TreeSpot { x: number; z: number; s: number; tint?: string }

export class Flora {
  readonly group = new THREE.Group();
  private r = rng(42);

  private instanced(geo: THREE.BufferGeometry, mat: THREE.Material, spots: TreeSpot[], tints: string[] | null, shadow = true, shaded = true) {
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0);
    spots.forEach((s, i) => {
      q.setFromAxisAngle(up, (s.x * 12.9 + s.z * 7.7) % 6.28);
      m.compose(V(s.x, height(s.x, s.z), s.z), q, V(s.s, s.s, s.s));
      mesh.setMatrixAt(i, m);
      if (tints) mesh.setColorAt(i, new THREE.Color(s.tint ?? tints[i % tints.length]));
    });
    mesh.castShadow = shadow;
    mesh.receiveShadow = shaded;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  private leafMaterial(sway = 1) {
    return windy(new THREE.MeshLambertMaterial({ map: leafTexture(), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide }), { sway, fade: true });
  }

  sakura(spots: TreeSpot[]) {
    this.instanced(sakuraTrunk(), solidMaterial, spots, null);
    this.instanced(crown(SAKURA_BLOBS, 330, 0.62, 3, 0.85), this.leafMaterial(), spots, ['#ffd9e2', '#ffcbd9', '#ffe4ea', '#ffc0d1'], true, false);
  }

  broadleaf(spots: TreeSpot[]) {
    const p: THREE.BufferGeometry[] = [];
    limb(p, V(0, -0.4, 0), V(0, 3, 0), 0.32, 0.18, '#5a4636');
    this.instanced(mergeGeometries(p)!, solidMaterial, spots, null, false);
    const blobs = [{ x: 0, y: 4.2, z: 0, r: 1.9 }, { x: 1.2, y: 3.4, z: 0.6, r: 1.3 }, { x: -1.2, y: 3.5, z: -0.5, r: 1.35 }, { x: 0, y: 5.5, z: 0.2, r: 1.25 }];
    this.instanced(crown(blobs, 190, 0.8, 5), this.leafMaterial(0.8), spots, ['#7aac56', '#659a54', '#92bb5d', '#589059'], false, false);
  }

  pine(spots: TreeSpot[]) {
    const p: THREE.BufferGeometry[] = [], k = '#6a4a3a';
    limb(p, V(0, -0.3, 0), V(0.5, 1.5, 0), 0.26, 0.2, k);
    limb(p, V(0.5, 1.45, 0), V(-0.1, 3, 0.2), 0.2, 0.14, k);
    limb(p, V(-0.1, 2.95, 0.2), V(0.4, 4.3, 0), 0.14, 0.07, k);
    limb(p, V(0.4, 1.7, 0), V(1.7, 2.3, 0.3), 0.1, 0.05, k);
    limb(p, V(-0.05, 2.8, 0.2), V(-1.4, 3.2, 0), 0.1, 0.05, k);
    this.instanced(mergeGeometries(p)!, solidMaterial, spots, null);
    const blobs = [{ x: 0.4, y: 4.6, z: 0, r: 1.15 }, { x: 1.7, y: 2.5, z: 0.3, r: 0.95 }, { x: -1.4, y: 3.5, z: 0, r: 1.0 }, { x: 0.3, y: 3.6, z: 0.9, r: 0.8 }];
    this.instanced(crown(blobs, 170, 0.5, 9, 0.4), this.leafMaterial(0.6), spots, ['#4a8562', '#40785b', '#558f65'], true, false);
  }

  bamboo() {
    const spots: TreeSpot[] = [];
    for (let i = 0; i < 900 && spots.length < 190; i++) {
      const a = this.r() * 6.28, d = Math.sqrt(this.r());
      const x = BAMBOO.x + Math.cos(a) * d * BAMBOO.rx, z = BAMBOO.z + Math.sin(a) * d * BAMBOO.rz;
      if (pathDist(x, z) < 0.5 || Math.hypot(x + 44, z + 27) < 2.5) continue;
      if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 0.85)) continue;
      spots.push({ x, z, s: 0.8 + this.r() * 0.45 });
    }
    const p: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const y = i * 1.05;
      limb(p, V(0, y - (i ? 0 : 0.4), 0), V(0, y + 1.02, 0), 0.085 - i * 0.004, 0.08 - i * 0.004, i % 2 ? '#7fae57' : '#8fba63', 6, true);
      limb(p, V(0, y + 0.99, 0), V(0, y + 1.05, 0), 0.098 - i * 0.004, 0.098 - i * 0.004, '#c9d8a0', 6, true);
    }
    this.instanced(mergeGeometries(p)!, windy(new THREE.MeshLambertMaterial({ vertexColors: true }), { sway: 0.5, fade: true }), spots, null);
    const blobs = [{ x: 0.2, y: 8.9, z: 0, r: 1.1 }, { x: -0.3, y: 7.4, z: 0.3, r: 1.15 }, { x: 0.3, y: 6.1, z: -0.3, r: 0.9 }];
    this.instanced(crown(blobs, 46, 0.62, 13, 0.9), this.leafMaterial(0.5), spots, ['#9cc465', '#86b659', '#b0cf74'], false, false);
    return spots;
  }

  bushes(spots: TreeSpot[]) {
    const blobs = [{ x: 0, y: 0.4, z: 0, r: 0.6 }, { x: 0.5, y: 0.3, z: 0.1, r: 0.42 }, { x: -0.45, y: 0.32, z: -0.1, r: 0.45 }];
    this.instanced(crown(blobs, 46, 0.3, 21), this.leafMaterial(1.2), spots, ['#5f9a55', '#77a857', '#e98fb0', '#6aa05a']);
  }

  /** Cỏ và hoa dại rải ở mọi chỗ trống. */
  meadow(count: number, blocked: (x: number, z: number) => boolean) {
    const tuft: number[] = [], col: number[] = [], nor: number[] = [], r = rng(11);
    for (let i = 0; i < 6; i++) {
      const a = r() * 6.28, w = 0.022, h = 0.13 + r() * 0.13, lx = Math.cos(a) * 0.07, lz = Math.sin(a) * 0.07, ox = (r() - 0.5) * 0.34, oz = (r() - 0.5) * 0.34;
      tuft.push(ox - Math.sin(a) * w, 0, oz + Math.cos(a) * w, ox + Math.sin(a) * w, 0, oz - Math.cos(a) * w, ox + lx, h, oz + lz);
      col.push(0.62, 0.68, 0.6, 0.62, 0.68, 0.6, 1.08, 1.1, 1);
      for (let k = 0; k < 3; k++) nor.push(0, 1, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tuft, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const spots: TreeSpot[] = [], flowers: TreeSpot[] = [];
    const palette = ['#8fb35c', '#9dbd63', '#7fa653', '#a9c46c'];
    for (let i = 0; i < count * 3 && spots.length < count; i++) {
      const x = (this.r() - 0.5) * 128, z = -78 + this.r() * 140;
      if (blocked(x, z)) continue;
      const patch = noise2(x * 0.13, z * 0.13);
      if (patch < 0.34 && this.r() < 0.75) continue;
      spots.push({ x, z, s: 0.75 + this.r() * 0.8, tint: palette[Math.floor(this.r() * 4)] });
      if (patch > 0.62 && this.r() < 0.16) flowers.push({ x: x + 0.2, z, s: 0.8 + this.r() * 0.5, tint: ['#ffffff', '#ffd95c', '#f7a7c0', '#b9a2ea'][Math.floor(noise2(x * 0.07, z * 0.07 + 40) * 4) % 4] });
    }
    this.instanced(g, windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 7 }), spots, palette, false);
    const f = new THREE.CircleGeometry(0.075, 5).toNonIndexed();
    f.rotateX(-Math.PI / 2); f.translate(0, 0.22, 0); f.deleteAttribute('uv');
    this.instanced(f, windy(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), { sway: 7 }), flowers, ['#fff'], false);
  }

  rice() {
    const g: number[] = [], c: number[] = [], n: number[] = [], r = rng(3);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28, w = 0.035, h = 0.55 + r() * 0.2;
      g.push(-Math.sin(a) * w, 0, Math.cos(a) * w, Math.sin(a) * w, 0, -Math.cos(a) * w, Math.cos(a) * 0.2, h, Math.sin(a) * 0.2);
      c.push(0.6, 0.7, 0.5, 0.6, 0.7, 0.5, 1.05, 1.1, 0.95);
      for (let k = 0; k < 3; k++) n.push(0, 1, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const spots: TreeSpot[] = [];
    for (const p of PADDIES)
      for (let x = p.x0 + 0.9; x < p.x1 - 0.5; x += 0.85)
        for (let z = p.z0 + 0.8; z < p.z1 - 0.5; z += 0.6)
          spots.push({ x: x + (r() - 0.5) * 0.1, z: z + (r() - 0.5) * 0.1, s: 0.85 + r() * 0.35 });
    const mesh = this.instanced(geo, windy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 5 }), spots, ['#8cc152', '#9ccb5d', '#7eb54c'], false);
    mesh.position.y = 0.05;
  }
}

/** Mặt đất: lưới dày ở giữa, thưa dần ra ngoài. */
export function terrain(): THREE.Mesh {
  const seg = 170, half = 150;
  const warp = (u: number) => half * (0.5 * u + 0.5 * u * u * u);
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
  const grassA = new THREE.Color('#8fb25d'), grassB = new THREE.Color('#a7c36d'), wood = new THREE.Color('#5f8f55'), sand = new THREE.Color('#dccfb2'), gravel = new THREE.Color('#d9d2c2'), mud = new THREE.Color('#8d7a5e');
  const c = new THREE.Color();
  for (let j = 0; j <= seg; j++)
    for (let i = 0; i <= seg; i++) {
      const x = warp((i / seg) * 2 - 1), z = warp((j / seg) * 2 - 1);
      const y = height(x, z);
      pos.push(x, y, z);
      uv.push(x / 5, z / 5);
      c.copy(grassA).lerp(grassB, noise2(x * 0.12, z * 0.12));
      c.lerp(wood, smooth(60, 76, Math.max(Math.abs(x), -z - 14)) * 0.8);
      c.lerp(gravel, smooth(-40.5, -42, z) * (1 - smooth(11, 13.5, Math.abs(x))) * smooth(-73, -71, z));
      c.lerp(sand, smooth(1.22, 1.06, pondDist(x, z)) * 0.9);
      if (z > 62) c.lerp(mud, 0.45 * smooth(62, 64, z) * smooth(86, 78, z));
      for (const p of PADDIES) if (inRect(p, x, z, 0.4)) c.lerp(mud, 0.8);
      if (inRect(GARDEN, x, z)) c.lerp(grassB, 0.6);
      col.push(c.r, c.g, c.b);
      if (i < seg && j < seg) { const k = j * (seg + 1) + i; idx.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const r = rng(5);
  const map = canvasTexture(256, 256, (k) => {
    k.fillStyle = '#f1f1f1'; k.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const v = Math.round(205 + r() * 50);
      k.fillStyle = `rgba(${v},${v},${v},.7)`;
      k.fillRect(r() * 256, r() * 256, 1 + r() * 2, 4 + r() * 7);
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, map }));
  m.receiveShadow = true;
  return m;
}

/** Dải đường lát đá bám theo mặt đất. */
export function pathMesh(paths: Path[]): THREE.Mesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  paths.forEach((p, k) => {
    const curve = new THREE.CatmullRomCurve3(p.pts.map(([x, z]) => V(x, 0, z)), false, 'catmullrom', 0.2);
    const len = curve.getLength(), n = Math.ceil(len / 0.8), base0 = pos.length / 3, cols = 4;
    for (let i = 0; i <= n; i++) {
      const c = curve.getPointAt(i / n), t = curve.getTangentAt(i / n);
      for (let j = 0; j <= cols; j++) {
        const s = (j / cols - 0.5) * p.w * (0.97 + 0.05 * noise2(i * 0.4, k * 7));
        const x = c.x - t.z * s, z = c.z + t.x * s;
        pos.push(x, height(x, z) + 0.035 + (paths.length - k) * 0.003, z);
        uv.push(s / 3.2, (i / n) * len / 3.2);
        if (i < n && j < cols) { const a = base0 + i * (cols + 1) + j, b = a + cols + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const r = rng(17);
  const map = canvasTexture(512, 512, (c) => {
    c.fillStyle = '#b5a68f'; c.fillRect(0, 0, 512, 512);
    const n = 6, s = 512 / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const tone = ['#d9d0c0', '#cfc5b4', '#e2dacb', '#c8bfb0', '#d6c9b6'][Math.floor(r() * 5)];
      const ox = (y % 2) * s * 0.5, g2 = 3 + r() * 2;
      for (const wrap of [0, -512]) {
        c.fillStyle = tone;
        c.beginPath();
        c.roundRect(x * s + ox + g2 + wrap, y * s + g2, s - g2 * 2, s - g2 * 2, 10 + r() * 8);
        c.fill();
      }
    }
    for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '90,75,60' : '255,255,255'},.10)`; c.fillRect(r() * 512, r() * 512, 3, 3); }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.receiveShadow = true;
  return m;
}

interface SkyUniforms { top: THREE.Color; mid: THREE.Color; low: THREE.Color; sun: THREE.Color; dir: { value: THREE.Vector3 }; night: { value: number } }

function waterMaterial(sky: SkyUniforms, deep: string, alpha: number) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTop: { value: sky.top }, uMid: { value: sky.mid }, uLow: { value: sky.low }, uSun: { value: sky.sun }, uDir: sky.dir, uNight: sky.night, uTime: shared.time, uDeep: { value: new THREE.Color(deep) }, uAlpha: { value: alpha } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vW; uniform vec3 uTop,uMid,uLow,uSun,uDir,uDeep; uniform float uTime,uNight,uAlpha;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec3 v=normalize(cameraPosition-vW);
        vec2 p=vW.xz;
        float a=n(p*.9+vec2(uTime*.22,uTime*.1)), b=n(p*1.7-vec2(uTime*.16,-uTime*.2));
        vec3 nn=normalize(vec3((a-.5)*.35,1.,(b-.5)*.35));
        float fr=pow(1.-max(dot(v,nn),0.),2.2);
        vec3 c=mix(uDeep*mix(1.,.35,uNight),mix(uMid,uTop,.35),clamp(.25+fr*.9,0.,1.));
        float line=smoothstep(.03,.0,abs(a*b-.27))*.26;
        c=mix(c,mix(vec3(1.),uLow,.4),line*(1.-uNight*.6));
        float g=pow(max(dot(reflect(-v,nn),normalize(uDir)),0.),90.);
        c+=uSun*g*.8;
        gl_FragColor=vec4(c,clamp(uAlpha+fr*.35+line*.4,0.,1.));
        #include <colorspace_fragment>
      }`,
  });
}

export function water(sky: SkyUniforms): THREE.Group {
  const g = new THREE.Group();
  const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), waterMaterial(sky, '#2f7f86', 0.5));
  pond.scale.set(POND.rx * 1.05, 1, POND.rz * 1.05);
  pond.position.set(POND.x, POND.level, POND.z);
  g.add(pond);
  const paddy = waterMaterial(sky, '#7b8f6a', 0.55);
  for (const p of PADDIES) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(p.x1 - p.x0, p.z1 - p.z0).rotateX(-Math.PI / 2), paddy);
    m.position.set((p.x0 + p.x1) / 2, 0.08, (p.z0 + p.z1) / 2);
    g.add(m);
  }
  return g;
}

/** Cánh hoa rơi quanh người chơi, tính hoàn toàn trên GPU. */
export class Petals {
  readonly mesh: THREE.Mesh;
  private center = { value: new THREE.Vector3() };
  private amount = { value: 1 };

  constructor(count: number) {
    const base = new THREE.PlaneGeometry(0.12, 0.12);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.attributes.position = base.attributes.position;
    g.instanceCount = count;
    const r = rng(99), seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = r();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true,
      uniforms: { uTime: shared.time, uCenter: this.center, uAmount: this.amount, uGlow: shared.glow },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform float uTime,uAmount; uniform vec3 uCenter; varying float vShade; varying float vA; varying vec2 vQ;
        void main(){ vQ=position.xy/.06;
          vec3 box=vec3(46.,13.,46.);
          vec3 o=aSeed.xyz*box+vec3(uTime*(.5+aSeed.w*.5),-uTime*(.55+aSeed.w*.45),uTime*.28);
          o.x+=sin(uTime*.9+aSeed.w*40.)*.7; o.z+=cos(uTime*.7+aSeed.w*30.)*.6;
          vec3 q=mod(o-uCenter,box)-box*.5; q.y+=box.y*.5-1.;
          float s=uTime*(1.2+aSeed.w*2.)+aSeed.x*30.;
          vec3 p=position; float a=s,b=s*.7;
          p.yz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.yz; p.xy=mat2(cos(b),-sin(b),sin(b),cos(b))*p.xy;
          vShade=.88+.12*sin(s); vA=step(aSeed.w,uAmount)*step(1.8,distance(cameraPosition,uCenter+q));
          gl_Position=projectionMatrix*viewMatrix*vec4(uCenter+q+p,1.);
        }`,
      fragmentShader: 'varying float vShade,vA; varying vec2 vQ; uniform float uGlow; void main(){ float d=length(vec2(vQ.x*1.55*(1.+.25*vQ.y),vQ.y))+.22*smoothstep(.45,1.,vQ.y)*smoothstep(.35,.0,abs(vQ.x)); if(vA<.5||d>.96) discard; gl_FragColor=vec4(vec3(1.,.70,.79)*vShade*(1.-uGlow*.35),.95);\n#include <colorspace_fragment>\n}',
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
  }
  update(p: THREE.Vector3, amount: number) { this.center.value.copy(p); this.amount.value = amount; }
}

export const plateauY = PLATEAU;
