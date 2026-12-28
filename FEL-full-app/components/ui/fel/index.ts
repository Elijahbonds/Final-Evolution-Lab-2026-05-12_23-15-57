// The premium kit (lane/premium-ui; docs/PLAN-UI-10PHASE.md). The living style page is /dev/ui.
export { HeroHeader } from './hero-header';
export { Title, PageHeader, TITLE_CLASS, type TitleKind } from './title';
export { StatRing, ringGeometry } from './stat-ring';
export { BigNumber, type Trend } from './big-number';
export { PrimaryCta } from './primary-cta';
export { MediaCard, StatCard, ListRow } from './cards';
export { SegmentedTabs, nextSegment, type Segment } from './segmented-tabs';
export { Chip, type ChipTone } from './chip';
export { EmptyState, EmptyNote } from './empty-state';
export { Skeleton, SkeletonGroup } from './skeleton';
export { PageEnter, enterDelay } from './page-enter';
// Client-only: ./page-states (LoadingScreen, ErrorScreen), the screens app/**/loading.tsx and error.tsx draw.
// Client-only helpers are imported from their own files: ./toast (felToast) and ./use-motion-attr (useMotionAttr).
