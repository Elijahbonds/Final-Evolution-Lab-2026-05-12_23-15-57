// QUALITY-PLAN Q3: the Marketplace and FEL Kitchens are on the app's system, not their own amber one, and their
// disclosure text is word for word what it was.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HUB_LOOK } from '@/lib/design/hubLook';
import { COLOR } from '@/lib/design/tokens';

const ROOT = join(__dirname, '..', '..');
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const HEX = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])/g;
const code = (s: string) => s.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l)).join('\n');

describe('the two hubs are on the system', () => {
  it('no colour is written by hand in the hub look or in either hub', () => {
    for (const f of ['lib/design/hubLook.ts', 'lib/babylon/marketplace/MarketplaceHub.tsx', 'lib/babylon/kitchens/KitchenHub.tsx']) {
      expect(code(read(f)).match(HEX) ?? [], f).toEqual([]);
    }
  });

  it('both hubs draw with HUB_LOOK and neither keeps a style sheet of its own', () => {
    for (const f of ['lib/babylon/marketplace/MarketplaceHub.tsx', 'lib/babylon/kitchens/KitchenHub.tsx']) {
      const s = read(f);
      expect(s, f).toContain("from '@/lib/design/hubLook'");
      expect(s, f).not.toMatch(/linear-gradient|Record<string, React\.CSSProperties> = \{/);
    }
  });

  it('the look is the tokens: the card text, the accent pill, the warning notice, 16 px legal text', () => {
    expect(HUB_LOOK.root.color).toBe(COLOR.text);
    expect(HUB_LOOK.btn.background).toBe('var(--fel-accent)');
    expect(HUB_LOOK.btn.color).toBe('var(--fel-accent-ink)');
    expect(String(HUB_LOOK.notice.border)).toContain(COLOR.gold);
    expect(HUB_LOOK.legal.fontSize).toBe(16);
    expect(HUB_LOOK.notice.fontSize).toBe(16);
    expect(HUB_LOOK.tab.minHeight).toBeGreaterThanOrEqual(44);
    expect(HUB_LOOK.btn.minHeight).toBeGreaterThanOrEqual(44);
  });

  it('the disclosures keep every word', () => {
    expect(read('lib/babylon/marketplace/MarketplaceHub.tsx')).toContain('PREVIEW — listings stay in this browser. BUY and the ✦ Cell tools are locked until wallet sync is live, so no Shards move and ownership does not transfer.');
    expect(read('lib/babylon/kitchens/KitchenHub.tsx')).toContain('NOT LIVE YET — checkout isn&apos;t connected, so SUBSCRIBE and shift bookings charge nothing and book nothing. Listings stay on this device.');
    expect(read('lib/babylon/kitchens/KitchenHub.tsx')).toContain('<div style={S.compliance}>{COMPLIANCE_NOTICE}</div>');
  });
});
