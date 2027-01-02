// Where people can walk. The floor is a half-tile grid; A* finds the way and
// the result is straightened. Pieces are records: { type, x, z, rot }.
import { FURNITURE } from './data.js';

export const DOOR = { z: 4.5, half: 1.1, h: 3.2 };
export const STREET_X = -12;
const S = 0.5, PAD = 0.4;

export function footprint(f) {
  const d = FURNITURE[f.type];
  return f.rot % 2 ? [d.d, d.w] : [d.w, d.d];
}
// A point given in the piece's own space, as a place on the floor.
export function toFloor(f, lx, lz) {
  const a = (f.rot * Math.PI) / 2, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
  return { x: f.x + lx * c + lz * s, z: f.z - lx * s + lz * c };
}
const frontAngle = (f) => (f.rot * Math.PI) / 2;

export function overlaps(a, b) {
  const [aw, ad] = footprint(a), [bw, bd] = footprint(b);
  return Math.abs(a.x - b.x) < (aw + bw) / 2 - 0.01 && Math.abs(a.z - b.z) < (ad + bd) / 2 - 0.01;
}

// Where a new stockroom's door can go: a place along the right wall people can reach.
export function findDoor(room, furniture) {
  const nav = new Nav(room, furniture);
  return [3, 2.5, 3.5, 2, 4].find((z) => nav.reachable(room.w - 0.5, z));
}

export class Nav {
  constructor(room, furniture, tills = 1) {
    this.room = room;
    this.back = room.back;
    this.solid = furniture.filter((f) => !FURNITURE[f.type].flat).map((f) => [f.x, f.z, ...footprint(f)]);
    this.nx = (room.w + (room.back?.w ?? 0) - STREET_X) / S + 1;
    this.nz = room.d / S + 1;
    this.ok = new Uint8Array(this.nx * this.nz); // walkable and reachable from the street
    const start = this.index(STREET_X, DOOR.z), todo = [start];
    this.ok[start] = 1;
    while (todo.length) {
      const k = todo.pop();
      for (const [n] of this.around(k)) {
        if (!this.ok[n] && this.free(...this.at(n))) { this.ok[n] = 1; todo.push(n); }
      }
    }
    // can the stocker get into the stockroom?
    this.backOk = !!this.back && !!this.ok[this.index(room.w + 1, this.back.door)];
    const counter = furniture.find((f) => f.type === 'counter');
    const line = counter ? this.queueSpots(counter) : [];
    // where people are served, and where they wait
    this.serve = line.slice(0, 1);
    this.queue = line.slice(1);
    if (tills > 1 && line.length) {
      const two = [0.75, -0.75].map((x) => ({ ...toFloor(counter, x, FURNITURE.counter.d / 2 + 0.55), face: line[0].face }));
      if (two.every((p) => this.reachable(p.x, p.z))) this.serve = two;
    }
    this.stands = new Map(furniture.filter((f) => FURNITURE[f.type].cat).map((f) => [f, this.standSpots(f)]));
  }

  index(x, z) { return Math.round(z / S) * this.nx + Math.round((x - STREET_X) / S); }
  at(k) { return [STREET_X + (k % this.nx) * S, Math.floor(k / this.nx) * S]; }

  free(x, z) {
    if (x < 0.45) return x >= STREET_X - 0.01 && Math.abs(z - DOOR.z) < 0.6;
    const in_ = x - this.room.w;
    if (this.back && in_ > -0.45) { // through the doorway, then between the racks
      const { w, d, door } = this.back;
      return in_ < 0.5 ? Math.abs(z - door) < 0.6 : in_ < w - 1.2 && z > 1.4 && z < d - 0.45;
    }
    if (in_ > -0.45 || z < 0.45 || z > this.room.d - 0.45) return false;
    return !this.solid.some(([cx, cz, w, d]) => Math.abs(x - cx) < w / 2 + PAD && Math.abs(z - cz) < d / 2 + PAD);
  }
  reachable(x, z) { return this.free(x, z) && !!this.ok[this.nearest(x, z, 0.8)]; }

  around(k) {
    const i = k % this.nx, j = Math.floor(k / this.nx), out = [];
    if (i) out.push([k - 1, 1]);
    if (i < this.nx - 1) out.push([k + 1, 1]);
    if (j) out.push([k - this.nx, 1]);
    if (j < this.nz - 1) out.push([k + this.nx, 1]);
    return out;
  }

  nearest(x, z, max = Infinity) {
    let best = -1, bd = max * max;
    for (let k = 0; k < this.ok.length; k++) {
      if (!this.ok[k]) continue;
      const [a, b] = this.at(k), d = (a - x) ** 2 + (b - z) ** 2;
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }

  standSpots(f) {
    const { w, d } = FURNITURE[f.type], n = Math.max(1, w - 1), out = [];
    for (let i = 0; i < n; i++) {
      const p = toFloor(f, (i - (n - 1) / 2) * (w > 2 ? 1 : 1.05), d / 2 + 0.6);
      if (this.reachable(p.x, p.z)) out.push({ ...p, face: frontAngle(f) + Math.PI });
    }
    if (!out.length) {
      const p = toFloor(f, 0, d / 2 + 0.6);
      if (this.reachable(p.x, p.z)) out.push({ ...p, face: frontAngle(f) + Math.PI });
    }
    return out;
  }

  // The line: straight back from the counter, bending where something is in the way.
  queueSpots(c) {
    const first = toFloor(c, 0, FURNITURE.counter.d / 2 + 0.55);
    if (!this.reachable(first.x, first.z)) return [];
    const spots = [{ ...first, face: frontAngle(c) + Math.PI }];
    const a = frontAngle(c);
    let dir = a;
    while (spots.length < 6) {
      const p = spots[spots.length - 1];
      const next = [dir, a, a + Math.PI / 2, a - Math.PI / 2].map((t) => ({ t, x: p.x + Math.sin(t) * 1.15, z: p.z + Math.cos(t) * 1.15 }))
        .find((q) => q.x > 1.4 && this.reachable(q.x, q.z) && !spots.some((s) => Math.hypot(s.x - q.x, s.z - q.z) < 1));
      if (!next) break;
      dir = next.t;
      spots.push({ x: next.x, z: next.z, face: Math.atan2(p.x - next.x, p.z - next.z) });
    }
    return spots;
  }

  // A quiet spot out of everyone's way, for the stocker to wait in.
  quietSpot() {
    const busy = [...this.serve, ...this.queue, ...[...this.stands.values()].flat(), { x: 1, z: DOOR.z }];
    let best = null, far = -1;
    for (let k = 0; k < this.ok.length; k++) {
      if (!this.ok[k]) continue;
      const [x, z] = this.at(k);
      if (x < 0.5) continue;
      const d = Math.min(3, ...busy.map((b) => Math.hypot(b.x - x, b.z - z))) - (x + z) * 0.01;
      if (d > far) { far = d; best = { x, z, face: -0.6 }; }
    }
    return best;
  }

  clear(a, b) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.12);
    for (let i = 1; i < n; i++) if (!this.free(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
    return true;
  }

  path(from, to) {
    const start = this.nearest(from.x, from.z), goal = this.nearest(to.x, to.z), [gx, gz] = this.at(goal);
    const cost = new Map([[start, 0]]), prev = new Map(), open = [[0, start]], done = new Set();
    while (open.length) {
      let m = 0;
      for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i;
      const k = open[m][1];
      open[m] = open[open.length - 1];
      open.pop();
      if (k === goal) break;
      if (done.has(k)) continue;
      done.add(k);
      for (const [n] of this.around(k)) {
        if (!this.ok[n]) continue;
        const c = cost.get(k) + S;
        if (c < (cost.get(n) ?? Infinity)) {
          const [x, z] = this.at(n);
          cost.set(n, c);
          prev.set(n, k);
          open.push([c + Math.hypot(x - gx, z - gz), n]);
        }
      }
    }
    const pts = [{ x: to.x, z: to.z }];
    for (let k = goal; k !== undefined; k = prev.get(k)) { const [x, z] = this.at(k); pts.unshift({ x, z }); }
    pts.unshift({ x: from.x, z: from.z });
    const path = [];
    for (let a = 0; a < pts.length - 1;) {
      let b = pts.length - 1;
      while (b > a + 1 && !this.clear(pts[a], pts[b])) b--;
      path.push(pts[b]);
      a = b;
    }
    return path;
  }
}

// Why a piece can't go somewhere, or null if it can.
export function whyNot(room, others, f) {
  const [w, d] = footprint(f), flat = FURNITURE[f.type].flat;
  if (f.x - w / 2 < -0.01 || f.z - d / 2 < -0.01 || f.x + w / 2 > room.w + 0.01 || f.z + d / 2 > room.d + 0.01) return 'Outside the room';
  if (others.some((o) => !!FURNITURE[o.type].flat === !!flat && overlaps(o, f))) return 'Something is in the way';
  if (flat) return null;
  if (f.x - w / 2 < 1.5 && Math.abs(f.z - DOOR.z) < d / 2 + 1) return 'Keep the doorway clear';
  const nav = new Nav(room, [...others, f]);
  if (room.back && !nav.backOk) return 'Keep the stockroom door clear';
  if (!nav.serve.length) return 'Customers need to reach the counter';
  for (const [o, spots] of nav.stands) if (!spots.length) return o === f ? 'Leave room in front of it' : `That blocks the ${FURNITURE[o.type].name.toLowerCase()}`;
  return null;
}
