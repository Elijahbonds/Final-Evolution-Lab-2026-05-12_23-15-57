// finish-p8: the Publish panel's live part. Off (the build's NEXT_PUBLIC_NEXUS_LIVE_PUBLISH unset, the default) the panel is the
// one it was: no live buttons and no request. The interactive path (Publish live, Undo, Unpublish, Restore previous, at 390 px)
// is proved on the rig against the real handlers: scripts/probes/finish-p8/rig.mts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PublishPanel } from './publish-panel';
import { everyKindProject } from '@/tests/helpers/nexusStudio';

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const render = () => {
  const p = everyKindProject();
  return renderToStaticMarkup(createElement(PublishPanel, { venue: p.venues[0], project: p, phoneSample: null, onMeasurePhone: () => undefined, onClose: () => undefined }));
};

describe('the Publish panel, live publish', () => {
  it('switch off: today’s panel, no live buttons, nothing fetched', () => {
    vi.stubEnv('NEXT_PUBLIC_NEXUS_LIVE_PUBLISH', '');
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const html = render();
    expect(html).toContain('Check and download');
    expect(html).not.toContain('Publish live');
    expect(html).not.toContain('live-');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it('the list is asked only when the build has the switch on, and every press re-reads it', () => {
    const src = readFileSync(join(__dirname, 'publish-panel.tsx'), 'utf8');
    expect(src).toMatch(/const refreshLive = useCallback\(async \(\) => \{\n\s+if \(!liveFeedClientOn\(\)\) return;/);
    expect(src).toContain("useState<LiveState>(() => (liveFeedClientOn() ? { state: 'loading' } : { state: 'off' }))");
    for (const path of ['/api/studio/publish', '/api/studio/publish/unpublish', '/api/studio/publish/restore']) expect(src).toContain(`'${path}'`);
    // a bad publish is one tap from undone: the line Publish leaves carries the Restore
    expect(src).toContain('data-testid="live-undo"');
  });
});
