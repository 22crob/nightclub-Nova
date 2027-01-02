// Backing heroes: who is home, their odds, and what an adventure brings back. No drawing in here.
import { HEROES, HERO, HERO_TITLES, PLACES, TALES, ITEMS, ARMOR, PLANS } from './data.js';
import { S, level, unlocked, displays, stockOf, addStock, noRoomFor, costOfSold } from './state.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const between = ([a, b]) => Math.round(a + Math.random() * (b - a));

export const heroOf = (k) => (S.heroes[k] ??= { n: 0, wins: 0, rest: 0, trip: null });
export const nameOf = (k) => HEROES[k].names[heroOf(k).n % HEROES[k].names.length];
export const titleOf = (wins) => HERO_TITLES.filter(([w]) => wins >= w).at(-1)[1];
export const fullName = (k) => `${nameOf(k)} ${titleOf(heroOf(k).wins)}`;
export const atHome = (k) => HEROES[k].level <= level() && !heroOf(k).trip && heroOf(k).rest <= S.day;
export const dueBack = () => Object.keys(HEROES).filter((k) => heroOf(k).trip?.back <= S.day);
// Famous heroes tell people where they shop.
export const heroPull = () => Math.min(HERO.maxPull, Object.keys(HEROES).reduce((n, k) => n + heroOf(k).wins, 0) * HERO.pull);

// Does a hero come looking for a backer today? The first always does.
export function asking() {
  const home = Object.keys(HEROES).filter(atHome);
  if (!home.length || (S.heroAsked && S.day - S.heroAsked < 3 && Math.random() > HERO.often)) return null;
  return pick(home);
}

export const inHand = (id) => stockOf(id) + (S.store[id] ?? 0);
// How many points of chance one thing adds for this hero in this place.
export function help(id, k, place) {
  const it = ITEMS[id];
  return Math.round(5.5 * Math.log(it.base / 6) * (PLACES[place].likes.includes(id) ? 1.6 : 1) * (it.fans.includes(k) ? 1 : 0.5));
}
export const odds = (k, place, gear) => Math.max(3, Math.min(95, PLACES[place].base + Math.min(HERO.maxWin, heroOf(k).wins * HERO.perWin) + (ARMOR[heroOf(k).armor?.id]?.help ?? 0) + gear.reduce((n, id) => n + help(id, k, place), 0)));
export const gearFor = (k, place) => Object.keys(ITEMS).filter(inHand).sort((a, b) => help(b, k, place) - help(a, k, place) || ITEMS[a].base - ITEMS[b].base);

function takeOne(id) { // from the back first, so the shelves stay full
  if (S.store[id]) { if (!--S.store[id]) delete S.store[id]; return; }
  const f = displays(ITEMS[id].cat).find((d) => d.items.includes(id));
  f.items[f.items.indexOf(id)] = null;
}

// Blueprints still to be found in a place, and who is out looking for one.
export const plansAt = (place) => Object.keys(PLANS).filter((id) => PLANS[id].place === place && S.plans[id] !== 2);
export const seeker = (id) => Object.keys(HEROES).find((k) => heroOf(k).trip?.plan === id);
export const canSeek = (id, place) => plansAt(place).includes(id) && !seeker(id) && S.gold >= PLACES[place].fee;

// plan: the blueprint to look for, instead of materials.
// Off they go. How it ends is decided here, so reloading the page can't change it.
export function sendOff(k, place, gear, plan = null) {
  const p = PLACES[place];
  if (!atHome(k) || !gear.length || gear.length > HERO.slots || new Set(gear).size < gear.length || !gear.every(inHand) || !unlocked(p) || (plan && !canSeek(plan, place))) return false;
  if (plan) S.gold -= p.fee;
  const won = Math.random() * 100 < odds(k, place, gear);
  const best = [...gear].sort((a, b) => help(b, k, place) - help(a, k, place))[0];
  gear.forEach(takeOne);
  heroOf(k).trip = { place, plan, back: S.day + p.days, best, end: won ? 'win' : Math.random() < p.grim ? 'lost' : 'hurt', gear: gear.map((id) => ({ id, cost: costOfSold(id) })) };
  return true;
}

// The day they're due: pay out, bring the gear home or write it off, and tell the tale.
export function comeBack(k, log) {
  const h = heroOf(k), { place, end, gear, best, plan } = h.trip, p = PLACES[place], who = nameOf(k);
  const t = { k, who, name: fullName(k), place, end, day: S.day, gold: 0, mats: {}, find: null, kept: [], gone: [] };
  t.text = pick(TALES[place][end]).replaceAll('{g}', ITEMS[best].name.toLowerCase()).replaceAll('{n}', who);
  h.trip = null;
  for (const g of gear) {
    if (end === 'win' && ITEMS[g.id].cat !== 'potion') { t.kept.push(g.id); if (!addStock(g.id)) noRoomFor(g.id); }
    else { t.gone.push(g.id); log.gear += g.cost; }
  }
  if (end === 'win') {
    t.epic = Math.random() < HERO.epic;
    t.gold = between(p.gold) * (t.epic ? 2 : 1);
    const was = titleOf(h.wins++);
    if (titleOf(h.wins) !== was) t.rank = titleOf(h.wins);
    S.fame += p.fame;
    log.fame += p.fame;
    const own = (f) => S.furniture.some((q) => q.type === f) || S.gifts.includes(f);
    const finds = p.finds.filter((f) => !own(f));
    if (finds.length && Math.random() < p.find) S.gifts.push(t.find = pick(finds));
    if (plan) { t.plan = plan; S.plans[plan] = 2; }
    else for (const [m, range] of Object.entries(p.mats)) t.mats[m] = between(range);
  } else if (end === 'hurt') {
    t.gold = Math.round(p.gold[0] * 0.2);
    h.rest = S.day + HERO.rest;
    if (plan) { t.plan = plan; S.plans[plan] = Math.min(2, (S.plans[plan] ?? 0) + 1); t.half = S.plans[plan] < 2; }
    else t.mats[Object.keys(p.mats)[0]] = 1;
  } else {
    S.fallen.push(t.name);
    if (h.armor) t.armor = h.armor.id;
    Object.assign(h, { armor: null, n: h.n + 1, wins: 0, rest: S.day + HERO.replace });
  }
  for (const [m, n] of Object.entries(t.mats)) S.mats[m] = (S.mats[m] ?? 0) + n;
  S.gold += t.gold;
  log.loot += t.gold;
  S.tales.unshift(t);
  S.tales.length = Math.min(S.tales.length, 6);
  return t;
}
