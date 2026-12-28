# Design: Reputation, Rivalries, Tournament Hype and World Events

Quality plan item #69 (Phase 9), written 2026-12-22 so Phase 12 (the living world: ledger passes 13 to 15) starts from a plan.
**Design only. No code was written for this doc.** Every number in it is an `assumption:` for the owner to set.

## What this replaces

Open-world games usually make the city notice you through trouble: a wanted level, chases, chaos. FEL does the opposite. The
city notices you because you **play well, show up, and help**. Four systems carry that:

| System | The one-line idea |
|---|---|
| **Reputation** | How well a place knows you, earned by playing and helping there. |
| **Rivalries** | A named opponent who keeps coming back, remembers your last game, and gets better as you do. |
| **Tournament Hype** | The city building up to an event you entered, day by day. |
| **World Events** | Short moments where someone needs a hand: a kid who can't dunk yet, a court takeover, a storm rescue. |

## The rules all four follow

1. **Clean tone.** No crime, no police, no chases, no weapons, no injury, no damage to the city, no stealing, no betting. Nobody
   is ever afraid of the player. The worst a city person does is lose interest.
2. **Nothing can be bought.** No system here sells progress, and none pays coins, Lab Credits or XP unless the owner approves a
   reward for it later. They change what the city says and shows.
3. **No stat changes.** Reputation and hype never make the player faster, stronger or more accurate, and never touch a score.
   The server's score ceilings stay as they are.
4. **Falling is gentle.** Nothing is lost for taking a rest day or a week off. Meters drift down slowly, never to zero in one
   step, and never below what was earned for good (see each system). No line shames the player for being away.
5. **No names, no places, no ages.** City people talk about what you did ("that left-hand finish"), never who you are. A poster
   never shows a name (the rule the city's posters already follow).
6. **Under 18.** Everything is kept on the device unless the owner decides otherwise. Rivals are city characters, never other
   real players, for everyone at first and always for under-18 accounts. No chat, no message from another player.
7. **Phones first.** Each system must fit inside the city's phone budget. On a phone a reaction is a line of text, a sign, or
   one person turning to look, before it is ever a crowd.

## 1. Reputation

**What it is.** A meter from 0 to 100 **per place** (the Commons Courts, Blossom Park, the fighting quarter, the skate edge, and
so on) plus a city-wide read that is simply the average of your best three places. Five named steps the player sees, never the
raw number: **New here, Seen around, Regular, Known, Local legend**.

**How it rises.**
- Finishing a game at that place the server accepted: a little.
- Playing well there: a good Performance Grade adds more than a low one. A win adds a little on top.
- Good sport: a high Teammate grade in 3v3, finishing a game you are losing, a rematch with a rival.
- Helping: finishing a World Event at that place adds the most.
- Showing up: the first game of the day at a place counts double (one bonus a day per place).

**How it falls.**
- **Time away only.** After a week with no visit, a place's meter drifts down a point or two a day.
- It never drops below the **floor of the step you last fully earned** (a Regular stays at least Seen around), and a single
  visit stops the drift.
- **Never from losing.** A loss still counts as a game played. Reputation is not a rank.
- Quitting mid-game adds nothing for that game. It takes nothing away.

**How city people react.**

| Step | What you see and hear |
|---|---|
| New here | People carry on. One may glance over when you score. |
| Seen around | A nod as you walk up. The bleacher claps a make. |
| Regular | Someone says a line about your last game there ("nice comeback yesterday"). A spot on the sideline opens for you. |
| Known | Kids copy your last celebration. The court door's poster shows your best result there (no name). Pickup players ask you to run. |
| Local legend | A small mural or banner at the place, the crowd stands for your first make, and mentor World Events start coming to you. |

When the meter has drifted down, people do not turn cold. They say they missed you ("been a while, good to see you").

**What it never does.** It never locks a place, a game or a door. It never changes difficulty by itself. It is never shown as
a number another player can compare.

## 2. Rivalries

**What it is.** A small cast of **city rivals**, each tied to a place and a mode, each with a look, a play style and two or
three lines of voice. One becomes *your* rival there after you have met a few times. A rivalry has a **heat** from 0 to 5 and a
head-to-head record. At most three are live at once, so the player can keep track.

**How it rises.**
- **Close games.** A game decided by a basket or a round raises heat the most. A blowout either way raises it least.
- **Rematches.** Playing the same rival again within a few days.
- **Trading wins.** A rival who has both beaten you and lost to you is hotter than one you always beat.
- **Big stages.** Meeting your rival in a tournament round jumps heat a full step.

**How it falls.**
- **Time.** A rival you have not faced in two weeks cools one step a week.
- **One-sided runs.** Win five in a row against the same rival and the rivalry settles: they say so with respect ("you've got
  my number"), drop to heat 1, and a new rival steps up a few days later. Lose five in a row and the rival eases off instead of
  rubbing it in: they offer a tip, and the next game against them is tuned a little kinder.
- A cooled rivalry is **kept, not deleted**. The record stays and the rival still greets you. It can heat up again.

**How city people react.**
- **The rival** remembers the last game and says one line about it. They warm up at their place when you arrive. At high heat
  they bring a new move you have not seen from them. Win or lose, they shake hands. They never insult, threaten or follow you.
- **The crowd** fills in as heat climbs: at heat 3 a few people gather when the two of you start, at heat 5 the bleacher is
  full and split into two sides that cheer good plays by either one.
- **Posters** by the court door bill the next meeting ("Rematch at the Commons, tonight") once heat is 3 or more.

**Later, and only with the owner's go:** a rivalry with a real friend, for verified adults who both agree, never for under-18
accounts. This doc does not design that.

## 3. Tournament Hype

**What it is.** A meter from 0 to 100 **per event** (a weekend cup, a dunk showcase, a season opener at a place). It measures
how much the city is looking forward to an event **you have entered**. It links to the training countdown from item #61: the
athlete's own target date can be a city event, so the same day is counted down in both places.

**How it rises.**
- **Time.** It starts low when you enter and climbs by itself as the day gets closer. The last three days climb fastest.
- **Getting ready.** A training day in the lead-up adds to it. So does a qualifier win, and a rivalry at heat 3 or more with
  someone else in the bracket.
- **During the event.** Each round you win adds a step. A close win adds more.

**How it falls.**
- **After the event.** Win or lose, it settles down over about three days. The result stays up as a banner for a week.
- **Going quiet in the lead-up.** A few days with no play and no training lets it level off, never drop. Hype cannot be lost
  by resting before a big day.
- **Missing the event.** It fades over two days and the next event is offered, with no penalty and no scolding line.

**How city people react.**

| Hype | What the city does |
|---|---|
| Low (just entered) | A poster goes up at the venue with the date. |
| Building | People at the place mention it. A countdown sign shows the days left. |
| High (the last three days) | Banners on the street to the venue, more people at the place, the music picks up, practice crowds watch warm-ups. |
| Event day | The stands are as full as the device allows, a short walk-in, the announcer (where a mode has one) calls the rounds. |
| After | A banner with the result. A win gets a small parade of confetti and claps on the way out. A loss gets claps too, and "see you at the next one". |

**What it never does.** No entry fee, no prize pot, no wager, nothing staked. Real-money competition stays off until a legal
review, as the owner has ruled. Hype changes the mood, not the bracket.

## 4. World Events

**What they are.** Short, optional moments (two to five minutes) that turn up in the world and ask for a hand. Two families:

- **Mentor events**: someone is learning and you can teach.
- **Heroic events**: something needs doing and you can help.

Three to design first, as the plan names them:

| Event | What happens | How you do it | It ends when |
|---|---|---|---|
| **A kid who can't dunk** | A young player keeps missing at a low rim and asks how you do it. | A short teaching drill: show the steps (the run-up, the plant, the reach), then cheer their tries. Their jump gets a little better each try. | They make one, or the timer runs out and they say they will keep at it. Either way they thank you. |
| **A court takeover** | A visiting crew of players has filled the home court and the locals have nowhere to play. | A friendly challenge game: win, or play them close, and they agree to share the court. It is a game, never a fight. | The game ends. Win or close: the court is shared and both crews stay. Lose big: they offer a rematch tomorrow. |
| **A storm rescue** | Stormside weather rolls in and people and gear are caught out. | A timed run using movement only: lead people to shelter, carry gear inside, tie down a net. | Everyone is inside, or the timer ends and the city's own helpers finish the job. Nobody is ever hurt. |

**How they rise (how often they come).**
- With **reputation**: more places know you, more people ask.
- With **the story**: places that have been restored hold more events.
- With **weather and time of day**: storm events need a storm, mentor events come after school hours.
- At most one event is on offer at a time and no more than a few a day, so they stay special.

**How they fall.**
- **Walking past** an event lets it end quietly. Someone else helps. Nothing is lost, and nobody remarks on it.
- **Turning down several in a row** makes them come less often for a few days. The player is being left alone, not punished.
- **Events never fail in a way that harms anyone.** The kid keeps practising, the crews work it out, the helpers finish.

**How city people react.**
- The person you helped remembers. The kid waves next time, and after a few visits is dunking on the low rim and then on a
  higher one: a small story the player can watch.
- The place's reputation rises the most from a finished event.
- At the top reputation step, mentor events come to you: people ask you to show them something.
- Other city people saw it. A line or two the next day ("heard you got everyone in before the rain").

## How the four fit together

```
        play well, show up, help
                  |
                  v
            REPUTATION  --------> more WORLD EVENTS come to you
                  |                        |
                  v                        v
   a rival steps up (RIVALRIES)    events raise reputation the most
                  |
                  v
   a rival in your bracket feeds TOURNAMENT HYPE
                  |
                  v
   the event day: the city turns out, then everything settles
```

One loop, no dead ends: every system rises from playing and helping, falls only with time away, and none can drop the player
below what they earned for good.

## Where the data would live

| System | Stored | Where, first version |
|---|---|---|
| Reputation | One number and a last-visit day per place | On the device, beside the city's own device records |
| Rivalries | Per rival: heat, wins, losses, last-met day, last-game note | On the device |
| Tournament Hype | Per entered event: the date and the rounds won | On the device (the #61 target date already is) |
| World Events | Which events were finished, and each helped person's step | On the device |

Carrying any of this across devices for signed-in adults needs a place on the account. That is a **database change the owner
must approve**, like the story's cloud save was. Under-18 accounts stay device-only either way.

## Switch plan

Every system sits behind its own feel-panel switch, **all off by default**, in a new group **"City · reputation and events"**.
One master switch closes all of them at once. 0 always means the city exactly as it is today.

| Switch | Default | What it turns on | Needs first |
|---|---|---|---|
| `city.livingWorld` | 0 | The master. At 0 none of the below is read, drawn or stored. | nothing |
| `city.reputation` | 0 | The meter per place and its five steps (text and signs only). | `city.lifeNpcs` (shipped) |
| `city.reputationPeople` | 0 | City people's reactions to the step (nods, lines, the sideline spot). | `city.reputation`, a measured phone row |
| `city.rivals` | 0 | The rival cast, heat and records; the rival's lines. | `city.reputation` |
| `city.rivalCrowd` | 0 | The gathering crowd and the posters at heat 3 and up. | `city.rivals`, a measured phone row |
| `city.hype` | 0 | The per-event meter, the poster and the countdown sign. | an event to enter; `progress.yearGrid` for the shared date |
| `city.hypeDressing` | 0 | Banners, fuller stands, walk-in, music. | `city.hype`, a measured phone row |
| `city.eventsMentor` | 0 | Mentor events (the kid who can't dunk first). | `city.reputation` |
| `city.eventsHeroic` | 0 | Heroic events (the court takeover, then the storm rescue). | `city.reputation`; the storm needs the weather switch |
| `city.livingWorldRewards` | 0 | Any payout at all. Stays 0 until the owner approves a reward and it is decided on the server. | an owner decision |

**Order to turn them on** (each only after its proof): the master and `city.reputation` together, then mentor events, then
rivals, then hype, then heroic events, then the three "people and dressing" switches as each phone row is measured.

**Proof before a switch ships at 1.**
- A headless test that the meter rises, drifts and holds its floor from a fixed log of visits, with a control case.
- A test that no switch changes a score, a rating or a payout.
- The city's phone row measured with the switch off and on, inside budget.
- A played run on a phone and a desktop, seen by the owner: the reactions read at a glance and nothing feels like a scolding.
- A copy check: every line a city person can say is screened for tone (no shame, no threat, no name).

## Open questions for the owner

1. The step names (New here, Seen around, Regular, Known, Local legend) and the rival cast: the owner's to name.
2. Should a finished World Event pay anything (a look, season XP)? The design assumes no.
3. Should reputation ever be visible to other players (for example on a published card)? The design assumes never.
4. Rivalries between real friends for verified adults: wanted at all?
5. Account storage for adults (a schema change), or device-only for everyone at first?
