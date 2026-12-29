'use client';
// hoops-builder phase B (owner 2026-11-12): the 1v1 / 3v3 start card's way to the hoops builder (/creator/hoops). In a rating-free run
// (ranked, staked, arena, challenge, online, party) it says so instead and links nowhere. The row holds its 44 px either way, so the
// card never shifts when the query is read.
import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { startCardLink } from '@/lib/creator/hoops/links';
import { bodyTry, onLine, prqCasualOn, saidLine } from '@/lib/prq-real/casual';   // lane/prq-coach: what the body rating adds, as the run plays it

export function HoopsPlayerLink({ modeId }: { modeId: string }) {
  const [search, setSearch] = useState<string | null>(null);
  useEffect(() => { setSearch(typeof window !== 'undefined' ? window.location.search : ''); }, []);
  const line = useSyncExternalStore(onLine, saidLine, () => null);
  const link = startCardLink(modeId, search ?? '');
  if (!link) return null;
  const row = (
    <div data-hoops-player-link className="mt-2 flex min-h-11 items-center justify-center">
      {search === null ? null : link.href
        ? <Link href={link.href} className="inline-flex min-h-11 items-center rounded-full border border-fel-wire-25 px-4 text-[12px] font-black tracking-[0.2em] text-fel-white-85 hover:bg-fel-wash-10">{link.label}</Link>
        : <p className="text-[12px] font-black tracking-[0.2em] text-fel-white-60">{link.label}</p>}
    </div>
  );
  // the place for the line is held from the first frame, so the card does not move when the run answers. At prq.casualOn 0 there is no such place
  if (search === null || !link.href || !(prqCasualOn() || bodyTry(search))) return row;
  return <>{row}<p data-body-line className="mx-auto mt-1 min-h-9 max-w-[24rem] text-center text-[12px] leading-tight text-fel-white-70">{line}</p></>;
}
