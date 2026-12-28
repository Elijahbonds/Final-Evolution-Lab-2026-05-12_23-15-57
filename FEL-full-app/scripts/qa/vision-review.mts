// vision-review — the local model looks at each captured frame (quality pass 8, plan #57; docs/QA-GATE-RUNBOOK.md).
//
//   node --import tsx scripts/qa/vision-review.mts --frames <captureDir> [--endpoint http://127.0.0.1:11434]
//        [--model gemma4:12b] [--bars A,B,C,ground] [--only <text in the file name>] [--out <dir>]
//
// Sends every PNG in the folder, once per bar, to an Ollama server ON THIS MACHINE and writes vision-review.json and
// vision-review.md: the frames the model flagged first, each with an empty `human:` line. The model only points; a person
// confirms every flag (plan #57: "with a human check on anything it flags").
//
// LOCAL ONLY: the endpoint must be localhost, 127.0.0.1 or ::1 (lib/qa/visionReview.ts assertLocalEndpoint refuses anything
// else before a frame is read). Run by hand; nothing in the app or its tests calls it.
// NOT RUN in the session that wrote it (no model was reachable there). Unit-tested: the prompts, the request, the parse
// and the review file, with a fake client.
//
// Exit: 0 the model flagged nothing · 2 flags wait for a person · 3 could not start.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs, stop, str, cjs } from './_args.mts';
import * as visionReviewNs from '../../lib/qa/visionReview.ts';
import type { FrameCheck, VisionClient } from '../../lib/qa/visionReview.ts';
const { DEFAULT_OLLAMA_URL, DEFAULT_VISION_MODEL, VISION_BARS, assertLocalEndpoint, buildReview, checkFrame, reviewMarkdown, visionBar } = cjs(visionReviewNs);

const args = parseArgs(process.argv.slice(2));
const frames = str(args.frames) ? resolve(str(args.frames)) : '';
if (!frames || !existsSync(frames)) stop('vision-review: --frames <captureDir> is required (a folder of PNG frames).');
const endpoint = str(args.endpoint, DEFAULT_OLLAMA_URL);
let url = '';
try { url = assertLocalEndpoint(endpoint); } catch (e) { stop((e as Error).message); }
const model = str(args.model, DEFAULT_VISION_MODEL);
const bars = (str(args.bars) ? str(args.bars).split(',') : VISION_BARS.map((b) => b.id)).map((id) => visionBar(id.trim()));
const only = str(args.only);
const files = readdirSync(frames).filter((f) => f.endsWith('.png') && !f.endsWith('.diff.png') && (!only || f.includes(only))).sort();
if (!files.length) stop(`vision-review: no PNG frames in ${frames}`);

const client: VisionClient = async (req) => {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req), redirect: 'error' });
  if (!res.ok) throw new Error(`the model server answered ${res.status}`);
  const body = await res.json() as { response?: string };
  return body.response ?? '';
};

console.log(`vision-review: ${files.length} frames x ${bars.length} bars → ${model} at ${url}`);
const checks: FrameCheck[] = [];
for (const f of files) {
  const b64 = readFileSync(join(frames, f)).toString('base64');
  for (const bar of bars) {
    const c = await checkFrame(client, f, b64, bar, model);
    checks.push(c);
    console.log(`  ${c.flagged ? '⚑' : '·'} ${f} ${bar.id}: ${c.verdict}${c.error ? ` (${c.error})` : ''}`);
  }
}
// the server not answering at all is "could not start", not a review full of flags
if (checks.every((c) => c.error)) stop(`vision-review: no request reached the model at ${url}. Is Ollama running, and is "${model}" pulled? (ollama list)`);

const review = buildReview(checks, model, url, new Date().toISOString());
const out = resolve(str(args.out) || frames);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'vision-review.json'), JSON.stringify(review, null, 2) + '\n');
writeFileSync(join(out, 'vision-review.md'), reviewMarkdown(review));
console.log(`vision-review: ${review.flagged} of ${checks.length} checks flagged → ${join(out, 'vision-review.md')}`);
process.exit(review.flagged ? 2 : 0);
