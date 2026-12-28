// bodyFiles — DID A PHONE GET THE PHONE-SIZE CHARACTER FILES? (quality pass 8, plan #54; docs/QA-GATE-RUNBOOK.md)
//
// Plan #54's proof: "the network log on a phone viewport loads the mobile file, and the desktop loads the full file."
// scripts/qa/network-check.mts opens a mode at both sizes and lists the .glb requests; this judges the list.
//
// The bodies that have a phone file come from the game's own table (heroBody.ts PLAYER_BODY_FILES) and heroPhoneFile.ts: only the
// files that own a body may name its file (playerBody.test.ts holds that), so none is named here.
//
// Pure: a list of requested paths in, a verdict out.

import { PLAYER_BODY_FILES } from '@/lib/babylon/core/heroBody';
import { FORGE_HERO_FULL_URL, FORGE_HERO_PHONE_URL } from '@/lib/babylon/core/heroPhoneFile';

export interface BodyFilePair { full: string; phone: string[]; /** who wears it */ who: string }

export const BODY_FILE_PAIRS: readonly BodyFilePair[] = [
  ...PLAYER_BODY_FILES,
  { who: 'the forge hero (only with perf.heroPhoneFile on)', full: FORGE_HERO_FULL_URL, phone: [FORGE_HERO_PHONE_URL] },
];

/** Pure: a request URL → its path ('/models/x.glb'), query and host dropped. */
export function pathOf(url: string): string {
  try { return new URL(url, 'http://x').pathname; } catch { return url.split('?')[0]; }
}

export interface BodyFileVerdict {
  /** 'unproven': no player body file was requested at all (the mode never spawned one, or the page never reached play). */
  verdict: 'pass' | 'fail' | 'unproven';
  why: string;
  /** Every .glb the page asked for, as paths. */
  glb: string[];
  fullBodies: string[];
  phoneBodies: string[];
}

/**
 * Pure: the requests of one page load against the rule.
 *   phone    no body that has a phone file was fetched as its full file, and at least one body file was fetched.
 *            (A body's LOD file, perf.autoLod, is neither: it is smaller still, and is listed in `glb`.)
 *   desktop  no phone file was fetched, and at least one full body file was.
 * `forgeHeroOn`: perf.heroPhoneFile for this run; off (the default) a phone fetching the forge hero's full file is as shipped.
 */
export function judgeBodyFiles(requests: readonly string[], size: 'phone' | 'desktop', forgeHeroOn = false, pairs: readonly BodyFilePair[] = BODY_FILE_PAIRS): BodyFileVerdict {
  const glb = [...new Set(requests.map(pathOf).filter((p) => p.endsWith('.glb')))].sort();
  const fullBodies = glb.filter((p) => pairs.some((b) => b.full === p));
  const phoneBodies = glb.filter((p) => pairs.some((b) => b.phone.includes(p)));
  const base = { glb, fullBodies, phoneBodies };
  if (size === 'phone') {
    const wrong = fullBodies.filter((p) => forgeHeroOn || p !== FORGE_HERO_FULL_URL);
    if (wrong.length) return { verdict: 'fail', why: `a phone fetched the full file: ${wrong.join(', ')}`, ...base };
    if (!phoneBodies.length) return { verdict: 'unproven', why: 'no phone body file was requested (did the mode reach play and spawn the player?)', ...base };
    return { verdict: 'pass', why: `phone files: ${phoneBodies.join(', ')}`, ...base };
  }
  if (phoneBodies.length) return { verdict: 'fail', why: `a desktop fetched a phone file: ${phoneBodies.join(', ')}`, ...base };
  if (!fullBodies.length) return { verdict: 'unproven', why: 'no full body file was requested (did the mode reach play and spawn the player?)', ...base };
  return { verdict: 'pass', why: `full files: ${fullBodies.join(', ')}`, ...base };
}
