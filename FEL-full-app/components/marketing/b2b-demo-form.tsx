'use client';

// B2bDemoForm — PASSION-6: the B2B Mirror demo request (lib/marketing/b2bDemo.ts). Controlled fields, one POST to
// /api/marketing/b2b-demo when the form is sent, and nothing else: no storage, no beacon, no tracker. The server re-validates
// everything; the checks here are for the person. "Some participants are under 13" never sends. A confirm-only answer, in the page.
import { useState } from 'react';
import { B2B_DEMO_API, B2B_DEMO_COPY as C, B2B_DEMO_MIRROR_HREF, ORG_TYPES, YOUNGEST, youthRules } from '@/lib/marketing/b2bDemo';

type Issue = { field: string; message: string };
interface Values {
  orgName: string; orgType: string; contactName: string; email: string; youngest: string; demoTiming: string; message: string;
  runMirror: boolean; adultContact: boolean; consent: boolean; website: string;
}
const EMPTY: Values = { orgName: '', orgType: '', contactName: '', email: '', youngest: '', demoTiming: '', message: '', runMirror: false, adultContact: false, consent: false, website: '' };
const input = 'mt-1 w-full rounded-md border border-fel-wire-10 bg-fel-backdrop-40 px-3 py-2 text-sm text-white outline-none placeholder:text-fel-white-50 focus:border-[#F5C518]/70';
const err = 'text-[#ff8b8b]';

export function B2bDemoForm() {
  const [v, setV] = useState<Values>(EMPTY);
  const [status, setStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [sent, setSent] = useState<{ youth: boolean; mirror: boolean } | null>(null);

  const on = (e: { target: { type?: string; value?: string; checked?: boolean; name?: string } }, name: keyof Values) =>
    setV((p) => ({ ...p, [name]: e.target.type === 'checkbox' ? Boolean(e.target.checked) : String(e.target.value ?? '') }));
  const under13 = v.youngest === 'under-13';
  const youth = v.orgType !== '' && youthRules(v.orgType, v.youngest) && !under13;
  const issueFor = (f: string) => issues.find((i) => i.field === f)?.message;

  async function submit(e: { preventDefault: () => void }) {
    e.preventDefault();
    if (status === 'busy' || under13) return;
    setStatus('busy'); setMessage(null); setIssues([]);
    try {
      const res = await fetch(B2B_DEMO_API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          orgName: v.orgName, orgType: v.orgType, contactName: v.contactName, email: v.email, youngest: v.youngest,
          demoTiming: v.demoTiming, message: v.message, runMirror: v.runMirror, adultContact: v.adultContact, consent: v.consent, website: v.website,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus('error');
        setMessage(typeof body?.message === 'string' ? body.message : typeof body?.error === 'string' ? body.error : 'Could not send that.');
        if (Array.isArray(body?.issues)) setIssues(body.issues as Issue[]);
        return;
      }
      setSent({ youth: body?.youth === true, mirror: body?.mirror === true });
      setStatus('done');
    } catch {
      setStatus('error'); setMessage('Could not send that.');
    }
  }

  if (status === 'done') {
    return (
      <div className="mt-4 rounded-md border border-fel-wire-10 bg-fel-wash-5 px-4 py-3 text-sm text-fel-white-80" data-b2b-demo-done>
        <p>{C.done}</p>
        {sent?.youth ? <p className="mt-2" data-b2b-demo-youth>{C.doneYouth}</p> : null}
        {sent?.mirror ? (
          <p className="mt-3">
            <a href={B2B_DEMO_MIRROR_HREF} data-b2b-demo-mirror className="inline-flex min-h-11 items-center rounded-md bg-[#F5C518] px-4 text-sm font-semibold text-black">{C.mirrorTry}</a>
            <span className="mt-2 block text-[12px] text-fel-white-60">{C.mirrorNote}</span>
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2" noValidate data-b2b-demo-form>
      <label className="text-xs text-fel-white-60">Organization
        <input name="orgName" value={v.orgName} onChange={(e) => on(e, 'orgName')} required maxLength={120} className={input} />
        {issueFor('orgName') ? <span className={err}>{issueFor('orgName')}</span> : null}
      </label>
      <label className="text-xs text-fel-white-60">Organization type
        <select name="orgType" value={v.orgType} onChange={(e) => on(e, 'orgType')} required className={input}>
          <option value="" disabled>Choose one</option>
          {ORG_TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {issueFor('orgType') ? <span className={err}>{issueFor('orgType')}</span> : null}
      </label>
      {v.orgType === 'physical_therapist' ? <p className="text-[12px] text-fel-white-60 sm:col-span-2" data-b2b-demo-therapist>{C.therapistNote}</p> : null}
      <label className="text-xs text-fel-white-60">Contact name
        <input name="contactName" value={v.contactName} onChange={(e) => on(e, 'contactName')} required maxLength={120} autoComplete="name" className={input} />
        {issueFor('contactName') ? <span className={err}>{issueFor('contactName')}</span> : null}
      </label>
      <label className="text-xs text-fel-white-60">Email
        <input name="email" type="email" value={v.email} onChange={(e) => on(e, 'email')} required maxLength={200} autoComplete="email" className={input} />
        {issueFor('email') ? <span className={err}>{issueFor('email')}</span> : null}
      </label>
      <label className="text-xs text-fel-white-60 sm:col-span-2">Who takes part in your program
        <select name="youngest" value={v.youngest} onChange={(e) => on(e, 'youngest')} required className={input}>
          <option value="" disabled>Choose one</option>
          {YOUNGEST.map((y) => <option key={y.value} value={y.value}>{y.label}</option>)}
        </select>
        {under13 ? <span className={err} data-b2b-demo-under13>{C.under13}</span> : issueFor('youngest') ? <span className={err}>{issueFor('youngest')}</span> : null}
      </label>
      {youth ? <p className="text-[12px] text-fel-white-60 sm:col-span-2" data-b2b-demo-youth-note>{C.youthNote}</p> : null}
      <label className="text-xs text-fel-white-60 sm:col-span-2">When would suit you
        <input name="demoTiming" value={v.demoTiming} onChange={(e) => on(e, 'demoTiming')} maxLength={200} placeholder="A week, a month, or flexible" className={input} />
      </label>
      <label className="text-xs text-fel-white-60 sm:col-span-2">Message
        <textarea name="message" value={v.message} onChange={(e) => on(e, 'message')} maxLength={2000} rows={4} className={input} />
      </label>
      {/* Honeypot: hidden from people, filled by bots. A filled value is accepted and dropped. */}
      <div aria-hidden="true" className="absolute left-[-10000px] top-auto h-px w-px overflow-hidden">
        <label>Website<input name="website" value={v.website} onChange={(e) => on(e, 'website')} tabIndex={-1} autoComplete="off" /></label>
      </div>
      <label className="flex items-start gap-2 text-xs text-fel-white-70 sm:col-span-2">
        <input name="runMirror" type="checkbox" checked={v.runMirror} onChange={(e) => on(e, 'runMirror')} className="mt-0.5" />
        <span>{C.mirrorLabel}</span>
      </label>
      <label className="flex items-start gap-2 text-xs text-fel-white-70 sm:col-span-2">
        <input name="adultContact" type="checkbox" checked={v.adultContact} onChange={(e) => on(e, 'adultContact')} required className="mt-0.5" />
        <span>{C.adultLabel}{issueFor('adultContact') ? <span className={`ml-1 ${err}`}>{issueFor('adultContact')}</span> : null}</span>
      </label>
      <label className="flex items-start gap-2 text-xs text-fel-white-70 sm:col-span-2">
        <input name="consent" type="checkbox" checked={v.consent} onChange={(e) => on(e, 'consent')} required className="mt-0.5" />
        <span>{C.consentLabel}{issueFor('consent') ? <span className={`ml-1 ${err}`}>{issueFor('consent')}</span> : null}</span>
      </label>
      <div className="sm:col-span-2">
        <button type="submit" data-b2b-demo-send disabled={status === 'busy' || under13} className="rounded-md bg-[#F5C518] px-5 py-2 text-sm font-semibold text-black hover:bg-[#ffd84a] disabled:opacity-60">
          {status === 'busy' ? 'Sending…' : C.send}
        </button>
        {message ? <p className={`mt-2 text-xs ${err}`} data-b2b-demo-error>{message}</p> : null}
      </div>
    </form>
  );
}
