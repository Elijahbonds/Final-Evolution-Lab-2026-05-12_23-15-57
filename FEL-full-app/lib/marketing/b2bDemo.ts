// lib/marketing/b2bDemo.ts — PASSION-6 (BUILD-TICKETS.md, FE PM 2026-12-02): the B2B Mirror demo request, behind
// B2B_MIRROR_DEMO_ENABLED (lib/flags.ts isB2bMirrorDemoEnabled, default OFF). The pure half: the form's rules, its copy and the
// lead record. The page is app/work-with-us/demo/page.tsx, the form components/marketing/b2b-demo-form.tsx, the intake
// app/api/marketing/b2b-demo/route.ts.
//
// NOT AN INCOME WEBINAR, NOT A SALES FUNNEL. A short, free, in-house request: who you are, what kind of program, and (if you opt
// in) a link to the free movement check to try yourself. Nothing is sold, booked or priced here, there is no paid CRM and no email
// blast: the answer is confirm-only, in the page.
//
// WHERE A LEAD LIVES. In the EXISTING "Work with us" table (CreatorInquiry, raw SQL, prisma/pending/2026-10-13-creator-inquiry.sql),
// saved by the existing lib/creator/inquiryStore.ts saveInquiry with `source: 'b2b-demo'`, so it keeps that table's whole privacy
// story: no IP and no IP hash, 365-day retention, deleted by the existing daily retention job. No new table, no migration. The
// organisation type, the youngest-participant band and the opt-in are written into the row's `deliverables` line (a person reads
// it, nothing parses it). Until the existing table is applied, a request is NOT stored and the answer is an honest 503.
//
// WHO (the same fail-closed bands as the other welcome pages):
//   · The person sending is an adult. A required "I am 18 or older" box, checked again on the server. A signed-in account that is
//     not a verified adult (13–17, 13 and under, no user id) is refused and sees no form; one with no birth year goes to the age
//     step; a signed-out browser carrying an age-block cookie is refused too.
//   · The program is 13 and up. "Some participants are under 13" is rejected in the form and on the server.
//   · School, youth organisation, or any program with 13–17 participants: YOUTH RULES. Store, booking and live 1:1 stay off for
//     minors. There is no field, anywhere here, that could switch any of them on; the lead row says so.
//
// Mirror wording: "postural assessment" for movement education, a free movement check, not a medical exam. Physical therapists get
// movement-education and assessment language only.
//
// Pure, client-safe (the types and constants); the one server function takes its database, limiter and viewer as arguments.
import { z } from 'zod';
import { ageScreenOutcome } from '@/lib/privacy/ageScreen';
import type { RateLimitResult } from '@/lib/rate-limit';
import type { InquiryRecord, SaveInquiryResult } from '@/lib/creator/inquiryStore';

/** The demo page, as link data (lib/nav/reachability.test.ts reads `{ href: '…' }`). */
export const B2B_DEMO_LINK = { href: '/work-with-us/demo' } as const;
export const B2B_DEMO_API = '/api/marketing/b2b-demo';
/** The existing free movement check (lib/screen/routes.ts ASSESS_PATH); it runs its own age handling. */
export const B2B_DEMO_MIRROR_HREF = '/play/mirror/assess';
export const B2B_DEMO_SOURCE = 'b2b-demo';

export const ORG_TYPES = [
  { value: 'gym', label: 'Gym or training facility' },
  { value: 'coach', label: 'Independent coach' },
  { value: 'team', label: 'Team or club' },
  { value: 'brand', label: 'Brand' },
  { value: 'physical_therapist', label: 'Physical therapist' },
  { value: 'school', label: 'School' },
  { value: 'youth_org', label: 'Youth organization' },
] as const;
export type OrgType = (typeof ORG_TYPES)[number]['value'];

export const YOUNGEST = [
  { value: 'adults', label: 'Everyone is 18 or older' },
  { value: '13-17', label: 'Some participants are 13 to 17' },
  { value: 'under-13', label: 'Some participants are under 13' },
] as const;
export type Youngest = (typeof YOUNGEST)[number]['value'];

const label = <T extends readonly { value: string; label: string }[]>(list: T, v: string) => list.find((x) => x.value === v)?.label ?? v;

/** Youth rules apply to a school, a youth organisation, and any program with 13–17 participants. */
export function youthRules(orgType: string, youngest: string): boolean {
  return orgType === 'school' || orgType === 'youth_org' || youngest === '13-17';
}

export const B2B_DEMO_COPY = {
  entryHeading: 'Request a Mirror demo',
  entryBody: 'A short, free demo of our postural assessment for gyms, independent coaches, teams, brands, physical therapists and schools. It is movement education, not a medical exam. Programs for ages 13 and up only.',
  entryCta: 'Ask for a demo',
  heading: 'Request a Mirror demo',
  lede: 'Tell us about your program. We reply from a real inbox. There is no automatic reply and nothing to buy.',
  therapistNote: 'Physical therapists and movement professionals: the demo is movement education and assessment only.',
  youthNote: 'For people under 18, store, booking and live 1:1 are always off. A demo for a school or youth group is run by an adult.',
  under13: 'We can only work with programs for ages 13 and up. A program that includes children under 13 is not a fit for this demo.',
  adultLabel: 'I am 18 or older and I run or represent this program.',
  mirrorLabel: 'After I send this, show me the free movement check to try myself (adults 18 and older).',
  consentLabel: 'I agree that Final Evolution Lab may store these details to reply to this request.',
  retention: 'We store your name, email and message to reply to you, and delete them after 12 months.',
  send: 'Send request',
  done: 'Thanks. We read every request and reply from a real inbox. There is no automatic reply.',
  doneYouth: 'Because your program includes people under 18, store, booking and live 1:1 stay off for them.',
  mirrorTry: 'Try the free movement check',
  mirrorNote: 'This is a postural assessment for movement education, not a medical exam. Adults 18 and older.',
  adultsOnly: 'This request form is for adults who run a program. It is not available on this account.',
  unavailable: 'Demo requests are unavailable right now. Please try again later.',
  tooMany: 'Too many requests. Try again later.',
} as const;

const NO_CONTROL = /^[^\u0000-\u001f\u007f]*$/;
const line = (max: number) => z.string().trim().max(max).regex(NO_CONTROL, 'Remove the special characters.');
const body = (max: number) => z.string().trim().max(max);

export const leadSchema = z.object({
  orgName: line(120).min(1, 'Organization name is required.'),
  orgType: z.enum(ORG_TYPES.map((o) => o.value) as [OrgType, ...OrgType[]], { errorMap: () => ({ message: 'Choose an organization type.' }) }),
  contactName: line(120).min(1, 'Contact name is required.'),
  email: line(200).toLowerCase().email('Enter a valid email.'),
  youngest: z.enum(YOUNGEST.map((y) => y.value) as [Youngest, ...Youngest[]], { errorMap: () => ({ message: 'Choose who takes part.' }) })
    .refine((v) => v !== 'under-13', { message: B2B_DEMO_COPY.under13 }),
  demoTiming: line(200).default(''),
  message: body(2000).default(''),
  runMirror: z.boolean().default(false),
  adultContact: z.literal(true, { errorMap: () => ({ message: 'This request is for adults (18 and older).' }) }),
  consent: z.literal(true, { errorMap: () => ({ message: 'Consent is required.' }) }),
  website: z.string().optional(),
});
export type LeadInput = z.input<typeof leadSchema>;
export type Lead = z.output<typeof leadSchema>;

/** The existing inquiry row for one lead (no new column). `deliverables` is the line a person reads. */
export function leadRecord(l: Lead): InquiryRecord {
  const youth = youthRules(l.orgType, l.youngest);
  const deliverables = [
    'Mirror demo request.',
    `Org type: ${label(ORG_TYPES, l.orgType)}.`,
    `Participants: ${label(YOUNGEST, l.youngest)}.`,
    `Wants to try the free movement check: ${l.runMirror ? 'yes' : 'no'}.`,
    ...(youth ? ['Youth rules: store, booking and live 1:1 stay off for people under 18.'] : []),
  ].join(' ');
  return {
    brand: l.orgName, contactName: l.contactName, email: l.email, budgetRange: 'not-sure', dates: l.demoTiming,
    deliverables, message: l.message, profileSlug: null, source: B2B_DEMO_SOURCE,
  };
}

/** Who is asking, decided on the server: a verified adult, a signed-out visitor, or someone who is refused. */
export type ViewerBand = 'adult' | 'anon' | 'minor' | 'age_required' | 'no_user' | 'flagged';

/** Fails closed: a clean birth year over 18 is 'adult'; 13 and under or 13–17 is 'minor'; anything unreadable is 'age_required'. */
export function bandForDobYear(dobYear: number | null | undefined, now: Date = new Date()): ViewerBand {
  const o = ageScreenOutcome(dobYear, now);
  if (o === 'adult') return 'adult';
  if (o === 'invalid') return 'age_required';
  return 'minor';
}

export const B2B_LIMIT_ALL = 40;
export const B2B_LIMIT_EMAIL = 3;
/** PASSION-6-HARDEN B1: requests per trusted client address in the window. In memory only; the address is never saved. */
export const B2B_LIMIT_CLIENT = 10;
export const B2B_LIMIT_WINDOW_MS = 10 * 60_000;
export const B2B_MAX_BODY_CHARS = 20_000;

export interface B2bResponse { status: 201 | 400 | 403 | 429 | 500 | 503; body: Record<string, unknown>; headers?: Record<string, string> }
export interface SubmitB2bDeps {
  save: (record: InquiryRecord) => Promise<SaveInquiryResult>;
  viewer: () => Promise<ViewerBand>;
  limit: (key: string, limit: number, windowMs: number) => RateLimitResult;
  /**
   * PASSION-6-HARDEN B1: the address the TRUSTED proxy recorded (lib/rate-limits/clientIp.ts trustedClientIp), or null/absent when
   * TRUSTED_PROXY_HOPS is not set or the list is not from our chain. Only ever a limiter key, in memory; never on the row.
   */
  clientIp?: string | null;
}

/**
 * One request. Order: per-client limit (429, only with a trusted address) → global limit (429) → honeypot (a filled `website` gets a 201 and is dropped) → who is asking (403) → validate
 * (400) → per-email limit (429) → save (201 / 503 / 500). The per-client bucket, the one shared bucket and one per email are in
 * memory only. The trusted address (never the client's own X-Forwarded-For claim) is a bucket key and nothing else: it is not in
 * the lead record, the response or a log. The per-client check runs first so one caller cannot use up the shared allowance.
 */
export async function submitB2bDemo(raw: unknown, deps: SubmitB2bDeps): Promise<B2bResponse> {
  const tooMany = (r: RateLimitResult): B2bResponse => ({ status: 429, body: { error: B2B_DEMO_COPY.tooMany }, headers: { 'Retry-After': String(r.retryAfterSec) } });
  if (deps.clientIp) {
    const mine = deps.limit(`b2b-demo:client:${deps.clientIp}`, B2B_LIMIT_CLIENT, B2B_LIMIT_WINDOW_MS);
    if (!mine.ok) return tooMany(mine);
  }
  const all = deps.limit('b2b-demo:all', B2B_LIMIT_ALL, B2B_LIMIT_WINDOW_MS);
  if (!all.ok) return tooMany(all);

  const obj = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  if (typeof obj.website === 'string' && obj.website.trim() !== '') return { status: 201, body: { ok: true } };

  const band = await deps.viewer();
  if (band === 'age_required') return { status: 403, body: { error: 'age_required' } };
  if (band === 'minor' || band === 'no_user' || band === 'flagged') return { status: 403, body: { error: 'adults_only', message: B2B_DEMO_COPY.adultsOnly } };

  const parsed = leadSchema.safeParse(obj);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Check the highlighted fields.', issues: parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })) } };
  }
  const lead = parsed.data;
  const each = deps.limit(`b2b-demo:email:${lead.email}`, B2B_LIMIT_EMAIL, B2B_LIMIT_WINDOW_MS);
  if (!each.ok) return tooMany(each);

  try {
    const saved = await deps.save(leadRecord(lead));
    if (saved.ok) return { status: 201, body: { ok: true, youth: youthRules(lead.orgType, lead.youngest), mirror: lead.runMirror } };
    if (saved.reason === 'unavailable') return { status: 503, body: { error: 'demo_unavailable', message: B2B_DEMO_COPY.unavailable } };
    return { status: 500, body: { error: 'Could not save the request. Try again.' } };
  } catch {
    return { status: 500, body: { error: 'Could not save the request. Try again.' } };
  }
}
