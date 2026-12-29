import { createDecipheriv, createECDH, createHmac, createPublicKey, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  MAX_PUSH_BYTES, PUSH_TTL_S, VAPID_TTL_S, audienceOf, b64url, buildPushRequest, encryptPush, fromB64url, validTarget,
  vapidToken, type PushTarget, type VapidKeys,
} from './webPush';

// RFC 8291, Appendix A: the standard's own worked example.
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  message: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

/** What a browser does with a message: the other half of RFC 8291, written apart from the code under test. */
function decryptAsBrowser(message: Buffer, uaPrivate: Buffer, auth: Buffer): string {
  const salt = message.subarray(0, 16);
  const idLen = message.readUInt8(20);
  const asPublic = message.subarray(21, 21 + idLen);
  const body = message.subarray(21 + idLen);
  const ua = createECDH('prime256v1');
  ua.setPrivateKey(uaPrivate);
  const shared = ua.computeSecret(asPublic);
  const h = (k: Buffer, d: Buffer) => createHmac('sha256', k).update(d).digest();
  const hk = (s: Buffer, ikm: Buffer, info: Buffer, n: number) => h(h(s, ikm), Buffer.concat([info, Buffer.from([1])])).subarray(0, n);
  const ikm = hk(auth, shared, Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), asPublic]), 32);
  const cek = hk(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hk(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const d = createDecipheriv('aes-128-gcm', cek, nonce);
  d.setAuthTag(body.subarray(body.length - 16));
  const out = Buffer.concat([d.update(body.subarray(0, body.length - 16)), d.final()]);
  expect(out[out.length - 1]).toBe(2);
  return out.subarray(0, out.length - 1).toString('utf8');
}

function browser(): { target: PushTarget; priv: Buffer } {
  const ua = createECDH('prime256v1');
  ua.generateKeys();
  return { target: { endpoint: 'https://push.example.net/send/abc', p256dh: b64url(ua.getPublicKey()), auth: b64url(Buffer.alloc(16, 7)) }, priv: ua.getPrivateKey() };
}
function vapid(): VapidKeys {
  const k = createECDH('prime256v1');
  k.generateKeys();
  return { publicKey: b64url(k.getPublicKey()), privateKey: b64url(k.getPrivateKey()), subject: 'mailto:someone@example.com' };
}

describe('web push encryption (RFC 8291)', () => {
  it('reproduces the standard\'s worked example, byte for byte', () => {
    const out = encryptPush(Buffer.from(RFC.plaintext), { p256dh: RFC.uaPublic, auth: RFC.auth }, { salt: fromB64url(RFC.salt), senderPrivateKey: fromB64url(RFC.asPrivate) });
    expect(b64url(out)).toBe(RFC.message);
  });
  it('the standard\'s example decrypts with the browser\'s key (the test\'s own decrypter is sound)', () => {
    expect(decryptAsBrowser(fromB64url(RFC.message), fromB64url(RFC.uaPrivate), fromB64url(RFC.auth))).toBe(RFC.plaintext);
  });
  it('a message to a fresh browser key decrypts there, and differs every time', () => {
    const b = browser();
    const one = encryptPush(Buffer.from('Your session is ready.'), b.target);
    const two = encryptPush(Buffer.from('Your session is ready.'), b.target);
    expect(decryptAsBrowser(one, b.priv, fromB64url(b.target.auth))).toBe('Your session is ready.');
    expect(one.equals(two)).toBe(false);
    expect(one.toString('latin1')).not.toContain('session');
  });
  it('another browser cannot read it', () => {
    const a = browser(), other = browser();
    const msg = encryptPush(Buffer.from('hello'), a.target);
    expect(() => decryptAsBrowser(msg, other.priv, fromB64url(a.target.auth))).toThrow();
  });
  it('refuses a message that is too long, and a bad key, secret or salt', () => {
    const b = browser();
    expect(() => encryptPush(Buffer.alloc(MAX_PUSH_BYTES + 1), b.target)).toThrow('push_too_long');
    expect(encryptPush(Buffer.alloc(MAX_PUSH_BYTES), b.target).length).toBeLessThanOrEqual(4096);
    expect(() => encryptPush(Buffer.from('x'), { p256dh: 'AAAA', auth: b.target.auth })).toThrow('push_bad_target');
    expect(() => encryptPush(Buffer.from('x'), { p256dh: b.target.p256dh, auth: 'AAAA' })).toThrow('push_bad_target');
    expect(() => encryptPush(Buffer.from('x'), b.target, { salt: Buffer.alloc(8) })).toThrow('push_bad_salt');
  });
});

describe('the VAPID token (RFC 8292)', () => {
  const NOW = Date.UTC(2026, 11, 27, 12, 0, 0);
  it('is an ES256 token the public key verifies, addressed to the push service, good for 12 hours', () => {
    const keys = vapid();
    const t = vapidToken(keys, 'https://fcm.googleapis.com/fcm/send/xyz', NOW);
    const [h, c, s] = t.split('.');
    expect(JSON.parse(fromB64url(h).toString())).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(JSON.parse(fromB64url(c).toString())).toEqual({ aud: 'https://fcm.googleapis.com', exp: NOW / 1000 + VAPID_TTL_S, sub: 'mailto:someone@example.com' });
    expect(VAPID_TTL_S).toBeLessThanOrEqual(24 * 60 * 60);
    const pub = fromB64url(keys.publicKey);
    const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64url(pub.subarray(1, 33)), y: b64url(pub.subarray(33, 65)) } });
    expect(fromB64url(s).length).toBe(64);
    expect(verify('sha256', Buffer.from(`${h}.${c}`), { key, dsaEncoding: 'ieee-p1363' }, fromB64url(s))).toBe(true);
    expect(verify('sha256', Buffer.from(`${h}.${c}x`), { key, dsaEncoding: 'ieee-p1363' }, fromB64url(s))).toBe(false);
  });
  it('takes a private key that came out short: Node drops leading zero bytes, one key in 256', () => {
    const k = createECDH('prime256v1');
    k.setPrivateKey(Buffer.concat([Buffer.alloc(2), Buffer.alloc(30, 7)]));
    const short = Buffer.alloc(30, 7);
    const t = vapidToken({ publicKey: b64url(k.getPublicKey()), privateKey: b64url(short), subject: 'mailto:someone@example.com' }, 'https://push.example.net/a', NOW);
    const [h, c, s] = t.split('.');
    const pub = k.getPublicKey();
    const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64url(pub.subarray(1, 33)), y: b64url(pub.subarray(33, 65)) } });
    expect(verify('sha256', Buffer.from(`${h}.${c}`), { key, dsaEncoding: 'ieee-p1363' }, fromB64url(s))).toBe(true);
  });
  it('another key does not verify it', () => {
    const t = vapidToken(vapid(), 'https://push.example.net/a', NOW);
    const [h, c, s] = t.split('.');
    const pub = fromB64url(vapid().publicKey);
    const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64url(pub.subarray(1, 33)), y: b64url(pub.subarray(33, 65)) } });
    expect(verify('sha256', Buffer.from(`${h}.${c}`), { key, dsaEncoding: 'ieee-p1363' }, fromB64url(s))).toBe(false);
  });
  it('refuses bad keys and a subject that is not a mailto or https address, without echoing the key', () => {
    const keys = vapid();
    expect(() => vapidToken({ ...keys, privateKey: 'AAAA' }, 'https://p.example/a', NOW)).toThrow('vapid_bad_keys');
    expect(() => vapidToken({ ...keys, publicKey: 'AAAA' }, 'https://p.example/a', NOW)).toThrow('vapid_bad_keys');
    expect(() => vapidToken({ ...keys, subject: 'nobody' }, 'https://p.example/a', NOW)).toThrow('vapid_bad_subject');
    try { vapidToken({ ...keys, subject: 'nobody' }, 'https://p.example/a', NOW); } catch (e) { expect(String(e)).not.toContain(keys.privateKey); }
  });
  it('the audience is the origin only', () => {
    expect(audienceOf('https://web.push.apple.com/QGX/abc?x=1')).toBe('https://web.push.apple.com');
  });
});

describe('the push request', () => {
  it('carries the encrypted body, the encoding, a one-hour life and the VAPID header, and the words are not readable in it', () => {
    const b = browser(), keys = vapid();
    const r = buildPushRequest(b.target, JSON.stringify({ title: 'FEL', body: 'Your session is ready.' }), keys, Date.now());
    expect(r.url).toBe(b.target.endpoint);
    expect(r.method).toBe('POST');
    expect(r.headers['Content-Encoding']).toBe('aes128gcm');
    expect(r.headers.TTL).toBe(String(PUSH_TTL_S));
    expect(r.headers.Authorization).toMatch(new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${keys.publicKey}$`));
    expect(JSON.stringify(r.headers)).not.toContain(keys.privateKey);
    expect(r.body.toString('latin1')).not.toContain('session');
    expect(JSON.parse(decryptAsBrowser(r.body, b.priv, fromB64url(b.target.auth)))).toEqual({ title: 'FEL', body: 'Your session is ready.' });
  });
  it('a target must be an https address with a real key and secret', () => {
    const b = browser();
    expect(validTarget(b.target)).toBe(true);
    for (const bad of [null, {}, { ...b.target, endpoint: 'http://push.example.net/a' }, { ...b.target, endpoint: 'not a url' }, { ...b.target, p256dh: 'AAAA' }, { ...b.target, auth: 'AAAA' }, { ...b.target, auth: 5 }]) {
      expect(validTarget(bad as never)).toBe(false);
    }
    expect(() => buildPushRequest({ ...b.target, endpoint: 'http://x.example/a' }, 'x', vapid(), 0)).toThrow('push_bad_target');
  });
});
