// finish-p8: the browser's read of the live-publish switch, alone in its file so GameShell can ask it without bundling the
// publication code (liveFeed.ts is imported only when this says on). The literal name is what `next build` bakes in.

/** Is live publish on in this build (NEXT_PUBLIC_NEXUS_LIVE_PUBLISH: 1 / true / on / yes)? Default off. */
export function liveFeedClientOn(): boolean {
  const v = (typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_NEXUS_LIVE_PUBLISH ?? '' : '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
}
