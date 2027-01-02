// The top armor set: Magmaheart, and its materials. The body underneath is molten, and plates of cooled
// black scale lie over it with gaps between them, so every crack glows.
import * as THREE from 'three';
import { Bucket, rnd } from './build.js';
import { SUITS, PARTS, glow, limb, horn, curve, lay, ball, lathe } from './armor.js';
import { moving } from './motion.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const COAL = [0x131114, 0x1b181c, 0x252126, 0x171518], ROOT = 0x4a2a1e;
const coal = () => COAL[Math.floor(rnd(0, 3.99))];
const slab = (n = 6) => new THREE.CylinderGeometry(0.68, 1.04, 0.5, n).rotateX(PI / 2).rotateZ(PI / 6);
const HEX = slab(), FIVE = slab(5);
// Rows of slabs round a body, leaving the glow showing between them.
function crust(b, { y0, y1, rows, r, size, flat = 1, x = 0, z = 0, gap = 1.68, skip }) {
  for (let j = 0; j < rows; j++) {
    const k = rows > 1 ? j / (rows - 1) : 0, y = y0 + (y1 - y0) * k, R = r(k), n = Math.max(5, Math.round((2 * PI * R) / (size * gap)));
    for (let i = 0; i < n; i++) {
      const a = ((i + (j % 2) / 2) / n) * 2 * PI;
      if (skip?.(Math.atan2(Math.sin(a), Math.cos(a)), k)) continue;
      lay(b, i % 3 ? HEX : FIVE, size * rnd(0.9, 1.08), coal(), V(x + Math.sin(a) * R, y + rnd(-0.01, 0.01), z + Math.cos(a) * R * flat), V(Math.sin(a) * flat, rnd(-0.1, 0.1), Math.cos(a)), 0.1, V(0, 1, 0), rnd(-0.2, 0.2));
    }
  }
}
const own = (g, geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); moving.add(o); return o; };
function tongue(g, m, x, y, z, h, w, lean = 0, back = 0) { // one lick of fire, flickering
  const o = own(g, new THREE.LatheGeometry([[0, 0], [w, h * 0.22], [w * 0.8, h * 0.45], [w * 0.3, h * 0.78], [0, h]].map((p) => new THREE.Vector2(...p)), 6), m, x, y, z), p = rnd(0, 9);
  o.rotation.set(back, 0, lean);
  o.userData.tick = (t) => { const k = Math.sin(t * 9 + p) * 0.1 + Math.sin(t * 14.3 + p * 2) * 0.08; o.scale.set(1 - k * 0.6, 1 + k, 1 - k * 0.6); o.rotation.z = lean + Math.sin(t * 5 + p) * 0.06; };
}

SUITS.magmaheart = (g) => {
  const b = new Bucket(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, flatShading: true }));
  const lava = new Bucket(glow(1.9, 0.13, 0.002)), hot = new Bucket(glow(2.5, 0.34, 0.008)), white = new Bucket(glow(3, 1.25, 0.12)), LAVA = lava.material, HOT = hot.material;
  // a slab of basalt, cracked open
  b.cyl(0.7, 0.8, 0.16, 0x231f26, 0, 0.08, 0, 10);
  lava.cyl(0.66, 0.66, 0.03, 0xffffff, 0, 0.17, 0, 10);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 2 * PI; b.cyl(0.13, 0.17, 0.1 + (i % 3) * 0.05, coal(), Math.sin(a) * 0.56, 0.2, Math.cos(a) * 0.56, 6, 0, i); }
  b.cyl(0.35, 0.38, 0.08, 0x28232a, 0, 0.2, 0, 7);
  for (const k of [-1, 1]) {
    // boots and legs
    b.box(0.34, 0.2, 0.46, 0x28232a, k * 0.23, 0.33, 0.08, 0, k * 0.1);
    for (const c of [-0.1, 0, 0.1]) b.box(0.09, 0.13, 0.14, 0x3a3239, k * 0.24 + c, 0.3, 0.33, -0.2, 0, 0, 0.05);
    lava.box(0.3, 0.03, 0.4, 0xffffff, k * 0.23, 0.44, 0.06);
    limb(lava, [k * 0.22, 0.4, 0], [k * 0.22, 0.98, 0], 0.13, 0.17, 0xffffff);
    limb(lava, [k * 0.22, 0.95, 0], [k * 0.18, 1.45, 0], 0.17, 0.2, 0xffffff);
    crust(b, { y0: 0.52, y1: 0.86, rows: 3, r: (q) => 0.15 + q * 0.03, size: 0.115, x: k * 0.22 });
    b.add(new THREE.OctahedronGeometry(0.15).scale(1, 1.25, 0.8), 0x3a3239, k * 0.22, 1.02, 0.14);
    horn(b, [[k * 0.22, 1.08, 0.22], [k * 0.23, 1.2, 0.33], [k * 0.24, 1.34, 0.34]], 0.06, 0x141216, 0.006, 5);
    crust(b, { y0: 1.14, y1: 1.34, rows: 2, r: (q) => 0.19 + q * 0.01, size: 0.125, x: k * 0.2 });
    // arms and heavy stone fists
    limb(lava, [k * 0.54, 2.05, 0], [k * 0.72, 1.66, 0.08], 0.14, 0.13, 0xffffff);
    limb(lava, [k * 0.72, 1.68, 0.06], [k * 0.7, 1.28, 0.3], 0.13, 0.15, 0xffffff);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) {
      const t = i / 2.2, a = (j / 6) * 2 * PI + i * 0.5, c = V(k * 0.7, 1.34, 0.27).lerp(V(k * 0.72, 1.68, 0.06), t), d = V(Math.cos(a), 0.25 * Math.sin(a), Math.sin(a));
      lay(b, HEX, 0.112, coal(), c.addScaledVector(d, 0.155 - t * 0.02), d, 0.1, V(0, 1, -0.6).normalize());
    }
    for (let j = 0; j < 5; j++) { const a = (j / 5) * 2 * PI, d = V(Math.cos(a), 0, Math.sin(a)); lay(b, HEX, 0.112, coal(), V(k * 0.64, 1.84, 0.04).addScaledVector(d, 0.14), d, 0.1); }
    for (const s of [0, 1, 2]) horn(b, [[k * 0.82, 1.42 + s * 0.13, 0.2 - s * 0.07], [k * 0.94, 1.5 + s * 0.14, 0.14 - s * 0.07], [k * 1, 1.62 + s * 0.14, 0.06 - s * 0.07]], 0.05 - s * 0.006, 0x141216, 0.005, 5);
    b.box(0.3, 0.26, 0.3, 0x28232a, k * 0.7, 1.16, 0.37, 0.35, k * 0.1, 0, 0.05);
    for (const c of [-0.1, 0, 0.1]) { b.box(0.085, 0.17, 0.13, 0x3a3239, k * 0.7 + c, 1.02, 0.45, 0.35); hot.box(0.05, 0.035, 0.03, 0xffffff, k * 0.7 + c, 1.13, 0.535, 0.35); }
    // shoulders: two small volcanoes, erupting
    const q = V(k * 0.6, 2.1, 0), tilt = -k * 0.42, at = (x, y, z) => V(x, y, z).applyAxisAngle(V(0, 0, 1), tilt).add(q);
    b.add(lathe([[0, -0.1], [0.36, -0.12], [0.38, 0], [0.27, 0.16], [0.18, 0.34], [0.12, 0.32], [0.1, 0.24], [0, 0.24]], 9), 0x28232a, q.x, q.y, q.z, 0, 0, tilt, 0.08);
    const pool = at(0, 0.3, 0);
    white.add(new THREE.CylinderGeometry(0.125, 0.125, 0.03, 9), 0xffffff, pool.x, pool.y, pool.z, 0, 0, tilt);
    for (let i = 0; i < 7; i++) { // lava running down the sides
      const a = (i / 7) * 2 * PI + 0.35, c = Math.cos(a), s = Math.sin(a), low = [0.02, 0.13, -0.08][i % 3], w = (y) => (y > 0.16 ? 0.27 - (y - 0.16) * 0.5 : 0.38 - y * 0.68) - 0.012;
      const p = [[0.15, 0.345], [w(0.27), 0.27], [w(0.16), 0.16], ...(low < 0.1 ? [[w(Math.max(low, 0)), low]] : [])].map(([r, y], j) => at(Math.cos(a + j * 0.09) * r, y, Math.sin(a + j * 0.09) * r).toArray());
      horn(i % 2 ? hot : lava, p, 0.036, 0xffffff, 0.02, 6);
    }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * PI + 0.1, c = Math.cos(a), s = Math.sin(a); horn(b, [at(c * 0.33, 0, s * 0.33).toArray(), at(c * 0.43, 0.06, s * 0.43).toArray(), at(c * 0.5, 0.19, s * 0.5).toArray()], 0.06, 0x141216, 0.006, 5); }
    const up = at(0, 0.3, 0);
    tongue(g, HOT, up.x, up.y, up.z, 0.34, 0.075, tilt * 0.4); tongue(g, LAVA, up.x + k * 0.06, up.y - 0.02, up.z - 0.03, 0.24, 0.06, tilt * 1.5); tongue(g, LAVA, up.x - k * 0.05, up.y, up.z + 0.04, 0.2, 0.05, -tilt * 0.5);
  }
  // the molten body under its crust, open at the chest
  lava.add(lathe([[0, 0], [0.36, 0], [0.33, 0.24], [0.43, 0.66], [0.4, 0.9], [0.2, 1.02], [0, 1.02]], 14).scale(1, 1, 0.84), 0xffffff, 0, 1.36, 0);
  crust(b, { y0: 1.42, y1: 1.42, rows: 1, r: () => 0.39, size: 0.15, flat: 0.84 });
  crust(b, { y0: 1.63, y1: 2.2, rows: 4, r: (k) => 0.365 + Math.sin(k * 2.5) * 0.085, size: 0.142, flat: 0.84, skip: (a, k) => Math.abs(a) < 0.5 && k > 0.2 });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * 2 * PI; lay(b, HEX, 0.2, coal(), V(Math.sin(a) * 0.38, 1.27, Math.cos(a) * 0.33), V(Math.sin(a), 0.05, Math.cos(a)), 0.32); } // a skirt of big slabs
  // the magma heart, held by charred roots
  ball(b, 0.25, 0.27, 0.09, 0x141216, 0, 2.01, 0.34, 1);
  const heart = own(g, new THREE.IcosahedronGeometry(0.125, 0).scale(1, 1.25, 0.75), white.material, 0, 2.01, 0.45);
  heart.userData.tick = (t) => heart.scale.setScalar(1 + Math.max(0, Math.sin(t * 2.6)) ** 6 * 0.18); // it beats
  hot.add(new THREE.TorusGeometry(0.17, 0.02, 5, 9), 0xffffff, 0, 2.01, 0.42);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 2 * PI + 0.2, c = Math.cos(a), s = Math.sin(a), n = i % 2 ? 0.05 : -0.05;
    horn(b, curve([[c * 0.085, 2.01 + s * 0.1, 0.53], [c * 0.19, 2.01 + s * 0.2, 0.46], [c * 0.3 + n, 2 + s * 0.3, 0.38], [c * 0.4, 1.99 + s * 0.42 + n, 0.25 - Math.abs(c) * 0.16]], 7), 0.026, i % 3 ? ROOT : 0x63392a, 0.014, 5);
  }
  for (const o of [0, PI]) { const p = []; for (let i = 0; i <= 26; i++) { const a = (i / 26) * 2 * PI, t = a * 5 + o; p.push([Math.sin(a) * (0.41 + Math.cos(t) * 0.028), 1.53 + Math.sin(t) * 0.036, Math.cos(a) * (0.35 + Math.cos(t) * 0.028)]); } horn(b, p, 0.034, o ? ROOT : 0x63392a, 0.034, 5); }
  // helm: a closed helmet of black rock, fire behind the visor, and a crown of obsidian
  lava.cyl(0.18, 0.24, 0.2, 0xffffff, 0, 2.38, 0, 9);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI; lay(b, HEX, 0.12, coal(), V(Math.sin(a) * 0.25, 2.38, Math.cos(a) * 0.23), V(Math.sin(a), 0.5, Math.cos(a)), 0.1); }
  hot.add(new THREE.CylinderGeometry(0.235, 0.215, 0.36, 10), 0xffffff, 0, 2.62, 0);
  b.add(lathe([[0.27, 0], [0.285, 0.09], [0.24, 0.24], [0.1, 0.32], [0, 0.33]], 10), 0x28232a, 0, 2.7, 0);
  for (let i = 0; i < 7; i++) { const a = PI + (i - 3) * 0.52; b.box(0.15, 0.4, 0.07, coal(), Math.sin(a) * 0.245, 2.58, Math.cos(a) * 0.245, 0, a); }
  for (const k of [-1, 1]) {
    b.add(new THREE.ExtrudeGeometry(new THREE.Shape([[0.022, 0], [0.17, 0.1], [0.19, 0.25], [0.1, 0.225], [0.022, 0.17]].map(([x, y]) => new THREE.Vector2(x * k, y))), { depth: 0.07, bevelEnabled: false }), 0x332c33, 0, 2.4, 0.235, 0, k * 0.28);
    b.box(0.22, 0.075, 0.1, 0x141216, k * 0.11, 2.745, 0.255, 0, k * 0.3, k * 0.3); // brow
    horn(b, curve([[k * 0.24, 2.72, 0.02], [k * 0.45, 2.74, 0.04], [k * 0.56, 2.9, 0.08], [k * 0.5, 3.14, 0.12]], 7), 0.085, 0x19161b, 0.008, 6);
    for (const [x, y] of [[0.43, 2.735], [0.53, 2.84], [0.55, 2.96]]) lava.add(new THREE.TorusGeometry(0.062 - (y - 2.7) * 0.11, 0.011, 4, 8), 0xffffff, k * x, y, 0.05 + (y - 2.73) * 0.17, PI / 2, k * (0.9 - (y - 2.7) * 3), 0);
  }
  for (let i = 0; i < 9; i++) { const a = ((i - 4) / 9) * 2 * PI, h = i === 4 ? 0.42 : 0.3 - Math.abs(i - 4) * 0.025, c = Math.sin(a), d = Math.cos(a); horn(b, [[c * 0.23, 2.86, d * 0.23], [c * 0.27, 2.9 + h * 0.5, d * 0.27], [c * 0.25, 2.9 + h, d * 0.25]], 0.055, 0x141216, 0.005, 4); }
  tongue(g, HOT, 0, 2.95, -0.03, 0.5, 0.12); tongue(g, LAVA, 0.1, 2.93, -0.08, 0.36, 0.08, -0.25); tongue(g, LAVA, -0.1, 2.93, -0.08, 0.38, 0.08, 0.25); tongue(g, LAVA, 0, 2.93, 0.08, 0.28, 0.07, 0, 0.15);
  // the cloak: a lava flow, crusting over as it falls
  const wide = (k) => 0.36 + k * 0.28, deep = (k) => -0.33 - Math.sin(k * 1.9) * 0.2;
  const v = [], idx = [], N = 12;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= 6; i++) { const k = j / N, u = i / 3 - 1; v.push(u * wide(k), 2.28 - k * 1.95 - (j === N ? (i % 2) * 0.1 : 0), deep(k) + u * u * 0.13); if (i && j) { const p = j * 7 + i; idx.push(p, p - 1, p - 8, p, p - 8, p - 7, p, p - 8, p - 1, p, p - 7, p - 8); } }
  const sheet = new THREE.BufferGeometry(); sheet.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); sheet.setIndex(idx);
  g.add(new THREE.Mesh(sheet, glow(1.9, 0.13, 0.002)));
  const lining = new THREE.Mesh(sheet.clone().translate(0, 0, 0.03), new THREE.MeshStandardMaterial({ color: 0x1a1113, roughness: 0.95, side: THREE.DoubleSide, flatShading: true }));
  g.add(lining);
  for (let j = 0; j < 13; j++) { const k = (j + 0.3) / 13, n = 4 + Math.round(k * 2); for (let i = 0; i < n; i++) { const u = ((i + 0.5 + (j % 2 ? 0.22 : -0.22)) / n) * 2 - 1; if (Math.abs(u) > 1) continue; lay(b, i % 2 ? HEX : FIVE, (0.103 + k * 0.014) * rnd(0.96, 1.08), coal(), V(u * wide(k), 2.28 - k * 1.95, deep(k) + u * u * 0.13 - 0.02), V(u * 0.35, 0.1, -1), 0.05, V(0, 1, 0), rnd(-0.18, 0.18)); } }
  // bits of burning rock drifting up
  for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 0.8 + (i % 4) * 0.1; const o = own(g, new THREE.TetrahedronGeometry(0.022 + (i % 3) * 0.012), i % 3 ? LAVA : HOT, Math.sin(a) * r, 0.7 + i * 0.21, Math.cos(a) * r * 0.75); o.rotation.set(i, i * 2, 0);
    o.userData.tick = (t) => { const k = (i / 12 + t * 0.09) % 1; o.position.y = 0.4 + k * 2.9; o.rotation.y = t * 1.5 + i; o.scale.setScalar(Math.min(1, k * 6, (1 - k) * 3)); }; }
  for (const q of [b, lava, hot, white]) q.build(g, q === b);
};

Object.assign(PARTS, {
  hscale(g) { const b = new Bucket(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.2, flatShading: true })), l = new Bucket(glow(1.9, 0.13, 0.002));
    const pts = [[0, -0.95], [0.55, -0.35], [0.62, 0.35], [0, 0.65], [-0.62, 0.35], [-0.55, -0.35]], mid = [0.05, -0.05];
    l.add(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * 0.97, y * 0.97))), { depth: 0.1, bevelEnabled: false }), 0xffffff, 0, 0, 0);
    pts.forEach((p, i) => { const q = pts[(i + 1) % 6], c = [(p[0] + q[0] + mid[0]) / 3, (p[1] + q[1] + mid[1]) / 3], s = (r) => new THREE.Vector2(c[0] + (r[0] - c[0]) * 0.88, c[1] + (r[1] - c[1]) * 0.88); b.add(new THREE.ExtrudeGeometry(new THREE.Shape([s(p), s(q), s(mid)]), { depth: 0.1, bevelThickness: 0.06, bevelSize: 0.01, bevelSegments: 1 }), COAL[i % 4], 0, 0, 0.1, 0, 0, 0, 0.05); });
    b.build(g); l.build(g); g.rotation.set(-0.15, 0.3, 0.25); },
  core(g) { const b = new Bucket(), w = new Bucket(glow(2.3, 0.5, 0.02)), l = new Bucket(glow(1.9, 0.13, 0.002)); w.add(new THREE.IcosahedronGeometry(0.5, 1), 0xffffff, 0, 0, 0); l.add(new THREE.IcosahedronGeometry(0.56, 0), 0xffffff, 0, 0, -0.08);
    const ico = new THREE.IcosahedronGeometry(0.66, 1).getAttribute('position'); for (let i = 0; i < ico.count; i += 3) { const d = V(0, 0, 0); for (let j = 0; j < 3; j++) d.add(V(ico.getX(i + j), ico.getY(i + j), ico.getZ(i + j))); d.normalize(); if (d.dot(V(0.2, 0.15, 0.95)) > 0.8) continue; lay(b, FIVE, 0.17, COAL[(i / 3) % 4], d.clone().multiplyScalar(0.58), d, 0); }
    b.build(g); w.build(g); l.build(g); },
});

export { crust, tongue, coal, own, HEX, FIVE };
