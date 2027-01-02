// Heroes wearing the armor. Plain page: a viewer to play with. ?grid: everyone in everything. ?set,clip,turn,time: a check.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadModels, makeChar, clips } from '../src/models.js';
import { Bucket } from '../src/build.js';
import { moving } from '../src/motion.js';
import { wear } from './worn.js';

await loadModels();
const PI = Math.PI, q = location.search.slice(1);
const SETS = { rootbound: 'Rootbound', watchrobe: 'Watcher’s Robe', dragonscale: 'Red Dragonscale', magmaheart: 'Magmaheart' };
const WHO = { Knight: 'Bram the knight', Barbarian: 'Torva the barbarian', Mage: 'Mira the mage' };
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!q });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
document.querySelector('#view').append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1d1719); scene.fog = new THREE.Fog(0x1d1719, 14, 26);
scene.add(new THREE.HemisphereLight(0xe6e2ff, 0x7a5f50, 1.9));
const sun = new THREE.DirectionalLight(0xffe6c8, 3); sun.position.set(5, 9, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 }); scene.add(sun);
const rim = new THREE.DirectionalLight(0x9fb0ff, 1.6); rim.position.set(-5, 5, -7); scene.add(rim);
const floor = new Bucket(); for (let x = -10; x < 10; x++) for (let z = -9; z < 7; z++) floor.box(0.97, 0.2, 0.97, 0x4d4954, x + 0.5, -0.1, z + 0.5, 0, 0, 0, 0.05); floor.build(scene);
const cam = new THREE.PerspectiveCamera(24, 1, 0.5, 60);
let comp;
function size() {
  const el = document.querySelector('#view'), W = el.clientWidth, H = el.clientHeight;
  renderer.setSize(W, H); cam.aspect = W / H; cam.updateProjectionMatrix();
  comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W * renderer.getPixelRatio(), H * renderer.getPixelRatio(), { type: THREE.HalfFloatType, samples: 4 }));
  comp.addPass(new RenderPass(scene, cam)); comp.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.3, 0.5, 0.9)); comp.addPass(new OutputPass());
}
const person = (who, set, clip, t = 0.4) => { const o = makeChar(who); if (set) wear(o, set); const m = new THREE.AnimationMixer(o), a = m.clipAction(clips[clip]); a.play(); m.update(t); scene.add(o); return { o, m, a }; };
if (q) {
  document.body.classList.add('bare'); size();
  if (q === 'grid') {
    Object.keys(WHO).forEach((w, j) => Object.keys(SETS).forEach((s, i) => { const p = person(w, s, j === 1 ? 'Walking_A' : 'Idle_A', 0.25).o; p.position.set((i - 1.5) * 2.4, 0, 1.2 - j * 2.9); p.rotation.y = 0.15; }));
    cam.position.set(0, 7.6, 17.5); cam.lookAt(0, 0.75, -1.5);
  } else {
    const [set, clip, turn, time] = q.split(',');
    // every set on one hero, seen from `turn`
    Object.keys(SETS).forEach((k, i) => { const p = person(set, k, clip, +time).o; p.position.x = (i - 1.5) * 2.15; p.rotation.y = +turn; });
    cam.position.set(0, 2.7, 13.2); cam.lookAt(0, 1.38, 0);
  }
  for (const m of moving) m.userData.tick(1.3);
  comp.render(); window.done = true;
} else {
  const st = { who: 'Knight', set: 'dragonscale', clip: 'Walking_A' }; let p, turn = 0.45, drag = null, idle = 0;
  const pick = (id, map, key) => { const el = document.querySelector(id); el.innerHTML = Object.entries(map).map(([k, n]) => `<button data-k="${k}">${n}</button>`).join(''); el.onclick = (e) => { const k = e.target.dataset?.k; if (!k) return; st[key] = k; show(); }; };
  function show() {
    if (p) { moving.clear(); scene.remove(p.o); p.o.traverse((o) => { if (o.userData.own) { o.geometry.dispose(); } }); }
    p = person(st.who, st.set, st.clip, 0);
    for (const [id, key] of [['#who', 'who'], ['#set', 'set'], ['#clip', 'clip']]) for (const b of document.querySelectorAll(id + ' button')) b.setAttribute('aria-pressed', b.dataset.k === st[key]);
  }
  pick('#who', WHO, 'who'); pick('#set', SETS, 'set'); pick('#clip', { Idle_A: 'Stand', Walking_A: 'Walk', Interact: 'Use hands' }, 'clip');
  show(); size(); addEventListener('resize', size);
  const v = renderer.domElement; v.onpointerdown = (e) => { drag = e.clientX; v.setPointerCapture(e.pointerId); }; v.onpointermove = (e) => { if (drag === null) return; turn += (e.clientX - drag) * 0.01; drag = e.clientX; idle = 3; }; v.onpointerup = v.onpointercancel = () => { drag = null; };
  let last = 0;
  renderer.setAnimationLoop((ms) => {
    const dt = Math.min(0.05, (ms - last) / 1000); last = ms;
    idle -= dt; if (drag === null && idle < 0) turn += dt * 0.35;
    p.m.update(dt); p.o.rotation.y = turn; for (const m of moving) m.userData.tick(ms / 1000);
    const far = cam.aspect < 0.9 ? 9.6 : 8.2; cam.position.set(0, 2.5, far); cam.lookAt(0, 1.42, 0);
    comp.render(); window.done = true;
  });
}
