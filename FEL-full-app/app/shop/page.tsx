import { v2GlassPageProps } from '@/lib/ui/visualV2Glass';
import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { ShopView } from '@/components/shop-view';
import { StoreTabs } from '@/components/shop/store-tabs';
import { UnifiedShopDoor } from '@/components/shop/unified-shop-door';
import { WalletBalances } from '@/components/shop/wallet-balances';
import { ExchangeWidget } from '@/components/wallet/exchange-widget';
import { LedgerHistory } from '@/components/wallet/ledger-history';
import { purchasesEnabledFromEnv, shardSaleCopy } from '@/lib/wallet/purchases';
import { allowlistPermits } from '@/lib/payments/allowlist';
import { DEFAULT_REWARD_RULES, REASON } from '@/lib/wallet/reward-rules';
import { isP7MeAndShopOn } from '@/lib/ui/phase7/switches';
import { p7CurrencyUnit } from '@/lib/ui/phase7/plainWords';

export const dynamic = 'force-dynamic';

export default async function ShopPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect(loginPath('/shop'));
  if (isP7MeAndShopOn()) {
    const shardCopy = shardSaleCopy(purchasesEnabledFromEnv() && allowlistPermits('shards'));
    const unit = p7CurrencyUnit();
    const lc = (code: string) => `+${DEFAULT_REWARD_RULES[code]?.baseAmount ?? 0} ${unit}`;
    return (
      <div {...v2GlassPageProps('menu')} className="min-h-screen bg-fel-bg pb-20">
        <UnifiedShopDoor
          storeSlot={<ShopView />}
          walletSlot={
            <div>
              <WalletBalances
                earn={[
                  { label: "Today's drill", amount: lc(REASON.DAILY_DRILL_COMPLETE), href: '/train/today-drill' },
                  { label: 'Bring a friend through week one', amount: lc(REASON.REFERRAL_WEEK_ONE), href: '/profile/challenges' },
                ]}
                spend={[{ label: 'Coin Store', href: '/store' }, { label: shardCopy.walletShardButton, href: '/shop/shards' }]}
              />
              <ExchangeWidget />
              <LedgerHistory />
            </div>
          }
        />
      </div>
    );
  }
  return (
    <div {...v2GlassPageProps('menu')} className="min-h-screen bg-fel-bg pb-20">
      <StoreTabs current="/shop" />
      <ShopView />
    </div>
  );
}
