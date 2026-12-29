// NEXUS ⇄ HUB: the agent-facing instructions are pinned. The Hub (a separate repository) carries a copy of this text and pins the
// SAME sha256 in its own test (fel-agent-hub test/hub-nexus-skill.test.ts). So: change a vocabulary, a target or a limit here and
// this file goes red until the snapshot and the hash are regenerated (`npx tsx scripts/nexus-hub-skill.mts --snapshot`), which is
// the reminder to regenerate the Hub's file too (`--hub-file`, checked with `--check <path>`).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { aiVenueSystem } from './aiEdits';
import { aiModeSystem } from './aiModeEdits';
import { aiCatalog as catalog } from './catalog';   // lane/homes-cities: what the AI and the Hub are given (buildings are placed by hand only)
import { HUB_LIMITS, parseHubRequest, reviewHubRequest } from './hubRequest';
import { HUB_SKILL_AGENTS, hubSkillFile, hubSkillText, hubTargetLines } from './hubSkill';
import { RULE_KINDS } from './modeRules';
import { NODE_KINDS } from './scripts';

/** The hash both repositories pin. Regenerate with `npx tsx scripts/nexus-hub-skill.mts --sha` after `--snapshot`. */
export const HUB_SKILL_SHA256 = '32aa89ce5d744983de520087fb5112c87fc58125ad0bdab18bad61fc64f36c25';

const text = hubSkillText();

describe('hubSkillText', () => {
  it('is the checked-in snapshot, byte for byte, and its sha256 is the one the Hub pins', () => {
    expect(text).toBe(readFileSync(join(__dirname, 'hubSkill.snapshot.txt'), 'utf8'));
    expect(createHash('sha256').update(text, 'utf8').digest('hex')).toBe(HUB_SKILL_SHA256);
  });
  it('carries both vocabularies EXACTLY as CELL is given them (minus CELL’s own first line)', () => {
    const venue = aiVenueSystem().split('\n'), mode = aiModeSystem().split('\n');
    expect(venue[0]).toMatch(/^You are CELL inside Nexus Studio\. You dress a sports venue by answering with JSON ONLY/);
    expect(mode[0]).toMatch(/^You are CELL inside Nexus Studio\. You draft a TARGET ATTACK game mode by answering with JSON ONLY/);
    expect(text).toContain(venue.slice(1).join('\n'));
    expect(text).toContain(mode.slice(1).join('\n'));
    expect(text).not.toContain('You are CELL');
    for (const c of catalog()) expect(text, c.id).toContain(c.id);
    for (const k of [...NODE_KINDS, ...RULE_KINDS]) expect(text, k).toContain(`${k}(`);
  });
  it('says the envelope, the four venue targets and the one archetype, the limits, and what a request cannot do', () => {
    expect(text).toContain('exactly ONE fenced json block holding ONE request');
    expect(text).toContain('"target" is one of the four venues that exist today: tiebreak, football, volleyball, derby.');
    expect(text).toContain('"target" is "targetAttack": the one game archetype that exists today.');
    expect(text).toContain('You cannot publish, approve, deploy or switch anything on, and a request cannot either.');
    expect(text).toContain('Elijah pastes your reply into Nexus Studio (AI builder, "Paste from Hub"), reads the review, applies it as one undo step and previews it.');
    expect(text).toContain('Story names and words (characters, places, chapters, dialogue) are owner-approved only. Never invent them');
    expect(text).toContain('The hub cuts a reply at 4,000 characters');
    expect(text).toContain('split a large ask into several requests');
    expect(text).toContain('Limits per request: 40 edits. Venue: 80 placed objects, 4 scripts, 6 stamps. Game: 16 targets, 4 rules.');
    expect(text).toContain('Not covered yet, so say so instead of guessing: basketball courts, monsters and creatures, story chapters');
    expect(HUB_LIMITS.reply).toBe(4000);
    expect(hubTargetLines()).toHaveLength(4);
    expect(hubTargetLines()[2]).toBe(' "volleyball" (Volleyball): the player stands at [0,7.7] and plays toward [0,-7.7]; the play camera is at [0,10.8] looking toward −z; keep the playing area clear: [-7.5,-12] [7.5,-12] [7.5,12] [-7.5,12].');
  });
  it('its own example is a request the Studio reads and applies whole', () => {
    const p = parseHubRequest(text);   // the instructions hold exactly one fenced json block: the example envelope
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.issues).toEqual([]);
    const r = reviewHubRequest(p.request);
    expect(r.ok).toBe(true);
    expect(r.issues).toEqual([]);
    expect(r.applied).toEqual(['Venue: mood nightGame']);
  });
  it('is fixed text a prompt can carry: no link, no secret-shaped text, nothing that fakes the hub’s data blocks, and a known size', () => {
    expect(text).not.toMatch(/https?:\/\/|<<<|>>>|FEL-HUB-|\$\{|reply_token|password|api[_ ]?key/i);
    expect(text.match(/```/g)).toHaveLength(2);                    // the one example fence, opened and closed
    expect(text.length).toBeGreaterThan(8_000);
    expect(text.length).toBeLessThan(13_000);                      // about 3k tokens: said in docs/NEXUS-HUB.md as the prompt cost
    expect(HUB_SKILL_AGENTS).toEqual(['lead', 'gameplay', 'art-3d', 'qa']);
  });
  it('the Hub’s file is generated: the text, its hash and the agents, and nothing else', () => {
    const f = hubSkillFile(HUB_SKILL_SHA256);
    expect(f).toContain(`export const NEXUS_SKILL_SHA256 = '${HUB_SKILL_SHA256}';`);
    expect(f).toContain('export const NEXUS_SKILL_AGENTS: readonly string[] = Object.freeze(["lead","gameplay","art-3d","qa"]);');
    const m = /export const NEXUS_SKILL_TEXT: string = (\[[\s\S]*\])\.join\('\\n'\);\n$/.exec(f);
    expect(m && (JSON.parse(m[1]) as string[]).join('\n')).toBe(text);
    expect(f.replace(/^\/\/.*$/gm, '')).not.toMatch(/\bimport\b|\brequire\(|fetch\(|process\.|Deno\./);
  });
});
