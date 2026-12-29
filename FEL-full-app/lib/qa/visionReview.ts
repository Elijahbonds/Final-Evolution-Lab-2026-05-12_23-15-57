// visionReview — A LOCAL MODEL LOOKS AT EACH FRAME; A HUMAN CONFIRMS WHAT IT FLAGS (quality pass 8, plan #57).
//
// Plan #57: "The free local model on the Mac Mini [gemma4:12b] describes and flags frames against the Vision pass/fail bar,
// with a human check on anything it flags." This is the prompt for each bar, the request for a local Ollama server, the
// parse of its answer, and the review file. scripts/qa/vision-review.mts does the files and the HTTP.
//
// LOCAL ONLY. The endpoint must be this machine (localhost, 127.0.0.1, ::1): frames of an unreleased game are not sent
// anywhere else, and `assertLocalEndpoint` refuses any other host before a byte is read. Nothing in the app imports this;
// it runs only when someone runs the script by hand.
//
// The model's word is never the verdict. A 'pass' from it clears nothing by itself; a 'fail', an 'unsure' or an answer that
// does not parse is a FLAG, and every flag carries an empty `human` field for a person to fill in.
//
// Pure: strings in, strings out. The client is passed in (a fake in the tests).

export const DEFAULT_VISION_MODEL = 'gemma4:12b';
export const DEFAULT_OLLAMA_URL = 'http://127.0.0.1:11434';

export interface VisionBar { id: string; item: number; title: string; passWhen: string; failWhen: string }

/**
 * The plan's look checks, as transcribed in docs/QUALITY-PLAN-ITEMS.md (Phase 5). Bars A, B and C are the plan's named
 * Vision bars; `ground` is item #26's proof, which the plan does not letter. assumption: the plan's own prompt wording
 * for the model was not in the transcription, so the pass/fail sentences below are each item's proof sentence, split in two.
 */
export const VISION_BARS: readonly VisionBar[] = [
  { id: 'A', item: 25, title: 'One clear key light',
    passWhen: 'the shadows and the highlights show one clear light direction',
    failWhen: 'the lighting is flat and even, or shadows point in different directions' },
  { id: 'B', item: 27, title: 'Cohesive sky and distance',
    passWhen: 'the sky, the horizon and the background foliage are drawn in one stylized style',
    failWhen: 'there is a photo backdrop behind stylized geometry, a blank wall, or a blocky placeholder tree in clear view' },
  { id: 'C', item: 28, title: 'Floor and court materials',
    passWhen: 'the floor shows detail at a realistic scale and is not blurry, and lines and signs are crisp',
    failWhen: 'a surface, a line or a sign is stretched, blurry or garbled' },
  { id: 'ground', item: 26, title: 'Grounded contact shadows',
    passWhen: 'every character and every prop on the ground has a shadow under it, touching it',
    failWhen: 'a character or a prop looks like it floats above the ground' },
];

export const visionBar = (id: string): VisionBar => {
  const b = VISION_BARS.find((x) => x.id === id);
  if (!b) throw new Error(`visionReview: no bar "${id}" (have ${VISION_BARS.map((x) => x.id).join(', ')})`);
  return b;
};

/** Pure: the prompt for one frame and one bar. The frame's file name is NOT in it (a name like "after" would lead the model). */
export function buildPrompt(bar: VisionBar): string {
  return [
    'You are checking one screenshot of a stylized 3D sports game against one rule. Judge only what you can see.',
    `Rule "${bar.title}".`,
    `PASS when ${bar.passWhen}.`,
    `FAIL when ${bar.failWhen}.`,
    'If the screenshot does not show enough to judge the rule (a menu, a loading card, a black frame), answer "unsure".',
    'First describe in one sentence what the screenshot shows. Then give your verdict.',
    'Answer with JSON only, in exactly this shape:',
    '{"describe": "<one sentence>", "verdict": "pass" | "fail" | "unsure", "reason": "<one short sentence>"}',
  ].join('\n');
}

export interface OllamaRequest { model: string; prompt: string; images: string[]; stream: false; format: 'json'; options: { temperature: number; seed: number } }

/** Pure: the body of POST <endpoint>/api/generate. Temperature 0 and a fixed seed: the same frame gets the same answer. */
export function buildRequest(bar: VisionBar, imageBase64: string, model = DEFAULT_VISION_MODEL): OllamaRequest {
  if (!imageBase64) throw new Error('visionReview: an empty image');
  return { model, prompt: buildPrompt(bar), images: [imageBase64], stream: false, format: 'json', options: { temperature: 0, seed: 7 } };
}

/** Pure: refuse any endpoint that is not this machine. Returns the generate URL. */
export function assertLocalEndpoint(endpoint: string): string {
  let u: URL;
  try { u = new URL(endpoint); } catch { throw new Error(`visionReview: "${endpoint}" is not a URL`); }
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error(`visionReview: ${u.protocol} is not http`);
  if (host !== 'localhost' && host !== '127.0.0.1' && host !== '::1') {
    throw new Error(`visionReview: the model must run on this machine (localhost, 127.0.0.1 or ::1), not "${u.hostname}": frames are not sent off the box`);
  }
  if (u.username || u.password) throw new Error('visionReview: no credentials in the endpoint URL');
  return `${u.protocol}//${u.host}/api/generate`;
}

export type ModelVerdict = 'pass' | 'fail' | 'unsure';
export interface ParsedAnswer { verdict: ModelVerdict; describe: string; reason: string; parsed: boolean }

/**
 * Pure: the model's text → an answer. Anything that is not clean JSON with a known verdict is `unsure` with parsed:false
 * (so it is flagged): a model that rambles is not a model that passed the frame.
 */
export function parseAnswer(text: string): ParsedAnswer {
  const bad = (why: string): ParsedAnswer => ({ verdict: 'unsure', describe: '', reason: why, parsed: false });
  if (typeof text !== 'string' || !text.trim()) return bad('empty answer');
  const start = text.indexOf('{'), end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return bad('no JSON in the answer');
  let o: unknown;
  try { o = JSON.parse(text.slice(start, end + 1)); } catch { return bad('the answer is not valid JSON'); }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return bad('the answer is not a JSON object');
  const r = o as Record<string, unknown>;
  const v = typeof r.verdict === 'string' ? r.verdict.trim().toLowerCase() : '';
  if (v !== 'pass' && v !== 'fail' && v !== 'unsure') return bad(`unknown verdict ${JSON.stringify(r.verdict)}`);
  const str = (x: unknown) => (typeof x === 'string' ? x.trim().slice(0, 400) : '');
  return { verdict: v, describe: str(r.describe), reason: str(r.reason), parsed: true };
}

export interface FrameCheck {
  file: string;
  bar: string;
  verdict: ModelVerdict;
  describe: string;
  reason: string;
  /** True for 'fail', 'unsure', an unparsed answer and a request that threw: a person looks at it. */
  flagged: boolean;
  error?: string;
  /** For the person: 'agree' | 'disagree' and a note. Empty until they fill it in. */
  human: string;
}

/** The one thing the script provides: send a request, get the model's text back. */
export type VisionClient = (req: OllamaRequest) => Promise<string>;

/** Pure given the client: one frame against one bar. A thrown request is a flag, never a pass and never a crash. */
export async function checkFrame(client: VisionClient, file: string, imageBase64: string, bar: VisionBar, model = DEFAULT_VISION_MODEL): Promise<FrameCheck> {
  try {
    const a = parseAnswer(await client(buildRequest(bar, imageBase64, model)));
    return { file, bar: bar.id, verdict: a.verdict, describe: a.describe, reason: a.reason, flagged: a.verdict !== 'pass' || !a.parsed, human: '' };
  } catch (e) {
    return { file, bar: bar.id, verdict: 'unsure', describe: '', reason: 'the request failed', flagged: true, error: String((e as Error)?.message ?? e), human: '' };
  }
}

export interface VisionReview {
  version: 1;
  model: string;
  endpoint: string;
  createdAt: string;
  frames: number;
  checks: FrameCheck[];
  flagged: number;
  /** Always 'needs-human' while a flag has an empty `human` field; 'model-clear' when the model flagged nothing.
   *  Neither is the plan's proof: the proof is the human's confirmation written into this file. */
  state: 'needs-human' | 'model-clear';
}

export function buildReview(checks: readonly FrameCheck[], model: string, endpoint: string, createdAt: string): VisionReview {
  const flagged = checks.filter((c) => c.flagged).length;
  return {
    version: 1, model, endpoint, createdAt,
    frames: new Set(checks.map((c) => c.file)).size,
    checks: [...checks], flagged, state: flagged ? 'needs-human' : 'model-clear',
  };
}

/** Pure: the review as a page a person can read top to bottom: the flags first, each with a line to fill in. */
export function reviewMarkdown(r: VisionReview): string {
  const lines = [
    `# Local visual review (${r.model})`,
    '',
    `${r.createdAt} · ${r.frames} frames · ${r.checks.length} checks · ${r.flagged} flagged`,
    '',
    'The model only points. A person confirms every flag below: write "agree" or "disagree" and a few words after `human:`.',
    '',
    `## Flagged (${r.flagged})`,
    '',
  ];
  const flags = r.checks.filter((c) => c.flagged);
  if (!flags.length) lines.push('None.', '');
  for (const c of flags) {
    lines.push(`- **${c.file}** · bar ${c.bar} · model says ${c.verdict}${c.error ? ` · error: ${c.error}` : ''}`);
    if (c.describe) lines.push(`  - sees: ${c.describe}`);
    if (c.reason) lines.push(`  - why: ${c.reason}`);
    lines.push(`  - human: ${c.human}`);
  }
  lines.push('', `## Passed by the model (${r.checks.length - r.flagged})`, '');
  for (const c of r.checks.filter((x) => !x.flagged)) lines.push(`- ${c.file} · bar ${c.bar}${c.reason ? ` · ${c.reason}` : ''}`);
  return lines.join('\n') + '\n';
}
