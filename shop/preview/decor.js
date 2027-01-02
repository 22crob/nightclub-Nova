// Proposed decorations, for the owner to look at. NOT in the game yet: nothing in
// src/ imports this. Same conventions as src/furniture.js: front faces +z.
// Pieces marked wall hang with their back at z = 0.
import * as THREE from 'three';
import { Bucket, rnd, reseed } from '../src/build.js';
import { makeItem } from '../src/models.js';
import { flame } from '../src/furniture.js';

const WOOD = 0x8a5233, DARK = 0x5a3424, LIGHT = 0xb67a48, STONE = 0x8a8796, IRON = 0x4c4f5e, BRASS = 0xd9a441;
const STEEL = 0xaab2c4, RED = 0x8c2f3d, BLUE = 0x2f4f8f, BONE = 0xe6d9ba, PURPLE = 0x5b2a7a, PI = Math.PI;

export const DECOR = {
  armor: { name: 'Suit of armor', set: 'armory', w: 1, d: 1 },
  crossed: { name: 'Crossed swords', set: 'armory', wall: true },
  tapestry: { name: 'Royal tapestry', set: 'armory', wall: true },
  throne: { name: 'Throne', set: 'armory', w: 2, d: 2 },
  anvil: { name: 'Anvil', set: 'armory', w: 1, d: 1 },
  dummy: { name: 'Training dummy', set: 'armory', w: 1, d: 1 },
  moon: { name: 'Moon window', set: 'witch', wall: true },
  herbs: { name: 'Drying herbs', set: 'witch', wall: true },
  tomes: { name: 'Spellbook case', set: 'witch', w: 2, d: 1 },
  shrooms: { name: 'Glowing mushrooms', set: 'witch', w: 1, d: 1 },
  skull: { name: 'Skull and candles', set: 'witch', w: 1, d: 1 },
  raven: { name: 'Raven', set: 'witch', w: 1, d: 1 },
  dragon: { name: 'Dragon skull', set: 'hall', wall: true },
  wheel: { name: 'Candle wheel', set: 'hall', wall: true },
  brazier: { name: 'Fire basket', set: 'hall', w: 1, d: 1 },
  feast: { name: 'Feast table', set: 'hall', w: 3, d: 2 },
  kegs: { name: 'Ale kegs', set: 'hall', w: 2, d: 1 },
  bear: { name: 'Bearskin rug', set: 'hall', w: 3, d: 2, flat: true },
};

const up = new THREE.Vector3(0, 1, 0);
// a tapered rod from one point to another
function limb(b, p, q, r0, r1, color, sides = 7) {
  const a = new THREE.Vector3(...p), d = new THREE.Vector3(...q).sub(a);
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize()));
  const m = a.addScaledVector(d, 0.5);
  b.cyl(r1, r0, d.length() * 1.04, color, m.x, m.y, m.z, sides, e.x, e.y, e.z);
}
// a curved horn or stalk through several points, getting thinner
function horn(b, pts, r, color, tip = 0.01) {
  for (let i = 0; i < pts.length - 1; i++) {
    const k = (j) => r + (tip - r) * (j / (pts.length - 1));
    limb(b, pts[i], pts[i + 1], k(i), k(i + 1), color);
  }
}
function ball(b, rx, ry, rz, color, x, y, z, detail = 1) {
  b.add(new THREE.IcosahedronGeometry(1, detail).scale(rx, ry, rz), color, x, y, z);
}
// a flat cut-out standing up, facing +z
function cut(b, pts, depth, color, x, y, z, rx = 0, rz = 0) {
  const s = Array.isArray(pts) ? new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))) : pts;
  b.add(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 20 }), color, x, y, z, rx, 0, rz, 0.02);
}
const lathe = (pts, n = 12) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), n);
const mirror = (pts) => [...pts, ...pts.slice().reverse().map(([x, y]) => [-x, y])];
function candle(b, g, x, y, z, h, color = BONE) {
  b.cyl(0.075, 0.09, h, color, x, y + h / 2, z, 8);
  ball(b, 0.11, 0.035, 0.11, color, x, y + 0.02, z);
  flame(g, x, y + h, z, 0.17);
}
function item(g, name, x, y, z, { s = 1, r = [0, 0, 0] } = {}) {
  const h = new THREE.Group(), o = makeItem(name);
  // turn about the middle of the thing, not its handle
  const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
  o.position.sub(c);
  h.add(o);
  h.position.set(x, y, z);
  h.rotation.set(...r);
  h.scale.setScalar(s);
  g.add(h);
}
// a human skull facing +z, s is its size
function skullAt(b, x, y, z, s) {
  ball(b, 0.34 * s, 0.33 * s, 0.37 * s, BONE, x, y, z, 2);
  b.box(0.38 * s, 0.26 * s, 0.26 * s, BONE, x, y - 0.24 * s, z + 0.2 * s);
  for (const k of [-1, 1]) ball(b, 0.1 * s, 0.11 * s, 0.07 * s, 0x1d1620, x + k * 0.14 * s, y - 0.06 * s, z + 0.33 * s);
  b.add(new THREE.ConeGeometry(0.045 * s, 0.1 * s, 3), 0x1d1620, x, y - 0.2 * s, z + 0.335 * s);
  for (let i = -2; i < 3; i++) b.add(new THREE.BoxGeometry(0.012 * s, 0.1 * s, 0.02 * s), 0x1d1620, x + i * 0.065 * s, y - 0.32 * s, z + 0.332 * s);
}
const glowMat = (color, k) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.5, flatShading: true });
const crescent = (r) => {
  const s = new THREE.Shape();
  s.absarc(0, 0, r, 0.75, PI * 2 - 0.75, false);
  const x = r * Math.cos(0.75), y = r * Math.sin(0.75), cx = x + 0.12, R = Math.hypot(0.12, y);
  s.absarc(cx, 0, R, -(PI - Math.atan2(y, 0.12)), PI - Math.atan2(y, 0.12) - PI * 2, true);
  return s;
};

const BUILD = {
  // ---- the royal armory ----
  armor(g, b) {
    b.box(0.95, 0.22, 0.85, DARK, 0, 0.11, 0);
    b.box(0.85, 0.08, 0.75, BRASS, 0, 0.25, 0);
    for (const s of [-1, 1]) {
      b.box(0.24, 0.16, 0.42, STEEL, s * 0.19, 0.37, 0.08);
      limb(b, [s * 0.19, 0.4, 0], [s * 0.19, 0.92, 0], 0.11, 0.14, STEEL, 8);
      ball(b, 0.14, 0.13, 0.15, BRASS, s * 0.19, 0.94, 0.05);
      limb(b, [s * 0.19, 0.98, 0], [s * 0.16, 1.4, 0], 0.14, 0.17, STEEL, 8);
      ball(b, 0.25, 0.2, 0.25, STEEL, s * 0.46, 2.08, 0);
      b.add(new THREE.TorusGeometry(0.2, 0.03, 5, 12), BRASS, s * 0.5, 1.98, 0, PI / 2);
      limb(b, [s * 0.52, 2, 0], [s * 0.55, 1.62, 0.1], 0.12, 0.1, STEEL, 8);
      limb(b, [s * 0.55, 1.62, 0.1], [s * 0.14, 1.52, 0.4], 0.11, 0.1, STEEL, 8);
      b.box(0.2, 0.2, 0.2, IRON, s * 0.1, 1.52, 0.43);
    }
    b.add(lathe([[0, 0], [0.38, 0], [0.3, 0.3], [0.42, 0.7], [0.36, 0.92], [0.16, 1], [0, 1]], 10), STEEL, 0, 1.3, 0);
    b.box(0.08, 0.62, 0.06, BRASS, 0, 1.9, 0.38, -0.12);
    b.cyl(0.33, 0.33, 0.1, DARK, 0, 1.6, 0, 10);
    b.add(lathe([[0, 0], [0.24, 0], [0.29, 0.2], [0.27, 0.42], [0.14, 0.6], [0, 0.64]], 10), STEEL, 0, 2.28, 0);
    b.add(new THREE.ConeGeometry(0.27, 0.34, 4, 1).rotateY(PI / 4).scale(0.95, 1, 0.72), 0xc3cad9, 0, 2.43, 0.33, PI / 2 + 0.25);
    b.box(0.5, 0.055, 0.14, 0x15151c, 0, 2.64, 0.2);
    b.box(0.5, 0.05, 0.16, BRASS, 0, 2.7, 0.18);
    b.box(0.06, 0.34, 0.06, BRASS, 0, 2.85, 0.1, -0.75);
    horn(b, [[0, 2.9, 0.06], [0, 3.14, -0.02], [0, 3.16, -0.24], [0, 2.96, -0.42], [0, 2.72, -0.46]], 0.09, 0xb3263a, 0.05);
    // the sword it leans on, point down
    b.add(new THREE.BoxGeometry(0.13, 1.1, 0.04), 0xd5dbe8, 0, 0.9, 0.45);
    b.box(0.5, 0.08, 0.1, BRASS, 0, 1.4, 0.45);
    b.cyl(0.05, 0.05, 0.3, DARK, 0, 1.6, 0.45, 6);
    ball(b, 0.08, 0.08, 0.08, BRASS, 0, 1.78, 0.45);
  },
  crossed(g, b) {
    const p = mirror([[0, -0.75], [0.42, -0.42], [0.58, 0.05], [0.58, 0.6]]);
    cut(b, p.map(([x, y]) => [x * 1.12, y * 1.12 + 0.02]), 0.1, BRASS, 0, 0, 0);
    cut(b, p, 0.16, DARK, 0, 0, 0);
    item(g, 'sword_2handed_color', 0, 0.05, 0.26, { s: 0.95, r: [0, 0, 0.8] });
    item(g, 'sword_2handed_color', 0, 0.05, 0.34, { s: 0.95, r: [0, 0, -0.8] });
    item(g, 'shield_badge_color', 0, 0.02, 0.5, { s: 0.85 });
  },
  tapestry(g, b) {
    limb(b, [-1, 1.45, 0.14], [1, 1.45, 0.14], 0.05, 0.05, DARK);
    for (const s of [-1, 1]) ball(b, 0.11, 0.11, 0.11, BRASS, s * 1.03, 1.45, 0.14);
    const cloth = (w, top, z, c) => cut(b, [[-w, top], [w, top], [w, -1.1 + (0.8 - w)], [w / 2, -1.5 + (0.8 - w) * 1.4], [0, -1.1 + (0.8 - w)], [-w / 2, -1.5 + (0.8 - w) * 1.4], [-w, -1.1 + (0.8 - w)]], 0.03, c, 0, 0, z);
    cloth(0.8, 1.45, 0.1, BRASS);
    cloth(0.72, 1.38, 0.12, BLUE);
    for (const s of [-1, 1]) for (const y of [1.45]) b.box(0.14, 0.2, 0.2, BRASS, s * 0.5, y, 0.14);
    // a crown over a castle tower
    const z = 0.145;
    cut(b, [[-0.36, 0.72], [0.36, 0.72], [0.44, 1.16], [0.2, 0.94], [0, 1.24], [-0.2, 0.94], [-0.44, 1.16]], 0.05, BRASS, 0, 0, z);
    for (const [x, y] of [[-0.44, 1.17], [0, 1.25], [0.44, 1.17]]) ball(b, 0.06, 0.06, 0.05, 0xe8344a, x, y, z + 0.04);
    cut(b, [[-0.34, -0.7], [0.34, -0.7], [0.28, 0.1], [0.42, 0.18], [0.42, 0.46], [0.24, 0.46], [0.24, 0.32], [0.1, 0.32], [0.1, 0.46], [-0.1, 0.46], [-0.1, 0.32], [-0.24, 0.32], [-0.24, 0.46], [-0.42, 0.46], [-0.42, 0.18], [-0.28, 0.1]], 0.05, 0xe8dcc0, 0, 0, z);
    cut(b, mirror([[0.13, -0.7], [0.13, -0.36], [0.07, -0.24]]), 0.06, BLUE, 0, 0, z);
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.13, 0.13, 0.05), BRASS, s * 0.54, -0.2, z + 0.02, 0, 0, PI / 4);
  },
  throne(g, b) {
    b.box(2, 0.2, 1.9, STONE, 0, 0.1, 0);
    b.box(1.65, 0.18, 1.5, 0xa09cae, 0, 0.28, -0.15);
    b.add(new THREE.BoxGeometry(0.8, 0.02, 0.5), RED, 0, 0.385, 0.34);
    b.box(1.3, 0.55, 1, DARK, 0, 0.64, -0.25);
    b.box(1.06, 0.18, 0.86, 0xa82a3c, 0, 0.98, -0.18);
    cut(b, mirror([[0.66, 0], [0.66, 1.95], [0.34, 2.35], [0, 2.75]]), 0.18, WOOD, 0, 0.6, -0.84);
    cut(b, mirror([[0.55, 0], [0.55, 1.9], [0.28, 2.24], [0, 2.56]]), 0.06, BRASS, 0, 0.62, -0.67);
    cut(b, mirror([[0.46, 0], [0.46, 1.5], [0.23, 1.8], [0, 1.98]]), 0.07, 0xa82a3c, 0, 0.9, -0.63);
    for (const x of [-0.23, 0, 0.23]) for (const y of [1.55, 1.95, 2.35]) ball(b, 0.035, 0.035, 0.03, BRASS, x, y, -0.55, 0);
    for (const s of [-1, 1]) {
      b.box(0.17, 2.5, 0.2, WOOD, s * 0.72, 1.6, -0.76);
      b.add(new THREE.ConeGeometry(0.13, 0.36, 4), BRASS, s * 0.72, 3.02, -0.76, 0, PI / 4);
      b.box(0.2, 0.16, 1, WOOD, s * 0.66, 1.42, -0.24);
      b.box(0.17, 0.95, 0.17, WOOD, s * 0.66, 0.9, 0.2);
      ball(b, 0.15, 0.15, 0.15, BRASS, s * 0.66, 1.48, 0.28);
    }
    b.add(new THREE.OctahedronGeometry(0.16), 0xe8344a, 0, 2.92, -0.6);
  },
  anvil(g, b) {
    b.cyl(0.4, 0.45, 0.62, WOOD, 0, 0.31, 0, 9);
    for (const y of [0.14, 0.5]) b.cyl(0.455, 0.465, 0.07, IRON, 0, y, 0, 9);
    b.box(0.6, 0.12, 0.42, IRON, 0, 0.68, 0);
    b.box(0.34, 0.22, 0.28, IRON, 0, 0.84, 0);
    b.box(0.72, 0.2, 0.38, 0x5d6173, 0.04, 1.04, 0);
    b.add(new THREE.ConeGeometry(0.14, 0.42, 8), 0x5d6173, -0.5, 1.05, 0, 0, 0, PI / 2);
    b.box(0.12, 0.05, 0.4, 0x2b2d38, 0.3, 1.15, 0);
    // a blade fresh from the fire, and the hammer
    const hot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.95), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.95, 0.22) }));
    hot.position.set(-0.06, 1.17, 0.16);
    hot.rotation.y = 0.5;
    g.add(hot);
    limb(b, [0.1, 1.2, -0.2], [0.62, 1.36, 0.14], 0.035, 0.035, LIGHT, 6);
    b.box(0.17, 0.18, 0.36, STEEL, 0.12, 1.24, -0.18, 0, 0.95, 0);
  },
  dummy(g, b) {
    for (const r of [0, PI / 2]) b.box(0.9, 0.12, 0.16, DARK, 0, 0.06, 0, 0, r);
    b.cyl(0.08, 0.09, 1.1, WOOD, 0, 0.6, 0, 7);
    const STRAW = 0xd8b25c, SACK = 0xb99767;
    b.add(lathe([[0, 0], [0.26, 0.02], [0.37, 0.3], [0.35, 0.68], [0.18, 0.84], [0, 0.86]], 9), SACK, 0, 0.98, 0);
    limb(b, [-0.72, 1.6, 0], [0.72, 1.6, 0], 0.11, 0.11, SACK, 7);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) limb(b, [s * 0.7, 1.6, 0], [s * 0.95, 1.6 + rnd(-0.13, 0.13), rnd(-0.13, 0.13)], 0.03, 0.01, STRAW, 4);
    for (let i = 0; i < 9; i++) limb(b, [0.14 * Math.cos(i * 0.7), 1.02, 0.14 * Math.sin(i * 0.7)], [0.33 * Math.cos(i * 0.7), 0.82, 0.33 * Math.sin(i * 0.7)], 0.035, 0.01, STRAW, 4);
    ball(b, 0.27, 0.29, 0.26, SACK, 0, 2.1, 0);
    for (const s of [-1, 1]) for (const r of [-1, 1]) b.add(new THREE.BoxGeometry(0.14, 0.03, 0.03), DARK, s * 0.1, 2.13, 0.245, 0, 0, r * PI / 4);
    b.cyl(0.14, 0.14, 0.06, DARK, 0, 1.86, 0, 8);
    b.add(lathe([[0.3, 0], [0.31, 0.1], [0.2, 0.28], [0, 0.34]], 9), IRON, 0, 2.2, 0);
    [[0.27, 0xe6ddc8], [0.18, 0xb3263a], [0.08, 0xe6ddc8]].forEach(([r, c], i) => b.cyl(r, r, 0.05, c, 0, 1.44, 0.36 + i * 0.02, 14, PI / 2));
    item(g, 'dagger', 0.05, 1.5, 0.62, { s: 0.75, r: [PI / 2 + PI, 0, 0] });
  },

  // ---- the witch's den ----
  moon(g, b) {
    b.add(new THREE.TorusGeometry(1.06, 0.15, 6, 20), STONE, 0, 0, 0.06);
    const glass = new Bucket(new THREE.MeshBasicMaterial({ vertexColors: true }));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2, c = a + PI / 6 - 0.03, m = [0x5a3cb4, 0x3b4fc0, 0x7c48c8][i % 3];
      cut(glass, [[0.58 * Math.cos(a), 0.58 * Math.sin(a)], [1 * Math.cos(a), 1 * Math.sin(a)], [1 * Math.cos(c), 1 * Math.sin(c)], [0.58 * Math.cos(c), 0.58 * Math.sin(c)]], 0.03, m, 0, 0, 0.04);
    }
    glass.cyl(0.56, 0.56, 0.03, 0x232a78, 0, 0, 0.05, 22, PI / 2);
    for (const [x, y, s] of [[0.24, 0.2, 0.09], [0.32, -0.16, 0.06], [0.08, 0.38, 0.05], [0.1, -0.34, 0.05]]) cut(glass, [[0, s], [s * 0.25, s * 0.25], [s, 0], [s * 0.25, -s * 0.25], [0, -s], [-s * 0.25, -s * 0.25], [-s, 0], [-s * 0.25, s * 0.25]], 0.03, 0xfff2c0, x, y, 0.07);
    glass.build(g, false);
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(crescent(0.38), { depth: 0.05, bevelEnabled: false, curveSegments: 20 }), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.3, 0.75) }));
    m.position.set(-0.08, 0, 0.07);
    m.rotation.z = 0.3;
    g.add(m);
    b.add(new THREE.TorusGeometry(0.57, 0.03, 5, 22), 0x2a2733, 0, 0, 0.09);
  },
  herbs(g, b) {
    limb(b, [-1.15, 0.5, 0.25], [1.15, 0.5, 0.25], 0.05, 0.05, WOOD);
    for (const s of [-1, 1]) b.box(0.1, 0.12, 0.34, IRON, s * 0.95, 0.5, 0.13);
    [[0x6f9a4a, 0x6f9a4a], [0x8d6bc4, 0x5d8a50], [0xc9a04a, 0xc9a04a], [0x4d7f5a, 0x4d7f5a], [0xc4506a, 0x5d8a50]].forEach(([tip, leaf], i) => {
      const x = -0.86 + i * 0.43, L = 0.72 + (i % 2) * 0.18;
      limb(b, [x, 0.52, 0.25], [x, 0.22, 0.25], 0.02, 0.02, BONE, 5);
      b.cyl(0.07, 0.08, 0.1, 0xb98a55, x, 0.2, 0.25, 7);
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4, r = 0.06 + (k % 3) * 0.065, y = 0.16 - L * rnd(0.8, 1);
        const p = [x + Math.cos(a) * r, y, 0.25 + Math.sin(a) * r];
        limb(b, [x, 0.2, 0.25], p, 0.025, 0.018, leaf, 4);
        ball(b, 0.075, 0.13, 0.075, tip, p[0], p[1] + 0.02, p[2], 0);
      }
    });
  },
  tomes(g, b) {
    b.box(1.8, 2.7, 0.1, 0x3a2433, 0, 1.4, -0.4);
    for (const s of [-1, 1]) b.box(0.14, 2.8, 0.78, 0x4f3040, s * 0.92, 1.4, -0.06);
    for (const y of [0.14, 0.94, 1.74]) b.box(1.8, 0.12, 0.74, 0x6b4354, 0, y, -0.06);
    b.box(2, 0.16, 0.86, 0x4f3040, 0, 2.84, -0.04);
    const C = [0x7a2f4a, 0x3c5a8a, 0x3f7a5c, 0x6a3f92, 0xb08838, 0x2f3446, 0x9a4a32];
    [0.2, 1, 1.8].forEach((y, r) => {
      for (let x = -0.8, n = r; x < 0.66; n++) {
        const w = rnd(0.1, 0.19), h = rnd(0.44, 0.62);
        if (r === 1 && x > 0.1) break;
        if (r === 2 && x > -0.5 && x < 0.05) { x = 0.06; }
        b.box(w - 0.01, h, 0.44, C[n % C.length], x + w / 2, y + h / 2, 0.02);
        b.box(w, 0.04, 0.45, BRASS, x + w / 2, y + h * 0.78, 0.025);
        x += w;
      }
    });
    [0x6a3f92, 0x3f7a5c, 0x7a2f4a].forEach((c, i) => { b.box(0.58 - i * 0.06, 0.12, 0.42, c, 0.5, 1.07 + i * 0.13, 0.04, 0, 0.2 - i * 0.2); });
    skullAt(b, 0.5, 1.53, 0.08, 0.5);
    candle(b, g, -0.24, 1.81, 0.08, 0.24);
    candle(b, g, -0.66, 2.92, 0.05, 0.3, 0x8a5fb8);
    const open = makeItem('spellbook_open');
    open.position.set(0.3, 3, 0);
    open.rotation.x = -PI / 2;
    g.add(open);
  },
  shrooms(g, b) {
    for (let i = 0; i < 7; i++) ball(b, rnd(0.14, 0.22), 0.1, rnd(0.14, 0.22), [0x3f6a44, 0x4f7a4a][i % 2], Math.cos(i * 0.9) * 0.3, 0.05, Math.sin(i * 0.9) * 0.28);
    const caps = [[0x35b8c8, 0.75, new Bucket(glowMat(0x2aa6bc, 0.6))], [0x9a4fe0, 0.75, new Bucket(glowMat(0x8a3fd6, 0.55))]];
    const dots = new Bucket(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.15, 1.3, 1.3) }));
    [[0, 1.15, -0.1, 0.46, 0], [0.3, 0.66, 0.16, 0.3, 1], [-0.3, 0.78, 0.1, 0.27, 1], [0.02, 0.4, 0.34, 0.2, 0], [-0.33, 0.34, 0.33, 0.13, 0], [0.36, 0.28, -0.25, 0.15, 1]].forEach(([x, h, z, r, k]) => {
      horn(b, [[x * 0.7, 0, z * 0.8], [x * 0.85 + 0.03, h * 0.5, z], [x, h, z]], r * 0.32, 0xe4dccb, r * 0.2);
      caps[k][2].add(lathe([[0, r * 0.1], [r * 0.8, -r * 0.05], [r, 0.02], [r * 0.86, r * 0.42], [r * 0.45, r * 0.78], [0, r * 0.9]], 11), 0xffffff, x, h, z);
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + h * 9; ball(dots, r * 0.11, r * 0.08, r * 0.11, 0xffffff, x + Math.cos(a) * r * 0.74, h + r * 0.56, z + Math.sin(a) * r * 0.74, 0); }
    });
    for (const c of caps) c[2].build(g);
    dots.build(g, false);
  },
  skull(g, b) {
    b.cyl(0.4, 0.46, 0.14, STONE, 0, 0.07, 0, 8);
    b.cyl(0.27, 0.33, 0.66, STONE, 0, 0.46, 0, 8);
    b.cyl(0.46, 0.34, 0.16, 0xa09cae, 0, 0.86, 0, 8);
    b.box(0.5, 0.12, 0.4, PURPLE, 0.02, 1, 0, 0, 0.3);
    b.box(0.46, 0.06, 0.37, BONE, 0.02, 1, 0.02, 0, 0.3);
    skullAt(b, 0.02, 1.3, 0.03, 0.72);
    candle(b, g, 0.02, 1.52, -0.02, 0.2);
    candle(b, g, -0.34, 0.94, 0.05, 0.34);
    candle(b, g, 0.34, 0.94, 0.14, 0.18);
  },
  raven(g, b) {
    b.cyl(0.32, 0.38, 0.1, DARK, 0, 0.05, 0, 9);
    horn(b, [[0, 0.05, 0], [0.05, 0.6, 0], [-0.04, 1.1, 0.02], [0, 1.6, 0]], 0.09, WOOD, 0.07);
    horn(b, [[-0.02, 1.15, 0], [0.3, 1.34, 0], [0.38, 1.56, 0]], 0.05, WOOD, 0.02);
    horn(b, [[-0.5, 1.64, 0], [0, 1.58, 0], [0.46, 1.66, 0]], 0.06, WOOD, 0.05);
    const INK = 0x2b2c40, SHEEN = 0x3b3f66;
    b.add(new THREE.IcosahedronGeometry(1, 1).scale(0.22, 0.34, 0.25), INK, 0, 1.96, 0, 0.45);
    ball(b, 0.17, 0.17, 0.18, INK, 0, 2.3, 0.15);
    b.add(new THREE.ConeGeometry(0.075, 0.3, 5), 0x6b6675, 0, 2.28, 0.42, PI / 2 + 0.15);
    for (const s of [-1, 1]) {
      cut(b, [[0, 0.2], [0.22, 0.08], [0.18, -0.3], [0.02, -0.56], [-0.1, -0.1]], 0.06, SHEEN, s * 0.2, 2, 0.06, 0.45, 0);
      b.add(new THREE.IcosahedronGeometry(0.045, 1), 0xffd24a, s * 0.13, 2.34, 0.25);
      limb(b, [s * 0.08, 1.7, 0.04], [s * 0.08, 1.63, 0.06], 0.025, 0.03, 0x6b6675, 5);
    }
    for (const r of [-0.2, 0, 0.2]) b.add(new THREE.BoxGeometry(0.12, 0.55, 0.04), r ? SHEEN : INK, r * 0.5, 1.56, -0.22, 0.45, 0, r);
  },

  // ---- the great hall ----
  dragon(g, b) {
    cut(b, mirror([[0, -1.05], [0.6, -0.65], [0.85, 0], [0.8, 0.72], [0.35, 0.85]]), 0.12, DARK, 0, 0, 0);
    cut(b, mirror([[0, -0.94], [0.53, -0.58], [0.76, 0], [0.71, 0.64], [0.32, 0.75]]), 0.16, WOOD, 0, 0, 0);
    b.add(new THREE.IcosahedronGeometry(1, 1).scale(0.5, 0.4, 0.45), BONE, 0, 0.18, 0.46);
    b.add(new THREE.CylinderGeometry(0.2, 0.43, 1, 7).scale(1, 1, 0.72), BONE, 0, -0.06, 1.0, PI / 2 + 0.16); // snout
    b.add(new THREE.CylinderGeometry(0.14, 0.34, 1.05, 7).scale(1, 1, 0.4), 0xcdbf9c, 0, -0.5, 0.86, PI / 2 + 0.42); // jaw
    const eye = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.7, 0.15) });
    for (const s of [-1, 1]) {
      ball(b, 0.17, 0.14, 0.12, 0x1d1620, s * 0.3, 0.2, 0.76);
      const e = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 1), eye);
      e.position.set(s * 0.31, 0.19, 0.87);
      g.add(e);
      b.box(0.34, 0.1, 0.24, BONE, s * 0.29, 0.37, 0.74, 0.1, 0, s * 0.35);
      ball(b, 0.05, 0.05, 0.08, 0x1d1620, s * 0.1, -0.05, 1.49, 0);
      horn(b, [[s * 0.3, 0.42, 0.4], [s * 0.62, 0.7, 0.3], [s * 0.86, 1.05, 0.34], [s * 0.88, 1.42, 0.5]], 0.15, 0x6e5a48);
      horn(b, [[s * 0.44, 0.12, 0.36], [s * 0.8, 0.2, 0.3], [s * 1.02, 0.42, 0.34]], 0.09, 0x6e5a48);
      for (let i = 0; i < 5; i++) {
        const z = 0.78 + i * 0.16, x = s * (0.33 - i * 0.042), L = i === 4 ? 0.26 : 0.18;
        b.add(new THREE.ConeGeometry(0.045, L, 5), 0xf6efdc, x, -0.25 - i * 0.012 - L * 0.15, z, PI);
        if (i < 4) b.add(new THREE.ConeGeometry(0.035, 0.14, 5), 0xf6efdc, x * 0.82, -0.46 - i * 0.035, z - 0.02);
      }
    }
    for (let i = 0; i < 4; i++) b.add(new THREE.ConeGeometry(0.06, 0.2, 5), 0x6e5a48, 0, 0.58 - i * 0.12, 0.56 + i * 0.2, 0.3);
  },
  wheel(G, b) { // hangs from an iron arm on the wall, 1.3 out
    const g = new THREE.Group(), arm = new Bucket();
    arm.box(0.34, 0.9, 0.12, DARK, 0, -0.1, 0.06);
    limb(arm, [0, 0.2, 0.1], [0, 0.2, 1.42], 0.05, 0.045, IRON);
    horn(arm, [[0, -0.42, 0.1], [0, -0.3, 0.5], [0, 0.18, 0.86]], 0.045, IRON, 0.035);
    ball(arm, 0.07, 0.07, 0.07, IRON, 0, 0.2, 1.44);
    arm.build(G);
    g.position.set(0, 0.17, 1.3);
    g.scale.setScalar(0.85);
    G.add(g);
    const outer = b;
    b = new Bucket();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2; b.box(0.5, 0.15, 0.17, WOOD, Math.cos(a) * 0.9, -1.5, Math.sin(a) * 0.9, 0, -a + PI / 2); }
    for (const r of [0, PI / 2]) b.box(1.75, 0.1, 0.13, DARK, 0, -1.5, 0, 0, r);
    b.cyl(0.18, 0.18, 0.22, IRON, 0, -1.5, 0, 8);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2 + 0.39, x = Math.cos(a) * 0.9, z = Math.sin(a) * 0.9;
      b.cyl(0.14, 0.1, 0.07, IRON, x, -1.39, z, 8);
      candle(b, g, x, -1.37, z, 0.24);
      if (i % 2) limb(b, [x, -1.45, z], [0, -0.6, 0], 0.022, 0.022, IRON, 4);
    }
    for (let i = 0; i < 5; i++) b.add(new THREE.TorusGeometry(0.06, 0.02, 4, 8), IRON, 0, -0.56 + i * 0.13, 0, 0, i % 2 ? PI / 2 : 0);
    b.build(g);
    outer.box(0.1, 0.1, 0.1, DARK, 0, -0.1, 0.05);
  },
  brazier(g, b) {
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; limb(b, [Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4], [Math.cos(a + PI) * 0.16, 0.95, Math.sin(a + PI) * 0.16], 0.045, 0.045, IRON, 6); }
    b.add(lathe([[0, 0], [0.28, 0.04], [0.34, 0.16], [0, 0.16]], 10), IRON, 0, 0.84, 0);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; limb(b, [Math.cos(a) * 0.32, 0.95, Math.sin(a) * 0.32], [Math.cos(a) * 0.43, 1.42, Math.sin(a) * 0.43], 0.03, 0.03, IRON, 5); b.add(new THREE.ConeGeometry(0.05, 0.14, 4), IRON, Math.cos(a) * 0.44, 1.5, Math.sin(a) * 0.44); }
    b.add(new THREE.TorusGeometry(0.4, 0.035, 5, 16), IRON, 0, 1.3, 0, PI / 2);
    for (let i = 0; i < 6; i++) limb(b, [Math.cos(i) * 0.2, 1, Math.sin(i) * 0.2], [Math.cos(i + 2.6) * 0.22, 1.28, Math.sin(i + 2.6) * 0.22], 0.07, 0.06, DARK, 6);
    flame(g, 0, 1.1, 0, 0.85, true);
    for (let i = 0; i < 4; i++) flame(g, Math.cos(i * 1.6) * 0.2, 1.1, Math.sin(i * 1.6) * 0.2, 0.5, true);
  },
  feast(g, b) {
    b.box(2.9, 0.14, 0.95, LIGHT, 0, 1.02, 0);
    for (const s of [-1, 1]) {
      b.box(0.16, 0.95, 0.7, WOOD, s * 1.1, 0.5, 0);
      b.box(0.2, 0.12, 0.9, DARK, s * 1.1, 0.06, 0);
      b.box(2.6, 0.11, 0.36, WOOD, 0, 0.52, s * 0.78);
      for (const x of [-1, 1]) b.box(0.12, 0.5, 0.3, DARK, x, 0.25, s * 0.78);
    }
    b.add(new THREE.BoxGeometry(2.96, 0.03, 0.4), RED, 0, 1.1, 0);
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.03, 0.4, 0.4), RED, s * 1.47, 0.9, 0);
    // roast, bread, cheese, fruit
    b.cyl(0.38, 0.3, 0.05, STEEL, 0, 1.14, 0, 12);
    ball(b, 0.3, 0.2, 0.21, 0xa8622e, 0, 1.33, 0);
    for (const s of [-1, 1]) { limb(b, [s * 0.18, 1.3, 0.1], [s * 0.36, 1.42, 0.16], 0.09, 0.05, 0x9a5526); limb(b, [s * 0.36, 1.42, 0.16], [s * 0.43, 1.46, 0.18], 0.03, 0.04, BONE, 5); }
    for (const [x, z, r] of [[-0.68, 0.2, 0.3], [-0.6, -0.18, -0.4]]) b.add(new THREE.CapsuleGeometry(0.1, 0.24, 2, 7), 0xcf8f48, x, 1.19, z, PI / 2, 0, r + 1.2);
    cut(b, [[0, 0], [0.4, 0], [0.4, 0.18], [0, 0.04]], 0.22, 0xf0c24a, 0.55, 1.12, -0.32);
    b.cyl(0.22, 0.14, 0.1, WOOD, 0.95, 1.16, 0.16, 9);
    for (let i = 0; i < 5; i++) ball(b, 0.085, 0.085, 0.085, i % 2 ? 0x7fae3c : 0xc22f3a, 0.95 + Math.cos(i * 1.3) * 0.1, 1.27 + (i === 4) * 0.08, 0.16 + Math.sin(i * 1.3) * 0.1);
    for (const [x, z] of [[-1.15, 0.28], [-1.05, -0.3], [0.5, 0.3], [1.25, -0.28]]) item(g, 'mug_full', x, 1.27, z, { s: 0.6, r: [0, x * 3, 0] });
    for (const x of [-0.98, 0.46]) candle(b, g, x, 1.11, x < 0 ? 0.02 : 0, 0.3);
  },
  kegs(g, b) {
    const keg = (x, y, r, L) => {
      b.add(lathe([[0, 0], [r * 0.84, 0], [r, L * 0.3], [r, L * 0.7], [r * 0.84, L], [0, L]], 12), WOOD, x, y, -L / 2, PI / 2);
      for (const k of [0.16, 0.84]) b.add(new THREE.TorusGeometry(r * 0.95, 0.035, 5, 16), IRON, x, y, (k - 0.5) * L);
      b.cyl(r * 0.78, r * 0.78, 0.04, LIGHT, x, y, L / 2, 12, PI / 2);
      limb(b, [x, y - r * 0.3, L / 2], [x, y - r * 0.3, L / 2 + 0.16], 0.04, 0.04, BRASS, 6);
      b.box(0.04, 0.16, 0.05, BRASS, x, y - r * 0.3 + 0.09, L / 2 + 0.13);
    };
    for (const s of [-1, 1]) { b.box(1.95, 0.14, 0.14, DARK, 0, 0.07, s * 0.3); for (const x of [-0.95, 0, 0.95]) b.box(0.14, 0.22, 0.16, DARK, x, 0.18, s * 0.3); }
    keg(-0.48, 0.56, 0.44, 0.9); keg(0.48, 0.56, 0.44, 0.9); keg(0, 1.3, 0.4, 0.84);
    item(g, 'mug_full', 0.64, 1.16, 0.1, { s: 0.6, r: [0, 0.6, 0] });
  },
  bear(g, b) {
    const half = [[0.24, 1.02], [0.36, 0.72], [0.62, 0.74], [0.9, 0.98], [1.08, 0.9], [1.06, 0.66], [0.82, 0.36], [0.76, 0], [0.84, -0.4], [1.1, -0.78], [1.12, -1.04], [0.9, -1.1], [0.62, -0.84], [0.3, -0.84], [0.1, -1]];
    const hide = (k, h, c) => b.add(new THREE.ExtrudeGeometry(new THREE.Shape(mirror(half).map(([x, y]) => new THREE.Vector2(x * k, y * k))), { depth: h, bevelEnabled: false }), c, 0, 0, 0, -PI / 2, 0, PI / 2, 0.02);
    hide(1, 0.04, 0x4a2d1d);
    hide(0.9, 0.055, 0x6d452b);
    hide(0.6, 0.065, 0x7d5234);
    // the head lies at the left end, looking out
    const H = (x, y, z) => [-0.92 - x, y, z];
    b.add(new THREE.IcosahedronGeometry(1, 1).scale(0.32, 0.25, 0.3), 0x6d452b, ...H(0.12, 0.24, 0));
    b.add(new THREE.IcosahedronGeometry(1, 1).scale(0.2, 0.13, 0.16), 0x946644, ...H(0.4, 0.18, 0));
    ball(b, 0.06, 0.05, 0.07, 0x1d1620, ...H(0.58, 0.23, 0));
    for (const s of [-1, 1]) {
      ball(b, 0.07, 0.11, 0.11, 0x5a3823, ...H(0, 0.46, s * 0.2));
      ball(b, 0.035, 0.04, 0.035, 0x1d1620, ...H(0.34, 0.33, s * 0.12));
      b.add(new THREE.ConeGeometry(0.025, 0.1, 5), 0xf6efdc, ...H(0.5, 0.08, s * 0.08), PI);
    }
  },
};
export const GLOW = {
  moon: [0, 0, 0.9, 12, 6, 0x8a7bff], skull: [0, 2.2, 0.9, 5, 5, 0xffa04a], tomes: [0, 3.2, 0.8, 7, 5, 0xffa04a],
  shrooms: [0, 1.2, 1.1, 8, 5, 0x5ad0ff], dragon: [0, 0.2, 1.6, 2, 3, 0xff7a2e], wheel: [0, -1.5, 1.5, 11, 8, 0xffa04a],
  brazier: [0, 2, 0.8, 11, 8, 0xff7a2e], feast: [0, 2.3, 0.3, 4, 5, 0xffa04a], anvil: [0, 1.5, 0.3, 5, 3, 0xff7a2e],
};
export function buildDecor(type) {
  const g = new THREE.Group(), b = new Bucket();
  reseed(type.length * 977 + type.charCodeAt(0) * 31 + type.charCodeAt(1));
  BUILD[type](g, b);
  b.build(g, !DECOR[type].flat);
  return g;
}
