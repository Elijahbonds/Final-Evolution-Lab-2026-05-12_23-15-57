/**
 * The side stories there are (quality pass 24), loaded: `lib/adventure/story/side/*.json` as typed objects. Static imports, so a
 * missing file fails the build. Both are DRAFTS that exercise the system (story/sideStories.ts): one mentor's, one rival's. Neither is
 * approved, and neither is offered while `advStory.sideStories` is 0.
 */

import mentorLamplight from '@/lib/adventure/story/side/mentor-lamplight.json';
import rivalEcho from '@/lib/adventure/story/side/rival-echo.json';
import type { ExtraEncounter } from './extraEncounters';
import type { SideStory } from './sideStories';

/** In the order they are offered when more than one waits at the same place. */
export const SIDE_STORIES: readonly SideStory[] = [mentorLamplight as unknown as SideStory, rivalEcho as unknown as SideStory];

export function sideStoryById(id: string, stories: readonly SideStory[] = SIDE_STORIES): SideStory | null { return stories.find((s) => s.id === id) ?? null; }

/** Every encounter the side stories bring (story/extraEncounters.ts lays them over the worlds that exist). */
export function sideEncounters(stories: readonly SideStory[] = SIDE_STORIES): ExtraEncounter[] { return stories.flatMap((s) => s.encounters ?? []); }
