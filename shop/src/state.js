// The saved game and the money rules. No drawing in here.
import { SPARES, SETS, STOCKROOM, RECIPES, HERBS, BATCH, BREWS, STAFF, ITEMS, FURNITURE, ROOMS, LEVELS, NEWS, START_GOLD, SELL_BACK, PAINT_CHARM, WALLS, FLOORS } from './data.js';
import { slotsOf } from './furniture.js';

const KEY = 'magicShopSave_v1';
const fresh = () => ({
  gold: START_GOLD, day: 1, fame: 0, room: 0, till: 0, sign: 0, wall: 'plaster', floor: 'oak',
  ownedPaint: ['plaster', 'oak'], prices: {}, news: -1, history: [], nextId: 3,
  staff: { cashier: 0, stocker: 0, smith: 0 }, noRefill: {}, auto: false,
  // brewing: recipes you know, mixes that failed, batches made today, home-made bottles
  // not yet sold
  recipes: { heal: 1 }, tried: [], brews: 0, brewed: {},
  // the stockroom's size (0 is none), where its door is, and the goods kept in the back
  stockroom: 0, storeDoor: 3, store: {},
  // heroes: each one's name number, wins and adventure; decorations they found (gifts)
  // and free herbs (pouch) not used yet
  heroes: {}, heroAsked: 0, gifts: [], pouch: {}, tales: [], fallen: [],
  // the forge: materials, what the blacksmith is making, and finished armor not on show
  // blueprints found: 1 is a torn half, 2 the whole plan
  plans: {},
  mats: {}, craft: null, armory: [],
  // the back rooms: a second cauldron, what this shop had before its level, and the newest room you have seen (by level)
  pots: 0, early: {}, seenBack: 0,
  music: true,
  stats: { opened: 0, sold: 0, bestProfit: 0 },
  furniture: [
    { id: 1, type: 'counter', x: 5.5, z: 1, rot: 0 },
    { id: 2, type: 'shelf', x: 2, z: 0.5, rot: 0, items: Array(slotsOf('shelf')).fill(null) },
  ],
});

export const S = fresh();

// Cauldrons and forges used to stand in the shop. Now the back rooms come with them, so pay those back.
function moveToBack(d) {
  const old = d?.furniture?.filter((f) => FURNITURE[f.type]?.back) ?? [];
  if (!old.length) return;
  const pots = old.filter((f) => f.type === 'cauldron').length, lv = LEVELS.filter((f) => d.fame >= f).length;
  d.pots = pots > 1 ? 1 : 0; // a second cauldron is still something you buy
  d.early = Object.fromEntries(old.filter((f) => lv < FURNITURE[f.type].level).map((f) => [f.type, true]));
  d.refund = old.reduce((n, f) => n + FURNITURE[f.type].cost, 0) - d.pots * FURNITURE.cauldron.cost;
  d.gold += d.refund;
  d.furniture = d.furniture.filter((f) => !old.includes(f));
}
export function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d?.cellar) { d.store ??= d.cellar; delete d.cellar; }
    // stockers used to buy for you; give shops that already have one a room to carry from
    if (d?.staff?.stocker && !d.stockroom) { d.stockroom = 1; d.newRoom = true; }
    moveToBack(d);
    if (d?.furniture) Object.assign(S, d, { stats: { ...S.stats, ...d.stats }, staff: { ...S.staff, ...d.staff } });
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

export const room = () => ({ ...ROOMS[S.room], back: S.stockroom ? { ...STOCKROOM[S.stockroom - 1], door: S.storeDoor } : null });
export const level = () => LEVELS.filter((f) => S.fame >= f).length;
export const priceOf = (id) => S.prices[id] ?? ITEMS[id].base;
export const unlocked = (def) => (def.plan ? S.plans[def.plan] === 2 : def.secret ? !!S.recipes[def.secret] : (def.level ?? 1) <= level());
export const displays = (cat) => S.furniture.filter((f) => f.items && (!cat || FURNITURE[f.type].cat === cat));
export const capacity = (cat) => displays(cat).reduce((n, f) => n + f.items.length, 0);
export const freeSlots = (cat) => displays(cat).reduce((n, f) => n + f.items.filter((i) => !i).length, 0);
export const stockOf = (id) => displays(ITEMS[id].cat).reduce((n, f) => n + f.items.filter((i) => i === id).length, 0);
export const newsNow = () => NEWS[S.news];
export const wanted = (id) => !!newsNow()?.items.includes(id);

// Copies of the same decoration count for less each time.
export const setPieces = (set) => Object.keys(FURNITURE).filter((k) => FURNITURE[k].set === set);
export const setCount = (set) => setPieces(set).filter((k) => S.furniture.some((f) => f.type === k)).length;
export const setDone = (set) => setCount(set) === setPieces(set).length;
export function charm() {
  const seen = {};
  let c = 0;
  for (const f of S.furniture) {
    const base = FURNITURE[f.type].charm;
    if (!base) continue;
    c += base * 0.7 ** (seen[f.type] ?? 0);
    seen[f.type] = (seen[f.type] ?? 0) + 1;
  }
  for (const k of Object.keys(SETS)) if (setDone(k)) c += SETS[k].charm;
  if (WALLS[S.wall].cost) c += PAINT_CHARM;
  if (FLOORS[S.floor].cost) c += PAINT_CHARM;
  return Math.round(c);
}

// What each place on a display is for: whatever was last put there.
export const planOf = (f) => (f.plan ??= [...f.items]);
export const wages = () => Object.entries(S.staff).reduce((n, [k, lv]) => n + (lv ? STAFF[k].wage[lv - 1] : 0), 0);

// ---- the stockroom ----
export const storeCount = () => Object.values(S.store).reduce((a, b) => a + b, 0);
export const storeSpace = () => (S.stockroom ? Math.max(0, STOCKROOM[S.stockroom - 1].holds - storeCount()) : 0);
const stash = (id) => { if (!storeSpace()) return false; S.store[id] = (S.store[id] ?? 0) + 1; return true; };
// Goods in the back that may go on this display. You can tell the stocker to leave some there.
const ready = (f) => Object.keys(S.store).filter((id) => S.store[id] > 0 && ITEMS[id].cat === FURNITURE[f.type].cat && !(S.staff.stocker && S.noRefill[id]));
export const gaps = (f) => Math.min(f.items.filter((i) => !i).length, ready(f).reduce((n, id) => n + S.store[id], 0));
// What to put in an empty place: something not on show yet, else what was there before, else the scarcest.
export function nextFor(f, i) {
  const ids = ready(f), on = Object.fromEntries(ids.map((id) => [id, stockOf(id)]));
  return ids.find((id) => !on[id]) ?? (ids.includes(planOf(f)[i]) ? planOf(f)[i] : ids.sort((a, b) => on[a] - on[b])[0]);
}
// Bring up to n goods from the back to these displays.
export function putOut(list = displays(), n = Infinity) {
  let count = 0;
  for (const f of list) f.items.forEach((now, i) => {
    if (now || count >= n) return;
    const id = nextFor(f, i);
    if (!id) return;
    f.items[i] = id;
    if (!planOf(f)[i] || stockOf(id) === 1) planOf(f)[i] = id;
    if (!--S.store[id]) delete S.store[id];
    count++;
  });
  return count;
}

// Spares to buy so the back holds SPARES of everything you have out or sold yesterday,
// as far as there is space, and gold beyond today's rent and wages.
export function sparesList() {
  const kinds = Object.keys(ITEMS).filter((id) => !ITEMS[id].secret && unlocked(ITEMS[id]) && !S.noRefill[id] && (stockOf(id) || S.lastSold?.[id]));
  const list = {};
  let space = storeSpace(), gold = S.gold - room().rent - wages(), cost = 0;
  for (let n = 1; n <= SPARES; n++) for (const id of kinds) {
    if ((S.store[id] ?? 0) >= n || !space || gold < ITEMS[id].cost) continue;
    list[id] = (list[id] ?? 0) + 1;
    space--; gold -= ITEMS[id].cost; cost += ITEMS[id].cost;
  }
  return { list, cost };
}
export function buySpares() {
  const { list, cost } = sparesList();
  for (const [id, n] of Object.entries(list)) S.store[id] = (S.store[id] ?? 0) + n;
  S.gold -= cost;
}

export function addStock(id) {
  for (const f of displays(ITEMS[id].cat)) {
    const i = f.items.indexOf(null);
    if (i >= 0) { f.items[i] = id; planOf(f)[i] = id; return true; }
  }
  return false;
}

// ---- brewing ----
export const inBack = (type) => level() >= FURNITURE[type].level || !!S.early[type]; // 'cauldron' or 'forge'
export const cauldrons = () => (inBack('cauldron') ? 1 + S.pots : 0);
export const brewsLeft = () => Math.max(0, cauldrons() * BREWS - S.brews);
// Herbs the heroes brought home are free.
export function potCost(pot) {
  const have = { ...S.pouch };
  return pot.reduce((n, h) => n + (have[h]-- > 0 ? 0 : HERBS[h].cost), 0);
}
const mixKey = (pot) => [...pot].sort().join('+');
export const tried = (pot) => S.tried.includes(mixKey(pot));
export const recipeFor = (pot) => Object.keys(RECIPES).find((id) => mixKey(RECIPES[id].herbs) === mixKey(pot));
// Recipes still to be found that share two of these three herbs.
export const nearly = (pot) => Object.keys(RECIPES).filter((id) => {
  if (S.recipes[id] || RECIPES[id].level > level()) return false;
  const left = [...RECIPES[id].herbs];
  for (const h of pot) if (left.includes(h)) left.splice(left.indexOf(h), 1);
  return left.length === 1;
});
// Mix the pot. A mix that isn't a recipe wastes the herbs but not one of today's batches.
export function brew(pot) {
  const cost = potCost(pot);
  if (pot.length !== 3 || !brewsLeft() || S.gold < cost) return null;
  S.gold -= cost;
  for (const h of pot) if (S.pouch[h] && !--S.pouch[h]) delete S.pouch[h];
  const id = recipeFor(pot);
  if (!id) {
    if (!tried(pot)) S.tried.push(mixKey(pot));
    return { near: nearly(pot) };
  }
  const found = !S.recipes[id];
  S.recipes[id] = 1;
  S.brews++;
  S.brewed[id] = (S.brewed[id] ?? 0) + BATCH;
  // bottles that don't fit on a shelf always find a corner in the back
  let below = 0;
  for (let i = 0; i < BATCH; i++) if (!addStock(id)) { S.store[id] = (S.store[id] ?? 0) + 1; below++; }
  return { id, found, below };
}
// What a sold item cost you: herbs if you brewed it, otherwise the buying price.
export function costOfSold(id) {
  if (!S.brewed[id]) return ITEMS[id].cost;
  S.brewed[id]--;
  return Math.round(RECIPES[id].cost / BATCH);
}
// An item with no shelf: home-made bottles always fit in the back, the rest if there's room, or it's refunded.
export function noRoomFor(id) {
  if (S.brewed[id]) S.store[id] = (S.store[id] ?? 0) + 1;
  else if (!stash(id)) S.gold += ITEMS[id].cost;
}

// Goods go on the shelves first and then in the stockroom, or the other way round.
export function buyStock(id, n, backFirst = false) {
  let got = 0;
  if (ITEMS[id].secret || !unlocked(ITEMS[id])) return 0;
  while (got < n && S.gold >= ITEMS[id].cost && (backFirst ? stash(id) || addStock(id) : addStock(id) || stash(id))) { S.gold -= ITEMS[id].cost; got++; }
  return got;
}

// What it takes to buy back everything sold yesterday, as far as there is space.
export function restockList() {
  const room = {}, list = [];
  let back = storeSpace();
  for (const [id, n] of Object.entries(S.lastSold ?? {})) {
    if (ITEMS[id].secret) continue;
    const cat = ITEMS[id].cat;
    room[cat] ??= freeSlots(cat);
    const k = Math.min(n, room[cat] + back), shelf = Math.min(k, room[cat]);
    room[cat] -= shelf;
    back -= k - shelf;
    if (k) list.push([id, k]);
  }
  return list;
}

export const resale = (rec) => Math.round(FURNITURE[rec.type].cost * SELL_BACK);
// Sell a piece. Its goods move to other displays; what doesn't fit is refunded at cost, or kept in the back.
export function sellFurniture(rec) {
  S.furniture.splice(S.furniture.indexOf(rec), 1);
  S.gold += resale(rec);
  for (const id of rec.items ?? []) if (id && !addStock(id)) noRoomFor(id);
}

export function pickNews() {
  const ok = NEWS.map((n, i) => i).filter((i) => i !== S.news && NEWS[i].items.some((id) => unlocked(ITEMS[id])));
  S.news = ok[Math.floor(Math.random() * ok.length)];
}

// Closes the books on a day.
export function closeDay(log) {
  const rent = room().rent, pay = wages(), r = { day: S.day, ...log, rent, pay, profit: log.revenue - log.cost + log.loot - log.gear - log.search + log.armor - rent - pay };
  S.gold = Math.max(0, S.gold - rent - pay);
  S.stats.bestProfit = Math.max(S.stats.bestProfit, r.profit);
  S.history.push({ day: r.day, profit: r.profit });
  if (S.history.length > 7) S.history.shift();
  S.day++;
  S.brews = 0;
  S.lastSold = { ...log.sold };
  // sold more today than is left: worth ordering before tomorrow
  r.low = Object.keys(log.sold).filter((id) => stockOf(id) + (S.store[id] ?? 0) < log.sold[id]);
  pickNews();
  // Never stuck: with no stock and no money, family helps out.
  if (S.gold < 40 && !storeCount() && !displays().some((f) => f.items.some(Boolean))) { S.gold += 60; r.gift = 60; }
  return r;
}
