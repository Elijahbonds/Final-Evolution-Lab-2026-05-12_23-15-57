# Crews and the social layer: design (quality pass 20, audit Phase 14)

Lane `lane/quality-wave4`, 2026-12-23. Pass 20 of `docs/PASS-LEDGER.md`: "Crews and the social layer". The shared-hub server
(pass 19), live tournaments (pass 21) and the moderation policy (pass 22) are other passes; 19 and 22 are the owner's decisions.

**This pass adds no way for one person to reach another.** No invite, join, message, list of people, upload or typed word; no
route, table or network call; no age gate added, changed or read. Nothing here was seen on a screen: the pass was built headless.

Contents: §1 what exists (the audit), §2 what a crew is, §3 who may do what, §4 what was built, §5 what needs the pass 19
server, §6 what needs a schema change, §7 findings for the owner, §8 open questions.

---

## 1. What exists today (the audit)

Read from the code on 2026-12-23. "Teen" below means 13 to 17 **or an unknown age**: every age helper read treats an unknown
age as a minor (`lib/age/ageRules.ts` `isVerifiedAdultStrict`, `lib/groups/rules.ts` `ageBand`, `lib/age/arenaAgeBand.ts`).
"Verified adult" means a birth year the person typed at sign-up; there is no other check.

| Piece | Where | Who may | Stored | Free text between people |
|---|---|---|---|---|
| **Squads and teams** | `lib/groups/**`, `app/api/groups/**`, `app/squads/**`, `components/groups/**` | Squad: adults; 13 to 17 only with a guardian consent that covers squads (not live: `SQUADS_CONSENT_SINCE` is null, so every teen fails closed); under 13 never. Team: a certified coach starts one; joining runs the coach loop's teen gate (also fails closed for teens today). | `TrainingGroup`, `TrainingGroupMember`, `TrainingGroupAct` (raw SQL, `prisma/pending/2026-10-25-teams-squads.sql`; before it is applied the pages say "coming soon") | None. A squad's name is two preset words; reactions and nudges are preset keys; the act route refuses any other field. The one typed field is a **team** name, typed by a certified coach (2 to 32 characters, letters, digits, spaces and `. ' & -`, no link, no handle; no profanity screen). Members see each other's **first name** (the first word of the account name, which is typed at sign-up and not screened). |
| **Party** (up to 6) | `lib/party/social/**`, `components/party/social/**`, `server/netd/src/party*.ts`, `app/api/party/ticket`, `app/api/party/report` | Anyone, signed in or not, by a 6-character code, link or QR. A non-adult always knocks and the host admits; anyone joining a party that holds a non-adult knocks. | In memory on netd only; `PartyReport` rows if its pending SQL is applied; blocks and mutes on the device | Typed chat and voice: adults only, enforced by netd for sender and recipient. Teens: preset quick-chat and emotes. Party **names** are typed (12 characters, letters, digits, space, hyphen; no word screen). See §7 for two fields that carry text past the rule. |
| **Friends** | none | n/a | No friends list, request or follow table exists. "Friends" means the people in your party, and for profile v2 two accounts in one squad (`lib/groups/server.ts` `areSquadmates`). | n/a |
| **City presence** | `lib/adventure/city/cityPresence*.ts`, `server/netd/src/together*.ts` | Your party only, behind `city.presence` (0) | Nothing | None: position, facing, a fixed act; look colours for adults only |
| **Ladders** | `app/api/ladder/**`, `components/ladder-view.tsx` | Signed in | `LadderSeason`, `LadderEntry` | None: every other row reads "Player" |
| **Arena** | `app/api/arena/**`, `lib/arena*.ts` | Human duels, create, join and quick match: verified adults (server). Teens and unknown ages: a house rival only, entry 0. | Arena tables | None |
| **Quick match** | `server/netd/src/quickServer.ts`, `lib/net/quickMatch.ts` | Verified adults (ticket checked by netd); `net.quickMatch` ships 0 | Nothing | None |
| **Challenge links** | `lib/social/**`, `app/api/challenge/**`, `app/c/[code]` | Anyone | `ChallengeLink` (48 hours) | None shown: a verified adult's first name with their consent, everyone else "A friend" |
| **Async code challenge** | `lib/mp/**`, `app/api/v1/mp/**` | Signed in, no age gate | mp tables | No chat; both sides see the other's account name (§7) |
| **Coach and client** | `app/api/coach/**`, `ProgramMessage`, live rooms | Adult coach; a teen client needs the coach-training guardian consent (fails closed today) | `CoachClient`, `CoachingProgram`, `ProgramMessage` | Yes, by design, between a coach and a client on a program (§7 has a path that skips the roster) |
| **AI coach chat** | `app/api/coach/chat` | Adults with consent | n/a | Person to model only |
| **Creator "team" pages** | `app/team/**`, `lib/creator/**` | Public | Static catalogue; `CreatorInquiry` | Not player teams: the company's own people. The inquiry form reaches staff only. |
| **Reputation and city rivals** | `lib/reputation/**` (pass 14) | Everyone, on the device | `localStorage` `fel.reputation.v1` | None: rivals are roster characters |

### Where "crew" would duplicate "team"

Almost everywhere. A squad already has: a name from preset words, a colour key (`GROUP_COLORS`, eight), a **home court**
(`TrainingGroup.homeCourt`, a playable venue), members with roles, an invite by link, code or QR, a weekly league, a trophy shelf,
a group streak, boards and a reactions-only feed. A team is the same row led by a certified coach.

So a second "crew" table, a second invite, a second member list or a second join gate would each be a copy of something that
exists, with a second set of age rules to keep in step. **This design adds none of them.**

---

## 2. What a crew is

**A crew is a squad or a team seen as a crew.** Same row, same members, same name, same join gate. "Crew" is the word for the
group when it stands in the city: it has a home place there, a look, a standing with that place, and rivals.

| Crew thing | What it is, in terms of what exists |
|---|---|
| Name | The group's name, unchanged. A squad's is two preset words; a team's was typed by its certified coach under the team name rule. The crew card never offers a field to type one. |
| Members | The group's members. The card is handed a **count** only. |
| Home place | One of the 14 city places in `lib/reputation/places.ts`. From the group's own home court where it maps (`VENUE_HOME_PLACE` in `lib/crews/model.ts`), or picked on the device from the list. |
| Colours | One of the eight group colour keys. No new colour, no hex typed. |
| Emblem | One of twelve preset pictures (`CREW_EMBLEMS`). No upload, no drawing, no letters. |
| Crew standing | The step (New here … Local legend) the home place has for **the player on this device**. Reputation is kept per device, so no other member's step exists anywhere to read. The card says "1 of N members" in words and never shows points. A true shared standing needs §5 or §6. |
| Crew rivals | The city rivals of pass 14 (Ace, Mako, Lux …): roster characters with a home place. The ones at the crew's home place come first. **Never a real player and never another crew.** |

What a crew is **not**, in this pass or by default later: a public page, a searchable list, a place to talk, a way to find
people nearby, or a thing strangers can ask to join.

---

## 3. Who may do what

Taken from the gates that exist and `docs/OWNER-DECISIONS.md`. Where the docs are silent the stricter option is proposed and
marked **owner decision**. Nothing in this table was changed by this pass.

| Action | Under 13 | 13 to 17, or unknown age | Verified adult | Source |
|---|---|---|---|---|
| Have an account | No | Yes | Yes | sign-up gate |
| See the crew card for a group you are in | n/a (cannot be in a group) | Yes, once teens can be in a squad | Yes | this pass: the card adds no gate and shows nothing the group page does not |
| Pick the crew look on your device | n/a | Yes | Yes | closed lists; device only; nothing is sent |
| Start or join a squad | No | Only with a guardian consent that covers squads. **Not live: every teen is refused today.** | Yes | `lib/groups/gates.ts`; owner 2026-10-27 (card C08) |
| Start a team | No | No | Certified coaches only | `lib/groups/server.ts` `createGroupFor` |
| Join a team | No | Only with the coach-training guardian consent. **Not live.** | Yes | `lib/coach/teenGate.ts` |
| Type a group name | No | No (a squad's is preset) | A certified coach, for a team only | `lib/groups/rules.ts` `checkGroupName` |
| Send free text to a group | No | No | No: nobody can. Reactions and three preset nudges only | owner 2026-10-22, `lib/groups/copy.ts` `TEEN_SAFE_LINE` |
| Have scores or measured numbers shown to the group | No | No | Yes; measured numbers only with the save opt-in and the per-group switch | `lib/groups/rules.ts` `showsScores`, `sharesMeasured` |
| Be found by someone who has no code | No | No | No: no group has a public page or a search | `app/squads/[id]/page.tsx` |
| Party: voice, typed chat | No | No (preset quick-chat and emotes) | Yes | owner 2026-10-09, enforced by netd |
| Shared hub in Lanternside | No | Party only, friends only, up to 6 | Party only, up to 6 | owner 2026-11-17 and 2026-12-17 ("party only, no strangers, no public room") |
| A crew look every member sees | **owner decision** (§8.2): proposed owner or coach only, from the closed lists | | | silent |
| Crew against crew (boards, standings, challenges) | **owner decision** (§8.4): proposed never for a crew that holds a minor, and only between crews that swapped a code | | | silent |
| Crew in a live tournament (pass 21) | **owner decision** (§8.5): proposed adults-only crews until pass 22's policy exists | | | silent |

**The rule for everything later: no free text between a minor and anyone, and no way for a stranger to start contact with a
minor.** A crew that holds one member who is a minor or of unknown age is a minors' crew for every rule (`groupHasMinor`).

---

## 4. What this pass built (all switches ship 0)

Group **"Social · quality pass 20"** in the feel panel (`docs/FEEL-PANEL.md`, "quality pass 20").

| Switch | Ships | What it does |
|---|---|---|
| `crew.card` | 0 | The crew card on `/squads/[id]`, under the group header. |
| `crew.identity` | 0 | The look picker on the card: colour, emblem, home place, and a reset. Kept on the device. Needs `crew.card`. |
| `crew.rivalry` | 0 | The crew rivals on the card. Needs `crew.card`, `rep.reputation`, `rep.rivalries`. |

- `lib/crews/model.ts`: the pure model. The closed colour and emblem lists, the venue-to-place table, the home place, the
  bounded standing, the rivals order, the card.
- `lib/crews/prefs.ts`: the device store. One key, `fel.crews.v1`, versioned; ten crews at most; a value over 4,000 characters
  is never read or written; anything corrupt is a fresh start; nothing is read on the server. Only listed values are kept, so
  there is no text in it.
- `lib/crews/rivalry.ts`: the seam to `lib/reputation`'s read API, and the only file of the pass that imports it (named in
  `lib/reputation/isolation.test.ts`).
- `lib/crews/index.ts`, `lib/crews/lines.ts`, `lib/crews/switches.ts`.
- `components/crews/crew-card.tsx`, mounted by `components/groups/group-screen.tsx` with the group's id, kind, name, colour
  key, home court and `members.length`.

With `crew.card` at 0 the card returns nothing before any store is looked at. The tests read the source to hold: no network
call or route name, no text box, file input or form, no import of a server, account, party, invite, money or age module, one
storage key, one door to reputation, and no page or route under `app/` importing the pass.

**Squads and teams still wait on their pending SQL.** Where the group page says "coming soon" there is no card either, so in
production today the card has nowhere to appear even with the switch on.

---

## 5. What needs the pass 19 server

Nothing below is built. Each needs a server that holds state for more than one player, which is the owner's decision in pass 19.

1. **A shared crew standing.** Every member's step at the home place, combined. Today each device knows one member.
2. **A crew in the shared hub.** Crew colours and emblem on bodies in Lanternside (the hub is party only, up to 6). For minors
   netd drops look colours today (`server/netd/src/together.ts`); showing a crew colour there is a change to that rule.
3. **Crew against crew.** Two crews' standings side by side, a challenge between them, a rivalry that both sides see.
4. **Co-op raids** (the phase text). Pass 18 builds roaming encounters and co-op challenges for one device; a raid a crew plays
   together is the party's Start together plus a server-side result.
5. **A home court others can see is yours.** A banner at the place in the city for members who walk past.

## 6. What needs a schema change

Nothing below is built. Each is an additive change the owner would have to approve and apply.

1. **Crew look on the group row**: two nullable columns on `TrainingGroup` (`emblem`, `homePlace`), both validated against the
   closed lists on the server, as `color` and `homeCourt` are. Then every member sees one look, and the device store goes away.
2. **Reputation on the account** (pass 14's open item): without it there is no member standing to combine, on any server.
3. **A crew standing row** if it is kept, not worked out: one row per group per place, written only by the server.
4. **Crew trophies from tournaments** (pass 21): `TrainingGroupAct` already has a `trophy` kind; a new `ref` shape may do.

No change to `prisma/schema.prisma` was made or prepared by this pass.

---

## 7. Findings for the owner (not fixed here)

The audit read the existing social code end to end. These are places where what the code does is looser than the rule written
beside it. **None was changed**: each is a route, a gate or the netd server, which this pass may not touch. Lines are as read on
2026-12-23. "Read end to end" means the path was followed in the code; none was tried against a running server.

1. **A coach thread can be opened with any account, with no roster, age or consent check.** `app/api/v1/camp/plans/route.ts`
   lines 69 to 88 (and `app/api/v1/camp/templates/route.ts` lines 68 to 78): a certified facilitator with a paid plan sends any
   user id as `menteeId` and a `CoachingProgram` is made with them as the client. The other program routes check the roster
   (`app/api/coach/programs/route.ts` lines 41 to 47). Guardian consent is checked only on `activate`. Then
   `app/api/coach/messages/route.ts` (lines 16 to 21, 48 to 61) lets both sides read and write 2,000-character messages,
   checking only that the caller is the program's coach or client; the goal text (500 characters) and the coach's name also reach
   the client through `GET /api/coach/programs`. If the client is 13 to 17 this is free text from an adult the teen never
   accepted. Read end to end at the route level; whether the client screens show the thread to a teen was not checked.
2. **The party "activity" line is 40 characters of free text for every member, teens included.** `server/netd/src/party.ts`
   lines 318 to 322: `p_status` stores `cleanActivity(msg.activity)` with no check of the sender's rights, and it goes to every
   member in `p_state` (lines 123 to 126), blocks ignored. The app only ever sends "Playing X"; a hand-made frame sends anything.
   The teen rule ("no free text, enforced server-side", owner 2026-10-09) is not enforced for this field.
3. **The bracket ("cup") frame carries the host's own text to every member.** `server/netd/src/party.ts` lines 449 to 456
   relays the host's object as it is; team names in it are drawn on every member's screen (`components/hoops/last-form-bracket.tsx`).
4. **Party names are typed and not screened**, and a teen host deciding on a knock sees only that name
   (`server/netd/src/partyRules.ts` lines 167 to 170).
5. **An adult who has the code can knock on a teen's party, and a teen can knock on an adults' party.** The knock is the only
   separation (`server/netd/src/party.ts` line 170). Nobody is told anyone's age. This matches "friends-only (invited)" as
   written only if holding the code is what makes someone a friend. There is no limit on code guesses in
   `server/netd/src/partyServer.ts`.
6. **Match rooms relay any JSON with no ticket**, and the receiving game draws the remote HUD text
   (`server/netd/src/index.ts` line 83, `lib/net/play.ts` lines 338 to 352).
7. **The async code challenge has no age gate and shows each side the other's account name and user id**
   (`app/api/v1/mp/create`, `join`, `list`). The code has to be passed outside the app. Those user ids are what finding 1 needs.
8. **`POST /api/share` has no coach or age check**: any signed-in account can publish text to a public link carrying their
   account name, and it makes a public coach invite for them (`app/api/share/route.ts` lines 28 to 66).
9. **The under-13 browser block does not cover `/party`**: a blocked browser can join a party as a guest under the teen rules.
10. **Party reports have no reader**: rows are written (if the pending SQL is applied) and nothing shows them to anyone.
11. Smaller: the Arena list sends open adult duels' creator names to a teen's browser, which does not draw them
    (`app/api/arena/list/route.ts`); kicks and blocks do not follow a guest who reconnects; a group member's first name comes
    from an account name that is not screened; a team name has no profanity screen.

Findings 1 and 2 were read by the builder of this pass; 3 to 11 were read by a second reader and are reported as that reader
found them. No test was added to pin any of them: a test that holds a gap in place would fail the day it is fixed.

---

## 8. Open questions for the owner

1. **Is a crew a squad or team seen as a crew (this design), or a separate thing?** Proposed: the same thing. A separate crew
   means a second member list, invite and join gate.
2. **Who picks a crew look that every member sees** (once §6.1 exists)? Proposed: the owner or a coach of the group, from the
   closed lists only. Until then each member's pick is their own device's.
3. **The emblem list.** Twelve drafts. Approve, change or replace them. Proposed rule: objects only; no letters, numbers,
   flags, faces or hand signs.
4. **Crew against crew.** Proposed: not for any crew that holds a minor or an unknown age; for adult crews only between two
   crews that swapped a code, never a public list or a search.
5. **Crews in live tournaments (pass 21).** Proposed: adults-only crews until the pass 22 policy exists.
6. **Shared crew standing.** A server sum (pass 19) or reputation moved to the account (§6.2)? Either is a prerequisite.
7. **Crew colours on bodies in the shared hub for teens.** netd drops look colours for non-adults today. Proposed: keep it
   that way; a crew colour is a fixed key, so the owner may judge it differently from a free colour.
8. **The venue-to-place table** (`VENUE_HOME_PLACE`): 13 guesses joining the group home courts to the city's places.
9. **Rename "squad" to "crew" in the product**, or keep both words? Proposed: keep "squad" and "team" for the group, "crew"
   for the card, until the owner picks one word.
10. **Findings in §7**: which to fix, and in which pass (22 is the moderation pass). Proposed order: 1, 2, 3, 5, 8, 7.
11. **Teens in squads go-live** (`SQUADS_CONSENT_SINCE`, card C08): still waiting on the withdraw path. The crew card changes
    nothing about it.
12. **Turning the switches on**: `crew.card` needs the squads SQL applied to be visible at all; `crew.rivalry` needs
    `rep.reputation` and `rep.rivalries`.
