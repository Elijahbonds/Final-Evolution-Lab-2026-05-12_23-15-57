'use client';
// For a server component: draws `on` while ui.oneFace is 1, else `off` (what the screen drew before).
import type { ReactNode } from 'react';
import { useOneFace } from '@/lib/people/useOneFace';

export function OneFaceSwitch({ on, off }: { on: ReactNode; off: ReactNode }) { return <>{useOneFace() ? on : off}</>; }
