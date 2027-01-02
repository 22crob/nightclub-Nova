// Proposed back rooms, behind the shop: the workshop (cauldron, forge) and the secret war room where adventures are planned.
import * as THREE from 'three';
import { Bucket, rnd, reseed, makePotion } from '../src/build.js';
import { buildPiece, flame } from '../src/furniture.js';
import { makeItem } from '../src/models.js';
import { makeHerb } from '../src/herbs.js';
import { FURNITURE } from '../src/data.js';

const WOOD = 0x8a5233, DARK = 0x4a2c20, LIGHT = 0xb67a48, IRON = 0x3c3e4a, BRASS = 0xd9a441, BONE = 0xe6d9ba, PI = Math.PI;
export const WORK = 9, WAR = 8, D = 7.5, H = 4.4;

// big rough stones, for rooms nobody is meant to see
function stones(b, len, at, shade, holes = []) {
  for (let y = 0; y < H - 0.1; y += 0.55) for (let x = (Math.round(y / 0.55) % 2) * -0.45; x < len;) {
    const w = rnd(0.75, 1.35), a = Math.max(0, x), c = Math.min(len, x + w), m = (a + c) / 2;
    if (c - a > 0.08 && !holes.some(([p, q, h]) => m > p && m < q && y < h)) at(b, m, y + 0.27, c - a - 0.05, 0.5, shade);
    x += w;
  }
}
const onBack = (b, x, y, w, h, c) => b.box(w, h, 0.42 + rnd(0, 0.08), c, x, y, -0.22, 0, 0, 0, 0.12);

function place(g, type, x, z, rot = 0, s = 1) {
  const o = buildPiece(type);
  o.position.set(x, FURNITURE[type].y ?? 0, z);
  o.rotation.y = rot;
  o.scale.multiplyScalar(s);
  g.add(o);
  return o;
}
function put(g, name, x, y, z, { s = 1, r = [0, 0, 0] } = {}) {
  const h = new THREE.Group(), o = typeof name === 'string' ? makeItem(name) : name;
  o.position.sub(new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()));
  h.add(o); h.position.set(x, y, z); h.rotation.set(...r); h.scale.setScalar(s);
  g.add(h);
  return h;
}
const candle = (g, b, x, y, z, h) => { b.cyl(0.07, 0.09, h, BONE, x, y + h / 2, z, 8); b.cyl(0.13, 0.15, 0.04, IRON, x, y + 0.02, z, 9); flame(g, x, y + h, z, 0.17); };

export function buildShell(scene) {
  reseed(41);
  const g = new THREE.Group(), b = new Bucket();
  scene.add(g);
  const W = WORK + WAR;
  stones(b, WORK, onBack, 0x7b7480);
  stones(b, WAR, (q, x, ...r) => onBack(q, x + WORK, ...r), 0x54505f);
  stones(b, D, (q, x, y, w, h, c) => q.box(0.42 + rnd(0, 0.08), h, w, c, -0.22, y, x, 0, 0, 0, 0.12), 0x7b7480, [[2.4, 4.4, 3.2]]);
  b.box(W + 0.5, 0.3, 0.6, DARK, W / 2, H, -0.2); b.box(0.6, 0.3, D + 0.4, DARK, -0.2, H, D / 2);
  for (const x of [0.05, 3, 6, WORK, WORK + 4, W]) b.box(0.34, H, 0.5, DARK, x, H / 2, -0.1);
  // the door back to the shop
  for (const z of [2.4, 4.4]) b.box(0.6, 3.2, 0.24, WOOD, -0.2, 1.6, z);
  b.box(0.64, 0.26, 2.5, WOOD, -0.2, 3.2, 3.4);
  for (let i = 0; i < 4; i++) b.box(0.14, 3, 0.46, 0x7a4528, -0.3, 1.5, 2.72 + i * 0.47);
  for (const y of [0.7, 2.4]) b.box(0.2, 0.14, 1.9, IRON, -0.26, y, 3.4);
  // floors: worn flagstones, then dark planks
  b.box(W + 0.9, 0.3, D + 0.9, 0x3d3a46, W / 2, -0.3, D / 2);
  for (let x = 0; x < WORK; x++) for (let z = 0; z < D; z += 1) b.box(0.95, 0.14, Math.min(0.95, D - z - 0.03), 0x6f6a78, x + 0.5, -0.07, z + Math.min(0.5, (D - z) / 2), 0, 0, 0, 0.1);
  for (let z = 0; z < D - 0.1; z += 0.625) for (let x = WORK; x < W - 0.01;) { const w = Math.min(rnd(1.6, 3.2), W - x); b.box(w - 0.04, 0.14, 0.59, 0x4a3026, x + w / 2, -0.07, z + 0.31, 0, 0, 0, 0.1); x += w; }
  // a low wall between the rooms; the way through is hidden behind a bookcase on a hinge
  for (let row = 0; row < 2; row++) for (let z = 2.3; z < D - 0.05;) { const l = Math.min(rnd(0.6, 1.1), D - z); b.box(0.4, 0.4, l - 0.04, 0x54505f, WORK, 0.2 + row * 0.42, z + l / 2, 0, 0, 0, 0.1); z += l; }
  b.box(0.5, 0.14, D - 2.3, DARK, WORK, 0.93, (D + 2.3) / 2);
  b.box(0.4, 3.3, 0.3, DARK, WORK, 1.65, 2.3);
  b.box(0.44, 0.3, 2.4, DARK, WORK, 3.3, 1.2);
  b.build(g);
  const door = new THREE.Group(), c = new Bucket();
  door.position.set(WORK - 0.05, 0, 2.15); door.rotation.y = -0.8;
  c.box(0.12, 3, 1.9, WOOD, -0.24, 1.5, -0.98);
  for (const y of [0.06, 0.8, 1.54, 2.28, 3]) c.box(0.46, 0.09, 1.9, LIGHT, 0, y, -0.98);
  for (const z of [-0.05, -1.9]) c.box(0.5, 3.05, 0.1, WOOD, 0, 1.52, z);
  for (const y of [0.1, 0.84, 1.58, 2.32]) for (let z = -0.18; z > -1.78;) { const w = rnd(0.09, 0.17), h = rnd(0.42, 0.58); c.box(0.34, h, w - 0.01, [0x8c2f3d, 0x2f4f8f, 0x3c6b4a, 0x5b2a7a, 0x9a6a2e][Math.floor(rnd(0, 5))], 0.04, y + h / 2, z - w / 2, rnd(0, 1) > 0.9 ? 0.16 : 0); z -= w; }
  c.build(door);
  g.add(door);
  return g;
}

export function buildWorkshop(g) {
  reseed(5);
  const b = new Bucket();
  // brewing on the left
  place(g, 'cauldron', 2.1, 1.75, 0.3);
  for (const x of [1.25, 2.6]) { const h = place(g, 'herbs', x, 0.05); h.position.y = 2.85; }
  // brewer's bench along the left wall
  b.box(0.95, 0.12, 2.1, LIGHT, 0.72, 1.02, 6); for (const z of [5.1, 6.9]) for (const x of [0.4, 1.05]) b.box(0.12, 1, 0.12, WOOD, x, 0.5, z);
  b.box(0.85, 0.08, 1.9, WOOD, 0.72, 0.3, 6);
  ['red', 'teal', 'purple'].forEach((k, i) => { const p = makePotion(k, i); p.position.set(0.5, 1.08, 5.3 + i * 0.36); g.add(p); });
  put(g, makeHerb('mush'), 1, 1.26, 5.5, { s: 0.45 }); put(g, makeHerb('sun'), 0.95, 1.3, 6.1, { s: 0.45 }); put(g, makeHerb('berry'), 0.8, 1.25, 6.65, { s: 0.45 });
  b.cyl(0.2, 0.13, 0.22, 0x9a97a6, 0.55, 1.2, 6.6, 10); b.cyl(0.03, 0.045, 0.42, BONE, 0.6, 1.38, 6.6, 6, 0.4);
  put(g, 'potion_crate' in {} ? '' : makeHerb('moss'), 0.75, 0.55, 5.6, { s: 0.55 });
  // ingredient shelves between brewing and forging
  for (const y of [1.3, 2.05, 2.8]) { b.box(1.5, 0.09, 0.42, LIGHT, 4.25, y, 0.32); for (let i = 0; i < 5; i++) { const x = 3.66 + i * 0.3, c = [0x4fa86a, 0xc9763a, 0x7a5bb0, 0xb8404e, 0x4a86b0][Math.floor(rnd(0, 5))]; b.cyl(0.1, 0.1, 0.26, c, x, y + 0.18, 0.34, 9); b.cyl(0.075, 0.075, 0.07, 0xb98a55, x, y + 0.34, 0.34, 8); } }
  // forging on the right
  place(g, 'forge', 6.9, 1.2);
  const t = new Bucket(); // tools on a rail over the anvil
  // armor waiting on its stand, a barrel of blades, coal, ingots
  place(g, 'dragonscale', 7.6, 5.6, -0.55);
  place(g, 'barrel', 5, 1, 0);
  put(g, 'sword_1handed', 4.9, 1.35, 0.95, { r: [0.12, 0.4, PI - 0.1], s: 0.9 }); put(g, 'axe_1handed', 5.15, 1.4, 1.05, { r: [0.1, 1.2, 0.15], s: 0.9 });
  for (let i = 0; i < 22; i++) b.add(new THREE.IcosahedronGeometry(rnd(0.11, 0.2), 0), 0x25232b, 5.15 + rnd(-0.42, 0.42), rnd(0.05, 0.26), 2.55 + rnd(-0.36, 0.36));
  for (let i = 0; i < 6; i++) b.box(0.5, 0.14, 0.2, i % 2 ? 0xb9bfcc : 0xc98a3e, 4.2 + (i % 3) * 0.02, 0.08 + Math.floor(i / 2) * 0.15, 6.5 + (i % 2) * 0.24);
  for (const z of [6.2, 7]) b.box(0.9, 0.08, 0.1, WOOD, 4.2, 0.02, z);
  b.build(g); void t;
}

// Ink on old parchment: the four places heroes go, and the roads between.
function mapTexture() {
  const c = document.createElement('canvas'), W = c.width = 1400, HH = c.height = 900, x = c.getContext('2d');
  const ink = '#4a2c17', soft = '#8a5f36';
  const gr = x.createRadialGradient(W / 2, HH / 2, 120, W / 2, HH / 2, 820); gr.addColorStop(0, '#ecd6a4'); gr.addColorStop(0.7, '#d8b77c'); gr.addColorStop(1, '#a87b45');
  x.fillStyle = gr; x.fillRect(0, 0, W, HH);
  let s = 9; const r = (a, b) => { s = (s * 16807) % 2147483647; return a + (b - a) * s / 2147483647; };
  for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(110,70,30,${r(0.02, 0.07)})`; x.beginPath(); x.ellipse(r(0, W), r(0, HH), r(20, 110), r(15, 70), r(0, 3), 0, 7); x.fill(); }
  x.strokeStyle = ink; x.lineWidth = 7; x.strokeRect(38, 38, W - 76, HH - 76); x.lineWidth = 2.5; x.strokeRect(54, 54, W - 108, HH - 108);
  x.lineCap = x.lineJoin = 'round';
  const path = (p, w, col = ink, dash = []) => { x.strokeStyle = col; x.lineWidth = w; x.setLineDash(dash); x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); x.setLineDash([]); };
  // river
  x.strokeStyle = '#5d7f86'; x.lineWidth = 15; x.beginPath(); x.moveTo(930, 60); x.bezierCurveTo(820, 260, 960, 420, 780, 560); x.bezierCurveTo(660, 660, 720, 760, 650, 845); x.stroke();
  // woods
  for (let i = 0; i < 34; i++) { const a = 130 + (i % 7) * 58 + r(-14, 14), b = 150 + Math.floor(i / 7) * 46 + r(-8, 8); x.fillStyle = i % 3 ? '#5f7a45' : '#4b6639'; x.strokeStyle = ink; x.lineWidth = 3; x.beginPath(); x.moveTo(a, b - 46); x.lineTo(a + 22, b + 8); x.lineTo(a - 22, b + 8); x.closePath(); x.fill(); x.stroke(); path([[a, b + 8], [a, b + 20]], 5); }
  // dragon's peak
  for (const [a, b, k] of [[1030, 300, 0.8], [1230, 310, 0.85], [1130, 290, 1.35]]) { x.fillStyle = '#9c8a78'; x.strokeStyle = ink; x.lineWidth = 5; x.beginPath(); x.moveTo(a, b - 150 * k); x.lineTo(a + 95 * k, b); x.lineTo(a - 95 * k, b); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#f3ead2'; x.beginPath(); x.moveTo(a, b - 150 * k); x.lineTo(a + 32 * k, b - 98 * k); x.lineTo(a + 8 * k, b - 112 * k); x.lineTo(a - 12 * k, b - 92 * k); x.lineTo(a - 32 * k, b - 100 * k); x.closePath(); x.fill(); x.stroke(); }
  // old crypt
  x.fillStyle = '#8d8798'; x.strokeStyle = ink; x.lineWidth = 5; x.fillRect(215, 590, 190, 105); x.strokeRect(215, 590, 190, 105); x.beginPath(); x.moveTo(195, 590); x.lineTo(310, 520); x.lineTo(425, 590); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#21161a'; x.beginPath(); x.arc(310, 640, 30, PI, 0); x.lineTo(340, 695); x.lineTo(280, 695); x.fill(); for (const a of [165, 455, 500]) { x.fillStyle = '#a7a1ae'; x.beginPath(); x.arc(a, 668, 17, PI, 0); x.lineTo(a + 17, 700); x.lineTo(a - 17, 700); x.closePath(); x.fill(); x.stroke(); }
  // burning deep
  for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; path([[1090, 660], [1090 + Math.cos(a) * 75, 660 + Math.sin(a) * 42], [1090 + Math.cos(a + 0.2) * r(110, 150), 660 + Math.sin(a + 0.2) * r(62, 84)]], 6, '#b23a1a'); }
  x.fillStyle = '#2a1512'; x.beginPath(); x.ellipse(1090, 660, 78, 44, 0, 0, 7); x.fill(); x.fillStyle = '#ee6a24'; x.beginPath(); x.ellipse(1090, 668, 48, 23, 0, 0, 7); x.fill();
  // the shop in the middle, and roads
  const home = [700, 425]; x.strokeStyle = '#9b2418';
  for (const [a, b, d, e] of [[470, 390, 590, 470], [560, 560, 430, 610], [860, 330, 985, 345], [860, 520, 960, 610]]) { x.lineWidth = 7; x.setLineDash([20, 17]); x.beginPath(); x.moveTo(...home); x.quadraticCurveTo(d, e, a === 470 ? 455 : a === 560 ? 440 : a === 860 && b === 330 ? 1010 : 975, a === 470 ? 335 : a === 560 ? 640 : b === 330 ? 318 : 650); x.stroke(); } x.setLineDash([]);
  x.fillStyle = '#9b2418'; x.strokeStyle = ink; x.lineWidth = 5; x.fillRect(666, 400, 68, 50); x.strokeRect(666, 400, 68, 50); x.beginPath(); x.moveTo(652, 400); x.lineTo(700, 358); x.lineTo(748, 400); x.closePath(); x.fill(); x.stroke();
  path([[1040, 610], [1140, 710]], 13, '#9b2418'); path([[1140, 610], [1040, 710]], 13, '#9b2418');
  x.fillStyle = ink; x.textAlign = 'center'; x.font = 'italic 700 45px Georgia, "DejaVu Serif", serif';
  for (const [t, a, b] of [['Whispering Woods', 320, 425], ['The Old Crypt', 325, 755], ['Dragon’s Peak', 1130, 358], ['The Burning Deep', 1090, 800]]) x.fillText(t, a, b);
  // compass
  const [cx, cy] = [815, 755]; for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 - PI / 2, l = i % 2 ? 30 : 62; x.fillStyle = i % 2 ? soft : ink; x.beginPath(); x.moveTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); x.lineTo(cx + Math.cos(a + 0.5) * 13, cy + Math.sin(a + 0.5) * 13); x.lineTo(cx + Math.cos(a - 0.5) * 13, cy + Math.sin(a - 0.5) * 13); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export const TABLE = { x: WORK + 4.1, z: 4.1, y: 1.18 };
export function buildWarRoom(g) {
  reseed(17);
  const b = new Bucket(), { x: X, z: Z, y: Y } = TABLE;
  place(g, 'bigrug', X, Z, 0, 1.75);
  // the table: one huge slab on carved legs, banded in iron
  for (let i = 0; i < 4; i++) b.box(4.1, 0.2, 0.62, i % 2 ? 0x6b3f26 : 0x754629, X, Y - 0.1, Z - 0.96 + i * 0.64);
  for (const s of [-1, 1]) { b.box(0.14, 0.24, 2.62, IRON, X + s * 1.9, Y - 0.1, Z); for (const k of [-1, 1]) { b.cyl(0.17, 0.24, 1, DARK, X + s * 1.6, 0.5, Z + k * 0.95, 8); b.cyl(0.25, 0.25, 0.12, DARK, X + s * 1.6, 0.08, Z + k * 0.95, 8); } b.box(0.16, 0.16, 1.9, DARK, X + s * 1.6, 0.35, Z); }
  b.box(3.2, 0.16, 0.16, DARK, X, 0.35, Z);
  // the map: wavy parchment with rolled ends
  const geo = new THREE.PlaneGeometry(3.15, 2.03, 40, 26).rotateX(-PI / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = p.getX(i), c = p.getZ(i), e = Math.max(0, Math.abs(a) - 1.38); p.setY(i, 0.018 + 0.012 * Math.sin(a * 4 + c * 3) + e * e * 7); }
  geo.computeVertexNormals();
  const map = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: mapTexture(), roughness: 0.95, side: THREE.DoubleSide }));
  map.position.set(X, Y + 0.02, Z); map.rotation.y = 0.05; map.receiveShadow = map.castShadow = true;
  g.add(map);
  const on = (u, v) => [X + (u / 1400 - 0.5) * 3.15, Z + (v / 900 - 0.5) * 2.03];
  // the knife, stabbed right into the Burning Deep
  const [kx, kz] = on(1090, 660);
  const knife = new THREE.Group(), blade = makeItem('dagger'), box = new THREE.Box3().setFromObject(blade), c = box.getCenter(new THREE.Vector3());
  blade.position.set(-c.x, -box.max.y, -c.z);
  const flip = new THREE.Group(); flip.add(blade); flip.rotation.x = PI; knife.add(flip);
  knife.position.set(kx, Y - 0.16, kz); knife.rotation.set(0.12, 0.5, 0.2); knife.scale.setScalar(1.15);
  g.add(knife);
  // carved pieces for the heroes, one on the road already
  const pawn = (u, v, col) => { const [x, z] = on(u, v), y = Y + 0.03; b.cyl(0.085, 0.1, 0.05, BRASS, x, y + 0.025, z, 10); b.cyl(0.035, 0.08, 0.2, col, x, y + 0.14, z, 8); b.add(new THREE.IcosahedronGeometry(0.065, 1), col, x, y + 0.28, z); };
  pawn(800, 375, 0x9fb3d6); pawn(655, 505, 0x2aa28f); pawn(735, 515, 0xc8643c);
  candle(g, b, X - 1.78, Y, Z - 1.05, 0.34); candle(g, b, X - 1.6, Y, Z - 1.1, 0.2); candle(g, b, X + 1.78, Y, Z - 1.05, 0.26);
  // gold, a goblet, letters
  for (let i = 0; i < 12; i++) b.cyl(0.065, 0.065, 0.025, BRASS, X + 1.72 + rnd(-0.1, 0.1), Y + 0.015 + (i % 4) * 0.026, Z + 0.9 + rnd(-0.14, 0.14), 9);
  b.add(new THREE.LatheGeometry([[0, 0], [0.1, 0], [0.03, 0.05], [0.03, 0.14], [0.1, 0.2], [0.11, 0.32], [0.08, 0.32], [0, 0.22]].map((q) => new THREE.Vector2(...q)), 10), 0xb9bfcc, X - 1.78, Y, Z + 0.85);
  // stools
  for (const [x, z] of [[X - 2.7, Z + 0.5], [X + 2.65, Z + 1.3]]) { b.cyl(0.36, 0.36, 0.12, LIGHT, x, 0.72, z, 10); for (let i = 0; i < 3; i++) b.cyl(0.05, 0.07, 0.72, WOOD, x + Math.cos(i * 2.1) * 0.22, 0.36, z + Math.sin(i * 2.1) * 0.22, 6); }
  // the walls: a dragon skull between banners, blades, and a board of notes
  const dr = place(g, 'drake', WORK + 4.1, 0.05); void dr;
  place(g, 'tapestry', WORK + 1.9, 0.05); place(g, 'tapestry', WORK + 6.2, 0.05);
  place(g, 'skull', WORK + 7.3, 1, -0.5);
  place(g, 'brazier', WORK + 0.85, 6.6); place(g, 'brazier', WORK + 7.2, 6.6);
  place(g, 'chest', WORK + 5.9, 0.95, 0);
  place(g, 'rack', WORK + 2.15, 0.9);
  [['sword_1handed', -0.55], ['axe_1handed', 0], ['sword_2handed_color', 0.5]].forEach(([n, dx]) => put(g, n, WORK + 2.15 + dx, 1.25, 1.05, { s: 0.75, r: [-0.14, PI / 2, n[0] === 'a' ? 0 : PI] }));
  const w = buildPiece('wheel'); w.position.set(X, 0, Z); void w;
  b.build(g);
}
