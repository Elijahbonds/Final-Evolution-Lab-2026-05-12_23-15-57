// quality wave 12 (pass 5, #51): the player card's figure, drawn from lib/progress/playerCardFigure.ts figureSpec. A small SVG
// player in the card's look: head, hair by its shape, the top with its number, the shorts, the legs, the shoes, a headband and a
// wristband when worn. A drawing, not the 3D body. Pure markup: no state, no storage, no network. Behind progress.playerCardFigure.
import { inkOn, type FigureSpec } from '@/lib/progress/playerCardFigure';

const OUTLINE = 'rgba(0,0,0,0.35)';

export function PlayerCardFigure({ spec, size = 112 }: { spec: FigureSpec; size?: number }) {
  const s = spec;
  return (
    <svg data-card-figure role="img" aria-label={s.label} width={size * 0.6} height={size} viewBox="0 0 60 100" className="shrink-0">
      {/* hair behind the head (the long and the round shapes) */}
      {s.hairShape === 'long' && <path data-figure="hair" d="M19 20 Q19 6 30 6 Q41 6 41 20 L42 40 L36 40 L36 22 L24 22 L24 40 L18 40 Z" fill={s.hair} stroke={OUTLINE} strokeWidth={0.6} />}
      {s.hairShape === 'round' && <circle data-figure="hair" cx={30} cy={15} r={13.5} fill={s.hair} stroke={OUTLINE} strokeWidth={0.6} />}
      {s.hairShape === 'up' && <circle data-figure="hair-bun" cx={30} cy={4.5} r={4} fill={s.hair} stroke={OUTLINE} strokeWidth={0.6} />}
      {/* neck, head */}
      <rect data-figure="neck" x={27} y={24} width={6} height={6} fill={s.skin} />
      <circle data-figure="head" cx={30} cy={17} r={9} fill={s.skin} stroke={OUTLINE} strokeWidth={0.6} />
      {/* hair on the head */}
      {(s.hairShape === 'short' || s.hairShape === 'long' || s.hairShape === 'up') && <path data-figure="hair-cap" d="M21 17 Q21 7.5 30 7.5 Q39 7.5 39 17 Q35 12.5 30 12.5 Q25 12.5 21 17 Z" fill={s.hair} />}
      {s.hairShape === 'wrap' && <path data-figure="hair-wrap" d="M20.5 19 Q20 7 30 7 Q40 7 39.5 19 Q35 13.5 30 13.5 Q25 13.5 20.5 19 Z" fill={s.hair} stroke={OUTLINE} strokeWidth={0.6} />}
      {s.headwear && <rect data-figure="headwear" x={21} y={11} width={18} height={3} rx={1.2} fill={s.headwear} stroke={OUTLINE} strokeWidth={0.5} />}
      {/* arms (skin), then the top over the shoulders */}
      <rect data-figure="arm-l" x={11} y={31} width={6} height={25} rx={3} fill={s.skin} stroke={OUTLINE} strokeWidth={0.5} />
      <rect data-figure="arm-r" x={43} y={31} width={6} height={25} rx={3} fill={s.skin} stroke={OUTLINE} strokeWidth={0.5} />
      {s.accessory && <rect data-figure="accessory" x={43} y={48} width={6} height={3.5} fill={s.accessory} />}
      <path data-figure="top" d="M17 30 L25 28 Q30 32 35 28 L43 30 L42 58 L18 58 Z" fill={s.top} stroke={OUTLINE} strokeWidth={0.6} />
      {s.number !== null && <text data-figure="number" x={30} y={49} textAnchor="middle" fontSize={12} fontWeight={700} fontFamily="system-ui, sans-serif" fill={inkOn(s.top)}>{s.number}</text>}
      {/* shorts, legs, shoes */}
      <path data-figure="shorts" d="M18 57 L42 57 L43 74 L32 74 L30 64 L28 74 L17 74 Z" fill={s.shorts} stroke={OUTLINE} strokeWidth={0.6} />
      <rect data-figure="leg-l" x={19.5} y={74} width={7} height={17} fill={s.skin} />
      <rect data-figure="leg-r" x={33.5} y={74} width={7} height={17} fill={s.skin} />
      <path data-figure="shoe-l" d="M17 90 L27 90 L27 96 L15 96 Q15 91 17 90 Z" fill={s.shoes} stroke={OUTLINE} strokeWidth={0.6} />
      <path data-figure="shoe-r" d="M33 90 L43 90 Q45 91 45 96 L33 96 Z" fill={s.shoes} stroke={OUTLINE} strokeWidth={0.6} />
    </svg>
  );
}
