// Bundles the nature test scene's page: node scripts/probes/rich-nature/build.mjs <site>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), SITE = process.argv[2];
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
fs.mkdirSync(SITE, { recursive: true });   // today's models come from public/ (serve.mjs falls back to it)
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(APP, 'scripts/probes/rich-nature/scene-entry.ts')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
  tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' }, logLevel: 'error', outfile: path.join(SITE, 'nature.js'),
});
fs.writeFileSync(path.join(SITE, 'nature.html'), '<!doctype html><html><body style="margin:0;background:#000"><canvas id="c" style="width:100vw;height:100vh;display:block"></canvas><script src="/nature.js"></script></body></html>');
console.log('built', SITE);
