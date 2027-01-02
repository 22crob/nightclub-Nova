// Photographs the proposed armor: ?room beside the finished sets in a shop, ?magma up close
// (front and back), ?parts for the materials.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadModels, makeChar, clips } from '../src/models.js';
import { buildRoom, buildOutside, paneMat } from '../src/room.js';
import { buildPiece, lightOf } from '../src/furniture.js';
import { Bucket } from '../src/build.js';
import { suit, makeMat } from '../src/armor.js';
import { magma, PARTS } from './magma.js';
const build = (f, id) => { const g = new THREE.Group(); f(g, id); return g; };

await loadModels();
const view = location.search.slice(1) || 'room', PI = Math.PI, W = innerWidth, H = innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(W, H);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
const light = (color, k, far, x, y, z) => { const l = new THREE.PointLight(color, k, far, 1.7); l.position.set(x, y, z); scene.add(l); };
const sunAt = (color, k, x, y, z, size) => {
  const s = new THREE.DirectionalLight(color, k);
  s.castShadow = true; s.shadow.mapSize.set(2048, 2048); s.shadow.normalBias = 0.03;
  Object.assign(s.shadow.camera, { left: -size, right: size, top: size, bottom: -size, far: 60 });
  s.position.set(x, y, z); scene.add(s, s.target);
  return s;
};
function bloom(cam) {
  const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W * devicePixelRatio, H * devicePixelRatio, { type: THREE.HalfFloatType, samples: 4 }));
  c.addPass(new RenderPass(scene, cam)); c.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.35, 0.5, view === 'room' ? 1 : 0.7)); c.addPass(new OutputPass());
  c.render();
}
if (view === 'room') {
  scene.background = new THREE.Color(0x5c6796);
  scene.fog = new THREE.Fog(scene.background, 30, 70);
  scene.add(new THREE.HemisphereLight(0xbcc4f0, 0x7a5a4a, 1.5));
  sunAt(0xffd9b0, 2, 17, 18, 18, 18).target.position.set(5, 0, 4);
  paneMat.color.set(0x7a8fd0);
  buildOutside(scene);
  const shell = buildRoom(scene, { w: 11, d: 8 }, 0x4a6f9a, { color: 0x77788c, tiles: true });
  const put = (o, x, z, r = 0) => { o.position.set(x, 0, z); o.rotation.y = r; scene.add(o); o.updateMatrixWorld(true); return o; };
  for (const [id, x, z, r] of [['rootbound', 1.9, 1.5, 0.15], ['watchrobe', 7.9, 1.5, 0.3], ['dragonscale', 9.7, 1.6, 0.35]]) put(build((g) => suit(id, g)), x, z, r).scale.setScalar(0.85);
  put(build(magma), 4.9, 2, 0.25);
  light(0xff5a1a, 8, 5, 5.3, 1.2, 3.3); light(0x9a4dff, 5, 4, 8.1, 1.9, 2.7); light(0xff7a2a, 3, 4, 9.9, 2, 2.8);
  for (const x of shell.sconces) light(0xff9a45, 13, 9, x, 3.5, 1.1);
  for (const [n, x, z, r] of [['Knight', 3.1, 4.9, 2.4], ['Mage', 7.6, 5.4, -2.6], ['Rogue_Hooded', 1.2, 4.3, 2.1]]) { const c = put(makeChar(n), x, z, r), m = new THREE.AnimationMixer(c); m.clipAction(clips.Idle_A).play(); m.update(0.4); }
  const cam = new THREE.PerspectiveCamera(27, W / H, 0.5, 160);
  cam.position.set(5.5 + 5, 7.2, 3 + 14.5); cam.lookAt(5.5, 1.35, 2.6); cam.updateMatrixWorld();
  shell.update(cam);
  bloom(cam);
} else if (view === 'parts') {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb08a68, 2));
  const k = new THREE.DirectionalLight(0xfff0d8, 3); k.position.set(3, 5, 6); scene.add(k);
  [build(PARTS.hscale), makeMat('heartroot'), build(PARTS.core)].forEach((o, i) => { o.position.x = (i - 1) * 2.6; scene.add(o); });
  const cam = new THREE.OrthographicCamera(-6.5, 6.5, (6.5 * H) / W, (-6.5 * H) / W, 0.1, 50);
  cam.position.set(0, 0, 20);
  renderer.setClearColor(0, 0);
  renderer.render(scene, cam);
} else {
  const TINT = { magma: [0x1c1416, 0xff5a1a, 0x8fa4ff] }[view];
  scene.background = new THREE.Color(TINT[0]);
  scene.fog = new THREE.Fog(TINT[0], 11, 19);
  scene.add(new THREE.HemisphereLight(0xdfe2ff, 0x6a5248, 1.5));
  sunAt(0xffe6c8, 3, 5, 9, 9, 6);
  const b = new Bucket();
  for (let x = -9; x < 9; x++) for (let z = -7; z < 5; z++) b.box(0.97, 0.2, 0.97, 0x4d4954, x + 0.5, -0.1, z + 0.5, 0, 0, 0, 0.05);
  b.build(scene);
  for (const [x, r] of [[-1.35, 0.28], [1.45, PI + 0.55]]) {
    const o = build(magma); o.position.x = x; o.rotation.y = r; scene.add(o);
    light(TINT[1], 4, 5, x + 0.3, 0.7, 2); light(TINT[2], 20, 8, x - 1.5, 3.4, -2); light(0xd8dcff, 16, 6, x + 1.2, 3, 2.6);
  }
  const cam = new THREE.PerspectiveCamera(24, W / H, 0.5, 60);
  cam.position.set(0, 2.9, 10.6); cam.lookAt(0, 1.75, 0);
  bloom(cam);
}
window.done = true;
