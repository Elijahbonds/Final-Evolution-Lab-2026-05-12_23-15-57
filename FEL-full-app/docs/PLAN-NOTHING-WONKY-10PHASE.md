# Nothing looks wonky: the people pass, ten phases (PLAN, 2026-12-30)

Owner, 2026-12-30: "Let's do a 10 phase pass upgrading the models/character and myself. The coach section avatars should
look good. Basically nothing should look wonky. Audit the whole game and repo and see what needs improvement."

This is a plan and an audit. Nothing in it is built yet except where it says so. The audit read code and docs; it
rendered nothing, so each "looks" line below is marked **code** (read from the code), **docs** (an earlier measured
audit says so) or **guess**.

## What the audit found

**The better bodies are already built and switched off.** The finished player body (`hero-one`), the finished cast
(`cast-one`), the owner's own new body (`owner-one`) and three finished rivals are in the repo behind switches at 0.
Most of this pass is finishing, showing the owner, and switching on, not new modelling.

**Coaches have no picture anywhere.** (code)
- The coach list, a coach's page and `/coach/elijah` are text only. A coach's profile has no photo field.
- A coach can upload a logo only, shown 40 px wide with no fallback.
- The roster, athlete sheet and inbox show the same grey 48 px initials circle for everyone.

**People are drawn six different ways across the app.** (code)

| Where | Drawn as |
|---|---|
| Own profile | live 3D body |
| Someone else's profile | the same grey silhouette, always |
| Athlete picker, creator card | a neon stick figure |
| Team, media kit | rounded square, gold initials |
| Party | bright circle, 32 px |
| Group video | cyan-ringed circle; one-word names give two letters here, one elsewhere |
| Story dialogue | one letter in a circle |
| Leaderboard, duel records, matchup card | name only |

The shared avatar component (`components/ui/avatar.tsx`) has no importers.

**Known body defects on record.** (docs; some may be fixed since, so each is re-checked by eye before work)
- Ten rivals have the head joint at or under the neck joint; rivals have 22 joints, one rigid hand, short arms, no face shapes.
- Jersey hem specks and a small tear; a jagged collar on one sweater; clothes look torn at the edges in the Closet.
- A pale glow on a T-shirt with the arms up.
- Hands stay rigid on ball, bar and fists (`anim.rigExtras` is 0).
- The exercise demo stage uses two plain lights; 20 of 335 weighted exercises show empty hands; some demos stand still.
- City party members are one mesh of eleven boxes.

**The wider app.** (docs and counts)
- 66 of 187 screens failed "looks finished" on 2026-11-12: small body text, too many text sizes and button looks, small tap targets.
- 258 of 1,276 switches ship off. Many are off by the owner's recorded decision; some aimed at wonky things have no recorded reason.
- 1,978 raw buttons against 24 shared ones; 34 hand-made dialogs against 1 shared.
- Phone limits are full in the city (76 of 76 draws) and the Venice hub (67 of 67).
- No hand-off records a check on a real phone.

## The ten phases

Each phase lands on its own branch behind a switch that ships 0, with tests, an old-beside-new sheet for phone and
computer, and a phone-cost note, as the nature and street sets did. Locked modes (Karate Endless, Dunk Contest, Dunk Duel,
Physics Arena) are not touched.

| # | Phase | What changes | Held by another lane? |
|---|---|---|---|
| 1 | **One face everywhere** | One shared avatar: same shape, sizes, ring and initials rule on every screen; a colour per person from their name, not one grey; a fallback when a picture fails. Replaces the stick figure and the six styles. | No: new component, one-line swaps |
| 2 | **Coach portraits** | A coach portrait on the coach list, the coach page, the roster and the inbox. A still rendered from the coach's 3D body where one exists; otherwise the phase-1 avatar. | `coach-store-v1` holds the coach page |
| 3 | **The portrait stage** | One small lit stage (key, fill, rim, soft ground shadow, the late-sun look) that renders any body to a still. Feeds phases 2, 4 and 10. Also lights the exercise demo. | `workout-moves` holds the demo files |
| 4 | **Myself** | The owner's new body (`owner-one`) checked close up: face, hair, hands, skin tone head to body. A sheet for the owner to approve. Switch-on is the owner's call. | `hero-one` lanes hold the body files |
| 5 | **The player body on** | `art.heroOne` made ready for every sport that lacks its outfit, so it can go on everywhere at once. | `hero-closet`, `swap-in` |
| 6 | **Hands and feet** | Closing fingers on ball, bar and fists (`anim.rigExtras`); feet on the floor in every mode, measured. | `rig-bar` |
| 7 | **Clothes edges** | Hem specks, collar, torn edges in the Closet, the arms-up glow. Re-measure first; fix what is still there. | `cloth-bar`, `closet-clothes` |
| 8 | **Rivals** | The 21 unfinished rivals: neck and head joints, hands, face shapes. Needs Blender work on each file. | `cast-24` |
| 9 | **Everyone else** | Other people's profiles show their own still (phase 3) if they allow it; party members in the city stop being boxes; crowd near the rim. | `city` lanes |
| 10 | **By eye, on a phone** | Every character screen walked on a real phone and a computer; a punch list; nothing closes on a rig picture alone. | No |

Phases 1 and 3 are free of other lanes and unblock the most, so they go first. Phases 4 to 8 touch files other lanes
hold; the coordinator confirms those rows are closed before work starts.

## Decisions only the owner can make

1. **Coach portrait: photo, 3D still, or both?** Recommended: both. A coach may upload a photo; without one, the still from their body; without a body, initials.
2. **Other people's bodies on their profiles.** Showing someone's body to others is a privacy choice. Recommended: off unless the person turns it on.
3. **Switching on `art.heroOne` and `art.ownerOne`.** The record says the owner sees his new body first. Phase 4 makes the sheet for that.
4. **Photo upload for coaches** needs a database field. Schema changes wait for the owner by standing rule.

## Not in this pass

Screens (text sizes, buttons, dialogs) are the Every-Screen plan's. The open world's blocky pieces are the code-made
sets' (nature and street done; buildings, roads, docks, cliffs, vehicles next).
