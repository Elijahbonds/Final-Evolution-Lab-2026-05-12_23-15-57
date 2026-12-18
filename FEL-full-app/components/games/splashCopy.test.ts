// QA P1-18 (2026-09-27): the tennis splash read "CENTRE COURT"; the app writes US English everywhere else.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { stripComments } from '@/lib/testing/sourceScan';

const splash = stripComments(readFileSync(path.resolve(__dirname, 'boot-splash.tsx'), 'utf8'));

describe('the READY splash copy', () => {
  // LANG-PASS L7 (2026-12-17): one name per place, MODE_INFO's (lib/game-data.ts). Was "CENTER COURT".
  it('the tennis court is MODE_INFO\'s Venice Tennis Court, and the other venues say their MODE_INFO names', () => {
    expect(splash).toContain("tennis: { venue: 'tennis-court', sub: 'VENICE TENNIS COURT'");
    expect(splash).toContain("baseball: { venue: 'ballpark', sub: 'CATALINA BALLPARK'");
    expect(splash).toContain("soccer: { venue: 'fc-stadium', sub: 'COASTAL FC STADIUM'");
    expect(splash).toContain("velocitykart: { venue: 'skatepark', sub: 'SOVEREIGN CIRCUIT'");
    expect(splash).toContain("aeroaces: { venue: 'surf-break', sub: 'THE FLYWAY'");
  });
  it('no British "centre" in any venue line', () => {
    expect(splash).not.toMatch(/CENTRE|Centre/);
  });
});
