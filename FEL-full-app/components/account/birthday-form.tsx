'use client';

import { useState } from 'react';
import { BIRTHDAY_WORDS as W, MONTHS } from '@/lib/age/birthdayWords';

type ErrorKey = keyof typeof W.errors;

/** Month and day only: the year is the one already on file and is neither shown nor asked. Posts to /api/account/birth-date. */
export function BirthdayForm() {
  const [month, setMonth] = useState(1);
  const [day, setDay] = useState(1);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | boolean>(null);
  const [error, setError] = useState<ErrorKey | null>(null);

  async function save() {
    setBusy(true); setError(null);
    try {
      const res = await fetch('/api/account/birth-date', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month, day }) });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; adult?: boolean; error?: string };
      if (res.ok && data.ok) setDone(data.adult === true);
      else setError(data.error && data.error in W.errors ? (data.error as ErrorKey) : 'not_ready');
    } catch {
      setError('not_ready');
    } finally {
      setBusy(false);
    }
  }

  if (done !== null) return <p className="mt-4 text-sm" role="status" data-birthday-done>{done ? W.savedAdult : W.savedNotYet}</p>;

  return (
    <form className="mt-4" onSubmit={(e) => { e.preventDefault(); void save(); }} data-birthday-form>
      <div className="flex gap-3">
        <label className="text-sm">
          <span className="block text-fel-white-70">{W.month}</span>
          <select className="mt-1 min-h-[44px] rounded-lg bg-fel-wash-10 px-3 text-white" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1} className="text-black">{m}</option>)}
          </select>
        </label>
        <label className="text-sm">
          <span className="block text-fel-white-70">{W.day}</span>
          <select className="mt-1 min-h-[44px] rounded-lg bg-fel-wash-10 px-3 text-white" value={day} onChange={(e) => setDay(Number(e.target.value))}>
            {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1} className="text-black">{i + 1}</option>)}
          </select>
        </label>
      </div>
      {error && <p className="mt-3 text-sm text-red-300" role="alert">{W.errors[error]}</p>}
      <button type="submit" disabled={busy} className="mt-4 min-h-[44px] rounded-xl bg-cyan-300 px-4 py-2 font-bold text-black disabled:opacity-60">
        {W.save}
      </button>
    </form>
  );
}
