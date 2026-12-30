'use client';

// Quality Phase 2, item #7 (lane/fel-quality-phase2-builder-tabs): the Closet builder's ten tabs. Shown only when
// ui.closetBuilderTabs is on. The controls reuse the Closet's own look fields; the new ones are the highlight percentage,
// the left and right pupils, the ear colour and the voice choice.

import { useState, type ReactNode } from 'react';
import { Palette } from 'lucide-react';
import { BROWS, EYE_COLORS, EYE_SHAPES, FACE_SHAPES, MOUTHS, NOSES, SKIN_TONES, type FaceConfig } from '@/lib/closet/wearable-catalog';
import { skinShown } from '@/lib/closet/skinColour';
import { faceFieldRenders, faceOptionRenders, type FaceField } from '@/lib/babylon/core/faceMorphs';
import {
  EYE_DEFAULTS, EYE_RANGES, PUPIL_SHAPES, VOICE_CHOICES,
  type CreatorDoc, type CreatorEyes, type CreatorHair, type CreatorPupil, type HideKey, type PupilShape, type VoiceChoice,
} from '@/lib/creator/look/doc';
import { BUILDER_TABS, VOICE_SHAPES, morphTab, playBuilderVoice, type BuilderTabId } from '@/lib/ui/closetBuilderTabs';
import { ColourRow, EyeControls, HideControls } from './character-controls';
import { COACH_HAIR_BLACK, COACH_HAIR_LABEL, SIGNED_FACE_MORPHS, faceMorphsOn } from '@/lib/babylon/core/faceMorphSwitch';
import { NumSlider } from './parts-tab';

const PUPIL_LABEL: Record<PupilShape, string> = { round: 'Round', slit: 'Slit', none: 'None' };
const EAR_SWATCHES = [...SKIN_TONES.slice(0, 5), ...EYE_COLORS.slice(0, 3)];

export function BuilderChip({ label, active, onClick, accent = 'var(--fel-cyan)' }: { label: string; active: boolean; onClick: () => void; accent?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className="min-h-11 rounded-full px-3 py-1.5 text-xs font-medium transition"
      style={{ backgroundColor: active ? accent : 'rgba(255,255,255,0.05)', color: active ? 'var(--fel-bg)' : 'var(--fel-text)', border: `1px solid ${active ? accent : 'rgba(255,255,255,0.12)'}` }}>
      {label}
    </button>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-fel-text"><Palette className="h-3.5 w-3.5 text-cyan-400" /> {title}</h3>
      {children}
    </div>
  );
}

function Presets({ field, options, value, onPick }: { field: FaceField; options: readonly string[]; value: string; onPick: (v: string) => void }) {
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {options.map((s) => <BuilderChip key={s} label={faceOptionRenders(field, s) ? s : `${s} · sketch`} active={value === s} onClick={() => onPick(s)} />)}
      </div>
      {!faceFieldRenders(field, options) && <p className="mt-1.5 text-[12px] text-fel-dim">Saved with your look; 3D shape not on body yet.</p>}
      {faceFieldRenders(field, options) && options.some((o) => !faceOptionRenders(field, o)) && <p className="mt-1.5 text-[12px] text-fel-dim">Options marked “sketch” show in the sketch only until their 3D shapes land.</p>}
    </div>
  );
}

function Morphs({ tab, sliders, face, onSlider }: {
  tab: BuilderTabId; sliders: readonly { key: string; label: string }[]; face: FaceConfig; onSlider: (k: string, v: number) => void;
}) {
  const mine = sliders.filter((s) => morphTab(s.key) === tab);
  if (!mine.length) return null;
  return (
    <div className="space-y-2">
      {mine.map(({ key, label }) => (
        <label key={key} className="flex items-center gap-3 text-xs text-fel-text">
          <span className="w-24 shrink-0">{label}</span>
          <input type="range" min={faceMorphsOn() && SIGNED_FACE_MORPHS.has(key) ? -100 : 0} max={100} value={Math.round(((face.sliders?.[key] ?? 0) as number) * 100)}
            onChange={(e) => onSlider(key, Number(e.target.value) / 100)} className="w-full accent-cyan-400" aria-label={label} />
          <span className="w-8 text-right tabular-nums text-fel-dim">{Math.round(((face.sliders?.[key] ?? 0) as number) * 100)}</span>
        </label>
      ))}
    </div>
  );
}

/** One eye's pupil, apart from the other eye. */
function PupilSide({ label, eyes, side, onEyes }: {
  label: string; eyes: CreatorEyes | undefined; side: 'leftPupil' | 'rightPupil'; onEyes: (e: CreatorEyes, group?: string) => void;
}) {
  const e = { ...EYE_DEFAULTS, ...(eyes ?? {}) };
  const own: CreatorPupil = eyes?.[side] ?? {};
  const pupil = own.pupil ?? e.pupil;
  const size = own.pupilSize ?? e.pupilSize;
  const set = (patch: CreatorPupil, group?: string) => onEyes({ ...(eyes ?? {}), [side]: { pupil, pupilSize: size, ...patch } }, group);
  return (
    <Group title={label}>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-fel-text" role="radiogroup" aria-label={`${label} shape`}>
          {PUPIL_SHAPES.map((p) => (
            <BuilderChip key={p} label={PUPIL_LABEL[p]} active={pupil === p} onClick={() => set({ pupil: p })} />
          ))}
        </div>
        {pupil !== 'none' && <NumSlider label="Size" value={size} min={EYE_RANGES.pupilSize[0]} max={EYE_RANGES.pupilSize[1]} step={0.01} onChange={(v) => set({ pupilSize: v }, `eyes:${side}`)} />}
        {eyes?.[side] && (
          <button type="button" onClick={() => { const n = { ...(eyes ?? {}) }; delete n[side]; onEyes(n); }} className="text-[12px] text-cyan-300/80 hover:text-cyan-200">Match both eyes</button>
        )}
      </div>
    </Group>
  );
}

export interface BuilderPanelProps {
  tab: BuilderTabId;
  face: FaceConfig;
  doc: CreatorDoc | null;
  sliders: readonly { key: string; label: string }[];
  sketch: ReactNode;
  body: ReactNode;
  shape: ReactNode;
  hair: ReactNode;
  onFace: (k: keyof FaceConfig, v: string) => void;
  onSlider: (k: string, v: number) => void;
  onEyes: (e: CreatorEyes, group?: string) => void;
  onHair: (patch: Partial<Record<keyof CreatorHair, unknown>>, group?: string) => void;
  onHide: (h: Partial<Record<HideKey, true>>) => void;
  onEars: (colour: string | null, group?: string) => void;
  onVoice: (choice: VoiceChoice | null) => void;
  onSkin: (hex: string, group?: string) => void;
  onEyeColour: (hex: string, group?: string) => void;
}

export function BuilderPanel(p: BuilderPanelProps) {
  const [voiceNote, setVoiceNote] = useState('');
  const earsHidden = p.doc?.flags.hide?.ears === true;
  const pct = p.doc?.hair?.highlightPct;
  const shownPct = pct ?? (p.doc?.hair?.colour2 ? 0.5 : 0);
  const voice = p.doc?.voice?.choice ?? 'warm';
  const morphs = <Morphs tab={p.tab} sliders={p.sliders} face={p.face} onSlider={p.onSlider} />;
  return (
    <div className="space-y-5" data-builder-tab={p.tab}>
      {p.tab !== 'body' && p.tab !== 'hair' && p.tab !== 'voice' && p.sketch}
      {p.tab === 'body' && (
        <>
          <Group title="Body">{p.body}</Group>
          <Group title="Skin Tone"><ColourRow label="Skin tone" swatches={SKIN_TONES} shown={skinShown} value={p.face.skinTone} group="colour:skin" onPick={p.onSkin} /></Group>
          {p.shape}
        </>
      )}
      {p.tab === 'hair' && (
        <>
          {faceMorphsOn() && (
            <Group title="Coach hairstyle">
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Coach hairstyle">
                <BuilderChip label={COACH_HAIR_LABEL} active={p.doc?.hair?.coachCoily === true} onClick={() => {
                  const next = p.doc?.hair?.coachCoily !== true;
                  p.onHair(next ? { coachCoily: true } : { coachCoily: undefined });
                  if (next) p.onFace('hairColor', COACH_HAIR_BLACK);
                }} />
              </div>
              <p className="mt-1.5 text-[12px] text-fel-dim">A short, tight coily top with a mid-high taper fade and a sharp lineup.</p>
            </Group>
          )}
          {p.hair}
          <Group title="Highlight percentage">
            <label className="flex items-center gap-3 text-xs text-fel-text">
              <span className="w-24 shrink-0">Highlight</span>
              <input type="range" min={0} max={100} value={Math.round(shownPct * 100)} aria-label="Highlight percentage"
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  p.onHair(p.doc?.hair?.colour2 || v === 0 ? { highlightPct: v } : { colour2: SKIN_TONES[1] ?? SKIN_TONES[0], highlightPct: v }, 'hair:highlight');
                }} className="w-full accent-cyan-400" />
              <span className="w-10 text-right tabular-nums text-fel-dim">{Math.round(shownPct * 100)}%</span>
            </label>
            <p className="mt-1.5 text-[12px] text-fel-dim">How much of the highlight colour shows in the hair.</p>
          </Group>
        </>
      )}
      {p.tab === 'eyebrow' && (
        <>
          <Group title="Eyebrow"><Presets field="brows" options={BROWS} value={p.face.brows} onPick={(v) => p.onFace('brows', v)} /></Group>
          {morphs}
        </>
      )}
      {p.tab === 'ear' && (
        <>
          <Group title="Ear colour">
            <ColourRow label="Ear colour" swatches={EAR_SWATCHES} value={p.doc?.ears?.colour ?? p.face.skinTone} group="ears:colour" onPick={(h, g) => p.onEars(h, g)} />
            {p.doc?.ears?.colour && <button type="button" onClick={() => p.onEars(null)} className="mt-1.5 text-[12px] text-cyan-300/80 hover:text-cyan-200">Same as skin</button>}
          </Group>
          <Group title="Ears">
            <BuilderChip label={earsHidden ? 'Show ears' : 'Hide ears'} active={earsHidden}
              onClick={() => { const h = { ...(p.doc?.flags.hide ?? {}) }; if (earsHidden) delete h.ears; else h.ears = true; p.onHide(h); }} />
          </Group>
          {morphs}
        </>
      )}
      {p.tab === 'eyes' && (
        <>
          <Group title="Eye Shape"><Presets field="eyeShape" options={EYE_SHAPES} value={p.face.eyeShape} onPick={(v) => p.onFace('eyeShape', v)} /></Group>
          <Group title="Eye Color"><ColourRow label="Eye colour" swatches={EYE_COLORS} value={p.face.eyeColor} group="colour:eye" onPick={p.onEyeColour} /></Group>
          <Group title="Eyes"><EyeControls eyes={p.doc?.eyes} onChange={p.onEyes} /></Group>
          {morphs}
        </>
      )}
      {p.tab === 'pupils' && (
        <>
          <PupilSide label="Left pupil" eyes={p.doc?.eyes} side="leftPupil" onEyes={p.onEyes} />
          <PupilSide label="Right pupil" eyes={p.doc?.eyes} side="rightPupil" onEyes={p.onEyes} />
        </>
      )}
      {p.tab === 'nose' && (
        <>
          <Group title="Nose"><Presets field="nose" options={NOSES} value={p.face.nose} onPick={(v) => p.onFace('nose', v)} /></Group>
          {morphs}
        </>
      )}
      {p.tab === 'mouth' && (
        <>
          <Group title="Mouth"><Presets field="mouth" options={MOUTHS} value={p.face.mouth} onPick={(v) => p.onFace('mouth', v)} /></Group>
          {morphs}
        </>
      )}
      {p.tab === 'features' && (
        <>
          <Group title="Face Shape"><div className="flex flex-wrap gap-2">{FACE_SHAPES.map((s) => <BuilderChip key={s} label={s} active={p.face.faceShape === s} onClick={() => p.onFace('faceShape', s)} />)}</div></Group>
          {morphs}
          <Group title="Hide"><HideControls hide={p.doc?.flags.hide} onChange={p.onHide} /></Group>
        </>
      )}
      {p.tab === 'voice' && (
        <Group title="Voice">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Voice">
            {VOICE_CHOICES.map((c) => (
              <BuilderChip key={c} label={VOICE_SHAPES[c].label} active={voice === c} onClick={() => {
                p.onVoice(c);
                setVoiceNote(playBuilderVoice(c) === 'played' ? '' : 'This device has no local voice to play.');
              }} />
            ))}
          </div>
          <button type="button" onClick={() => setVoiceNote(playBuilderVoice(voice) === 'played' ? '' : 'This device has no local voice to play.')}
            className="mt-2 min-h-11 rounded-full bg-cyan-400/15 px-3 text-xs font-semibold text-cyan-200">Hear this voice</button>
          {voiceNote && <p className="mt-1.5 text-[12px] text-fel-dim">{voiceNote}</p>}
        </Group>
      )}
    </div>
  );
}

export function BuilderTabBar({ tab, onTab, kept }: {
  tab: BuilderTabId | null;
  onTab: (t: BuilderTabId) => void;
  kept: ReactNode;
}) {
  return (
    <div role="tablist" aria-label="Builder tabs" className="sticky -top-4 z-20 -mx-4 mb-4 flex gap-2 bg-fel-bg px-4 py-2 shadow-[0_6px_10px_-6px_rgba(0,0,0,0.8)] max-md:flex-nowrap max-md:overflow-x-auto max-md:[scrollbar-width:none] md:flex-wrap [&>*]:shrink-0">
      {BUILDER_TABS.map((t) => <BuilderChip key={t.id} label={t.label} active={tab === t.id} onClick={() => onTab(t.id)} />)}
      {kept}
    </div>
  );
}
