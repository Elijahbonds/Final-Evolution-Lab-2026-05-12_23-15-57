import { NexusStudioApp } from '@/components/nexus-studio/studio-app';
import { isStudioModesEnabled } from '@/lib/flags';
import { p7ReadableProps } from '@/lib/ui/phase7/readableFloor';

export const dynamic = 'force-dynamic';

/** Nexus Studio: the venue editor, the AI builder (CELL), characters and scripts. Gated in ./layout.tsx. */
export default function StudioPage() {
  // finish-p10 (NEX-07): the mode panel only while STUDIO_MODES_ENABLED is on; off renders the very element it always did
  const rProps = p7ReadableProps('studio', '/studio');
  if (Object.keys(rProps).length > 0) {
    return <div {...rProps}>{isStudioModesEnabled() ? <NexusStudioApp modes /> : <NexusStudioApp />}</div>;
  }
  return isStudioModesEnabled() ? <NexusStudioApp modes /> : <NexusStudioApp />;
}
