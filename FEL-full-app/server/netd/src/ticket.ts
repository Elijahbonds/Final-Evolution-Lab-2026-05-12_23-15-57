// fel-netd — the party ticket and the report slip (PARTY-CHAT lane, 2026-10-13).
//
// WHY A TICKET. netd has no database and no session cookie, so it cannot know who an account is or how old. The app can:
// GET /api/party/ticket reads the signed-in user and User.dobYear FROM THE DATABASE (lib/privacy/scanSaveGate.ts
// readDobYear; the STRICT verified-adult rule, lib/age/ageRules.ts) and signs what netd needs with PARTY_TICKET_SECRET,
// a secret both services hold. netd verifies the signature and the expiry and believes nothing else — a client cannot
// name itself an adult. NO VALID TICKET = TEEN RULES (presets and emotes only, no voice): a guest, an unknown age, an
// expired or forged ticket, and a netd with no secret configured all fail closed.
//
// WHY A SLIP. A report must name the reported ACCOUNT, but no client is ever told anyone's account id. So netd seals
// {reporter, reported, …} with AES-256-GCM under a key derived from the same secret and hands the sealed slip to the
// reporter, who can carry it to POST /api/party/report but cannot read or forge it.
//
// node:crypto only. The app imports this file in its server routes (never in a client bundle).
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export interface TicketClaims {
  v: 1;
  /** The account id, or null for a guest. Never sent to another client. */
  uid: string | null;
  /** A stable, opaque handle for this account (HMAC of the id): what a client may block by across parties. */
  pub: string;
  /** Display name, already cleaned by the app. */
  name: string;
  /** Verified 18+ by the STRICT rule, from the database. */
  adult: boolean;
  /** Expiry, ms since epoch. */
  exp: number;
}

/** A ticket lives long enough to cover a reload or a reconnect, and no longer. */
export const TICKET_TTL_MS = 10 * 60_000;

const b64u = (b: Buffer): string => b.toString('base64url');
const sign = (body: string, secret: string): string => b64u(createHmac('sha256', secret).update(body).digest());

/** The opaque handle for an account id. Same id + secret → same handle; it does not reveal the id. */
export function pubFor(uid: string, secret: string): string {
  return 'u' + sign(`pub:${uid}`, secret).slice(0, 15);
}

export function signTicket(claims: Omit<TicketClaims, 'v'>, secret: string): string {
  const body = b64u(Buffer.from(JSON.stringify({ v: 1, ...claims })));
  return `${body}.${sign(body, secret)}`;
}

/** The claims, or null for anything not signed by `secret`, expired, or malformed. Never throws. */
export function verifyTicket(token: unknown, secret: string | undefined, now: number): TicketClaims | null {
  if (!secret || typeof token !== 'string' || token.length > 2048) return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = Buffer.from(token.slice(dot + 1));
  const want = Buffer.from(sign(body, secret));
  if (sig.length !== want.length || !timingSafeEqual(sig, want)) return null;
  try {
    const c = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<TicketClaims>;
    if (c.v !== 1 || typeof c.exp !== 'number' || c.exp < now) return null;
    if (typeof c.pub !== 'string' || typeof c.name !== 'string' || typeof c.adult !== 'boolean') return null;
    if (c.uid !== null && typeof c.uid !== 'string') return null;
    return { v: 1, uid: c.uid ?? null, pub: c.pub, name: c.name, adult: c.adult === true, exp: c.exp };
  } catch {
    return null;
  }
}

// ── report slips ────────────────────────────────────────────────────────────────────────────────────────────────────

export interface ReportSlip {
  v: 1;
  reporterUid: string | null;
  reportedUid: string | null;
  /** The reported member's name as the party saw it. */
  reportedName: string;
  /** The party code (no content: messages are never stored, not even here). */
  code: string;
  reason: string;
  at: number;
}

const keyOf = (secret: string): Buffer => createHash('sha256').update(`party-report:${secret}`).digest();

export function sealSlip(slip: Omit<ReportSlip, 'v'>, secret: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', keyOf(secret), iv);
  const enc = Buffer.concat([c.update(JSON.stringify({ v: 1, ...slip }), 'utf8'), c.final()]);
  return b64u(Buffer.concat([iv, c.getAuthTag(), enc]));
}

/** The slip, or null if it was not sealed with `secret` (or was changed). Never throws. */
export function openSlip(sealed: unknown, secret: string | undefined): ReportSlip | null {
  if (!secret || typeof sealed !== 'string' || sealed.length > 4096) return null;
  try {
    const buf = Buffer.from(sealed, 'base64url');
    if (buf.length < 29) return null;
    const d = createDecipheriv('aes-256-gcm', keyOf(secret), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    const json = Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
    const s = JSON.parse(json) as ReportSlip;
    return s && s.v === 1 && typeof s.code === 'string' ? s : null;
  } catch {
    return null;
  }
}

// ── seat tickets (netd-redeploy, 2026-12-26; owner decision 2026-12-25: "signed seats") ─────────────────────────────────────────────
//
// WHY. A match room is `/?room=&peer=&mode=`: until now anyone who knew (or guessed) a room name could join it under any peer id,
// the host's `h…` included, and the first page in a room runs the game. A SEAT TICKET is netd's own word that "this page was given
// THIS seat in THIS room": the party's Start together, a pickup match, Watch and a made-game room each hand one out with the seat, and
// the match room checks it at the door (relay.ts seatDecision). It is signed with the SAME secret as the party ticket
// (PARTY_TICKET_SECRET; no new secret), under its own label, so a party ticket can never pass as a seat ticket or the other way round.
//
// WHAT IT CARRIES. The room, the peer id, an expiry. No account id, no name, no age: it rides the match room's URL (`&st=`), which a
// request log may keep, so it must say nothing about a person. assumption: the room's `mode` is not bound (each page names its own
// mode id on the URL today, and they are not all the party's ids).
export interface SeatClaims { v: 1; room: string; peer: string; exp: number }

/** How long a seat ticket opens the door for the FIRST time. The countdown is 5 s and a phone loads a 3D mode in well under a minute,
 *  but a party member who sat a game out may press Watch at any point in it (together.ts WATCH_MAX_MS, 30 min). NEW number: 30 min. */
export const SEAT_TTL_MS = 30 * 60_000;

const signSeatBody = (body: string, secret: string): string => sign(`seat:${body}`, secret);

export function signSeat(room: string, peer: string, exp: number, secret: string): string {
  const body = b64u(Buffer.from(JSON.stringify({ v: 1, room, peer, exp })));
  return `${body}.${signSeatBody(body, secret)}`;
}

/** The claims of a seat ticket signed by `secret`, or null (forged, malformed, a party ticket, no secret). EXPIRY IS NOT CHECKED HERE:
 *  the door decides (a peer the room already knows may come back on an expired ticket). Never throws. */
export function readSeat(token: unknown, secret: string | undefined): SeatClaims | null {
  if (!secret || typeof token !== 'string' || token.length > 1024) return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = Buffer.from(token.slice(dot + 1));
  const want = Buffer.from(signSeatBody(body, secret));
  if (sig.length !== want.length || !timingSafeEqual(sig, want)) return null;
  try {
    const c = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<SeatClaims>;
    if (c.v !== 1 || typeof c.room !== 'string' || typeof c.peer !== 'string' || typeof c.exp !== 'number') return null;
    return { v: 1, room: c.room, peer: c.peer, exp: c.exp };
  } catch {
    return null;
  }
}
