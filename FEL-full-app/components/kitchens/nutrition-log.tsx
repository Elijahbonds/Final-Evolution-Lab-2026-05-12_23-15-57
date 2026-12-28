'use client';

// quality pass 6, item #60: the plain-text meal log and the four rings on the ADULT Fuel floor (components/kitchens/fuel-view.tsx;
// the youth floor never mounts this: lib/kitchens/audience.ts). Behind mirrorLoop.nutritionLog (0 = nothing drawn, read or stored).
//
// Type a meal, see what the in-house parser read (lib/kitchens/nutrition/parse.ts against FEL's own food list), confirm it, and the
// rings add up the confirmed foods. A part the list does not know is shown with a food and an amount to pick, or left out: it adds
// nothing until then. No outside service and no request of any kind; the log stays on this device. The rings fill against the
// athlete's OWN numbers when they type some: FEL sets no target and gives no advice about what to eat.
import { useEffect, useState } from 'react';
import { ptDay } from '@/lib/wallet/dailyKey';
import { FOODS, type ServingUnit } from '@/lib/kitchens/nutrition/foods';
import { PHRASE_MAX_CHARS, amountLine, confirmFood, parseMeal, type ParsedFood, type ParsedMeal, type Unmatched } from '@/lib/kitchens/nutrition/parse';
import {
  RING_IDS, RING_LABEL, RING_UNIT, addConfirmed, readNutritionState, removeRow, ringsFor, rowMacros, setTargets, totalsOf, writeNutritionState,
  type NutritionState, type NutritionStorage, type Ring, type RingId,
} from '@/lib/kitchens/nutrition/rings';
import { COLOR } from '@/lib/design/tokens';
import { nutritionLogOn } from '@/lib/mirror-loop/switches';

export const NUTRITION_COPY = {
  title: 'Meal log',
  sub: 'Type what you ate. Amounts are estimates from FEL\'s own food list.',
  placeholder: '3 eggs, chicken breast, rice',
  read: 'Read it',
  found: 'We read',
  add: 'Add to today',
  unmatched: 'Needs your pick',
  pick: 'Closest food', amount: 'How many', use: 'Use this', drop: 'Leave it out',
  today: 'Today',
  remove: 'Remove',
  targets: 'Your own daily numbers (optional)',
  saveTargets: 'Save my numbers',
  onDevice: 'Your log stays on this device. Nothing is sent. This is a log, not advice about what to eat.',
  empty: 'Nothing logged today.',
} as const;

const RING_COLOUR: Readonly<Record<RingId, string>> = { kcal: COLOR.cyan, proteinG: COLOR.emerald, carbG: COLOR.gold, fatG: COLOR.violetText };
const R = 26, CIRC = 2 * Math.PI * R;

/** The four rings from the day's totals (the tests render this). */
export function RingsView({ rings }: { rings: readonly Ring[] }) {
  return (
    <ul className="grid grid-cols-4 gap-1" data-macro-rings>
      {rings.map((r) => (
        <li key={r.id} data-ring={r.id} data-total={r.total} data-target={r.target ?? ''} className="text-center">
          <svg viewBox="0 0 64 64" className="mx-auto w-full max-w-[72px]" role="img" aria-label={r.text}>
            <circle cx={32} cy={32} r={R} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={6} />
            {r.share !== null && <circle cx={32} cy={32} r={R} fill="none" stroke={RING_COLOUR[r.id]} strokeWidth={6} strokeLinecap="round" strokeDasharray={`${CIRC * r.share} ${CIRC}`} transform="rotate(-90 32 32)" />}
            <text x={32} y={36} textAnchor="middle" fontSize={13} fontWeight={700} fill="white">{r.total}</text>
          </svg>
          <p className="text-[14px] font-bold">{RING_LABEL[r.id]}</p>
          <p className="text-[12px] text-fel-white-65">{r.target ? `of ${r.target} ${RING_UNIT[r.id]}` : RING_UNIT[r.id]}</p>
        </li>
      ))}
    </ul>
  );
}

function UnmatchedRow({ part, onUse, onDrop }: { part: Unmatched; onUse: (f: ParsedFood) => void; onDrop: () => void }) {
  const [foodId, setFoodId] = useState(FOODS[0].id);
  const [qty, setQty] = useState('1');
  const food = FOODS.find((x) => x.id === foodId) ?? FOODS[0];
  const units = Object.keys(food.grams) as ServingUnit[];
  const [unit, setUnit] = useState<ServingUnit>(food.serving.unit);
  const useUnit = units.includes(unit) ? unit : food.serving.unit;
  const picked = confirmFood(part.text, foodId, qty, useUnit);
  const field = 'min-h-11 rounded-md border border-fel-wire-20 bg-transparent px-2 text-[16px] text-white';
  return (
    <li data-unmatched={part.why} className="rounded-xl border border-fel-gold/40 px-3 py-2">
      <p className="text-[16px] font-bold">&ldquo;{part.text}&rdquo;</p>
      <p className="text-[14px] text-fel-white-75">{part.line}</p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-[14px] text-fel-white-80">{NUTRITION_COPY.pick}
          <select className={field} value={foodId} onChange={(e) => { setFoodId(e.target.value); const nf = FOODS.find((x) => x.id === e.target.value); if (nf) setUnit(nf.serving.unit); }}>
            {FOODS.map((x) => <option key={x.id} value={x.id} className="bg-fel-bg">{x.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-[14px] text-fel-white-80">{NUTRITION_COPY.amount}
          <span className="flex gap-1">
            <input className={`${field} w-16`} type="number" inputMode="decimal" min={0.25} step={0.25} value={qty} onChange={(e) => setQty(e.target.value)} />
            <select className={field} value={useUnit} onChange={(e) => setUnit(e.target.value as ServingUnit)} aria-label="Measure">
              {units.map((u) => <option key={u} value={u} className="bg-fel-bg">{u}</option>)}
            </select>
          </span>
        </label>
        <button type="button" className="inline-flex min-h-11 items-center rounded-md border border-fel-wire-20 px-3 text-[14px] font-bold disabled:opacity-50" disabled={!picked} onClick={() => { if (picked) onUse(picked); }}>{NUTRITION_COPY.use}</button>
        <button type="button" className="inline-flex min-h-11 items-center rounded-md border border-fel-wire-20 px-3 text-[14px] font-bold" onClick={onDrop}>{NUTRITION_COPY.drop}</button>
      </div>
    </li>
  );
}

export function NutritionLog({ store, now = () => new Date() }: { store?: NutritionStorage | null; now?: () => Date }) {
  const on = nutritionLogOn();
  const [state, setState] = useState<NutritionState | null>(null);
  const [phrase, setPhrase] = useState('');
  const [draft, setDraft] = useState<ParsedMeal | null>(null);
  const [targets, setTargetFields] = useState<Record<RingId, string>>({ kcal: '', proteinG: '', carbG: '', fatG: '' });
  useEffect(() => {
    if (!on) return;
    const s = store === undefined ? readNutritionState() : readNutritionState(store);
    setState(s);
    setTargetFields({ kcal: String(s.targets?.kcal ?? ''), proteinG: String(s.targets?.proteinG ?? ''), carbG: String(s.targets?.carbG ?? ''), fatG: String(s.targets?.fatG ?? '') });
  }, [on, store]);
  if (!on || !state) return null;
  const today = ptDay(now());
  const keep = (next: NutritionState) => { if (next === state) return; if (store === undefined) writeNutritionState(next); else writeNutritionState(next, store); setState(next); };
  const rows = state.days[today] ?? [];
  const rings = ringsFor(totalsOf(rows), state.targets);
  const field = 'min-h-11 rounded-md border border-fel-wire-20 bg-transparent px-3 text-[16px] text-white';
  const button = 'inline-flex min-h-11 items-center justify-center rounded-md border border-fel-wire-20 px-4 text-[14px] font-bold disabled:opacity-50';
  return (
    <section data-testid="nutrition-log" className="fel-panel mt-4 rounded-2xl p-4 text-white">
      <h2 className="text-[16px] font-bold">{NUTRITION_COPY.title}</h2>
      <p className="mt-1 text-[14px] text-fel-white-70">{NUTRITION_COPY.sub}</p>
      <div className="mt-3"><RingsView rings={rings} /></div>
      <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setDraft(parseMeal(phrase)); }}>
        <label className="grid min-w-0 flex-1 gap-1 text-[14px] text-fel-white-80">{NUTRITION_COPY.title}
          <input className={field} type="text" maxLength={PHRASE_MAX_CHARS} placeholder={NUTRITION_COPY.placeholder} value={phrase} onChange={(e) => setPhrase(e.target.value)} />
        </label>
        <button type="submit" className={button} disabled={!phrase.trim()}>{NUTRITION_COPY.read}</button>
      </form>
      {draft && (draft.foods.length > 0 || draft.unmatched.length > 0) && (
        <div className="mt-3 space-y-2" data-meal-draft>
          {draft.foods.length > 0 && (
            <>
              <p className="text-[14px] font-bold text-fel-white-80">{NUTRITION_COPY.found}</p>
              <ul className="space-y-1">{draft.foods.map((f, i) => <li key={i} data-parsed={f.foodId} className="text-[16px]">{amountLine(f)} · about {f.macros.kcal} kcal</li>)}</ul>
              <button type="button" className={button} onClick={() => { keep(addConfirmed(state, today, draft.foods)); setDraft({ foods: [], unmatched: draft.unmatched }); setPhrase(''); }}>{NUTRITION_COPY.add}</button>
            </>
          )}
          {draft.unmatched.length > 0 && (
            <>
              <p className="text-[14px] font-bold text-fel-gold">{NUTRITION_COPY.unmatched}</p>
              <ul className="space-y-2">
                {draft.unmatched.map((u, i) => (
                  <UnmatchedRow key={`${u.text}${i}`} part={u}
                    onUse={(f) => { keep(addConfirmed(state, today, [f])); setDraft({ foods: draft.foods, unmatched: draft.unmatched.filter((_, k) => k !== i) }); }}
                    onDrop={() => setDraft({ foods: draft.foods, unmatched: draft.unmatched.filter((_, k) => k !== i) })} />
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      <h3 className="mt-4 text-[16px] font-bold">{NUTRITION_COPY.today}</h3>
      {rows.length ? (
        <ul className="mt-1 space-y-1" data-day-rows>
          {rows.map((r) => (
            <li key={r.id} data-row={r.foodId} className="flex items-center justify-between gap-2 text-[16px]">
              <span>{r.label} · about {Math.round(r.grams)} g · {rowMacros(r).kcal} kcal</span>
              <button type="button" className="inline-flex min-h-11 items-center rounded-md border border-fel-wire-20 px-3 text-[14px] font-bold" onClick={() => keep(removeRow(state, today, r.id))} aria-label={`${NUTRITION_COPY.remove} ${r.label}`}>{NUTRITION_COPY.remove}</button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-1 text-[14px] text-fel-white-65">{NUTRITION_COPY.empty}</p>}
      <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); keep(setTargets(state, targets)); }}>
        <p className="w-full text-[14px] font-bold text-fel-white-80">{NUTRITION_COPY.targets}</p>
        {RING_IDS.map((id) => (
          <label key={id} className="grid gap-1 text-[14px] text-fel-white-80">{RING_LABEL[id]} ({RING_UNIT[id]})
            <input className={`${field} w-24`} type="number" inputMode="numeric" min={0} value={targets[id]} onChange={(e) => setTargetFields({ ...targets, [id]: e.target.value })} />
          </label>
        ))}
        <button type="submit" className={button}>{NUTRITION_COPY.saveTargets}</button>
      </form>
      <p className="mt-3 text-[12px] text-fel-white-60">{NUTRITION_COPY.onDevice}</p>
    </section>
  );
}
