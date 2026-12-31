// Bundles the test pages of the code-made sets: node scripts/probes/rich-nature/build.mjs <site>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), SITE = process.argv[2];
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
fs.mkdirSync(SITE, { recursive: true });   // today's models come from public/ (serve.mjs falls back to it)
// one page per code-made set: nature.html, street.html, …
for (const [name, dir] of [['nature', 'rich-nature'], ['street', 'rich-street']]) {
  await esbuild.build({
    absWorkingDir: APP, entryPoints: [path.join(APP, `scripts/probes/${dir}/scene-entry.ts`)], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
    tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' }, logLevel: 'error', outfile: path.join(SITE, `${name}.js`),
  });
  fs.writeFileSync(path.join(SITE, `${name}.html`), `<!doctype html><html><body style="margin:0;background:#000"><canvas id="c" style="width:100vw;height:100vh;display:block"></canvas><script src="/${name}.js"></script></body></html>`);
}
console.log('built', SITE);
