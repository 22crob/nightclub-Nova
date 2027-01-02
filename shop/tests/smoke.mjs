// Opens the built page from disk, fast-forwards the shop and checks it trades.
import { createRequire } from 'node:module';
import assert from 'node:assert';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const shots = process.env.SHOTS;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: Number(process.env.SCALE ?? 1) });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto('file://' + fileURLToPath(new URL('../dist/index.html', import.meta.url)));
await page.waitForFunction(() => window.__shop, null, { timeout: 120000 });
await page.evaluate(() => { window.__shop.paused = true; });

const snap = async (name) => {
  if (!shots) return;
  await page.evaluate(() => { for (let i = 0; i < 3; i++) window.__shop.draw(); });
  await page.screenshot({ path: `${shots}/${name}.png`, timeout: 120000 });
};
await snap('night');

// Ten minutes of trading: sales keep coming and nobody gets stuck.
const r = await page.evaluate(() => {
  const { shop, step } = window.__shop;
  const seen = new Map(), stuck = [];
  for (let i = 0; i < 12000; i++) {
    step(0.05);
    for (const p of shop.people) {
      seen.set(p, (seen.get(p) ?? 0) + 0.05);
      if (seen.get(p) > 120 && !stuck.includes(p)) stuck.push(p);
    }
  }
  return { gold: shop.gold, sold: shop.sold, stuck: stuck.map((p) => [p.state, p.pos.x, p.pos.z]), calls: window.__shop.renderer.info.render.calls };
});
console.log(r);
assert(r.sold > 40, 'the shop should keep selling');
assert.deepEqual(r.stuck, [], 'nobody should get stuck');

// Stop at a moment when someone is talking at the counter.
await page.evaluate(() => {
  const { shop, step } = window.__shop;
  for (let i = 0; i < 4000 && !shop.people.some((p) => p.state === 'pay' && p.wait < 2.8 && p.wait > 2.4); i++) step(0.05);
});
if (shots) {
  await snap('counter_wide');
  const cam = (p, q) => page.evaluate(([a, b]) => { window.__shop.controls.target.set(...b); window.__shop.camera.position.set(...a); }, [p, q]);
  await cam([0.5, 4.2, 6.5], [4.6, 1.6, -2.5]); await snap('counter');
  await cam([3, 6, 7], [-4, 1.3, -2.5]); await snap('weapons');
  await cam([15, 14.5, 19], [-0.3, 1, -0.3]);
  await page.click('#time'); await snap('day');
  // a close look at someone carrying what they bought
  for (const n of [1, 2]) {
    await page.evaluate(() => {
      const { shop, step, camera, controls } = window.__shop;
      const ok = (p) => p.state === 'leave' && p.pos.x > -5 && p.pos.x < 3 && p.pos.z > 0;
      for (let i = 0; i < 300; i++) step(0.05);
      for (let i = 0; i < 4000 && !shop.people.some(ok); i++) step(0.05);
      const { pos } = shop.people.find(ok);
      controls.target.set(pos.x, 1.3, pos.z);
      camera.position.set(pos.x - 5, 3.4, pos.z + 5.5);
    });
    await snap(`close${n}`);
  }
  await cam([-15, 12, -17], [0, 1, 0]); await snap('behind');
  await page.click('#time');
  await cam([15, 14.5, 19], [-0.3, 1, -0.3]);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.waitForFunction(() => document.querySelector('canvas').clientWidth === 390); await snap('phone');
}
assert.deepEqual(errors, []);
await browser.close();
console.log('ok');
