/**
 * lib/policies.ts — policy version + policy content (plumbing only).
 *
 * The text is final per the owner's sign-off on 2026-10-07 and carries no draft banner.
 */

import { PRQ_REAL_ON } from './prq-real/shipped';
import { BUSINESS_CONTACT_EMAIL, BUSINESS_LEGAL_NAME, REAL_MAILING_ADDRESS, isMailingAddressSet } from './legal/business';
const MAIL_LINE = isMailingAddressSet(REAL_MAILING_ADDRESS) ? `\nMail: ${REAL_MAILING_ADDRESS.trim()}` : '';
const WRITE_TO = isMailingAddressSet(REAL_MAILING_ADDRESS) ? `, or write to ${BUSINESS_LEGAL_NAME}, ${REAL_MAILING_ADDRESS.trim()}` : '';

// CONTEXT (2026-09-24): bumped from '2026-07-15-draft' with the camera section (Privacy §6). The version is what a
// signup records as the text it accepted (auth-form → /api/signup → User.policyVersion), so a text change that keeps
// the old string leaves that record unable to say which text anyone saw. Nothing compares a stored version with this
// one, so a bump re-prompts no one: it re-labels /privacy and /terms and changes what new signups store. The Terms
// share it and re-label too, although their text did not change. policies.test.ts fails on a text change without one.
// MOVEMENT PLAY P4 (2026-09-25): bumped again with §6's space-check paragraph (the check, the brightness sample, the
// remembered choice, the self-view). 2026-09-24-draft is live and signups recorded it for the text without it.
// MIRROR-COACH P5 (2026-09-29): bumped again with §5's rewrite — Health-Adjacent Data used to be three sentences
// (owner decision #4 was still just "YES, WITH INTAKE + CONSENT" on paper). It now says what a health intake and a
// pain check-in collect, that both need a separate opt-in before anything is gathered, that none of it is sold, used
// for ads, put in a share link, scored or paid, who can see it (the person; a coach only with a live coach_view
// grant), how to export/erase/withdraw, that a minor needs a guardian's consent first, and addresses
// consumer-health-data laws (e.g. Washington's My Health My Data Act) by extending the same rights to everyone
// everywhere rather than only where a given law requires it. 2026-09-25-draft is live and signups recorded it for
// the old three-sentence §5.
// BODY-PLAY-WORKS (2026-10-01): bumped again, §6 only — the body-tracking files come from our own servers only.
// The sentence that said a missing copy falls back to jsDelivr and Google was left over from before that fallback
// was removed. Face scan's model is unchanged. 2026-09-30-draft is the text without this sentence.
// MIRROR-COACH P6 (2026-09-29): bumped again, §5 only — it now names the optional daily check-in (sleep, soreness,
// energy, mood; lib/health/readiness.ts) in what is collected, where it lives, who can see it and what an erase
// deletes, because it is stored under the same health-data consent and §5 listed only the intake and pain
// check-ins. 2026-09-29-draft never shipped (it is on the mirror lane's open PR only), but a new string is the rule
// this file keeps, and it costs nothing: a bump re-prompts no one.
// MIRROR-COACH P7 FIX (2026-09-29, review): bumped again, §5 only — it now names the Dial-Up Breath's use log (lib/breath/
// rampGate.ts; schema.prisma BreathLog) in what is collected, where it lives and what an erase deletes, and says the
// breath waits a week after an erase or a first opt-in. The export and both erases already carried the log while §5
// still listed only the intake, pain and daily check-ins and the consent records (decisions #4, #17, #18; P6 bumped §5
// the same way for the readiness check-in). 2026-09-29b-draft never shipped either; a new string is still the rule.
// MIRROR-COACH-ERASE (2026-09-30, owner 07:53 PT, "No wait and fix"): bumped again, §5 only — an erase keeps the
// consent records as proof of agreement and withdrawal, and it does not start the Dial-Up Breath's first-week wait
// over. A first opt-in still waits that week. 2026-09-29c-draft never shipped either; a new string is still the rule.
// MIRROR-PROGRESS (2026-10-07, owner decision "Add it + version bump"): bumped again, §6 only — the Mirror's "vs your last
// 3" keeps one number per finished set (and when) on the device for anyone whose Mirror results are not saved to their
// account (owner decision 1: under-18s keep their progress on the device only; lib/mirror/deviceProgress.ts), never sent,
// and "Forget on this phone" removes it. 2026-10-01-draft is the text without this paragraph.
// LEGAL-COPY (2026-10-07, FE PM Oct 7 2:39 PM PT, Elijah "I say okay"; the last code step before the store opens): bumped
// to the first non-draft label. What changed: Terms §2 now says 18+ to buy/book, 13–17 only with a parent's consent and
// parent-bought access, and no account under 13; Terms §9 Contact and Privacy §11 Contact are new (legal name, contact
// email, mailing address — all from lib/legal/business.ts); Privacy §10 "When You Buy From the Store" is new (Research &
// Advisor verbatim); §4 says an account is deleted by email (no in-app route yet), §7 names Google Cloud as host, and §5's
// stale "(see §7)" is gone. 2026-10-07-draft is the text without these. A bump re-prompts no one: nothing reads a stored
// version back, so existing consent records stay as each person accepted them. The draft banners were removed in the
// same version on the owner's sign-off (Elijah, 3:00 PM PT Oct 7, "yes to privacy").
// LEGAL-COPY-2 (2026-10-12; Elijah, 10:07 AM PT Oct 8, yes to LEGAL-COPY-2 defaults, "finish it"): bumped again. Terms §7
// written (liability cap, exercise risk, governing law, LA County courts, small claims; no arbitration, no class waiver;
// teen line). FE PM 10:11 AM PT Oct 8: the mailing-address placeholder literal is gone from lib/legal/business.ts; the
// Mail lines and the privacy "write to" clause print only once REAL_MAILING_ADDRESS is set, and setting it is its own
// change with its own version bump. 2026-10-07 is the text without these.
// CREATOR-PLATFORM (PR #18, 2026-10-13; owner decision "Add a privacy-policy line for inquiries"): bumped again, §1 only — one
// bullet for the Work-with-us inquiry form (name, email and message, with the other fields the form asks for; kept 12 months,
// then deleted; no IP address). The inquiry table is pending SQL (prisma/pending/2026-10-13-creator-inquiry.sql) and its
// retention is INQUIRY_RETENTION_DAYS in lib/creator/inquiryStore.ts. 2026-10-12 is the text without this bullet.
// BUSINESS-ADDRESS (FE PM 9:00 PM PT Oct 12): bumped for the contact detail only. REAL_MAILING_ADDRESS is set, so the
// Terms §9 and Privacy §11 Mail lines and the Privacy §10 write-to clause now print it. A contact-detail update: no
// re-acceptance; new signups record the new version. 2026-10-12 is the text without the address.
// LANE-SYNC (FE PM 10:19 PM PT Oct 12): both changes above used the label 2026-10-13 on different branches. The address-only
// text (PR #222, deployed on top of bb7a2bd2) keeps 2026-10-13; the combined text here (Privacy §1 Work-with-us bullet + the
// #2012 address) is 2026-10-14. Contact/notice update only: no re-acceptance; new signups record the new version.
// PARTY-PRIVACY (2026-10-13; owner decision "add the party privacy sentence ... with a version bump", retention 12 months for
// party reports and creator inquiries): §2 gains one bullet, Parties: the party name members see, that party messages, quick
// chat, emotes and voice are never recorded or stored, voice for verified adults only, block kept on the device, and a report
// kept (who, which party, when, why; no conversation) for 12 months, then deleted. The report table is pending SQL
// (prisma/pending/2026-10-13-party-report.sql); its retention is PARTY_REPORT_RETENTION_DAYS in lib/party/social/reports.ts.
// Stacked on the LANE-SYNC text above: 2026-10-14 is the text without this bullet. (The lane first called it 2026-10-13b on a
// branch; that label never shipped.)
// STUDIO-AI-DISCLOSURE (2026-10-16; owner approved this legal-copy edit, "NAME the Studio AI builder's requests, with a
// policy version bump"): §1 gains a bullet and §2 a bullet naming the Studio AI builder's requests (app/api/cell/venue/route.ts,
// lib/nexus-studio/aiEdits.ts). §1/§2 listed only "Coach chat inputs" as going to AI models, and §3 says only that "the Coach
// and Studio features use AI models". What the bullets say was read from the route and the prompt builder, not from the brief:
// the model is sent the request the person typed and the venue's settings and placements (aiVenueUser/venueBrief) and nothing
// else (no account, age, birth year, character or health data; the age is read from the database for the gate only); the
// builder is for signed-in users 13 and over (lib/nexus-studio/aiAccess.ts: teens and adults, never under 13 or an unknown
// age); and each account is rate-limited (6 a minute, 120 a day). No re-acceptance, the same reasoning as every bump above:
// nothing reads User.policyVersion back, so a bump re-labels /privacy and /terms and changes what new signups store, and this
// edit adds a disclosure of what the Service already did (the Studio is held behind NEXUS_STUDIO_ENABLED, off) rather than
// widening what it collects or who sees it. 2026-10-14b is the text without these two bullets.
// STUDIO-SAVE (2026-10-17; owner answers Q0–Q9, Q6 "add the §1, §2 and §4 bullets plus a version bump", text shown to the owner
// before landing): §1 gains a Studio projects bullet, §2 a bullet on how saved projects are used, §4 two sentences on deleting and
// downloading them. What the bullets say was read from the code, not the brief: a saved project holds the project's name, its
// venues (settings and placements), scripts, stamps and characters' names, and never a character's look code
// (lib/nexus-studio/cloudSave.ts prepareUpload / LOOK_CODES_IN_ACCOUNT); saving is for signed-in users 13 and over (cloudSavePolicy,
// the AI builder's bands; under 13 and an unknown age refused); only the account that saved it can read it (every query is scoped
// by the session's user); it is never sent to an AI model or shared; it is kept until the person deletes it or the account
// (ON DELETE CASCADE; no inactivity purge, Q5); the account download includes it (Q7). No re-acceptance, the same reasoning as
// every bump above. 2026-10-16 is the text without these.
// OWNER-APPROVALS (2026-10-27; owner, in chat: "You do it. I approve." — Owner Inbox cards C11 "privacy and terms for
// teens on a coach roster", C28 "refund policy and store terms", and C03's recommended 90-day replay line).
// Drafted by Claude 2026-10-27 on owner approval; not lawyer-reviewed.
// One combined bump, as the cards asked. What changed:
//   · Terms §1: names the Purchase Terms (/purchase-terms, lib/purchase-terms.ts) for FEL's own sales and coaches'
//     packages, and the Coach Terms (/coach-terms, lib/coach-terms.ts) for coaches;
//   · Terms §2: 13–17 on a coach's roster only with a parent or guardian's consent to coached training (C11);
//   · Privacy §1: training logs (13–17 only after a guardian's yes), form reviews (rep data + a skeleton replay kept 90
//     days, never video), and the guardian's name and email (C11, C03);
//   · Privacy §2: who sees them — the athlete's coach; the guardian's training report (C11, C03);
//   · Privacy §5: one new paragraph — training logs are not health data; what a guardian's yes unlocks and never does
//     (C11). No existing under-18 rule was changed;
//   · Privacy §7: Stripe processes payments for every product, not only the coach store, and other purchases follow
//     the Purchase Terms (C28). §10 is unchanged: it is the approved store text, pinned verbatim by policies.test.ts.
// Every new line was read from the code it describes (lib/coach/coachConsent.ts, lib/coach/teenGate.ts,
// lib/coach/guardianReport*.ts, lib/coach/formReview/store.ts TRACKS_KEEP_DAYS, lib/consent/guardianGate.ts).
// RE-CONSENT: none is prompted. Nothing reads User.policyVersion back (the same as every bump above), so this bump
// re-labels /privacy and /terms and changes what new signups store; nobody is asked to accept again. (Card C11 said
// the bump "asks every signed-in person to accept again": there is no such prompt in the code, and this change adds none.)
// 2026-10-16 is the text without these lines.
// MERGE (lane/studio-save x finish-release, 2026-11-12): both texts above, together. '2026-10-17' (Studio save alone) never
// shipped, and '2026-10-27' already labels the release's text without the Studio save bullets (it is live on main, so
// signups have recorded it). The combined text needs its own label: '2026-10-27b', the later date with a suffix, as
// '2026-10-14b' was. No wording changed; the bullets are each side's approved text, unedited.
// PRQ-REAL: the body rating's sentence (BODY_RATING_LINE below) and its label go on and off together, with prq.realOn's shipped constant.
export const CURRENT_POLICY_VERSION: string = PRQ_REAL_ON >= 0.5 ? '2026-12-28' : '2026-10-27b';

export const TERMS_CONTENT = `
# Terms of Service

**Version: ${CURRENT_POLICY_VERSION}**

## 1. Acceptance

By creating an account on Final Evolution Lab (“the Service”), you agree to
these Terms of Service and our Privacy Policy.

When you buy FEL Pro, the season pass, coin packs or a coach's package on FEL, the Purchase Terms and Refund Policy at /purchase-terms also apply. If you coach on FEL, the Coach Terms and Payout Terms at /coach-terms also apply. Purchases in the Final Evolution coach store, including audiobooks, are covered by the store terms at /store-terms.

## 2. Account & Eligibility

You must be 18 or older to buy anything, book coaching or a review, or agree to the store terms. Store purchases are for verified adults (18+) only.

If you are 13 to 17, you may use the Service only with a parent or legal guardian’s consent, and any paid access for you is bought by your parent or guardian.

If you are 13 to 17, you can join a coach’s roster on FEL and train with that coach here only after a parent or legal guardian has said yes to coached training. Your coach can invite you only through FEL’s own invite code or link.

We can’t create an account for anyone under 13. A child under 13 may use the free movement screen only with an adult present, and nothing from it is saved.

## 3. Lab Credits & Virtual Currency

Lab Credits (“LC”) are a virtual soft currency used within the Service.
LC have no real-world monetary value and cannot be exchanged for real currency.

## 4. User Content

You retain ownership of content you create. By submitting content, you grant
us a non-exclusive license to display it within the Service.

## 5. Prohibited Conduct

You agree not to: exploit, abuse, or farm the LC economy; reverse-engineer
the Service; harass other users; or violate applicable law.

## 6. Termination

We may suspend or terminate your account for violations of these Terms.

## 7. Limitation of Liability and Disputes

**As is.** The Service is provided “as is” and “as available.” We work to keep it running and accurate, but we can’t promise it will always be available, error-free or right for you. To the extent the law allows, we disclaim implied warranties, including merchantability and fitness for a particular purpose.

**Movement and exercise.** The Service includes a movement screen, drills, training plans and games that ask you to move, jump and land. Physical activity can cause injury. You decide whether to do it and how hard to go. Use a safe space, warm up, and stop if anything hurts. Check with a doctor before you start if you have an injury, a health condition or any doubt. Nothing in the Service is medical advice, a diagnosis or treatment, and camera reads are estimates.

**Virtual items.** Lab Credits and other virtual items have no cash value (§3). To the extent the law allows, we aren’t liable for lost progress, scores or virtual items.

**Cap.** To the extent the law allows, our total liability to you for all claims about the Service is limited to the greater of what you paid us in the 12 months before the claim or US$100. For anything bought in the coach store, the store terms’ own limits apply.

**No indirect damages.** To the extent the law allows, we aren’t liable for indirect, incidental, special, consequential or punitive damages, such as lost profits, lost data, lost scholarships or lost opportunities.

**Who this protects.** These limits cover Final Evolution LLC and its owners, coaches and contractors.

**What this doesn’t limit.** None of this limits liability for fraud, willful injury, gross negligence or violation of law, or anything else the law doesn’t allow us to limit. It also doesn’t limit any right you have under California law that can’t be waived.

**Teens.** If you’re 13 to 17, your parent or guardian agrees to this section for you.

**Governing law.** California law governs these Terms, without regard to conflict-of-law rules.

**Talk to us first.** Before filing a claim, email ${BUSINESS_CONTACT_EMAIL} with a short description. We’ll both try in good faith to resolve it within 30 days.

**Where disputes go.** Disputes go to the state or federal courts in Los Angeles County, California. Either side may use small claims court if the claim qualifies.

**Your other options.** Nothing here stops you from contacting a government consumer-protection agency.

## 8. Changes

We may update these Terms. Continued use after changes constitutes acceptance.

## 9. Contact

${BUSINESS_LEGAL_NAME}
${BUSINESS_CONTACT_EMAIL}${MAIL_LINE}
`;

// PRQ-REAL (owner 2026-12-27, "Yes" to these words; docs/OWNER-DECISIONS.md): §5 gains one sentence the day the body rating ships, not before:
// it follows prq.realOn's shipped constant, so the page and the feature go live together. CURRENT_POLICY_VERSION
// follows it too: '2026-12-28' with the sentence, '2026-10-27b' without it, that text unchanged (both fingerprints are in policies.test.ts).
export const BODY_RATING_LINE = 'If you choose a comparison group or type a body weight for your body ratings, it is kept on your device and is not sent to us.';
export const privacyText = (bodyRating: boolean): string => `
# Privacy Policy

**Version: ${CURRENT_POLICY_VERSION}**

## 1. Data We Collect

- **Account data:** email, name, hashed password.
- **Performance data (PRQ):** self-reported or drill-derived fitness
  attributes (e.g. vertical jump, reaction time). Source and timestamp
  are stored with every value.
- **Game session data:** mode, score, duration, win/loss.
- **Coach chat inputs:** messages sent to the AI coach.
- **Studio AI builder requests:** if you use the AI builder in Studio, the request you type and the venue it applies to (the venue's settings and what is placed where). Nothing else is sent with them: never your account, age, birth year, character or health data.
- **Studio projects:** if you save a Studio project to your account, we store the project so you can open it on any device you sign in on: its name, its venues (their settings and what is placed where), its scripts and stamps, and the names you give its characters. A character's look is not saved with it; the look stays on the device where you made it. Saving to your account is for signed-in users aged 13 and over.
- **Training logs:** if you train on a coach’s program or one of FEL’s programs, the sets you log (exercises, reps, weights and effort), the sessions you complete, the goals you set and how far through each program you are. For a 13- to 17-year-old on a coach’s roster, we save these only after a parent or guardian has said yes to coached training.
- **Form reviews:** if you send a filmed set to your coach for a form review, the rep data worked out on your phone and a skeleton replay (the positions of points on your body, never the video). Your video stays on your phone and is never recorded to a file. We keep the skeleton replay for 90 days, then delete it. The rep numbers and flags stay with your training history.
- **A parent or guardian’s details:** when a parent or guardian gives consent for a 13- to 17-year-old, we keep the name and email they give with that consent.
- **Work-with-us inquiries:** if you send an inquiry through Work with us, we store your name, email and message, with the brand, budget range, dates and what you need that you tell us, only to reply to you. We keep it for 12 months, then delete it. We do not store your IP address.

## 2. How We Use Your Data

- To operate and improve the Service.
- To compute your Player Readiness Quotient (PRQ).
- Coach chat inputs are processed by AI models to generate responses.
- **Coached training.** Your coach sees the training you log on their programs, and any form review you send them. For a 13- to 17-year-old, that needs a parent or guardian’s yes to coached training first. The parent or guardian can get a training report by email: sessions and sets done, nothing measured about the body. We use their email only for that report and for the consent itself.
- Studio AI builder requests are sent to an AI model to work out changes to your venue. The builder is available to signed-in users aged 13 and over, and requests are rate-limited.
- Saved Studio projects are used only to give them back to you. Only you can open them. They are not shared, published, used for ads, or sent to an AI model.
- **Parties.** When you join a party, the other members see the party name you choose (never your account name or email) and what you are playing. Party messages, quick chat, emotes and voice go live between the members and are never recorded or stored — not by us, and not on your device beyond the open page. Voice is peer-to-peer and only between verified adults (18+); accounts under 18, or whose age we don't know, can use preset quick chat and emotes only, and their parties are invite-only. If you block someone, we remember that on your device. If you report someone, we keep the report — who reported whom, in which party, when and why — but no conversation, because none is kept. We keep a report for 12 months, then delete it.

## 3. AI-Generated Content

The Coach and Studio features use AI models. Outputs are generated
guidance, not professional advice. See our AI Disclosure.

## 4. Data Retention & Deletion

You may export or delete your PRQ data at any time from your Profile settings. Until an in-app delete option exists, you can have your account and personal data deleted by emailing ${BUSINESS_CONTACT_EMAIL} from the email address on your account.

We keep a saved Studio project until you delete it or your account. You can delete one at any time from Studio, and deleting your account deletes all of them. They are included when you download your data.

## 5. Health-Adjacent Data

PRQ attributes (e.g. vertical, balance, recovery) are fitness metrics. We do not collect medical data through them, and these values are stored with their source and measurement date for full traceability. This section covers a different, separate kind of data: a short health intake, per-exercise pain check-ins and an optional daily check-in, for people who choose to use the Mirror or a coached program.

**What this is.** Before the Mirror or a coached program asks your body to do anything, it can ask you a short intake about your training history and any red-flag symptoms. While you train, you can log a quick pain check-in — which exercise, where it hurt, how much, and an optional note — including a next-morning follow-up. Before a session you can also answer a quick daily check-in — how you slept, how sore you are, your energy and your mood, each on a 1-to-5 scale, every question optional and the whole thing skippable — which only sets how long that day's warm-up runs and whether to offer an easier day. If you are an adult and your answers allow it, a coached program can also offer an optional Dial-Up Breath before a session's key set; when you start one, we note that you used it, which session it was for and when, and nothing else, so we can hold it to its weekly limit. We also ask for your birth year here if we do not already have it, because the rules that apply to a minor are stricter than the rules that apply to an adult.

**Consent first, always.** None of this is collected until you say yes to it, separately from creating an account or accepting this Policy. Saying yes to the Service does not turn this on. If you are under 18, or you have not told us your birth year, a parent or guardian has to give that consent before any of it is collected, and a pain check-in from an under-18 account always tells you to stop and tell an adult rather than offering anything else.

**Where it lives, and where it never goes.** Your intake answers, pain check-ins, daily check-ins, your Dial-Up Breath uses and the birth year you gave us here are stored on FEL's own servers and nowhere else. We do not sell this data, license it, or use it to target advertising, to you or to anyone else. It never appears on a share link, a public page, or anything a coach can forward to someone else — a share carries training content, never a client's data. It is never used to compute your PRQ, never unlocks anything, and never earns Lab Credits, shards or any other reward: what you tell us about pain or how you feel changes what the app suggests next, not what it scores or pays.

**Who can see it.** Only you, by default. Turning on coach access for one specific coach lets that coach read your intake, pain check-ins and daily check-ins; you can turn it off at any time, for one coach or all of them, from Health data in your account settings. Turning it off stops that coach from seeing anything logged after that; it does not erase what they already read.

**Your rights.** You can view, export or erase this data at any time from Health data in your account settings, separately from the rest of your account (see §8). Erasing it deletes your intake answers, your pain check-ins, your daily check-ins and your Dial-Up Breath uses. Your consent records are kept, as proof of what you agreed to and when you withdrew. It never touches a workout plan or your PRQ history, because those never held this data to begin with. The first time you opt in, the Dial-Up Breath waits a week before it is offered. Erasing this data does not start that week over. Withdrawing consent stops new collection immediately and offers you the erase button in the same place.

**Consumer health data laws.** Some places have a law specifically for data like this, beyond ordinary privacy law — for example Washington State's My Health My Data Act. Rather than work out where each law applies, we extend the same protections everywhere, to everyone: a specific opt-in kept separate from the rest of this Policy, no sale of this data under any circumstance, no use of it or of your location to target advertising, and the same view, export, deletion and consent-withdrawal rights described above, honored the same way regardless of where you are.

**Training logs are not health data.** The sets, sessions, goals and program progress you log are training data, not the data this section covers. For a 13- to 17-year-old, a parent or guardian’s yes to coached training lets FEL save that training and lets the coach see it. That yes never unlocks the intake, pain check-ins, daily check-ins, the Dial-Up Breath or any other health data: those are saved only for players 18 and over, with or without it.${bodyRating ? `\n\n${BODY_RATING_LINE}` : ''}

None of the above is medical advice, and nothing in this section changes §3's AI-Generated Content notice or the Mirror's own on-screen wording: camera-based reads are labelled estimates, they do not diagnose or name a condition, and they describe what a movement builds capacity for, never what it prevents or reduces the risk of.

## 6. Camera and Body Tracking

Some features use your camera: playing with your body as the controller, the Mirror, Prove It and face scan. The camera picture is processed on your device, in your browser. It never leaves your browser and is never stored. Face scan can also read a photo you choose; that photo is handled the same way.

When you play, only numbers worked out from the camera (for example jump height, rep counts or form reads) may be saved to your history. Face scan keeps only the face settings it picks, never the picture.

Before body play, a space check makes sure the camera can see all of you and the floor. It also checks how bright the picture is. Both happen on your device, and nothing from them is sent or saved. Your choice to play a game with your body is remembered on this device only. The small self-view of you is shown only on your screen.

The Mirror can compare a set with your last three. If your Mirror results are not saved to your account, that comparison keeps one number for each finished set, and when it was done, on this device only. It is never sent, and "Forget on this phone" in the Mirror's review removes it.

The tracking model files are downloaded to your device when a camera feature first needs them, so the tracking can run there. The body-tracking files come from our own servers only. Face scan's model file comes from Google's servers (storage.googleapis.com). These downloads never include your picture.

## 7. Third Parties

We do not sell personal data. Stripe processes the payments for everything sold on FEL — FEL Pro, the season pass, coin packs, the coach store and coaches’ packages — under Stripe’s own privacy policy. Stripe collects your card details directly, and we never see or store your full card number. Google Cloud hosts the site, our database and stored files as our processor/host. See §10 for the coach store; other purchases follow the Purchase Terms at /purchase-terms.

## 8. Your Rights

You may request data export (JSON) or deletion via your Profile settings.

## 9. Changes

We may update this Policy. Material changes will be communicated in-app.

## 10. When You Buy From the Store

This section covers the Final Evolution coach store: programs, memberships, live 1:1 sessions and video reviews sold by Final Evolution LLC. The rest of this Policy still applies. Only adults 18 and over can buy, book or join a session, based on the birth year given when the account was created.

**What we collect.** Your account name and email. The details of each order and booking: what you bought, the price, when you paid, your session time and time zone, and any cancellations, reschedules or refunds. What you tell us when you book or request a review: your goal, a short note and your yes-or-no answer to "Does anything hurt?". Messages between you and your coach, including when each one was read. If you use a referral code, whose code it was and the reward it earned them. From Stripe, whether your payment went through and the reference numbers Stripe uses for your customer record, checkout, payment and subscription.

**What we don't collect.** Stripe collects your card details directly, and we never see or store your full card number. Live sessions are not recorded. The video room has no recording feature, and the video goes directly between your device and the coach's device.

**Video reviews.** For a video review you upload up to 3 clips of up to 60 seconds each. They are kept in private cloud storage, and only you and your coach can open them, through links that expire within an hour. We delete your original clips 30 days after your review is delivered, or 30 days after the review is cancelled or refunded if it was never delivered. The coach's reply video and written review stay available to you until you ask us to delete them. Your clips are used only for your review. They are never used for marketing, shown publicly or used to train AI.

**Why we use it.** To take payment, give you access to what you bought, schedule and run your sessions, deliver your reviews, let you and your coach message each other, give you a receipt, pay referral rewards, handle cancellations, refunds and disputes, prevent fraud, and keep the business and tax records the law requires. We use your email to identify your account, show it on your receipt and contact you about an order or booking. Your answer about pain is used only to add a safety note to your coaching. It is never scored, sold or used for ads. Buying from the store does not sign you up for marketing emails.

**Who sees it and who we share it with.** Your coach (today that is Elijah Bonds) sees your booking details, notes, clips and messages so they can coach you. Stripe processes payments: we give Stripe your email and an account reference number, and Stripe handles your payment details under its own privacy policy. Google Cloud hosts the site, our database and the review clip storage. To connect a live session, your device uses a Google connection server, and your device and the coach's device can see each other's network (IP) address, as in any direct video call. The person whose referral code you used is not shown your name or what you bought. We do not sell your personal information or share it for advertising. We may disclose information if the law requires it.

**How long we keep it.** Order, payment, refund and referral records: 7 years after the purchase, for tax and accounting, then deleted. Booking and review details, including your goal, note and pain answer: 2 years after the session or review, then deleted. Original review clips: as described above. Messages with your coach: while your program is active and for 2 years after it ends. Live session connection data: it expires after 10 minutes and is then cleared. Your account details: while your account is open. If you ask us to delete something sooner, we will, except records the law requires us to keep.

**Teens and children.** The store is for adults. A teen aged 13 to 17 can use a program only when a parent or legal guardian buys it on their own adult account. The teen gets an unlock code, and no teen account is created. For a teen purchase we keep the parent's order, a scrambled (hashed) copy of the code, a scrambled copy of a random device token and the date the code was used. We do not collect the teen's name, age, scores, images or video, and the teen's progress stays on the teen's phone. Children under 13 cannot use the store.

**Your rights.** You can ask to see the store information we hold about you, get a copy of it, correct it or delete it. Email FinalEvolution.us@gmail.com from the email address on your account${WRITE_TO}. We may ask you to confirm it is you, and we will answer within 45 days. We will not charge you or treat you differently for asking. Records the law requires us to keep, such as tax records, are kept until that period ends. Stripe keeps its own payment records under its own policy.

**California residents.** If you live in California, the rights above are yours: to know what we collect and why, to see it, to correct it, to delete it, and not to be treated differently for using these rights. We do not sell or share your personal information, as California law uses those words.

## 11. Contact

${BUSINESS_LEGAL_NAME}
${BUSINESS_CONTACT_EMAIL}${MAIL_LINE}
`;

export const PRIVACY_CONTENT = privacyText(PRQ_REAL_ON >= 0.5);
