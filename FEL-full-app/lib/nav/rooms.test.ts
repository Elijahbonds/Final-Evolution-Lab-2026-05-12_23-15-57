// QUALITY-PLAN Q12 + Q4 (owner, 2026-12-26): a room that is not open is on no menu, still opens by its address, and
// comes back by one line. One Store, with tabs. The top bar names Lab Credits and shows nothing else.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CLOSED_ROOMS, ROOMS, openOnly, roomFor, roomOpen } from './rooms';
import { DOORS, allDoorsFor, doorsFor } from './doors';
import { STORE_HOME, STORE_TABS, inStore, storeTabsFor } from './store';
import { DoorsRow } from '@/components/shell/doors-row';
import { StoreTabs } from '@/components/shop/store-tabs';

const ROOT = join(__dirname, '..', '..');
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8');

describe('the one list of rooms', () => {
  it('the rooms the owner named are closed', () => {
    for (const href of ['/press', '/shop', '/market', '/kitchens', '/squads', '/ladder']) expect(roomOpen(href), href).toBe(false);
    expect(CLOSED_ROOMS.length).toBeGreaterThanOrEqual(6);
  });
  it('a closed room says why it is closed and what opens it', () => {
    for (const r of CLOSED_ROOMS) { expect(r.says.length, r.href).toBeGreaterThan(5); expect(r.waitsOn.length, r.href).toBeGreaterThan(5); }
  });
  it('an address belongs to the longest room it sits under: the Shard Store is open inside the closed card shop', () => {
    expect(roomFor('/shop/shards')?.href).toBe('/shop/shards');
    expect(roomOpen('/shop/shards')).toBe(true);
    expect(roomOpen('/shop')).toBe(false);
    expect(roomOpen('/press/some-book?x=1')).toBe(false);
    expect(roomOpen('/pressroom')).toBe(true);          // not under /press
    expect(roomOpen('/play')).toBe(true);               // in no listed room
  });
  it('control: reopening is one line (a list with the room marked open lets its door through)', () => {
    const items = [{ href: '/market' }, { href: '/closet' }];
    expect(openOnly(items).map((i) => i.href)).toEqual(['/closet']);
    expect(ROOMS.filter((r) => r.href === '/market')).toHaveLength(1);   // one line to change
  });
  it('nothing is deleted: every closed room still has its page', () => {
    for (const r of CLOSED_ROOMS) expect(existsSync(join(ROOT, 'app', r.href.slice(1), 'page.tsx')), r.href).toBe(true);
  });
});

describe('a closed room is on no menu', () => {
  it('the doors under each tab leave the closed rooms out, and DOORS still holds them for the day they open', () => {
    // TEST CHANGED (owner, decision card 2026-12-26: "Yes, take all four off"): this held a list of three pinned doors
    // ('/press', '/squads', '/ladder') and let them through. There are no pins now: no room carries a pin field, and every
    // door shown is in an open room.
    expect(ROOMS.filter((r) => 'doorPinnedBy' in r || 'cardPinnedBy' in r).map((r) => r.href)).toEqual([]);
    for (const tab of ['play', 'train', 'profile'] as const) {
      for (const d of doorsFor(tab)) expect(roomOpen(d.href), `${tab} ${d.href}`).toBe(true);
      const html = renderToStaticMarkup(h(DoorsRow, { tab }));
      for (const r of CLOSED_ROOMS) expect(html, `${tab} ${r.href}`).not.toContain(`href="${r.href}"`);
    }
    expect(doorsFor('profile').map((d) => d.href)).not.toContain('/market');
    expect(allDoorsFor('profile').map((d) => d.href)).toContain('/market');
    expect(allDoorsFor('profile').length).toBeGreaterThan(doorsFor('profile').length);
  });
  it('the Train cards, the Learn list and the course page ask the list before they draw a closed room', () => {
    const train = read('app/train/page.tsx');
    expect(train).toMatch(/roomOpen\('\/kitchens'\) \? \[\{\s*href: '\/kitchens'/);
    expect(train).toContain("roomOpen('/groups') ? groupBookingOpen(");
    expect(read('components/learn/learn-home.tsx')).toContain("{roomOpen('/teach') && <ListRow href=\"/teach\"");
    expect(read('app/education/course/[id]/page.tsx')).toContain("{roomOpen('/teach') && <Link href=\"/teach\"");
  });
  it('no page or component outside a closed room links to it with a bare href (a new link must ask the list)', () => {
    // the known, reasoned exceptions; the list only shrinks
    const ALLOWED: Record<string, string> = {
      'app/coach/groups/page.tsx': "the coach's own tool links to the public page it manages",
      'app/account/bookings/page.tsx': 'what you already own: the audiobooks you bought',
      'components/group-booking/my-group-sessions.tsx': 'drawn only when the groups room is open (app/train/page.tsx)',
      'components/live-view.tsx': 'inside the /live room itself',
    };
    const { readdirSync, statSync } = require('node:fs') as typeof import('node:fs');
    const files: string[] = [];
    const walk = (d: string) => { for (const n of readdirSync(join(ROOT, d))) { const p = `${d}/${n}`; if (statSync(join(ROOT, p)).isDirectory()) walk(p); else if (/\.tsx$/.test(n) && !/\.test\./.test(n)) files.push(p); } };
    walk('app'); walk('components');
    const inside = (f: string, room: string) => f.startsWith(`app${room}/`) || f.startsWith(`components${room}/`) || f.startsWith(`components${room}-`);
    const bad: string[] = [];
    for (const f of files) {
      const s = read(f);
      for (const r of CLOSED_ROOMS) {
        if (inside(f, r.href) || ALLOWED[f]) continue;
        const re = new RegExp(`href=["'](${r.href}(?:/[^"']*)?)["']`, 'g');
        for (const m of s.matchAll(re)) {
          if (roomOpen(m[1])) continue;                       // an open room inside a closed one (the Shard Store)
          const line = s.slice(s.lastIndexOf('\n', m.index) + 1, s.indexOf('\n', m.index));
          if (!/roomOpen\(/.test(line)) bad.push(`${f}: ${line.trim().slice(0, 90)}`);
        }
      }
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(Object.keys(ALLOWED).length).toBeLessThanOrEqual(4);
  });
});

describe('one Store with tabs', () => {
  it('the Store is the Coin Store address, and every tab is a page that exists', () => {
    expect(STORE_HOME).toBe('/store');
    for (const t of STORE_TABS) expect(existsSync(join(ROOT, 'app', t.href.slice(1), 'page.tsx')), t.href).toBe(true);
    expect(inStore('/shop/shards')).toBe(true);
    expect(inStore('/closet')).toBe(false);
  });
  it('the tabs show the open shops only, plus the page you are on when you came by link', () => {
    const open = storeTabsFor('/store').map((t) => t.href);
    expect(open).toEqual(['/store', '/shop/shards', '/cards', '/wallet']);
    expect(storeTabsFor('/market').map((t) => t.href)).toContain('/market');
    const html = renderToStaticMarkup(h(StoreTabs, { current: '/store' }));
    expect(html).toContain('data-store-tabs');
    expect(html).toMatch(/aria-current="page"[^>]*data-store-tab="\/store"/);
    for (const r of CLOSED_ROOMS) expect(html, r.href).not.toContain(`href="${r.href}"`);
  });
  it('every shop page carries the tabs, and no shop page changed what it sells', () => {
    for (const [f, cur] of [['app/store/page.tsx', '/store'], ['app/shop/shards/page.tsx', '/shop/shards'], ['app/cards/page.tsx', '/cards'], ['app/shop/page.tsx', '/shop'],
      ['app/press/page.tsx', '/press'], ['app/market/page.tsx', '/market'], ['app/pro/page.tsx', '/pro'], ['app/wallet/page.tsx', '/wallet']] as const) {
      expect(read(f), f).toContain(`<StoreTabs current="${cur}" />`);
    }
    // layout only: the tab list and the tab component know no price, pack or currency
    for (const f of ['lib/nav/store.ts', 'components/shop/store-tabs.tsx']) expect(read(f), f).not.toMatch(/price|amount|PACK|checkout|stripe/i);
  });
});

describe('the top bar: Lab Credits only, named, only when held', () => {
  const chip = read('components/dual-wallet-chip.tsx');
  it('the chip draws one balance, by name, and nothing at zero', () => {
    expect(chip).toContain("const shown = state === 'ready' && held > 0;");
    expect(chip).toContain('{CURRENCY_NAME.lc}');
    expect(chip).toContain('{shown && (');
    expect(chip).not.toMatch(/<Coins |<Gem /);
    expect(chip).not.toContain('{coins.display}');
    expect(chip).not.toContain('{shards.display}');
  });
  it('the balances and the daily claim are untouched (layout only)', () => {
    expect(chip).toContain("fetch('/api/v1/wallet', { cache: 'no-store' })");
    expect(chip).toContain('void fireDailyFirstSession();');
    expect(chip).toContain('coins.set(');
    expect(chip).toContain('shards.set(');
  });
  it('with nothing held, the bar\'s Store link takes no room and is not a keyboard stop', () => {
    const rail = read('components/shell/status-rail.tsx');
    expect(rail).toContain('tabIndex={creditsShown ? undefined : -1}');
    expect(rail).toContain('<DualWalletChip onHeld={setCreditsShown} />');
    expect(rail).toContain('href={STORE_HOME}');
  });
});
