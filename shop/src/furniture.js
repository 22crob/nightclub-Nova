// The 3D furniture. Every piece is built round its own centre with its front facing +z.
import * as THREE from 'three';
import { Bucket, makePotion, POTIONS, rnd, reseed } from './build.js';
import { makeItem, makeChar, clips } from './models.js';
import { ITEMS, FURNITURE } from './data.js';
import { makeArm } from './arms.js';
import { DECOR, GLOW } from './decor.js';
import { suit } from './armor.js';
import './magma.js';
import { moving } from './motion.js';

const WOOD = 0x8a5233, DARK = 0x5a3424, LIGHT = 0xb67a48, STONE = 0x8a8796, IRON = 0x4c4f5e, BRASS = 0xd9a441;
const PI = Math.PI;

export { moving };
const flameGeo = new THREE.LatheGeometry(
  [[0, 0], [0.3, 0.12], [0.36, 0.34], [0.2, 0.7], [0, 1.15]].map((p) => new THREE.Vector2(...p)), 7);
const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.3, 1.6, 0.45) });
const fireMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.2, 0.28) });
export function flame(parent, x, y, z, s, big = false) {
  const m = new THREE.Mesh(flameGeo, big ? fireMat : flameMat);
  m.position.set(x, y, z);
  const p = Math.random() * 9;
  m.userData.tick = (t) => {
    const k = Math.sin(t * 9 + p * 7) * 0.08 + Math.sin(t * 17 + p) * 0.05;
    m.scale.set(s * (1 - k), s * (1 + k * 1.6), s * (1 - k));
  };
  m.userData.tick(0);
  parent.add(m);
  moving.add(m);
}
export function dispose(group) {
  group.removeFromParent();
  group.traverse((o) => { moving.delete(o); if (o.userData.own) o.geometry.dispose(); });
}
const finish = (b, g, shadow) => { b.build(g, shadow).userData.own = true; };

const candle = (b, g, x, y, z, h) => {
  b.cyl(0.15, 0.17, 0.05, IRON, x, y + 0.025, z);
  b.cyl(0.07, 0.08, h, 0xf2e6c8, x, y + 0.05 + h / 2, z, 8);
  flame(g, x, y + h + 0.06, z, 0.17);
};
const lathe = (pts, n = 12) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), n);

// Where goods sit: [x, y, z, turn, lean back, scale]
const SLOTS = {};
const shelfSlots = (n, w) => [0.36, 1.16, 1.96].flatMap((y) => Array.from({ length: n }, (_, i) => [-w / 2 + (w / n) * (i + 0.5), y, 0.05, 0, 0, 1]));
SLOTS.shelf = shelfSlots(4, 1.7);
SLOTS.bigshelf = shelfSlots(7, 2.75);
SLOTS.rack = Array.from({ length: 6 }, (_, i) => [-0.78 + i * 0.31, 0.75, 0.16, PI / 2, 0.14, 0.72]);
SLOTS.bigrack = [0, 1].flatMap((r) => Array.from({ length: 7 }, (_, i) => [-1.2 + i * 0.4, 0.62 + r * 1.55, 0.3 - r * 0.2, PI / 2, 0.1, 0.68]));
SLOTS.shields = [0, 1].flatMap((r) => [-0.62, 0, 0.62].map((x) => [x, 0.78 + r * 0.98, 0.28 - r * 0.24, 0, -0.2, 0.66]));
SLOTS.table = [[-0.72, 0.18], [-0.24, 0.18], [0.24, 0.18], [0.72, 0.18], [-0.72, -0.24], [-0.24, -0.24], [0.24, -0.24], [0.72, -0.24]].map(([x, z]) => [x, 1.2, z, 0, 0, 0.8]);
SLOTS.barrel = [[-0.16, -0.14], [0.16, -0.14], [-0.16, 0.16], [0.16, 0.16]].map(([x, z], i) => [x, 1.35, z, i * 1.6, 0.1 * (i % 2 ? 1 : -1), 0.8]);
export const slotsOf = (type) => SLOTS[type]?.length ?? 0;

export function modelOf(id) {
  const [name, key] = ITEMS[id].model.split(':');
  if (name === 'arm') return makeArm(key);
  return key ? makePotion(key, { amber: 1, purple: 2, green: 2, bronze: 1, sky: 2, orange: 1, teal: 2 }[key] ?? 0) : makeItem(name);
}
function stand(type, slot, id) {
  const [x, y, z, turn, lean, s] = SLOTS[type][slot];
  const o = modelOf(id), holder = new THREE.Group();
  const size = ['hero', 'greataxe', 'frost', 'ember'].includes(id) ? s * 0.8 : s;
  if (type === 'table') { // wands and books lie down
    o.rotation.set(0, 0, PI / 2);
    holder.rotation.y = id === 'wand' ? PI / 2 : 0.25;
    if (id === 'wand') o.position.x = 0.2;
    else o.position.y = 0.06;
  } else o.rotation.x = -lean;
  if (type !== 'table') holder.rotation.y = id === 'bow' || id === 'thorn' || id === 'xbow' || id === 'siege' ? turn + 0.5 : turn;
  if (id === 'xbow' || id === 'siege') o.rotation.x = -PI / 2;
  holder.position.set(x, y, z);
  holder.scale.setScalar(size);
  holder.add(o);
  return holder;
}

const BUILD = {
  counter(g, b) {
    b.box(2.8, 1.1, 0.75, WOOD, 0, 0.55, 0.55);
    b.box(3, 0.16, 0.95, LIGHT, 0, 1.18, 0.55);
    for (let i = 0; i < 3; i++) b.box(0.8, 0.76, 0.08, LIGHT, -0.9 + i * 0.9, 0.55, 0.94);
    b.box(2.8, 0.4, 1.1, DARK, 0, 0.2, -0.42);
    candle(b, g, -1.25, 1.26, 0.5, 0.35);
    b.box(0.55, 0.32, 0.42, DARK, 1.05, 1.42, 0.5);
    b.box(0.6, 0.09, 0.46, BRASS, 1.05, 1.62, 0.5);
    for (let i = 0; i < 9; i++) b.cyl(0.08, 0.08, 0.04, 0xffc83d, 0.52 + rnd(-0.12, 0.12), 1.28 + (i % 3) * 0.04, 0.62 + rnd(-0.1, 0.1), 9);
    const book = makeItem('spellbook_open');
    book.position.set(-0.45, 1.36, 0.55);
    book.rotation.x = -PI / 2;
    book.scale.setScalar(0.85);
    g.add(book);
  },
  shelf(g, b, w = 2) {
    b.box(w - 0.1, 2.75, 0.1, DARK, 0, 1.38, -0.42);
    for (const s of [-1, 1]) b.box(0.13, 2.85, 0.8, WOOD, s * (w / 2 - 0.08), 1.42, -0.06);
    for (const y of [0.28, 1.08, 1.88]) b.box(w - 0.15, 0.12, 0.78, LIGHT, 0, y, -0.06);
    b.box(w, 0.16, 0.9, DARK, 0, 2.85, -0.04);
  },
  bigshelf(g, b) {
    BUILD.shelf(g, b, 3);
    b.box(1.3, 0.3, 0.3, BRASS, 0, 3.05, 0.1);
    for (const s of [-1, 1]) b.add(new THREE.IcosahedronGeometry(0.14, 1), BRASS, s * 1.35, 3.06, 0.1);
  },
  rack(g, b) {
    for (const s of [-1, 1]) {
      b.box(0.14, 1.9, 0.16, WOOD, s * 0.93, 0.95, -0.2);
      b.box(0.16, 0.14, 0.9, WOOD, s * 0.93, 0.07, 0);
    }
    b.box(1.95, 0.12, 0.14, LIGHT, 0, 1.55, -0.1);
    b.box(1.95, 0.3, 0.55, LIGHT, 0, 0.28, 0.14);
    b.box(1.95, 0.14, 0.16, WOOD, 0, 1.92, -0.2);
  },
  bigrack(g, b) {
    b.box(2.95, 3.4, 0.14, DARK, 0, 1.7, -0.4);
    b.box(2.95, 0.34, 0.7, WOOD, 0, 0.18, 0.1);
    b.box(2.95, 0.22, 0.4, LIGHT, 0, 1.78, -0.12);
    b.box(3, 0.18, 0.3, BRASS, 0, 3.45, -0.36);
    for (const s of [-1, 1]) b.box(0.16, 3.4, 0.3, WOOD, s * 1.42, 1.7, -0.34);
  },
  shields(g, b) {
    for (const s of [-1, 1]) {
      b.box(0.12, 2.3, 0.14, WOOD, s * 0.93, 1.13, -0.3, -0.12);
      b.box(0.14, 0.12, 0.9, WOOD, s * 0.93, 0.06, 0);
    }
    for (const [y, z] of [[0.36, 0.22], [1.36, -0.02]]) b.box(1.95, 0.12, 0.36, LIGHT, 0, y, z);
    b.box(1.95, 0.14, 0.16, WOOD, 0, 2.25, -0.42);
  },
  table(g, b) {
    b.box(2, 0.14, 1, LIGHT, 0, 1.02, 0);
    for (const x of [-0.85, 0.85]) for (const z of [-0.35, 0.35]) b.box(0.16, 1, 0.16, WOOD, x, 0.5, z);
    b.add(new THREE.BoxGeometry(1.5, 0.03, 1.04), 0x5b2a7a, 0, 1.1, 0, 0, 0, 0, 0);
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(1.5, 0.4, 0.03), 0x5b2a7a, 0, 0.91, s * 0.52, 0, 0, 0, 0);
  },
  barrel(g, b) {
    b.add(lathe([[0, 0], [0.37, 0], [0.46, 0.32], [0.46, 0.72], [0.38, 1.05], [0.32, 1.05], [0.32, 0.92], [0, 0.92]]), WOOD, 0, 0, 0);
    for (const y of [0.24, 0.82]) b.add(new THREE.TorusGeometry(0.445, 0.04, 5, 14), IRON, 0, y, 0, PI / 2);
  },
  plant(g, b) {
    b.add(lathe([[0, 0], [0.25, 0], [0.36, 0.5], [0.4, 0.5], [0.4, 0.6], [0.3, 0.6], [0, 0.55]], 9), 0xb5603f, 0, 0, 0);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4, tilt = 0.25 + (i % 4) * 0.22, len = rnd(0.8, 1.1);
      b.add(new THREE.ConeGeometry(0.13, len, 4), i % 2 ? 0x4f9a55 : 0x357a4a, Math.sin(a) * Math.sin(tilt) * len * 0.5,
        0.55 + Math.cos(tilt) * len * 0.5, Math.cos(a) * Math.sin(tilt) * len * 0.5, tilt * Math.cos(a), 0, -tilt * Math.sin(a));
    }
  },
  candles(g, b) {
    b.cyl(0.28, 0.34, 0.1, IRON, 0, 0.05, 0);
    b.cyl(0.05, 0.05, 1.6, IRON, 0, 0.85, 0, 7);
    b.box(0.8, 0.07, 0.07, IRON, 0, 1.35, 0);
    candle(b, g, 0, 1.62, 0, 0.3);
    for (const s of [-1, 1]) candle(b, g, s * 0.36, 1.36, 0, 0.25);
  },
  rug(g, b, w = 3, d = 2, cols = [0x8c2f3d, BRASS, 0x8c2f3d]) {
    cols.forEach((c, i) => b.add(new THREE.BoxGeometry(w - 0.1 - i * 0.28, 0.03, d - 0.1 - i * 0.28), c, 0, 0.015 + i * 0.008, 0, 0, 0, 0, 0));
    b.add(new THREE.BoxGeometry(0.55, 0.03, 0.55), BRASS, 0, 0.04, 0, 0, PI / 4, 0, 0);
  },
  bigrug(g, b) { BUILD.rug(g, b, 3, 3, [0x3c2354, BRASS, 0x5b2a7a]); },
  chest(g, b) {
    b.box(0.95, 0.5, 0.6, WOOD, 0, 0.25, 0);
    b.box(0.98, 0.16, 0.2, LIGHT, 0, 0.95, -0.42, -0.5);
    b.box(0.95, 0.5, 0.14, WOOD, 0, 0.72, -0.34, -0.35);
    for (const x of [-0.36, 0.36]) b.box(0.1, 0.54, 0.64, BRASS, x, 0.26, 0);
    for (let i = 0; i < 26; i++) b.cyl(0.09, 0.09, 0.04, 0xffc83d, rnd(-0.36, 0.36), 0.52 + rnd(0, 0.1), rnd(-0.2, 0.22), 8, rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5));
    b.add(new THREE.OctahedronGeometry(0.12), 0xe8344a, 0.18, 0.66, 0.08);
    b.add(new THREE.OctahedronGeometry(0.1), 0x3a8bff, -0.2, 0.65, 0.02);
  },
  banner(g, b) {
    b.cyl(0.28, 0.34, 0.1, IRON, 0, 0.05, 0);
    b.cyl(0.05, 0.05, 3, DARK, 0, 1.5, 0, 7);
    b.box(0.9, 0.08, 0.08, LIGHT, 0, 2.85, 0.06);
    b.add(new THREE.BoxGeometry(0.76, 1.7, 0.04), 0x8c2f3d, 0, 2, 0.1, 0, 0, 0, 0);
    b.add(new THREE.BoxGeometry(0.32, 0.32, 0.05), 0xffc83d, 0, 2.2, 0.12, 0, 0, PI / 4, 0);
    b.add(new THREE.IcosahedronGeometry(0.1, 1), BRASS, 0, 3.05, 0);
  },
  orb(g, b) {
    b.cyl(0.3, 0.4, 0.14, STONE, 0, 0.07, 0, 8);
    b.cyl(0.2, 0.25, 0.9, STONE, 0, 0.55, 0, 8);
    b.cyl(0.38, 0.24, 0.16, BRASS, 0, 1.05, 0, 8);
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.33, 2),
      new THREE.MeshStandardMaterial({ color: 0x8a6bff, emissive: 0x6a3cff, emissiveIntensity: 1.5, roughness: 0.1 }));
    orb.userData = { own: true, tick: (t) => { orb.position.y = 1.48 + Math.sin(t * 1.4) * 0.05; orb.rotation.y = t * 0.5; } };
    orb.userData.tick(0);
    g.add(orb);
    moving.add(orb);
  },
  cauldron(g, b) {
    b.add(lathe([[0, 0.3], [0.5, 0.38], [0.76, 0.78], [0.64, 1.2], [0.74, 1.3], [0.62, 1.3], [0.54, 1.1], [0, 1.1]]), 0x3c3d4d, 0, 0, 0);
    for (let i = 0; i < 3; i++) b.cyl(0.07, 0.07, 0.5, IRON, Math.cos(i * 2.1) * 0.42, 0.22, Math.sin(i * 2.1) * 0.42, 6);
    for (let i = 0; i < 5; i++) b.cyl(0.08, 0.08, 0.8, DARK, Math.cos(i * 1.26) * 0.3, 0.14, Math.sin(i * 1.26) * 0.3, 6, PI / 2, 0, i);
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.7, 0.5) });
    const brew = new THREE.Mesh(new THREE.CircleGeometry(0.6, 14), mat);
    brew.rotation.x = -PI / 2;
    brew.position.y = 1.18;
    // a finished brew colours the pot and makes it boil up for a moment
    const to = mat.color.clone();
    let boil = 0, last = 0;
    g.userData.splash = (key) => { to.set(key ? POTIONS[key] : 0x6b6258).multiplyScalar(key ? 1.15 : 0.8); boil = 1; };
    brew.userData = { own: true, tick: (t) => {
      const dt = Math.min(0.1, Math.max(0, t - last));
      last = t;
      mat.color.lerp(to, Math.min(1, dt * 7));
      boil = Math.max(0, boil - dt * 0.35);
    } };
    moving.add(brew);
    g.add(brew);
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 1), mat), a = i * 0.9, r = 0.08 + (i % 4) * 0.11;
      m.userData = { own: true, tick: (t) => {
        const p = ((t + i * 0.29) % 2) / 2;
        m.position.set(Math.cos(a) * r, 1.18 + p * (0.9 + boil * 0.9), Math.sin(a) * r);
        m.scale.setScalar(Math.sin(p * PI) * (1.1 + boil * 1.8) + 0.001);
      } };
      m.userData.tick(0);
      g.add(m);
      moving.add(m);
    }
  },
  // the blacksmith stands behind the anvil, at SMITH in walk.js
  forge(g, b) {
    for (let r = 0; r < 3; r++) for (const s of [-1, 1]) b.box(0.36, 0.44, 1.5, STONE, -0.75 + s * 0.5, 0.22 + r * 0.45, -0.15, 0, 0, 0, 0.1);
    b.box(1.36, 0.5, 1.5, 0x3a3038, -0.75, 0.25, -0.15);
    b.box(0.7, 1.4, 0.08, 0x1d1620, -0.75, 0.9, -0.84);
    b.box(1.5, 0.2, 1.62, IRON, -0.75, 1.45, -0.15);
    for (let r = 0; r < 4; r++) b.box(1.24 - r * 0.2, 0.46, 1.24 - r * 0.22, STONE, -0.75, 1.76 + r * 0.45, -0.3, 0, 0, 0, 0.1);
    for (let i = 0; i < 9; i++) b.add(new THREE.IcosahedronGeometry(0.11, 0), i % 3 ? 0x2a2328 : 0x6b2c1c, -1 + (i % 5) * 0.13, 0.54, -0.2 + Math.floor(i / 5) * 0.3);
    flame(g, -0.75, 0.5, 0.05, 0.75, true);
    flame(g, -0.95, 0.5, 0.25, 0.45, true);
    flame(g, -0.55, 0.5, 0.25, 0.5, true);
    // anvil, water barrel, a hot bar
    b.cyl(0.3, 0.34, 0.5, WOOD, 0.85, 0.25, 0.45, 9);
    b.cyl(0.345, 0.35, 0.07, IRON, 0.85, 0.36, 0.45, 9);
    b.box(0.4, 0.2, 0.26, IRON, 0.85, 0.6, 0.45);
    b.box(0.74, 0.17, 0.34, 0x5d6173, 0.85, 0.78, 0.45);
    b.add(new THREE.ConeGeometry(0.12, 0.34, 8), 0x5d6173, 0.34, 0.79, 0.45, 0, 0, PI / 2);
    b.cyl(0.25, 0.2, 0.55, WOOD, 0.1, 0.28, 0.72, 9);
    b.cyl(0.255, 0.25, 0.06, IRON, 0.1, 0.45, 0.72, 9);
    b.cyl(0.2, 0.2, 0.02, 0x3f8fc4, 0.1, 0.55, 0.72, 9);
    const hot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.1), fireMat);
    hot.position.set(0.9, 0.89, 0.47);
    hot.userData.own = true;
    g.add(hot);
    // sparks fly when the hammer lands
    const s = new Bucket(flameMat);
    for (let i = 0; i < 12; i++) { const a = i * 0.55, r = 0.15 + (i % 4) * 0.11; s.box(0.035, 0.035, 0.035, 0xffffff, Math.cos(a) * r, (i % 5) * 0.1, Math.sin(a) * r * 0.7); }
    const sparks = s.build(g, false);
    sparks.userData.own = true;
    sparks.position.set(0.9, 0.92, 0.47);
    sparks.visible = false;
    let hit = false, at = -9;
    g.userData.spark = () => { hit = true; };
    sparks.userData.tick = (t) => { if (hit) { hit = false; at = t; } const k = (t - at) / 0.28; sparks.visible = k >= 0 && k < 1; sparks.scale.setScalar(0.5 + k); };
    moving.add(sparks);
  },
  hearth(g, b) {
    for (let r = 0; r < 4; r++) for (const s of [-1, 1]) b.box(0.55, 0.42, 0.86, STONE, s * 1.1, 0.22 + r * 0.44, 0, 0, 0, 0, 0.1);
    b.box(2.8, 0.42, 0.88, STONE, 0, 1.98, 0);
    b.box(3, 0.16, 1, LIGHT, 0, 2.27, 0);
    for (let r = 0; r < 4; r++) b.box(1.9 - r * 0.16, 0.46, 0.7, STONE, 0, 2.6 + r * 0.47, -0.12, 0, 0, 0, 0.1);
    b.box(1.8, 1.8, 0.08, 0x1d1620, 0, 0.9, -0.38);
    b.box(1.8, 0.08, 0.86, STONE, 0, 0.04, 0);
    for (const [x, r] of [[-0.2, 0.4], [0.2, -0.4]]) b.cyl(0.1, 0.1, 1, DARK, x, 0.2, 0, 7, 0, r, PI / 2);
    flame(g, 0, 0.24, 0, 0.9, true);
    flame(g, -0.42, 0.22, 0.05, 0.6, true);
    flame(g, 0.42, 0.22, 0.05, 0.65, true);
    candle(b, g, -1.15, 2.35, 0.1, 0.35);
    candle(b, g, 1.15, 2.35, 0.1, 0.25);
  },
  statue(g, b) {
    b.box(0.96, 0.4, 0.96, STONE, 0, 0.2, 0);
    b.box(0.6, 0.16, 0.04, BRASS, 0, 0.2, 0.48);
    const k = makeChar('Knight');
    const mixer = new THREE.AnimationMixer(k);
    mixer.clipAction(clips.Idle_A).play();
    mixer.update(0.01);
    const mat = new THREE.MeshStandardMaterial({ color: 0xa9a8b8, roughness: 0.9, flatShading: true });
    k.traverse((o) => { if (o.isMesh) o.material = mat; });
    k.position.y = 0.4;
    k.scale.setScalar(0.85);
    g.add(k);
  },
};
// Lights a piece brings: [x, y, z, power, reach, colour]
const LIGHT_OF = {
  candles: [0, 2.2, 0.3, 12, 7, 0xffa04a], orb: [0, 2, 0.2, 8, 5, 0x9a6bff],
  cauldron: [0, 2, 0, 9, 5, 0x5cff7a], forge: [-0.75, 1, 1.1, 26, 8, 0xff7a2e],
  rootbound: [0, 1.7, 1, 5, 4, 0xffc45a], watchrobe: [0, 1.6, 1.3, 9, 5, 0x9a4dff], dragonscale: [0, 1.8, 1.1, 6, 4, 0xff7a2a], magmaheart: [0, 1.5, 1.3, 11, 5, 0xff5a1a], hearth: [0, 1.2, 1.1, 34, 11, 0xff7a2e],
};
export const lightOf = (type) => LIGHT_OF[type] ?? GLOW[type];

export function buildPiece(type) {
  const g = new THREE.Group(), b = new Bucket();
  reseed(type.length * 977 + type.charCodeAt(0) * 31);
  if (FURNITURE[type].made) suit(type, g);
  else { (BUILD[type] ?? DECOR[type])(g, b); finish(b, g, !FURNITURE[type].flat); }
  g.scale.setScalar(FURNITURE[type].scale ?? 1);
  g.userData.goods = [];
  return g;
}

// Make a display show exactly what its record holds.
export function syncGoods(group, rec) {
  const goods = group.userData.goods;
  rec.items?.forEach((id, i) => {
    if (goods[i]?.id === id) return;
    goods[i]?.obj.removeFromParent();
    goods[i] = null;
    if (!id) return;
    const obj = stand(rec.type, i, id);
    group.add(obj);
    goods[i] = { id, obj };
  });
}
