// lib/group-sessions-8/flags.ts — Default-OFF feature switches for FEL Group Sessions (up to 8 athletes).
// Server-only reads; pages pass booleans down to client components.

function envOn(env: NodeJS.ProcessEnv, name: string): boolean {
  const v = (env[name] ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
}

export function groupOnlineSessionsOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return envOn(env, 'GROUP_ONLINE_SESSIONS_ENABLED');
}

export function groupSpotCheckoutOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return groupOnlineSessionsOn(env) && envOn(env, 'GROUP_SPOT_CHECKOUT_ENABLED');
}

export function coachElijahPageOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return envOn(env, 'GROUP_COACH_ELIJAH_PAGE_ENABLED');
}

export function firstCohortOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return envOn(env, 'GROUP_FIRST_COHORT_ENABLED');
}

export function strictGroupAdultGateOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return groupOnlineSessionsOn(env) || firstCohortOn(env);
}
