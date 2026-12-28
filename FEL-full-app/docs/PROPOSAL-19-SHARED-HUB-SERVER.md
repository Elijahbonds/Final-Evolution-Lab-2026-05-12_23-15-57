# Proposal 19: an authoritative shared-hub server (many players in one place, reconnects)

Pass 19 of `docs/PASS-LEDGER.md` (audit Phase 14). Written 2026-12-23. **A proposal only: no code, config, server or
deploy was touched.** Nothing here was run; every claim about the code cites the file it was read from, and every
price is an assumption to check.

## Summary

The owner already picked the shape: a shared hub in Lanternside, **your party only, friends-only, up to 6, no strangers,
no public room** (`docs/OWNER-DECISIONS.md` 2026-11-17, 2026-12-08 item 5; `docs/QUALITY-PLAN-ITEMS.md` Phase 14). Most
of that is already built and switched off: the party is the hub's room, and members' places in the city are relayed
through netd behind `city.presence` (0) (`lib/adventure/city/cityPresence.ts`, `server/netd/src/together.ts`). What is
missing is **authority**: netd relays what each page says and keeps nothing, so it cannot check a move, hand a late
joiner the room's state, own anything two players both touch, or survive its own restart. The recommendation is to
**extend netd** in small steps (no new vendor, no new dependency), to **fix six netd safety findings first**, and to
make the first version the smallest one: turn on what is built, then add server-kept places and a snapshot on join.
The cost is the same one small always-on server netd already needs; the figures below are rough and unverified.

## The decisions (pick one each; the first option is the recommendation)

**D1. Which architecture?**
- a. **Extend netd (Recommended).** Same service, same ticket, same teen rules, no new vendor or dependency.
- b. A managed realtime service. Less server code to own; a new vendor, a new dependency, teens' data at a third party.
- c. Peer-hosted with a relay. Cheapest to run; the server can no longer enforce the teen rules or hide players' network addresses from each other.

**D2. What is the server the authority for?**
- a. **Places, membership and shared claims (Recommended):** where each member is (checked for speed and bounds), who is in the hub, and who holds a seat or a bench spot. No physics.
- b. Places and membership only (the smallest; shared things stay per device).
- c. A full simulation on the server (headless engine and physics). `server/netd/README.md` calls this "a much larger build".

**D3. The first version.**
- a. **Step 0 then step 1 (Recommended):** fix the safety findings, redeploy, two-phone test, turn on `city.presence`; then server-kept places and a join snapshot.
- b. Step 0 only for now (what is built, made safe and switched on).
- c. Wait and build D2's full list before anything is switched on.

**D4. How long is a dropped player's place held?**
- a. **30 seconds, as today (Recommended)** (`RESUME_GRACE_MS`, `server/netd/src/partyRules.ts`).
- b. 2 minutes (kinder to a phone that switched apps; a ghost figure stands longer).
- c. 5 minutes.

**D5. What happens when the server restarts (a deploy or a crash)?**
- a. **The party ends and the page says so, with one tap to start a new one (Recommended).** Nothing new to run or pay for.
- b. Keep party membership in a small shared store so a restart is a blip. A new paid service and a new dependency.

**D6. Who may enter the hub?**
- a. **Signed-in accounts only; guests may not; the under-13 block covers it (Recommended, the stricter option).** A kick and a report then name an account.
- b. As the party today: anyone with the code, guests included, under the teen rules.

**D7. Mixed ages in one hub.** This is decision M4 of `docs/PROPOSAL-22-TEEN-SAFE-MODERATION.md`; answer it there. Until it is answered, the hub follows the party's rules as built.

**D8. The capacity limit at launch.**
- a. **One server instance, a tested cap on hubs, and "the city is full, play solo" past it (Recommended).** The cap comes from the load test in §9, not from a guess.
- b. Build multi-instance from the start (needs a shared registry: cost and a dependency).

**D9. Who pays attention to it?**
- a. **An uptime check and an error alert on netd through Google Cloud monitoring (Recommended)**, as already decided for the app (owner 2026-10-20, "uptime check + error-spike alerts via Google Cloud monitoring (no new service)").
- b. No monitoring until there are players.

---

## 1. What is decided already (not re-asked)

| Decided | Source |
|---|---|
| The hub is your party: no strangers, no public room, up to 6 | `docs/OWNER-DECISIONS.md` 2026-11-17 ("Who is in your Venice: your party only"), 2026-12-08 item 5, the 2026-12-17 city-c10 entry ("decision 22") |
| Teens (under 18 or unknown age): friends-only parties, no voice, no free text, presets and emotes only, enforced by the server | owner 2026-10-09 |
| netd changes are additive; the owner redeploys netd, an agent never does; the page must keep working against the old netd | owner 2026-10-09, 2026-11-21 |
| Nothing said is recorded or stored | owner 2026-10-09 |
| A teen's look never leaves their device | `server/netd/src/togetherRules.ts` (`TEEN_DEVICE_LOOK_EVERYWHERE`), city-c10 entry |
| The netd redeploy is "later"; `city.presence` stays 0 ("together = later") | owner 2026-12-01; city-finish entry 2026-12-17 |
| New database tables one at a time, each asked first | owner 2026-12-08 item 9 |
| No dependency without asking | `docs/AGENT-OPERATING-RULES.md` |

## 2. What netd does today

Read from `server/netd/src/**` on 2026-12-23. netd is one Node process with the `ws` library on Cloud Run
(`server/netd/README.md`, `server/netd/Dockerfile`). The Next.js app cannot hold a socket: it runs as 1 to 4 stateless
instances (`firebase.json`: `minInstances` 1, `maxInstances` 4), which is why netd exists.

| Piece | What it does | Where |
|---|---|---|
| Match rooms | Up to 6 peers. The first in holds "authority" (their browser runs the game). The server stamps every frame with the real sender and relays it. A silent peer is dropped after 10 s. An empty room is collected after 60 s. | `room.ts`, `index.ts` |
| Parties | Up to 6. Server-assigned member ids. Host-only kick, crown transfer, let-in, Start together. A knock for any non-adult and for any party holding one. Rate limits per member per kind. Block and report. | `party.ts`, `partyRules.ts`, `partyServer.ts` |
| Who is an adult | Only from a ticket the app signs (10-minute life) from the birth year in the database. No valid ticket means teen rules. | `ticket.ts`, `app/api/party/ticket/route.ts` |
| Reconnect (party) | A dropped member keeps their place and crown for 30 s; the page presents a resume secret and takes the same member back. | `party.ts` `connect`/`disconnect`/`sweep`; `lib/party/social/client.ts` |
| Reconnect (match room) | The client retries with a backoff and rejoins as a peer. There is no resume: a peer silent for 10 s has left. | `lib/net/NetdTransport.ts`, `room.ts` |
| Host handover | Party: the longest-present member by join order, preferring one who is connected. Match room: see the finding in §11. | `party.ts` `nextHost`; `room.ts` `leave` |
| City presence | `p_city {x, z, yaw, act, look?}`: clamped to the city's box, rounded to 5 cm, an unknown act becomes idle, the look kept only from an adult's ticket, rate-limited (24 burst, about 12 a second), relayed only to party members who are in the city and have not blocked each other. **The server keeps one flag ("in the city"), never a place.** | `together.ts`, `togetherRules.ts` |
| Watch, made-game room | A receive-only seat for a party game in play; one made-game room per party, in memory. | `together.ts` |
| Memory bound | At most 5,000 parties per instance. | `partyServer.ts` `MAX_PARTIES` |
| Health | `/healthz` reports rooms, peers, parties and the features it speaks. | `index.ts` |

The page side draws party friends as one mesh, 3 on a phone and 5 on a desktop, inside the city's people caps
(`lib/adventure/city/cityPresence.ts`). All of it ships off: `CITY_PRESENCE = 0`.

**Production runs an older netd.** The redeploy that carries `city1` and `made1` is waiting on the owner
(`docs/OWNER-DECISIONS.md` 2026-12-01 "netd redeploy: later"; 2026-12-17 "Waiting on the owner").

## 3. What netd cannot do today

1. **It is not the authority for anything in the world.** Its README says so: authoritative "for membership and the
   clock, not (yet) for the simulation". A place is whatever the page sent, clamped to a box. There is no speed check:
   a modified page can jump anywhere inside the box every frame (`togetherRules.ts` `cleanPlace` only clamps and rounds).
2. **It holds no state to hand over.** A member who joins or resumes sees nobody until each friend's next frame arrives.
   At rest a page sends about one frame a second (`partyRules.ts`, the comment on `RATE.city`).
3. **Nothing shared has an owner.** If two members press the same bench, door or prop, each device decides for itself.
   The host's bracket is the example today: the host's page keeps it and decides every game; netd only carries it
   (`party.ts`, `p_cup`).
4. **Reconnect is 30 seconds, and only for parties.** After that the member is removed and a new join is a new member.
5. **A restart ends everything.** Rooms and parties live in one process's memory (`README.md`, "Single-instance state").
   A deploy, a crash or Cloud Run moving the instance drops every party; a page that reconnects is told `not_found`.
6. **One instance only.** A second instance would split a party (`README.md`: `--max-instances 1`). There is no shared
   registry.
7. **Sockets are cut at the request timeout.** Cloud Run ends a WebSocket at its timeout; the README sets 3,600 s so it
   is one blip an hour, covered by the resume.
8. **Match rooms trust anyone.** No ticket, no size cap, any JSON relayed (`index.ts` line 83; finding 6 below).

## 4. The options

### A. Extend netd (recommended)

Add a hub module beside `together.ts`: the server keeps each member's last place, checks each new one against the last
(a top speed per act), sends a snapshot of the hub to a member who joins or resumes, and owns a small table of claims
(seat, bench spot). Additive messages only, with a new feature name, so an old netd still leaves the city solo.

- **For:** one service that exists, is tested on real sockets (`server/netd/test/*.socket.test.ts`) and already carries
  the ticket, the teen rules, blocks, rate limits and the report slip. No new vendor, no new dependency, no new data
  leaving the product. The rules stay pure functions that are tested without a port (`party.ts`, `together.ts`).
- **Against:** the owner runs and redeploys it. One instance is a hard ceiling until a shared registry exists. A restart
  ends every party (D5). The owner's redeploy is on the critical path, and it is deferred today.

### B. A managed realtime service

A hosted rooms-and-presence service: the vendor holds the sockets and the room state.

- **For:** reconnects, room state and scaling are the vendor's problem. Less server code to own.
- **Against:** a new dependency and an outside service (both on the owner's stop list). Teens' places and party names
  would pass through a third party, which is a new data use and so a privacy-policy change (owner only). The teen rules
  are enforced inside netd's own code today; on a relay service they would have to be re-built in that vendor's
  permission hooks, or kept in a proxy we still run, which removes most of the saving. Pricing is usually by connection
  and by message, and a hub is message-heavy (§7). `assumption:` these are general properties of such services; no
  specific vendor was evaluated.

### C. Peer-hosted with a relay

One member's browser is the hub's host; the others connect to it over WebRTC data channels, with a relay for networks
that block it. netd only introduces them.

- **For:** almost nothing to run. The app already has this shape for adults' voice (`party.ts` `p_sig`) and for
  Controller Link (`docs/WORLD-LOCATIONS-SPEC.md` §4e).
- **Against:** the server stops seeing the traffic, so it cannot enforce "no free text for teens", blocks, or rate
  limits; the host's page could send anything. A direct peer connection shows each player's network address to the
  others, which today happens only between two adults who both turned voice on. The hub dies or stutters when the host
  leaves. A relay for the networks that need one is a paid service. **Not recommended while minors may be in a hub.**

## 5. What must be authoritative for the hub

| Thing | Recommended owner | Why |
|---|---|---|
| Who is in the hub, who is host, who is blocked or kicked | Server (it is today) | safety |
| Age rights (text, voice, look) | Server, from the ticket (it is today) | safety |
| Each member's place | Server keeps the last one and checks speed and bounds | stops teleporting; gives a snapshot to late joiners |
| Seat and bench claims, "who starts the run" | Server | two people cannot hold one seat; Start together already seats on the server (`party.ts` `p_start`) |
| World clock, weather, events | Server sends one seed or time; each device draws it | cheap; everyone sees the same evening |
| Animation, camera, effects, city people | Each device | not worth the traffic; not a fairness matter in a friends-only hub |
| Scores, XP, rewards | Never the hub. The app's existing session routes | "No client-trusted totals" (owner 2026-11-24) |
| Physics | Nobody in the hub | the city has no shared physics; a server simulation is option D2c |

Positions only (D2b) is enough for "see your friends walk around". Claims (D2a) are what make it a place where you do
something together without two devices disagreeing.

## 6. Reconnect, host handover, restart

- **Reconnect.** Keep the party's resume as it is. Add: on resume the server sends the hub snapshot (members' last
  places, claims) so the screen is right at once; the returning member's claims are held for the grace period, then
  freed. A longer grace (D4) is one constant.
- **Host handover.** The hub should hold **no state on the host's device.** With the server owning places and claims,
  the host is only the person with the kick and Start together buttons, and the party's handover (join order, prefer a
  connected member) already covers that. The bracket staying on the host's page is a known exception (§3 item 3).
- **Restart.** With D5a, a restart ends parties. The page must say so plainly and offer a new party in one tap. To make
  restarts rare: redeploy netd at quiet hours and keep one instance warm (the README's `--min-instances 1`).
- **Multi-instance** is a later step with its own decision: it needs a shared registry (the README names Redis or
  Firestore), which is a new paid service and a dependency.

## 7. Capacity

- **Per hub:** 6 (`PARTY_MAX`). Not proposed to change: 3v3 seats six, and the phone draws at most 3 friends.
- **Traffic per full hub, worked from the code's own numbers:** a moving page sends up to 10 places a second
  (`togetherRules.ts`). Six moving members is 60 frames a second in and up to 300 out (each to five others). That is
  about 1.3 million relayed frames an hour for one full, busy hub. This is arithmetic, not a measurement.
- **Per instance:** 5,000 parties is the memory bound, not a tested capacity. **How many busy hubs one instance carries
  is not measured.** The load test in §9 sets the launch cap (D8).
- **The phone:** the city's phone row has no headroom (76 of 76 draws, 56 of 56 active meshes;
  `lib/babylon/config/mobileBudget.json`). Friends are one mesh and take places from the existing people caps, so the row
  was held at 76 / 56 with three friends drawn (city-c10 entry, `docs/OWNER-DECISIONS.md`). Nothing here may add a draw.
- **Deploys:** an agent never deploys netd; the owner does, from `server/netd/README.md`'s steps (`docs/LANES.md`,
  CLAUDE.md's stop list).

## 8. What it costs to run (rough, unverified)

**Every figure here is an assumption. None was looked up for this document. Check before deciding.**

| Option | What is paid for | Rough range | Check at |
|---|---|---|---|
| A. netd on Cloud Run, one small instance kept warm | one instance, billed while it is up or while any socket is open; plus network out | `assumption:` tens of US dollars a month at friends-test scale; it grows with open sockets and traffic, not with accounts | Google Cloud's Cloud Run pricing page and its calculator, with: 1 instance, always on, the smallest CPU and memory that passes the load test, region us-central1. Then the project's own billing report after a week |
| A + a shared registry (D5b, multi-instance) | a small managed Redis or Firestore | `assumption:` from a few dollars to tens of dollars a month more | the same calculator |
| B. Managed realtime | connections and messages, after any free tier | `assumption:` free to low hundreds of dollars a month; a busy hub's 1.3 million frames an hour (§7) is the number to price | the vendor's pricing page, priced with §7's arithmetic |
| C. Peer-hosted | a relay for networks that block direct connections, billed by traffic | `assumption:` small, but not zero; unknown share of players need the relay | the relay provider's pricing page |

What is not known and decides the real bill: how many hubs are open at once, and for how long. Neither has been
measured, because the feature has never been on.

## 9. Security basics, and what must be fixed first

The hub rides the party socket, so the party's gaps are the hub's gaps. `docs/DESIGN-CREWS-SOCIAL.md` §7 lists them.
**These netd findings should be fixed before `city.presence` is turned on** (they are also in Proposal 22's list):

| §7 finding | The gap | Where |
|---|---|---|
| 2 | The party "activity" line is 40 characters of free text for every member, teens included, blocks ignored | `server/netd/src/party.ts` lines 318 to 322 |
| 3 | The host's bracket frame carries the host's own text to every member | `party.ts` lines 449 to 456 |
| 4 | Party names are typed and not screened | `partyRules.ts` `cleanPartyName` |
| 5 | No limit on guessing party codes; the knock is the only separation between ages | `partyServer.ts` `hello` |
| 6 | Match rooms relay any JSON with no ticket | `index.ts` line 83 |
| 11 (part) | A kick or block does not follow a guest who reconnects (a guest gets a new handle each time) | `party.ts` `connect`, the `g…` handle |

Also seen while reading for this proposal (not in §7):

- The socket server sets no payload limit and no origin check (`index.ts`: `new WebSocketServer({ server: http })`).
  Party frames over 16,000 characters are dropped (`partyServer.ts`), but match-room frames have no cap of their own.
- There is no limit on connections per network address anywhere in `server/netd/src`.
- The ticket and the report slip share one secret (`ticket.ts`). That is fine, but rotating it ends every live ticket;
  write the rotation steps down.

What the new hub code must do, in the pattern netd already uses:

- **Tickets:** every right from the signed ticket, never from the frame (as `partyServer.ts` `hello` does).
- **Rate limits:** a bucket per member per message kind (as `partyRules.ts` `RATE`).
- **Input checks:** every field clamped or matched against a closed list, everything else dropped (as `cleanPlace`); add
  the speed check; a claim only for a place the member is standing at.
- **No text fields.** A hub message carries numbers and ids from closed lists, nothing a person typed.
- **Nothing stored or logged** about where anyone stood.

## 10. Age rules for who may share a hub

From the rules that exist; nothing new is decided here.

| Who | In a hub? | What others get from them | Source |
|---|---|---|---|
| Under 13 | No | n/a. Note: the under-13 browser block does not cover `/party` today (§7 finding 9); D6a closes that for the hub | sign-up gate; §7 |
| 13 to 17, or unknown age | Yes, in a party they were invited to | place, facing, act, the default look, party name, presets and emotes. Never typed text, voice or their look's colours | owner 2026-10-09; `together.ts` |
| Verified adult | Yes | the same, plus their look's colours; typed chat and voice to other adults only | `party.ts` `p_chat`, `p_sig` |
| Guest (no account) | Today yes, as a teen. Proposed no (D6a) | | `partyServer.ts` |

"Verified adult" means a birth year the person typed at sign-up; there is no other check
(`docs/DESIGN-CREWS-SOCIAL.md` §1). So an adult can always present as a teen or a guest. The protection for minors is
therefore not an age wall: it is that **nothing a minor receives in a hub was typed by anyone**. That is why findings
2, 3 and 4 come first.

## 11. A finding in the code that the README does not match

`server/netd/src/room.ts` `leave` (lines 62 to 63): the comment says the **longest-present** remaining peer takes
authority. The code sorts by `lastSeen`, which is updated on every message, and takes the smallest: that is the peer
**heard from least recently**, often the one about to time out. The party's handover uses join order and is correct.
Not changed here; it matters for match rooms today and would matter for any hub built on rooms.

## 12. Test and proof plan

Built on what exists: the pure-rule tests in the app's suite, the real-socket tests in `server/netd/test`, and the
two-phone recipe in `docs/FEEL-PANEL.md` ("city-c10").

| Step | Proof | Needs |
|---|---|---|
| Rules | Unit tests for the hub module: speed check, snapshot, claims, resume, a teen's frame never carries a look or text. Each with a control that fails when the rule is removed | none |
| Sockets | A real netd on a local port: six sockets, one hub, join, move, drop, resume, kick; an old-page client and another party see nothing | none |
| The six findings | A test per fix that a hand-made frame can no longer carry text to a teen | none |
| Load | A script that opens N hubs of 6 moving members against a local netd and against a deployed test instance; record CPU, memory and relay delay; the cap is where delay stays under a chosen bar (`assumption:` 100 ms at the 95th percentile) | the owner's test deploy for the second half |
| Two phones | The existing recipe: two phones on different networks, one on mobile data | the owner's redeploy |
| Six devices | Six real devices in one hub, one a teen account, one dropped and resumed, the host leaving | the owner |
| Phone budget | The city's turning rig with three friends drawn, against the `city` row (76 / 56) | none |
| Restart | Kill the test instance with a hub open: every page says the party ended and offers a new one | test deploy |

**Not provable by an agent:** anything on a real phone, and anything on the deployed netd. Those wait for the owner.

## 13. The smallest first version

- **Step 0 (no new server code beyond fixes):** fix the six findings in §9; the owner redeploys netd and runs the
  two-phone test; `city.presence` to 1. This is the hub the owner picked, as already built.
- **Step 1:** the hub module: server-kept last place, speed check, snapshot on join and resume. Behind its own switch.
- **Step 2:** claims (seats, bench spots), a shared clock seed.
- **Later, each its own decision:** more than one instance; crew colours in the hub (`docs/DESIGN-CREWS-SOCIAL.md` §5,
  §8.7); a shared crew standing; spectator seats for live tournaments (pass 21).

## 14. What is the owner's, whatever is picked

The netd redeploy; the shared secret; any new paid service or dependency (D1b, D1c, D5b); any privacy-policy sentence
about places in the city (the party sentence in `lib/policies.ts` §2 names party messages and voice, not places:
whether "where you stand is relayed and never stored" needs a sentence is the owner's call, and it would be
disclosure-only text); turning `city.presence` on.
