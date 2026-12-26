// Quality Phase 2, item #7 (lane/fel-quality-phase2-builder-tabs): the Closet builder's ten tabs.
// The switch lives here, where the feel catalogue reads it. Off by default.
import { feel } from '@/lib/feel-panel/feel';
import type { CreatorDoc, PaintLayer, VoiceChoice } from '@/lib/creator/look/doc';

/** ui.closetBuilderTabs: 1 = the Closet builder's ten tabs; 0 = today's Closet. */
export const CLOSET_BUILDER_TABS = 0;

/** Whether the ten-tab builder is on (the feel panel's value on this device). */
export function builderTabsOn(): boolean {
  try { return feel('ui.closetBuilderTabs', CLOSET_BUILDER_TABS) >= 0.5; } catch { return CLOSET_BUILDER_TABS >= 0.5; }
}

export const BUILDER_TABS = [
  { id: 'body', label: 'Body' },
  { id: 'hair', label: 'Hairstyle' },
  { id: 'eyebrow', label: 'Eyebrow' },
  { id: 'ear', label: 'Ear' },
  { id: 'eyes', label: 'Eyes' },
  { id: 'pupils', label: 'Pupils' },
  { id: 'nose', label: 'Nose' },
  { id: 'mouth', label: 'Mouth & Jaw' },
  { id: 'features', label: 'Features' },
  { id: 'voice', label: 'Voice' },
] as const;
export type BuilderTabId = typeof BUILDER_TABS[number]['id'];

/** The Closet tabs that stay reachable beside the ten. */
export const BUILDER_KEPT_TABS = ['parts', 'paint', 'clothes', 'wear', 'skins'] as const;

/** The Studio tab whose camera framing a builder tab uses. */
export function builderStudioTab(id: BuilderTabId): 'face' | 'hair' | 'shape' {
  if (id === 'body') return 'shape';
  if (id === 'hair') return 'hair';
  return 'face';
}

/** How much of the highlight colour shows. 0.5 is the tone's own amount; 0 is none; 1 covers the whole hair. */
export function highlightAmount(tone: number, pct: number | undefined): number {
  if (typeof pct !== 'number' || !Number.isFinite(pct)) return tone;
  const p = pct < 0 ? 0 : pct > 1 ? 1 : pct;
  if (p <= 0.5) return tone * (p / 0.5);
  return tone + (1 - tone) * ((p - 0.5) / 0.5);
}

/** The render-only ear fill's id. The look sanitizer only stores ids of [a-z0-9]{1,8}, so no stored layer can carry it. */
export const EAR_PAINT_ID = ':ear-colour';

/** The ear colour as a render-only paint fill on the ears. The stored doc is not changed, and every stored layer stays. */
export function withEarPaint(doc: CreatorDoc | null): CreatorDoc | null {
  if (!doc?.ears?.colour || !builderTabsOn()) return doc;
  const ear: PaintLayer = {
    id: EAR_PAINT_ID, type: 'fill', region: 'ears', surface: 'skin',
    at: { x: 0.5, y: 0.5, rot: 0, scale: 1, stretch: 1 },
    colours: [doc.ears.colour], opacity: 1, mirror: false,
  };
  return { ...doc, paint: [ear, ...doc.paint.filter((l) => l.id !== EAR_PAINT_ID)] };
}

/** Pitch and rate for each voice choice, played by the device's own local voice. */
export const VOICE_SHAPES: Record<VoiceChoice, { label: string; pitch: number; rate: number }> = {
  low: { label: 'Low', pitch: 0.7, rate: 0.9 },
  warm: { label: 'Warm', pitch: 0.9, rate: 1 },
  bright: { label: 'Bright', pitch: 1.15, rate: 1.05 },
  light: { label: 'Light', pitch: 1.4, rate: 1.1 },
};

export const VOICE_LINE = 'Ready when you are.';

interface VoiceLike { localService?: boolean; lang: string }
interface UtteranceLike { voice: unknown; lang: string; pitch: number; rate: number }
export interface SpeechLike {
  getVoices(): readonly VoiceLike[];
  speak(u: UtteranceLike): void;
  cancel(): void;
}

/** The device voices that speak on this device. Only a voice that says localService === true is kept. */
export function localVoices<T extends VoiceLike>(voices: readonly T[]): T[] {
  return voices.filter((v) => v.localService === true);
}

/** Say one short line in the chosen voice with the device's own speech. 'unavailable' when this device has none. */
export function playBuilderVoice(
  choice: VoiceChoice,
  synth: SpeechLike | undefined = typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis as unknown as SpeechLike,
  make: ((text: string) => UtteranceLike) | undefined = typeof SpeechSynthesisUtterance === 'undefined' ? undefined : (t) => new SpeechSynthesisUtterance(t) as unknown as UtteranceLike,
): 'played' | 'unavailable' {
  if (!synth || !make) return 'unavailable';
  try {
    const all = synth.getVoices();
    const local = localVoices(all);
    // An empty list, or no confirmed local voice: never fall back to the browser's default voice.
    if (local.length === 0) return 'unavailable';
    const shape = VOICE_SHAPES[choice];
    const u = make(VOICE_LINE);
    const english = local.filter((v) => (v.lang || '').toLowerCase().startsWith('en'));
    const pool = english.length ? english : local;
    const v = pool[0];
    u.voice = v;
    u.lang = v.lang;
    u.pitch = shape.pitch;
    u.rate = shape.rate;
    synth.cancel();
    synth.speak(u);
    return 'played';
  } catch {
    return 'unavailable';
  }
}

/** Which builder tab a face morph belongs to. */
export function morphTab(name: string): BuilderTabId {
  const n = name.toLowerCase();
  if (n.includes('brow')) return 'eyebrow';
  if (n.includes('ear')) return 'ear';
  if (n.includes('nose')) return 'nose';
  if (n.includes('jaw') || n.includes('mouth') || n.includes('lip') || n.includes('chin') || n === 'facesquare') return 'mouth';
  if (n.includes('eye') || n.includes('lid')) return 'eyes';
  return 'features';
}
