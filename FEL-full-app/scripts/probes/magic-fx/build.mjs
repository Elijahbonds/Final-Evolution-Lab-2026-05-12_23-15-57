// Bundles the magic-fx rig pages: node scripts/probes/magic-fx/build.mjs <site>   (story.js: the real Adventure; sheet.js: the kit on a plain floor)
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), SITE = process.argv[2], WHAT = (process.argv[3] ?? 'story,sheet').split(',');
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
fs.mkdirSync(path.join(SITE, 'play/adventure'), { recursive: true });
const one = (entry, out) => esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(APP, 'scripts/probes/magic-fx', entry)], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
  tsconfig: path.join(APP, 'tsconfig.json'), jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, out),
});
if (WHAT.includes('story')) {
  await one('story-entry.tsx', 'story.js');
  execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', path.join(SITE, 'story.css')], { cwd: APP, stdio: 'ignore' });
  fs.writeFileSync(path.join(SITE, 'play/adventure/index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/story.css"><style>html,body,#root{margin:0;height:100%;overflow:hidden;background:#000}</style></head><body><div id="root"></div><script src="/story.js"></script></body></html>');
}
if (WHAT.includes('br')) {   // br.js: the real Battle Royale (br.mts); needs story.css, so build "story,br"
  await one('br-entry.tsx', 'br.js'); fs.mkdirSync(path.join(SITE, 'play/adventure-br'), { recursive: true });
  fs.writeFileSync(path.join(SITE, 'play/adventure-br/index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/story.css"><style>html,body,#root{margin:0;height:100%;overflow:hidden;background:#000}</style></head><body><div id="root"></div><script src="/br.js"></script></body></html>');
}
if (WHAT.includes('sheet')) {
  await one('sheet-entry.ts', 'sheet.js');
  fs.writeFileSync(path.join(SITE, 'sheet.html'), '<!doctype html><html><body style="margin:0;background:#000"><canvas id="c" style="width:100vw;height:100vh;display:block"></canvas><script src="/sheet.js"></script></body></html>');
}
console.log('built', SITE, WHAT.join(' '));
