// GROUP-SESSIONS (2026-12-26): the end-of-session recap, the same panel on the coach's board and on each phone.
// Owner (2026-12-26): "Winners and personal records to the crew", "Attendance and streak for each athlete". The streak,
// his note to each athlete and the shareable card need somewhere to be kept: docs/GROUP-SESSIONS-PLAN.md section 9.
// A first mark is called a first mark, never a best: there was nothing to beat.
import { Chip, Title } from '@/components/ui/fel';
import { TYPE } from '@/lib/design/type';
import type { Station } from '@/lib/group-sessions/template';
import { COUNT_WORD, W } from './words';

export interface RecapPanelProps {
  stations: readonly Station[];
  standings: { key: string; name: string; place: number | null; points: number | null; reps: number; you: boolean }[];
  stationWinners: { stationIdx: number; names: string[]; value: number }[];
  marks: { who: string; stationIdx: number; value: number; was: number | null; test: boolean }[];
  attendance: { who: string; status: number; visits: number; of: number }[];
  wins: { who: string; n: number }[];
  marksTitle?: string;
  /** What the standings' number is: clean reps (the default) or place points. */
  unit?: string;
}

const CARD = 'rounded-xl border border-fel-line bg-fel-surface p-4';

export function RecapPanel({ stations, standings, stationWinners, marks, attendance, wins, marksTitle, unit = COUNT_WORD.camera }: RecapPanelProps) {
  return (
    <div data-gs-recap className="mx-auto flex max-w-5xl flex-col gap-3">
      <Title kind="page">{W.recap}</Title>
      <div className="grid gap-3 md:grid-cols-2">
        <section className={CARD}>
          <p className={`${TYPE.label} text-fel-dim`}>{W.standings} · {unit}</p>
          <ol className="mt-2 flex flex-col gap-1">
            {standings.map((r) => (
              <li key={r.key} className={`${TYPE.body} flex items-baseline justify-between gap-3 ${r.you ? 'text-fel-cyan' : 'text-white'}`}>
                <span className="truncate">{r.place ?? '-'}. {r.name}{r.you ? ` (${W.you})` : ''}</span>
                <span className="tabular-nums">{r.points ?? 0} <span className={`${TYPE.small} text-fel-dim`}>/ {r.reps}</span></span>
              </li>
            ))}
          </ol>
        </section>
        <section className={CARD}>
          <p className={`${TYPE.label} text-fel-dim`}>{W.bestOfCrew}</p>
          <ul className="mt-2 flex flex-col gap-1">
            {stationWinners.map((w) => (
              <li key={w.stationIdx} className={`${TYPE.body} flex items-baseline justify-between gap-3 text-white`}>
                <span className="truncate">{stations[w.stationIdx]?.name}: {w.names.join(', ')}</span><span className="tabular-nums">{w.value}</span>
              </li>
            ))}
          </ul>
          <p className={`${TYPE.label} mt-3 text-fel-dim`}>{W.blocksWon}</p>
          <div className="mt-2 flex flex-wrap gap-2">{wins.filter((x) => x.n > 0).map((x) => <Chip key={x.who} tone="accent">{x.who} {x.n}</Chip>)}</div>
        </section>
        {marks.length > 0 && (
          <section className={CARD}>
            <p className={`${TYPE.label} text-fel-dim`}>{marksTitle ?? `${W.best} · ${W.test}`}</p>
            <ul className="mt-2 flex flex-col gap-1">
              {marks.map((m, i) => (
                <li key={i} className={`${TYPE.small} flex items-baseline justify-between gap-3 text-white`}>
                  <span className="truncate">{m.who ? `${m.who}: ` : ''}{stations[m.stationIdx]?.name}{m.test ? ` (${W.test})` : ''}</span>
                  <span className="shrink-0 tabular-nums">{m.value} <span className="text-fel-dim">{m.was === null ? W.firstMark : W.was(m.was)}</span></span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className={CARD}>
          <p className={`${TYPE.label} text-fel-dim`}>{W.attendance}</p>
          <ul className="mt-2 flex flex-col gap-1">
            {attendance.map((a, i) => (
              <li key={i} className={`${TYPE.small} flex items-baseline justify-between gap-3 text-white`}>
                <span className="truncate">{a.who ? `${a.who}: ` : ''}{W.attendanceWord[a.status]}</span><span className="shrink-0 tabular-nums text-fel-soft">{W.attended(a.visits, a.of)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
