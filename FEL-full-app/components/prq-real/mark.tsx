'use client';
// The body rating as one small line, where the old PRQ badge stood (lib/prq-real/mark.ts). Nothing until it is known, and nothing for anyone
// but an adult on their own screen. `ask`: with too few tests, "Get your rating" leads to the page.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { TYPE } from '@/lib/design/type';
import { loadBodyMark, onBodyChanged, type BodyMark, type BodyWho } from '@/lib/prq-real/mark';
import { PROFILE_NAV } from '@/lib/prq-real/nav';
import { LINK } from './bits';

export function useBodyMark(who: BodyWho | null): BodyMark | null {
  const [mark, setMark] = useState<BodyMark | null>(null);
  const owner = who?.owner, group = who?.who, dobYear = who?.dobYear ?? null;
  useEffect(() => {
    setMark(null);
    if (!owner || !group) return;
    let on = true;
    const load = () => { void loadBodyMark({ owner, who: group, dobYear }).then((m) => { if (on) setMark(m); }); };
    load();
    const off = onBodyChanged(load);
    return () => { on = false; off(); };
  }, [owner, group, dobYear]);
  return mark;
}

export function BodyMarkLine({ mark, ask = false }: { mark: BodyMark | null; ask?: boolean }) {
  if (!mark || (mark.rating === null && !ask)) return null;
  return (
    <Link href={PROFILE_NAV.home} data-body-mark className={mark.rating === null ? LINK : `fel-press inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap ${TYPE.small} font-bold text-fel-soft`}>
      {mark.rating === null ? 'Get your rating' : <>Body rating <span className="tabular-nums text-white">{mark.rating}</span></>}
    </Link>
  );
}
