# TRUSTED_PROXY_HOPS: what to set, and how that was worked out (PASSION-6-HARDEN B1)

`lib/rate-limits/clientIp.ts` `trustedClientIp()` reads the X-Forwarded-For entry that many places from the RIGHT:
1 = the last entry, 2 = the one before it. Unset (the default) = no address, so the per-client limit is skipped and the email
and shared limits are the only ones.

## What the deploy is (from the repo)
- `firebase.json`: `hosting` with `frameworksBackend` (region us-central1). Production is Firebase Hosting (Fastly CDN) rewriting
  to the framework SSR backend on Cloud Run (`docs/OWNER-RUNBOOK.md`: "the one Cloud Run service whose name starts with `ssr`";
  `docs/LAUNCH-CHECKLIST.md` F1: served over HTTPS by Firebase Hosting).
- `lib/rate-limits/clientIp.ts` header: "Firebase Hosting in front of Cloud Run ... has to be measured on a real deploy".
  `clientIp.test.ts` already pins the expected shape: `1.1.1.1, 203.0.113.9, 35.191.0.7` with 2 hops gives `203.0.113.9`.

## What the chain looks like (evidence, and its limits)
Every proxy APPENDS the address it saw. Through Hosting the list a request arrives with is
`[whatever the caller typed...], <client>, <edge address>`. The last entry is the edge (Fastly/Google), NOT the visitor.
- A public project on the same stack (Firebase Hosting rewrite to Cloud Run) measured it live with a probe:
  `X-Forwarded-For: <client IPv6>, 74.125.209.39` (client first, Google edge last; the edge address rotated between probes,
  the shape did not). Another documents the same: Hosting appends the client, then Google's front end appends Hosting's egress.
- So for THIS repo's `trustedClientIp` the right value is **TRUSTED_PROXY_HOPS=2** (client = second from the right).
  **1 is wrong here**: it would key every visitor on the edge address, so all callers would share one bucket
  (visible, not silent: 429s for everyone once the per-client cap is hit).

## What was NOT measured
No request to this app's own deployment was made (nothing here deploys, and there is no endpoint that echoes the header, which
is the right design). The 2 is derived from the repo's stack and two outside measurements, not from a request to our service.
Also: if the `*.run.app` URL of the backend is publicly reachable, a caller who uses it skips Hosting and the entry at position 2
is then one the caller wrote; Cloud Run's own front end is the only hop it trusts. Closing that is a Cloud Run ingress setting
(owner), not code.

## How the owner confirms it (one deploy step, no code)
1. With the flag still OFF everywhere else, deploy once with `TRUSTED_PROXY_HOPS=2` through AM's ship script.
2. From two different networks (home and a phone on cellular) send 11 requests each to the live demo route with a
   valid Origin. Expect, per network: the 11th is 429 with Retry-After, and the other network is NOT blocked at the same time.
   If both networks get blocked together, the hop count is too small (the edge address is the key): set 3 and repeat.
   If a forged `X-Forwarded-For: 1.2.3.4` added by the caller does not change which bucket is hit, the count is right.
3. Only then switch `B2B_MIRROR_DEMO_ENABLED` on.
