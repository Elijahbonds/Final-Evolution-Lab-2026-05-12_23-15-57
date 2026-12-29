'use client';
// HOOPS, beside the body and never in it: real makes by spot and real dribbles. No 60-to-99 number (coordinator, 2026-12-27): there is nothing
// sound to compare makes with. The head is the same as a rating's, so one can take its place on the right if the owner sets the lines.
import Link from 'next/link';
import { NUM, TYPE } from '@/lib/design/type';
import type { Tally } from '@/lib/hoops-cam/log';
import { ZONES, ZONE_IDS } from '@/lib/hoops-cam/spot';
import { dayWords } from '@/lib/prq-real/screen';
import type { HoopsFacts } from '@/lib/prq-real/server';
import { LINK, Panel, RowHead } from './bits';

const share = (t: Tally) => Math.round((t.made / t.taken) * 100);

export function HoopsCard({ hoops, saving, now }: { hoops: HoopsFacts | null; saving: boolean; now: Date }) {
  const zones = hoops ? ZONE_IDS.filter((z) => hoops.zones[z].taken > 0) : [];
  return (
    <Panel id="hoops">
      <RowHead name="Hoops" sub="Beside your body rating, not in it" rating={null} />
      {!hoops || (hoops.total.taken === 0 && !hoops.dribble) ? (
        <p className={`${TYPE.body} mt-3 text-fel-soft`}>{saving ? 'No counted shots in the last 28 days.' : 'Shots the camera counts show here once you turn saving on.'}</p>
      ) : (
        <>
          <p className="mt-4 flex flex-wrap items-baseline gap-x-3 text-white">
            <span className={`${NUM} text-[44px] leading-none`}>{hoops.total.made} of {hoops.total.taken}</span>
            {hoops.total.taken > 0 && <span className={`${TYPE.body} text-fel-soft`}>made, {share(hoops.total)} %</span>}
          </p>
          <ul aria-label="Makes by spot" className="mt-4 flex flex-col gap-3">
            {zones.map((z) => {
              const t = hoops.zones[z];
              return (
                <li key={z} className="grid grid-cols-[7.5rem_minmax(0,1fr)_auto] items-center gap-3">
                  <span className={`${TYPE.small} text-fel-soft`}>{ZONES[z]}</span>
                  <span aria-hidden className="block h-2 rounded-full bg-fel-wash-10"><span className="block h-2 rounded-full bg-fel-cyan" style={{ width: `${Math.max(3, share(t))}%` }} /></span>
                  <span className={`${TYPE.small} text-right tabular-nums text-white`}>{t.made} of {t.taken}<span className="text-fel-dim">, {share(t)} %</span></span>
                </li>
              );
            })}
          </ul>
          {hoops.dribble && (
            <p className={`${TYPE.body} mt-4 border-t border-fel-wire-8 pt-4 text-fel-soft`}>
              <span className="font-bold text-white">{hoops.dribble.count.toLocaleString('en-US')} dribbles</span>, {hoops.dribble.crossovers} crossovers in {hoops.dribble.sessions === 1 ? '1 session' : `${hoops.dribble.sessions} sessions`}
            </p>
          )}
          <p className={`${TYPE.small} mt-3 text-fel-dim`}>Last {hoops.days} days{hoops.lastDay ? `, latest ${dayWords(`${hoops.lastDay.slice(0, 10)}T12:00:00`, now)}` : ''}. Counted by the camera, estimated</p>
        </>
      )}
      <Link href="/train/shots" className={`${LINK} mt-1`}>Count your shots</Link>
    </Panel>
  );
}
