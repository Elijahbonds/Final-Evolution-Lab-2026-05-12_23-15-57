// On Edit profile, where the old attribute form was (prq.realOn 1): the way to the body tests, which have their own place to type a result.
import Link from 'next/link';
import { TYPE } from '@/lib/design/type';
import type { BodyWho } from '@/lib/prq-real/mark';
import { PROFILE_NAV } from '@/lib/prq-real/nav';
import { LINK } from './bits';

export function TestsWayIn({ who }: { who: BodyWho['who'] }) {
  return (
    <section id="measure" className="mt-10 scroll-mt-20">
      <h2 className={`${TYPE.heading} text-white`}>Your body tests</h2>
      <p className={`mt-1 ${TYPE.body} text-fel-soft`}>Every test, how to do it, and the place to type your result.</p>
      <Link href={PROFILE_NAV.home} className={LINK}>{who === 'adult' ? 'Open your body rating' : 'Open your body results'}</Link>
    </section>
  );
}
