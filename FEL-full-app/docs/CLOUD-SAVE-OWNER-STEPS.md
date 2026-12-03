# Story cloud save: the owner's steps

**Owner, 2026-12-03** (chat, multiple choice): "Story progress only lives on one device today. Carrying it across devices for
signed-in adults needs a new database table (AdventureSave). Add it?" → **"Yes, add it."** Terms: built and tested locally
first; the live database change happens only when you run it, with these copy-paste steps; teens keep device-only saves.

Built on `lane/cloud-save`. Nothing here has touched any live database, and nothing here deploys.

## What you need to know first

- **The table already exists in the code, and probably in production.** `AdventureSave` has been in `prisma/schema.prisma`
  and in the committed Prisma client since October (ADVENTURE phase B, 2026-10-07). Its SQL is
  `prisma/pending/2026-10-07-adventure-save.sql`, and the schema comment says you applied it on 2026-10-06
  (`docs/OWNER-RUNBOOK.md` §5.1 row 12). This lane therefore adds **no** schema change and **does not** regenerate
  `public/_prisma`. Step 2 checks production, read-only, and step 3 applies the existing file only if it is missing.
- **What the table holds:** one row per account: `userId` (the key), `version` (the save format's version, 1 today), `doc`
  (the Adventure save itself, as JSON: level and XP, school, spells, training, the partner, the story's chapter, step,
  flags, worlds visited and bosses beaten, the bot battle royale tally, and two settings), and `updatedAt`. `updatedAt` is
  also the revision two devices use so that neither overwrites the other blind. The document is capped at 48 KB.
- **Who gets it:** a signed-in **verified adult** (birth year in the database, the strict rule: a year gap of more than 18).
  Teens, anyone without a birth year, and signed-out players keep the save on the device. The server refuses them before it
  reads or writes the table.
- **The switch:** `ADVENTURE_CLOUD_SAVE_ENABLED`, a server variable, off unless it is exactly `1`, `true`, `on` or `yes`.
  Off: `/api/adventure/save` is a 404 and the story page does exactly what it does today.

## The steps

Run them in the deploy tree's `FEL-full-app/` (the tree with the production env file, `docs/LANES.md` §4).

**1. Load the production database URL** (as `docs/OWNER-RUNBOOK.md` §3; it prints the length, never the value):

```sh
export PROD_DIRECT_URL="$(grep -E '^DIRECT_URL=' .env.production | head -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//')"
test -n "$PROD_DIRECT_URL" && echo "PROD_DIRECT_URL set (${#PROD_DIRECT_URL} chars)"
```

You should see `PROD_DIRECT_URL set (NN chars)`. (Use `.env.local` in place of `.env.production` if that is your tree's file.)

**2. Check whether production has the table.** Read-only: it reads the catalog and writes nothing.

```sh
npx tsx scripts/pending-sql/cli.ts plan --only 2026-10-07-adventure-save.sql
```

Read **only the line that names `2026-10-07-adventure-save.sql`**:

- `skip   2026-10-07-adventure-save.sql  — already applied` → the table is there. **Skip step 3.**
- `APPLY  2026-10-07-adventure-save.sql  — lacks 1 object(s)` → the table is missing. Do step 3.
- `STOP   2026-10-07-adventure-save.sql …` → production has part of it. **Stop and ask**; do not apply anything.

The other lines are other files and are not part of this. A `STOP` line for another file (on a throwaway database it was
`2026-10-26-payments-ready.sql`) makes the command exit 1; that is about that file, not this one.

**3. Only if step 2 said APPLY: create the table.** **[IRREVERSIBLE: the undo is a DROP]**

```sh
npx tsx scripts/pending-sql/cli.ts apply --only 2026-10-07-adventure-save.sql
```

You should see `applied  2026-10-07-adventure-save.sql`. Then run step 2 again: the line must now say `already applied`.
It creates one empty table and one foreign key to `User`. No existing table or row changes.

**4. Decide the privacy-policy line** (yours; this lane wrote no policy text). Today's policy lists "Studio projects" saved to
the account but says nothing about story saves. The facts a line would rest on are in "What the table holds" and "Who gets
it" above, plus: only that account reads it; deleting the account deletes it (the foreign key cascades, and
`lib/data-rights/registry.ts` already lists `AdventureSave` for export and erase).

**5. Merge and deploy this lane** through your usual release path (`main` is yours). The committed Prisma client is
unchanged by this lane, so there is nothing to regenerate. With the switch still off, check:

```sh
curl -s -o /dev/null -w '%{http_code}\n' https://<your site>/api/adventure/save
```

You should see `404`.

**6. Turn it on.** Add this line to the deploy tree's production env file, then deploy again (`docs/OWNER-RUNBOOK.md` §10:
server values reach production only through that file):

```
ADVENTURE_CLOUD_SAVE_ENABLED=1
```

It is read on every request on the server; there is no `NEXT_PUBLIC_` twin.

**7. Check it live.**

- Signed out, the same `curl` as step 5 now prints `401`.
- A test **adult** account: open `/play/adventure`, pick a partner, play to the first checkpoint, pause. The pause screen says
  **"Saved to your account"**. Sign in on a second browser and open `/play/adventure`: the start screen says CONTINUE at the
  same step.
- A test **teen** account (and one with no birth year): the pause screen says **"Saved on this device"**, and the second
  browser starts fresh.
- Turn the network off mid-chapter, play on, pause: "Saved on this device". Turn it back on: the next save (within 30 s, or
  at the next checkpoint) says "Saved to your account" again.

## Rollback

- **Turn it off:** remove `ADVENTURE_CLOUD_SAVE_ENABLED=1` and redeploy. The route is a 404 again and the story page is as it
  was before this lane. Every device keeps its own save. Rows already saved stay in the table, unused (and still in the
  account export and erase).
- **Remove the code:** revert this lane's merge and redeploy. No schema or client change to undo.
- **Do not drop the table** to roll back. If you ever want it gone, that is a separate decision:
  `DROP TABLE "AdventureSave";` deletes every account's saved story.

## How conflicts are settled (for reference)

The device save stays the one the game plays from. On opening the story, the page compares it with the account's copy:

- the same progress on both → nothing to do;
- only one side changed since this device last agreed with the account → that side (the newer save) wins;
- both changed, or this device never synced with this account and the two differ → the **furthest progress** wins (chapters
  finished, then the step reached, bosses beaten, XP, …); an exact tie goes to the later save.

When the account's copy replaces a device save that differs, the device's copy is kept first under
`fel.adventure.save.v1.replaced` on that device. Nothing is overwritten blind on the server either: every write names the
revision it was based on, and a stale one is refused. Offline, the device save works as before, and the next save tries
again.

## What this lane checked locally

On a throwaway Postgres 16.15 (127.0.0.1:55462, deleted afterwards), never production:

- the existing SQL file, applied to a database built from the schema without `AdventureSave`, leaves
  `prisma migrate diff --from-url … --to-schema-datamodel prisma/schema.prisma` **empty**: it creates exactly the table the
  committed client expects;
- steps 2 and 3 exactly as written above: `APPLY`, then `applied`, then `already applied`;
- the store on the real database (`lib/babylon/adventure/save/cloudStore.integration.test.ts`): revisions round-trip to the
  millisecond; of 20 writes on the same revision at once exactly one wins; of 20 first saves at once exactly one creates;
  deleting the account deletes its save.

Not checked: production itself, and a real deploy (the route is new and untested on Cloud Run).
