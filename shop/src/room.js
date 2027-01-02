// The building: walls, floor, door and the world outside. Rebuilt when it grows
// or is repainted. The back-left corner stays at 0,0 so furniture never moves.
import * as THREE from 'three';
import { Bucket, rnd, reseed } from './build.js';
import { flame, dispose } from './furniture.js';
import { DOOR, backWindows, sconceSpots } from './walk.js';
import { buildStockroom } from './stockroom.js';

const H = 4.6, WOOD = 0x8a5233, DARK = 0x5a3424, LIGHT = 0xb67a48, STONE = 0x8a8796, IRON = 0x4c4f5e;
export const paneMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

// A wall along local x, facing local +z, with a door gap and windows.
function wall(parent, len, x, z, ry, color, { gap, windows = [] } = {}) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  parent.add(g);
  const b = new Bucket(), x0 = -len / 2;
  const holes = windows.map((w) => ({ a: w - 0.8, b: w + 0.8, y0: 1.9, y1: 3.6 }));
  if (gap !== undefined) holes.push({ a: gap - DOOR.half, b: gap + DOOR.half, y0: 0, y1: DOOR.h });
  const inHole = (px) => holes.some((o) => px > o.a && px < o.b && o.y0 === 0);
  const xs = [x0, ...holes.flatMap((o) => [o.a, o.b]), -x0].sort((p, q) => p - q);
  for (let i = 0; i < xs.length - 1; i++) {
    const w = xs[i + 1] - xs[i], cx = (xs[i] + xs[i + 1]) / 2;
    if (w < 0.01) continue;
    const o = holes.find((q) => cx > q.a && cx < q.b);
    for (const [a, c] of o ? [[0, o.y0], [o.y1, H]] : [[0, H]]) {
      if (c - a > 0.01) b.add(new THREE.BoxGeometry(w, c - a, 0.24), color, cx, (a + c) / 2, -0.2, 0, 0, 0, 0);
    }
  }
  for (let row = 0; row < 3; row++) {
    for (let px = x0 + (row % 2) * 0.3; px < -x0 - 0.1;) {
      const w = Math.min(rnd(0.55, 1.05), -x0 - px);
      if (!inHole(px) && !inHole(px + w) && !inHole(px + w / 2)) {
        b.box(w - 0.05, 0.37, 0.4, STONE, px + w / 2, 0.2 + row * 0.4, -0.2 + rnd(-0.03, 0.03), 0, 0, 0, 0.09);
      }
      px += w;
    }
  }
  b.box(len + 0.4, 0.32, 0.48, DARK, 0, H, -0.2);
  const rail = gap !== undefined ? [[x0, gap - DOOR.half], [gap + DOOR.half, -x0]] : [[x0, -x0]];
  for (const [p, q] of rail) b.box(q - p, 0.2, 0.42, DARK, (p + q) / 2, 1.32, -0.2);
  const posts = Math.round(len / 2.7);
  for (let i = 0; i <= posts; i++) {
    const px = x0 + (len / posts) * i;
    if (!holes.some((o) => px > o.a - 0.15 && px < o.b + 0.15)) b.box(0.3, H, 0.44, DARK, px, H / 2, -0.2);
  }
  for (const o of holes) {
    const mid = (o.y0 + o.y1) / 2, cx = (o.a + o.b) / 2;
    b.box(o.b - o.a + 0.6, 0.26, 0.5, WOOD, cx, o.y1 + 0.1, -0.2);
    for (const px of [o.a - 0.08, o.b + 0.08]) b.box(0.24, o.y1 - o.y0 + 0.1, 0.5, WOOD, px, mid, -0.2);
    if (!o.y0) continue;
    b.box(o.b - o.a + 0.6, 0.18, 0.55, WOOD, cx, o.y0 - 0.06, -0.18);
    b.box(0.09, 1.7, 0.1, DARK, cx, mid, -0.2);
    b.box(1.6, 0.09, 0.1, DARK, cx, mid, -0.2);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.7), paneMat);
    pane.position.set(cx, mid, -0.22);
    pane.userData.own = true;
    g.add(pane);
  }
  b.build(g).userData.own = true;
  g.userData.normal = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
  return g;
}

export function buildRoom(scene, { w: W, d: D, back: store }, wallColor, floorStyle) {
  reseed(7);
  const g = new THREE.Group();
  scene.add(g);
  const back = backWindows(W).map((x) => x - W / 2);
  const walls = [
    wall(g, W, W / 2, 0, 0, wallColor, { windows: back }),
    wall(g, D, 0, D / 2, Math.PI / 2, wallColor, { gap: D / 2 - DOOR.z }),
    wall(g, W, W / 2, D, Math.PI, wallColor, { windows: back }),
    wall(g, D, W, D / 2, -Math.PI / 2, wallColor, store ? { gap: store.door - D / 2 } : { windows: [0] }),
  ];
  const annex = store && buildBack(g, W, store, walls);

  const f = new Bucket();
  f.box(W + 0.9, 0.3, D + 0.9, 0x6d6a78, W / 2, -0.3, D / 2);
  if (floorStyle.tiles) {
    for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) f.box(0.97, 0.14, 0.97, floorStyle.color, x + 0.5, -0.07, z + 0.5, 0, 0, 0, 0.07);
  } else {
    const n = Math.round(D / 0.72), pd = D / n;
    for (let i = 0; i < n; i++) {
      for (let x = 0; x < W - 0.01;) {
        let w = rnd(1.8, 3.6);
        if (W - x - w < 1) w = W - x;
        f.box(w - 0.04, 0.14, pd - 0.04, floorStyle.color, x + w / 2, -0.07, (i + 0.5) * pd, 0, 0, 0, 0.09);
        x += w;
      }
    }
  }
  f.build(g, false).userData.own = true;

  // lanterns on the back wall
  const sconces = sconceSpots(W);
  const s = new Bucket();
  for (const x of sconces) {
    s.box(0.08, 0.08, 0.5, IRON, x, 4, 0.2);
    s.box(0.3, 0.07, 0.3, IRON, x, 3.84, 0.4);
    s.box(0.28, 0.06, 0.28, IRON, x, 3.36, 0.4);
  }
  s.build(g).userData.own = true;
  const lanterns = new THREE.Group();
  for (const x of sconces) flame(lanterns, x, 3.42, 0.4, 0.28);
  g.add(lanterns);

  const hinge = new THREE.Group();
  hinge.position.set(-0.2, 0, DOOR.z - DOOR.half);
  const d = new Bucket();
  for (let i = 0; i < 4; i++) d.box(0.14, DOOR.h - 0.1, 0.53, WOOD, 0, DOOR.h / 2, 0.28 + i * 0.55);
  for (const y of [0.7, 2.5]) d.box(0.22, 0.16, 2.1, IRON, 0, y, 1.1);
  d.cyl(0.1, 0.1, 0.34, 0xd9a441, 0, 1.55, 1.95, 8, 0, 0, Math.PI / 2);
  d.build(hinge).userData.own = true;
  g.add(hinge);

  const v = new THREE.Vector3(), c = new THREE.Vector3();
  return {
    hinge, sconces, stock: annex?.stock,
    sees: (rot) => walls[rot].visible, // is the back (0) or left (1) wall showing?
    update(camera) {
      for (const w of walls) w.visible = v.copy(camera.position).sub(w.getWorldPosition(c)).dot(w.userData.normal) > 0;
      hinge.visible = walls[1].visible;
      lanterns.visible = walls[0].visible;
      if (annex) annex.low.visible = !walls[3].visible;
    },
    remove() { dispose(g); },
  };
}

// The stockroom, joined to the right wall. From outside you look in over a low wall.
function buildBack(g, W, store, walls) {
  const { w, d, door } = store, rough = 0xa8906c;
  walls.push(wall(g, w, W + w / 2, 0, 0, rough), wall(g, d, W + w, d / 2, -Math.PI / 2, rough), wall(g, w, W + w / 2, d, Math.PI, rough));
  const f = new Bucket();
  f.box(w + 0.45, 0.3, d + 0.9, 0x6d6a78, W + w / 2 + 0.23, -0.31, d / 2);
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x += 2) f.box(Math.min(2, w - x) - 0.04, 0.14, 0.96, 0x6e4a33, W + x + Math.min(2, w - x) / 2, -0.07, z + 0.5, 0, 0, 0, 0.1);
  f.build(g, false).userData.own = true;
  const low = new THREE.Group(), b = new Bucket(), half = 0.75;
  for (const [a, c] of [[0, door - half], [door + half, d]]) {
    for (let row = 0; row < 2; row++) for (let z = a; z < c - 0.05;) {
      const len = Math.min(rnd(0.55, 1), c - z);
      b.box(0.34, 0.37, len - 0.04, STONE, W, 0.2 + row * 0.4, z + len / 2, 0, 0, 0, 0.09);
      z += len;
    }
    b.box(0.44, 0.14, c - a, DARK, W, 0.9, (a + c) / 2);
  }
  for (const z of [door - half, door + half]) b.box(0.3, 3, 0.2, WOOD, W, 1.5, z);
  b.box(0.36, 0.24, half * 2 + 0.6, DARK, W, 3, door);
  b.build(low).userData.own = true;
  g.add(low);
  const at = new THREE.Group();
  at.position.x = W;
  g.add(at);
  return { low, stock: buildStockroom(at, store) };
}

export function buildOutside(scene) {
  reseed(21);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 40), new THREE.MeshStandardMaterial({ color: 0x4c6b45, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(8, -0.3, 6);
  ground.receiveShadow = true;
  scene.add(ground);
  const o = new Bucket();
  for (let x = -24; x < -0.6; x += 0.72) for (let z = -1.08; z <= 1.1; z += 0.72) {
    o.cyl(rnd(0.3, 0.4), 0.42, 0.24, STONE, x + rnd(-0.08, 0.08), -0.2, DOOR.z + z + rnd(-0.08, 0.08), 6, 0, rnd(0, 3), 0);
  }
  for (const [x, z, s] of [[-5, -3, 1.3], [-9, 0, 1], [-5, 11, 1.1], [-9, 9.5, 1.5], [2, -6, 1.4], [9, -6, 1.2], [16, -6, 1.5], [28, 0, 1.1], [-13, -6, 1.7], [27, 11, 1.3], [-14, 14, 1.4]]) {
    o.cyl(0.25 * s, 0.35 * s, 1.4 * s, DARK, x, 0.4 * s, z, 7);
    for (let i = 0; i < 3; i++) o.cyl(0, (1.7 - i * 0.4) * s, 2 * s, 0x2f6b4c, x, (1.9 + i * 1.15) * s, z, 7, 0, i, 0);
  }
  o.cyl(0.09, 0.14, 3.6, IRON, -2.6, 1.5, 6.6, 7);
  o.box(0.5, 0.1, 0.5, IRON, -2.6, 3.95, 6.6);
  // signpost
  o.box(0.2, 2.6, 0.2, WOOD, -2.6, 1, 2.6);
  o.box(0.16, 0.8, 1.3, LIGHT, -2.6, 2, 2.6);
  o.add(new THREE.LatheGeometry([[0, 0], [0.2, 0.1], [0.22, 0.24], [0.07, 0.4], [0.07, 0.52], [0, 0.52]].map((p) => new THREE.Vector2(...p)), 8), 0xe8344a, -2.5, 1.74, 2.6);
  o.build(scene);
  flame(scene, -2.6, 3.35, 6.6, 0.42);
}
