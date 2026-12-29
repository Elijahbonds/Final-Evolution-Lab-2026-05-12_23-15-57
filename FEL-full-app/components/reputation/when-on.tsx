'use client';

// Reputation's two pieces (quality pass 14), fetched only with their switches on (components/ui/when-on.tsx).
import { whenOn } from '@/components/ui/when-on';
import { reputationCardOn, reputationOn } from '@/lib/reputation/switches';

export const ReputationCard = whenOn(reputationCardOn, () => import('./reputation-card').then((m) => m.ReputationCard));
export const ReputationRunFeed = whenOn(reputationOn, () => import('./run-feed').then((m) => m.ReputationRunFeed));
