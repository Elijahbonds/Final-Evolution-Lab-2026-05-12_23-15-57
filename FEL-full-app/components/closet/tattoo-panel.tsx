'use client';

// The Tattoos half of the Paint tab (art.builderBar, lane/builder-bar 2026-12-25): pick a design, tap a place, done; then turn, size, mirror
// and fade it, or drag it over the skin on the stage. Every edit is a normal paint-layer edit, so undo, share codes and saves are the Closet's own.
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlipHorizontal, Trash2 } from 'lucide-react';
import { RANGES, TATTOO_ART, type PaintLayer, type TattooArt } from '@/lib/creator/look/doc';
import { TATTOO_LABELS, fitsPaintBudget, newLayer, removeLayer, updateLayer } from '@/lib/creator/look/paint';
import { INKS, TATTOO_PLACES, atPlace, tattooKind, type TattooKind, type TattooPlace } from '@/lib/creator/look/tattooPlaces';
import { NumSlider, SliderGroup } from './parts-tab';

const KINDS: readonly { kind: TattooKind; label: string }[] = [{ kind: 'piece', label: 'Pieces' }, { kind: 'sleeve', label: 'Sleeves' }, { kind: 'band', label: 'Bands' }];
const COLOURED = ['#1A1D22', '#B02A26', '#2F6B52'];
const PX = 64;
const chip = 'min-h-11 rounded-lg border px-3 text-[12px] transition';
const lit = (on: boolean) => ({ borderColor: on ? '#00E5FF' : 'rgba(255,255,255,0.12)', backgroundColor: on ? 'rgba(0,229,255,0.12)' : 'rgba(255,255,255,0.02)', color: on ? '#fff' : 'rgba(255,255,255,0.75)' });

export interface TattooPanelProps {
  layers: readonly PaintLayer[]; selected: PaintLayer | null;
  onChange: (next: PaintLayer[], group?: string) => void;
  onSelect: (id: string | null) => void;
}

/** The designs' pictures, drawn one at a time so opening the tab never stalls a phone. */
function useThumbs(shown: readonly TattooArt[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const have = useRef(new Set<string>());
  useEffect(() => {
    let off = false; let timer: ReturnType<typeof setTimeout> | null = null;
    void import('@/lib/babylon/creator/paint/tattooArt').then(({ inkArt, sampleInk }) => {
      const todo = shown.filter((a) => !have.current.has(a)), next = () => {
        const id = todo.shift(); if (!id || off) return;
        const c = document.createElement('canvas'); c.width = c.height = PX;
        const g = c.getContext('2d'); if (!g) return;
        const img = g.createImageData(PX, PX), art = inkArt(id, 128), q = new Float32Array(3);
        for (let y = 0; y < PX; y++) for (let x = 0; x < PX; x++) {
          const i = (y * PX + x) * 4, v = sampleInk(art, ((x + 0.5) / PX) * 2 - 1, 1 - ((y + 0.5) / PX) * 2, q) === false ? 0 : q[0];
          img.data[i] = img.data[i + 1] = img.data[i + 2] = 236; img.data[i + 3] = Math.round(255 * Math.min(1, v * 1.15));
        }
        g.putImageData(img, 0, 0); have.current.add(id); const url = c.toDataURL();
        if (!off) setUrls((u) => ({ ...u, [id]: url }));
        timer = setTimeout(next, 0);
      };
      timer = setTimeout(next, 0);
    });
    return () => { off = true; if (timer) clearTimeout(timer); };
  }, [shown]);
  return urls;
}

export function TattooPanel({ layers, selected: any, onChange, onSelect }: TattooPanelProps) {
  const selected = any?.type === 'tattoo' && any.art ? any : null;
  const [tab, setTab] = useState<TattooKind>('piece');
  const kind = selected ? tattooKind(selected.art!) : tab;
  useEffect(() => { if (selected) setTab(tattooKind(selected.art!)); }, [selected]);
  const [design, setDesign] = useState<TattooArt>('rose');
  const shown = useMemo(() => TATTOO_ART.filter((a) => tattooKind(a) === tab), [tab]);
  const thumbs = useThumbs(shown);
  const picked = selected && tattooKind(selected.art!) === tab ? selected.art! : tattooKind(design) === tab ? design : shown[0];
  const mine = layers.filter((l) => l.type === 'tattoo');
  const full = !fitsPaintBudget(layers);
  const edit = (patch: Partial<Omit<PaintLayer, 'id'>>, group?: string) => { if (selected) onChange(updateLayer(layers, selected.id, patch), group ? `paint:${selected.id}:${group}` : undefined); };
  const at = (k: keyof PaintLayer['at'], v: number) => { if (selected && Number.isFinite(v)) edit({ at: { ...selected.at, [k]: v } }, `at.${k}`); };
  /** A place: moves the selected tattoo there, or puts a new one on. */
  const place = (p: TattooPlace) => {
    if (selected && kind === tab) { edit(atPlace(p, selected.at.rot)); return; }
    const l = newLayer(layers, 'tattoo', tab === 'sleeve' ? COLOURED : [COLOURED[0]], { art: picked, ...atPlace(p) });
    if (l) { onChange([...layers, l]); onSelect(l.id); }
  };
  const colours = selected?.colours ?? [];
  const setInk = (i: number, hex: string) => { const next = [...colours]; next[i] = hex; edit({ colours: next }); };

  return (
    <section className="space-y-4" aria-label="Tattoos">
      {mine.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="group" aria-label="Your tattoos">
          <button type="button" className={`${chip} shrink-0`} style={lit(!selected)} aria-pressed={!selected} onClick={() => onSelect(null)}>+ New</button>
          {mine.map((l) => <button key={l.id} type="button" className={`${chip} shrink-0`} style={lit(selected?.id === l.id)} aria-pressed={selected?.id === l.id} onClick={() => onSelect(l.id)}>{TATTOO_LABELS[l.art!]}</button>)}
        </div>
      )}
      <div className="flex gap-2" role="group" aria-label="Kind of tattoo">
        {KINDS.map((k) => <button key={k.kind} type="button" className={`${chip} flex-1`} style={lit(tab === k.kind)} aria-pressed={tab === k.kind} onClick={() => { setTab(k.kind); if (selected && kind !== k.kind) onSelect(null); }}>{k.label}</button>)}
      </div>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Design">
        {shown.map((a) => (
          <button key={a} type="button" aria-label={TATTOO_LABELS[a]} title={TATTOO_LABELS[a]} aria-pressed={picked === a} className="grid aspect-square place-items-center overflow-hidden rounded-lg border" style={lit(picked === a)}
            onClick={() => { setDesign(a); if (selected && kind === tab) edit({ art: a }); }}>
            {thumbs[a] ? <img src={thumbs[a]} alt="" className="h-full w-full object-contain p-1" /> : <span className="text-[12px] text-white/50">{TATTOO_LABELS[a]}</span>}
          </button>
        ))}
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold text-white/80">{selected ? 'Move it to' : 'Put it on'}</h3>
        <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] md:flex-wrap" role="group" aria-label="Place">
          {TATTOO_PLACES[tab].map((p) => <button key={p.id} type="button" disabled={!selected && full} className={`${chip} shrink-0 disabled:opacity-30`} style={lit(!!selected && selected.region === p.region && !!p.mirror === selected.mirror && (!p.at?.x || Math.abs(selected.at.x - p.at.x) < 0.02) && (!p.at?.y || Math.abs(selected.at.y - p.at.y) < 0.02))} onClick={() => place(p)}>{p.label}</button>)}
        </div>
        <p className="mt-2 text-[12px] text-white/50">{selected ? (kind === 'piece' ? 'Tap or drag on the body to move it.' : 'It goes all the way round and fades at the ends.') : 'Pick a design, then a place.'}</p>
      </div>
      {selected && (
        <>
          <SliderGroup title="Fit">
            {kind !== 'band' && <NumSlider label="Turn" value={selected.at.rot} min={RANGES.paintRot[0]} max={RANGES.paintRot[1]} step={1} onChange={(v) => at('rot', v)} />}
            <NumSlider label="Size" value={selected.at.scale} min={0.3} max={kind === 'piece' ? 4 : 2} step={0.01} log onChange={(v) => at('scale', v)} />
            <NumSlider label="Across" value={selected.at.x * 100} min={0} max={100} step={0.5} onChange={(v) => at('x', v / 100)} />
            <NumSlider label="Up" value={selected.at.y * 100} min={0} max={100} step={0.5} onChange={(v) => at('y', v / 100)} />
            <NumSlider label="Fade" value={100 - selected.opacity * 100} min={0} max={90} step={1} onChange={(v) => edit({ opacity: 1 - v / 100 }, 'opacity')} />
          </SliderGroup>
          <div className="flex gap-2">
            <button type="button" className={`${chip} flex flex-1 items-center justify-center gap-2`} style={lit(selected.mirror)} aria-pressed={selected.mirror} onClick={() => edit({ mirror: !selected.mirror })}><FlipHorizontal className="h-4 w-4" /> Both sides</button>
            <button type="button" className={`${chip} flex flex-1 items-center justify-center gap-2`} style={lit(false)} onClick={() => { onChange(removeLayer(layers, selected.id)); onSelect(null); }}><Trash2 className="h-4 w-4" /> Remove</button>
          </div>
          <div className="space-y-2">
            <div className="flex gap-2" role="group" aria-label="Ink style">
              <button type="button" className={`${chip} flex-1`} style={lit(colours.length === 1)} aria-pressed={colours.length === 1} onClick={() => edit({ colours: [colours[0]] })}>Black and grey</button>
              <button type="button" className={`${chip} flex-1`} style={lit(colours.length > 1)} aria-pressed={colours.length > 1} onClick={() => { if (colours.length < 2) edit({ colours: [colours[0], COLOURED[1], COLOURED[2]] }); }}>Colour</button>
            </div>
            {colours.map((c, i) => (
              <div key={i} className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]" role="group" aria-label={['Line ink', 'Colour', 'Second colour'][i]}>
                {INKS.map((h) => <button key={h} type="button" aria-label={h} aria-pressed={c === h} onClick={() => setInk(i, h)} className="h-11 w-8 shrink-0 rounded-md border-2" style={{ backgroundColor: h, borderColor: c === h ? '#00E5FF' : 'rgba(255,255,255,0.15)' }} />)}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
