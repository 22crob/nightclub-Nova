// The forge: materials, making armor, and what it is worth. No drawing in here.
import { ARMOR, MATS, MASTER, FURNITURE, STAFF } from './data.js';
import { S, level } from './state.js';
import { heroOf } from './heroes.js';

// which set: finished armor is { id, fine }, a piece on the floor has its set as its type
export const kindOf = (a) => a.type ?? a.id;
export const forgeOf = () => S.furniture.find((f) => FURNITURE[f.type].forge);
export const matCount = (m) => S.mats[m] ?? 0;
export const hasMats = (id) => Object.entries(ARMOR[id].needs).every(([m, n]) => matCount(m) >= n);
export const worthOf = (a) => Math.round(ARMOR[kindOf(a)].worth * (a.fine ? MASTER : 1));
export const armorName = (a) => `${a.fine ? 'Masterwork ' : ''}${ARMOR[kindOf(a)].name}`;
export const priceOfArmor = (rec) => rec.price ?? worthOf(rec);
export const craftDays = () => STAFF.smith.days[Math.max(0, S.staff.smith - 1)];
// Why this can't be made right now, or null.
export function whyNotMake(id) {
  const a = ARMOR[id];
  if (a.level > level()) return `Level ${a.level}`;
  if (!hasMats(id)) return 'Needs more materials';
  if (!forgeOf()) return 'Needs a forge';
  if (!S.staff.smith) return 'Needs a blacksmith';
  if (S.craft) return 'The blacksmith is busy';
  return S.gold < a.fee ? 'Not enough gold' : null;
}
export function make(id) {
  if (whyNotMake(id)) return false;
  for (const [m, n] of Object.entries(ARMOR[id].needs)) S.mats[m] -= n;
  S.gold -= ARMOR[id].fee;
  S.craft = { id, from: S.day, done: S.day + craftDays(), fine: S.staff.smith === 3 };
  return true;
}
// In the morning: is it done? Gives the finished armor.
export function finish() {
  if (!S.craft || S.day < S.craft.done) return null;
  const a = { id: S.craft.id, fine: S.craft.fine };
  S.craft = null;
  S.armory.push(a);
  return a;
}
// A hero puts it on; what they wore before comes back to you.
export function wear(k, a) {
  const h = heroOf(k);
  if (h.trip) return false;
  if (h.armor) S.armory.push(h.armor);
  h.armor = { id: kindOf(a), fine: !!a.fine };
  return true;
}
export const matName = (m, n) => (m === 'silk' || m === 'bark' ? MATS[m] : n === 1 ? MATS[m] : `${MATS[m]}s`).toLowerCase();
