import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { MarketLoader } from './_components/loader';
import { StoreTabs } from '@/components/shop/store-tabs';

export const dynamic = 'force-dynamic';

export default async function MarketPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect(loginPath('/market'));
  return (
    <div className="bg-fel-bg">
      <StoreTabs current="/market" />
      <MarketLoader />
    </div>
  );
}
