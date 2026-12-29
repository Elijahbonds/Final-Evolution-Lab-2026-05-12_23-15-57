import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { studioSaveServer } from '../../tests/helpers/studioProjectStore';
import { deviceSync, fetchAccountApi } from '../nexus-studio/cloudSync';
import { projectFingerprint } from '../nexus-studio/cloudSave';
import { sanitizeProject } from '../nexus-studio/doc';
import { HOME_PROJECT_ID, HomeAccount, homeOfProject, homeProject, keptHome } from './account';
import type { BuildDoc } from './doc';
import { applyEdit } from './edit';
import { loadHome, storeHome } from './save';
import { HOME_TEMPLATES, homeTemplate } from './templates';

const NOW = new Date('2026-12-28T12:00:00Z');
const memory = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
/** A device signed in as someone, over the REAL route handlers and an in-memory table. */
const phone = (s: ReturnType<typeof studioSaveServer>, who: string | null = 'ann') => { const kv = memory(); return { kv, put: (home: BuildDoc) => storeHome({ v: 1, home, spare: null, rev: 1 }, kv), account: new HomeAccount(fetchAccountApi(s.fetchFor(who)), deviceSync(kv), () => keptHome(kv)) }; };
const painted = (d: BuildDoc, col: number): BuildDoc => { const r = applyEdit(d, { do: 'walls', col }); if (!r.ok) throw new Error(r.why); return r.doc; };

describe('a home as a Studio project', () => {
  it('goes through the import gate unchanged, every template, and comes back the same home', () => {
    for (const t of HOME_TEMPLATES) {
      const d = t.make(), p = homeProject(d, NOW), r = sanitizeProject(JSON.parse(JSON.stringify(p)), NOW);
      if (!r.ok) throw new Error(r.error);
      expect(r.dropped).toBe(0); expect(projectFingerprint(r.project)).toBe(projectFingerprint(p)); expect(homeOfProject(r.project)).toEqual(d);
    }
  });
  it('carries no typed word, no date of its own and no name but ours', () => {
    const a = homeProject(homeTemplate('cottage').make(), NOW), b = homeProject(homeTemplate('cottage').make(), new Date('2027-03-01'));
    expect(projectFingerprint(a)).toBe(projectFingerprint(b)); expect([a.name, a.venues[0].name, a.venues[0].objects[0].name]).toEqual(['Your home', 'Your plot', 'Your home']);
  });
  it('a project whose house was taken away in the Studio holds no home', () => { const p = homeProject(homeTemplate('cottage').make(), NOW); p.venues[0].objects = []; expect(homeOfProject(p)).toBeNull(); });
});

describe('the copy on the account', () => {
  it('waits for a tap, then follows the build tool, and a second phone brings it', async () => {
    const s = studioSaveServer({ now: NOW }), a = phone(s), b = phone(s), home = homeTemplate('courtyard').make();
    a.put(home);
    expect(await a.account.follow()).toMatchObject({ state: 'none', can: true, here: true }); expect(s.state.puts).toEqual([]);   // leaving the tool never makes the first copy
    expect(await a.account.keep(0)).toBe(true); expect(await a.account.look()).toMatchObject({ state: 'same', rev: 1 });
    a.put(painted(home, 5)); expect(await a.account.follow()).toMatchObject({ state: 'same', rev: 2 }); expect(await a.account.look()).toMatchObject({ state: 'same', rev: 2 });
    expect(await b.account.look()).toMatchObject({ state: 'other', here: false });
    const got = await b.account.bring(); expect(got).toEqual(painted(home, 5)); b.put(got!); expect(await b.account.look()).toMatchObject({ state: 'same', here: true });
  });
  it('two homes: nothing is sent or taken until the player picks, and a stale phone never writes over a newer copy', async () => {
    const s = studioSaveServer({ now: NOW }), a = phone(s), b = phone(s), home = homeTemplate('cottage').make();
    a.put(home); await a.account.look(); await a.account.keep(0); await b.account.look(); b.put((await b.account.bring())!);
    a.put(painted(home, 3)); await a.account.follow(); b.put(painted(home, 9));
    const n = s.state.puts.length; expect(await b.account.follow()).toMatchObject({ state: 'other', rev: 2 }); expect(s.state.puts.length).toBe(n);
    expect(await b.account.keep(1)).toBe(false);   // the copy moved on since the one b was shown
    expect(await b.account.keep(2)).toBe(true); expect(await a.account.look()).toMatchObject({ state: 'other', rev: 3 });
  });
  it('a device that never kept a home sends nothing, not even the starter cottage', async () => {
    const s = studioSaveServer({ now: NOW }), a = phone(s); expect(loadHome(a.kv).home.template).toBe('cottage');
    expect(await a.account.look()).toMatchObject({ state: 'none', here: false }); expect(await a.account.keep(0)).toBe(false); expect(s.state.puts).toEqual([]);
  });
  it('a home here that cannot be read is no home, and the cottage built after it never goes over the good copy by itself', async () => {
    const s = studioSaveServer({ now: NOW }), a = phone(s), home = homeTemplate('courtyard').make(); a.put(home); await a.account.look(); await a.account.keep(0);
    a.kv.setItem('fel.homes.v1', '{"v":1,"home":{"kind":"broken"}}'); expect(keptHome(a.kv)).toBeNull(); expect(await a.account.look()).toMatchObject({ state: 'other', here: false });
    a.put(painted(homeTemplate('cottage').make(), 4)); const n = s.state.puts.length; expect(await a.account.follow()).toMatchObject({ state: 'other', here: true }); expect(s.state.puts.length).toBe(n);
    expect(await a.account.bring()).toEqual(home);
  });
  it('under 13, an unknown age and a switch that is off may not save; a guest and a lost line answer nothing; the home stays', async () => {
    for (const o of [{ dob: 2016 }, { dob: null }, { enabled: false }]) { const s = studioSaveServer({ now: NOW, ...o }), a = phone(s); a.put(homeTemplate('open').make()); expect(await a.account.look()).toMatchObject({ can: false, state: 'none' }); expect(await a.account.keep(0)).toBe(false); expect(s.store.rows.size).toBe(0); }
    const s = studioSaveServer({ now: NOW }), g = phone(s, null), a = phone(s); expect(await g.account.look()).toBeNull();
    a.put(homeTemplate('open').make()); await a.account.look(); s.state.offline = true; expect(await a.account.keep(0)).toBe(false); expect(await a.account.follow()).toBeNull(); expect(keptHome(a.kv)).toEqual(homeTemplate('open').make());
  });
  it('is only yours, and can be deleted with the switch off', async () => {
    const s = studioSaveServer({ now: NOW }), a = phone(s), z = phone(s, 'zed'); a.put(homeTemplate('cottage').make()); await a.account.look(); await a.account.keep(0);
    expect(await z.account.look()).toMatchObject({ state: 'none' }); expect(await z.account.bring()).toBeNull();
    s.state.enabled = false; await a.account.look(); expect(await a.account.remove()).toBe(true); expect(s.store.rows.get('ann')?.has(HOME_PROJECT_ID)).toBe(false);
  });
  it('homes.account ships 0, and the page loads the account file only behind it', () => {
    expect(readFileSync('lib/homes/knobs.ts', 'utf8')).toMatch(/HOMES_ACCOUNT = 0;/);
    const page = readFileSync('app/play/city/homeAccount.tsx', 'utf8'); expect(page).toMatch(/if \(!signedIn \|\| !homesAccountOn\(\)\) return;/); expect(page).not.toMatch(/import \{[^}]*\} from '@\/lib\/homes\/account'/);
  });
});
