// lane/travel, world seams: what the two pages use of Next, for the probe page only: push changes the address and tells world.tsx.
import React from 'react';
export const nav = { go: (_href: string): void => {} };
const router = { push: (h: string) => nav.go(h), replace: (h: string) => nav.go(h), prefetch: () => {}, back: () => {} };
export const useRouter = () => router;
export const usePathname = () => window.location.pathname;
export const useSearchParams = () => new URLSearchParams(window.location.search);
export default function Link({ href, children, prefetch, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; prefetch?: boolean }) {
  void prefetch;
  return <a {...rest} href={href} onClick={(e) => { rest.onClick?.(e); e.preventDefault(); nav.go(href); }}>{children}</a>;
}
