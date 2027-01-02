import 'server-only';
import { createHash } from 'node:crypto';
import type { SplitProposal } from './types';

export function proposalHash(split: SplitProposal): string {
  return createHash('sha256').update(JSON.stringify(split)).digest('hex');
}
