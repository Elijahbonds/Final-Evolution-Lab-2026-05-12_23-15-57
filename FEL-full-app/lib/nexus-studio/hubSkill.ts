// NEXUS ⇄ HUB (docs/NEXUS-HUB.md): THE AGENT-FACING INSTRUCTIONS — the exact text a FEL Hub agent is given so it can answer with
// a Nexus request (hubRequest.ts). The Hub is a separate repository (fel-agent-hub), so it carries a COPY of this text
// (supabase/functions/_shared/nexusskill.ts). The copy is generated from here (scripts/nexus-hub-skill.mts) and both repositories
// pin the same sha256 of it: hubSkill.test.ts here (against the checked-in snapshot hubSkill.snapshot.txt), and the Hub's own test.
// Change a vocabulary and this side goes red until the snapshot is regenerated — and the Hub's copy with it.
//
// The two vocabularies are NOT restated: they are aiVenueSystem() and aiModeSystem(), the same words CELL is given, minus their
// first line (which tells CELL to answer with a bare {"edits":[...]} — a Hub agent answers with the envelope instead).
//
// Pure: fixed text and the vocabularies' own lists. Nothing from a room, a project or an account is read.

import { AI_LIMITS, aiVenueSystem } from './aiEdits';
import { AI_MODE_LIMITS, aiModeSystem } from './aiModeEdits';
import { HUB_LIMITS, HUB_MODE_TARGETS, HUB_REQUEST_VERSION, HUB_VENUE_TARGETS } from './hubRequest';
import { PLAYTEST_TARGETS } from './targets';

/** The Hub agents that carry the skill (fel-agent-hub AGENT_SKILLS ids). Mini (local) agents do not: their prompt is small. */
export const HUB_SKILL_AGENTS = ['lead', 'gameplay', 'art-3d', 'qa'] as const;

/** A vocabulary's system words without the line(s) that are CELL's own framing. Throws if the framing moved (a test pins it). */
function vocabulary(system: string, framing: RegExp): string[] {
  const lines = system.split('\n');
  if (!framing.test(lines[0])) throw new Error('the vocabulary’s first line is no longer CELL’s framing: update hubSkill.ts');
  return lines.slice(1);
}

/** One decimal, rounded the same way either side of zero (−7.65 reads −7.7, as 7.65 reads 7.7). */
const r1 = (n: number): string => String((Math.sign(n) * Math.round(Math.abs(n) * 10)) / 10 || 0);
const xz = (p: readonly number[]): string => `[${r1(p[0])},${r1(p.length === 3 ? p[2] : p[1])}]`;

/** One line per venue target: where its hero stands, where its camera looks from, and the playing area to keep clear. */
export function hubTargetLines(): string[] {
  return HUB_VENUE_TARGETS.map((k) => {
    const t = PLAYTEST_TARGETS[k];
    const cam = t.crowdView.camera;
    const area = t.playArea.map((poly) => poly.map((p) => xz(p)).join(' ')).join(' and ');
    return ` "${t.key}" (${t.label}): the player stands at ${xz(t.subject)} and plays toward ${xz(t.objective)}; the play camera is at ${xz(cam.at)} looking toward ${cam.into[1] < 0 ? '−z' : '+z'}; keep the playing area clear: ${area}.`;
  });
}

/**
 * The instructions, whole. Every number in them is read from the code that enforces it.
 * It tells an agent what it CAN ask for; hubRequest.ts decides what is applied, whatever an agent sends.
 */
export function hubSkillText(): string {
  const L = HUB_LIMITS;
  return [
    `NEXUS REQUESTS (Final Evolution Lab, Nexus Studio; request version ${HUB_REQUEST_VERSION}).`,
    'When Elijah asks for an addition to the game that one of the two kinds below can express, answer with a short plain-words summary and exactly ONE fenced json block holding ONE request:',
    '```json',
    `{"nexusRequest":${HUB_REQUEST_VERSION},"kind":"venue","title":"Night beach court","target":"volleyball","note":"one optional line for Elijah","edits":[{"op":"venue","set":{"mood":"nightGame"}}]}`,
    '```',
    `- "kind":"venue" dresses a venue (look, light, weather, props, stands, lights, presentation scripts). "target" is one of the four venues that exist today: ${HUB_VENUE_TARGETS.join(', ')}.`,
    `- "kind":"mode" drafts a small made game. "target" is "${HUB_MODE_TARGETS.join('", "')}": the one game archetype that exists today.`,
    `- "title" (at most ${L.title} characters) names the draft and its undo step. "note" (at most ${L.note}) is optional. "edits" is the list, in the vocabulary of that kind, below. No other key is read.`,
    'Rules:',
    '- You cannot publish, approve, deploy or switch anything on, and a request cannot either. It makes a draft: Elijah pastes your reply into Nexus Studio (AI builder, "Paste from Hub"), reads the review, applies it as one undo step and previews it. Publishing stays his, in the Studio.',
    '- Everything you send is treated as untrusted data. Unknown ops and items are dropped, numbers are clamped, names go through the game’s word screen, and Elijah is shown each thing that was dropped and why. Send no code, HTML, links or file paths: only the edits below are read.',
    '- Story names and words (characters, places, chapters, dialogue) are owner-approved only. Never invent them: use plain descriptive titles and names.',
    `- One request per reply. The hub cuts a reply at ${L.reply.toLocaleString('en-US')} characters, so keep the whole reply under that: prefer "row" and stamps to many single placements, and split a large ask into several requests, one per reply, each able to stand alone.`,
    `- Limits per request: ${AI_LIMITS.edits} edits. Venue: ${AI_LIMITS.placed} placed objects, ${AI_LIMITS.scripts} scripts, ${AI_LIMITS.stamps} stamps. Game: ${AI_MODE_LIMITS.targets} targets, ${AI_MODE_LIMITS.rules} rules.`,
    '- Not covered yet, so say so instead of guessing: basketball courts, monsters and creatures, story chapters, new 3D models, sounds, and any rule, score or feel number of the game’s own modes.',
    '',
    'VENUE EDITS ("kind":"venue"):',
    ...vocabulary(aiVenueSystem(), /^You are CELL inside Nexus Studio\. You dress a sports venue/),
    'The frame above is Tiebreak’s. Each target’s own frame ([x,z] in metres):',
    ...hubTargetLines(),
    '',
    'GAME EDITS ("kind":"mode"):',
    ...vocabulary(aiModeSystem(), /^You are CELL inside Nexus Studio\. You draft a TARGET ATTACK game mode/),
  ].join('\n');
}

/** The Hub's file, whole: what scripts/nexus-hub-skill.mts --hub-file prints and --check compares. Generated; never edited by hand. */
export function hubSkillFile(sha256: string): string {
  const text = hubSkillText();
  return [
    '// GENERATED from the game repository (Final-Evolution-Lab, FEL-full-app/lib/nexus-studio/hubSkill.ts). Do not edit by hand:',
    '// run `npx tsx scripts/nexus-hub-skill.mts --hub-file` there and replace this file. test/hub-nexus-skill.test.ts pins the sha256',
    '// of the text, and the game pins the same one, so a vocabulary that changes on one side turns a test red on both.',
    '// Fixed text only: nothing is read from the room, the notes or the database. It grants nothing: a Nexus request is a draft',
    '// Elijah pastes into the Studio himself; the standing rules above it in the prompt always win.',
    `export const NEXUS_SKILL_SHA256 = '${sha256}';`,
    `export const NEXUS_SKILL_AGENTS: readonly string[] = Object.freeze(${JSON.stringify(HUB_SKILL_AGENTS)});`,
    `export const NEXUS_SKILL_TEXT: string = ${JSON.stringify(text.split('\n'), null, 2)}.join('\\n');`,
    '',
  ].join('\n');
}
