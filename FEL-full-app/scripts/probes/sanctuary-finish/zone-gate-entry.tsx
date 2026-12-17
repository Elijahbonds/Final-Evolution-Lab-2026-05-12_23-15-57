// SANCTUARY-FINISH zone page with the gate (lane/sanctuary-finish): the REAL Coast (scripts/probes/coast-islands/zone-entry.ts, its
// ?drive=<x>,<z>) and, over it, the Sanctuary's gate sign and card from the real component (lib/sanctuary/CoastGateCard.tsx), in one
// bundle so they share the store the Coast's mode feeds. For the gate's pictures only; the coast_zone row is measured on zone.html.
import '../coast-islands/zone-entry';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { CoastGateCard } from '@/lib/sanctuary/CoastGateCard';

createRoot(document.getElementById('root')!).render(createElement(CoastGateCard, { show: true }));
