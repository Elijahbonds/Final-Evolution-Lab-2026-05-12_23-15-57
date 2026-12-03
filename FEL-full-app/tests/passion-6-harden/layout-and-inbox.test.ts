// PASSION-6-HARDEN F1 and F3.
// F1: the flag-off 404 of the demo page and route runs under the root layout; that layout reads no session, cookie, header or database of its
// own, so a 404 is a 404 before any read (tests/passion-6 pins the page and route side).
// F3: there is no inbox view of the lead message in this repo (CreatorInquiry is read by no page or component), and no file that imports the
// inquiry store may inject raw HTML. This fails the day an inbox view is added without escaping.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(__dirname, '../..');
const walk = (dir: string, out: string[] = []): string[] => {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out); else if (/\.(tsx?|jsx?)$/.test(name) && !/\.test\./.test(name)) out.push(p);
  }
  return out;
};

describe('F1: the root layout and the flag-off 404', () => {
  const src = readFileSync(join(root, 'app/layout.tsx'), 'utf8');
  it('is dynamic and reads no session, cookie, header or database', () => {
    expect(src).toMatch(/export const dynamic = 'force-dynamic'/);
    expect(src).not.toMatch(/next-auth|next\/headers|@\/lib\/db|@\/lib\/auth|getServerSession|prisma|cookies\(|headers\(/);
  });
  it('the demo page and route check the switch before any other read', () => {
    const page = readFileSync(join(root, 'app/work-with-us/demo/page.tsx'), 'utf8');
    const route = readFileSync(join(root, 'app/api/marketing/b2b-demo/route.ts'), 'utf8');
    expect(page.indexOf('notFound()')).toBeGreaterThan(-1);
    expect(page.indexOf('isB2bMirrorDemoEnabled')).toBeLessThan(page.indexOf('getServerSession('));
    expect(route.indexOf('isB2bMirrorDemoEnabled()')).toBeLessThan(route.indexOf('checkExactOrigin('));
  });
});

describe('F3: no inbox view injects raw HTML', () => {
  const files = [...walk(join(root, 'app')), ...walk(join(root, 'components'))];
  const readers = files.filter((f) => /creator\/inquiryStore|CreatorInquiry/.test(readFileSync(f, 'utf8')));
  it('no file under app/ or components/ that reads the inquiry store or CreatorInquiry uses dangerouslySetInnerHTML or innerHTML', () => {
    for (const f of readers) expect(readFileSync(f, 'utf8'), f).not.toMatch(/dangerouslySetInnerHTML|\.innerHTML\s*=/);
  });
  it('the lead message is never rendered by the demo route or form as HTML (JSON in, JSON out)', () => {
    const route = readFileSync(join(root, 'app/api/marketing/b2b-demo/route.ts'), 'utf8');
    const form = readFileSync(join(root, 'components/marketing/b2b-demo-form.tsx'), 'utf8');
    expect(route).not.toMatch(/dangerouslySetInnerHTML|text\/html/);
    expect(form).not.toMatch(/dangerouslySetInnerHTML|\.innerHTML/);
  });
});
