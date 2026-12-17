/**
 * lib/marketing/email.ts — server-only email senders for the marketing funnel.
 * Thin wrapper over the Abacus notification API. Every send is best-effort:
 * a failure NEVER breaks the calling request.
 *
 * ABACUS-KILL (2026-09-29): send() does nothing while ABACUS_ENABLED is not exactly 'true' (lib/abacus/killSwitch.ts).
 * It logs one line with no address, name, subject or body, and returns false before any fetch.
 * ABACUS-OUT-1 removes this guard when it replaces the Abacus sender with Google Workspace.
 */

import 'server-only';
import { abacusApiKey, abacusEnabled } from '@/lib/abacus/killSwitch';

const API = 'https://apps.abacus.ai/api/sendNotificationEmail';

function appName(): string {
  const url = process.env.NEXTAUTH_URL || '';
  try { return url ? new URL(url).hostname.split('.')[0] : 'FinalEvolutionLab'; } catch { return 'FinalEvolutionLab'; }
}
function senderEmail(): string {
  const url = process.env.NEXTAUTH_URL || '';
  try { return `noreply@${new URL(url).hostname}`; } catch { return 'no-reply@mail.abacusai.app'; }
}

type EmailKind = 'welcome' | 'lead-alert' | 'reengage' | 'referral';

async function send(opts: {
  kind: EmailKind;
  notificationId?: string;
  subject: string;
  body: string;
  recipient: string;
  replyTo?: string;
}): Promise<boolean> {
  if (!abacusEnabled()) {
    console.info(`[marketing/email] skipped: ABACUS_ENABLED off (${opts.kind})`);
    return false;
  }
  const apiKey = abacusApiKey();
  if (!apiKey) {
    console.info(`[marketing/email] skipped: ABACUSAI_API_KEY missing (${opts.kind})`);
    return false;
  }
  if (!opts.notificationId) return false;
  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deployment_token: apiKey,
        app_id: process.env.WEB_APP_ID,
        notification_id: opts.notificationId,
        subject: opts.subject,
        body: opts.body,
        is_html: true,
        recipient_email: opts.recipient,
        reply_to: opts.replyTo,
        sender_email: senderEmail(),
        sender_alias: 'Final Evolution Lab',
      }),
    });
    const j = await res.json().catch(() => ({}));
    if (j?.notification_disabled) return true; // user opted out; treat as handled
    return Boolean(j?.success);
  } catch (e) {
    console.error('[marketing/email] send failed', e);
    return false;
  }
}

function shell(inner: string): string {
  return `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;background:#0b0b0f;color:#fff;border-radius:14px;overflow:hidden;border:1px solid #1c1c24">
    <div style="padding:22px 24px;background:linear-gradient(135deg,#00131a,#0b0b0f)">
      <span style="font-size:20px;font-weight:800;letter-spacing:.5px;color:#00E5FF">FINAL EVOLUTION</span>
      <span style="font-size:20px;font-weight:800;color:#fff"> LAB</span>
    </div>
    <div style="padding:24px">${inner}</div>
    <div style="padding:16px 24px;border-top:1px solid #1c1c24;font-size:11px;color:#6b7280">You're receiving this because you joined Final Evolution Lab.</div>
  </div>`;
}

// LANG-PASS L10 (A10): the landing's own voice, not currency talk (was "earn coins and prestige shards, and climb the ranks", to /modes).
export async function sendWelcomeEmail(to: string, name?: string | null): Promise<boolean> {
  const url = process.env.NEXTAUTH_URL || '';
  const inner = `
    <h2 style="margin:0 0 10px;font-size:22px">Welcome to the Lab${name ? `, ${name}` : ''}</h2>
    <p style="color:#c7cbd1;line-height:1.6">Throw down in Venice, then start training to dunk for real, with a coach in your corner when you're ready.</p>
    <p style="color:#c7cbd1;line-height:1.6">— Elijah</p>
    <a href="${url}/play" style="display:inline-block;margin-top:8px;background:#00E5FF;color:#001014;font-weight:700;padding:11px 20px;border-radius:10px;text-decoration:none">Play now</a>`;
  return send({ kind: 'welcome', notificationId: process.env.NOTIF_ID_WELCOME_EMAIL, subject: 'Welcome to Final Evolution Lab', body: shell(inner), recipient: to });
}

export async function notifyAdminNewLead(email: string, source: string): Promise<boolean> {
  const owner = 'elijahbonds1@gmail.com';
  const inner = `<h2 style="margin:0 0 10px;font-size:20px">New lead captured</h2>
    <p style="color:#c7cbd1"><b>Email:</b> ${email}<br/><b>Source:</b> ${source}<br/><b>When:</b> ${new Date().toISOString()}</p>`;
  return send({ kind: 'lead-alert', notificationId: process.env.NOTIF_ID_NEW_LEAD_CAPTURED, subject: `New FEL lead: ${email}`, body: shell(inner), recipient: owner, replyTo: email });
}

// LANG-PASS B15 (owner 2026-12-17, "take every recommendation"): softened, no pressure mechanic. It said "Your Final Evolution
// Lab rewards are waiting", "You've banked N coins and N shards" (the route's teaser numbers, not the reader's balance) and
// "keep the streak alive". The two numbers are still accepted so older callers compile; they are no longer shown. The send
// is for verified adults only (app/api/marketing/reengage/route.ts): marketing is off for teens.
export async function sendReengageEmail(to: string, name: string | null | undefined, _coins?: number, _shards?: number): Promise<boolean> {
  const url = process.env.NEXTAUTH_URL || '';
  const inner = `<h2 style="margin:0 0 10px;font-size:22px">Your court's still lit${name ? `, ${name}` : ''}</h2>
    <p style="color:#c7cbd1;line-height:1.6">Come run it back whenever you're ready. Every mode is free to play.</p>
    <a href="${url}/modes" style="display:inline-block;margin-top:8px;background:#00FF9D;color:#00140c;font-weight:700;padding:11px 20px;border-radius:10px;text-decoration:none">Play Now</a>`;
  return send({ kind: 'reengage', notificationId: process.env.NOTIF_ID_COME_BACK_PLAY, subject: "Your court's still lit", body: shell(inner), recipient: to });
}

export async function sendReferralRewardEmail(
  to: string, name: string | null | undefined, reward: number | { lc: number; cosmetic: string | null },
): Promise<boolean> {
  const url = process.env.NEXTAUTH_URL || '';
  // LANG-PASS B14 (owner 2026-10-20, confirmed 2026-12-17): the referral pays Lab Credits plus a cosmetic, and the email says
  // exactly what landed (lib/marketing/referral.ts). A bare number is the old shard payout (REFERRAL_SIGNUP_PAYS_LC = 0).
  const earned = typeof reward === 'number'
    ? `<b style="color:#C79BFF">${reward} shards</b>`
    : [
        reward.lc > 0 ? `<b style="color:#00E5FF">${reward.lc.toLocaleString('en-US')} Lab Credits</b>` : '',
        reward.cosmetic ? `a cosmetic, the <b style="color:#00E5FF">${reward.cosmetic}</b>` : '',
      ].filter(Boolean).join(' and ');
  const inner = `<h2 style="margin:0 0 10px;font-size:22px">A friend joined from your link</h2>
    <p style="color:#c7cbd1;line-height:1.6">Thanks for sharing the game${name ? `, ${name}` : ''}. Someone made an account from your link, and you earned ${earned}.${typeof reward === 'number' ? '' : ' Lab Credits have no cash value.'}</p>
    <a href="${url}/profile" style="display:inline-block;margin-top:8px;background:#A855F7;color:#fff;font-weight:700;padding:11px 20px;border-radius:10px;text-decoration:none">See your rewards</a>`;
  return send({ kind: 'referral', notificationId: process.env.NOTIF_ID_REFERRAL_REWARD, subject: 'You earned a referral reward', body: shell(inner), recipient: to });
}
