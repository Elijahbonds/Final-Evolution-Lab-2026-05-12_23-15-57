import type { LucideIcon } from 'lucide-react';
import {
  BookOpen,
  Brain,
  CircleDot,
  CircleDollarSign,
  Crosshair,
  Dumbbell,
  Eye,
  Flag,
  Footprints,
  Goal,
  Mountain,
  Shield,
  Sparkles,
  Swords,
  Target,
  Timer,
  Trophy,
  Users,
  Waves,
  Snowflake,
  Zap,
} from 'lucide-react';
import { MODE_INFO, canonicalModeKey } from './game-data';
import { isUnlistedMode } from './unlisted-modes';

export interface ModeMenuMeta {
  icon: LucideIcon;
  color: string;
  desc: string;
}

export const MODE_MENU_META: Record<string, ModeMenuMeta> = {
  // Both of these shipped with a route and no menu row, so nothing in the app linked to them (2026-09-19).
  // HOTFIX (2026-09-24): keyed 'velocityKart' / 'aeroAces', the keys MODE_INFO and their GameShells use, not the
  // Babylon modeIds. Under the old keys a menu row and a catalogue row for the same game could not meet.
  velocityKart: { icon: Timer, color: '#FFD700', desc: 'Kart racing on the Sovereign Circuit. Drift the corners, bank the boost, hold the line.' },
  aeroAces: { icon: Mountain, color: '#00E5FF', desc: 'Low-altitude air racing. Thread the pylons, roll through the gates, chase the leader.' },
  karateEndless: { icon: Swords, color: '#FF3366', desc: 'Wave-survival fighter. Chain jabs, kicks and specials - survive escalating waves.' },
  dunkContest: { icon: Trophy, color: '#00E5FF', desc: 'Charge your jump, hit the button at the top of your jump, pick your style. First to 21 style points.' },
  tennis: { icon: CircleDot, color: '#00FF9D', desc: 'Rally-based match play against a rival who adapts to you. First to 5 points takes the match.' },
  brainBrawl: { icon: Brain, color: '#A855F7', desc: 'Spin the category wheel and answer under pressure. 120 seconds on the clock.' },
  skateboarding: { icon: Zap, color: '#00E5FF', desc: 'Shred the Venice park. Time your ollies, chain grabs and grinds for a high score run.' },
  soccer: { icon: Goal, color: '#00FF9D', desc: 'Twelve yards in the stadium at dusk. Pick your corner, beat the keeper, five rounds.' },
  baseball: { icon: CircleDollarSign, color: '#FFD700', desc: 'Three innings at Catalina Ballpark. Read the pitch, time the swing, work the count.' },
  // DERBY-KEY (2026-10-23): the derby's own row again, with the line it had before BASEBALL-3INN
  derby: { icon: CircleDollarSign, color: '#FFD700', desc: 'Moonshot Derby at Catalina Ballpark. Read the pitch, time the swing, clear the wall.' },
  snowboarding: { icon: Snowflake, color: '#00E5FF', desc: 'Gate-crashing descent down the mountain. Carve every gate at speed without wiping out.' },
  surfing: { icon: Waves, color: '#00FF9D', desc: 'Ride the break. Balance the line, pump for speed, and stick tricks on the lip.' },
  golf: { icon: Flag, color: '#00FF9D', desc: 'Coastal links loop. Dial in power and accuracy across three signature holes.' },
  freerun: { icon: Sparkles, color: '#A855F7', desc: 'Free-running tricking. Momentum unlocks vaults, wall runs and cat leaps; flip off anything and land it clean to bank the line.' },
  training: { icon: Dumbbell, color: '#FF3366', desc: 'The Sand Pit Circuit at the Sand Pit Gym in Venice. Rep timing drills that push every attribute.' },
  hoops1v1: { icon: Target, color: '#FF3366', desc: 'Ones at Venice. Break down your defender on offense, lock up on D. First to 11.' },
  hoops3v3: { icon: Users, color: '#00E5FF', desc: 'Streetball with your squad. Swing it to the open lane and knock down shots. First to 21, or ahead when the 4-minute clock runs out. A tie goes to overtime: next bucket wins.' },
  carnival: { icon: Sparkles, color: '#FFD700', desc: 'Game Night: carnival games and quick-score stops, all in one night.' },
  threePoint: { icon: Crosshair, color: '#FFD700', desc: 'Five racks, five balls, sixty seconds. Money balls count double - drain 18+ to win.' },
  karateVersus: { icon: Shield, color: '#FF3366', desc: 'Best of 3 vs the Champion. Strike, block the telegraph, unleash your special.' },
  whoSceneIt: { icon: Eye, color: '#A855F7', desc: 'Rapid-fire recall. 15 questions, 8 seconds each - speed and streaks multiply your score.' },
  bigAir: { icon: Mountain, color: '#00E5FF', desc: 'Five kickers, huge amplitude. Charge the jump, spin the trick prompts, stomp the landing.' },
  tiebreak: { icon: Timer, color: '#00FF9D', desc: 'A tennis tiebreak. Read the serve side and swing in the green window. First to 7, win by 2.' },
  storyMode: { icon: BookOpen, color: '#A855F7', desc: 'Archive: The Nexus Initiative, the first story map, from before Open Run. Climb the map and clear zone bosses.' },   // LANG-PASS B21 + L3: an archive, off the shelf, never deleted
  football: { icon: Footprints, color: '#FFD700', desc: 'Breakaway football. Read the lane, chain cuts and trucks, then finish through contact.' },
  mixedcombat: { icon: Swords, color: '#FF3366', desc: "Ring's Edge combat. Manage guard, spacing, stamina and finishers in a scored fight." },
  dunkduel: { icon: Trophy, color: '#00E5FF', desc: 'Prove It: dunk for real on camera. Your phone measures your jump, and nothing leaves your device.' },
  volleyball: { icon: CircleDot, color: '#00FF9D', desc: 'Beach Rally. Serve, dig and spike through rally windows against a reactive opponent.' },
  showdown: { icon: Shield, color: '#FF3366', desc: 'A one-on-one showdown with backup. Spend support assists and substitutions to swing the duel your way.' },   // LANG-PASS B6: was "Storm-style"
  duel: { icon: Swords, color: '#A855F7', desc: 'Weapon duel fundamentals: reach, footwork and clean-hit windows decide the score.' },
  sprint: { icon: Footprints, color: '#FFD700', desc: 'Beach Sprint. Alternate stride rhythm and hold form under pressure to beat the rival.' },
  // HOTFIX (2026-09-24): keyed 'music' (was 'musicAcademy'), the key MODE_INFO and the Academy's GameShell use.
  music: { icon: Timer, color: '#A855F7', desc: 'Groove Academy. Lock into the beat. Hit the beat to move your session forward.' },
  dance: { icon: Sparkles, color: '#FF3366', desc: 'The Cypher. Hit the choreography cues, keep your streak alive and turn a good run into rewards.' },
  acting: { icon: Eye, color: '#A855F7', desc: 'The Read. Practice delivery, timing and presence through a scored creative discipline.' },
  irl: { icon: Trophy, color: '#00E5FF', desc: 'Hang Time. Record a real jump. It stays on your phone, and your effort turns into progress.' },
  mirror: { icon: Eye, color: '#00FF9D', desc: 'Neuro-Mechanic Mirror. Use the camera locally for form feedback and corrective coaching.' },
  marketplace: { icon: CircleDollarSign, color: '#FFD700', desc: 'Browse creator cards, style drops and market listings.' },
  kitchens: { icon: Dumbbell, color: '#00FF9D', desc: 'FEL Kitchens converts training goals into fuel plans, groceries and meal-prep guidance.' },
};

export const SUPPORT_SURFACES = new Set<string>(['marketplace', 'kitchens']);
export const HIDDEN_FROM_MODE_MENU = new Set<string>([
  ...SUPPORT_SURFACES,
]);

export const DEFAULT_MODE_MENU_META: ModeMenuMeta = {
  icon: Trophy,
  color: '#00E5FF',
  desc: 'Play the mode, post a score and raise your PRQ (your overall readiness score).',
};

export function modeMenuMetaFor(key: string): ModeMenuMeta {
  // HOTFIX (2026-09-24): an old spelling ('musicAcademy', 'velocitykart', 'aeroaces') still finds its row, because a
  // stored key or a creator card can still carry one.
  return MODE_MENU_META[canonicalModeKey(key)] ?? DEFAULT_MODE_MENU_META;
}

export function visibleModeEntries() {
  // IRON-PARADISE-OUT (2026-10-03): parked modes (lib/unlisted-modes.ts) are not menu entries either. Their
  // MODE_MENU_META rows stay, so the tile's copy is still here when the mode comes back.
  return Object.entries(MODE_INFO).filter(([key]) => !HIDDEN_FROM_MODE_MENU.has(key) && !isUnlistedMode(key));
}

export function missingModeMenuMetaKeys(): string[] {
  return visibleModeEntries()
    .filter(([key]) => !MODE_MENU_META[key])
    .map(([key]) => key);
}
