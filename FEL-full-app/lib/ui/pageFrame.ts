// pageFrame — the switches of the quality plan's page work (docs/QUALITY-PLAN.md Q20, Q21, Q22; phases 1 and 2).
// Each is a look change on pages a player already knows, so each SHIPS 0 and 0 is the page exactly as it was (the same markup:
// tests/quality/page-frame.test.tsx renders both and compares). The owner turns one on after looking at its pictures.
import { feel } from '@/lib/feel-panel/feel';

// ── Q21: the Profile's first screen ─────────────────────────────────────────────────────────────────────────────────────
// Knob `ui.profileFirst`. 1: the Profile opens on the athlete, this week's four numbers and ONE next step; the four long blocks
// under them (stats, badges, squad, highlights) are tabs, one shown at a time; who can see the profile stays in view under the
// tabs. 0: every block one under the other, as before (4.3 phone screens for a new account, measured 2026-12-29).
/** ui.profileFirst: 1 = athlete, this week, one next step, the rest in tabs; 0 = the long page as before. */
export const PROFILE_FIRST = 0;
export const profileFirstOn = (): boolean => feel('ui.profileFirst', PROFILE_FIRST) >= 0.5;
