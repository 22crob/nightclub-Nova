// The shop itself: walls, furniture, stock, fire and lights.
import * as THREE from 'three';
import { Bucket, PotionSet, POTIONS, rnd } from './build.js';
import { makeItem } from './models.js';

export const ROOM = { x: 8, z: 6, h: 4.9 };
export const DOOR = { z: 3.2, half: 1.15, h: 3.3 };
const WOOD = 0x8a5233, DARK = 0x5a3424, LIGHT = 0xb67a48, PLASTER = 0xdcc49a, STONE = 0x8a8796, IRON = 0x4c4f5e;
const KEYS = Object.keys(POTIONS);

// What the walking code must go round: [centre x, centre z, width, depth]
export const OBSTACLES = [
  [4.6, -2.2, 5.6, 1.1],   // counter
  [-7.2, -1.6, 1.6, 3.0],  // fireplace
  [-2.9, 0.4, 3.2, 1.5],   // magic table
  [1.6, 3.5, 3.0, 1.2],    // potion stand
  [7.0, 3.6, 1.5, 3.4],    // barrels
  [6.9, 0.7, 1.5, 1.5],    // cauldron
  [-3.6, -5.6, 6.6, 0.8],  // weapon wall ledge
  [4.6, -5.5, 5.8, 1.0],   // shelves behind the keeper
];

function place(parent, name, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) {
  const o = makeItem(name);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.scale.setScalar(s);
  parent.add(o);
  return o;
}

// A wall built along local x, facing local +z, with optional openings.
function wall(scene, len, pos, ry, { gap, windows = [] } = {}) {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = ry;
  scene.add(g);
  const b = new Bucket();
  const h = ROOM.h, x0 = -len / 2;
  const holes = windows.map((w) => ({ a: w - 0.85, b: w + 0.85, y0: 1.9, y1: 3.7 }));
  if (gap) holes.push({ a: gap.x - gap.half, b: gap.x + gap.half, y0: 0, y1: gap.h });
  const inHole = (x, y) => holes.some((o) => x > o.a && x < o.b && y > o.y0 && y < o.y1);
  // plaster, in strips between the openings
  const xs = [x0, ...holes.flatMap((o) => [o.a, o.b]), -x0].sort((p, q) => p - q);
  for (let i = 0; i < xs.length - 1; i++) {
    const w = xs[i + 1] - xs[i], cx = (xs[i] + xs[i + 1]) / 2;
    if (w < 0.01) continue;
    const o = holes.find((q) => cx > q.a && cx < q.b);
    const spans = o ? [[0, o.y0], [o.y1, h]] : [[0, h]];
    for (const [a, c] of spans) {
      if (c - a > 0.01) b.add(new THREE.BoxGeometry(w, c - a, 0.24), PLASTER, cx, (a + c) / 2, -0.16, 0, 0, 0, 0);
    }
  }
  // rough stone footing
  for (let row = 0; row < 3; row++) {
    for (let x = x0 + (row % 2) * 0.3; x < -x0 - 0.1;) {
      const w = Math.min(rnd(0.55, 1.05), -x0 - x);
      if (!inHole(x, 0.2) && !inHole(x + w, 0.2) && !inHole(x + w / 2, 0.2)) {
        b.box(w - 0.05, 0.37, 0.42, STONE, x + w / 2, 0.2 + row * 0.4, -0.1 + rnd(-0.03, 0.03), 0, 0, 0, 0.09);
      }
      x += w;
    }
  }
  // timber frame
  b.box(len + 0.3, 0.32, 0.5, DARK, 0, h, -0.1);
  const rail = gap ? [[x0, gap.x - gap.half], [gap.x + gap.half, -x0]] : [[x0, -x0]];
  for (const [p, q] of rail) b.box(q - p, 0.2, 0.44, DARK, (p + q) / 2, 1.32, -0.08);
  for (let x = x0; x <= -x0 + 0.01; x += len / Math.round(len / 2.7)) {
    if (!holes.some((o) => x > o.a - 0.15 && x < o.b + 0.15)) b.box(0.3, h, 0.46, DARK, x, h / 2, -0.1);
  }
  for (const o of holes) {
    const top = o.y1 + 0.1, mid = (o.y0 + o.y1) / 2, cx = (o.a + o.b) / 2;
    b.box(o.b - o.a + 0.6, 0.28, 0.55, WOOD, cx, top, -0.08);
    for (const x of [o.a - 0.08, o.b + 0.08]) b.box(0.26, o.y1 - o.y0 + 0.1, 0.55, WOOD, x, mid, -0.08);
    if (o.y0 > 0) {
      b.box(o.b - o.a + 0.6, 0.2, 0.75, WOOD, cx, o.y0 - 0.06, 0);
      b.box(0.09, 1.8, 0.1, DARK, cx, mid, -0.16);
      b.box(1.7, 0.09, 0.1, DARK, cx, mid, -0.16);
    }
  }
  b.build(g);
  for (const o of holes) {
    if (o.y0 === 0) continue;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.8), paneMat);
    pane.position.set((o.a + o.b) / 2, 2.8, -0.18);
    g.add(pane);
  }
  g.userData.normal = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
  return g;
}
export const paneMat = new THREE.MeshBasicMaterial({ color: 0x4a62b8, side: THREE.DoubleSide });

const flameGeo = new THREE.LatheGeometry(
  [[0, 0], [0.3, 0.12], [0.36, 0.34], [0.2, 0.7], [0, 1.15]].map((p) => new THREE.Vector2(...p)), 7);
const flames = [];
function flame(parent, x, y, z, s, color = [3.2, 1.25, 0.3]) {
  const m = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(...color) }));
  m.position.set(x, y, z);
  m.scale.setScalar(s);
  m.userData = { s, t: rnd(0, 9) };
  parent.add(m);
  flames.push(m);
}

const lamps = [];
function lamp(scene, x, y, z, power, dist, color = 0xff9a45) {
  const l = new THREE.PointLight(color, power, dist, 1.7);
  l.position.set(x, y, z);
  l.userData = { power, t: rnd(0, 9) };
  scene.add(l);
  lamps.push(l);
}

function candle(b, parent, x, y, z, h = 0.3) {
  b.cyl(0.15, 0.17, 0.05, IRON, x, y + 0.025, z);
  b.cyl(0.07, 0.08, h, 0xf2e6c8, x, y + 0.05 + h / 2, z, 8);
  flame(parent, x, y + h + 0.06, z, 0.17, [3.4, 1.9, 0.6]);
}

function barrel(b, x, z, r = 0.5, h = 1.15) {
  const pts = [[0, 0], [r * 0.82, 0], [r, h * 0.3], [r, h * 0.7], [r * 0.82, h], [r * 0.7, h], [r * 0.7, h - 0.12], [0, h - 0.12]];
  b.add(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 12), WOOD, x, 0, z);
  for (const y of [0.22, 0.78]) b.add(new THREE.TorusGeometry(r * 0.96, 0.045, 5, 14), IRON, x, h * y, z, Math.PI / 2);
}

export function buildRoom(scene) {
  const { x: X, z: Z } = ROOM;
  const walls = [
    wall(scene, 2 * X, new THREE.Vector3(0, 0, -Z), 0, { windows: [0.75] }),
    wall(scene, 2 * Z, new THREE.Vector3(-X, 0, 0), Math.PI / 2, { gap: { x: -DOOR.z, half: DOOR.half, h: DOOR.h } }),
    wall(scene, 2 * X, new THREE.Vector3(0, 0, Z), Math.PI, { windows: [-3.5, 3.5] }),
    wall(scene, 2 * Z, new THREE.Vector3(X, 0, 0), -Math.PI / 2, { windows: [0] }),
  ];

  // floor and everything outside
  const f = new Bucket();
  f.box(2 * X + 0.5, 0.5, 2 * Z + 0.5, 0x6d6a78, 0, -0.38, 0);
  for (let i = 0; i < 16; i++) {
    const z = -Z + 0.375 + i * 0.75;
    for (let x = -X; x < X - 0.01;) {
      let w = rnd(2, 4.2);
      if (X - x - w < 1) w = X - x;
      f.box(w - 0.04, 0.14, 0.71, 0x9c6842, x + w / 2, -0.07, z, 0, 0, 0, 0.1);
      x += w;
    }
  }
  f.build(scene, false);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(70, 40),
    new THREE.MeshStandardMaterial({ color: 0x4c6b45, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.3;
  ground.receiveShadow = true;
  scene.add(ground);
  const out = new Bucket();
  for (let x = -26; x < -X - 0.5; x += 0.72) {
    for (let z = -1.5; z <= 1.5; z += 0.72) {
      out.cyl(rnd(0.3, 0.4), 0.42, 0.24, STONE, x + rnd(-0.08, 0.08), -0.2, DOOR.z + z + rnd(-0.08, 0.08), 6, 0, rnd(0, 3), 0);
    }
  }
  out.box(1, 0.2, 2.5, 0x6d6a78, -X - 0.6, -0.1, DOOR.z);
  for (const [x, z, s] of [[-13, -4, 1.3], [-17, -1.5, 1], [-12, 9, 1.1], [-16, 8, 1.5], [-5, -11, 1.5], [3, -12, 1.2], [10, -10, 1.5], [14, -3, 1.1], [-20, -7, 1.7], [13, 9, 0.9]]) {
    out.cyl(0.25 * s, 0.35 * s, 1.4 * s, DARK, x, 0.4 * s, z, 7);
    for (let i = 0; i < 3; i++) out.cyl(0, (1.7 - i * 0.4) * s, 2 * s, 0x2f6b4c, x, (1.9 + i * 1.15) * s, z, 7, 0, i, 0);
  }
  out.cyl(0.09, 0.14, 3.6, IRON, -11, 1.5, 5.4, 7);
  out.box(0.5, 0.1, 0.5, IRON, -11, 3.95, 5.4);
  out.build(scene);
  flame(scene, -11, 3.35, 5.4, 0.42);
  lamp(scene, -11, 3.4, 5, 30, 11);

  // rugs
  const rug = new Bucket();
  for (const [w, d, c, y] of [[5.4, 4.2, 0x8c2f3d, 0.02], [4.9, 3.7, 0xd9a441, 0.03], [4.6, 3.4, 0x5b2a55, 0.04]]) {
    rug.add(new THREE.BoxGeometry(w, 0.03, d), c, -2.9, y, 0.4, 0, 0, 0, 0);
  }
  for (const [w, d, c, y] of [[2.1, 3, 0xd9a441, 0.02], [1.8, 2.7, 0x8c2f3d, 0.03]]) {
    rug.add(new THREE.BoxGeometry(w, 0.03, d), c, 4.6, y, 0.3, 0, 0, 0, 0);
  }
  rug.build(scene, false);

  const b = new Bucket();
  const pots = new PotionSet();

  // counter: panelled front, thick top, till, scales, ledger, candles
  b.box(5.4, 1.15, 0.9, WOOD, 4.6, 0.575, -2.2);
  b.box(5.8, 0.18, 1.2, LIGHT, 4.6, 1.24, -2.2);
  for (let i = 0; i < 5; i++) b.box(0.88, 0.8, 0.1, LIGHT, 2.48 + i * 1.06, 0.58, -1.73);
  candle(b, scene, 2.2, 1.33, -2.3, 0.4);
  candle(b, scene, 7.0, 1.33, -2.2, 0.28);
  b.box(0.7, 0.4, 0.5, DARK, 6.2, 1.53, -2.3);
  b.box(0.74, 0.1, 0.54, 0xd9a441, 6.2, 1.76, -2.3);
  for (let i = 0; i < 16; i++) b.cyl(0.09, 0.09, 0.04, 0xffc83d, 5.45 + rnd(-0.2, 0.2), 1.36 + (i % 4) * 0.04, -2.05 + rnd(-0.16, 0.16), 9);
  b.cyl(0.05, 0.05, 0.8, 0xd9a441, 3.1, 1.75, -2.35, 7);
  b.cyl(0.2, 0.25, 0.08, 0xd9a441, 3.1, 1.36, -2.35);
  b.box(0.9, 0.06, 0.06, 0xd9a441, 3.1, 2.12, -2.35);
  for (const s of [-1, 1]) b.cyl(0.2, 0.08, 0.1, 0xd9a441, 3.1 + s * 0.42, 1.75, -2.35, 9);
  place(scene, 'spellbook_open', 4.05, 1.45, -2.45, -Math.PI / 2, 0, 0);

  b.box(5.4, 0.4, 1.1, DARK, 4.6, 0.2, -3.65); // the keeper's step

  // potion shelves behind the keeper
  b.box(5.6, 3.9, 0.12, DARK, 4.6, 1.95, -5.72);
  for (const x of [1.8, 4.6, 7.4]) b.box(0.18, 4, 0.8, WOOD, x, 2, -5.4);
  for (let r = 0; r < 4; r++) {
    const y = 0.25 + r * 1.0;
    b.box(5.6, 0.13, 0.8, LIGHT, 4.6, y, -5.4);
    for (let i = 0; i < 11; i++) {
      const x = 2.12 + i * 0.49;
      if (Math.abs(x - 4.6) < 0.2) continue;
      if (r === 1 && i > 6) {
        b.box(0.13, rnd(0.5, 0.68), 0.45, [0x8c2f3d, 0x2f5f6b, 0x5b2a55, 0xa9762f][i % 4], x - 0.1, y + 0.36, -5.35);
        b.box(0.14, rnd(0.5, 0.68), 0.45, [0x3c6b3f, 0x8c2f3d, 0x2f4f8b][i % 3], x + 0.07, y + 0.36, -5.35);
      } else pots.put(KEYS[(i * 3 + r * 2) % 5], (i + r) % 3, x, y + 0.07, -5.3 + rnd(-0.08, 0.08), b);
    }
  }
  b.box(5.9, 0.2, 0.95, DARK, 4.6, 4.05, -5.4);

  // weapon wall, hung on the back wall (hides with it)
  const ww = walls[0];
  const put = (n, x, y, rz = 0, s = 1, ry = 0) => place(ww, n, x, y, 0.3, 0, ry, rz, s);
  const pegs = new Bucket();
  for (const y of [2.05, 3.35]) pegs.box(6.3, 0.16, 0.16, LIGHT, -3.9, y, 0.14);
  pegs.build(ww);
  put('sword_2handed_color', -6.5, 3.6, Math.PI, 0.9);
  put('axe_2handed', -5.4, 2.2, 0, 1);
  put('shield_badge_color', -4.1, 3.3, 0, 1.15);
  put('sword_1handed', -3.75, 1.7, 0.9, 0.95);
  put('sword_1handed', -4.45, 1.7, -0.9, 0.95);
  put('sword_2handed', -2.6, 3.6, Math.PI, 0.9);
  put('shield_square_color', -1.5, 3.1, 0, 1.05);
  put('axe_1handed', -1.5, 1.6, 0, 0.9);
  b.box(6.4, 0.85, 0.7, WOOD, -3.9, 0.42, -5.55);
  b.box(6.6, 0.12, 0.85, LIGHT, -3.9, 0.9, -5.5);
  ['shield_spikes', 'shield_round', 'shield_round_color', 'shield_spikes_color'].forEach((n, i) => {
    place(scene, n, -6.4 + i * 1.65, 1.42, -5.55, -0.22, 0, 0, 0.9);
  });

  // fireplace on the left wall
  const fx = -7.25;
  for (let r = 0; r < 5; r++) {
    for (const z of [-2.85, -0.35]) b.box(1.3, 0.42, 0.62, STONE, fx, 0.22 + r * 0.44, z + rnd(-0.03, 0.03), 0, 0, 0, 0.1);
  }
  b.box(1.35, 0.5, 3.1, STONE, fx, 2.42, -1.6);
  b.box(1.6, 0.18, 3.5, LIGHT, fx + 0.05, 2.76, -1.6);
  for (let r = 0; r < 5; r++) b.box(0.95 - r * 0.02, 0.46, 2.1 - r * 0.16, STONE, fx - 0.2, 3.1 + r * 0.47, -1.6, 0, 0, 0, 0.1);
  b.box(1.9, 0.12, 3.1, STONE, fx + 0.25, 0.06, -1.6);
  b.box(0.1, 2.2, 2, 0x1d1620, -7.8, 1.1, -1.6);
  for (const [dz, ry] of [[-0.25, 0.4], [0.25, -0.4], [0, 1.3]]) b.cyl(0.12, 0.12, 1.1, DARK, fx, 0.3, -1.6 + dz, 7, Math.PI / 2, 0, ry);
  flame(scene, fx, 0.32, -1.6, 1.05);
  flame(scene, fx + 0.1, 0.3, -2.1, 0.7);
  flame(scene, fx + 0.1, 0.3, -1.1, 0.75);
  lamp(scene, fx + 1.3, 1.3, -1.6, 42, 12, 0xff7a2e);
  candle(b, scene, fx + 0.3, 2.85, -2.9, 0.35);
  place(scene, 'mug_full', fx + 0.3, 3.1, -0.4, 0, 0.6);
  pots.put('purple', 0, fx + 0.3, 2.85, -1.9, b);
  pots.put('green', 2, fx + 0.3, 2.85, -1.3, b);

  // magic table: crystal ball, spellbooks, wands, staffs
  b.box(3, 0.16, 1.3, LIGHT, -2.9, 1.05, 0.4);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.2, 1, 0.2, WOOD, -2.9 + sx * 1.3, 0.5, 0.4 + sz * 0.45);
  b.add(new THREE.BoxGeometry(1.2, 0.03, 1.36), 0x5b2a7a, -2.9, 1.14, 0.4, 0, 0, 0, 0);
  for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(1.2, 0.5, 0.03), 0x5b2a7a, -2.9, 0.9, 0.4 + s * 0.67, 0, 0, 0, 0);
  b.cyl(0.18, 0.3, 0.16, 0xd9a441, -2.9, 1.23, 0.4);
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 2),
    new THREE.MeshStandardMaterial({ color: 0x8a6bff, emissive: 0x6a3cff, emissiveIntensity: 1.5, roughness: 0.1 }));
  orb.position.set(-2.9, 1.62, 0.4);
  scene.add(orb);
  lamp(scene, -2.9, 2.1, 0.4, 7, 5, 0x9a6bff);
  place(scene, 'spellbook_closed', -4.0, 1.28, 0.15, 0, 0.3, Math.PI / 2);
  place(scene, 'spellbook_closed', -4.0, 1.56, 0.15, 0, 0.9, Math.PI / 2);
  place(scene, 'spellbook_open', -3.95, 1.24, 0.75, -Math.PI / 2, 0, 0.2, 0.8);
  place(scene, 'wand', -2.05, 1.2, 0.7, 0, 0, -1.3);
  place(scene, 'wand', -2.05, 1.2, 0.35, 0, 0, -1.5);
  pots.put('blue', 0, -1.75, 1.13, 0.0, b);
  pots.put('red', 2, -2.2, 1.13, -0.02, b);

  // stepped potion stand
  for (let r = 0; r < 3; r++) {
    const y = 0.5 + r * 0.42, z = 3.9 - r * 0.38;
    b.box(2.8, 0.12, 0.42, LIGHT, 1.6, y, z);
    b.box(2.7, y, 0.1, WOOD, 1.6, y / 2, z + 0.12);
    for (let i = 0; i < 6; i++) pots.put(KEYS[(i + r * 2) % 5], (i + r) % 3, 0.48 + i * 0.45, y + 0.06, z, b);
  }
  for (const x of [0.2, 3]) b.box(0.14, 1.5, 1.2, DARK, x, 0.75, 3.5);

  // barrels of weapons along the right wall
  barrel(b, 7.1, 2.5, 0.55); barrel(b, 7.1, 3.8, 0.55);
  b.box(1.1, 0.9, 1.1, LIGHT, 7.1, 0.45, 5.05, 0, 0.1);
  for (const s of [-1, 1]) b.box(1.16, 0.14, 1.16, WOOD, 7.1, 0.45 + s * 0.38, 5.05, 0, 0.1);
  for (const [n, x, y, z, rx, rz] of [
    ['staff', 7.0, 1.55, 2.4, -0.12, 0.12], ['staff', 7.25, 1.5, 2.65, 0.16, -0.1], ['bow_withString', 7.1, 1.6, 2.35, 1.3, 0.1],
    ['sword_2handed', 7.0, 2.6, 3.65, Math.PI + 0.1, 0.12], ['sword_1handed', 7.25, 2.0, 3.9, Math.PI - 0.15, -0.12], ['axe_1handed', 6.95, 1.35, 4.05, 0.2, 0.15]]) {
    place(scene, n, x, y, z, rx, 0, rz, 0.95);
  }
  place(scene, 'quiver', 7.3, 1.35, 5.2, -0.2, 0.3, 0.1);
  place(scene, 'crossbow_2handed', 6.9, 1.1, 4.9, 0, -2.3, 0, 0.85);

  // bubbling cauldron
  b.add(new THREE.LatheGeometry([[0, 0.3], [0.5, 0.38], [0.72, 0.75], [0.6, 1.15], [0.7, 1.25], [0.58, 1.25], [0.5, 1.05], [0, 1.05]]
    .map((p) => new THREE.Vector2(...p)), 12), 0x3c3d4d, 6.9, 0, 0.7);
  for (let i = 0; i < 3; i++) b.cyl(0.07, 0.07, 0.5, IRON, 6.9 + Math.cos(i * 2.1) * 0.42, 0.22, 0.7 + Math.sin(i * 2.1) * 0.42, 6);
  const brew = new THREE.Mesh(new THREE.CircleGeometry(0.56, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.9, 0.5) }));
  brew.rotation.x = -Math.PI / 2;
  brew.position.set(6.9, 1.12, 0.7);
  scene.add(brew);
  lamp(scene, 6.9, 1.9, 0.7, 7, 4.5, 0x5cff7a);
  const bubbles = [];
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 1), brew.material);
    m.userData = { a: rnd(0, 6.3), r: rnd(0.05, 0.4), t: rnd(0, 2) };
    scene.add(m);
    bubbles.push(m);
  }

  // lanterns on the back wall, banners by the door
  for (const x of [-0.45, 1.5]) {
    b.box(0.08, 0.08, 0.6, IRON, x, 4.2, -5.6);
    b.box(0.34, 0.07, 0.34, IRON, x, 4.0, -5.35);
    b.box(0.3, 0.06, 0.3, IRON, x, 3.5, -5.35);
    flame(scene, x, 3.56, -5.35, 0.3, [3.2, 1.6, 0.45]);
  }
  lamp(scene, 0.5, 3.6, -4.6, 30, 10);
  lamp(scene, 4.6, 3.1, -3.3, 24, 9);
  // soft fill so the front of the room and people's faces aren't lost at night
  lamp(scene, 0, 5.5, 4.5, 55, 15, 0xffc690);
  lamp(scene, 6, 4.5, 2.5, 22, 9, 0xffc690);
  const ban = new Bucket();
  for (const z of [0.95, 5.2]) {
    ban.add(new THREE.BoxGeometry(0.9, 2, 0.04), 0x8c2f3d, -z, 3.1, 0.2, 0, 0, 0, 0);
    ban.add(new THREE.BoxGeometry(0.36, 0.36, 0.05), 0xffc83d, -z, 3.3, 0.22, 0, 0, Math.PI / 4, 0);
    ban.box(1.15, 0.1, 0.1, LIGHT, -z, 4.12, 0.22);
  }
  ban.build(walls[1]);
  b.build(scene);
  pots.build(scene);

  // the door, on a hinge
  const hinge = new THREE.Group();
  hinge.position.set(-X - 0.1, 0, DOOR.z - DOOR.half);
  const d = new Bucket();
  for (let i = 0; i < 4; i++) d.box(0.16, DOOR.h - 0.1, 0.55, WOOD, 0, DOOR.h / 2, 0.29 + i * 0.57);
  for (const y of [0.7, 2.6]) d.box(0.24, 0.16, 2.2, IRON, 0, y, 1.15);
  d.cyl(0.1, 0.1, 0.36, 0xd9a441, 0, 1.6, 2.05, 8, 0, 0, Math.PI / 2);
  d.build(hinge);
  scene.add(hinge);

  const world = new THREE.Vector3();
  return {
    hinge,
    update(t, camera, glow) {
      for (const w of walls) w.visible = world.copy(camera.position).sub(w.position).dot(w.userData.normal) > 0;
      hinge.visible = walls[1].visible;
      for (const m of flames) {
        const k = Math.sin(t * 9 + m.userData.t * 7) * 0.08 + Math.sin(t * 17 + m.userData.t) * 0.05;
        m.scale.set(m.userData.s * (1 - k), m.userData.s * (1 + k * 1.6), m.userData.s * (1 - k));
      }
      for (const l of lamps) l.intensity = l.userData.power * glow * (1 + Math.sin(t * 8 + l.userData.t * 5) * 0.05 + Math.sin(t * 13.7 + l.userData.t) * 0.04);
      orb.position.y = 1.62 + Math.sin(t * 1.4) * 0.05;
      orb.rotation.y = t * 0.5;
      for (const m of bubbles) {
        const p = ((t + m.userData.t) % 2) / 2;
        m.position.set(6.9 + Math.cos(m.userData.a) * m.userData.r, 1.12 + p * 0.9, 0.7 + Math.sin(m.userData.a) * m.userData.r);
        m.scale.setScalar(Math.sin(p * Math.PI) * 1.1 + 0.001);
      }
    },
  };
}
