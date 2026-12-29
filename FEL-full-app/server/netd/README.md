# fel-netd

Authoritative realtime server for FEL netplay. Node + `ws`, deployed to Cloud Run.

## Why this exists, and what it is not

Firebase Hosting serves the app through Cloud Functions, which cannot hold a WebSocket. Cloud Run
can. So the realtime layer is a separate service.

The server is authoritative for **membership and the clock**, not (yet) for the simulation. It owns
who is in a match, stamps every relayed message with the sender's real identity so a client cannot
forge one, and hands authority to the next player when the holder leaves — so **a match outlives
any one player's browser**, which is the thing a peer-hosted match cannot offer.

Running the game simulation server-side (headless Babylon + Havok) is a much larger build and is
deliberately not claimed here.

## Run locally

```bash
cd server/netd && npm install && npm run dev
# ws://localhost:8080?room=r1&peer=p1&mode=onevone
curl localhost:8080/healthz
```

## Deploy

```bash
gcloud run deploy fel-netd --source server/netd \
  --region us-central1 --allow-unauthenticated \
  --min-instances 1 --session-affinity
```

`--session-affinity` matters: without it, two players in one room can land on different instances,
which hold their rooms in memory and will never see each other. `--min-instances 1` avoids a cold
start on the first join. Point the app at it with `NEXT_PUBLIC_NETD_URL`.

**Single-instance state.** Rooms live in memory, so this scales to one instance today. Multi-instance
needs a shared room registry (Redis or Firestore) — noted, not built.

## Parties (PARTY-CHAT, 2026-10-13)

The PSN-style party (owner decision 2026-10-09) rides this same service on its own path, `/party`. It is **additive**:
match rooms (`/?room=&peer=&mode=`) are unchanged. An old build answers `/party` with `room and peer required`, and the
app shows "Parties need a server update" instead of the party; nothing else in the app changes.

- `src/party.ts` — the rules, as a pure state machine (tested in the app's suite: `tests/party-chat/netd-party.test.ts`).
- `src/partyServer.ts` — the socket shell. `src/partyRules.ts` — limits, presets, emotes, the profanity list (the app
  imports the same file). `src/ticket.ts` — the signed ticket and the sealed report slip.
- Up to 6 (`MAX_PLAYERS`). The server names every member and stamps every relayed frame with the sender. Host-only kick,
  crown transfer, let-in and Start together. Rate limits per member. Nothing said is stored or logged.
- **Who is an adult** comes only from a ticket the app signs with `PARTY_TICKET_SECRET` (User.dobYear from the database,
  the strict 18+ rule). No valid ticket = teen rules: quick chat and emotes only, never typed chat, never voice, and a
  party with a teen in it is invite-only (newcomers knock; the host lets them in). Both services need the SAME secret.
- Voice is peer-to-peer WebRTC: this server only relays the offer/answer/ICE frames between two adults who both turned
  voice on. Audio never passes through netd and is never recorded.

### party2 (lane/online-play, 2026-11-21) — additive

- `p_welcome` and `/healthz` name what the build speaks: `features: ['party1', 'party2']`. A page that gets no `party2` keeps
  the party1 behaviour and says "Up to 6 need a party server update" / "Winners stay on needs a party server update".
- **3v3 seats six** (`ONLINE_MODES` `humans: 6`, seats `h…`, `net1`…`net5`; `humansParty1: 2` is what the first party build
  seated). 1v1 and Karate are unchanged.
- **`p_start` may name an `order`** (member ids): those are seated first, in that order; anyone left out follows in join order.
  Without it, the seats are exactly the party1 rule (the host first, then join order). Used by "winners stay on".
- **`p_result {room, winners: [seat ids], score}`** from a page that played: netd turns the seats into members and tells the
  party `p_result {id, mode, winners, losers, score}`. Once per game; nothing is stored.
- Match rooms (`/?room=&peer=&mode=`) are untouched. The shared game itself (one page runs it, the others draw it) is
  client-only: this server relays its frames like any other, and so does the build deployed before parties.

### Test

```bash
cd server/netd && npm ci && npm run build && npm test     # real server, real sockets (node:test)
```

### Owner's redeploy steps (a lane never deploys)

Run from the `FEL-full-app/` of the tree you deploy from, after the lane's PR is merged. Project and region are the ones
this README already uses; correct them if yours differ.

1. **Make the shared secret, once.** `openssl rand -base64 48`. Store it:
   `printf '%s' '<the secret>' | gcloud secrets create party-ticket-secret --data-file=- --project final-evolution-lab`
   and let the netd runtime service account read it:
   `gcloud secrets add-iam-policy-binding party-ticket-secret --member serviceAccount:<netd runtime SA> --role roles/secretmanager.secretAccessor --project final-evolution-lab`
2. **Redeploy netd:**
   ```bash
   gcloud run deploy fel-netd --source server/netd --project final-evolution-lab \
     --region us-central1 --allow-unauthenticated \
     --min-instances 1 --max-instances 1 --session-affinity --timeout 3600 \
     --set-secrets PARTY_TICKET_SECRET=party-ticket-secret:latest
   ```
   - `--max-instances 1`: parties and rooms live in one instance's memory (above). A second instance would split a party.
   - `--timeout 3600`: Cloud Run ends a WebSocket at the request timeout (default 300 s). The party client reconnects and
     resumes its place within 30 s either way, but an hour means one blip an hour instead of one every five minutes.
3. **Check it:** `curl -s https://<netd url>/healthz` → `"features":["party1","party2"]`.
4. **The app:** in the deploy tree's production env file set `PARTY_TICKET_SECRET` (the same value) and
   `NEXT_PUBLIC_NETD_URL=wss://<netd url>` (a build-time variable: it must be there when `next build` runs), plus,
   optionally, `PARTY_TURN_URLS` / `PARTY_TURN_SECRET` for a TURN relay. Then the usual app deploy.
5. **Device test:** two phones on different networks (one on mobile data): /party → Start a party → the other joins by
   code; quick chat, typed chat (18+ accounts), Join voice both ways; host Start together → both land in the match.

**Rollback:** netd — `gcloud run services update-traffic fel-netd --to-revisions <previous revision>=100 --region us-central1`
(old netd = "Parties need a server update", nothing else changes). App — unset `NEXT_PUBLIC_NETD_URL` and redeploy: the
party UI says "Parties aren't switched on here yet" and draws nothing anywhere else.

### city1, made1 (lane/city-c10, 2026-12-17) — additive

The city's "Together" (WORLD-LOCATIONS-SPEC phase 10) rides the party socket: the party is the city's room, so its members,
`blocks`, ticket age, knock rule and rate limits apply unchanged. No stranger, no public room, nothing stored or logged.
`src/together.ts` (the rules) and `src/togetherRules.ts` (the clamps, imported by the app too).

- `p_welcome` and `/healthz` add `city1` and `made1` to `features`. A page that does not see them keeps the city solo and says
  nothing; an older build answers the new frames with `p_error unknown_message`, which the page also swallows quietly.
- **`p_city {x, z, yaw, act, look?}`** — where you stand in the city. Rate-limited (`RATE.city`: 24 burst, one per ~83 ms) and
  clamped to the city's box; x and z rounded to 5 cm, an unknown `act` becomes `idle`. `look` (five `#rrggbb` colours) is kept
  only from an adult ticket: a teen's frame is relayed without it. Relayed, stamped with the sender, only to members who are in
  the city too. **`p_city {on: false}`** (or a disconnect or leave) sends `p_city_gone {from}`.
- **`p_watch`** — "what is my party playing, and where can I watch it": while a Start together game is live (up to 30 min) the
  reply names the room, the page and a fresh receive-only watcher peer (`w…`, the shape `lib/net/seats.ts` already reads);
  otherwise `{none: true}`. Nothing is seated or kept.
- **`p_made {def, ver}`** / **`p_made {leave: true}`** — the party's made-game room: one `StudioModeDef` id and version at a time,
  up to 6, seats `h…`, `net1`…; the room is told to every member. Practice only: no session, no pay, no listing (approval is the
  app's: the page only offers approved games).

Test: `test/together.socket.test.ts` (real server, real sockets; old-page and other-party isolation included).
After the redeploy, step 3 above reads `"features":["party1","party2","bracket1","city1","made1"]`.

### br1 (lane/br-online, 2026-12-24) — additive

The battle royale with friends (`docs/BR-ONLINE.md`). Nothing an older page sends or reads changed.

- `welcome` (the match room's first frame) and `p_welcome` / `/healthz` name `br1`. A page that does not see it says the battle
  royale needs a server update and starts nothing.
- `adventure_br` may be started from a party (six seats) and asked for on `/match` (6 people, 30 s fill).
- **`{t: 'br', to?, …}`** in a match room: relayed as it is, stamped with the sender, to one member (`to`) or to all the others, with no
  `ack` back. The server reads nothing else in it, and keeps nothing.

Test: `test/br.socket.test.ts`. After the redeploy, step 3 above reads
`"features":["party1","party2","bracket1","city1","made1","br1"]`.

## The group-session room: eight seats, switched off (`group8`, 2026-12-29)

Code only; nothing here is live until the security review, the owner's redeploy AND a start with `NETD_GROUP_ROOM_ON=1`. Unset or
`0`, this build answers exactly as the one before it: the hello's `room` key is ignored and every party is what it was.

With `NETD_GROUP_ROOM_ON=1`:

- a party created with `p_hello {create: true, room: 'group'}` holds 8 (`groupRoomRules.ts` `GROUP_ROOM_SEATS`): a coach and seven;
- every other party still holds 6 (or what `NETD_PARTY_MAX` / 5-on-5 already say); asking for `size: 8` does not make a group room;
- `group8` is added to the features in `/healthz` and the party welcome; `p_state.max` says 8.

The door, the host, the code and the teen rules are the party's own and unchanged. The app's side is `lib/group-sessions/room8.ts`
behind `NEXT_PUBLIC_GROUP_ROOM_ON` (`0`); nothing calls it yet. Not done: voice in a room of eight (a mesh of 28 connections, not
tested), and a rule for who may make a group room (today: anyone who may make a party, once both switches are on).
Tests: `tests/group-room/netd-group-room.test.ts` (the app's suite).

## 5-on-5: ten seats, switched off (`five1`, 2026-12-25)

Code only; nothing here is live until the owner redeploys netd AND starts it with `NETD_FIVE_ON=1`. With the variable unset this
build answers exactly as the one before it: every room and party holds six, and `fivevfive` is a `bad_mode`.

With `NETD_FIVE_ON=1`:

- a match room whose `mode` is `fivevfive` holds 10 (`room.ts` `BIG_ROOM_CAPS`); every other room still holds 6;
- a party created with `p_hello {create: true, size: 10}` holds 10 (`partyRules.ts` `PARTY_MAX_FIVE`); every other party holds 6;
- `p_start {mode: 'fivevfive'}` seats the host and `net1`…`net9` in join order (`FIVE_ONLINE_MODE`); the seats nobody takes are the AI's;
- `/match` takes `fivevfive`: ten at once, or whoever is waiting after 45 s (`quick.ts` `QUICK_FIVE`), verified adults only as for
  every pickup game;
- `five1` is added to the features in `/healthz`, the party welcome and a match room's welcome.

The teen rules are the party's own and are unchanged: a party with a teen in it is invite-only at any size, and a teen has presets
and emotes only. `fivevfive` is deliberately not in `ONLINE_MODES`, because every client menu is drawn from that list.
Not done: watching a 5-on-5 game (`p_watch` answers "none" for it), and the app's side of a ten-person party (its lists stop at
`PARTY_MAX`). Voice in a party of ten would be a mesh of 45 connections and has not been tested.
Tests: `tests/five/netd-five.test.ts` (the app's suite).

## The December redeploy: limits, input to the host, signed seats (`to1`, `seat1`, `lim1`; 2026-12-26) — additive

Owner decision 2026-12-25 ("prepare it; the owner triggers it"). The owner's steps are one page: `docs/NETD-REDEPLOY-CHECKLIST.md`.
Nothing an older page sends or reads changed; every switch is unset by default, and unset is the old behaviour.

- `src/relay.ts` — the rules, pure (the relay plan, the rate meter, the door, the limits, the per-room socket lists).
  `src/roomServer.ts` — the match room's socket shell, moved out of `index.ts` and written against a structural socket so the
  app's suite can drive it. `index.ts` only listens, counts sockets and routes by path.
- **Per-room socket lists.** A broadcast walks the room's sockets, not every socket on the server, and a frame is stringified once.
- **`to1`: `{t: 'input', to, …}`** goes to that peer only, without the ack map (as `br` frames already did). An `input` with no `to`
  goes to everyone with the ack map, as before. The app sends `to` from a page that draws a shared 3v3 (`net.inputToRunner`).
- **`lim1`:** `maxPayload` 256 KiB on the WebSocket server; a token bucket per match-room socket (240 frames at once, 120 a second;
  1 MiB at once, 512 KiB a second; over it a frame is dropped, 600 dropped in a row closes the socket 1008); nothing is queued for a
  socket with more than 256 KiB waiting; at most `NETD_MAX_SOCKETS` (900) sockets of every kind and `NETD_MAX_ROOMS` (600) rooms,
  past which the answer is `busy` in the path's own words (`error` / `p_refused` / `q_refused`) and close code 1013.
  `NETD_RATE_OFF=1` turns the bucket off. The numbers and where each comes from are in `relay.ts`.
- **`seat1`: signed seats.** `ticket.ts` `signSeat(room, peer, exp)` under `PARTY_TICKET_SECRET` (its own label: a party ticket is not
  a seat ticket). Handed out beside every seat: `p_start` (`st`; `watch: {peer, st}` for a member with no seat), `p_watch` (`st`),
  `p_made` (each member's own `st` and `watch`), `q_match` (`st`). The page carries it as `&st=` on the match room's URL. It names
  the room, the peer and an expiry (30 min to join the first time; a peer the room has already let in comes back on the same ticket
  for as long as the room lives). **Unsigned joins are still accepted unless `NETD_SEAT_REQUIRED=1`**; set, anything without a
  ticket for that room and that peer is `{t:'error', reason:'bad_seat'}`. With it set and no secret configured every join is refused.
- **`NETD_PARTY_MAX`** (6…10, unset 6): what a new party holds. `p_state.max` says it, and the app lists that many.
- **Fixes.** Authority passes to the page longest in the room (`room.ts` sorted by `lastSeen`, which is the page heard from least
  recently). An old socket closing after its page has come back no longer takes the page's new place.
- `/healthz` adds `room: {features, seats, maxRooms, maxSockets, rate, refused, dropped, closedForFlooding}`, `sockets` and
  `partyMax`. `features` (the party's) is unchanged, so the checks above still read the same.

Deploy flags added: `--concurrency 1000 --cpu 1 --memory 512Mi` (the checklist has the arithmetic; Cloud Run's default concurrency
of 80 would stop at about 40 players in party games).

Tests: `tests/net/netd-relay.test.ts`, `tests/net/netd-seats.test.ts`, `tests/net/room-handover.test.ts`,
`tests/five/net-relay-traffic.test.ts` (the app's suite, stand-in sockets). **Not run in the lane's checkout:** this directory's own
`npm test` (`test/party.socket.test.ts`, `test/together.socket.test.ts`, `test/br.socket.test.ts`: real server, real sockets) — the
`ws` package is not installed there. Run `cd server/netd && npm ci && npm run build && npm test` before deploying.
