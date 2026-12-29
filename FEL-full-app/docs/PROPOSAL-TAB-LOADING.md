# Proposal: a waiting screen for Play, Train and Profile

Status: proposal only, 2026-12-26. Nothing here is built. It needs the owner's go, because it changes where sign-in is
checked.

## What is missing

The quality plan (Q10) asks for a branded waiting screen on every tab. `/modes`, `/learn`, `/party`, `/host`, `/join` and
`/support` have one (`loading.tsx` drawing the kit's `LoadingScreen`). The root, `/play`, `/train` and `/profile` do not.

## Why they do not

A `loading.tsx` makes Next stream the page: the status line and the waiting screen are sent first, the page after. A
page that then calls `redirect()` or `notFound()` can no longer change the status. A 404 goes out as a 200 with a
noindex tag, and a redirect becomes a redirect done in the browser about a second later.
assumption: this is from Next's documentation and this repository's code. It has not been measured on a real
`next start`; measure it on one page before acting on this proposal.

Nearly every page under the three tabs does one or the other. Counted on 2026-12-26 (`page.tsx` files):

| Section | Pages | Redirect | of which the sign-in redirect | `notFound()` |
|---|---|---|---|---|
| `app/play` | 56 | 46 | 44 | 4 |
| `app/train` | 13 | 13 | 13 | 1 |
| `app/profile` | 5 | 5 | 5 | 1 |
| whole app | 236 | 140 | 129 | 79 |

Under the three tabs, the redirects that are not the sign-in check are two: `app/play/training/page.tsx` (to `/train`)
and `app/play/tiebreak/page.tsx` (to the tiebreak's own address).
The `notFound()` pages under the three tabs are six: `app/play/shared/page.tsx`, `app/play/shared/[token]/page.tsx`,
`app/play/gb-shelf/page.tsx`, `app/play/gb-shelf/[slug]/page.tsx`, `app/train/programs/[id]/page.tsx`,
`app/profile/referrals/page.tsx`. Scripts check some of these by status (the Game Boy shelf's flag, shared links).

`tests/quality/page-states.test.tsx` already fails a `loading.tsx` placed above a page that redirects or 404s.

## The move

1. **Sign-in in middleware.** `middleware.ts` exists (today it sets security headers by route). Add: for an address
   that only a signed-in player may open (`lib/screen/config.ts` already lists them, and `isSignedInOnly()` reads it),
   a request without a session cookie is answered with the redirect to `loginPath(address)` before any page runs. The
   62 pages' own `if (!session) redirect(...)` stay as a second check; they simply stop being the first.
2. **The two plain redirects** become `redirects()` entries in `next.config`, or middleware rules.
3. **The six `notFound()` pages** keep answering 404 by one of: no `loading.tsx` above them (give each of the other
   pages' folders its own `loading.tsx` instead of one at the tab), or moving their flag checks to middleware too.
   The first is smaller and keeps the status checks the scripts rely on.
4. Then add `app/play/loading.tsx`, `app/train/loading.tsx`, `app/profile/loading.tsx` (and the root's), and extend
   the page-states test to allow them where the middleware rule covers the page.

## Risk

MEDIUM, and it touches sign-in, so it is the owner's call:
- A session cookie that exists but has expired passes the middleware and is caught by the page, which is then a
  streamed page: that visitor gets the slow, in-browser redirect. Reading the token in middleware (next-auth's
  `getToken`) closes this, at the cost of a token check on every request.
- `next.config` and middleware are part of what deploys. Verify on a real deploy, not only on the test suite.
- The invite pages (`/coach/join/...`, `/squads/join/...`) must stay open to visitors; `lib/screen/config.ts` already
  says which those are.

## Smaller alternative

Leave sign-in where it is and add a `loading.tsx` only in the folders of pages that neither redirect nor 404. Under
the three tabs that is 10 pages of `app/play` (the free games a visitor plays) and none of `app/train` or
`app/profile`, so it would not give the tabs themselves a waiting screen.
