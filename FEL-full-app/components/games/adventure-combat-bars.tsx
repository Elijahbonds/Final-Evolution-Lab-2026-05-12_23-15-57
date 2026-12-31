'use client';

/**
 * FEL Quality Phase 3 Slice 2 (#15, #17, #18) — Adventure-only combat HUD bars wrapper.
 * Reuses shared `FightBar` without modifying `combat-bars.tsx`.
 * Rendered only when `fel.combat.bars` (or `fel.combat.lockHud`) is ON.
 */
import { FightBar, FIGHT_BAR_PX } from './combat-bars';
import { DRIVE_MAX, DRIVE_SEGMENT } from '@/lib/babylon/adventure/combat/barsTuning';

export interface AdventureCombatBarsProps {
  hp: number;
  hpMax: number;
  stamina: number;
  staminaMax: number;
  energy: number;
  energyMax: number;
  special: number;
  drive: number;
  energyOn: boolean;
  lockHp: number | null;
  lockHpMax: number | null;
  lockKind: string | null;
  lockPart: string | null;
  /** The lock is on a thing to home onto (a rim, a light): the line says TARGET, with no bar and no number. */
  lockAnchor?: boolean;
  finisherReady: boolean;
  reducedMotion?: boolean;
}

const pct = (v: number, max: number) => {
  if (!Number.isFinite(v) || !Number.isFinite(max) || max <= 0) return '0%';
  return `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
};

export function AdventureCombatBars(p: AdventureCombatBarsProps) {
  const reduced = Boolean(p.reducedMotion);
  const safeDrive = Number.isFinite(p.drive) ? Math.max(0, Math.min(DRIVE_MAX, p.drive)) : 0;
  const segs = [0, 1, 2].map((i) => {
    const start = i * DRIVE_SEGMENT;
    const fill01 = Math.max(0, Math.min(1, (safeDrive - start) / DRIVE_SEGMENT));
    const ready = safeDrive + 1e-6 >= (i + 1) * DRIVE_SEGMENT;
    return { fill01, ready };
  });
  const lockLabel = p.lockKind === 'boss'
    ? (p.lockPart ? `BOSS · ${p.lockPart.toUpperCase()}` : 'BOSS')
    : (p.lockPart ? `TARGET · ${p.lockPart.toUpperCase()}` : 'TARGET');

  return (
    <div className="space-y-1" data-testid="adventure-combat-bars-s2">
      <FightBar labelWidth="4.7em" figureWidth="3.6em" value={p.hp} max={p.hpMax} tone="you" px={FIGHT_BAR_PX.health} label="HEART" figure={`${p.hp}/${p.hpMax}`} title="Heart" />
      <div className="flex items-center gap-1.5" data-testid="adventure-stam-bar" aria-label={`Stamina ${p.stamina} of ${p.staminaMax}`}>
        <span className="w-[4.7em] shrink-0 text-[12px] font-bold tracking-wider text-slate-200">STAM</span>
        <div className="relative h-2 flex-1 overflow-hidden rounded bg-slate-900/85 ring-1 ring-fel-wire-25">
          <div
            className="absolute inset-y-0 left-0 bg-sky-100"
            style={{ width: pct(p.stamina, p.staminaMax), transition: reduced ? 'none' : 'width 90ms linear' }}
          />
        </div>
        <span className="w-[3.6em] shrink-0 text-right text-[12px] font-semibold tabular-nums text-slate-100">{`${p.stamina}/${p.staminaMax}`}</span>
      </div>
      <FightBar labelWidth="4.7em" figureWidth="3.6em" value={p.energy} max={p.energyMax} tone="info" px={FIGHT_BAR_PX.energy} label="MAGIC" figure={p.energy} title="Magic" />
      {p.energyOn ? (
        <div className="flex items-center gap-1.5" data-testid="adventure-drive-bar" aria-label={`Drive ${Math.round(safeDrive)} of ${DRIVE_MAX}`}>
          <span className="w-[4.7em] shrink-0 text-[12px] font-bold tracking-wider text-teal-200">DRIVE</span>
          <div className="flex h-2.5 flex-1 gap-1">
            {segs.map((s, idx) => (
              <div key={idx} className={`relative flex-1 overflow-hidden rounded bg-slate-900/85 ${s.ready ? 'ring-1 ring-teal-300' : 'ring-1 ring-fel-wire-20'}`}>
                <div
                  className={`absolute inset-y-0 left-0 ${s.ready ? 'bg-teal-400' : 'bg-teal-500'}`}
                  style={{
                    width: `${Math.round(s.fill01 * 100)}%`,
                    transition: reduced ? 'none' : 'width 90ms linear',
                  }}
                />
              </div>
            ))}
          </div>
          <span className="w-[3.6em] shrink-0 text-right text-[12px] font-semibold tabular-nums text-teal-100">{`${Math.round(safeDrive)}%`}</span>
        </div>
      ) : (
        <FightBar labelWidth="4.7em" figureWidth="3.6em" value={p.special} max={100} tone="power" px={FIGHT_BAR_PX.energy} label="SPELL" figure={`${p.special}%`} glow={p.special >= 100} title={p.special >= 100 ? 'Spell full: a super is ready' : 'Spell'} />
      )}
      {typeof p.lockHp === 'number' && typeof p.lockHpMax === 'number' && (
        <div
          className={`flex items-center gap-1.5 rounded px-1 py-0.5 bg-slate-950/80 ${p.finisherReady && p.energyOn ? 'ring-2 ring-amber-300' : 'ring-1 ring-fel-info/80'}`}
          data-testid="adventure-locked-target-bar"
          data-finisher-ready={p.finisherReady && p.energyOn ? '1' : '0'}
        >
          <span className="w-[4.7em] shrink-0 truncate text-[12px] font-bold tracking-wider text-fel-info">◎ {lockLabel}</span>
          {!p.lockAnchor && <><div className="relative h-2 flex-1 overflow-hidden rounded bg-slate-800">
            <div
              className="absolute inset-y-0 left-0 bg-rose-400"
              style={{ width: pct(p.lockHp, p.lockHpMax), transition: reduced ? 'none' : 'width 90ms linear' }}
            />
          </div>
          <span className="w-[3.6em] shrink-0 text-right text-[12px] font-semibold tabular-nums text-fel-info">{`${p.lockHp}/${p.lockHpMax}`}</span></>}
        </div>
      )}
    </div>
  );
}

export function AdventureComboBadge({ count, decay01, reducedMotion }: { count: number; decay01: number; reducedMotion?: boolean }) {
  if (count < 2 || decay01 <= 0) return null;
  return (
    <div
      className="pointer-events-none absolute left-3 top-1/2 z-10 w-28 -translate-y-1/2 rounded bg-slate-950/75 px-2 py-1 ring-1 ring-fel-wire-25"
      style={{ left: 'max(0.75rem, env(safe-area-inset-left))' }}
      data-testid="adventure-combo-counter"
    >
      <p className="text-[13px] font-black tracking-wider text-amber-200">{`${count} HITS`}</p>
      <div className="mt-1 h-1 w-full overflow-hidden rounded bg-fel-wash-15">
        <div
          className="h-full bg-amber-300"
          style={{ width: `${Math.round(Math.max(0, Math.min(1, decay01)) * 100)}%`, transition: reducedMotion ? 'none' : 'width 60ms linear' }}
        />
      </div>
    </div>
  );
}
