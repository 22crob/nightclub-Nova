// Small models of the brewing herbs, used for their pictures in the Brew panel.
import * as THREE from 'three';
import { Bucket, rnd, reseed } from './build.js';

const blob = (r) => new THREE.IcosahedronGeometry(r, 0);
const ball = (r) => new THREE.IcosahedronGeometry(r, 1);
const leaf = (b, color, x, y, z, turn, lean, s = 1) => b.add(new THREE.SphereGeometry(0.2 * s, 6, 4).scale(0.55, 1.5, 0.16), color, x, y, z, 0, turn, lean);

const MAKE = {
  berry(b) {
    for (const [x, y, z] of [[-0.2, 0, 0], [0.2, 0.02, 0.05], [0, 0.26, 0], [0.02, -0.1, 0.24]]) b.add(ball(0.19), 0xd8283c, x, y, z);
    b.cyl(0.025, 0.03, 0.4, 0x5a3b22, 0.02, 0.55, 0, 5);
    leaf(b, 0x4f9a3e, -0.2, 0.62, 0, 0, 1.1); leaf(b, 0x5fae49, 0.24, 0.64, 0, 0, -1.1);
  },
  moss(b) {
    for (let i = 0; i < 11; i++) b.add(blob(rnd(0.14, 0.25)), i % 3 ? 0x5f8a34 : 0x8aab45, rnd(-0.42, 0.42), rnd(-0.06, 0.16), rnd(-0.25, 0.25));
    for (let i = 0; i < 5; i++) { const x = -0.35 + i * 0.17; b.cyl(0.015, 0.015, 0.3, 0x7f9a3c, x, 0.34, 0.1, 4); b.add(blob(0.05), 0xd9b04a, x, 0.5, 0.1); }
  },
  mint(b) {
    b.cyl(0.03, 0.04, 1, 0x3d8f7c, 0, 0, 0, 5);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) leaf(b, i % 2 ? 0x8fe6d6 : 0x62c9b8, s * (0.27 - i * 0.045), -0.25 + i * 0.25, 0, 0, -s * 1.05, 1.15 - i * 0.16);
    leaf(b, 0xc8fff2, 0, 0.66, 0, 0, 0, 0.8);
  },
  sun(b) {
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; leaf(b, i % 2 ? 0xffc22e : 0xffdc5c, Math.cos(a) * 0.34, 0.2 + Math.sin(a) * 0.34, 0, 0, a - Math.PI / 2); }
    b.add(ball(0.19), 0xa85a1c, 0, 0.2, 0.06);
    b.cyl(0.03, 0.035, 0.7, 0x4f8f3c, 0, -0.5, -0.06, 5);
    leaf(b, 0x5fae49, 0.17, -0.5, 0, 0, -0.9, 0.8);
  },
  mush(b) {
    const cap = new THREE.SphereGeometry(0.42, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2);
    b.cyl(0.1, 0.15, 0.55, 0xe9e2d2, 0, -0.1, 0, 7); b.add(cap, 0x6f7cf0, 0, 0.14, 0);
    b.cyl(0.06, 0.08, 0.3, 0xe9e2d2, 0.42, -0.22, 0.1, 7); b.add(cap.clone().scale(0.5, 0.55, 0.5), 0x8e9aff, 0.42, -0.1, 0.1);
    for (const [x, y, z] of [[-0.2, 0.38, 0.28], [0.14, 0.34, 0.34], [0.02, 0.5, 0.18]]) b.add(blob(0.065), 0xe4ecff, x, y, z);
  },
  root(b) {
    b.cyl(0.2, 0.13, 0.55, 0xa9784a, 0, 0.05, 0, 7);
    b.add(ball(0.22), 0xb5834f, 0, 0.34, 0);
    for (const s of [-1, 1]) { b.cyl(0.09, 0.025, 0.5, 0x946539, s * 0.15, -0.4, 0, 6, 0, 0, s * 0.35); b.cyl(0.06, 0.02, 0.38, 0x946539, s * 0.3, 0.06, 0, 6, 0, 0, s * 1.1); leaf(b, 0x4f9a3e, s * 0.17, 0.7, 0, 0, -s * 0.5); }
    leaf(b, 0x68b04e, 0, 0.78, 0.03, 0, 0);
    for (const s of [-1, 1]) b.add(blob(0.035), 0x2a1710, s * 0.08, 0.38, 0.2);
  },
  dust(b) {
    b.add(new THREE.LatheGeometry([[0, -0.4], [0.36, -0.36], [0.42, -0.1], [0.2, 0.18], [0.3, 0.32], [0, 0.26]].map((p) => new THREE.Vector2(...p)), 9), 0x5a4a9a);
    b.cyl(0.22, 0.22, 0.06, 0xd9a441, 0, 0.17, 0, 9);
    for (const [x, y, z, r] of [[0, 0.5, 0, 0.14], [-0.3, 0.55, 0, 0.08], [0.28, 0.66, 0, 0.1], [0.06, 0.82, 0, 0.07], [0.46, 0.3, 0.1, 0.06]]) b.add(new THREE.OctahedronGeometry(r).scale(0.8, 1.35, 0.8), 0xfff0a0, x, y, z);
  },
  scale(b) {
    for (const [x, y, z, c] of [[0.24, 0.12, -0.1, 0x8f1f1a], [-0.24, 0.1, 0, 0xb52c1e], [0.02, -0.1, 0.12, 0xe0502a]]) {
      b.add(new THREE.ConeGeometry(0.34, 0.85, 6).scale(1, 1, 0.3), c, x, y, z, 0, 0, Math.PI - x * 0.7);
      b.add(new THREE.ConeGeometry(0.1, 0.6, 4).scale(1, 1, 0.5), 0xffa04a, x, y + 0.03, z + 0.09, 0, 0, Math.PI - x * 0.7);
    }
  },
};
export function makeHerb(id) {
  const g = new THREE.Group(), b = new Bucket();
  reseed(11);
  MAKE[id](b);
  b.build(g, false);
  return g;
}
