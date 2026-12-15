import { NexusStudioApp } from '@/components/nexus-studio/studio-app';
import { isStudioModesEnabled } from '@/lib/flags';

export const dynamic = 'force-dynamic';

/** Nexus Studio: the venue editor, the AI builder (CELL), characters and scripts. Gated in ./layout.tsx. */
export default function StudioPage() {
  // finish-p10 (NEX-07): the mode panel only while STUDIO_MODES_ENABLED is on; off renders the very element it always did
  return isStudioModesEnabled() ? <NexusStudioApp modes /> : <NexusStudioApp />;
}
