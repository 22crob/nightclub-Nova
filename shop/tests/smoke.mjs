// Opens the built page from disk and plays it: once by clicking like a player,
// once with a simple robot shopkeeper over many days to check the balance.
// Name parts to run only those, e.g. `node tests/smoke.mjs staff music`.
// SHOTS=dir saves screenshots, SCALE=2 makes them sharp, DAYS=n sets the robot's run.
import { createRequire } from 'node:module';
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const file = fileURLToPath(new URL('../dist/index.html', import.meta.url));
const shots = process.env.SHOTS, fromDisk = 'file://' + file;
// The published page runs under strict rules that block every fetch, even of data: links.
const server = http.createServer((q, r) => {
  r.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'" });
  r.end(fs.readFileSync(file));
}).listen(0);
const strict = `http://localhost:${server.address().port}/`;
const errors = [];
async function open(size = { width: 1280, height: 760 }, hasTouch = false, url = strict) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: size, hasTouch, deviceScaleFactor: Number(process.env.SCALE ?? 1) });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);
  await ready(page);
  const snap = async (name, k) => {
    if (!shots) return;
    await page.evaluate((q) => { if (q !== undefined) window.__shop.snapLight(q); for (let i = 0; i < 3; i++) window.__shop.draw(); }, k);
    await page.screenshot({ path: `${shots}/${name}.png`, timeout: 60000 });
  };
  return { browser, page, snap };
}
async function ready(page) {
  await page.waitForFunction(() => window.__shop, null, { timeout: 60000 });
  await page.evaluate(() => { window.__shop.paused = true; });
}

async function player() {
  const { browser, page, snap } = await open();
  const get = (f) => page.evaluate(f);
  const blank = await get(() => {
    const out = [];
    __shop.shop.keeper.obj.traverse((o) => { if (o.isMesh && !o.material.map?.image?.width) out.push(o.name); });
    return out;
  });
  assert.deepEqual(blank, [], 'characters must have their painted textures');
  await snap('start', 0);
  const g0 = await get(() => __shop.S.gold);
  await page.click('[data-k=buyheal5]');
  await page.click('[data-k=buyale1]');
  assert.equal(await get(() => __shop.S.gold), g0 - 5 * 8 - 5, 'buying stock costs gold');
  await page.click('[data-k=priceheal1]');
  assert.equal(await get(() => __shop.S.prices.heal), 16, 'prices can be changed');

  // put down a weapon rack with the mouse
  await page.evaluate(() => { __shop.S.gold = 500; __shop.changed(); });
  await page.click('[data-arg=build]');
  await snap('build');
  await page.click('[data-k=placerack]');
  assert.equal(await get(() => __shop.hold.problem), null, 'a new piece starts somewhere it fits');
  const at = async (x, z) => page.evaluate(([a, b]) => {
    const c = __shop.camera, p = c.position.clone().set(a, 0, b);
    __shop.controls.update(); c.updateMatrixWorld(); p.project(c);
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight };
  }, [x, z]);
  let p = await at(0.8, 4.5);
  await page.mouse.move(p.x, p.y);
  assert.equal(await get(() => __shop.hold.problem), 'Keep the doorway clear');
  await snap('blocked');
  p = await at(2, 3);
  await page.mouse.move(p.x, p.y);
  await page.mouse.click(p.x, p.y);
  assert.equal(await get(() => __shop.S.furniture.filter((f) => f.type === 'rack').length), 1, 'the rack is placed');
  assert.equal(await get(() => __shop.S.gold), 430, 'and paid for');
  await page.click('[data-k=turn]').catch(() => {});
  await page.keyboard.press('Escape');

  // reloading keeps the shop
  await page.reload();
  await ready(page);
  assert.equal(await get(() => __shop.S.furniture.length), 3, 'the shop is saved');
  assert.equal(await get(() => __shop.S.prices.heal), 16);

  // a day of trading, then the report
  await page.evaluate(() => { __shop.act.buy('dagger', 4); __shop.act.buy('heal', 5); });
  await page.click('#open');
  await get(() => { for (let i = 0; i < 700; i++) __shop.step(0.05); });
  await snap('open', 0.4);
  await get(() => { for (let i = 0; i < 4000 && __shop.ui.phase !== 'report'; i++) __shop.step(0.05); });
  assert.equal(await get(() => __shop.ui.phase), 'report', 'the day ends');
  assert(await get(() => __shop.S.stats.sold) > 0, 'something sold');
  await snap('report', 1);
  await page.click('[data-k=nextDay]');
  assert.equal(await get(() => __shop.S.day), 2);
  const sold = await get(() => { __shop.S.gold = 1000; return Object.values(__shop.S.lastSold).reduce((a, b) => a + b, 0); });
  const stock = () => get(() => __shop.S.furniture.flatMap((f) => f.items ?? []).filter(Boolean).length);
  const before = await stock();
  await page.click('[data-k=again]');
  assert.equal(await stock(), before + sold, 'one button puts back what sold');
  // and it runs by itself, not only when a test steps it
  const sun = await get(() => { __shop.act.open(); __shop.paused = false; return __shop.shop.time; });
  await page.waitForFunction((a) => __shop.shop.time > a, sun, { timeout: 20000 });
  await browser.close();
}

// On a phone: build with taps only.
async function phone() {
  const { browser, page, snap } = await open({ width: 390, height: 800 }, true, fromDisk);
  await page.evaluate(() => { __shop.S.gold = 300; __shop.changed(); });
  await snap('phone_start', 0);
  await page.tap('[data-arg=build]');
  await page.tap('[data-k=catdecor]');
  await page.tap('[data-k=placecandles]');
  const was = await page.evaluate(() => ({ ...__shop.hold.rec }));
  await page.touchscreen.tap(195, 470);
  const now = await page.evaluate(() => ({ ...__shop.hold.rec, problem: __shop.hold.problem }));
  assert(now.x !== was.x || now.z !== was.z, 'a tap moves the piece');
  assert.equal(now.problem, null);
  await snap('phone_place', 0);
  await page.tap('[data-k=turn]');
  await page.tap('[data-k=drop]');
  assert.equal(await page.evaluate(() => __shop.S.furniture.at(-1).type), 'candles', 'Place puts it down');
  await page.evaluate(() => { __shop.S.fame = 700; __shop.act.tab('stock'); });
  await page.tap('[data-k=shelflong]');
  assert(await page.evaluate(() => { const b = document.querySelector('#panelBody'); return b.scrollWidth <= b.clientWidth && [...document.querySelectorAll('.kinds button')].every((k) => k.scrollWidth <= k.clientWidth + 1); }), 'every tab fits a phone');
  await snap('phone_tabs', 0);
  await browser.close();
}

// Hire both, and the shop restocks, serves two at once and opens by itself.
async function staff() {
  const { browser, page, snap } = await open();
  const r = await page.evaluate(() => {
    const { S, act, shop, step, runItself, ui } = __shop, out = {};
    S.fame = 200; S.gold = 3000; S.room = 1; S.till = 0;
    act.hire('stocker');
    out.noRoom = S.staff.stocker; // nowhere to carry from yet
    act.backroom();
    act.buy('heal', 6); act.buy('mana', 6);
    act.buy('heal', 20);
    out.back = S.store.heal;
    act.hire('stocker');
    act.hire('cashier');
    const gold = S.gold, all = () => Object.values(S.store).reduce((a, b) => a + b, 0) + S.furniture.flatMap((f) => f.items ?? []).filter(Boolean).length, had = all();
    out.serve = shop.nav.serve.length;
    act.auto();
    act.close();
    for (let i = 0; i < 80; i++) { step(0.05); runItself(0.05); }
    out.opened = ui.phase;
    for (let i = 0; i < 4000 && ui.phase !== 'report'; i++) {
      step(0.05);
      const busy = shop.people.filter((p) => p.state === 'pay').map((p) => p.till);
      if (new Set(busy).size === 2) out.both = true;
      if (shop.stocker.crate.visible) out.carried = true;
      if (shop.stocker.pos.x > __shop.room().w + 1) out.inBack = true;
      if (ui.phase !== 'report') out.goldOk = S.gold - gold === (shop.log?.revenue ?? 0);
      if (!out.shot && out.both && out.carried && shop.stocker.step === 'carry' && busy.length) { out.shot = true; }
    }
    out.restocked = +(/carried out (\d+)/.exec(document.querySelector('#reportCard').textContent)?.[1] ?? 0);
    out.wages = /Wages/.test(document.querySelector('#reportCard').textContent);
    out.lost = had - all() - Object.values(S.lastSold).reduce((a, b) => a + b, 0);
    for (let i = 0; i < 400 && ui.phase !== 'open'; i++) { step(0.05); runItself(0.05); }
    out.again = ui.phase;
    out.day = S.day;
    return out;
  });
  console.log('staff', r);
  assert.equal(r.noRoom, 0, 'a stocker needs a stockroom');
  assert.equal(r.back, 20, 'bulk goods go in the stockroom');
  assert(r.inBack && r.goldOk, 'the stocker carries from the back and never spends gold');
  assert.equal(r.lost, 0, 'no goods appear or vanish');
  assert.equal(r.serve, 2, 'two serving spots');
  assert.equal(r.opened, 'open', 'the staff open the shop');
  assert(r.carried && r.restocked > 0 && r.wages, 'the stocker restocks and wages are paid');
  assert(r.day === 2 && r.again === 'open', 'and the next day starts by itself');
  await page.evaluate(() => { for (let i = 0; i < 3000 && !(__shop.shop.stocker.step === 'carry' && __shop.shop.people.some((p) => p.state === 'pay')); i++) __shop.step(0.05); });
  await snap('staff_open', 0.5);
  await page.click('[data-arg=staff]');
  await snap('staff_panel');
  // shelves stay full while there are spares; with none, the stocker says so
  const shelves = await page.evaluate(() => {
    const { S, act, shop, step, ui } = __shop, said = [], say = shop.on.say;
    shop.on.say = (p, t, l) => { if (p === shop.stocker) said.push(t); say(p, t, l); };
    const auto = S.auto; S.auto = false;
    const day = (spares) => {
      for (let i = 0; i < 6000 && ui.phase !== 'report'; i++) step(0.05);
      act.nextDay();
      S.gold = 3000; S.store = {};
      for (const f of S.furniture) if (f.items) f.items.fill(f.type === 'shelf' ? 'heal' : null);
      if (spares) act.spares();
      const had = S.store.heal ?? 0;
      act.close(); act.open();
      let worst = 0, gone = 0;
      const shelf = S.furniture.filter((f) => f.type === 'shelf');
      for (let i = 0; i < 1700; i++) {
        // one bottle sells every 6 seconds
        if (i % 120 === 60) { const f = shelf.find((q) => q.items.some(Boolean)); if (f) { f.items[f.items.findIndex(Boolean)] = null; gone++; } }
        step(0.05);
        if (S.store.heal) worst = Math.max(worst, shelf.reduce((n, f) => n + f.items.filter((x) => !x).length, 0));
      }
      return { had, worst, gone, left: S.store.heal ?? 0 };
    };
    const a = day(true), quiet = said.length === 0 || a.left === 0;
    said.length = 0;
    const b = day(false);
    act.tab('stock');
    S.auto = auto; shop.on.say = say;
    return { a, quiet, b, said };
  });
  await snap('store_empty');
  await page.evaluate(() => __shop.act.close());
  assert(shelves.a.had === 5 && shelves.a.left === 0 && shelves.a.worst <= 4, 'shelves get refilled as they sell: ' + JSON.stringify(shelves));
  assert(shelves.quiet && shelves.said.includes('The stockroom is empty!'), 'the stocker speaks up when there is nothing to bring: ' + JSON.stringify(shelves));
  await page.click('[data-arg=stock]');
  await snap('store_panel');
  // one kind of goods at a time, and the tabs stay in reach
  const kinds = await page.$$eval('.kinds button:not(:disabled)', (a) => a.map((b) => b.dataset.arg));
  assert(kinds.length >= 3, 'tabs: ' + kinds);
  for (const k of kinds) {
    await page.evaluate(() => { const b = document.querySelector('#panelBody'); b.scrollTop = b.scrollHeight; });
    await page.click(`[data-k=shelf${k}]`);
    const seen = await page.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), b = r('#panelBody'), t = r('.kinds'), h = r('.kinds + h3'); return { ids: [...document.querySelectorAll('#panelBody .price [data-act=price]')].map((e) => __shop.data.ITEMS[e.dataset.arg].cat), ok: t.top >= b.top - 5 && h.top >= t.bottom - 1 && h.bottom <= b.bottom }; });
    assert(seen.ids.length && seen.ids.every((c) => c === k) && seen.ok, k + ' ' + JSON.stringify(seen));
    await snap('stock_' + k);
  }
  await page.click('[data-k=shelfpotion]');
  await page.click('[data-k=buyheal5]');
  await page.evaluate(() => { const { S, act, ui, step } = __shop; for (let i = 0; i < 6000 && ui.phase !== 'report'; i++) step(0.05); act.nextDay(); S.auto = false; S.gold = 5000; act.close(); });
  const blocked = await page.evaluate(() => { const { whyNot, room, S } = __shop, r = room(); return whyNot(r, S.furniture, { type: 'chest', x: r.w - 0.5, z: S.storeDoor, rot: 0 }); });
  assert.equal(blocked, 'Keep the stockroom door clear');
  await page.evaluate(() => { const { act } = __shop; for (const id of ['heal', 'mana', 'sword', 'round', 'wand', 'cure', 'dagger', 'book']) act.buy(id, 12); act.backroom(); act.buy('axe', 20); act.room(); });
  await snap('store_big', 0);
  // a shop saved before stockrooms, with a stocker and bottles in the cellar
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.magicShopSave_v1);
    delete d.stockroom; delete d.storeDoor; d.store = undefined; d.cellar = { heal: 2 };
    localStorage.magicShopSave_v1 = JSON.stringify(d);
  });
  await page.reload();
  await ready(page);
  assert.deepEqual(await page.evaluate(() => [__shop.S.stockroom, __shop.S.store.heal]), [1, 2], 'older shops get a stockroom and keep their bottles');
  await browser.close();
}

// Buy a cauldron, follow the clues, and brew. Extra bottles wait in the back.
async function brewing() {
  const { browser, page, snap } = await open();
  const get = (f, a) => page.evaluate(f, a);
  const mix = async (...herbs) => {
    while (await page.$('[data-k=unherb0]')) await page.click('[data-k=unherb0]');
    for (const h of herbs) await page.click(`[data-k=herb${h}]`);
  };
  await page.click('[data-arg=brew]');
  assert(!await page.$('[data-k=brew]') && await page.isHidden('#back'), 'the workshop waits for level 3');
  await get(() => { const { S } = __shop; S.fame = 60; S.gold = 250; __shop.changed(); });
  assert(await page.isVisible('.pot'), 'then the cauldron is simply there');

  await mix('berry', 'sun', 'mint');
  await page.click('[data-k=brew]');
  const dud = await page.textContent('.say');
  assert(/fizzled/.test(dud) && /blue/.test(dud) && /pink/.test(dud), 'a failed mix hints at what is close: ' + dud);
  assert.deepEqual(await get(() => [__shop.S.gold, __shop.brewsLeft()]), [238, 2], 'it costs herbs but not a batch');
  await snap('brew_dud', 0);

  await page.click('[data-k=herbsun]');
  assert(/pot is full/.test(await page.textContent('.say')) && await get(() => __shop.ui.pot.length) === 3, 'a full pot says so');
  await page.click('[data-k=unherb2]');
  await page.click('[data-k=herbsun]');
  await page.click('[data-k=brew]');
  assert(/discovered.*love potion/.test(await page.textContent('.say')), 'the right mix is a discovery');
  assert.equal(await get(() => __shop.S.furniture.flatMap((f) => f.items ?? []).filter((i) => i === 'love').length), 3, 'three bottles reach the shelf');
  await get(() => { for (let i = 0; i < 12; i++) __shop.step(0.05); });
  await snap('brew_found', 0);
  await get(() => { document.querySelector('#panelBody').scrollTop = 560; });
  await snap('brew_book', 0);

  // with a full shelf the next batch goes to the back, and comes up as bottles sell
  await get(() => { __shop.S.gold = 300; __shop.act.buy('heal', 9); });
  await page.click('[data-k=recipelove]');
  const full = await get(() => ({ cellar: __shop.S.store.love, left: __shop.brewsLeft(), gold: __shop.S.gold }));
  assert.deepEqual(full, { cellar: 3, left: 0, gold: 300 - 72 - 13 });
  assert(await page.isDisabled('[data-k=recipelove]'), 'two batches a day');
  await page.click('[data-arg=stock]');
  assert(!await page.$('[data-k=buylove1]'), 'a secret potion cannot be bought');

  await page.reload();
  await ready(page);
  assert.equal(await get(() => __shop.S.store.love), 3, 'bottles in the back are saved');
  const day = await get(() => {
    const { act, step, ui, S, shop } = __shop;
    act.open();
    const log = shop.log;
    for (let i = 0; i < 5000 && ui.phase !== 'report'; i++) step(0.05);
    const sold = { ...log.sold }, n = Object.values(sold).reduce((a, b) => a + b, 0);
    act.nextDay();
    return { sold, n, cost: log.cost, cellar: S.store.love ?? 0, left: __shop.brewsLeft(), brewed: S.brewed.love };
  });
  console.log('brewing day', day);
  assert.equal(day.cellar, Math.max(0, 3 - day.n), 'spare bottles fill the shelf in the morning');
  assert.equal(day.brewed, 6 - (day.sold.love ?? 0));
  assert.equal(day.cost, (day.sold.love ?? 0) * 4 + (day.sold.heal ?? 0) * 8, 'home-made bottles are booked at herb cost');
  assert.equal(day.left, 2, 'the cauldron is rested');
  // every recipe can be found, and its potion can be made, shown and priced
  const all = await get(() => {
    const { S, ui, act, data } = __shop;
    S.fame = 5000; S.gold = 1e5;
    for (const [id, r] of Object.entries(data.RECIPES)) { S.brews = 0; ui.pot = [...r.herbs]; act.brew(); if (!S.recipes[id]) return id; }
    act.tab('brew');
    return ui.tab === 'brew' ? 'all' : 'panel';
  });
  assert.equal(all, 'all', 'every recipe works');
  await get(() => { __shop.act.place('bigshelf'); __shop.act.drop(); if (__shop.ui.tab !== 'brew') __shop.act.tab('brew'); document.querySelector('#panelBody').scrollTop = 330; });
  await snap('brew_all', 0);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForFunction(() => document.querySelector('canvas').clientWidth === 390);
  await get(() => { document.querySelector('#panelBody').scrollTop = 0; });
  await snap('brew_phone', 0);
  const wide = await get(() => { const d = document.querySelector('#dock'); return d.scrollWidth - d.clientWidth; });
  assert(wide <= 0, 'the dock fits a phone');
  await browser.close();
}

// The tunes: bars add up, they make sound, and nothing distorts.
async function music() {
  const { browser, page } = await open();
  const out = await page.evaluate(async () => {
    const res = {};
    for (const [name, t] of Object.entries(__shop.TUNES)) {
      const beats = t.notes.reduce((n, [, l]) => n + l, 0), bars = t.chords.split(' ').length;
      const ctx = new OfflineAudioContext(1, 22050 * 14, 22050), band = new __shop.Band(ctx), s = band.score(name, 0);
      for (const [at, play] of s.list) if (at < 12) play(at + 0.05);
      const d = (await ctx.startRendering()).getChannelData(0);
      let peak = 0, sum = 0;
      for (const v of d) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
      res[name] = { spare: +(beats - bars * t.bar).toFixed(2), pickup: t.pickup, peak: +peak.toFixed(2), rms: +Math.sqrt(sum / d.length).toFixed(3), secs: Math.round(s.length) };
    }
    return res;
  });
  console.table(out);
  const cents = await page.evaluate(async () => { // is a high lute note in tune?
    const sr = 44100, ctx = new OfflineAudioContext(1, sr, sr), band = new __shop.Band(ctx);
    band.lute(24, 0, 0.5);
    const d = (await ctx.startRendering()).getChannelData(0).slice(8000, 24000);
    let best = 0, at = 0;
    for (let f = 850; f < 912; f += 0.5) {
      let a = 0, b = 0;
      for (let i = 0; i < d.length; i++) { const w = (2 * Math.PI * f * i) / sr; a += d[i] * Math.cos(w); b += d[i] * Math.sin(w); }
      if (a * a + b * b > best) { best = a * a + b * b; at = f; }
    }
    return 1200 * Math.log2(at / 880);
  });
  console.log('lute tuning error, cents:', cents.toFixed(1));
  assert(Math.abs(cents) < 6, 'the lute should be in tune');
  for (const [n, r] of Object.entries(out)) {
    assert([0, r.pickup].includes(r.spare), `${n}: notes and chords should line up`);
    assert(r.peak < 0.95 && r.rms > 0.01, `${n}: heard but not distorted`);
  }
  await page.click('#music');
  assert.equal(await page.evaluate(() => __shop.S.music), false, 'music can be turned off');
  await page.click('#music');
  await page.waitForFunction(() => __shop.music && __shop.audio.state === 'running' && __shop.music.i > 3, null, { timeout: 10000 });
  await browser.close();
}

// Keeps shelves full, buys displays, decorations and upgrades when it can afford them.
async function robot() {
  const { browser, page, snap } = await open();
  const days = Number(process.env.DAYS ?? 12), book = [];
  for (let n = 0; n < days; n++) {
    book.push(await page.evaluate(() => {
      const { S, act, step, ui, whyNot, room, level, data, shop } = __shop;
      const put = (type, i) => {
        const { w, d } = room();
        if (i === undefined) act.place(type); else { act.suit(i); act.suitshow(); }
        const h = __shop.hold;
        if (data.FURNITURE[type].wall) { if (!h.problem) { act.drop(); return true; } act.cancel(); return false; }
        const ok = (x, z, rot) => !whyNot(room(), S.furniture, { ...h.rec, x, z, rot });
        for (const rot of [0, 1, 3]) for (let z = 0.5; z < d; z += 0.5) for (let x = 0.5; x < w; x += 0.5) {
          if (rot === 0 && z > 1 && z < 3) continue;
          if (ok(x, z, rot)) { Object.assign(h.rec, { x, z, rot }); h.problem = null; act.drop(); return true; }
        }
        act.cancel();
        return false;
      };
      if (S.staff.stocker) for (const id of Object.keys(data.ITEMS)) S.noRefill[id] = data.ITEMS[id].level < level() - 3;
      const fill = () => {
        const ids = Object.keys(data.ITEMS).filter((i) => data.ITEMS[i].level <= level() || S.plans[i] === 2).sort((a, b) => data.ITEMS[b].base - data.ITEMS[a].base);
        for (let r = 0; r < 14; r++) for (const i of ids) {
          const it = data.ITEMS[i], spare = S.stockroom && (S.store[i] ?? 0) < 5 && S.gold > it.cost * 5 + 200;
          if (S.gold > it.cost + 5 && (__shop.freeSlots(it.cat) || spare)) act.buy(i, 1);
        }
      };
      // brew the best sellers it has herbs for, as a player who solved the clues would
      const best = Object.entries(data.RECIPES).filter(([, r]) => r.level <= level()).sort(([a, p], [b, q]) => data.ITEMS[b].base * 3 - q.cost - (data.ITEMS[a].base * 3 - p.cost));
      for (let i = 0; i < 2 && best.length; i++) { const r = best[i % best.length][1]; if (S.gold > r.cost * 2) { ui.pot = [...r.herbs]; act.brew(); } }
      const home = S.brews;
      fill();
      const cats = S.furniture.map((f) => data.FURNITURE[f.type].cat);
      const buys = Object.entries(data.FURNITURE).filter(([, f]) => !f.fixed && !f.back && f.level <= level());
      for (const [k, f] of buys) if (f.cat && !cats.includes(f.cat) && S.gold > f.cost * 1.6 && put(k)) { fill(); }
      for (const [k, f] of buys) if (f.charm && S.gold > f.cost * 3 && S.furniture.filter((q) => q.type === k).length < 1) put(k);
      const sr = data.STOCKROOM[S.stockroom];
      if (sr && S.gold > sr.cost * 1.8) { act.backroom(); fill(); }
      for (const k of ['stocker', 'cashier']) { const at = S.staff[k], c = at ? data.STAFF[k].train[at - 1] : data.STAFF[k].hire; if (at < 3 && S.gold > c * 2) act.hire(k); }
      if (level() >= 5 && !S.staff.smith && S.gold > 360) act.hire('smith');
      for (const id of Object.keys(data.ARMOR).reverse()) act.make(id);
      for (let i = S.armory.length - 1; i >= 0; i--) {
        const t = S.armory[i].id; let done = put(t, i);
        while (!done) { // a full shop makes room by selling a decoration
          const r = S.furniture.find((f) => data.FURNITURE[f.type].charm && data.FURNITURE[f.type].cost && !data.FURNITURE[f.type].fixed && !data.FURNITURE[f.type].brews && !data.FURNITURE[f.type].forge && !data.FURNITURE[f.type].wall && !data.FURNITURE[f.type].flat);
          if (!r) break;
          S.furniture.splice(S.furniture.indexOf(r), 1); __shop.changed(); done = put(t, i);
        }
        if (done) S.furniture.at(-1).sale = true;
      }
      if (data.ROOMS[S.room + 1] && S.gold > data.ROOMS[S.room + 1].cost * 1.3) act.room();
      if (S.till < 3 && S.gold > data.TILL.costs[S.till] * 1.5) act.till();
      if (S.sign < 3 && S.gold > data.SIGN.costs[S.sign] * 1.5) act.sign();
      for (const [k, f] of buys) if (f.cat && S.gold > f.cost * 4 && S.furniture.filter((q) => q.type === k).length < 1 + S.room) put(k);
      fill();
      act.open();
      const log = shop.log;
      let late = 0;
      for (let i = 0; i < 3000 && ui.phase !== 'report'; i++) {
        step(0.08);
        if (ui.card) act.closetale();
        if (shop.asker) { // back them where the odds are fair, with the best gear it has
          const k = shop.asker.hero, { gearFor, odds } = __shop.heroes;
          const go = Object.keys(data.PLACES).reverse().filter((q) => data.PLACES[q].level <= level()).map((q) => [q, Object.values(gearFor(k, q).reduce((o, id) => ({ [__shop.heroes.slotOf(id)]: id, ...o }), {}))]).find(([q, g]) => g.length && odds(k, q, g) >= 60);
          if (go) { act.meet(); act.where(go[0]); const pl = __shop.heroes.plansAt(go[0]).find((id) => __shop.heroes.canSeek(id, go[0])); if (pl && S.gold > data.PLACES[go[0]].fee * 4 && S.day % 2) act.seek(pl); go[1].forEach(act.pack); act.sendhero(); } else act.nothero();
        }
 if (ui.phase === 'closing') late += 0.08; }
      const out = { day: S.day - 1, phase: ui.phase, lv: level(), gold: S.gold, profit: S.history.at(-1)?.profit, trade: S.history.at(-1)?.profit - log.loot + log.gear + log.search - log.armor, in: log.visitors, sold: Object.values(log.sold).reduce((a, b) => a + b, 0), lost: Object.values(log.lost).join('/'), room: S.room, pieces: S.furniture.length, brews: home, staff: `${S.staff.stocker}/${S.staff.cashier}`, back: `${S.stockroom}:${__shop.storeCount()}`, late: Math.round(late), hero: `${log.loot}/-${log.gear}`, armor: `${log.armor}+${S.armory.length}`, mats: Object.values(S.mats).join(','), plans: Object.values(S.plans).join('') };
      act.nextDay();
      if (ui.card) act.closetale();
      return out;
    }));
    assert.equal(book.at(-1).phase, 'report', 'every day should finish: ' + JSON.stringify(book.at(-1)));
  }
  console.table(book);
  assert(book.at(-1).lv >= 3, 'the shop should grow');
  assert(book.slice(3).every((b) => b.trade > 0), 'a sensible shop should make money, whatever its heroes lose');
  await page.evaluate(() => { __shop.act.close(); __shop.act.open(); for (let i = 0; i < 1100; i++) __shop.step(0.05); });
  await snap('grown', 0.95);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForFunction(() => document.querySelector('canvas').clientWidth === 390);
  await snap('phone', 0.3);
  await page.evaluate(() => __shop.act.tab('stock'));
  await snap('phone_stock');
  assert(await page.evaluate(() => { __shop.act.closetale(); const b = document.querySelector('#panelBody'); return b.scrollWidth <= b.clientWidth && [...document.querySelectorAll('.kinds button')].every((k) => k.scrollWidth <= k.clientWidth + 1); }), 'the stock tabs fit a phone');
  await browser.close();
}

// The matching sets: hang things up, finish all three, and grow the shop around them.
async function decor() {
  const { browser, page, snap } = await open();
  const get = (f, a) => page.evaluate(f, a);
  const sizes = await get(() => {
    const { S, act, data, hangSpot, room } = __shop, bad = [];
    Object.assign(S, { gold: 99999, fame: 99999, room: 2, floor: 'slate', wall: 'sea' });
    act.room(); // now the 14 x 11 shop
    for (const [k, f] of Object.entries(data.FURNITURE)) {
      if (!f.set) continue;
      act.place(k);
      const g = __shop.hold.group, lo = [9, 9, 9], hi = [-9, -9, -9];
      g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.updateMatrixWorld(true);
      g.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.computeBoundingBox();
        const b = o.geometry.boundingBox;
        for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
          const p = o.localToWorld(b.min.clone().set(x, y, z)).toArray();
          p.forEach((q, i) => { lo[i] = Math.min(lo[i], q); hi[i] = Math.max(hi[i], q); });
        }
      });
      const over = Math.max(-lo[0], hi[0]) - f.w / 2;
      if (over > 0.3 || (f.wall ? hi[2] > f.out + 0.1 || lo[1] + f.y < f.low - 0.15 || hi[1] + f.y > 4.65 : Math.max(-lo[2], hi[2]) > f.d / 2 + 0.3)) bad.push([k, lo.map((n) => +n.toFixed(2)), hi.map((n) => +n.toFixed(2))]);
      act.cancel();
    }
    const ids = [data.ITEMS, data.HERBS, data.FURNITURE].flatMap(Object.keys);
    bad.push(...ids.filter((k, i) => ids.indexOf(k) !== i)); // they share one list of pictures
    return bad;
  });
  assert.equal(JSON.stringify(sizes), '[]', 'sizes are off: ' + JSON.stringify(sizes));
  // a bigger shop has its windows elsewhere, so what hangs must move clear of them
  const grown = await get(() => {
    const { S, act, whyNot, room, data } = __shop, hung = () => S.furniture.filter((f) => data.FURNITURE[f.type].wall);
    for (const k of ['tapestry', 'moon', 'wheel', 'herbs']) { act.place(k); if (k === 'tapestry') __shop.hold.rec.x = 5.75; act.drop(); }
    const was = JSON.stringify(hung().map((f) => [f.x, f.z])), n = hung().length;
    act.room();
    const out = { size: room().w, n, lost: n - hung().length, moved: was !== JSON.stringify(hung().map((f) => [f.x, f.z])), bad: hung().filter((f) => whyNot(room(), S.furniture.filter((o) => o !== f), f)).length };
    S.furniture = S.furniture.filter((f) => !data.FURNITURE[f.type].wall);
    __shop.changed();
    return out;
  });
  assert.deepEqual(grown, { size: 17, n: 4, lost: 0, moved: true, bad: 0 });
  const done = await get(() => {
    const { S, act, data, charm, whyNot, room } = __shop, out = { missing: [], before: charm(), nope: [] };
    const at = { throne: [9.9, 1, 0], armor: [8.25, 0.5, 0], brazier: [11.5, 0.5, 0], tomes: [13.25, 0.5, 0], skull: [15.75, 0.5, 0], bear: [10, 4, 0], kegs: [16.5, 4, 3], anvil: [13, 7, 0], dummy: [15, 8, 3], raven: [0.5, 11.5, 1], shrooms: [0.5, 7, 1], feast: [7, 9.5, 0],
      tapestry: [6.5, 0, 0], moon: [9.875, 0, 0], crossed: [15.75, 0, 0], herbs: [0, 1.5, 1], drake: [0, 7, 1], wheel: [0, 9.5, 1] };
    for (const [k, f] of Object.entries(data.FURNITURE)) {
      if (!f.set) continue;
      act.place(k);
      const h = __shop.hold;
      if (at[k]) { const [x, z, rot] = at[k]; Object.assign(h.rec, { x, z, rot }); h.problem = whyNot(room(), S.furniture, h.rec); }
      if (h.problem) { out.missing.push([k, h.problem]); act.cancel(); } else act.drop();
    }
    out.after = charm();
    const w = (x, rot, type = 'tapestry') => whyNot(room(), [], { type, rot, x: rot ? 0 : x, z: rot ? x : 0 });
    out.why = [w(4.25, 0), w(4.5, 1), w(0.5, 0), w(8.5, 0)];
    out.under = whyNot(room(), [{ type: 'drake', rot: 0, x: 8.5, z: 0 }], { type: 'bigrack', x: 8.5, z: 0.5, rot: 0 });
    return out;
  });
  assert.deepEqual(done.missing, [], 'all 18 fit in a big shop: ' + JSON.stringify(done.missing));
  assert(done.after > done.before + 228 * 0.99 + 75, `three finished sets add their bonus (${done.before} to ${done.after})`);
  assert.deepEqual(done.why, ['A window is in the way', 'The door is in the way', 'Off the end of the wall', null]);
  assert.equal(done.under, 'Too tall to go under the dragon skull');
  await get(() => __shop.act.close());
  await snap('decor_game', 0.75);
  // slide a hanging piece with the mouse, from wall to wall
  await get(() => { const { S, act, pieces } = __shop; const t = S.furniture.find((f) => f.type === 'tapestry'); S.furniture.splice(S.furniture.indexOf(t), 1); __shop.changed(); act.place('tapestry'); act.close(); });
  const aimAt = (x, y, z) => get(([a, b, c]) => { __shop.draw(); const q = __shop.camera.position.clone().set(a, b, c).project(__shop.camera); return [(q.x / 2 + 0.5) * innerWidth, (0.5 - q.y / 2) * innerHeight]; }, [x, y, z]);
  const walls = [];
  for (const p of [[8.5, 2.5, 0], [0, 2.5, 2]]) {
    await page.mouse.move(...(await aimAt(...p)));
    walls.push(await get(() => { const { rot, x, z } = __shop.hold.rec; return [rot, rot ? z : x]; }));
  }
  assert(walls[0][0] === 0 && Math.abs(walls[0][1] - 8.5) < 0.3 && walls[1][0] === 1 && Math.abs(walls[1][1] - 2) < 0.3, 'it follows the mouse along both walls: ' + JSON.stringify(walls));
  await snap('decor_hold');
  await get(() => __shop.act.cancel());
  // from behind, a hidden wall takes its pieces with it
  const hidden = await get(() => { const { camera, controls, draw, S, pieces } = __shop; camera.position.set(8, 12, -25); controls.update(); draw(); return S.furniture.filter((f) => f.type === 'drake' || f.type === 'moon' || f.type === 'crossed').every((f) => f.rot || !pieces.get(f).visible); });
  assert(hidden, 'pieces hide with their wall');
  await page.reload();
  await ready(page);
  assert.equal(await get(() => __shop.S.furniture.filter((f) => __shop.data.FURNITURE[f.type].set).length), 17, 'decorations are saved');
  await get(() => { __shop.act.tab('build'); __shop.act.cat('decor'); document.querySelector('#panelBody').scrollTop = 700; });
  await snap('decor_panel', 0);
  await browser.close();
}

// Back a hero, and see all three endings through.
async function heroes() {
  const { browser, page, snap } = await open();
  const get = (f, a) => page.evaluate(f, a);
  await get(() => {
    const { S, act } = __shop;
    Object.assign(S, { fame: 450, gold: 9000, room: 1, music: false });
    __shop.changed();
    for (const k of ['rack', 'shields', 'rug', 'plant']) if (__shop.data.FURNITURE[k]) { act.place(k); if (__shop.hold.problem) act.cancel(); else act.drop(); }
    for (const id of ['heal', 'cure', 'dagger', 'sword', 'axe', 'round', 'greataxe']) act.buy(id, 3);
    act.close();
    act.open();
    for (let i = 0; i < 900 && !__shop.shop.asker; i++) __shop.step(0.05);
  });
  assert(await get(() => !!__shop.shop.asker), 'a hero comes asking on the first day there can be one');
  await get(() => __shop.draw());
  await snap('hero_asks', 0.2);
  await page.click('#call');
  assert(await page.isDisabled('[data-k=sendhero]'), 'no gear, no adventure');
  const picks = await page.$$eval('.gear', (a) => a.slice(0, 2).map((g) => g.querySelector('.card').dataset.arg));
  const before = await get((ids) => ids.map((id) => __shop.S.furniture.flatMap((f) => f.items ?? []).filter((x) => x === id).length), picks);
  for (const id of picks) await page.click(`[data-k=pack${id}]`);
  await snap('hero_card');
  await page.setViewportSize({ width: 390, height: 800 });
  await snap('hero_card_phone');
  assert(await get(() => { const r = document.querySelector('[data-k=sendhero]').getBoundingClientRect(); return r.bottom <= innerHeight && r.right <= innerWidth; }), 'the send button is always in reach on a phone');
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.click('[data-k=sendhero]');
  const sent = await get((ids) => {
    const { S, shop } = __shop, k = Object.keys(S.heroes).find((q) => S.heroes[q].trip);
    return { k, back: S.heroes[k].trip.back - S.day, gear: S.heroes[k].trip.gear.length, left: ids.map((id) => S.furniture.flatMap((f) => f.items ?? []).filter((x) => x === id).length), asker: !!shop.asker };
  }, picks);
  assert(sent.back === 1 && sent.gear === 2 && !sent.asker && sent.left.every((n, i) => n === before[i] - 1), 'off with the gear: ' + JSON.stringify(sent));
  await page.reload();
  await ready(page);
  // one day each for a win, a limp home and a loss
  for (const end of ['win', 'hurt', 'lost']) {
    const out = await get(([end, k]) => {
      const { S, act, step, shop, ui, heroes } = __shop;
      for (let i = 0; i < 9000 && ui.phase !== 'prep'; i++) { if (ui.card) act.closetale(); if (ui.phase === 'report') act.nextDay(); else step(0.05); }
      const h = heroes.heroOf(k);
      h.rest = 0;
      if (!h.trip) { S.store = { heal: 2, greataxe: 1, sword: 1 }; if (!heroes.sendOff(k, 'woods', ['heal', 'sword'])) throw new Error('not sent'); }
      h.trip.end = end; h.trip.back = S.day;
      const was = { wins: h.wins, n: h.n, gold: S.gold, gifts: S.gifts.length, mats: Object.values(S.mats).reduce((a, b) => a + b, 0) };
      act.buy('heal', 3); act.close(); act.open();
      for (let i = 0; i < 1800 && S.tales[0]?.day !== S.day; i++) step(0.05);
      return { was, now: { wins: h.wins, n: h.n, gifts: S.gifts.length, mats: Object.values(S.mats).reduce((a, b) => a + b, 0), rest: h.rest - S.day, trip: h.trip }, loot: shop.log.loot, gear: shop.log.gear, tale: S.tales[0], fallen: S.fallen.length };
    }, [end, sent.k]);
    assert(out.tale?.end === end && !out.now.trip, `${end}: the tale is told: ` + JSON.stringify(out));
    await page.waitForTimeout(700); // the big title fades in
    assert(await page.isVisible('#banner b'), 'the big title shows');
    await get(() => { const b = document.querySelector('#banner'); b.style.cssText = 'visibility: visible; animation: none'; }); // hold it for the picture
    await snap('hero_' + end, 0.35);
    await get(() => { document.querySelector('#banner').style.cssText = ''; });
    await get(() => { for (let i = 0; i < 80 && !__shop.ui.card; i++) __shop.step(0.05); });
    await snap(`hero_${end}_tale`);
    if (end === 'win') assert(out.loot >= 60 && out.now.wins === out.was.wins + 1 && out.now.mats >= out.was.mats + 5, 'a win pays: ' + JSON.stringify(out));
    if (end === 'hurt') assert(out.gear > 0 && out.now.rest === 2 && out.now.mats === out.was.mats + 1, 'hurt: ' + JSON.stringify(out));
    if (end === 'lost') assert(out.now.n === out.was.n + 1 && out.now.wins === 0 && out.fallen === 1 && !out.loot, 'lost: ' + JSON.stringify(out));
    await page.click('[data-k=closetale]');
  }
  // what they found is free to place, and free herbs make cheaper brews
  const gift = await get(() => {
    const { S, act, step, ui, heroes } = __shop;
    for (let i = 0; i < 9000 && ui.phase !== 'prep'; i++) { if (ui.card) act.closetale(); if (ui.phase === 'report') act.nextDay(); else step(0.05); }
    S.furniture = S.furniture.filter((f) => f.type === 'counter' || f.type === 'shelf');
    S.gifts = ['bear'];
    __shop.changed();
    const gold = S.gold;
    act.tab('build'); act.cat('decor');
    document.querySelector('[data-k=giftbear]').click();
    act.drop();
    return { paid: gold - S.gold, left: S.gifts.length, placed: S.furniture.some((f) => f.type === 'bear') };
  });
  assert.deepEqual(gift, { paid: 0, left: 0, placed: true });
  await get(() => { __shop.act.close(); document.querySelector('#heroes').click(); });
  await snap('hero_panel', 0);
  // nobody answers: the hero leaves when the doors close, and the day still ends
  const ignored = await get(() => {
    const { S, act, step, ui, shop } = __shop;
    __shop.heroes.heroOf('K').rest = 0;
    S.heroAsked = 0; act.buy('heal', 5); act.close(); act.open();
    let seen = false;
    for (let i = 0; i < 6000 && ui.phase !== 'report'; i++) { seen ||= !!shop.asker; step(0.05); }
    return { seen, phase: ui.phase, call: document.querySelector('#call').hidden };
  });
  assert.deepEqual(ignored, { seen: true, phase: 'report', call: true });
  await browser.close();
}

// Gather, make, show, sell and give away armor.
async function forge() {
  const { browser, page, snap } = await open();
  const get = (f, a) => page.evaluate(f, a);
  // a save from before the forge still loads
  await get(() => { __shop.act.buy('heal', 2); const k = 'magicShopSave_v1', o = JSON.parse(localStorage[k]); delete o.mats; delete o.craft; delete o.armory; delete o.staff.smith; localStorage[k] = JSON.stringify(o); });
  await page.reload(); await page.waitForFunction(() => window.__shop);
  assert.deepEqual(await get(() => { __shop.paused = true; const { S } = __shop; return [S.mats, S.craft, S.armory, S.staff.smith, document.querySelector('#loading') === null]; }), [{}, null, [], 0, true]);
  const ready = await get(() => {
    const { S, act, forge } = __shop, why = [];
    Object.assign(S, { fame: 950, gold: 9000, room: 1, music: false, floor: 'slate', wall: 'sea' });
    act.room();
    why.push(forge.whyNotMake('rootbound'));
    S.mats = { heartroot: 13, bark: 4, silk: 6, eyeball: 6, dscale: 10 };
    why.push(forge.whyNotMake('rootbound'));
    act.hire('smith');
    why.push(forge.whyNotMake('dragonscale'));
    act.buy('heal', 8); act.close(); document.querySelector('#forge').click();
    return why;
  });
  assert.deepEqual(ready, ['Needs more materials', 'Needs a blacksmith', null]);
  await snap('forge_panel', 0);
  await page.click('[data-k=makedragonscale]');
  const made = await get(() => {
    const { S, act, step, ui, shop } = __shop, out = { mats: { ...S.mats }, days: S.craft.done - S.day, busy: __shop.forge.whyNotMake('rootbound') };
    let clangs = 0; const old = shop.on.clang; shop.on.clang = () => { clangs++; old(); };
    for (let d = 0; d < 2; d++) { act.buy('heal', 5); act.close(); act.open(); for (let i = 0; i < 6000 && ui.phase !== 'report'; i++) { step(0.05); if (shop.asker) act.nothero(); } act.nextDay(); if (!d) out.early = !!ui.card; }
    shop.on.clang = old;
    return { ...out, clangs: clangs > 20, card: ui.card?.type, armory: S.armory };
  });
  assert.deepEqual(made, { mats: { heartroot: 9, bark: 4, silk: 6, eyeball: 6, dscale: 0 }, days: 2, busy: 'The blacksmith is busy', early: false, clangs: true, card: 'armor', armory: [{ id: 'dragonscale', fine: false }] });
  await snap('forge_done');
  await page.click('[data-k=suitshow]');
  const shown = await get(() => {
    const { S, act, charm, whyNot, room } = __shop, before = charm(), gold = S.gold, put = (x, z) => { const h = __shop.hold; Object.assign(h.rec, { x, z }); h.problem = whyNot(room(), S.furniture, h.rec); act.drop(); return h.problem; };
    const a = put(4, 4);
    S.armory.push({ id: 'rootbound', fine: true }, { id: 'watchrobe', fine: false });
    act.suit(0); act.suitshow(); const b = put(7, 4);
    act.suit(0); act.suitshow(); const c = put(10, 4.5);
    return { problems: [a, b, c], charm: charm() - before, paid: gold - S.gold, left: S.armory.length };
  });
  assert.deepEqual(shown, { problems: [null, null, null], charm: 145, paid: 0, left: 0 });
  await get(() => __shop.act.close());
  await snap('forge_shop', 0.55);
  // put the dragon set up for sale; the right price finds a buyer
  await get(() => { const { S, act } = __shop; act.suitrec(S.furniture.find((f) => f.type === 'dragonscale').id); });
  await page.click('[data-k=suitsale]');
  await snap('forge_sale');
  await page.click('[data-k=suitprice1]');
  await page.click('[data-k=closetale]');
  const sold = await get(() => {
    const { S, act, step, ui, shop } = __shop, rec = S.furniture.find((f) => f.type === 'dragonscale'), out = { price: rec.price };
    const day = (price) => {
      rec.price = price; act.buy('heal', 5); act.close(); act.open();
      shop.visits = [{ role: 'buyer', rec, at: 2 }];
      const gold = S.gold; let armor = 0;
      for (let i = 0; i < 6000 && ui.phase !== 'report'; i++) { if (shop.log) armor = shop.log.armor; step(0.05); }
      const line = document.querySelector('.sums').textContent.includes('Armor sold');
      act.nextDay(); return [armor, S.furniture.includes(rec), line];
    };
    out.dear = day(20000); out.fair = day(4000);
    return out;
  });
  assert.deepEqual(sold, { price: 5460, dear: [0, true, false], fair: [4000, false, true] });
  // a hero in armor does better, and it survives a reload
  const worn = await get(() => {
    const { S, act, heroes } = __shop, was = heroes.odds('K', 'peak', ['heal']);
    for (const k of 'KBM') heroes.heroOf(k).trip = null;
    act.suitrec(S.furniture.find((f) => f.type === 'watchrobe').id); act.suitwear('K');
    const now = heroes.odds('K', 'woods', []) - 38;
    act.suitrec(S.furniture.find((f) => f.type === 'rootbound').id); act.suitwear('K');
    return { now, then: heroes.odds('K', 'woods', []) - 38, back: S.armory.map((a) => a.id), fine: heroes.heroOf('K').armor.fine, left: S.furniture.filter((f) => ['watchrobe', 'rootbound'].includes(f.type)).length };
  });
  assert.deepEqual(worn, { now: 18, then: 12, back: ['watchrobe'], fine: true, left: 0 });
  await page.reload();
  await page.waitForFunction(() => window.__shop); await get(() => { __shop.paused = true; });
  assert(await get(() => __shop.S.heroes.K.armor.id === 'rootbound' && __shop.S.armory.length === 1 && __shop.S.staff.smith === 1), 'saved');
  await page.setViewportSize({ width: 390, height: 800 });
  await get(() => { __shop.act.close(); document.querySelector('#forge').click(); });
  assert(await get(() => [...document.querySelectorAll('#side button')].every((b) => b.getBoundingClientRect().right <= innerWidth) && document.querySelector('#panelBody').scrollWidth <= document.querySelector('#panelBody').clientWidth), 'fits a phone');
  await snap('forge_phone', 0);
  assert(await get(() => document.querySelector('#side').getBoundingClientRect().top >= document.querySelector('#till').getBoundingClientRect().bottom), 'buttons sit under the gold box');
  await browser.close();
}

// Blueprints: pick one, a torn half, the whole plan, then sell the weapon.
async function plans() {
  const { browser, page, snap } = await open();
  const get = (f, a) => page.evaluate(f, a);
  await get(() => {
    const { S, act, step, shop } = __shop;
    Object.assign(S, { fame: 950, gold: 9000, room: 1, music: false, stockroom: 1, storeDoor: 3, store: { heal: 20, greataxe: 9, sword: 9 } });
    delete S.plans; S.plans = {};
    __shop.changed();
    act.buy('frost', 1); act.buy('heal', 6);
    act.close(); act.open();
    for (let i = 0; i < 900 && !shop.asker; i++) step(0.05);
    act.meet(); act.where('crypt');
  });
  assert.equal(await get(() => __shop.stock('frost')), 0, 'no blueprint, no frost blade');
  const gold = await get(() => __shop.S.gold);
  await page.click('[data-k=seekfrost]'); await page.click('.gear .card');
  await snap('plan_card');
  await page.setViewportSize({ width: 390, height: 800 });
  await snap('plan_card_phone');
  assert(await get(() => { const c = document.querySelector('#taleCard'), r = document.querySelector('[data-k=sendhero]').getBoundingClientRect(); return c.scrollWidth <= c.clientWidth && r.bottom <= innerHeight; }), 'fits a phone');
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.click('[data-k=sendhero]');
  const k = await get(() => Object.keys(__shop.S.heroes).find((q) => __shop.S.heroes[q].trip));
  assert.deepEqual(await get((k) => { const { S, shop, heroes } = __shop; return [S.heroes[k].trip.plan, S.gold, shop.log.search, heroes.canSeek('frost', 'crypt'), heroes.canSeek('grave', 'crypt'), heroes.canSeek('ember', 'crypt')]; }, k), ['frost', gold - 150, 150, false, true, false]);
  const trip = (end) => get(([k, end]) => {
    const { S, act, step, ui, shop, heroes } = __shop;
    for (let i = 0; i < 9000 && ui.phase !== 'prep'; i++) { if (ui.card) act.closetale(); if (ui.phase === 'report') act.nextDay(); else step(0.05); }
    const h = heroes.heroOf(k); h.rest = 0;
    if (!h.trip && !heroes.sendOff(k, 'crypt', ['heal'], 'frost')) throw new Error('not sent');
    Object.assign(h.trip, { end, back: S.day });
    const mats = JSON.stringify(S.mats);
    act.buy('heal', 2); act.close(); act.open();
    for (let i = 0; i < 2400 && !ui.card; i++) step(0.05);
    return { plan: S.plans.frost, half: !!S.tales[0].half, mats: JSON.stringify(S.mats) === mats, text: document.querySelector('#taleCard').textContent.includes('now sell the Frost blade') };
  }, [k, end]);
  assert.deepEqual(await trip('hurt'), { plan: 1, half: true, mats: true, text: false });
  await snap('plan_half');
  await page.reload(); await ready(page);
  assert.deepEqual(await trip('win'), { plan: 2, half: false, mats: true, text: true });
  await snap('plan_found');
  const sell = await get(() => {
    const { S, act, step, ui, heroes } = __shop;
    for (let i = 0; i < 9000 && ui.phase !== 'prep'; i++) { if (ui.card) act.closetale(); if (ui.phase === 'report') act.nextDay(); else step(0.05); }
    const again = heroes.canSeek('frost', 'crypt');
    for (const id of Object.keys(__shop.data.PLANS)) S.plans[id] = 2;
    Object.assign(S, { fame: 2500, room: 2, gold: 30000, staff: { cashier: 0, stocker: 0, smith: 0 }, store: {}, floor: 'slate', wall: 'sea' });
    S.furniture = S.furniture.filter((f) => f.type === 'counter');
    __shop.changed();
    for (const t of ['bigrack', 'rack', 'shields', 'barrel']) {
      act.place(t);
      const h = __shop.hold, { w, d } = __shop.room();
      place: for (let z = 1; z < d; z += 0.5) for (let x = 1; x < w; x += 0.5) { Object.assign(h.rec, { x, z }); h.problem = __shop.whyNot(__shop.room(), S.furniture, h.rec); if (!h.problem) break place; }
      act.drop();
    }
    for (const id of Object.keys(__shop.data.PLANS)) act.buy(id, 2);
    act.close();
    return { again, stock: Object.keys(__shop.data.PLANS).map(__shop.stock) };
  });
  assert.deepEqual(sell, { again: false, stock: [2, 2, 2, 2, 2, 2] });
  await snap('plan_shop', 0.5);
  if (process.env.SHOTS) for (const id of await get(() => Object.keys(__shop.data.PLANS))) { const u = await get((id) => __shop.ui.thumbs[id], id); (await import('node:fs')).writeFileSync(`${process.env.SHOTS}/arm_${id}.png`, Buffer.from(u.split(',')[1], 'base64')); }
  const sold = await get(() => { const { S, act, step, ui, shop } = __shop; act.open(); const log = shop.log; for (let i = 0; i < 6000 && ui.phase !== 'report'; i++) { step(0.05); if (shop.asker) act.nothero(); } return Object.keys(log.sold).filter((id) => __shop.data.PLANS[id]).length; });
  assert(sold >= 2, 'customers buy them');
  await get(() => { __shop.act.nextDay(); __shop.act.close(); __shop.S.plans = { frost: 2, thorn: 1 }; document.querySelector('#heroes').click(); });
  await get(() => document.querySelector('.plans').scrollIntoView({ block: 'end' }));
  await snap('plan_panel', 0);
  await browser.close();
}

// The top tier: the Burning Deep and Magmaheart.
async function magma() {
  const { browser, page, snap } = await open();
  const get = (f, a) => page.evaluate(f, a);
  const gate = await get(() => {
    const { S, act, step, shop, heroes } = __shop;
    Object.assign(S, { fame: 1700, gold: 20750, room: 1, music: false, floor: 'slate', wall: 'sea', stockroom: 1, storeDoor: 3, plans: { frost: 2 }, store: { frost: 9, hero: 9, dragon: 9, life: 9 } });
    act.room();
    const early = heroes.sendOff('K', 'deep', ['hero']);
    S.fame = 1900;
    const gear = ['frost', 'dragon', 'life'], bare = heroes.odds('K', 'deep', gear), h = heroes.heroOf('K');
    h.armor = { id: 'dragonscale', fine: false }; const worn = heroes.odds('K', 'deep', gear);
    h.wins = 5; const famous = heroes.odds('K', 'deep', gear);
    act.buy('heal', 8); act.close(); act.open();
    for (let i = 0; i < 900 && !shop.asker; i++) step(0.05);
    act.meet(); act.where('deep');
    return { early, bare, worn, famous };
  });
  assert(!gate.early && gate.bare < 45 && gate.worn >= 50 && gate.famous >= 70, 'armor makes the Deep possible: ' + JSON.stringify(gate));
  await snap('deep_card');
  const won = await get(() => {
    const { S, act, step, ui, heroes } = __shop;
    act.closetale();
    if (!heroes.sendOff('K', 'deep', ['frost', 'dragon', 'life'])) throw new Error('not sent');
    const was = { ...S.mats }; Object.assign(heroes.heroOf('K').trip, { end: 'win', back: S.day });
    for (let i = 0; i < 9000 && ui.phase !== 'prep'; i++) { if (ui.card) act.closetale(); if (ui.phase === 'report') act.nextDay(); else step(0.05); }
    act.buy('heal', 5); act.close(); act.open();
    for (let i = 0; i < 2400 && !ui.card; i++) step(0.05);
    return [S.mats.hscale - (was.hscale ?? 0), S.mats.core - (was.core ?? 0)];
  });
  assert(won[0] >= 3 && won[0] <= 5 && won[1] >= 2 && won[1] <= 3, 'both materials come home: ' + won);
  await snap('deep_tale');
  const made = await get(() => {
    const { S, act, step, ui, charm, forge } = __shop;
    for (let i = 0; i < 9000 && ui.phase !== 'prep'; i++) { if (ui.card) act.closetale(); if (ui.phase === 'report') act.nextDay(); else step(0.05); }
    S.staff.smith = 1; S.mats = { hscale: 20, heartroot: 17, core: 11 };
    const short = forge.whyNotMake('magmaheart'); S.mats.core = 12;
    act.make('magmaheart'); S.day = S.craft.done - 1;
    act.buy('heal', 5); act.close(); act.open();
    for (let i = 0; i < 9000 && ui.phase !== 'prep'; i++) { if (ui.card) act.closetale(); if (ui.phase === 'report') act.nextDay(); else step(0.05); }
    const card = ui.card?.type, before = charm();
    act.suitshow(); Object.assign(__shop.hold.rec, { x: 6, z: 4.5 }); __shop.hold.problem = __shop.whyNot(__shop.room(), S.furniture, __shop.hold.rec); const spot = __shop.hold.problem; act.drop();
    const g = __shop.pieces.get(S.furniture.find((f) => f.type === 'magmaheart')), moves = []; g.traverse((o) => { if (o.userData.tick) moves.push(o); });
    const look = () => moves.map((o) => o.position.y.toFixed(3) + o.scale.y.toFixed(3)).join(); const a = look(); step(0.4); __shop.draw();
    return { short, left: Object.values(S.mats).join(), card, spot, charm: charm() - before, moving: moves.length > 15 && a !== look() };
  });
  assert.deepEqual(made, { short: 'Needs more materials', left: '0,0,0', card: 'armor', spot: null, charm: 120, moving: true });
  await get(() => __shop.act.close());
  await snap('magma_shop', 0.5);
  await get(() => { const { S, act } = __shop; S.mats = { hscale: 8, heartroot: 17, core: 5 }; document.querySelector('#forge').click(); document.querySelector('.suit:last-of-type').scrollIntoView({ block: 'end' }); });
  await snap('magma_panel', 0);
  await browser.close();
}

// Heroes walk in wearing what you gave them.
async function worn() {
  const { browser, page, snap } = await open();
  const get = (f, a) => page.evaluate(f, a);
  await get(() => { const { S, act } = __shop; Object.assign(S, { fame: 1900, gold: 20750, room: 1, music: false, floor: 'slate', wall: 'sea', stockroom: 1, storeDoor: 3, store: { hero: 9, life: 9 } }); act.room(); act.buy('heal', 6); });
  const plain = await get(() => __shop.ui.thumbs.heroK);
  // every set goes on every hero, moves with them, and is cleaned up again
  const fit = await get(() => {
    const { heroes, moving } = __shop, was = moving.size, out = [];
    for (const k of 'KBM') for (const id of Object.keys(__shop.data.ARMOR)) {
      heroes.heroOf(k).armor = { id, fine: false };
      const t = performance.now(), p = __shop.makeHero(__shop.scene, k), ms = performance.now() - t;
      let parts = 0, tris = 0, left = 0, bare = 0;
      p.obj.traverse((o) => { if (o.name === 'worn') { parts++; o.traverse((m) => { if (m.isMesh) tris += m.geometry.attributes.position.count / 3; }); } });
      const arm = p.obj.getObjectByName('lowerarmr').getObjectByName('worn'), at = () => { p.obj.updateMatrixWorld(true); return arm.matrixWorld.elements.slice(12, 15).join(); };
      const a = at(); p.play('Walking_A'); p.mixer.update(0.3); p.mixer.update(0.3); const moved = a !== at();
      __shop.undress(p.obj);
      p.obj.traverse((o) => { if (o.name === 'worn') left++; if (o.isSkinnedMesh && !o.visible) bare++; });
      p.obj.removeFromParent();
      out.push({ k, id, parts, moved, left, bare, ms: Math.round(ms), tris: Math.round(tris) });
    }
    for (const k of 'KBM') heroes.heroOf(k).armor = null;
    return { out, leak: moving.size - was };
  });
  assert(fit.leak === 0 && fit.out.every((f) => f.parts >= 7 && f.moved && !f.left && !f.bare), JSON.stringify(fit));
  console.log('suits:', fit.out.map((f) => `${f.k} ${f.id} ${f.ms}ms ${f.tris}`).join(', '));
  // give it from the card: you see them in it, and the pictures change
  const canvas = () => get(() => { const c = document.querySelector('canvas'); return [c.width, c.height]; }), size = await canvas();
  await get(() => { const { S, act } = __shop; act.close(); S.armory.push({ id: 'magmaheart', fine: true }); act.suit(0); });
  await page.click('[data-k=suitwearK]');
  assert(await page.isVisible('.reveal') && (await page.textContent('#taleCard')).includes('Masterwork Magmaheart'), 'you see them wearing it');
  assert.deepEqual(await canvas(), size);
  await snap('worn_reveal');
  await page.setViewportSize({ width: 390, height: 700 });
  assert(await get(() => { const r = document.querySelector('[data-k=closetale]').getBoundingClientRect(); return r.bottom <= innerHeight && r.right <= innerWidth; }), 'the reveal fits a phone');
  await snap('worn_phone');
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.click('[data-k=closetale]');
  assert(await get(() => __shop.ui.thumbs.heroK) !== plain, 'their picture wears it too');
  // they walk in wearing it, and change on the spot if you give them another
  const seen = await get(() => {
    const { act, step, shop, heroes } = __shop;
    for (const k of 'BM') heroes.heroOf(k).rest = 99;
    act.open(); for (let i = 0; i < 900 && !shop.asker; i++) step(0.05);
    let n = 0; shop.asker?.obj.traverse((o) => { if (o.name === 'worn') n++; });
    return { k: shop.asker?.hero, parts: n };
  });
  assert(seen.k === 'K' && seen.parts >= 8, JSON.stringify(seen));
  await get(() => __shop.draw()); await snap('worn_shop', 0.4);
  await get(() => __shop.act.meet()); await snap('worn_card'); await get(() => __shop.act.closetale());
  const swap = await get(() => {
    const { S, act, shop } = __shop, was = shop.asker.obj.getObjectByName('worn');
    S.armory.push({ id: 'dragonscale', fine: false }); act.suit(0); act.suitwear('K'); act.closetale();
    return [S.armory.map((a) => a.id).join(), was.parent === null, !!shop.asker.obj.getObjectByName('worn')];
  });
  assert.deepEqual(swap, ['magmaheart', true, true]);
  await get(() => __shop.draw()); await snap('worn_change', 0.4);
  // lost with the armor: the next hero comes in their own clothes
  const after = await get(() => {
    const { S, act, step, ui, heroes, moving, shop } = __shop;
    act.nothero(); heroes.sendOff('K', 'woods', ['hero']); Object.assign(heroes.heroOf('K').trip, { end: 'lost', back: S.day + 1 });
    for (let i = 0; i < 9000 && ui.phase !== 'report'; i++) { if (ui.card) act.closetale(); step(0.05); }
    const still = [...moving].filter((m) => { for (let o = m; o; o = o.parent) if (o.name === 'worn') return true; return false; }).length;
    act.nextDay(); act.buy('heal', 5); act.close(); act.open();
    for (let i = 0; i < 1800 && S.tales[0]?.day !== S.day; i++) step(0.05);
    return { still, end: S.tales[0]?.end, armor: heroes.heroOf('K').armor, pic: ui.thumbs.heroK };
  });
  assert(after.still === 0 && after.end === 'lost' && after.armor === null && after.pic === plain, JSON.stringify({ ...after, pic: after.pic === plain }));
  await browser.close();
}

// The rooms behind the shop: what an older save gets back, walking in, tapping things, heroes gathering.
async function back() {
  const { browser, page, snap } = await open();
  const get = (f, a) => page.evaluate(f, a);
  await get(() => {
    __shop.act.buy('heal', 2);
    const k = 'magicShopSave_v1', o = JSON.parse(localStorage[k]);
    delete o.pots; delete o.early; delete o.seenBack;
    Object.assign(o, { fame: 70, gold: 1000, music: false });
    o.furniture.push({ id: 90, type: 'cauldron', x: 2, z: 5, rot: 0 }, { id: 91, type: 'cauldron', x: 5, z: 5, rot: 0 }, { id: 92, type: 'forge', x: 8, z: 5, rot: 0 });
    localStorage[k] = JSON.stringify(o);
  });
  await page.reload(); await ready(page);
  assert.deepEqual(await get(() => { const { S, brewsLeft, forge } = __shop; return [S.gold, S.pots, S.furniture.length, brewsLeft(), !!forge.forgeOf(), S.refund]; }), [1410, 1, 2, 4, true, undefined], 'an old shop gets its gold back once and keeps what it had');
  await page.reload(); await ready(page);
  assert.equal(await get(() => __shop.S.gold), 1410, 'only once');

  await get(() => { const { S, act } = __shop; act.close(); S.early = {}; S.pots = 0; __shop.changed(); });
  await page.click('#back');
  const draw = (n = 60) => get((m) => { for (let i = 0; i < m; i++) { __shop.step(0.05); if (i % 6 === 0) __shop.draw(); } }, n);
  await draw();
  const plates = () => get(() => [...document.querySelectorAll('.spot:not([hidden])')].map((b) => b.textContent));
  assert.deepEqual(await plates(), ['Brew potions'], 'level 3 has the cauldron only');
  await snap('back_level3', 0);
  await page.click('#back');
  assert.equal(await get(() => __shop.ui.view + __shop.camera.position.x.toFixed(0).length), 'shop2', 'and back to the shop');

  await get(() => { const { S } = __shop; Object.assign(S, { fame: 1900, gold: 9000, room: 1, armory: [{ id: 'dragonscale', fine: false }] }); S.staff.smith = 1; S.heroes = {}; for (const k of ['K', 'M', 'B']) S.heroes[k] = { n: 0, wins: 3, rest: 0, trip: null }; S.heroes.M.armor = { id: 'watchrobe', fine: false }; __shop.act.room(); });
  assert.equal(await page.textContent('#back'), 'Back rooms, new!');
  await page.click('#back');
  await draw(10); await snap('back_opening', 0);
  await draw(120);
  const all = await plates();
  for (const t of ['Brew potions', 'Forge', 'Finished armor', 'Plan an adventure', 'Bram', 'Torva', 'Mira']) assert(all.includes(t), `${t} in ${all}`);
  await snap('back_all', 0);
  // tap the map on Dragon's Peak
  const tap = await get(() => { const { back, camera } = __shop, [x, z] = back.on(1130, 250), p = back.map.position.clone().set(300 + x, back.map.position.y + 0.02, z).project(camera); return [(p.x * 0.5 + 0.5) * innerWidth, (-p.y * 0.5 + 0.5) * innerHeight]; });
  await page.mouse.click(...tap);
  assert.deepEqual(await get(() => [__shop.ui.card?.type, __shop.ui.card?.place]), ['ask', 'peak'], 'the map opens the plan for the place you tap');
  await get(() => { const { S, act, ui } = __shop; act.closetale(); S.store = { hero: 2 }; act.plan('K'); act.where('deep'); act.mate('M'); act.bag('K'); act.pack('hero'); act.sendhero(); act.close(); });
  await draw(80);
  const gone = await plates();
  assert(!gone.includes('Bram') && !gone.includes('Mira') && gone.includes('Torva'), 'those on the road have left the table');
  assert(await get(() => { const { back } = __shop, [x, z] = back.on(1090, 690); return Math.hypot(back.pawns.K.position.x - x, back.pawns.K.position.z - z) < 0.3; }), 'and their pieces stand on the map');
  await get(() => __shop.go('back', 'war')); await draw(5); await snap('back_war', 0);
  // the brew page walks you there and back again
  await page.click('#back');
  await page.click('#dock [data-arg=brew]');
  assert.equal(await get(() => __shop.ui.view), 'back');
  await draw(5); await snap('back_brew', 0);
  await page.click('[data-act=close]');
  assert.equal(await get(() => __shop.ui.view), 'shop');
  // a hero who asks is noticed, then waits in the war room
  const went = await get(() => {
    const { S, act, step, shop, ui } = __shop; S.heroes = {}; S.heroAsked = 0; act.buy('heal', 8); act.close(); act.open();
    for (let i = 0; i < 1400 && !shop.waiting; i++) step(0.05);
    const k = shop.waiting; for (let i = 0; i < 240; i++) step(0.05);
    return [!!k, document.querySelector('#call').textContent, document.querySelector('#call').hidden, shop.people.some((p) => p.hero === k)];
  });
  assert(went[0] && went[1].endsWith('waits in the war room') && !went[2] && !went[3], 'asker: ' + went);
  await page.click('#call');
  assert.deepEqual(await get(() => [__shop.ui.view, __shop.ui.card?.type, __shop.ui.card?.k === __shop.shop.waiting]), ['back', 'ask', true]);
  await browser.close();
  const ph = await open({ width: 390, height: 800 }, true, fromDisk);
  await ph.page.evaluate(() => { Object.assign(__shop.S, { fame: 1900, gold: 900 }); __shop.act.close(); __shop.changed(); });
  await ph.page.tap('#back');
  await ph.page.evaluate(() => { for (let i = 0; i < 80; i++) { __shop.step(0.05); if (i % 8 === 0) __shop.draw(); } });
  await ph.snap('back_phone', 0);
  assert(await ph.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#side button:not([hidden])')].every((b) => b.getBoundingClientRect().right <= innerWidth)), 'the buttons fit a phone');
  await ph.browser.close();
}

// Teams, one thing of each kind in a bag, and a shop that notices who walks in.
async function team() {
  const { browser, page, snap } = await open();
  const get = (f, a) => page.evaluate(f, a);
  const start = await get(() => {
    const { S, act, shop, step, heroes, data } = __shop;
    Object.assign(S, { fame: 1900, gold: 20000, room: 2, music: false, stockroom: 3, store: { dagger: 3, sword: 3, bow: 2, round: 3, crest: 2, heal: 4, book: 2 } });
    __shop.changed(); act.close();
    const no = { twoBlades: heroes.sendOff('K', 'woods', ['dagger', 'sword']), bowToo: heroes.sendOff('K', 'woods', ['sword', 'bow']), potionAndBook: heroes.sendOff('K', 'woods', ['heal', 'book']),
      early: data.HEROES.K.level === 5 && data.HEROES.M.level > 5 && data.HEROES.B.level > data.HEROES.M.level ? false : 'levels', tooMany: heroes.sendOff('K', 'woods', ['bow'], null, { B: ['bow'], M: ['bow'] }), self: heroes.sendOff('K', 'woods', ['bow'], null, { K: [] }) };
    const solo = heroes.odds('K', 'peak', ['sword', 'round', 'heal']), duo = heroes.odds('K', 'peak', ['sword', 'round', 'heal'], { B: ['sword', 'round', 'heal'] });
    act.buy('heal', 5); act.open();
    shop.visits = [{ k: 'M', role: 'ask', at: 0.1 }];
    for (let i = 0; i < 700 && !shop.asker; i++) step(0.05);
    act.tab('heroes');
    return { no, solo, duo, asker: shop.asker?.hero };
  });
  assert(Object.values(start.no).every((v) => v === false), 'one of each kind, and only what you own: ' + JSON.stringify(start.no));
  assert(start.duo >= Math.max(start.solo, 3) + 5, 'a partner helps: ' + JSON.stringify(start));
  assert.equal(start.asker, 'M');
  await snap('team_panel', 0.2);
  await page.click('[data-k=planK]');
  await page.click('[data-k=packdagger]');
  await page.click('[data-k=packsword]');
  assert.deepEqual(await get(() => __shop.ui.card.gear), ['sword'], 'a new blade takes the old one’s place');
  await page.click('[data-k=packround]');
  await page.click('[data-k=packheal]');
  await page.click('[data-k=mateB]');
  await page.click('[data-k=packbow]');
  await page.click('[data-k=mateM]'); // the third one joins too, though they were asking for themselves
  await page.click('[data-k=packbook]');
  await snap('team_card');
  await page.setViewportSize({ width: 390, height: 800 });
  assert.deepEqual(await get(() => { const e = document.querySelector('#taleCard'), R = e.getBoundingClientRect().right; return e.scrollWidth <= e.clientWidth + 1 ? '' : [...e.querySelectorAll('*')].filter((x) => x.getBoundingClientRect().right > R - 8).map((x) => x.className + ' ' + x.textContent.slice(0, 30)).slice(0, 6).join(' | '); }), '', 'fits a phone');
  await get(() => { document.querySelector('[data-k=mateM]').scrollIntoView({ block: 'center' }); });
  await snap('team_phone');
  await page.setViewportSize({ width: 1280, height: 760 });
  await page.click('[data-k=sendhero]');
  const off = await get(() => { const { S, shop, step } = __shop, out = { trips: ['K', 'B', 'M'].map((k) => S.heroes[k].trip?.place), team: S.heroes.K.trip.team, asking: +!!shop.asker, bow: S.store.bow };
    for (let i = 0; i < 500 && shop.people.some((p) => p.hero); i++) step(0.05); return { ...out, still: shop.people.filter((p) => p.hero).length }; });
  assert(off.trips.every((t) => t === 'woods') && off.team.sort().join() === 'B,M' && !off.asking && !off.still, 'all three leave: ' + JSON.stringify(off));
  await page.reload();
  await ready(page);
  // home together: a win pays once and carries more; a loss costs one of them
  for (const end of ['win', 'lost']) {
    const out = await get((end) => {
      const { S, act, step, shop, ui, heroes } = __shop, H = heroes.heroOf;
      for (let i = 0; i < 9000 && ui.phase !== 'prep'; i++) { if (ui.card) act.closetale(); if (ui.phase === 'report') act.nextDay(); else step(0.05); }
      if (end === 'lost') { for (const k of ['K', 'B', 'M']) { H(k).rest = 0; H(k).wins = 7; } S.store = { sword: 2, heal: 2, round: 2 }; if (!heroes.sendOff('K', 'woods', ['sword'], null, { B: ['sword'] })) throw new Error('not sent'); }
      Object.assign(H('K').trip, { end, faller: 'B' }); for (const k of ['K', 'B', 'M']) if (H(k).trip) H(k).trip.back = S.day;
      const wins = ['K', 'B', 'M'].map((k) => H(k).wins), n = H('B').n; let roots = S.mats.heartroot ?? 0;
      act.close(); act.buy('heal', 6); act.open(); shop.visits = shop.visits.filter((v) => v.role !== 'ask');
      for (let i = 0; i < 1800 && S.tales[0]?.day !== S.day; i++) step(0.05);
      return { tale: S.tales[0], wins, now: ['K', 'B', 'M'].map((k) => H(k).wins), roots: (S.mats.heartroot ?? 0) - roots, trips: ['K', 'B', 'M'].filter((k) => H(k).trip).length, fell: H('B').n - n, rest: H('K').rest - S.day, here: shop.people.filter((p) => p.hero).length };
    }, end);
    assert(out.tale?.end === end && !out.trips, JSON.stringify(out));
    if (end === 'win') assert(out.here === 3 && out.roots >= 6 && out.now.every((w, i) => w === out.wins[i] + 1), 'everyone wins: ' + JSON.stringify(out));
    else assert(out.here === 1 && out.fell === 1 && out.rest === 2 && out.now[0] === 7, 'one falls: ' + JSON.stringify(out));
    await get(() => { for (let i = 0; i < 90 && !__shop.ui.card; i++) __shop.step(0.05); });
    await snap(`team_${end}`);
    await page.click('[data-k=closetale]');
  }
  // a legend turns every head, a newcomer only a few, and then everybody gets on with their day
  const heads = await get(() => {
    const { S, act, step, shop, ui, heroes } = __shop, out = {};
    for (const [name, wins] of [['new', 0], ['legend', 8]]) {
      for (let i = 0; i < 9000 && ui.phase !== 'prep'; i++) { if (ui.card) act.closetale(); if (ui.phase === 'report') act.nextDay(); else step(0.05); }
      for (const k of ['K', 'B', 'M']) Object.assign(heroes.heroOf(k), { trip: null, rest: 99 });
      Object.assign(heroes.heroOf('K'), { wins, rest: 0, armor: null });
      act.close(); act.buy('heal', 10); act.open(); shop.visits = [];
      for (let i = 0; i < 6; i++) { // a full shop, busy looking round
        shop.arrive();
        const p = shop.people.at(-1);
        Object.assign(p, { state: 'sigh', wait: 20, path: [], spot: null, goalFace: 0 });
        p.pos.set(2.4 + (i % 3) * 1.5, 0, 4 + Math.floor(i / 3) * 1.5);
      }
      shop.next = 99;
      const crowd = 6;
      shop.heroVisit({ k: 'K', role: 'ask' });
      const hero = shop.people.at(-1);
      for (let i = 0; i < 400 && !hero.seen; i++) step(0.05);
      out[name] = { crowd, stare: shop.people.filter((p) => p.gawk > 0).length };
      for (let i = 0; i < 12; i++) step(0.05);
      if (wins) break;
      for (let i = 0; i < 80; i++) step(0.05);
      out[name].after = shop.people.filter((p) => p.gawk > 0).length;
    }
    return out;
  });
  await snap('team_legend', 0.2);
  assert(heads.new.stare === 1 && heads.new.after === 0 && heads.legend.stare === 6, 'heads turn: ' + JSON.stringify(heads));
  const over = await get(() => { const { ui, step, act } = __shop; for (let i = 0; i < 6000 && ui.phase !== 'report'; i++) step(0.05); return ui.phase; });
  assert.equal(over, 'report', 'the day still ends');
  await browser.close();
}

const all = { back, team, worn, magma, plans, forge, heroes, player, phone, staff, brewing, decor, music, robot }, only = process.argv.slice(2);
const runs = await Promise.allSettled(Object.keys(all).filter((k) => !only.length || only.includes(k)).map((k) => all[k]()));
const bad = runs.filter((r) => r.status === 'rejected').map((r) => r.reason);
bad.forEach((e) => console.error(e));
assert.deepEqual(errors, []);
if (bad.length) process.exit(1);
console.log('ok');
process.exit(0);
