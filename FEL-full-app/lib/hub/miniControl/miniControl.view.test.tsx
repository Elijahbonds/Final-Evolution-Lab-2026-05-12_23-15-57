import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MiniControlView } from '@/app/owner/agent-yard/mini-control/MiniControlView';
import { diskState, swapPrecheck } from './schema';
import { sampleSnapshot } from './samples';
import type { MiniControlResponse } from './types';

function resp(kind: 'normal' | 'below-floor'): MiniControlResponse {
  const snapshot = sampleSnapshot(kind);
  return { snapshot, reason: 'ok', diskState: diskState(snapshot.disk.freeMiB), ageSeconds: 4, stale: false, swapPrecheck: swapPrecheck(snapshot), servedAt: new Date().toISOString() };
}

describe('mini control view', () => {
  it('normal sample: kit title, sample banner, disk ok, disabled swap with the security review note', () => {
    const html = renderToStaticMarkup(createElement(MiniControlView, { data: resp('normal') }));
    expect(html).toContain('data-fel-title="page"');
    expect(html).toContain('Sample data:');
    expect(html).toContain('data-disk-state="ok"');
    expect(html).toContain('42.8 tokens/sec');
    expect(html).toMatch(/<button[^>]*disabled/);
    expect(html).toContain('Needs security review');
    expect(html).toContain('/api/owner/mini-control/screen');
  });

  it('below-floor sample: clear alert state', () => {
    const html = renderToStaticMarkup(createElement(MiniControlView, { data: resp('below-floor') }));
    expect(html).toContain('data-disk-state="below_heavy_floor"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('Below the heavy-job floor');
    expect(html).toContain('Heavy lock held');
  });

  it('no snapshot: says so instead of drawing empty gauges', () => {
    const html = renderToStaticMarkup(createElement(MiniControlView, { data: { snapshot: null, reason: 'no_snapshot', diskState: null, ageSeconds: null, stale: false, swapPrecheck: null, servedAt: new Date().toISOString() } }));
    expect(html).toContain('No Mini reading has arrived yet.');
  });
});
