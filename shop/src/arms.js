// Special weapons, made only from blueprints. Held at 0,0,0 with the point up (+y), like the pack's own.
import * as THREE from 'three';
import { Bucket } from './build.js';
import { glow, limb, horn, curve, plate, lay, ball, lathe, LEAF } from './armor.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const GOLD = 0xd9a441, BONE = 0xe6d9ba, IRON = 0x3d3f4c;
// A blade: the outline with a raised spine on both sides.
function blade(b, pts, h, color, x = 0, y = 0, z = 0) {
  b.add(plate(pts, h), color, x, y, z, 0, 0, 0, 0.05);
  b.add(plate(pts.map(([a, c]) => [-a, c]).reverse(), h), color, x, y, z, 0, PI, 0, 0.05);
}
const gem = (b, r, x, y, z, tall = 1) => b.add(new THREE.OctahedronGeometry(r, 0).scale(1, tall, 1), 0xffffff, x, y, z);

const MAKE = {
  thorn(b, g) {
    const bend = (s) => curve([[0.1, 0, 0], [0.12, s * 0.35, 0], [-0.02, s * 0.72, 0], [-0.26, s * 0.95, 0], [-0.24, s * 1.1, 0]], 9);
    b.cyl(0.055, 0.055, 0.34, 0x6b4a2c, 0.1, 0, 0, 8);
    for (const s of [-1, 1]) {
      const p = bend(s);
      horn(b, p, 0.055, 0x5b7a34, 0.02);
      horn(b, p.map(([x, y], i) => [x + Math.cos(i * 1.7) * 0.05, y, Math.sin(i * 1.7) * 0.05]), 0.025, 0x7a5230, 0.012, 5);
      for (const i of [2, 4, 6, 8]) limb(b, p[i], [p[i][0] + 0.15, p[i][1] + s * 0.09, 0], 0.03, 0.004, 0xb04a6a, 5);
      for (const [i, z] of [[3, 0.05], [5, -0.05], [7, 0.05]]) lay(b, LEAF, 0.13, 0x6fae3c, V(p[i][0] - 0.03, p[i][1], z), V(-0.4, 0, z * 20), 0.3, V(0.6, -s, 0));
      limb(g, p[9], [-0.24, 0, 0], 0.012, 0.012, 0xffffff, 5);
    }
    gem(g, 0.06, 0.16, 0, 0, 1.5);
  },
  fang(b, g) {
    b.cyl(0.04, 0.045, 0.32, 0x3c2a55, 0, -0.06, 0, 8);
    for (const y of [-0.14, -0.04, 0.05]) b.cyl(0.05, 0.05, 0.025, 0xaeb4cc, 0, y, 0, 8);
    horn(b, curve([[-0.24, 0.22, 0], [-0.16, 0.12, 0], [0, 0.11, 0], [0.16, 0.12, 0], [0.24, 0.22, 0]], 6), 0.035, 0xaeb4cc, 0.03);
    const out = curve([[0.1, 0.13, 0], [0.24, 0.5, 0], [0.12, 0.9, 0], [-0.16, 1.14, 0]], 8), inn = curve([[-0.16, 1.14, 0], [0.02, 0.84, 0], [0.04, 0.5, 0], [-0.09, 0.13, 0]], 8).slice(1);
    for (let i = 0; i < 8; i++) { // a crescent, piece by piece
      const q = [out[i], out[i + 1], i < 7 ? inn[6 - i] : out[8], inn[7 - i]].map(([x, y]) => [x, y]), cx = q.reduce((n, p) => n + p[0], 0) / 4, cy = q.reduce((n, p) => n + p[1], 0) / 4;
      blade(b, q.map(([x, y]) => [x - cx, y - cy]), 0.035, 0xd6dcf2, 0, 0, 0);
      const made = b.parts.splice(-2);
      made.forEach((m) => { m.translate(cx, cy, 0); b.parts.push(m); });
    }
    horn(g, out, 0.016, 0xffffff, 0.008, 5);
    gem(g, 0.065, 0, 0.13, 0.03);
    gem(g, 0.05, 0, -0.27, 0, 1.3);
  },
  frost(b, g) {
    b.cyl(0.04, 0.04, 0.42, 0x23385e, 0, -0.1, 0, 8);
    for (const y of [-0.24, -0.1, 0.04]) b.cyl(0.048, 0.048, 0.03, 0xc8d4e6, 0, y, 0, 8);
    for (const s of [-1, 1]) {
      horn(b, curve([[0, 0.16, 0], [s * 0.2, 0.14, 0], [s * 0.34, 0.24, 0], [s * 0.4, 0.42, 0]], 5), 0.06, 0xbfe6ff, 0.008, 5);
      horn(b, [[s * 0.18, 0.15, 0], [s * 0.26, 0.02, 0]], 0.04, 0x8fcdf5, 0.006, 5);
    }
    blade(b, [[-0.1, 0.2], [0.1, 0.2], [0.16, 0.5], [0.11, 0.62], [0.19, 0.95], [0.12, 1.06], [0.15, 1.4], [0, 1.86], [-0.13, 1.5], [-0.1, 1.28], [-0.18, 1.1], [-0.12, 0.8], [-0.17, 0.62], [-0.1, 0.48]].map(([x, y]) => [x, y - 1]), 0.07, 0x8fd4ff, 0, 1, 0);
    for (const z of [-1, 1]) g.add(new THREE.OctahedronGeometry(1, 0).scale(0.028, 0.62, 0.02), 0xffffff, 0, 0.92, z * 0.06);
    gem(g, 0.075, 0, 0.18, 0.04);
    gem(g, 0.07, 0, -0.36, 0, 1.4);
  },
  grave(b, g) {
    b.cyl(0.52, 0.46, 0.09, 0x3a3346, 0, 0, 0, 10, PI / 2);
    b.cyl(0.4, 0.46, 0.06, 0x4d4460, 0, 0, 0.06, 10, PI / 2);
    for (let i = 0; i < 10; i++) { // a rim of bones and spikes
      const a = (i / 10) * PI * 2, q = ((i + 1) / 10) * PI * 2, r = 0.5;
      limb(b, [Math.cos(a) * r, Math.sin(a) * r, 0.05], [Math.cos(q) * r, Math.sin(q) * r, 0.05], 0.045, 0.045, BONE, 6);
      ball(b, 0.065, 0.065, 0.065, BONE, Math.cos(a) * r, Math.sin(a) * r, 0.05, 0);
      if (i % 2) horn(b, [[Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.05], [Math.cos(a) * 0.7, Math.sin(a) * 0.7, 0.1]], 0.05, BONE, 0.006, 5);
    }
    ball(b, 0.24, 0.23, 0.17, BONE, 0, 0.07, 0.13);
    b.box(0.25, 0.14, 0.16, BONE, 0, -0.13, 0.17);
    for (const x of [-0.08, -0.027, 0.027, 0.08]) b.box(0.042, 0.08, 0.03, 0xfff3d6, x, -0.2, 0.25);
    for (const s of [-1, 1]) {
      ball(b, 0.075, 0.07, 0.04, 0x1a1420, s * 0.095, 0.06, 0.275, 0);
      ball(g, 0.036, 0.036, 0.03, 0xffffff, s * 0.095, 0.06, 0.31, 0);
      horn(b, [[s * 0.17, 0.2, 0.14], [s * 0.3, 0.3, 0.17], [s * 0.28, 0.44, 0.19]], 0.05, 0x574a3c, 0.008, 6);
    }
    b.add(new THREE.ConeGeometry(0.035, 0.07, 3), 0x1a1420, 0, -0.05, 0.29);
  },
  ember(b, g) {
    limb(b, [0, -0.5, 0], [0, 1.22, 0], 0.05, 0.055, 0x33241f, 8);
    for (const y of [-0.42, -0.1, 0.3]) b.cyl(0.066, 0.066, 0.05, GOLD, 0, y, 0, 8);
    b.cyl(0.1, 0.1, 0.42, IRON, 0, 0.92, 0, 8);
    horn(b, [[0, 1.15, 0], [0, 1.34, 0], [0, 1.5, 0]], 0.07, 0x2c2328, 0.006, 6);
    for (const s of [-1, 1]) {
      const pts = [[0.07, 0.8], [0.3, 0.62], [0.5, 0.36], [0.62, 0.68], [0.55, 0.8], [0.66, 0.98], [0.56, 1.1], [0.58, 1.38], [0.32, 1.2], [0.07, 1.06]].map(([x, y]) => [s * (x - 0.36), y - 0.92]);
      blade(b, s > 0 ? pts : pts.reverse(), 0.075, 0x3a2a2e, s * 0.36, 0.92);
      const edge = [[0.5, 0.36], [0.62, 0.68], [0.55, 0.8], [0.66, 0.98], [0.56, 1.1], [0.58, 1.38]].map(([x, y]) => [s * x, y, 0]);
      for (let i = 0; i < 5; i++) limb(g, edge[i], edge[i + 1], 0.024, 0.024, 0xffffff, 5);
      for (const z of [-1, 1]) for (const w of [[[0.14, 0.94], [0.28, 0.98], [0.36, 0.9], [0.54, 0.97]], [[0.28, 0.98], [0.38, 1.12], [0.52, 1.2]], [[0.36, 0.9], [0.4, 0.74], [0.5, 0.62]]])
        for (let i = 0; i < w.length - 1; i++) { const at = ([x, y]) => [s * x, y, z * Math.max(0.02, 0.085 - Math.hypot(x - 0.36, y - 0.92) * 0.22)]; limb(g, at(w[i]), at(w[i + 1]), 0.013, 0.01, 0xffffff, 4); }
    }
    gem(g, 0.07, 0, 0.92, 0.09); gem(g, 0.07, 0, 0.92, -0.09); gem(g, 0.065, 0, -0.55, 0, 1.3);
  },
  storm(b, g) {
    limb(b, [0, -0.85, 0], [0, 0.78, 0], 0.045, 0.05, 0x39406b, 8);
    for (const k of [0, PI]) horn(b, Array.from({ length: 19 }, (_, i) => [Math.cos(i * 0.7 + k) * 0.058, -0.8 + i * 0.085, Math.sin(i * 0.7 + k) * 0.058]), 0.02, GOLD, 0.02, 5);
    b.add(lathe([[0.04, 0], [0.12, 0.05], [0.07, 0.13], [0.14, 0.2], [0, 0.22]], 8), GOLD, 0, 0.7, 0);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + 0.4, c = Math.cos(a), d = Math.sin(a); horn(b, curve([[c * 0.08, 0.86, d * 0.08], [c * 0.27, 1, d * 0.27], [c * 0.26, 1.24, d * 0.26], [c * 0.1, 1.44, d * 0.1]], 6), 0.04, GOLD, 0.008, 6); }
    ball(g, 0.14, 0.14, 0.14, 0xffffff, 0, 1.1, 0);
    for (let i = 0; i < 3; i++) { // little bolts leaping from the orb
      const a = i * 2.1 + 1.2, p = [[0.13, 1.14], [0.24, 1.2], [0.25, 1.09], [0.38, 1.17], [0.43, 1.32]].map(([r, y]) => [Math.cos(a) * r, y + i * 0.05, Math.sin(a) * r]);
      for (let j = 0; j < 4; j++) limb(g, p[j], p[j + 1], 0.018 - j * 0.003, 0.015 - j * 0.003, 0xffffff, 4);
    }
    gem(b, 0.07, 0, -0.92, 0, 1.4);
  },
};
const LIGHT = { thorn: [0.35, 1.3, 0.12], fang: [0.55, 0.22, 1.7], frost: [0.1, 0.75, 2], grave: [0.1, 1.5, 0.35], ember: [2.2, 0.42, 0.03], storm: [0.3, 0.45, 2.2] };
const made = {};
// Built once; every copy shares it, so goods can come and go freely.
export function makeArm(id) {
  if (!made[id]) {
    const g = new THREE.Group(), b = new Bucket(), l = new Bucket(glow(...LIGHT[id]));
    MAKE[id](b, l);
    b.build(g);
    l.build(g, false);
    made[id] = g;
  }
  return made[id].clone();
}
