/**
 * lib/reminders/webPush.ts — a web push message, built with Node's own crypto (owner, 2026-12-26, on reminders:
 * "Build to the edge, I apply at switch-on"; no package is added).
 *
 * Two standards, and nothing else:
 *   - RFC 8291, Message Encryption for Web Push ("aes128gcm"): the message is encrypted to the keys the person's
 *     browser gave when they said yes, so the push service that carries it (Apple, Google, Mozilla) cannot read it.
 *   - RFC 8292, VAPID: a short signed token that tells the push service the message is from FEL.
 * The test runs RFC 8291's own worked example (Appendix A) through encryptPush and expects its exact bytes.
 *
 * Server only (node:crypto). This file sends nothing: buildPushRequest returns the URL, headers and body, and the
 * caller (./send.ts) hands them to fetch. No key is ever logged or returned in an error.
 */
import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign as signData } from 'node:crypto';

export const b64url = (b: Buffer | Uint8Array): string => Buffer.from(b).toString('base64url');
export const fromB64url = (s: string): Buffer => Buffer.from(s, 'base64url');

/** What a browser gives when a person says yes to notifications. */
export interface PushTarget {
  endpoint: string;
  /** The browser's public key, base64url, 65 bytes uncompressed P-256. */
  p256dh: string;
  /** The browser's auth secret, base64url, 16 bytes. */
  auth: string;
}

/** FEL's key pair for VAPID. The private half is a secret (docs/SWITCH-ON-SESSION.md). */
export interface VapidKeys {
  /** base64url, 65 bytes uncompressed P-256. Public: the page uses it to subscribe. */
  publicKey: string;
  /** base64url, 32 bytes. Secret. */
  privateKey: string;
  /** "mailto:..." or an https URL the push service may contact. */
  subject: string;
}

const hmac = (key: Buffer, data: Buffer): Buffer => createHmac('sha256', key).update(data).digest();
/** HKDF (RFC 5869) with SHA-256, for outputs of 32 bytes or fewer: one block. */
function hkdf(salt: Buffer, ikm: Buffer, info: Buffer, length: number): Buffer {
  const prk = hmac(salt, ikm);
  return hmac(prk, Buffer.concat([info, Buffer.from([1])])).subarray(0, length);
}

/** The most plaintext one record carries: 4096 less the 86-byte header, the 16-byte tag and the padding byte. */
export const MAX_PUSH_BYTES = 3993;

/** Is this a browser key and auth secret of the right size? */
export function validTarget(t: Partial<PushTarget> | null | undefined): t is PushTarget {
  if (!t || typeof t.endpoint !== 'string' || typeof t.p256dh !== 'string' || typeof t.auth !== 'string') return false;
  try {
    const u = new URL(t.endpoint);
    if (u.protocol !== 'https:') return false;
  } catch { return false; }
  const key = fromB64url(t.p256dh);
  return key.length === 65 && key[0] === 4 && fromB64url(t.auth).length === 16;
}

/**
 * Encrypt `plaintext` to a browser (RFC 8291, one aes128gcm record). `salt` (16 bytes) and `senderPrivateKey`
 * (32 bytes) are random per message; they are parameters only so the RFC's worked example can be run as a test.
 */
export function encryptPush(
  plaintext: Buffer,
  target: Pick<PushTarget, 'p256dh' | 'auth'>,
  opts: { salt?: Buffer; senderPrivateKey?: Buffer } = {},
): Buffer {
  if (plaintext.length > MAX_PUSH_BYTES) throw new Error('push_too_long');
  const uaPublic = fromB64url(target.p256dh);
  const authSecret = fromB64url(target.auth);
  if (uaPublic.length !== 65 || authSecret.length !== 16) throw new Error('push_bad_target');
  const salt = opts.salt ?? randomBytes(16);
  if (salt.length !== 16) throw new Error('push_bad_salt');

  const ecdh = createECDH('prime256v1');
  if (opts.senderPrivateKey) ecdh.setPrivateKey(opts.senderPrivateKey); else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);

  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
  const ikm = hkdf(authSecret, shared, keyInfo, 32);
  const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);

  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  // 0x02: the last (and only) record.
  const body = Buffer.concat([cipher.update(Buffer.concat([plaintext, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);

  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header.writeUInt8(asPublic.length, 20);
  return Buffer.concat([header, asPublic, body]);
}

/** The push service's origin: what the token is addressed to. */
export function audienceOf(endpoint: string): string {
  return new URL(endpoint).origin;
}

/** The most a VAPID token may live (RFC 8292: no more than 24 hours). 12 hours here. */
export const VAPID_TTL_S = 12 * 60 * 60;

/** A P-256 private key at its full 32 bytes. Node hands one out without its leading zero bytes, so about one real key in 256 is a byte short. */
function scalar32(d: Buffer): Buffer {
  return d.length < 32 && d.length >= 28 ? Buffer.concat([Buffer.alloc(32 - d.length), d]) : d;
}

/** A VAPID token (RFC 8292): an ES256 JWT with aud, exp and sub. */
export function vapidToken(keys: VapidKeys, endpoint: string, nowMs: number): string {
  const pub = fromB64url(keys.publicKey);
  const priv = scalar32(fromB64url(keys.privateKey));
  if (pub.length !== 65 || pub[0] !== 4 || priv.length !== 32) throw new Error('vapid_bad_keys');
  if (!/^(mailto:.+@.+|https:\/\/.+)/.test(keys.subject)) throw new Error('vapid_bad_subject');
  const header = b64url(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64url(Buffer.from(JSON.stringify({ aud: audienceOf(endpoint), exp: Math.floor(nowMs / 1000) + VAPID_TTL_S, sub: keys.subject })));
  const key = createPrivateKey({
    format: 'jwk',
    key: { kty: 'EC', crv: 'P-256', d: b64url(priv), x: b64url(pub.subarray(1, 33)), y: b64url(pub.subarray(33, 65)) },
  });
  const signature = signData('sha256', Buffer.from(`${header}.${claims}`), { key, dsaEncoding: 'ieee-p1363' });
  return `${header}.${claims}.${b64url(signature)}`;
}

export interface PushRequest { url: string; method: 'POST'; headers: Record<string, string>; body: Buffer }

/** How long the push service may hold a reminder for a phone that is off: one hour. A late reminder is noise. */
export const PUSH_TTL_S = 60 * 60;

/** The whole request for one message to one browser. Sends nothing. */
export function buildPushRequest(target: PushTarget, payload: string, keys: VapidKeys, nowMs: number): PushRequest {
  if (!validTarget(target)) throw new Error('push_bad_target');
  const body = encryptPush(Buffer.from(payload, 'utf8'), target);
  return {
    url: target.endpoint,
    method: 'POST',
    headers: {
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(body.length),
      TTL: String(PUSH_TTL_S),
      Urgency: 'normal',
      Authorization: `vapid t=${vapidToken(keys, target.endpoint, nowMs)}, k=${keys.publicKey}`,
    },
    body,
  };
}
