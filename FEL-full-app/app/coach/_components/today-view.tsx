'use client';
import { EmptyState } from '@/components/ui/fel/empty-state';
// Today — the client's side of the coaching loop (lane 1 C2/C3): the next session of your active program, logging,
// Done, the coach's recent comments, and the thread.
//
// MIRROR-COACH P2 (2026-09-25). What the card was, and what it is now:
//   · It showed a name, "3×8-10 @ RPE7 · tempo · rest" and the coach note. The coach's catalogue — three cues, the
//     common faults and their fixes, a demo video, an easier version — never reached it (P1 baseline, BASELINE 3). Each
//     card now shows all of it (lib/coach/today.ts), plus the coach's set-up picks and the effort band in words.
//   · The session was one flat list. It now reads by section in running order (Prep → Prime → Key → Assist → Finish →
//     Cool-down), the key set is marked, supersets sit together as A1/A2, and a timed item has a timer
//     (components/coach/set-timer.tsx) whose work time is logged into the next set.
//   · Logging was one row per exercise with a free-text load box PRE-FILLED with the prescription, so an untouched card
//     "logged" RPE7 as a load. It is now a row per set (components/coach/set-logger.tsx): reps, weight in kg or lb,
//     reps in reserve 0–5 with plain anchors, effort 1–10. A log saved before this still shows, as it was.
//   · The "How did it feel?" note stays, for anything a fixed pain scale can't say.
//
// MIRROR-COACH P5 (2026-09-29): the pain check-in loop landed (lib/health/painRule.ts, lib/health/pain.ts,
// components/coach/pain-checkin.tsx). Each exercise card now carries an optional, never-required "Pain?" chip
// (0–10 + where + the acute-event checks), and the view opens with <NextMorningFollowUps> — a follow-up on
// yesterday's flagged readings before today's session even starts. Neither computes a decision itself; both show
// back exactly what app/api/health/pain returned.
//
// MIRROR-COACH P6 (2026-09-29): <ReadinessCheckInCard> (components/coach/readiness-checkin.tsx) sits right after the
// follow-ups, before the session: four optional tap scales (sleep, soreness, energy, mood) + Skip. It never blocks
// the session below, is never scored, and its read (lib/health/readiness.ts) reaches the warm-up through `onRead`.
//
// MIRROR-COACH P6 (2026-09-29): <WarmupPrep> (components/coach/warmup-prep.tsx) is the Prep section when the coach
// wrote none: the owner's Pre-Game Wake-Up in its own order, a rock-and-hold stretch for the weakest Movement Screen
// area, and a primer for the key set's pattern (lib/coach/warmup.ts). A coach's own Prep items always win — then it
// renders nothing and the coach's Prep shows as before. It takes today's readiness level from the card above (in
// memory, never a URL) and its server context from `api.warmup`; with no `warmup` endpoint (the dev harness) it falls
// back to the careful context (youth rules: no jumps).
//
// MIRROR-COACH P6 (2026-09-29), cool-down + off day:
//   · <CooldownCard> (components/coach/cooldown-card.tsx) after the last section when the coach wrote no Cool-down: the
//     owner's recovery breath, then a rock-and-hold stretch per pattern trained, 3–5 minutes, and a "done" tap
//     (POST /api/coach/me/cooldown). A coach's own Cool-down always wins (lib/coach/cooldown.ts needsAutoCooldown).
//     Pressing Done on the session before cooling down keeps the card on screen for the session just finished (the
//     `finished` state) instead of jumping straight to the next session, so the order people really do it in works too.
//     P6 FIX (2026-09-29, code review): while that card is up, the NEXT session's cool-down card is not rendered, and
//     the view scrolls to the finished one. Done reloads Today onto the next session Y, and Y's own card sat at the
//     bottom, right above Save/Done where the thumb already was — so "I did the cool-down" went to Y: the server opened
//     a row for Y stamped as cooled down (lib/coach/cooldownServer.ts), X's cool-down was never recorded, and Y read
//     "done" before any work. Y's card comes back once the finished card is closed.
//   · An OFF DAY (a session of kind 'recovery', lib/coach/offDay.ts) reads as one: its line under the title, no
//     generated warm-up (the Wake-Up's launch and a primer have no place on an easy day), no automatic cool-down (its
//     own Cool-down section is both), and simple logging (minutes or reps, no weight or reps-left for a walk).
//   · THIS WEEK: the week's sessions in order, done / today / next, off days named as off days — a coached client's week
//     view. Before this Today showed one session and "Session N of M", so a week's off days were not there at all.
//
// MIRROR-COACH P7 (2026-09-29): <RampBreath> (components/coach/ramp-breath.tsx) on the flagged KEY SET's card only — the
// adults-only Dial-Up Breath, before the first set (owner decision #11). The card asks app/api/breath/ramp and shows the
// option ONLY when the server says eligible (age, consent, intake, today's pain and check-in, FEL's weekly limit, the set
// not started — lib/breath/rampGate.ts); otherwise nothing at all. Never on an off day; never once a set row of the key
// set has anything typed in it (`started`); and when the breath ends the card scrolls to its sets: "after it, the set
// starts". With no `ramp` endpoint (the dev harnesses) it is never offered.
//
// MIRROR-COACH P7 FIX (2026-09-29, review), the key set's card:
//   · `started` is typed rows OR any of the card's timers started (keySetUnderWay). The offer used to stay live after an
//     untyped set 1 while the rest timer ran — the server's set_started gate sees only SAVED sets — and on a timed key
//     set it could be started while the Work or Hold timer ran, mid-set. SetTimer now reports every run it starts
//     (`onRunChange`) and the card latches it for the visit; RampBreath closes everything before the breath and cuts a
//     breath that is running (components/coach/ramp-breath.tsx rampShown).
//   · ONE BREATH AT A TIME: while the Dial-Up runs (or its Start is in flight) the Settle chip stays in place, disabled
//     (`settleBlocked`); the other way round needs nothing extra, since a settle starts a rest and that closes the offer.
//   · A timed breath item (the off day's 4-6 Recovery Breath) passes its pacer to its timer (`breath`), so its Work run
//     draws the one pacer's ring instead of a bare countdown (lib/breath/presets.ts workBreathFor).
//
// MIRROR-COACH P8 (2026-09-29): THE PROTOCOL GATE's lines (lib/coach/protocolGate.ts; decided server-side in
// lib/coach/todayServer.ts). A plyometric or depth drop the athlete's gate is closed for arrives as its ladder's easier
// step, and its card says so in one line with why (<GateSwapLine>, components/coach/protocol-gate-line.tsx); one with no
// ungated easier step arrives in `session.held` and is listed, one line each, above the first section (<GateHeldList>).
// Neither is a rule of this file: it draws what the server sent.
// `api` points the view at other endpoints (the dev harness app/dev/coach-today runs the same server code in memory).
//
// PLAT-P06 (2026-10-28), "the coached athlete's loop" — owner: "autoplay, no extra taps, never confusing". Today is now a
// LAUNCHER: the coach's reply on top (lib/coach/coachReply.ts: their newest word since the last session), the session's
// name and ONE primary, Start today's session, which opens the phase-1 player with the coach's session
// (components/session-player/coach-player.tsx, lib/session-player/fromCoachToday.ts: FEL's warm-up first, FEL's cool-down
// last, set logging inside the player), then the week. Under it, one line each: How you feel, Check-in, Habits, Full
// session and Messages, each opening its own sheet. Nothing was removed: the full session below is every card exactly as
// it was (logging, timers, the Dial-Up Breath, the pain chips, the film link, Save and Done), behind "Full session", and
// "How you feel" opens it at its top, where the pain follow-ups and the readiness check-in always sat. The thread and the
// coach's comments are behind "Messages". Train → Today → Start: two taps to a running session.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { logged, saveErrorMessage } from '@/lib/ui/friendlyErrors';
import { CheckCircle2, ChevronRight, ExternalLink, KeyRound, Loader2, MessageSquare, Video, X } from 'lucide-react';
import { GateHeldList, GateSwapLine } from '@/components/coach/protocol-gate-line';
import { SetLogger, UnitSwitch, readWeightUnit, writeWeightUnit } from '@/components/coach/set-logger';
// COACH-VIDEO-REVIEW (2026-10-24): film a set of a readable exercise; the camera counts and flags (components/coach/form-review)
import { FilmSetLink } from '@/components/coach/form-review/film-set-link';
import { SetTimer } from '@/components/coach/set-timer';
import { NextMorningFollowUps, PainCheckInChip } from '@/components/coach/pain-checkin';
import { ReadinessCheckInCard } from '@/components/coach/readiness-checkin';
import { WarmupPrep, planFor } from '@/components/coach/warmup-prep';
import { CooldownCard } from '@/components/coach/cooldown-card';
import { RAMP_API, RampBreath } from '@/components/coach/ramp-breath';
import { generateCooldown, needsAutoCooldown, showsGeneratedWarmup, todayWarmupKind } from '@/lib/coach/cooldown';
import { OFF_DAY_LINE, type WeekEntry } from '@/lib/coach/offDay';
import { FALLBACK_WARMUP_CONTEXT, readWarmupContext, suggestedMinutes, type WarmupContext, type WarmupReadiness } from '@/lib/coach/warmup';
import { SET_LOG_ERROR_COPY, convertDrafts, draftIsEmpty, draftsFor, draftsToInput, logLines, type SetDraft, type SetLogError, type WeightUnit } from '@/lib/coach/setLog';
import { KEY_SET_LINE, NOTE_PROMPT, easierLine, repsPlaceholder, servedClaim, simpleLogging, supersetHint, todayLayout, type TodayExercise } from '@/lib/coach/today';
import { nextTimedRow } from '@/lib/coach/setTimer';
import type { OpenLog } from '@/lib/coach/todayServer';
// MIRROR-COACH P9 fix (2026-09-30): a screen prescription's note links the Mirror's written corrective (rule (e))
import { CoachNote } from '@/components/coach/coach-note';
// COACH-AI Phase 8 (2026-10-07): the thread's read markers ("N new", "Seen"; nothing until the pending SQL is applied)
import { ThreadMessages, UnreadPill } from '@/components/coach/thread-messages';
import { LiveSessionLink } from '@/components/coach/live/live-session-link';   // COACH-LIVE (2026-10-25): wiring only
import { markReadIfNeeded, unreadInThread } from '@/lib/coach/messageReadsView';
import { PlanUpdateCard } from '@/components/coach/plan-update-card';
import { PLAN_UPDATES_API } from '@/lib/coach/weeklyDraft/view';
// COACH-AI Phase 8 (2026-10-07): the availability the coach set (Full / Limited / Out), one line, never a diagnosis
import { MyAvailabilityLine } from '@/components/coach/my-availability';
import { AVAILABILITY_API } from '@/components/coach/availability-picker';
// MIRROR-PROGRESS (2026-10-07; plan Phase 4): each card's "Last time: 3×8 @ 60 kg" — the athlete's own newest completed log
// of that exercise (lib/coach/loop.ts progressSeries, served as today.lastTime), in the unit the card is showing
import { lastTimeLine } from '@/lib/coach/loop';
import { ReadinessTodayLine } from '@/components/readiness/readiness-today-line';   // COACH-READINESS (2026-10-25): wiring only
// COACH-PARITY (2026-10-26): the coach's habits and check-ins (wiring only; nothing shows until the pending SQL is applied)
import { HabitsToday, MY_HABITS_API } from '@/components/coach/parity/habits-today';
import { CheckinCard, MY_CHECKINS_API } from '@/components/coach/parity/checkin-card';
// COACH-DELIVERY (2026-10-26): the coach's calendar (COA-05) and branding (COA-04) on Today (wiring only)
import { MY_SCHEDULE_API, MySchedule } from '@/components/coach/my-schedule';
import { CoachBrandBar, MY_BRANDING_API } from '@/components/coach/brand-bar';
// PLAT-P06 (2026-10-28): Today is the coached athlete's launcher; Start opens the phase-1 player with the coach's session
import { PrimaryCta } from '@/components/ui/fel/primary-cta';
import { CoachSessionPlayer, readResume, resumeState, writeResume } from '@/components/session-player/coach-player';
import { CoachReplyCard } from '@/components/session-player/coach-reply';
import { Layer } from '@/components/session-player/layer';
import type { FinishResult } from '@/components/session-player/session-player';
import { COACH_PLAYER_COPY as C } from '@/components/session-player/coach-copy';
import { COACH_LOOK as L, LAUNCHER_KEYFRAMES } from '@/components/session-player/coach-look';
import { fromCoachToday, type CoachSession } from '@/lib/session-player/fromCoachToday';
import type { PlayerState } from '@/lib/session-player/machine';
import type { TodayPayloadPlus } from '@/lib/coach/coachReply';

export interface TodayApi { today: string; log: string; messages: string | null; warmup?: string | null; cooldown?: string | null; ramp?: string | null; availability?: string | null; planUpdates?: string | null; readiness?: string | null; habits?: string | null; checkins?: string | null; schedule?: string | null; branding?: string | null }
export const TODAY_API: TodayApi = { today: '/api/coach/me/today', log: '/api/coach/me/log', messages: '/api/coach/messages', warmup: '/api/coach/me/warmup', cooldown: '/api/coach/me/cooldown', ramp: RAMP_API, availability: AVAILABILITY_API, planUpdates: PLAN_UPDATES_API, readiness: '/api/readiness/check', habits: MY_HABITS_API, checkins: MY_CHECKINS_API, schedule: MY_SCHEDULE_API, branding: MY_BRANDING_API };

/**
 * Whether the key set is under way on this device (MIRROR-COACH P7 FIX): a set row has something typed in it, or one of
 * the card's timers (work, hold or rest) has been started this visit. A rest counts: on a card whose first set has not
 * been started, a rest timer means a set went before it. assumption: a settle tapped before set 1 (it starts the rest)
 * closes the Dial-Up offer too — the two breaths pull opposite ways, and an optional breath lost is the careful side.
 */
export const keySetUnderWay = (rows: readonly SetDraft[], timerUsed: boolean): boolean => timerUsed || rows.some((r) => !draftIsEmpty(r));

/** The Dial-Up Breath's endpoint for one card (MIRROR-COACH P7): only the flagged key set, never on an off day, and
 *  only when the view has one (the dev harnesses do not). The server decides the rest. */
export const rampEndpointFor = (e: { isKeySet?: boolean | null }, kind: string | null | undefined, api: Pick<TodayApi, 'ramp'>): string | null =>
  (e.isKeySet && kind !== 'recovery' ? api.ramp ?? null : null);

/** The session just marked Done, kept on screen for its cool-down (MIRROR-COACH P6). */
interface FinishedSession { programId: string; sessionId: string; label: string; exercises: TodayExercise[] }

interface ExerciseDraft { sets: SetDraft[]; clientNote: string; videoUrl: string }
interface Msg { id: string; body: string; mine: boolean; fromCoach: boolean; createdAt: string; readAt?: string | null; unread?: boolean }

export function TodayView({ api = TODAY_API, onSession }: { api?: TodayApi; onSession?: (has: boolean) => void }) {
  const [data, setData] = useState<TodayPayloadPlus | null>(null);
  const [drafts, setDrafts] = useState<Record<string, ExerciseDraft>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [unit, setUnit] = useState<WeightUnit>('kg');
  // the unit the drafts are written in RIGHT NOW. A load that resolves after a kg/lb switch (React runs the mount effect
  // twice in development; a save reloads) must build its rows in the new unit — built in the unit it started with, it
  // put "135" under a kg label (found by the live probe, 2026-09-25)
  const unitRef = useRef<WeightUnit>('kg');
  const [busy, setBusy] = useState(false);
  const [thread, setThread] = useState<Msg[]>([]);
  const [readiness, setReadiness] = useState<WarmupReadiness | null>(null);
  const [msg, setMsg] = useState('');
  // MIRROR-COACH P6: sessions whose automatic cool-down was tapped done on this visit, and the one just marked Done
  const [cooldownDoneIds, setCooldownDoneIds] = useState<string[]>([]);
  const [finished, setFinished] = useState<FinishedSession | null>(null);
  const finishedRef = useRef<HTMLDivElement | null>(null);
  // after Done, bring the finished session's cool-down into view (it renders at the top; the thumb is at the bottom)
  useEffect(() => { if (finished) finishedRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }); }, [finished]);
  // PLAT-P06 (2026-10-28): the launcher's sheets (one open at a time) and the player (frozen at Start: a reload behind it
  // never swaps the session it is playing)
  const [sheet, setSheet] = useState<SheetId | null>(null);
  const [player, setPlayer] = useState<{ coach: CoachSession; initial?: PlayerState } | null>(null);
  const [warmupCtx, setWarmupCtx] = useState<WarmupContext | null>(null);
  const resumed = useRef(false);

  const load = useCallback(async () => {
    const r = await fetch(api.today); const j: TodayPayloadPlus = await r.json(); setData(j);
    if (j.today) {
      const u = unitRef.current;
      const d: Record<string, ExerciseDraft> = {};
      for (const e of j.today.session.exercises) {
        const prev = j.open?.logs.find((l) => l.sessionExerciseId === e.id);
        d[e.id] = { sets: draftsFor(e.sets, prev?.setLogs, u), clientNote: prev?.clientNote ?? '', videoUrl: prev?.videoUrl ?? '' };
      }
      setDrafts(d);
    }
    if (j.program && api.messages) {
      const t = await fetch(`${api.messages}?programId=${j.program.id}`); const msgs: Msg[] = (await t.json()).messages ?? []; setThread(msgs);
      void markReadIfNeeded(`${api.messages}/read`, j.program.id, msgs);
    }
  }, [api]);
  useEffect(() => { const u = readWeightUnit(); unitRef.current = u; setUnit(u); void load(); }, [load]);
  // the warm-up's server context, for the player's warm-up (the full session's warm-up card reads its own)
  useEffect(() => {
    if (!api.warmup) { setWarmupCtx(FALLBACK_WARMUP_CONTEXT); return; }
    fetch(api.warmup).then((r) => (r.ok ? r.json() : null)).then((j) => setWarmupCtx(j ? readWarmupContext(j) : FALLBACK_WARMUP_CONTEXT)).catch(() => setWarmupCtx(FALLBACK_WARMUP_CONTEXT));
  }, [api.warmup]);
  useEffect(() => { onSession?.(!!(data?.today && !data.hardStopped && data.today.session.exercises.length)); }, [data, onSession]);

  const switchUnit = (to: WeightUnit) => {
    const from = unitRef.current;
    if (to === from) return;
    unitRef.current = to;
    setDrafts((all) => Object.fromEntries(Object.entries(all).map(([k, d]) => [k, { ...d, sets: convertDrafts(d.sets, from, to) }])));
    setUnit(to); writeWeightUnit(to);
  };

  const logBody = (complete: boolean, rows: Record<string, SetDraft[]> = {}) => {
    if (!data?.today || !data.program) return null;
    // MIRROR-COACH P8 FIX (2026-09-30): what this card served on each slot — the gate's easier step, or null for "as
    // written" — so the coach's inbox never reads a logged easier step as the jump (the server checks the claim)
    const logs = data.today.session.exercises.filter((e) => drafts[e.id]).map((e) => ({ sessionExerciseId: e.id, sets: draftsToInput(rows[e.id] ?? drafts[e.id].sets, unit), clientNote: drafts[e.id].clientNote, videoUrl: drafts[e.id].videoUrl, servedExerciseId: servedClaim(e) }));
    return JSON.stringify({ programId: data.program.id, sessionId: data.today.session.id, logs, complete });
  };
  const submit = async (complete: boolean) => {
    if (!data?.today || !data.program) return;
    setBusy(true); setErrors({});
    const r = await fetch(api.log, { method: 'POST', headers: { 'content-type': 'application/json' }, body: logBody(complete) });
    setBusy(false);
    if (!r.ok) {
      const j = await r.json().catch(() => ({})) as { error?: string; sessionExerciseId?: string; set?: number; message?: string; href?: string | null };
      const copy = j.error && j.error in SET_LOG_ERROR_COPY ? SET_LOG_ERROR_COPY[j.error as SetLogError] : null;
      // COACH-LOOP P1 (2026-10-20): the teen gate's refusal says what is needed and where (lib/coach/teenGate.ts)
      if (!copy && j.message) {
        const href = j.href;
        toast.error(j.message, href ? { action: { label: 'Open', onClick: () => { window.location.href = href; } } } : undefined);
        return;
      }
      if (copy && j.sessionExerciseId) setErrors({ [j.sessionExerciseId]: `${j.set ? `Set ${j.set}: ` : ''}${copy}` });
      toast.error(copy ? `Not saved. ${j.set ? `Set ${j.set}: ` : ''}${copy}` : logged(saveErrorMessage(), 'today', j.error ?? r.status));   // LANG-PASS L2: was the raw code or status
      return;
    }
    toast.success(complete ? 'Session done — your coach will see it' : 'Saved');
    // MIRROR-COACH P6: Done before the cool-down — keep this session's cool-down on screen (the reload moves Today on)
    const s = data.today.session;
    if (complete && needsAutoCooldown(s.exercises, s.kind) && !data.open?.cooldownDone && !cooldownDoneIds.includes(s.id)) {
      setFinished({ programId: data.program.id, sessionId: s.id, label: s.label, exercises: s.exercises });
    }
    void load();
  };
  /** PLAT-P06: the player's save — the same log route and body as Save / Done; then the cool-down route when FEL's ran. */
  const savePlayed = async (o: { complete: boolean; cooldown: boolean; keepalive?: boolean; rows?: Record<string, SetDraft[]> }): Promise<FinishResult> => {
    const body = logBody(o.complete, o.rows);
    if (!body || !data?.today || !data.program) return { ok: false, line: null };
    try {
      const r = await fetch(api.log, { method: 'POST', headers: { 'content-type': 'application/json' }, body, ...(o.keepalive ? { keepalive: true } : {}) });
      if (!r.ok) {
        const j = await r.json().catch(() => ({})) as { error?: string; set?: number; message?: string };
        const copy = j.error && j.error in SET_LOG_ERROR_COPY ? SET_LOG_ERROR_COPY[j.error as SetLogError] : null;
        return { ok: false, line: j.message ?? (copy ? `${j.set ? `Set ${j.set}: ` : ''}${copy}` : null) };
      }
      if (o.complete && o.cooldown && api.cooldown) {
        const sid = data.today.session.id;
        await fetch(api.cooldown, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ programId: data.program.id, sessionId: sid }) })
          .then((c) => { if (c.ok) markCooldown(sid); }).catch(() => {});
      }
      return { ok: true, line: null };
    } catch { return { ok: false, line: null }; }
  };
  const send = async () => {
    if (!data?.program || !msg.trim() || !api.messages) return;
    const r = await fetch(api.messages, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ programId: data.program.id, body: msg }) });
    if (r.ok) { setMsg(''); const t = await fetch(`${api.messages}?programId=${data.program.id}`); setThread((await t.json()).messages ?? []); }
    else toast.error((await r.json().catch(() => ({}))).message ?? 'Message not sent. Try again.');
  };

  const layout = useMemo(() => todayLayout(data?.today?.session.exercises ?? []), [data]);
  const markCooldown = (sessionId: string) => setCooldownDoneIds((ids) => (ids.includes(sessionId) ? ids : [...ids, sessionId]));

  /** PLAT-P06: the coach's session as the player plays it — FEL's warm-up and cool-down when Today shows them. */
  const coachSession = (): CoachSession | null => {
    if (!data?.today) return null;
    const s = data.today.session;
    const warm = s.exercises.length && todayWarmupKind(s.exercises, s.kind) === 'generated'
      ? planFor(s.exercises, warmupCtx ?? FALLBACK_WARMUP_CONTEXT, suggestedMinutes(readiness), readiness) : null;
    const cool = needsAutoCooldown(s.exercises, s.kind) && !data.open?.cooldownDone && !cooldownDoneIds.includes(s.id) ? generateCooldown(s.exercises) : null;
    return fromCoachToday(data.today, { clips: data.clips ?? {}, warmup: warm, cooldown: cool });
  };
  const start = (initial?: PlayerState) => { const c = coachSession(); if (c && c.session.steps.length) { setSheet(null); setPlayer({ coach: c, initial }); } };
  const closePlayer = () => { setPlayer(null); void load(); };
  // back from filming a set: the session picks up where it stood, with no tap (components/session-player/coach-player.tsx)
  useEffect(() => {
    if (resumed.current || !data?.today || data.hardStopped || !warmupCtx) return;
    resumed.current = true;
    const r = readResume(data.today.session.id);
    if (r) { writeResume(null); start(resumeState(r)); return; }
    // EVERY-SCREEN P2: from Train's Today card ("Start today's session", /coach?start=today) the player opens by itself,
    // once; the address is put back to /coach so closing the player does not start it again
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('start') === 'today') {
      window.history.replaceState(null, '', window.location.pathname);
      if (data.today.session.exercises.length > 0) start();
    }
  }, [data, warmupCtx]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <div className="flex justify-center py-16 text-fel-dim"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  // MIRROR-COACH P5 FIX (2026-09-29, code review) — Finding "General training … is not gated by the intake's
  // red-flag hard stop": checked ahead of the "no program" / "program complete" branches below, and ahead of every
  // exercise card and its logging form — a standing red flag pauses Today outright rather than one card at a time.
  // The server (saveClientLog, lib/coach/todayServer.ts) refuses the write either way; this is what an athlete sees
  // instead of a session they can no longer actually save.
  if (data.hardStopped) return (
    <div className="fel-card rounded-xl p-6 text-center space-y-3" data-testid="today-hard-stopped">
      <p className="text-[15px] font-semibold leading-snug text-[#FFB020]">{data.redFlagCopy}</p>
      <p className="text-xs text-fel-white-50">Training is paused here until you&apos;ve checked with a clinician and cleared it from the Mirror. This isn&apos;t a diagnosis — it&apos;s just a pause.</p>
      <Link href="/play/mirror" className="inline-block rounded-lg bg-fel-wash-10 px-4 py-2 text-xs font-semibold text-fel-white-85">
        Go to the Mirror
      </Link>
    </div>
  );
  // MIRROR-COACH P6: the session just marked Done, with its cool-down, above whatever Today shows next (even "Program
  // complete" — the last session of a program deserves its cool-down too)
  const finishedCard = finished ? (
    <div ref={finishedRef} className="space-y-1" data-finished-session={finished.sessionId}>
      <CooldownCard key={`finished-${finished.sessionId}`} exercises={finished.exercises} programId={finished.programId} sessionId={finished.sessionId}
        endpoint={api.cooldown ?? null} lead={`${finished.label} done. Cool down now, while you're still warm.`} onDone={() => markCooldown(finished.sessionId)} />
      <button type="button" onClick={() => setFinished(null)} className="px-1 text-xs text-fel-dim" data-finished-close>Close</button>
    </div>
  ) : null;
  // COACH-PARITY: habits and check-ins come from the coach, not the program, so they show with or without one.
  // PLAT-P06: each in its own sheet behind one line (a row shows only once its sheet has something in it)
  const parity = (
    <>
      {api.checkins && <LauncherSheet id="checkin" title={C.rows.checkin} open={sheet} onOpen={setSheet}><CheckinCard api={api.checkins} /></LauncherSheet>}
      {api.habits && <LauncherSheet id="habits" title={C.rows.habits} open={sheet} onOpen={setSheet}><HabitsToday api={api.habits} /></LauncherSheet>}
      {/* COACH-DELIVERY COA-05 (2026-10-26): the coach's upcoming roster sessions (nothing until the pending SQL) */}
      {api.schedule && <LauncherSheet id="schedule" title={C.rows.schedule} open={sheet} onOpen={setSheet}><MySchedule api={api.schedule} /></LauncherSheet>}
    </>
  );
  if (!data.program || !data.today) return (
    <div className="space-y-4">
      <style>{LAUNCHER_KEYFRAMES}</style>
      {finishedCard}
      {/* premium-ui P8: the empty day as an empty state — a figure and the one line, not a grey box. PLAT-P06: /training's
          "No coach yet" lives here now (/training redirects to Today) */}
      {data.program ? <EmptyState title="Program complete" line="Program complete — nothing left on the plan. Talk to your coach about the next block." />
        : data.coached === false ? <EmptyState title={C.noCoachTitle} line={C.noCoachLine} testId="today-no-coach" action={<Link href="/modes" className={L.quietCta}>{C.noCoachCta}</Link>} />
          : <EmptyState title="No program yet" line={data.coached ? C.noProgramLine : 'No active program yet. A certified coach assigns one from a Plan in Camp.'} />}
      <nav className={`${L.rows} [&:not(:has([data-testid^=today-row]))]:hidden`} aria-label={C.rowsLabel}>{parity}</nav>
    </div>
  );
  const { program, today } = data;
  const recovery = today.session.kind === 'recovery';
  const card = (e: TodayExercise, label: string | null) => {
    const d = drafts[e.id]; if (!d) return null;
    const put = (patch: Partial<ExerciseDraft>) => setDrafts((s) => ({ ...s, [e.id]: { ...s[e.id], ...patch } }));
    return (
      <ExerciseCard key={e.id} e={e} label={label} draft={d} unit={unit} error={errors[e.id] ?? null} simpleLog={recovery}
        rampEndpoint={rampEndpointFor(e, today.session.kind, api)}
        lastTime={lastTimeLine(today.lastTime?.[e.id], unit)}
        prev={data.open?.logs.find((l) => l.sessionExerciseId === e.id) ?? null}
        onSets={(sets) => put({ sets })} onNote={(clientNote) => put({ clientNote })} onVideo={(videoUrl) => put({ videoUrl })} />
    );
  };
  const playable = today.session.exercises.length > 0;
  const unread = unreadInThread(thread);
  return (
    <div className="space-y-4" data-testid="today">
      <style>{LAUNCHER_KEYFRAMES}</style>
      {finishedCard}
      {api.branding && <CoachBrandBar api={api.branding} />}
      {/* PLAT-P06: the coach's note on top — their newest word since the last session (lib/coach/coachReply.ts) */}
      {data.reply && <CoachReplyCard reply={data.reply} small />}
      {api.availability && <MyAvailabilityLine endpoint={api.availability} />}
      {/* COACH-AI-DRAFT (2026-10-24): what the coach approved from this week's draft, and their note */}
      {api.planUpdates && <PlanUpdateCard api={api.planUpdates} coachName={program.coachName} />}
      <ReadinessTodayLine note={today.readiness} api={api.readiness} />
      {/* PLAT-P06: the launcher — today's session, ONE primary, the week */}
      <section className={L.card} data-today-launcher data-session-kind={today.session.kind}>
        <h2 className={L.title} data-today-title>{today.block.label} · {today.session.label}</h2>
        {recovery && <p className={`${L.offDay} mt-1`} data-off-day-line>{OFF_DAY_LINE}</p>}
        {playable && <div className={L.cta} data-today-start><PrimaryCta onClick={() => start()} testId="today-start">{C.start}</PrimaryCta></div>}
        {today.week && today.week.entries.length > 1 && <WeekDots label={today.week.label} entries={today.week.entries} />}
      </section>
      <nav className={L.rows} aria-label={C.rowsLabel}>
        {/* How you feel: the pain follow-ups and the readiness check-in, at the top of the full session (their place, as before) */}
        <LauncherRow label={C.rows.feel} onClick={() => setSheet('plan')} testId="today-row-feel" />
        {parity}
        <LauncherRow label={C.rows.plan} onClick={() => setSheet('plan')} testId="today-row-plan" />
        {api.messages && <LauncherRow label={C.rows.thread} side={unread ? `${unread}` : undefined} onClick={() => setSheet('thread')} testId="today-row-thread" />}
      </nav>

      {/* The full session, as Today laid it out before PLAT-P06, behind "Full session": every card, its logging, its timers,
          the warm-up and cool-down cards, Save and Done. The player logs into the same drafts. */}
      <LauncherSheet id="plan" title={C.rows.plan} open={sheet} onOpen={setSheet} always>
      <div className="space-y-4">
      <NextMorningFollowUps />
      <ReadinessCheckInCard onRead={(r) => setReadiness(r.level)} warmup={todayWarmupKind(today.session.exercises, today.session.kind)} />
      <div className="fel-card rounded-xl p-4" data-session-kind={today.session.kind}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[12px] uppercase tracking-wider text-fel-dim">{program.name} · coach {program.coachName}</div>
            <div className="fel-heading text-lg text-white mt-1">{today.block.label} · {today.session.label}</div>
            <div className="text-xs text-fel-dim mt-0.5">Session {today.index + 1} of {today.total}</div>
            {recovery && <div className="text-xs text-[#7BD389]/90 mt-1">{OFF_DAY_LINE}</div>}
          </div>
          {!recovery && <UnitSwitch unit={unit} onChange={switchUnit} />}
        </div>
        {today.week && today.week.entries.length > 1 && <WeekStrip label={today.week.label} entries={today.week.entries} />}
      </div>
      {today.session.exercises.length === 0 && !today.session.held?.length && <div className="fel-card rounded-xl p-4 text-sm text-fel-white-60">Your coach has made this session but not put anything in it yet.</div>}
      {/* MIRROR-COACH P8: items the protocol gate holds back today (no ungated easier step on their ladder) */}
      {today.session.held && <GateHeldList items={today.session.held} />}
      {today.session.exercises.length > 0 && showsGeneratedWarmup(today.session.kind) && <WarmupPrep exercises={today.session.exercises} contextUrl={api.warmup ?? null} readiness={readiness} />}
      {layout.map((sec) => (
        <section key={sec.section} className="space-y-2" data-section={sec.section} aria-label={sec.label}>
          <div className="px-1">
            <div className="text-[12px] uppercase tracking-wider text-fel-white-50">{sec.label}</div>
            <div className="text-[12px] text-fel-quiet">{sec.meaning}</div>
          </div>
          {sec.blocks.map((b) => b.kind === 'single' ? card(b.item, b.label) : (
            <div key={`ss-${b.group}-${b.items[0].item.id}`} className="rounded-xl border border-fel-cyan/20 p-2 space-y-2" data-superset={b.group}>
              <div className="px-1">
                <div className="text-xs font-medium text-fel-cyan">Superset {b.group}</div>
                <div className="text-[12px] text-fel-dim">{supersetHint(b.items.map((x) => x.label))}</div>
              </div>
              {b.items.map((x) => card(x.item, x.label))}
            </div>
          ))}
        </section>
      ))}
      {/* not while the session just finished has its cool-down up: this card is the NEXT session's (see the P6 fix) */}
      {!showsNextCooldown(finished) ? null : (
        <CooldownCard key={`cooldown-${today.session.id}`} exercises={today.session.exercises} kind={today.session.kind} programId={program.id} sessionId={today.session.id}
          endpoint={api.cooldown ?? null} done={!!data.open?.cooldownDone || cooldownDoneIds.includes(today.session.id)} onDone={() => markCooldown(today.session.id)} />
      )}
      <div className="flex gap-2">
        <button disabled={busy} onClick={() => submit(false)} className="flex-1 rounded-xl border border-fel-wire-10 py-3 text-sm text-fel-white-80">Save</button>
        <button disabled={busy} onClick={() => submit(true)} className="flex-1 rounded-xl bg-fel-cyan/15 border border-fel-cyan/40 py-3 text-sm font-medium text-fel-cyan flex items-center justify-center gap-2"><CheckCircle2 className="h-4 w-4" /> Done</button>
      </div>
      </div>
      </LauncherSheet>

      {/* The thread: the coach's comments and every message, the reply among them */}
      {api.messages && (
        <LauncherSheet id="thread" title={C.rows.thread} open={sheet} onOpen={setSheet} always>
        <div className="space-y-4">
        {data.recentComments.length > 0 && (
          <div className="fel-card rounded-xl p-4 space-y-2">
            <div className="text-[12px] uppercase tracking-wider text-fel-dim">Coach comments</div>
            {data.recentComments.map((c, i) => <div key={i} className="text-sm text-fel-white-80"><span className="text-fel-white-50">{c.exercise}:</span> {c.comment}</div>)}
          </div>
        )}
        <div className="fel-card rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-[12px] uppercase tracking-wider text-fel-dim"><MessageSquare className="h-3.5 w-3.5" /> Thread with {program.coachName}<UnreadPill n={unread} /><LiveSessionLink programId={program.id} role="client" /></div>
          <ThreadMessages thread={thread} />
          <div className="flex gap-2"><input value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void send(); }} placeholder="Message your coach" className="flex-1 min-w-0 rounded-lg bg-fel-wash-5 border border-fel-wire-10 px-2 py-1.5 text-white text-sm" /><button onClick={send} className="rounded-lg border border-fel-wire-10 px-3 text-sm text-fel-white-80">Send</button></div>
        </div>
        </div>
        </LauncherSheet>
      )}

      {player && (
        <Layer><CoachSessionPlayer coach={player.coach} initial={player.initial} exercises={today.session.exercises} drafts={drafts} unit={unit} simpleLog={recovery}
          reply={data.reply ?? null} onRows={(slot, sets) => setDrafts((s) => (s[slot] ? { ...s, [slot]: { ...s[slot], sets } } : s))}
          save={savePlayed} onClose={closePlayer} /></Layer>
      )}
    </div>
  );
}

/** PLAT-P06: the launcher's sheets. `plan`, `thread`: always mounted (the full session's cards and the thread keep their state
 *  and reads), shown when open. The others: a row that shows once the sheet has something in it (nothing until the pending
 *  SQL is applied), and the sheet. */
type SheetId = 'plan' | 'thread' | 'checkin' | 'habits' | 'schedule';

function LauncherRow({ label, side, onClick, testId }: { label: string; side?: string; onClick: () => void; testId?: string }) {
  return (
    <button type="button" className={L.row} onClick={onClick} data-testid={testId}>
      <span>{label}</span>
      <span className="flex items-center gap-2">{side && <span className={L.rowSide}>{side}</span>}<ChevronRight aria-hidden className="h-4 w-4 text-fel-soft" /></span>
    </button>
  );
}

function LauncherSheet({ id, title, open, onOpen, always = false, children }: {
  id: SheetId; title: string; open: SheetId | null; onOpen: (s: SheetId | null) => void; always?: boolean; children: ReactNode;
}) {
  // a state, not a ref: the body mounts a render later, inside the Layer's portal
  const [body, setBody] = useState<HTMLDivElement | null>(null);
  const [has, setHas] = useState(always);
  // a parity sheet's row shows only once its card renders something (each renders nothing until its SQL is applied)
  useEffect(() => {
    if (always) return;
    const el = body;
    if (!el || typeof MutationObserver === 'undefined') return;
    const check = () => setHas(el.childElementCount > 0);
    const mo = new MutationObserver(check);
    mo.observe(el, { childList: true, subtree: true });
    check();
    return () => mo.disconnect();
  }, [always, body]);
  const shown = open === id;
  return (
    <>
      {!always && has && <LauncherRow label={title} onClick={() => onOpen(id)} testId={`today-row-${id}`} />}
      <Layer>
      <div hidden={!shown} data-today-sheet={id} data-open={shown ? '1' : '0'}>
        <div className={L.sheetVeil} onClick={() => onOpen(null)} aria-hidden />
        <div className={L.sheet} role="dialog" aria-modal="true" aria-label={title}>
          <div className={L.sheetHead}>
            <p className={L.sheetTitle}>{title}</p>
            <button type="button" aria-label={C.close} className={L.sheetClose} onClick={() => onOpen(null)}><X className="h-5 w-5" /></button>
          </div>
          <div ref={setBody}>{children}</div>
        </div>
      </div>
      </Layer>
    </>
  );
}


/** Today's own cool-down card shows only when no just-finished session's card is up (MIRROR-COACH P6 FIX, 2026-09-29):
 *  both at once put the next session's done tap by the Done button, where the finished session's tap belonged. */
export const showsNextCooldown = (finished: { sessionId: string } | null): boolean => finished === null;

/**
 * PLAT-P06 (2026-10-28): the week on the launcher, as marks, not words — done, today, next, an off day dashed. Each mark
 * names itself to a screen reader (the list's label carries the whole week); the words are in WeekStrip, in the full
 * session.
 */
export function WeekDots({ label, entries }: { label: string; entries: readonly WeekEntry[] }) {
  const look = (e: WeekEntry) => e.state === 'today' ? 'bg-fel-cyan' : e.state === 'done' ? 'bg-[#7BD389]'
    : e.kind === 'recovery' ? 'border border-dashed border-[#7BD389]/60' : 'bg-fel-wash-15';
  const said = entries.map((e) => `${e.label}${e.state === 'done' ? ', done' : e.state === 'today' ? ', today' : ''}`).join('; ');
  return (
    <ol className="mt-4 flex gap-1.5" aria-label={`This week, ${label}: ${said}`} data-testid="week-dots">
      {entries.map((e) => <li key={e.id} data-week-entry={e.id} data-kind={e.kind} data-state={e.state} className={`h-1.5 flex-1 rounded-full ${look(e)}`} />)}
    </ol>
  );
}

/**
 * This week on Today (MIRROR-COACH P6, 2026-09-29): the block's sessions in order, done / today / next, an off day named
 * as an off day. lib/coach/offDay.ts weekView builds the entries; this only draws them.
 */
export function WeekStrip({ label, entries }: { label: string; entries: readonly WeekEntry[] }) {
  const look = (e: WeekEntry) => e.state === 'today' ? 'border-fel-cyan/60 bg-fel-cyan/10 text-fel-cyan'
    : e.state === 'done' ? 'border-[#7BD389]/40 bg-[#7BD389]/10 text-[#7BD389]'
      : e.kind === 'recovery' ? 'border-dashed border-[#7BD389]/40 text-[#7BD389]/80' : 'border-fel-wire-15 text-white/60';
  return (
    <div className="mt-3 space-y-1" data-testid="week-strip">
      <div className="text-[12px] uppercase tracking-wider text-fel-quiet">This week · {label}</div>
      <ol className="flex flex-wrap gap-1" aria-label={`This week, ${label}`}>
        {entries.map((e) => (
          <li key={e.id} data-week-entry={e.id} data-kind={e.kind} data-state={e.state}
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[12px] leading-tight ${look(e)}`}>
            {e.state === 'done' && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
            <span>{e.label}</span>
            {e.state === 'today' && <span className="sr-only">(today)</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** One prescribed exercise: what to do, how to do it, and its sets. */
function ExerciseCard({ e, label, draft, unit, error, prev, simpleLog = false, rampEndpoint = null, lastTime = null, onSets, onNote, onVideo }: {
  e: TodayExercise; label: string | null; draft: ExerciseDraft; unit: WeightUnit; error: string | null; prev: OpenLog | null;
  /** An off day logs minutes or reps only (MIRROR-COACH P6): no weight, reps left or effort to ask about a walk. */
  simpleLog?: boolean;
  /** MIRROR-COACH P7: GET/POST /api/breath/ramp for the flagged key set (rampEndpointFor), else null — no Dial-Up offer. */
  rampEndpoint?: string | null;
  /** MIRROR-PROGRESS: "Last time: 3×8 @ 60 kg" (lib/coach/loop.ts lastTimeLine), or null — never done before. */
  lastTime?: string | null;
  onSets: (s: SetDraft[]) => void; onNote: (v: string) => void; onVideo: (v: string) => void;
}) {
  // MIRROR-COACH P7 FIX: a timer on this card was started this visit (the set is under way), and the Dial-Up is running
  const [timerUsed, setTimerUsed] = useState(false);
  const [rampBusy, setRampBusy] = useState(false);
  const onRunChange = useCallback((kind: string | null) => { if (kind) setTimerUsed(true); }, []);
  const cardRef = useRef<HTMLDivElement | null>(null);
  // MIRROR-COACH P7: after the Dial-Up Breath, the set starts — bring its set-up line (or its first set row) into view
  const toTheSet = useCallback(() => {
    cardRef.current?.querySelector('[data-setup], [data-set-row]')?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  }, []);
  const c = e.coaching;
  const timed = !!e.workSeconds;
  const earlier = prev ? logLines(prev, unit) : null;
  const tags = [c.pattern?.label, c.brace?.label, ...c.equipment].filter(Boolean).join(' · ');
  // a finished (or stopped) work run fills the first set row with no seconds yet
  const onWork = useCallback((seconds: number) => {
    const i = nextTimedRow(draft.sets);
    if (i < 0) return;
    onSets(draft.sets.map((r, k) => (k === i ? { ...r, workSeconds: String(seconds) } : r)));
  }, [draft.sets, onSets]);
  return (
    <div ref={cardRef} className={`fel-card rounded-xl p-4 space-y-3 ${e.isKeySet ? 'border border-fel-gold/30' : ''}`} data-exercise={e.id} data-key-set={e.isKeySet ? 'true' : undefined}>
      <div className="space-y-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {label && <span className="rounded bg-fel-cyan/15 px-1 text-[12px] font-semibold text-fel-cyan" data-label>{label}</span>}
          {e.isKeySet && <span className="inline-flex items-center gap-0.5 rounded bg-fel-gold/15 px-1 text-[12px] font-semibold text-fel-gold" data-key-badge><KeyRound className="h-2.5 w-2.5" aria-hidden="true" />KEY SET</span>}
          <span className="text-white font-medium" data-name>{e.name}</span>
        </div>
        <div className="text-xs text-fel-white-60" data-dose>{e.dose} · tempo {e.tempo} · rest {e.restSeconds}s</div>
        {lastTime && <div className="text-xs text-fel-cyan/75" data-last-time>{lastTime}</div>}
        {tags && <div className="text-[12px] text-fel-quiet">{tags}</div>}
        {e.isKeySet && <div className="text-[12px] text-fel-gold/80">{KEY_SET_LINE}</div>}
      </div>
      {/* MIRROR-COACH P8: the protocol gate served this easier step in place of what was prescribed, and says why */}
      {e.protocolGate && <GateSwapLine note={e.protocolGate} />}
      {/* MIRROR-COACH P7: the Dial-Up Breath, before set-up and the first set — rendered only when the server says so */}
      {rampEndpoint && <RampBreath sessionExerciseId={e.id} endpoint={rampEndpoint} started={keySetUnderWay(draft.sets, timerUsed)} onDone={toTheSet} onRunningChange={setRampBusy} />}

      {c.band && <div className="text-xs text-fel-white-70" data-band={c.band.id}><span className="font-medium text-white">{c.band.label}</span> <span className="text-fel-dim">({c.band.rir})</span>: {c.band.meaning}</div>}
      {c.setup.length > 0 && (
        <div className="space-y-0.5" data-setup>
          <div className="text-[12px] uppercase tracking-wider text-fel-dim">Before the first rep</div>
          {c.setup.map((s) => <div key={s.id} className="text-sm text-fel-white-85">· {s.text}</div>)}
        </div>
      )}
      {e.coachNote && <CoachNote note={e.coachNote} />}
      {c.cues.length > 0 && (
        <div className="space-y-0.5" data-cues>
          <div className="text-[12px] uppercase tracking-wider text-fel-dim">Cues</div>
          {c.cues.map((q) => <div key={q} className="text-sm text-fel-white-85">· {q}</div>)}
        </div>
      )}
      {c.faults.length > 0 && (
        <div className="space-y-0.5" data-faults>
          <div className="text-[12px] uppercase tracking-wider text-fel-dim">Common faults</div>
          {c.faults.map((f) => <div key={f.fault} className="text-sm text-fel-white-75"><span className="text-fel-white-90">{f.fault}</span>{f.fix && <span className="text-fel-white-55"> → {f.fix}</span>}</div>)}
        </div>
      )}
      {c.easier && <div className="text-xs text-fel-white-60" data-easier>{easierLine(c.easier.name)}</div>}
      {c.demo && (
        <div data-demo={c.demo.kind}>
          {/* COACH-DELIVERY COA-09: never an embed. A YouTube demo is a labelled outbound link; FEL's own video autoplays
              (muted, looped, inline: the premium rule — no tap to start) */}
          {c.demo.kind === 'link' ? (
            <a href={c.demo.href} target="_blank" rel="noreferrer noopener" className="inline-flex min-h-11 items-center gap-1 text-xs text-fel-cyan"><ExternalLink className="h-3.5 w-3.5" /> {c.demo.site === 'youtube' ? 'Demo on YouTube (opens outside FEL)' : 'Watch the demo'}</a>
          ) : (
            <video src={c.demo.src} autoPlay muted loop playsInline preload="metadata" aria-label={`${e.name} demo`} className="w-full rounded-lg border border-fel-wire-10 bg-black" />
          )}
        </div>
      )}

      <SetTimer timers={e.timers} onWorkLogged={timed ? onWork : undefined} testId={`timer-${e.id}`}
        onRunChange={onRunChange} settleBlocked={rampBusy} breath={e.breath ?? null} />
      {earlier?.kind === 'legacy' && (
        <div className="rounded-lg border border-fel-wire-8 bg-white/[0.03] px-2 py-1.5 text-xs text-fel-white-55" data-legacy-log>
          Saved earlier: {earlier.lines[0]}
        </div>
      )}
      <SetLogger name={e.name} rows={draft.sets} unit={unit} timed={timed} simple={simpleLog || simpleLogging(e)} youth={!!e.youthRules} repsHint={repsPlaceholder(e.reps)} workHint={String(e.workSeconds ?? '')} onChange={onSets} />
      {error && <div className="text-xs text-fel-crimson" role="alert" data-set-error>{error}</div>}
      {/* the client's free-text line to the coach — kept alongside the pain check-in (phase 5), not replaced by it: a
         note can say "felt off" about form or effort with no pain in it at all. */}
      <textarea value={draft.clientNote} onChange={(ev) => onNote(ev.target.value)} placeholder={NOTE_PROMPT} aria-label={`${e.name}: note to your coach`} rows={2} maxLength={500} className="w-full resize-y rounded-lg bg-fel-wash-5 border border-fel-wire-10 px-2 py-1.5 text-white text-sm" />
      <PainCheckInChip exerciseName={e.name} programExerciseId={e.exerciseId} />
      <FilmSetLink exercise={e} />
      <div className="flex items-center gap-2"><Video className="h-4 w-4 shrink-0 text-fel-dim" /><input value={draft.videoUrl} onChange={(ev) => onVideo(ev.target.value)} placeholder="Form video link (https://…)" aria-label={`${e.name}: form video link`} className="flex-1 min-w-0 rounded-lg bg-fel-wash-5 border border-fel-wire-10 px-2 py-1.5 text-white text-sm" /></div>
    </div>
  );
}
