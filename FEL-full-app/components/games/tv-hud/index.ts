// The TV HUD system (A9.13, lane/tv-hud): one import for a host. See tokens.ts for the rules (palette, 10-foot scale,
// safe frame, motion) and each component's header for what it draws.
export * from './tokens';
export { HudFrame, END_CARD_HANDOFF_CLASS, CONSOLE_FLUSH_CLASS, HUD_CLEAR_CORNER } from './hud-frame';
export { HudPlate, HudText, HudChip, ScoreValue, ScoreCell, ScoreDivider, Scorebug } from './scorebug';
export { HUD_MOMENT_KINDS, HUD_MOMENT_TONE, MOMENT_SUCCESS_WORDS, MOMENT_THEIRS_IN, hudMomentTone, momentKind, type HudMomentKind } from './moment';
export { HudBanner, HudLine, LINE_CLAMP_STYLE, PHONE_THUMB_GAP_CLASS } from './banner';
export { HudMeter, HudPips, METER_HEIGHT, type MeterSegment, type MeterTick, type MeterMarker, type MeterHeight } from './meter';
export { HudLowerThird, LOWER_THIRD_MS, lowerThirdFires } from './lower-third';
export { useHudReducedMotion } from './use-hud-motion';
// The in-game kit (quality plan phase 3): the score / clock bar, the in-game button, the sheet and the countdown.
export { HudScore, HUD_SCORE_DASH, HudTopBar, hudTopBarClass, HUD_TOP_BAR_BOX, useHudBarFit, hudBarNeedsWrap, HUD_BAR_WRAPPED, HUD_BAR_MID_WRAPPED, HUD_BAR_MID_ATTR, HUD_BAR_SECOND_ROW_PX, HUD_OVER_CINEMA_BARS, HudButton, hudButtonClass, HUD_TAP_MIN_PX, HUD_TAP_SLOP, HUD_TAP_SLOP_Y, HUD_BUTTON_FOCUS, HudSheet, HUD_SHEET_ATTR, HUD_SHEET_MIN_STAGE_PX, HudCountdown, COUNTDOWN_GO, type HudTopBarLayout, type HudTopBarAlign, type HudButtonKind, type HudButtonZoom } from './kit';
