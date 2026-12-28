import type { Metadata } from 'next';
import React from 'react';
import { notFound } from 'next/navigation';
import { groupOnlineSessionsOn } from '@/lib/group-sessions-8/flags';
import { GroupSessionRoom } from '@/components/group-sessions-8/group-room';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function OnlineGroupRoomPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  if (!groupOnlineSessionsOn()) notFound();
  const { sessionId } = await params;
  let decoded = '';
  try {
    decoded = decodeURIComponent(sessionId);
  } catch {
    notFound();
  }
  return (
    <main className="min-h-screen bg-[#0A0E17]">
      <GroupSessionRoom sessionId={decoded} />
    </main>
  );
}
