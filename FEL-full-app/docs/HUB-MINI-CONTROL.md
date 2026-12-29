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
- **Owner pin (Cyber MC-6):** in addition to the admin role, the email from the server-verified NextAuth session must
  match the server-only environment variable `MINI_CONTROL_OWNER_EMAIL`. Both values are trimmed and compared
  case-insensitively. Set it to one account's email directly in the server's private runtime environment before
  enabling Mini Control. Never commit the value, log it, expose it to the browser, or use a public client variable.
  Headers, query parameters and request bodies cannot override it. If the variable is unset or blank, or the session
  has no email, everyone gets the same 404. This check applies to the page and its metadata, both API routes, and the
  heartbeat write, which checks again immediately before writing. There is no development or sample-mode bypass.
- Both API routes also require the browser header `Sec-Fetch-Site: same-origin`. A missing header or any other value is a 404.
  **Serve Mini Control only on localhost or over HTTPS.** Browsers send `Sec-Fetch-Site` only in secure contexts.
  Do not serve or open Mini Control over plain HTTP on the home network: the API requests would carry no such header
  and would get a 404, and plain HTTP would leave the traffic unencrypted. For phone access, use HTTPS.
- Any refusal is a 404, never a 403. API refusals carry `Cache-Control: no-store`.
- The page and both routes set `dynamic = 'force-dynamic'`, `revalidate = 0`, `fetchCache = 'force-no-store'`.
  `next.config.js` sends `Cache-Control: no-store` for exactly `/owner/agent-yard/mini-control` and
  `/owner/agent-yard/mini-control/`, including while the page is switched off (Cyber MC-4). Elijah approved adding
  these two paths to the pinned lists in `tests/passion-7/fee-card-page.test.tsx` and
  `tests/passion-7/fee-card-slash.test.ts`. No other existing test is covered by that approval.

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

## Screen capture and viewer heartbeat

Screen capture is **off by default** on both sides:

- The collector captures only when `MINI_CONTROL_SCREEN=1` and it is running with `--loop`.
- The server serves real screen images only when `MINI_CONTROL_SCREEN_SERVE=1`. Any other value, or an unset value,
  keeps serving off: the image route returns 404 and the snapshot reports no screen image. Local non-production
  sample mode still shows its drawn sample image.

Run the collector as `MINI_CONTROL_SCREEN=1 bash scripts/mini-control/collect.sh --loop` only after screen capture
has been approved. Without that setting, `bash scripts/mini-control/collect.sh --loop` collects system statistics
only. The loop starts a collection about every 5 seconds, leaving at least 1 second between collections if one takes
longer. A run with no arguments collects system statistics once and never captures the screen, because a single run
deletes its frame when it exits. Do not schedule single runs for screen capture; if a scheduler is approved later,
it should run one persistent `--loop` process.

Even with capture on, the collector captures only while the owner has the page open:

1. The visible page polls `/api/owner/mini-control` as soon as it mounts and then every 5 seconds, sending
   `X-Mini-Control-Poll: 1`. Only that poll, after the owner and same-origin checks, updates the modification time of
   `viewer-heartbeat` (mode 600) in the snapshot directory. Rendering or prefetching the page, opening an API URL
   directly, and loading the screen image never write the heartbeat.
2. The collector captures only if that file is a regular file no more than 15 seconds old.
3. Before the first capture of each viewing session, the collector shows a macOS notification on the Mini with
   `osascript` (`display notification`). It does not repeat the notification on every frame. When the heartbeat
   expires, the next viewing session shows a new notification. If the notification command is missing or fails,
   the collector does not capture. The script cannot tell whether macOS or the user has muted notifications, so check
   the Mini's notification settings before enabling capture. Focus mode can hide this one-time notification, so AM
   checks that it actually appears on the Mini before screen capture is turned on.
4. When capture is off, the heartbeat has expired, or capture fails, the collector deletes its own `screen.jpg`.
   If capture or downscaling fails, or the viewer leaves during capture, the collector immediately deletes the
   temporary capture. At the end of every cycle, before sleeping, it removes any remaining temporary files.
5. An exit trap deletes `screen.jpg` and temporary files whenever the collector stops normally, fails, or receives
   SIGTERM, SIGINT or SIGHUP. Stop it with one of those signals. SIGKILL or a power loss cannot run the trap and can
   leave the last frame behind. AM then confirms the collector is no longer running and removes
   `~/Claude/mini-control/screen.jpg` and any `.collect-*` temporary files. The next collector start also deletes
   leftovers, and the server still refuses frames older than 60 seconds.
6. The server refuses a screen image if its capture time or file modification time is more than 60 seconds old,
   and also if the viewer heartbeat has expired.

No LaunchAgent or permission is installed by this lane. **Installing a LaunchAgent or granting macOS Screen Recording
permission requires AM and an Elijah card.** Turning on screen capture requires its own Elijah card. Screen frames
stay off the live hub by default.

## Output labels

The host is always shown as "Mac Mini". The disk is shown as "Data volume", "System" or "Disk". Job names and the
heavy-lock holder are reduced to fixed categories: `tests`, `build`, `render`, `capture`, `model`, `release` and
`maintenance`. The collector and the server split short labels made of letters, digits, dots, hyphens and underscores
(up to 40 characters) into words and use the first matching category. Anything else becomes "job N" for a job or
"held" for the lock. The original job or lock text is never published.

The two source fields, which the page does not display, also accept only fixed values: `gpu.source` is `ioreg` or
null, and `model.tokensPerSecondSource` is `server metrics` or null.

## Data path (v1): read a local file, no upload

The simplest safe design for v1 is that the hub reads the snapshot from a directory on the same machine:

1. `scripts/mini-control/collect.sh` on the Mini writes `snapshot.json` and, only when enabled, `screen.jpg` into
   the fixed directory `~/Claude/mini-control` (directory mode 700, files mode 600). Its only accepted argument is `--loop`, and it refuses
   symbolic links. It has not been run on the Mac Mini.
2. The hub reads them from the directory named by `HUB_MINI_CONTROL_SNAPSHOT_DIR` (absolute path; set it to the
   collector's fixed directory). Reads use `O_NOFOLLOW`, check the open file, and are capped
   (64 KiB snapshot, 4 MiB image). File names are fixed, and the image must start with JPEG bytes.

There is no route that accepts a snapshot, so there is no write path and no upload token to protect.

Limit: this only works when the hub server runs on the Mini, reached on localhost or through HTTPS. The live hub at go.finalevolutiongroup.com runs elsewhere and cannot read the Mini's disk. For the live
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

1. Auth on the snapshot and screen routes: switch exactly '1' plus admin session plus `Sec-Fetch-Site: same-origin`, 404 otherwise, no-store.
2. Screen image exposure: a screenshot of the Mini can show anything on its screen (terminals, messages, tokens).
   Capture is off by default, limited to while the owner is viewing, and frames expire after 60 seconds.
3. The collector script: it runs screencapture only under the conditions above, asks the local model server which
   model is loaded, and writes to its fixed output directory. Review the viewer heartbeat and how the collector
   would be scheduled.
4. Snapshot contents: the host and disk use fixed labels; job names and the lock holder are fixed categories; source fields are fixed values.
5. The page path under `/owner/agent-yard/` and the page's scoped no-store headers. Serve the page only on localhost or over HTTPS.
6. Any future push ingest route and its token handling. Follow the push checklist in Cyber's review memo.
7. Before enabling, AM sets `MINI_CONTROL_OWNER_EMAIL` in the server's private runtime environment. This owner pin
   replaces the earlier MC-6 check for exactly one admin account. Keep `HUB_MINI_CONTROL_SAMPLE` unset in every deployed environment.
