// The saved game and the money rules. No drawing in here.
import { ITEMS, FURNITURE, ROOMS, LEVELS, GOALS, NEWS, START_GOLD, SELL_BACK, PAINT_CHARM, WALLS, FLOORS } from './data.js';
import { slotsOf } from './furniture.js';

const KEY = 'magicShopSave_v1';
const fresh = () => ({
  gold: START_GOLD, day: 1, fame: 0, room: 0, till: 0, sign: 0, wall: 'plaster', floor: 'oak',
  ownedPaint: ['plaster', 'oak'], prices: {}, news: -1, goal: 0, history: [], nextId: 3,
  stats: { healBought: 0, opened: 0, sold: 0, bestProfit: 0 },
  furniture: [
    { id: 1, type: 'counter', x: 5.5, z: 1, rot: 0 },
    { id: 2, type: 'shelf', x: 2, z: 0.5, rot: 0, items: Array(slotsOf('shelf')).fill(null) },
  ],
});

export const S = fresh();

export function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d?.furniture) Object.assign(S, d, { stats: { ...S.stats, ...d.stats } });
  } catch { /* no save, or storage is off: start fresh */ }
}
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage is off */ }
}
export function reset() {
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, fresh());
  save();
}

export const room = () => ROOMS[S.room];
export const level = () => LEVELS.filter((f) => S.fame >= f).length;
export const priceOf = (id) => S.prices[id] ?? ITEMS[id].base;
export const unlocked = (def) => (def.level ?? 1) <= level();
export const displays = (cat) => S.furniture.filter((f) => f.items && (!cat || FURNITURE[f.type].cat === cat));
export const capacity = (cat) => displays(cat).reduce((n, f) => n + f.items.length, 0);
export const freeSlots = (cat) => displays(cat).reduce((n, f) => n + f.items.filter((i) => !i).length, 0);
export const stockOf = (id) => displays(ITEMS[id].cat).reduce((n, f) => n + f.items.filter((i) => i === id).length, 0);
export const newsNow = () => NEWS[S.news];
export const wanted = (id) => !!newsNow()?.items.includes(id);

// Copies of the same decoration count for less each time.
export function charm() {
  const seen = {};
  let c = 0;
  for (const f of S.furniture) {
    const base = FURNITURE[f.type].charm;
    if (!base) continue;
    c += base * 0.7 ** (seen[f.type] ?? 0);
    seen[f.type] = (seen[f.type] ?? 0) + 1;
  }
  if (WALLS[S.wall].cost) c += PAINT_CHARM;
  if (FLOORS[S.floor].cost) c += PAINT_CHARM;
  return Math.round(c);
}

export function addStock(id) {
  for (const f of displays(ITEMS[id].cat)) {
    const i = f.items.indexOf(null);
    if (i >= 0) { f.items[i] = id; return true; }
  }
  return false;
}

export function buyStock(id, n) {
  let got = 0;
  while (got < n && S.gold >= ITEMS[id].cost && addStock(id)) { S.gold -= ITEMS[id].cost; got++; }
  if (id === 'heal') S.stats.healBought += got;
  return got;
}

// What it takes to put back everything sold yesterday, as far as shelves allow.
export function restockList() {
  const room = {}, list = [];
  for (const [id, n] of Object.entries(S.lastSold ?? {})) {
    const cat = ITEMS[id].cat;
    room[cat] ??= freeSlots(cat);
    const k = Math.min(n, room[cat]);
    room[cat] -= k;
    if (k) list.push([id, k]);
  }
  return list;
}

export const resale = (rec) => Math.round(FURNITURE[rec.type].cost * SELL_BACK);
// Sell a piece. Its goods move to other displays; what doesn't fit is refunded at cost.
export function sellFurniture(rec) {
  S.furniture.splice(S.furniture.indexOf(rec), 1);
  S.gold += resale(rec);
  for (const id of rec.items ?? []) if (id && !addStock(id)) S.gold += ITEMS[id].cost;
}

export function pickNews() {
  const lv = level();
  const ok = NEWS.map((n, i) => i).filter((i) => i !== S.news && NEWS[i].items.some((id) => ITEMS[id].level <= lv));
  S.news = ok[Math.floor(Math.random() * ok.length)];
}

export function goalValue(g) {
  return { displays: displays().length, charm: charm(), level: level(), room: S.room }[g.stat] ?? S.stats[g.stat];
}
// Pays every finished goal and returns them.
export function checkGoals() {
  const done = [];
  while (GOALS[S.goal] && goalValue(GOALS[S.goal]) >= GOALS[S.goal].target) {
    const g = GOALS[S.goal++];
    S.gold += g.gold;
    done.push(g);
  }
  return done;
}

// Closes the books on a day.
export function closeDay(log) {
  const rent = room().rent, r = { day: S.day, ...log, rent, profit: log.revenue - log.cost - rent };
  S.gold = Math.max(0, S.gold - rent);
  S.stats.bestProfit = Math.max(S.stats.bestProfit, r.profit);
  S.history.push({ day: r.day, profit: r.profit });
  if (S.history.length > 7) S.history.shift();
  S.day++;
  S.lastSold = { ...log.sold };
  pickNews();
  // Never stuck: with no stock and no money, family helps out.
  if (S.gold < 40 && !displays().some((f) => f.items.some(Boolean))) { S.gold += 60; r.gift = 60; }
  return r;
}
