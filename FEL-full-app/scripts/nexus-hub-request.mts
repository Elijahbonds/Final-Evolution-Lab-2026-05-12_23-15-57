// NEXUS ⇄ HUB (docs/NEXUS-HUB.md): review a Nexus request headless — no Studio, no model, no network.
//
//   npx tsx scripts/nexus-hub-request.mts <request.json|-> [--out draft.nexus.json]
//
// <request.json> is the request's JSON, or a saved Hub reply with one fenced json block; "-" reads stdin. Prints what would be
// applied and everything dropped, clamped or refused, with reasons. Exit 0: a draft remains. Exit 1: nothing valid remains.
// --out writes the draft as a project file the Studio's "Import a project" reads. It never publishes anything.
import { readFileSync, writeFileSync } from 'node:fs';

// (a .mts shell reads the repo's CommonJS-shaped TypeScript through its default export: tsx's ESM interop)
const mod = (await import('../lib/nexus-studio/hubCli.ts')) as unknown as { default?: typeof import('../lib/nexus-studio/hubCli') } & typeof import('../lib/nexus-studio/hubCli');
const { runHubCli } = mod.default ?? mod;

const r = runHubCli(process.argv.slice(2), {
  read: (p) => readFileSync(p === '-' ? 0 : p, 'utf8'),
  write: (p, text) => writeFileSync(p, text),
});
console.log(r.out);
process.exit(r.code);
