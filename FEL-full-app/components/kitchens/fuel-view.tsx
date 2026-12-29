'use client';

// FEL Kitchens — the Fuel floor (/kitchens/fuel). Reads the Build snapshot (read-only: this tree's PRQ + the movement
// screen, whose metrics the athlete enters in the Your Build panel until a Mirror scan lands), builds today's MealRx
// through KitchenStore, and shows the day plan, the grocery checklist and the fulfilment paths (list live; Instacart
// behind the key; Drive locked). Never on the Venice court; modes never call this.

import { useEffect, useState } from 'react';
import { Lock, RefreshCw } from 'lucide-react';
import { defaultMetrics, type MovementMetrics } from '@/lib/workout/movement-screen';
import { KitchenStore } from '@/lib/kitchens/KitchenStore';
import { snapshotFromTree } from '@/lib/kitchens/buildSnapshot';
import { LEAK_ONE_LINER } from '@/lib/kitchens/mealRxBuilder';
import { clearMetrics, loadMetrics, saveMetrics } from '@/lib/kitchens/metrics';
import { availablePaths } from '@/lib/kitchens/fulfillment';
import type { FulfillmentPath, MealRx } from '@/lib/kitchens/types';
import { KITCHEN_RECIPES } from '@/lib/kitchens/recipes.seed';
import { ALLERGEN_NOTE, loadAllergies, saveAllergies, type Allergen } from '@/lib/kitchens/allergens';
import { AllergenChips, AllergyPicker } from './allergy-picker';
import { GroceryList } from './grocery-list';
import { YourBuildPanel } from './your-build-panel';
import { prqRealOn } from '@/lib/prq-real/knob';
import { readBodyWho, type BodyWho } from '@/lib/prq-real/mark';
import { scoreForPlay } from '@/lib/prq-real/play';
import { BodyMarkLine, useBodyMark } from '@/components/prq-real/mark';
// quality pass 6 (#60, mirrorLoop.nutritionLog): the meal log and the rings; nothing drawn at 0. Adult floor only (this file).
import { NutritionLog } from './nutrition-log';
import { readPrqDisplay, type PrqDisplay } from '@/lib/prq-display';
import { Title } from '@/components/ui/fel/title';

const THEME_LABEL: Record<string, string> = {
  recovery: 'Recovery', 'protein-rebuild': 'Protein rebuild', 'anti-inflammatory': 'Anti-inflammatory',
  'hydration-electrolyte': 'Hydration + electrolytes', 'carb-timing': 'Carb timing', 'joint-support': 'Joint support',
};
const BAND_LABEL: Record<string, string> = { easy: 'EASY DAY', train: 'TRAIN DAY', hard: 'HARD DAY' };

export function FuelView() {
  // PRQ-REAL (prq.realOn 1): your own body rating beside the plan, or nothing; the plan itself is a training day's, not a seed's
  const [body, setBody] = useState<BodyWho | null>(null), real = prqRealOn(), mark = useBodyMark(body);
  const [rx, setRx] = useState<MealRx | null>(null);
  const [prq, setPrq] = useState<number | null>(null);
  /** QA P0-01: the chip prints the measured PRQ; `prq` above (the profile's seeded number) only feeds the plan. */
  const [shownPrq, setShownPrq] = useState<PrqDisplay | null>(null);
  const [path, setPath] = useState<FulfillmentPath>('list');
  const [error, setError] = useState('');
  const [instacart, setInstacart] = useState<{ available: boolean; url?: string; note?: string }>({ available: false });
  const [metrics, setMetrics] = useState<MovementMetrics>(() => defaultMetrics());
  // owner-approved 2026-10-06: the allergy pick (this device only) — flagged recipes stay out of the plan
  const [avoid, setAvoid] = useState<Allergen[]>([]);

  const rebuild = async (m: MovementMetrics = metrics, a: readonly Allergen[] = avoid) => {
    setError('');
    try {
      const r = await fetch('/api/profile', { cache: 'no-store' });
      const j = r.ok ? ((await r.json()) as { prq?: number }) : {};
      const score = scoreForPlay(typeof j.prq === 'number' ? j.prq : 0);
      setPrq(score);
      if (real) setBody(readBodyWho(j)); else setShownPrq(readPrqDisplay(j));
      // The Build store is read-only upstream; the snapshot is built from the profile's PRQ and the movement screen the
      // athlete entered (Your Build) until a Mirror scan lands. Keyed by today's date, so a rebuild in the same day is
      // idempotent — and an unchanged plan keeps its id, so the basket ticks stay.
      setRx(KitchenStore.ingest(snapshotFromTree({ prq0to100: score, metrics: m }), { avoid: a }));
    } catch { setError('Could not read your Build right now.'); }
  };

  /** Your Build changed: persist the metrics and rebuild live (the PRQ is already known after the first read). */
  const applyMetrics = (m: MovementMetrics) => {
    setMetrics(m);
    saveMetrics(m);
    if (prq == null) { void rebuild(m); return; }
    setRx(KitchenStore.ingest(snapshotFromTree({ prq0to100: prq, metrics: m }), { avoid }));
  };
  /** The allergy pick changed: remember it on this device and rebuild without the flagged recipes. */
  const applyAllergies = (a: Allergen[]) => {
    setAvoid(a);
    saveAllergies(a);
    if (prq == null) { void rebuild(metrics, a); return; }
    setRx(KitchenStore.ingest(snapshotFromTree({ prq0to100: prq, metrics }), { avoid: a }));
  };
  const resetMetrics = () => { clearMetrics(); applyMetrics(defaultMetrics()); };

  useEffect(() => {
    const s = KitchenStore.snapshot();
    setPath(s.preferredFulfillment);
    if (s.current) setRx(s.current); // paint the last plan at once; the rebuild below keeps its id when nothing changed
    const m = loadMetrics();
    setMetrics(m);
    const a = loadAllergies();
    setAvoid(a);
    void rebuild(m, a);
    void fetch('/api/kitchens/instacart-list', { cache: 'no-store' }).then((r) => r.json()).then((j: { available?: boolean }) => setInstacart({ available: Boolean(j.available) })).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const choose = async (p: FulfillmentPath, available: boolean) => {
    if (!available) return;
    KitchenStore.setPreferredFulfillment(p); setPath(p);
    if (p === 'instacart' && rx) {
      // Same GroceryItem[] as the list path; the server mints the shoppable page only when the key exists.
      setInstacart((v) => ({ ...v, url: undefined, note: 'Building your list…' }));
      try {
        const r = await fetch('/api/kitchens/instacart-list', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: rx.groceryList, linkbackUrl: window.location.href }) });
        const j = (await r.json()) as { url?: string; locked?: boolean; error?: string };
        if (r.ok && j.url) { setInstacart({ available: true, url: j.url, note: 'Your list is ready' }); window.open(j.url, '_blank', 'noopener'); }
        else setInstacart((v) => ({ ...v, note: j.locked ? 'Locked on this server — the grocery list has the same items' : (j.error ?? 'Instacart did not answer — use the grocery list') }));
      } catch { setInstacart((v) => ({ ...v, note: 'Instacart unreachable — use the grocery list' })); }
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 pt-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[0.18em] text-fel-white-50">FEL Kitchens · Fuel</p>
          <Title className="mt-1">Today&apos;s fuel</Title>
          <p className="mt-1 text-sm text-fel-white-60">Your Build&apos;s current leak and load, as a plate. Food tags only.</p>
        </div>
        <button type="button" onClick={() => void rebuild()} className="flex min-h-11 items-center gap-1 rounded-md border border-fel-wire-15 bg-white/[0.04] px-2.5 py-1.5 text-xs font-bold text-fel-white-80 hover:bg-fel-wash-10">
          <RefreshCw className="h-3.5 w-3.5" /> Rebuild
        </button>
      </div>

      {error && <p className="mt-3 text-sm text-[#FF3D5E]">{error}</p>}

      <YourBuildPanel metrics={metrics} prq0to100={prq} onChange={applyMetrics} onReset={resetMetrics} />

      <AllergyPicker avoid={avoid} onChange={applyAllergies} />

      <NutritionLog />

      {rx && (
        <>
          <section className="fel-panel mt-4 rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-fel-violet/40 bg-fel-violet/10 px-2.5 py-1 text-xs font-bold text-[#C79BFF]" data-testid="rx-leak">LEAK · {rx.leakLabel.toUpperCase()}</span>
              <span className="rounded-full border border-fel-cyan/40 bg-fel-cyan/10 px-2.5 py-1 text-xs font-bold text-fel-cyan" data-testid="rx-band">{BAND_LABEL[rx.loadBand]}</span>
              {real && <BodyMarkLine mark={mark} />}
              {shownPrq && <span className="rounded-full border border-fel-wire-15 px-2.5 py-1 font-mono text-xs text-fel-white-70">{shownPrq.label}</span>}
              <span className="font-mono text-[12px] text-fel-white-50">scan {rx.sourceScanDate}</span>
            </div>
            <p className="mt-3 text-sm text-fel-white-85">{LEAK_ONE_LINER[rx.leak]}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {rx.themes.map((t) => <span key={t} className="rounded-md bg-white/[0.06] px-2 py-1 text-[12px] font-bold uppercase tracking-wider text-fel-white-70">{THEME_LABEL[t] ?? t}</span>)}
            </div>
          </section>

          <section className="mt-4">
            <p className="px-1 text-[12px] font-bold uppercase tracking-[0.18em] text-fel-white-50">Day plan</p>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2" data-testid="day-plan">
              {rx.dayPlan.map((s) => (
                <li key={`${s.slot}-${s.recipeId}`} className="fel-panel rounded-xl p-3" data-slot={s.slot} data-recipe={s.recipeId}>
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-bold uppercase tracking-[0.18em] text-fel-emerald">{s.slot}</span>
                    <span className="font-mono text-[12px] text-fel-white-50">{s.minutes} min</span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-white">{s.title}</p>
                  <p className="mt-1 font-mono text-[12px] tabular-nums text-fel-white-60">{s.macros.kcal} kcal · P {s.macros.proteinG} · C {s.macros.carbG} · F {s.macros.fatG}</p>
                  {/* allergens: the slot's own, or (a plan stored before they existed) the catalogue's; a hit is badged */}
                  <AllergenChips allergens={s.allergens ?? KITCHEN_RECIPES.find((r) => r.id === s.recipeId)?.allergens ?? []} avoid={avoid} />
                </li>
              ))}
            </ul>
            <p className="mt-2 px-1 text-base leading-snug text-fel-white-50">{ALLERGEN_NOTE}</p>
          </section>

          <div className="mt-4">
            <GroceryList rxId={rx.id} items={rx.groceryList} />
          </div>

          <section className="mt-4">
            <p className="px-1 text-[12px] font-bold uppercase tracking-[0.18em] text-fel-white-50">Get it</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {availablePaths({ instacart: instacart.available }).map((o) => (
                <button key={o.path} type="button" onClick={() => choose(o.path, o.available)} disabled={!o.available}
                  className={`fel-panel rounded-xl p-3 text-left ${path === o.path && o.available ? 'border border-fel-cyan/50' : 'border border-transparent'} ${o.available ? 'hover:bg-white/[0.06]' : 'opacity-60'}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-white">{o.label}</span>
                    {!o.available && <Lock className="h-3.5 w-3.5 text-fel-white-50" />}
                  </div>
                  <p className="mt-1 text-[12px] text-fel-white-55">{o.path === 'instacart' && instacart.note ? instacart.note : o.available ? (o.note ?? 'Live now — copy or share the list') : o.note}</p>
                  {o.path === 'instacart' && instacart.url && <a href={instacart.url} target="_blank" rel="noopener noreferrer" className="mt-1 block truncate text-[12px] text-fel-cyan underline">{instacart.url}</a>}
                </button>
              ))}
            </div>
          </section>

          <p className="mt-6 pb-4 text-center text-base leading-relaxed text-fel-white-50">{rx.disclaimer}</p>
        </>
      )}
    </div>
  );
}
