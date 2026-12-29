'use client';
// An old typed number that never said which test it was ("4.8 sec"). The person names it, or leaves it; it is never rated on a guess.
import { useState } from 'react';
import { TYPE } from '@/lib/design/type';
import type { Unnamed } from '@/lib/prq-real/fromStored';
import { couldBe, dayWords, nameOf } from '@/lib/prq-real/screen';
import type { TestId } from '@/lib/prq-real/tests';
import { Panel, QUIET } from './bits';
import type { Body } from './use-body';

export function NameOldNumber({ u, b }: { u: Unnamed; b: Body }) {
  const [test, setTest] = useState<TestId | ''>('');
  const [bad, setBad] = useState('');
  const id = `old-${u.rating}`;
  return (
    <Panel>
      <p className={`${TYPE.heading} text-white`}>{u.value} {u.unit}, {dayWords(u.at, b.now)}</p>
      <label htmlFor={id} className={`${TYPE.body} mt-1 block text-fel-soft`}>You typed this one without a name. Which test was it?</label>
      <select id={id} value={test} onChange={(e) => { setTest(e.target.value as TestId | ''); setBad(''); }} className="fel-input mt-3 !text-[16px]" aria-invalid={!!bad}>
        <option value="">Pick a test</option>
        {couldBe(u).map((t) => <option key={t} value={t}>{nameOf(t)}</option>)}
      </select>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={QUIET} onClick={() => { if (!test) setBad('Pick a test first.'); else if (!b.settleOld(u, test)) setBad('This phone would not keep it.'); }}>Save it with its name</button>
        <button type="button" className={QUIET} onClick={() => { if (!b.settleOld(u, null)) setBad('This phone would not keep it.'); }}>Leave it</button>
      </div>
      {bad && <p role="alert" className={`${TYPE.small} mt-2 text-white`}>{bad}</p>}
    </Panel>
  );
}
