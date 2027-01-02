// Draws the proposed decorations: ?armory, ?witch or ?hall for a dressed room, ?sheet for all of them.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import '@fontsource/grenze-gotisch/latin-600.css';
import '@fontsource/im-fell-english/latin-400.css';
import { loadModels, makeChar, clips } from '../src/models.js';
import { buildRoom, buildOutside, paneMat } from '../src/room.js';
import { buildPiece, syncGoods, slotsOf, lightOf } from '../src/furniture.js';
import { Bucket } from '../src/build.js';
import { buildDecor, DECOR, GLOW } from './decor.js';

await loadModels();
const view = location.search.slice(1) || 'armory', PI = Math.PI;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setPixelRatio(devicePixelRatio);

const ROOMS = {
  armory: { wall: 0x4a6f9a, floor: { color: 0x77788c, tiles: true }, k: 0.5,
    wallPieces: [['tapestry', 0, 2.75, 1.65, PI / 2], ['crossed', 0, 2.9, 7.3, PI / 2]],
    decor: [['throne', 6, 1.1], ['armor', 4.35, 0.7], ['armor', 7.65, 0.7], ['anvil', 8.9, 5.1, -0.3], ['dummy', 10.9, 3.6, -0.5]],
    game: [['bigrack', 10.2, 0.6, 0], ['shields', 2, 0.6, 0], ['bigrug', 6, 4, 0]], people: [['Knight', 6.1, 4.6, 2.9], ['Barbarian', 3.3, 6, 0.9]] },
  witch: { wall: 0x765096, floor: { color: 0x67432f }, k: 0.85,
    wallPieces: [['moon', 6, 2.75, 0], ['herbs', 0, 2.9, 1.6, PI / 2], ['herbs', 0, 2.9, 7.3, PI / 2]],
    decor: [['tomes', 2.6, 0.55], ['tomes', 9.3, 0.55], ['skull', 4.6, 0.8], ['raven', 7.5, 0.9, 0.2], ['shrooms', 10.9, 2.8, -0.4], ['shrooms', 1, 2.6, 0.5], ['skull', 9.6, 5.2, 0.2]],
    game: [['cauldron', 6, 4.3, 0], ['shelf', 11, 0.6, 0], ['bigrug', 6, 4.3, 0]], people: [['Mage', 3.9, 5.3, 2.1]] },
  hall: { wall: 0xdcc49a, floor: { color: 0x9c6842 }, k: 0.72,
    wallPieces: [['dragon', 6, 3.1, 0], ['wheel', 0, 4, 1.75, PI / 2], ['wheel', 0, 4, 7.25, PI / 2]],
    decor: [['kegs', 9.6, 0.6], ['brazier', 3.9, 0.8], ['brazier', 7.9, 0.9], ['bear', 5.9, 3], ['feast', 7.4, 6]],
    game: [['barrel', 2, 0.7, 0], ['barrel', 11.2, 0.7, 0], ['chest', 8.9, 2.3, 0]], people: [['Barbarian', 4, 5.4, 0.9], ['Rogue_Hooded', 10.4, 4.6, -0.6]] },
};
function lit(scene, k) {
  const m = (a, b) => new THREE.Color(a).lerp(new THREE.Color(b), k);
  const hemi = new THREE.HemisphereLight(m(0xdcefff, 0x8d8fe0), m(0x9a7a58, 0x5a3a3a), 1.9 - 0.75 * k);
  const sun = new THREE.DirectionalLight(m(0xffe9c4, 0xb9a8e8), 2.8 - 1.5 * k);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 15, bottom: -15, far: 60 });
  sun.position.set(17, 18, 18);
  sun.target.position.set(6, 0, 4);
  scene.add(hemi, sun, sun.target);
  paneMat.color.copy(m(0xcdeeff, 0x3c55b0));
  return m(0xa9d4e8, 0x1b1a38);
}
function lamp(scene, o, L) {
  if (!L) return;
  const l = new THREE.PointLight(L[5], L[3], L[4], 1.7);
  l.position.copy(o.localToWorld(new THREE.Vector3(L[0], L[1], L[2])));
  scene.add(l);
}

if (view !== 'sheet') {
  const R = ROOMS[view], W = 12, D = 9, scene = new THREE.Scene();
  scene.background = lit(scene, R.k);
  scene.fog = new THREE.Fog(scene.background, 30, 70);
  buildOutside(scene);
  const shell = buildRoom(scene, { w: W, d: D }, R.wall, R.floor);
  const put = (o, x, y, z, r) => { o.position.set(x, y, z); o.rotation.y = r ?? 0; scene.add(o); o.updateMatrixWorld(true); return o; };
  for (const [t, x, y, z, r] of R.wallPieces) lamp(scene, put(buildDecor(t), x, y, z, r), GLOW[t]);
  for (const [t, x, z, r, y] of R.decor) lamp(scene, put(buildDecor(t), x, y ?? 0, z, r), GLOW[t]);
  const STOCK = { bigrack: ['sword', 'axe', 'dagger', 'greataxe', 'hero', 'sword', 'axe'], shields: ['round', 'round', 'crest'], shelf: ['mana', 'cure', 'ghost', 'love'], barrel: ['bow', 'xbow'] };
  for (const [t, x, z, r] of R.game) {
    const o = put(buildPiece(t), x, 0, z, (r * PI) / 2), n = slotsOf(t);
    if (n && STOCK[t]) syncGoods(o, { type: t, items: Array.from({ length: n }, (_, i) => STOCK[t][i % STOCK[t].length]) });
    lamp(scene, o, lightOf(t));
  }
  for (const x of shell.sconces) { const l = new THREE.PointLight(0xff9a45, view === 'hall' ? 8 : 15, 9, 1.7); l.position.set(x, 3.5, 1.1); scene.add(l); }
  for (const [n, x, z, r] of R.people) {
    const c = put(makeChar(n), x, 0, z, r), mx = new THREE.AnimationMixer(c);
    mx.clipAction(clips.Idle_A).play();
    mx.update(0.4);
  }
  const cam = new THREE.PerspectiveCamera(28.5, innerWidth / innerHeight, 0.5, 160);
  cam.position.set(6 + 11.5, 12.6, 4 + 16);
  cam.lookAt(6, 1.55, 3.9);
  cam.updateMatrixWorld();
  shell.update(cam);
  renderer.setSize(innerWidth, innerHeight);
  document.body.append(renderer.domElement);
  const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * devicePixelRatio, innerHeight * devicePixelRatio, { type: THREE.HalfFloatType, samples: 4 }));
  c.addPass(new RenderPass(scene, cam));
  c.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.5, 1));
  c.addPass(new OutputPass());
  c.render();
} else {
  document.body.className = 'sheet';
  for (const [set, title] of [['armory', 'Royal armory'], ['witch', 'Witch’s den'], ['hall', 'Great hall']]) {
    document.body.insertAdjacentHTML('beforeend', `<h2>${title}</h2><div class="grid" id="${set}"></div>`);
  }
  renderer.setSize(300, 250);
  for (const [t, d] of Object.entries(DECOR)) {
    const scene = new THREE.Scene(), o = buildDecor(t);
    lit(scene, 0.1);
    scene.add(o);
    o.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(o), c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
    const cam = new THREE.PerspectiveCamera(24, 300 / 250, 0.1, 60), dir = new THREE.Vector3(d.wall ? 0.5 : 0.62, d.flat ? 1.1 : 0.5, 1).normalize();
    cam.position.copy(c).addScaledVector(dir, (r * 0.97) / Math.sin((12 * PI) / 180));
    cam.lookAt(c);
    renderer.setClearColor(0, 0);
    renderer.render(scene, cam);
    document.getElementById(d.set).insertAdjacentHTML('beforeend', `<figure><img src="${renderer.domElement.toDataURL()}"><figcaption>${d.name}</figcaption></figure>`);
  }
  await Promise.all([...document.images].map((i) => i.decode()));
}
await document.fonts.ready;
window.done = true;
