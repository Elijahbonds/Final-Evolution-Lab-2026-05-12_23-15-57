// hero-closet: models-q's 1v1 page, plus the Closet's dressing of the finished body, so ./shots.mts can put many looks on one frozen body.
import { dressHeroOne } from '@/lib/babylon/core/heroOneDress';
import { heroOneFor } from '@/lib/babylon/core/heroOneWho';
import { identityFrom } from '@/lib/babylon/core/playerIdentity';
(window as unknown as Record<string, unknown>).__HC = { dressHeroOne, heroOneFor, identityFrom };
import '../models-q/entry';
