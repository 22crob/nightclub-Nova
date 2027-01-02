// Opens the built page from disk and plays it: once by clicking like a player,
// once with a simple robot shopkeeper over many days to check the balance.
// SHOTS=dir saves screenshots, SCALE=2 makes them sharp, DAYS=n sets the robot's run.
import { createRequire } from 'node:module';
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const shots = process.env.SHOTS, url = 'file://' + fileURLToPath(new URL('../dist/index.html', import.meta.url));
const errors = [];
async function open(size = { width: 1280, height: 760 }, hasTouch = false) {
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
  await snap('start', 0);
  const g0 = await get(() => __shop.S.gold);
  await page.click('[data-k=buyheal5]');
  await page.click('[data-k=buyale1]');
  assert.equal(await get(() => __shop.S.gold), g0 - 5 * 8 - 5 + 10, 'buying stock costs gold, and the first goal pays 10');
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
  const { browser, page, snap } = await open({ width: 390, height: 800 }, true);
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
  await browser.close();
}

// Keeps shelves full, buys displays, decorations and upgrades when it can afford them.
async function robot() {
  const { browser, page, snap } = await open();
  const days = Number(process.env.DAYS ?? 12), book = [];
  for (let n = 0; n < days; n++) {
    book.push(await page.evaluate(() => {
      const { S, act, step, ui, whyNot, room, level, data, shop } = __shop;
      const put = (type) => {
        const { w, d } = room();
        act.place(type);
        const h = __shop.hold;
        const ok = (x, z, rot) => !whyNot(room(), S.furniture, { ...h.rec, x, z, rot });
        for (const rot of [0, 1, 3]) for (let z = 0.5; z < d; z += 0.5) for (let x = 0.5; x < w; x += 0.5) {
          if (rot === 0 && z > 1 && z < 3) continue;
          if (ok(x, z, rot)) { Object.assign(h.rec, { x, z, rot }); h.problem = null; act.drop(); return true; }
        }
        act.cancel();
        return false;
      };
      const fill = () => {
        const ids = Object.keys(data.ITEMS).filter((i) => data.ITEMS[i].level <= level()).reverse();
        for (let r = 0; r < 14; r++) for (const i of ids) if (S.gold > data.ITEMS[i].cost + 5) act.buy(i, 1);
      };
      fill();
      const cats = S.furniture.map((f) => data.FURNITURE[f.type].cat);
      const buys = Object.entries(data.FURNITURE).filter(([, f]) => !f.fixed && f.level <= level());
      for (const [k, f] of buys) if (f.cat && !cats.includes(f.cat) && S.gold > f.cost * 1.6 && put(k)) { fill(); }
      for (const [k, f] of buys) if (f.charm && S.gold > f.cost * 3 && S.furniture.filter((q) => q.type === k).length < 1) put(k);
      if (data.ROOMS[S.room + 1] && S.gold > data.ROOMS[S.room + 1].cost * 1.3) act.room();
      if (S.till < 3 && S.gold > data.TILL.costs[S.till] * 1.5) act.till();
      if (S.sign < 3 && S.gold > data.SIGN.costs[S.sign] * 1.5) act.sign();
      for (const [k, f] of buys) if (f.cat && S.gold > f.cost * 4 && S.furniture.filter((q) => q.type === k).length < 1 + S.room) put(k);
      fill();
      act.open();
      const log = shop.log;
      let late = 0;
      for (let i = 0; i < 3000 && ui.phase !== 'report'; i++) { step(0.08); if (ui.phase === 'closing') late += 0.08; }
      const out = { day: S.day - 1, phase: ui.phase, lv: level(), gold: S.gold, profit: S.history.at(-1)?.profit, in: log.visitors, sold: Object.values(log.sold).reduce((a, b) => a + b, 0), lost: Object.values(log.lost).join('/'), room: S.room, pieces: S.furniture.length, late: Math.round(late) };
      act.nextDay();
      return out;
    }));
    assert.equal(book.at(-1).phase, 'report', 'every day should finish: ' + JSON.stringify(book.at(-1)));
  }
  console.table(book);
  assert(book.at(-1).lv >= 3, 'the shop should grow');
  assert(book.slice(3).every((b) => b.profit > 0), 'a sensible shop should make money');
  await page.evaluate(() => { __shop.act.close(); __shop.act.open(); for (let i = 0; i < 1100; i++) __shop.step(0.05); });
  await snap('grown', 0.95);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForFunction(() => document.querySelector('canvas').clientWidth === 390);
  await snap('phone', 0.3);
  await page.evaluate(() => __shop.act.tab('stock'));
  await snap('phone_stock');
  await browser.close();
}

const runs = await Promise.allSettled([player(), phone(), robot()]);
const bad = runs.filter((r) => r.status === 'rejected').map((r) => r.reason);
bad.forEach((e) => console.error(e));
assert.deepEqual(errors, []);
if (bad.length) process.exit(1);
console.log('ok');
process.exit(0);
