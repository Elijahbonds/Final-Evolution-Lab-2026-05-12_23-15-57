'use client';

import dynamicImport from 'next/dynamic';

// Babylon touches window/document at module scope: never server-rendered.
const Stage = dynamicImport(() => import('./stage').then((m) => m.AgentYardStage), {
  ssr: false,
  loading: () => <div className="h-screen bg-black" />,
});

export function AgentYardLoader({ doorEnabled = false }: { doorEnabled?: boolean }) {
  return <Stage doorEnabled={doorEnabled === true} />;
}
