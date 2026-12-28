// quality pass 5, item #52: SAVE AND LOAD ROUND TRIPS, against the persistence code the app already runs. For builder looks, progress
// and settings: what is saved comes back identical after a reload, and (where the owner's rules let it leave the device) on a second
// device after sign-in. Where a rule keeps something on one device, the test pins that too, so the difference is known, not a surprise.
//
// "A reload" = the same device storage read again from nothing. "A second device" = a fresh, empty storage plus whatever the account
// holds on the server (here: the JSON the server would store, or the story's cloud API faked the way its own tests fake it).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultEquipped, defaultFace, defaultJersey, type FaceConfig } from '@/lib/closet/wearable-catalog';
import { LOCAL_LOOK_KEY, mergeLocalLook, readConsent, readLocalLook, writeConsent, writeLocalLook, type StoredLook } from '@/lib/creator/localLook';
import { decideLookHold, holdEquipped, holdFace, holdFrame, holdJersey } from '@/lib/creator/lookPrivacy';
import { defaultHoopsBuild, readHoopsBuild, viewOf, type HoopsBuild } from '@/lib/creator/hoops/hoopsBuild';
import { emit, readRecord } from '@/lib/creator/CreatorRecord';
import { emptyAdventureSave, type AdventureSave } from '@/lib/babylon/adventure/contracts';
import { ADVENTURE_SAVE_KEY, loadAdventureSave, storeAdventureSave, type SaveStorage } from '@/lib/babylon/adventure/save/deviceStore';
import { adventureSavePolicy } from '@/lib/babylon/adventure/save/policy';
import { saveFingerprint, syncOnLoad, type AdventureCloudApi } from '@/lib/babylon/adventure/save/cloudSync';
import { MOTION_KEY, readMotionPref, writeMotionPref } from '@/lib/a11y/reducedMotion';
import { COLOR_VISION_KEY, readColorVision, writeColorVision } from '@/lib/a11y/colorVision';
import { keepGrade, lastGrade } from '@/lib/performance-grade/store';
import { countRun, dailyChallenges, emptyChallengeState, readChallengeState, utcDay, writeChallengeState } from './challenges';
import { addMinutes, emptyYearState, readYearState, setTarget, writeYearState } from './consistency';
import { readShareOptIn, writeShareOptIn } from './playerCard';

/** One device's storage. */
function device(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, String(v)); }, removeItem: (k: string) => { m.delete(k); } };
}
type Device = ReturnType<typeof device>;
/** Open the app on a device: the modules that read `window.localStorage` see this one. */
const openOn = (d: Device) => vi.stubGlobal('window', { localStorage: d, location: { search: '' } });
/** What a server row holds: JSON in, JSON out. */
const viaServer = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

afterEach(() => vi.unstubAllGlobals());

const FACE: FaceConfig = { ...defaultFace(), skinTone: '#8D5524', faceShape: 'Square', hairStyle: 'Locs', hairColor: '#2B1B0E', eyeShape: 'Hooded', eyeColor: '#4A6B4A', brows: 'Bold', mouth: 'Full', nose: 'Wide', sliders: { faceSquare: 0.6, jawOpen: 0.2 } };
const LOOK: StoredLook = {
  face: FACE, heightScale: 108, buildScale: 94,
  equipped: { headwear: 'band_flow', tops: 'top_bonds', shorts: 'shorts_glitch', shoes: 'shoes_evo', accessory: 'acc_sleeve' },
  jersey: { number: 23, name: 'ACE' }, animations: { celebration: 'flex', idle: null },
  gear: { tops: 'Bonds Signature Jersey' }, accessories: { sleeve: 'Power Sleeve' }, appearance: { skinTone: '#8D5524', jaw: 40 }, plate: 'ACE',
};

describe('builder looks', () => {
  it('reload: the look and the consent the device keeps come back identical', () => {
    const a = device();
    openOn(a);
    writeLocalLook(LOOK);
    writeConsent({ saveLookNumbers: true, modelTraining: true });
    openOn(device(Object.fromEntries(a.m)));   // the same storage, read by a fresh page
    expect(readLocalLook()).toEqual(LOOK);
    expect(readConsent()).toEqual({ saveLookNumbers: true, modelTraining: true });
    // saving the same look again changes nothing (no drift on a second save)
    writeLocalLook(readLocalLook()!);
    expect(JSON.parse(window.localStorage.getItem(LOCAL_LOOK_KEY)!)).toEqual(LOOK);
  });
  it('a consent that was never given reads as off, and training cannot be on without the numbers', () => {
    openOn(device());
    expect(readConsent()).toEqual({ saveLookNumbers: false, modelTraining: false });
    writeConsent({ saveLookNumbers: false, modelTraining: true });
    expect(readConsent()).toEqual({ saveLookNumbers: false, modelTraining: false });
  });
  it('second device, a verified adult who saves numbers: the whole look comes back identical from the account', () => {
    const hold = decideLookHold(true, true, false);
    const row = viaServer({
      face: holdFace(FACE, hold), frame: holdFrame({ heightScale: LOOK.heightScale, buildScale: LOOK.buildScale }, hold),
      equipped: holdEquipped(LOOK.equipped!, hold), jersey: holdJersey(LOOK.jersey!, hold),
    });
    openOn(device());                           // device B: nothing on it
    expect(readLocalLook()).toBeNull();
    const merged = mergeLocalLook(row.face, row.frame, readLocalLook(), hold);
    expect(merged).toEqual({ face: FACE, heightScale: 108, buildScale: 94 });
    expect(row.equipped).toEqual(LOOK.equipped);
    expect(row.jersey).toEqual(LOOK.jersey);
  });
  it('second device, an adult who did not opt in to numbers: the look comes back, the body-shape numbers stay on the first device', () => {
    const hold = decideLookHold(true, false, false);
    const row = viaServer({ face: holdFace(FACE, hold), frame: holdFrame({ heightScale: 108, buildScale: 94 }, hold) });
    const onB = mergeLocalLook(row.face, row.frame, null, hold);
    const { sliders: _s, ...faceNoNumbers } = FACE;
    expect(onB.face).toEqual(faceNoNumbers);
    expect([onB.heightScale, onB.buildScale]).toEqual([100, 100]);
    // back on the first device, its own copy puts the numbers back
    expect(mergeLocalLook(row.face, row.frame, LOOK, hold)).toEqual({ face: FACE, heightScale: 108, buildScale: 94 });
  });
  it('under 18 (owner rule): the look never leaves the device, so reload keeps it and a second device starts from the defaults', () => {
    const hold = decideLookHold(false, true, true);
    expect(hold).toEqual({ adult: false, uploadFace: false, uploadLook: false, uploadNumbers: false, modelTraining: false });
    const row = viaServer({ face: holdFace(FACE, hold), frame: holdFrame({ heightScale: 108, buildScale: 94 }, hold), equipped: holdEquipped(LOOK.equipped!, hold), jersey: holdJersey(LOOK.jersey!, hold) });
    expect(row).toEqual({ face: defaultFace(), frame: { heightScale: 100, buildScale: 100 }, equipped: defaultEquipped(), jersey: defaultJersey() });
    // reload on the same device: identical, from the device copy
    expect(mergeLocalLook(row.face, row.frame, LOOK, hold)).toEqual({ face: FACE, heightScale: 108, buildScale: 94 });
    // a second device has no copy: the defaults (by the rule, not by a bug)
    expect(mergeLocalLook(row.face, row.frame, null, hold).face).toEqual(defaultFace());
  });
});

describe('progress', () => {
  it('the hoops build: saved to the account, read on a reload and on a second device, identical, and it plays the same', () => {
    const build: HoopsBuild = {
      ...defaultHoopsBuild(), position: 'guard', heightIn: 74, steps: { speed: 6, handle: 9, shooting: 12, finishing: 3, defense: 0 },
      points: { earned: 48, through: '2026-12-21T19:30:00.000Z', day: '2026-12-21', dayEarned: 8 },
    };
    const reloaded = readHoopsBuild(viaServer(build));
    expect(reloaded).toEqual({ build, fromFuture: false });
    const secondDevice = readHoopsBuild(viaServer(reloaded.build)).build;   // read, saved again unchanged, read elsewhere
    expect(secondDevice).toEqual(build);
    const now = new Date('2026-12-22T10:00:00Z');
    expect(viewOf(secondDevice, null, now)).toEqual(viewOf(build, null, now));
    // a newer build's save is still read and flagged, so an older page never writes over it
    expect(readHoopsBuild({ ...viaServer(build), v: 99 })).toEqual({ build, fromFuture: true });
  });
  it('the story: stored on the device, loaded back identical after a reload', () => {
    const a = device();
    const save = emptyAdventureSave(1_000);
    save.player.xp = 420; save.story.chapterId = 'ch01'; save.story.beatId = 'b3'; save.story.clearedBosses = ['warden'];
    const stored = storeAdventureSave(save, { now: 2_000, storage: a, policy: adventureSavePolicy({ signedIn: false }) });
    expect(stored.status).toBe('stored');
    const again = loadAdventureSave({ now: 9_000, storage: device(Object.fromEntries(a.m)) });
    expect(again.status).toBe('loaded');
    expect(again.save).toEqual(stored.save);
    expect([again.save.player.xp, again.save.story.beatId, again.save.story.clearedBosses]).toEqual([420, 'b3', ['warden']]);
    // stored again unchanged: the same document apart from the write time
    const twice = storeAdventureSave(again.save, { now: 9_000, storage: a, policy: adventureSavePolicy({ signedIn: false }) });
    expect(saveFingerprint(twice.save!)).toBe(saveFingerprint(stored.save!));
  });
  it('the story on a second device (a signed-in adult, cloud save on): device A pushes, device B pulls the identical save', async () => {
    let row: { save: AdventureSave; rev: string } | null = null;
    let n = 0;
    const api: AdventureCloudApi = {
      get: async () => ({ status: 200, body: { account: 'acct1', save: row?.save ?? null, rev: row?.rev ?? null } }),
      put: async (b: { baseRev: string | null; save: AdventureSave }) => {
        if ((row?.rev ?? null) !== b.baseRev) return { status: 409, body: { error: 'conflict', account: 'acct1', current: { save: row?.save ?? null, rev: row?.rev ?? null } } };
        row = { save: viaServer(b.save), rev: `2026-12-22T00:00:00.${String(++n).padStart(3, '0')}Z` };
        return { status: 200, body: { account: 'acct1', rev: row.rev } };
      },
    } as AdventureCloudApi;
    const a = device(), b = device();
    const save = emptyAdventureSave(1_000);
    save.player.xp = 777; save.story.chapterId = 'ch01'; save.story.beatId = 'b5';
    const onA = storeAdventureSave(save, { now: 2_000, storage: a, policy: adventureSavePolicy({ signedIn: true, verifiedAdult: true, serverEnabled: true }) }).save!;
    expect(await syncOnLoad({ api, now: 3_000, storage: a as SaveStorage })).toMatchObject({ where: 'account', did: 'push' });
    expect(await syncOnLoad({ api, now: 4_000, storage: b as SaveStorage })).toMatchObject({ where: 'account', did: 'pull' });
    const onB = loadAdventureSave({ now: 5_000, storage: b }).save;
    expect(saveFingerprint(onB)).toBe(saveFingerprint(onA));
    expect([onB.player.xp, onB.story.beatId]).toEqual([777, 'b5']);
    expect(JSON.parse(b.getItem(ADVENTURE_SAVE_KEY)!).player.xp).toBe(777);
    // and back on A after B plays on: A pulls B's progress
    const further = { ...onB, player: { ...onB.player, xp: 900 } };
    storeAdventureSave(further, { now: 6_000, storage: b, policy: adventureSavePolicy({ signedIn: true, verifiedAdult: true, serverEnabled: true }) });
    await syncOnLoad({ api, now: 7_000, storage: b as SaveStorage });
    await syncOnLoad({ api, now: 8_000, storage: a as SaveStorage });
    expect(loadAdventureSave({ now: 9_000, storage: a }).save.player.xp).toBe(900);
  });
  it('the story for a teen, a guest or an unknown age stays on the one device (owner 2026-12-03)', () => {
    for (const who of [{ signedIn: false }, { signedIn: true, verifiedAdult: false }, { signedIn: true, verifiedAdult: null }, { signedIn: true }]) {
      expect(adventureSavePolicy({ ...who, serverEnabled: true }), JSON.stringify(who)).toMatchObject({ device: true, server: false });
    }
  });
  it('the creator record (what you have tried) survives a reload on its device', () => {
    const a = device();
    openOn(a);
    emit({ kind: 'session', discipline: 'hoops' } as never);
    const first = readRecord();
    expect(first).not.toBeNull();
    openOn(device(Object.fromEntries(a.m)));
    expect(readRecord()).toEqual(first);
  });
  it('this pass\'s device progress (last grade, challenges, the year, the card opt-in) survives a reload', () => {
    const a = device();
    const T = Date.parse('2026-12-22T18:00:00Z');
    keepGrade('hoops1v1', { letter: 'B+', score: 81.2, at: T }, a);
    const [c] = dailyChallenges(utcDay(T));
    const ch = countRun(emptyChallengeState(T), { mode: c.modes[0], accepted: true, sessionId: 's1', score: 11, stats: { [c.stats[0]]: 2 } }, T).state;
    writeChallengeState(ch, a);
    const year = setTarget(addMinutes(emptyYearState(), '2026-12-22', 45), { date: '2027-02-01', kind: 'opener' }, '2026-12-22');
    writeYearState(year, a);
    writeShareOptIn(true, a);
    const again = device(Object.fromEntries(a.m));
    expect(lastGrade('hoops1v1', again)).toEqual({ letter: 'B+', score: 81.2, at: T });
    expect(readChallengeState(T, again)).toEqual(ch);
    expect(readYearState(again)).toEqual(year);
    expect(readShareOptIn(again)).toBe(true);
    // a second device starts clean: these are device-kept (no account store exists for them)
    const b = device();
    expect(lastGrade('hoops1v1', b)).toBeNull();
    expect(readChallengeState(T, b)).toEqual(emptyChallengeState(T));
    expect(readYearState(b)).toEqual(emptyYearState());
    expect(readShareOptIn(b)).toBe(false);
  });
});

describe('settings', () => {
  it('reload: reduced motion and colour vision come back as chosen', () => {
    const a = device();
    openOn(a);
    writeMotionPref('reduce'); writeColorVision('deuteranopia');
    expect([a.getItem(MOTION_KEY), a.getItem(COLOR_VISION_KEY)]).toEqual(['reduce', 'deuteranopia']);
    openOn(device(Object.fromEntries(a.m)));
    expect(readMotionPref()).toBe('reduce');
    expect(readColorVision()).toBe('deuteranopia');
    writeMotionPref('full'); writeColorVision('off');
    expect(readMotionPref()).toBe('full'); expect(readColorVision()).toBe('off');
  });
  it('a stored value that is not a real choice reads as the default, never as a broken setting', () => {
    openOn(device({ [MOTION_KEY]: 'sideways', [COLOR_VISION_KEY]: '<script>' }));
    expect(readMotionPref()).toBe('system'); expect(readColorVision()).toBe('off');
  });
  it('FINDING, pinned: settings are kept per device. A second device starts from the defaults (there is no account store for them)', () => {
    const a = device();
    openOn(a);
    writeMotionPref('reduce'); writeColorVision('protanopia');
    openOn(device());                                                    // sign in on another device
    expect(readMotionPref()).toBe('system');
    expect(readColorVision()).toBe('off');
  });
});
