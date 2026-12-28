// The frame both body pages share: a way back, one title, one column. Server-safe.
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/ui/fel/title';

export function BodyFrame({ back, title, lede, children }: { back: { href: string; label: string }; title: string; lede: string; children: ReactNode }) {
  return (
    <div className="relative min-h-screen bg-fel-bg pb-28 md:pb-12" style={{ backgroundImage: 'var(--fel-page-glow)' }}>
      <main className="fel-fade relative mx-auto max-w-[1080px] px-5 pb-20 pt-4 md:pb-0 md:pt-8">
        <PageHeader back={back} title={title} lede={lede} className="mb-5 md:mb-7" />
        {children}
      </main>
    </div>
  );
}
