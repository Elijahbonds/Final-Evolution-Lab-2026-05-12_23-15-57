// hideFiles — which body files carry baked hide bits, and the JSON surgery the bake and its guard share (lane/perf-carry; hide-bake.ts,
// scripts/kit-hide-tests.ts). No Babylon here: the guard reads files only.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(__dirname, '../../..');

/** The files the bake covers: what a spawn loads with perf.autoLod off (the default): the kit bodies (desktop, phone, phone KTX2) and
 *  every forge rival. LOD files are not baked (they load only with perf.autoLod on, and fall back to the runtime mask). */
export function kitHideFiles(): string[] {
  const kit = ['male', 'female'].flatMap((s) => [`public/models/candidates/fel-kit-${s}.glb`, `public/models/candidates/fel-kit-${s}.mobile.glb`, `public/models/candidates/fel-kit-${s}.mobile-ktx2.glb`]);
  const lods = JSON.parse(readFileSync(resolve(ROOT, 'lib/babylon/config/bodyLods.json'), 'utf8')).bodies as Record<string, unknown>;
  return [...kit, ...Object.keys(lods).filter((u) => u.startsWith('/models/rivals/')).map((u) => `public${u}`)];
}

/** The node index of the body's skin mesh (`Body`). */
export function bodyNode(json: { nodes: { name?: string; mesh?: number }[] }): number {
  const i = json.nodes.findIndex((n) => n.name === 'Body' && n.mesh != null);
  if (i < 0) throw new Error('no Body node');
  return i;
}

/** The [start, end) of the k-th object in the top-level `nodes` array of a glTF JSON text (strings and escapes respected). */
function nodeSpan(text: string, k: number): [number, number] {
  let depth = 0, inStr = false, at = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue; }
    if (c === '"') { if (depth === 1 && text.startsWith('"nodes"', i)) { at = text.indexOf('[', i); break; } inStr = true; continue; }
    if (c === '{' || c === '[') depth++; else if (c === '}' || c === ']') depth--;
  }
  if (at < 0) throw new Error('no nodes array');
  let n = -1, start = -1; depth = 0; inStr = false;
  for (let i = at + 1; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue; }
    if (c === '"') { inStr = true; continue; }
    if (c === '{' || c === '[') { if (depth === 0 && c === '{') { n++; if (n === k) start = i; } depth++; }
    else if (c === '}' || c === ']') { if (depth === 0) break; depth--; if (depth === 0 && n === k && start >= 0) return [start, i + 1]; }
  }
  throw new Error(`no node ${k}`);
}
const HIDE_OPEN = ',"extras":{"felHide":';

/** The file's JSON text without any felHide (the pre-bake text: byte for byte the text before the bake, which only ever appended
 *  `,"extras":{"felHide":…}` to the Body node — never a re-serialisation, so a source's number spelling such as `0.0` stays), and the
 *  parsed JSON. */
export function preBakeJson(jsonText: string): { text: string; json: { nodes: { name?: string; mesh?: number; extras?: Record<string, unknown> }[] } } {
  let json = JSON.parse(jsonText);
  const k = bodyNode(json);
  if (json.nodes[k].extras?.felHide) {
    const [a, b] = nodeSpan(jsonText, k), node = jsonText.slice(a, b), at = node.indexOf(HIDE_OPEN);
    if (at < 0 || !node.endsWith('}}')) throw new Error('felHide is not where the bake puts it');
    jsonText = jsonText.slice(0, a) + node.slice(0, at) + '}' + jsonText.slice(b);
    json = JSON.parse(jsonText);
    if (json.nodes[k].extras?.felHide) throw new Error('felHide left behind');
  }
  return { text: jsonText, json };
}

/** The pre-bake JSON text with the Body node's `extras.felHide` appended (the node must have no extras of its own). */
export function withFelHideText(preText: string, data: unknown): string {
  const json = JSON.parse(preText);
  const k = bodyNode(json);
  if (json.nodes[k].extras) throw new Error('the Body node already has extras (the bake only appends its own)');
  const [, b] = nodeSpan(preText, k);
  const out = preText.slice(0, b - 1) + HIDE_OPEN + JSON.stringify(data) + '}' + preText.slice(b - 1);
  if (JSON.stringify(JSON.parse(out).nodes[k].extras.felHide) !== JSON.stringify(data)) throw new Error('felHide did not land');
  return out;
}
