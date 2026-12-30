// QUALITY WAVE 12 (ledger pass 5, #51's open line "the player card has no 3D look"): the card's drawn figure. Markup and data only:
// nothing here says how the figure LOOKS.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { HAIR_STYLES } from '@/lib/closet/wearable-catalog';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import { PERSONAL_KEYS, buildPlayerCard, playerCardShareText, type PlayerCardData } from '@/lib/progress/playerCard';
import {
  FIGURE_DEFAULT, FIGURE_NEUTRAL, HAIR_SHAPE, PROGRESS_PLAYER_CARD_FIGURE, figureSpec, inkOn, playerCardFigureOn,
} from '@/lib/progress/playerCardFigure';
import { PlayerCardView } from './player-card';
import { PlayerCardFigure } from './player-card-figure';

const card = (o: Partial<PlayerCardData['look']> = {}, rest: Partial<PlayerCardData> = {}): PlayerCardData => ({
  v: 1, buildLabel: 'Wing · Shooting build', playingHeight: '6\'4"',
  look: { skinTone: '#8D5524', hairColor: '#1B1B1B', hairStyle: 'Fade', jerseyNumber: 7, worn: [], ...o },
  bests: [], grades: [], ...rest,
});
const WORN: PlayerCardData['look']['worn'] = [
  { slot: 'headwear', name: 'Court Headband', accent: '#ff0055' }, { slot: 'tops', name: 'Home Jersey', accent: '#FACC15' },
  { slot: 'shorts', name: 'Home Shorts', accent: '#1D4ED8' }, { slot: 'shoes', name: 'Low Tops', accent: '#F8FAFC' },
  { slot: 'accessory', name: 'Wristband', accent: '#22C55E' },
];

describe('progress.playerCardFigure', () => {
  it('ships ON (owner, 2026-12-30: turn those switches on), in its own group, and the pinned Progression group is as it was', () => {
    expect(PROGRESS_PLAYER_CARD_FIGURE).toBe(1);
    expect(playerCardFigureOn()).toBe(true);
    const k = FEEL_KNOBS.find((x) => x.id === 'progress.playerCardFigure')!;
    expect([k.def, k.min, k.max, k.group, k.source]).toEqual([1, 0, 1, 'Progression · player card figure (wave 12)', 'lib/progress/playerCardFigure.ts PROGRESS_PLAYER_CARD_FIGURE']);
    expect(FEEL_KNOBS.filter((x) => x.group === 'Progression').length).toBe(5);
  });

  it('off: the card\'s markup is exactly what it was (no figure, the same elements in the same order)', () => {
    const plain = renderToStaticMarkup(<PlayerCardView card={card({ worn: WORN })} />);
    expect(plain).not.toContain('data-card-figure');
    expect(renderToStaticMarkup(<PlayerCardView card={card({ worn: WORN })} figure={false} />)).toBe(plain);
    // on: the same words and swatches are all still there, with the figure added
    const withFigure = renderToStaticMarkup(<PlayerCardView card={card({ worn: WORN })} figure />);
    expect(withFigure).toContain('data-card-figure');
    for (const piece of ['Player card', 'Wing · Shooting build', 'data-card-look', 'data-card-worn="tops"', 'Home Jersey', '#7']) { expect(plain).toContain(piece); expect(withFigure).toContain(piece); }
  });
});

describe('the figure is the card\'s look', () => {
  it('skin, hair, top, shorts, shoes, headwear, wristband and number come from the card', () => {
    const s = figureSpec(card({ worn: WORN }));
    expect(s).toMatchObject({ skin: '#8D5524', hair: '#1B1B1B', hairShape: 'short', top: '#FACC15', shorts: '#1D4ED8', shoes: '#F8FAFC', headwear: '#FF0055', accessory: '#22C55E', number: 7 });
    const html = renderToStaticMarkup(<PlayerCardFigure spec={s} />);
    for (const [part, fill] of [['head', '#8D5524'], ['arm-l', '#8D5524'], ['leg-r', '#8D5524'], ['hair-cap', '#1B1B1B'], ['top', '#FACC15'], ['shorts', '#1D4ED8'], ['shoe-l', '#F8FAFC'], ['headwear', '#FF0055'], ['accessory', '#22C55E']] as const)
      expect(html, part).toMatch(new RegExp(`data-figure="${part}"[^>]*fill="${fill}"`));
    expect(html).toMatch(/data-figure="number"[^>]*>7</);
  });

  it('change the look and the figure changes with it', () => {
    const a = renderToStaticMarkup(<PlayerCardFigure spec={figureSpec(card({ worn: WORN }))} />);
    const b = renderToStaticMarkup(<PlayerCardFigure spec={figureSpec(card({ worn: [{ slot: 'tops', name: 'Away Jersey', accent: '#111827' }], hairStyle: 'Afro', jerseyNumber: 23, skinTone: '#F1C27D' }))} />);
    expect(b).not.toBe(a);
    expect(b).toMatch(/data-figure="top"[^>]*fill="#111827"/);
    expect(b).toMatch(/data-figure="hair"[^>]*r="13.5"/);          // the round shape
    expect(b).toMatch(/data-figure="number"[^>]*fill="#FFFFFF"[^>]*>23</);   // white ink on a dark top
    expect(a).toMatch(/data-figure="number"[^>]*fill="#000000"/);            // black ink on the yellow one
    expect(b).not.toContain('data-figure="headwear"');
    expect(b).not.toContain('data-figure="accessory"');
  });

  it('nothing worn, no number: the kit\'s default tones, and no number drawn', () => {
    const s = figureSpec(card({ jerseyNumber: null }));
    expect(s).toMatchObject({ top: FIGURE_DEFAULT.top, shorts: FIGURE_DEFAULT.shorts, shoes: FIGURE_DEFAULT.shoes, headwear: null, accessory: null, number: null });
    expect(renderToStaticMarkup(<PlayerCardFigure spec={s} />)).not.toContain('data-figure="number"');
  });

  it('a look with no skin tone or hair colour is drawn in a flat grey: the figure never guesses one', () => {
    const s = figureSpec(card({ skinTone: null, hairColor: null, hairStyle: null }));
    expect(s.skin).toBe(FIGURE_NEUTRAL); expect(s.hair).toBe(FIGURE_NEUTRAL); expect(s.hairShape).toBe('short');
    expect(s.label).toBe('Your player: number 7');
    expect(figureSpec(card({ skinTone: 'tan' as unknown as string, hairColor: 'javascript:1' as unknown as string })).skin).toBe(FIGURE_NEUTRAL);
  });

  it('every hair style in the catalogue has a shape, and each shape draws its own piece', () => {
    for (const style of HAIR_STYLES) expect(HAIR_SHAPE[style], style).toBeTruthy();
    expect(Object.keys(HAIR_SHAPE).sort()).toEqual([...HAIR_STYLES].sort());
    const draw = (hairStyle: string) => renderToStaticMarkup(<PlayerCardFigure spec={figureSpec(card({ hairStyle }))} />);
    expect(draw('Bald')).not.toMatch(/data-figure="hair/);
    expect(draw('Fade')).toContain('data-figure="hair-cap"');
    expect(draw('Afro')).toContain('data-figure="hair"');
    expect(draw('Locs')).toContain('data-figure="hair"');
    expect(draw('Bun')).toContain('data-figure="hair-bun"');
    expect(draw('Hijab')).toContain('data-figure="hair-wrap"');
    expect(new Set(['Bald', 'Fade', 'Afro', 'Locs', 'Bun', 'Hijab'].map(draw)).size).toBe(6);
  });

  it('the ink on the number reads: black on light tops, white on dark ones', () => {
    expect(inkOn('#FFFFFF')).toBe('#000000'); expect(inkOn('#FACC15')).toBe('#000000');
    expect(inkOn('#000000')).toBe('#FFFFFF'); expect(inkOn('#1D4ED8')).toBe('#FFFFFF'); expect(inkOn('nonsense')).toBe('#FFFFFF');
  });
});

describe('no personal details, by construction', () => {
  it('fed a look with a name plate and every personal key, the figure carries none of them', () => {
    const personal: Record<string, unknown> = {};
    for (const k of PERSONAL_KEYS) personal[k] = `PRIVATE-${k}`;
    const built = buildPlayerCard({
      build: { position: 'wing', heightIn: 76, ratings: {}, ...personal },
      look: { face: { skinTone: '#8D5524', hairColor: '#1B1B1B', hairStyle: 'Fade', ...personal }, equipped: { ...personal }, jersey: { number: 7, plate: 'PRIVATE-plate', name: 'PRIVATE-name', ...personal } },
    });
    const spec = figureSpec(built);
    const html = renderToStaticMarkup(<PlayerCardFigure spec={spec} />);
    expect(JSON.stringify(spec)).not.toContain('PRIVATE');
    expect(html).not.toContain('PRIVATE');
    expect(html).toContain('aria-label="Your player: Fade hair, number 7"');
    for (const k of PERSONAL_KEYS) expect(Object.keys(spec)).not.toContain(k);
  });

  it('the figure is not part of what a share sends: the share is the card\'s words, as before', () => {
    const c = card({ worn: WORN });
    const text = playerCardShareText(c);
    expect(text).not.toMatch(/svg|figure|#[0-9A-Fa-f]{6}/);
    expect(text).toBe('My FEL player card\nWing · Shooting build\nWearing: Court Headband, Home Jersey, Home Shorts, Low Tops, Wristband');
  });
});
