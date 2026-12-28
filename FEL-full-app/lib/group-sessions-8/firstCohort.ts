// lib/group-sessions-8/firstCohort.ts — In-person /groups first cohort template (default-OFF behind GROUP_FIRST_COHORT_ENABLED).

import { SESSION_FORMAT, groupConfig, type DayPair } from '@/lib/group-booking/config';
import { PUBLIC_BUSINESS_CONTACT } from './coachProfile';

export interface FirstCohortTemplate {
  readonly format: 'In person';
  readonly minSeats: number;
  readonly maxSeats: number;
  readonly weeks: number;
  readonly sessionsPerWeek: 2;
  readonly dayPairs: readonly DayPair[];
  readonly hours: readonly number[];
  readonly dropInCents: number;
  readonly packageCents: number;
  readonly packageSessions: number;
  readonly sessionFormat: string;
  readonly contact: string;
  readonly ageRule: 'Adults 18+ only';
}

export function firstCohortTemplate(env: NodeJS.ProcessEnv = process.env): FirstCohortTemplate {
  const cfg = groupConfig(env);
  return {
    format: 'In person',
    minSeats: cfg.minSeats,
    maxSeats: Math.min(cfg.maxSeats, 8),
    weeks: cfg.weeks,
    sessionsPerWeek: 2,
    dayPairs: ['mon_wed', 'tue_thu'] as const,
    hours: cfg.hours,
    dropInCents: cfg.dropInCents,
    packageCents: cfg.packageCents,
    packageSessions: cfg.packageSessions,
    sessionFormat: SESSION_FORMAT,
    contact: PUBLIC_BUSINESS_CONTACT.line,
    ageRule: 'Adults 18+ only',
  };
}

export const FIRST_COHORT_TEMPLATE: FirstCohortTemplate = firstCohortTemplate();
