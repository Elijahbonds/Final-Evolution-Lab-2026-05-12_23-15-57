'use client';
// Who the person is compared with, and a body weight for their lifts. Both optional. The two sentences are the owner's, approved word for
// word on 2026-12-27 (docs/OWNER-DECISIONS.md): do not reword them. Kept on this phone only (lib/prq-real/phone.ts); no request, log or event
// may carry either value (stays-here.test.ts).
import { useState } from 'react';
import { TYPE } from '@/lib/design/type';
import { BODY_KG, type Group, type Me } from '@/lib/prq-real/phone';
import { Panel, QUIET } from './bits';

const GROUPS: readonly Group[] = ['women', 'men', 'both'];
const LB = 0.45359237;

export function AboutYou({ me, onChange }: { me: Me; onChange: (m: Me) => boolean }) {
  const [lb, setLb] = useState(true);
  const [text, setText] = useState('');
  const [said, setSaid] = useState<string | null>(null);
  const tell = (ok: boolean, words: string) => setSaid(ok ? words : 'This phone would not keep it.');
  const saveWeight = () => {
    const v = Number(text.replace(',', '.')) * (lb ? LB : 1);
    if (!text.trim() || !(v >= BODY_KG[0] && v <= BODY_KG[1])) { setSaid(`Type a weight in ${lb ? 'pounds' : 'kilograms'}.`); return; }
    tell(onChange({ ...me, bodyKg: Math.round(v * 10) / 10 }), 'Saved on this phone.');
    setText('');
  };
  return (
    <Panel id="about-you">
      <fieldset>
        <legend className={`${TYPE.heading} text-white`}>Compare me with:</legend>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {GROUPS.map((g) => (
            <label key={g} className="fel-press flex min-h-12 cursor-pointer items-center justify-center rounded-full border border-fel-wire-15 text-fel-soft [&:has(:checked)]:border-fel-cyan [&:has(:checked)]:bg-fel-wash-10 [&:has(:checked)]:text-white [&:has(:focus-visible)]:outline [&:has(:focus-visible)]:outline-2 [&:has(:focus-visible)]:outline-offset-2 [&:has(:focus-visible)]:outline-fel-focus">
              <input type="radio" name="fel-compare" value={g} checked={me.group === g} className="sr-only" onChange={() => tell(onChange({ ...me, group: g }), 'Saved on this phone.')} />
              <span className={`${TYPE.body} font-bold`}><span aria-hidden className={me.group === g ? 'mr-1.5' : 'hidden'}>✓</span>{g}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className={`${TYPE.body} mt-2 text-fel-soft`}>Stays on this device. You can change or clear it any time.</p>
      {me.group !== null && <button type="button" className={`${QUIET} mt-2`} onClick={() => tell(onChange({ ...me, group: null }), 'Cleared.')}>Clear this answer</button>}

      <div className="mt-5 border-t border-fel-wire-8 pt-5">
        <label htmlFor="fel-weight" className={`${TYPE.body} block text-fel-soft`}>Body weight, only to show a lift against it. Stays on this device.</label>
        {me.bodyKg !== null && (
          <p className={`${TYPE.body} mt-2 flex flex-wrap items-center gap-3 text-white`}>
            {me.bodyKg} kg ({Math.round(me.bodyKg / LB)} lb)
            <button type="button" className={QUIET} onClick={() => tell(onChange({ ...me, bodyKg: null }), 'Cleared.')}>Clear body weight</button>
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input id="fel-weight" inputMode="decimal" autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') saveWeight(); }} className="fel-input !w-28 !text-[18px]" />
          <button type="button" aria-label={`Unit: ${lb ? 'pounds' : 'kilograms'}. Change it`} className={QUIET} onClick={() => setLb(!lb)}>{lb ? 'lb' : 'kg'}</button>
          <button type="button" className={QUIET} onClick={saveWeight}>Save weight</button>
        </div>
      </div>
      <p role="status" className={`${TYPE.small} mt-2 min-h-5 text-fel-soft`}>{said}</p>
    </Panel>
  );
}
