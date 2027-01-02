// Chunky low-poly building blocks. A Bucket merges many small coloured pieces
// into one mesh, so a room made of hundreds of planks and stones stays fast.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let seed = 7;
export const reseed = (n) => { seed = n; }; // same seed, same planks and stones
export const rnd = (a = 0, b = 1) => {
  seed = (seed * 16807) % 2147483647;
  return a + (b - a) * (seed / 2147483647);
};

export class Bucket {
  constructor(material) {
    this.material = material
      ?? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
    this.parts = [];
  }

  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, jitter = 0.06) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
    const c = new THREE.Color(color).multiplyScalar(1 + rnd(-jitter, jitter) * 2);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.parts.push(g);
    return this;
  }

  box(w, h, d, color, x, y, z, rx, ry, rz, jitter) {
    const r = Math.min(0.06, w * 0.3, h * 0.3, d * 0.3);
    return this.add(new RoundedBoxGeometry(w, h, d, 1, r), color, x, y, z, rx, ry, rz, jitter);
  }

  cyl(rt, rb, h, color, x, y, z, sides = 10, rx, ry, rz) {
    return this.add(new THREE.CylinderGeometry(rt, rb, h, sides), color, x, y, z, rx, ry, rz);
  }

  build(parent, shadow = true) {
    const mesh = new THREE.Mesh(mergeGeometries(this.parts), this.material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
}

export const POTIONS = { red: 0xe8344a, blue: 0x3a8bff, green: 0x4fdc5a, purple: 0xa94bff, amber: 0xffa62e,
  pink: 0xff6fae, bronze: 0xb5622a, sky: 0x7fd0f5, white: 0xcdd6ee, gold: 0xffd93b, orange: 0xff4f14, teal: 0x22d8bd };
const potionMats = {};
export function potionMat(key) {
  return (potionMats[key] ??= new THREE.MeshStandardMaterial({
    color: POTIONS[key], emissive: POTIONS[key], emissiveIntensity: { white: 0.12, sky: 0.15, gold: 0.25, teal: 0.3, pink: 0.35 }[key] ?? 0.55, roughness: 0.15, flatShading: true,
  }));
}

const lathe = (pts) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 9);
export const BOTTLES = [
  lathe([[0, 0], [0.17, 0], [0.24, 0.12], [0.22, 0.26], [0.08, 0.37], [0.07, 0.5], [0.1, 0.53], [0, 0.53]]),
  lathe([[0, 0], [0.14, 0], [0.15, 0.36], [0.07, 0.45], [0.07, 0.56], [0.1, 0.59], [0, 0.59]]),
  lathe([[0, 0], [0.25, 0], [0.19, 0.18], [0.07, 0.4], [0.07, 0.5], [0.1, 0.53], [0, 0.53]]),
];
const CORK_Y = [0.57, 0.63, 0.57];

export function makePotion(key, shape = 0) {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(BOTTLES[shape], potionMat(key));
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.1, 7),
    new THREE.MeshStandardMaterial({ color: 0xb98a55, flatShading: true }));
  cork.position.y = CORK_Y[shape];
  g.add(glass, cork);
  return g;
}

// Many potions at once: one mesh per colour, corks go in the wood bucket.
export class PotionSet {
  constructor() { this.by = {}; }
  put(key, shape, x, y, z, wood) {
    const b = (this.by[key] ??= new Bucket(potionMat(key)));
    b.add(BOTTLES[shape], 0xffffff, x, y, z, 0, rnd(0, 6), 0);
    wood.cyl(0.07, 0.06, 0.1, 0xb98a55, x, y + CORK_Y[shape], z, 7);
  }
  build(parent) { for (const b of Object.values(this.by)) b.build(parent); }
}
