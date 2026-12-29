# Hub Mini Control (view-only v1)

Owner, 2026-12-29, 9:31 AM PT: "His setup controlling his Mac mini beats mine tho, the hub should be able to do the same. Make mine beat his."
The reference was a third-party phone app that watches a headless Mac Mini. Mini Control is built in-house, with no third-party app or SDK.

Status: local lane `lane/hub-mini-control`, switched OFF, owner only. Not merged, not deployed. Needs Cyber review.

## Where it is

- Page: `/owner/agent-yard/mini-control` (`app/owner/agent-yard/mini-control/`). It sits under the owner-only agent yard
  path because the existing orphan-page test (`lib/nav/reachability.test.ts`) lists `/owner/agent-yard` and everything
  under it as deliberately unlinked, and this lane may not edit existing test files. A top-level `/owner/mini-control`
  would need one line added to that existing test. PM can decide.
- Snapshot API (GET only): `/api/owner/mini-control`
- Screen image API (GET only): `/api/owner/mini-control/screen`

## Gates (same pattern as the Problems & Improvements board)

- `HUB_MINI_CONTROL_ENABLED` must be exactly `1`. Default off. Any other value, or an error reading it, is off.
- The caller must be an admin session (`requireAdmin()`), in every mode, including local development.
- Any refusal is a 404, never a 403. API refusals carry `Cache-Control: no-store`.
- The page and both routes set `dynamic = 'force-dynamic'`, `revalidate = 0`, `fetchCache = 'force-no-store'`.
  The page's own HTML responses get Next's default dynamic caching header, not the plain `no-store` that the board
  lane added through `next.config.js`: adding a header rule there would change the exact list that two existing
  passion-7 tests pin, and this lane may not edit existing tests.

## What the page shows

Live memory (used, available, swap, pressure), CPU and GPU use, free disk against the heavy-job floor (16,000 MiB)
and the ship floor (24,336 MiB) with an amber alert below the ship floor and a red alert below the heavy-job floor,
the loaded local model (Qwen3-Coder on MLX port 11435, or Gemma 4 26B A4B) with live tokens/sec, the agent job
queue, the heavy-job lock (`~/Claude/locks/heavy`, used by take-heavy.sh and release-heavy.sh), and the latest
screen image, refreshed every 5 seconds while the page is open. Mobile-first, one column on a phone.

The model swap button is drawn disabled with "Needs security review", next to the memory pre-check it would use
(available memory plus the memory the loaded model would free, against the other model's approximate size).
There is no endpoint that changes anything.

## Snapshot schema

`docs/mini-control-snapshot.schema.json`; TypeScript types in `lib/hub/miniControl/types.ts`; validator in
`lib/hub/miniControl/schema.ts`. Unknown fields are dropped, bad values become null, strings lose control characters.

## Data path (v1): read a local file, no upload

The simplest safe design for v1 is that the hub reads the snapshot from a directory on the same machine:

1. `scripts/mini-control/collect.sh` on the Mini writes `snapshot.json` and `screen.jpg` into
   `~/Claude/mini-control` (files mode 600, written to a temporary name and moved into place). Committed, not run.
2. The hub reads them from the directory named by `HUB_MINI_CONTROL_SNAPSHOT_DIR` (absolute path). Reads are capped
   (64 KiB snapshot, 4 MiB image), file names are fixed, and the image must start with JPEG bytes.

There is no route that accepts a snapshot, so there is no write path and no upload token to protect.

Limit: this only works when the hub server runs on the Mini (for example the hub served from the Mini on the home
network). The live hub at go.finalevolutiongroup.com runs elsewhere and cannot read the Mini's disk. For the live
hub, a later version needs one of:

- Push: the Mini sends the snapshot over HTTPS to a new ingest route, with a dedicated Mini token kept only in the
  Mini's keychain or a file outside the repo and in the host's secret settings, compared in constant time, with a
  size cap, a rate limit, schema validation, and the newest snapshot kept in memory or a small store. This is a
  write endpoint, so it is out of scope for v1 and needs Cyber review first.
- Pull: the hub fetches from the Mini. This needs the Mini to accept inbound connections, which is worse.

Recommendation: push, only after Cyber review.

Local preview only: `HUB_MINI_CONTROL_SAMPLE=normal` or `below-floor` serves made-up sample data, and only when
NODE_ENV is not production. The page labels it "Sample data".

## Points for Cyber review

1. Auth on the snapshot and screen routes: switch exactly '1' plus admin session, 404 otherwise, no-store.
2. Screen image exposure: a screenshot of the Mini can show anything on its screen (terminals, messages, tokens).
   It is served only to the owner with no-store and nosniff, but consider redaction, capture only on demand, or
   turning capture off (`MINI_CONTROL_SCREEN=0`).
3. The collector script: it runs screencapture, reads process lists and the lock holder text, and writes to the
   output directory. Confirm it is read-only apart from its own output, and review how it would be scheduled.
4. Snapshot contents: host name, job names and lock holder are shown to the owner; confirm none can carry secrets.
5. The page path under `/owner/agent-yard/` and the page cache header difference noted above.
6. Any future push ingest route and its token handling.
