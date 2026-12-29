# The game server redeploy — your checklist (2026-12-26)

You decided on 2026-12-25: "prepare it; the owner triggers it". This is the one page for that. Nothing here has been run for you:
no deploy, no `gcloud`, no push. The code is tested without a real socket (the socket tests need a package this checkout does not
have); the two-phone test below is the real proof.

## What this redeploy unlocks

Everything online that is already built but waits on the server:

- Parties: join by code, quick chat, typed chat and voice for verified adults, "Start together".
- 3v3 with six people on one shared game, brackets (Last Form Standing), winners stay on.
- Pickup games, the city with friends and the online battle royale. These are built, and stay **off** after this deploy (see the last section).

New in this build of the server:

- **Less traffic.** A player's buttons now go only to the page that runs the game. Out of the server, per game:

  | | Frames a second, before → after | KB a second, before → after |
  |---|---|---|
  | 3v3, six people | 903 → 303 | 502 → 318 |
  | 5-on-5, ten people | 2,705 → 545 | 1,659 → 885 |

  (Measured from the real encoder, `tests/five/net-relay-traffic.test.ts`. It only applies once the app with this change is live too.)
- **Limits.** At most 900 connections and 600 rooms, then a clean "busy". No frame over 256 KB. A page that floods is dropped.
- **Signed seats.** A page that only knows a room's name can no longer take a seat in it — once you switch that on (step 6).
- **Two fixes.** When the page running a game leaves, the page that has been in the room longest takes over (it used to be the one
  heard from least recently). And in 3v3 one page takes over, not all five at once.

## Before you start: two checks

Run from the deploy tree's `FEL-full-app/`.

**1. Which server build is live now?**

```sh
curl -s "$(gcloud run services describe fel-netd --region us-central1 --project final-evolution-lab --format='value(status.url)')/healthz"
```

- The command fails, or prints no URL: the server was never deployed. Do step 1 below first.
- You see `"features"` but no `"room":{`: an older build is live. That is what this redeploy replaces.
- You see `"room":{"features":["br1","to1","seat1","lim1"]`: this build is already live. Skip to step 4.

**2. Does the live app know where the server is?**

```sh
grep -qE '^NEXT_PUBLIC_NETD_URL=' .env.production && echo SET || echo unset
grep -qE '^PARTY_TICKET_SECRET=' .env.production && echo SET || echo unset
```

Or look at the live site: sign in and open `/party`. "Online parties aren't switched on here yet" means the app was built without
`NEXT_PUBLIC_NETD_URL`. "Parties need a server update" means the app is fine and the server is old. A "Start a party" button means
both are set.

## The steps, in order

**1. Only if you have never done it: make the shared secret.** Keep the value in your password manager.

```sh
openssl rand -base64 48
printf '%s' 'PASTE-THE-SECRET' | gcloud secrets create party-ticket-secret --data-file=- --project final-evolution-lab
gcloud run services describe fel-netd --region us-central1 --project final-evolution-lab --format='value(spec.template.spec.serviceAccountName)'
gcloud secrets add-iam-policy-binding party-ticket-secret --project final-evolution-lab --member serviceAccount:PASTE-THE-SERVICE-ACCOUNT --role roles/secretmanager.secretAccessor
```

(An empty service-account line means the default one: `PROJECT_NUMBER-compute@developer.gserviceaccount.com`.)

**2. Write down what is serving now**, so you can go back. Keep the first revision name it prints.

```sh
gcloud run revisions list --service fel-netd --region us-central1 --project final-evolution-lab --limit 3
```

**3. Deploy the server.** Do it when nobody is playing: a deploy restarts the server, and every party and game on it ends.

```sh
gcloud run deploy fel-netd --source server/netd --project final-evolution-lab --region us-central1 \
  --allow-unauthenticated --min-instances 1 --max-instances 1 --session-affinity --timeout 3600 \
  --concurrency 1000 --cpu 1 --memory 512Mi \
  --set-secrets PARTY_TICKET_SECRET=party-ticket-secret:latest
```

The three new flags, and why:

- `--concurrency 1000`. Cloud Run counts every open connection as one request, and its default is 80 at a time. A player in a party
  game holds two connections, so the default stops at about 40 players. 1,000 is the most Cloud Run allows on one instance. The server
  says "busy" itself at 900, which leaves 100 for health checks and connections still opening. 900 connections is about 450 players.
- `--cpu 1`. Measured on our build machine: reading and re-sending one ten-player world frame takes about 0.04 ms, a button frame
  0.002 ms. A full 5-on-5 game is about 1.3 ms of that work each second. `assumption:` with the cost of the sends themselves it is
  about 1% of one processor a game, so 75 games of 3v3 (the 900-connection limit) is under half of one processor. Not measured on
  Cloud Run.
- `--memory 512Mi`. The server itself is about 80 MB. Each connection may have at most 256 KB waiting to be sent before the server
  stops queueing for it: 900 × 256 KB = 225 MB if every player's connection stalled at once. Together about 330 MB. If you would
  rather have double the room, use `1Gi`.

**4. Check it.**

```sh
curl -s "$(gcloud run services describe fel-netd --region us-central1 --project final-evolution-lab --format='value(status.url)')/healthz"
```

You should see `"features":["party1","party2","bracket1","city1","made1","br1"]`, and
`"room":{"features":["br1","to1","seat1","lim1"],"seats":"open","maxRooms":600,"maxSockets":900,"rate":"on"`, and `"partyMax":6`.

**5. The app**, only if check 2 said "unset": in the deploy tree's `.env.production` set `PARTY_TICKET_SECRET` (the same secret) and
`NEXT_PUBLIC_NETD_URL=wss://` + the URL from step 4 without `https://`. It is read when the app is built, so it must be there before
the app deploy. Then deploy the app the usual way (`docs/OWNER-RUNBOOK.md` §11).

**6. Later, not today: require signed seats.** Only after the app that carries the seat tickets (this branch, merged and deployed) has
been live long enough that nobody still has an older page open. A day is plenty. Then, when nobody is playing:

```sh
gcloud run services update fel-netd --region us-central1 --project final-evolution-lab --update-env-vars NETD_SEAT_REQUIRED=1
```

`/healthz` then says `"seats":"required"`. Do the two-phone test again. If a friend cannot get into a game, undo it:
`gcloud run services update fel-netd --region us-central1 --project final-evolution-lab --remove-env-vars NETD_SEAT_REQUIRED`.

## The switches on the server, and their safe first values

All are unset on the first deploy. Unset, the server answers every page built so far exactly as the old one did.

| Switch | First value | What it does when set |
|---|---|---|
| `NETD_SEAT_REQUIRED` | unset | `1`: a game room lets in only a page with a signed seat. Step 6. |
| `NETD_PARTY_MAX` | unset (6) | `10`: every new party holds ten. For the city with friends. `assumption:` ten, as I told you. |
| `NETD_FIVE_ON` | unset | `1`: a 5-on-5 room and a 5-on-5 party hold ten. Nothing a player sees uses it yet. |
| `NETD_GROUP_ROOM_ON` | unset (`0`) | `1`: a party made as a group-session room holds eight; normal parties still hold six. Waits for the security review. Nothing a player sees asks for it (`NEXT_PUBLIC_GROUP_ROOM_ON` is `0`). |
| `NETD_MAX_SOCKETS` | unset (900) | Lower it to cap how many can connect. Never above 1,000. |
| `NETD_MAX_ROOMS` | unset (600) | The most game rooms in memory. |
| `NETD_RATE_OFF` | unset | `1`: turns the flood limit off. Only if `/healthz` shows `"dropped":{"rate":` climbing during a normal game. |

Set one: `gcloud run services update fel-netd --region us-central1 --project final-evolution-lab --update-env-vars NAME=VALUE`.
Each change restarts the server, so do it when nobody is playing.

## The two-phone test

Two phones on different networks, one on mobile data. Both signed in, at least one as a verified adult.

1. `/party` → Start a party on phone A. Join by the code on phone B. Both names show.
2. Quick chat both ways. Typed chat and "Join voice" both ways between 18+ accounts.
3. Host: Start together → 3v3. Both land in the same game: the same score, the same ball, and B's player moves when B moves the stick.
4. Lock phone A (the one that started the game) for 15 seconds. Phone B says "The game is yours to run — play on" once and keeps
   playing. Unlock A: it shows B's game, not its old one.
5. Start together → 1v1. A turnover hands the ball over and both see it.
6. Look at `/healthz` afterwards: `"dropped":{"rate":0,"backlog":0}` and `"closedForFlooding":0`.

Step 4 is the one nobody has seen on real devices.

## Going back, in one command

```sh
gcloud run services update-traffic fel-netd --to-revisions PASTE-THE-OLD-REVISION=100 --region us-central1 --project final-evolution-lab
```

The app keeps working on the old server: it ignores what it does not know, and the newer pages fall back to sending their buttons to
everyone, as before.

## What stays off until you say so

- **Pickup games with strangers** (`net.quickMatch` 0 in the app). Verified adults only when it is on. Teens always play invited friends.
- **The city with friends** (`city.presence` 0 in the app), and the bigger party (`NETD_PARTY_MAX` unset). Friends only; strangers are never shown.
- **Ten seats** (`NETD_FIVE_ON` unset on the server, `hoops.fiveOn` 0 in the app). There is no 5-on-5 mode to play yet.
- **The online battle royale** (`net.brOnline` 0 in the app).
- **Signed seats required** (`NETD_SEAT_REQUIRED` unset). Step 6.

Voice in a party of ten has not been tested: it would be 45 phone-to-phone connections. Teens never have voice or typed chat at any size.

## What it will cost in traffic

`assumption:` Google's list price for traffic out to the internet, about $0.12 a GB. Check your own bill.

- A 3v3 game, ten minutes: about 190 MB out of the server, about 2 cents. (Before this change: 290 MB.)
- A 5-on-5 game, 35 minutes of real time: about 1.8 GB, about 22 cents. (Before: 3.4 GB.)
- The server full, all 900 connections in 3v3 games: about 24 MB a second, about $10 an hour.

The monthly cost of the always-on server that will run the game itself is a separate estimate, and comes to you before anything is switched on.

## Also in the next redeploy (2026-12-26)

- `p_status` (what a member is doing) takes only the lines in `server/netd/src/activityLines.ts`; anything typed is dropped. Shipped pages send the same strings, so old and new pages both work. The web side already refuses other lines, sent or received, before this is deployed.
