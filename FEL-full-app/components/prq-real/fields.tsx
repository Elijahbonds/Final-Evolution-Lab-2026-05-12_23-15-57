'use client';
// One box per number, in the unit the tape, the plate or the watch shows. Text in, a number in the test's own unit out (lib/prq-real/entry.ts).
import { TYPE } from '@/lib/design/type';
import type { Entry, Field, Typed } from '@/lib/prq-real/entry';
import type { Grade } from '@/lib/prq-real/movement';

/** What sits in the boxes: a field's own text, and a second box for inches or seconds (`id.b`). */
export type Texts = Record<string, string>;
export type Units = 'us' | 'metric';
const n = (s: string | undefined): number | null => { const x = (s ?? '').trim().replace(',', '.'); return x === '' ? null : /^-?\d*\.?\d+$|^\d+\.$/.test(x) ? Number(x) : Number.NaN; };

/** Empty is null; anything that is not a number is NaN, which the check refuses. */
export function numberOf(f: Field, t: Texts, u: Units): number | null {
  const a = n(t[f.id]), b = n(t[`${f.id}.b`]);
  if (f.kind === 'clock') return a === null && b === null ? null : (b ?? 0) >= 60 ? Number.NaN : (a ?? 0) * 60 + (b ?? 0);
  if (f.kind === 'feet' && u === 'us') return a === null && b === null ? null : ((a ?? 0) * 12 + (b ?? 0)) * 2.54;
  if (a === null) return null;
  return f.kind === 'length' && u === 'us' ? a * 2.54 : f.kind === 'mass' && u === 'us' ? a * 0.45359237 : a;
}
export const typedOf = (e: Entry, t: Texts, u: Units): Typed =>
  Object.fromEntries(e.fields.map((f) => [f.id, f.kind === 'grade' ? (t[f.id] as Grade | undefined) ?? null : numberOf(f, t, u)]));

export const hasUnits = (e: Entry): boolean => e.fields.some((f) => f.kind === 'feet' || f.kind === 'length' || f.kind === 'mass');
export const UNIT_NAMES = (e: Entry): Record<Units, string> => {
  const k = e.fields[0].kind;
  return k === 'mass' ? { us: 'Pounds', metric: 'Kilograms' } : { us: k === 'feet' ? 'Feet and inches' : 'Inches', metric: 'Centimetres' };
};
const parts = (f: Field, u: Units): string[] =>
  (f.kind === 'clock' ? ['min', 's'] : f.kind === 'feet' && u === 'us' ? ['ft', 'in'] : f.kind === 'feet' ? ['cm'] : f.kind === 'length' ? [u === 'us' ? 'in' : 'cm'] : f.kind === 'mass' ? [u === 'us' ? 'lb' : 'kg'] : f.kind === 'seconds' ? ['s'] : f.kind === 'metres' ? ['m'] : ['']);
const SPOKEN: Record<string, string> = { min: 'minutes', s: 'seconds', ft: 'feet', in: 'inches', cm: 'centimetres', lb: 'pounds', kg: 'kilograms', m: 'metres', '': '' };

export function FieldBox({ f, e, texts, units, set, bad, errorId }: {
  f: Field; e: Entry; texts: Texts; units: Units; set: (key: string, v: string) => void; bad: boolean; errorId: string;
}) {
  if (f.kind === 'grade') {
    return (
      <fieldset aria-describedby={bad ? errorId : undefined}>
        <legend className={`${TYPE.body} mb-2 font-bold text-white`}>{f.label}</legend>
        <div className="flex flex-col gap-2">
          {(['meets', 'borderline', 'notYet'] as const).map((g, i) => (
            <label key={g} className="fel-press flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-fel-wire-15 px-4 py-2 text-fel-soft [&:has(:checked)]:border-fel-cyan [&:has(:checked)]:bg-fel-wash-10 [&:has(:checked)]:text-white [&:has(:focus-visible)]:outline [&:has(:focus-visible)]:outline-2 [&:has(:focus-visible)]:outline-offset-2 [&:has(:focus-visible)]:outline-fel-focus">
              <input id={i === 0 ? `f-${f.id}` : undefined} type="radio" name={`f-${f.id}`} checked={texts[f.id] === g} onChange={() => set(f.id, g)} className="peer sr-only" />
              <span aria-hidden className="grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 border-fel-dim peer-checked:border-fel-cyan peer-checked:bg-fel-cyan" />
              <span className={TYPE.body}>{e.grades?.[g]}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  const ps = parts(f, units);
  return (
    <div>
      <label htmlFor={`f-${f.id}`} className={`${TYPE.body} mb-1.5 block font-bold text-white`}>{f.label}{f.optional && <span className="font-normal text-fel-dim"> if you took it</span>}</label>
      <div className="flex items-center gap-2">
        {ps.map((p, i) => {
          const key = i ? `${f.id}.b` : f.id;
          return (
            <span key={key} className="flex items-center gap-2">
              <input id={`f-${key}`} inputMode={f.kind === 'count' ? 'numeric' : 'decimal'} autoComplete="off" value={texts[key] ?? ''} onChange={(ev) => set(key, ev.target.value)}
                aria-label={ps.length > 1 || p ? `${f.label}, ${SPOKEN[p]}` : undefined} aria-invalid={bad || undefined} aria-describedby={bad ? errorId : undefined}
                className={`fel-input !text-[22px] font-bold tabular-nums ${ps.length > 1 ? '!w-20' : '!w-32'} ${bad ? '!border-fel-crimson' : ''}`} />
              {p && <span aria-hidden className={`${TYPE.body} text-fel-soft`}>{p}</span>}
            </span>
          );
        })}
      </div>
    </div>
  );
}
