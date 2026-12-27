import Link from 'next/link';
import { isP7PurpleGlassOn } from '@/lib/ui/phase7/switches';

export function MeTopBar() {
  const glass = isP7PurpleGlassOn();
  const pillCls = glass
    ? 'p7-glass-pill inline-flex min-h-[44px] items-center justify-center px-4 text-sm font-semibold text-white'
    : 'inline-flex min-h-[44px] items-center justify-center rounded-full border border-fel-wire-15 bg-white/[0.06] px-4 text-sm font-semibold text-white';

  return (
    <nav aria-label="Me quick actions" data-testid="p7-me-top-bar" className="mb-5 flex flex-wrap gap-2.5">
      <Link href="/profile/edit" className={pillCls}>
        Edit Profile
      </Link>
      <Link href="/account" className={pillCls}>
        Settings
      </Link>
      <Link href="/account#accessibility" className={pillCls}>
        Accessibility
      </Link>
    </nav>
  );
}
