// The armor sets as heroes wear them. Every piece is modelled round the character's T-pose
// (arms along x at y 1.11, head above 1.24) and hung on one bone, so it moves with the body.
// Faces stay open, so you can tell who it is.
import * as THREE from 'three';
import { moving } from './motion.js';
import { Bucket, rnd, reseed } from './build.js';
import { glow, limb, horn, curve, plate, lay, ball, lathe, LEAF, SCALE, shingles, shoulder, mat, mixer, shape, eye, ribbon } from './armor.js';
import { crust, tongue, coal, own, HEX, FIVE } from './magma.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z), BONE = 0xe6d9ba;
const SIDES = [[1, 'l'], [-1, 'r']], HY = 1.72; // HY: middle of the head
const HIDE = /Helmet|HelmetVisor|Cape|BearHat|Hat$/; // their own headgear and capes come off

// Plates round an arm, which lies along x. Tips point to the hand.
function sleeve(b, geo, k, { x0, x1, rows, r, size, color, n = 6, lean = 0.3 }) {
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const t = rows > 1 ? j / (rows - 1) : 0, a = ((i + (j % 2) / 2) / n) * 2 * PI, d = V(0, Math.cos(a), Math.sin(a));
    lay(b, geo, size, color(t, i), V(k * (x1 + (x0 - x1) * t), 1.11, 0).addScaledVector(d, r), d, lean, V(-k, 0, 0));
  }
}
// A shell round the head, open at the face. gap: half the width of the opening; brow: how low the front comes.
const dome = (r, gap, brow, low = 2.05) => [
  new THREE.SphereGeometry(r, 18, 12, PI / 2 + gap, 2 * PI - 2 * gap, 0, low),
  new THREE.SphereGeometry(r, 18, 6, 0, 2 * PI, 0, brow),
];
// Plates over that shell.
function crown(b, geo, { r, size, color, rings, gap, brow, lean = 0.25, low = 1.95 }) {
  for (let j = rings - 1; j >= 0; j--) {
    const th = 0.18 + (low - 0.18) * (j / (rings - 1)), n = Math.max(5, Math.round((2 * PI * Math.sin(th) * r) / (size * 1.0)));
    for (let i = 0; i < n; i++) {
      const a = ((i + (j % 2) / 2) / n) * 2 * PI, f = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      if (th > brow && f < gap) continue;
      const d = V(Math.sin(a) * Math.sin(th), Math.cos(th), Math.cos(a) * Math.sin(th));
      lay(b, geo, size, color(1 - j / (rings - 1), i), V(0, HY, 0).addScaledVector(d, r), d, lean, V(0, 1, 0).addScaledVector(d, 0.001).add(V(-d.x, 0, -d.z).multiplyScalar(0.3)));
    }
  }
}
// A cloak falling from the shoulders: (u -1..1, k 0..1) to a point
const fall = (u, k, w0 = 0.34, w1 = 0.52, len = 1.02) => V(u * (w0 + (w1 - w0) * k), 1.2 - k * len, -0.4 - Math.sin(k * 1.8) * 0.14 + u * u * 0.16);

const WORN = {
  dragonscale(on, at) {
    const M = { b: () => new Bucket(), s: () => new Bucket(mat({ vertexColors: true, roughness: 0.34 })), hot: () => new Bucket(glow(3, 0.85, 0.15)) };
    const red = mixer(0x6a0d18, 0xa81824, 0xd0302a), DARK = 0x2a1a1e, p = (bone) => on(bone, M);
    for (const [k, s] of SIDES) {
      shingles(p('lowerleg' + s).s, SCALE, { y0: 0.16, y1: 0.3, rows: 3, r: (q) => 0.135 + q * 0.01, size: 0.085, color: red, flat: 1, x: k * 0.17, count: 8 });
      shingles(p('upperleg' + s).s, SCALE, { y0: 0.37, y1: 0.46, rows: 2, r: () => 0.15, size: 0.1, color: red, flat: 1, x: k * 0.17, count: 8 });
      for (const c of [-0.07, 0, 0.07]) horn(p('foot' + s).b, [[k * 0.17 + c, 0.1, 0.24], [k * 0.17 + c * 1.1, 0.11, 0.33], [k * 0.17 + c * 1.1, 0.03, 0.39]], 0.036, BONE);
      lay(p('foot' + s).s, SCALE, 0.13, 0xb01c26, V(k * 0.17, 0.17, 0.15), V(0, 1, 0.6), 0.1);
      sleeve(p('upperarm' + s).s, SCALE, k, { x0: 0.3, x1: 0.42, rows: 2, r: 0.125, size: 0.1, color: (t) => red(0.4 + t * 0.5) });
      sleeve(p('lowerarm' + s).s, SCALE, k, { x0: 0.49, x1: 0.7, rows: 4, r: 0.125, size: 0.1, color: (t) => red(0.3 + t * 0.6), n: 7 });
      for (const z of [-0.07, 0, 0.07]) horn(p('hand' + s).b, [[k * 0.86, 1.19, z], [k * 0.98, 1.21, z * 1.15], [k * 1.06, 1.13, z * 1.2]], 0.032, BONE);
      // shoulders
      const c = p('chest');
      ball(c.b, 0.17, 0.15, 0.19, 0x3a0d14, k * 0.38, 1.1, 0);
      shoulder(c.s, SCALE, k, { c: [k * 0.38, 1.09, 0], r: 0.18, size: 0.155, color: (q) => red(0.25 + q * 0.75), rings: 3 });
      horn(c.b, [[k * 0.5, 1.2, 0.06], [k * 0.64, 1.28, 0.06], [k * 0.73, 1.4, 0.02]], 0.055, DARK);
      horn(c.b, [[k * 0.52, 1.14, -0.09], [k * 0.66, 1.16, -0.13], [k * 0.77, 1.24, -0.18]], 0.045, DARK);
      // folded wings
      const z = 0.62, w = [[0, 0.1], [0.34, 0.5], [0.66, 0.34], [0.8, -0.2], [0.66, -0.36], [0.72, -0.86], [0.5, -0.92], [0.46, -1.45], [0.24, -1.3], [0, -1.5]].map(([x, y]) => [x * k * z * 1.15, y * z]);
      c.s.add(shape(k > 0 ? [...w].reverse() : w, 0.025), 0x8a1824, 0, 1.12, -0.44, 0, k * 0.3, 0);
      const q = (x, y) => [k * x * z * 1.15 * 0.955, 1.12 + y * z, -0.46 - x * z * 1.15 * 0.295];
      horn(c.b, [q(0.05, 0), q(0.2, 0.2), q(0.34, 0.5)], 0.04, 0x3d0f17, 0.035);
      for (const [x, y] of [[0.66, 0.34], [0.8, -0.2], [0.72, -0.86], [0.46, -1.45], [0.06, -1.45]]) horn(c.b, [q(0.34, 0.5), q(0.34 + (x - 0.34) * 0.62, 0.5 + (y - 0.5) * 0.45), q(x, y)], 0.032, 0x3d0f17, 0.01);
      // dragon helm: their face looks out of its mouth
      const h = p('head');
      h.s.box(0.27, 0.11, 0.34, 0x8a1520, k * 0.24, 2.3, 0.42, 0.25, k * 0.35, k * 0.38);
      h.hot.add(new THREE.SphereGeometry(0.075, 8, 6).scale(1.3, 0.65, 0.7), 0xffffff, k * 0.27, 2.2, 0.545, 0, k * 0.5, k * 0.35);
      horn(h.b, curve([[k * 0.3, 2.24, 0], [k * 0.52, 2.42, -0.1], [k * 0.64, 2.68, -0.3], [k * 0.52, 2.92, -0.52]], 7), 0.13, DARK);
      horn(h.b, [[k * 0.56, 1.84, -0.05], [k * 0.78, 1.86, -0.2], [k * 0.9, 1.98, -0.38]], 0.085, DARK);
      for (let i = 0; i < 4; i++) horn(h.b, [[k * (0.37 - i * 0.085), 2.05, 0.5 + i * 0.085], [k * (0.37 - i * 0.085), 1.91, 0.53 + i * 0.085]], 0.04, BONE, 0.005, 5);
      for (let i = 0; i < 3; i++) horn(h.b, [[k * (0.5 - i * 0.09), 1.34 - i * 0.06, 0.28 + i * 0.1], [k * (0.5 - i * 0.09), 1.46 - i * 0.06, 0.32 + i * 0.1]], 0.036, BONE, 0.005, 5);
    }
    const c = p('chest'), h = p('head'), hip = p('hips');
    horn(h.s, curve([[0.56, 1.62, 0.02], [0.52, 1.36, 0.24], [0.36, 1.21, 0.48], [0, 1.17, 0.6], [-0.36, 1.21, 0.48], [-0.52, 1.36, 0.24], [-0.56, 1.62, 0.02]], 16), 0.065, 0xa81824, 0.065, 6); // lower jaw
    shingles(c.s, SCALE, { y0: 0.76, y1: 1.18, rows: 5, r: (k) => 0.42 - k * 0.05, size: 0.125, color: (k) => red(0.3 + k * 0.7), flat: 0.95, skip: (a) => Math.abs(a) < 0.42 });
    shingles(hip.s, SCALE, { y0: 0.45, y1: 0.58, rows: 2, r: (k) => 0.44 - k * 0.02, size: 0.16, color: (k) => red(k * 0.5), flat: 0.95, lean: 0.4 });
    for (let i = 0; i < 4; i++) c.s.box(0.33 - Math.abs(i - 2) * 0.02, 0.115, 0.07, i % 2 ? 0xe2a552 : 0xd4933f, 0, 0.77 + i * 0.1, 0.405 - i * 0.008, -0.12);
    c.hot.add(new THREE.OctahedronGeometry(0.07).scale(1, 1.3, 0.6), 0xffffff, 0, 1.02, 0.46);
    c.b.add(new THREE.TorusGeometry(0.09, 0.022, 5, 10).scale(1, 1.25, 1), DARK, 0, 1.02, 0.445);
    for (const o of [0, PI]) { const q = []; for (let i = 0; i <= 26; i++) { const a = (i / 26) * 2 * PI, t = a * 5 + o; q.push([Math.sin(a) * (0.45 + Math.cos(t) * 0.02), 0.66 + Math.sin(t) * 0.03, Math.cos(a) * (0.43 + Math.cos(t) * 0.02)]); } horn(hip.b, q, 0.03, o ? 0x8a4a2a : 0xa86236, 0.03, 5); }
    for (const g of dome(0.6, 0.95, 0.95)) h.s.add(g, 0x7a1420, 0, HY, 0);
    crown(h.s, SCALE, { r: 0.6, size: 0.21, rings: 6, gap: 1.05, brow: 0.95, color: (k) => red(0.3 + k * 0.7) });
    h.s.add(new THREE.CylinderGeometry(0.17, 0.4, 0.44, 5).rotateY(PI / 5).scale(1, 1, 0.42), 0xc9282a, 0, 2.13, 0.66, PI / 2 + 0.16); // snout
    for (const k of [-1, 1]) horn(h.b, [[k * 0.09, 2.17, 0.85], [k * 0.11, 2.26, 0.83]], 0.045, DARK, 0.012, 5);
    for (let i = 0; i < 5; i++) { const a = 0.35 - i * 0.42, d = [Math.cos(a), Math.sin(a)]; horn(h.b, [[0, HY + d[0] * 0.58, d[1] * 0.58], [0, HY + d[0] * 0.8, d[1] * 0.8 - 0.1]], 0.085, DARK, 0.01, 5); }
    return { body: 0x8a4048 };
  },

  rootbound(on, at) {
    const M = { b: () => new Bucket(), gl: () => new Bucket(glow(1.7, 2.3, 0.5)), heart: () => new Bucket(glow(2.9, 1.25, 0.25)) };
    const leaf = mixer(0x2f5a2a, 0x4f8a35, 0x86b548), bark = [0x6b4a33, 0x7d583c, 0x5a3c2a], MOSS = 0x56762f, ROOT = 0xa4673b, p = (bone) => on(bone, M);
    const wind = (b, A, B, r0, r1, turns, thick, color, start = 0) => {
      A = V(...A); B = V(...B); const d = B.clone().sub(A).normalize(), u = d.clone().cross(V(0.3, 0.2, 1)).normalize(), w = d.clone().cross(u), q = [];
      for (let i = 0; i <= turns * 9; i++) { const t = i / (turns * 9), a = start + t * turns * 2 * PI, r = r0 + (r1 - r0) * t; q.push(A.clone().lerp(B, t).addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r).toArray()); }
      horn(b, q, thick, color, thick * 0.6, 5);
    };
    for (const [k, s] of SIDES) {
      const f = p('foot' + s).b;
      for (const a of [-0.5, 0.1, 0.7]) horn(f, [[k * 0.17, 0.16, 0.06], [k * 0.17 + Math.sin(a) * 0.1, 0.17, 0.2], [k * 0.17 + Math.sin(a) * 0.2, 0.04, 0.33]], 0.04, ROOT, 0.014, 5);
      wind(p('lowerleg' + s).b, [k * 0.17, 0.14, 0], [k * 0.17, 0.33, 0], 0.13, 0.14, 1.8, 0.03, ROOT, k);
      lay(p('lowerleg' + s).b, SCALE, 0.14, bark[1], V(k * 0.17, 0.25, 0.14), V(0, 0, 1), 0.08, V(0, -1, 0));
      wind(p('upperarm' + s).b, [k * 0.3, 1.11, 0], [k * 0.45, 1.11, 0], 0.13, 0.13, 1.3, 0.028, ROOT);
      const l = p('lowerarm' + s).b;
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI, d = V(0, Math.cos(a), Math.sin(a)); lay(l, SCALE, 0.16, bark[i % 3], V(k * 0.58, 1.11, 0).addScaledVector(d, 0.12), d, 0.1, V(k, 0, 0)); }
      wind(l, [k * 0.5, 1.11, 0], [k * 0.72, 1.11, 0], 0.155, 0.14, 1.5, 0.024, 0xc98a4e);
      // shoulders
      const c = p('chest');
      ball(c.b, 0.17, 0.14, 0.19, bark[0], k * 0.37, 1.1, 0);
      shoulder(c.b, LEAF, k, { c: [k * 0.37, 1.06, 0], r: 0.19, size: 0.21, color: (q, i) => leaf(0.15 + q * 0.5 + (i % 3) * 0.14), rings: 3 });
      for (const [x, z, h, r] of [[0.52, 0.09, 0.13, 0.085], [0.58, -0.05, 0.09, 0.06], [0.47, -0.12, 0.1, 0.05]]) {
        const y = 1.43 - x * 0.35; c.b.cyl(0.02, 0.028, h, 0xe9dcc0, k * x, y + h / 2 - 0.03, z, 6, 0, 0, -k * 0.3);
        c.b.add(new THREE.SphereGeometry(r, 9, 4, 0, 2 * PI, 0, PI / 2), 0xc4502e, k * (x + 0.02), y + h - 0.04, z, 0, 0, -k * 0.3);
        for (const q of [-0.5, 0.6]) ball(c.b, r * 0.18, r * 0.12, r * 0.18, 0xf6ead0, k * (x + 0.02) + q * r * 0.7, y - 0.04 + h + r * 0.75, z + r * 0.35);
      }
      // antlers
      const h = p('head').b;
      horn(h, curve([[k * 0.24, 2.24, -0.02], [k * 0.46, 2.42, -0.06], [k * 0.62, 2.66, -0.06], [k * 0.58, 2.96, 0]], 7), 0.075, 0x8a6242, 0.024, 6);
      for (const [a, b] of [[[0.42, 2.38, -0.06], [0.72, 2.46, 0.05]], [[0.6, 2.62, -0.06], [0.84, 2.78, -0.04]], [[0.62, 2.76, -0.05], [0.44, 2.94, 0.02]]]) {
        horn(h, [[k * a[0], a[1], a[2]], [k * b[0], b[1], b[2]]], 0.045, 0x8a6242, 0.018, 5);
        for (const t of [-1, 0, 1]) { const g = Math.atan2(b[1] - a[1], k * (b[0] - a[0])) + t * 0.95, d = V(Math.cos(g), Math.sin(g), 0); lay(h, LEAF, 0.13, leaf(0.55 + t * 0.2), V(k * b[0], b[1], b[2] + t * 0.01).addScaledVector(d, 0.07), V(0, 0.25, 1), 0.1, d.multiplyScalar(-1)); }
      }
    }
    const c = p('chest'), h = p('head'), hip = p('hips');
    for (let i = 0; i < 9; i++) { const a = -1.5 + i * 0.375; lay(c.b, SCALE, 0.25, bark[i % 3], V(Math.sin(a) * 0.4, 0.98 + (i % 2) * 0.04, Math.cos(a) * 0.38), V(Math.sin(a), 0, Math.cos(a)), 0.05, V(0, i % 2 ? 1 : -1, 0)); }
    for (let i = 0; i < 7; i++) { const a = PI + (i - 3) * 0.42; lay(c.b, SCALE, 0.25, bark[i % 3], V(Math.sin(a) * 0.4, 0.96, Math.cos(a) * 0.4), V(Math.sin(a), 0, Math.cos(a)), 0.06); }
    c.heart.add(new THREE.IcosahedronGeometry(0.085, 0).scale(1, 1.2, 0.75), 0xffffff, 0, 0.99, 0.46);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 2 * PI + 0.2, x = Math.cos(a), y = Math.sin(a), w = i % 2 ? 0.06 : -0.06; horn(c.b, [[x * 0.05, 0.99 + y * 0.06, 0.51], [x * 0.12 + w * y * 0.4, 0.99 + y * 0.13, 0.51], [x * 0.21 - w * y, 0.99 + y * 0.18, 0.45], [x * 0.3, 0.99 + y * 0.21, 0.37]], 0.027, i % 2 ? ROOT : 0xc07c48, 0.011, 5); }
    shingles(hip.b, LEAF, { y0: 0.36, y1: 0.6, rows: 3, r: (k) => 0.47 - k * 0.05, size: 0.2, color: (k, i) => leaf(k * 0.55 + ((i * 7) % 5) * 0.09), lean: 0.32, flat: 0.95 });
    for (const o of [0, 2, 4]) { const q = []; for (let i = 0; i <= 30; i++) { const a = (i / 30) * 2 * PI, t = a * 6 + o; q.push([Math.sin(a) * (0.44 + Math.cos(t) * 0.022), 0.69 + Math.sin(t) * 0.035, Math.cos(a) * (0.42 + Math.cos(t) * 0.022)]); } horn(hip.b, q, 0.025, [ROOT, 0x8a5230, 0xc98a4e][o / 2], 0.025, 5); }
    for (let j = 7; j >= 0; j--) for (let i = 0; i < 6; i++) { const u = ((i + 0.5 + (j % 2 ? 0.25 : -0.25)) / 6) * 2 - 1, q = fall(u, j / 7.6); lay(c.b, LEAF, 0.19, leaf(0.5 - j * 0.05 + ((i * 3 + j) % 4) * 0.14), q, V(u * 0.5, 0, -1), 0.22); }
    // hood of leaves over a bark rim
    for (const g of dome(0.57, 1, 0.95)) h.b.add(g, 0x2f4526, 0, HY, 0);
    crown(h.b, LEAF, { r: 0.58, size: 0.27, rings: 7, gap: 0.95, brow: 0.92, color: (k, i) => leaf(0.25 + k * 0.4 + (i % 3) * 0.14) });
    for (const k of [-1, 1]) horn(h.b, curve([[0, 2.14, 0.52], [k * 0.3, 2.06, 0.5], [k * 0.52, 1.8, 0.33], [k * 0.5, 1.45, 0.3]], 9), 0.05, ROOT, 0.025, 6);
    h.heart.add(new THREE.OctahedronGeometry(0.055).scale(1, 1.4, 0.7), 0xffffff, 0, 2.15, 0.57);
    return { body: 0x6f8a52 };
  },

  watchrobe(on, at) {
    const M = { b: () => { const q = new Bucket(mat({ vertexColors: true, roughness: 0.7 })); q.material.side = THREE.DoubleSide; return q; }, n: () => new Bucket(glow(0.75, 0.16, 2)) };
    const DEEP = 0x351753, MID = 0x56278a, LITE = 0x7a42b5, TRIM = 0xc9a24e, p = (bone) => on(bone, M);
    const robe = (b, pts, folds, deep, color, gap = 0) => {
      const geo = new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(...q)), 36, gap, 2 * PI - 2 * gap), q = geo.attributes.position, top = pts.at(-1)[1], low = pts[0][1];
      for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getX(i), q.getZ(i)), k = 1 + Math.cos(a * folds) * deep * (top - q.getY(i)) / (top - low); q.setX(i, q.getX(i) * k); q.setZ(i, q.getZ(i) * k); }
      geo.computeVertexNormals(); b.add(geo, color, 0, 0, 0, 0, 0, 0, 0);
    };
    const c = p('chest'), h = p('head'), hip = p('hips');
    robe(hip.b, [[0.55, 0.1], [0.5, 0.3], [0.45, 0.5], [0.42, 0.72]], 7, 0.09, MID, 0.5);
    robe(c.b, [[0.43, 0.68], [0.45, 0.9], [0.4, 1.12], [0.25, 1.24]], 1, 0, MID, 0.34);
    robe(c.b, [[0.41, 0.68], [0.43, 0.9], [0.38, 1.12], [0.25, 1.24]], 1, 0, DEEP);
    for (let i = 0; i < 20; i++) { const a = 0.62 + (i / 19) * (2 * PI - 1.24), R = 0.515 * (1 + Math.cos(a * 7) * 0.07) + 0.015; hip.n.add(new THREE.BoxGeometry(i % 3 ? 0.03 : 0.065, i % 2 ? 0.1 : 0.055, 0.02), 0xffffff, Math.sin(a) * R, 0.24 + (i % 3) * 0.015, Math.cos(a) * R, 0, a, 0); }
    hip.b.add(new THREE.TorusGeometry(0.44, 0.045, 6, 20), TRIM, 0, 0.7, 0, PI / 2);
    for (const [k, s] of SIDES) {
      horn(hip.b, [[k * 0.25, 0.1, 0.47], [k * 0.235, 0.35, 0.435], [k * 0.205, 0.7, 0.385]], 0.026, TRIM, 0.022, 5);
      horn(c.b, [[k * 0.15, 0.7, 0.43], [k * 0.16, 0.9, 0.45], [k * 0.14, 1.1, 0.4]], 0.022, TRIM, 0.02, 5);
      // bell sleeves
      const u = p('upperarm' + s), l = p('lowerarm' + s);
      limb(u.b, [k * 0.22, 1.11, 0], [k * 0.47, 1.11, 0], 0.15, 0.16, MID, 10);
      l.b.add(new THREE.CylinderGeometry(0.15, 0.25, 0.3, 12, 1, true).rotateZ(k * PI / 2), MID, k * 0.58, 1.1, 0);
      l.b.add(new THREE.TorusGeometry(0.25, 0.026, 6, 14).rotateY(PI / 2), TRIM, k * 0.73, 1.1, 0);
      // shoulders with an eye in each
      c.b.add(new THREE.SphereGeometry(0.2, 10, 5, 0, 2 * PI, 0, PI / 2).scale(1.1, 0.85, 1.05), LITE, k * 0.37, 1.05, 0, 0, 0, -k * 0.45);
      c.b.add(new THREE.TorusGeometry(0.21, 0.024, 5, 14).scale(1.1, 1.04, 1).rotateX(PI / 2), TRIM, k * 0.37, 1.05, 0, 0, 0, -k * 0.45);
      horn(c.b, [[k * 0.5, 1.15, -0.06], [k * 0.66, 1.26, -0.1], [k * 0.72, 1.44, -0.1]], 0.05, TRIM, 0.008, 6);
      eye(at('chest'), k * 0.43, 1.13, 0.16, 0.095, k * 0.35, -0.2);
      eye(at('hips'), k * 0.33, 0.47, 0.38, 0.075, k * 0.65, 0);
      ribbon(at('chest'), [[k * 0.25, 1.2, -0.25], [k * 0.44, 1, -0.44], [k * 0.56, 0.65, -0.52], [k * 0.5, 0.35, -0.6], [k * 0.64, 0.1, -0.66]], 0.24, [1, 0, k * 0.5]);
      for (const [x, y, z, r] of [[0.85, 2.3, 0, 0.07], [0.78, 1.5, -0.2, 0.05]]) h.n.add(new THREE.OctahedronGeometry(r).scale(0.55, 1.5, 0.55), 0xffffff, k * x, y + k * 0.06, z, 0.2, 0, k * 0.3);
      horn(h.b, curve([[0, 2.2, 0.47], [k * 0.3, 2.1, 0.46], [k * 0.53, 1.82, 0.32], [k * 0.52, 1.5, 0.27], [k * 0.36, 1.27, 0.3]], 10), 0.05, LITE, 0.045, 6);
    }
    ribbon(at('chest'), [[0, 1.22, -0.36], [0, 0.95, -0.5], [0.04, 0.55, -0.56], [0, 0.25, -0.66], [0.06, 0.06, -0.74]], 0.42, [1, 0, 0]);
    eye(at('chest'), 0, 0.96, 0.46, 0.12, 0, 0);
    // a deep hood with a peak, and an eye over the brow
    for (const g of dome(0.6, 0.95, 0.9, 2.2)) h.b.add(g.scale(1, 1.03, 1), MID, 0, HY, 0, 0, 0, 0, 0);
    horn(h.b, curve([[0, 2.16, -0.12], [0, 2.44, -0.26], [0, 2.56, -0.56], [0.03, 2.46, -0.84]], 7), 0.4, MID, 0.04, 12);
    eye(at('head'), 0, 2.22, 0.45, 0.14, 0, -0.1);
    return { body: 0x8a66b8 };
  },

  magmaheart(on, at) {
    const M = { b: () => new Bucket(mat({ vertexColors: true, roughness: 0.62 })), lava: () => new Bucket(glow(1.9, 0.13, 0.002)), hot: () => new Bucket(glow(2.5, 0.34, 0.008)), white: () => new Bucket(glow(3, 1.25, 0.12)) };
    const LAVA = glow(1.9, 0.13, 0.002), HOT = glow(2.5, 0.34, 0.008), ROOT = 0x4a2a1e, JET = 0x141216, p = (bone) => on(bone, M);
    const c = p('chest'), h = p('head'), hip = p('hips');
    for (const [k, s] of SIDES) {
      const f = p('foot' + s), l = p('lowerleg' + s), ul = p('upperleg' + s), u = p('upperarm' + s), la = p('lowerarm' + s), hd = p('hand' + s);
      f.b.box(0.27, 0.14, 0.38, 0x28232a, k * 0.17, 0.08, 0.08);
      f.lava.box(0.25, 0.025, 0.34, 0xffffff, k * 0.17, 0.155, 0.07);
      for (const q of [-0.08, 0, 0.08]) f.b.box(0.07, 0.09, 0.1, 0x3a3239, k * 0.17 + q, 0.06, 0.28);
      l.lava.cyl(0.13, 0.125, 0.18, 0xffffff, k * 0.17, 0.25, 0, 9);
      crust(l.b, { y0: 0.24, y1: 0.24, rows: 1, r: () => 0.135, size: 0.1, x: k * 0.17 });
      ul.lava.cyl(0.14, 0.135, 0.16, 0xffffff, k * 0.17, 0.42, 0, 9);
      crust(ul.b, { y0: 0.42, y1: 0.42, rows: 1, r: () => 0.145, size: 0.1, x: k * 0.17 });
      const round = (q, x, r, size, n, o = 0) => { for (let j = 0; j < n; j++) { const a = (j / n) * 2 * PI + o, d = V(0, Math.cos(a), Math.sin(a)); lay(q, HEX, size, coal(), V(k * x, 1.11, 0).addScaledVector(d, r), d, 0.06, V(-k, 0, 0)); } };
      limb(u.lava, [k * 0.25, 1.11, 0], [k * 0.46, 1.11, 0], 0.13, 0.13, 0xffffff); round(u.b, 0.37, 0.13, 0.1, 6);
      limb(la.lava, [k * 0.46, 1.11, 0], [k * 0.74, 1.11, 0], 0.13, 0.135, 0xffffff); round(la.b, 0.52, 0.135, 0.095, 6, 0.5); round(la.b, 0.68, 0.145, 0.1, 6);
      for (const q of [0, 1]) horn(la.b, [[k * (0.55 + q * 0.13), 1.24, -0.06], [k * (0.52 + q * 0.13), 1.36, -0.1], [k * (0.44 + q * 0.13), 1.44, -0.12]], 0.042, JET, 0.005, 5);
      hd.b.box(0.2, 0.25, 0.27, 0x28232a, k * 0.86, 1.1, 0);
      for (const z of [-0.085, 0, 0.085]) hd.hot.box(0.035, 0.035, 0.05, 0xffffff, k * 0.93, 1.225, z);
      // shoulders: a small volcano each, erupting
      const q = V(k * 0.39, 1.1, 0), tilt = -k * 0.62, pt = (x, y, z) => V(x, y, z).applyAxisAngle(V(0, 0, 1), tilt).add(q), Z = 0.66;
      c.b.add(lathe([[0, -0.1], [0.36, -0.12], [0.38, 0], [0.27, 0.16], [0.18, 0.34], [0.12, 0.32], [0.1, 0.24], [0, 0.24]], 9).scale(Z, Z, Z), 0x28232a, q.x, q.y, q.z, 0, 0, tilt, 0.08);
      const top = pt(0, 0.2, 0);
      c.white.add(new THREE.CylinderGeometry(0.083, 0.083, 0.02, 9), 0xffffff, top.x, top.y, top.z, 0, 0, tilt);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * 2 * PI + 0.35, w = (y) => (y > 0.16 ? 0.27 - (y - 0.16) * 0.5 : 0.38 - y * 0.68) - 0.01; horn(i % 2 ? c.hot : c.lava, [[0.15, 0.345], [w(0.27), 0.27], [w(0.16), 0.16], ...(i % 3 ? [[w(0.03), 0.03]] : [])].map(([r, y], j) => pt(Math.cos(a + j * 0.09) * r * Z, y * Z, Math.sin(a + j * 0.09) * r * Z).toArray()), 0.026, 0xffffff, 0.014, 6); }
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI + 0.1, x = Math.cos(a), z = Math.sin(a); if (x * k < -0.3) continue; horn(c.b, [[0.33, 0], [0.43, 0.06], [0.5, 0.19]].map(([r, y]) => pt(x * r * Z, y * Z, z * r * Z).toArray()), 0.042, JET, 0.005, 5); }
      const g = at('chest'); tongue(g, HOT, top.x, top.y, top.z, 0.24, 0.055, tilt * 0.7); tongue(g, LAVA, top.x + k * 0.04, top.y - 0.02, top.z - 0.02, 0.17, 0.045, tilt * 1.3); tongue(g, LAVA, top.x - k * 0.02, top.y, top.z + 0.03, 0.14, 0.04, tilt * 0.2);
      // helm
      h.b.box(0.34, 0.12, 0.16, JET, k * 0.17, 2.1, 0.53, 0.1, k * 0.3, k * 0.28);
      horn(h.b, curve([[k * 0.52, 2, 0], [k * 0.8, 2.02, 0.04], [k * 0.94, 2.24, 0.1], [k * 0.86, 2.54, 0.16]], 7), 0.12, 0x19161b, 0.01, 6);
      for (const [x, y] of [[0.77, 2.02], [0.89, 2.14], [0.93, 2.3]]) h.lava.add(new THREE.TorusGeometry(0.088 - (y - 2) * 0.14, 0.014, 4, 8), 0xffffff, k * x, y, 0.05 + (y - 2) * 0.2, PI / 2, k * (0.9 - (y - 2) * 3), 0);
      horn(h.lava, curve([[k * 0.03, 2.05, 0.545], [k * 0.3, 1.99, 0.5], [k * 0.51, 1.76, 0.33], [k * 0.49, 1.42, 0.31]], 9), 0.03, 0xffffff, 0.024, 6); // molten edge round the face
      for (let i = 0; i < 3; i++) lay(h.b, HEX, 0.15, coal(), V(k * (0.55 - i * 0.05), 1.72 - i * 0.2, 0.3 - i * 0.01), V(k, 0, 0.7), 0);
    }
    c.lava.add(lathe([[0, 0], [0.42, 0], [0.43, 0.22], [0.39, 0.42], [0.25, 0.53], [0, 0.53]], 14), 0xffffff, 0, 0.7, 0);
    crust(c.b, { y0: 0.76, y1: 1.16, rows: 3, r: (k) => 0.43 - k * 0.05, size: 0.125, skip: (a, k) => Math.abs(a) < 0.5 && k > 0.2 });
    hip.lava.add(lathe([[0, 0], [0.42, 0], [0.42, 0.3], [0, 0.3]], 14), 0xffffff, 0, 0.42, 0);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 2 * PI; lay(hip.b, HEX, 0.16, coal(), V(Math.sin(a) * 0.44, 0.5, Math.cos(a) * 0.43), V(Math.sin(a), 0.05, Math.cos(a)), 0.25); }
    ball(c.b, 0.19, 0.19, 0.06, JET, 0, 1, 0.41, 1);
    const g = at('chest'), heart = own(g, new THREE.IcosahedronGeometry(0.09, 0).scale(1, 1.2, 0.75), glow(3, 1.25, 0.12), 0, 1, 0.48);
    heart.userData.tick = (t) => heart.scale.setScalar(1 + Math.max(0, Math.sin(t * 2.6)) ** 6 * 0.18);
    c.hot.add(new THREE.TorusGeometry(0.125, 0.016, 5, 9), 0xffffff, 0, 1, 0.46);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 2 * PI + 0.2, x = Math.cos(a), y = Math.sin(a), n = i % 2 ? 0.035 : -0.035; horn(c.b, curve([[x * 0.06, 1 + y * 0.07, 0.535], [x * 0.14, 1 + y * 0.14, 0.5], [x * 0.22 + n, 1 + y * 0.2, 0.44], [x * 0.3, 1 + y * 0.24, 0.35]], 6), 0.02, i % 3 ? ROOT : 0x63392a, 0.01, 5); }
    for (const o of [0, PI]) { const q = []; for (let i = 0; i <= 26; i++) { const a = (i / 26) * 2 * PI, t = a * 5 + o; q.push([Math.sin(a) * (0.47 + Math.cos(t) * 0.02), 0.68 + Math.sin(t) * 0.028, Math.cos(a) * (0.46 + Math.cos(t) * 0.02)]); } horn(hip.b, q, 0.027, o ? ROOT : 0x63392a, 0.027, 5); }
    for (const q of dome(0.58, 1, 0.95)) h.lava.add(q, 0xffffff, 0, HY, 0);
    crown(h.b, HEX, { r: 0.59, size: 0.185, rings: 6, gap: 1, brow: 0.95, lean: 0.03, color: () => coal() });
    for (let i = 0; i < 9; i++) { const a = ((i - 4) / 9) * 2 * PI, H = i === 4 ? 0.5 : 0.36 - Math.abs(i - 4) * 0.03, x = Math.sin(a), z = Math.cos(a); horn(h.b, [[x * 0.33, 2.16, z * 0.33], [x * 0.38, 2.22 + H * 0.5, z * 0.38], [x * 0.35, 2.22 + H, z * 0.35]], 0.08, JET, 0.006, 4); }
    const hg = at('head'); tongue(hg, HOT, 0, 2.22, -0.03, 0.62, 0.16); tongue(hg, LAVA, 0.14, 2.2, -0.08, 0.45, 0.11, -0.25); tongue(hg, LAVA, -0.14, 2.2, -0.08, 0.48, 0.11, 0.25); tongue(hg, LAVA, 0, 2.2, 0.12, 0.36, 0.1, 0, 0.15);
    // the cloak: a crusted lava flow
    const v = [], idx = [], N = 8;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= 6; i++) { const q = fall(i / 3 - 1, j / N); v.push(q.x, q.y - (j === N ? (i % 2) * 0.06 : 0), q.z); if (i && j) { const a = j * 7 + i; idx.push(a, a - 1, a - 8, a, a - 8, a - 7, a, a - 8, a - 1, a, a - 7, a - 8); } }
    const sheet = new THREE.BufferGeometry(); sheet.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); sheet.setIndex(idx);
    g.add(new THREE.Mesh(sheet, LAVA), new THREE.Mesh(sheet.clone().translate(0, 0, 0.025), mat({ color: 0x1a1113, roughness: 0.95, side: THREE.DoubleSide })));
    for (let j = 0; j < 8; j++) { const k = (j + 0.3) / 8, n = 4 + Math.round(k); for (let i = 0; i < n; i++) { const u = ((i + 0.5 + (j % 2 ? 0.22 : -0.22)) / n) * 2 - 1; lay(c.b, i % 2 ? HEX : FIVE, (0.098 + k * 0.012) * rnd(0.95, 1.06), coal(), fall(u, k).add(V(0, 0, -0.015)), V(u * 0.4, 0.1, -1), 0.05, V(0, 1, 0), rnd(-0.18, 0.18)); } }
    for (let i = 0; i < 8; i++) { const a = i * 2.4, r = 0.75 + (i % 3) * 0.1, o = own(g, new THREE.TetrahedronGeometry(0.02 + (i % 3) * 0.01), i % 3 ? LAVA : HOT, Math.sin(a) * r, 1, Math.cos(a) * r); o.userData.tick = (t) => { const k = (i / 8 + t * 0.12) % 1; o.position.y = 0.2 + k * 2.4; o.rotation.y = t * 1.5 + i; o.scale.setScalar(Math.min(1, k * 6, (1 - k) * 3)); }; }
    return { body: 0x3a3034 };
  },
};

// Take off whatever set they wear, and get their own clothes back.
export function undress(obj) {
  const old = [];
  obj.traverse((o) => {
    if (o.name === 'worn') old.push(o);
    if (o.userData.plain) { o.visible = true; o.material = o.userData.plain; delete o.userData.plain; }
  });
  for (const g of old) { g.removeFromParent(); g.traverse((o) => { moving.delete(o); if (o.userData.own) o.geometry.dispose(); }); }
}
// Put a set on a character. Works in any pose: pieces are placed by where each bone was when the body was modelled.
export function wear(obj, id) {
  undress(obj);
  reseed(11);
  const skin = []; let sk;
  obj.traverse((o) => { if (o.isSkinnedMesh) { skin.push(o); sk ??= o.skeleton; } });
  const groups = {}, kits = {};
  const at = (bone) => groups[bone] ??= (() => {
    const i = sk.bones.findIndex((b) => b.name === bone), g = new THREE.Group();
    g.name = 'worn';
    if (i < 0) throw new Error('no bone ' + bone);
    const m = sk.boneInverses[i].clone();
    if (bone === 'head') m.multiply(new THREE.Matrix4().makeTranslation(0, HY, 0)).scale(V(1.09, 1.09, 1.09)).multiply(new THREE.Matrix4().makeTranslation(0, -HY, 0)); // room for hair
    m.decompose(g.position, g.quaternion, g.scale);
    sk.bones[i].add(g);
    return g;
  })();
  const shared = {}; // one material for the whole suit
  const kit = (bone, M) => { // its buckets for one bone, made as they are asked for
    const t = (kits[bone] ??= {});
    return new Proxy(t, { get: (_, k) => t[k] ??= (() => { const q = M[k](); q.material = shared[k] ??= q.material; return q; })() });
  };
  const { body } = WORN[id](kit, at);
  for (const [bone, t] of Object.entries(kits)) for (const q of Object.values(t)) q.build(at(bone), !q.material.isMeshBasicMaterial);
  for (const o of skin) {
    o.userData.plain = o.material;
    if (HIDE.test(o.name)) { o.visible = false; continue; }
    if (/Head$/.test(o.name)) continue;
    o.material = o.material.clone(); o.material.color.set(body);
  }
  for (const g of Object.values(groups)) g.traverse((o) => { if (o.isMesh) o.userData.own = true; });
  return obj;
}
