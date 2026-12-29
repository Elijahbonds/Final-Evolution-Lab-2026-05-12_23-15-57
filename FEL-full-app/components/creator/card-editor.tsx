'use client';

/**
 * components/creator/card-editor.tsx — owner-only Creator Card editor.
 *
 * Lets a player create/edit the cosmetic fields of their card and publish it.
 * Stats + rarity are computed server-side; the editor only shows them.
 */

import { prqRealOn } from '@/lib/prq-real/knob';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Save, Share2, Eye, EyeOff, Copy, Check } from 'lucide-react';
import { MP_MODES } from '@/lib/mp/match-core';
import { CreatorCard, type CreatorCardData } from './creator-card';
import { DEFAULT_VISIBILITY, MAX_HIGHLIGHTS, STAT_BLOCKS, normalizeVisibility, type Highlight, type HighlightCandidate, type Visibility } from '@/lib/creator/card-stats';
import { mpModeLabel } from '@/lib/mp/match-core';
import { TYPE } from '@/lib/design/type';

export function CardEditor() {
  const [card, setCard] = useState<CreatorCardData | null>(null);
  const [published, setPublished] = useState(false);
  // CARD-SAFE-1: fail closed. The publish control shows only when GET /api/v1/card says this account may publish.
  const [canPublish, setCanPublish] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [tagline, setTagline] = useState('');
  const [signatureMove, setSignatureMove] = useState('');
  const [mode, setMode] = useState(MP_MODES[0].key);
  const [accent, setAccent] = useState('#00E5FF');
  const [avatarUrl, setAvatarUrl] = useState('');
  // lane 5: what the public card shows, and the pinned highlights
  const [showStats, setShowStats] = useState<Visibility>(DEFAULT_VISIBILITY);
  const [pins, setPins] = useState<Highlight[]>([]);
  const [candidates, setCandidates] = useState<HighlightCandidate[]>([]);

  const hydrate = (c: CreatorCardData | null, pub?: boolean) => {
    if (!c) return;
    setCard(c);
    setDisplayName(c.displayName ?? '');
    setTagline(c.tagline ?? '');
    setSignatureMove(c.signatureMove ?? '');
    setMode(c.mode ?? MP_MODES[0].key);
    setAccent(c.accent ?? '#00E5FF');
    setAvatarUrl(c.avatarUrl ?? '');
    const raw = c as unknown as { showStats?: unknown; highlights?: unknown };
    setShowStats(normalizeVisibility(raw.showStats));
    setPins(Array.isArray(raw.highlights) ? (raw.highlights as Highlight[]) : []);
    if (typeof pub === 'boolean') setPublished(pub);
  };

  useEffect(() => {
    fetch('/api/v1/card')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { setCanPublish(d?.canPublish === true); if (d?.card) { hydrate(d.card); setPublished(Boolean(d.card.published)); } })
      .catch(() => {})
      .finally(() => setLoading(false));
    fetch('/api/v1/card/highlights').then((r) => (r.ok ? r.json() : null)).then((d) => setCandidates(d?.candidates ?? [])).catch(() => {});
  }, []);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/card', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName, tagline, signatureMove, mode, accent, avatarUrl: avatarUrl || null, showStats, highlights: pins.map((h) => ({ kind: h.kind, id: h.id, label: h.label ?? undefined })) }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(d?.error === 'invalid_accent' ? 'Accent must be a hex color like #00E5FF' : 'Could not save card'); return; }
      hydrate(d.card, d.card?.published);
      toast.success('Card saved. Stats synced from your sessions.');
    } finally { setBusy(false); }
  };

  const togglePublish = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const next = !published;
      const res = await fetch('/api/v1/card/publish', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ published: next }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(d?.error === 'no_card' ? 'Save your card first' : 'Could not update visibility'); return; }
      setPublished(next);
      toast.success(next ? 'Card is now public — share the link!' : 'Card hidden from the public.');
    } finally { setBusy(false); }
  };

  const shareUrl = card ? `${typeof window !== 'undefined' ? window.location.origin : ''}/card/${card.slug}` : '';
  const copy = () => {
    if (!shareUrl) return;
    navigator.clipboard?.writeText(shareUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }).catch(() => {});
  };

  if (loading) {
    return <div className="flex items-center gap-2 rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-5 text-fel-white-50"><Loader2 className="h-4 w-4 animate-spin" /> Loading your card…</div>;
  }

  const preview: CreatorCardData = {
    slug: card?.slug ?? 'preview',
    displayName: displayName || 'Athlete',
    tagline, mode, rarity: card?.rarity ?? 'common', accent,
    avatarUrl: avatarUrl || null,
    prq: card?.prq ?? 0, topScore: card?.topScore ?? 0, wins: card?.wins ?? 0,
    signatureMove,
  };

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {/* editor */}
      <div className="rounded-2xl border border-fel-wire-10 bg-white/[0.03] p-5">
        <h3 className="fel-heading text-lg font-bold text-white">Your Creator Card</h3>
        <p className={`mt-1 ${TYPE.body} text-white/50`}>Customize the look. {prqRealOn() ? 'Top score' : 'PRQ, top score'} and wins sync from your real sessions.</p>

        <Field label="Display name">
          <input value={displayName} maxLength={40} onChange={(e) => setDisplayName(e.target.value)} className="fel-input" placeholder="Your athlete name" />
        </Field>
        <Field label="Tagline">
          <input value={tagline} maxLength={90} onChange={(e) => setTagline(e.target.value)} className="fel-input" placeholder="Short signature line" />
        </Field>
        <Field label="Signature move">
          <input value={signatureMove} maxLength={40} onChange={(e) => setSignatureMove(e.target.value)} className="fel-input" placeholder="e.g. 720 Windmill" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Signature mode">
            <select value={mode} onChange={(e) => setMode(e.target.value)} className="fel-input">
              {MP_MODES.map((m) => <option key={m.key} value={m.key} className="bg-[#0a0a0a]">{m.label}</option>)}
            </select>
          </Field>
          <Field label="Accent color">
            <div className="flex items-center gap-2">
              <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(accent) ? accent : '#00E5FF'} onChange={(e) => setAccent(e.target.value)} className="h-11 w-12 cursor-pointer rounded-lg border border-fel-wire-10 bg-transparent" />
              <input value={accent} maxLength={7} onChange={(e) => setAccent(e.target.value)} className="fel-input" placeholder="#00E5FF" aria-label="Accent color, as a hex code" />
            </div>
          </Field>
        </div>
        <Field label="Avatar image URL (optional)">
          <input value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} className="fel-input" placeholder="https://cdn.pixabay.com/photo/2019/08/11/18/59/icon-4399701_640.png" />
        </Field>

        {/* lane 5 — the scouting profile: which blocks show, and the pinned highlights */}
        <div className="mt-4 rounded-xl border border-fel-wire-10 bg-white/[0.02] p-3">
          <div className="font-mono fel-face-app text-[12px] uppercase tracking-widest text-fel-white-50">What your card shows</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {STAT_BLOCKS.filter((k) => k !== 'prq' || !prqRealOn()).map((k) => (
              <button key={k} type="button" onClick={() => setShowStats((s) => ({ ...s, [k]: !s[k] }))} className={`min-h-11 rounded-lg border px-2.5 py-1 text-xs capitalize ${showStats[k] ? 'border-fel-cyan/50 bg-fel-cyan/10 text-fel-cyan' : 'border-fel-wire-10 text-fel-white-50'}`}>{k === 'prq' ? 'PRQ profile' : k}</button>
            ))}
          </div>
          <div className="mt-3 font-mono text-[12px] uppercase tracking-widest text-fel-white-50">Highlights · pin up to {MAX_HIGHLIGHTS}</div>
          {candidates.length === 0 && <p className={`mt-1 ${TYPE.body} text-white/50`}>Play a mode — your personal bests, wins and signature attempts show up here to pin.</p>}
          <div className="mt-1.5 max-h-44 space-y-1 overflow-y-auto">
            {candidates.slice(0, 20).map((c) => {
              const key = `${c.kind}:${c.id}`; const pinned = pins.find((h) => `${h.kind}:${h.id}` === key);
              return (
                <div key={key} className="flex items-center gap-2 text-xs">
                  <button type="button" onClick={() => setPins((ps) => pinned ? ps.filter((h) => `${h.kind}:${h.id}` !== key) : ps.length >= MAX_HIGHLIGHTS ? ps : [...ps, { ...c, label: null }])} className={`rounded-md border px-2 py-1 ${pinned ? 'border-fel-gold/50 text-fel-gold' : 'border-fel-wire-10 text-fel-white-50'}`}>{pinned ? 'Pinned' : 'Pin'}</button>
                  <span className="flex-1 text-fel-white-75">{c.kind === 'signature' ? 'Signature · ' : ''}{mpModeLabel(c.mode)}{c.won ? ' · W' : ''} <span className="font-mono text-fel-white-50">{c.score}</span> <span className="text-fel-white-50">{new Date(c.at).toLocaleDateString()}</span></span>
                  {pinned && <input value={pinned.label ?? ''} maxLength={40} placeholder="label" onChange={(e) => setPins((ps) => ps.map((h) => `${h.kind}:${h.id}` === key ? { ...h, label: e.target.value || null } : h))} className="w-28 rounded-md border border-fel-wire-10 bg-fel-wash-5 px-2 py-1 text-white" />}
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {/* SCREEN-FIXES (2026-11-10): white on the violet accent #A855F7 is 3.96:1, under AA for this 16 px label; the fill is
              the accent's next step down, #9333EA, 5.38:1 (lib/a11y/wcag.ts contrastRatio). The violet stays the colour. */}
          <button data-save-card onClick={save} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-[#9333EA] px-5 py-3 font-bold text-white transition-transform hover:scale-[1.03] disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save card
          </button>
          {canPublish || published ? <button onClick={togglePublish} disabled={busy || !card} className="inline-flex items-center gap-2 rounded-xl border border-fel-wire-15 bg-white/[0.04] px-5 py-3 font-semibold text-white transition-colors hover:border-fel-wire-30 disabled:opacity-50">
            {published ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}{published ? 'Unpublish' : 'Publish'}
          </button> : null}
        </div>

        {card && published && canPublish && (
          <div className="mt-4 rounded-xl border border-fel-wire-10 bg-fel-backdrop-30 p-3">
            <div className="flex items-center gap-2 text-xs text-fel-white-60"><Share2 className="h-3.5 w-3.5" /> Public link</div>
            <div className="mt-2 flex gap-2">
              <input readOnly value={shareUrl} className="fel-input flex-1 text-xs" />
              <button onClick={copy} className="inline-flex items-center gap-1 rounded-xl bg-fel-wash-10 px-3 text-sm text-white hover:bg-white/20">
                {copied ? <Check className="h-4 w-4 text-fel-emerald" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* live preview */}
      <div className="flex flex-col items-center justify-start">
        <span className="mb-3 font-mono fel-face-app text-[12px] uppercase tracking-widest text-fel-white-50">Live preview</span>
        <CreatorCard card={preview} />
      </div>
    </div>
  );
}

// SCREEN-FIXES (2026-11-10): the label wraps its field, so the field is named by it (the every-screen scan found six of these
// fields named by their placeholder only, a critical finding each). Same look: the label text, then the field under it.
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="mt-3 block">
      <span className="font-mono text-[12px] uppercase tracking-wider text-fel-white-50">{label}</span>
      <span className="mt-1 block">{children}</span>
    </label>
  );
}
