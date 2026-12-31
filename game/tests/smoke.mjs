// Smoke test: opens the built game (dist/index.html, straight from disk like
// a player double-clicking it) in headless Chromium and plays through the
// core loop. Run with `npm test` (builds first).
import { chromium, devices } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const gameUrl = pathToFileURL(path.join(root, 'dist', 'index.html')).href;
const shotDir = path.join(root, 'test-results');
fs.mkdirSync(shotDir, { recursive: true });

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures++;
}

// Some machines come with a Chromium of their own instead of the one this
// Playwright version downloads.
const ownChromium = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(!fs.existsSync(chromium.executablePath()) && fs.existsSync(ownChromium) ? { executablePath: ownChromium } : {});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

// Screen position of a tile's centre, for clicking on it.
const tileXY = (gx, gy) => page.evaluate(([gx, gy]) => {
  const s = window.__clubNova.scene.getScene('club');
  const { sx, sy } = s.gridToScreen(gx, gy);
  return { x: s.world.x + sx * s.world.scaleX, y: s.world.y + sy * s.world.scaleY };
}, [gx, gy]);
const state = () => page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  return {
    cash: s.cash, fans: s.fans, placed: s.placedCount(), patrons: s.patrons.length,
    textures: ['bar_0', 'bar_90', 'bar_180', 'bar_270', 'dj_club_0', 'dj_wood_90', 'dj_ice_270', 'patron_0', 'patron_4']
      .filter((k) => !s.textures.exists(k)),
  };
});
const clickTile = async (gx, gy, button = 'left') => {
  const { x, y } = await tileXY(gx, gy);
  await page.mouse.move(x, y);
  await page.mouse.move(x + 1, y);
  await page.mouse.click(x, y, { button });
  await page.waitForTimeout(150);
};
// The level-up menu would cover the buttons the checks click, so it stays
// shut here; it's checked on its own further down. Goals still tick off but
// pay nothing, so the cash checks stay exact (goals are checked on their own).
const waitForScene = async () => {
  await page.waitForFunction(() => {
    const s = window.__clubNova && window.__clubNova.scene.getScene('club');
    return s && s.world && s.sys.settings.status >= 5; // RUNNING
  });
  await page.evaluate(() => {
    const s = window.__clubNova.scene.getScene('club');
    s.showLevelUp = () => {};
    s.completeGoal = (goal) => { s.goalsDone.push(goal.id); };
    // A club without a name asks for one first (checked on its own below).
    if (!s.clubName) s.setClubName('Test Club');
    document.getElementById('namePrompt')?.classList.remove('open');
    // The daily gift would pay cash and cover the buttons (checked on its own below).
    s.showDaily = () => false;
    document.getElementById('dailyBox')?.classList.remove('open');
    // The How to play guide would cover the top of the screen (checked on its own below).
    s.tutorial = { step: 99, done: true };
    s.showTutorialStep();
    // So would the one-time tips (checked on their own below).
    s.tickHints = () => {};
    // Nor should a proposal or a conga line start by itself (checked on their own below).
    s.maybeStartLife = () => {};
    s.regularDropIn = () => null;
    s.regularLeaves = () => {};
    // Guests are the fully drawn look, so every check can make them dance
    // and sit (a look missing a move is checked on its own below).
    s.guestLooks = ['suit01'];
  });
};

// Fresh start. A new club is asked for its name first; it goes up on the
// neon sign outside and is saved.
await page.goto(gameUrl);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForFunction(() => { const s = window.__clubNova && window.__clubNova.scene.getScene('club'); return s && s.world && s.sys.settings.status >= 5; });
const naming = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = { asked: document.getElementById('namePrompt').classList.contains('open'), noSignYet: !s.clubSign };
  document.getElementById('clubNameInput').value = '  The   Velvet Room  ';
  document.getElementById('clubNameOk').click();
  out.name = s.clubName;
  out.closed = !document.getElementById('namePrompt').classList.contains('open');
  out.sign = !!(s.clubSign && s.clubSign.visible && s.textures.exists('clubSign_on'));
  out.saved = JSON.parse(localStorage.getItem('clubNovaSave_v2')).clubName;
  return out;
});
check('a new club asks for its name and puts it up on a neon sign outside', naming.asked && naming.noSignYet && naming.name === 'The Velvet Room' && naming.closed && naming.sign && naming.saved === 'The Velvet Room', JSON.stringify(naming));
await page.reload();
await page.waitForFunction(() => { const s = window.__clubNova && window.__clubNova.scene.getScene('club'); return s && s.world && s.sys.settings.status >= 5; });
const renamed = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = { kept: s.clubName === 'The Velvet Room', notAsked: !document.getElementById('namePrompt').classList.contains('open') };
  out.signNotClickable = !s.clubSign.input || !s.clubSign.input.enabled;
  document.getElementById('renameButton').click();
  out.cancelShown = getComputedStyle(document.getElementById('clubNameCancel')).display !== 'none';
  document.getElementById('clubNameInput').value = 'Club Nova';
  document.getElementById('clubNameOk').click();
  out.name = s.clubName;
  return out;
});
check('the name is kept on reload; the club is renamed from the pencil in the profile, not by clicking the sign', renamed.kept && renamed.notAsked && renamed.signNotClickable && renamed.cancelShown && renamed.name === 'Club Nova', JSON.stringify(renamed));
await page.evaluate(() => localStorage.clear());
await page.reload();
await waitForScene();

const heldAtStart = await page.evaluate(() => window.__clubNova.scene.getScene('club').selectedProp);
check('you start with nothing in hand, just the cursor', heldAtStart === null, String(heldAtStart));
let st = await state();
const opening = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const booth = s.clubBooth();
  const units = s.hireableRecords().filter((rec) => rec.type === 'woodBar');
  const bar = units.find((rec) => rec.staff);
  const floor = Object.keys(s.placed).filter((k) => s.placed[k].type === 'basicFloor').sort();
  const table = Object.values(s.placed).find((r) => r.type === 'standingTable');
  return { table: table && table.anchor.join(','), floor: floor.join(' '), dancing: s.isDanceFloorTile(2, 6), type: booth && booth.type, anchor: booth && booth.anchor.join(','), dj: !!(booth && booth.staff), music: s.musicPlaying(), size: s.gridW === s.gridH ? s.gridW : -1, bar: units.map((r) => r.anchor.join(',')).sort().join(' '), bartender: !!bar, staffed: units.filter((r) => r.staff).length, worked: units.every((r) => s.isWorked(r)), boothTiles: booth && booth.tiles.length, djOnTile: !!booth && (() => { const p = s.gridToScreen(0, 5.5); return Math.abs(booth.staff.container.x - p.sx) < 1 && Math.abs(booth.staff.container.y - p.sy) < 1 && booth.tiles.filter((t) => t.back).length === 2; })() };
});
check('starts with $700, a 10x10 room, a 2-tile DJ booth, a 3x3 dance floor, one bar with a bartender and a standing table with two stools in the corner', st.cash === 700 && st.placed === 14 && opening.boothTiles === 4 && opening.djOnTile && opening.floor === '2,5 2,6 2,7 3,5 3,6 3,7 4,5 4,6 4,7' && opening.dancing && opening.size === 10 && opening.bar === '6,0' && opening.bartender && opening.staffed === 1 && opening.worked && opening.table === '9,0', `cash ${st.cash}, placed ${st.placed}, ${JSON.stringify(opening)}`);
check('every club opens with a Wood Booth and a DJ playing', opening.type === 'woodBooth' && opening.anchor === '1,5' && opening.dj && opening.music, JSON.stringify(opening));

// The checks below were written for the old opening (a 16x16 room with just
// the DJ booth, saved at 6,0 against the wall, from before the DJ had
// their own tiles: loading moves it out to 6,1).
await page.evaluate(() => {
  window.__clubNova.scene.getScene('club').restarting = true; // don't save over it on the way out
  localStorage.setItem('clubNovaSave_v2', JSON.stringify({
    cash: 700, fans: 0, gridSize: 16, placed: [{ type: 'woodBooth', facing: 0, anchor: [6, 0], staff: true }], wallpaper: {}, floorPaint: {},
  }));
});
await page.reload();
await waitForScene();
check('all sprites loaded', st.textures.length === 0, st.textures.join(', ') || 'none missing');

// Tips are paused while the checks below compare exact cash amounts.
await page.evaluate(() => { const s = window.__clubNova.scene.getScene('club'); s.collectPatronTip = () => {}; s.chargeCover = () => {}; });

// The dock along the bottom: Build, Staff, Club, Inventory and VIP, each
// labelled. Build opens a row of drawn categories (NEW first, floors and
// dance floors together) and OK closes it; Club's keys are Edit and Expand.
const tabs = await page.$$eval('.dockTab', (els) => els.map((e) => `${e.dataset.tipName}=${e.querySelector('.navLabel').textContent}`));
await page.click('#navBuild');
const visibleKeys = () => page.$$eval('.storeTab', (els) => els.filter((e) => e.offsetParent).map((e) => e.dataset.tipName));
const storeTabs = await visibleKeys();
await page.click('#navClub');
const clubKeys = await visibleKeys();
await page.click('#navBuild');
// The starting view stays at the smaller look (the owner found a closer
// start, October 2026, undid the smaller guests): never zoomed in past 1.35.
const startZoom = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const keep = { x: s.world.x, y: s.world.y, z: s.world.scaleX };
  s.centerView();
  const z = s.world.scaleX;
  s.world.setScale(keep.z); s.world.x = keep.x; s.world.y = keep.y;
  return +z.toFixed(2);
});
check('the starting view is not zoomed in past 1.35, so guests and furniture keep the smaller look', startZoom <= 1.35, `${startZoom}`);

// Dialogs, the Goals panel, the guest card and the guide share the top and
// bottom's look: a chrome frame with a teal glow round a glossy blue panel.
const ncLook = await page.evaluate(() => {
  const out = {};
  for (const sel of ['#clearConfirm .summaryCard', '#levelUp .levelCard', '#infoCard', '#goals', '#tutorialBox', '#goalTab']) {
    const el = document.querySelector(sel); if (!el) { out[sel] = false; continue; }
    const cs = getComputedStyle(el);
    out[sel] = /gradient/.test(cs.backgroundImage) && /82, 214, 230/.test(cs.boxShadow);
  }
  // No silver anywhere (the owner's ask, November 2026): no chrome-white in the frames and buttons.
  const silver = /242, 244, 247|196, 201, 208|211, 215, 221/;
  out.noSilver = ['#hudStats .statButton', '#boostButton', '#goalTab', '#infoCard', '#levelUp .levelCard', '.meterCap', '#hudProfile .toolButton']
    .every((sel) => { const el = document.querySelector(sel); return el && !silver.test(getComputedStyle(el).backgroundImage); });
  const bp = document.getElementById('bigPopup'); const keep = bp.dataset.theme; bp.dataset.theme = 'boost';
  out.boostColour = /255, 122, 230/.test(getComputedStyle(bp.querySelector('.bpTitle')).backgroundImage); // pink, not plain silver
  if (keep === undefined) delete bp.dataset.theme; else bp.dataset.theme = keep;
  return out;
});
check('dialogs, the Goals tab and panel, the guest card and the guide have the chrome frame and teal glow; the Bass Boost popup is in colour; no silver', Object.values(ncLook).every(Boolean), JSON.stringify(ncLook));
check('the dock is Build, Staff, Edit, Inventory, VIP (labelled); Build has NEW and 6 categories; Edit has Edit and Expand', tabs.join() === 'Build=Build,Staff=Staff,Edit=Edit,Inventory=Inventory,VIP Celebrities=VIP' && storeTabs.join() === 'New,Bars,Seating,Floors,Wallpaper,Decorations,DJ Booths' && clubKeys.join() === 'Edit,Expand', `${tabs.join(' / ')} | ${storeTabs.join(' / ')} | ${clubKeys.join(' / ')}`);
check('bar shows its real sprite icon', await page.locator('.propButton .icon').first().evaluate((el) => el.style.backgroundImage.includes('data:image/png')));
// Floors: dance floors and regular floors in one category, the tip says which.
await page.click('.storeTab[data-tip-name="Floors"]');
const floorTips = await page.$$eval('#shopItems .propSlot', (els) => els.map((e) => e.dataset.tipText));
check('dance floors and regular floors share one category, and the tip says which', floorTips.some((t) => /^Dance floor/.test(t)) && floorTips.some((t) => /^Regular floor/.test(t)) && floorTips.every((t) => /Luxury: \d+/.test(t)), floorTips.length + ' floors');
// Floors are listed in the order they unlock (LEVEL_PLAN.md): a mix of
// regular and dance floors spread over levels 1-59.
const floorOrder = await page.$$eval('#shopItems .propSlot', (els) => els.map((e) => /^Dance/.test(e.dataset.tipText) ? 'D' : 'R').join(''));
check('regular and dance floors unlock mixed together, in the order of the level plan', floorOrder === 'RDDRDRDDRDRDRDRDDRDRDDRRDDDRRDDRDRDRDRDRD', floorOrder);
// Clicking a card picks the item up; clicking it again puts it down.
await page.click('.storeTab[data-tip-name="Seating"]');
await page.locator('.propSlot').first().click();
const picked = await page.evaluate(() => ({ held: window.__clubNova.scene.getScene('club').selectedProp, glow: !!document.querySelector('.propButton.selected') }));
await page.locator('.propSlot').first().click();
const closed = await page.evaluate(() => ({ held: window.__clubNova.scene.getScene('club').selectedProp }));
check('clicking a shop card picks the item up, clicking again puts it down', picked.held === 'woodStool' && picked.glow && !closed.held, JSON.stringify({ picked, closed }));
await page.click('#storeOk');
// Expand: a card for each open edge, each adding one row of floor. Hovering
// or clicking one shows the new row in green; a double-click buys it.
await page.evaluate(() => window.__clubNova.scene.getScene('club').setDockTab('expand'));
const expandCard = await page.evaluate(() => {
  const slots = [...document.querySelectorAll('#shopItems .expandSlot')];
  return { cards: slots.length, sides: slots.map((e) => e.dataset.side).join(), tip: slots[0]?.dataset.tipText, price: slots[0]?.querySelector('.propCost')?.textContent };
});
const unlockAll = () => page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const real = s.levelInfo.bind(s);
  s.__realLevelInfo = real;
  s.levelInfo = () => ({ ...real(), level: s.topUnlockLevel() });
  s.__cash = s.cash;
  s.cash = 99999;
  s.shopItemsEl.dataset.rendered = '';
  s.renderExpandCard();
});
await unlockAll();
const sizeBefore = await page.evaluate(() => { const s = window.__clubNova.scene.getScene('club'); return [s.gridW, s.gridH]; });
await page.hover('#shopItems .expandSlot[data-side="left"]');
const hovered = await page.evaluate(() => { const s = window.__clubNova.scene.getScene('club'); return s.expandPreviewSide; });
await page.click('#shopItems .expandSlot[data-side="left"]');
const picked2 = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  return { pending: s.pendingExpand, preview: s.expandPreviewSide, strip: s.expansionTiles('left').length, grid: [s.gridW, s.gridH] };
});
await page.dblclick('#shopItems .expandSlot[data-side="left"]');
const bought = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const saved = JSON.parse(localStorage.getItem('clubNovaSave_v2'));
  const out = { grid: [s.gridW, s.gridH], spent: 99999 - s.cash, tile: !!s.tiles[`0,${s.gridH - 1}`], saved: [saved.gridW, saved.gridH], preview: s.expandPreviewSide };
  s.levelInfo = s.__realLevelInfo;
  s.cash = s.__cash;
  s.shopItemsEl.dataset.rendered = '';
  s.renderExpandCard();
  return out;
});
check('the Expand tab has a card for each side, with its price', expandCard.cards === 2 && expandCard.sides === 'left,right' && /more floor tiles/.test(expandCard.tip) && /\$|Lv|Max/.test(expandCard.price), JSON.stringify(expandCard));
check('picking a side shows the new row in green sizeBefore you buy it', hovered === 'left' && picked2.pending === 'left' && picked2.preview === 'left' && picked2.strip === sizeBefore[0] && picked2.grid.join() === sizeBefore.join(), JSON.stringify({ hovered, picked2 }));
check('double-clicking the side adds just one row on that side', bought.grid[0] === sizeBefore[0] && bought.grid[1] === sizeBefore[1] + 1 && bought.spent > 0 && bought.tile && bought.saved.join() === bought.grid.join(), JSON.stringify({ sizeBefore, bought }));
await page.click('#navBuild');
await page.evaluate(() => window.__clubNova.scene.getScene('club').selectProp('woodBar'));

// Place a Wood Bar ($200: its $130 value times the level-1 price factor).
await clickTile(2, 5);
st = await state();
check('placing a Wood Bar costs $200', st.cash === 500 && st.placed === 2, `cash ${st.cash}`);

// The bar sprite spans exactly its 1x3 footprint: 4 half-tiles across,
// plus the render script's small crop margin.
const barWidth = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  return s.placed['2,5'].gameObject.displayWidth;
});
check('bar sprite matches its 1x3 footprint', barWidth >= 94 && barWidth <= 104, `${barWidth}px for a 96px footprint`);

// Draw order: a prop nearer the camera is drawn over one behind it, even
// when the one behind is bought later.
const order = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const cashBefore = s.cash;
  s.selectedProp = 'plant'; s.cash += 1000;
  s.placeProp(3, 1);
  const behind = s.placed['3,1'].gameObject;
  const front = s.placed['2,5'].gameObject;
  const ok = s.propLayer.getIndex(behind) < s.propLayer.getIndex(front);
  s.sellProp(3, 1); s.cash = cashBefore; s.selectedProp = 'woodBar';
  return ok;
});
check('props draw back to front', order);

// Every bar tier is in the shop, and bars draw as two layers with room for
// the bartender between them.
const tiers = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const rec = s.placed['2,5'];
  return {
    layered: !!rec.frontObject && rec.frontObject.depth > rec.gameObject.depth,
    bars: ['woodBar', 'bar', 'neonBar', 'iceBar', 'speakeasyBar', 'discoBar', 'marbleBar', 'cyberBar',
      'chromeBar', 'velvetBar', 'ultravioletBar', 'pinkNeonBar', 'champagneBar'].filter((k) => s.hasLayerSprites(k)).length,
    booths: ['woodBooth', 'proBooth', 'brickBooth', 'dj', 'neonBooth', 'screenBooth',
      'iceBooth', 'decoBooth', 'holoBooth', 'glowPanelBooth', 'curveBooth', 'facetBooth', 'rackBooth', 'capsuleBooth', 'glassBooth'].filter((k) => s.hasAnySprite(k)).length,
    // The owner's sketched decorations and Booth 7 (October 2026), with
    // their wide footprints.
    sketched: ['trussLights', 'bubbleColumn', 'ribbon', 'glassDivider', 'glowCubes', 'popStar', 'rapperStatue',
      'cabinetAquarium', 'tubeAquarium', 'hexAquarium', 'longAquarium', 'jellyTank', 'archAquarium', 'gemLounge'].filter((k) => s.hasAnySprite(k)).length,
    wide: [['trussLights', 2], ['glassDivider', 2], ['longAquarium', 3], ['archAquarium', 2], ['popStar', 1], ['gemLounge', 9]]
      .every(([k, n]) => s.getFootprint(k, 0, 0, 0).length === n),
  };
});
check('all thirteen bars load (the nightclub batch too), each in two layers', tiers.bars === 13, `${tiers.bars} of 13`);
check('a bar facing the camera draws its counter in front', tiers.layered);
check('all fifteen DJ booth tiers load', tiers.booths === 15, `${tiers.booths} of 15`);
check('the owner\'s sketched decorations and Gem Lounge load, wide ones on their wide footprints', tiers.sketched === 14 && tiers.wide, JSON.stringify(tiers));

// A live aquarium: fish and bubbles drawn over the Cabinet Aquarium,
// only while its front glass faces the camera, gone when it's removed.
const tankLive = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  let spot = null;
  for (let gy = 1; gy < s.gridH - 1 && !spot; gy++) for (let gx = 1; gx < s.gridW - 2 && !spot; gx++) {
    if (s.footprintValid(s.getFootprint('cabinetAquarium', 0, gx, gy), 'cabinetAquarium')) spot = [gx, gy];
  }
  const rec = s.restoreProp('cabinetAquarium', 0, spot);
  const parts = rec.tankFx ? rec.tankFx.parts : [];
  const items = rec.tankFx ? rec.tankFx.items : [];
  const out = { fish: items.filter((p) => p.texture.key === 'tankFish').length, bubbles: items.filter((p) => p.texture.key === 'tankBubble').length, clipped: !!(parts[0] && parts[0].mask) };
  s.rotatePlacedProp(`${spot[0]},${spot[1]}`);
  s.rotatePlacedProp(`${spot[0]},${spot[1]}`);
  const turned = s.placed[`${spot[0]},${spot[1]}`];
  out.awayHidden = turned.facing === 180 && !turned.tankFx;
  s.removeProp(turned);
  out.cleaned = parts.every((p) => !p.active);
  return out;
});
check('the Cabinet Aquarium has live fish and bubbles, kept inside its water, only shown through its front glass', tankLive.fish === 5 && tankLive.bubbles === 6 && tankLive.clipped && tankLive.awayHidden && tankLive.cleaned, JSON.stringify(tankLive));
const tanksLive = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const keys = ['aquarium', 'liquidTank', 'liquidTankBlue', 'bubbleColumn', 'tubeAquarium', 'cabinetAquarium', 'hexAquarium', 'longAquarium', 'jellyTank', 'archAquarium'];
  const out = {};
  for (const key of keys) {
    let spot = null;
    for (let gy = 1; gy < s.gridH - 1 && !spot; gy++) for (let gx = 1; gx < s.gridW - 3 && !spot; gx++) {
      if (s.footprintValid(s.getFootprint(key, 0, gx, gy), key)) spot = [gx, gy];
    }
    const rec = spot && s.restoreProp(key, 0, spot);
    out[key] = rec && rec.tankFx ? rec.tankFx.items.length : 0;
    if (rec) s.removeProp(rec);
  }
  return out;
});
check('every aquarium, liquid tank and the Bubble Column comes alive', Object.values(tanksLive).every((n) => n >= 4), JSON.stringify(tanksLive));
const sweep = await page.evaluate(async () => {
  const s = window.__clubNova.scene.getScene('club');
  let spot = null;
  for (let gy = 2; gy < s.gridH - 1 && !spot; gy++) for (let gx = 1; gx < s.gridW - 3 && !spot; gx++) {
    if (s.footprintValid(s.getFootprint('trussLights', 0, gx, gy), 'trussLights')) spot = [gx, gy];
  }
  const rec = s.restoreProp('trussLights', 0, spot);
  const beam = rec.sweepFx && rec.sweepFx.parts.find((p) => p.texture.key === 'sweepBeam');
  const before = beam && beam.rotation;
  for (let k = 0; k < 20; k++) rec.sweepFx.tweens.forEach((t) => t.callback && t.callback());
  const out = { beams: rec.sweepFx ? rec.sweepFx.parts.filter((p) => p.texture.key === 'sweepBeam').length : 0, moved: !!beam && beam.rotation !== before };
  s.removeProp(rec);
  out.cleaned = !beam || !beam.active;
  return out;
});
check('the Truss Spotlights throw two beams that sweep round the floor', sweep.beams === 2 && sweep.moved && sweep.cleaned, JSON.stringify(sweep));
// The Truss Spotlights stand over things: only their legs take floor, so
// a DJ set fits between them, and the far leg draws behind it, the rest in
// front.
const straddle = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  let spot = null;
  for (let gy = 3; gy < s.gridH - 1 && !spot; gy++) for (let gx = 1; gx < s.gridW - 5 && !spot; gx++) {
    if (s.footprintValid(s.getFootprint('trussLights', 0, gx, gy), 'trussLights')
      && s.footprintValid(s.getFootprint('proBooth', 0, gx + 1, gy), 'proBooth')) spot = [gx, gy];
  }
  if (!spot) return { error: 'no room' };
  const truss = s.restoreProp('trussLights', 0, spot);
  const booth = s.restoreProp('proBooth', 0, [spot[0] + 1, spot[1]]);
  if (booth) s.attachStaff(booth);
  const out = {
    legs: truss.tiles.length,
    boothFits: !!booth,
    farBehind: !!booth && truss.gameObject.depth < booth.gameObject.depth,
    barInFront: !!booth && truss.frontObject.depth > booth.gameObject.depth && truss.frontObject.depth > booth.staff.container.depth,
  };
  if (booth) s.removeProp(booth);
  s.removeProp(truss);
  return out;
});
check('the Truss Spotlights stand over a DJ set: only their two legs take floor', straddle.legs === 2 && straddle.boothFits && straddle.farBehind && straddle.barInFront, JSON.stringify(straddle));

// Placing on an occupied tile is refused.
await clickTile(2, 5);
st = await state();
check('occupied tile is refused', st.cash === 500 && st.placed === 2, JSON.stringify({ cash: st.cash, placed: st.placed }));

// Rotate the DJ booth (hover + R).
const moved = await page.evaluate(() => { const b = window.__clubNova.scene.getScene('club').clubBooth(); return b && b.anchor.join(','); });
check('an old booth against the wall moves out a tile, so the DJ has room behind it', moved === '6,1', moved);
const before = await page.evaluate(() => window.__clubNova.scene.getScene('club').placed['6,1'].facing);
const { x: rx, y: ry } = await tileXY(6, 1);
await page.mouse.move(rx, ry); await page.mouse.move(rx + 1, ry);
await page.keyboard.press('r');
const after = await page.evaluate(() => window.__clubNova.scene.getScene('club').placed['6,1'].facing);
check('R rotates the DJ booth', after === (before + 90) % 360, `${before} -> ${after}`);

// The DJ earns fans from the start; the bar needs a bartender.
const openingRate = await page.evaluate(() => window.__clubNova.scene.getScene('club').totalFanRate());
check('the DJ booth earns fans from the start', openingRate > 0, `rate ${openingRate}`);
await page.keyboard.press('Escape');
await page.evaluate(() => window.__clubNova.scene.getScene('club').setDockTab('inventory'));
await page.evaluate(() => window.__clubNova.scene.getScene('club').setDockTab('staff'));
const staffRows = await page.locator('.staffSlot:not(.bouncerSlot)').count();
const bouncerRows = await page.locator('.bouncerSlot').count();
check('Staff lists the bar\'s bartender (the DJ is free) and the bouncers', staffRows === 1 && bouncerRows === 2, `${staffRows} bartender cards, ${bouncerRows} bouncer cards`);
await page.locator('.staffSlot:not(.staffed)').first().click();
const staffed = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  return { cash: s.cash, music: s.musicPlaying(), bartenders: s.hireableRecords().filter((r) => r.staff).length };
});
check('hiring a bartender costs $50', staffed.cash === 450 && staffed.bartenders === 1 && staffed.music, JSON.stringify(staffed));
await page.evaluate(() => { const s = window.__clubNova.scene.getScene('club'); delete s.collectPatronTip; delete s.chargeCover; });

// Patrons arrive, get thirsty, buy drinks, earn fans and tip.
const fansBefore = (await state()).fans;
const stormsBefore = await page.evaluate(() => window.__clubNova.scene.getScene('club').stormedOut || 0);
await page.waitForTimeout(24000);
// A guest storming out costs 2 XP; leave that out of the comparison.
const stormXp = 2 * ((await page.evaluate(() => window.__clubNova.scene.getScene('club').stormedOut || 0)) - stormsBefore);
st = await state();
check('patrons arrive', st.patrons > 0, `${st.patrons} on the floor`);
const looks = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  return s.patrons.map((p) => ({ tex: p.container.patronSprite && p.container.patronSprite.texture.key, anim: p.container.patronSprite && p.container.patronSprite.anims.currentAnim && p.container.patronSprite.anims.currentAnim.key }));
});
check('patrons use chibi characters and play an animation', looks.length > 0 && looks.every((l) => /^patron_\d+(v\d+)?$/.test(l.tex) && /^patron_\d+(v\d+)?_(idle|walk|dance|drink|sit|sittalk)_(front|back)$/.test(l.anim)), JSON.stringify(looks[0]));
const guestLooks = await page.evaluate(() => [...new Set(window.__clubNova.scene.getScene('club').patrons.filter((p) => !p.celeb).map((p) => p.container.patronCharacter))]);
check('every ordinary guest is one of the hand-drawn guest looks (suit01, grey01, emo01, girl01, girl02, girl03, girl04)', guestLooks.length >= 1 && guestLooks.length <= 7 && guestLooks.every((c) => c >= 0 && c < 7), JSON.stringify(guestLooks));

// Guests come in their own colours (variety.js): a repaint is its own
// picture with the look's animations, coloured differently from the drawn
// sheet, kept by someone walking in from the line, and thrown away once
// nobody wears it.
const variety = await page.evaluate(async () => {
  const s = window.__clubNova.scene.getScene('club');
  const c = s.cutoutLook('suit01');
  const base = s.varietyBase(c);
  const key = s.makeRepaint(c, base, { skin: [128, 82, 54], cloth: [[28, 34, 58]], hair: [[60, 20, 12], [140, 58, 30], [210, 120, 80]] });
  const changed = (() => { const a = s.textures.get(key).getSourceImage().getContext('2d').getImageData(0, 0, base.pixels.width, base.pixels.height).data; let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== base.pixels.data[i]) n++; return n; })();
  const anims = ['idle', 'walk', 'dance', 'sit'].every((clip) => s.anims.exists(`${key}_${clip}_front`) && s.anims.exists(`${key}_${clip}_back`));
  const person = s.drawPatronCharacterSprite(100, 100, 1, c, key);
  const wears = person.patronTex === key && person.patronSprite.texture.key === key;
  const card = !!s.repaintPortrait(key);
  person.destroy();
  const kept = s.textures.exists(key); // a moment's grace for the line-to-door hand-off
  s.dropRepaint(key);
  const staff = s.drawPatronCharacterSprite(100, 100, 1, c);
  const staffPlain = staff.patronTex === `patron_${c}`;
  staff.destroy();
  return { changed, anims, wears, card, kept, gone: !s.textures.exists(key) && !s.anims.exists(`${key}_walk_front`), staffPlain,
    maps: [0, 1, 2, 3, 4, 5, 6].filter((i) => s.varietyBase(i)).length };
});
check('guests come in their own colours: a repaint has its own picture and moves, shows on their card, and goes once nobody wears it; staff stay as drawn', variety.changed > 20000 && variety.anims && variety.wears && variety.card && variety.kept && variety.gone && variety.staffPlain && variety.maps === 7, JSON.stringify(variety));

// Facing: moving down-screen shows the front, up-screen the back, and the
// sprite is mirrored for the right-hand diagonals.
const facing = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const p = s.patrons[0];
  const c = p.container;
  const out = {};
  for (const [name, dx, dy] of [['downLeft', -10, 10], ['downRight', 10, 10], ['upLeft', -10, -10], ['upRight', 10, -10]]) {
    s.faceToward(p, c.x + dx, c.y + dy);
    out[name] = `${c.patronDir}${c.scaleX < 0 ? ' mirrored' : ''}`;
  }
  return out;
});
check('patrons face the way they walk', facing.downLeft === 'front' && facing.downRight === 'front mirrored' && facing.upRight === 'back' && facing.upLeft === 'back mirrored', JSON.stringify(facing));
check('fans grow over time', st.fans + stormXp > fansBefore, `${fansBefore.toFixed(1)} -> ${st.fans.toFixed(1)} fans`);
// Patrons want their first drink 3-18s after arriving, so give it time.
await page.waitForFunction(() => (window.__clubNova.scene.getScene('club').drinksSold || 0) > 0, null, { timeout: 30000 }).catch(() => {});
const drinks = await page.evaluate(() => window.__clubNova.scene.getScene('club').drinksSold || 0);
check('patrons buy drinks at the staffed bar', drinks > 0, `${drinks} drinks sold`);

// Mood: drinks cheer patrons up (there's no Vibe readout any more), very
// unhappy patrons storm out, and leaving patrons bring fans by mood.
const mood = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const p = s.patrons.find((x) => !x.leaving && !x.gone);
  const out = { vibeHidden: !document.getElementById('vibeVal') };
  p.mood = 50; s.cheerPatron(p, 15); out.cheered = p.mood;
  const fake = (extra) => ({ mood: 80, container: { x: 0, y: 0 }, ...extra });
  const f0 = s.fans; s.patronLeaves(fake({})); out.happyFans = Math.round(s.fans - f0);
  const f1 = s.fans; s.patronLeaves(fake({ stormedOut: true })); out.angryFans = Math.round(s.fans - f1);
  p.mood = 10; s.updatePatronMood(p, 0.1); out.stormed = p.leaving && p.stormedOut;
  return out;
});
check('there is no Vibe readout', mood.vibeHidden);
check('a drink cheers a patron up', mood.cheered === 65, `mood ${mood.cheered}`);
check('happy guests bring 3 XP, angry ones cost 2', mood.happyFans === 3 && mood.angryFans === -2, JSON.stringify(mood));
check('a very unhappy patron storms out', mood.stormed === true);

// Wages: $4 + $6 every 30 seconds; if the club can't pay, staff quit.
const wages = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const before = s.cash;
  s.payWages();
  const paid = before - s.cash;
  s.cash = 3;
  s.payWages();
  const left = s.hireableRecords().filter((r) => r.staff).length;
  const cashAfter = s.cash;
  s.cash += 500;
  const dj = !!s.clubBooth().staff;
  return { paid, left, cashAfter, dj };
});
check('wages are paid (the DJ is free)', wages.paid === 4, `paid $${wages.paid}`);
check('unpaid bartenders quit; the DJ never does', wages.left === 0 && wages.cashAfter === 3 && wages.dj, JSON.stringify(wages));
await page.screenshot({ path: path.join(shotDir, 'club.png') });

// Right-click sells for half price. Wages are paused so a payday landing
// mid-check can't skew the sum.
await page.evaluate(() => { window.__clubNova.scene.getScene('club').payWages = () => {}; });
const cashBeforeSell = (await state()).cash;
await page.keyboard.press('Escape');
await clickTile(2, 5, 'right');
st = await state();
check('right-click sells the bar for half price ($100)', st.placed === 1 && st.cash - cashBeforeSell >= 100 && st.cash - cashBeforeSell < 125, `+$${st.cash - cashBeforeSell}`);
await page.evaluate(() => { delete window.__clubNova.scene.getScene('club').payWages; });

// Save survives a reload. The game also saves as the page unloads, so
// compare what was restored with what's actually in the save.
await page.evaluate(() => window.__clubNova.scene.getScene('club').saveGame());
await page.reload();
await waitForScene();
const restored = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const saved = JSON.parse(localStorage.getItem('clubNovaSave_v2'));
  return { savedPlaced: saved.placed.length, savedCash: Math.floor(saved.cash), placed: s.placedCount(), cash: Math.floor(s.cash) };
});
check('save restores after reload', restored.placed === restored.savedPlaced && Math.abs(restored.cash - restored.savedCash) <= 20, JSON.stringify(restored));
const djAfterReload = await page.evaluate(() => { const b = window.__clubNova.scene.getScene('club').clubBooth(); return !!b && !!b.staff && b.anchor.join(',') === '6,1'; });
check('the DJ booth and its DJ come back after reload', djAfterReload);

// DJ booths are shop items: the club's last one can't be sold; buying and
// placing another brings its own DJ and puts the old one in the inventory
// (one booth at a time).
const upgrade = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const fans = s.fans;
  s.fans = Math.max(s.fans, s.fansForLevel(7)); // level 7, for the Pro Booth
  const c0 = s.cash;
  const first = s.clubBooth();
  s.sellProp(first.anchor[0], first.anchor[1]);
  const kept = s.clubBooths().length === 1 && s.cash === c0;
  s.cash = 5000;
  s.selectProp('proBooth');
  let spot = null;
  for (let gy = 2; gy < s.gridH - 1 && !spot; gy++) for (let gx = 1; gx < s.gridW - 2 && !spot; gx++) {
    if (s.footprintValid(s.getFootprint('proBooth', 0, gx, gy), 'proBooth')) spot = [gx, gy];
  }
  s.currentFacing = 0;
  s.placeProp(spot[0], spot[1]);
  s.deselectProp();
  const pro = s.placed[`${spot[0]},${spot[1]}`];
  const result = { kept, placed: pro?.type, dj: !!pro?.staff, paid: 5000 - s.cash, booths: s.clubBooths().length, main: s.clubBooth()?.type };
  // One booth at a time: the old one went into the inventory.
  result.stored = s.inventoryCount(first.type) >= 1 && !s.clubBooths().some((r) => r.type === first.type);
  s.addToInventory(first.type, -1);
  // ...and put the club back the way it was, for the checks after this.
  s.sellProp(spot[0], spot[1]);
  result.lastKept = s.clubBooths().length === 1;
  s.restoreProp(first.type, first.facing, first.anchor);
  s.ensureClubBooth();
  const proRec = s.clubBooths().find((r) => r.type === 'proBooth');
  if (proRec) s.removeProp(proRec);
  s.cash = 1000;
  result.restored = s.clubBooths().length === 1 && s.clubBooth().type === first.type && !!s.clubBooth().staff;
  s.fans = fans;
  return result;
});
// Buying a DJ booth swaps it in where the booth stands, facing the same
// way, DJ and all; the old one goes into the inventory, and picking it
// there swaps it back for free (the owner's call, October 2026).
const swap = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const fans = s.fans;
  s.fans = Math.max(s.fans, s.fansForLevel(7));
  const old = s.clubBooth();
  const at = { type: old.type, anchor: old.anchor.join(), facing: old.facing };
  const c0 = s.cash;
  s.cash = 5000;
  const ok = s.swapBooth('proBooth');
  const now = s.clubBooth();
  const out = { ok, type: now.type, same: now.anchor.join() === at.anchor && now.facing === at.facing, dj: !!now.staff, one: s.clubBooths().length === 1,
    paid: 5000 - s.cash, stored: s.inventoryCount(at.type) >= 1, held: s.selectedProp };
  const c1 = s.cash;
  out.back = s.swapBooth(at.type, true) && s.clubBooth().type === at.type && s.clubBooth().anchor.join() === at.anchor && s.cash === c1 && s.inventoryCount('proBooth') >= 1;
  s.addToInventory('proBooth', -1);
  s.cash = c0; s.fans = fans;
  return out;
});
check('buying a DJ booth swaps it in where the booth stands (same spot and facing, DJ playing), the old one into the inventory, and back again for free', swap.ok && swap.type === 'proBooth' && swap.same && swap.dj && swap.one && swap.paid === 540 && swap.stored && swap.held === null && swap.back, JSON.stringify(swap));
// The street is laid out round the whole 20 x 20 lot from the start, and
// expanding grows the club into the empty lot without moving it (the
// owner's ask, like Nightclub City's lots).
const lot = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const before = JSON.stringify(s.streetSpots());
  const edges = s.lotEdges();
  const size = [s.gridW, s.gridH];
  s.gridW += 3; s.gridH += 2; // as if the club had grown
  const after = JSON.stringify(s.streetSpots());
  const lotAfter = s.lotEdges();
  s.gridW = size[0]; s.gridH = size[1];
  return { edges, size, same: before === after, lotAfter };
});
check('the street stands round the whole 26 x 26 lot from the start and stays put when the club expands', lot.edges.lx === 25.5 && lot.edges.ly === 25.5 && lot.same && lot.lotAfter.lx === 25.5, JSON.stringify(lot));
// Prices grow with the level an item unlocks at (the owner found
// everything too cheap): the shop charges `price`, not the base `cost`.
const pricing = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  return { wood: s.currentCost('woodBar'), pro: s.currentCost('proBooth'), neon: s.currentCost('neonBooth'), glass: s.currentCost('glassBooth'), truss: 'trussBooth' in (window.__clubNova.catalog?.PROP_TYPES || {}) };
});
check('prices grow with an item\'s unlock level', pricing.wood === 200 && pricing.pro === 540 && pricing.neon > 2500 && pricing.glass > 40000, JSON.stringify(pricing));
// Editing the club hides the guests (they pop back when the panel closes),
// and bars are limited by level: three pieces per bartender allowed.
const editHide = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const had = s.patrons.find((q) => !q.gone);
  if (!had) s.trySpawnPatron();
  const p = had || s.patrons.find((q) => !q.gone);
  const out = { guest: !!p };
  s.setDockTab('decor');
  s.syncGuestsHidden();
  out.hidden = !!p && !p.container.visible;
  s.closeDock();
  s.syncGuestsHidden();
  out.back = !!p && p.container.visible;
  const real = s.levelInfo.bind(s);
  s.levelInfo = () => ({ ...real(), level: 1 });
  out.allowance = s.barAllowance();
  const cash = s.cash;
  s.cash = 100000;
  const before = s.barUnitCount();
  s.selectProp('woodBar');
  let placedBars = 0;
  for (let gy = 3; gy < s.gridH - 1; gy += 2) for (let gx = 1; gx < s.gridW - 3; gx += 4) {
    if (s.barUnitCount() > before + placedBars) break;
    if (s.footprintValid(s.getFootprint('woodBar', 0, gx, gy), 'woodBar')) { const n = s.barUnitCount(); s.placeProp(gx, gy); if (s.barUnitCount() > n) placedBars++; }
  }
  s.deselectProp();
  out.capped = s.barUnitCount() <= Math.max(before, out.allowance);
  for (const r of s.staffableRecords().filter((r) => r.type === 'woodBar' && !r.staff && s.barGroup(r).every((u) => !u.staff))) s.removeProp(r);
  s.levelInfo = real;
  s.cash = cash;
  if (!had && p) { p.gone = true; p.container.destroy(); s.patrons = s.patrons.filter((q) => q !== p); }
  return out;
});
check('guests vanish while the club is being edited and pop back after; bars are capped by level (3 pieces at level 1)', editHide.guest && editHide.hidden && editHide.back && editHide.allowance === 3 && editHide.capped, JSON.stringify(editHide));
check('the club\'s last DJ booth can\'t be sold', upgrade.kept && upgrade.lastKept, JSON.stringify(upgrade));
check('DJ booths are bought and placed like other items, each with its own DJ; placing one stores the old one (one at a time)', upgrade.placed === 'proBooth' && upgrade.dj && upgrade.paid === 540 && upgrade.booths === 1 && upgrade.main === 'proBooth' && upgrade.stored && upgrade.restored, JSON.stringify(upgrade));

// Bass Boost and Drink Rush: each runs for a while, then needs to recharge.
// Starting one sends a share of the crowd off (one by one) to dance or to
// the bars, and makes dancing / drinking much more likely meanwhile.
const boost = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  // Run the staggered "off they go" calls straight away for the check.
  const later = s.time.delayedCall.bind(s.time);
  s.time.delayedCall = (ms, fn) => fn();
  const guests = s.patrons.filter((p) => !p.leaving && !p.gone && !p.queue);
  guests.forEach((p) => { p.activity = { kind: 'wander', until: s.time.now + 60000 }; p.thirstyAt = s.time.now + 1e6; });
  const started = s.startBoost();
  const during = { boosted: s.isBoosted(), factor: s.boostFactor(), danceWeight: s.boostDanceFactor(), button: document.getElementById('boostButton').dataset.state, label: document.getElementById('boostLabel').textContent };
  during.rallied = guests.length === 0 || guests.some((p) => p.activity === null);
  const again = s.startBoost();
  s.boostUntil = s.time.now - 1; // skip to the end
  s.tickBoost();
  const afterEnd = { boosted: s.isBoosted(), button: document.getElementById('boostButton').dataset.state, canBoost: s.canBoost() };
  s.boostReadyAt = 0; s.tickBoost(); // skip the cooldown so later checks aren't affected
  guests.forEach((p) => { p.activity = { kind: 'wander', until: s.time.now + 60000 }; p.thirstyAt = s.time.now + 1e6; });
  const rush = { started: s.startRush(), rushing: s.isRushing(), drinkWeight: s.rushDrinkFactor(), button: document.getElementById('rushButton').dataset.state };
  rush.thirsty = guests.length === 0 || guests.some((p) => p.thirstyAt <= s.time.now);
  rush.again = s.startRush();
  s.rushUntil = s.time.now - 1;
  s.tickBoost();
  rush.cooldown = document.getElementById('rushButton').dataset.state === 'cooldown' && !s.canRush();
  s.rushReadyAt = 0; s.tickBoost();
  s.time.delayedCall = later;
  return { started, during, again, afterEnd, rush };
});
check('Bass Boost runs for a minute, more guests want to dance, and some head for the floor', boost.started && boost.during.boosted && boost.during.factor > 1 && boost.during.danceWeight > 1 && boost.during.rallied && boost.during.button === 'active' && /^(1:0[01]|0:5[89])$/.test(boost.during.label), JSON.stringify(boost.during));
check('the boost can\'t be stacked, and has a cooldown after', !boost.again && !boost.afterEnd.boosted && boost.afterEnd.button === 'cooldown' && !boost.afterEnd.canBoost, JSON.stringify(boost.afterEnd));
check('Drink Rush makes guests want a drink, then recharges', boost.rush.started && boost.rush.rushing && boost.rush.drinkWeight > 1 && boost.rush.thirsty && boost.rush.button === 'active' && !boost.rush.again && boost.rush.cooldown, JSON.stringify(boost.rush));

// The crowd answering Bass Boost / Drink Rush: a popup and a pulse across
// the dance floor (or the bars lighting up); guests answer with a reaction
// over their head right away, then head off; dancers get more energetic
// and dance longer. Guests in a bar line, leaving or arguing carry on.
const rally = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const later = s.time.delayedCall.bind(s.time);
  const cap = s.patronCapacity;
  s.patronCapacity = () => 99;
  const door = s.doorTile();
  const spawn = () => {
    const block = s.patrons.filter((p) => p.gx === door.gx && p.gy === door.gy);
    block.forEach((p) => { p.gx = -50; });
    s.trySpawnPatron();
    block.forEach((p) => { p.gx = door.gx; });
    const p = s.patrons[s.patrons.length - 1];
    p.gx = -70 - s.patrons.length;
    p.moving = false;
    return p;
  };
  const [free, queued, leaving, arguing, dancer, drinking] = [spawn(), spawn(), spawn(), spawn(), spawn(), spawn()];
  s.patronCapacity = cap;
  s.time.delayedCall = (ms, fn) => fn();
  free.activity = { kind: 'wander', until: s.time.now + 60000 };
  queued.queue = { queue: [queued] };
  leaving.leaving = true;
  arguing.arguing = true;
  dancer.activity = { kind: 'dance', until: s.time.now + 10000 };
  s.setPatronAnimation(dancer, 'dance');
  drinking.activity = { kind: 'drink', phase: 'drinking', until: s.time.now + 20000 };
  for (const p of [free, queued, leaving, arguing, dancer, drinking]) p.reactingUntil = 0;
  // Bass Boost.
  s.boostUntil = undefined; s.boostReadyAt = 0;
  const until0 = dancer.activity.until;
  s.startBoost();
  const pop = document.getElementById('bigPopup');
  out.popup = pop.classList.contains('show') && pop.querySelector('.bpTitle').textContent === 'Bass Boost!';
  out.energetic = dancer.activity.until > until0 + 15000 && dancer.container.patronSprite.anims.timeScale > 1;
  // For ten seconds they go wild: much faster, with heart eyes or ! popping up.
  out.excited = dancer.excitedUntil - s.time.now > 9000 && dancer.container.patronSprite.anims.timeScale >= 1.7 && dancer.reactingUntil > s.time.now;
  dancer.excitedUntil = s.time.now - 1;
  s.energize(dancer);
  out.afterExcite = dancer.container.patronSprite.anims.timeScale > 1 && dancer.container.patronSprite.anims.timeScale < 1.7;
  out.pulse = s.pulseDanceFloor() === Object.keys(s.placed).filter((k) => s.isDanceFloorTile(...k.split(',').map(Number))).length;
  for (const p of [free, queued, leaving, arguing]) { p.wantActivity = null; p.reactingUntil = 0; }
  out.joined = s.rallyGuests('dance', { joinShare: 1, staggerMs: [0, 0], durationMs: 60000 });
  out.freeGoes = free.wantActivity === 'dance' && free.reactingUntil > s.time.now;
  out.othersStay = [queued, leaving, arguing].every((p) => !p.wantActivity && !(p.reactingUntil > s.time.now));
  s.boostUntil = s.time.now - 1; s.tickBoost(); s.boostReadyAt = 0; s.tickBoost();
  out.calm = dancer.container.patronSprite.anims.timeScale === 1;
  // Drink Rush.
  s.rushUntil = undefined; s.rushReadyAt = 0;
  for (const p of [free, drinking]) { p.wantActivity = null; p.reactingUntil = 0; }
  free.activity = { kind: 'wander', until: s.time.now + 60000 };
  drinking.activity = { kind: 'drink', phase: 'drinking', until: s.time.now + 20000 };
  s.startRush();
  out.rushPopup = pop.querySelector('.bpTitle').textContent === 'Drink Rush!';
  out.bars = s.highlightBars() === s.hireableRecords().filter((r) => s.isWorked(r)).length;
  s.rallyGuests('drink', { joinShare: 1, staggerMs: [0, 0], durationMs: 45000 });
  out.thirstyGo = free.wantActivity === 'drink' && free.thirstyAt <= s.time.now;
  out.drinkerStays = drinking.activity.kind === 'drink' && !drinking.wantActivity;
  s.rushUntil = s.time.now - 1; s.tickBoost(); s.rushReadyAt = 0; s.tickBoost();
  // Off they go: their next pick is the call they answered.
  free.activity = null;
  s.chooseActivity(free);
  out.headsOff = !free.wantActivity && (free.activity && ['drink', 'wander'].includes(free.activity.kind));
  s.time.delayedCall = later;
  queued.queue = null; arguing.arguing = false;
  for (const p of [free, queued, arguing, dancer, drinking]) s.startPatronDeparture(p);
  leaving.leaving = false; s.startPatronDeparture(leaving);
  return out;
});
check('Bass Boost: a popup, a pulse across the dance floor, and dancers go wild for 10 s, then dance faster and longer', rally.popup && rally.pulse && rally.energetic && rally.excited && rally.afterExcite && rally.calm, JSON.stringify(rally));
check('guests answering react at once and head off; those in a bar line, leaving or arguing stay put', rally.joined >= 1 && rally.freeGoes && rally.othersStay, JSON.stringify(rally));
check('Drink Rush: a popup, the bars light up, and guests head for a drink (those drinking carry on)', rally.rushPopup && rally.bars && rally.thirstyGo && rally.drinkerStays && rally.headsOff, JSON.stringify(rally));

// The spotlight shines: a beam and a glow that turn with it and go when
// it's sold.
const spot = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  let at = null;
  for (let gy = 1; gy < s.gridH - 1 && !at; gy++) for (let gx = 1; gx < s.gridW - 1 && !at; gx++) {
    if (s.footprintValid(s.getFootprint('spotlight', 0, gx, gy), 'spotlight')) at = [gx, gy];
  }
  const rec = s.restoreProp('spotlight', 0, at);
  const out = { beam: !!rec.spotBeam && rec.spotBeam.parts.length >= 2 && rec.spotBeam.parts.every((p) => p.active) };
  const first = rec.spotBeam.parts[0];
  const angle0 = first.rotation;
  s.rotatePlacedProp(`${at[0]},${at[1]}`);
  out.turned = !first.active && !!rec.spotBeam && Math.abs(rec.spotBeam.parts[0].rotation - angle0) > 0.5;
  const parts = rec.spotBeam.parts;
  s.removeProp(rec);
  out.gone = parts.every((p) => !p.active);
  return out;
});
check('the spotlight shines a beam that turns with it and goes when it is removed', spot.beam && spot.turned && spot.gone, JSON.stringify(spot));

// The future batch: each hologram projector shows its moving hologram
// (holoFx.js), it follows a turn, and it goes when the piece is removed.
const holo = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = { missing: [], shown: {}, turned: true, gone: true };
  for (const key of ['plasmaOrb', 'holoLogo', 'holoGlobe', 'cyberPillar', 'holoRings', 'holoDancer', 'laserGate', 'wallHoloScreen']) {
    if (!s.hasAnySprite(key)) out.missing.push(key);
  }
  for (const key of ['plasmaOrb', 'holoLogo', 'holoGlobe', 'holoRings', 'holoDancer', 'laserGate']) {
    let at = null;
    for (let gy = 1; gy < s.gridH - 1 && !at; gy++) for (let gx = 1; gx < s.gridW - 3 && !at; gx++) {
      if (s.footprintValid(s.getFootprint(key, 0, gx, gy), key)) at = [gx, gy];
    }
    if (!at) { out.shown[key] = 'no room'; continue; }
    const rec = s.restoreProp(key, 0, at);
    out.shown[key] = rec.holoFx ? rec.holoFx.parts.filter((p) => p.active).length : 0;
    const first = rec.holoFx && rec.holoFx.parts[0];
    s.rotatePlacedProp(`${at[0]},${at[1]}`);
    if (!rec.holoFx || (first && first.active)) out.turned = false;
    const parts = rec.holoFx ? rec.holoFx.parts : [];
    s.removeProp(rec);
    if (!parts.every((p) => !p.active)) out.gone = false;
  }
  return out;
});
check('the future batch: hologram projectors, plasma orb, laser gate, cyber pillar and holo screen have their art; each projector shows its hologram, which turns with it and goes when removed',
  holo.missing.length === 0 && Object.values(holo.shown).every((n) => n >= 2) && holo.turned && holo.gone, JSON.stringify(holo));

// The second future batch: the Orbit Bar, the Hover Deck, the Cyber Booth
// and Hover Sofa have their art and seats; the Hex Grid dance floor, the
// Circuit Board floor and the Data Stream wallpaper are in the shop.
const future2 = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = { missing: ['orbitBar', 'hoverBooth', 'cyberBooth', 'hoverSofa'].filter((k) => !s.hasAnySprite(k)), seats: {} };
  for (const k of ['cyberBooth', 'hoverSofa']) {
    let rec = null;
    for (let gy = 1; gy < s.gridH - 3 && !rec; gy++) for (let gx = 1; gx < s.gridW - 3 && !rec; gx++) {
      if (s.footprintValid(s.getFootprint(k, 0, gx, gy), k)) rec = s.restoreProp(k, 0, [gx, gy]);
    }
    let n = 0;
    if (rec) { try { while (n < 9 && s.seatSpot(rec, n)) n++; } catch (e) { /* past the last seat */ } }
    out.seats[k] = rec ? n : -1;
    if (rec) s.removeProp(rec);
  }
  s.renderShopItems('Floors');
  out.floors = ['hexFloor', 'fpCircuit'].every((k) => s.shopButtons[k]);
  s.renderShopItems('Wallpaper');
  out.wall = !!s.shopButtons.wpData;
  return out;
});
check('the second future batch: Orbit Bar, Hover Deck, Cyber Booth (4 seats) and Hover Sofa (3 seats) have their art; Hex Grid, Circuit Board and Data Stream are in the shop',
  future2.missing.length === 0 && future2.seats.cyberBooth === 4 && future2.seats.hoverSofa === 3 && future2.floors && future2.wall, JSON.stringify(future2));
const disco = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  let at = null;
  for (let gy = 1; gy < s.gridH - 1 && !at; gy++) for (let gx = 1; gx < s.gridW - 1 && !at; gx++) {
    if (s.footprintValid(s.getFootprint('discoBall', 0, gx, gy), 'discoBall')) at = [gx, gy];
  }
  const rec = s.restoreProp('discoBall', 0, at);
  const out = { glow: !!rec.discoGlow && rec.discoGlow.parts.length >= 3 && rec.discoGlow.parts.every((p) => p.active) };
  const parts = rec.discoGlow.parts;
  s.removeProp(rec);
  out.gone = parts.every((p) => !p.active);
  return out;
});
check('the disco ball glows (halo, rays, sparkles), and the glow goes when it is removed', disco.glow && disco.gone, JSON.stringify(disco));
const speakers = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  let at = null;
  for (let gy = 1; gy < s.gridH - 1 && !at; gy++) for (let gx = 1; gx < s.gridW - 1 && !at; gx++) {
    if (s.footprintValid(s.getFootprint('speakerTower', 0, gx, gy), 'speakerTower')) at = [gx, gy];
  }
  const rec = s.restoreProp('speakerTower', 0, at);
  const out = { cones: rec.speakerFx && rec.speakerFx.cones.length };
  s.pulseSpeakers('kick');
  const big = rec.speakerFx.cones.find((c) => c.big);
  out.bump = big.wave.alpha > 0.5 && s.tweens.isTweening(big.cone);
  // Turned with its back to you, no cones show.
  s.rotatePlacedProp(`${at[0]},${at[1]}`);
  s.rotatePlacedProp(`${at[0]},${at[1]}`);
  out.backHidden = rec.facing === 180 && rec.speakerFx.cones.length === 0;
  const parts = rec.speakerFx.parts;
  s.removeProp(rec);
  out.gone = parts.every((p) => !p.active) && !rec.speakerFx;
  return out;
});
check('speaker cones bump to the beat (and hide when the speaker faces away)', speakers.cones === 3 && speakers.bump && speakers.backHidden && speakers.gone, JSON.stringify(speakers));

// Bonuses: a happy guest now and then holds up a high five or fist bump.
// Clicking it collects $88 (and opens no card); left alone it fades.
const bonusSetup = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  for (const b of [...(s.bonuses || [])]) s.removeBonus(b, false);
  const cap = s.patronCapacity;
  s.patronCapacity = () => 99;
  const door = s.doorTile();
  s.patrons.filter((q) => q.gx === door.gx && q.gy === door.gy).forEach((q) => { q.gx = -50; });
  s.trySpawnPatron();
  s.patronCapacity = cap;
  const happy = s.patrons[s.patrons.length - 1];
  [happy.gx, happy.gy] = [5, 5];
  const spot = s.gridToScreen(5, 5);
  happy.container.setPosition(spot.sx, spot.sy);
  happy.mood = 95;
  s.nextBonusAt = s.time.now - 1;
  const others = s.patrons;
  s.patrons = [happy];
  s.tickBonuses();
  s.patrons = others;
  s.followBonus();
  const bonus0 = s.bonuses[0];
  out.offered = !!bonus0 && bonus0.patron === happy && bonus0.kind === 'cash';
  const h = bonus0.holder;
  out.at = { x: s.world.x + h.x * s.world.scaleX, y: s.world.y + h.y * s.world.scaleY };
  out.cash = s.cash;
  happy.moving = true; // stay put while we click
  s.tweens.killTweensOf(happy.container);
  return out;
});
await page.mouse.click(bonusSetup.at.x, bonusSetup.at.y);
const bonus = await page.evaluate((setup) => {
  const s = window.__clubNova.scene.getScene('club');
  const out = { ...setup };
  out.paid = s.cash - setup.cash;
  out.noCard = !document.getElementById('infoCard').classList.contains('open');
  out.gone = s.bonuses.length === 0 && s.nextBonusAt > s.time.now + 20000;
  // One left alone fades after about 8 seconds.
  const p = s.patrons.find((q) => !q.leaving && !q.gone);
  p.mood = 95;
  const b2 = s.offerBonus(p);
  out.life = Math.round((b2.expiresAt - s.time.now) / 1000);
  b2.expiresAt = s.time.now - 1;
  s.tickBonuses();
  out.expired = s.bonuses.length === 0;
  s.patrons.forEach((q) => { q.moving = false; });
  return out;
}, bonusSetup);
check('a happy guest holds up a gold coin; clicking it pays $88 and opens no card', bonus.offered && bonus.paid === 88 && bonus.noCard && bonus.gone, JSON.stringify(bonus));
check('an unclaimed bonus fades after about 8 seconds', bonus.life === 8 && bonus.expired, JSON.stringify(bonus));

// Hovering and selecting: what's drawn under the cursor, pixel for pixel.
// Hovering a three-tile booth anywhere glows the whole booth; clicking it
// selects it and outlines its whole footprint; the Edit tools act on it.
const select = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  s.cash += 2000;
  let at = null;
  for (let gy = 2; gy < s.gridH - 3 && !at; gy++) for (let gx = 2; gx < s.gridW - 3 && !at; gx++) {
    if (s.footprintValid(s.getFootprint('blackBooth', 0, gx, gy), 'blackBooth')) at = [gx, gy];
  }
  const rec = s.restoreProp('blackBooth', 0, at);
  out.tiles = rec.tiles.length;
  // Keep guests out of the way for the check.
  const everyone = s.patrons;
  s.patrons = [];
  // A point on the booth's picture far from its anchor tile.
  const img = rec.gameObject;
  const b = img.getBounds();
  const pts = [];
  for (let fx = 0.1; fx <= 0.9; fx += 0.1) for (let fy = 0.2; fy <= 0.9; fy += 0.1) {
    pts.push({ x: b.x + b.width * fx, y: b.y + b.height * fy }); // getBounds() is already in screen space
  }
  const onIt = pts.filter((p) => { const h = s.objectAt(p.x, p.y); return h && h.target === rec; });
  out.hitPoints = onIt.length;
  const p = onIt[onIt.length - 1];
  s.updateHoverObject(p);
  out.glow = s.hovered && s.hovered.target === rec && (!img.preFX || !!img.selectGlow);
  s.clickObject(p);
  out.selected = s.selected && s.selected.target === rec && s.selectionOutline.commandBuffer.length > 0;
  s.clearSelection();
  out.cleared = !s.selected && (!img.preFX || !img.selectGlow);
  // Edit > Move picks up the whole booth from anywhere on it.
  s.setDockTab('edit');
  s.editTool = 'move';
  s.clickObject(p);
  out.pickedUp = !s.placed[`${at[0]},${at[1]}`] && s.selectedProp === 'blackBooth';
  s.deselectProp();
  s.setDockTab('inventory');
  s.patrons = everyone;
  return out;
});
check('hovering any part of a three-tile booth glows the whole booth; clicking selects it and outlines its footprint', select.tiles === 9 && select.hitPoints > 3 && select.glow && select.selected && select.cleared, JSON.stringify(select));
check('in Edit, clicking anywhere on the booth picks the whole booth up', select.pickedUp, JSON.stringify(select));

// Capacity: 8 guests in a new club; more as popularity grows (not by
// expanding), as long as the room holds them. Happy visits raise popularity,
// storming out lowers it. Shown as "n/max" over a Guests label.
const capacity = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const [w, h, pop, lvl] = [s.gridW, s.gridH, s.popularity, s.currentLevel];
  const out = {};
  s.gridW = 10; s.gridH = 10; s.popularity = 0; s.currentLevel = 1;
  out.base = s.patronCapacity();
  // Each level adds a place: a level 10 club with a little popularity
  // holds about 20 (the owner found 11 far too few).
  s.currentLevel = 10; s.gridW = 13; s.gridH = 13; s.popularity = 16;
  out.level10 = s.patronCapacity();
  s.currentLevel = 1; s.gridW = 10; s.gridH = 10; s.popularity = 0;
  s.gridW = 12;
  out.expandedOnly = s.patronCapacity();
  s.gridW = 10; s.popularity = 49;
  out.popular = s.patronCapacity();
  s.popularity = 10000;
  out.roomLimit = s.patronCapacity();
  // However big and popular: 32 at most, 40 while a party runs.
  s.gridW = 26; s.gridH = 26;
  out.max = s.patronCapacity();
  const party = s.currentParty;
  s.currentParty = () => ({ key: 'house' });
  out.partyMax = s.patronCapacity();
  s.currentParty = party;
  s.gridW = 10; s.gridH = 10;
  s.popularity = 50;
  s.noteVisitPopularity({ mood: 90 });
  out.happyUp = s.popularity - 50;
  s.noteVisitPopularity({ mood: 10, stormedOut: true });
  out.stormDown = s.popularity - 50 - out.happyUp;
  out.faster = s.popularityArrivalFactor() > 1;
  [s.gridW, s.gridH, s.popularity, s.currentLevel] = [w, h, pop, lvl];
  s.updateUI();
  out.text = document.getElementById('placedVal').textContent;
  out.matches = out.text === `${s.patrons.filter((p) => !p.gone).length}/${s.patronCapacity()}`;
  out.popShown = document.getElementById('popularityVal').textContent === String(s.popularity);
  // Full: nobody else comes in.
  const n0 = s.patrons.length;
  const cap = s.patronCapacity;
  s.patronCapacity = () => s.guestCount();
  s.trySpawnPatron();
  out.fullBlocks = s.patrons.length === n0;
  s.patronCapacity = cap;
  return out;
});
check('8 guests fit a new club; more with each level and as popularity grows (about 20 at level 10; expanding alone adds none), up to what the room holds, 32 at most (40 at a party); happy visits raise popularity and storm-outs lower it', capacity.base === 8 && capacity.expandedOnly === 8 && capacity.level10 === 20 && capacity.popular === 13 && capacity.roomLimit === 20 && capacity.max === 32 && capacity.partyMax === 40 && capacity.happyUp === 3 && capacity.stormDown === -5 && capacity.faster && capacity.matches && capacity.popShown && capacity.fullBlocks, JSON.stringify(capacity));

// A club can only grow a row per wall every couple of levels.
const growth = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  return { l1: s.maxWallAt(1), l3: s.maxWallAt(3), l10: s.maxWallAt(10), l40: s.maxWallAt(40), left60: s.maxWallAt(60, 'left'), right44: s.maxWallAt(44, 'right'), right60: s.maxWallAt(60, 'right') };
});
check('expanding is locked by level: walls of 10 at level 1, 11 at 3, 13 at 10, 20 at 40, then on to 26 by level 58', growth.l1 === 10 && growth.l3 === 11 && growth.l10 === 13 && growth.l40 === 20 && growth.left60 === 26 && growth.right44 === 21 && growth.right60 === 26, JSON.stringify(growth));

// XP for purchases: the first buy of an item gives XP by price (5 to 30);
// buying it again, moving it and selling it give and take nothing, so
// buying and selling can't farm levels.
const buyXp = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  s.cash += 2000;
  s.boughtTypes?.delete('plant');
  const spot = () => { for (let gy = 1; gy < s.gridH - 1; gy++) for (let gx = 1; gx < s.gridW - 1; gx++) if (s.footprintValid(s.getFootprint('plant', 0, gx, gy), 'plant')) return [gx, gy]; return null; };
  let at = spot();
  const xp0 = s.fans;
  s.selectProp('plant');
  s.currentFacing = 0;
  s.placeProp(at[0], at[1]);
  const rec = s.placed[`${at[0]},${at[1]}`];
  out.gained = s.fans - xp0;
  out.expected = Math.round(Math.min(30, Math.max(5, s.currentCost('plant') * 0.05)));
  // A second one: no XP.
  const xp1 = s.fans;
  const at2 = spot();
  s.placeProp(at2[0], at2[1]);
  out.secondFree = s.fans === xp1;
  s.deselectProp();
  // Put it away and place it again: no XP either way.
  s.pickUpProp(rec);
  s.selectFromInventory('plant');
  s.placeProp(at[0], at[1]);
  out.moveFree = s.fans === xp1;
  // Sell both: nothing taken back, and buying again gives nothing.
  s.sellProp(at[0], at[1]);
  s.sellProp(at2[0], at2[1]);
  out.sellKeeps = s.fans === xp1;
  out.saved = s.serializeState().bought.includes('plant');
  s.updateUI();
  out.label = document.querySelector('[data-tip-name="XP"]') !== null && /XP$/.test(document.getElementById('xpText')?.textContent || 'XP');
  return out;
});
check('the first buy of an item gives 5-30 XP by price; a second one, moving and selling give and take nothing', buyXp.gained > 0 && buyXp.gained === buyXp.expected && buyXp.secondFree && buyXp.moveFree && buyXp.sellKeeps && buyXp.saved && buyXp.label, JSON.stringify(buyXp));

// The card's red X stays in its corner with nothing under it, even on a
// bartender's card with a long line of dialogue.
const cardX = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  let bar = s.hireableRecords().find((r) => r.staff) || s.hireableRecords()[0];
  let placedBar = false;
  if (!bar) {
    for (let gy = 1; gy < s.gridH - 3 && !bar; gy++) for (let gx = 1; gx < s.gridW - 1 && !bar; gx++) bar = s.restoreProp('woodBar', 0, [gx, gy]);
    placedBar = true;
  }
  const hired = !bar.staff;
  if (hired) s.attachStaff(bar);
  s.openInfoCard('bartender', bar);
  const quote = document.getElementById('infoQuote');
  quote.textContent = '"Busy night! Three in line, a Drink Rush going, and someone keeps asking for a drink with a tiny umbrella in it."';
  const x = document.getElementById('infoClose').getBoundingClientRect();
  const card = document.getElementById('infoCard').getBoundingClientRect();
  const below = [...document.querySelectorAll('#infoCard .infoTop, #infoCard .infoQuote, #infoCard .infoName, #infoCard .infoRole')]
    .every((el) => { const r = el.getBoundingClientRect(); return r.top >= x.bottom || r.right <= x.left; });
  const hit = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2);
  const out = { below, inCorner: x.top - card.top < 12 && card.right - x.right < 14, clickable: hit && hit.id === 'infoClose' };
  s.closeInfoCard();
  if (hired) s.detachStaff(bar); // leave the club as it was
  if (placedBar) s.removeProp(bar);
  return out;
});
check('the card\'s red X stays in its corner, with the speech bubble and text below it', cardX.below && cardX.inCorner && cardX.clickable, JSON.stringify(cardX));

// The green check finishes what you're doing and closes the panel, leaving
// just the nav bar; clicking an open pad again closes it too.
await page.evaluate(() => window.__clubNova.scene.getScene('club').setDockTab('staff'));
const openStaff = await page.evaluate(() => ({ panel: getComputedStyle(document.getElementById('dockPanel')).display !== 'none', check: getComputedStyle(document.getElementById('storeOk')).display !== 'none' }));
await page.evaluate(() => window.__clubNova.scene.getScene('club').selectProp('woodStool'));
await page.click('#storeOk');
const closedDock = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  return { panel: getComputedStyle(document.getElementById('dockPanel')).display, tabs: [...document.querySelectorAll('.dockTab')].filter((t) => t.offsetParent).length, held: s.selectedProp, tab: s.dockTab };
});
await page.click('#navClub');
await page.click('#navClub');
const toggled = await page.evaluate(() => getComputedStyle(document.getElementById('dockPanel')).display);
await page.click('#navBuild');
await page.click('#storeOk');
const storeClosed = await page.evaluate(() => getComputedStyle(document.getElementById('dockPanel')).display);
check('the green check finishes the action and closes the panel, leaving only the nav bar', openStaff.panel && openStaff.check && closedDock.panel === 'none' && closedDock.tabs === 5 && !closedDock.held && closedDock.tab === null && storeClosed === 'none', JSON.stringify({ openStaff, closedDock, storeClosed }));
check('clicking an open tab again closes it', toggled === 'none', toggled);

// The doorway stays clear: arrivals walk to a clear spot inside first,
// nobody picks the doorway to stand, dance or chat on, and the guard
// stands just out of it.
const doorway = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const zone = new Set(s.doorZone());
  const door = s.doorTile();
  out.zone = zone.has(`${door.gx},${door.gy}`) && zone.size >= 4;
  const cap = s.patronCapacity;
  s.patronCapacity = () => 99;
  s.patrons.filter((q) => q.gx === door.gx && q.gy === door.gy).forEach((q) => { q.gx = -50; });
  s.trySpawnPatron();
  s.patronCapacity = cap;
  const p = s.patrons[s.patrons.length - 1];
  out.walksIn = p.entering && !zone.has(`${p.targetGx},${p.targetGy}`) && p.nextMoveAt - s.time.now < 500;
  // Wandering never stops in the doorway.
  let inDoor = 0;
  for (let i = 0; i < 200; i++) { s.pickWanderTile(p); if (zone.has(`${p.targetGx},${p.targetGy}`)) inDoor += 1; }
  out.wanderClear = inDoor === 0;
  out.guardClear = !s.guard || !zone.has(`${s.guardPost()[0]},${s.guardPost()[1]}`);
  // Once in, they pick an activity.
  [p.gx, p.gy] = [p.targetGx, p.targetGy];
  p.moving = false;
  s.arriveForActivity(p);
  out.arrived = !p.entering;
  s.startPatronDeparture(p);
  return out;
});
check('the doorway stays clear: arrivals walk in to a clear spot first, and nobody idles in the doorway', doorway.zone && doorway.walksIn && doorway.wanderClear && doorway.guardClear && doorway.arrived, JSON.stringify(doorway));

// Floors in Edit: a painted floor tile can be moved (laid again for free)
// or sold (half back, its XP taken back), and a dance floor tile too;
// the basic floor shows underneath.
const floorEdit = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  s.cash += 500;
  let a = null;
  let b = null;
  for (let gy = 3; gy < s.gridH - 1 && !b; gy++) for (let gx = 3; gx < s.gridW - 1 && !b; gx++) {
    if (s.placed[`${gx},${gy}`] || s.floorPaint[`${gx},${gy}`]) continue;
    if (!a) a = [gx, gy]; else if (gx !== a[0] || gy !== a[1]) b = [gx, gy];
  }
  s.selectProp('fpConcrete');
  s.paintFloor(a[0], a[1]);
  s.deselectProp();
  s.setDockTab('edit');
  s.editTool = 'move';
  const cash0 = s.cash;
  out.pickedUp = s.editClick(a[0], a[1]) && !s.floorPaint[`${a[0]},${a[1]}`] && s.selectedProp === 'fpConcrete' && s.holdingFromInventory;
  s.paintFloor(b[0], b[1]);
  out.movedFree = s.floorPaint[`${b[0]},${b[1]}`] === 'fpConcrete' && s.cash === cash0 && !s.selectedProp;
  s.editTool = 'sell';
  const xp0 = s.fans;
  const cash1 = s.cash;
  s.editClick(b[0], b[1]);
  out.sold = !s.floorPaint[`${b[0]},${b[1]}`] && s.cash > cash1 && s.fans <= xp0 && !s.floorPaintImages[`${b[0]},${b[1]}`];
  // A dance floor tile: put away like furniture.
  s.editTool = 'store';
  const dance = s.restoreProp('basicFloor', 0, a);
  const inv0 = s.inventoryCount('basicFloor');
  s.editClick(a[0], a[1]);
  out.danceStored = !s.placed[`${a[0]},${a[1]}`] && s.inventoryCount('basicFloor') === inv0 + 1 && !!dance;
  s.addToInventory('basicFloor', -1);
  s.editTool = 'move';
  s.closeDock();
  return out;
});
check('in Edit, floor tiles can be moved (free), sold or put away, showing the basic floor underneath', floorEdit.pickedUp && floorEdit.movedFree && floorEdit.sold && floorEdit.danceStored, JSON.stringify(floorEdit));

// Admiring decorations: a guest walks up to a decoration, looks at it
// for about 3 s, says WOW! or OUU! and offers a tip to click; they won't
// tip for the same decoration again for a while.
const admire = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  let at = null;
  for (let gy = 3; gy < s.gridH - 2 && !at; gy++) for (let gx = 3; gx < s.gridW - 2 && !at; gx++) {
    if (s.footprintValid(s.getFootprint('woodSpeaker', 0, gx, gy), 'woodSpeaker')) at = [gx, gy];
  }
  const rec = s.restoreProp('woodSpeaker', 0, at);
  const cap = s.patronCapacity;
  s.patronCapacity = () => 99;
  const door = s.doorTile();
  s.patrons.filter((q) => q.gx === door.gx && q.gy === door.gy).forEach((q) => { q.gx = -50; });
  s.trySpawnPatron();
  s.patronCapacity = cap;
  const p = s.patrons[s.patrons.length - 1];
  p.entering = false;
  [p.gx, p.gy] = [at[0] + 2, at[1] + 2];
  p.moving = false;
  // Pick this speaker (others may be in the club too).
  let tries = 0;
  do { p.activity = null; s.beginActivity(p, 'admire'); tries += 1; } while (p.activity && p.activity.rec !== rec && tries < 50);
  out.going = !!p.activity && p.activity.kind === 'admire' && p.activity.rec === rec;
  const t = [p.targetGx, p.targetGy];
  out.besideIt = Math.max(Math.abs(t[0] - at[0]), Math.abs(t[1] - at[1])) === 1;
  [p.gx, p.gy] = t;
  s.arriveForActivity(p);
  out.looks = Math.round((p.activity.until - s.time.now) / 1000) === 3;
  const n0 = (s.bonuses || []).length;
  s.tickActivity(p);
  out.notYet = (s.bonuses || []).length === n0;
  p.activity.until = s.time.now - 1;
  s.tickActivity(p);
  const tip = (s.bonuses || []).find((b) => b.patron === p && b.kind === 'tip');
  out.tip = !!tip && tip.amount >= 5;
  // Clicking the coin pays the tip.
  const cash0 = s.cash;
  s.followBonus();
  const sx = s.world.x + tip.holder.x * s.world.scaleX;
  const sy = s.world.y + tip.holder.y * s.world.scaleY;
  out.paid = s.clickBonus({ x: sx, y: sy }) && s.cash - cash0 === tip.amount;
  // Not again for this decoration for a while.
  let again = false;
  for (let i = 0; i < 30; i++) { const spot = s.admireSpot(p); if (spot && spot.rec === rec) again = true; }
  out.cooldown = !again;
  s.startPatronDeparture(p);
  s.removeProp(rec);
  return out;
});
check('a guest admires a decoration for ~3 s, then WOW!/OUU! with a tip to click, and not again soon', admire.going && admire.besideIt && admire.looks && admire.notYet && admire.tip && admire.paid && admire.cooldown, JSON.stringify(admire));

// Nobody hangs about at the ends of a bar, and wanderers pick quiet spots.
const spread = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const group = s.barGroups()[0];
  if (!group) return { noBar: true };
  const off = s.keepOffTiles();
  const first = group[0];
  const along = first.facing === 90 || first.facing === 270 ? [0, 1] : [1, 0];
  const ends = [];
  for (const unit of [group[0], group[group.length - 1]]) for (const [x, y] of unit.tiles) {
    for (const d of [-1, 1]) { const k = `${x + along[0] * d},${y + along[1] * d}`; if (!s.placed[k] && s.inGrid(x + along[0] * d, y + along[1] * d)) ends.push(k); }
  }
  out.endsOff = ends.length > 0 && ends.every((k) => off.has(k));
  out.crowdFn = typeof s.crowdAt === 'function' && typeof s.leastCrowded === 'function';
  return out;
});
check('nobody idles at the ends of a bar, and guests pick the quieter spots', spread.noBar || (spread.endsOff && spread.crowdFn), JSON.stringify(spread));

// The + and - keys change the zoom and stay within limits.
const zoom0 = await page.evaluate(() => window.__clubNova.scene.getScene('club').world.scaleX);
await page.evaluate(() => { const s = window.__clubNova.scene.getScene('club'); s.zoomTo(s.world.scaleX / 0.85); });
const zoom1 = await page.evaluate(() => window.__clubNova.scene.getScene('club').world.scaleX);
await page.evaluate(() => { const s = window.__clubNova.scene.getScene('club'); for (let i = 0; i < 20; i++) s.zoomTo(s.world.scaleX * 0.85); });
const zoom2 = await page.evaluate(() => window.__clubNova.scene.getScene('club').world.scaleX);
check('zooming in and out stays within limits', zoom1 > zoom0 && Math.abs(zoom2 - 0.6) < 1e-6, `${zoom0.toFixed(2)} -> ${zoom1.toFixed(2)} -> ${zoom2.toFixed(2)}`);

// Dance floors: fifteen designs, the animated ones move only while the DJ
// plays, and a Step Floor lights up under a patron.
const floors = await page.evaluate(async () => {
  const s = window.__clubNova.scene.getScene('club');
  const styles = ['basic', 'plain', 'checker', 'softGlow', 'parquet', 'bluePulse', 'pinkPulse', 'twoTone', 'glow', 'lightUp', 'neonRings', 'wave', 'rainbow', 'step', 'galaxy'];
  const missing = styles.filter((k) => !s.textures.exists(`floor_${k}_0`));
  const wave = s.restoreProp('waveFloor', 0, [9, 9]);
  const step = s.restoreProp('stepFloor', 0, [10, 9]);
  const music = s.musicPlaying();
  const flowing = [[8, 9], [8, 10], [9, 10], [10, 10], [11, 10]].map(([x, y], i) => s.restoreProp(i % 2 ? 'rainbowFloor' : 'waveFloor', 0, [x, y]));
  const frames = new Set();
  const broken = new Set();
  for (let i = 0; i < 30; i++) {
    s.animateFloors();
    frames.add(wave.gameObject.floorFrame);
    for (const rec of flowing) if (rec.gameObject.texture.key === '__MISSING') broken.add(rec.type);
  }
  const patron = s.patrons.find((p) => !p.gone);
  let lit = null;
  if (patron) { patron.gx = 10; patron.gy = 9; s.animateFloors(); lit = step.gameObject.floorFrame; }
  return { missing, music, waveFrames: frames.size, lit, broken: [...broken] };
});
check('all fifteen dance floor designs are drawn', floors.missing.length === 0, floors.missing.join(', ') || '15 of 15');
check('an animated floor moves while the DJ plays', floors.music && floors.waveFrames > 3, `${floors.waveFrames} frames`);
check('every animated floor tile always has a picture', floors.broken.length === 0, floors.broken.join(', ') || 'none blank');
check('a Step Floor lights up under a patron', floors.lit === 7, `frame ${floors.lit}`);

// Wallpaper: pick one in the shop, click a wall section to paint it.
const wallXY = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  s.selectProp('wpPaint');
  const paint = s.paintWall.bind(s);
  s.paintCosts = [];
  s.paintWall = (section) => { const before = s.cash; paint(section); s.paintCosts.push(before - s.cash); };
  // Middle of right-wall section 3, half way up.
  const { x, y } = s.wallSectionOrigin('R3');
  const lx = x + 12, ly = y + 80;
  return { x: s.world.x + lx * s.world.scaleX, y: s.world.y + ly * s.world.scaleY, hit: s.wallSectionAt(lx, ly) };
});
await page.mouse.move(wallXY.x, wallXY.y);
await page.mouse.click(wallXY.x, wallXY.y);
await page.waitForTimeout(150);
const wall = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const saved = JSON.parse(localStorage.getItem('clubNovaSave_v2'));
  const img = s.wallImages && s.wallImages.R3;
  s.wallpaper.L1 = 'wpLed'; s.drawWallSection('L1', 'wpLed');
  const frames = new Set();
  for (let i = 0; i < 10; i++) { s.animateFloors(); frames.add(s.wallImages.L1.wallFrame); }
  s.deselectProp();
  delete s.paintWall;
  return { costs: s.paintCosts, painted: s.wallpaper.R3, saved: saved.wallpaper && saved.wallpaper.R3, visible: !!img && img.texture.key !== '__MISSING', ledFrames: frames.size };
});
check('clicking a wall paints it with wallpaper ($10)', wall.painted === 'wpPaint' && wall.costs.join() === '10' && wall.visible, `${wallXY.hit} -> ${wall.painted}, paid ${wall.costs.join()}`);
check('wallpaper is saved', wall.saved === 'wpPaint');
check('animated wallpaper moves while the DJ plays', wall.ledFrames > 3, `${wall.ledFrames} frames`);

// The door is near the back of the left wall, where the line outside
// leads; its tile can't be blocked with furniture (floor tiles are fine).
const door = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const d = s.doorTile();
  const free = !s.placed[`${d.gx},${d.gy}`];
  return { at: [d.gx, d.gy], size: [s.gridW, s.gridH], solid: s.footprintValid([[d.gx, d.gy]], 'plant'), floor: !free || s.footprintValid([[d.gx, d.gy]], 'dance') };
});
check('the door is near the back of the left wall, and furniture can\'t block it', door.at[0] === 0 && door.at[1] === 1 && door.solid === false && door.floor === true, JSON.stringify(door));

// Mood lighting: the room is dimmed. Glows under lights are switched off
// for now (MOOD_LIGHTING.glows), so a lava lamp casts none.
const lighting = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const shaded = s.floorShade.commandBuffer.length > 0 && s.wallShade.commandBuffer.length > 0;
  s.cash += 1000;
  const lamp = s.restoreProp('lavaLamp', 0, [11, 6]);
  const glow = !!lamp.lightPool;
  s.sellProp(11, 6);
  return { shaded, glow };
});
check('the room is dimmed, with no glows under lights', lighting.shaded && !lighting.glow, JSON.stringify(lighting));

// Bar lines: customers take every service spot along a long bar, then
// wait in rows behind them and step up when a spot frees. Bartenders walk
// along the bar to a customer, one per spot, and take 3 s to serve. Nobody
// gives up before 20 s; after that some walk off angry.
const queue = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  s.cash += 1000;
  const allow = s.bartenderAllowance;
  s.bartenderAllowance = () => 5;
  const barA = s.restoreProp('woodBar', 0, [6, 6]);
  const barB = s.restoreProp('woodBar', 0, [7, 6]);
  const others = s.staffableRecords().filter((r) => r.staff && r.staff.kind === 'bartender' && !s.barGroup(barA).includes(r));
  others.forEach((r) => s.detachStaff(r)); // only this bar is open
  s.hireStaff(barA);
  out.group = s.barGroup(barA).length === 2;
  const cap = s.patronCapacity;
  s.patronCapacity = () => 99;
  const door = s.doorTile();
  const spawn = () => {
    const block = s.patrons.filter((p) => p.gx === door.gx && p.gy === door.gy);
    block.forEach((p) => { p.gx = -50; });
    s.trySpawnPatron();
    block.forEach((p) => { p.gx = door.gx; });
    const p = s.patrons[s.patrons.length - 1];
    p.gx = 6; p.gy = 12; p.moving = false;
    return p;
  };
  const guests = [spawn(), spawn(), spawn(), spawn()];
  s.patronCapacity = cap;
  // Everyone else stays away from this bar for the check.
  for (const p of s.patrons) if (!guests.includes(p) && p.queue && s.barGroup(barA).includes(p.queue)) s.leaveBarQueue(p);
  guests.forEach((p, i) => { s.joinBarQueue(p); p.queuedAt = s.time.now + i; });
  s.refreshBarLine(s.barGroup(barA));
  const where = (p) => `${p.targetGx},${p.targetGy}`;
  out.spots = guests.slice(0, 2).map(where).sort().join(' ');
  out.waiting = guests.slice(2).map(where).sort().join(' ');
  out.spotsOk = out.spots === '6,9 7,9' && guests[0].atSpot && guests[1].atSpot;
  out.lineOk = out.waiting === '6,10 7,10' && !guests[2].atSpot;
  // One leaves: the longest waiter steps up to the free spot.
  const freed = where(guests[0]);
  s.leaveBarQueue(guests[0]);
  out.stepUp = guests[2].atSpot && where(guests[2]) === freed;
  // Someone still walking to the counter may have their drink started,
  // but it's only handed over once they stand on their spot.
  guests[1].moving = true;
  s.tickBars();
  const early = guests[1].servedBy;
  const sold0 = s.drinksSold || 0;
  if (early) { early.task.phase = 'serve'; early.task.until = s.time.now - 1; }
  s.tickBars();
  out.notWhileWalking = !!early && (s.drinksSold || 0) === sold0 && !!guests[1].queue;
  if (early) s.releaseBartender(early);
  guests[1].readyToOrder = false;
  guests[1].moving = false;
  // Two bartenders, two customers ready: each takes a different spot.
  s.hireStaff(barB);
  const ready = [guests[1], guests[2]];
  for (const p of ready) { [p.gx, p.gy] = [p.targetGx, p.targetGy]; s.waitInLine(p); }
  out.ready = ready.every((p) => p.readyToOrder);
  s.tickBars();
  const staff = s.barGroup(barA).filter((u) => u.staff).map((u) => u.staff);
  out.claimed = staff.every((b) => b.task) && staff[0].task.unit !== staff[1].task.unit
    && staff.every((b) => b.task.unit.claimedBy === b && b.task.patron.servedBy === b);
  // Mixing takes about 3 seconds; it's handed over once they're there.
  const drinks0 = s.drinksSold || 0;
  for (const b of staff) {
    s.tweens.killTweensOf(b.container);
    b.atUnit = b.task.unit;
    b.task.phase = 'serve';
    b.task.until = s.time.now + 3000;
  }
  s.tickBars();
  out.notYet = (s.drinksSold || 0) === drinks0;
  for (const b of staff) b.task.until = s.time.now - 1;
  s.tickBars();
  // Both served; the last one in line is called up and their drink started.
  out.served = (s.drinksSold || 0) - drinks0 === 2 && ready.every((p) => !p.queue) && staff.every((b) => !b.task || b.task.patron === guests[3]);
  for (const b of staff) if (b.task) s.releaseBartender(b);
  guests[3].servedBy = null;
  // Patience: nobody gives up before 20 s; after that some do, angrily.
  const w = guests[3];
  out.w = { queue: !!w.queue, atSpot: w.atSpot };
  w.patient = false; w.patienceCheckAt = 0;
  w.queuedAt = s.time.now - 10000;
  const rnd = Math.random;
  Math.random = () => 0.01;
  s.checkBarPatience(s.barGroup(barA));
  out.stillWaiting = !!w.queue;
  w.queuedAt = s.time.now - 25000;
  w.reactingUntil = 0;
  s.checkBarPatience(s.barGroup(barA));
  Math.random = rnd;
  out.gaveUp = !w.queue && w.reactingUntil > s.time.now;
  for (const p of guests) { if (p.queue) s.leaveBarQueue(p); s.startPatronDeparture(p); }
  s.removeProp(barB); // barA stays, staffed, for the checks below
  others.forEach((r) => s.attachStaff(r)); // the club's own bar back to work
  s.bartenderAllowance = allow;
  return out;
});
check('customers fill every spot along a long bar, then wait in rows behind and step up', queue.group && queue.spotsOk && queue.lineOk && queue.stepUp, JSON.stringify(queue));
check('bartenders each claim a different customer, mix while they walk up, and hand the drink over only once they stand there', queue.notWhileWalking && queue.ready && queue.claimed && queue.notYet && queue.served, JSON.stringify(queue));
check('nobody gives up on the bar before 20 s; after that some walk off angry', queue.stillWaiting && queue.gaveUp, JSON.stringify(queue));

// When every bar line is full, thirsty guests carry on and don't mind;
// when there's room, the longest thirsty are called up first (the owner's
// idea, October 2026).
const turns = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const ps = s.patrons.filter((p) => !p.gone && !p.leaving && !p.queue && !p.arguing).slice(0, 2);
  if (ps.length < 2) return { skipped: true };
  const [a, b] = ps;
  const saved = ps.map((p) => [p.thirstyAt, p.mood, p.thirstSince]);
  const now = s.time.now;
  a.thirstyAt = now - 90000; b.thirstyAt = now - 60000;
  for (const p of s.patrons) if (p !== a && p !== b && !p.gone) p.__t = p.thirstyAt, p.thirstyAt = now + 1e6;
  const room = s.barLineRoom;
  const out = {};
  s.barLineRoom = () => 0; s.barTurnCache = null;
  out.fullNobody = !s.mayGoForDrink(a) && !s.mayGoForDrink(b) && s.barsFull();
  // The same 5 s of mood from the same start, with and without thirst, so
  // boredom and the rest don't count: thirst alone must cost nothing while
  // every line is full, and something once there's room.
  const fun0 = a.fun, next0 = a.nextMoveAt, thirsty0 = a.thirstyAt;
  const moodRun = (thirsty) => {
    a.fun = fun0; a.mood = 80; a.nextMoveAt = next0;
    a.thirstyAt = thirsty ? thirsty0 : now + 1e6; a.thirstSince = thirsty ? now - 60000 : null;
    s.updatePatronMood(a, 5);
    return a.mood;
  };
  const calm = moodRun(false);
  out.full = moodRun(true);
  out.calm = calm;
  out.noUpset = out.full >= calm - 1e-6;
  s.barLineRoom = () => 1; s.barTurnCache = null;
  out.room = moodRun(true);
  out.hurtsWithRoom = out.room < calm;
  a.fun = fun0; a.nextMoveAt = next0; a.thirstyAt = thirsty0;
  out.oneGoes = s.mayGoForDrink(a) && !s.mayGoForDrink(b);
  s.barLineRoom = room; s.barRoomAt = null;
  ps.forEach((p, i) => { [p.thirstyAt, p.mood, p.thirstSince] = saved[i]; });
  for (const p of s.patrons) if (p.__t !== undefined) { p.thirstyAt = p.__t; delete p.__t; }
  return out;
});
check('with every bar line full, thirsty guests carry on without minding; when there is room the longest thirsty go first', turns.skipped || (turns.fullNobody && turns.noUpset && turns.hurtsWithRoom && turns.oneGoes), JSON.stringify(turns));

// Regular floors: pick one and click (or drag across) tiles to paint them.
// It's saved, and patrons don't dance on it.
await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  s.cash += 500;
  s.selectProp('fpConcrete');
  const paint = s.paintFloor.bind(s);
  s.paintCosts = [];
  s.paintFloor = (gx, gy) => { const before = s.cash; const done = paint(gx, gy); if (done) s.paintCosts.push(before - s.cash); return done; };
});
{
  const a = await tileXY(3, 9);
  const b = await tileXY(4, 9);
  await page.mouse.move(a.x, a.y); await page.mouse.move(a.x + 1, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(150);
}
const paint = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const saved = JSON.parse(localStorage.getItem('clubNovaSave_v2')).floorPaint || {};
  const r = { a: s.floorPaint['3,9'], b: s.floorPaint['4,9'], costs: s.paintCosts, saved: saved['3,9'], dance: s.isDanceFloorTile(3, 9) };
  delete s.paintFloor;
  s.deselectProp();
  return r;
});
check('dragging paints a stroke of floor ($5 a tile)', paint.a === 'fpConcrete' && paint.b === 'fpConcrete' && paint.costs.length >= 2 && paint.costs.every((c) => c === 5), JSON.stringify(paint));
// Dance floors are laid the same way: hold and drag lays a stroke of tiles.
await page.evaluate(() => { const s = window.__clubNova.scene.getScene('club'); s.cash += 500; s.selectProp('basicFloor'); });
{
  const a = await tileXY(6, 8);
  const b = await tileXY(8, 8);
  await page.mouse.move(a.x, a.y); await page.mouse.move(a.x + 1, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(150);
}
const danceDrag = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const laid = ['6,8', '7,8', '8,8'].filter((k) => s.placed[k] && s.placed[k].type === 'basicFloor');
  for (const k of laid) s.removeProp(s.placed[k]);
  s.deselectProp();
  return { laid: laid.length };
});
check('holding a dance floor, dragging lays a stroke of tiles', danceDrag.laid >= 2, JSON.stringify(danceDrag));
check('painted floor is saved, and isn\'t a dance floor', paint.saved === 'fpConcrete' && !paint.dance, JSON.stringify(paint));

// Seating: every piece has its art, and a patron can sit on a couch (drawn
// on top of it when facing the camera, else between its two layers), feel better for it, and get up again.
const seating = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const keys = ['woodStool', 'couch', 'table', 'barStool', 'leatherCouch', 'vipLounge', 'blackBooth', 'goldBooth'];
  const missing = keys.filter((k) => !(k === 'table' ? s.hasAnySprite(k) : s.hasLayerSprites(k)));
  const couch = s.restoreProp('couch', 0, [1, 11]);
  const p = s.patrons.find((q) => !q.leaving && !q.gone);
  if (!couch || !p) return { missing, error: !couch ? 'no couch' : 'no patron' };
  s.tweens.killTweensOf(p.container);
  p.moving = false;
  s.releaseSeat(p);
  const claimed = s.claimSeat(p);
  s.sitDown(p);
  const d = p.container.depth;
  const lo = Math.min(couch.gameObject.depth, couch.frontObject.depth);
  const hi = Math.max(couch.gameObject.depth, couch.frontObject.depth);
  // Facing the camera: on top of the whole piece; facing away: between its layers.
  const between = p.container.patronDir === 'back' ? d > lo && d < hi : d > hi;
  const taken = couch.seatTaken.includes(p);
  const sitAnim = !p.container.patronSprite || /^sit(talk)?_/.test(String(p.container.patronAnimState));
  const fun0 = p.fun;
  s.updatePatronMood(p, 2);
  const funUp = p.fun > fun0;
  s.releaseSeats(couch);
  return { missing, claimed, sitting: between && taken, sitAnim, funUp, freed: !p.sitting && !p.seat && couch.seatTaken.length === 0 };
});
check('all eight seating pieces have their art', seating.missing.length === 0, seating.missing.join(', ') || '8 of 8');
check('a patron sits on a couch, layered right', seating.claimed && seating.sitting, JSON.stringify(seating));
check('sitting cheers a patron up', seating.funUp);
check('a seated patron plays the sit animation', seating.sitAnim);
check('selling or turning seating gets everyone up', seating.freed);

// The newer booths and sofas: every one has its art; the Wood Lounge
// takes 3 x 2 tiles.
const moreSeats = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const keys = ['woodLounge', 'tulipLounge', 'galaxyPods', 'chesterfield', 'cubeBench', 'gemLounge'];
  const missing = keys.filter((k) => !s.hasLayerSprites(k));
  const wood = s.restoreProp('woodLounge', 0, [1, 13]);
  const out = { missing, woodTiles: wood ? wood.tiles.length : 0 };
  if (wood) s.removeProp(wood);
  return out;
});
check('the newer booths and sofas all have their art', moreSeats.missing.length === 0, moreSeats.missing.join(', ') || 'all there');
// The October 2026 pieces: club tables, chairs and stools, plants, the black
// pool table and the 3D wall decorations all have their pictures.
const club26 = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const keys = ['blackStool', 'clubChair', 'tubChair', 'blackTable', 'highTop', 'glassTable', 'snakePlant', 'monstera', 'bamboo', 'poolBlack',
    'hangingFern', 'pendantLights', 'ledPoleCyan', 'ledPolePink', 'neonHeart', 'wallSpeaker', 'fairyLights', 'vineWall', 'bottleShelf', 'luxBottleShelf', 'stripeL'];
  return { missing: keys.filter((k) => !s.hasAnySprite(k)), stripe: s.getFootprint('stripeL', 0, 0, 0).length, cut: ['stripeCorner', 'stripeBooth'].every((k) => { try { return !s.hasAnySprite(k); } catch (e) { return true; } }) };
});
check('the new tables, chairs, stools, plants, black pool table and wall decorations have their art; the Stripe Booth is one 3 x 3 L-shaped piece (no separate sections or corner)', club26.missing.length === 0 && club26.stripe === 9 && club26.cut, JSON.stringify(club26));

// Wall decorations hang low, in the middle or high (picked before hanging,
// changed with the Edit tools' Turn), drawn bigger but inside the wall, and
// the height is saved.
const wallLevels = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const cash = s.cash;
  s.cash = 1e6;
  for (const sec of ['R1', 'R2']) s.removeWallDecor(sec);
  s.addToInventory('neonHeart', 1); // from storage, so the level doesn't matter
  s.selectedProp = 'neonHeart';
  s.holdingFromInventory = true;
  s.setHeldWallLevel('high');
  const bar = document.getElementById('wallHeightBar');
  const barShown = !bar.hidden && bar.querySelector('.on')?.dataset.level === 'high';
  s.placeWallDecor('R1');
  const top = (sec) => { const img = s.wallDecorImages[s.wallDecorAnchor(sec)]; return img.y + s.opaqueBox(img.texture.key).top * img.scaleY; };
  const high = top('R1');
  s.editWallDecor('R1', 'rotate'); // high -> low
  const low = top('R1');
  const level = s.wallDecorLevelOf('R1');
  const saved = s.serializeState();
  s.selectedProp = null;
  s.updateWallHeightBar();
  const out = { barShown, high: Math.round(high), low: Math.round(low), level, barHidden: bar.hidden,
    savedLevel: saved.wallDecor['R1:low'] === 'neonHeart' ? 'low' : null };
  // Pieces stack on one section at different heights if they don't
  // overlap (the owner's ask): fairy lights in the middle and above, but a
  // full-height LED pole can't share.
  s.removeWallDecor('R1');
  s.addToInventory('fairyLights', 2);
  s.selectedProp = 'fairyLights';
  s.holdingFromInventory = true;
  s.setHeldWallLevel('mid');
  out.stackMid = s.placeWallDecor('R1');
  s.setHeldWallLevel('high');
  out.stackHigh = s.placeWallDecor('R1');
  s.addToInventory('ledPoleCyan', 1);
  s.selectedProp = 'ledPoleCyan';
  s.holdingFromInventory = true;
  s.setHeldWallLevel('low');
  out.poleRefused = s.placeWallDecor('R1') === false;
  s.selectedProp = null;
  s.updateWallHeightBar();
  // The pointer picks which of the stacked ones an Edit tool takes.
  const hi = s.wallDecorSpot('R1', 'fairyLights', 'high');
  out.pickHigh = s.wallDecorAnchor('R1', hi.y + hi.h / 2) === 'R1:high';
  out.bothSaved = s.serializeState().wallDecor['R1:high'] === 'fairyLights' && s.serializeState().wallDecor['R1:mid'] === 'fairyLights';
  s.removeWallDecor('R1:high'); s.removeWallDecor('R1:mid');
  // An older save keyed by section, its height apart, still loads.
  s.restoreWallDecor({ R1: 'neonHeart' }, { R1: 'high' });
  out.oldSave = s.wallDecor['R1:high'] === 'neonHeart';
  s.removeWallDecor('R1');
  s.cash = cash;
  return out;
});
check('a wall decoration hangs at the height picked (Low / Middle / High bar), Turn moves it, and the height is saved',
  wallLevels.barShown && wallLevels.high < wallLevels.low - 10 && wallLevels.level === 'low' && wallLevels.barHidden && wallLevels.savedLevel === 'low', JSON.stringify(wallLevels));
check('wall decorations stack on one section at heights where they don\'t overlap, the pointer picks which, and old saves load',
  wallLevels.stackMid && wallLevels.stackHigh && wallLevels.poleRefused && wallLevels.pickHigh && wallLevels.bothSaved && wallLevels.oldSave, JSON.stringify(wallLevels));
check('the Wood Lounge takes 3 x 2 tiles', moreSeats.woodTiles === 6, String(moreSeats.woodTiles));
// The nightclub batch of booths (October 2026): art, seats, VIP booths.
const clubSeats = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const keys = ['beanBags', 'stripeL', 'bottleSectional', 'onyxBooth', 'ringBooth', 'crystalBooth'];
  const out = { missing: keys.filter((k) => !s.hasLayerSprites(k)), seats: {},  };
  for (const k of keys) {
    let rec = null;
    for (let gy = 1; gy < s.gridH - 3 && !rec; gy++) for (let gx = 1; gx < s.gridW - 3 && !rec; gx++) {
      if (s.footprintValid(s.getFootprint(k, 0, gx, gy), k)) rec = s.restoreProp(k, 0, [gx, gy]);
    }
    let n = 0;
    if (rec) { try { while (n < 9 && s.seatSpot(rec, n)) n++; } catch (e) { /* past the last seat */ } }
    out.seats[k] = rec ? n : -1;
    if (rec) s.removeProp(rec);
  }
  return out;
});
check('the nightclub booths have their art and seats (bean bags 2, booths 4 or 5)', clubSeats.missing.length === 0 && clubSeats.seats.beanBags === 2
  && ['stripeL', 'bottleSectional', 'onyxBooth', 'ringBooth'].every((k) => clubSeats.seats[k] === 4) && clubSeats.seats.crystalBooth === 5, JSON.stringify(clubSeats));

// Decorations: the first ones have their sprites, and one can be placed and
// rotated like any other prop.
const decor = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const keys = ['plant', 'woodSpeaker', 'discoBall', 'velvetRope', 'lavaLamp', 'speakerTower',
    'neonSign', 'glowTube', 'poolTable', 'spotlight', 'aquarium', 'neonSpeaker', 'trophy', 'luckyCat'];
  const missing = keys.filter((k) => !s.hasAnySprite(k));
  const pool = s.restoreProp('poolTable', 90, [10, 2]);
  return { missing, poolTiles: pool ? pool.tiles.length : 0, poolTex: pool && pool.gameObject.texture.key };
});
check('the first decorations all have their art', decor.missing.length === 0, decor.missing.join(', ') || 'all there');
check('the pool table takes three tiles', decor.poolTiles === 3 && decor.poolTex === 'decor_pool_90', `${decor.poolTiles} tiles, ${decor.poolTex}`);
// The October 2026 decorations: each has all four pictures, places, and
// the speaker stacks get bumping cones.
const newDecor = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const models = ['globeLamp', 'globeLampPink', 'crystal', 'crystalPink', 'glowPlinth', 'stack', 'stackPurple', 'partition', 'tank', 'tankBlue', 'robot', 'waterfall', 'pagoda'];
  const missing = models.filter((m) => [0, 90, 180, 270].some((f) => !s.textures.exists(`decor_${m}_${f}`)));
  let spot = null;
  for (let gy = 1; gy < s.gridH - 1 && !spot; gy++) for (let gx = 1; gx < s.gridW - 1 && !spot; gx++) {
    if (s.footprintValid(s.getFootprint('speakerStack', 0, gx, gy), 'speakerStack')) spot = [gx, gy];
  }
  const rec = spot && s.restoreProp('speakerStack', 0, spot);
  const cones = rec?.speakerFx?.cones?.length || 0;
  if (rec) s.removeProp(rec);
  return { missing, cones };
});
check('the new decorations (globe lamp to pagoda) all have their pictures, and the speaker stack bumps four cones', newDecor.missing.length === 0 && newDecor.cones === 4, JSON.stringify(newDecor));

// The street outside: people line up at the rope and go in one by one.
const street = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const before = s.patrons.length;
  // Timers crawl in headless Chromium, so the line may still be empty: put
  // a few people in it straight away.
  while (s.streetQueue.length < 3) s.streetArrival(true);
  const inLine = s.streetQueue.length;
  s.streetQueue.forEach((p) => { p.arrived = true; s.walkStreetQueue(p, true); }); // everyone in their place
  const standing = s.streetQueue.filter((p) => p.arrived && !p.walking);
  const facing = standing.length > 0 && standing.every((p) => p.container.patronDir === 'back');
  const front = s.streetQueue[0];
  if (front) { front.arrived = true; front.walking = false; front.slot = 0; }
  // Make room inside, and clear the doorway.
  s.patronCapacity = () => 99;
  s.patronTileOccupied = () => false;
  s.admitFromLine();
  delete s.patronCapacity;
  delete s.patronTileOccupied;
  const sp = s.streetSpots();
  const slot0 = sp.slot(0);
  // Out on the left sidewalk behind the wall (which hides their legs),
  // starting at the door, everyone facing it.
  const outside = slot0.gx <= sp.t - 2 && Math.abs(slot0.gy - s.doorTile().gy) < 1 && sp.slot(1).gy > slot0.gy
    && s.streetBackLayer.list.includes(s.streetQueueLayer) && facing;
  return { inLine, after: s.streetQueue.length, before, bouncer: !!s.streetBouncer, lamps: s.streetLamps.commandBuffer.length > 0, outside, facing };
});
check('the line stands behind the left wall facing the door, with a bouncer and lamps; the front goes in', street.inLine > 0 && street.after === street.inLine - 1 && street.bouncer && street.lamps && street.outside, JSON.stringify(street));

// Guests have names; clicking one opens their card, and they have no
// lasting thought bubbles. Clicking a bartender shows Bottoms Up!, which doubles their
// speed for a while and then needs to recover. Luxury grows with what you
// place and raises tips.
const people = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const p = s.patrons.find((q) => !q.leaving && !q.gone);
  const screen = (c) => ({ x: s.world.x + c.x * s.world.scaleX, y: s.world.y + (c.y - 30) * s.world.scaleY });
  out.named = !!p.name && / /.test(p.name);
  let at = screen(p.container);
  const everyone = s.patrons;
  s.patrons = [p]; // nobody else standing in front of them
  out.clickedGuest = s.clickPerson(at);
  s.patrons = everyone;
  out.card = document.getElementById('infoCard').classList.contains('open') && document.getElementById('infoName').textContent === p.name;
  out.quote = document.getElementById('infoQuote').textContent;
  // No lasting thought bubbles (only the quick reactions that fade).
  out.bubble = !p.container.bubble && typeof s.updateGuestBubble === 'undefined';
  s.closeInfoCard();
  const bar = s.staffableRecords().find((r) => r.staff && r.staff.kind === 'bartender');
  at = screen(bar.staff.container);
  const crowd = s.patrons;
  s.patrons = []; // nobody standing in front of the bartender
  out.clickedBar = s.clickPerson(at) && s.infoCard && s.infoCard.kind === 'bartender';
  s.patrons = crowd;
  out.barCard = document.getElementById('bottomsUp').offsetParent !== null;
  // Line up three guests and serve them all at once (letting a few more in
  // first if the club is quiet).
  for (let i = 0; i < 6 && s.patrons.filter((q) => !q.leaving && !q.gone).length < 3; i++) {
    const n = s.patrons.length;
    s.trySpawnPatron();
    const fresh = s.patrons[n];
    if (fresh) { fresh.gx += 2 + i; fresh.gy += 1; } // step off the door so the next can come in
  }
  const line = s.patrons.filter((q) => !q.leaving && !q.gone).slice(0, 3);
  for (const q of s.patrons) if (q.queue) s.leaveBarQueue(q);
  for (const q of line) s.joinBarQueue(q);
  // A long line: the bartender says so in a speech bubble (not a banner).
  s.slammedHintAt = 0;
  s.checkSlammedBars();
  out.said = !!bar.staff.speech && s.barGroupQueue(bar).length >= 3;
  // Bottoms Up! doubles the bartender's speed for a while, then recovers.
  const before = s.bartenderSpeed(bar.staff);
  document.getElementById('bottomsUp').click();
  out.fast = before === 1 && s.bartenderSpeed(bar.staff) === 2;
  out.cooling = !s.bottomsUpReady(bar) && s.bottomsUp(bar) === false;
  bar.staff.fastUntil = s.time.now - 1;
  out.backToNormal = s.bartenderSpeed(bar.staff) === 1;
  s.closeInfoCard();
  const lux0 = s.luxury();
  const tip0 = s.luxuryTipFactor();
  const lamp = s.restoreProp('lavaLamp', 0, [14, 14]);
  out.luxuryUp = s.luxury() - lux0;
  out.tipsUp = s.luxuryTipFactor() > tip0;
  s.updateUI();
  out.luxuryShown = document.getElementById('luxuryVal').textContent === String(s.luxury());
  if (lamp) s.removeProp(lamp);
  return out;
});
check('guests have names, and clicking one opens their card', people.named && people.clickedGuest && people.card && people.quote.length > 2, JSON.stringify(people));
check('guests have no lasting thought bubbles over their heads', people.bubble, JSON.stringify(people));
check('a slammed bartender suggests Bottoms Up in a speech bubble; Bottoms Up doubles their speed for a while, then recovers', people.clickedBar && people.barCard && people.said && people.fast && people.cooling && people.backToNormal, JSON.stringify(people));
check('Luxury grows with what you place, shows in the top bar and raises tips', people.luxuryUp > 0 && people.tipsUp && people.luxuryShown, JSON.stringify(people));

// Staff and celebrities have looks of their own (looks.js), and level-up
// pictures show the whole item.
const ownLooks = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const dj = s.clubBooth().staff.container;
  const bar = s.hireableRecords().find((r) => r.staff).staff.container;
  const guard = s.guards[0].container;
  out.names = [dj.lookName, bar.lookName, guard.lookName];
  out.worn = [dj.staffSprite, bar.staffSprite, guard.patronSprite].map((sp) => sp.texture.key);
  out.apart = new Set(out.worn).size === 3 && out.worn.every((k) => /^patron_\d+v\d+$/.test(k));
  out.faces = new Set(['dj', 'bartender:0', 'bartender:1', 'bouncer:0', 'celeb:rico', 'celeb:jett'].map((n) => s.lookPicture(n, true))).size === 6;
  out.notShared = Object.values(s.varietyLive).filter((r) => r.look).length >= 3;
  const box = document.createElement('div');
  box.className = 'unlockPic';
  box.style.backgroundImage = 'url(data:image/gif;base64,R0lGODlhAQABAAAAACw=)';
  document.body.appendChild(box);
  out.fit = getComputedStyle(box).backgroundSize;
  box.remove();
  return out;
});
check('the DJ, bartenders, bouncers and celebrities each have their own look', ownLooks.apart && ownLooks.faces && ownLooks.notShared && /^dj$/.test(ownLooks.names[0]) && ownLooks.names[1].startsWith('bartender') && ownLooks.names[2].startsWith('bouncer'), JSON.stringify(ownLooks));
check('level-up pictures show the whole item, not a corner of it', ownLooks.fit === 'contain', ownLooks.fit);

// Furniture walling off a bar or a guest can't stop the bar for good: a
// spot nobody can walk to isn't used, and a boxed-in guest steps out.
const walledBar = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const bar = s.hireableRecords().find((r) => r.staff);
  const spot = s.barServiceSpot(bar);
  out.open = !!spot;
  out.refused = !s.doorStaysOpen(s.barGroup(bar).map((u) => s.barServiceSpot(u)).filter(Boolean));
  const walls = [];
  const wall = (x, y) => { const k = `${x},${y}`; if (s.inGrid(x, y) && !s.placed[k]) { s.placed[k] = { type: 'standingTable', tiles: [[x, y]], anchor: [x, y], facing: 0, test: true }; walls.push(k); } };
  // Everything next to the bar's front column.
  const column = s.barQueueTiles(bar);
  const inside = new Set(column.map(([x, y]) => `${x},${y}`));
  for (const [x, y] of column) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!inside.has(`${x + dx},${y + dy}`)) wall(x + dx, y + dy);
  s.doorReachTiles = null;
  out.type = !!s.isBlockingProp(...walls[0].split(',').map(Number));
  out.shut = s.barServiceSpot(bar) === null && s.barWaitTiles([bar]).length === 0;
  const p = s.patrons.find((q) => !q.gone && !q.leaving && !q.sitting) || (s.trySpawnPatron(), s.patrons[s.patrons.length - 1]);
  s.tweens.killTweensOf(p.container);
  [p.gx, p.gy] = spot; p.moving = false;
  s.stepGuestsOff(s.placed[walls[0]]);
  out.steppedOut = s.doorReach().has(`${p.gx},${p.gy}`);
  for (const k of walls) delete s.placed[k];
  s.doorReachTiles = null;
  out.opens = !!s.barServiceSpot(bar);
  return out;
});
check('a walled-off bar front is skipped and boxed-in guests step out', walledBar.open && walledBar.refused && walledBar.type && walledBar.shut && walledBar.steppedOut && walledBar.opens, JSON.stringify(walledBar));

// From the owner's screenshots, part two: the DJ's song box (Change, Like),
// seating a guest yourself, the VIP list, and the club's star rating.
const extras = await page.evaluate(async () => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  if (!s.songOrder) s.playSong(s.nextSongIndex()); // the night's first song may not have started yet: then Skip could land on the same one
  const index0 = s.songIndex;
  s.songStartedAt -= 30000;
  document.getElementById('songChange').click();
  // Skip goes to the next song (or starts the only one again).
  out.changed = document.getElementById('songTitle').textContent === s.currentSong().title && s.time.now - s.songStartedAt < 1000
    && (s.songIndex !== index0 || s.songLength() === s.currentSong().lengthMs);
  // The songs are shuffled once a load: a random order, every song once,
  // that then repeats as it is; a new load gets a new order.
  {
    const keep = { order: s.songOrder, pos: s.songPos };
    const run = () => { s.songOrder = null; return [...Array(30)].map(() => s.nextSongIndex()); };
    const picks = run();
    const n = s.songOrder.length;
    const loops = [0, 1, 2].map((r) => picks.slice(r * n, r * n + n).join());
    const loads = [...Array(8)].map(() => run().slice(0, n).join());
    out.shuffle = { n, everySong: new Set(picks.slice(0, n)).size === n, sameOrder: loops.every((l) => l === loops[0]),
      noRepeats: picks.every((i, k) => k === 0 || i !== picks[k - 1]), newOrders: new Set(loads).size > 1,
      notInOrder: loads.some((l) => l !== [...Array(n).keys()].join()) };
    s.songOrder = keep.order; s.songPos = keep.pos;
  }
  // Opened from disk the songs (separate files) can't load: the
  // made-in-code tracks play instead. (Real songs are checked over http
  // at the end.)
  out.diskFallback = !s.currentSong().url && s.songLength() === 60000;
  const fans0 = s.fans;
  document.getElementById('songLike').click();
  document.getElementById('songLike').click();
  out.liked = Math.round((s.fans - fans0) * 10) / 10;
  // Seating: only at VIP booths. With just a couch the button is greyed
  // out; with a Red Velvet Booth the guest goes to it.
  const free = () => s.patrons.find((q) => !q.leaving && !q.gone && !q.sitting && !q.seat);
  if (!free()) s.trySpawnPatron();
  const p = free();
  const couch = s.restoreProp('couch', 0, [12, 9]);
  s.openInfoCard('guest', p);
  out.greyed = document.getElementById('seatGuest').classList.contains('disabled') && /no VIP booth/.test(document.getElementById('seatGuest').dataset.tip);
  out.couchOnly = s.seatGuest(p) === false && !p.seat;
  const booth = s.restoreProp('vipLounge', 0, [11, 11]);
  s.refreshInfoCard();
  out.lit = !document.getElementById('seatGuest').classList.contains('disabled');
  p.mood = 50; // room to cheer up
  const mood0 = p.mood;
  out.seated = s.seatGuest(p) && !!p.seat && p.seat.rec === booth && p.mood > mood0;
  s.releaseSeat(p);
  // Drink on the house: once a visit.
  p.onTheHouse = false;
  const drinks0 = p.drinks || 0;
  out.onHouse = s.drinkGuest(p) && p.drinks === drinks0 + 1 && s.drinkGuest(p) === false;
  // Dancing needs a dance floor.
  out.danceReason = s.danceBlocker(p);
  out.danced = out.danceReason === null && s.danceGuest(p) && s.isDanceFloorTile(p.targetGx, p.targetGy);
  s.closeInfoCard();
  if (couch) s.removeProp(couch);
  if (booth) s.removeProp(booth);
  // The Celebrity List: six celebrities by unlock level. The first visit
  // is by paid invitation; how good a time they have builds how much they
  // like the club, and once they've been and like it they come back on
  // their own, more often the more they like it.
  const realLevel = s.levelInfo.bind(s);
  s.levelInfo = () => ({ ...realLevel(), level: 18 });
  const queue0 = s.streetQueue;
  s.streetQueue = [];
  s.celebState = {};
  s.celebInvites = {};
  s.celebNextAt = {};
  out.noFreeVisits = s.celebDropIn() === null;
  const cash0 = s.cash;
  s.cash = 1000;
  const pop0 = s.popularity;
  s.popularity = 0;
  out.needsPopular = s.celebStatus(s.celebDef('rico')) === 'unpopular' && s.inviteCelebrity('rico') === false && s.cash === 1000;
  s.popularity = Math.max(pop0 || 0, 1000);
  out.invited = s.inviteCelebrity('rico') && s.cash === 1000 - 250 && s.celebStatus(s.celebDef('rico')) === 'invited';
  out.notTwice = s.inviteCelebrity('rico') === false;
  out.locked = s.inviteCelebrity('leo') === false; // level 24
  s.celebInvites.rico = 0;
  const drop = s.celebDropIn();
  out.arrives = !!drop && drop.celeb === 'rico' && !s.celebInvites.rico;
  s.cash = cash0;
  const q = s.patrons.find((x) => !x.leaving && !x.gone);
  const others = s.patrons.filter((x) => x !== q && !x.gone && !x.leaving);
  others.forEach((x) => { x.reactingUntil = 0; });
  const cashBefore = s.cash;
  const rnd = Math.random;
  Math.random = () => 0.1; // everyone reacts and tips
  s.welcomeCelebrity(q, 'rico');
  Math.random = rnd;
  out.welcomed = q.celeb && q.celeb.key === 'rico' && q.name === 'Rico Diamond' && s.celebTipFactor(q) > 1
    && document.getElementById('bigPopup').querySelector('.bpSub').textContent.includes('★');
  out.crowdReacts = others.length === 0 || others.every((x) => x.reactingUntil > s.time.now);
  out.reactionTex = s.textures.exists('react_stars');
  // A great visit: happy, seated at a VIP booth, a drink on the house.
  q.mood = 90; q.vipSeated = true; q.onTheHouse = true;
  const delta = s.celebVisitOver(q);
  const rec = s.celebRecord('rico');
  out.celebLiked = delta > 20 && rec.visits === 1 && rec.liking === delta;
  q.celeb = null; // they've gone home
  // Now they come back on their own when their time comes.
  s.celebNextAt.rico = s.time.now + 60000;
  out.notYet = s.celebDropIn() === null;
  s.celebNextAt.rico = 0;
  const back = s.celebDropIn();
  out.returns = !!back && back.celeb === 'rico';
  // The more they like the club, the sooner they're back.
  rec.liking = 100;
  const soon = s.celebReturnMs('rico');
  rec.liking = 15;
  out.fasterWhenLiked = soon < s.celebReturnMs('rico');
  rec.liking = 80;
  out.regular = s.isRegular('rico');
  // A bad visit costs liking; below the line they don't come back alone.
  const max = s.celebRecord('max');
  max.visits = 1; max.liking = 5;
  s.celebNextAt.max = 0;
  out.coldNoReturn = !s.celebDropIn() || s.celebDropIn().celeb !== 'max';
  out.flagsReset = true;
  s.streetQueue = [];
  q.celeb = s.celebDef('rico');
  document.getElementById('navCelebs').click();
  const cards = [...document.querySelectorAll('#shopItems .celebSlot')];
  out.list = cards.map((c) => `${c.querySelector('.celebName').textContent}|${c.querySelector('.celebStars').textContent}|${c.querySelector('.propCost').textContent}|${!!c.querySelector('.icon').style.backgroundImage}`);
  out.listed = cards.length === 6
    && out.list[0] === 'Rico Diamond|★|In Club|true'
    && out.list[1] === 'Max Volt|★|Invite $250|true'
    && out.list[2] === 'DJ Kai Blaze|★★|Invite $500|true'
    && out.list[3].startsWith('Leo Lux|★★★|🔒 Lv 24')
    && out.list[5].startsWith('Jett Starr|★★★★★|🔒 Lv 37')
    && cards[3].classList.contains('locked')
    && !!cards[0].querySelector('.regularTag') && !!cards[0].querySelector('.celebLiking');
  out.tab = document.querySelector('.dockTab.active')?.id;
  s.saveGame();
  const savedC = JSON.parse(localStorage.getItem('clubNovaSave_v2'));
  out.celebSaved = savedC.celebs && savedC.celebs.rico && savedC.celebs.rico.liking === 80 && savedC.celebs.rico.visits === 1;
  document.getElementById('navBuild').click();
  s.streetQueue = queue0;
  s.levelInfo = realLevel;
  s.popularity = pop0;
  s.celebState = {};
  s.celebNextAt = {};
  q.celeb = null;
  // Rating: steady stars for the club itself; the crowd's recent mood
  // (nightStars) doesn't move it, and building something nice does.
  const stars0 = s.nightStars;
  const before = s.clubRating();
  s.nightStars = [1, 1];
  out.steady = s.clubRating() === before;
  s.nightStars = [3, 4];
  const cashR = s.cash;
  s.cash = 1e6;
  const lux = s.restoreProp('aquarium', 0, [s.gridW - 3, s.gridH - 3]) || s.restoreProp('plant', 0, [s.gridW - 2, s.gridH - 2]);
  out.rises = s.clubRating() >= before;
  if (lux) s.removeProp(lux);
  s.cash = cashR;
  s.updateUI();
  out.rating = s.clubRating();
  out.ratingShown = document.getElementById('ratingVal').textContent;
  out.faster = s.ratingArrivalFactor() > 1;
  s.saveGame();
  const saved = JSON.parse(localStorage.getItem('clubNovaSave_v2'));
  out.saved = saved.nightStars.join() === '3,4' && !('vips' in saved);
  s.nightStars = stars0;
  return out;
});
check('the song box changes tracks, and Like gives a fan once a song', extras.changed && extras.liked === 1, JSON.stringify(extras));
check('the songs are shuffled once a load: a random order of every song, played round and round as it is until a reload gives a new one', extras.shuffle.n >= 2 && extras.shuffle.everySong && extras.shuffle.sameOrder && extras.shuffle.noRepeats && extras.shuffle.newOrders && extras.shuffle.notInOrder, JSON.stringify(extras.shuffle));
check('opened from disk, the club plays the made-in-code tracks (the songs are separate files)', extras.diskFallback, JSON.stringify(extras));
check('guests can only be seated at a VIP booth; the button is greyed out without one', extras.greyed && extras.couchOnly && extras.lit && extras.seated, JSON.stringify(extras));
check('a drink on the house, once a visit', extras.onHouse, JSON.stringify(extras));
check('a guest can be sent to the dance floor', extras.danced, JSON.stringify(extras));
check('the Celebrity List shows six celebrities with portrait, name, fame stars, how much they like the club, and their invite fee', extras.tab === 'navCelebs' && extras.listed, JSON.stringify(extras.list));
check('celebrities come first by paid invitation only, once the club is popular enough', extras.needsPopular && extras.noFreeVisits && extras.invited && extras.notTwice && extras.locked && extras.arrives, JSON.stringify(extras));
check('when a celebrity walks in, the crowd gets star eyes, goes wild and tips', extras.welcomed && extras.crowdReacts && extras.reactionTex, JSON.stringify(extras));
check('a great visit (VIP booth, drink on the house) builds liking; they come back on their own, sooner the more they like the club, and become regulars', extras.celebLiked && extras.notYet && extras.returns && extras.fasterWhenLiked && extras.regular && extras.coldNoReturn, JSON.stringify(extras));
check('what celebrities think of the club is saved', extras.celebSaved, JSON.stringify(extras));
check('the club rating is steady stars for the club itself (not the crowd\'s swings), shown at the top', extras.steady && extras.rises && extras.rating >= 1 && extras.rating <= 5 && extras.ratingShown === String(extras.rating) && typeof extras.faster === 'boolean', JSON.stringify(extras));
check('ratings are saved', extras.saved, JSON.stringify(extras));

// Money comes in like Nightclub City: a cover charge at the door, each
// drink with a tip on top, and tips from dancers now and then (not from
// guests just standing around).
const money = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const p = s.patrons.find((q) => !q.leaving && !q.gone);
  let cash = s.cash;
  s.chargeCover(p);
  out.cover = s.cash - cash;
  const bar = s.staffableRecords().find((r) => r.staff && r.staff.kind === 'bartender');
  cash = s.cash;
  s.serveDrink(bar, p);
  out.drink = s.cash - cash; // price + tip
  // Standing around: no tip even when it's "due".
  const anim = p.container.patronAnimState;
  p.container.patronAnimState = 'idle_front';
  p.nextTipAt = 0;
  cash = s.cash;
  s.tickPatrons();
  out.idleTip = s.cash - cash;
  p.container.patronAnimState = 'dance_front';
  p.nextTipAt = 0;
  const thirsty = p.thirstyAt;
  p.thirstyAt = s.time.now + 1e6;
  cash = s.cash;
  s.tickPatrons();
  out.danceTip = s.cash - cash;
  out.nextTipIn = p.nextTipAt - s.time.now;
  p.container.patronAnimState = anim;
  p.thirstyAt = thirsty;
  return out;
});
check('guests pay a cover charge at the door', money.cover === 5, JSON.stringify(money));
check('a drink costs its price plus a tip', money.drink > 10, JSON.stringify(money));
check('standing around pays nothing; dancers tip now and then', money.idleTip === 0 && money.danceTip > 0 && money.nextTipIn > 5000, JSON.stringify(money));

// Long bars: bar units side by side join into one bar with one bartender.
const longBar = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const units = [0, 1, 2].map((i) => s.restoreProp('woodBar', 0, [11 + i, 13]));
  out.placed = units.every(Boolean);
  out.joined = s.barGroup(units[0]).length === 3;
  const cash = s.cash;
  const fans = s.fans;
  s.cash = 1000;
  // Level 1 allows one bartender, and the club already has one.
  s.fans = 0;
  out.limit1 = s.bartenderAllowance() === 1 && s.hireStaff(units[1]) === false;
  // Level 4: a second bartender, here the long bar's first, in the middle.
  s.fans = s.fansForLevel(5);
  out.level4 = s.levelInfo().level === 5 && s.bartenderAllowance() === 2;
  out.hired = s.hireStaff(units[0]) && !!units[1].staff && !units[0].staff;
  out.allWorked = units.every((u) => s.isWorked(u));
  out.limit2 = s.hireStaff(units[0]) === false;
  // Level 7: a third, joining the same long bar; the two spread out.
  s.fans = s.fansForLevel(10);
  out.level7 = s.levelInfo().level === 10 && s.bartenderAllowance() === 3;
  out.second = s.hireStaff(units[0]) && !!units[0].staff && !units[1].staff && !!units[2].staff;
  s.fireStaff(units[0]);
  out.letGo = units.filter((u) => u.staff).length === 1 && !!units[1].staff;
  s.removeProp(units[1]); // the middle goes: the two ends are no longer joined
  out.split = s.barGroup(units[0]).length === 1 && s.barGroup(units[2]).length === 1;
  out.kept = s.isWorked(units[0]) || s.isWorked(units[2]);
  s.removeProp(units[0]);
  s.removeProp(units[2]);
  s.cash = cash;
  s.fans = fans;
  s.updateUI();
  return out;
});
check('bar units side by side make one long bar', longBar.placed && longBar.joined && longBar.allWorked, JSON.stringify(longBar));
check('your level sets how many bartenders you can hire (1, then 2 at level 5, 3 at level 10)', longBar.limit1 && longBar.level4 && longBar.hired && longBar.limit2 && longBar.level7, JSON.stringify(longBar));
check('a long bar can take more bartenders, spread along it, and let one go', longBar.second && longBar.letGo, JSON.stringify(longBar));
check('a long bar keeps its bartender when the unit they stood at is sold', longBar.split && longBar.kept, JSON.stringify(longBar));

// Throw a Party: the picker lists every party; a House Party costs $250,
// counts down first, then a crowd lines up outside
// and is let in a few at a time; it lets more guests in with bigger tips;
// one at a time; after 3 minutes its guests drift home and it earns fans.
const party = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const later = s.time.delayedCall.bind(s.time);
  s.time.delayedCall = (ms, fn) => fn(); // the crowd's staggered arrival, straight away
  // Parties unlock at level 5 (the House Party, the owner's ladder).
  const levelInfo = s.levelInfo;
  s.levelInfo = () => ({ ...levelInfo.call(s), level: 4 });
  const cashEarly = s.cash = Math.max(s.cash, 1000);
  const lockedEarly = s.throwParty('house') === false && s.cash === cashEarly && !s.party;
  s.levelInfo = () => ({ ...levelInfo.call(s), level: Math.max(5, levelInfo.call(s).level) });
  const labelAtStart = document.getElementById('partyButton').dataset.tipName;
  s.cash = Math.max(s.cash, 1000);
  const cap0 = s.patronCapacity();
  const cash0 = s.cash;
  document.getElementById('partyButton').click();
  const rows = document.querySelectorAll('#partyList .partyRow').length;
  const locked = document.querySelectorAll('#partyList .partyRow.blocked').length;
  document.querySelector('#partyList .partyRow[data-party="house"]').click();
  const out = {
    rows, locked, lockedEarly,
    paid: cash0 - s.cash,
    closed: !document.getElementById('partyPicker').classList.contains('open'),
    labelAtStart,
    countdown: s.partyPhase === 'countdown' && s.partyEffect('tips', 1) === 1 && /Starts in: 0:\d\d/.test(document.getElementById('bannerLeft').textContent),
  };
  // The countdown ends: the party starts and the crowd turns up.
  s.streetQueue.slice().forEach((p) => p.container.destroy());
  s.streetQueue.length = 0;
  s.partyStartsAt = s.time.now - 1;
  s.updatePartyButton();
  out.running = s.partyPhase === 'running';
  out.capacity = s.patronCapacity() - cap0;
  out.tips = s.partyEffect('tips', 1);
  out.button = document.getElementById('partyButton').dataset.state;
  out.banner = document.getElementById('partyBanner').classList.contains('open') && /House Party/.test(document.getElementById('bannerName').textContent) && /Ends in: \d+:\d\d/.test(document.getElementById('bannerLeft').textContent);
  out.crowdInLine = s.streetQueue.filter((p) => p.info && p.info.partyGuest).length;
  out.crowdWaiting = (s.partyCrowd || []).length;
  // The bouncer lets them in a few at a time, not all at once.
  s.streetQueue.forEach((p) => { p.arrived = true; p.walking = false; });
  s.streetQueue[0].slot = 0;
  const cap = s.patronCapacity;
  s.patronCapacity = () => 99;
  const occ = s.patronTileOccupied;
  s.patronTileOccupied = () => false;
  const inLine = s.streetQueue.length;
  s.lastAdmitAt = 0;
  s.admitFromLine();
  s.admitFromLine(); // too soon for the next one
  out.gradual = s.streetQueue.length >= inLine - 1;
  s.patronCapacity = cap;
  s.patronTileOccupied = occ;
  // A celebrity wears a star and gets a welcome.
  const guest = s.patrons.find((p) => !p.leaving && !p.gone);
  if (guest) {
    s.notePartyGuest(guest);
    s.welcomeCelebrity(guest, 'jett');
    out.celeb = guest.celeb && guest.name === 'Jett Starr' && !!guest.container.starIcon && s.celebTipFactor(guest) >= 3;
  }
  out.second = s.throwParty('hiphop');
  // Time's up: party guests head home over the next minute; fans for the party.
  const fans = s.fans;
  if (guest) guest.despawnAt = s.time.now + 10 * 60000;
  s.partyStartedAt -= 3 * 60 * 1000 + 1000;
  s.updatePartyButton();
  out.ended = s.party === null && s.partyEffect('capacity', 0) === 0 && !document.getElementById('partyBanner').classList.contains('open');
  const sum = document.getElementById('partySummary');
  out.summary = sum.classList.contains('open') ? [...sum.querySelectorAll('.summaryRow')].map((r) => `${r.querySelector('.sLabel').textContent}=${r.querySelector('.sValue').textContent}`) : null;
  document.getElementById('partySummaryOk').click();
  out.summaryClosed = !sum.classList.contains('open');
  out.drift = !guest || (guest.despawnAt <= s.time.now + 71000 && guest.despawnAt > s.time.now);
  out.fans = s.fans >= fans;
  s.time.delayedCall = later;
  s.levelInfo = levelInfo;
  return out;
});
check('parties unlock at level 5: before that the House Party can\'t be thrown', party.lockedEarly, JSON.stringify(party));
check('the party picker lists seven parties, the fancy ones locked at first', party.labelAtStart === 'Throw a Party' && party.rows === 7 && party.locked >= 1, JSON.stringify(party));
check('a House Party costs $250 and counts down before it starts', party.paid === 250 && party.closed && party.countdown, JSON.stringify(party));
check('when it starts, a crowd lines up outside and gets let in a few at a time', party.running && party.crowdInLine > 0 && party.crowdInLine + party.crowdWaiting >= 6 && party.gradual, JSON.stringify(party));
check('during the party tips are higher, with a timer banner', party.tips > 1 && party.banner && party.button === 'active', JSON.stringify(party));
check('celebrities wear a star and tip big', party.celeb, JSON.stringify(party));
check('one party at a time; at the end its guests drift home over a minute and it earns fans', party.second === false && party.ended && party.drift && party.fans, JSON.stringify(party));
check('a party ends with a wrap-up of what happened during it, and closing it carries on', !!party.summary && party.summaryClosed
  && ['Guests admitted', 'Celebrities', 'Drinks served', 'Drink revenue', 'Bonuses collected', 'Average happiness', 'Fights / ejections'].every((l) => party.summary.some((r) => r.startsWith(l + '=')))
  && party.summary.some((r) => r.startsWith('Celebrities=Jett Starr')) && party.summary.some((r) => /^Guests admitted=[1-9]/.test(r)), JSON.stringify(party.summary));

// Guest visits: 4-8 minutes, each guest a type with their own tastes,
// moving through activities (dance 30-90 s, drink 20-45 s, chat with
// someone nearby), and leaving when the visit is over, not after one dance.
const visits = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const now = s.time.now;
  const cap = s.patronCapacity;
  s.patronCapacity = () => 99;
  const before = s.patrons.length;
  // Clear the doorway for two test guests.
  const door = s.doorTile();
  const block = s.patrons.filter((p) => p.gx === door.gx && p.gy === door.gy);
  block.forEach((p) => { p.gx = -50; });
  s.trySpawnPatron();
  const a = s.patrons[s.patrons.length - 1];
  a.gx = -60;
  s.trySpawnPatron();
  const b = s.patrons[s.patrons.length - 1];
  block.forEach((p) => { p.gx = door.gx; });
  s.patronCapacity = cap;
  out.spawned = s.patrons.length === before + 2;
  const visit = a.despawnAt - now;
  out.visit = visit >= 4 * 60000 - 1000 && visit <= 8 * 60000 + 1000 && !!a.type && !!a.type.weights;
  // Dance: off to a dance floor tile; once there, dancing for 30-90 s.
  [a.gx, a.gy] = [2, 2];
  out.danceStarted = s.beginActivity(a, 'dance') && s.isDanceFloorTile(a.targetGx, a.targetGy);
  [a.gx, a.gy] = [a.targetGx, a.targetGy];
  s.arriveForActivity(a);
  const dance = a.activity.until - s.time.now;
  out.dancing = a.container.patronAnimState.startsWith('dance') && dance >= 29000 && dance <= 91000;
  // A drink: they drink it for 20-45 s.
  const bar = s.hireableRecords().find((r) => s.isWorked(r));
  s.serveDrink(bar, a);
  const drink = a.activity.until - s.time.now;
  out.drinking = a.activity.kind === 'drink' && a.activity.phase === 'drinking' && drink >= 19000 && drink <= 46000;
  // Chat: b walks up to a, and they talk for 30-75 s.
  a.activity = { kind: 'wander', until: s.time.now + 5000 };
  a.moving = false; b.moving = false;
  const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [a.gx + dx, a.gy + dy]);
  [b.gx, b.gy] = spots.find(([x, y]) => x >= 0 && y >= 0 && !s.isBlockingProp(x, y)) || [a.gx + 1, a.gy];
  s.lastArgumentAt = s.time.now; // no argument this time (see the security checks)
  out.chatStarted = s.startChat(b) && b.chatWith === a && a.chatWith === b;
  [b.gx, b.gy] = [b.targetGx, b.targetGy];
  s.chatArrive(b);
  const chat = a.activity.until - s.time.now;
  out.chatting = a.activity.chatting && b.activity.chatting && chat >= 29000 && chat <= 76000;
  // Visit over: the next pick sends them home.
  s.endChat(b);
  b.despawnAt = s.time.now - 1;
  b.activity = null;
  s.chooseActivity(b);
  out.leaves = b.leaving === true;
  s.startPatronDeparture(a);
  return out;
});
check('guests stay 4-8 minutes and each has their own tastes', visits.spawned && visits.visit, JSON.stringify(visits));
check('guests dance for 30-90 s, drink for 20-45 s and chat with each other for 30-75 s', visits.danceStarted && visits.dancing && visits.drinking && visits.chatStarted && visits.chatting, JSON.stringify(visits));
check('guests leave when their visit is over', visits.leaves, JSON.stringify(visits));

// Interactions: dancers side by side may dance together; a chat can turn
// into an argument (💢), the security guard walks over and calms it down,
// or it becomes a cartoon fight and one of them is thrown out.
const fight = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const g = s.guard;
  out.guard = !!g && g.gx >= 0 && g.gy >= 0 && s.inGrid(g.gx, g.gy) && g.container.visible;
  const cap = s.patronCapacity;
  s.patronCapacity = () => 99;
  const door = s.doorTile();
  const spawn = () => {
    const block = s.patrons.filter((p) => p.gx === door.gx && p.gy === door.gy);
    block.forEach((p) => { p.gx = -50; });
    s.trySpawnPatron();
    block.forEach((p) => { p.gx = door.gx; });
    const p = s.patrons[s.patrons.length - 1];
    p.gx = -60 - s.patrons.length;
    return p;
  };
  const a = spawn();
  const b = spawn();
  s.patronCapacity = cap;
  const rnd = Math.random;
  // The next random pick is v (only the next: Phaser names textures randomly).
  const once = (v) => { Math.random = () => { Math.random = rnd; return v; }; };
  // Dancing together.
  for (const p of [a, b]) { p.moving = false; p.dancePartner = null; }
  [a.gx, a.gy] = [5, 6];
  [b.gx, b.gy] = [6, 6];
  a.activity = { kind: 'dance', until: s.time.now + 40000 };
  b.activity = { kind: 'dance', until: s.time.now + 30000 };
  once(0.001);
  s.maybeDanceTogether(b);
  out.together = a.dancePartner === b && b.dancePartner === a && a.activity.until === b.activity.until;
  s.endDanceTogether(a);
  // An argument that security settles.
  const tidy = () => { if (s.argument) s.clearArgument(); };
  tidy();
  s.lastArgumentAt = -Infinity;
  once(0.001);
  out.argues = s.maybeArgue(a, b);
  out.angry = !!a.container.angerIcon && !!b.container.angerIcon && a.arguing && b.arguing && a.nextMoveAt === Infinity;
  out.guardGoing = !!g.goal;
  once(0.001); // settles it
  s.guardArrived();
  out.settled = !s.argument && !a.container.angerIcon && !a.arguing && !b.arguing && !a.leaving && !b.leaving;
  out.cooldown = s.maybeArgue(a, b) === false; // not again straight away
  // An argument that turns into a fight and an ejection.
  s.startArgument(a, b);
  once(0.99); // he can't calm them down
  s.guardArrived();
  out.fighting = s.argument && s.argument.state === 'fight' && !!s.argument.cloud && !a.container.visible && !b.container.visible;
  s.argument.fightEndsAt = s.time.now - 1;
  s.tickSecurity();
  const out1 = [a, b].filter((p) => p.ejected && p.leaving);
  const stay = [a, b].filter((p) => !p.leaving);
  out.ejected = out1.length === 1 && stay.length === 1 && a.container.visible && b.container.visible && !s.argument && !a.container.angerIcon;
  // Unresolved for too long: the argument turns into a fight on its own.
  tidy();
  s.patronCapacity = () => 99;
  const c = spawn();
  s.patronCapacity = cap;
  [c.gx, c.gy] = [7, 7];
  s.startArgument(stay[0], c);
  s.argument.fightAt = s.time.now - 1;
  s.tickSecurity();
  out.escalates = s.argument && s.argument.state === 'fight';
  tidy();
  for (const p of [a, b, c]) if (!p.leaving) s.startPatronDeparture(p);
  return out;
});
check('a security guard stands inside the club', fight.guard, JSON.stringify(fight));
check('guests dancing side by side sometimes dance together', fight.together, JSON.stringify(fight));
check('a chat can turn into an argument with anger icons, and security walks over and settles it', fight.argues && fight.angry && fight.guardGoing && fight.settled && fight.cooldown, JSON.stringify(fight));
check('an argument security cannot settle becomes a cartoon fight and one guest is ejected', fight.fighting && fight.ejected && fight.escalates, JSON.stringify(fight));


// Levels get slower: 250 fans for level 2, and each level after needs more
// than the one before.
const levels = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const fans = s.fans;
  const at = (n) => { s.fans = n; return s.levelInfo().level; };
  const out = { at: [at(0), at(184), at(185), at(s.fansForLevel(3) - 1), at(s.fansForLevel(3)), at(s.fansForLevel(5))].join(), steps: [1, 2, 3, 4, 5].map((l) => s.fansToNextLevel(l)) };
  s.fans = fans;
  return out;
});
check('levels need more XP each time (185 for level 2)', levels.at === '1,1,2,2,3,5' && levels.steps.every((v, i, a) => i === 0 || v > a[i - 1] + (a[i - 1] - (a[i - 2] || 0)) * 0), JSON.stringify(levels));

// One endless night: no night clock or summary, the doors and the music
// never stop, wages keep being paid, and every minute the club gets stars
// for how happy the crowd has been (with a few bonus fans).
const endless = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = { noClock: !document.getElementById('nightClock') && !document.getElementById('nightSummary'), open: s.doorsOpen() && s.musicPlaying() };
  const stars0 = [...(s.nightStars || [])];
  const fans0 = s.fans;
  s.vibeSum = 90 * 10;
  s.vibeCount = 10;
  s.ratedAt = s.time.now - 61 * 1000;
  s.tickRating();
  out.rated = s.nightStars[s.nightStars.length - 1] === 5 && s.fans >= fans0 + 2 && s.vibeCount === 0;
  out.notYet = (() => { const n = s.nightStars.length; s.vibeCount = 1; s.vibeSum = 50; s.tickRating(); return s.nightStars.length === n; })();
  out.songEnds = /^Ends in \d+:\d\d$/.test(document.getElementById('songEnds').textContent);
  s.nightStars = stars0;
  return out;
});
check('the club runs one endless night: no clock or summary, doors and music always on', endless.noClock && endless.open, JSON.stringify(endless));
check('every minute the club is rated on its crowd, with bonus fans for a good one', endless.rated && endless.notYet, JSON.stringify(endless));
check('the song box counts down to the next song', endless.songEnds, JSON.stringify(endless));

// Restart: asks first, then wipes the save and starts a fresh club.
const restart = await page.evaluate(() => {
  document.getElementById('restartButton').click();
  const asked = document.getElementById('restartConfirm').classList.contains('open');
  document.getElementById('restartNo').click();
  const kept = !document.getElementById('restartConfirm').classList.contains('open') && !!localStorage.getItem('clubNovaSave_v2');
  return { asked, kept };
});
await page.evaluate(() => document.getElementById('restartYes').click());
await page.waitForTimeout(500);
await waitForScene();
const fresh = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  return { cash: s.cash, fans: s.fans };
});
check('restart asks first, then starts a brand-new club', restart.asked && restart.kept && fresh.cash === 700 && fresh.fans === 0, JSON.stringify({ ...restart, ...fresh }));

// Edit and Inventory: Move picks a placed item up to place again for
// free; Put away sends one to the inventory, which lists it, and placing
// it from there costs nothing. The inventory is saved.
const inv = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  s.cash = Math.max(s.cash, 500);
  // A stool to play with, on a free tile.
  let spot = null;
  for (let gy = 1; gy < s.gridH - 1 && !spot; gy++) for (let gx = 1; gx < s.gridW - 1 && !spot; gx++) {
    if (s.footprintValid(s.getFootprint('woodStool', 0, gx, gy), 'woodStool')) spot = [gx, gy];
  }
  s.selectProp('woodStool');
  s.placeProp(spot[0], spot[1]);
  s.deselectProp();
  document.querySelector('.storeTab[data-tip-name="Edit"]').click();
  out.tools = [...document.querySelectorAll('#shopItems .toolSlot')].map((e) => e.dataset.tool).join();
  // Move: picked up and held, from the inventory.
  const cash0 = s.cash;
  s.editTool = 'move';
  out.moved = s.editClick(spot[0], spot[1]) && !s.placed[`${spot[0]},${spot[1]}`] && s.selectedProp === 'woodStool' && s.holdingFromInventory;
  s.placeProp(spot[0], spot[1]);
  out.placedFree = !!s.placed[`${spot[0]},${spot[1]}`] && s.cash === cash0 && s.inventoryCount('woodStool') === 0 && !s.selectedProp;
  // Put away, then it's in the Inventory tab.
  s.editTool = 'store';
  s.editClick(spot[0], spot[1]);
  out.stored = !s.placed[`${spot[0]},${spot[1]}`] && s.inventoryCount('woodStool') === 1;
  out.saved = JSON.parse(localStorage.getItem('clubNovaSave_v2')).inventory.woodStool === 1;
  document.getElementById('navInventory').click();
  const card = document.querySelector('#shopItems .propSlot');
  out.listed = card && /Stool/i.test(card.dataset.tipName) && /×1/.test(card.textContent);
  card.click();
  s.placeProp(spot[0], spot[1]);
  out.fromInventory = !!s.placed[`${spot[0]},${spot[1]}`] && s.cash === cash0 && s.inventoryCount('woodStool') === 0;
  // Something you own places from the inventory even if it unlocks later.
  s.sellProp(spot[0], spot[1]);
  s.addToInventory('stepFloor');
  const lockedCash = s.cash;
  s.selectFromInventory('stepFloor');
  s.placeProp(spot[0], spot[1]);
  out.lockedPlaced = s.placed[`${spot[0]},${spot[1]}`]?.type === 'stepFloor' && s.cash === lockedCash && !s.isUnlocked('stepFloor');
  s.sellProp(spot[0], spot[1]);
  // The club's last DJ booth can't be put away, but it can be moved: picked
  // up with its DJ, put back if the move is called off, or set down
  // somewhere new.
  const booth = s.clubBooth();
  const home = [...booth.anchor];
  s.editTool = 'store';
  s.editClick(home[0], home[1]);
  out.boothStays = s.clubBooth() === booth && s.inventoryCount(booth.type) === 0;
  s.editTool = 'move';
  s.editClick(home[0], home[1]);
  out.boothLifted = !s.clubBooth() && s.selectedProp === booth.type && s.holdingFromInventory;
  out.savedWhileMoving = JSON.parse(JSON.stringify(s.serializeState())).placed.some((p) => p.type === booth.type && p.anchor.join() === home.join());
  s.deselectProp();
  const back = s.clubBooth();
  out.boothBack = !!back && back.anchor.join() === home.join() && !!back.staff && s.inventoryCount(booth.type) === 0;
  let free = null;
  for (let gy = 1; gy < s.gridH - 1 && !free; gy++) for (let gx = 1; gx < s.gridW - 1 && !free; gx++) {
    if (gx === home[0] && gy === home[1]) continue;
    s.editClick(home[0], home[1]);
    const ok = s.footprintValid(s.getFootprint(booth.type, s.currentFacing, gx, gy), booth.type);
    if (ok) free = [gx, gy]; else s.deselectProp();
  }
  const boothCash = s.cash;
  s.placeProp(free[0], free[1]);
  const moved = s.clubBooth();
  out.boothMoved = !!moved && moved.anchor.join() === free.join() && !!moved.staff && s.cash === boothCash && s.musicPlaying() && s.inventoryCount(booth.type) === 0;
  // ...and back home, for the checks after this.
  s.editClick(free[0], free[1]);
  s.placeProp(home[0], home[1]);
  out.boothHome = s.clubBooth()?.anchor.join() === home.join();
  return out;
});
check('Edit has Move, Turn, Put away, Sell and Clear Club', inv.tools === 'move,rotate,store,sell,clear', inv.tools);
check('Move picks an item up and it goes back down for free', inv.moved && inv.placedFree, JSON.stringify(inv));
check('Put away sends an item to the saved inventory, and it places from there for free', inv.stored && inv.saved && inv.listed && inv.fromInventory, JSON.stringify(inv));
check('things in the inventory place even if they unlock at a later level', inv.lockedPlaced, JSON.stringify(inv));
check('the last DJ booth cannot be put away, but it moves with its DJ', inv.boothStays && inv.boothLifted && inv.savedWhileMoving && inv.boothBack && inv.boothMoved && inv.boothHome, JSON.stringify(inv));

// With something in hand, clicking where a guest stands places it rather
// than opening the guest's card.
const handSpot = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  s.setDockTab('inventory');
  s.cardOpened = 0;
  s.clickPersonReal = s.clickPerson;
  s.clickPerson = (p) => { s.cardOpened += 1; return true; };
  for (let gy = 2; gy < s.gridH - 2; gy++) for (let gx = 2; gx < s.gridW - 2; gx++) {
    if (s.footprintValid(s.getFootprint('woodStool', 0, gx, gy), 'woodStool')) { s.selectProp('woodStool'); return [gx, gy]; }
  }
  return null;
});
await clickTile(handSpot[0], handSpot[1]);
const hand = await page.evaluate(([gx, gy]) => {
  const s = window.__clubNova.scene.getScene('club');
  const out = { placed: s.placed[`${gx},${gy}`]?.type, cards: s.cardOpened };
  s.clickPerson = s.clickPersonReal;
  s.deselectProp();
  s.sellProp(gx, gy);
  return out;
}, handSpot);
check('holding something, a click places it instead of opening a guest card', hand.placed === 'woodStool' && hand.cards === 0, JSON.stringify(hand));

// Level up: a menu with a card for everything just unlocked.
const lvl = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  Object.getPrototypeOf(s).showLevelUp.call(s, 5);
  const names = [...document.querySelectorAll('#levelUnlocks .unlockTile')].map((t) => t.dataset.tipName);
  const pictures = [...document.querySelectorAll('#levelUnlocks .unlockPic')].every((p) => p.style.backgroundImage || p.querySelector('svg') || p.textContent || (p.querySelector('.unlockFace') && p.querySelector('.unlockFace').style.backgroundImage));
  const out = { open: document.getElementById('levelUp').classList.contains('open'), title: document.getElementById('levelUpTitle').textContent, names, pictures };
  document.getElementById('levelOk').click();
  out.bartender = Object.getPrototypeOf(s).unlocksAt.call(s, 5).some((u) => u.name === '+1 Bartender') && !s.unlocksAt(4).some((u) => u.name === '+1 Bartender');
  out.celeb = s.unlocksAt(8).some((u) => u.name === 'Rico Diamond' && u.portrait !== undefined);
  out.walls = s.unlocksAt(6).some((u) => /Walls up to/.test(u.name));
  out.closed = !document.getElementById('levelUp').classList.contains('open');
  return out;
});
check('levelling up shows a menu of everything unlocked, each with a picture', lvl.open && lvl.title === 'Level 5!' && lvl.names.includes('Plain Tile') && lvl.names.includes('Disco Ball') && lvl.names.includes('House Party') && lvl.names.includes('Checker Floor') && lvl.celeb && lvl.walls && lvl.pictures && lvl.closed && lvl.bartender, JSON.stringify(lvl));

// A new club's walls are beaten-up torn wallpaper; brick is a level 5 wallpaper.
const walls = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  return { bare: [...new Set((s.bareWallImages || []).map((i) => i.texture.key))] };
});
check('the bare walls are torn old wallpaper', walls.bare.length > 0 && walls.bare.every((k) => /tornPaper/.test(k)), JSON.stringify(walls));
await page.click('#navInventory');

// Buttons are drawn icons with no words on them; hovering one pops up its
// name and what it does.
const icons = await page.evaluate(() => {
  // (The dock's pads carry their name in a label under the picture.)
  const ids = ['navBuild', 'navStaff', 'navClub', 'navInventory', 'navCelebs', 'goalTab', 'boostButton', 'rushButton', 'partyButton', 'songChange', 'songLike',
    'tipsButton', 'muteButton', 'restartButton', 'backupButton'];
  const bare = ids.filter((id) => {
    const el = document.getElementById(id);
    const words = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('');
    return !el.querySelector('svg.uiGlyph, svg.uiArt') || words !== '' || !el.dataset.tipName;
  });
  const tabs = [...document.querySelectorAll('.storeTab')];
  // (A drawing may have letters in it, like NEW's burst; words on the
  // button itself are what's not allowed.)
  const ownWords = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('');
  return { bare, tabs: tabs.length, tabIcons: tabs.filter((t) => t.querySelector('svg.uiGlyph, svg.uiArt') && t.dataset.tipName && !ownWords(t)).length };
});
await page.hover('#boostButton');
await page.waitForTimeout(200);
const hoverTip = await page.evaluate(() => {
  const t = document.getElementById('hoverTip');
  return { shown: !!t && t.classList.contains('show'), name: t?.querySelector('.tipName').textContent, text: t?.querySelector('.tipText').textContent };
});
await page.mouse.move(5, 400);
check('buttons and shop tabs are icons with no words, each with a hover name', icons.bare.length === 0 && icons.tabs === 9 && icons.tabIcons === 9, JSON.stringify(icons));
check('hovering Bass Boost pops up its name and what it does', hoverTip.shown && hoverTip.name === 'Bass Boost!' && hoverTip.text.length > 10, JSON.stringify(hoverTip));

// Goals: three show at a time with their progress; one reached shows a
// Claim button (and the tab counts it), and claiming pays its cash and XP,
// brings in the next and is saved.
const goals = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  delete s.completeGoal; // the real payout (waitForScene stubs it)
  s.goalsDone = [];
  s.goalStats = {};
  s.checkGoals();
  const out = { showing: document.querySelectorAll('#goalList .goalRow').length };
  const first = s.activeGoals()[0];
  out.first = first.id;
  const cash = s.cash;
  const fans = s.fans;
  s.bumpGoal(first.stat, 1);
  out.partial = document.querySelector(`#goalList [data-goal="${first.id}"] .goalCount`)?.textContent;
  s.bumpGoal(first.stat, first.target);
  out.notYet = s.cash === cash && !s.goalsDone.includes(first.id);
  const claim = document.querySelector(`#goalList [data-goal="${first.id}"] .goalClaim`);
  out.claimShown = !!claim;
  out.badge = document.getElementById('goalsBadge').textContent;
  claim?.click();
  out.paid = s.cash - cash;
  out.xp = s.fans - fans;
  out.reward = [first.cash, first.xp];
  out.gone = !document.querySelector(`#goalList [data-goal="${first.id}"]`);
  out.stillThree = document.querySelectorAll('#goalList .goalRow').length;
  s.saveGame();
  const saved = JSON.parse(localStorage.getItem('clubNovaSave_v2'));
  out.saved = (saved.goalsDone || []).includes(first.id) && saved.goalStats && saved.goalStats[first.stat] >= first.target;
  return out;
});
check('goals show three at a time, track progress, wait to be claimed, pay cash and XP when claimed, and are saved', goals.notYet && goals.claimShown && goals.badge === '1' && goals.showing === 3 && goals.partial === '1/' + (goals.partial || '').split('/')[1] && goals.paid === goals.reward[0] && goals.xp === goals.reward[1] && goals.gone && goals.stillThree === 3 && goals.saved, JSON.stringify(goals));

// The new shop buttons: Edit Floor opens the store on Floors (and lights
// up), Store goes back to the last category, Sell opens Edit with the Sell
// tool; NEW lists what the last two levels unlocked, each tagged NEW; the
// Inventory button shows how many things are in it; Clear Club puts
// everything but the DJ booth and bars away.
const shopUi = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const lit = () => [...document.querySelectorAll('.dockTab.active')].map((e) => e.id).join();
  const out = {};
  s.closeDock();
  document.getElementById('navStaff').click();
  out.staff = { tab: s.dockTab, mode: document.getElementById('dock').dataset.mode, lit: lit(), cards: document.querySelectorAll('#shopItems .staffSlot').length };
  document.getElementById('navClub').click();
  document.querySelector('.storeTab[data-tip-name="Expand"]').click();
  out.expand = { tab: s.dockTab, lit: lit(), cards: document.querySelectorAll('#shopItems .expandSlot').length };
  document.getElementById('navStaff').click();
  document.getElementById('navClub').click();
  out.clubRemembers = s.dockTab === 'expand';
  document.getElementById('navBuild').click();
  document.querySelector('.storeTab[data-tip-name="Bars"]').click();
  out.bars = { tab: s.dockTab, lit: lit() };
  document.querySelector('.storeTab[data-tip-name="Edit"]').click();
  out.edit = { tab: s.dockTab, lit: lit() };
  out.tools = [...document.querySelectorAll('#shopItems .toolSlot')].map((e) => e.dataset.tool).join();
  // NEW: at level 7, things that unlock at levels 6 and 7.
  const real = s.levelInfo.bind(s);
  s.levelInfo = () => ({ ...real(), level: 7 });
  s.setShopCategory('New');
  const slots = [...document.querySelectorAll('#shopItems .propSlot')];
  out.newCount = slots.length;
  out.allTagged = slots.length > 0 && slots.every((e) => e.querySelector('.newTag'));
  s.setShopCategory('Bars');
  out.barTags = [...document.querySelectorAll('#shopItems .propSlot')].filter((e) => e.querySelector('.newTag')).map((e) => e.dataset.tipName).join();
  s.levelInfo = real;
  // Inventory count.
  const before = { ...(s.inventory || {}) };
  s.inventory = { lavaLamp: 2, plant: 1 };
  s.updateShopUI();
  out.badge = document.getElementById('inventoryBadge').textContent;
  s.inventory = {};
  s.updateShopUI();
  out.badgeEmpty = document.getElementById('inventoryBadge').textContent;
  // Clear Club.
  const plant = s.restoreProp('plant', 0, [9, 9]);
  const counted = () => Object.values(s.placed).filter((r, i, a) => a.indexOf(r) === i);
  s.setDockTab('edit');
  document.querySelector('#shopItems .toolSlot[data-tool="clear"]').click();
  out.toolKept = s.editTool !== 'clear';
  out.asked = document.getElementById('clearConfirm').classList.contains('open');
  document.getElementById('clearYes').click();
  const left = counted().map((r) => r.type);
  out.cleared = !!plant && left.every((t) => /Booth|Bar|^bar$|^dj$/.test(t) || /Bar$/.test(t));
  out.plantStored = s.inventoryCount('plant') >= 1;
  out.closedAsk = !document.getElementById('clearConfirm').classList.contains('open');
  // Put the starter dance floor back for later checks.
  for (const t of Object.keys(s.inventory)) if (t === 'basicFloor') { for (let gx = 2; gx <= 4; gx++) for (let gy = 5; gy <= 7; gy++) s.restoreProp('basicFloor', 0, [gx, gy]); delete s.inventory.basicFloor; }
  s.inventory = before;
  s.updateShopUI();
  return out;
});
check('each dock pad lights up for its own panels: Staff, Club (Edit, Expand, remembered), Build', shopUi.staff.tab === 'staff' && shopUi.staff.mode === 'main' && shopUi.staff.lit === 'navStaff' && shopUi.staff.cards >= 1
  && shopUi.expand.tab === 'expand' && shopUi.expand.lit === 'navClub' && shopUi.expand.cards === 2 && shopUi.clubRemembers && shopUi.bars.tab === 'decor' && shopUi.bars.lit === 'navBuild'
  && shopUi.edit.tab === 'edit' && shopUi.edit.lit === 'navClub', JSON.stringify(shopUi));
check('Edit has Move, Turn, Put away, Sell and Clear Club', shopUi.tools === 'move,rotate,store,sell,clear', JSON.stringify(shopUi));
check('NEW lists what the last two levels unlocked, each tagged NEW, and the tags show in other categories too', shopUi.newCount > 3 && shopUi.allTagged && /Pub Bar/.test(shopUi.barTags) && !/Wood Bar/.test(shopUi.barTags), JSON.stringify(shopUi));
check('the Inventory button shows how many things are in it', shopUi.badge === '3' && shopUi.badgeEmpty === '', JSON.stringify(shopUi));
check('Clear Club asks first, then puts everything but the DJ booth and bars into the inventory', shopUi.asked && shopUi.toolKept && shopUi.cleared && shopUi.plantStored && shopUi.closedAsk, JSON.stringify(shopUi));

// The player panel: the level, XP bar, cash and the song with its audio
// controls are all one panel. The Goals tab on the left side drops the
// goals down and closes them (or the x does), and a finished goal puts a !
// on it until opened.
const topUi = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const panel = document.getElementById('hudProfile');
  out.onePanel = ['levelVal', 'xpBarFill', 'cashVal', 'songTitle', 'songLike', 'songChange', 'muteButton'].every((id) => panel.contains(document.getElementById(id)));
  const goals = document.getElementById('goals');
  const shown = () => getComputedStyle(goals).display !== 'none';
  s.toggleGoals(false);
  out.startsClosed = !shown();
  document.getElementById('goalTab').click();
  out.opens = shown() && s.goalsOpen() && document.querySelectorAll('#goalList .goalRow').length === 3;
  document.getElementById('goalTab').click();
  out.closes = !shown();
  document.getElementById('goalTab').click();
  document.getElementById('goalsClose').click();
  out.xCloses = !shown();
  out.notInDock = !document.getElementById('dock').contains(goals) && !document.getElementById('navGoals');
  s.toggleGoals(false);
  return out;
});
check('the level, XP, cash and song with its audio controls are one player panel', topUi.onePanel, JSON.stringify(topUi));

// The cash readout rolls up to a new amount, glowing while it rolls, and
// the buttons are candy: a white rim and their own colour.
const cashRoll = await page.evaluate(async () => {
  const s = window.__clubNova.scene.getScene('club');
  const el = document.getElementById('cashVal');
  s.updateUI();
  const before = s.cash;
  s.cash = before + 400;
  s.updateUI();
  const out = { rolling: el.classList.contains('rolling') };
  for (let i = 0; i < 60 && el.classList.contains('rolling'); i++) await new Promise((r) => setTimeout(r, 50));
  out.landed = el.textContent === '$' + Math.floor(s.cash).toLocaleString('en-US') && (s.cash < 1000 || el.textContent.includes(','));
  out.stopped = !el.classList.contains('rolling');
  s.cash = before;
  s.updateUI();
  const pad = getComputedStyle(document.getElementById('boostButton'));
  out.rim = pad.borderTopColor;
  out.padColour = pad.getPropertyValue('--c').trim();
  return out;
});
check('the cash rolls up to a new amount; buttons have the candy look', cashRoll.rolling && cashRoll.landed && cashRoll.stopped && cashRoll.rim === 'rgb(255, 255, 255)' && !!cashRoll.padColour, JSON.stringify(cashRoll));
check('the Goals tab on the side drops the goals down and closes them (tab or x), not in the dock', topUi.startsClosed && topUi.opens && topUi.closes && topUi.xCloses && topUi.notInDock, JSON.stringify(topUi));

// With a drink in hand a guest goes and sits down with it when a seat is
// free, or stands somewhere quiet, never on the dance floor.
const drinkSpot = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  let p = s.patrons.find((q) => !q.gone && !q.leaving && !q.sitting && !q.seat);
  if (!p) {
    const cap = s.patronCapacity;
    s.patronCapacity = () => 99;
    s.trySpawnPatron();
    s.patronCapacity = cap;
    p = s.patrons.find((q) => !q.gone && !q.leaving && !q.sitting && !q.seat);
  }
  if (!p) return { noGuest: true };
  const bar = Object.values(s.placed).find((r) => s.isWorked && s.isWorked(r));
  const realRandom = Math.random;
  Math.random = () => 0.99;          // the standing branch
  let onFloor = 0;
  for (let i = 0; i < 40; i++) {
    s.pickDrinkingSpot(p, bar);
    if (p.targetGx !== undefined && s.isDanceFloorTile(p.targetGx, p.targetGy)) onFloor++;
  }
  Math.random = realRandom;
  out.onFloor = onFloor;
  // A free couch: they take a seat with the drink.
  let spot = null;
  for (let gy = 1; gy < s.gridH - 1 && !spot; gy++) for (let gx = 1; gx < s.gridW - 1 && !spot; gx++) {
    if (s.footprintValid(s.getFootprint('couch', 0, gx, gy), 'couch')) spot = [gx, gy];
  }
  const couch = spot && s.restoreProp('couch', 0, spot);
  Math.random = () => 0.01;
  s.pickDrinkingSpot(p, bar);
  Math.random = realRandom;
  out.seated = !!p.seat && p.seat.rec === couch;
  s.releaseSeat(p);
  if (couch) s.removeProp(couch);
  return out;
});
check('a guest with a drink sits down with it when a seat is free, and never drinks on the dance floor', !drinkSpot.noGuest && drinkSpot.onFloor === 0 && drinkSpot.seated, JSON.stringify(drinkSpot));

// The hand-drawn guests have no drink or sit-and-talk clips: they stand
// or sit instead (CLIP_FALLBACK in patrons.js).
const fallback = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const c = s.cutoutLook('suit01');
  return { drink: s.patronAnimKey({ patronCharacter: c, patronDir: 'front' }, 'drink') === `patron_${c}_idle_front`,
    talk: s.patronAnimKey({ patronCharacter: c, patronDir: 'back' }, 'sittalk') === `patron_${c}_sit_back` };
});
check('a guest drinking or chatting seated stands or sits (the hand-drawn guests have no drink or sit-and-talk drawings)', fallback.drink && fallback.talk, JSON.stringify(fallback));

// The stock meter on the right edge shows the drinks left: full when
// stocked, a step lower with every drink served, red when low; clicking it
// restocks and the liquid rises back to the top.
const meter = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const el = document.getElementById('drinkMeter');
  s.drinkStock = s.maxDrinkStock();
  s.renderMeter();
  out.full = el.style.getPropertyValue('--fill');
  const bar = Object.values(s.placed).find((r) => r.type && /Bar/i.test(r.type));
  if (!s.patrons.some((p) => !p.gone)) { s.patronCapacity = () => 99; s.trySpawnPatron(); }
  const guest = s.patrons.find((p) => !p.gone);
  if (guest) guest.order = 'cocktail';
  const price = bar && guest ? s.serveDrink(bar, guest) : null;
  out.priced = price > 0;
  out.oneLess = s.drinkStockLeft() === s.maxDrinkStock() - 1 && el.style.getPropertyValue('--fill') !== out.full;
  s.drinkStock = 1;
  s.renderMeter();
  out.noRed = !el.classList.contains('low');
  const cash = s.cash;
  s.cash = 100000;
  el.click();
  out.refilling = el.classList.contains('refilling');
  out.restocked = s.drinkStockLeft() === s.maxDrinkStock() && el.style.getPropertyValue('--fill') === '100.0%' && !el.classList.contains('low');
  out.paid = s.cash < 100000;
  s.cash = cash;
  out.noZoom = !document.getElementById('zoomSlider') && !document.getElementById('zoomIn');
  return out;
});
check('the stock meter is full when stocked and drops with each drink served (no red glow when low)', meter.full === '100.0%' && meter.priced && meter.oneLess && meter.noRed && meter.noZoom, JSON.stringify(meter));
check('clicking the stock meter restocks the bars, the liquid rising back to the top', meter.refilling && meter.restocked && meter.paid, JSON.stringify(meter));

// Money pops up over guests in big outlined letters; while a boost
// multiplies tips, "+1.5x Tip!" rides above the amount.
const moneyPop = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const plain = s.floatMoney(100, 100, '$5');
  const until = s.boostUntil;
  s.boostUntil = s.time.now + 30000;
  const boosted = s.floatMoney(100, 100, '$9');
  const cover = s.floatMoney(100, 100, '$5 Cover', false);
  s.boostUntil = until;
  const texts = (h) => h.list.map((t) => t.text);
  return { plain: texts(plain), boosted: texts(boosted), cover: texts(cover), big: parseInt(plain.list[0].style.fontSize, 10) };
});
check('money pops up big over guests, with "+1.5x Tip!" while tips are boosted (not on the cover charge)', moneyPop.plain.join() === '$5' && moneyPop.boosted.join() === '$9,+1.5x Tip!' && moneyPop.cover.join() === '$5 Cover' && moneyPop.big >= 20, JSON.stringify(moneyPop));

// Holding something to place always shows it where the pointer is, with the
// tiles it takes: green where it fits, red (and the picture tinted red)
// where it doesn't.
const held = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const real = s.levelInfo.bind(s);
  s.levelInfo = () => ({ ...real(), level: s.topUnlockLevel() });
  s.deselectProp();
  s.selectProp('vipLounge');
  const at = (gx, gy) => {
    s.hoverTile = { gx, gy };
    s.updateGhost();
    return { ghost: !!(s.ghost && s.ghost.visible), tinted: !!(s.ghost && s.ghost.isTinted), filled: s.footprintFill.commandBuffer.length > 0, outlined: s.footprintOutline.commandBuffer.length > 0 };
  };
  const bar = Object.values(s.placed).find((r) => /Bar$|^bar$/.test(r.type));
  let free = null;
  for (let x = 0; x < s.gridW && !free; x++) for (let y = 0; y < s.gridH && !free; y++) {
    if (s.footprintValid(s.getFootprint('vipLounge', s.currentFacing, x, y))) free = [x, y];
  }
  const out = { free: free ? at(...free) : null, blocked: at(bar.anchor[0], bar.anchor[1]) };
  s.deselectProp();
  s.levelInfo = real;
  out.clearedAfter = !s.ghost && s.footprintFill.commandBuffer.length === 0;
  return out;
});
check('a held item always shows with its tiles: green where it fits, red and tinted where it does not', held.free && held.free.ghost && !held.free.tinted && held.free.filled && held.free.outlined
  && held.blocked.ghost && held.blocked.tinted && held.blocked.filled && held.blocked.outlined && held.clearedAfter, JSON.stringify(held));

// Only the hand-drawn guest sheets are packed into the page (the older
// guest sheets were taken out to keep it small).
const sheets = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  return s.textures.getTextureKeys().filter((k) => /^patron_\d+$/.test(k)).length;
});
check('only the hand-drawn guest looks are loaded (old guest sheets gone)', sheets === 7, String(sheets));

// The cut-out puppet guy (art/characters/cutout) is a guest too, with every
// clip in both views, standing about as tall as the other guests.
const cut = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const i = s.cutoutLook('suit01');
  if (i === undefined) return { found: false };
  const clips = ['idle', 'walk', 'dance', 'sit'].flatMap((c) => ['front', 'back'].map((d) => `patron_${i}_${c}_${d}`));
  const c = s.drawPatronCharacterSprite(0, 0, 1, i);
  const d = s.drawPatronCharacterSprite(0, 0, 1, 0);
  const out = { i, anims: clips.every((k) => s.anims.exists(k)), height: Math.round(c.patronSprite.displayHeight), drawnHeight: Math.round(d.patronSprite.displayHeight) };
  c.destroy(); d.destroy();
  return out;
});
check('the cut-out puppet guy is a guest with idle, walk, dance and sit, front and back', cut.anims && cut.height > 0, JSON.stringify(cut));

// Staff, bouncers and celebrities wear one look for now (EVERYONE_LOOK, the
// white-suit guy since the first drawn guy was retired, October 2026).
const everyone = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const look = s.everyoneLook();
  const guests = s.patrons.filter((q) => !q.gone).map((q) => q.container.patronCharacter);
  const staff = Object.values(s.placed).filter((r) => r.staff).map((r) => r.staff.container.staffCharacter);
  const guards = (s.guards || []).map((g) => g.container && (g.container.patronCharacter ?? g.container.staffCharacter));
  return { look, guests: guests.every((c) => c === look), staff: staff.length > 0 && staff.every((c) => c === look), guards: guards.every((c) => c === undefined || c === look) };
});
check('staff and bouncers wear the white-suit guy for now (the first drawn guy is retired)', everyone.look !== undefined && everyone.guests && everyone.staff && everyone.guards, JSON.stringify(everyone));

// Someone in the line walks in as the same guy (the owner saw guests
// switch looks at the door).
const keepsLook = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const suit = s.cutoutLook('grey01'); // a guest look other than the staff's
  const guest = s.drawPatronSprite(0, 0, 1, suit); // what trySpawnPatron() draws for them
  const staff = s.drawPatronCharacterSprite(0, 0, 1, 99);
  const out = { suit, got: guest.patronCharacter, staffLook: staff.patronCharacter === s.everyoneLook() };
  guest.destroy(); staff.destroy();
  return out;
});
check('a guest from the line keeps their look inside the club; staff still wear the main look', keepsLook.suit !== undefined && keepsLook.got === keepsLook.suit && keepsLook.staffLook, JSON.stringify(keepsLook));

// The first girl look (girl01) is drawn in every clip now, so she joins the
// crowd and sits, and girl looks get girls' names.
const girl = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const g = s.cutoutLook('girl01');
  const keep = s.guestLooks;
  s.guestLooks = ['suit01', 'girl01'];
  let picked = false;
  for (let k = 0; k < 40; k++) if (s.randomGuestLook() === g) picked = true;
  s.guestLooks = keep;
  const girlsNames = ['Maya', 'Zoe', 'Aaliyah', 'Nia', 'Luna', 'Jade', 'Imani', 'Sofia', 'Kiara', 'Bella', 'Aria', 'Tia', 'Nova', 'Layla', 'Ruby', 'Skye', 'Dani', 'Mila', 'Zara', 'Camila'];
  const sits = s.canDoClip({ container: { patronCharacter: g } }, 'sit');
  // girl02, the red-haired girl in the leather jacket (October 2026).
  // and girl03, the blonde with the ponytail.
  const g2ok = ['girl02', 'girl03'].every((n) => {
    const c = s.cutoutLook(n);
    return c !== undefined && s.canDoClip({ container: { patronCharacter: c } }, 'sit') && s.canDoClip({ container: { patronCharacter: c } }, 'dance') && girlsNames.includes(s.guestName(c).split(' ')[0]);
  });
  // girl04, long dark hair and a white blazer: in the crowd, sits and dances.
  const g4 = s.cutoutLook('girl04');
  const g4ok = g4 !== undefined && s.canDoClip({ container: { patronCharacter: g4 } }, 'sit') && s.canDoClip({ container: { patronCharacter: g4 } }, 'dance') && girlsNames.includes(s.guestName(g4).split(' ')[0]);
  return { g4ok, found: g !== undefined, picked, sits, name: girlsNames.includes(s.guestName(g).split(' ')[0]), g2ok };
});
check('the girl looks are built, join the crowd, sit, dance, and get girls\' names', girl.found && girl.picked && girl.sits && girl.name && girl.g2ok && girl.g4ok, JSON.stringify(girl));

// Standing and walking drawings of a guest have heads about the same size
// (the owner saw guests grow when they set off walking, October 2026):
// the widest row across the top fifth of the figure, standing over walking.
const heads = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const width = (key, frame) => {
    const f = s.textures.getFrame(key, frame);
    const c = document.createElement('canvas'); c.width = f.cutWidth; c.height = f.cutHeight;
    const g = c.getContext('2d'); g.drawImage(f.source.image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const rows = [];
    for (let y = 0; y < c.height; y++) { let a = -1, b = -1; for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 40) { if (a < 0) a = x; b = x; } rows.push(a < 0 ? null : [a, b]); }
    const top = rows.findIndex(Boolean), bottom = rows.length - 1 - [...rows].reverse().findIndex(Boolean);
    let w = 0; for (let y = top; y <= top + Math.max(1, Math.floor((bottom - top) * 0.2)); y++) if (rows[y]) w = Math.max(w, rows[y][1] - rows[y][0] + 1);
    return w;
  };
  const out = {};
  for (const n of ['suit01', 'grey01', 'emo01', 'girl01', 'girl02', 'girl03', 'girl04']) {
    const c = s.cutoutLook(n), key = `patron_${c}`;
    const first = (clip, v) => s.anims.get(`${key}_${clip}_${v}`)?.frames[0]?.frame.name;
    if (c === undefined || first('idle', 'front') === undefined) { out[n] = null; continue; }
    out[n] = ['front', 'back'].map((v) => +(width(key, first('idle', v)) / width(key, first('walk', v))).toFixed(2));
  }
  return out;
});
check('standing and walking drawings of each guest have heads the same size, within 7%', Object.values(heads).every((r) => r && r.every((x) => x >= 0.93 && x <= 1.07)), JSON.stringify(heads));

// The suit guy is drawn in every clip now (October 2026), so he dances and
// sits like the drawn guy. (A look with a clip not drawn lists it under
// `missing` in its JSON and canDoClip() keeps it from that.)
const partial = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const suit = s.cutoutLook('suit01');
  const guy = s.cutoutLook('grey01');
  if (suit === undefined) return { found: false };
  const fake = (c) => ({ container: { patronCharacter: c }, type: { weights: { drink: 1, dance: 1, sit: 1, chat: 1, wander: 1, admire: 0 } } });
  const w = s.activityWeights(fake(suit));
  const g = s.activityWeights(fake(guy));
  return { found: true, suitDance: s.canDoClip(fake(suit), 'dance'), suitSit: s.canDoClip(fake(suit), 'sit'), suitWalk: s.canDoClip(fake(suit), 'walk'),
    weights: [w.dance, w.sit], guyWeights: [g.dance > 0 || !s.musicPlaying(), g.sit > 0] };
});
check('the suit guy, drawn in every clip now, dances and sits like the drawn guy', partial.found && partial.suitDance && partial.suitSit && partial.suitWalk
  && partial.weights[1] > 0 && partial.guyWeights[0] && partial.guyWeights[1], JSON.stringify(partial));

// Drinks: no menu to manage (the owner took it out). The bars serve every
// unlocked drink; guests order one (celebrities the priciest), pay its price,
// and fancier drinks take longer to mix. No menu card, pop-up or level-up line.
const noMenu = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const saved = { fans: s.fans };
  s.fans = 0;
  const out = { level1: s.drinkMenu().map((d) => d.key).join() };
  s.fans = s.fansForLevel(16);
  out.level16 = s.drinkMenu().map((d) => d.key).join();
  out.celebOrder = s.pickDrink({ celeb: {} }).key;
  out.noPopup = !document.getElementById('drinkMenu');
  out.noLevelUpLine = !s.unlocksAt(24).some((u) => u.name === 'Champagne');
  const bar = s.hireableRecords().find((r) => s.isWorked(r));
  const guest = s.patrons.find((p) => !p.leaving);
  if (bar && guest) { guest.order = 'champagne'; out.price = s.serveDrink(bar, guest); }
  out.slower = s.drinkOf('champagne').mix > s.drinkOf('beer').mix;
  s.fans = saved.fans;
  return out;
});
check('drinks have no menu: the bars serve every unlocked drink, celebrities order the priciest, fancier ones pay more and mix slower',
  noMenu.level1 === 'beer' && noMenu.level16 === 'beer,cocktail,shots,mojito,martini' && noMenu.celebOrder === 'martini' && noMenu.noPopup && noMenu.noLevelUpLine
  && (noMenu.price === undefined || noMenu.price >= 40) && noMenu.slower, JSON.stringify(noMenu));

// The daily gift: once a day; the streak moves on day by day (day 7 adds a
// decoration), starts over after a missed day, and only pays once a day.
const daily = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const show = Object.getPrototypeOf(s).showDaily;
  const saved = { cash: s.cash, fans: s.fans, daily: s.daily, inv: JSON.stringify(s.inventory) };
  s.daily = null;
  const out = {};
  out.shown = show.call(s, '2026-03-01') && document.getElementById('dailyBox').classList.contains('open');
  out.tiles = document.querySelectorAll('#dailyDays .dayTile').length;
  out.todayFirst = document.querySelector('#dailyDays .dayTile.today .dayName').textContent;
  const c0 = s.cash;
  document.getElementById('dailyCollect').click();
  out.paid = s.cash - c0;
  out.closed = !document.getElementById('dailyBox').classList.contains('open');
  out.again = show.call(s, '2026-03-01') === false && s.collectDaily('2026-03-01') === null;
  const days = [];
  for (const d of ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07']) days.push(s.collectDaily(d));
  out.streak = days.map((g) => g.day).join();
  out.day7decor = !!days[5].decor && s.inventoryCount(days[5].decor) > 0;
  out.wraps = s.collectDaily('2026-03-08').day === 1 || false;
  out.missed = s.collectDaily('2026-03-10').day;
  Object.assign(s, { cash: saved.cash, fans: saved.fans, daily: saved.daily, inventory: JSON.parse(saved.inv || '{}') });
  return out;
});
check('the daily gift comes once a day with a 7-day streak (day 7 adds a decoration) that starts over after a missed day', daily.shown && daily.tiles === 7 && daily.todayFirst === 'Day 1' && daily.paid === 100 && daily.closed && daily.again
  && daily.streak === '2,3,4,5,6,7' && daily.day7decor && daily.wraps && daily.missed === 1, JSON.stringify(daily));

// Save backup: the club as a code to copy, which reads back to the same
// club; anything else pasted is refused.
const backup = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  document.getElementById('backupButton').click();
  const code = document.getElementById('backupCode').value;
  const out = { open: document.getElementById('backupBox').classList.contains('open'), prefixed: code.startsWith('NOVA1:') };
  const back = s.readSaveCode(code);
  out.same = JSON.stringify(back) === JSON.stringify(s.serializeState());
  out.name = back && back.clubName;
  document.getElementById('backupPaste').value = 'hello there';
  document.getElementById('backupLoad').click();
  out.refused = /isn't a Club Nova save code/.test(document.getElementById('backupMsg').textContent);
  document.getElementById('backupClose').click();
  out.closed = !document.getElementById('backupBox').classList.contains('open');
  return out;
});
check('Save backup gives the club as a code that reads back the same, and refuses anything else', backup.open && backup.prefixed && backup.same && backup.name && backup.refused && backup.closed, JSON.stringify(backup));

// Regular floors go under furniture: holding one makes the furniture (and
// its staff) see-through and outlines the tile; laying it under a bar
// works, and putting the floor down makes everything solid again.
const underFloor = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const bar = Object.values(s.placed).find((r) => s.hireableRecords().includes(r));
  const [gx, gy] = bar.tiles[0];
  const cash = s.cash;
  s.cash = cash + 1000;
  s.selectProp('fpConcrete');
  s.hoverTile = { gx, gy };
  s.updateGhost();
  const out = { faded: bar.gameObject.alpha < 1 && (!bar.staff || bar.staff.container.alpha < 1), outlined: s.footprintOutline.commandBuffer.length > 0 };
  out.painted = s.paintFloor(gx, gy) && s.floorPaint[`${gx},${gy}`] === 'fpConcrete';
  s.deselectProp();
  out.solidAgain = bar.gameObject.alpha === 1;
  s.removeFloorPaint(gx, gy);
  s.cash = cash;
  return out;
});
check('a regular floor goes under furniture, which turns see-through while you hold it', underFloor.faded && underFloor.outlined && underFloor.painted && underFloor.solidAgain, JSON.stringify(underFloor));

// Test mode (?test, or the site's /test/ copy): top level, lots of cash, on
// its own save, and the real save is left alone.
const realSave = await page.evaluate(() => { window.__clubNova.scene.getScene('club').saveGame(); return localStorage.getItem('clubNovaSave_v2'); });
await page.goto(gameUrl + '?test');
await waitForScene();
const testMode = await page.evaluate((realSave) => {
  const s = window.__clubNova.scene.getScene('club');
  s.saveGame();
  return { level: s.levelInfo().level, top: s.topUnlockLevel(), cash: s.cash, tag: !!document.getElementById('testModeTag'),
    realKept: (() => { const r = JSON.parse(localStorage.getItem('clubNovaSave_v2') || 'null'); return !!r && r.cash < 10000000 && r.clubName === JSON.parse(realSave).clubName; })(),
    test: !!localStorage.getItem('clubNovaSave_v2_test') };
}, realSave);
check('test mode starts at the top level with lots of cash, on its own save', testMode.level >= testMode.top && testMode.cash >= 10000000 && testMode.tag && testMode.test && testMode.realKept,
  JSON.stringify({ level: testMode.level, top: testMode.top, cash: testMode.cash, tag: testMode.tag, test: testMode.test, realKept: testMode.realKept }));

// Seated guests and the furniture in front of them: on the Black Leather
// Booth turned away from the camera, a guest gets the cut-out of the
// part of the sofa in front of their seat drawn just over them (so the
// backrest hides them), and it goes when they get up.
const occl = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  let rec = null;
  for (let gy = 1; gy < s.gridH - 3 && !rec; gy++) for (let gx = 1; gx < s.gridW - 3 && !rec; gx++) {
    if (s.footprintValid(s.getFootprint('blackBooth', 180, gx, gy), 'blackBooth')) rec = s.restoreProp('blackBooth', 180, [gx, gy]);
  }
  if (!rec) return { placed: false };
  s.trySpawnPatron();
  const p = s.patrons.find((q) => !q.gone && !q.sitting && !q.leaving);
  if (!p) return { placed: true, guest: false };
  s.claimSpecificSeat(p, { rec, i: 0, access: s.seatAccessTile(rec, 0) || rec.anchor });
  s.sitDown(p);
  const occ = p.seatOccluder;
  const out = { placed: true, seats: rec.seatTaken.length, occluder: !!occ && occ.texture.key, above: !!occ && occ.depth > p.container.depth,
    overPiece: !!occ && p.container.depth > rec.gameObject.depth };
  s.releaseSeats(rec);
  out.gone = !p.seatOccluder;
  s.removeProp(rec);
  return out;
});
check('a guest sitting with a sofa back between them and the camera is hidden by it (its cut-out over them), and it goes when they get up',
  occl.occluder === 'seat_blackBooth_occ0_180' && occl.above && occl.overPiece && occl.gone, JSON.stringify(occl));

// Real songs, the way the play link serves the game: the page from a web
// server, the MP3s as separate files next to it (dist/music/), each
// downloaded when it plays, in time with its measured tempo. The game's
// page itself stays small (no songs packed in).
{
  const http = await import('node:http');
  const dist = path.join(root, 'dist');
  const server = http.createServer((req, res) => {
    const file = path.join(dist, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!file.startsWith(dist) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': file.endsWith('.mp3') ? 'audio/mpeg' : file.endsWith('.json') ? 'application/json' : 'text/html' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port;
  const songPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await songPage.goto(`http://localhost:${port}/`);
  await songPage.waitForFunction(() => {
    const s = window.__clubNova && window.__clubNova.scene.getScene('club');
    return s && s.world && s.sys.settings.status >= 5 && window.__clubMusic;
  }, null, { timeout: 60000 });
  await songPage.evaluate(() => {
    const s = window.__clubNova.scene.getScene('club');
    s.showLevelUp = () => {};
    if (!s.clubName) s.setClubName('Test Club');
    document.getElementById('namePrompt')?.classList.remove('open');
    document.getElementById('dailyBox')?.classList.remove('open');
  });
  await songPage.mouse.click(640, 400);
  const song = await songPage.evaluate(async () => {
    const s = window.__clubNova.scene.getScene('club');
    const M = window.__clubMusic;
    for (let i = 0; i < 150 && !M.source; i++) await new Promise((r) => setTimeout(r, 100));
    const step0 = M.step;
    await new Promise((r) => setTimeout(r, 600));
    return { url: s.currentSong().url, length: s.songLength(), bpm: s.currentSong().bpm, playing: M.playing,
      seconds: M.source ? Math.round(M.source.buffer.duration) : 0, beats: M.step !== step0 };
  });
  check('over the web, the club plays real songs (separate MP3 files), each for its own length, in time with its tempo',
    /\/music\/[\w-]+\.mp3$/.test(song.url || '') && song.length > 60000 && song.seconds > 60 && song.beats, JSON.stringify(song));
  // A copy left open notices a newer build on the site and offers to update.
  const upd = await songPage.evaluate(async () => {
    const s = window.__clubNova.scene.getScene('club');
    const same = await s.checkForUpdate();
    const shownSame = document.getElementById('updateButton').classList.contains('open');
    const real = s.buildId;
    s.buildId = 'an-older-build';
    const newer = await s.checkForUpdate();
    const shown = document.getElementById('updateButton').classList.contains('open');
    s.buildId = real;
    await s.checkForUpdate();
    return { same, shownSame, newer, shown, id: real };
  });
  check('a copy left open (like a Home Screen app) notices a newer version on the site and shows the update button', !upd.same && !upd.shownSame && upd.newer && upd.shown && !!upd.id, JSON.stringify(upd));
  const pageMb = fs.statSync(path.join(dist, 'index.html')).size / 1e6;
  check('the game page stays small (no songs packed into it)', pageMb < 18, `${pageMb.toFixed(1)} MB`);
  await songPage.close();
  server.close();
}

// XP from guests: +1 walking in, +2 a dance finished, +3 a decoration admired.
const guestXp = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  let f = s.fans;
  const n = s.patrons.length;
  s.trySpawnPatron();
  out.enter = s.patrons.length > n ? s.fans - f : 1;
  const p = s.patrons.filter((q) => !q.gone && !q.leaving).pop();
  f = s.fans;
  p.activity = { kind: 'dance', until: s.time.now - 1 };
  s.nextActivityStep(p);
  out.danced = s.fans - f;
  return out;
});
check('guests bring XP walking in (+1) and finishing a dance (+2)', guestXp.enter === 1 && guestXp.danced >= 2, JSON.stringify(guestXp));

// Kinds of guest: regulars, party animals, social butterflies, big spenders,
// high rollers, VIP guests and troublemakers; the big-spending kinds come more
// often to a fancier club, order pricier drinks and tip more. Comfier seats
// (by price, VIP booths most) cheer guests up faster; a happy guest stays longer.
const guestKinds = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const count = (n) => { const c = {}; for (let i = 0; i < n; i++) { const t = s.pickGuestType(); c[t.key] = (c[t.key] || 0) + 1; } return c; };
  const realLux = s.luxury.bind(s);
  s.luxury = () => 0;
  const plain = count(4000);
  s.luxury = () => 1200;
  const fancy = count(4000);
  s.luxury = realLux;
  const rich = (c) => (c.bigSpender || 0) + (c.highRoller || 0) + (c.vip || 0);
  out.kinds = Object.keys(fancy).sort().join();
  out.richerWhenFancy = rich(fancy) > rich(plain) * 1.5;
  const types = Object.fromEntries(['regular', 'vip', 'bigSpender'].map((k) => [k, s.pickGuestType.call({ luxury: () => 0 }) && null]));
  const T = (key) => { for (let i = 0; i < 20000; i++) { const t = s.pickGuestType(); if (t.key === key) return t; } return null; };
  const vipT = T('vip'), regT = T('regular'), bigT = T('bigSpender');
  out.vipTipsMore = s.tipAmount({ mood: 60, type: vipT }, 10) > s.tipAmount({ mood: 60, type: regT }, 10);
  const menu = s.drinkMenu();
  const cheapest = Math.min(...menu.map((d) => d.price));
  out.priceyOrders = menu.length < 2 || Array.from({ length: 30 }, () => s.pickDrink({ type: bigT }).price).every((p) => p > cheapest);
  out.stool = s.seatComfort('woodStool');
  out.booth = s.seatComfort('vipLounge');
  out.comfier = out.booth > out.stool;
  // A guest still happy when their visit runs out stays a while longer.
  s.trySpawnPatron();
  const p = s.patrons.filter((q) => !q.gone && !q.leaving).pop();
  if (p) {
    p.mood = 90; p.stayedLonger = false; p.despawnAt = s.time.now - 1;
    s.chooseActivity(p);
    out.stays = !p.leaving && p.despawnAt > s.time.now;
  }
  return out;
});
check('seven kinds of guest; big spenders, high rollers and VIPs come more often to a fancier club, order pricier drinks and tip more', guestKinds.kinds === 'bigSpender,highRoller,partier,regular,social,troublemaker,vip' && guestKinds.richerWhenFancy && guestKinds.vipTipsMore && guestKinds.priceyOrders, JSON.stringify(guestKinds));
check('seats have comfort (VIP booths comfier than stools), and a guest still happy at the end of their visit stays longer', guestKinds.comfier && guestKinds.stays, JSON.stringify(guestKinds));

// DJ, bar and seating upgrades: a better booth entertains more; Song
// Dedication cheers one guest (then a cooldown); Bar Tricks makes a bar's
// tips bigger for a while; training makes bartenders faster; drinks run out
// and the bars are restocked from Staff; big spenders pay to sit at a VIP booth.
const upgrades = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const realBooth = s.clubBooth.bind(s);
  s.clubBooth = () => ({ type: 'woodBooth' }); out.wood = s.djQuality();
  s.clubBooth = () => ({ type: 'holoBooth' }); out.holo = s.djQuality();
  s.clubBooth = realBooth;
  out.boothMatters = out.holo > out.wood;
  s.trySpawnPatron();
  const p = s.patrons.filter((q) => !q.gone && !q.leaving).pop();
  s.dedicationAt = 0;
  if (p) { p.mood = 40; out.dedicated = s.dedicateSong(p) && p.mood >= 65; out.cooldown = !s.dedicateSong(p); }
  const bar = s.hireableRecords().find((r) => r.staff);
  bar.staff.tricksAt = 0; bar.staff.tricksUntil = 0;
  out.tricks = s.barTricks(bar) && s.barTricksFactor(bar) === 1.5 && !s.barTricks(bar);
  bar.staff.tricksUntil = 0;
  const real = s.levelInfo.bind(s);
  const cash0 = s.cash;
  s.levelInfo = () => ({ ...real(), level: 3 });
  s.cash = 5000; s.barTraining = 0; bar.staff.fastUntil = 0;
  out.trained = s.trainBartenders() && s.barTraining === 1 && Math.abs(s.bartenderSpeed(bar.staff) - 1.2) < 1e-9;
  out.notYet = !s.trainBartenders(); // the next level of training is at level 8
  s.levelInfo = real;
  s.barTraining = 0;
  // Drink stock.
  const full = s.maxDrinkStock();
  s.drinkStock = 0;
  const q = s.patrons.find((x) => !x.gone && !x.leaving && !x.queue);
  out.cantOrderWhenOut = q ? !s.joinBarQueue(q) : true;
  s.cash = 5000;
  out.restockCost = s.restockCost();
  out.restocked = s.restockBar() && s.drinkStockLeft() === full && 5000 - s.cash === full * 2;
  // VIP booth reservation.
  const roller = { type: { vipSeats: true }, container: { x: 0, y: 0 }, spent: 0 };
  const c1 = s.cash;
  out.fee = s.vipBoothFee(roller, { type: 'vipLounge' });
  out.feeOnce = s.vipBoothFee(roller, { type: 'vipLounge' }) === 0 && s.cash - c1 === out.fee;
  out.regularNoFee = s.vipBoothFee({ type: { vipSeats: false }, container: { x: 0, y: 0 } }, { type: 'vipLounge' }) === 0;
  s.cash = cash0;
  return out;
});
check('a better DJ booth entertains more; Song Dedication cheers a guest up, then recovers', upgrades.boothMatters && upgrades.dedicated && upgrades.cooldown, JSON.stringify(upgrades));
check('Bar Tricks makes a bar\'s tips 1.5x for a while; training makes bartenders 20% faster (more at higher levels)', upgrades.tricks && upgrades.trained && upgrades.notYet, JSON.stringify(upgrades));
check('drinks run out (nobody can order) and restocking (the drink meter) fills the bars for $2 a drink; big spenders pay once to sit at a VIP booth', upgrades.cantOrderWhenOut && upgrades.restocked && upgrades.fee >= 20 && upgrades.feeOnce && upgrades.regularNoFee, JSON.stringify(upgrades));

// Parties have their own look: guests dress up (masks at the Masquerade)
// and the room gets effects (neon lights flying round at Neon Night); it
// all goes when the party ends.
const partyLook = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  s.trySpawnPatron();
  const inside = () => s.patrons.filter((p) => !p.gone && !p.celeb);
  s.startPartyFx({ key: 'masquerade' });
  out.masked = inside().length > 0 && inside().every((p) => !!p.container.partyCostume);
  s.trySpawnPatron();
  out.newcomerDressed = inside().every((p) => !!p.container.partyCostume);
  s.startPartyFx({ key: 'neon' });
  out.lights = s.partyFx.objects.filter((o) => o.active).length >= 5 && s.partyFx.key === 'neon';
  const objs = [...s.partyFx.objects];
  s.stopPartyFx();
  out.cleared = !s.partyFx && objs.every((o) => !o.active) && inside().every((p) => !p.container.partyCostume);
  return out;
});
check('parties have their own look: guests dress up (masks, glasses, hats) and the room gets effects (flying neon lights), all gone when it ends', partyLook.masked && partyLook.newcomerDressed && partyLook.lights && partyLook.cleared, JSON.stringify(partyLook));

// The way in stays open: nothing solid goes on the door tile or beside it.
// A guest standing where something is placed steps off to a free tile.
const wayIn = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const d = s.doorTile();
  const beside = [[d.gx + 1, d.gy], [d.gx, d.gy + 1], [d.gx, d.gy - 1]].find(([x, y]) => s.inGrid(x, y));
  const out = { blocked: !s.footprintValid([beside], 'plant'), floorOk: s.footprintValid([beside], 'basicFloor') };
  s.trySpawnPatron();
  const p = s.patrons.filter((q) => !q.gone && !q.sitting && !q.leaving).pop();
  let spot = null;
  for (let y = 3; y < s.gridH - 1 && !spot; y++) for (let x = 3; x < s.gridW - 1 && !spot; x++) if (s.footprintValid([[x, y]], 'plant') && !s.patronTileOccupied(x, y)) spot = [x, y];
  if (p && spot) {
    [p.gx, p.gy] = spot; p.moving = false;
    const cash = s.cash; s.cash += 500;
    s.selectProp('plant'); s.placeProp(spot[0], spot[1]); s.deselectProp();
    out.steppedOff = !(p.gx === spot[0] && p.gy === spot[1]) && !s.isBlockingProp(p.gx, p.gy);
    s.sellProp(spot[0], spot[1]); s.cash = cash;
  }
  // A ring of furniture two steps out would box the door into a pocket: the last piece of it is refused.
  const ring = [];
  for (let x = d.gx - 2; x <= d.gx + 2; x++) for (let y = d.gy - 2; y <= d.gy + 2; y++) if (Math.abs(x - d.gx) + Math.abs(y - d.gy) === 2 && s.inGrid(x, y)) ring.push([x, y]);
  out.ringOk = s.footprintValid(ring.slice(0, -1), 'plant');
  out.boxedIn = !s.footprintValid(ring, 'plant') && s.footprintValid(ring, 'basicFloor');
  return out;
});
check('nothing solid can block the doorway or box it in (floors can), and a guest where something is placed steps off it', wayIn.blocked && wayIn.floorOk && wayIn.steppedOff && wayIn.ringOk && wayIn.boxedIn, JSON.stringify(wayIn));

// The How to play guide: steps that move on as you do them, glowing round
// the button they talk about; skippable, saved, and the ? button runs it again.
const guide = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  document.getElementById('tipsButton').click();
  out.open = document.getElementById('tutorialBox').classList.contains('open') && s.tutorial.step === 0;
  document.getElementById('tutorialNext').click();
  out.glows = document.getElementById('navBuild').classList.contains('tutorialGlow');
  s.setDockTab('decor');
  s.tickTutorial();
  out.movedOn = s.tutorial.step === 2;
  out.saved = s.serializeState().tutorial.step === 2;
  document.getElementById('tutorialSkip').click();
  out.skipped = s.tutorial.done && !document.getElementById('tutorialBox').classList.contains('open') && !document.querySelector('.tutorialGlow');
  s.closeDock();
  return out;
});
check('the How to play guide walks through the basics (moves on as you do each step, glows round its button), can be skipped, and the ? button runs it again', guide.open && guide.glows && guide.movedOn && guide.saved && guide.skipped, JSON.stringify(guide));

// One-time tips: the first time something comes up (here, a full club) a tip
// shows on the guide's card, glowing round its button; Got it closes it, and
// it never shows again (saved).
const hints = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const tick = Object.getPrototypeOf(s).tickHints;
  const out = {};
  s.hintsSeen = ['unworkedBar', 'lowStock', 'troublemaker', 'barsFull', 'boothUpgrade'];
  s.hint = null; s.nextHintAt = 0;
  const cap = s.patronCapacity;
  s.patronCapacity = () => 0;
  tick.call(s);
  const box = document.getElementById('tutorialBox');
  out.shown = box.classList.contains('open') && box.classList.contains('hint') && /full/.test(document.getElementById('tutorialText').textContent);
  out.glow = document.getElementById('hudStats').classList.contains('tutorialGlow');
  out.saved = s.serializeState().hintsSeen.includes('full');
  document.getElementById('tutorialNext').click();
  out.closed = !box.classList.contains('open') && !document.querySelector('.tutorialGlow');
  s.nextHintAt = 0;
  tick.call(s);
  out.once = !box.classList.contains('open');
  s.patronCapacity = cap;
  return out;
});
check('one-time tips show the first time something comes up (a full club), glow round their button, and never again', hints.shown && hints.glow && hints.saved && hints.closed && hints.once, JSON.stringify(hints));


// Staff: the Staff panel shows people (bartenders per bar, bouncers) with
// pictures; more bouncers unlock with levels. Troublemakers bother the guests
// near them; a bouncer walks over and walks them out the door, for 5 XP.
const security = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const out = {};
  const real = s.levelInfo.bind(s);
  const cash0 = s.cash;
  s.levelInfo = () => ({ ...real(), level: 8 });
  s.cash = 5000;
  s.setDockTab('staff');
  s.shopItemsEl.dataset.rendered = '';
  s.renderStaffCard();
  out.people = document.querySelectorAll('#shopItems .staffPerson').length;
  out.portraits = [...document.querySelectorAll('#shopItems .staffPerson .icon')].every((e) => /url\(/.test(e.style.backgroundImage));
  out.hireCard = !!document.querySelector('#shopItems .hireBouncer');
  out.groups = [...document.querySelectorAll('#shopItems .staffGroupTitle')].map((e) => e.firstChild.textContent).join();
  out.headshots = [...document.querySelectorAll('#shopItems .headshot')].every((e) => /data:image/.test(e.style.backgroundImage));
  out.hired = s.hireBouncer() && s.guards.length === 2 && s.bouncers === 2;
  out.cantThird = !s.hireBouncer() && s.guards.length === 2; // the third unlocks at 18
  // Bouncers are guest size, inside and at the door (the owner found them too big).
  out.guestSize = s.guards.every((b) => Math.abs(b.container.scaleY - 1) < 1e-6) && (!s.streetBouncer || Math.abs(s.streetBouncer.container.scaleY - 1) < 1e-6);
  out.saved = s.serializeState().bouncers === 2;
  out.fired = s.fireBouncer() && s.guards.length === 1;
  s.levelInfo = real;
  s.cash = cash0;
  s.closeDock();
  // A troublemaker next to another guest.
  for (let i = 0; i < 2; i++) s.trySpawnPatron();
  const inside = s.patrons.filter((p) => !p.gone && !p.leaving);
  const [bad, victim] = inside.slice(-2);
  if (!bad || !victim) return out;
  for (const p of [bad, victim]) { p.entering = false; p.moving = false; p.sitting = false; p.troublemaker = false; }
  bad.troublemaker = true; bad.annoyAt = 0; bad.disturbances = 0;
  const g = s.guard;
  // The bouncer standing idle (not mid-walk or settling an argument), the only one on duty.
  g.moving = false; g.goal = null; g.target = null; s.argument = null;
  const others = s.guards.filter((o) => o !== g && !o.target);
  for (const o of others) o.target = {};
  bad.gx = g.gx + 2; bad.gy = g.gy; victim.gx = bad.gx + 1; victim.gy = bad.gy;
  const mood0 = victim.mood = 80;
  s.tickTroublemakers();
  for (const o of others) o.target = null;
  out.annoyed = victim.mood < mood0 && bad.disturbances === 1;
  out.spotted = g.target === bad && bad.targetedBy === g;
  const fans0 = s.fans;
  g.goal = null;
  s.escortOut(g, bad);
  out.out = bad.ejected && bad.leaving && s.fans - fans0 === 5 && !g.target;
  return out;
});
check('the Staff panel is grouped (Bar, Bartenders, Bouncers) with headshots; a second bouncer can be hired at level 8 (saved), a third not until 18; bouncers are guest size', security.people >= 2 && security.portraits && security.groups === 'Bar,Bartenders,Bouncers' && security.headshots && security.hireCard && security.hired && security.cantThird && security.guestSize && security.saved && security.fired, JSON.stringify(security));
check('a troublemaker upsets guests near them; a bouncer spots them and walks them out the door, for 5 XP', security.annoyed && security.spotted && security.out, JSON.stringify(security));

// The street: modelled buildings line both back roads (both facings), the
// street people walk by in groups and stand chatting in small groups.
const streetLook = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const imgs = s.buildingLayer ? s.buildingLayer.list.filter((o) => o.type === 'Image') : [];
  const noLights = !s.streetStrings && !s.textures.exists('streetBulb');
  const keys = imgs.map((i) => i.texture.key);
  return {
    buildings: imgs.length,
    both: keys.some((k) => k.endsWith('_0')) && keys.some((k) => k.endsWith('_90')),
    kinds: new Set(keys.map((k) => k.replace(/^bldg_|_\d+$/g, ''))).size,
    noLights,
    hangouts: (s.hangouts || []).length,
    hangoutPeople: (s.hangouts || []).reduce((n, h) => n + h.people.length, 0),
  };
});
const groupWalk = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const n0 = s.streetWalkers.length;
  const r = Math.random; Math.random = () => 0.01;   // a group, of three
  try { s.spawnPasserBy(); } finally { Math.random = r; }
  return s.streetWalkers.length - n0;
});
check('the street: modelled buildings line both back roads, every one different (about 20), no strings of bulbs hang across the roads (the owner took them out), groups chat on the sidewalk, and people walk by in groups', streetLook.buildings >= 18 && streetLook.kinds === streetLook.buildings && streetLook.noLights && streetLook.both && streetLook.hangouts >= 2 && streetLook.hangoutPeople >= 4 && groupWalk >= 2, JSON.stringify({ ...streetLook, groupWalk }));

// The October 2026 wallpapers: each paints a wall section at the top level.
const newWalls = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const fans = s.fans, cash = s.cash, held = s.selectedProp, before = s.wallpaper.R0;
  s.fans = Math.max(s.fans, s.fansForLevel(s.topUnlockLevel()));
  const types = ['wpCinder', 'wpSubway', 'wpPlanks', 'wpSpeakers', 'wpArches', 'wpBottles', 'wpPurpleGlow', 'wpIce', 'wpLedDots'];
  const painted = types.filter((t) => { s.cash = 1e6; s.selectedProp = t; s.paintWall('R0'); return s.wallpaper.R0 === t; });
  s.selectedProp = held; s.fans = fans; s.cash = cash;
  if (before) { s.wallpaper.R0 = before; s.drawWallSection('R0', before); } else { delete s.wallpaper.R0; s.wallImages.R0?.destroy(); delete s.wallImages.R0; }
  return { painted: painted.length, of: types.length };
});
check('the nine new wallpapers each paint a wall', newWalls.painted === newWalls.of, JSON.stringify(newWalls));
// After a party the club rests for 6 minutes before the next can be thrown.
const partyRest = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const was = s.partyReadyAt;
  s.partyReadyAt = Date.now() + 6 * 60 * 1000;
  const out = { blocked: /Next party in [56]:/.test(s.partyBlocker() || ''), refused: s.throwParty('house') === false };
  s.partyReadyAt = Date.now() - 1;
  out.freeAfter = !s.partyBlocker(s.partyBlocker ? undefined : undefined);
  s.partyReadyAt = was;
  return out;
});
check('after a party there is a 6 minute rest before the next one', partyRest.blocked && partyRest.refused && partyRest.freeAfter, JSON.stringify(partyRest));
// Wall decorations hang on a wall section (one each), are saved, show in
// the Walls key, and the Edit tools take them down again.
const wallDecor = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  const fans = s.fans, cash = s.cash;
  s.fans = Math.max(s.fans, s.fansForLevel(s.topUnlockLevel()));
  s.cash = 1e6;
  const out = {};
  s.selectProp('ledPoleCyan');
  out.hung = s.placeWallDecor('L2');
  s.selectProp('neonHeart');
  out.twice = s.placeWallDecor('L2') === false;
  s.deselectProp();
  out.drawn = !!s.wallDecorImages?.['L2:mid'] && s.wallDecorImages['L2:mid'].texture.key === 'decor_wallLedCyan_90'; // the 3D piece, facing the room from the left wall
  s.selectProp('bottleShelf');
  out.wide = s.placeWallDecor('R4') && s.wallDecorAnchor('R5') === 'R4:mid' && s.placeWallDecor('R5') === false;
  s.editWallDecor('R5', 'sell');
  s.deselectProp();
  out.saved = s.serializeState().wallDecor['L2:mid'] === 'ledPoleCyan';
  s.setShopCategory('Decorations');
  out.inShop = [...document.querySelectorAll('#shopItems .propSlot')].some((e) => e.dataset.tipName === 'Blue LED Pole');
  const c0 = s.cash;
  out.sold = s.editWallDecor('L2', 'sell') && !s.wallDecor['L2:mid'] && s.cash > c0;
  s.fans = fans; s.cash = cash;
  return out;
});
check('wall decorations are 3D pieces hung on a wall section (one each, the shelf two), saved, sold with the Decorations, and can be taken down', wallDecor.hung && wallDecor.twice && wallDecor.drawn && wallDecor.wide && wallDecor.saved && wallDecor.inShop && wallDecor.sold, JSON.stringify(wallDecor));

// An old save with items taken out of the game (the Royal Thrones, the
// October 2026 review's cuts) gets their price back, placed, stored or on a wall.
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const tp = await ctx.newPage();
  await tp.goto(gameUrl);
  await tp.evaluate(() => localStorage.setItem('clubNovaSave_v2', JSON.stringify({ cash: 100, fans: 0, clubName: 'Old Club', placed: [{ type: 'throneBooth', anchor: [5, 5], facing: 0 }, { type: 'tikiBar', anchor: [2, 2], facing: 0 }], inventory: { throneBooth: 1, gargoyle: 2 }, wallpaper: { R1: 'wpTheatre' } })));
  await tp.reload();
  await tp.waitForFunction(() => { const s = window.__clubNova && window.__clubNova.scene.getScene('club'); return s && s.world && s.sys.settings.status >= 5; }, null, { timeout: 60000 });
  const old = await tp.evaluate(() => { const s = window.__clubNova.scene.getScene('club'); return { cash: s.cash, placed: Object.values(s.placed).some((r) => r.type === 'throneBooth' || r.type === 'tikiBar'), stored: !!(s.inventory || {}).throneBooth || !!(s.inventory || {}).gargoyle, wall: s.wallpaper.R1 || null }; });
  check('an old save\'s removed items (Royal Thrones, the review\'s cuts) are refunded, placed, stored or on the wall', old.cash >= 4154 && !old.placed && !old.stored && !old.wall, JSON.stringify(old));
  await ctx.close();
}

// The top of the screen floats on the club like Nightclub City's: no panel behind the
// player's level, XP bar and cash; the small square buttons in one row under the bar;
// each stat its own tile.
const topHud = await page.evaluate(() => {
  const st = getComputedStyle(document.getElementById('hudProfile'));
  const tops = [...document.querySelectorAll('#hudProfile .toolButton, #hudProfile .songButton')].map((b) => Math.round(b.getBoundingClientRect().top));
  const tiles = [...document.querySelectorAll('#hudStats .statButton')].map((t) => t.getBoundingClientRect());
  const strip = document.getElementById('topStrip').getBoundingClientRect();
  const firstTile = document.querySelector('#hudStats .statButton').getBoundingClientRect();
  const boost = getComputedStyle(document.getElementById('boostButton'));
  const pad = document.getElementById('navBuild');
  const ledge = document.getElementById('dock').getBoundingClientRect();
  return { ledgeTabs: !!pad.querySelector('svg.uiArt') && getComputedStyle(pad).backgroundImage === 'none' && ledge.bottom >= window.innerHeight - 1, bluePanels: getComputedStyle(document.querySelector('#hudStats .statValue')).backgroundImage.includes('gradient'), chrome: parseFloat(boost.borderTopLeftRadius) <= 8 && boost.backgroundImage.includes('gradient') && !!document.querySelector('#boostButton svg.uiArt'), strip: strip.top === 0 && strip.width >= window.innerWidth - 1 && firstTile.bottom <= strip.bottom + 2, panel: st.backgroundImage !== 'none' || st.backgroundColor !== 'rgba(0, 0, 0, 0)', bar: Math.round(document.querySelector('#hudProfile .xpBar').getBoundingClientRect().width), buttons: tops.length, oneRow: new Set(tops).size === 1, tilesApart: tiles.every((t, i) => i === 0 || t.left - tiles[i - 1].right >= 4) };
});
check('the top sits on a carbon-fibre strip like Nightclub City\'s, chrome stat tiles round blue panels and chrome buttons, the tab pictures standing on a ledge over a blue panel at the bottom: no panel behind the level, a long XP bar, the square buttons in one row, the stats as separate tiles', topHud.ledgeTabs && topHud.bluePanels && topHud.chrome && topHud.strip && !topHud.panel && topHud.bar >= 250 && topHud.buttons === 7 && topHud.oneRow && topHud.tilesApart, JSON.stringify(topHud));

// Restocking is only the drink meter (the owner's call): the Staff panel has no stock card.
const noStockCard = await page.evaluate(() => {
  const s = window.__clubNova.scene.getScene('club');
  s.setDockTab('staff'); s.renderStaffCard();
  const n = document.querySelectorAll('#shopItems .stockSlot').length;
  const menu = [...document.querySelectorAll('#shopItems .menuSlot')].filter((e) => !e.classList.contains('trainSlot')).length;
  s.closeDock();
  return { n, menu };
});
check('the Staff panel has no restock card or drink menu card (restocking is the drink meter)', noStockCard.n === 0 && noStockCard.menu === 0, JSON.stringify(noStockCard));

// Phones: on a touch screen a tap on a guest opens their card, a tap
// collects a gold coin (a little off the badge still counts), two fingers
// pinch to zoom, and the HUD's top panels don't overlap.
{
  const phone = await browser.newContext({ ...devices['iPhone 13'] });
  const tp = await phone.newPage();
  tp.on('pageerror', (e) => errors.push(`phone: ${e.message}`));
  await tp.goto(gameUrl);
  await tp.waitForFunction(() => { const s = window.__clubNova && window.__clubNova.scene.getScene('club'); return s && s.world && s.sys.settings.status >= 5; }, null, { timeout: 120000 });
  await tp.evaluate(() => {
    const s = window.__clubNova.scene.getScene('club');
    s.showLevelUp = () => {}; s.showDaily = () => false;
    if (!s.clubName) s.setClubName('Phone Club');
    document.getElementById('namePrompt')?.classList.remove('open');
    document.getElementById('dailyBox')?.classList.remove('open');
  });
  const at = await tp.evaluate(() => {
    const s = window.__clubNova.scene.getScene('club');
    s.trySpawnPatron();
    const p = s.patrons[s.patrons.length - 1];
    p.moving = false; p.path = [];
    const st = s.gridToScreen(5, 5);
    p.container.x = st.sx; p.container.y = st.sy;
    s.time.timeScale = 0; s.tweens.timeScale = 0;
    return { x: s.world.x + st.sx * s.world.scaleX, y: s.world.y + (st.sy - 40) * s.world.scaleY };
  });
  await tp.waitForTimeout(200);
  await tp.touchscreen.tap(at.x, at.y);
  await tp.waitForTimeout(300);
  const card = await tp.evaluate(() => document.getElementById('infoCard').classList.contains('open'));
  await tp.evaluate(() => document.getElementById('infoCard').classList.remove('open'));
  const bonus = await tp.evaluate(() => {
    const s = window.__clubNova.scene.getScene('club');
    s.offerBonus(s.patrons[s.patrons.length - 1]);
    const b = s.bonuses[s.bonuses.length - 1];
    return { x: s.world.x + b.holder.x * s.world.scaleX, y: s.world.y + b.holder.y * s.world.scaleY, cash: s.cash, amount: b.amount };
  });
  await tp.touchscreen.tap(bonus.x + 4, bonus.y + 6);
  await tp.waitForTimeout(300);
  const paid = await tp.evaluate(() => window.__clubNova.scene.getScene('club').cash) - bonus.cash;
  const cdp = await phone.newCDPSession(tp);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const zoom = () => tp.evaluate(() => window.__clubNova.scene.getScene('club').world.scaleX);
  const z0 = await zoom();
  await touch('touchStart', [[150, 400]]);
  await touch('touchStart', [[150, 400], [240, 400]]);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', [[150 - i * 5, 400], [240 + i * 5, 400]]); await tp.waitForTimeout(20); }
  await touch('touchEnd', []);
  await tp.waitForTimeout(200);
  const z1 = await zoom();
  const layout = await tp.evaluate(() => {
    const a = document.getElementById('hudProfile').getBoundingClientRect();
    const b = document.getElementById('hudRight').getBoundingClientRect();
    const t = document.getElementById('navBar').getBoundingClientRect();
    const btn = document.getElementById('actionButtons').getBoundingClientRect();
    return { below: Math.round(b.top - a.bottom), fits: a.right <= window.innerWidth && b.right <= window.innerWidth, tabsWide: Math.round(t.width / window.innerWidth * 100), buttonsAboveTabs: btn.bottom <= t.top };
  });
  // A phone's sharp screen gets a sharp picture: the canvas has 2 dots per CSS pixel
  // (SHARP.maxDpr; the iPhone has 3) while taps still land where they should (above).
  const sharp = await tp.evaluate(() => { const s = window.__clubNova.scene.getScene('club'); const c = s.game.canvas; return { dpr: window.devicePixelRatio, dots: c.width / c.getBoundingClientRect().width, cam: s.cameras.main.zoom }; });
  check('on a sharp phone screen the game draws at 2 dots per pixel, not stretched', sharp.dots === 2 && sharp.cam === 2, JSON.stringify(sharp));
  check('on a phone, tapping a guest opens their card', card);
  check('on a phone, tapping a gold coin collects it', paid === bonus.amount, `paid ${paid}`);
  check('on a phone, two fingers pinch to zoom', z1 > z0 * 1.3, `${z0.toFixed(2)} -> ${z1.toFixed(2)}`);
  // Held upright a phone has its own layout (end of style.css): the player panel and the stats
  // are full-width rows, the tabs spread across the bottom, the action buttons just above them.
  check('on an upright phone, the player panel and stats stack as rows, the tabs span the bottom and the buttons sit above them', layout.below >= 0 && layout.fits && layout.tabsWide >= 90 && layout.buttonsAboveTabs, JSON.stringify(layout));
  // The shop is folder tabs over a low tray: open, it stays a small part of the screen and fits across.
  const dockFit = await tp.evaluate(() => {
    document.getElementById('navBuild').click();
    const d = document.getElementById('dock').getBoundingClientRect();
    const ok = document.getElementById('storeOk').getBoundingClientRect();
    const tray = document.getElementById('dockCenter').getBoundingClientRect();
    const tabs = document.getElementById('navBar').getBoundingClientRect();
    return { share: +(d.height / window.innerHeight).toFixed(2), okOn: ok.right <= window.innerWidth && ok.width > 0, tabsOnTray: tray.top - tabs.bottom >= 0 && tray.top - tabs.bottom < 12 };
  });
  check('on a phone, the open shop (the tabs just over the tray) takes under a third of the screen and fits across', dockFit.share < 0.33 && dockFit.okOn && dockFit.tabsOnTray, JSON.stringify(dockFit));
  // Placing on a phone: picking an item puts it on a free spot (nothing bought yet); a tap hops it,
  // a drag from it slides it, and only the ✓ buys it there. ✕ puts it down.
  const scr = (gx, gy) => tp.evaluate(([gx, gy]) => { const s = window.__clubNova.scene.getScene('club'); const t = s.gridToScreen(gx, gy); return { x: s.world.x + t.sx * s.world.scaleX, y: s.world.y + t.sy * s.world.scaleY }; }, [gx, gy]);
  const state = () => tp.evaluate(() => { const s = window.__clubNova.scene.getScene('club'); return { spot: s.placeSpot && [s.placeSpot.gx, s.placeSpot.gy], bar: document.getElementById('placeBar').classList.contains('open'), cash: s.cash, plants: new Set(Object.values(s.placed).filter((r) => r.type === 'plant')).size, held: s.selectedProp }; });
  await tp.evaluate(() => { const s = window.__clubNova.scene.getScene('club'); s.completeGoal = (goal) => { s.goalsDone.push(goal.id); }; s.closeDock(); s.cash = 5000; s.zoomTo(1.2); s.selectProp('plant'); });
  const picked = await state();
  const free = await tp.evaluate(() => { const s = window.__clubNova.scene.getScene('club'); for (let y = 2; y < s.gridH - 1; y++) for (let x = 2; x < s.gridW - 1; x++) if (s.footprintValid([[x, y]], 'plant') && !s.isBlockingProp(x + 1, y) && !s.isBlockingProp(x, y + 1) && (x !== s.placeSpot.gx || y !== s.placeSpot.gy)) return [x, y]; return null; });
  const t1 = await scr(...free);
  await tp.touchscreen.tap(t1.x, t1.y);
  await tp.waitForTimeout(150);
  const hopped = await state();
  const from = await scr(...hopped.spot);
  const to = await scr(hopped.spot[0] + 1, hopped.spot[1]);
  await touch('touchStart', [[from.x, from.y]]);
  for (let i = 1; i <= 6; i++) { await touch('touchMove', [[from.x + (to.x - from.x) * i / 6, from.y + (to.y - from.y) * i / 6]]); await tp.waitForTimeout(20); }
  await touch('touchEnd', []);
  await tp.waitForTimeout(150);
  const dragged = await state();
  const okBox = await tp.evaluate(() => { const r = document.getElementById('placeOk').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await tp.touchscreen.tap(okBox.x, okBox.y);
  await tp.waitForTimeout(150);
  const bought = await state();
  const placedAt = await tp.evaluate(([x, y]) => window.__clubNova.scene.getScene('club').placed[`${x},${y}`]?.type, dragged.spot);
  const cancelBox = await tp.evaluate(() => { const r = document.getElementById('placeCancel').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await tp.touchscreen.tap(cancelBox.x, cancelBox.y);
  await tp.waitForTimeout(150);
  const cancelled = await state();
  const plantCost = await tp.evaluate(() => window.__clubNova.scene.getScene('club').currentCost('plant'));
  const placing = { picked, hopped, dragged, bought, placedAt, cancelled, plantCost };
  check('on a phone, a picked item waits on the floor (nothing bought), a tap or a drag moves it, ✓ buys it there and ✕ puts it down',
    picked.bar && picked.spot && picked.cash === 5000
    && hopped.spot[0] === free[0] && hopped.spot[1] === free[1] && hopped.plants === picked.plants && hopped.cash === 5000
    && dragged.spot[0] === free[0] + 1 && dragged.spot[1] === free[1] && dragged.plants === picked.plants
    && bought.plants === picked.plants + 1 && bought.cash === 5000 - plantCost && placedAt === 'plant'
    && !cancelled.bar && !cancelled.held, JSON.stringify(placing));
  await phone.close();
}

// Club life (clubLife.js) and the regulars (regulars.js), on a page of its
// own with the clock stepped by hand: every scene plays through to its end
// and gives everyone back, and the club remembers the people in it.
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const lp = await ctx.newPage();
  lp.on('pageerror', (e) => errors.push(`club life: ${e.message}`));
  const ready = () => lp.waitForFunction(() => { const s = window.__clubNova && window.__clubNova.scene.getScene('club'); return s && s.world && s.sys.settings.status >= 5; });
  await lp.goto(gameUrl);
  await ready();
  const life = await lp.evaluate(() => {
    const s = window.__clubNova.scene.getScene('club');
    s.setClubName('Life');
    document.querySelectorAll('.overlay.open').forEach((e) => e.classList.remove('open'));
    s.showDaily = () => false; s.showLevelUp = () => {}; s.tickHints = () => {}; s.completeGoal = (g) => { s.goalsDone.push(g.id); };
    s.tutorial = { step: 99, done: true }; s.showTutorialStep();
    s.maybeStartArgument = () => {}; s.maybeArgue = () => false;
    const auto = s.maybeStartLife.bind(s);
    s.maybeStartLife = () => {};
    window.__clubNova.loop.stop();
    let T = s.time.now;
    const t0 = T, real = Date.now();
    Date.now = () => real + (T - t0); // tweens go by it
    const step = (ms) => { for (const e = T + ms; T < e;) { T += 50; s.sys.step(T, 50); } };
    s.popularity = 400; s.gridW = s.gridH = 12; s.buildTiles(); s.buildWalls();
    s.fans = 4000; s.updateUI();
    const fill = () => {
      for (let i = 0; i < 300 && s.patrons.filter((p) => !p.leaving && !p.gone).length < 14; i++) {
        const n = s.patrons.length;
        s.trySpawnPatron();
        const q = s.patrons[n];
        if (!q) { step(400); continue; }
        q.entering = false; q.mood = 80; q.thirstyAt = T + 1e6; q.despawnAt = T + 1e6; q.troublemaker = false; q.type = { key: 'regular', label: 'Easygoing', tip: 1, weights: { dance: 3, drink: 0, sit: 0, chat: 1, wander: 3 } };
        for (let k = 0; k < 200; k++) {
          const x = 1 + Math.floor(Math.random() * 10), y = 1 + Math.floor(Math.random() * 10);
          if (s.isBlockingProp(x, y) || s.patronTileOccupied(x, y) || !s.doorReach().has(`${x},${y}`)) continue;
          q.gx = x; q.gy = y; const o = s.gridToScreen(x, y); q.container.setPosition(o.sx, o.sy); q.targetGx = undefined; break;
        }
      }
      step(3000);
    };
    const out = { scenes: {}, free: true, firstNames: true };
    const free = () => !s.patrons.some((p) => p.container.active && !p.gone && (p.inScene || p.sceneGoal || p.container.patronSprite.y || p.container.patronSprite.angle || p.container.patronSprite.isCropped)) && !s.blackout && !s.sceneTiles();
    const play = (name, key, during) => {
      let started = false;
      for (let i = 0; i < 40 && !started; i++) { fill(); started = s.startLife(key); }
      let secs = 0;
      let furthest = 0;
      while (s.lifeScene && secs < 90) {
        const names = s.lifeScene.cast.map((p) => p.name.split(' ')[0]);
        if (key !== 'blackout' && new Set(names).size !== names.length) out.firstNames = false;
        furthest = Math.max(furthest, names.length);
        if (secs === 4 && during) during();
        step(1000); secs += 1;
      }
      out.scenes[name] = { started, secs, cast: furthest };
      if (!free()) { out.free = false; out.why = [...(out.why || []), [name, !!s.blackout, !!s.sceneTiles(), s.patrons.filter((p) => p.container.active && !p.gone).map((p) => [!!p.inScene, !!p.sceneGoal, p.container.patronSprite.y, p.container.patronSprite.angle, p.container.patronSprite.isCropped, p.leaving]).filter((v) => v.slice(0, 5).some(Boolean))]]; }
      step(3000);
    };
    // Someone holding up a $ coin isn't picked: it would cover the scene.
    fill();
    const holder = s.lifeCrowd()[0];
    const coin = s.offerBonus(holder);
    out.noCoins = !s.lifeCrowd().includes(holder);
    s.removeBonus(coin);
    out.noCoins = out.noCoins && s.lifeCrowd().includes(holder);
    // In its own turn, when nothing's in the way; not while a dialog is open.
    fill();
    const box = document.getElementById('peopleBox');
    box.classList.add('open'); auto(); out.waits = !s.lifeScene;
    box.classList.remove('open'); auto(); out.starts = !!s.lifeScene; s.endScene();
    for (const key of ['spark', 'circle', 'birthday', 'blackout', 'conga']) play(key, key);
    // A couple who've had their nights together: engaged on a yes, apart on a no.
    const yes = s.saidYes.bind(s), no = s.saidNo.bind(s);
    s.regulars = []; s.patrons.forEach((p) => { p.regular = undefined; });
    let stage = null;
    const proposal = s.playProposal.bind(s);
    s.playProposal = (sc, that) => { stage = that.stage; proposal(sc, that); };
    const couple = () => {
      fill();
      const [a, b] = s.lifeCrowd();
      const ra = s.makeRegular(a), rb = s.makeRegular(b);
      s.makeCouple(ra, rb); ra.together = rb.together = 5;
      return [ra, rb];
    };
    let [ra, rb] = couple();
    s.saidNo = (sc, a, b, ring) => yes(sc, a, b, ring); s.saidYes = yes;
    // (One of them is drawn on one knee, so they're the one asking, in that drawing, with the ring in their hands.)
    const kneel = s.kneel.bind(s);
    s.kneel = (p) => { const hand = kneel(p); const q = s.lifeScene.cast[1]; const drawn = (x) => s.anims.exists(s.patronAnimKey({ patronTex: x.container.patronTex, patronCharacter: x.container.patronCharacter, patronDir: 'front' }, 'kneel'));
      (out.kneels = out.kneels || []).push(drawn(p) ? !!hand.drawn && /_kneel_front$/.test(p.container.patronSprite.anims.currentAnim.key) && Math.sign(hand.x) === Math.sign(q.container.x - p.container.x) : !hand.drawn && !drawn(q)); return hand; };
    play('proposal yes', 'proposal', () => { s.startPatronDeparture(s.lifeScene.cast[0]); }); // time to go, but not in the middle of it
    out.engaged = ra.status === 'engaged' && rb.status === 'engaged' && ra.partner === rb.id && ra.story.length > 0;
    s.breakUp(ra, rb);
    [ra, rb] = couple();
    s.saidYes = (sc, a, b, ring) => no(sc, a, b, ring, stage); s.saidNo = no;
    play('proposal no', 'proposal');
    out.apart = !ra.partner && !rb.partner && !ra.status && s.diary.some((d) => d.startsWith('💔'));
    // Building on the stage in the middle of one doesn't leave anyone stuck.
    play('built over', 'circle', () => { s.cash = 1e6; const { clear } = s.lifeScene; for (const k of clear || []) { const [x, y] = k.split(',').map(Number); if (s.footprintValid([[x, y]], 'plant')) { s.selectedProp = 'plant'; s.placeProp(x, y); s.selectedProp = null; } } });
    // Leaving, and coming back another night: the same name, look and colours, and the night counted.
    s.regulars = []; s.regularTex = {}; s.patrons.forEach((p) => { p.regular = undefined; });
    fill();
    const [p, q] = s.lifeCrowd();
    p.mood = q.mood = 90;
    const r = s.makeRegular(p), r2 = s.makeRegular(q);
    s.makeCouple(r, r2, 'engaged'); r.together = r2.together = 1;
    const tex = p.container.patronTex, look = p.container.patronCharacter;
    out.home = [p, q].every((x) => { s.finalizeDeparture(x); return true; });
    step(3000);
    out.away = !s.regularInside(r.id) && s.regularAway(r.id);
    out.notYet = s.regularAt[r.id] > T;
    s.streetQueue.forEach((x) => x.container.destroy()); s.streetQueue = [];
    s.streetArrival(false, { regular: r.id });
    out.together = s.streetQueue.length === 2 && s.streetQueue[1].info.regular === r2.id;
    const back = s.regularLook(r.id);
    out.sameLook = back.character === look && (tex === `patron_${look}` ? back.tex === tex : JSON.stringify(s.varietyLive[back.tex].colours) === JSON.stringify(r.colours));
    s.streetQueue.forEach((x) => x.container.destroy()); s.streetQueue = []; // (let in by hand, not by the bouncer)
    s.streetArrival = () => {}; s.makeRegular = () => null;
    for (const id of [r.id, r2.id]) {
      const known = s.regularLook(id);
      for (let i = 0; i < 60 && !s.regularInside(id); i++) { s.patrons.filter((x) => !x.regular).slice(0, 3).forEach((x) => s.startPatronDeparture(x)); s.trySpawnPatron(known.character, { regular: id, tex: known.tex }); step(1000); }
    }
    step(5000);
    const inside = s.regularInside(r.id);
    out.sameName = !!inside && inside.name === r.name && r.visits === 2;
    out.married = r.status === 'married' && r2.status === 'married';
    s.openInfoCard('guest', inside); s.refreshInfoCard();
    out.card = document.getElementById('infoStory').textContent.includes('Married to') && document.getElementById('infoRole').textContent.includes('night 2');
    s.closeInfoCard();
    s.openPeople();
    out.book = document.querySelectorAll('.personRow').length === 2 && document.querySelectorAll('.personHere').length === 2 && document.getElementById('peopleTab').style.display !== 'none';
    box.classList.remove('open');
    out.saved = JSON.stringify(s.serializeState().regulars);
    s.saveGame();
    return out;
  });
  await lp.reload();
  await ready();
  const kept = await lp.evaluate(() => { const s = window.__clubNova.scene.getScene('club'); const before = JSON.stringify(s.regulars); const diary = s.diary.length;
    s.loadRegulars([{ id: 1, name: 'A B', look: 'girl01', partner: 7, friends: [9, 'x'], colours: { skin: 'red' }, story: [5] }, { id: 2, name: 'No Look', look: 'nobody' }, null], 'junk');
    return { before, diary, odd: JSON.stringify(s.regulars), oddDiary: s.diary.length }; });
  const played = Object.entries(life.scenes).filter(([, v]) => !(v.started && v.secs > 5 && v.secs < 74 && v.cast >= 2)).map(([k]) => k);
  check('club life: a dance circle, birthday, blackout, conga line, love at first sight and a proposal (yes and no) each play to the end by themselves and give everyone back',
    played.length === 0 && Object.keys(life.scenes).length === 8 && life.free && life.firstNames && life.noCoins && life.waits && life.starts && life.engaged && life.apart && life.kneels.length === 2 && life.kneels.every(Boolean), JSON.stringify({ ...life, saved: undefined }));
  check('regulars: a couple goes home, comes back together in the same colours, marries, and is on the guest card and in the book',
    life.home && life.away && life.notYet && life.together && life.sameLook && life.sameName && life.married && life.card && life.book, JSON.stringify({ ...life, saved: undefined }));
  check('regulars and the diary are saved, and a broken save loads safely', kept.before === life.saved && kept.diary > 0 && kept.oddDiary === 0
    && kept.odd === JSON.stringify([{ id: 1, name: 'A B', look: 'girl01', colours: { skin: null, cloth: [], hair: null }, kind: '', drink: null, visits: 1, friends: [], partner: null, status: null, together: 0, story: [] }]), JSON.stringify(kept));
  await ctx.close();
}

check('no errors in the page', errors.length === 0, errors.join(' | '));

await browser.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
