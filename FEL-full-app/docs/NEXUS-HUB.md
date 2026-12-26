# Nexus and the Hub

Owner, 2026-12-25: "Connect Nexus and the Hub, I should be able to make meaningful additions that way."

This is the first real connection. You ask an agent in the FEL Hub for an addition. The agent answers with a **Nexus
request**. You paste that answer into Nexus Studio, read what it will do, and apply it as one undo step. Nothing is published
by any of this. Nothing is deployed and no switch was turned on.

## How it works, end to end

1. **Ask in the Hub.** For example: "@gameplay give me a night beach look for the volleyball venue" or "@gameplay draft a
   small target game, twelve shots, win at 80". The agents `lead`, `gameplay`, `art-3d` and `qa` know how to answer.
2. **The agent replies** with a short summary and one block of JSON, the Nexus request. It says what kind of thing it is
   (a venue look or a small game), which venue or game type it is for, a title, and a list of edits.
3. **Copy the whole reply.** Open Nexus Studio, go to **AI builder**, and find **Paste from Hub** below the AI panels. Paste,
   then press **Check it**.
4. **Read the review.** It has two lists:
   - **Will apply**: one line for each thing that will happen.
   - **Not applied as written**: everything that was dropped, clamped, ignored or refused, each with its reason. If the
     agent asked for something the Studio does not have, you see it here. Nothing is left out silently.
   A game request also shows two rounds played by the test bot.
5. **Press Apply as one step.** A venue request opens the venue so you can look at it. One press of **Undo** takes the whole
   request back.
6. **Preview and decide.** Play-test it, change it by hand, or undo it. Publishing is still your own step in the Studio and
   still needs a phone measurement. A request cannot reach it.

You can also check a request without opening the Studio:

```
npx tsx scripts/nexus-hub-request.mts reply.md                          # print the review
npx tsx scripts/nexus-hub-request.mts reply.md --out draft.nexus.json   # also write a project the Studio can import
```

It exits with 0 when a draft remains and 1 when nothing valid is left. Two example replies are in `drafts/examples/`.

## What a request can do today

**A venue look** (`"kind": "venue"`), for one of the four venues the Studio has: Tiebreak, Football Rush, Volleyball, Derby.

- Change the mood, sky, backdrop, ground colours, weather, intro and floor.
- Place anything from the Studio's catalog: lights, crowd stands, trees, props, ground marks. Singly, in rows, or as stamps.
- Add presentation scripts, such as "cheer and show a banner when I win a point". Scripts cannot change a score or a rule.
- Cast one of your project's characters by the name you gave it.
- If the open venue is that venue, it is changed. If another venue in the project is, that one is opened and changed.
  Otherwise a new venue is added. All of it is the same single undo step.

**A small game** (`"kind": "mode"`), of the one game type the Studio has: Target Attack (aim, then time a power meter, at
targets on a board).

- Set the round (shots or seconds), the combo, the win line, the distance and the board size.
- Add still, pop-up and sliding targets, and up to four rules.
- It becomes the project's made game, or changes the one already there.
- It applies only where made games are switched on (`STUDIO_MODES_ENABLED`). Where they are off, the review still runs and
  says the request cannot be applied there.

## What a request cannot do

- **Publish, approve, deploy or switch anything on.** A request that tries is listed as refused. It does not add to the
  published venues (`lib/nexus-studio/published/index.ts`) or the approved made games (`lib/nexus-studio/madeGames.ts`).
- **Run anything.** A request is data. It is read field by field through the same checks CELL's answers go through. No code,
  no HTML, no links, no file paths. A name with markup in it, or a word the game's screen refuses, is not used.
- **Go past the limits.** 40 edits, 80 placed objects, 4 scripts and 6 stamps in a venue request. 16 targets and 4 rules in
  a game. Numbers out of range are clamped and the review shows both numbers.
- **Call a model or the network.** The Studio panel and the command line tool send nothing. They work with the AI builder off.
- **Give rewards.** A made game is practice only: no XP, no currency, nothing posted.
- **Change the real modes.** No rule, score, speed, timing or camera number of the game's own modes can be reached.

## Not covered yet

These have no Nexus format today. An agent is told to say so rather than guess. A request that names one is refused with
that reason.

| Content | Why it is not covered | What it would need |
|---|---|---|
| **Basketball courts** (1v1, 3v3, the 5-on-5 at Evolution Rec) | The basketball modes do not load a Studio venue. Their courts, lights and sound live in `lib/babylon/court` and `lib/babylon/scene`, tuned by hand. | A play-test target row for each court (`targets.ts`), each mode reading `studioVenueFor`, a measured playing area for the publish gate, and a fairness review before a cast wears its own build there. This is the smallest next step, because the venue vocabulary already exists. |
| **Monsters and creatures** | There is no monster document. The owner chose a code-built maker that turns a drawing into a 3D monster, and it does not exist yet. | The maker first. Then a monster format (body parts, sizes, colours, stage), a sanitiser, a preview, and its own request kind. Hitbox, reach, speed and health must stay out of it. |
| **Story chapters** | Story names and words are yours to approve on a card. The chapter data is not a Studio document. | A chapter format that carries only structure (beats, places, who is present) with text kept as `[DRAFT]` until you approve it, and a review screen for it. Agents are told never to invent story names or words. |
| **New 3D models and sounds** | A request can only place what the catalog already has. | An asset pipeline with size and phone-budget checks, then new catalog entries. |
| **A second game type** | Target Attack is the only made-game archetype. | A new archetype in `modeDef.ts` with its own interpreter, bot and vocabulary. |

## How the two repositories stay in step

The Hub is a separate repository, so it carries a copy of the agents' instructions.

- The instructions are generated in the game: `lib/nexus-studio/hubSkill.ts`, function `hubSkillText()`. They reuse the exact
  vocabulary text CELL is given, so there is one source.
- `npx tsx scripts/nexus-hub-skill.mts` prints them. `--hub-file` prints the Hub's file. `--check <path>` compares the Hub's
  file with what the game generates.
- Both repositories pin the same sha256 of the text. If a vocabulary changes in the game, `hubSkill.test.ts` fails until the
  snapshot is regenerated, which is the reminder to regenerate the Hub's copy. If the Hub's copy is edited by hand, the Hub's
  own test fails.
- Cost: the instructions are about 11,700 characters, about 3,000 tokens, on every wake of the four agents that carry them.
  The Mac Mini agents do not carry them.

## Where the code is

| File | What |
|---|---|
| `lib/nexus-studio/hubRequest.ts` | The request, `parseHubRequest`, `reviewHubRequest`, the draft project, the review as text |
| `lib/nexus-studio/hubSkill.ts`, `hubSkill.snapshot.txt` | The agents' instructions and their pinned copy |
| `lib/nexus-studio/hubCli.ts`, `scripts/nexus-hub-request.mts` | The command line review |
| `scripts/nexus-hub-skill.mts` | Print, regenerate and compare the instructions |
| `components/nexus-studio/hub-paste-panel.tsx` | Paste from Hub, in the AI builder track |
| `scripts/nexus-hub-request-tests.ts` | The headless suite: good, hostile and prose-wrapped requests |
| `scripts/probes/nexus-hub/paste-probe.mts` | The real Studio in headless Chromium: paste, apply, undo, with screenshots |
| `drafts/examples/` | Two example replies. Drafts, registered nowhere |

## Known limits of this first step

- **You carry the reply across by hand.** The Hub has no "send to Studio" button and the Studio does not read the Hub. That
  keeps the Hub's rule that agents get no new reach. A copy button on the Hub page would be the next small step.
- **One request per reply, 4,000 characters per reply.** A large venue needs several requests, applied one after another.
- **The review does not run the publish gate.** It does not check that an object sits outside the playing area or the
  camera's view. The agents are given each venue's playing area, and the Studio's own publish step still checks it.
- **The word screen is the party chat's list** (`shareScreen.ts`), the same one share links use.
- **A game request changes the project's first made game.** The Studio edits one made game per project today.
