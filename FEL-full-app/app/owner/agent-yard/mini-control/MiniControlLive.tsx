'use client';
// Keeps the Mini Control view current: re-reads the read-only snapshot route every few seconds while the tab is
// visible, and refreshes the screen image on the same beat. It only ever sends GET requests.
import { useEffect, useState } from 'react';
import type { MiniControlResponse } from '@/lib/hub/miniControl/types';
import { MiniControlView } from './MiniControlView';

export const REFRESH_MS = 5000;

export function MiniControlLive({ initial }: { initial: MiniControlResponse }) {
  const [data, setData] = useState<MiniControlResponse>(initial);
  const [tick, setTick] = useState(0);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let stopped = false;
    const refresh = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const res = await fetch('/api/owner/mini-control', { cache: 'no-store', credentials: 'same-origin', headers: { 'X-Mini-Control-Poll': '1' } });
        if (!res.ok) { if (!stopped) setOffline(true); return; }
        const next = (await res.json()) as MiniControlResponse;
        if (!stopped) { setData(next); setTick((t) => t + 1); setOffline(false); }
      } catch {
        if (!stopped) setOffline(true);
      }
    };
    // The server render does not start screen capture. Send the first poll when the visible page mounts.
    void refresh();
    const id = window.setInterval(refresh, REFRESH_MS);
    return () => { stopped = true; window.clearInterval(id); };
  }, []);

  return <MiniControlView data={data} screenTick={tick} offline={offline} />;
}
