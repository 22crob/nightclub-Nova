// The stockroom's racks and crates. How full they look follows S.store.
import * as THREE from 'three';
import { Bucket } from './build.js';
import { modelOf } from './furniture.js';
import { ITEMS } from './data.js';

const WOOD = 0x8a5233, DARK = 0x5a3424, LIGHT = 0xb67a48;
let proto;
function crate() {
  if (!proto) {
    const b = new Bucket(), holder = new THREE.Group();
    b.box(0.76, 0.08, 0.56, DARK, 0, 0.04, 0);
    for (const s of [-1, 1]) {
      for (const y of [0.15, 0.36]) { b.box(0.8, 0.17, 0.06, LIGHT, 0, y, s * 0.27); b.box(0.06, 0.17, 0.5, LIGHT, s * 0.37, y, 0); }
      for (const z of [-1, 1]) b.box(0.09, 0.5, 0.09, WOOD, s * 0.37, 0.25, z * 0.27);
    }
    proto = b.build(holder);
  }
  return proto.clone();
}

// Where crates stand, in the room's own space: [x, y, z, turn]
function spotsFor({ w, d, size }) {
  const out = [], n = Math.floor((w - 0.5) / 0.93);
  for (const y of [0.12, 1.22, 2.32]) for (let i = 0; i < n; i++) out.push([w / 2 + (i - (n - 1) / 2) * 0.93, y, 0.55, 0]);
  for (let y = 0; y < size; y++) for (let z = 1.9; z < d - 0.5; z += 0.9) out.push([w - 0.62, y * 0.52, z, Math.PI / 2 + 0.06 * Math.sin(z * 9)]);
  return out.slice(0);
}

export function buildStockroom(parent, back) {
  const g = new THREE.Group(), b = new Bucket(), spots = spotsFor(back);
  parent.add(g);
  const len = back.w - 0.4;
  for (const y of [0.06, 1.16, 2.26]) b.box(len, 0.12, 0.8, LIGHT, back.w / 2, y, 0.5);
  for (const x of [0.24, back.w / 2, back.w - 0.24]) for (const z of [0.16, 0.86]) b.box(0.13, 3.1, 0.13, WOOD, x, 1.55, z);
  b.build(g).userData.own = true;
  const shown = spots.map(([x, y, z, turn]) => {
    const h = new THREE.Group();
    h.position.set(x, y, z);
    h.rotation.y = turn;
    h.add(crate());
    h.visible = false;
    g.add(h);
    return { h };
  });
  return {
    sync(store) {
      const per = back.holds / spots.length, want = [];
      for (const [id, n] of Object.entries(store)) for (let i = 0; i < Math.ceil(n / per); i++) want.push(id);
      // every kind keeps at least one crate, even when the room is packed
      want.sort((a, c) => want.indexOf(a) - want.indexOf(c));
      while (want.length > spots.length) {
        const dup = want.findIndex((id, i) => want.indexOf(id) !== i);
        want.splice(dup < 0 ? want.length - 1 : dup, 1);
      }
      shown.forEach((s, i) => {
        const id = want[i];
        s.h.visible = !!id;
        if (s.id === id) return;
        s.goods?.removeFromParent();
        s.id = id;
        if (id) s.h.add((s.goods = inCrate(id)));
      });
    },
  };
}

// A couple of the goods, poking out of their crate.
export function inCrate(id) {
  const g = new THREE.Group(), potion = ITEMS[id].cat === 'potion';
  for (const x of potion ? [-0.2, 0.02, 0.22] : [-0.14, 0.14]) {
    const o = modelOf(id);
    o.scale.setScalar(potion ? 0.8 : 0.42);
    o.position.set(x, potion ? 0.14 : 0.42, x * 0.3);
    if (!potion) o.rotation.set(0.15, x * 4, x * 2);
    g.add(o);
  }
  return g;
}
