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
dunkduel, contest modes), KarateEndlessMode, RimPlay.ts, HoopJuice.ts or AI Studio, or another file on the standing
locked list. A scope that is absolute, climbs out with `..`, or is not a plain relative path is rejected too.

Dry-run only: the proposal is saved into the request's own queue file. No worktree, branch, command or git action
happens, and model output is only parsed as JSON, never run.

The model address must be plain http on loopback (127.0.0.1, localhost or [::1]). No key or secret is read or sent,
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
| `HUB_CHANGE_QUEUE_MODEL_BASE_URL` | `http://127.0.0.1:11435` |
| `HUB_CHANGE_QUEUE_CODE_MODEL` | `qwen3-coder` |
| `HUB_CHANGE_QUEUE_SUMMARY_MODEL` | `gemma-4` |

The owner pin is `MINI_CONTROL_OWNER_EMAIL`, shared with Mini Control.
