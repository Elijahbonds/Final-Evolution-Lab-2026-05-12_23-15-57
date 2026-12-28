import { describe, expect, it } from 'vitest';
import { FIRST_PARTY_LICENCES } from '@/lib/credits/credits';
import { DOES_NOT_BUILD, type Reading } from '@/lib/babylon/anim/authored/clipQuality';
import { filmJump } from './fixtures';
import { pickAthlete } from './pick';
import { checkGuide } from './guide';
import { cleanTake } from './cleanup';
import { toClip } from './toClip';
import { fidelityOfKeys } from './fidelity';
import { gate, skipped } from './gate';
import { CAPTURED_CLIP_DIR, CAPTURE_LICENCE, buildCapturedClip, consentErrors, slug } from './exportClip';

const clean: Reading = { ...DOES_NOT_BUILD, frames: 60, fails: [], score: 0 };
function made(o: Parameters<typeof filmJump>[0] = { noise: 1, seed: 2 }, fps = 60) {
  const s = filmJump(o, fps), picked = pickAthlete(s.take), guide = checkGuide(s.take, picked);
  const c = cleanTake(picked.frames, s.take, s.take.frames.map((f) => f.repeat)), clip = toClip(c, { kind: 'one-shot' });
  return { guide, clip, fidelity: fidelityOfKeys(c, clip.keys, clip.window) };
}
const consent = { who: 'the owner', agreed: true, adult: true, ownFootage: true, date: '2026-12-26' };

describe('footage: the gate', () => {
  it('passes a clip that meets the guide, stays on its tracking and reads clean on both bodies', () => {
    const m = made();
    expect(gate({ kind: 'one-shot', ...m, readings: [{ body: 'male', reading: clean }, { body: 'female', reading: clean }] })).toEqual({ ok: true, reasons: [] });
  });
  it('refuses on the guide, on fidelity and on the clip-quality reading, each in words', () => {
    const m = made({ noise: 1, seed: 2, repeats: true }, 30);
    const g = gate({ kind: 'one-shot', ...m, fidelity: { ...m.fidelity, mean: 0.09, p95: 0.2 }, readings: [{ body: 'male', reading: { ...clean, fails: ['pop', 'planter'] } }, { body: 'female', reading: clean }] });
    expect(g.ok).toBe(false);
    expect(g.reasons.some((r) => /^Capture guide: .*repeats/.test(r))).toBe(true);
    expect(g.reasons.some((r) => /^Fidelity: the clip sits 9% .*limit 6%/.test(r))).toBe(true);
    expect(g.reasons).toContain('Clip quality on the male body: a joint jumps for one picture; a planted foot would be dragged.');
  });
  it('a one-shot has no seam to fail; a loop does; an unread clip does not pass', () => {
    const m = made(), seam = [{ body: 'male', reading: { ...clean, fails: ['seam' as const] } }];
    expect(gate({ kind: 'one-shot', ...m, readings: seam }).ok).toBe(true);
    expect(gate({ kind: 'loop', ...m, readings: seam }).reasons[0]).toMatch(/the loop does not close/);
    expect(gate({ kind: 'one-shot', ...m, readings: [] }).ok).toBe(false);
    expect(skipped('loop')).toEqual(['wander']);
    expect(gate({ kind: 'one-shot', ...m, sizeChange: 0.7, readings: [{ body: 'male', reading: clean }] }).reasons[0]).toMatch(/toward the camera or goes away/);
    expect(gate({ kind: 'one-shot', ...m, sizeChange: 1.05, readings: [{ body: 'male', reading: clean }] }).ok).toBe(true);
    expect(gate({ kind: 'one-shot', ...m, fidelity: { ...m.fidelity, mean: NaN }, readings: [{ body: 'male', reading: clean }] }).reasons).toEqual(['Fidelity: the clip could not be compared with what was filmed.']);
  });
});

describe('footage: the exported file', () => {
  const pass = { ok: true, reasons: [] };
  it('needs the whole consent note', () => {
    const m = made(), base = { move: 'Jump shot', clip: m.clip, gate: pass, fidelity: m.fidelity, facts: m.guide.facts, bodiesRead: ['male', 'female'] };
    expect(buildCapturedClip(base)).toEqual({ ok: false, reasons: [expect.stringMatching(/consent note is needed/)] });
    expect(consentErrors({ ...consent, adult: false })).toEqual(['Only adults. A video of anyone under 18 is not used.']);
    expect(consentErrors({ ...consent, ownFootage: false })[0]).toMatch(/Never someone else's video/);
    expect(consentErrors({ ...consent, agreed: false })[0]).toMatch(/has to have agreed/);
    expect(consentErrors({ ...consent, who: ' ' })[0]).toMatch(/Say who/);
    expect(consentErrors({ ...consent, date: 'last week' })[0]).toMatch(/YYYY-MM-DD/);
    expect(buildCapturedClip({ ...base, consent: { ...consent, adult: false } }).ok).toBe(false);
  });
  it('is not built for a clip the gate refused, and carries the gate\'s reasons', () => {
    const m = made();
    const r = buildCapturedClip({ move: 'Jump', clip: m.clip, gate: { ok: false, reasons: ['Fidelity: off.'] }, fidelity: m.fidelity, facts: m.guide.facts, bodiesRead: [], consent });
    expect(r).toEqual({ ok: false, reasons: ['Fidelity: off.'] });
  });
  it('lands switched off, credited, in the folder nothing reads, with numbers and short text only', () => {
    const m = made();
    const r = buildCapturedClip({ move: 'Jump shot, off the catch', clip: m.clip, gate: pass, fidelity: m.fidelity, facts: m.guide.facts, bodiesRead: ['male', 'female'], consent, now: new Date('2026-12-27T10:00:00Z') });
    if (!r.ok) throw new Error(r.reasons.join(' '));
    expect(r.path).toBe(`${CAPTURED_CLIP_DIR}/cap_jump_shot_off_the_catch.json`);
    expect(r.file.enabled).toBe(false);
    expect(r.file.credit.licence).toBe(CAPTURE_LICENCE);
    expect(FIRST_PARTY_LICENCES).toContain(CAPTURE_LICENCE);
    expect(r.file.consent).toEqual(consent);
    expect(r.file.createdAt).toBe('2026-12-27');
    expect(Object.keys(r.file).sort()).toEqual(['consent', 'createdAt', 'credit', 'duration', 'enabled', 'kind', 'mirrored', 'move', 'name', 'poseKeys', 'quality', 'root', 'source', 'v', 'weak']);
    // never a picture, a landmark or a file name
    expect(JSON.stringify(r.file)).not.toMatch(/landmark|image|\.mp4|\.mov|\.jpg|world/i);
    expect(r.file.poseKeys.length).toBe(m.clip.keys.length);
    expect(slug('  Layup — LEFT foot!  ')).toBe('layup_left_foot');
  });
});
