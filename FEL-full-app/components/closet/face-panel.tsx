'use client';

// The new builder's Face tab (art.builderBar, lane/builder-bar 2026-12-25): start from a face, mix in another, then sculpt; skin with its undertone and its own
// marks; eyes and brows. Pure presentation: every change goes back to the Closet, which records it as an undo step on the selected character.
import { useMemo, useRef, useState } from 'react';
import { Lock, Shuffle, Unlock } from 'lucide-react';
import type { CreatorEyes, CreatorSkin, HideKey, SkinScar } from '@/lib/creator/look/doc';
import { SKIN_SCARS } from '@/lib/creator/look/doc';
import { FINE_SHAPES, START_FACES, mixFace, type Shapes, type StartFace } from '@/lib/creator/look/faces';
import { SCAR_LABELS, SKIN_AMOUNT_LABELS, TONES, UNDERTONES, UNDERTONE_LABELS, nearestTone } from '@/lib/creator/look/skin';
import { BROWS, EYE_COLORS } from '@/lib/closet/wearable-catalog';
import { FACE_MORPH_NAMES, faceOptionRenders } from '@/lib/babylon/core/faceMorphs';
import { RANDOM_SECTIONS, type RandomSection } from '@/lib/creator/look/randomise';
import type { FaceMorphSlider } from '@/lib/creator/look/faceMorphList';
import { ColourRow, EyeControls, HideControls } from './character-controls';

const chip = 'min-h-11 shrink-0 rounded-lg border px-3 text-[12px] transition';
const lit = (on: boolean) => ({ borderColor: on ? '#00E5FF' : 'rgba(255,255,255,0.12)', backgroundColor: on ? 'rgba(0,229,255,0.12)' : 'rgba(255,255,255,0.02)', color: on ? '#fff' : 'rgba(255,255,255,0.75)' });
const row = 'flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]';

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return <section aria-label={title}><h3 className="mb-2 text-sm font-semibold text-white/80">{title}</h3>{children}</section>;
}
function Amount({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const n = Math.round(value * 100);
  return (
    <label className="flex min-h-11 items-center gap-3 text-xs text-white/70">
      <span className="w-28 shrink-0">{label}</span>
      <input type="range" min={0} max={100} value={n} aria-label={label} onChange={(e) => onChange(Number(e.target.value) / 100)} className="h-11 w-full accent-cyan-400" />
      <span className="w-8 text-right tabular-nums text-white/50">{n}</span>
    </label>
  );
}
/** The sliders by the part of the face they move, so a thumb finds the nose without passing the jaw. */
const PARTS: readonly { label: string; has: (k: string) => boolean }[] = [
  { label: 'Head', has: (k) => /^face|^ears|^cheek/.test(k) }, { label: 'Eyes', has: (k) => /^eyes|^brow/.test(k) }, { label: 'Nose', has: (k) => /^nose/.test(k) },
  { label: 'Mouth', has: (k) => /^lips|^mouth|^jawOpen/.test(k) }, { label: 'Jaw', has: (k) => /^jawWide|^jawNarrow|^chin/.test(k) },
];

export interface FacePanelProps {
  /** false: the shape and the marks stay on this device (the same opt-in as the Shape tab's numbers) */
  numbersSaved: boolean;
  tone: string; eyeColor: string; brows: string; shapes: Shapes; sliders: readonly FaceMorphSlider[]; skin: CreatorSkin | undefined; eyes: CreatorEyes | undefined; hide: Partial<Record<HideKey, true>> | undefined;
  locks: readonly RandomSection[]; onLocks: (l: RandomSection[]) => void; onRoll: () => void;
  onStart: (f: StartFace) => void;
  onMix: (m: { shapes: Shapes; tone: string }, group: string) => void;
  onTone: (hex: string, group?: string) => void; onSkin: (patch: Partial<CreatorSkin>, group?: string) => void;
  onShape: (key: string, v: number) => void; onReset: () => void;
  onBrows: (b: string) => void; onEyeColor: (hex: string, group?: string) => void; onEyes: React.ComponentProps<typeof EyeControls>['onChange']; onHide: React.ComponentProps<typeof HideControls>['onChange'];
}

export function FacePanel(p: FacePanelProps) {
  const [mixWith, setMixWith] = useState<StartFace | null>(null);
  const [mix, setMix] = useState(0);
  const from = useRef<{ shapes: Shapes; tone: string }>({ shapes: {}, tone: '#000000' }), turn = useRef(0);
  const tone = nearestTone(p.tone), scars = p.skin?.scars ?? [];
  const parts = useMemo(() => PARTS.map((g) => ({ ...g, list: p.sliders.filter((s) => g.has(s.key)) })).filter((g) => g.list.length), [p.sliders]);
  const [part, setPart] = useState('Head');
  const shown = parts.find((g) => g.label === part) ?? parts[0];
  const mixTo = (f: StartFace, v: number) => { setMix(v); p.onMix(mixFace(from.current, { shapes: f.shapes, tone: TONES[f.tone[0]][f.tone[1]] }, v), `mix:${turn.current}`); };
  /** Any other change to the shape or the tone ends the mix, so the next drag of the mix can never throw it away. */
  const after = <A extends unknown[]>(f: (...a: A) => void) => (...a: A): void => { setMixWith(null); f(...a); };
  const onTone = after(p.onTone), onShape = after(p.onShape);
  return (
    <div className="space-y-6">
      {!p.numbersSaved && <p className="text-[12px] leading-snug text-white/50">Your face shape and skin marks stay on this device unless you allow saving look numbers.</p>}
      <Block title="Start from a face">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Starting faces">
          {START_FACES.map((f) => (
            <button key={f.id} type="button" onClick={() => after(p.onStart)(f)} className="flex min-h-11 items-center gap-2 rounded-lg border px-2.5 text-left text-[12px] text-white/80 transition" style={lit(false)}>
              <span aria-hidden className="h-6 w-6 shrink-0 rounded-full border border-white/20" style={{ background: `linear-gradient(135deg, ${f.him[1]} 0 32%, ${TONES[f.tone[0]][f.tone[1]]} 32%)` }} />{f.label}
            </button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" onClick={after(p.onRoll)} disabled={p.locks.length === RANDOM_SECTIONS.length} className={`${chip} flex items-center gap-1.5 disabled:opacity-30`} style={lit(false)}><Shuffle className="h-4 w-4" /> Surprise me</button>
          {RANDOM_SECTIONS.map((s) => { const on = p.locks.includes(s); return <button key={s} type="button" aria-pressed={on} title={on ? `Keep ${s}: on` : `Keep ${s}: off`} onClick={() => p.onLocks(on ? p.locks.filter((x) => x !== s) : [...p.locks, s])} className={`${chip} flex items-center gap-1 capitalize`} style={lit(on)}>{on ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />} {s}</button>; })}
        </div>
      </Block>
      <Block title="Mix in another face">
        <div className={row} role="group" aria-label="Mix with">
          {START_FACES.map((f) => <button key={f.id} type="button" className={chip} style={lit(mixWith?.id === f.id)} aria-pressed={mixWith?.id === f.id}
            onClick={() => { if (mixWith?.id === f.id) { setMixWith(null); return; } from.current = mixWith ? from.current : { shapes: { ...p.shapes }, tone: p.tone }; if (!mixWith) turn.current++; setMixWith(f); mixTo(f, mixWith ? mix : 0.5); }}>{f.label}</button>)}
        </div>
        {mixWith && <Amount label={`Toward ${mixWith.label.toLowerCase()}`} value={mix} onChange={(v) => mixTo(mixWith, v)} />}
      </Block>
      <Block title="Skin">
        <div className="mb-2 flex gap-2" role="group" aria-label="Undertone">{UNDERTONES.map((u) => <button key={u} type="button" className={`${chip} flex-1`} style={lit(tone.under === u)} aria-pressed={tone.under === u} onClick={() => onTone(TONES[u][tone.i])}>{UNDERTONE_LABELS[u]}</button>)}</div>
        <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Skin tone">{TONES[tone.under].map((h, i) => <button key={h} type="button" aria-label={`Tone ${i + 1} of 12`} aria-pressed={tone.exact && tone.i === i} onClick={() => onTone(h)} className="h-11 rounded-md border-2" style={{ backgroundColor: h, borderColor: p.tone.toUpperCase() === h ? '#00E5FF' : 'rgba(255,255,255,0.12)' }} />)}</div>
        <details className="mt-2"><summary className="flex min-h-11 cursor-pointer items-center text-[12px] text-cyan-300/80">Any colour</summary><ColourRow label="Skin tone" swatches={[]} value={p.tone} group="colour:skin" onPick={onTone} /></details>
        {(['flush', 'freckles', 'moles', 'patches', 'lines', 'stubble'] as const).map((k) => <Amount key={k} label={SKIN_AMOUNT_LABELS[k]} value={p.skin?.[k] ?? 0} onChange={(v) => p.onSkin({ [k]: v }, `skin:${k}`)} />)}
        <div className="mt-1 flex flex-wrap items-center gap-2" role="group" aria-label="Scars"><span className="w-28 text-xs text-white/70">Scars</span>{SKIN_SCARS.map((s: SkinScar) => { const on = scars.includes(s); return <button key={s} type="button" className={chip} style={lit(on)} aria-pressed={on} onClick={() => p.onSkin({ scars: on ? scars.filter((x) => x !== s) : [...scars, s] })}>{SCAR_LABELS[s]}</button>; })}</div>
        {!!(p.skin?.freckles || p.skin?.moles || p.skin?.patches) && <button type="button" className={`${chip} mt-2`} style={lit(false)} onClick={() => p.onSkin({ seed: ((p.skin?.seed ?? 0) + 1) % 10 })}>Scatter them again</button>}
      </Block>
      <Block title="Sculpt">
        {!parts.length ? <p className="text-[12px] text-white/50">This body has no face shapes to sculpt. Saved values are kept for a body that has them.</p> : (
          <>
            {parts.length > 1 && <div className={row} role="group" aria-label="Part of the face">{parts.map((g) => <button key={g.label} type="button" className={`${chip} flex-1`} style={lit(shown?.label === g.label)} aria-pressed={shown?.label === g.label} onClick={() => setPart(g.label)}>{g.label}</button>)}</div>}
            {shown?.list.map(({ key, label }) => <Amount key={key} label={(FINE_SHAPES as Record<string, string>)[key] ?? label} value={p.shapes[key] ?? 0} onChange={(v) => onShape(key, v)} />)}
            <button type="button" onClick={after(p.onReset)} className={chip} style={lit(false)}>Reset the shape</button>
          </>
        )}
      </Block>
      <Block title="Eyes"><ColourRow label="Eye colour" swatches={EYE_COLORS} value={p.eyeColor} group="colour:eye" onPick={p.onEyeColor} /><div className="mt-3"><EyeControls eyes={p.eyes} onChange={p.onEyes} /></div></Block>
      <Block title="Brows"><div className={row}>{BROWS.filter((b) => faceOptionRenders('brows', b, p.sliders.length > FACE_MORPH_NAMES.length) || b === p.brows).map((b) => <button key={b} type="button" className={chip} style={lit(p.brows === b)} aria-pressed={p.brows === b} onClick={() => p.onBrows(b)}>{b}</button>)}</div></Block>
      <Block title="Hide"><HideControls hide={p.hide} onChange={p.onHide} /></Block>
    </div>
  );
}
