// The booth's PRODUCTION SCRIPT (lane/hoops-sound, 2026-12-08): every play-by-play line as a row of the voice-service script
// (tools/voice/README.md), so the owner renders them with the provider voice chosen for THE BOOTH (tools/voice/PERSONAS.md) and
// imports them with `npx tsx tools/voice/import-voices.mts <folder> --script tools/voice/script-pbp`. A take lands in
// public/audio/voice/v1/booth/pbp.json under the line's id and plays in the game with no code change.
//
// The file is tools/voice/script-pbp/booth.csv, written from this module by tools/voice/pbp-script.mts; pbpScript.test.ts holds the
// file to it, so a line edited in pbpLines.ts without a new script fails the suite. Pure.
import { scriptToCsv, targetOf, fileIdOf, type ScriptRow } from '../voice/voiceScript';
import { allPbpLines, pbpEventSpec } from './pbpLines';
import { BOOTH_CAST, BOOTH_GROUP, BOOTH_NAME } from './boothIds';

export const PBP_SCRIPT_PATH = 'tools/voice/script-pbp/booth.csv';

const DELIVERY_PLAY = 'broadcast play-by-play, quick and clean, on top of the action; over in a beat';
const DELIVERY_CONTEXT = 'broadcast play-by-play, the story of the game; clear, warm, a notch above conversational';
const DELIVERY_RESULT = 'broadcast play-by-play, the result: a real lift on a win, measured on a loss; never shouted';

/** The seconds a take may run: a brisk read (about 2.8 words a second) plus a breath. */
export const maxSecFor = (words: number): number => Math.round((words / 2.8 + 0.6) * 10) / 10;

export function pbpScriptRows(): ScriptRow[] {
  return allPbpLines().map((l) => {
    const spec = pbpEventSpec(l.event)!;
    const words = l.text.split(/\s+/).filter((w) => /[a-z]/i.test(w)).length;
    const result = /^(final|cup\.(champion|advance|out)|three\.(champion|out))/.test(l.event);
    return {
      id: fileIdOf(BOOTH_CAST, l.id),
      voice: BOOTH_CAST,
      persona: BOOTH_NAME,
      mode: l.event.startsWith('three.') ? '3-Point' : l.event.startsWith('cup.') ? 'Last Form Standing' : '1v1, 3v3',
      moment: `pbp.${l.event}`,
      tags: [`side:${l.side}`],
      // P1: a context call, shown as a caption today; P2: a play call, unheard until it is rendered
      priority: spec.context ? 'P1' : 'P2',
      text: l.text,
      delivery: `${result ? DELIVERY_RESULT : spec.context ? DELIVERY_CONTEXT : DELIVERY_PLAY}; ${spec.say}`,
      maxSec: maxSecFor(words),
      target: targetOf(BOOTH_CAST, BOOTH_GROUP, l.id),
      source: 'lib/babylon/audio/pbp/pbpLines.ts',
    };
  });
}

export const pbpScriptCsv = (): string => scriptToCsv(pbpScriptRows());
