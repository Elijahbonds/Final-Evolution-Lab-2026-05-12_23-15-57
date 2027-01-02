'use client';
// HUB CHANGE QUEUE forms (P1a). Intake posts the text and one optional screenshot. Each request can run the
// dry-run split and be kept (marked ready for push GO). Undo is shown disabled: it comes in P1b.
import { useState, type CSSProperties, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { ChangeRequestStatus } from '@/lib/hub/changeQueue/types';

const button: CSSProperties = { border: '1px solid var(--fel-glass-border)', borderRadius: 999, padding: '6px 14px', color: 'var(--fel-text)', background: 'var(--fel-surface-2)' };
const field: CSSProperties = { width: '100%', border: '1px solid var(--fel-line)', borderRadius: 8, padding: 8, color: 'var(--fel-text)', background: 'var(--fel-surface-2)' };

async function errorOf(res: Response): Promise<string> {
  try { const j = (await res.json()) as { error?: string }; return j.error ?? 'Something went wrong.'; } catch { return 'Something went wrong.'; }
}

export function ChangeQueueForms(props: { id?: string; status?: ChangeRequestStatus; hasJobs?: boolean; proposal?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!props.id) {
    const submit = async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      setBusy(true); setMsg(null);
      try {
        const res = await fetch('/api/owner/change-queue', { method: 'POST', body: new FormData(form), credentials: 'same-origin', cache: 'no-store' });
        if (!res.ok) { setMsg(await errorOf(res)); return; }
        form.reset();
        router.refresh();
      } catch { setMsg('Could not send the request.'); } finally { setBusy(false); }
    };
    return (
      <form onSubmit={submit} encType="multipart/form-data">
        <label htmlFor="cq-text" style={{ display: 'block', marginBottom: 4 }}>What should change?</label>
        <textarea id="cq-text" name="text" required maxLength={4000} rows={4} style={field} />
        <label htmlFor="cq-shot" style={{ display: 'block', marginTop: 8, marginBottom: 4 }}>Screenshot (optional, one PNG, JPEG or WebP, up to 5 MiB)</label>
        <input id="cq-shot" name="screenshot" type="file" accept="image/png,image/jpeg,image/webp" />
        <div style={{ marginTop: 12 }}>
          <button type="submit" disabled={busy} style={button}>{busy ? 'Adding…' : 'Add to queue'}</button>
        </div>
        {msg && <p role="alert" style={{ color: 'var(--fel-crimson-read)', marginTop: 8 }}>{msg}</p>}
      </form>
    );
  }

  const id = props.id;
  const act = async (action: 'split' | 'keep') => {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch('/api/owner/change-queue/' + id + '/' + action, {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'keep' ? { proposal: props.proposal } : {}),
      });
      if (!res.ok) { setMsg(await errorOf(res)); return; }
      router.refresh();
    } catch { setMsg('Could not update the request.'); } finally { setBusy(false); }
  };
  const kept = props.status === 'ready_for_push_go';
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: 12 }}>
      {!kept && <button type="button" disabled={busy} onClick={() => act('split')} style={button}>{props.status === 'split' ? 'Run dry-run split again' : 'Run dry-run split'}</button>}
      <button type="button" data-keep disabled={busy || kept || props.status !== 'split' || !props.hasJobs} onClick={() => act('keep')} style={button}>
        {kept ? 'Kept: ready for push GO' : 'Keep'}
      </button>
      <button type="button" data-undo disabled aria-disabled="true" style={{ ...button, opacity: 0.6 }}>Undo</button>
      <span style={{ fontSize: 12, color: 'var(--fel-text-quiet)' }}>Undo comes in P1b.</span>
      {msg && <p role="alert" style={{ color: 'var(--fel-crimson-read)', width: '100%' }}>{msg}</p>}
    </div>
  );
}
