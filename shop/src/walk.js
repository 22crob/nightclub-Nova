// Finding a way round the furniture: A* on a half-unit grid, then straightened.
import { ROOM, DOOR, OBSTACLES } from './room.js';

const S = 0.4, X0 = -22, Z0 = -6, NX = Math.round((8 - X0) / S), NZ = Math.round(12 / S), PAD = 0.42;

export function isFree(x, z) {
  if (x < -ROOM.x + PAD) return Math.abs(z - DOOR.z) < DOOR.half - 0.3; // doorway and path
  if (x > ROOM.x - PAD || Math.abs(z) > ROOM.z - PAD) return false;
  return !OBSTACLES.some(([cx, cz, w, d]) => Math.abs(x - cx) < w / 2 + PAD && Math.abs(z - cz) < d / 2 + PAD);
}

const cx = (i) => X0 + (i + 0.5) * S, cz = (j) => Z0 + (j + 0.5) * S;
const free = [];
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) free.push(isFree(cx(i), cz(j)));

function nearest(x, z) {
  let best = -1, bd = Infinity;
  for (let k = 0; k < free.length; k++) {
    if (!free[k]) continue;
    const d = (cx(k % NX) - x) ** 2 + (cz((k / NX) | 0) - z) ** 2;
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

function clear(a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
  for (let i = 1; i < n; i++) if (!isFree(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
  return true;
}

export function findPath(from, to) {
  const start = nearest(from.x, from.z), goal = nearest(to.x, to.z);
  const gi = goal % NX, gj = (goal / NX) | 0;
  const cost = new Map([[start, 0]]), prev = new Map(), open = [[0, start]], done = new Set();
  while (open.length) {
    let m = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i;
    const [, k] = open.splice(m, 1)[0];
    if (k === goal) break;
    if (done.has(k)) continue;
    done.add(k);
    const i = k % NX, j = (k / NX) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = i + di, b = j + dj, n = b * NX + a;
      if ((!di && !dj) || a < 0 || b < 0 || a >= NX || b >= NZ || !free[n]) continue;
      if (di && dj && (!free[j * NX + a] || !free[b * NX + i])) continue;
      const c = cost.get(k) + Math.hypot(di, dj);
      if (c < (cost.get(n) ?? Infinity)) {
        cost.set(n, c);
        prev.set(n, k);
        open.push([c + Math.hypot(a - gi, b - gj), n]);
      }
    }
  }
  const cells = [];
  for (let k = goal; k !== undefined && k !== start; k = prev.get(k)) cells.unshift({ x: cx(k % NX), z: cz((k / NX) | 0) });
  const pts = [{ x: from.x, z: from.z }, ...cells, { x: to.x, z: to.z }];
  const path = [];
  for (let a = 0; a < pts.length - 1;) {
    let b = pts.length - 1;
    while (b > a + 1 && !clear(pts[a], pts[b])) b--;
    path.push(pts[b]);
    a = b;
  }
  return path;
}
