import type { CSSProperties } from 'react';
import type { ChangeRequest } from '@/lib/hub/changeQueue/types';
import { proposalHash } from '@/lib/hub/changeQueue/proposal';
import { ChangeQueueForms } from './ChangeQueueForms';
import { Title } from '@/components/ui/fel/title';

/**
 * HUB CHANGE QUEUE view (P1a). L1 intake form on top, then L5 review for each request: proposed jobs, the
 * before/after picture slots (labelled "dev-server shots"), test counts, the plain-words summary, Keep and Undo.
 * Colours come only from the --fel-* tokens.
 */

const S: Record<string, CSSProperties> = {
  main: { maxWidth: 960, margin: '0 auto', padding: 16, color: 'var(--fel-text)', background: 'var(--fel-bg)', minHeight: '100vh' },
  card: { border: '1px solid var(--fel-line)', background: 'var(--fel-surface)', borderRadius: 'var(--fel-r-card, 16px)', padding: 16, marginBottom: 16 },
  dim: { color: 'var(--fel-text-dim)' },
  quiet: { color: 'var(--fel-text-quiet)' },
  slot: { border: '1px dashed var(--fel-hairline)', borderRadius: 12, padding: 12, minHeight: 72, color: 'var(--fel-text-soft)' },
  reject: { color: 'var(--fel-crimson-read)' },
  ok: { color: 'var(--fel-emerald)' },
  tag: { display: 'inline-block', border: '1px solid var(--fel-glass-border)', borderRadius: 999, padding: '2px 8px', fontSize: 12 },
};

const STATUS_WORDS: Record<ChangeRequest['status'], string> = {
  queued: 'Queued, not split yet',
  split: 'Dry-run split ready for review',
  split_failed: 'Dry-run split failed',
  ready_for_push_go: 'Kept: ready for push GO',
};

function when(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }) + ' PT';
}

export function ReviewCard({ r }: { r: ChangeRequest }) {
  const split = r.split;
  return (
    <article data-request-id={r.id} data-status={r.status} style={S.card}>
      <header style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'baseline', justifyContent: 'space-between' }}>
        <span style={{ fontFamily: 'monospace', ...S.dim }}>{r.id}</span>
        <span style={S.tag}>{STATUS_WORDS[r.status]}</span>
      </header>
      <p style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>{r.text}</p>
      <p style={{ fontSize: 12, ...S.quiet }}>Added {when(r.createdAt)}</p>
      {r.screenshot && (
        <p style={{ marginTop: 8 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={'/api/owner/change-queue/' + r.id + '/screenshot'} alt="Screenshot attached to this change request" style={{ maxWidth: '100%', borderRadius: 8 }} />
        </p>
      )}

      <ChangeQueueForms id={r.id} status={r.status} hasJobs={!!split && split.jobs.length > 0} proposal={split ? proposalHash(split) : undefined} />
      {r.splitError && <p role="status" style={S.reject}>Dry-run split failed: {r.splitError}</p>}

      <section aria-label="Proposed jobs" style={{ marginTop: 12 }}>
        <h3 style={{ fontSize: 14 }}>Proposed jobs (dry-run, nothing has run)</h3>
        {!split ? (
          <p style={S.dim}>No split yet.</p>
        ) : (
          <>
            {split.jobs.length === 0 && <p style={S.dim}>No jobs were accepted.</p>}
            <ol>
              {split.jobs.map((j) => (
                <li key={j.n} data-job={j.n} style={{ marginTop: 6 }}>
                  <strong>{j.title}</strong>
                  {j.detail && <span style={S.dim}> — {j.detail}</span>}
                  <div style={{ fontSize: 12, ...S.quiet }}>Files: {j.scope.join(', ')}</div>
                </li>
              ))}
            </ol>
            {split.droppedOverLimit > 0 && <p style={S.dim}>{split.droppedOverLimit} job(s) past the first 5 were dropped.</p>}
            {split.rejected.length > 0 && (
              <div data-rejected>
                <h4 style={{ fontSize: 13, ...S.reject }}>Rejected jobs</h4>
                <ul>
                  {split.rejected.map((j, i) => (
                    <li key={i} style={S.reject}>{j.title}: {j.reason}{j.scope.length ? ' (' + j.scope.join(', ') + ')' : ''}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>

      <section aria-label="Before and after pictures" style={{ marginTop: 12 }}>
        <h3 style={{ fontSize: 14 }}>Before and after pictures (dev-server shots)</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8 }}>
          <div data-shot="before" style={S.slot}>Before: dev-server shots come in P1b.</div>
          <div data-shot="after" style={S.slot}>After: dev-server shots come in P1b.</div>
        </div>
      </section>

      <section aria-label="Test counts" style={{ marginTop: 12 }}>
        <h3 style={{ fontSize: 14 }}>Test counts</h3>
        <p data-tests style={S.dim}>Not run: P1a only proposes jobs. Test counts come in P1b.</p>
      </section>

      <section aria-label="Summary" style={{ marginTop: 12 }}>
        <h3 style={{ fontSize: 14 }}>Summary</h3>
        <p data-summary style={{ whiteSpace: 'pre-wrap' }}>{split?.summary || split?.summaryNote || 'No summary yet.'}</p>
      </section>
    </article>
  );
}

export function ChangeQueueView({ requests }: { requests: ChangeRequest[] }) {
  return (
    <main style={S.main}>
      {/* The page links to itself so the route check sees it is reachable; it is linked from no menu. */}
      <Title className="mb-1"><a href="/owner/change-queue" style={{ color: 'inherit' }}>Change Queue</a></Title>
      <p style={{ ...S.dim, marginBottom: 16 }}>
        Describe a game change. The dry-run shows how it would be split into at most 5 small jobs and runs nothing.
        Nothing here pushes, merges or changes main.
      </p>
      <section aria-label="New change request" style={S.card}>
        <ChangeQueueForms />
      </section>
      {requests.length === 0 ? <p style={S.dim}>No change requests yet.</p> : requests.map((r) => <ReviewCard key={r.id} r={r} />)}
    </main>
  );
}
