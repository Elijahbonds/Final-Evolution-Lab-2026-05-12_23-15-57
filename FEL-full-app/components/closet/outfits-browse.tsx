'use client';

// THE CLOSET'S OUTFITS (owner decision card 2026-12-26: "whole outfits, with colour and trim choices"). The Wearables tab opens with
// this when closet.outfits is on: a tab per style family, a card per outfit with a REAL picture of it on the body (a static image,
// rendered by scripts/probes/outfits/jobs/thumbs.ts on the Closet's own stage), and for the worn one its four colours, its trim and
// "Take off". Pure presentation: wearing writes the look through lib/outfits/wear.ts and the Closet's own undo history.
import { useMemo, useState } from 'react';
import { Check, Shirt } from 'lucide-react';
import { COLOR } from '@/lib/design/tokens';   // STYLE_GUIDE section 1: colours by name (the token ratchet counts hand-made ones)
import { OUTFITS, outfitThumb, outfitsForFamily } from '@/lib/outfits/registry';
import { OUTFIT_CHANNELS, OUTFIT_CHANNEL_LABELS, OUTFIT_FAMILIES, OUTFIT_FAMILY_LABELS, type OutfitChannel, type OutfitDef, type OutfitFamily, type OutfitPick } from '@/lib/outfits/types';
import { PLACEHOLDER } from '@/lib/outfits/validate';
import { canWearOutfit, fitFor, fitsBody, outfitColours, removeOutfit, wearOutfit, wornOutfit, type OutfitLook } from '@/lib/outfits/wear';

export interface OutfitsBrowseProps {
  /** the selected character's body */
  body: 'male' | 'female' | 'scan';
  look: OutfitLook;
  owned: ReadonlySet<string>;
  /** closet.outfitSwing */
  swing: boolean;
  /** write the look (one undo step; `group` coalesces a colour drag) */
  onWear: (next: OutfitLook, group?: string) => void;
}

/** What a card shows for a name: the `[PLACEHOLDER]` mark is the owner's to-do, not the player's to read.
 *  assumption: a working name without its mark is acceptable on screen until the owner names the set. */
export const outfitLabel = (o: Pick<OutfitDef, 'name'>): string => o.name.replace(PLACEHOLDER, '').trim();
/** How many channels a set really uses on this body (a colour nothing wears has no picker). */
function usedChannels(o: OutfitDef, body: OutfitsBrowseProps['body']): OutfitChannel[] {
  const fit = fitFor(o, body);
  if (fit.kind === 'kit') return ['primary', 'secondary', 'trim'];
  if (fit.kind !== 'built') return [];
  const used = new Set<OutfitChannel>();
  for (const p of [...fit.pieces, ...(fit.parts ?? []), ...(fit.swing ?? [])]) { used.add(p.colour); if (p.colour2) used.add(p.colour2); }
  return OUTFIT_CHANNELS.filter((c) => used.has(c));
}

export function OutfitsBrowse(p: OutfitsBrowseProps) {
  const worn = useMemo(() => wornOutfit(p.look, OUTFITS, p.body), [p.look, p.body]);
  const [family, setFamily] = useState<OutfitFamily>(worn?.outfit.family ?? 'athletic');
  const list = outfitsForFamily(family);
  const thumbBody = p.body === 'female' ? 'female' : 'male';
  const wear = (o: OutfitDef, pick: OutfitPick, group?: string) =>
    p.onWear(wearOutfit(p.look, o, p.body, p.owned, pick, p.swing), group);
  const colours = worn ? outfitColours(worn.outfit, { colours: worn.colours }) : null;

  return (
    <section aria-label="Outfits" className="rounded-xl border border-fel-line bg-white/[0.02] p-4" data-testid="outfits-browse">
      <h3 className="mb-1 flex items-center gap-2 text-sm font-semibold text-fel-soft"><Shirt className="h-4 w-4 text-cyan-400" aria-hidden /> Outfits</h3>
      <p className="mb-3 text-[12px] text-fel-dim">A whole set at a time. Pick one, then make its colours and trim yours. Free.</p>
      <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Outfit styles">
        {OUTFIT_FAMILIES.map((f) => (
          <button key={f} type="button" role="tab" aria-selected={family === f} onClick={() => setFamily(f)}
            className="min-h-11 rounded-full border px-3 text-[12px] font-semibold transition"
            style={{ borderColor: family === f ? COLOR.cyan : 'rgba(255,255,255,0.12)', backgroundColor: family === f ? 'rgba(0,229,255,0.12)' : 'transparent', color: family === f ? COLOR.text : 'rgba(255,255,255,0.7)' }}>
            {OUTFIT_FAMILY_LABELS[f]}
          </button>
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {list.map((o) => {
          const on = worn?.outfit.id === o.id;
          const fits = fitsBody(o, p.body);
          const can = fits && canWearOutfit(o, p.owned);
          return (
            <li key={o.id} data-outfit={o.id} className="overflow-hidden rounded-xl border transition" style={{ borderColor: on ? COLOR.cyan : 'rgba(255,255,255,0.1)', backgroundColor: on ? 'rgba(0,229,255,0.08)' : 'rgba(255,255,255,0.02)' }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a small static picture; next/image is not set up for /public renders here */}
              <img src={outfitThumb(o.id, thumbBody)} alt={`${outfitLabel(o)} on the body`} width={240} height={320} loading="lazy" className="block aspect-[3/4] w-full bg-fel-surface object-cover" />
              <div className="p-2.5">
                <div className="text-xs font-semibold text-white">{outfitLabel(o)}</div>
                <div className="mt-0.5 text-[12px] leading-snug text-fel-dim">{o.blurb}</div>
                <button type="button" disabled={!can || on} onClick={() => wear(o, {})}
                  className="mt-2 flex min-h-11 w-full items-center justify-center gap-1 rounded-lg text-[12px] font-bold disabled:opacity-70"
                  style={{ backgroundColor: on ? COLOR.cyan : 'rgba(255,255,255,0.08)', color: on ? COLOR.bg : COLOR.text }}>
                  {on ? <><Check className="h-3.5 w-3.5" aria-hidden /> Wearing</> : !fits ? 'Not fitted to this body yet' : can ? 'Wear' : 'Needs items you do not own'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {worn && colours && (
        <div className="mt-4 space-y-3 rounded-lg border border-fel-line p-3" aria-label={`${outfitLabel(worn.outfit)} options`}>
          <div className="flex flex-wrap items-end gap-3">
            {usedChannels(worn.outfit, p.body).map((c) => (
              <label key={c} className="flex flex-col gap-1 text-[12px] text-fel-dim">
                <span>{OUTFIT_CHANNEL_LABELS[c]}</span>
                <input type="color" value={colours[c].toLowerCase()} aria-label={`${OUTFIT_CHANNEL_LABELS[c]} colour`}
                  onChange={(e) => wear(worn.outfit, { trim: worn.trim, colours: { ...worn.colours, [c]: e.target.value.toUpperCase() } }, `outfit:${worn.outfit.id}:${c}`)}
                  className="h-11 w-12 cursor-pointer rounded border border-fel-line bg-transparent" />
              </label>
            ))}
            <button type="button" onClick={() => wear(worn.outfit, { trim: worn.trim })} className="min-h-11 rounded-lg border border-fel-line px-3 text-[12px] text-fel-soft hover:border-fel-dim">Reset colours</button>
            <button type="button" onClick={() => p.onWear(removeOutfit(p.look))} className="min-h-11 rounded-lg border border-fel-line px-3 text-[12px] text-fel-soft hover:border-fel-dim">Take off</button>
          </div>
          {worn.outfit.trims.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Trim">
              {worn.outfit.trims.map((t) => (
                <button key={t.id} type="button" aria-pressed={worn.trim === t.id} onClick={() => wear(worn.outfit, { trim: t.id, colours: worn.colours })}
                  className="min-h-11 rounded-md border px-3 text-[12px]" style={{ borderColor: worn.trim === t.id ? COLOR.cyan : 'rgba(255,255,255,0.1)', backgroundColor: worn.trim === t.id ? 'rgba(0,229,255,0.12)' : 'rgba(255,255,255,0.02)', color: 'rgba(255,255,255,0.85)' }}>
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
