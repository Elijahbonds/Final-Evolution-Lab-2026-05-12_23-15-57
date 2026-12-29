// LIBRARY slice 1 (2026-12-26): the Demo tab's Muscles switch and legend, behind `library.musclesLit`.
// At 0 the switcher's tree is what it was (pinned below by a digest of the whole tree) and the stage is handed nothing new.
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react', async (importOriginal) => (await import('@/tests/helpers/hookRuntime')).hookedReact(await importOriginal()));
const knob = { on: false };
vi.mock('@/lib/library/musclesLit', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/library/musclesLit')>()), musclesLitOn: () => knob.on }));
// (the pin is the switcher before `library.heldGear` too, which ships on since 2026-12-29: each test sets the switch it is about)
const gear = { on: false };
vi.mock('@/lib/library/heldGearKnob', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/library/heldGearKnob')>()), heldGearOn: () => gear.on }));

import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { mount } from '@/tests/helpers/hookRuntime';
import { LibraryDemo } from './library-demo';
import { loadLibraryFiles } from '@/lib/library/files';
import { demoFor, muscleMap } from '@/lib/library/demo';
import { anatomyLegend } from '@/lib/library/anatomy';
import type { LibraryCard } from '@/lib/library/server';

type El = ReactElement<Record<string, unknown>>;
function* walk(n: unknown): Generator<El> {
  if (Array.isArray(n)) { for (const x of n) yield* walk(x); return; }
  if (!isValidElement(n)) return;
  yield n as El;
  for (const v of Object.values((n as El).props ?? {})) if (isValidElement(v) || Array.isArray(v)) yield* walk(v);
}
const text = (n: unknown): string => (typeof n === 'string' || typeof n === 'number' ? String(n) : Array.isArray(n) ? n.map(text).join('') : isValidElement(n) ? text((n as El).props.children) : '');
/** the tree as plain data: tags, class names, attributes and words (functions and component types by name only) */
const plain = (n: unknown): unknown => {
  // (false, null and undefined children draw nothing: `{cond && <x />}` at false is not a difference a player can see)
  if (Array.isArray(n)) return n.filter((x) => x !== false && x != null).map(plain);
  if (!isValidElement(n)) return typeof n === 'function' ? 'fn' : n === false ? null : n ?? null;
  const el = n as El;
  const type = typeof el.type === 'string' ? el.type : 'component';
  return { type, props: Object.fromEntries(Object.entries(el.props ?? {}).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, typeof v === 'function' ? 'fn' : isValidElement(v) || Array.isArray(v) ? plain(v) : typeof v === 'object' && v ? JSON.stringify(v) : v])) };
};
const digest = (tree: unknown) => createHash('sha256').update(JSON.stringify(plain(tree))).digest('hex').slice(0, 16);

const entry = loadLibraryFiles().find((e) => e.name === 'Bodyweight Squat')!;
const d = demoFor(entry);
const card = { ...entry, muscleMap: muscleMap(entry), avatarClip: d?.clip ?? null, avatarHold: d?.hold ?? null } as LibraryCard;
const byId = (all: El[], id: string) => all.find((e) => e.props['data-testid'] === id);
const stageOf = (all: El[]) => all.find((e) => 'muscles' in e.props && 'clip' in e.props && 'view' in e.props)!;

describe('library.musclesLit at 0', () => {
  it('draws the switcher exactly as before: no switch, no legend, and the stage is handed no `lit`', () => {
    knob.on = false;
    const m = mount(() => LibraryDemo({ entry: card, cuesShown: true }));
    const all = [...walk(m.tree as ReactNode)];
    expect(byId(all, 'lit-toggle')).toBeUndefined();
    expect(byId(all, 'lit-legend')).toBeUndefined();
    expect('lit' in stageOf(all).props).toBe(false);
    expect(Object.keys(stageOf(all).props).sort()).toEqual(['clip', 'hold', 'muscles', 'onState', 'side', 'view']);
    // THE PIN: the whole tree, as it was before this slice (taken on the tree before the slice, and equal after it)
    expect(digest(m.tree)).toBe(PINNED_AT_ZERO);
    m.unmount();
  });
});

describe('library.musclesLit at 1', () => {
  it('lights the Demo by default, with a switch that says Muscles and a legend that names every muscle as Main or Also', async () => {
    knob.on = true;
    const m = mount(() => LibraryDemo({ entry: card, cuesShown: true }));
    const all = () => [...walk(m.tree as ReactNode)];
    expect(stageOf(all()).props.lit).toBe(true);
    const sw = byId(all(), 'lit-toggle')!;
    expect(sw.type).toBe('button');
    expect(text(sw)).toBe('Muscles');
    expect(sw.props['aria-pressed']).toBe(true);
    expect(String(sw.props.className)).toContain('min-h-11');   // a 44 px target
    const legend = byId(all(), 'lit-legend')!;
    expect(legend.type).toBe('ul');
    expect(legend.props['aria-labelledby']).toBe(sw.props.id);
    const rows = [...walk(legend.props.children)].filter((e) => e.type === 'li').map((li) => text(li));
    const want = anatomyLegend(entry).map((r) => `${r.label}${r.tier === 'primary' ? 'Main' : 'Also'}`);
    expect(rows).toEqual(want);
    expect(want.length).toBeGreaterThan(1);
    // colour is never the only cue, and the swatch is not read out
    for (const li of [...walk(legend.props.children)].filter((e) => e.type === 'li')) expect([...walk(li.props.children)].filter((e) => e.props['aria-hidden'])).toHaveLength(1);
    // no word here that the app did not already say
    expect(new Set(rows.join(' ').match(/Main|Also/g))).toEqual(new Set(['Main', 'Also']));

    // the switch turns it off: the stage is told, the legend goes, the switch stays
    (sw.props.onClick as () => void)();
    await new Promise((r) => setTimeout(r, 0));
    expect(stageOf(all()).props.lit).toBe(false);
    expect(byId(all(), 'lit-toggle')!.props['aria-pressed']).toBe(false);
    expect(byId(all(), 'lit-legend')).toBeUndefined();
    m.unmount();
  });
  it('only on the moving Demo: not on the Muscles tab, and not for an entry with no loop', () => {
    knob.on = true;
    const m = mount(() => LibraryDemo({ entry: card, initialTab: 'muscles' }));
    const all = [...walk(m.tree as ReactNode)];
    expect(byId(all, 'lit-toggle')).toBeUndefined();
    expect(stageOf(all).props.lit).toBe(false);
    m.unmount();
    const none = mount(() => LibraryDemo({ entry: { ...card, avatarClip: null } as LibraryCard, cuesShown: true }));
    expect(byId([...walk(none.tree as ReactNode)], 'lit-toggle')).toBeUndefined();
    none.unmount();
  });
});

describe('library.heldGear at 1', () => {
  const cardOf = (name: string): LibraryCard => { const e = loadLibraryFiles().find((x) => x.name === name)!, p = demoFor(e)!; return { ...e, muscleMap: muscleMap(e), avatarClip: p.clip, avatarHold: p.hold }; };
  it('hands the stage the exercise\'s own equipment, and none where its weight is not the one the loop would draw', () => {
    knob.on = false; gear.on = true;
    const shown = (name: string) => { const m = mount(() => LibraryDemo({ entry: cardOf(name), cuesShown: true })), p = stageOf([...walk(m.tree as ReactNode)]).props; m.unmount(); return p.equipment; };
    expect(shown('Barbell Deadlift')).toEqual(['barbell']);
    expect(shown('Triceps Pushdown - Rope Attachment')).toEqual([]);
    expect(shown('Standing Dumbbell Triceps Extension')).toEqual([]);
    gear.on = false;
  });
});

const PINNED_AT_ZERO = 'aa3da2c6370a39e5';   // taken from the switcher as it was before this slice (git show <parent>:components/library/library-demo.tsx, the same digest)
