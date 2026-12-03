// PASSION-6-HARDEN B2: checkExactOrigin. The Origin must exactly equal the NEXTAUTH_URL origin; every other case is refused.
import { describe, expect, it } from 'vitest';
import { checkExactOrigin, originOf } from '@/lib/marketing/b2bDemoOrigin';

const env = { NEXTAUTH_URL: 'https://fel.example' };

describe('checkExactOrigin', () => {
  it('the exact origin is ok, whatever path or trailing slash NEXTAUTH_URL carries, and with an explicit port', () => {
    expect(checkExactOrigin('https://fel.example', env)).toBe('ok');
    expect(checkExactOrigin('https://fel.example', { NEXTAUTH_URL: 'https://fel.example/' })).toBe('ok');
    expect(checkExactOrigin('https://fel.example', { NEXTAUTH_URL: 'https://fel.example/some/path?x=1' })).toBe('ok');
    expect(checkExactOrigin('http://localhost:3000', { NEXTAUTH_URL: 'http://localhost:3000' })).toBe('ok');
  });
  it.each([undefined, '', '   ', 'not a url', 'ftp://fel.example', 'javascript:alert(1)'])('NEXTAUTH_URL=%j: fail closed, even with a matching-looking Origin', (v) => {
    const e = v === undefined ? {} : { NEXTAUTH_URL: v };
    expect(checkExactOrigin('https://fel.example', e)).toBe('no_site_url');
    expect(checkExactOrigin(null, e)).toBe('no_site_url');
  });
  it.each([null, '', '  '])('a missing Origin %j is refused', (o) => { expect(checkExactOrigin(o, env)).toBe('missing'); });
  it.each(['null', 'garbage', '//fel.example', 'https://', 'fel.example', 'file:///etc/passwd', 'https://fel.example/', 'https://fel.example/x',
    'https://user:pw@fel.example', 'HTTPS://FEL.EXAMPLE', 'https://fel.example:443'])('an Origin that is not an exact origin (%j) is refused', (o) => {
    expect(checkExactOrigin(o, env)).toBe('unparseable');
  });
  it.each(['http://fel.example', 'https://fel.example:8443', 'https://evil.example', 'https://fel.example.evil.example', 'https://sub.fel.example',
    'https://fel.example@evil.example', 'https://felexample', 'https://evil.example/https://fel.example'])('another scheme, host or port (%j) is a mismatch or unparseable, never ok', (o) => {
    expect(checkExactOrigin(o, env)).not.toBe('ok');
  });
  it('originOf only accepts http and https', () => {
    expect(originOf('https://a.test/x')).toBe('https://a.test');
    expect(originOf('data:text/html,hi')).toBeNull();
    expect(originOf('nope')).toBeNull();
  });
});
