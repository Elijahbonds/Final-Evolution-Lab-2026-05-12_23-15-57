// owner 2026-12-03 22:39 UTC (card v14): the story's names, applied. Every place a player reads one of them takes it from names.ts;
// every id and save key is unchanged; the guards that said "must stay [PLACEHOLDER]" now accept the owner's names and still refuse
// a name nobody picked (the mutation checks below). docs/STORY-PROPOSALS-2026-12.md §1 holds the options the owner picked from.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SPECIES } from '@/lib/babylon/core/EvolutionGarden';
import { PLACE_CARDS } from '@/lib/ui/placeLoading';
import { storyGateSpot, STORY_SPOT_ID } from '@/lib/adventure/venice/storyDoor';
import { STARTER_SPELLS, validateSpells } from '../magic/spells';
import { MONSTERS, validateMonsterDef } from '../combat/monsters/defs';
import { PLACEHOLDER_BOSS, validateBossDef } from '../combat/bosses/defs';
import { LOOT } from '../br/loot';
import { buildHub } from '../world/hub/hub';
import { buildWorld1 } from '../world/ch1/world1';
import { CH1_BOSS, CHAMPION, WISP } from '../world/ch1/bestiary';
import { buildStoryMap, validateStoryMap } from '../world/story/storyMap';
import { STORY_INDEX, chapterById } from './data';
import { creatureChoices } from './party';
import { CH2_NAMES, OWNER_CARDS, OWNER_CARD_2026_12_25, OWNER_CARD_V14, SPECIES_NAMES, SPELL_NAMES, STORY_NAMES, isOwnerName, namedOrPlaceholder } from './names';
import { CH2_BESTIARY, CH2_BOSSES } from '../world/ch2/bestiary';
import { STORY_INDEX_CH2 } from './data';

describe('the owner\'s names (card v14), exactly as picked', () => {
  it('the story\'s names', () => {
    expect(STORY_NAMES).toEqual({
      mode: 'Open Run', hub: 'Crossroads Court', world1: 'Stonerise', world2: 'Stormside Courts', world3: 'The Lantern Gym',
      chapter1: 'Chapter 1 — Where You Go, I Go', guide: 'The Lamplighter', warden: 'The Stillwarden', midBoss: 'Stonebanner',
      boss: 'The Stillwarden', lightSpirits: 'Glints', lightSpirit: 'Glint', storyGate: 'The Lamplit Gate',
    });
    expect(OWNER_CARDS).toEqual([OWNER_CARD_V14, OWNER_CARD_2026_12_25]);
    expect([OWNER_CARD_V14, OWNER_CARD_2026_12_25]).toEqual(['owner 2026-12-03 (card v14)', 'owner 2026-12-25 (interview)']);
  });

  it('Chapter 2\'s names (owner 2026-12-25, the interview), exactly as picked, and where they show', () => {
    expect(CH2_NAMES).toEqual({
      chapter2: 'Chapter 2 — Play Through It', shadow: 'Greyside', mentor: 'The Timekeeper', friend: 'Dez',
      downpour: 'The Downpour', drizzle: 'Drizzle', gust: 'Gust', stormSkitter: 'Storm Skitter', lifted: 'The Lifted',
      callerFirst: 'Homework', callerHome: 'Your little brother needs picking up', callerStore: 'A shift at the store',   // the callers' words, given later the same day
    });
    for (const n of Object.values(CH2_NAMES)) expect(isOwnerName(n), n).toBe(true);
    expect(STORY_INDEX_CH2.cast).toMatchObject({ mentor: { name: 'The Timekeeper' }, shadow: { name: 'Greyside' }, friend: { name: 'Dez' } });
    expect(Object.fromEntries(Object.values(CH2_BESTIARY).map((d) => [d.id, d.name]))).toEqual({
      rim: '[PLACEHOLDER] Rim',   // the rim anchor was not asked about: it keeps its mark
      debris: 'Storm Skitter', drizzle: 'Drizzle', gust: 'Gust', downpour: 'The Downpour',
    });
    expect([CH2_BOSSES.shadow.id, CH2_BOSSES.shadow.name]).toEqual(['boss.shadow', 'Greyside']);
    for (const d of Object.values(CH2_BESTIARY)) expect(validateMonsterDef(d), d.id).toEqual([]);
    expect(validateBossDef(CH2_BOSSES.shadow)).toEqual([]);
    // a name nobody picked still fails, for Chapter 2's cast as for Chapter 1's
    expect(namedOrPlaceholder('Shadow Rival')).toBe(false);
    expect(namedOrPlaceholder('The Mentor')).toBe(false);
    expect(validateMonsterDef({ ...CH2_BESTIARY.downpour, name: 'Downpour' }).join('\n')).toMatch(/name must stay \[PLACEHOLDER\]/);
  });

  it('the partners and the court-word spells (STORY-PROPOSALS §1.11, §1.12 option 1)', () => {
    expect(SPECIES_NAMES).toEqual({ cinderpup: 'Hearthpup', strideraptor: 'Skipwing', gardenite: 'Mossbud' });
    expect(SPELL_NAMES).toEqual({
      'bolt.fire': 'Hot Hand', 'bolt.water': 'Splash', 'bolt.earth': 'Hard Screen', 'bolt.wind': 'Outlet', 'bolt.lightning': 'Snap Pass',
      'bolt.ice': 'Ice Water', 'bolt.light': 'Spotlight', 'bolt.shadow': 'No-Look', 'mind.telekinesis': 'Pick Up', 'mind.slowTime': 'Timeout',
      'mind.barrier': 'Hands Up', 'mind.foresight': 'Read the Floor', 'partner.surge': 'Give and Go', 'partner.burst': 'Alley-Oop',
    });
  });

  it('the standing lines: no "Hero", "Dark" or "Chaos" in any name, no bracket tag, nothing empty', () => {
    const all = [...Object.values(STORY_NAMES), ...Object.values(CH2_NAMES), ...Object.values(SPECIES_NAMES), ...Object.values(SPELL_NAMES)];
    for (const n of all) {
      expect(n, n).not.toMatch(/\b(hero|dark|chaos)\b/i);
      expect(n).not.toMatch(/\[|\]/);
      expect(n.trim()).toBe(n);
      expect(n.length).toBeGreaterThan(2);
    }
  });
});

describe('where the names show (display text only; the ids are unchanged)', () => {
  it('the hub, its three gates and World 1', () => {
    const hub = buildHub();
    expect(hub.id).toBe('hub');
    expect(hub.title).toBe('Crossroads Court');
    expect(hub.gates.map((g) => [g.id, g.label])).toEqual([['gate.w1', 'Stonerise'], ['gate.w2', 'Stormside Courts'], ['gate.w3', 'The Lantern Gym']]);
    const w1 = buildWorld1();
    expect([w1.id, w1.title]).toEqual(['w1', 'Stonerise']);
    expect(STORY_INDEX.hub).toEqual({ worldId: 'hub', title: 'Crossroads Court' });
  });

  it('Chapter 1\'s title, its speakers, its foes and its bosses', () => {
    expect(chapterById('ch01')!.title).toBe('Chapter 1 — Where You Go, I Go');
    expect(STORY_INDEX.chapters[0]).toMatchObject({ id: 'ch01', file: '01-first-gate', title: 'Chapter 1 — Where You Go, I Go' });
    expect(STORY_INDEX.cast.guide.name).toBe('The Lamplighter');
    expect(STORY_INDEX.cast.warden.name).toBe('The Stillwarden');
    expect([WISP.id, WISP.name]).toEqual(['wisp', 'Glint']);
    expect([CHAMPION.id, CHAMPION.name]).toEqual(['champion', 'Stonebanner']);
    expect([CH1_BOSS.id, CH1_BOSS.name]).toEqual(['boss.ch1', 'The Stillwarden']);
  });

  it('the spells on the HUD (ids unchanged, so a save\'s known spells still resolve)', () => {
    for (const s of STARTER_SPELLS) expect(s.name, s.id).toBe(SPELL_NAMES[s.id]);
    expect(STARTER_SPELLS.map((s) => s.id).sort()).toEqual(Object.keys(SPELL_NAMES).sort());
    expect(validateSpells(STARTER_SPELLS)).toEqual([]);
    // the Battle Royale's scrolls say the spell's name ("Scroll" itself is not named yet, so they keep their mark)
    expect(LOOT.find((l) => l.id === 'scroll.mind.slowTime')?.name).toBe('[PLACEHOLDER] Timeout Scroll');
    expect(LOOT.find((l) => l.id === 'scroll.bolt.fire')?.name).toBe('[PLACEHOLDER] Hot Hand Scroll');
  });

  it('the partner creatures: the picker and the Garden\'s species table', () => {
    expect(creatureChoices().map((c) => [c.speciesId, c.name])).toEqual([['cinderpup', 'Hearthpup'], ['strideraptor', 'Skipwing'], ['gardenite', 'Mossbud']]);
    for (const s of SPECIES) expect(s.label, s.id).toBe(SPECIES_NAMES[s.id]);
    expect(SPECIES.find((s) => s.id === 'cinderpup')!.stages).toEqual(['Pup', 'Ember Hound', 'Pyre Wolf']);   // the stages keep the Garden's labels
  });

  it('the mode\'s name on the page, the start screen and the loading card; the Venice gate\'s card', () => {
    expect(PLACE_CARDS.story.title).toBe('Open Run');
    const page = readFileSync('app/play/adventure/page.tsx', 'utf8');
    expect(page).toContain(`title: '${STORY_NAMES.mode}',`);
    const stage = readFileSync('app/play/adventure/stage.tsx', 'utf8');
    expect(stage).toContain('export const ADVENTURE_TITLE = STORY_NAMES.mode;');
    expect(stage).not.toMatch(/THE ADVENTURE|'The Adventure'/);
    const s = storyGateSpot();
    expect([s.id, s.label]).toEqual([STORY_SPOT_ID, 'The Lamplit Gate']);
    expect(readFileSync('app/play/venice/stage.tsx', 'utf8')).toContain('{STORY_PLAY_LABEL}');
  });
});

describe('the guards: a name is [PLACEHOLDER] or the owner\'s, never an agent\'s (mutation checks)', () => {
  it('namedOrPlaceholder', () => {
    expect(namedOrPlaceholder('[PLACEHOLDER] Swarmling')).toBe(true);
    expect(namedOrPlaceholder('Stonerise')).toBe(true);
    expect(namedOrPlaceholder('Stoneriser')).toBe(false);
    expect(namedOrPlaceholder('stonerise')).toBe(false);
    expect(namedOrPlaceholder('Fire Bolt')).toBe(false);
    expect(namedOrPlaceholder(undefined)).toBe(false);
    expect(isOwnerName('Open Run')).toBe(true);
    expect(isOwnerName('The Adventure')).toBe(false);
  });

  it('the story map refuses an invented world title or gate label', () => {
    expect(validateStoryMap(buildStoryMap())).toEqual([]);
    const hub = buildHub(); hub.title = 'The Plaza';
    expect(validateStoryMap(buildStoryMap([hub, buildWorld1()])).join('\n')).toMatch(/hub: title must stay \[PLACEHOLDER\]/);
    const hub2 = buildHub(); hub2.gates[2].label = 'The Gym';
    expect(validateStoryMap(buildStoryMap([hub2, buildWorld1()])).join('\n')).toMatch(/gate\.w3: label must stay \[PLACEHOLDER\]/);
  });

  it('the spell table, the bestiary and the bosses refuse an invented name', () => {
    expect(validateSpells([{ ...STARTER_SPELLS[0], name: 'Fire Bolt' }]).join('\n')).toMatch(/name must stay \[PLACEHOLDER\]/);
    expect(validateMonsterDef(WISP)).toEqual([]);
    expect(validateMonsterDef({ ...WISP, name: 'Wisp' }).join('\n')).toMatch(/name must stay \[PLACEHOLDER\]/);
    expect(validateMonsterDef(MONSTERS.swarm)).toEqual([]);   // an A2 archetype the owner has not named keeps its mark
    expect(validateBossDef(CH1_BOSS)).toEqual([]);
    expect(validateBossDef({ ...CH1_BOSS, name: 'Chapter 1 Warden' }).join('\n')).toMatch(/name must stay \[PLACEHOLDER\]/);
    expect(validateBossDef(PLACEHOLDER_BOSS)).toEqual([]);
  });
});
