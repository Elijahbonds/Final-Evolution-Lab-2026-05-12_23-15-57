'use client';

import dynamicImport from 'next/dynamic';

// Babylon touches window/document at module scope: never server-rendered.
const Stage = dynamicImport(() => import('./stage').then((m) => m.AgentYardStage), {
  ssr: false,
  loading: () => <div className="h-screen bg-black" />,
});

export function AgentYardLoader({ interact = false, log = false, freshness = false, keys = false }: { interact?: boolean; log?: boolean; freshness?: boolean; keys?: boolean }) {
  return <Stage interact={interact} log={log} freshness={freshness} keys={keys} />;
}
