'use client';

// The crew card (quality pass 20), fetched only with crew.card on (components/ui/when-on.tsx).
import { whenOn } from '@/components/ui/when-on';
import { crewCardOn } from '@/lib/crews/switches';

export const CrewCard = whenOn(crewCardOn, () => import('./crew-card').then((m) => m.CrewCard));
