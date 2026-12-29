// lane/fel-quality-phase2-builder-tabs: the Closet builder's ten tabs behind ui.closetBuilderTabs (shipped off; on by the owner 2026-12-26). `off` here is the knob set to 0.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expectShipped, onlyPhase2 } from '../quality/phase2Switches';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { resetFeelForTests } from '@/lib/feel-panel/feel';
import { BUILDER_KEPT_TABS, BUILDER_TABS, EAR_PAINT_ID, builderTabsOn, highlightAmount, playBuilderVoice, withEarPaint } from '@/lib/ui/closetBuilderTabs';
import { emptyCreatorDoc, type CreatorDoc } from '@/lib/creator/look/doc';
import { sanitizeCreatorDoc, sanitizePaintLayer } from '@/lib/creator/look/sanitize';
import { decodeShareCode, encodeShareCode } from '@/lib/creator/look/shareCode';
import { resolveHair } from '@/lib/creator/look/hair';
import { drawEyes, eyeParams, eyeSig, EYE_CENTRES } from '@/lib/babylon/creator/eyes/eyeTexture';
import { BuilderPanel, BuilderTabBar } from '@/components/closet/builder-tabs';
import { defaultFace } from '@/lib/closet/wearable-catalog';

const on = () => { onlyPhase2('ui.closetBuilderTabs'); };
beforeEach(() => onlyPhase2()); afterEach(() => resetFeelForTests());

const docWith = (extra: Partial<CreatorDoc>): CreatorDoc => ({ ...emptyCreatorDoc(), ...extra });

describe('fel quality phase 2 builder tabs', () => {
  it('the switch is one Feel Panel knob, on by the owner 2026-12-26, and 0 turns it off', () => {
    expect(FEEL_KNOB_BY_ID.get('ui.closetBuilderTabs')).toBeTruthy();
    expectShipped('ui.closetBuilderTabs');
    expect(builderTabsOn()).toBe(false);
    on();
    expect(builderTabsOn()).toBe(true);
  });

  it('the ten builder tabs are in order, and the old wardrobe tabs stay reachable', () => {
    expect(BUILDER_TABS.map((t) => t.label)).toEqual(['Body', 'Hairstyle', 'Eyebrow', 'Ear', 'Eyes', 'Pupils', 'Nose', 'Mouth & Jaw', 'Features', 'Voice']);
    expect([...BUILDER_KEPT_TABS]).toEqual(['parts', 'paint', 'clothes', 'wear', 'skins']);
    const bar = renderToStaticMarkup(createElement(BuilderTabBar, { tab: 'body', onTab: () => {}, kept: createElement('span', null, 'kept') }));
    for (const t of BUILDER_TABS) expect(bar).toContain(t.label.replace('&', '&amp;'));
  });

  it('with the switch off the Closet keeps today\'s tab chips', () => {
    const closet = readFileSync('components/closet-view.tsx', 'utf8');
    expect(closet).toContain("const STUDIO_TABS: readonly StudioTab[] = ['face', 'hair', 'shape', 'parts', 'paint', 'clothes', 'wear', 'skins'];");
    expect(closet).toMatch(/<div className="(sticky [^"]*)">\s*<Chip label="Face"/);
    expect(closet).toMatch(/\{builderOn \? \(/);
  });

  it('left and right pupils are stored apart and older looks stay valid', () => {
    const older = sanitizeCreatorDoc(docWith({ eyes: { pupil: 'slit' } }));
    expect(older?.eyes).toEqual({ pupil: 'slit' });
    const d = sanitizeCreatorDoc(docWith({ eyes: { leftPupil: { pupil: 'slit', pupilSize: 0.5 }, rightPupil: { pupil: 'none' } } }))!;
    expect(d.eyes?.leftPupil).toEqual({ pupil: 'slit', pupilSize: 0.5 });
    expect(d.eyes?.rightPupil).toEqual({ pupil: 'none' });
    const back = decodeShareCode(encodeShareCode(d));
    expect(back.ok && back.doc.eyes).toEqual(d.eyes);
  });

  it('left and right pupils change only their own eye, and only when the switch is on', () => {
    const eyes = { leftPupil: { pupil: 'none' as const } };
    const off = eyeParams('#3B2A1A', eyes);
    expect(off.leftPupil).toBeUndefined();
    expect(eyeSig(off)).toBe(eyeSig(eyeParams('#3B2A1A', {})));
    on();
    const both = eyeParams('#3B2A1A', {});
    const left = eyeParams('#3B2A1A', eyes);
    expect(left.leftPupil?.pupil).toBe('none');
    expect(left.rightPupil).toBeUndefined();
    const size = 64;
    const a = drawEyes(both, size).albedo;
    const b = drawEyes(left, size).albedo;
    const at = (px: Uint8Array, [u, v]: readonly [number, number]) => {
      const x = Math.floor(u * size), y = Math.floor(v * size);
      const o = (y * size + x) * 4;
      return [px[o], px[o + 1], px[o + 2]];
    };
    expect(at(b, EYE_CENTRES[0])).not.toEqual(at(a, EYE_CENTRES[0]));
    expect(at(b, EYE_CENTRES[1])).toEqual(at(a, EYE_CENTRES[1]));
  });

  it('highlight percentage changes how much highlight shows, and is ignored while the switch is off', () => {
    expect(highlightAmount(0.8, undefined)).toBe(0.8);
    expect(highlightAmount(0.8, 0)).toBe(0);
    expect(highlightAmount(0.8, 0.5)).toBe(0.8);
    expect(highlightAmount(0.4, 1)).toBe(1);
    const d = sanitizeCreatorDoc(docWith({ hair: { colour2: '#E4C590', highlightPct: 0.2 } }))!;
    expect(d.hair?.highlightPct).toBe(0.2);
    expect(resolveHair({ hairStyle: 'Afro', hairColor: '#2B1B0E' }, d).highlightPct).toBeUndefined();
    on();
    expect(resolveHair({ hairStyle: 'Afro', hairColor: '#2B1B0E' }, d).highlightPct).toBe(0.2);
  });

  it('ear colour and voice are optional look fields', () => {
    const d = sanitizeCreatorDoc(docWith({ ears: { colour: '#c8102e' }, voice: { choice: 'low' } }))!;
    expect(d.ears).toEqual({ colour: '#C8102E' });
    expect(d.voice).toEqual({ choice: 'low' });
    expect(sanitizeCreatorDoc(docWith({ voice: { choice: 'nope' } as never }))?.voice).toBeUndefined();
    expect(withEarPaint(d)).toBe(d);
    on();
    const painted = withEarPaint(d)!;
    expect(painted.paint[0].region).toBe('ears');
    expect(painted.paint[0].colours[0]).toBe('#C8102E');
    expect(d.paint).toEqual([]);
    const back = decodeShareCode(encodeShareCode(d));
    expect(back.ok && back.doc.voice).toEqual({ choice: 'low' });
  });

  it('the voice plays only through a local device voice', () => {
    const spoken: { pitch: number; rate: number }[] = [];
    const synth = {
      getVoices: () => [{ localService: true, lang: 'en-US' }],
      speak: (u: { pitch: number; rate: number }) => { spoken.push(u); },
      cancel: () => {},
    };
    const make = () => ({ voice: null, lang: '', pitch: 1, rate: 1 });
    expect(playBuilderVoice('low', synth, make)).toBe('played');
    expect(spoken[0].pitch).toBe(0.7);
    expect(playBuilderVoice('low', undefined, undefined)).toBe('unavailable');
    expect(playBuilderVoice('low', { ...synth, getVoices: () => [{ localService: false, lang: 'en-US' }] }, make)).toBe('unavailable');
  });

  it('the voice does not speak when the device lists no voices', () => {
    const spoken: unknown[] = [];
    let cancelled = 0;
    const synth = {
      getVoices: () => [],
      speak: (u: unknown) => { spoken.push(u); },
      cancel: () => { cancelled += 1; },
    };
    const make = () => ({ voice: null, lang: '', pitch: 1, rate: 1 });
    expect(playBuilderVoice('warm', synth, make)).toBe('unavailable');
    expect(spoken).toEqual([]);
    expect(cancelled).toBe(0);
  });

  it('the voice ignores a voice whose localService is missing', () => {
    const spoken: { voice: unknown }[] = [];
    const make = () => ({ voice: null as unknown, lang: '', pitch: 1, rate: 1 });
    const missing = { lang: 'en-US' };
    const remote = { localService: false, lang: 'en-US' };
    const local = { localService: true, lang: 'en-GB' };
    const synthOf = (voices: { localService?: boolean; lang: string }[]) => ({
      getVoices: () => voices,
      speak: (u: { voice: unknown }) => { spoken.push(u); },
      cancel: () => {},
    });
    expect(playBuilderVoice('bright', synthOf([missing]), make)).toBe('unavailable');
    expect(playBuilderVoice('bright', synthOf([remote, missing]), make)).toBe('unavailable');
    expect(spoken).toEqual([]);
    expect(playBuilderVoice('bright', synthOf([missing, local]), make)).toBe('played');
    expect(spoken).toHaveLength(1);
    expect(spoken[0].voice).toBe(local);
  });

  it('the ear colour fill keeps a stored layer and uses an id the sanitizer cannot store', () => {
    const stored = sanitizePaintLayer({ id: 'earcol', type: 'fill', region: 'ears', surface: 'skin', at: {}, colours: ['#00E5FF'], opacity: 1 })!;
    expect(stored.id).toBe('earcol');
    const d = docWith({ ears: { colour: '#C8102E' }, paint: [stored] });
    on();
    const painted = withEarPaint(d)!;
    expect(painted.paint[0].id).toBe(EAR_PAINT_ID);
    expect(painted.paint.slice(1)).toEqual([stored]);
    expect(sanitizePaintLayer({ ...painted.paint[0] })).toBeNull();
    expect(d.paint).toEqual([stored]);
  });

  it('each builder tab renders its own controls', () => {
    const face = defaultFace();
    const render = (tab: typeof BUILDER_TABS[number]['id']) => renderToStaticMarkup(createElement(BuilderPanel, {
      tab, face, doc: emptyCreatorDoc(), sliders: [{ key: 'browRaise', label: 'Brow' }, { key: 'jawOpen', label: 'Jaw open' }],
      sketch: null, body: createElement('span', null, 'body-controls'), shape: null, hair: createElement('span', null, 'hair-controls'),
      onFace: () => {}, onSlider: () => {}, onEyes: () => {}, onHair: () => {}, onHide: () => {}, onEars: () => {}, onVoice: () => {},
      onSkin: () => {}, onEyeColour: () => {},
    }));
    expect(render('body')).toContain('body-controls');
    expect(render('hair')).toContain('Highlight percentage');
    expect(render('eyebrow')).toContain('Brow');
    expect(render('ear')).toContain('Ear colour');
    expect(render('eyes')).toContain('Eye Color');
    const pupils = render('pupils');
    expect(pupils).toContain('Left pupil');
    expect(pupils).toContain('Right pupil');
    expect(render('nose')).toContain('Nose');
    expect(render('mouth')).toContain('Jaw open');
    expect(render('features')).toContain('Face Shape');
    expect(render('voice')).toContain('Hear this voice');
  });
});
