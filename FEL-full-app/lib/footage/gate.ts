// gate — MAY THIS CLIP BE EXPORTED? Three readings, one answer, and the reasons in plain words:
//   the capture guide (guide.ts), the fidelity to what was tracked (fidelity.ts), and the library's own clip-quality
//   reading (lib/babylon/anim/authored/clipQuality.ts, the measure scripts/library-clip-quality-tests.ts guards every
//   exercise loop with) on each kit body. A captured clip gets no allowance for being a capture.
import type { FailKind, Reading } from '@/lib/babylon/anim/authored/clipQuality';
import { FIDELITY_GATE, type Fidelity } from './fidelity';
import type { GuideResult } from './guide';
import type { ClipKind } from './toClip';

export interface GateInput { kind: ClipKind; guide: GuideResult; fidelity: Fidelity; readings: { body: string; reading: Reading }[] }
export interface GateResult { ok: boolean; reasons: string[] }

const WHY: Record<FailKind, string> = {
  seam: 'the loop does not close: its last picture is not its first',
  pop: 'a joint jumps for one picture',
  trunk: 'a hand or an elbow passes through the trunk',
  head: 'a hand passes through the head',
  legs: 'one leg passes through the other',
  planter: 'a planted foot would be dragged',
  wander: 'an elbow leaves its pad',
  'does-not-build': 'the clip does not build on this body',
};
/** The checks that do not apply: a one-shot has no seam, and no captured clip has an elbow pad. */
export const skipped = (kind: ClipKind): FailKind[] => (kind === 'loop' ? ['wander'] : ['seam', 'wander']);

export function gate(i: GateInput): GateResult {
  const reasons: string[] = [];
  for (const r of i.guide.reasons) reasons.push(`Capture guide: ${r}`);
  const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;
  if (!Number.isFinite(i.fidelity.mean) || !Number.isFinite(i.fidelity.p95)) reasons.push('Fidelity: the clip could not be compared with what was filmed.');
  else if (i.fidelity.mean > FIDELITY_GATE.mean || i.fidelity.p95 > FIDELITY_GATE.p95)
    reasons.push(`Fidelity: the clip sits ${pct(i.fidelity.mean)} of the body's size from what was filmed on average (limit ${pct(FIDELITY_GATE.mean)}) and ${pct(i.fidelity.p95)} at its worst twentieth (limit ${pct(FIDELITY_GATE.p95)}); furthest at the ${i.fidelity.worst.joint}.`);
  if (!i.readings.length) reasons.push('Clip quality: the clip was not read on any body.');
  for (const { body, reading } of i.readings) {
    const fails = reading.fails.filter((f) => !skipped(i.kind).includes(f));
    if (fails.length) reasons.push(`Clip quality on the ${body} body: ${fails.map((f) => WHY[f]).join('; ')}.`);
  }
  return { ok: reasons.length === 0, reasons };
}
