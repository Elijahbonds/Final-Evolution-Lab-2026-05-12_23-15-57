// lane/rewards-a (L1, rewards plan R1 + R10; owner 2026-12-17 rw1): one line on Train under today's drill — "Trained today" and the
// training weeks. Server-rendered, no script. Renders nothing unless the server flag TRAINING_DAYS_ENABLED and the switch
// rewards.trainLine are both on (the page passes null otherwise). Only yes/no and counts of days: never a number from a row.
import { CheckCircle2, CalendarCheck } from 'lucide-react';
import { trainLineText, type TrainingView } from '@/lib/training-day/core';

export function TrainedTodayLine({ view }: { view: TrainingView | null }) {
  if (!view) return null;
  const text = trainLineText(view);
  return (
    <section data-testid="trained-today-line" data-trained-today={view.trainedToday ? '1' : '0'} data-training-week={view.weeks.thisWeek}
      className="-mt-3 mb-6 flex items-start gap-3 rounded-2xl border border-fel-emerald/20 bg-fel-emerald/[0.04] px-4 py-3">
      {view.trainedToday
        ? <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-fel-emerald" />
        : <CalendarCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-fel-white-50" />}
      <div className="min-w-0 text-[14px] leading-snug">
        <p className={view.trainedToday ? 'font-bold text-fel-emerald' : 'text-fel-white-70'}>{text.today}</p>
        <p className="mt-0.5 text-fel-white-60" data-training-weeks={view.weeks.run}>{text.week}</p>
      </div>
    </section>
  );
}
