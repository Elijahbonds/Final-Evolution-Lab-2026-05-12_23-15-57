// GROUP-SESSIONS (2026-12-26): the dev harness (app/dev/group-session/harness.tsx) on the a11y rig, for pictures.
// The scene is the harness's own query after the hash: #view=coach&at=95&freeze=1. Built by ./shots.mts.
import { createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { GroupSessionHarness, type HarnessQuery } from '@/app/dev/group-session/harness';

try {
  const q = Object.fromEntries(new URLSearchParams(location.hash.slice(1))) as HarnessQuery;
  createRoot(document.getElementById('root')!).render(h(GroupSessionHarness, { q }));
} catch (e) { document.body.dataset.a11yError = String((e as Error)?.stack ?? e); }
