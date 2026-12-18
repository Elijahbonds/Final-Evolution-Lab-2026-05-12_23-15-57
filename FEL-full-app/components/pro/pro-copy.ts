// components/pro/pro-copy.ts — PLAT-P07 (2026-11-02): what FEL Pro gives, in three lines. OWNER DRAFT for the Inbox, built
// only from what the code grants today:
//   · every week of a signature program after the free first one (lib/signature/access.ts weekAccess: week 1 free, later
//     weeks need an active FEL Pro);
//   · turning on the attribute upgrades training adds; without Pro they are paused and saved (lib/progression/upgradeGate.ts);
//   · playing and the PRQ scan stay free (the same description) — said so nobody thinks the basics are behind it.
// No price, fee or renewal wording here: the prices are the products' own, and the store terms are the owner's (OWN-04).
export const PRO_LINES = [
  'Every signature program week, not just the first.',
  'Turns on the upgrades your training adds. Without Pro they stay saved.', // LANG-PASS B13: was "Keep the upgrades you earn."
  'Playing and the PRQ scan stay free.',
] as const;

export const PRO_COPY = {
  eyebrow: 'FEL Pro',
  title: 'Train past week one',
  get: 'Get FEL Pro',
  plans: 'Plans',
} as const;
