'use client';
// PLAY'S FOUR TILES (owner, 2026-12-26: one main button and four tiles that follow the player). The server draws the
// new-player four; once the browser has read this device's record (lib/nav/playLead.ts) the tiles become the four places
// the player opened last. Always four, in the same grid, so nothing moves when they change.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { TYPE } from '@/lib/design/type';
import { isLeadPlace, leadTiles, readRecent, recordPlay, type LeadTile } from '@/lib/nav/playLead';

export function PlayLead({ places }: { places: LeadTile[] }) {
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { setRecent(readRecent()); }, []);
  const tiles = leadTiles(recent, places);
  return (
    <ul data-play-lead data-play-lead-follows={recent.length ? '1' : '0'} className="grid w-full grid-cols-2 gap-2 md:grid-cols-4">
      {tiles.map((t) => (
        <li key={t.id} className="min-w-0">
          <Link href={t.href} prefetch={false} onClick={() => recordPlay(t.href)} data-play-tile={t.id}
            className="fel-press flex h-full min-h-[64px] min-w-0 flex-col justify-center rounded-2xl border border-fel-line bg-fel-surface/80 px-3.5 py-2.5 backdrop-blur"
            style={{ boxShadow: `inset 3px 0 0 ${t.color}` }}>
            <span className={`${TYPE.heading} block truncate text-white`}>{t.label}</span>
            {t.line ? <span className={`${TYPE.label} mt-0.5 block truncate text-fel-dim`}>{t.line}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Mounted once for every /play/* page (app/play/layout.tsx): opening a place a tile could show puts it first next time. */
export function PlayRecorder({ places }: { places: readonly { href: string }[] }) {
  const pathname = usePathname();
  useEffect(() => { if (pathname && isLeadPlace(pathname, places)) recordPlay(pathname); }, [pathname, places]);
  return null;
}
