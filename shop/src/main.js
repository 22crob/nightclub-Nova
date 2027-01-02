import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadModels } from './models.js';
import { Music, Band, TUNES } from './music.js';
import { buildRoom, buildOutside, paneMat } from './room.js';
import { buildPiece, syncGoods, dispose, moving, modelOf, lightOf, slotsOf } from './furniture.js';
import { Nav, whyNot, findDoor, hangSpot, footprint, toFloor } from './walk.js';
import { Shop, makeHero } from './people.js';
import { undress } from './worn.js';
import { forgeOf, make, finish as finishArmor, wear, worthOf, armorName, priceOfArmor, whyNotMake } from './forge.js';
import { makeMat } from './armor.js';
import { slotOf, names, heroOf, nameOf, fullName, sendOff, comeBack, gearFor, odds, help, atHome, plansAt, canSeek } from './heroes.js';
import { makeHerb } from './herbs.js';
import { SETS, STOCKROOM, HERBS, RECIPES, STAFF, AUTO_WAIT, ITEMS, FURNITURE, WALLS, FLOORS, ROOMS, TILL, SIGN, DAY_LENGTH, TITLES, HEROES, PLACES, HERO, MATS, ARMOR, PLANS, BACK } from './data.js';
import { S, inBack, load, save, reset, room, level, priceOf, buyStock, sellFurniture, closeDay, restockList, displays, brew, brewsLeft, putOut, storeCount, storeSpace, freeSlots, setDone, charm, buySpares, stockOf } from './state.js';
import { BackRooms } from './backrooms.js';
import { newRoom, ui, render, hud, nearText, actionBar, toast, report, hideReport, heroCard, banner } from './ui.js';

const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color();
scene.fog = new THREE.Fog(0, 30, 70);
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 160);
const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, minDistance: 6, maxDistance: 50, minPolarAngle: 0.2, maxPolarAngle: 1.38 });

const hemi = new THREE.HemisphereLight();
const sun = new THREE.DirectionalLight();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -18, right: 21, top: 15, bottom: -15, far: 60 });
sun.shadow.normalBias = 0.04;
sun.position.set(17, 18, 18);
sun.target.position.set(7, 0, 6);
scene.add(hemi, sun, sun.target);

// A fixed set of lamps, handed out to whatever glows. (Changing how many
// lights exist makes the browser rebuild every material, which stutters.)
const lamps = Array.from({ length: 11 }, () => {
  const l = new THREE.PointLight(0xff9a45, 0, 10, 1.7);
  l.userData = { power: 0, t: Math.random() * 9 };
  scene.add(l);
  return l;
});

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.5, 1));
composer.addPass(new OutputPass());

// Morning to night, blended by how far the day has gone.
const DAY = { sky: 0xa9d4e8, up: 0xdcefff, down: 0x9a7a58, h: 1.9, sun: 0xffe9c4, s: 2.8, glow: 0.35, pane: 0xcdeeff };
const DUSK = { sky: 0xd98a6a, up: 0xffcfa8, down: 0x7a5048, h: 1.5, sun: 0xffa865, s: 2.2, glow: 0.7, pane: 0xffb98a };
const NIGHT = { sky: 0x1b1a38, up: 0x8d8fe0, down: 0x5a3a3a, h: 1.15, sun: 0x9db2ff, s: 1.1, glow: 1, pane: 0x3c55b0 };
let glow = 1;
const CAVE = new THREE.Color(0x15121d);
function light(k) {
  if (ui.view === 'back') { // no daylight back there
    scene.background.copy(CAVE); scene.fog.color.copy(CAVE);
    hemi.color.set(0xa9a6e0); hemi.groundColor.set(0x5a4038); hemi.intensity = 1.25;
    sun.color.set(0xffd0a0); sun.intensity = 1.5;
    glow = 1;
    return;
  }
  const [a, b, f] = k < 0.6 ? [DAY, DUSK, Math.max(0, (k - 0.25) / 0.35)] : [DUSK, NIGHT, Math.min(1, (k - 0.6) / 0.3)];
  const mix = (c, key) => c.set(a[key]).lerp(new THREE.Color(b[key]), f), num = (key) => a[key] + (b[key] - a[key]) * f;
  mix(scene.background, 'sky'); scene.fog.color.copy(scene.background);
  mix(hemi.color, 'up'); mix(hemi.groundColor, 'down'); hemi.intensity = num('h');
  mix(sun.color, 'sun'); sun.intensity = num('s');
  mix(paneMat.color, 'pane');
  glow = num('glow');
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.fov = camera.aspect < 1.2 ? Math.min(64, 32 * (1.2 / camera.aspect) ** 0.8) : 32;
  // keep the shop in the part of the screen the open panel leaves free
  const wide = w > 1000, open = !!ui.tab && !$('panel').hidden;
  if (open) camera.setViewOffset(w, h, wide ? 200 : 0, wide ? 0 : h * 0.24, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// Walk between the shop and the rooms behind it. at: 'work', 'war' or 'all'.
let front = null;
function go(view, at = 'all') {
  const moved = ui.view !== view;
  if (moved && view === 'back') { letGo(); pick(null); front = { pos: camera.position.clone(), to: controls.target.clone() }; }
  ui.view = view;
  const x = view === 'back' ? BACK.x : 0;
  sun.position.set(x + 17, 18, 18);
  sun.target.position.set(x + 7, 0, 6);
  Object.assign(controls, view === 'back' ? { minAzimuthAngle: 0.1, maxAzimuthAngle: 1.45 } : { minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity });
  if (view === 'back') {
    const [tx, y, z, far] = back.focus(at, camera.aspect < 1);
    controls.target.set(tx, y, z);
    controls.cursor.copy(controls.target);
    controls.maxTargetRadius = 9;
    scene.fog.near = 45; scene.fog.far = 90;
    camera.position.copy(controls.target).add(new THREE.Vector3(0.5, 0.53, 0.68).normalize().multiplyScalar(far));
    const n = newRoom();
    if (n) {
      if (n === HEROES.K.level) { back.shut(); banner('The war room', 'The old bookcase swings open', 'win'); } else banner('The workshop', 'Your cauldron is ready', 'win');
      S.seenBack = n;
      save();
    }
  } else if (moved) {
    lookAtShop();
    if (front) { camera.position.copy(front.pos); controls.target.copy(front.to); }
  }
  if (moved) { const v = $('veil'); v.className = ''; void v.offsetWidth; v.className = 'on'; }
  syncBack();
  placeLamps();
}
function syncBack() {
  back.sync(shop.people.filter((p) => p.hero).map((p) => p.hero), ui.phase === 'open' && !S.staff.cashier);
}
// Name plates over things in the back.
function drawSpots() {
  const list = ui.view === 'back' && !ui.card && ui.phase !== 'report' ? back.spots() : [], box = $('spots');
  while (box.children.length < list.length) { const b = document.createElement('button'); b.type = 'button'; box.append(b); }
  [...box.children].forEach((b, i) => {
    const s = list[i];
    b.hidden = !s;
    if (!s) return;
    v.copy(s.at).project(camera);
    b.hidden = Math.abs(v.x) > 0.97 || Math.abs(v.y) > 0.95;
    b.className = `spot${s.main ? ' main' : ''}`;
    if (b.textContent !== s.text) b.textContent = s.text;
    Object.assign(b.dataset, { act: s.act, arg: s.arg, k: `spot${s.act}${s.act === 'suit' ? '' : s.arg}` });
    b.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -50%)`;
  });
}
function lookAtShop() {
  const { w, d, back } = room(), more = back ? back.w * 0.75 : 0, far = 8.5 + (w + d + more) * 0.95;
  controls.target.set((w + more) / 2, 0.9, d / 2 - more * 0.12);
  controls.maxTargetRadius = (w + more + d) / 3;
  controls.cursor.copy(controls.target);
  scene.fog.near = Math.max(30, far + 12); // mist starts behind the shop, however big it is
  scene.fog.far = scene.fog.near + 40;
  camera.position.copy(controls.target).add(new THREE.Vector3(0.52, 0.52, 0.66).normalize().multiplyScalar(far));
}

// Speech bubbles and coin pops follow a person's head.
const tags = [];
const drop = (x) => { x.el.remove(); tags.splice(tags.indexOf(x), 1); };
function tag(p, cls, text, life) {
  if (cls === 'bubble') tags.filter((x) => x.p === p && x.cls === cls).forEach(drop);
  const el = document.createElement('div');
  el.className = cls;
  el.textContent = text;
  document.body.append(el);
  tags.push({ el, p, cls, life, age: 0 });
}
const v = new THREE.Vector3();
function moveTags() {
  for (const x of tags) {
    x.el.hidden = (x.p.pos.x > BACK.x / 2) !== (ui.view === 'back');
    v.copy(x.p.pos).setY((x.cls === 'coin' ? 3 + x.age * 0.7 : 2.9) + (x.p.tall ?? 0)).project(camera);
    x.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
    if (x.cls === 'coin') x.el.style.opacity = Math.min(1, (x.life - x.age) * 2);
  }
}

// A small two-note chime for each sale.
let audio;
function chime() {
  if (!audio || audio.state !== 'running') return;
  [880, 1320].forEach((f, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + i * 0.07;
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.07, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    o.connect(g).connect(audio.destination);
    o.start(at);
    o.stop(at + 0.32);
  });
}
// Bubbles from the pot, then a rising run of notes for a good brew or a sad one for a dud.
function brewSound(good) {
  if (!audio || audio.state !== 'running') return;
  for (let i = 0; i < 7; i++) { const f = 180 + Math.random() * 260; note(f, f * 2, i * 0.06 + Math.random() * 0.03, 0.09, 0.09); }
  if (good) [587, 740, 880, 1175].forEach((f, i) => note(f, f, 0.42 + i * 0.09, 0.4, 0.06, 'triangle'));
  else note(200, 90, 0.42, 0.45, 0.1, 'triangle');
}
// Horns for a winner, a low pair of notes for a limp home, a slow bell for the lost.
function heroSound(end) {
  if (!audio || audio.state !== 'running') return;
  if (end === 'win') [[392, 0], [392, 0.16], [392, 0.32], [523, 0.48], [659, 0.48], [784, 0.86], [523, 0.86]].forEach(([f, at], i) => note(f, f, at, i < 3 ? 0.18 : 0.9, 0.06, 'sawtooth'));
  else if (end === 'hurt') { note(294, 290, 0, 0.5, 0.09, 'triangle'); note(233, 225, 0.35, 0.8, 0.09, 'triangle'); }
  else if (end === 'lost') [0, 1.1].forEach((at) => { note(196, 196, at, 1.6, 0.1); note(466, 466, at, 0.9, 0.03); });
  else { note(587, 587, 0, 0.2, 0.06, 'triangle'); note(784, 784, 0.14, 0.4, 0.06, 'triangle'); }
}
function note(f, to, at, len, vol, type = 'sine') {
    const o = audio.createOscillator(), g = audio.createGain(), w = audio.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(f, w);
    o.frequency.exponentialRampToValueAtTime(to, w + len);
    g.gain.setValueAtTime(vol, w);
    g.gain.exponentialRampToValueAtTime(0.0001, w + len);
    o.connect(g).connect(audio.destination);
    o.start(w);
    o.stop(w + len);
}
// Browsers only allow sound after a click, a tap or a key.
let music;
function wakeSound() {
  try {
    audio ??= new AudioContext();
    audio.resume();
    if (!music) { music = new Music(audio, () => (ui.phase === 'open' || ui.phase === 'closing' ? 'lively' : 'calm')); music.setOn(S.music); }
  } catch { /* no sound here */ }
}
for (const e of ['pointerup', 'keydown', 'click']) addEventListener(e, wakeSound);
document.addEventListener('visibilitychange', () => { if (audio) document.hidden ? audio.suspend() : audio.resume(); });

await loadModels();

// Small pictures of every item and piece, drawn once with the real models.
function studio(px, work) {
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 60), box = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3();
  const key = new THREE.DirectionalLight(0xfff0d8, 3);
  key.position.set(3, 5, 6);
  s.add(key, new THREE.HemisphereLight(0xffffff, 0xb08a68, 2));
  const old = renderer.getClearAlpha(), ratio = renderer.getPixelRatio(), full = renderer.getSize(new THREE.Vector2());
  renderer.setPixelRatio(1);
  renderer.setSize(px, px, false);
  renderer.setClearColor(0, 0);
  const shot = (id, o, dir, near = 0.92) => {
    s.add(o);
    box.setFromObject(o).getCenter(mid);
    const r = box.getSize(size).length() / 2;
    cam.position.copy(mid).addScaledVector(dir.normalize(), (r / Math.sin((12 * Math.PI) / 180)) * near);
    cam.lookAt(mid);
    renderer.render(s, cam);
    ui.thumbs[id] = renderer.domElement.toDataURL();
    o.removeFromParent();
  };
  work(shot);
  renderer.setClearColor(0, old);
  renderer.setPixelRatio(ratio);
  renderer.setSize(full.x, full.y, false);
}
const makeThumbs = () => studio(168, (shot) => {
  for (const id of Object.keys(ITEMS)) {
    const o = modelOf(id), g = new THREE.Group();
    if (ITEMS[id].cat === 'weapon' || ITEMS[id].cat === 'long' || id === 'wand') o.rotation.z = -0.7;
    if (id === 'xbow' || id === 'siege') o.rotation.set(Math.PI / 2.6, 0, 0);
    g.add(o);
    shot(id, g, new THREE.Vector3(id === 'book' ? 1 : 0.25, 0.25, 1));
  }
  for (const id of Object.keys(HERBS)) { const o = makeHerb(id); shot(id, o, new THREE.Vector3(0.25, 0.3, 1), 0.86); dispose(o); }
  for (const id of Object.keys(MATS)) { const o = makeMat(id); shot(id, o, new THREE.Vector3(0.1, 0.1, 1), 0.86); dispose(o); }
  for (const type of Object.keys(FURNITURE)) {
    const g = buildPiece(type);
    shot(type, g, new THREE.Vector3(0.6, FURNITURE[type].flat ? 1.6 : 0.55, 1));
    dispose(g);
  }
  // the staff, looking at you
  S.staff = { cashier: 1, stocker: 1, smith: 1 };
  const crew = new Shop(new THREE.Scene(), {});
  crew.crew();
  for (const k of ['cashier', 'stocker', 'smith']) {
    const p = crew[k];
    const hidden = [];
    p.obj.traverse((o) => { if (!o.visible) hidden.push(o); });
    hidden.forEach((o) => o.removeFromParent());
    p.mixer.update(0.3);
    p.obj.updateMatrixWorld(true);
    shot(k, p.obj, new THREE.Vector3(0.35, 0.2, 1), 0.84);
  }
});
// The heroes in what they wear now, drawn again when that changes.
const looks = {};
function heroPics(reveal) {
  const due = Object.keys(HEROES).filter((k) => looks[k] !== (heroOf(k).armor?.id ?? ''));
  const draw = (k, id, shot) => {
    const p = makeHero(new THREE.Scene(), k);
    p.obj.getObjectByName('ring').removeFromParent();
    p.mixer.update(0.3);
    p.obj.updateMatrixWorld(true);
    shot(id, p.obj, new THREE.Vector3(0.35, 0.2, 1), heroOf(k).armor ? 0.74 : 0.84);
    undress(p.obj);
  };
  if (due.length) studio(168, (shot) => { for (const k of due) { draw(k, 'hero' + k, shot); looks[k] = heroOf(k).armor?.id ?? ''; } });
  if (reveal) studio(560, (shot) => draw(reveal, 'worn', shot));
}
const hired = S.staff;
makeThumbs();
S.staff = hired;

// ---- the shop in the scene ----
load();
heroPics();
const gotRoom = S.newRoom; // a stockroom given to a shop from before there were any
delete S.newRoom;
if (gotRoom) S.storeDoor = findDoor({ ...room(), back: null }, S.furniture) ?? 3;
buildOutside(scene);
const pieces = new Map(); // record -> group
let shell, hold = null, picked = null;

const say = (p, text, life) => tag(p, 'bubble', text, life);
const back = new BackRooms(scene);
const shop = new Shop(scene, {
  say,
  hush: (p) => tags.filter((x) => x.p === p && x.cls === 'bubble').forEach(drop),
  stock: (rec) => { syncGoods(pieces.get(rec), rec); shell.stock?.sync(S.store); if (ui.tab === 'stock') render(); },
  stuck(why) {
    toast({ empty: 'Your stocker has nothing to put out. Buy spares for the stockroom on the Stock page.',
      kinds: 'The stockroom has nothing for your empty shelves. Buy more on the Stock page.',
      blocked: 'Your stocker can’t reach the stockroom. Move whatever blocks its door.' }[why]);
  },
  heroAsks(p) {
    say(p, 'I need someone to back me!', 9999);
    heroSound('ask');
    callButton();
  },
  heroGone(p) { if (p && shop.waiting === p.hero) S.heroAsked = S.day; callButton(); },
  famous(p) { banner(fullName(p.hero), 'The whole shop turns to look', 'win'); },
  clang() {
    const f = forgeOf();
    if (!f) return;
    back.forge.userData.spark();
    if (audio?.state === 'running' && ui.phase !== 'report') { note(1480, 1440, 0, 0.28, 0.022, 'triangle'); note(2210, 2180, 0, 0.16, 0.012, 'triangle'); }
  },
  armorSold(p, rec, price) {
    S.furniture.splice(S.furniture.indexOf(rec), 1);
    dispose(pieces.get(rec));
    pieces.delete(rec);
    S.gold += price;
    shop.log.armor += price;
    const fame = Math.round(worthOf(rec) / 40);
    S.fame += fame;
    shop.log.fame += fame;
    banner(`${armorName(rec)} sold!`, `${price.toLocaleString('en-US')} gold`, 'win');
    heroSound('win');
    tag(p, 'coin', `+${price.toLocaleString('en-US')}`, 2.6);
    placeLamps();
    save();
    render();
  },
  heroHome(p) {
    const t = p.tale = comeBack(p.lead, shop.log);
    heroPics();
    heroSound(t.end);
    banner(...{ win: [t.party.length > 1 ? `${t.name} return!` : `${t.name} returns!`, t.plan ? `With the blueprint for the ${ITEMS[t.plan].name}` : `Victory at ${PLACES[t.place].name}`], hurt: [`${t.name} ${t.party.length > 1 ? 'limp' : 'limps'} home`, `Beaten at ${PLACES[t.place].name}`], lost: ['Grim news', t.back ? `Only ${t.back} came back from ${PLACES[t.place].name}` : `A stranger has word from ${PLACES[t.place].name}`] }[t.end], t.end);
    if (t.gold) tag(p, 'coin', `+${t.gold}`, 2.4);
    syncAll();
    save();
    render();
  },
  // the story opens by itself, unless the shop is running without you
  heroTale(p) { if (!S.auto && !ui.card) { ui.card = { type: 'tale', tale: p.tale }; heroCard(); } },
  sale(p, total) { tag(p, 'coin', `+${total}`, 1.8); chime(); hud(shop.time); if (ui.tab) render(); },
  dayOver(log) {
    const r = closeDay(log);
    r.levelBefore = levelAtOpen;
    ui.phase = 'report';
    ui.tab = null;
    save();
    refresh();
    autoIn = AUTO_WAIT;
    report(r, level() > levelAtOpen ? level() : 0);
  },
});
let levelAtOpen = 1;
function callButton() {
  const k = shop.asker?.hero ?? shop.waiting, b = $('call');
  b.hidden = !k || ui.phase !== 'open';
  if (k) b.textContent = shop.asker ? `Talk to ${nameOf(k)}` : `${nameOf(k)} waits in the war room`;
}

function rebuildRoom() {
  shell?.remove();
  shell = buildRoom(scene, room(), WALLS[S.wall].color, FLOORS[S.floor]);
}
function pose(g, rec) { g.position.set(rec.x, FURNITURE[rec.type].y ?? 0, rec.z); g.rotation.y = (rec.rot * Math.PI) / 2; }
function arrange() { // match the scene to the records
  for (const [rec, g] of pieces) if (!S.furniture.includes(rec)) { dispose(g); pieces.delete(rec); }
  for (const rec of S.furniture) {
    if (!pieces.has(rec)) { const g = buildPiece(rec.type); g.userData.rec = rec; scene.add(g); pieces.set(rec, g); }
    pose(pieces.get(rec), rec);
    syncGoods(pieces.get(rec), rec);
  }
  shell.stock?.sync(S.store);
  shop.setNav(new Nav(room(), S.furniture, S.staff.cashier ? 2 : 1));
  placeLamps();
}
function syncAll() { for (const [rec, g] of pieces) syncGoods(g, rec); shell.stock?.sync(S.store); }
function placeLamps() {
  const { w, d, back: store } = room(), list = ui.view === 'back' ? back.lamps() : shell.sconces.map((x) => [x, 3.5, 1.1, 20, 9, 0xff9a45]);
  if (ui.view !== 'back') {
  if (store) list.push([w + store.w / 2, 3.9, store.d / 2, 34, 9, 0xffb877]);
  list.push([w * 0.5, 5.4, d * 0.75, 30 + w * 1.6, 9 + w * 0.4, 0xffc690], [-2.6, 3.4, 6.4, 24, 9, 0xff9a45]);
  // the brightest pieces get the lamps that are left
  const lit = S.furniture.filter((f) => lightOf(f.type)).sort((a, b) => lightOf(b.type)[3] - lightOf(a.type)[3]);
  for (const f of lit) {
    const l = lightOf(f.type);
    const p = toFloor(f, l[0], l[2]);
    list.push([p.x, l[1] + (FURNITURE[f.type].y ?? 0), p.z, l[3], l[4], l[5]]);
  }
  }
  lamps.forEach((l, i) => {
    const q = list[i];
    l.userData.power = q ? q[3] : 0;
    if (q) { l.position.set(q[0], q[1], q[2]); l.distance = q[4]; l.color.set(q[5]); }
  });
}
function refresh() { arrange(); render(); resize(); }

// ---- placing and moving furniture ----
const mark = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }));
mark.visible = false;
scene.add(mark);
function showMark(rec, color) {
  mark.visible = !!rec;
  if (!rec) return;
  const [w, d] = footprint(rec), def = FURNITURE[rec.type];
  if (def.wall) { // light up the stretch of wall it takes
    mark.scale.set(rec.rot ? 0.02 : w, 2.9 / 0.02, rec.rot ? d : 0.02);
    mark.position.set(rec.rot ? 0.06 : rec.x, 2.9, rec.rot ? rec.z : 0.06);
  } else {
    mark.scale.set(w, 1, d);
    mark.position.set(rec.x, 0.07, rec.z);
  }
  mark.material.color.set(color);
}
function others() { return S.furniture.filter((f) => f !== hold?.from); }
function updateHold() {
  hold.problem = whyNot(room(), others(), hold.rec);
  pose(hold.group, hold.rec);
  showMark(hold.rec, hold.problem ? 0xff4a3c : 0x5dff7a);
  actionBar('hold', hold.rec, hold.problem, hold.gift ? 'gift' : !hold.from);
}
// gift: { list, i } for a piece you already own, waiting in S.gifts or S.armory
function takeInHand(type, from, gift) {
  if (ui.view === 'back') go('shop');
  letGo();
  pick(null);
  const rec = from ? { ...from } : { type, x: room().w / 2, z: room().d / 2, rot: 0 };
  if (gift?.list === 'armory') rec.fine = S.armory[gift.i].fine;
  if (FURNITURE[type].cat && !from) rec.items = Array(slotsOf(type)).fill(null);
  const group = from ? pieces.get(from) : buildPiece(type);
  if (!from) scene.add(group);
  hold = { rec, from, group, gift };
  if (!from && FURNITURE[type].wall) Object.assign(rec, hangSpot(room(), others(), { ...rec, rot: 0 }) ?? { z: 0 });
  else if (!from) { // start somewhere it fits, close to the middle
    const { w, d } = room(), spots = [];
    for (let x = 0.5; x < w; x += 0.5) for (let z = 0.5; z < d; z += 0.5) spots.push([x, z]);
    spots.sort((a, b) => Math.hypot(a[0] - w / 2, a[1] - d / 2) - Math.hypot(b[0] - w / 2, b[1] - d / 2));
    const fit = spots.find(([x, z]) => !whyNot(room(), others(), { ...rec, x, z }));
    if (fit) [rec.x, rec.z] = fit;
  }
  if (innerWidth <= 1000) ui.tab = null; // the sheet would cover the floor on a phone
  render();
  resize();
  updateHold();
}
function letGo() {
  if (!hold) return;
  if (hold.from) pose(hold.group, hold.from); else dispose(hold.group);
  hold = null;
  showMark(null);
  actionBar(null);
}
function putDown() {
  if (!hold || hold.problem) return;
  const { rec, from, group, gift } = hold, set = FURNITURE[rec.type].set, had = set && setDone(set);
  if (from) Object.assign(from, { x: rec.x, z: rec.z, rot: rec.rot });
  else {
    const cost = gift ? 0 : FURNITURE[rec.type].cost;
    if (S.gold < cost) return;
    if (gift) S[gift.list].splice(gift.i, 1);
    S.gold -= cost;
    rec.id = S.nextId++;
    S.furniture.push(rec);
    group.userData.rec = rec;
    pieces.set(rec, group);
  }
  hold = null;
  showMark(null);
  actionBar(null);
  changed();
  if (set && !had && setDone(set)) toast(`${SETS[set].name} complete! Your shop gains ${SETS[set].charm} extra charm.`);
}
// When the back wall gets longer its windows move, so move what hangs there too.
function rehang() {
  let back = 0;
  for (const rec of S.furniture.filter((f) => FURNITURE[f.type].wall)) {
    const rest = S.furniture.filter((f) => f !== rec);
    if (!whyNot(room(), rest, rec)) continue;
    const p = hangSpot(room(), rest, rec);
    if (p) Object.assign(rec, p);
    else { S.furniture = rest; S.gold += FURNITURE[rec.type].cost; back++; }
  }
  return back;
}
function pick(rec) {
  picked = rec;
  showMark(rec, 0xffcf5a);
  actionBar(rec && 'pick', rec);
}
function changed() { if (!S.stockroom) putOut(); save(); refresh(); } // with no stockroom, spare bottles go straight out

const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), spot = new THREE.Vector3();
function aim(e) { ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), camera); }
function follow(e) {
  aim(e);
  if (FURNITURE[hold.rec.type].wall) { followWall(); return; }
  if (!ray.ray.intersectPlane(floor, spot)) return;
  const { w, d } = room(), [fw, fd] = footprint(hold.rec), snap = (x, max, s) => Math.max(s / 2, Math.min(max - s / 2, Math.round(x * 2) / 2));
  const x = snap(spot.x, w, fw), z = snap(spot.z, d, fd);
  if (x !== hold.rec.x || z !== hold.rec.z) { hold.rec.x = x; hold.rec.z = z; updateHold(); }
}
// Along whichever wall you point at; over the floor, the wall nearest to there.
const sides = [new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Plane(new THREE.Vector3(1, 0, 0), 0)];
function followWall() {
  const size = room(), rec = hold.rec, half = FURNITURE[rec.type].w / 2;
  let rot = -1, far = Infinity, at = 0;
  for (const r of [0, 1]) {
    if (!shell.sees(r) || !ray.ray.intersectPlane(sides[r], spot)) continue;
    const t = r ? spot.z : spot.x, dist = spot.distanceTo(camera.position);
    if (spot.y < 0 || spot.y > 5 || t < -0.3 || t > (r ? size.d : size.w) + 0.3 || dist > far) continue;
    [rot, far, at] = [r, dist, t];
  }
  if (rot < 0) {
    if (!ray.ray.intersectPlane(floor, spot)) return;
    rot = spot.x < spot.z ? 1 : 0;
    at = rot ? spot.z : spot.x;
  }
  at = Math.max(half, Math.min((rot ? size.d : size.w) - half, Math.round(at * 8) / 8));
  Object.assign(rec, { rot, x: rot ? 0 : at, z: rot ? at : 0 });
  updateHold();
}
let down = null;
const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', (e) => { down = e.isPrimary ? { x: e.clientX, y: e.clientY } : null; });
canvas.addEventListener('pointermove', (e) => { if (hold && e.pointerType === 'mouse' && !e.buttons) follow(e); });
canvas.addEventListener('pointerup', (e) => {
  if (!down || e.button || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) return;
  down = null;
  if (ui.view === 'back') {
    aim(e);
    const h = back.hit(ray);
    if (h) act[h[0]](h[1]);
    return;
  }
  if (ui.phase !== 'prep') { // tap the hero to talk
    aim(e);
    if (shop.asker && ray.intersectObject(shop.asker.obj, true).length) act.meet();
    return;
  }
  if (hold) { follow(e); if (e.pointerType === 'mouse') putDown(); return; }
  aim(e);
  const hit = ray.intersectObjects([...pieces.values()].filter((g) => g.visible), true)[0];
  let o = hit?.object;
  while (o && !o.userData.rec) o = o.parent;
  pick(o?.userData.rec ?? null);
});

function turn() {
  const rec = hold?.rec ?? picked;
  if (rec && FURNITURE[rec.type].wall) { // over to the other wall
    const p = hangSpot(room(), S.furniture.filter((f) => f !== picked && f !== hold?.from), rec, [rec.rot ? 0 : 1]);
    if (!p) { toast('No room for it on the other wall.'); return; }
    Object.assign(rec, p);
    if (hold) updateHold(); else { changed(); pick(picked); }
    return;
  }
  if (hold) { hold.rec.rot = (hold.rec.rot + 1) % 4; updateHold(); return; }
  if (!picked) return;
  const next = { ...picked, rot: (picked.rot + 1) % 4 };
  const rest = S.furniture.filter((f) => f !== picked);
  // skip directions that don't fit where it stands
  for (let i = 0; i < 3 && whyNot(room(), rest, next); i++) next.rot = (next.rot + 1) % 4;
  if (next.rot === picked.rot) { toast('No room to turn it here. Try moving it first.'); return; }
  picked.rot = next.rot;
  changed();
  pick(picked);
}

function pay(cost) { if (S.gold < cost) return false; S.gold -= cost; return true; }
function paint(kind, set, key) {
  if (!S.ownedPaint.includes(key)) { if (!pay(set[key].cost)) return; S.ownedPaint.push(key); }
  S[kind] = key;
  rebuildRoom();
  changed();
}

const act = {
  tab(a) {
    letGo(); pick(null);
    ui.tab = ui.tab === a ? null : a;
    ui.brewNote = null;
    // brewing, the forge and the heroes are in the back: go and look, and come back afterwards
    const at = ui.tab && { brew: inBack('cauldron') && 'work', forge: forgeOf() && 'work', heroes: level() >= HEROES.K.level && 'war' }[ui.tab];
    if (at) { ui.visit ||= ui.view !== 'back'; go('back', at); } else if (ui.visit || ui.tab === 'build') { ui.visit = false; if (ui.view === 'back') go('shop'); }
    render(); resize();
  },
  close() { if (ui.tab) act.tab(ui.tab); },
  back() {
    ui.tab = null; ui.visit = false;
    go(ui.view === 'back' ? 'shop' : 'back');
    render(); resize();
  },
  pots() { if (!S.pots && inBack('cauldron') && pay(FURNITURE.cauldron.cost)) { S.pots = 1; syncBack(); save(); render(); } },
  planmap(q) { // tapped the map
    if (q && PLACES[q].level > level()) { toast(`${PLACES[q].name} opens at level ${PLACES[q].level}.`); return; }
    const k = Object.keys(HEROES).find(atHome);
    if (!k) { toast('Nobody is here to send right now.'); return; }
    act.plan(k);
    if (q) act.where(q);
  },
  cat(a) { ui.buildCat = a; render(); },
  shelf(a) { ui.stockCat = a; ui.shelf = null; render(); },
  // while you're open, deliveries go to the back and the stocker brings them out
  buy(id, n) { if (buyStock(id, +n, ui.phase !== 'prep' && !!S.staff.stocker)) { syncAll(); save(); render(); } },
  spares() { buySpares(); syncAll(); save(); render(); },
  putout() { putOut(); syncAll(); save(); render(); },
  backroom() {
    const r = STOCKROOM[S.stockroom];
    if (!r || ui.phase !== 'prep' || level() < (r.level ?? 1)) return;
    if (!S.stockroom) {
      const door = findDoor(room(), S.furniture);
      if (door === undefined) { toast('Clear some space along the right wall for the door first.'); return; }
      S.storeDoor = door;
    }
    if (!pay(r.cost)) return;
    if (ui.view === 'back') go('shop');
    S.stockroom++;
    rebuildRoom();
    lookAtShop();
    changed();
    toast(S.stockroom === 1 ? 'Your stockroom is ready. Fill it up from the Stock page.' : 'More racks, more room. Time to buy in bulk.');
  },
  again() {
    for (const [id, n] of restockList()) {
      const got = buyStock(id, n);
      S.lastSold[id] -= got;
    }
    syncAll();
    save();
    render();
  },
  price(id, dir) {
    const p = priceOf(id), step = Math.max(1, Math.round(ITEMS[id].base * 0.05));
    S.prices[id] = Math.max(1, p + step * dir);
    save();
    render();
  },
  place(type) { takeInHand(type); },
  gift(type) { if (S.gifts.includes(type)) takeInHand(type, null, { list: 'gifts', i: S.gifts.indexOf(type) }); },
  make(id) {
    if (!make(id)) return;
    toast(`Your blacksmith has started on ${ARMOR[id].name}`);
    brewSound(true);
    save();
    render();
  },
  suit(i) { ui.card = { type: 'armor', i: +i }; heroCard(); },
  suitrec(id) { const rec = S.furniture.find((f) => f.id === +id); pick(null); if (rec) { ui.card = { type: 'armor', rec }; heroCard(); } },
  suitshow() { const { i } = ui.card; ui.card = null; heroCard(); takeInHand(S.armory[i].id, null, { list: 'armory', i }); },
  suitsale() { const r = ui.card.rec; r.sale = !r.sale; save(); heroCard(); render(); },
  suitprice(dir) { const r = ui.card.rec; r.price = Math.max(10, priceOfArmor(r) + Math.round(worthOf(r) * 0.05) * dir); save(); heroCard(); render(); },
  suitwear(k) {
    const { rec, i } = ui.card, a = rec ?? S.armory[i];
    if (!wear(k, a)) return;
    if (rec) S.furniture.splice(S.furniture.indexOf(rec), 1); else S.armory.splice(i, 1);
    shop.suitUp(k);
    heroPics(k);
    ui.card = { type: 'worn', k };
    heroCard();
    suitGone();
    heroSound('win');
  },
  suitstore() {
    const { rec } = ui.card;
    S.furniture.splice(S.furniture.indexOf(rec), 1);
    S.armory.push({ id: rec.type, fine: !!rec.fine });
    ui.card = null;
    heroCard();
    suitGone();
  },
  meet() {
    if (shop.asker) { act.plan(shop.asker.hero); return; }
    if (!shop.waiting) return;
    go('back', 'war');
    act.plan(shop.waiting);
    render();
  },
  plan(k) { // from the Heroes page, or with the hero standing there
    if (!atHome(k)) return;
    ui.card = { type: 'ask', k, place: Object.keys(PLACES).find((q) => PLACES[q].level <= level()), gear: [], mates: {}, bag: k };
    heroCard();
  },
  where(q) { Object.assign(ui.card, { place: q, plan: null }); heroCard(); },
  seek(id) { ui.card.plan = id || null; heroCard(); },
  pack(id) {
    const c = ui.card, g = c.mates[c.bag] ?? c.gear, same = g.findIndex((q) => slotOf(q) === slotOf(id)), had = g.includes(id);
    if (same >= 0) g.splice(same, 1); // one of each kind: a new pick takes the old one's place
    if (!had) g.push(id);
    heroCard();
  },
  mate(k) {
    const c = ui.card;
    if (c.mates[k]) { delete c.mates[k]; if (c.bag === k) c.bag = c.k; } else { c.mates[k] = []; c.bag = k; }
    heroCard();
  },
  bag(k) { ui.card.bag = k; heroCard(); },
  sendhero() {
    const { k, place, gear, plan, mates } = ui.card, p = shop.asker?.hero === k ? shop.asker : null;
    if (!sendOff(k, place, gear, plan, mates)) return;
    if (plan) { if (shop.log) shop.log.search += PLACES[place].fee; else S.searched = (S.searched ?? 0) + PLACES[place].fee; }
    S.heroAsked = S.day;
    ui.card = null;
    heroCard();
    if (p) {
      p.hold(gear.find((id) => slotOf(id) === 'weapon') ?? gear[0]);
      shop.sendAway(p, `To ${PLACES[place].name}!`);
    }
    for (const m of [k, ...Object.keys(mates)]) shop.joined(m);
    if (!p) toast(`${names([k, ...Object.keys(mates)])} set off for ${PLACES[place].name}.`);
    heroSound('ask');
    syncAll();
    save();
    render();
  },
  nothero() {
    const k = ui.card?.k;
    ui.card = null;
    heroCard();
    if (shop.waiting && (!k || shop.waiting === k)) { S.heroAsked = S.day; shop.waiting = null; callButton(); }
    if (shop.asker && (!k || shop.asker.hero === k)) { S.heroAsked = S.day; shop.sendAway(shop.asker, 'Another day, then.'); }
  },
  closetale() { ui.card = null; heroCard(); },
  herb(id) {
    ui.brewNote = ui.pot.length < 3 ? null : { text: 'The pot is full. Tap an herb in it to take it out.' };
    if (ui.pot.length < 3) ui.pot.push(id);
    render();
  },
  unherb(i) { ui.pot.splice(+i, 1); ui.brewNote = null; render(); },
  recipe(id) { ui.pot = [...RECIPES[id].herbs]; act.brew(); $('panelBody').scrollTop = 0; },
  brew() {
    const r = brew(ui.pot);
    if (!r) return;
    const key = r.id && ITEMS[r.id].model.split(':')[1], name = r.id && ITEMS[r.id].name.toLowerCase();
    const where = r.below ? ` ${r.below === 1 ? 'One waits' : `${r.below} wait`} in the back for shelf space.` : '';
    ui.brewNote = r.id ? { id: r.id, cls: r.found ? 'found' : '', text: (r.found ? `You discovered a recipe: ${name}!` : `3 bottles of ${name}.`) + where }
      : { cls: 'dud', text: `It fizzled. ${nearText(r.near)}` };
    back.splash(key);
    brewSound(!!r.id);
    syncAll();
    save();
    render();
  },
  drop: putDown,
  turn,
  move() { const r = picked; takeInHand(r.type, r); },
  cancel() { letGo(); pick(null); render(); },
  sell() { const r = picked; pick(null); sellFurniture(r); changed(); },
  wall: (k) => paint('wall', WALLS, k),
  floor: (k) => paint('floor', FLOORS, k),
  room() { if (ROOMS[S.room + 1] && pay(ROOMS[S.room + 1].cost)) { if (ui.view === 'back') go('shop'); S.room++; const back = rehang(); rebuildRoom(); lookAtShop(); changed(); toast(back ? 'The shop is bigger! Something no longer fit on the walls, so you got its gold back.' : 'The walls are moved and the paint is dry. Enjoy the space!'); } },
  till() { if (S.till < 3 && pay(TILL.costs[S.till])) { S.till++; changed(); } },
  sign() { if (S.sign < 3 && pay(SIGN.costs[S.sign])) { S.sign++; changed(); } },
  speed() { ui.speed = { 1: 2, 2: 4, 4: 1 }[ui.speed]; render(); },
  open() {
    if (ui.phase === 'open') { shop.closeDoors(); ui.phase = 'closing'; render(); callButton(); return; }
    if (ui.phase !== 'prep') return;
    if (!S.furniture.some((f) => f.items?.some(Boolean))) { toast('Your shelves are empty. Buy some stock first.'); ui.tab = 'stock'; render(); resize(); return; }
    letGo();
    pick(null);
    ui.tab = null;
    levelAtOpen = level();
    if (ui.view === 'back') go('shop');
    ui.visit = false;
    shop.openDoors();
    ui.phase = 'open';
    render();
    resize();
  },
  nextDay() {
    hideReport();
    ui.phase = 'prep';
    shop.time = 0;
    if (!S.stockroom || S.staff.stocker) { // the stocker has been busy overnight
      const n = putOut();
      if (n && S.staff.stocker) toast(`Your stocker put out ${n} goods overnight`);
      syncAll();
      save();
    }
    const a = finishArmor();
    if (a) {
      save();
      if (S.auto) toast(`${armorName(a)} is finished! Find it on the Forge page.`);
      else { ui.card = { type: 'armor', i: S.armory.length - 1, fresh: true }; heroCard(); heroSound('win'); }
    }
    ui.tab = S.auto ? null : 'stock';
    autoIn = 3;
    render();
    resize();
  },
  hire(k) {
    const at = S.staff[k], d = STAFF[k];
    if (at >= 3 || (!at && (level() < d.level || (k === 'stocker' && !S.stockroom))) || !pay(at ? d.train[at - 1] : d.hire)) return;
    S.staff[k]++;
    if (!at) toast(`Your new ${d.name.toLowerCase()} has started work`);
    staffChanged();
  },
  fire(k, b, el) {
    if (k === 'smith' && S.craft) { toast('Let them finish the armor first.'); return; }
    if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = 'Tap again to let them go'; return; }
    S.staff[k] = 0;
    if (k !== 'smith') S.auto = false;
    staffChanged();
  },
  auto() { S.auto = !S.auto; autoIn = 3; save(); render(); },
  stopAuto(a, b, el) { S.auto = false; el.remove(); document.querySelector('[data-k=nextDay]').textContent = `Start day ${S.day}`; save(); render(); },
  'auto-item'(id, b, el) { S.noRefill[id] = !el.checked; save(); },
  music() { S.music = !S.music; music?.setOn(S.music); save(); render(); },
  restart(a, b, el) {
    if (ui.phase !== 'prep') return toast('Finish the day first.');
    if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = 'This erases your shop. Tap again to start over.'; return; }
    reset();
    if (ui.view === 'back') go('shop');
    heroPics();
    ui.pot = [];
    rebuildRoom();
    lookAtShop();
    ui.tab = 'stock';
    ui.stockCat = 'potion';
    refresh();
  },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) act[b.dataset.act](b.dataset.arg, b.dataset.arg2, b);
});
addEventListener('keydown', (e) => {
  if (e.key === 'r' || e.key === 'R') turn();
  if (e.key === 'Escape' && ui.card) { ui.card = null; heroCard(); return; } // an asking hero keeps waiting
  if (e.key === 'Escape') { if (hold || picked) act.cancel(); else if (ui.tab) act.close(); }
});

// Armor left the floor. While open, the scene changes but the paths stay as they are.
function suitGone() {
  save();
  if (ui.phase === 'prep') { refresh(); return; }
  for (const [rec, g] of pieces) if (!S.furniture.includes(rec)) { dispose(g); pieces.delete(rec); shop.nav.stands.delete(rec); }
  placeLamps();
  render();
}
// Hiring during the day must not disturb customers who are already in line.
function staffChanged() {
  save();
  if (ui.phase === 'prep') { refresh(); return; }
  shop.setNav(new Nav(room(), S.furniture, S.staff.cashier ? 2 : 1));
  for (const p of shop.people) {
    if (p.state === 'queue') p.place = -1;
    if (p.state === 'step' || p.state === 'pay') {
      if (p.till >= shop.nav.serve.length) p.till = 0;
      p.go(shop.nav, shop.nav.serve[p.till]);
    }
  }
  render();
}

// With both staff hired the shop can open itself. It waits while you're building or in a menu.
let autoIn = 3;
function runItself(dt) {
  if (!S.auto || !S.staff.cashier || !S.staff.stocker) return;
  if (ui.phase === 'report') {
    autoIn -= dt;
    const b = document.querySelector('[data-k=nextDay]'), text = `Day ${S.day} starts in ${Math.max(0, Math.ceil(autoIn))}`;
    if (b && b.textContent !== text) b.textContent = text;
    if (autoIn <= 0) act.nextDay();
  } else if (ui.phase === 'prep' && !hold && !picked && !ui.tab) {
    if ((autoIn -= dt) > 0) return;
    if (S.furniture.some((f) => f.items?.some(Boolean))) act.open();
    else { S.auto = false; toast('You are out of goods, so your staff stopped for the day'); save(); render(); }
  }
}

let t = 0, shown = 0;
function step(dt) {
  t += dt;
  shop.update(dt);
  if (ui.phase === 'open' && !shop.open) { ui.phase = 'closing'; render(); callButton(); }
  for (const x of [...tags]) if ((x.age += dt / ui.speed) > x.life) drop(x);
  shell.hinge.rotation.y += ((shop.doorWanted() ? 1.75 : 0) - shell.hinge.rotation.y) * Math.min(1, dt * 5);
}
function draw() {
  const k = ui.phase === 'prep' ? 0 : ui.phase === 'open' ? shop.time / DAY_LENGTH : 1;
  shown += (k - shown) * 0.06;
  light(shown);
  if (ui.view === 'back') { syncBack(); back.tick(t); }
  controls.update();
  shell.update(camera);
  for (const [rec, g] of pieces) if (FURNITURE[rec.type].wall) g.visible = shell.sees(hold?.from === rec ? hold.rec.rot : rec.rot);
  for (const m of moving) m.userData.tick(t);
  for (const l of lamps) l.intensity = l.userData.power * glow * (1 + Math.sin(t * 8 + l.userData.t * 5) * 0.05);
  $('clock').style.width = `${Math.min(100, k * 100)}%`;
  moveTags();
  drawSpots();
  composer.render();
}

rebuildRoom();
lookAtShop();
if (S.day === 1 && !S.stats.opened) ui.tab = 'stock';
refresh();
if (gotRoom) { save(); toast('New: your stocker has a stockroom! Buy goods for it on the Stock page.'); }
if (S.refund) { toast(`Your workshop moved behind the shop, and you got ${S.refund} gold back. Tap Back rooms to see it.`); delete S.refund; save(); }
const clock = new THREE.Clock();
window.__shop = { back, go, makeHero, undress, moving, scene, Band, TUNES, runItself, get music() { return music; }, get audio() { return audio; }, S, shop, ui, act, step, draw, camera, controls, pieces, whyNot, hangSpot, charm, shell: () => shell, room, level, brewsLeft, storeCount, storeSpace, freeSlots, stock: stockOf, data: { SETS, STOCKROOM, HERBS, RECIPES, STAFF, ITEMS, FURNITURE, ROOMS, TILL, SIGN, TITLES, HEROES, PLACES, MATS, ARMOR, PLANS }, forge: { whyNotMake, worthOf, forgeOf }, heroes: { slotOf, heroOf, sendOff, comeBack, gearFor, odds, help, atHome, plansAt, canSeek }, changed, snapLight: (k) => { shown = k; }, get hold() { return hold; }, paused: false };
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (window.__shop.paused) return;
  if (!ui.card) { // the shop waits while you talk to a hero
    for (let i = 0; i < ui.speed; i++) step(dt);
    runItself(dt);
  }
  draw();
});
$('loading').remove();
