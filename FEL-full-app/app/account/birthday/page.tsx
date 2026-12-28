import { notFound, redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { isBirthDateEnabled } from '@/lib/flags';
import { loginPath } from '@/lib/auth/safeNext';
import { birthdayWouldMatter, prismaBirthStore } from '@/lib/age/accountBirth';
import { BIRTHDAY_WORDS as W } from '@/lib/age/birthdayWords';
import { BirthdayForm } from '@/components/account/birthday-form';
import { Title } from '@/components/ui/fel/title';

export const dynamic = 'force-dynamic';

/**
 * Add a birthday to an account that has only a birth year. A 404 while BIRTH_DATE_ENABLED is off (lib/flags.ts).
 * The page is never sent the year or the date: only whether there is anything to ask.
 */
export default async function BirthdayPage() {
  if (!isBirthDateEnabled()) notFound();
  const session = await getServerSession(authOptions);
  const id = (session?.user as { id?: string } | undefined)?.id;
  if (!id) redirect(loginPath('/account/birthday'));
  const store = prismaBirthStore(prisma);
  const ask = birthdayWouldMatter(await store.readYear(id), (await store.readDate(id)) !== null);
  return (
    <main className="mx-auto max-w-xl px-4 py-6 text-white" data-birthday-page>
      <Title>{W.title}</Title>
      {ask ? (
        <>
          <p className="mt-3 text-sm">{W.lead}</p>
          <p className="mt-2 text-sm text-fel-white-70">{W.once}</p>
          <p className="mt-2 text-sm text-fel-white-70">{W.privacy}</p>
          <BirthdayForm />
        </>
      ) : (
        <p className="mt-3 text-sm" data-birthday-not-needed>{W.notNeeded}</p>
      )}
    </main>
  );
}
