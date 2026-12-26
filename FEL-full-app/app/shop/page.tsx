import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { ShopView } from '@/components/shop-view';
import { StoreTabs } from '@/components/shop/store-tabs';

export const dynamic = 'force-dynamic';

export default async function ShopPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect(loginPath('/shop'));
  return (
    <div className="min-h-screen bg-fel-bg pb-20">
      <StoreTabs current="/shop" />
      <ShopView />
    </div>
  );
}
