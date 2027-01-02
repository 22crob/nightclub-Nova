// node preview/shoot.mjs OUT_DIR [view...]: builds the preview and photographs it. Needs playwright on NODE_PATH.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, ...views] = process.argv.slice(2);
await build({ configFile: false, logLevel: 'error', root: fileURLToPath(new URL('.', import.meta.url)), base: './', assetsInclude: ['**/*.glb'], plugins: [viteSingleFile()],
  build: { target: 'esnext', outDir: out + '/decor-build', emptyOutDir: true, assetsInlineLimit: 1e8, chunkSizeWarningLimit: 20000 } });
await Promise.all((views.length ? views : ['armory', 'witch', 'hall', 'sheet']).map(async (v) => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  p.on('pageerror', (e) => { console.error(v, e.message); process.exit(1); });
  await p.goto(`file://${out}/decor-build/index.html?${v}`);
  await p.waitForFunction(() => window.done, null, { timeout: 50000 });
  await p.screenshot({ path: `${out}/decor_${v}.png`, fullPage: v === 'sheet', timeout: 60000 });
  await b.close();
}));
process.exit(0);
