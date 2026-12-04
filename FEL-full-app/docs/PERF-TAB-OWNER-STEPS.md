# The PERF tab on the live site: the owner's steps

**Owner, 2026-12-03 (card v14):** the phone speed readout (the PERF tab) on the live site: **"Send me the steps; I'll set it."**
`docs/LAUNCH-CHECKLIST.md` C7 says it is not on yet. This page is the steps: two production settings, then one minute of play per
basketball mode on your phone, and the four reports pasted back.

Written on `lane/phase1-finish`. Nothing here was set, deployed or written to production by an agent. No secret is in this page:
the only value you type is your own user id, which is not a secret, and it goes in the production settings, never in the repo.

## What turns it on (read from the code)

The PERF tab (`components/perf-readout/perf-readout-tab.tsx`, mounted on every `/play` page by `app/play/layout.tsx`) uses the
feel panel's gate. It shows only when the server answers `{"enabled":true}` at `/api/feel-panel` (`app/api/feel-panel/route.ts`),
and that needs **both** of these server settings (`lib/flags.ts`):

| Setting | Value | What the code does with it |
|---|---|---|
| `FEEL_PANEL_ENABLED` | `1` | `isFeelPanelEnabled()`: on when the value is `1`, `true`, `on` or `yes` (any case). Read on every request: no rebuild needed. Off, `/api/feel-panel` says `{"enabled":false}` to everyone and reads no session |
| `FEEL_PANEL_USERS` | your user id | `isFeelPanelUser()`: a comma list of exact user ids, matched case-sensitively. It opens the feel panel and the PERF tab for those accounts and nothing else (no role, no database write) |

Notes:
- C7's line names `User.role = 'admin'` as the second setting. The code also accepts an admin, but the owner chose
  `FEEL_PANEL_USERS` on 2026-10-20 (`docs/OWNER-RUNBOOK.md` §12) because `admin` also opens the CRM and other admin pages.
  These steps use `FEEL_PANEL_USERS` and change no role.
- C7's "`lane/feel-panel` not merged" is out of date: the feel panel and the PERF tab are both in the code on
  `lane/finish-release` (`app/play/layout.tsx` mounts them). Only the two settings are missing.
- Nobody else sees the tab. It sends nothing anywhere and changes nothing in the game. It only shows numbers and copies them
  when you tap **Copy report** (`lib/babylon/core/perfReadout.ts`).

## Step 1. Copy your user id (phone or laptop, signed in)

1. Sign in on the live site, `https://go.finalevolutiongroup.com`, with the account you play on.
2. In the same browser, open `https://go.finalevolutiongroup.com/api/auth/session`.
3. The page is a short block of text. Find `"id":"…"` inside `"user"`, and copy the value between the quotes (no quotes).
   That is your user id (`lib/auth.ts` puts it there).

## Step 2. Add the two settings to production

Production reads its server settings from the live server function's environment. The deploy button
(`docs/DEPLOY-BUTTON.md`) ships that same environment again on every deploy, unless you have saved your env file in the
`FEL_PROD_ENV` secret, in which case it ships that file. So do **2a**, and also **2b** if you use `FEL_PROD_ENV`.

**2a. On the live server function (takes effect in about a minute, no deploy):**

1. Open `https://console.cloud.google.com/run?project=final-evolution-lab`.
2. Click the service in region `us-central1` whose name starts with `ssr` (there is one; it is the site's server).
3. Click **Edit & deploy new revision**.
4. On the **Container(s)** tab, open **Variables & Secrets**. Click **Add variable** twice and fill in:
   - Name `FEEL_PANEL_ENABLED`, value `1`
   - Name `FEEL_PANEL_USERS`, value: the user id from step 1
   If `FEEL_PANEL_USERS` is already there, add your id to the end with a comma, no spaces: `<old ids>,<your id>`.
5. Leave everything else as it is. Click **Deploy** at the bottom. It starts a new revision of the same build with the two
   settings added; the site stays up while it switches.

**2b. Only if you saved `FEL_PROD_ENV`** (GitHub → the repository's **Settings** → **Environments** → `production-deploy`:
the secret list shows the name `FEL_PROD_ENV` if you did):

1. Open your copy of the production env file (the one you pasted into the secret; on the Mac it is
   `mode-lanes/wt-webapp-deploy/FEL-full-app/.env.production`).
2. Add these two lines at the end, with your id in place of the placeholder, and save:
   ```
   FEEL_PANEL_ENABLED=1
   FEEL_PANEL_USERS=<your user id>
   ```
3. In `production-deploy`, click `FEL_PROD_ENV` → **Update secret**, paste the **whole** file, and save. (Without this the next
   deploy would ship the file without the two lines and turn the tab off again.)

If you ever deploy from the Mac instead (`docs/OWNER-RUNBOOK.md` §11), the same two lines go in that tree's `.env.production`
first (§10.2 already lists them).

## Step 3. Check it is on

1. Signed in, open `https://go.finalevolutiongroup.com/api/feel-panel`. It should say `{"enabled":true}`.
   - `{"enabled":false}`: the revision is not live yet (wait a minute and reload), the value of `FEEL_PANEL_ENABLED` is not `1`,
     or the id does not match exactly (it is case-sensitive; copy it again from step 1).
2. Signed out, or in a private window, the same page must say `{"enabled":false}`. That is the check that nobody else sees it.

## Step 4. Read each basketball mode on your phone

Use your everyday phone, signed in, on Wi-Fi, battery saver **off**, other apps closed. `?playtest=1` makes each run a
playtest: it pays nothing and records no session (`lib/feel-panel/sessionGate.ts`), so the minute of play costs nothing.

1. **1v1.** Open `https://go.finalevolutiongroup.com/play/onevone?playtest=1`. Tap the small **PERF** tab on the left edge
   (just below **FEEL**). A dark box opens at the top right; **Move** sends it to the bottom if it covers the score. Start the
   game, play normally for about **one minute**, then tap **Copy report** and paste it into your message to us.
2. **3v3.** Open `https://go.finalevolutiongroup.com/play/threevthree?playtest=1`. The box stays open. Play about one minute,
   **Copy report**, paste.
3. **Dunk.** Open `https://go.finalevolutiongroup.com/play/dunk?playtest=1`. Play about one minute, **Copy report**, paste.
4. **3-Point.** Open `https://go.finalevolutiongroup.com/play/threepoint?playtest=1`. Play about one minute, **Copy report**,
   paste.
5. Optional: do 1 to 4 again with the phone **sideways**. Phase 1's limits are checked both ways up, and sideways is where
   3-Point and 3v3 draw the most.

**Send back:** the four (or eight) reports as pasted text, your phone's model and its iOS or Android version, and one line on
whether the phone got warm or any mode felt slow.

### What we read in each report

| Line | What it tells us | Phase 1's target |
|---|---|---|
| `fps … · frame p50 … p95 … ms` | the frame rate and the frame time, typical and slow end | 60 fps (16.7 ms) when the phone can hold it, else a steady 30 (33.3 ms) (owner 2026-10-20) |
| `worst … ms · stalls>1s …` | the slowest frame, and freezes over a second | no frame over about 50 ms after the first 4 s of play |
| `draws … · meshes …` | the content on screen, the same numbers our phone rows hold | inside the mode's row in `lib/babylon/config/mobileBudget.json` |
| `READY … s (mode) · … s (page)` | load time | playable in 8 s on a mid-range phone (owner 2026-10-20) |

`docs/PHONE-PERF-CHECK.md` explains every line of the box.

## Undo

Remove the two variables the same way (Cloud Run → the `ssr` service → **Edit & deploy new revision** → delete them →
**Deploy**), and take the two lines out of `FEL_PROD_ENV` if you added them there. Anything the feel panel saved on your phone
stays on your phone and does nothing once the tab is off.
