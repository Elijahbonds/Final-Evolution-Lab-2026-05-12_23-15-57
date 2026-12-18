// COMBAT BARS (lane/combat-hud, owner 2026-12-17: "For the combat we should have health bars/energy bars") — the one look every
// fighting mode draws its health, energy and guard with, behind `combat.bars2` (lib/babylon/combat/supers.ts; 0 = each host's HUD
// exactly as before). Presentation only: every number is the mode's own HUD value, drawn as a bar instead of a figure. The figure
// stays beside the bar, so nothing a player read before has left the screen.
//
//   FightBar      one bar: a fill in the side's tone, a pale trail that drains after a hit (the "how much did that take" read),
//                 the figure beside it; mirrored for the rival (it drains toward its own corner).
//   FighterBars   a side's stack: HEALTH (thick), the mode's ENERGY (chi, chakra, the story's energy) and GUARD (thin); a full
//                 energy lights up (the super is ready).
//   BossBar       the big bar under the top edge: the boss's name, its health, and a tick at each phase threshold (BossDef
//                 phases' fromHp01), the passed ones dimmed.
//
// Tokens and type are the TV HUD's (tv-hud/tokens): one palette, the 10-foot type scale, no raw hex here or in a host. Reduced
// motion: the trail does not animate (it snaps with the fill).
import type { ReactNode } from 'react';
import { clamp01, hudColor, hudType, useHudReducedMotion, type HudTone } from './tv-hud';

/** Bar thicknesses, design px (the console zoom scales them). Health reads first, so it is the thick one. */
export const FIGHT_BAR_PX = { health: 10, energy: 6, guard: 4, boss: 12 } as const;
/** The trail: how long the drained part lingers before it follows the fill, and how long it takes. */
export const TRAIL_DELAY_MS = 260;
export const TRAIL_MS = 620;

const pct = (v: unknown, max: number): number => Math.round(clamp01((typeof v === 'number' ? v : Number(v)) / (max > 0 ? max : 1)) * 10000) / 100;

/** One bar. `mirror`: the fill grows from the right (the rival's side). */
export function FightBar({ value, max = 100, tone, px = FIGHT_BAR_PX.health, width = '100%', mirror = false, glow = false, figure, label, ticks, title, labelWidth = '2.6em', figureWidth = '2em' }: {
  value: number | null | undefined;
  max?: number;
  tone: HudTone;
  px?: number;
  width?: string;
  mirror?: boolean;
  glow?: boolean;
  /** The number beside the bar (the mode's own figure); omitted = none. */
  figure?: ReactNode;
  label?: ReactNode;
  /** Fractions 0..1 along the bar where a thin line is drawn (the boss's phases); `dim` once passed. */
  ticks?: { at: number; dim?: boolean }[];
  title?: string;
  /** A stack's shared label / figure column widths, so its bars line up (the story's HEART / STAMINA / SPELL). */
  labelWidth?: string;
  figureWidth?: string;
}) {
  const reduced = useHudReducedMotion();
  const p = value == null || !Number.isFinite(value) ? 0 : pct(value, max);
  const side = mirror ? 'right' : 'left';
  const radius = px <= 10 ? 999 : 6;
  const labelEl = label != null && label !== '' && (
    <span style={{ ...hudType('caption'), color: hudColor('text', 0.8), minWidth: labelWidth, textAlign: mirror ? 'right' : 'left' }}>{label}</span>
  );
  const figureEl = figure != null && figure !== '' && (
    <span data-fight-figure style={{ ...hudType('caption'), fontWeight: 800, color: hudColor('text', 0.92), minWidth: figureWidth, textAlign: mirror ? 'left' : 'right', fontVariantNumeric: 'tabular-nums' }}>{figure}</span>
  );
  const bar = (
    <div data-fight-bar={tone} className="relative min-w-0 flex-1 overflow-hidden" title={title}
      style={{ width, height: px, borderRadius: radius, background: 'rgba(6, 9, 14, 0.62)', border: '1px solid rgba(255, 255, 255, 0.16)', boxShadow: glow ? `0 0 10px ${hudColor(tone, 0.7)}` : undefined }}>
      <div data-fight-trail className="absolute inset-y-0" style={{ [side]: 0, width: `${p}%`, background: hudColor('text', 0.55), transition: reduced ? 'none' : `width ${TRAIL_MS}ms ease-out ${TRAIL_DELAY_MS}ms` }} />
      <div data-fight-fill className="absolute inset-y-0" style={{ [side]: 0, width: `${p}%`, background: hudColor(tone), transition: reduced ? 'none' : 'width 120ms ease-out' }} />
      {ticks?.map((t, i) => (
        <div key={i} data-fight-tick className="absolute inset-y-0 w-[2px]" style={{ [side]: `${Math.round(clamp01(t.at) * 10000) / 100}%`, background: hudColor('ink', t.dim ? 0.35 : 0.85) }} />
      ))}
    </div>
  );
  return (
    <div data-fight-row className={`flex items-center gap-[0.35em] ${mirror ? 'flex-row-reverse' : ''}`}>
      {labelEl}{bar}{figureEl}
    </div>
  );
}

/** A side's stack: health, then the mode's energy and guard when it has them. `side` 'foe' mirrors it. */
export function FighterBars({ side, name, hp, hpMax = 100, energy, energyMax = 100, energyLabel = 'CHI', guard, guardMax = 100, energyReady, width = 'min(38vw, 13rem)' }: {
  side: 'you' | 'foe';
  name?: ReactNode;
  /** null: the mode publishes no health (the karate horde: one clean contact puts you down) — no health bar. */
  hp: number | null;
  hpMax?: number;
  energy?: number | null;
  energyMax?: number;
  energyLabel?: string;
  guard?: number | null;
  guardMax?: number;
  /** The energy is full and a super is ready (lights the bar); default: energy at max. */
  energyReady?: boolean;
  width?: string;
}) {
  const mirror = side === 'foe';
  const tone: HudTone = side === 'you' ? 'you' : 'danger';
  const ready = energyReady ?? (energy != null && energy >= energyMax);
  return (
    <div data-fighter-bars={side} className={`flex flex-col gap-[0.25em] ${mirror ? 'items-end' : 'items-start'}`} style={{ width }}>
      {name != null && name !== '' && <span style={{ ...hudType('label'), color: hudColor(tone) }}>{name}</span>}
      {hp != null && <div className="w-full"><FightBar value={hp} max={hpMax} tone={tone} px={FIGHT_BAR_PX.health} mirror={mirror} label="HP" figure={Math.round(hp)} title="Health" /></div>}
      {energy != null && (
        <div className="w-full"><FightBar value={energy} max={energyMax} tone="power" px={FIGHT_BAR_PX.energy} mirror={mirror} glow={ready} label={energyLabel} figure={Math.round(energy)} title={ready ? `${energyLabel} full: a super is ready` : energyLabel} /></div>
      )}
      {guard != null && (
        <div className="w-full"><FightBar value={guard} max={guardMax} tone="them" px={FIGHT_BAR_PX.guard} mirror={mirror} label="GRD" figure={Math.round(guard)} title="Guard" /></div>
      )}
    </div>
  );
}

/** Parse the boss's phase thresholds from the HUD (a comma list of fromHp01, e.g. "0.66,0.33"). Pure. */
export function bossPhaseTicks(phases: unknown, hp01: number): { at: number; dim: boolean }[] {
  if (typeof phases !== 'string' || !phases) return [];
  return phases.split(',').map(Number).filter((x) => Number.isFinite(x) && x > 0 && x < 1).map((at) => ({ at, dim: hp01 < at }));
}

/** The boss's big bar: its name over a wide bar with a tick at each phase threshold. Nothing when there is no boss. */
export function BossBar({ name, hp, hpMax, phases, phase }: { name?: unknown; hp: unknown; hpMax: unknown; phases?: unknown; phase?: unknown }) {
  const max = typeof hpMax === 'number' ? hpMax : Number(hpMax);
  const cur = typeof hp === 'number' ? hp : Number(hp);
  if (!(max > 0) || !Number.isFinite(cur)) return null;
  const hp01 = clamp01(cur / max);
  return (
    <div data-boss-bar className="pointer-events-none flex w-full flex-col items-center gap-[0.2em]">
      <span style={{ ...hudType('label'), color: hudColor('danger') }}>
        {typeof name === 'string' ? name.toUpperCase() : 'BOSS'}{typeof phase === 'number' && phase > 0 ? ` · PHASE ${phase}` : ''}
      </span>
      <div className="w-full"><FightBar value={cur} max={max} tone="danger" px={FIGHT_BAR_PX.boss} ticks={bossPhaseTicks(phases, hp01)} title="Boss health" /></div>
    </div>
  );
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * A one-on-one fight's top row on the bars: you on the left (HP, the mode's energy, guard), the round in the middle (`children`), the
 * rival mirrored on the right. Reads the duel modes' shared HUD keys (hp / guard / chi and their foe twins, 0..100; foeHpMax, the rival's
 * powered body — FightCore.rivalPower — else 100); a key the mode
 * does not send is a bar it does not draw.
 */
export function DuelBarsRow({ hud, energyLabel = 'CHI', children }: { hud: Record<string, unknown>; energyLabel?: string; children?: ReactNode }) {
  return (
    <div data-duel-bars className="flex items-start justify-between gap-2 px-4 py-3">
      <FighterBars side="you" hp={num(hud.hp) ?? 100} energy={num(hud.chi)} energyLabel={energyLabel} guard={num(hud.guard)} />
      <div className="shrink-0">{children}</div>
      <FighterBars side="foe" hp={num(hud.foeHp) ?? 100} hpMax={num(hud.foeHpMax) ?? 100} energy={num(hud.foeChi)} energyLabel={energyLabel} guard={num(hud.foeGuard)} />
    </div>
  );
}
