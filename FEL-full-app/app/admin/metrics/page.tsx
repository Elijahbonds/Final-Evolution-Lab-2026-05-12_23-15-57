import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { MetricsDashboard } from '@/components/metrics-dashboard';
import { Title } from '@/components/ui/fel/title';

export const dynamic = 'force-dynamic';

/**
 * M13 Step 5 — admin metrics dashboard. Server-guards on role==='admin'.
 * All numbers are first-party, computed from our own AnalyticsEvent /
 * GameSession / User tables (see lib/metrics-rollup.ts). No third parties.
 */
export default async function AdminMetricsPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect(loginPath('/admin/metrics'));
  const role = (session.user as any)?.role;
  if (role !== 'admin') redirect('/');

  return (
    <div className="min-h-screen bg-fel-bg pb-20">
      <main className="mx-auto max-w-[1100px] px-4 py-8">
        <Title>
          GROWTH <span className="text-fel-cyan fel-glow-cyan">METRICS</span>
        </Title>
        <p className="mt-1 font-mono text-xs text-fel-white-50">
          First-party analytics — retention, virality &amp; conversion. Updated on demand.
        </p>
        <MetricsDashboard />
      </main>
    </div>
  );
}
