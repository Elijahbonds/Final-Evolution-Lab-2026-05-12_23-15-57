'use client';

// The pause screen's SKILLS line (quality pass 16), fetched only with advSkills.trees on (components/ui/when-on.tsx).
import { whenOn } from '@/components/ui/when-on';
import { skillTreesOn } from '@/lib/babylon/adventure/skills/switches';

export const SkillTreeEntry = whenOn<{ initialOpen?: boolean; forceOn?: boolean }>(skillTreesOn, () => import('./skill-tree').then((m) => m.SkillTreeEntry));
