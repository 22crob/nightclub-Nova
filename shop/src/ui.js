// Everything on screen that isn't 3D: the counters, panels, report and messages.
import { SETS, STOCKROOM, HERBS, RECIPES, BATCH, BREWS, STAFF, ITEMS, CATS, FURNITURE, WALLS, FLOORS, ROOMS, TILL, SIGN, LEVELS, TITLES, DAY_LENGTH, HEROES, HERO, PLACES, MATS, ARMOR, PLANS, SLOTS, TEAM } from './data.js';
import { kindOf, forgeOf, matCount, matName, hasMats, worthOf, armorName, priceOfArmor, craftDays, whyNotMake } from './forge.js';
import { heroOf, nameOf, fullName, titleOf, heroPull, odds, help, gearFor, inHand, plansAt, seeker, canSeek, names, slotOf, partyOf, mateHelp, atHome } from './heroes.js';
import { S, level, priceOf, unlocked, capacity, freeSlots, stockOf, wanted, newsNow, charm, resale, restockList, wages, cauldrons, brewsLeft, potCost, recipeFor, nearly, tried, storeCount, storeSpace, gaps, displays, setCount, setPieces, setDone, sparesList } from './state.js';
import { slotsOf } from './furniture.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const coin = '<i class="gold"></i>';
const btn = (act, label, { cls = '', off = false, arg = '', arg2 = '' } = {}) =>
  `<button type="button" class="${cls}" data-act="${act}" data-arg="${arg}" data-arg2="${arg2}" data-k="${act}${arg}${arg2}"${off ? ' disabled' : ''}>${label}</button>`;

export const ui = { tab: null, buildCat: 'display', stockCat: 'potion', thumbs: {}, phase: 'prep', speed: 1, pot: [], brewNote: null, card: null };

export function hud(time) {
  $('gold').textContent = fmt(S.gold);
  $('day').textContent = `Day ${S.day}`;
  const lv = level(), a = LEVELS[lv - 1], b = LEVELS[lv];
  $('level').textContent = `${TITLES[lv - 1]}, level ${lv}`;
  $('fame').style.width = `${b ? ((S.fame - a) / (b - a)) * 100 : 100}%`;
  $('charm').textContent = `${charm()} charm`;
  $('clock').style.width = `${Math.min(100, (time / DAY_LENGTH) * 100)}%`;
}

function priceMood(id) {
  return moodOf(priceOf(id) / (ITEMS[id].base * (wanted(id) ? 1.3 : 1)));
}
function moodOf(r) {
  if (r < 0.85) return ['Bargain', 'good'];
  if (r <= 1.03) return ['Fair', 'good'];
  if (r <= 1.2) return ['Steep', 'warn'];
  if (r <= 1.5) return ['Very steep', 'bad'];
  return ['Nobody will pay', 'bad'];
}

function stockPanel() {
  const space = storeSpace(), back = S.stockroom;
  const inCat = (cat) => Object.keys(ITEMS).filter((id) => ITEMS[id].cat === cat);
  const tabs = Object.entries(CATS).map(([cat, label]) => { // one tab for each kind of goods
    const all = inCat(cat), open = all.filter((id) => unlocked(ITEMS[id])), on = ui.stockCat === cat, hot = open.some(wanted), cap = capacity(cat);
    const has = open.length ? (cap ? `${cap - freeSlots(cat)}/${cap}` : 'None') : `Level ${Math.min(...all.map((id) => ITEMS[id].level ?? 99))}`;
    return `<button type="button" class="${on ? 'on' : ''}${hot ? ' hot' : ''}" data-act="shelf" data-arg="${cat}" data-k="shelf${cat}" aria-pressed="${on}"${open.length ? '' : ' disabled'}><img src="${ui.thumbs[cat === 'long' ? 'xbow' : open[0] ?? all[0]]}" alt=""><b>${label.replace(' and', ',')}</b><span>${has}${hot ? '<i title="Wanted today"></i>' : ''}</span></button>`;
  }).join('');
  const rows = [[ui.stockCat, CATS[ui.stockCat]]].map(([cat, label]) => {
    const list = inCat(cat).filter((id) => unlocked(ITEMS[id]));
    const cap = capacity(cat), free = freeSlots(cat);
    const need = Object.values(FURNITURE).find((f) => f.cat === cat).name.toLowerCase();
    return `<h3>${label}<span>${cap ? `${cap - free}/${cap} on show` : `needs a ${need}`}</span></h3>` + list.map((id) => {
      const it = ITEMS[id], [mood, tone] = priceMood(id), full = (!free && !space) || S.gold < it.cost;
      return `<div class="row${wanted(id) ? ' hot' : ''}"><img src="${ui.thumbs[id]}" alt="">
        <div class="what"><b>${it.name}</b><span>${stockOf(id)} ${back || S.store[id] ? `on show, ${S.store[id] ?? 0} in back` : 'in stock'}${wanted(id) ? ', wanted today' : ''}</span></div>
        <div class="buy">${it.secret ? btn('tab', 'Brew more', { arg: 'brew' }) : back
          ? btn('buy', `Buy 5 ${coin}${fmt(it.cost * 5)}`, { arg: id, arg2: 5, off: full }) + btn('buy', '+20', { arg: id, arg2: 20, off: full, cls: 'small' })
          : btn('buy', `Buy ${coin}${it.cost}`, { arg: id, arg2: 1, off: full }) + btn('buy', '+5', { arg: id, arg2: 5, off: full, cls: 'small' })}</div>
        <div class="price"><span>Sell for</span>${btn('price', '−', { arg: id, arg2: -1, cls: 'small' })}<output>${coin}${priceOf(id)}</output>${btn('price', '+', { arg: id, arg2: 1, cls: 'small' })}
          <em class="${tone}">${mood}</em></div>
        ${S.staff.stocker ? `<label class="auto"><input type="checkbox" data-act="auto-item" data-arg="${id}"${S.noRefill[id] ? '' : ' checked'}> Stocker puts this out</label>` : ''}</div>`;
    }).join('');
  }).join('');
  const again = restockList(), cost = again.reduce((n, [id, k]) => n + k * ITEMS[id].cost, 0);
  const holds = back && STOCKROOM[back - 1].holds, waiting = displays().some(gaps), spares = back ? sparesList() : {};
  const room = back ? `<div class="store"><div class="line"><b>Stockroom</b><span>${storeCount()}/${holds} goods</span></div><div class="bar"><i style="width:${Math.min(100, (storeCount() / holds) * 100)}%"></i></div>
    ${spares.cost ? btn('spares', `Buy spares for the back for ${coin}${fmt(spares.cost)}`, { cls: 'wide' }) : ''}
    ${!storeCount() ? `<p class="warn">The stockroom is empty${S.staff.stocker ? ', so your stocker has nothing to put out' : ''}.</p>` : ''}
    ${waiting && !S.staff.stocker ? btn('putout', 'Put goods out on the shelves', { cls: 'wide' }) : ''}</div>` : '';
  return room + (again.length ? btn('again', `${back ? 'Buy again' : 'Restock'} what sold yesterday for ${coin}${fmt(cost)}`, { cls: 'go again', off: S.gold < Math.min(...again.map(([id]) => ITEMS[id].cost)) }) : '') + `<div class="kinds">${tabs}</div>` + rows + `<p class="note">More displays let you stock more at once. New goods arrive as your shop levels up.${back ? ' What doesn’t fit on a shelf goes in the stockroom.' : ' A stockroom, under Grow, lets you buy in bulk.'}</p>`;
}

const COLOR = { mana: 'blue', love: 'pink', cure: 'green', might: 'bronze', feather: 'sky blue', vanish: 'purple', ghost: 'white', luck: 'gold', fire: 'orange', life: 'teal' };
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
export const nearText = (ids) => (ids.length ? `It flashed ${list(ids.map((id) => COLOR[id]))}. Two of these three are right.` : 'Not even close.');

function brewPanel() {
  const lv = level(), pots = cauldrons(), def = FURNITURE.cauldron;
  if (!pots) {
    return `<div class="lead"><img src="${ui.thumbs.cauldron}" alt=""><p>${lv < def.level ? `At level ${def.level} you can buy a cauldron and brew your own potions.` : 'Buy a cauldron to brew your own potions.'}
      Home-made potions cost far less than bought ones, and some can’t be bought anywhere.</p></div>
      ${btn('place', lv < def.level ? `Needs level ${def.level}` : `Buy a cauldron for ${coin}${def.cost}`, { arg: 'cauldron', cls: 'go wide', off: ui.phase !== 'prep' || lv < def.level || S.gold < def.cost })}
      ${ui.phase !== 'prep' && lv >= def.level ? '<p class="note">You can place it once the day is over.</p>' : ''}`;
  }
  const left = brewsLeft(), pot = ui.pot, full = pot.length === 3, cost = potCost(pot), id = full && recipeFor(pot);
  const known = id && S.recipes[id];
  const slots = [0, 1, 2].map((i) => (pot[i]
    ? `<button type="button" class="slot" data-act="unherb" data-arg="${i}" data-k="unherb${i}" aria-label="Take out ${HERBS[pot[i]].name}"><img src="${ui.thumbs[pot[i]]}" alt=""></button>`
    : '<i class="slot"></i>')).join('');
  const note = ui.brewNote;
  const say = note ? note.text : !full ? (pot.length ? `Add ${3 - pot.length} more.` : 'Add three herbs. You can use the same one twice.')
    : known ? `This makes ${BATCH} bottles of ${ITEMS[id].name.toLowerCase()}.` : tried(pot) ? `You tried this. ${nearText(nearly(pot))}` : 'A new mix. Who knows?';
  const herbs = Object.entries(HERBS).map(([k, h]) => {
    const ok = unlocked(h) || S.pouch[k];
    return `<button type="button" class="card herb" data-act="herb" data-arg="${k}" data-k="herb${k}"${!ok ? ' disabled' : ''}><img src="${ui.thumbs[k]}" alt=""><b>${h.name}</b><span>${!ok && !S.pouch[k] ? `Level ${h.level}` : S.pouch[k] ? `${S.pouch[k]} free` : coin + h.cost}</span></button>`;
  }).join('');
  const all = Object.entries(RECIPES), got = all.filter(([k]) => S.recipes[k]);
  const book = [...got, ...all.filter(([k]) => !S.recipes[k])].map(([k, r]) => (S.recipes[k]
    ? `<div class="row recipe"><img src="${ui.thumbs[k]}" alt=""><div class="what"><b>${ITEMS[k].name}</b><span class="mix">${r.herbs.map((h) => `<img src="${ui.thumbs[h]}" alt="${HERBS[h].name}" title="${HERBS[h].name}">`).join('')} sells for ${coin}${priceOf(k)}</span></div>
      ${btn('recipe', `Brew ${coin}${potCost(r.herbs)}`, { arg: k, off: !left || S.gold < potCost(r.herbs) || lv < r.level })}</div>`
    : `<div class="row recipe unknown"><img src="${ui.thumbs[k]}" alt=""><div class="what"><b>Unknown potion</b><span>${r.level > lv ? `You need herbs from level ${r.level}.` : `“${r.clue}”`}</span></div></div>`)).join('');
  return `<div class="pot"><div class="slots">${slots}</div><p class="say ${note?.cls ?? ''}" role="status">${note?.id ? `<img src="${ui.thumbs[note.id]}" alt="">` : ''}<span>${say}</span></p>
    ${btn('brew', !left ? 'The cauldron needs a rest until tomorrow' : full ? `Brew for ${coin}${cost}` : 'Brew', { cls: 'go wide', off: !left || !full || S.gold < cost })}
    <p class="left">${left} of ${pots * BREWS} batches left today</p></div>
    <h3>Herbs</h3><div class="cards herbs">${herbs}</div>
    <h3>Recipe book<span>${got.length}/${all.length} found</span></h3>${book}
    <p class="note">A failed mix costs you the herbs but not a batch. A second cauldron brews ${BREWS} more batches a day.</p>`;
}

function buildPanel() {
  const tabs = [['display', 'Displays'], ['decor', 'Decorations'], ['paint', 'Walls and floor']]
    .map(([k, l]) => btn('cat', l, { arg: k, cls: ui.buildCat === k ? 'on' : '' })).join('');
  let body;
  if (ui.phase !== 'prep') body = '<p class="note">You can rearrange the shop once the day is over.</p>';
  else if (ui.buildCat === 'paint') {
    const sw = (set, act, cur) => `<div class="cards">${Object.entries(set).map(([k, v]) => {
      const own = S.ownedPaint.includes(k);
      return `<button type="button" class="card${cur === k ? ' on' : ''}" data-act="${act}" data-arg="${k}" data-k="${act}${k}"${!own && S.gold < v.cost ? ' disabled' : ''}>
        <i class="swatch" style="background:#${v.color.toString(16).padStart(6, '0')}"></i><b>${v.name}</b><span>${cur === k ? 'In use' : own ? 'Owned' : coin + v.cost}</span></button>`;
    }).join('')}</div>`;
    body = `<h3>Walls</h3>${sw(WALLS, 'wall', S.wall)}<h3>Floor</h3>${sw(FLOORS, 'floor', S.floor)}<p class="note">Anything but the plain start adds 5 charm.</p>`;
  } else {
    const cards = (want) => `<div class="cards">${Object.entries(FURNITURE).filter(([, f]) => !f.fixed && want(f)).map(([k, f]) => {
      const ok = unlocked(f);
      return `<button type="button" class="card" data-act="place" data-arg="${k}" data-k="place${k}"${!ok || S.gold < f.cost ? ' disabled' : ''}>
        <img src="${ui.thumbs[k]}" alt=""><b>${f.name}</b><span>${f.cat ? `Holds ${slotsOf(k)}` : `${f.charm} charm${f.brews ? ', brews potions' : f.forge ? ', makes armor' : f.wall ? ', wall' : ''}`}</span>
        <span>${ok ? coin + f.cost : `Level ${f.level}`}</span></button>`;
    }).join('')}</div>`;
    const gifts = S.gifts.length ? `<h3>Found by your heroes<span>free to place</span></h3><div class="cards">${S.gifts.map((k) => `<button type="button" class="card" data-act="gift" data-arg="${k}" data-k="gift${k}"><img src="${ui.thumbs[k]}" alt=""><b>${FURNITURE[k].name}</b><span>${FURNITURE[k].charm} charm</span></button>`).join('')}</div><h3>To buy</h3>` : '';
    body = (ui.buildCat !== 'decor' ? cards((f) => f.cat) : gifts + cards((f) => f.charm && !f.set && !f.made) + Object.entries(SETS).map(([k, s]) =>
      `<h3>${s.name}<span>${setCount(k)}/${setPieces(k).length} placed</span></h3><p class="note set">${setDone(k) ? `Complete: ${s.charm} extra charm.` : `Place all six for ${s.charm} extra charm.`}</p>${cards((f) => f.set === k)}`).join('')) + `<p class="note">${ui.buildCat === 'decor'
      ? 'Charm brings in more customers, and they pay more. Repeats of the same piece count for less.'
      : 'Tap a piece in the shop to move, turn or sell it.'}</p>`;
  }
  return `<div class="tabs">${tabs}</div>${body}`;
}

function growPanel() {
  const up = (act, name, text, cost, done) => `<div class="row up"><div class="what"><b>${name}</b><span>${text}</span></div>
    ${done ? '<span class="done">Finished</span>' : btn(act, `${coin}${fmt(cost)}`, { off: S.gold < cost || ((act === 'room' || act === 'backroom') && ui.phase !== 'prep') })}</div>`;
  const r = ROOMS[S.room + 1];
  const lv = level();
  const sr = STOCKROOM[S.stockroom], tooLow = sr?.level > lv;
  const next = lv < LEVELS.length ? [...Object.entries(ITEMS), ...Object.entries(HERBS), ...Object.entries(FURNITURE)].filter(([, d]) => d.level === lv + 1) : [];
  return up('room', 'Bigger shop', r ? `From ${ROOMS[S.room].w}×${ROOMS[S.room].d} to ${r.w}×${r.d} tiles. Daily rent becomes ${r.rent}.` : 'You own the biggest shop in town.', r?.cost, !r)
    + (tooLow ? `<div class="row up"><div class="what"><b>Stockroom</b><span>A back room, so you can buy goods in bulk.</span></div><span>Level ${sr.level}</span></div>`
      : up('backroom', S.stockroom ? 'Bigger stockroom' : 'Stockroom', !sr ? 'It holds more than you could ever count.' : S.stockroom ? `Holds ${sr.holds} goods instead of ${STOCKROOM[S.stockroom - 1].holds}.` : `A back room for ${sr.holds} goods, so you can buy in bulk. You can hire a stocker to carry them out.`, sr?.cost, !sr))
    + up('till', 'Quicker counter', S.till < 3 ? `Serve each customer in ${TILL.serve[S.till + 1]} seconds instead of ${TILL.serve[S.till]}.` : 'Nobody waits long here.', TILL.costs[S.till], S.till >= 3)
    + up('sign', 'Better sign', S.sign < 3 ? 'About 25% more people stop by.' : 'They can see it from the castle.', SIGN.costs[S.sign], S.sign >= 3)
    + (next.length ? `<h3>At level ${lv + 1}<span>${fmt(LEVELS[lv] - S.fame)} fame to go</span></h3><div class="soon">${next.map(([k, d]) => `<figure><img src="${ui.thumbs[k]}" alt=""><figcaption>${d.name}</figcaption></figure>`).join('')}</div>` : '')
    + `<p class="note">Every sale earns fame. Pricier goods earn more.</p>${btn('restart', 'Start a new shop', { cls: 'quiet' })}`;
}

function staffPanel() {
  const lv = level();
  const rows = Object.entries(STAFF).map(([k, d]) => {
    const at = S.staff[k], need = at ? '' : lv < d.level ? `Needs level ${d.level}` : k === 'stocker' && !S.stockroom ? 'Needs a stockroom (see Grow)' : k === 'smith' && !forgeOf() ? 'Needs a forge (see Build)' : '', locked = !!need;
    return `<div class="hire"><img src="${ui.thumbs[k]}" alt=""><div class="what"><b>${d.name}${at ? `, skill ${at}` : ''}</b><span>${d.about}</span>
      <span>${at ? `${d.skill[at - 1]} ` : ''}Paid ${d.wage[Math.max(0, at - 1)]} a day.</span>
      <div class="acts">${!at ? btn('hire', locked ? need : `Hire for ${coin}${d.hire}`, { arg: k, cls: 'go', off: locked || S.gold < d.hire })
        : (at < 3 ? btn('hire', `Train for ${coin}${fmt(d.train[at - 1])}`, { arg: k, cls: 'go', off: S.gold < d.train[at - 1] }) : '<span class="done">Fully trained</span>')
          + btn('fire', 'Let go', { arg: k, cls: 'quiet' })}</div></div></div>`;
  }).join('');
  const both = S.staff.cashier && S.staff.stocker;
  return rows + `<h3>Let the shop run itself</h3><p>${both
    ? 'Your staff will open every morning on their own, until the goods run out. Keep the stockroom full.'
    : 'Hire both a cashier and a stocker, and they can open the shop each day without you.'}</p>
    ${btn('auto', S.auto ? 'Running itself. Tap to stop' : 'Start running itself', { cls: S.auto ? 'on wide' : 'go wide', off: !both })}
    <p class="note">${wages() ? `Wages come to ${wages()} gold a day. ` : ''}You do the buying. The stocker only puts out what is in the stockroom.</p>`;
}

// ---- heroes ----
const days = (n) => (n === 1 ? '1 day' : `${n} days`);
const mood = (n) => (n >= 75 ? ['Good odds', 'good'] : n >= 50 ? ['Could go either way', 'warn'] : n >= 25 ? ['Risky', 'bad'] : ['Nearly hopeless', 'bad']);
function heroPanel() {
  const rows = Object.entries(HEROES).map(([k, d]) => {
    const h = heroOf(k), t = h.trip, locked = d.level > level();
    const where = locked ? `Arrives when your shop is level ${d.level}.`
      : t ? `At ${PLACES[t.place].name}${t.plan ? `, looking for the ${ITEMS[t.plan].name} blueprint` : ''}${t.team || t.lead ? ` with ${names(partyOf(t.lead ?? k).filter((m) => m !== k))}` : ''}. ${t.back <= S.day ? 'Due back today.' : `Back in ${days(t.back - S.day)}.`}`
      : h.rest > S.day ? (h.wins || S.tales.some((q) => q.who === nameOf(k)) ? `Resting for ${days(h.rest - S.day)}.` : `On the way to town. ${days(h.rest - S.day)} to go.`) : 'In town, and ready to go.';
    return `<div class="hire${locked ? ' locked' : ''}"><img src="${ui.thumbs['hero' + k]}" alt=""><div class="what"><b>${locked ? `A ${d.class.toLowerCase()}` : fullName(k)}</b><span>${locked ? '' : `${d.class}, ${h.wins} ${h.wins === 1 ? 'adventure' : 'adventures'} won. `}${where}</span>
      ${h.armor ? `<span class="good">Wears ${armorName(h.armor)}, +${ARMOR[h.armor.id].help}%</span>` : ''}${t ? `<span class="mix">Took ${t.gear.map((g) => `<img src="${ui.thumbs[g.id]}" alt="${ITEMS[g.id].name}" title="${ITEMS[g.id].name}">`).join('')}</span>` : ''}${!locked && atHome(k) ? btn('plan', 'Plan an adventure', { arg: k, cls: 'go' }) : ''}</div></div>`;
  }).join('');
  const pull = Math.round(heroPull() * 100);
  return `<p>Pick who goes, where, and what they carry. You get half the treasure if they make it home. Different heroes can be out on different adventures at once.</p>${rows}
    ${pull ? `<p class="good">Their stories bring in ${pull}% more customers.</p>` : ''}
    <h3>Blueprints<span>${Object.values(S.plans).filter((n) => n === 2).length} of ${Object.keys(PLANS).length}</span></h3><p>Special weapons no shop has. Send a hero to find the plans, and you can sell them.</p>
    <div class="plans">${Object.entries(PLANS).map(([id, d]) => { const n = S.plans[id] ?? 0, far = PLACES[d.place].level > level(), who = seeker(id); return `<figure class="${n === 2 ? 'have' : ''}">${print(id, n === 1)}<figcaption><b>${d.name}</b><span>${n === 2 ? 'Yours to sell' : who ? `${nameOf(who)} is looking` : n ? 'Half found' : far ? `Level ${PLACES[d.place].level}` : PLACES[d.place].name}</span></figcaption></figure>`; }).join('')}</div>
    ${S.tales.length ? `<h3>Tales</h3>${S.tales.map((t) => `<div class="tale ${t.end}"><b>Day ${t.day}: ${t.name}, ${PLACES[t.place].name}</b><p>${t.text}</p><span>${outcome(t)}</span></div>`).join('')}` : ''}
    ${S.fallen.length ? `<p class="note">Never forgotten: ${S.fallen.join(', ')}.</p>` : ''}`;
}
const outcome = (t) => (t.end === 'lost' ? 'Never came home.' : `Brought you ${list([`${t.gold} gold`, ...Object.entries(t.mats ?? {}).map(([m, n]) => `${n} ${matName(m, n)}`), ...(t.plan ? [`${t.half ? 'half ' : ''}the ${ITEMS[t.plan].name} blueprint`] : []), ...(t.find ? [`a find: ${FURNITURE[t.find].name.toLowerCase()}`] : [])])}.`);
// a weapon drawn on old blue paper; half: torn down the middle
const print = (id, half) => `<span class="print${half ? ' half' : ''}"><img src="${ui.thumbs[id]}" alt=""></span>`;
const matChips = (o, text, full) => `<div class="mats">${Object.entries(o).map(([m, n]) => `<div class="${full?.(m, n) ? 'full' : ''}"><img src="${ui.thumbs[m]}" alt=""><span>${text(m, n)}</span></div>`).join('')}</div>`;

// The card over the game: a hero asking for help, or the tale of one who is back.
export function heroCard() {
  const c = ui.card, el = $('taleCard'), top = el.scrollTop, key = document.activeElement?.dataset?.k;
  $('tale').hidden = !c;
  if (!c) return;
  if (c.type === 'armor') { // finished armor: just made (i: its place in the armory) or on its stand (rec)
    const a = c.rec ?? S.armory[c.i], id = kindOf(a), d = ARMOR[id], [word, tone] = moodOf(c.rec ? priceOfArmor(a) / worthOf(a) : 1);
    const heroes = Object.keys(HEROES).filter((k) => HEROES[k].level <= level());
    el.innerHTML = `<div class="armorcard"><img src="${ui.thumbs[id]}" alt=""><h2>${c.fresh ? `${armorName(a)} is finished!` : armorName(a)}</h2><p class="dim">${d.about}</p>
      <p>${d.charm} charm on show. A fair price is ${coin}${fmt(worthOf(a))}.</p>
      ${c.rec ? (a.sale ? `<div class="price">${btn('suitprice', '−', { arg: -1, cls: 'small' })}<output>${coin}${fmt(priceOfArmor(a))}</output>${btn('suitprice', '+', { arg: 1, cls: 'small' })}<em class="${tone}">${word}</em></div><p class="dim">For sale. A rich buyer may stop by on any day.</p>` : '<p class="dim">On show only. Nobody can buy it.</p>') : ''}</div>
      <div class="stack">${c.rec ? btn('suitsale', a.sale ? 'Stop selling it' : 'Put it up for sale', { cls: a.sale ? '' : 'go' }) : btn('suitshow', ui.phase === 'prep' ? 'Put it in the shop' : 'You can place it once the day is over', { cls: 'go', off: ui.phase !== 'prep' })}
      ${heroes.map((k) => btn('suitwear', heroOf(k).trip ? `${nameOf(k)} is away` : `Give it to ${nameOf(k)}: +${d.help}% on every adventure`, { arg: k, off: !!heroOf(k).trip })).join('')}
      ${c.rec ? btn('suitstore', 'Take it off the floor') : ''}${btn('closetale', c.rec ? 'Done' : 'Decide later', { cls: 'quiet' })}</div>`;
  } else if (c.type === 'worn') { // a hero has just put a set on
    const a = heroOf(c.k).armor, d = ARMOR[a.id];
    el.innerHTML = `<div class="told win"><img class="reveal" src="${ui.thumbs.worn}" alt="${nameOf(c.k)} wearing ${d.name}"><h2>${nameOf(c.k)} wears ${armorName(a)}</h2><p class="quote">“${d.say}”</p>
      <p class="good"><b>+${d.help}% on every adventure.</b></p><p>They’ll walk in wearing it from now on.</p></div>${btn('closetale', 'Off you go, hero', { cls: 'go wide' })}`;
  } else if (c.type === 'ask') {
    const { k, place, gear, mates } = c, p = PLACES[place], n = odds(k, place, gear, mates), [word, tone] = mood(n), team = Object.keys(mates), party = [k, ...team];
    const free = Object.keys(HEROES).filter((m) => m !== k && (mates[m] || atHome(m))), bagOf = (m) => (m === k ? gear : mates[m]), bag = bagOf(c.bag);
    const left = (id) => inHand(id) - party.reduce((t, m) => t + (bagOf(m).includes(id) ? 1 : 0), 0);
    const plea = team.length ? '“We have courage, but no coin. Gear us up, and half the treasure is yours.”' : free.length && p.days > 1 && n < 60 ? '“That’s a hard road. I’d feel better with someone beside me.”'
      : heroOf(k).wins ? '“Back again! Fill my pack, and I’ll fill your purse.”' : '“I have courage, but no coin. Lend me some gear, and half the treasure is yours.”';
    el.innerHTML = `<div class="who"><img src="${ui.thumbs['hero' + k]}" alt=""><div><h2>${fullName(k)}</h2><p>${plea}</p>${heroOf(k).armor ? `<span class="good">Wears ${armorName(heroOf(k).armor)}, +${ARMOR[heroOf(k).armor.id].help}%</span>` : ''}</div></div>
      <h3>Where to?</h3><div class="places">${Object.entries(PLACES).map(([q, d]) => {
        const ok = unlocked(d);
        return `<button type="button" class="place${q === place ? ' on' : ''}" data-act="where" data-arg="${q}" data-k="where${q}"${ok ? '' : ' disabled'}><b>${d.name}</b><span>${ok ? `${days(d.days)}, ${coin}${fmt(d.gold[0])} to ${fmt(d.gold[1])} for you` : `Level ${d.level}`}</span></button>`;
      }).join('')}</div><p class="dim">${p.about}</p>
      <h3>What should they bring you?</h3><div class="places seek">
        <button type="button" class="place${c.plan ? '' : ' on'}" data-act="seek" data-arg="" data-k="seek" aria-pressed="${!c.plan}"><b>Materials</b>${Object.entries(p.mats).map(([m, r]) => { const [a, b] = r.map((v) => Math.round(v * (1 + TEAM.mats * team.length))); return `<span class="got"><img src="${ui.thumbs[m]}" alt="">${a} to ${b} ${matName(m, 2)}, you have ${matCount(m)}</span>`; }).join('')}</button>
        ${plansAt(place).map((id) => { const who = seeker(id); return `<button type="button" class="place${c.plan === id ? ' on' : ''}" data-act="seek" data-arg="${id}" data-k="seek${id}" aria-pressed="${c.plan === id}"${canSeek(id, place) ? '' : ' disabled'}>${print(id)}<span><b>${ITEMS[id].name}</b><span>${who ? `${nameOf(who)} is looking for it` : `Blueprint${S.plans[id] ? ', half found' : ''}. Costs ${coin}${p.fee}`}</span></span></button>`; }).join('')}</div>
      ${free.length ? `<h3>Send someone with ${nameOf(k)}?</h3><div class="places">${free.map((m) => `<button type="button" class="place mate${mates[m] ? ' on' : ''}" data-act="mate" data-arg="${m}" data-k="mate${m}" aria-pressed="${!!mates[m]}"><img src="${ui.thumbs['hero' + m]}" alt=""><span><b>${nameOf(m)}</b><span class="good">+${mateHelp(m, place, mates[m] ?? [])}%${heroOf(m).armor ? `, wears ${ARMOR[heroOf(m).armor.id].name}` : ''}</span></span></button>`).join('')}</div>
      <p class="dim">A team carries more materials home and looks after each other.</p>` : ''}
      <h3>Pack ${team.length ? 'their bags' : 'their bag'}<span>${bag.length} of ${Object.keys(SLOTS).length}</span></h3>
      ${team.length ? `<div class="tabs">${party.map((m) => btn('bag', `${nameOf(m)}, ${bagOf(m).length}/3`, { arg: m, cls: m === c.bag ? 'on' : '' })).join('')}</div>` : ''}
      ${Object.entries(SLOTS).map(([s, d]) => {
        const all = gearFor(c.bag, place).filter((id) => slotOf(id) === s), got = bag.find((id) => slotOf(id) === s);
        return `<h4>${d.name}<span>${got ? ITEMS[got].name : 'Pick one'}</span></h4>${all.length ? `<div class="cards gear">${all.map((id) => {
          const on = got === id;
          return `<button type="button" class="card${on ? ' on' : ''}" data-act="pack" data-arg="${id}" data-k="pack${id}" aria-pressed="${on}"${!on && left(id) < 1 ? ' disabled' : ''}><img src="${ui.thumbs[id]}" alt=""><b>${ITEMS[id].name}</b><span class="${p.likes.includes(id) ? 'good' : ''}">+${help(id, c.bag, place)}%</span><span>${left(id)} left</span></button>`;
        }).join('')}</div>` : '<p class="dim">None in stock.</p>'}`;
      }).join('')}
      <div class="foot"><div class="line"><b class="${tone}">${word}</b><b>${n}% chance</b></div><div class="bar odds ${tone}"><i style="width:${n}%"></i></div>
      <p class="dim">If they win, weapons and shields come back. Potions get used up.</p>
      <div class="acts">${btn('sendhero', gear.length ? (team.length ? `Send all ${party.length === 2 ? 'two' : 'three'} off`.replace('all two', 'both') : `Send ${nameOf(k)} off`) : `Pack something for ${nameOf(k)} first`, { cls: 'go', off: !gear.length })}${btn('nothero', 'Not today')}</div></div>`;
  } else {
    const t = c.tale, got = [];
    if (t.gold) got.push(`<figure><i class="gold big"></i><figcaption>${fmt(t.gold)} gold</figcaption></figure>`);
    if (t.find) got.push(`<figure><img src="${ui.thumbs[t.find]}" alt=""><figcaption>${FURNITURE[t.find].name}</figcaption></figure>`);
    if (t.plan) got.push(`<figure>${print(t.plan, t.half)}<figcaption>${t.half ? 'Half a blueprint' : `${ITEMS[t.plan].name} blueprint`}</figcaption></figure>`);
    for (const [m, n] of Object.entries(t.mats ?? {})) got.push(`<figure><img src="${ui.thumbs[m]}" alt=""><figcaption>${n} ${matName(m, n)}</figcaption></figure>`);
    const goods = (a) => { const n = {}; for (const id of a) n[id] = (n[id] ?? 0) + 1; return list(Object.entries(n).map(([id, k]) => ITEMS[id].name.toLowerCase() + (k > 1 ? ` x${k}` : ''))); }, many = t.party.length > 1;
    el.innerHTML = `<div class="told ${t.end}">${t.party.map((m) => `<img src="${ui.thumbs['hero' + m]}" alt="">`).join('')}<h2>${t.end === 'win' ? `${t.name} ${many ? 'are' : 'is'} back!` : t.end === 'hurt' ? `${t.name} ${many ? 'limp' : 'limps'} home` : `${t.name} is gone`}</h2>
      <p class="dim">${PLACES[t.place].name}</p><p class="quote">${t.text}</p>
      ${t.epic ? '<p class="good"><b>A secret treasure room! Twice the gold.</b></p>' : ''}${got.length ? `<h3>Your share</h3><div class="soon">${got.join('')}</div>` : ''}
      ${t.kept.length ? `<p>Back in your shop: ${goods(t.kept)}.</p>` : ''}${t.gone.length ? `<p class="dim">${t.end === 'win' ? 'Used up' : 'Lost'}: ${goods(t.gone)}.</p>` : ''}${t.armor ? `<p class="dim">The ${ARMOR[t.armor].name} was lost too.</p>` : ''}
      ${t.plan ? `<p class="good"><b>${t.half ? `The blueprint is torn in two. One more trip finds the other half of the ${ITEMS[t.plan].name}.` : `You can now sell the ${ITEMS[t.plan].name}! Buy it on the Stock page.`}</b></p>` : ''}${t.find ? '<p>Place it from Build, under Decorations. It’s free.</p>' : ''}${t.ranks.map(([w, title]) => `<p class="good"><b>${w} is now known as ${w} ${title}.</b></p>`).join('')}
      ${t.end === 'hurt' ? `<p>${t.who} ${many ? 'need' : 'needs'} ${days(HERO.rest)} of rest.</p>` : ''}${t.back ? `<p>${t.back} made it home, and will rest for ${days(HERO.rest)}.</p>` : ''}</div>
      ${btn('closetale', t.end === 'win' ? 'Well done!' : t.end === 'hurt' ? 'Get some rest' : 'Rest well', { cls: 'go wide' })}`;
  }
  el.scrollTop = c.shown ? top : 0;
  c.shown = true;
  (el.querySelector(`[data-k="${key}"]`) ?? el.querySelector(c.type === 'ask' ? '.place.on' : '.go, button'))?.focus({ preventScroll: true });
}
let bannerOff;
export function banner(title, text, cls) {
  const el = $('banner');
  el.className = '';
  el.innerHTML = `<b>${title}</b><span>${text}</span>`;
  void el.offsetWidth; // start the animation again
  el.className = `on ${cls}`;
  clearTimeout(bannerOff);
  bannerOff = setTimeout(() => { el.className = ''; }, 3600);
}

function forgePanel() {
  const f = forgeOf(), def = FURNITURE.forge, lv = level(), c = S.craft, from = (m) => Object.values(PLACES).find((p) => p.mats[m]).name;
  const top = !f ? `<div class="lead"><img src="${ui.thumbs.forge}" alt=""><p>Heroes bring home materials no shop sells. With a forge and a blacksmith, you can turn them into armor.</p></div>
      ${btn('place', lv < def.level ? `Needs level ${def.level}` : `Buy a forge for ${coin}${def.cost}`, { arg: 'forge', cls: 'go wide', off: ui.phase !== 'prep' || lv < def.level || S.gold < def.cost })}`
    : !S.staff.smith ? `<p class="warn">The fire is lit, but nobody is at the anvil.</p>${btn('hire', `Hire a blacksmith for ${coin}${STAFF.smith.hire}`, { arg: 'smith', cls: 'go wide', off: S.gold < STAFF.smith.hire })}`
    : c ? `<div class="store"><div class="line"><b>Making ${armorName(c)}</b><span>ready ${c.done - S.day <= 1 ? 'tomorrow' : `in ${days(c.done - S.day)}`}</span></div><div class="bar"><i style="width:${Math.max(8, ((S.day - c.from) / (c.done - c.from)) * 100)}%"></i></div></div>` : '<p>Your blacksmith is ready to work.</p>';
  const own = [...S.armory.map((a, i) => [a, 'In the back', btn('suit', 'Choose', { arg: i })]), ...S.furniture.filter((q) => FURNITURE[q.type].made).map((q) => [q, q.sale ? `For sale at ${coin}${fmt(priceOfArmor(q))}` : 'On show', btn('suitrec', 'Change', { arg: q.id })])];
  return `${top}<h3>Materials</h3>${matChips(MATS, (m) => `${matCount(m)} ${matName(m, matCount(m))}<br><span class="dim">${from(m)}</span>`)}
    ${own.length ? `<h3>Your armor</h3>${own.map(([a, t, b]) => `<div class="row recipe"><img src="${ui.thumbs[kindOf(a)]}" alt=""><div class="what"><b>${armorName(a)}</b><span>${t}</span></div>${b}</div>`).join('')}` : ''}
    <h3>Armor sets</h3>${Object.entries(ARMOR).map(([id, a]) => {
      const no = whyNotMake(id);
      return `<div class="suit${hasMats(id) || a.level <= lv ? '' : ' far'}"><img src="${ui.thumbs[id]}" alt=""><div class="what"><b>${a.name}</b><span>${a.about} Worth about ${coin}${fmt(a.worth)}.</span></div>
        <div>${matChips(a.needs, (m, n) => `${Math.min(n, matCount(m))}/${n} ${matName(m, n)}`, (m, n) => matCount(m) >= n)}${btn('make', no ?? `Make it for ${coin}${a.fee}, ready in ${days(craftDays())}`, { arg: id, cls: no ? 'wide' : 'go wide', off: !!no })}</div></div>`;
    }).join('')}<p class="note">Sell finished armor, show it off for charm, or give it to a hero for better odds.</p>`;
}

const PANELS = { forge: ['The forge', forgePanel],  heroes: ['Heroes', heroPanel],  brew: ['Brew potions', brewPanel], staff: ['Hired help', staffPanel], stock: ['Stock and prices', stockPanel], build: ['Build and decorate', buildPanel], grow: ['Grow the shop', growPanel] };

export function render() {
  hud(ui.time ?? 0);
  document.body.dataset.phase = ui.phase;
  const n = newsNow();
  $('news').innerHTML = n ? `<b>Today’s rumor:</b> ${n.text}. Wanted: ${n.items.filter((id) => unlocked(ITEMS[id])).map((id) => ITEMS[id].name.toLowerCase()).join(', ')}.` : '<b>Today’s rumor:</b> a new shop has opened!';
  for (const b of document.querySelectorAll('#dock [data-act=tab]')) b.classList.toggle('on', b.dataset.arg === ui.tab);
  $('open').textContent = ui.phase === 'prep' ? 'Open the shop' : ui.phase === 'closing' ? 'Closing…' : 'Close early';
  $('open').disabled = ui.phase === 'closing';
  $('music').textContent = S.music ? 'Music on' : 'Music off';
  $('music').setAttribute('aria-pressed', S.music);
  const out = Object.keys(HEROES).filter((k) => heroOf(k).trip).length;
  $('heroes').hidden = level() < HEROES.K.level;
  $('heroes').textContent = out ? `Heroes, ${out} away` : 'Heroes';
  $('forge').hidden = level() < FURNITURE.forge.level && !forgeOf();
  $('forge').textContent = S.craft ? 'Forge, at work' : 'Forge';
  $('forge').classList.toggle('ready', !!S.armory.length || Object.keys(ARMOR).some((id) => !whyNotMake(id)));
  $('speed').textContent = `${ui.speed}× speed`;
  const panel = $('panel'), key = document.activeElement?.dataset?.k, body = $('panelBody'), top = body.scrollTop;
  panel.hidden = !ui.tab;
  if (ui.tab) {
    const [title, draw] = PANELS[ui.tab];
    $('panelTitle').textContent = title;
    body.innerHTML = draw();
    const kinds = body.querySelector('.kinds'), same = ui.shown === ui.tab + ui.buildCat;
    body.scrollTop = 0; // or the tabs, which stick, would measure as further down
    // another kind of goods starts at the top of its list, with the tabs staying where they are
    body.scrollTop = !same ? 0 : kinds && ui.shelf !== ui.stockCat ? Math.min(top, kinds.offsetTop) : top;
    ui.shown = ui.tab + ui.buildCat;
    ui.shelf = ui.stockCat;
    if (key) body.querySelector(`[data-k="${key}"]`)?.focus({ preventScroll: true });
  }
}

// The bar shown while a piece is in hand or selected.
export function actionBar(mode, rec, problem, paying) {
  const el = $('action');
  el.hidden = !mode;
  if (!mode) return;
  const f = FURNITURE[rec.type];
  el.innerHTML = `<div><b>${f.name}</b><span class="${problem ? 'bad' : ''}">${problem ?? (mode === 'hold' ? (paying === 'gift' ? 'Yours to place' : paying ? `Costs ${f.cost} gold` : f.wall ? 'Slide it along a wall' : 'Put it anywhere green') : f.fixed ? 'Your counter' : f.cat ? `${rec.items.filter(Boolean).length}/${rec.items.length} on show` : f.made && rec.sale ? `For sale at ${fmt(priceOfArmor(rec))} gold` : `${f.charm} charm`)}</span></div>`
    + (mode === 'hold'
      ? btn('drop', 'Place', { off: !!problem, cls: 'go' }) + btn('turn', f.wall ? 'Other wall' : 'Turn') + btn('cancel', 'Cancel')
      : (f.made ? btn('suitrec', 'Choose', { arg: rec.id, cls: 'go' }) + btn('move', 'Move') : f.forge ? btn('tab', 'Forge', { arg: 'forge', cls: 'go' }) + btn('move', 'Move') : f.brews ? btn('tab', 'Brew', { arg: 'brew', cls: 'go' }) + btn('move', 'Move') : btn('move', 'Move', { cls: 'go' })) + btn('turn', f.wall ? 'Other wall' : 'Turn') + (f.fixed || f.made ? '' : btn('sell', `Sell for ${resale(rec)}`)) + btn('cancel', 'Done'));
}

export function toast(text) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  $('toasts').append(el);
  while ($('toasts').children.length > 2) $('toasts').firstChild.remove();
  setTimeout(() => el.remove(), 4200);
}

export function report(r, leveled) {
  const items = Object.entries(r.sold).sort((a, b) => b[1] - a[1]), n = items.reduce((s, [, c]) => s + c, 0);
  const lost = [['price', 'thought it cost too much'], ['stock', "couldn't find what they wanted"], ['queue', 'got tired of the line']]
    .filter(([k]) => r.lost[k]).map(([k, t]) => `<li>${r.lost[k]} ${t}</li>`).join('');
  const top = Math.max(1, ...S.history.map((h) => Math.abs(h.profit)));
  const line = (l, v, c = '') => `<div class="${c}"><span>${l}</span><b>${v < 0 ? '−' : ''}${coin}${fmt(Math.abs(v))}</b></div>`;
  $('reportCard').innerHTML = `<h2>Day ${r.day} is done</h2>
    <p class="big ${r.profit < 0 ? 'bad' : ''}">${r.profit < 0 ? 'Lost' : 'Profit'} ${coin}${fmt(Math.abs(r.profit))}</p>
    <div class="cols"><div class="sums">${line(`${n} sold`, r.revenue)}${line('What they cost you', -r.cost)}${line('Rent', -r.rent)}${r.pay ? line('Wages', -r.pay) : ''}${r.armor ? line('Armor sold', r.armor) : ''}${r.loot ? line('Hero treasure', r.loot) : ''}${r.search ? line('Blueprint hunts', -r.search) : ''}${r.gear ? line('Hero gear lost or used', -r.gear) : ''}</div>
    <div class="chart" aria-label="Profit by day">${S.history.map((h) => `<div><em>${fmt(h.profit)}</em><i class="${h.profit < 0 ? 'bad' : ''}" style="height:${Math.max(3, (Math.abs(h.profit) / top) * 74)}px"></i><span>Day ${h.day}</span></div>`).join('')}</div></div>
    ${items.length ? `<div class="sold">${items.slice(0, 6).map(([id, c]) => `<figure><img src="${ui.thumbs[id]}" alt="${ITEMS[id].name}"><figcaption>${c}</figcaption></figure>`).join('')}</div>` : ''}
    <p>${r.visitors} ${r.visitors === 1 ? 'person' : 'people'} came in.${lost ? ' Some left with nothing:' : n ? ' Nobody left empty-handed.' : ''}</p>${lost ? `<ul>${lost}</ul>` : ''}
    ${r.restocked ? `<p>Your stocker carried out ${r.restocked} goods from the stockroom.</p>` : ''}
    ${r.low.length ? `<p class="warn">Running low: ${list(r.low.map((id) => ITEMS[id].name.toLowerCase()))}.</p>` : ''}
    ${r.gift ? `<p>Your aunt heard it was a hard day and sent ${r.gift} gold.</p>` : ''}
    ${leveled ? `<h3>Your shop is now level ${leveled}: ${TITLES[leveled - 1]}</h3><div class="soon">${[...Object.entries(ITEMS), ...Object.entries(HERBS), ...Object.entries(FURNITURE)].filter(([, d]) => d.level > r.levelBefore && d.level <= leveled).map(([k, d]) => `<figure><img src="${ui.thumbs[k]}" alt=""><figcaption>${d.name}</figcaption></figure>`).join('')}${Object.entries(HEROES).filter(([, d]) => d.level > r.levelBefore && d.level <= leveled).map(([k, d]) => `<figure><img src="${ui.thumbs['hero' + k]}" alt=""><figcaption>${nameOf(k)}, a ${d.class.toLowerCase()} hero</figcaption></figure>`).join('')}</div>` : ''}
    ${btn('nextDay', `Start day ${S.day}`, { cls: 'go wide' })}${S.auto ? btn('stopAuto', 'Stop running itself', { cls: 'quiet' }) : ''}`;
  $('report').hidden = false;
  $('reportCard').scrollTop = 0;
  $('reportCard').querySelector('.go').focus({ preventScroll: true });
}
export const hideReport = () => { $('report').hidden = true; };
