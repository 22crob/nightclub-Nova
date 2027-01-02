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
  // Without createImageBitmap the loader uses plain <img> tags. Otherwise it
  // fetches the textures, which the artifact page's security rules block, and
  // everyone turns white. It checks while parsing, so put it back only at the end.
  const keep = globalThis.createImageBitmap;
  globalThis.createImageBitmap = undefined;
  const loader = new GLTFLoader();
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
  globalThis.createImageBitmap = keep;
}

export const makeChar = (name) => clone(chars[name]);

// The same person in other clothes: colours whose hue is between lo and hi (0-1)
// move to another hue. Skin and hair stay as they are.
export function dress(obj, lo, hi, hue) {
  const made = new Map(), c = new THREE.Color(), hsl = {};
  obj.traverse((o) => {
    if (!o.isMesh || !o.material.map) return;
    if (!made.has(o.material)) {
      const img = o.material.map.image, cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const g = cv.getContext('2d');
      g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, cv.width, cv.height), d = px.data;
      for (let i = 0; i < d.length; i += 4) {
        c.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255).getHSL(hsl);
        if (hsl.h < lo || hsl.h > hi || hsl.s < 0.08) continue;
        c.setHSL(hue, Math.min(1, hsl.s * 1.25), hsl.l);
        d[i] = c.r * 255; d[i + 1] = c.g * 255; d[i + 2] = c.b * 255;
      }
      g.putImageData(px, 0, 0);
      const m = o.material.clone(), t = new THREE.CanvasTexture(cv), old = o.material.map;
      Object.assign(t, { flipY: old.flipY, colorSpace: old.colorSpace, wrapS: old.wrapS, wrapT: old.wrapT });
      m.map = t;
      made.set(o.material, m);
    }
    o.material = made.get(o.material);
  });
  return obj;
}

export function makeItem(name) {
  return items[name].clone();
}

export { THREE };
