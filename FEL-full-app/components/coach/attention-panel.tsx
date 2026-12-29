'use client';
// NEEDS YOU TODAY — the top of the Clients tab.
//
// lib/coach/triage.ts and lib/coach/compliance.ts were written, tested and imported by nothing: the dashboard has
// shown programs, an inbox and a roster since it was built, and none of the judgement behind it. The brief this
// came from asks for "one coach manages 50+ clients without manually reviewing dozens of video uploads daily",
// and a roster list does not do that — a roster shows fifty rows and leaves the reading to the coach. This shows
// the six that need reading, and says WHY and WHAT TO DO for each.
//
// Good news is a row too. A screen that only ever reports problems is a screen a coach stops opening.
//
// THE DRIFTING ARE NAMED (MIRROR-COACH P2, 2026-09-25). The headline counted stalled and slowing clients ("1 athlete
// has stopped training.") and nothing on the panel said which one. They are listed now, under the triage rows, with
// compliance's own note — which, since P2, is about COACHED work and names games separately ("No coached session for
// 12 days. Still playing: 5 games in the last two weeks."). A client triage already shows is not listed twice.

import { useEffect, useState } from 'react';
import { AlertTriangle, ArrowUpRight, BatteryLow, CheckCircle2, Hourglass, Loader2, MoonStar, ShieldAlert, SunMedium, Timer, TrendingDown } from 'lucide-react';
import { readinessDayLabel } from '@/lib/health/readiness';
// COACH-LOOP P1 (2026-10-20): missed-session alerts and the alert email (lib/coach/alerts.ts)
import { AlertsStrip } from './alerts-strip';
// COACH-VIDEO-REVIEW (2026-10-24): filmed sets waiting, the flagged rep first (components/coach/form-review)
import { FormReviewCount } from './form-review/review-count';
// COACH-READINESS (2026-10-25): the daily jump check's alerts and the coach's rules (components/coach/readiness)
import { ReadinessPanel } from './readiness/readiness-panel';
import type { CoachAlert } from '@/lib/coach/alerts';
// PRQ-REAL (prq.coachSignals): what a test did, in the place of the two old PRQ lines
import { TestSignals, useTestSignals } from './test-signals';

interface Flag {
  clientId: string; displayName: string; kind: string;
  urgency: number; observed: string; action: string; positive: boolean;
}
interface DriftRow { clientId: string; name: string; state: string; daysSince: number | null; note: string; games?: number }
/** MIRROR-COACH P5 (2026-09-29) — lib/health/pain.ts coachPainFlag, one per client that has one. Without a live
 *  coach_view HealthConsent grant `items` is absent and `label` is the generic "Athlete paused an exercise": this
 *  panel never has more detail than the API already decided to give it. */
interface PainFlagRow { clientId: string; name: string; view: { present: boolean; detailed: boolean; label: string; items?: { exerciseName: string; bodyArea: string; decision: string; copy: string; createdAt: string }[] } }
/** MIRROR-COACH P6 (2026-09-29) — lib/health/readiness.ts coachReadinessView, one per client who checked in AND gave
 *  this coach a live coach_view grant. A client without that grant is simply absent — the API never sends a row, a
 *  count or a hint for them — so this panel has nothing to hide client-side. */
interface ReadinessRow { clientId: string; name: string; view: { date: string; level: 'ok' | 'low'; label: string; summary: string } }

/** How many drifting clients the panel names — the same cap triage uses, for the same reason (lib/coach/triage.ts TOP_N). */
const DRIFT_SHOWN = 6;
interface Board {
  triage: { flags: Flag[]; totalFlagged: number; clear: number; summary: string };
  drift: DriftRow[];
  headline: string | null;
  /** Absent on an older cached response — the panel treats that exactly like an empty list. */
  painFlags?: PainFlagRow[];
  /** Absent on an older cached response, same as painFlags. */
  readiness?: ReadinessRow[];
  /** COACH-LOOP P1: compliance alerts; absent on an older response. */
  alerts?: CoachAlert[];
}

const ICON: Record<string, typeof AlertTriangle> = {
  'gone-quiet': MoonStar,
  'stale-scan': Timer,
  'off-baseline': TrendingDown,
  'under-recovered': AlertTriangle,
  'ready-to-progress': ArrowUpRight,
};

/**
 * The panel's three lists, in order: waiting on the coach, triage, drifting. ONE ROW PER ATHLETE across them
 * (MIRROR-COACH P2), triage's own rule: a client waiting on programming is named there and not again as "gone quiet"
 * (measured on the P2 proof roster: a client who joined yesterday read "Waiting on you" and, a line below, "No activity
 * logged yet. Check in before the gap sets."), and a client triage already shows is not listed again as drifting.
 */
export function panelLists(board: Board): { waiting: DriftRow[]; flags: Flag[]; drifting: DriftRow[] } {
  const waiting = board.drift.filter((d) => d.state === 'awaitingProgram');
  const waitingIds = new Set(waiting.map((d) => d.clientId));
  const flags = board.triage.flags.filter((f) => !waitingIds.has(f.clientId));
  const flagged = new Set(flags.map((f) => f.clientId));
  const drifting = board.drift.filter((d) => (d.state === 'stalled' || d.state === 'slowing') && !flagged.has(d.clientId)).slice(0, DRIFT_SHOWN);
  return { waiting, flags, drifting };
}

export function AttentionPanel() {
  const [board, setBoard] = useState<Board | null>(null);
  const [failed, setFailed] = useState(false);
  const tests = useTestSignals();

  useEffect(() => {
    fetch('/api/coach/attention')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setBoard)
      .catch(() => setFailed(true));
  }, []);

  // A panel that cannot load says so and gets out of the way; it never blocks the roster underneath it.
  if (failed) return null;
  if (!board) {
    return (
      <div className="mb-4 flex items-center gap-2 rounded-xl border border-fel-wire-6 bg-[#0f0f13] p-4 text-sm text-fel-dim">
        <Loader2 className="h-4 w-4 animate-spin" /> Reading your roster…
      </div>
    );
  }

  const { waiting, flags, drifting } = panelLists(board);
  const painFlags = board.painFlags ?? [];
  const readiness = board.readiness ?? [];

  return (
    <section className="mb-4 rounded-xl border border-fel-wire-6 bg-[#0f0f13] p-4" aria-labelledby="attention-heading">
      {/* COACH-TOOLS-EASY (2026-11-02): it said "Needs you today", the home queue's own name, over different contents */}
      <h2 id="attention-heading" className="text-sm font-semibold text-fel-white-80">Readiness, pain and missed sessions</h2>
      <p className="mt-0.5 text-xs text-fel-dim">{board.headline ?? board.triage.summary}</p>
      <div className="mt-3 empty:hidden"><FormReviewCount /></div>
      <div className="empty:hidden"><ReadinessPanel /></div>

      {/* Someone waiting on programming is waiting on THIS coach, so they come first and are named. */}
      {waiting.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {waiting.map((d) => (
            <li key={d.clientId} className="flex items-start gap-2 rounded-lg bg-fel-gold/8 px-3 py-2 text-sm">
              <Timer className="mt-0.5 h-4 w-4 shrink-0 text-fel-gold" aria-hidden="true" />
              <span><span className="font-medium text-fel-white-90">{d.name}</span>{' '}
                <span className="text-fel-white-55">{d.note}</span></span>
            </li>
          ))}
        </ul>
      )}

      {flags.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {flags.map((f) => {
            const Icon = ICON[f.kind] ?? AlertTriangle;
            return (
              <li
                key={`${f.clientId}:${f.kind}`}
                className={`flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${f.positive ? 'bg-fel-emerald/8' : 'bg-white/4'}`}
              >
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${f.positive ? 'text-fel-emerald' : 'text-fel-crimson'}`} aria-hidden="true" />
                <span>
                  <span className="font-medium text-fel-white-90">{f.displayName}</span>{' '}
                  <span className="text-fel-white-55">{f.observed}</span>{' '}
                  <span className="text-fel-white-80">{f.action}</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {drifting.length > 0 && (
        <ul className="mt-3 space-y-1.5" data-testid="drifting">
          {drifting.map((d) => {
            const Icon = d.state === 'stalled' ? Hourglass : TrendingDown;
            return (
              <li key={d.clientId} className="flex items-start gap-2 rounded-lg bg-white/4 px-3 py-2 text-sm">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-fel-gold" aria-hidden="true" />
                <span><span className="font-medium text-fel-white-90">{d.name}</span>{' '}
                  <span className="text-fel-white-55">{d.note}</span></span>
              </li>
            );
          })}
        </ul>
      )}

      <AlertsStrip alerts={board.alerts} shownIds={new Set([...waiting, ...flags.map((f) => ({ clientId: f.clientId })), ...drifting].map((x) => x.clientId))} />

      <TestSignals signals={tests} />

      {/* MIRROR-COACH P5: a pain check-in that stepped down or stopped, per client. Consent-gated in the API — see
         lib/health/pain.ts coachPainFlag; this list only ever renders what it was already given. */}
      {painFlags.length > 0 && (
        <ul className="mt-3 space-y-1.5" data-testid="pain-flags">
          {painFlags.map((p) => (
            <li key={p.clientId} className="rounded-lg bg-fel-crimson/8 px-3 py-2 text-sm" data-pain-flag={p.clientId} data-detailed={p.view.detailed}>
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-fel-crimson" aria-hidden="true" />
                <span><span className="font-medium text-fel-white-90">{p.name}</span>{' '}<span className="text-fel-white-70">{p.view.label}</span></span>
              </div>
              {p.view.detailed && p.view.items && (
                <ul className="mt-1 ml-6 space-y-0.5">
                  {p.view.items.map((it, i) => (
                    <li key={i} className="text-xs text-fel-white-50">{it.exerciseName} · {it.copy}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* MIRROR-COACH P6: recent check-ins (up to 36 h), shared with this coach by the client's own coach_view grant.
         Context for the session, never a flag: it does not count toward "needs you" and it is not in triage. P6 FIX
         (2026-09-29, review): each row says its day ('today', 'yesterday', a date) — yesterday's "running low" read as
         today's — and no longer shows a "warm-up N min" formula as if it were the warm-up the athlete got. */}
      {readiness.length > 0 && (
        <div className="mt-3" data-testid="readiness-checkins">
          <div className="text-[12px] uppercase tracking-wider text-fel-quiet">Check-ins shared with you</div>
          <ul className="mt-1 space-y-1.5">
            {readiness.map((r) => {
              const Icon = r.view.level === 'low' ? BatteryLow : SunMedium;
              return (
                <li key={r.clientId} className="flex items-start gap-2 rounded-lg bg-white/4 px-3 py-2 text-sm" data-readiness={r.clientId} data-level={r.view.level}>
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${r.view.level === 'low' ? 'text-fel-gold' : 'text-fel-emerald'}`} aria-hidden="true" />
                  <span>
                    <span className="font-medium text-fel-white-90">{r.name}</span>{' '}
                    <span className="text-fel-white-70">{r.view.label}.</span>{' '}
                    <span className="text-fel-dim" data-readiness-day={r.view.date}>{readinessDayLabel(r.view.date)} · {r.view.summary}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {flags.length === 0 && waiting.length === 0 && drifting.length === 0 && painFlags.length === 0 && !(board.alerts?.length) && (tests?.rows.length ? null :
        <p className="mt-3 flex items-center gap-2 text-sm text-fel-white-55">
          <CheckCircle2 className="h-4 w-4 text-fel-emerald" aria-hidden="true" />
          {board.triage.clear > 0 ? `All ${board.triage.clear} training normally.` : 'Nothing to read yet.'}
        </p>
      )}
    </section>
  );
}
