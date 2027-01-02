# Hub Change Queue

P1a. Owner-only page at `/owner/change-queue` where the owner types a game change and sees how it would be split
into small jobs. Everything is behind `HUB_CHANGE_QUEUE_ENABLED`, which ships off: only the exact value `1` turns
it on, and anything else is a 404, the same as Mini Control.

## Gates

- Switch: `HUB_CHANGE_QUEUE_ENABLED` exactly `1`.
- Owner: the same pinned-owner check Mini Control uses, `requirePinnedMiniControlOwner()` in
  `lib/hub/miniControl/access.ts` (admin session whose email matches `MINI_CONTROL_OWNER_EMAIL`). It is imported,
  not copied.
- API calls must be same-origin (`sec-fetch-site: same-origin`). Every answer carries `Cache-Control: no-store`,
  and the page and routes set `force-dynamic`, `revalidate = 0` and `fetchCache = 'force-no-store'`.

## L1 Intake

The owner types a change (up to 4,000 characters) and may attach one screenshot. The screenshot must be PNG, JPEG
or WebP by its magic bytes, up to 5 MiB. Requests are stored as files, with no database table and no migration:

- `<dir>/<id>.json`: one request per file
- `<dir>/<id>.png|.jpg|.webp`: its screenshot

`<dir>` is `HUB_CHANGE_QUEUE_DIR` when set (absolute), otherwise `~/Claude/change-queue/`. Ids are made on the
server (`cq-<time>-<8 hex>`) and any id from a request must match that pattern, so no request can choose a path.
Files are opened without following symbolic links and must be regular files with one link.

## L2 Splitter (dry-run)

The code model proposes at most 5 jobs, each with a file scope. The summary model then writes a plain-words
summary. The two calls run one after the other, never together, and a lock file in the queue folder keeps two
splits from running at once.

The repo has no separate agent-split module. The "at most 5" rule comes from the hub's own swarm rule in
fel-agent-hub (`wakeprompt.ts`: "Split a job: break a big request into at most 5 pieces with no overlap").

A job is rejected when its scope, title or detail touches the dunk (DunkMode.ts, DunkContact.ts, app/play/dunk/**,
dunkduel, contest modes), every path containing "karate" (case-insensitive), RimPlay.ts, HoopJuice.ts or AI Studio, or another file on the standing
locked list. A scope that is absolute, climbs out with `..`, or is not a plain relative path is rejected too.

Dry-run only: the proposal is saved into the request's own queue file. No worktree, branch, command or git action
happens, and model output is only parsed as JSON, never run.

The model address is pinned to `http://127.0.0.1:11440`; any other configured address is refused. Both calls use only
the model snapshot `/Users/elijahbonds/models/qwen3.5-9b-mlx-4bit-938d891`. Before each call, the queue checks that nothing is serving on
`127.0.0.1:8082` (Flint), without starting or stopping anything, and checks that `/v1/models` lists only the pinned
snapshot or `mlx-community/Qwen3.5-9B-MLX-4bit`, by exact match. If a check fails, the call returns a fixed error code
and the request is left unchanged. No key or secret is read or sent,
and prompts hold only the request text and the proposed jobs.

## L5 Review

For each request the page shows the proposed jobs and rejected jobs, before/after slots labelled
"dev-server shots" (filled in P1b), test counts (P1b), and the summary. **Keep** marks the request ready for the
normal push GO by changing its queue file only. **Undo** is disabled in P1a and comes in P1b. Nothing here
touches main.

## Settings

| Name | Default when empty |
| --- | --- |
| `HUB_CHANGE_QUEUE_ENABLED` | off |
| `HUB_CHANGE_QUEUE_DIR` | `~/Claude/change-queue/` |
| `HUB_CHANGE_QUEUE_MODEL_BASE_URL` | `http://127.0.0.1:11440` |
| `HUB_CHANGE_QUEUE_CODE_MODEL` | `/Users/elijahbonds/models/qwen3.5-9b-mlx-4bit-938d891` |
| `HUB_CHANGE_QUEUE_SUMMARY_MODEL` | `/Users/elijahbonds/models/qwen3.5-9b-mlx-4bit-938d891` |

The owner pin is `MINI_CONTROL_OWNER_EMAIL`, shared with Mini Control.

## Storage and security

- One lock serializes creating, splitting and keeping requests. Each update rereads the request after taking the lock.
  Keep sends a hash of the proposal the owner reviewed and checks its file scopes again.
- Owner text and model output are scrubbed of recognizable secrets before every write and before model calls.
  Failed splits store only fixed error messages.
- Upload and model-response bodies are counted while streaming and cancelled as soon as they exceed their limits.
- Screenshots (up to 25 million pixels) are re-encoded with the installed `sharp` package, applying orientation and
  removing EXIF, GPS and other metadata. If `sharp` is unavailable, screenshots are refused. At most two uploads run
  at once.
- The queue folder must be outside repositories and public folders, owned by the current user, with permissions 0700.
  Queue files must belong to the same user and have permissions 0600. Other permissions are refused, not changed.
- Retention is 30 days from creation. Expired requests are hidden and cannot be shown, split or kept. Nothing is
  deleted automatically: the owner removes expired files manually. The queue holds at most 200 requests, including
  expired ones that have not been removed. Each request file is at most 64 KiB.
- Model output must match `{"jobs":[{"title":"...","detail":"...","scope":["..."]}]}` exactly. At most five rejected
  jobs are stored; any more are only counted.
- Scopes are normalized. Broad parent folders, folders containing locked or restricted files, symbolic links, tests,
  repository configuration, database migrations, authentication and access control, and the change queue itself are
  rejected.
- Split and Keep require `Content-Type: application/json`. Screenshot responses include `Content-Disposition`.
- `next.config.js` adds `Cache-Control: no-store` for the page with and without a trailing slash.
