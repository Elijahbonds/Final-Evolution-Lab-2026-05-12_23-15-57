# The library words pipeline

**Groundwork only. No exercise words were written.**

Owner, 2026-12-26. The draft exercises' cues and mistakes are heavily templated and none cites a source. Asked how
their words should be brought up to the bar before approval: **"I rewrite per exercise with sources, you or a coach
approve batches"**. Asked who reviews training knowledge alongside the owner: **"Just me for now"**.

So: an agent writes a draft for each exercise with its sources; the **owner alone** approves, a batch at a time; and
nothing unapproved is ever shown to a player.

What exists after this pass:

- this document;
- `lib/library-words/shape.ts`: the shape of a rewrite, its sources and its approval, with the one door to a
  player's screen (`publicWords`), and 17 tests. Nothing imports it. There is no data file.

The library itself (`lib/library/**`, `components/library/**`, `data/library/**`) was not touched. It belongs to the
library lane.

---

## 1. Where things stand

From `docs/LIBRARY-DRAFT-BATCHES.md` (2026-12-26):

- 5,026 entries; 873 approved; **4,153 drafts** players cannot see.
- 3,043 drafts have template words only: every line they have is also in another entry.
- 14,753 cue lines across the library are 1,942 different lines.
- An entry carries a `source` (where the entry came from: a seed row, an authoring block), which is not a citation
  for what its words claim. No entry has one.

The approval order is that file's batches: by family, clean demos first. Batch 1 is 68 strength and conditioning
drafts with a clean demo and some words of their own.

---

## 2. The shape of a rewrite

One row for one exercise in one batch (`WordsRow`).

| Field | What |
|---|---|
| `exerciseId` | The library entry's id |
| `batch` | The approval batch, as named in `docs/LIBRARY-DRAFT-BATCHES.md` |
| `words.setup` | Where to stand and what to hold before the first rep |
| `words.cues` | 1 to 3 lines to think about during the rep |
| `words.faults` | What goes wrong, and the cue that fixes it |
| `words.cautions` | When to pick an easier version |
| `citations` | The sources (below) |
| `status` | `draft` → `ready` → `approved`, or `changes`, or `rejected` |
| `writtenBy` | `agent`, or a person's name |
| `reviewer` | Who approved. Only `owner` is accepted today |
| `approvedOn` | The day |
| `approvedHash` | A fingerprint of the words at the moment of approval |
| `reviewNote` | The reviewer's note for `changes` or `rejected` |

The four `words` fields are the same fields a library entry has (`lib/library/types.ts`), so an approved row can be
copied onto its entry without translation. The words must still pass the house cue style (`lib/coach/cueLint.ts`,
enforced by `scripts/library/validate.ts`): outside the body first, no muscle to squeeze, no condition, no diagnosis,
no promise.

One source (`Citation`):

| Field | What |
|---|---|
| `tier` | `A`, `B` or `C` (§5) |
| `title`, `authors`, `year`, `publishedBy` | As published |
| `locator` | A DOI, a stable link, or an edition and page |
| `supports` | Which parts it stands behind: `setup`, `cues`, `faults`, `cautions` |
| `note` | In the writer's own words, what the source says that the lines rely on |
| `opened`, `openedOn` | The writer opened the source and read the part relied on, and when |

**The statuses.**

- `draft`: being written.
- `ready`: the writer says it is finished and every check passes. Only a `ready` row can be approved.
- `approved`: the owner approved it. The row records who, when, and the fingerprint.
- `changes`: the owner wants it changed. It goes back to `draft` with the note.
- `rejected`: the exercise's words are not to be used.

**Approval sticks to the exact words.** If one letter changes after approval, the fingerprint no longer matches and
the row counts as unapproved until the owner approves it again. The same happens if a source is removed.

---

## 3. Where it lives, with no schema change

**Proposed: one file per batch, `data/library-words/<batch>.json`, a list of rows.** Not created yet.

- It is **beside** `data/library/`, not inside it. The library builds its index from every data file under
  `data/library/` (`scripts/library/common.ts`), so a words file in there would be loaded as exercises. A test fails
  if a words folder appears under `data/library/`.
- Nothing in the app imports it. It is a working file for the writer and the reviewer.
- Git keeps the history: who changed which words, when.
- No table, no column: nothing under `prisma/` changes.

**How approved words reach an exercise** (a later step, the library lane's, not built): a script reads a batch file,
takes each row through `publicWords()`, and writes the approved words onto the entry in `data/library/**`, setting the
entry's own `review` to approved with the owner as reviewer and this batch as its batch. A row that is not approved
gives nothing, so the script cannot copy a draft. The entry's existing review status is what the library already
checks before showing an entry to a player (`lib/library/search/engine.ts` `visibleTo`,
`lib/library/server.ts`): drafts are shown only to a coach who asked for them, labelled as drafts.

So there are two gates in a row: the words gate here, then the library's own.

assumption: approving an exercise's words and approving the exercise are done together, in one sitting, per batch.
If the owner wants to approve words first and the entry later, the script writes the words and leaves the entry a
draft.

Later, if the owner wants citations shown to players ("why we say this"), the entry needs a place for them. In the
data files that is one more optional field, the way `variantOf` was added. In the `LibraryExercise` table (pending SQL,
not applied) it would be a column, which is a schema change and the owner's call. Not proposed now.

---

## 4. The review sheet

What the owner reads to approve a batch. Generated from the batch file (the generator is not built), one page per
batch, as a document or a page behind the owner's sign-in.

Top of the sheet:

```
Batch 1: Strength and conditioning, clean demo, some words of its own
68 exercises · 64 ready · 4 still draft · sources: 31 (A 6, B 21, C 4)
```

Then one block per exercise:

```
goblet-squat · Goblet Squat · family squat · demo: clean
                                                      [ ] approve  [ ] change  [ ] reject

SET-UP    now:  <the entry's current line>
          new:  <the proposed line>

CUES      now:  1. ...   2. ...
          new:  1. ...   2. ...   3. ...

MISTAKES  now:  <fault> → <fix>
          new:  <fault> → <fix>

EASIER IF now:  ...
          new:  ...

SOURCES   [B] Title. Authors, year. Publisher. Locator.   backs: cues, mistakes
              What it says, in our words.                 opened 2026-12-27
          [A] ...

CHECKS    cue style: pass · shared lines: 0 of 6 are in another entry · every part has a source: yes
NOTE      ______________________________________________
```

Rules for the sheet:

- Old and new are always side by side. The owner never approves a line without seeing what it replaces.
- "Shared lines" counts how many of the new lines also appear in another exercise. The point of the rewrite is that
  this falls; a high count is shown, not hidden.
- A row that is not `ready` is listed at the end as not ready, with why. It has no approve box.
- The owner's ticks are entered into the batch file by the pipeline's `approve()` function, which refuses anyone who
  is not a named reviewer and any row with a blocker. An agent filling in "approved" by hand does not work: the
  fingerprint and the reviewer are checked wherever the words are read.

assumption: the owner approves on a page or a document and an agent then records the ticks. If the owner wants a
screen that records the approval directly, that is an admin page under the existing sign-in, a later build.

---

## 5. Source rules

**Tiers.**

| Tier | What counts |
|---|---|
| **A** | A systematic review or meta-analysis in a peer-reviewed journal; a position stand or consensus statement from a recognised professional body in strength and conditioning or sports medicine |
| **B** | A single peer-reviewed study; a standard textbook from a recognised publisher or professional body, by edition and page |
| **C** | Published coaching material from a recognised body or a named, credentialed coach. Supporting only |

**Not a source:** a blog, a social post, a video's description, a forum, a product's marketing, another app's
exercise text, an AI model's answer, or "common knowledge".

**To be approved, a row needs:**

1. at least one source, and at least one of tier A or B;
2. every source **opened**: the writer read the part relied on, and recorded the day;
3. a source behind the cues; behind the mistakes, if any are listed; behind the cautions, if any are listed.

These three are checked in code (`approvalBlockers`). The rest are the writer's and the reviewer's discipline:

4. **Never invent a source.** If a source cannot be opened, it is recorded as not opened, and the row cannot be
   approved. A plausible-looking reference that nobody read is worse than none.
5. **Never copy wording.** A source backs a fact. The line is written fresh, in FEL's cue style. `note` is in the
   writer's own words too. This is also the copyright rule: no sentence from a book, paper or another product goes
   into the library.
6. **A source backs what it actually studied.** A study of trained adults does not back a line for a 13-year-old. If
   the entry is open to youth (`youthOk`), say in the note what the source covers.
7. **No health claims.** A source that reports injury rates does not license "prevents injury". The owner's rule
   stands: the words say what a movement builds capacity for, never what it prevents, treats or reduces the risk of.
8. **Cues are coaching, and coaching research is thin.** For many cues the honest source is tier B or C plus the
   owner's judgement. The sheet shows the tier; the owner decides whether it is enough. A cue with only a C source
   needs a second source of tier A or B somewhere in the row, or it stays a draft.
9. **Prefer the newer review** where two disagree, and say so in the note.

---

## 6. The guard: unapproved words never render publicly

`lib/library-words/shape.test.ts`. It runs with the rest of the suite.

| Check | What it pins |
|---|---|
| Every status but `approved` gives no words | `publicWords()` returns nothing for `draft`, `ready`, `changes`, `rejected`, or no row |
| "approved" typed by hand is not an approval | A row marked approved without the reviewer, the day and the matching fingerprint gives nothing |
| One changed letter hides the words | Editing any field after approval gives nothing until it is approved again |
| A removed or unopened source hides the words | |
| Only the owner approves | `approve()` refuses every other name, and any row that is not `ready` |
| Nothing reads the folder | No file under `app/`, `components/`, `lib/` or `scripts/` outside `lib/library-words/` mentions it. When the apply script is written, this check is changed **on purpose** to name that one script |
| Every words file is sound | When `data/library-words/*.json` exists, every row must have a sound shape, and every row marked approved must really be approved |
| Words never sit under `data/library/` | Where the library would load them as exercises |

What the guard does not cover, and who must: the library's own rule that a draft **entry** is not shown to players is
the library lane's (`visibleTo`), and is tested there.

---

## 7. Order of work

| Step | What | Who |
|---|---|---|
| 1 | The owner reads this file and §5's source rules, and says yes or changes them | **Owner** |
| 2 | The sheet generator and the batch file for batch 1 (68 exercises) | Build |
| 3 | An agent writes batch 1's drafts with sources, each opened | Agent; needs web access to the sources |
| 4 | The owner reviews the sheet: approve, change, reject | **Owner** |
| 5 | The apply script copies approved words onto the entries | Library lane |
| 6 | The owner looks at the approved exercises in the app | **Owner** |
| 7 | Batch 2 (1,279 exercises with template words only) is the large one. Decide after batch 1 how many a sitting can hold | **Owner** |

## Not verified

- No draft was written, so the shape has not met a real exercise or a real source. Batch 1 will test it.
- The sheet's layout is a proposal. It was not shown to the owner.
- Whether tier A and B sources exist for most of the 4,153 exercises is not known. For many accessory and sport-skill
  drills they may not. Rule 8 is where that will show.
- The apply step was designed, not built or run.
