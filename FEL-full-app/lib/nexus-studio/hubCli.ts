// NEXUS ⇄ HUB: the headless review's core (scripts/nexus-hub-request.mts is its thin shell, so a suite can run it without a
// process). `npx tsx scripts/nexus-hub-request.mts <request.json|-> [--out draft.nexus.json]`: prints the review as text and
// answers non-zero when nothing valid remains; with --out it writes the draft as a project file the Studio's "Import a project"
// reads (doc.ts parseProject). It writes a PROJECT FILE and nothing else: never a published venue, never an approved game.
//
// Pure but for the two callbacks: no fetch, no model, no network.

import { parseProject, serializeProject } from './doc';
import { hubDraft, hubReviewText, parseHubRequest } from './hubRequest';

export interface HubCliIo { read(path: string): string; write(path: string, text: string): void }
export interface HubCliResult { code: 0 | 1 | 2; out: string; wrote?: string }

export const HUB_CLI_USAGE = 'usage: npx tsx scripts/nexus-hub-request.mts <request.json|-> [--out draft.nexus.json]';

export function runHubCli(argv: readonly string[], io: HubCliIo, now = new Date()): HubCliResult {
  const args = argv.slice();
  let out: string | undefined;
  const at = args.indexOf('--out');
  if (at >= 0) { out = args[at + 1]; args.splice(at, 2); if (!out) return { code: 2, out: HUB_CLI_USAGE }; }
  if (args.length !== 1 || (args[0].startsWith('--') && args[0] !== '-')) return { code: 2, out: HUB_CLI_USAGE };
  let text: string;
  try { text = io.read(args[0]); } catch { return { code: 2, out: `could not read ${args[0]}` }; }
  const parsed = parseHubRequest(text);
  if (!parsed.ok) return { code: 1, out: `NOT A NEXUS REQUEST: ${parsed.error}\nRESULT: nothing valid remains. Nothing to apply.` };
  const { review, project } = hubDraft(parsed.request, parsed.issues, now);
  const lines = [hubReviewText(review)];
  if (!review.ok || !project) return { code: 1, out: lines.join('\n') };
  if (out) {
    const file = serializeProject(project);
    // the file is only written once the Studio's own import path has read it back whole
    const back = parseProject(file);
    if (!back.ok || back.dropped) return { code: 1, out: [...lines, 'The draft did not read back through the Studio’s import. Nothing written.'].join('\n') };
    try { io.write(out, file); } catch { return { code: 2, out: [...lines, `could not write ${out}`].join('\n') }; }
    lines.push(`Wrote ${out}: open the Studio, "Import a project", and choose it (Undo puts your project back).`);
    return { code: 0, out: lines.join('\n'), wrote: out };
  }
  return { code: 0, out: lines.join('\n') };
}
