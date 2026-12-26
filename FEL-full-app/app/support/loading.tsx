// The branded waiting screen for this part of the app (docs/QUALITY-PLAN.md Q10): the page's shape, never a blank.
// A loading.tsx makes Next stream the page, and a streamed page answers 200 before it can redirect or 404, so this file
// only sits above pages that do neither (tests/quality/page-states.test.ts holds that).
import { LoadingScreen } from '@/components/ui/fel/page-states';

export default function Loading() {
  return <LoadingScreen />;
}
