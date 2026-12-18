// SANCTUARY-FINISH cards page (lane/sanctuary-finish): the two new doors' cards from the REAL components, for their pictures on a phone.
//   ?card=end    the Adventure's chapter end card (components/adventure/StoryEndCard.tsx) with "Visit the Sanctuary"
//   ?card=gate   the Coast's gate card (lib/sanctuary/CoastGateCard.tsx), as the Coast's page draws it while you stand at the sign
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { StoryEndCard } from '@/components/adventure/StoryEndCard';
import type { ChapterEnding } from '@/lib/babylon/adventure/story/progress';
import { CoastGateCard } from '@/lib/sanctuary/CoastGateCard';
import { coastGateUi } from '@/lib/sanctuary/coastGate';

const q = new URLSearchParams(window.location.search);
const ENDING = {
  chapterId: 'ch01', chapterNumber: 1, chapterTitle: 'The first world', placeholder: false, recap: 'You crossed the first world with your partner.',
  xp: 120, level: 3, spells: ['bolt.fire'], unlocked: ['fusion'], next: null, continued: { title: 'To be continued', text: 'The next chapter is on its way.' }, draft: false,
} as unknown as ChapterEnding;
const root = createRoot(document.getElementById('root')!);
if (q.get('card') === 'gate') {
  coastGateUi.set(true);
  root.render(createElement('div', { className: 'relative h-[100dvh] w-full overflow-hidden bg-[#3b6e8f] text-white' }, createElement(CoastGateCard, { show: true })));
} else {
  root.render(createElement('div', { className: 'relative h-[100dvh] w-full overflow-hidden' }, createElement(StoryEndCard, { ending: ENDING, exit: { href: '/play', label: 'Back to Play' }, onExplore: () => {} })));
}
(window as unknown as { __ready?: boolean }).__ready = true;
