// lane/look-keep (2026-12-25). The look a device keeps is the only copy for anyone who is not a verified adult, and it holds every character they made.
// The Athlete Creator used to write the plain face it rebuilds from its own rows over all of it, as soon as it had opened. Both pages run whole here on the
// test hook runtime (their effects are real); fetch and localStorage are stubs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (importOriginal) => (await import('@/tests/helpers/hookRuntime')).hookedReact(await importOriginal()));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { toast } from 'sonner';
import { mount, type Mounted } from '@/tests/helpers/hookRuntime';
import { button, findAll } from '@/tests/helpers/driveRender';
import { memoryKV } from '@/tests/helpers/nexusStudio';
import { defaultEquipped, defaultFace, defaultJersey, type FaceConfig } from '@/lib/closet/wearable-catalog';
import AthleteCreator from '@/app/creator/athlete/_components/athlete-creator';
import CreatorEditor from '@/components/creator/editor/creator-editor';
import { ClosetView } from '@/components/closet-view';
import { fromStorage } from './schema/saveBuild';
import { LOCAL_LOOK_KEY, creatorDeviceLook, editDeviceLook, overlayDeviceLook, type StoredLook } from './localLook';
import { bindFace } from './editor/previewBinding';
import { emptyCreatorDoc, type CreatorSlotV2 } from './look/doc';
import { WALK_KEY } from './look/studio/walkthrough';
import { resetFeelForTests } from '@/lib/feel-panel/feel';
import { onlyPhase2 } from '@/tests/quality/phase2Switches';

/** A character with something in every corner of it, some of it this version knows nothing about. */
const character = (id: string, hairStyle: string): CreatorSlotV2 => ({
  id, label: id.toUpperCase(), body: 'female', base: { ...defaultFace(), hairStyle, skinTone: '#6F4321' } as never, sliders: { faceLong: 0.333, noseWide: 0.271 } as never,
  frame: { heightScale: 104.5, buildScale: 97 }, presentation: { heightScale: 180, buildScale: 100 } as never, equipped: { ...defaultEquipped(), tops: 'top_football' },
  doc: { ...emptyCreatorDoc(), parts: [{ id: 'p1', shape: 'spike', bone: 'Head', colour: '#FF0000', later: [1, 2] }], paint: [{ id: 'l1', type: 'fill', region: 'torsoFront', colours: ['#112233'] }, { id: 't1', type: 'tattoo', art: 'koi', region: 'forearmLeft', colours: ['#112233'] }], colours: { jersey: '#112233' }, hair: { colour2: '#D4AF37' }, shape: { face: { noseWide: 0.1 }, body: { girth: 0.2 } } } as never,
});
const kept = (): StoredLook => {
  const a = character('s1', 'Locs'), b = character('s2', 'Afro');
  return { face: { ...a.base, sliders: a.sliders, creator: a.doc, creatorSlots: [a, b, character('s3', 'Bun')], activeSlot: 's1' } as unknown as FaceConfig, equipped: a.equipped as never, jersey: { number: 7, name: 'NOVA' }, heightScale: 103, buildScale: 98, later: { any: 'thing' } } as unknown as StoredLook;
};
type Server = { adult: boolean; face?: unknown; down?: 'offline' | 500 };
function rig(server: Server, device: string | null) {
  const kv = memoryKV(); kv.data.set(WALK_KEY, 'done'); if (device !== null) kv.data.set(LOCAL_LOOK_KEY, device);
  const writes: string[] = [], set = kv.setItem.bind(kv), posts: { url: string; body: Record<string, never> }[] = []; kv.setItem = (k, v) => { writes.push(k); set(k, v); };
  vi.stubGlobal('window', { location: { search: '' }, localStorage: kv, addEventListener: () => {}, removeEventListener: () => {} });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
    if (server.down === 'offline') throw new TypeError('offline');
    const res = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }), face = server.face ?? defaultFace();
    if (init?.method === 'POST') { posts.push({ url: String(url), body: JSON.parse(init.body ?? '{}') }); return res({ ok: true, refused: [] }); }
    if (server.down) return res({ error: 'x' }, server.down);
    if (url === '/api/v1/creator/athlete') return res({ values: fromStorage(null, { face: face as never, equipped: defaultEquipped(), jersey: defaultJersey() }), plate: '', adult: server.adult });
    if (url === '/api/v1/closet') return res({ look: { face, equipped: defaultEquipped(), jersey: defaultJersey() }, owned: [], skins: [] });
    if (url === '/api/v1/hero-body') return res({ body: 'kit-female', scanOwned: false });
    return res({ ok: true });
  }));
  return { kv, writes, posts, now: () => kv.data.get(LOCAL_LOOK_KEY) ?? null };
}
const flush = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
const tree = (m: Mounted) => m.tree as never;
const tab = async (m: Mounted, name: RegExp) => { button(tree(m), name).props.onClick(); await flush(); };
const change = async (m: Mounted, row: string, value: unknown) => { const [e] = findAll(tree(m), (el) => el.type === CreatorEditor); e.props.onChange(row, value); await flush(); };
const creator = async (adult = false) => { const m = mount(() => AthleteCreator({ axes: {} as never, profileId: 'me', adult })); await flush(); return m; };
const closet = async (adult: boolean) => { const m = mount(() => ClosetView({ adult })); await flush(30); return m; };
const finalize = async (m: Mounted) => { await tab(m, /^\s*Finalize\s*$/); await tab(m, /Save Athlete/); };
/** The saved look with one hair style changed on the character being played, and nothing else (a Fade that was picked carries its mark: look/hair.ts). */
const withHair = (look: StoredLook, hairStyle: string): unknown => { const n = JSON.parse(JSON.stringify(look)); n.face.hairStyle = hairStyle; n.face.creatorSlots[0].base.hairStyle = hairStyle; if (hairStyle === 'Fade') n.face.creator.hair.picked = n.face.creatorSlots[0].doc.hair.picked = true; n.appearance = { hairStyle }; return n; };
beforeEach(() => onlyPhase2());   // the Closet's one row of tabs; the ten builder tabs edit through the same functions (closet-studio-edit.test.tsx opens them)
afterEach(() => { resetFeelForTests(); vi.unstubAllGlobals(); vi.mocked(toast.error).mockClear(); });

describe('the Athlete Creator and a look only this device has', () => {
  it('opened and left: not one byte written', async () => { const was = JSON.stringify(kept()), r = rig({ adult: false }, was); await creator(); expect(r.now()).toBe(was); expect(r.writes).not.toContain(LOCAL_LOOK_KEY); });
  it('one thing changed and left without saving: that one thing, on the character being played', async () => {
    const r = rig({ adult: false }, JSON.stringify(kept())), m = await creator(); await tab(m, /^\s*Appearance\s*$/); await change(m, 'hairStyle', 'Fade'); expect(JSON.parse(r.now()!)).toEqual(withHair(kept(), 'Fade'));
  });
  it('one thing changed and saved: the same, and nothing of the look is sent', async () => {
    const r = rig({ adult: false }, JSON.stringify(kept())), m = await creator(); await tab(m, /^\s*Appearance\s*$/); await change(m, 'hairStyle', 'Fade'); await finalize(m);
    expect(JSON.parse(r.now()!)).toEqual(withHair(kept(), 'Fade')); expect(r.posts).toHaveLength(1); expect(JSON.stringify(r.posts[0].body)).not.toMatch(/Fade|6F4321|NOVA/);
  });
  it('saved with nothing changed: not one byte', async () => { const was = JSON.stringify(kept()), r = rig({ adult: false }, was), m = await creator(); await finalize(m); expect(r.posts).toHaveLength(1); expect(r.now()).toBe(was); });
  it('changed and changed back: as it was, but for this page’s own note of the row', async () => {
    const r = rig({ adult: false }, JSON.stringify(kept())), m = await creator(); await tab(m, /^\s*Appearance\s*$/); await change(m, 'hairStyle', 'Fade'); await change(m, 'hairStyle', 'Locs'); expect(JSON.parse(r.now()!)).toEqual(withHair(kept(), 'Locs'));
  });
  it('one slider: that slider in both places; the others keep every decimal, and the shapes this page has no row for stay', async () => {
    const r = rig({ adult: false }, JSON.stringify(kept())), m = await creator(); await tab(m, /^\s*Appearance\s*$/); await change(m, 'faceRound', 40); const n = JSON.parse(r.now()!), s = { faceLong: 0.333, noseWide: 0.271, faceRound: 0.4 };
    expect([n.face.sliders, n.face.creatorSlots[0].sliders]).toEqual([s, s]); expect(n.face.creatorSlots.slice(1)).toEqual((kept().face as never as { creatorSlots: unknown[] }).creatorSlots.slice(1));
  });
  it('the server gave no answer: a change made then still wipes nothing', async () => {
    for (const down of ['offline', 500] as const) { const r = rig({ adult: false, down }, JSON.stringify(kept())), m = await creator(); await tab(m, /^\s*Appearance\s*$/); await change(m, 'hairStyle', 'Afro'); await finalize(m); expect(JSON.parse(r.now()!), String(down)).toEqual(withHair(kept(), 'Afro')); }
  });
});

describe('the Athlete Creator and everybody else', () => {
  it('a verified adult: opening writes nothing, a change goes to the device and the save goes to the account', async () => {
    const was = JSON.stringify(kept()), r = rig({ adult: true, face: { ...defaultFace(), hairStyle: 'Taper', creatorSlots: [character('s1', 'Taper')], activeSlot: 's1' } }, was), m = await creator(true); expect(r.now()).toBe(was);
    await tab(m, /^\s*Appearance\s*$/); expect(findAll(tree(m), (el) => el.type === CreatorEditor)[0].props.values).toMatchObject({ hairStyle: 'Taper', faceLong: 33 });   // the account's hair, the device's numbers
    await change(m, 'hairStyle', 'Fade'); await finalize(m); expect((r.posts[0].body as { values: { appearance: unknown } }).values.appearance).toMatchObject({ hairStyle: 'Fade' }); expect(JSON.parse(r.now()!)).toEqual(withHair(kept(), 'Fade'));
  });
  it('nothing saved anywhere yet: opening writes nothing, and the first change starts a whole face', async () => {
    for (const adult of [true, false]) { const r = rig({ adult }, null), m = await creator(adult); expect(r.now()).toBeNull(); await tab(m, /^\s*Appearance\s*$/); await change(m, 'hairStyle', 'Afro'); expect(JSON.parse(r.now()!).face).toEqual({ ...defaultFace(), hairStyle: 'Afro' }); }
  });
  it('a look saved by an older version: one face with no characters, and characters saved before they were whole', async () => {
    const old: StoredLook = { face: { ...defaultFace(), hairStyle: 'Bun', creator: character('s1', 'Bun').doc } as never, equipped: defaultEquipped(), jersey: { number: 3, name: 'OLD' } };
    const r = rig({ adult: false }, JSON.stringify(old)), m = await creator(); expect(r.now()).toBe(JSON.stringify(old)); await tab(m, /^\s*Appearance\s*$/); await change(m, 'hairStyle', 'Locs');
    expect(JSON.parse(r.now()!)).toEqual({ ...old, face: { ...old.face, hairStyle: 'Locs' }, appearance: { hairStyle: 'Locs' } });
    const v1 = { ...old, face: { ...old.face, creatorSlots: [{ label: 'ONE', doc: character('s1', 'x').doc }, { label: 'TWO', doc: character('s2', 'x').doc }], activeSlot: 's1' } } as unknown as StoredLook, q = rig({ adult: false }, JSON.stringify(v1)), n = await creator(); expect(q.now()).toBe(JSON.stringify(v1));
    await tab(n, /^\s*Appearance\s*$/); await change(n, 'hairStyle', 'Locs'); const s = JSON.parse(q.now()!).face.creatorSlots as CreatorSlotV2[]; expect(s.map((x) => [x.label, x.base.hairStyle])).toEqual([['ONE', 'Locs'], ['TWO', 'Bun']]);
  });
  it('the page shows the character being played, not its own older note of a face', () => {
    const shown = overlayDeviceLook({}, '', { ...kept(), appearance: { hairStyle: 'Mohawk', faceRound: 80 } }, { uploadLook: false, uploadFace: false, uploadNumbers: false }).values.appearance; expect(shown).toMatchObject({ hairStyle: 'Locs', faceLong: 33 }); expect(shown).not.toHaveProperty('faceRound');
  });
  it('a Fade picked over the Fade that was saved: the mark and nothing else, on the character being played', async () => {
    const look = JSON.parse(JSON.stringify(kept()).replace(/"Locs"/g, '"Fade"')) as StoredLook, r = rig({ adult: false }, JSON.stringify(look)), m = await creator(); expect(r.now()).toBe(JSON.stringify(look)); await tab(m, /^\s*Appearance\s*$/); await change(m, 'hairStyle', 'Fade');
    const want = withHair(look, 'Fade') as Record<string, unknown>; delete want.appearance; expect(JSON.parse(r.now()!)).toEqual(want);
    await change(m, 'hairStyle', 'Afro'); expect(r.now()).not.toContain('picked');
    const q = rig({ adult: false }, null), n = await creator(); await tab(n, /^\s*Appearance\s*$/); await change(n, 'hairStyle', 'Fade'); expect(JSON.parse(q.now()!).face.creator.hair).toEqual({ picked: true });
  });
  it('an imported athlete replaces the rows it names and leaves the rest of the look', () => {
    const was = { values: { appearance: { hairStyle: 'Locs', faceLong: 33 } }, plate: '', face: bindFace({ hairStyle: 'Locs', faceLong: 33 }) }, now = { values: { appearance: { hairStyle: 'Afro' } }, plate: '', face: bindFace({ hairStyle: 'Afro' }) }, n = editDeviceLook(kept(), was, now).face as never as { sliders: unknown; creator: unknown; creatorSlots: unknown[] };
    expect(n.sliders).toEqual({ noseWide: 0.271 }); expect(n.creator).toEqual((kept().face as never as { creator: unknown }).creator); expect(n.creatorSlots).toHaveLength(3);
    expect(editDeviceLook(null, was, now)).toEqual(creatorDeviceLook(now.values, '', null, now.face));
  });
});

describe('the Closet', () => {
  it('opened and left: not one byte written, whoever opens it and however old the look is', async () => {
    const old = { face: { ...defaultFace(), hairStyle: 'Bun' }, equipped: defaultEquipped() }, account = { ...defaultFace(), hairStyle: 'Taper', creatorSlots: [character('s1', 'Taper')], activeSlot: 's1' };
    for (const look of [kept(), old]) for (const server of [{ adult: false }, { adult: true }, { adult: true, face: account }]) { const was = JSON.stringify(look), r = rig(server, was); await closet(server.adult); expect(r.now()).toBe(was); expect(r.writes).not.toContain(LOCAL_LOOK_KEY); }
  });
  it('an edit by a player whose look lives on the device: every character is still there, whole', async () => {
    const r = rig({ adult: false }, JSON.stringify(kept())), m = await closet(false); findAll(tree(m), (el) => el.props.label === 'Hair' && typeof el.props.onClick === 'function')[0].props.onClick(); await flush(); findAll(tree(m), (el) => typeof el.props.onStyle === 'function')[0].props.onStyle('Taper'); await flush();
    const n = JSON.parse(r.now()!); expect(n.face.creatorSlots.map((s: CreatorSlotV2) => [s.id, s.base.hairStyle, s.equipped?.tops])).toEqual([['s1', 'Taper', 'top_football'], ['s2', 'Afro', 'top_football'], ['s3', 'Bun', 'top_football']]);
    expect(n.face.creatorSlots.map((s: CreatorSlotV2) => [s.doc.parts.length, s.doc.paint.map((l) => l.type)])).toEqual([1, 2, 3].map(() => [1, ['fill', 'tattoo']])); expect(n.jersey).toEqual({ number: 7, name: 'NOVA' }); expect(n.later).toEqual({ any: 'thing' });
  });
  it('nothing saved on this device yet: the look the server gave starts one', async () => { const r = rig({ adult: true, face: { ...defaultFace(), hairStyle: 'Taper' } }, null); await closet(true); expect(JSON.parse(r.now()!).face.hairStyle).toBe('Taper'); });
  it('the server gave no answer: the device’s own look opens and nothing is written over it, and an adult cannot save it over the account', async () => {
    for (const adult of [false, true]) for (const down of ['offline', 500] as const) {
      const was = JSON.stringify(kept()), r = rig({ adult, down }, was), m = await closet(adult); expect(r.now(), `${adult} ${down}`).toBe(was);
      if (adult) { button(tree(m), /Save Look/).props.onClick(); await flush(); expect(r.posts).toHaveLength(0); expect(toast.error).toHaveBeenCalled(); }
    }
  });
  it('an account with no saved character on a device that keeps one: it asks, and opening, leaving or starting fresh changes nothing on the device', async () => {
    const was = JSON.stringify(kept()), r = rig({ adult: true }, was), m = await closet(true); expect(r.now()).toBe(was); expect(r.posts).toHaveLength(0);
    button(tree(m), /^Start fresh$/).props.onClick(); await flush(); expect(findAll(tree(m), (el) => el.props.role === 'dialog')).toHaveLength(0);
    const hair = async (st: string) => { findAll(tree(m), (el) => el.props.label === 'Hair' && typeof el.props.onClick === 'function')[0].props.onClick(); await flush(); findAll(tree(m), (el) => typeof el.props.onStyle === 'function')[0].props.onStyle(st); await flush(); };
    await hair('Taper'); expect(r.now()).toBe(was); expect(r.posts).toHaveLength(0);
    button(tree(m), /Save Look/).props.onClick(); await flush(); expect(r.posts).toHaveLength(1); expect(JSON.stringify(r.posts[0].body)).not.toMatch(/6F4321|NOVA/); expect(JSON.parse(r.now()!).face.hairStyle).toBe('Taper');   // their own save, and only then
  });
  it('Use it: every character from the device opens, nothing is sent until Save Look, and then all of them are', async () => {
    const was = JSON.stringify(kept()), r = rig({ adult: true }, was), m = await closet(true); button(tree(m), /^Use it$/).props.onClick(); await flush(); expect(r.now()).toBe(was); expect(r.posts).toHaveLength(0);
    button(tree(m), /Save Look/).props.onClick(); await flush(); expect(r.posts).toHaveLength(1); const sent = r.posts[0].body as never as { face: { creatorSlots: CreatorSlotV2[] }; jersey: unknown }; expect(sent.face.creatorSlots.map((s) => [s.id, s.base.hairStyle])).toEqual([['s1', 'Locs'], ['s2', 'Afro'], ['s3', 'Bun']]); expect(sent.jersey).toEqual({ number: 7, name: 'NOVA' });
  });
  it('it asks nobody else: not a player whose look lives on the device, not an account with a saved character, not a device with nothing made on it', async () => {
    const asks = async (server: Server, look: unknown) => { rig(server, look ? JSON.stringify(look) : null); return findAll(tree(await closet(server.adult)), (el) => el.props.role === 'dialog').length; };
    expect(await asks({ adult: true }, kept())).toBe(1); expect(await asks({ adult: false }, kept())).toBe(0); expect(await asks({ adult: true }, null)).toBe(0);
    expect(await asks({ adult: true, face: { ...defaultFace(), hairStyle: 'Taper' } }, kept())).toBe(0); expect(await asks({ adult: true, face: { ...defaultFace(), creatorSlots: [{ ...character('s1', 'Fade'), doc: emptyCreatorDoc() }], activeSlot: 's1' } }, kept())).toBe(0);
    const r = rig({ adult: true }, null); await closet(true); expect(await asks({ adult: true }, JSON.parse(r.now()!))).toBe(0);   // the look the server gave started the device's copy: nothing of the player's in it
  });
});
