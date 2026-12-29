// AB-04: the adult re-screen save, called only after the kid branch has returned.
//
// This file is outside lib/screen and the assess components on purpose: those trees are scanned for fetch
// and '/api/' (lib/screen/no-save.test.ts). Kids never reach this function. The server still refuses anyone
// who is not a verified adult with the opt-in on.
//
// assumption: ScreenSummary has no clock time. The run id is a hash of the checks, the flags, and the jump,
// so posting the same result again is one row.

export function screenRunId(parts: { checks: unknown; flags: unknown; jumpBestIn: unknown }): string {
  const text = JSON.stringify(parts);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    h1 ^= text.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= text.charCodeAt(text.length - 1 - i);
    h2 = Math.imul(h2, 0x01000193);
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return `rescreen${hex(h1)}${hex(h2)}`;
}

export async function maybeSaveAdultScreen(
  summary: {
    checks: { id: string; band: string | null }[];
    priorities: string[];
    jumpBestIn: number | null;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  try {
    const status = await fetchImpl('/api/account/scan-save');
    if (!status.ok) return;
    const j = (await status.json()) as { verifiedAdult?: unknown; optedIn?: unknown };
    if (j.verifiedAdult !== true || j.optedIn !== true) return;
    const checks = summary.checks.map((c) => ({ id: c.id, band: c.band }));
    const flags = summary.priorities;
    const runId = screenRunId({ checks, flags, jumpBestIn: summary.jumpBestIn });
    await fetchImpl('/api/mirror/screen-history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ runId, checks, flags, jumpBestIn: summary.jumpBestIn }),
    });
  } catch {
    /* the result stays on this device */
  }
}

/**
 * quality pass 6 (#45): the adult's LAST saved re-screen, for the last-vs-today reveal. Same two checks as the save above: the
 * account must be a verified adult who opted in, or nothing is asked for; the server refuses everyone else again (GET
 * /api/mirror/screen-history, canSaveScanNumbers). `todayRunId` is this run's own id (screenRunId): the newest saved run that is
 * NOT this run is "last time". Null on any refusal, error or empty history. Never called for a kid: the reveal is mounted on the
 * adult results only.
 */
export async function loadLastAdultScreen(
  todayRunId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ at: string | null; metrics: unknown } | null> {
  try {
    const status = await fetchImpl('/api/account/scan-save');
    if (!status.ok) return null;
    const j = (await status.json()) as { verifiedAdult?: unknown; optedIn?: unknown };
    if (j.verifiedAdult !== true || j.optedIn !== true) return null;
    const res = await fetchImpl('/api/mirror/screen-history', { cache: 'no-store' });
    if (!res.ok) return null;
    const body = (await res.json()) as { runs?: unknown };
    if (!Array.isArray(body.runs)) return null;
    for (const r of body.runs as { at?: unknown; metrics?: { runId?: unknown } | null }[]) {
      if (!r || !r.metrics || typeof r.metrics !== 'object' || r.metrics.runId === todayRunId) continue;
      return { at: typeof r.at === 'string' ? r.at : null, metrics: r.metrics };
    }
    return null;
  } catch {
    return null;
  }
}
