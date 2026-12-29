// lane/homes-cities: the REAL Nexus editor page's app (components/nexus-studio/studio-app, what app/studio/page.tsx draws) on city-c2's rig. Built and driven by studio.mjs.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { setAgentRunHooksAllowed } from '@/lib/agentRunHooks';
import { NexusStudioApp } from '@/components/nexus-studio/studio-app';
setAgentRunHooksAllowed(true); setFeelUser(true); setFeelSession(null);
if (!new URLSearchParams(location.search).has('off')) setFeelOverride('homes.nexus', 1);
createRoot(document.getElementById('root')!).render(createElement(NexusStudioApp));
