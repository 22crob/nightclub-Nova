// The armor sets on their stands, and the materials they are made of. Front faces +z, about 3 units tall.
import * as THREE from 'three';
import { Bucket, rnd } from './build.js';
import { moving } from './motion.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z), up = V(0, 1, 0);
const DARK = 0x4a2e20, WOOD = 0x8a5233, IRON = 0x3d3f4c, BONE = 0xe6d9ba, GOLD = 0xe0a040;
const euler = (x, y, z) => new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
function limb(b, p, q, r0, r1, color, sides = 7) {
  const a = V(...p), d = V(...q).sub(a);
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize()));
  const m = a.addScaledVector(d, 0.5);
  b.cyl(r1, r0, d.length() * 1.05, color, m.x, m.y, m.z, sides, e.x, e.y, e.z);
}
function horn(b, pts, r, color, tip = 0.01, sides = 7) {
  const k = (j) => r + (tip - r) * (j / (pts.length - 1));
  for (let i = 0; i < pts.length - 1; i++) limb(b, pts[i], pts[i + 1], k(i), k(i + 1), color, sides);
}
const curve = (pts, n) => new THREE.CatmullRomCurve3(pts.map((p) => V(...p))).getPoints(n).map((p) => p.toArray());
const ball = (b, rx, ry, rz, color, x, y, z, d = 1) => b.add(new THREE.IcosahedronGeometry(1, d).scale(rx, ry, rz), color, x, y, z);
const lathe = (pts, n = 12) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), n);
const shape = (pts, depth) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth, bevelEnabled: false });
// A flat outline with a raised middle, like a cut gem: scales, leaves and bark.
function plate(pts, h) {
  const v = [];
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; v.push(0, 0, h, ...p, 0, ...q, 0, 0, 0, -h * 0.3, ...q, 0, ...p, 0); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
const SCALE = plate([[0, -1], [0.55, -0.35], [0.6, 0.35], [0, 0.6], [-0.6, 0.35], [-0.55, -0.35]], 0.32);
const LEAF = plate([[0, -1], [0.34, -0.45], [0.4, 0.05], [0.16, 0.5], [0, 0.62], [-0.16, 0.5], [-0.4, 0.05], [-0.34, -0.45]], 0.14);
// Lay a plate against a surface facing n, its tip away from `top` and lifted by lean.
function lay(b, geo, size, color, p, n, lean = 0.3, top = up, twist = 0) {
  const z = n.clone().normalize(), y = top.clone().addScaledVector(z, -top.dot(z)).normalize();
  const y2 = y.clone().multiplyScalar(Math.cos(lean)).addScaledVector(z, -Math.sin(lean)), z2 = z.clone().multiplyScalar(Math.cos(lean)).addScaledVector(y, Math.sin(lean));
  if (twist) y2.applyAxisAngle(z2, twist);
  const e = euler(y2.clone().cross(z2), y2, z2);
  b.add(geo.clone().scale(size, size, size), color, p.x, p.y, p.z, e.x, e.y, e.z, 0.07);
}
// Rows of plates round a body, lowest first so the upper ones overlap.
function shingles(b, geo, { y0, y1, rows, r, size, color, lean = 0.32, flat = 0.8, skip, x = 0, z = 0, count }) {
  for (let j = 0; j < rows; j++) {
    const k = rows > 1 ? j / (rows - 1) : 0, y = y0 + (y1 - y0) * k, R = r(k), s = typeof size === 'function' ? size(k) : size;
    const n = count ?? Math.max(6, Math.round((2 * PI * R) / (s * 0.98)));
    for (let i = 0; i < n; i++) {
      const a = ((i + (j % 2) / 2) / n) * 2 * PI;
      if (skip?.(Math.atan2(Math.sin(a), Math.cos(a)), k)) continue;
      lay(b, geo, s, color(k, i), V(x + Math.sin(a) * R, y, z + Math.cos(a) * R * flat), V(Math.sin(a) * flat, 0, Math.cos(a)), lean);
    }
  }
}
// A dome of plates flowing outward from the neck: a shoulder.
function shoulder(b, geo, s, { c, r, size, color, rings = 3 }) {
  const out = V(s, 0.35, 0).normalize(), side = V(0, 0, 1), fore = out.clone().cross(side).normalize();
  for (let j = 0; j < rings; j++) {
    const e = 1.45 - (j / (rings - 1)) * 1.35, n = 7 + (rings - 1 - j) * 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n + (j % 2) / (2 * n)) * 2 * PI;
      const d = out.clone().multiplyScalar(Math.cos(e)).addScaledVector(side, Math.sin(e) * Math.cos(a)).addScaledVector(fore, Math.sin(e) * Math.sin(a));
      lay(b, geo, size, color(1 - j / (rings - 1), i), V(...c).addScaledVector(d, r), d, 0.3, out.clone().multiplyScalar(-1));
    }
  }
}
const mat = (o) => new THREE.MeshStandardMaterial({ roughness: 0.5, flatShading: true, ...o });
const glow = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });
const mixer = (...c) => (k) => { const t = Math.max(0, Math.min(0.999, k)) * (c.length - 1), i = Math.floor(t); return new THREE.Color(c[i]).lerp(new THREE.Color(c[i + 1]), t - i); };
function stand(b, wood = DARK, trim = WOOD) {
  b.cyl(0.66, 0.74, 0.16, wood, 0, 0.08, 0, 10);
  b.cyl(0.58, 0.6, 0.08, trim, 0, 0.2, 0, 10);
}

// ---- a watcher's eye, looking along +z ----
const IRIS = glow(0.62, 0.05, 1.5), PUPIL = new THREE.MeshBasicMaterial({ color: 0x12061c }), SHINE = glow(2, 1.9, 2.2);
function eye(g, x, y, z, r, turn = 0, tilt = 0, lid = 0x3c1c5c) {
  const o = new THREE.Group(), b = new Bucket(mat({ vertexColors: true, roughness: 0.3, flatShading: false }));
  b.add(new THREE.SphereGeometry(r, 18, 12), 0xe9dff2, 0, 0, 0, 0, 0, 0, 0);
  b.build(o);
  const disc = (m, R, k, sx = 1) => { const q = new THREE.Mesh(new THREE.SphereGeometry(r * k, 20, 8, 0, 2 * PI, 0, Math.asin(R)).rotateX(PI / 2).scale(sx, 1, 1), m); o.add(q); };
  disc(IRIS, 0.62, 1.015); disc(PUPIL, 0.5, 1.035, 0.38);
  const s = new THREE.Mesh(new THREE.SphereGeometry(r * 0.11, 8, 6), SHINE); s.position.set(r * 0.3, r * 0.38, r * 0.88); o.add(s);
  if (lid !== null) {
    const l = new Bucket(mat({ vertexColors: true }));
    const half = new THREE.SphereGeometry(r * 1.13, 14, 6, 0, 2 * PI, 0, PI * 0.36);
    l.add(half, lid, 0, 0, 0, -0.35); l.add(half, lid, 0, 0, 0, PI + 0.3);
    l.build(o);
  }
  o.position.set(x, y, z); o.rotation.set(tilt, turn, 0);
  g.add(o);
  // it looks about, each in its own time
  const p = x * 5 + y * 3;
  o.userData.tick = (t) => { o.rotation.y = turn + Math.max(-1, Math.min(1, Math.sin(t * 0.6 + p) * 2.5)) * 0.32; if (r > 0.18) o.position.y = y + Math.sin(t * 1.4) * 0.05; };
  moving.add(o);
  return o;
}
// A strip of ghost silk along a path, `wide` across.
const SILK = new THREE.MeshStandardMaterial({ color: 0xb9a4f5, emissive: 0x7a4dff, emissiveIntensity: 0.4, transparent: true, opacity: 0.5, side: THREE.DoubleSide, roughness: 0.4, depthWrite: false });
function ribbon(g, pts, wide, across) {
  const p = new THREE.CatmullRomCurve3(pts.map((q) => V(...q))).getPoints(20), v = [], idx = [], a = V(...across).normalize();
  p.forEach((q, i) => {
    const k = i / 20, w = wide * (0.75 + 0.25 * Math.sin(k * 9)) * (k > 0.8 ? 1 - (k - 0.8) * 3.6 : 1) / 2;
    v.push(...q.clone().addScaledVector(a, -w).toArray(), ...q.clone().addScaledVector(a, w).toArray());
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, SILK));
}

export const SUITS = {
  // ---- Red Dragonscale: scales, a horned dragon helm, folded wings, straps of heartroot ----
  dragonscale(g) {
    const b = new Bucket(), s = new Bucket(mat({ vertexColors: true, roughness: 0.34 })), hot = new Bucket(glow(3, 0.85, 0.15));
    const red = mixer(0x560a16, 0x9a1420, 0xc92a22), UNDER = 0x3a0d14;
    stand(b, 0x2c2024, IRON);
    for (const k of [-1, 1]) {
      // clawed boots, greaves, thighs
      b.box(0.27, 0.15, 0.4, UNDER, k * 0.21, 0.32, 0.08);
      for (const c of [-0.09, 0, 0.09]) horn(b, [[k * 0.21 + c, 0.32, 0.24], [k * 0.21 + c, 0.34, 0.36], [k * 0.21 + c, 0.25, 0.44]], 0.05, BONE);
      limb(b, [k * 0.21, 0.36, 0], [k * 0.21, 0.95, 0], 0.12, 0.15, UNDER);
      limb(b, [k * 0.21, 0.95, 0], [k * 0.17, 1.42, 0], 0.15, 0.18, UNDER);
      shingles(s, SCALE, { y0: 0.45, y1: 0.86, rows: 4, r: (q) => 0.14 + q * 0.03, size: 0.125, color: red, flat: 1, x: k * 0.21, count: 7 });
      ball(s, 0.13, 0.14, 0.12, 0xc4262a, k * 0.21, 0.98, 0.1);
      horn(b, [[k * 0.21, 1, 0.18], [k * 0.21, 1.08, 0.28], [k * 0.21, 1.2, 0.3]], 0.05, BONE);
      shingles(s, SCALE, { y0: 1.1, y1: 1.38, rows: 3, r: (q) => 0.17 + q * 0.03, size: 0.14, color: red, flat: 1, x: k * 0.2, count: 8 });
      // arms, held a little forward, ending in claws
      limb(b, [k * 0.5, 2.05, 0], [k * 0.64, 1.66, 0.08], 0.13, 0.11, UNDER);
      limb(b, [k * 0.64, 1.66, 0.08], [k * 0.6, 1.32, 0.34], 0.12, 0.1, UNDER);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
        const t = i / 3.4, a = (j / 5) * 2 * PI + i * 0.6, c = V(k * 0.6, 1.34, 0.32).lerp(V(k * 0.65, 1.7, 0.06), t), d = V(Math.cos(a), 0, Math.sin(a));
        lay(s, SCALE, 0.12, red(0.3 + t * 0.6), c.addScaledVector(d, 0.11 + t * 0.02), d, 0.35, V(0, 1, -0.7).normalize());
      }
      ball(b, 0.1, 0.1, 0.11, UNDER, k * 0.6, 1.28, 0.38);
      for (const c of [-0.06, 0, 0.06]) horn(b, [[k * 0.6 + c, 1.27, 0.43], [k * 0.6 + c * 1.3, 1.2, 0.53], [k * 0.6 + c * 1.2, 1.1, 0.54]], 0.035, BONE);
      // shoulders with horns
      ball(b, 0.25, 0.22, 0.27, UNDER, k * 0.5, 2.14, 0);
      shoulder(s, SCALE, k, { c: [k * 0.5, 2.12, 0], r: 0.25, size: 0.21, color: (q) => red(0.25 + q * 0.75), rings: 4 });
      horn(b, [[k * 0.56, 2.3, 0.02], [k * 0.72, 2.46, 0.02], [k * 0.82, 2.66, -0.06]], 0.09, 0x2a1a1e);
      horn(b, [[k * 0.68, 2.2, 0.08], [k * 0.86, 2.28, 0.1], [k * 0.98, 2.42, 0.06]], 0.065, 0x2a1a1e);
      // folded wings
      const w = [[0, 0.1], [0.34, 0.5], [0.66, 0.34], [0.8, -0.2], [0.66, -0.36], [0.72, -0.86], [0.5, -0.92], [0.46, -1.45], [0.24, -1.3], [0, -1.55]].map(([x, y]) => [x * k, y]);
      s.add(shape(k > 0 ? [...w].reverse() : w, 0.03), 0x7a1420, 0, 2.14, -0.36, 0, k * 0.22, 0);
      const at = (x, y) => [k * x * 0.976, 2.14 + y, -0.385 - x * 0.218]; // bones fan out from the wrist
      horn(b, [at(0.05, 0), at(0.2, 0.2), at(0.34, 0.5)], 0.055, 0x3d0f17, 0.05);
      for (const [x, y] of [[0.66, 0.34], [0.8, -0.2], [0.72, -0.86], [0.46, -1.45], [0.06, -1.5]]) horn(b, [at(0.34, 0.5), at(0.34 + (x - 0.34) * 0.62, 0.5 + (y - 0.5) * 0.45), at(x, y)], 0.045, 0x3d0f17, 0.014);
      horn(b, [[k * 0.34, 2.62, -0.42], [k * 0.38, 2.8, -0.44], [k * 0.34, 2.92, -0.4]], 0.05, BONE);
      // face of the helm: brow, eye, cheek, horn
      s.box(0.17, 0.07, 0.2, 0x8a1520, k * 0.15, 2.66, 0.24, 0.2, k * 0.35, k * 0.38);
      hot.add(new THREE.SphereGeometry(0.05, 8, 6).scale(1.3, 0.6, 0.7), 0xffffff, k * 0.165, 2.595, 0.265, 0, k * 0.5, k * 0.35);
      horn(b, curve([[k * 0.17, 2.74, 0], [k * 0.34, 2.9, -0.1], [k * 0.44, 3.12, -0.3], [k * 0.37, 3.36, -0.54]], 7), 0.095, 0x2a1a1e);
      horn(b, [[k * 0.25, 2.52, 0], [k * 0.42, 2.56, -0.12], [k * 0.5, 2.66, -0.28]], 0.055, 0x2a1a1e);
      for (let i = 0; i < 3; i++) lay(s, SCALE, 0.13, red(0.5 + i * 0.2), V(k * 0.25, 2.42 + i * 0.1, -0.02 + (i % 2) * 0.1), V(k, 0, 0.2), 0.3);
      for (let i = 0; i < 3; i++) horn(b, [[k * (0.12 - i * 0.02), 2.43, 0.34 + i * 0.09], [k * (0.12 - i * 0.02), 2.34, 0.35 + i * 0.09]], 0.026, BONE, 0.004, 5);
    }
    // body
    const body = (k) => 0.33 + Math.sin(k * 2.4) * 0.1;
    b.add(lathe([[0, 0], [0.33, 0], [0.31, 0.25], [0.4, 0.65], [0.36, 0.92], [0.17, 1.02], [0, 1.02]], 12).scale(1, 1, 0.8), UNDER, 0, 1.34, 0);
    shingles(s, SCALE, { y0: 1.28, y1: 1.42, rows: 2, r: (k) => 0.39 - k * 0.03, size: 0.2, color: (k) => red(k * 0.4), lean: 0.4 });
    shingles(s, SCALE, { y0: 1.52, y1: 2.24, rows: 7, r: body, size: 0.155, color: (k) => red(0.3 + k * 0.75), skip: (a) => Math.abs(a) < 0.42 });
    // the pale belly plates of a dragon, with an ember set in them
    for (let i = 0; i < 6; i++) s.box(0.31 - Math.abs(i - 3.5) * 0.02, 0.13, 0.09, i % 2 ? 0xe2a552 : 0xd4933f, 0, 1.55 + i * 0.115, 0.27 + Math.sin(i * 0.5) * 0.075, -0.18);
    hot.add(new THREE.OctahedronGeometry(0.085).scale(1, 1.35, 0.6), 0xffffff, 0, 2, 0.42);
    b.add(new THREE.TorusGeometry(0.11, 0.028, 5, 10).scale(1, 1.3, 1), 0x2a1a1e, 0, 2, 0.4);
    // heartroot belt and straps
    for (const o of [0, PI]) {
      const q = []; for (let i = 0; i <= 26; i++) { const a = (i / 26) * 2 * PI, t = a * 5 + o; q.push([Math.sin(a) * (0.37 + Math.cos(t) * 0.025), 1.5 + Math.sin(t) * 0.035, Math.cos(a) * (0.31 + Math.cos(t) * 0.025)]); }
      horn(b, q, 0.034, o ? 0x8a4a2a : 0xa86236, 0.034, 5);
    }
    for (const k of [-1, 1]) horn(b, curve([[k * 0.36, 1.52, 0.2], [k * 0.24, 1.8, 0.37], [k * 0.25, 2.1, 0.33], [k * 0.3, 2.3, 0.08]], 8), 0.032, 0xa86236, 0.026, 5);
    // neck and helm
    b.cyl(0.17, 0.2, 0.2, UNDER, 0, 2.34, 0, 9);
    ball(s, 0.27, 0.28, 0.29, 0xb01c26, 0, 2.56, -0.02, 1);
    s.add(new THREE.CylinderGeometry(0.1, 0.23, 0.42, 5).rotateY(PI / 5).scale(1, 1, 0.62), 0xc9282a, 0, 2.52, 0.38, PI / 2 + 0.12);
    s.add(new THREE.CylinderGeometry(0.07, 0.18, 0.34, 5).scale(1, 1, 0.4), 0x7a1420, 0, 2.33, 0.3, PI / 2 + 0.2);
    b.box(0.26, 0.1, 0.24, 0x140a0e, 0, 2.415, 0.24);
    for (const k of [-1, 1]) horn(b, [[k * 0.05, 2.56, 0.55], [k * 0.06, 2.63, 0.54]], 0.03, 0x2a1a1e, 0.01, 5);
    for (let i = 0; i < 5; i++) horn(b, [[0, 2.72 + Math.sin(i * 0.8) * 0.1, 0.26 - i * 0.13], [0, 2.93 + Math.sin(i * 0.8) * 0.12 - i * 0.03, 0.14 - i * 0.16]], 0.055, 0x2a1a1e, 0.008, 5);
    for (const x of [b, s, hot]) x.build(g);
  },

  // ---- Rootbound: bark plates and living heartroot over moss cloth, antlers and leaves ----
  rootbound(g) {
    const b = new Bucket(), gl = new Bucket(glow(1.7, 2.3, 0.5)), heart = new Bucket(glow(2.9, 1.25, 0.25));
    const leaf = mixer(0x2f5a2a, 0x4f8a35, 0x86b548), bark = [0x6b4a33, 0x7d583c, 0x5a3c2a], MOSS = 0x56762f, CLOTH = 0x3b5230, ROOT = 0xa4673b;
    b.cyl(0.7, 0.78, 0.18, 0x5a3c2a, 0, 0.09, 0, 9); b.cyl(0.64, 0.64, 0.06, 0xb98a5a, 0, 0.19, 0, 9);
    for (let i = 0; i < 9; i++) { const a = i * 0.7; ball(b, rnd(0.08, 0.16), 0.06, rnd(0.08, 0.16), i % 2 ? MOSS : 0x6f9440, Math.sin(a) * 0.56, 0.22, Math.cos(a) * 0.56); }
    const wind = (p, q, r0, r1, turns, thick, color, start = 0) => { // a root winding round a limb
      const A = V(...p), B = V(...q), d = B.clone().sub(A).normalize(), u = d.clone().cross(V(0.3, 0.2, 1)).normalize(), w = d.clone().cross(u), pts = [];
      for (let i = 0; i <= turns * 9; i++) { const t = i / (turns * 9), a = start + t * turns * 2 * PI, r = r0 + (r1 - r0) * t; pts.push(A.clone().lerp(B, t).addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r).toArray()); }
      horn(b, pts, thick, color, thick * 0.6, 5);
    };
    for (const k of [-1, 1]) {
      // boots growing out of the stump, wrapped legs
      b.box(0.26, 0.17, 0.42, 0x5a3c2a, k * 0.2, 0.31, 0.07);
      for (const a of [-0.5, 0.1, 0.7]) horn(b, [[k * 0.2, 0.36, 0.08], [k * 0.2 + Math.sin(a) * 0.2, 0.3, 0.3], [k * 0.2 + Math.sin(a) * 0.34, 0.21, 0.44]], 0.05, ROOT, 0.015, 5);
      limb(b, [k * 0.2, 0.36, 0], [k * 0.17, 1.4, 0], 0.12, 0.17, CLOTH);
      wind([k * 0.2, 0.4, 0], [k * 0.18, 1.3, 0], 0.13, 0.18, 3, 0.036, ROOT, k);
      for (const [x, y] of [[-0.05, 0.72], [0.06, 0.62]]) lay(b, SCALE, 0.24, bark[1], V(k * 0.2 + x, y, 0.15), V(x * 3, 0, 1), 0.1, V(0, -1, 0));
      // arms
      limb(b, [k * 0.46, 2.08, 0], [k * 0.64, 1.64, 0.08], 0.13, 0.11, CLOTH);
      limb(b, [k * 0.64, 1.64, 0.08], [k * 0.58, 1.34, 0.36], 0.11, 0.09, CLOTH);
      wind([k * 0.5, 1.98, 0.02], [k * 0.64, 1.64, 0.08], 0.13, 0.13, 1.5, 0.032, ROOT);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * 2 * PI, d = V(Math.cos(a), 0.2 * Math.sin(a), Math.sin(a) * 0.9); lay(b, SCALE, 0.19, bark[i % 3], V(k * 0.61, 1.5, 0.21).addScaledVector(d, 0.1), d, 0.16, V(0, -1, 0.9).normalize()); }
      wind([k * 0.63, 1.58, 0.14], [k * 0.58, 1.36, 0.34], 0.15, 0.13, 1.4, 0.026, 0xc98a4e);
      ball(b, 0.09, 0.09, 0.1, 0x5a3c2a, k * 0.57, 1.3, 0.4);
      for (let i = 0; i < 4; i++) horn(b, [[k * 0.57 + (i - 1.5) * 0.04, 1.28, 0.44], [k * 0.57 + (i - 1.5) * 0.06, 1.19, 0.52], [k * 0.57 + (i - 1.5) * 0.05, 1.1, 0.5]], 0.024, ROOT, 0.01, 5);
      // shoulders: layers of leaves over bark, a shelf of moss and mushrooms
      ball(b, 0.27, 0.22, 0.28, bark[0], k * 0.48, 2.12, 0);
      shoulder(b, LEAF, k, { c: [k * 0.46, 2.06, 0], r: 0.27, size: 0.27, color: (q, i) => leaf(0.15 + q * 0.5 + (i % 3) * 0.14), rings: 3 });
      for (let i = 0; i < 5; i++) ball(b, 0.1, 0.07, 0.1, i % 2 ? MOSS : 0x79a044, k * (0.34 + i * 0.07), 2.36 - i * 0.022, (i % 2 ? 0.1 : -0.09));
      for (const [x, z, h, r] of [[0.46, 0.08, 0.17, 0.1], [0.58, -0.06, 0.12, 0.075], [0.38, -0.1, 0.11, 0.06]]) {
        b.cyl(0.025, 0.035, h, 0xe9dcc0, k * x, 2.36 + h / 2, z, 6);
        b.add(new THREE.SphereGeometry(r, 9, 4, 0, 2 * PI, 0, PI / 2), 0xc4502e, k * x, 2.35 + h, z);
        for (const q of [-0.5, 0.6]) ball(b, r * 0.16, r * 0.12, r * 0.16, 0xf6ead0, k * x + q * r * 0.7, 2.35 + h + r * 0.78, z + r * 0.3);
      }
      // antlers of living branch
      horn(b, curve([[k * 0.13, 2.84, -0.02], [k * 0.3, 3.02, -0.06], [k * 0.42, 3.24, -0.06], [k * 0.4, 3.5, 0]], 7), 0.06, 0x8a6242, 0.02, 6);
      for (const [p, q] of [[[0.28, 3, -0.06], [0.52, 3.08, 0.04]], [[0.41, 3.2, -0.06], [0.62, 3.34, -0.04]], [[0.42, 3.3, -0.05], [0.28, 3.46, 0.02]]]) {
        horn(b, [[k * p[0], p[1], p[2]], [k * q[0], q[1], q[2]]], 0.035, 0x8a6242, 0.014, 5);
        for (const t of [-1, 0, 1]) { const a = Math.atan2(q[1] - p[1], k * (q[0] - p[0])) + t * 0.95, d = V(Math.cos(a), Math.sin(a), 0); lay(b, LEAF, 0.1, leaf(0.55 + t * 0.2), V(k * q[0], q[1], q[2] + t * 0.01).addScaledVector(d, 0.06), V(0, 0.25, 1), 0.1, d.multiplyScalar(-1)); }
      }
      gl.add(new THREE.SphereGeometry(0.046, 7, 5).scale(1.35, 0.7, 1), 0xffffff, k * 0.1, 2.575, 0.222);
    }
    // body: cloth, bark ribs, a glowing heart held by roots
    b.add(lathe([[0, 0], [0.34, 0], [0.3, 0.25], [0.38, 0.65], [0.34, 0.9], [0.17, 1.02], [0, 1.02]], 12).scale(1, 1, 0.8), CLOTH, 0, 1.34, 0);
    for (let i = 0; i < 9; i++) { const a = -1.5 + i * 0.375; if (Math.abs(a) < 0.1) continue; lay(b, SCALE, 0.34, bark[i % 3], V(Math.sin(a) * 0.37, 1.9 + (i % 2) * 0.05, Math.cos(a) * 0.29), V(Math.sin(a), 0, Math.cos(a)), 0.06, V(0, i % 2 ? 1 : -1, 0)); }
    for (let i = 0; i < 7; i++) { const a = PI + (i - 3) * 0.42; lay(b, SCALE, 0.36, bark[i % 3], V(Math.sin(a) * 0.36, 1.88, Math.cos(a) * 0.28), V(Math.sin(a), 0, Math.cos(a)), 0.08); }
    heart.add(new THREE.IcosahedronGeometry(0.105, 0).scale(1, 1.25, 0.75), 0xffffff, 0, 1.95, 0.36);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 2 * PI + 0.2, x = Math.cos(a), y = Math.sin(a), w = (i % 2 ? 0.09 : -0.09), f = (X) => 0.33 - X * X * 0.5;
      horn(b, [[x * 0.06, 1.95 + y * 0.08, 0.41], [x * 0.15 + w * y * 0.4, 1.95 + y * 0.19, 0.42], [x * 0.27 - w * y, 1.95 + y * 0.31, f(x * 0.27) + 0.05], [x * 0.38, 1.95 + y * 0.35, f(x * 0.38)]], 0.036, i % 2 ? ROOT : 0xc07c48, 0.014, 5);
    }
    // a skirt of leaves, a belt of plaited root
    shingles(b, LEAF, { y0: 1.04, y1: 1.42, rows: 4, r: (k) => 0.47 - k * 0.11, size: 0.27, color: (k, i) => leaf(k * 0.55 + ((i * 7) % 5) * 0.09), lean: 0.3, flat: 0.85 });
    for (const o of [0, 2, 4]) { const q = []; for (let i = 0; i <= 30; i++) { const a = (i / 30) * 2 * PI, t = a * 6 + o; q.push([Math.sin(a) * (0.36 + Math.cos(t) * 0.03), 1.5 + Math.sin(t) * 0.05, Math.cos(a) * (0.3 + Math.cos(t) * 0.03)]); } horn(b, q, 0.032, [ROOT, 0x8a5230, 0xc98a4e][o / 2], 0.032, 5); }
    // cloak of leaves
    for (let j = 0; j < 8; j++) for (let i = 0; i < 7; i++) { const x = (i - 3 + (j % 2) / 2) * (0.145 - j * 0.006); lay(b, LEAF, 0.25, leaf(0.05 + j * 0.05 + ((i * 3 + j) % 4) * 0.14), V(x, 0.62 + j * 0.215, -0.58 + j * 0.033 + x * x * 0.5), V(x * 0.9, 0, -1), 0.22); }
    // hood of leaves round a mask of pale bark
    b.cyl(0.16, 0.2, 0.2, CLOTH, 0, 2.34, 0, 9);
    ball(b, 0.27, 0.3, 0.27, 0x2f4526, 0, 2.58, -0.03);
    b.add(plate([[0, -0.3], [0.13, -0.16], [0.2, 0.1], [0.13, 0.24], [0, 0.28], [-0.13, 0.24], [-0.2, 0.1], [-0.13, -0.16]], 0.1), 0x8a6444, 0, 2.54, 0.2, -0.05);
    for (const k of [-1, 1]) horn(b, [[k * 0.02, 2.5, 0.3], [k * 0.07, 2.66, 0.28], [k * 0.17, 2.74, 0.19]], 0.03, 0x5a3c2a, 0.012, 5);
    for (const k of [-1, 1]) b.box(0.13, 0.065, 0.05, 0x1d140d, k * 0.1, 2.575, 0.222, 0, k * 0.35, k * 0.28);
    for (const x of [-0.05, 0, 0.05]) b.box(0.014, 0.11, 0.02, 0x3a2519, x, 2.37, 0.245 - Math.abs(x) * 0.4, 0.3);
    shingles(b, LEAF, { y0: 2.42, y1: 2.76, rows: 4, r: (k) => 0.3 - k * k * 0.1, size: 0.2, color: (k, i) => leaf(0.3 + k * 0.45 + (i % 2) * 0.16), lean: 0.3, flat: 1, z: -0.03, skip: (a, k) => Math.abs(a) < 0.85 - k * 0.45 });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 2 * PI; lay(b, LEAF, 0.2, leaf(0.6 + (i % 3) * 0.15), V(Math.sin(a) * 0.12, 2.87, Math.cos(a) * 0.12 - 0.03), V(Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5), 0.1, V(-Math.sin(a), 0, -Math.cos(a))); }
    for (const x of [b, gl, heart]) x.build(g);
  },

  // ---- Watcher's Robe: six living eyes in violet cloth, hung with ghost silk ----
  watchrobe(g) {
    const b = new Bucket(mat({ vertexColors: true, roughness: 0.7 })), n = new Bucket(glow(0.75, 0.16, 2));
    const DEEP = 0x351753, MID = 0x56278a, LITE = 0x7a42b5, TRIM = 0xc9a24e;
    b.cyl(0.68, 0.76, 0.16, 0x2a2035, 0, 0.08, 0, 10); b.cyl(0.6, 0.62, 0.07, 0x4a3a5e, 0, 0.19, 0, 10);
    const robe = (pts, folds, deep, color, gap) => { // a skirt with folds, open in front if gap
      const geo = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 36, gap ?? 0, 2 * PI - 2 * (gap ?? 0)), p = geo.attributes.position, top = pts.at(-1)[1], low = pts[0][1];
      for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), k = 1 + Math.cos(a * folds) * deep * (top - p.getY(i)) / (top - low); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k * 0.88); }
      geo.computeVertexNormals();
      b.add(geo, color, 0, 0, 0, 0, 0, 0, 0);
    };
    b.material.side = THREE.DoubleSide;
    robe([[0.56, 0.24], [0.49, 0.6], [0.38, 1.1], [0.3, 1.5], [0.37, 1.85], [0.37, 2.1], [0.2, 2.3]], 9, 0.09, DEEP);
    robe([[0.68, 0.3], [0.58, 0.7], [0.45, 1.15], [0.36, 1.52], [0.42, 1.88], [0.42, 2.12], [0.24, 2.32]], 7, 0.1, MID, 0.42);
    // glowing runes round the hem and up the front edges
    for (let i = 0; i < 22; i++) { const a = 0.55 + (i / 21) * (2 * PI - 1.1), R = 0.628 * (1 + Math.cos(a * 7) * 0.1) + 0.012, y = 0.46; const e = euler(V(Math.cos(a), 0, -Math.sin(a)), up, V(Math.sin(a), 0, Math.cos(a))); n.add(new THREE.BoxGeometry(i % 3 ? 0.035 : 0.08, i % 2 ? 0.13 : 0.07, 0.02), 0xffffff, Math.sin(a) * R, y + (i % 3) * 0.02, Math.cos(a) * R * 0.88, e.x, e.y, e.z); }
    for (const k of [-1, 1]) {
      horn(b, curve([[k * 0.26, 0.3, 0.57], [k * 0.22, 0.7, 0.5], [k * 0.17, 1.15, 0.385], [k * 0.13, 1.5, 0.31], [k * 0.16, 1.9, 0.36], [k * 0.13, 2.2, 0.27]], 14), 0.032, TRIM, 0.026, 5);
      // wide sleeves reaching for the eye that floats between them
      const sh = [k * 0.44, 2.08, 0], cu = [k * 0.5, 1.56, 0.44];
      limb(b, sh, [k * 0.6, 1.78, 0.14], 0.16, 0.18, MID, 10); limb(b, [k * 0.6, 1.8, 0.12], cu, 0.18, 0.28, MID, 10);
      const d = V(...cu).sub(V(k * 0.6, 1.8, 0.12)).normalize(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d)), c = V(...cu).addScaledVector(d, 0.01);
      b.add(new THREE.TorusGeometry(0.275, 0.032, 6, 14), TRIM, c.x, c.y, c.z, e.x, e.y, e.z);
      b.add(new THREE.CircleGeometry(0.26, 14), 0x150820, c.x + d.x * 0.01, c.y + d.y * 0.01, c.z + d.z * 0.01, e.x, e.y, e.z, 0);
      // shoulder: a stiff collar plate with an eye in it
      b.add(new THREE.SphereGeometry(0.27, 10, 5, 0, 2 * PI, 0, PI / 2).scale(1.1, 0.8, 1), LITE, k * 0.44, 2.09, 0, 0, 0, -k * 0.35);
      b.add(new THREE.TorusGeometry(0.28, 0.03, 5, 14).scale(1.08, 1, 1), TRIM, k * 0.44, 2.09, 0, PI / 2, k * 0.35, 0);
      horn(b, [[k * 0.56, 2.2, -0.08], [k * 0.78, 2.4, -0.12], [k * 0.86, 2.66, -0.1]], 0.07, TRIM, 0.01, 6);
      eye(g, k * 0.46, 2.24, 0.16, 0.13, k * 0.25, -0.35);
      eye(g, k * 0.33, 1.02, 0.42, 0.1, k * 0.45, -0.1);
      ribbon(g, [[k * 0.3, 2.3, -0.1], [k * 0.56, 2.05, -0.36], [k * 0.72, 1.5, -0.46], [k * 0.66, 0.95, -0.56], [k * 0.86, 0.42, -0.6]], 0.34, [1, 0, k * 0.5]);
      ribbon(g, [[k * 0.5, 1.4, 0.5], [k * 0.56, 1.1, 0.56], [k * 0.52, 0.8, 0.66], [k * 0.66, 0.5, 0.64]], 0.24, [1, 0, -k * 0.4]);
      ribbon(g, [[k * 0.1, 2.3, 0.24], [k * 0.27, 2.06, 0.37], [k * 0.34, 1.86, 0.4], [k * 0.3, 1.6, 0.42], [k * 0.32, 1.34, 0.46]], 0.2, [1, 0, -k * 0.5]);
      // slivers of crystal drifting round
      for (const [x, y, z, s] of [[0.98, 1.9, 0.1, 0.09], [0.9, 1.16, 0.3, 0.07], [0.62, 2.96, -0.1, 0.07]]) n.add(new THREE.OctahedronGeometry(s).scale(0.55, 1.5, 0.55), 0xffffff, k * x, y + k * 0.07, z, 0.2, 0, k * 0.3);
    }
    ribbon(g, [[0, 2.35, -0.26], [0, 1.9, -0.5], [0.05, 1.2, -0.56], [0, 0.6, -0.7], [0.08, 0.28, -0.84]], 0.62, [1, 0, 0]);
    // belt, and the great eye held in the air
    b.add(new THREE.TorusGeometry(0.34, 0.05, 6, 20).scale(1, 0.84, 1), TRIM, 0, 1.5, 0, PI / 2);
    eye(g, 0, 1.68, 0.66, 0.19, 0, -0.1, null);
    for (const [r, t] of [[0.29, 0.5], [0.33, -0.6]]) n.add(new THREE.TorusGeometry(r, 0.011, 4, 30), 0xffffff, 0, 1.68, 0.66, PI / 2 + t, t * 0.6);
    // hood: deep, pointed, with an eye in the dark
    b.cyl(0.18, 0.24, 0.2, DEEP, 0, 2.36, 0, 10);
    b.add(new THREE.SphereGeometry(0.34, 16, 10, PI / 2 + 0.75, 2 * PI - 1.5).scale(1, 1.08, 1.02), MID, 0, 2.62, 0);
    b.add(new THREE.TorusGeometry(0.255, 0.045, 6, 18).scale(0.93, 1.16, 1), LITE, 0, 2.61, 0.235, -0.08);
    b.add(new THREE.SphereGeometry(0.27, 12, 8).scale(0.95, 1.1, 0.8), 0x150820, 0, 2.6, 0, 0, 0, 0, 0);
    horn(b, curve([[0, 2.82, -0.04], [0, 3, -0.16], [0, 3.1, -0.36], [0.03, 3.04, -0.56]], 6), 0.25, MID, 0.03, 10);
    eye(g, 0, 2.61, 0.17, 0.155, 0, 0, null);
    for (const x of [b, n]) x.build(g);
  },
};

// The materials, big enough to see.
export const PARTS = {
  dscale(g) { const s = new Bucket(mat({ vertexColors: true, roughness: 0.34 })); s.add(SCALE, 0xcf2f2a, 0, 0, 0, 0, 0, 0.25); s.add(SCALE.clone().scale(0.6, 0.6, 0.6), 0xe4573a, 0, 0.06, 0.13, 0, 0, 0.25); s.build(g); },
  heartroot(g) {
    const b = new Bucket(), h = new Bucket(glow(2.9, 1.25, 0.25));
    for (const o of [0, 2.1, 4.2]) { const q = []; for (let i = 0; i <= 16; i++) { const t = i / 16; q.push([Math.cos(o + t * 7) * (0.1 + Math.sin(t * PI) * 0.26), 0.9 - t * 1.8, Math.sin(o + t * 7) * (0.1 + Math.sin(t * PI) * 0.26)]); } horn(b, q, 0.11, [0xa4673b, 0x8a5230, 0xc98a4e][Math.round(o / 2.1)], 0.02, 6); }
    h.add(new THREE.IcosahedronGeometry(0.2, 0).scale(0.9, 1.3, 0.9), 0xffffff, 0, 0, 0); b.build(g); h.build(g);
  },
  bark(g) { const b = new Bucket(); for (let i = 0; i < 4; i++) b.box(0.36, 1.5 - (i % 2) * 0.35, 0.2, [0x6b4a33, 0x7d583c, 0x5a3c2a, 0x74503a][i], (i - 1.5) * 0.31, (i % 3) * 0.1, -Math.abs(i - 1.5) * 0.09, 0, (i - 1.5) * 0.2, 0.04 * i); for (const [x, y] of [[-0.3, 0.3], [-0.1, 0.45], [0.35, -0.3], [0.45, -0.1]]) ball(b, 0.17, 0.11, 0.1, 0x6f9440, x, y, 0.12); b.build(g); },
  eyeball(g) { eye(g, 0, 0, 0, 0.8, 0.35, -0.1); },
  silk(g) { for (const [x, w] of [[-0.4, 0.55], [0.05, 0.75], [0.45, 0.5]]) ribbon(g, [[x, 0.95, 0], [x + 0.2, 0.4, 0.25], [x - 0.15, -0.2, -0.1], [x + 0.15, -0.95, 0.2]], w, [1, 0, 0.3]); },
};
// Mark what a build made, so it is freed again with its group.
export function suit(id, g) { SUITS[id](g); g.traverse((o) => { if (o.isMesh) o.userData.own = true; }); }
export function makeMat(id) { const g = new THREE.Group(); PARTS[id](g); g.traverse((o) => { if (o.isMesh) o.userData.own = true; }); return g; }
export { glow, limb, horn, curve, plate, lay, ball, lathe, LEAF, SCALE, shingles, shoulder, mat, mixer, shape, eye, ribbon };
