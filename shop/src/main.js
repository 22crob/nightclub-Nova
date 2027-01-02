import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadModels } from './models.js';
import { buildRoom, paneMat } from './room.js';
import { Shop } from './people.js';

const $ = (id) => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color();
scene.fog = new THREE.Fog(0, 30, 62);
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 150);
camera.position.set(15, 14.5, 19);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(-0.3, 1, -0.3);
controls.enableDamping = true;
controls.minDistance = 7;
controls.maxDistance = 46;
controls.minPolarAngle = 0.25;
controls.maxPolarAngle = 1.38;
controls.maxTargetRadius = 7;

const hemi = new THREE.HemisphereLight();
const sun = new THREE.DirectionalLight();
sun.position.set(9, 17, 11);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -17, right: 14, top: 14, bottom: -14, far: 50 });
sun.shadow.normalBias = 0.04;
scene.add(hemi, sun);

const composer = new EffectComposer(renderer,
  new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.4, 0.5, 1);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const LOOKS = {
  night: { sky: 0x1b1a38, hemi: [0x8d8fe0, 0x5a3a3a, 1.15], sun: [0x9db2ff, 1.1], glow: 1, pane: 0x3c55b0, label: 'Switch to day' },
  day: { sky: 0xa9d4e8, hemi: [0xdcefff, 0x9a7a58, 1.9], sun: [0xffe9c4, 2.9], glow: 0.35, pane: 0xcdeeff, label: 'Switch to night' },
};
let look;
function setLook(name) {
  look = LOOKS[name];
  look.name = name;
  scene.background.set(look.sky);
  scene.fog.color.set(look.sky);
  hemi.color.set(look.hemi[0]);
  hemi.groundColor.set(look.hemi[1]);
  hemi.intensity = look.hemi[2];
  sun.color.set(look.sun[0]);
  sun.intensity = look.sun[1];
  paneMat.color.set(look.pane);
  $('time').textContent = look.label;
}
setLook('night');
$('time').onclick = () => setLook(look.name === 'night' ? 'day' : 'night');

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  camera.aspect = w / h;
  // tall phone screens need a wider view to fit the room in
  camera.fov = camera.aspect < 1.3 ? Math.min(62, 32 * (1.3 / camera.aspect) ** 0.8) : 32;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// Speech bubbles and coin pops are page elements that follow a person's head.
const tags = [];
function tag(p, cls, text, life) {
  const el = document.createElement('div');
  el.className = cls;
  el.textContent = text;
  document.body.append(el);
  tags.push({ el, p, cls, life, age: 0 });
}
const drop = (x) => { x.el.remove(); tags.splice(tags.indexOf(x), 1); };
const ui = {
  say: (p, text) => tag(p, 'bubble', text, 8),
  hush: (p) => tags.filter((x) => x.p === p && x.cls === 'bubble').forEach(drop),
  sale(p, gold, sold) {
    tag(p, 'coin', `+${p.price} gold`, 1.8);
    $('gold').textContent = `${gold.toLocaleString('en-US')} gold`;
    $('sold').textContent = `${sold} ${sold === 1 ? 'item' : 'items'} sold`;
  },
};
const v = new THREE.Vector3();
function ageTags(dt) {
  for (const x of [...tags]) if ((x.age += dt) > x.life) drop(x);
}
function moveTags() {
  for (const x of tags) {
    v.copy(x.p.pos).setY(x.cls === 'coin' ? 3 + x.age * 0.7 : 3.05).project(camera);
    const half = x.el.offsetWidth / 2 + 8;
    const sx = Math.max(half, Math.min(innerWidth - half, (v.x * 0.5 + 0.5) * innerWidth));
    x.el.style.transform = `translate(${sx}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
    if (x.cls === 'coin') x.el.style.opacity = Math.min(1, (x.life - x.age) * 2);
  }
}

await loadModels();
const room = buildRoom(scene);
const shop = new Shop(scene, ui);
let t = 0;
function step(dt) {
  t += dt;
  shop.update(dt, t);
  ageTags(dt);
  const open = shop.doorWanted() ? 1.75 : 0;
  room.hinge.rotation.y += (open - room.hinge.rotation.y) * Math.min(1, dt * 5);
}
// Start with the shop already busy.
for (let i = 0; i < 260; i++) step(0.05);

const clock = new THREE.Clock();
function draw() {
  controls.update();
  room.update(t, camera, look.glow);
  moveTags();
  composer.render();
}
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!window.__shop.paused) { step(dt); draw(); }
});
$('loading').remove();
window.__shop = { shop, step, draw, camera, controls, setLook, renderer, paused: false };
