// Loads the KayKit characters, animations and items (all inlined in the page).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const files = import.meta.glob('../assets/*.glb', { eager: true, query: '?inline', import: 'default' });

export const chars = {};
export const items = {};
export const clips = {};

function toBuffer(uri) {
  const bin = atob(uri.slice(uri.indexOf(',') + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

export async function loadModels() {
  // Without createImageBitmap the loader uses plain <img> tags, which also work
  // from file:// and under strict page security rules.
  const keep = globalThis.createImageBitmap;
  globalThis.createImageBitmap = undefined;
  const loader = new GLTFLoader();
  globalThis.createImageBitmap = keep;
  await Promise.all(Object.entries(files).map(async ([path, uri]) => {
    const [, kind, name] = path.match(/\/(char|anim|item)_(.+)\.glb$/);
    const gltf = await loader.parseAsync(toBuffer(uri), '');
    if (kind === 'anim') {
      for (const c of gltf.animations) clips[c.name] = c;
      return;
    }
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      o.material.metalness = 0;
      o.material.roughness = 0.75;
    });
    (kind === 'char' ? chars : items)[name] = gltf.scene;
  }));
}

export const makeChar = (name) => clone(chars[name]);

export function makeItem(name) {
  return items[name].clone();
}

export { THREE };
