// NEXUS ⇄ HUB (docs/NEXUS-HUB.md): the agent-facing instructions, printed — so the Hub's copy can be regenerated and compared.
//
//   npx tsx scripts/nexus-hub-skill.mts                 the instructions, as the agents read them
//   npx tsx scripts/nexus-hub-skill.mts --sha           their sha256 (both repositories pin it)
//   npx tsx scripts/nexus-hub-skill.mts --hub-file      the Hub's file, whole (fel-agent-hub supabase/functions/_shared/nexusskill.ts)
//   npx tsx scripts/nexus-hub-skill.mts --snapshot      rewrite lib/nexus-studio/hubSkill.snapshot.txt (after a vocabulary change)
//   npx tsx scripts/nexus-hub-skill.mts --check <path>  exit 1 unless <path> (the Hub's nexusskill.ts) is exactly --hub-file
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const mod = (await import('../lib/nexus-studio/hubSkill.ts')) as unknown as { default?: typeof import('../lib/nexus-studio/hubSkill') } & typeof import('../lib/nexus-studio/hubSkill');
const { hubSkillText, hubSkillFile } = mod.default ?? mod;

const text = hubSkillText();
const sha = createHash('sha256').update(text, 'utf8').digest('hex');
const [flag, arg] = process.argv.slice(2);
if (!flag) console.log(text);
else if (flag === '--sha') console.log(sha);
else if (flag === '--hub-file') process.stdout.write(hubSkillFile(sha));
else if (flag === '--snapshot') {
  const p = fileURLToPath(new URL('../lib/nexus-studio/hubSkill.snapshot.txt', import.meta.url));
  writeFileSync(p, text);
  console.log(`wrote ${p}\nsha256 ${sha}\n(${text.length} characters) — now update HUB_SKILL_SHA256 in hubSkill.test.ts and regenerate the Hub's file (--hub-file).`);
} else if (flag === '--check' && arg) {
  let theirs = '';
  try { theirs = readFileSync(arg, 'utf8'); } catch { console.error(`could not read ${arg}`); process.exit(2); }
  if (theirs === hubSkillFile(sha)) console.log(`in step: ${arg} is the game's text (sha256 ${sha})`);
  else { console.error(`DRIFT: ${arg} is not what the game generates (sha256 ${sha}). Regenerate it with --hub-file.`); process.exit(1); }
} else { console.error('usage: npx tsx scripts/nexus-hub-skill.mts [--sha | --hub-file | --snapshot | --check <path>]'); process.exit(2); }
