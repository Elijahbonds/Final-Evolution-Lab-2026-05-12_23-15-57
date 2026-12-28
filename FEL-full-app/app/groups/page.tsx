import type { Metadata } from 'next';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { groupsBoard, type GroupDb } from '@/lib/group-booking/server';
import { GROUP_COPY as T, GROUP_DARK } from '@/lib/group-booking/copy';
import { SHOP_LOOK as L } from '@/components/shop/look';
import { OpensSoon } from '@/components/shop/opens-soon';
import { GroupsBrowser, type GroupsBoardView } from '@/components/group-booking/groups-browser';
import { MyGroupSessions } from '@/components/group-booking/my-group-sessions';
import { Title } from '@/components/ui/fel/title';
import { groupOnlineSessionsOn } from '@/lib/group-sessions-8/flags';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Groups · Final Evolution', robots: { index: false, follow: true } };

// GROUP-BOOKING (owner, 2026-11-02): join a group — by gym, days and time — and book a 1:1. "Opens soon" until the pending
// SQL is applied (lib/group-booking/store.ts), with nothing written.
export default async function GroupsPage() {
  let board: GroupsBoardView = { available: false };
  try {
    board = (await groupsBoard(prisma as unknown as GroupDb)).body as unknown as GroupsBoardView;
  } catch (e) {
    console.warn('[group-booking] board read failed', e instanceof Error ? e.name : typeof e);
  }
  const sizes = board.sizes ?? { min: 6, max: 8, weeks: 8 };
  return (
    <main className={L.page} data-page="groups">
      <p className={L.eyebrow}>Train in person</p>
      <Title className="mt-2">{T.title}</Title>
      {board.available ? <p className={L.lede}>{T.lede(sizes.min, sizes.max, sizes.weeks)}</p> : null}
      {board.available ? <GroupsBrowser board={board} /> : <OpensSoon why={GROUP_DARK.groups.why} instead={GROUP_DARK.groups.instead} />}
      <div className={L.section}>
        <Link href="/groups/one-on-one" className={L.buy} data-action="one-on-one">{T.bookOneOnOne}</Link>
      </div>
      {groupOnlineSessionsOn() ? (
        <section className="mt-8 rounded-2xl border border-fel-cyan/35 bg-fel-surface p-5 text-white" data-section="online-groups">
          <p className="text-xs font-semibold uppercase tracking-widest text-fel-cyan">Online Small-Group Sessions</p>
          <h2 className="mt-1 text-lg font-bold">Live online groups (up to 8 adults)</h2>
          <p className="mt-1 text-sm text-fel-white-80">
            Train live with Coach Elijah in small browser-native video rooms capped at 8 athletes. Adults 18+ only. Sessions are not recorded.
          </p>
        </section>
      ) : null}
      {board.available ? <MyGroupSessions /> : null}
    </main>
  );
}
