// lane/rewards-a (copied from lane/city-c3's rig): bundles ui-entry.tsx (the real end screen, no Next) with esbuild and the app's Tailwind CSS into <site>/ui.html.
//   node scripts/probes/rewards-a/ui-build.mjs <site>          (under cpu-run.sh)
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const require = createRequire(path.join(APP, 'package.json'));
const esbuild = require('esbuild');
const site = path.resolve(process.argv[2] ?? '');
fs.mkdirSync(site, { recursive: true });
const SHIMS = {
  'next/link': `import { createElement, forwardRef } from 'react'; export default forwardRef(function Link({ href, children, prefetch, replace, scroll, ...p }, ref) { return createElement('a', { ref, href: typeof href === 'string' ? href : String(href?.pathname ?? '/'), ...p }, children); });`,
  'next/navigation': `export function useRouter() { return { push: (h) => { window.__nav = h; }, replace: (h) => { window.__nav = h; }, back() {}, forward() {}, refresh() {}, prefetch() {} }; }
    export function useSearchParams() { return new URLSearchParams(window.location.search); } export function usePathname() { return window.location.pathname; }
    export function redirect(h) { throw new Error('redirect ' + h); } export function notFound() { throw new Error('notFound'); } export function useParams() { return {}; }`,
  'next/dynamic': `import { createElement, lazy, Suspense } from 'react'; export default function dynamic(load, o) { const L = lazy(() => load().then((m) => (m && m.default ? m : { default: m }))); return function D(p) { return createElement(Suspense, { fallback: o && o.loading ? createElement(o.loading) : null }, createElement(L, p)); }; }`,
  'next/image': `import { createElement } from 'react'; export default function Image({ src, alt, priority, fill, quality, placeholder, ...p }) { return createElement('img', { src: typeof src === 'string' ? src : '', alt: alt ?? '', ...p }); }`,
  'next-auth/react': `import { createContext } from 'react'; export const SessionContext = createContext({ data: { user: { id: 'rig' } }, status: 'authenticated' }); export async function signIn() { return {}; } export async function signOut() { return {}; } export function useSession() { return { data: { user: { id: 'rig' } }, status: 'authenticated' }; }`,
};
const env = '"production"';
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(HERE, 'ui-entry.tsx')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
  jsx: 'automatic', tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': env },
  banner: { js: `window.process=window.process||{env:{NODE_ENV:${env}}};` },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl', '.svg': 'empty', '.woff2': 'empty' },
  logLevel: 'error', outfile: path.join(site, 'ui.js'),
  plugins: [{ name: 'next-shims', setup(b) {
    b.onResolve({ filter: /^(next\/link|next\/navigation|next\/dynamic|next\/image|next-auth\/react)$/ }, (a) => ({ path: a.path, namespace: 'shim' }));
    b.onLoad({ filter: /.*/, namespace: 'shim' }, (a) => ({ contents: SHIMS[a.path], loader: 'js', resolveDir: APP }));
  } }],
});
execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', path.join(site, 'ui.css'), '--minify'], { cwd: APP, stdio: 'ignore' });
fs.writeFileSync(path.join(site, 'ui.html'), `<!doctype html><html class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="/ui.css"></head><body class="bg-black"><div id="root"></div><script src="/ui.js"></script></body></html>`);
console.log('built ui', (fs.statSync(path.join(site, 'ui.js')).size / 1e6).toFixed(1), 'MB');
