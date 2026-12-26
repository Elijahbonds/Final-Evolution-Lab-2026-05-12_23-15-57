'use client';

// CoachSetup — PASSION-1: the five-step coach setup on /welcome/coach-setup (lib/onboarding/coachSetup.ts says what each
// step writes and why). Behind COACH_SETUP_ENABLED; the page renders this only for verified adults.
//
// What leaves this page, and nothing else: the brand is the existing POST /api/coach/branding { action: 'save' } (name
// and colour, no logo upload); the price is the existing POST /api/coach/business/packages with active: false (a draft
// offer: not listed, no checkout); the invite is /welcome's own invite (POST /api/coach/invite). No camera, no upload.

import { useState } from 'react';
import Link from 'next/link';
import { Check, Loader2 } from 'lucide-react';
import { BRANDING_ERROR_COPY } from '@/lib/coach/branding';
import { TEMPLATES, templateShapeLine } from '@/lib/coach/templates/list';
import {
  COACH_SETUP_COPY as C, coachSetupSteps, draftPackageBody, offerTemplatesFor, parsePriceDisplay,
  type CoachSetupStepId, type OfferTemplate,
} from '@/lib/onboarding/coachSetup';
import { Invite } from './first-win';
import { Title } from '@/components/ui/fel/title';

const ACCENT = '#00E5FF';
const btn = 'inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold';

async function post(url: string, body: unknown): Promise<{ ok: boolean; status: number; error: string | null }> {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, error: typeof j?.error === 'string' ? j.error : null };
  } catch {
    return { ok: false, status: 0, error: null };
  }
}

export function CoachSetup({ adult }: { adult: boolean }) {
  const steps = coachSetupSteps({ adult });
  const [at, setAt] = useState(0);
  const [done, setDone] = useState<Set<CoachSetupStepId>>(new Set());
  const [offer, setOffer] = useState<OfferTemplate | null>(null);
  const finished = at >= steps.length;

  const next = (id: CoachSetupStepId, completed: boolean) => {
    if (completed) setDone((d) => new Set(d).add(id));
    setAt((i) => i + 1);
  };

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6 pb-28" data-coach-setup data-coach-setup-steps={steps.length}>
      <Title>{C.heading}</Title>
      <p className="mt-2 text-[13.5px] leading-snug text-fel-white-60">{C.intro}</p>

      <ol className="mt-5 space-y-3">
        {steps.map((s, i) => {
          const ok = done.has(s.id);
          const open = i === at;
          return (
            <li key={s.id} className="rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-4" data-coach-setup-step={s.id} data-done={ok ? 'true' : 'false'}>
              <div className="flex gap-3">
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full font-mono text-[12px] font-bold ${ok ? 'bg-fel-emerald text-black' : 'border border-fel-wire-25 text-fel-white-70'}`}>
                  {ok ? <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-bold text-white">{s.title}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-snug text-fel-white-60">{s.line}</span>
                </span>
              </div>
              {open && (
                <div className="mt-4">
                  {s.id === 'brand' && <BrandStep onNext={(c) => next('brand', c)} />}
                  {s.id === 'offer' && <OfferStep adult={adult} picked={offer} onPick={setOffer} onNext={(c) => next('offer', c)} />}
                  {s.id === 'price' && <PriceStep adult={adult} offer={offer} onNext={(c) => next('price', c)} />}
                  {s.id === 'invite' && <InviteStep onNext={(c) => next('invite', c)} />}
                  {s.id === 'program' && <ProgramStep onNext={(c) => next('program', c)} />}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {finished && (
        <section className="mt-5 rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-5" data-coach-setup-done>
          <p className="text-[13.5px] text-white">{C.done}</p>
          <Link href="/coach" className="mt-3 inline-block text-[12.5px] font-bold text-[#F5C518] underline">Coach page</Link>
        </section>
      )}
    </div>
  );
}

function Skip({ onClick }: { onClick: () => void }) {
  return <button type="button" onClick={onClick} data-coach-setup-skip className={`${btn} border border-fel-wire-20 text-white/80`}>Skip for now</button>;
}

function BrandStep({ onNext }: { onNext: (completed: boolean) => void }) {
  const [name, setName] = useState('');
  const [accent, setAccent] = useState(ACCENT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true); setError(null);
    const r = await post('/api/coach/branding', { action: 'save', name, accent });
    setBusy(false);
    if (r.ok) return onNext(true);
    if (r.error === 'facilitator_not_certified') return setError(C.brandNotCertified);
    if (r.status === 503) return setError(C.notReady);
    setError((r.error && BRANDING_ERROR_COPY[r.error]) || C.saveFailed);
  };
  return (
    <div className="space-y-3" data-coach-setup-brand>
      <label className="block text-[12.5px] text-fel-white-70">Coaching name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="mt-1 block w-full rounded-lg border border-fel-wire-15 bg-fel-backdrop-40 px-3 py-2 text-sm text-white" />
      </label>
      <label className="block text-[12.5px] text-fel-white-70">Accent colour
        <input value={accent} onChange={(e) => setAccent(e.target.value)} maxLength={7} className="mt-1 block w-32 rounded-lg border border-fel-wire-15 bg-fel-backdrop-40 px-3 py-2 font-mono text-sm text-white" />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={save} disabled={busy} className={`${btn} text-black disabled:opacity-60`} style={{ background: ACCENT }}>
          {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} Save
        </button>
        <Skip onClick={() => onNext(false)} />
      </div>
      {error && <p role="alert" className="text-xs text-[#FF8FA8]">{error}</p>}
    </div>
  );
}

function OfferStep({ adult, picked, onPick, onNext }: { adult: boolean; picked: OfferTemplate | null; onPick: (t: OfferTemplate) => void; onNext: (completed: boolean) => void }) {
  return (
    <div className="space-y-2" data-coach-setup-offers>
      {offerTemplatesFor({ adult }).map((t) => (
        <button key={t.id} type="button" onClick={() => onPick(t)} data-offer-template={t.id} aria-pressed={picked?.id === t.id}
          className={`block w-full rounded-xl border px-4 py-3 text-left ${picked?.id === t.id ? 'border-fel-cyan bg-fel-cyan/10' : 'border-fel-wire-15'}`}>
          <span className="block text-[13.5px] font-bold text-white">{t.label}</span>
          <span className="mt-0.5 block text-[12.5px] leading-snug text-fel-white-60">{t.line}</span>
        </button>
      ))}
      <div className="flex flex-wrap gap-2 pt-1">
        <button type="button" onClick={() => onNext(true)} disabled={!picked} className={`${btn} text-black disabled:opacity-60`} style={{ background: ACCENT }}>Use this template</button>
        <Skip onClick={() => onNext(false)} />
      </div>
    </div>
  );
}

function PriceStep({ adult, offer, onNext }: { adult: boolean; offer: OfferTemplate | null; onNext: (completed: boolean) => void }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const save = async () => {
    const cents = parsePriceDisplay(typed);
    if (cents === 'bad') return setError(C.priceInvalid);
    if (cents === null || !offer) return onNext(false);
    const body = draftPackageBody(offer, cents, { adult });
    if (!body) return onNext(false);
    setBusy(true); setError(null);
    const r = await post('/api/coach/business/packages', body);
    setBusy(false);
    if (r.ok) { setSaved(true); return; }
    setError(r.status === 503 ? C.notReady : C.saveFailed);
  };
  if (saved) {
    return (
      <div data-coach-setup-price-saved>
        <p className="text-[12.5px] text-fel-white-70">{C.priceSaved}</p>
        <button type="button" onClick={() => onNext(true)} className={`${btn} mt-3 text-black`} style={{ background: ACCENT }}>Next</button>
      </div>
    );
  }
  return (
    <div className="space-y-3" data-coach-setup-price>
      <p className="text-[12.5px] text-fel-white-60">{C.priceNote}</p>
      {offer ? (
        <label className="block text-[12.5px] text-fel-white-70">{offer.label} price (USD{offer.kind === 'monthly' ? ', per month' : ''})
          <input value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="decimal" placeholder="49" className="mt-1 block w-32 rounded-lg border border-fel-wire-15 bg-fel-backdrop-40 px-3 py-2 font-mono text-sm text-white" />
        </label>
      ) : (
        <p className="text-[12.5px] text-fel-white-60">Pick an offer template first, or leave the price for later.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {offer && (
          <button type="button" onClick={save} disabled={busy} className={`${btn} text-black disabled:opacity-60`} style={{ background: ACCENT }}>
            {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />} Save as a draft
          </button>
        )}
        <button type="button" onClick={() => onNext(false)} data-coach-setup-price-later className={`${btn} border border-fel-wire-20 text-white/80`}>{C.priceLater}</button>
      </div>
      {error && <p role="alert" className="text-xs text-[#FF8FA8]">{error}</p>}
    </div>
  );
}

function InviteStep({ onNext }: { onNext: (completed: boolean) => void }) {
  return (
    <div className="space-y-3" data-coach-setup-invite>
      <Invite onDone={() => onNext(true)} accent={ACCENT} />
      <Skip onClick={() => onNext(false)} />
    </div>
  );
}

function ProgramStep({ onNext }: { onNext: (completed: boolean) => void }) {
  const templates = TEMPLATES.filter((t) => t.kind === 'program');
  return (
    <div className="space-y-3" data-coach-setup-program>
      <ul className="space-y-1.5">
        {templates.map((t) => (
          <li key={t.id} data-program-template={t.id} className="text-[12.5px] leading-snug text-fel-white-75">
            <span className="font-bold text-white">{t.name}</span> · {templateShapeLine(t)}
          </li>
        ))}
      </ul>
      <p className="text-[12.5px] text-fel-white-60">{C.programDone}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onNext(true)} className={`${btn} text-black`} style={{ background: ACCENT }}>Got it</button>
        <Link href="/coach" className={`${btn} border border-fel-wire-20 text-white`}>Coach page</Link>
      </div>
    </div>
  );
}
