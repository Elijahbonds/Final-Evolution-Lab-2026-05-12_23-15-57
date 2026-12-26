# The battle royale online (lane br-online, phase D)

Up to 6 people in one battle royale, bots in the other 6 bodies, and the match goes on when the host leaves.
Behind one knob, `net.brOnline`, shipped at **0** (off). Offline play is the same with it on or off.

## 1. What existed

| Piece | Where | Used as it is |
|---|---|---|
| The match: 12 fighters, seeded, 60 steps a second, no browser needed | `lib/babylon/adventure/br/` | yes, the host steps it |
| Rooms, seat names (`h…` the host, `net1`..`net5`, `w…` watchers), the relay | `server/netd` | yes |
| Parties: make one, join by code or link, Start together, Watch | `server/netd/src/party.ts`, `components/party/social/` | yes |
| Quick match for verified adults | `server/netd/src/quick.ts`, `lib/net/quickMatch.ts` | yes |
| Socket, refusals, reconnect | `lib/net/NetdTransport.ts` | yes |
| Clock and draw buffer (30 a second, 66 to 250 ms behind) | `lib/net/worldBuffer.ts`, `NetClock.ts` | yes |
| Easing a correction | `lib/net/Prediction.ts` `CorrectionSmoother` | yes |

## 2. What was missing

1. The match had one human seat, and nothing could rebuild it from a snapshot.
2. No compact form of the input or the world. (3v3 sends drawn poses; twelve fighters that way is too much.)
3. The game server did not know the mode: `adventure_br` is not in its list, so a party cannot start it.
4. The page: waiting room, names over heads, watching after you are out, an end screen fed by another page.
5. Nothing said what happens when the host leaves, a phone hosts, or a page never loads.

## 3. How it works

- **One page runs the match.** It steps the real match and sends the world 30 times a second. Every other page sends its
  buttons, moves only its own fighter at once, and draws everyone else a moment behind.
- **Every page holds the same match**, built from the room's name: 12 fighters, six seats for people, six bots. So any page
  can take over, and nothing has to be sent before the start.
- **Who runs it:** the first loaded page by (computer before phone, then seat order). A phone runs it only when no
  computer in the room has loaded; when one loads later, the phone hands over.
- **The running page leaves:** the next page in that order carries on from the last world it got, under a higher number
  (`ep`). A page that sees a higher number stops running. One that was cut off listens 1.5 s before it runs again.
- **Somebody drops, never loads, pauses or hides the tab:** a bot plays their fighter. They get it back when their page is back.
- **The start:** once everyone the party counted has loaded; or when the room's maker presses START NOW; or 45 s after the
  first page has loaded, whatever is missing.
- **Out of the match:** you watch the others (A or NEXT goes to the next one) and everyone gets the end screen together.

Code: `lib/net/br/` (`online.ts` the match, `wire.ts` buttons, `attach.ts` the socket, `lobby.ts` every line the page
says), `lib/babylon/adventure/br/mirror.ts` (the world on the wire), `app/play/adventure-br/online.tsx` (the page).

## 4. The messages (one new type, `t: 'br'`; everything else is untouched)

| `k` | From | What |
|---|---|---|
| `hi` | every page, once a second | version, phone or computer, loaded, tab hidden, name (parties only), style and partner before the start |
| `b` | the room's maker | start now |
| `s` | the running page, 30 a second | zone, bodies, shots, last input used per person (packed), hits, and patches when a kit, status or item changes (each sent twice) |
| `i` | the others, 30 a second | their last buttons (packed, each step sent twice), to the running page only |
| `n` | the others | "I missed a patch, send everything" |
| `f` | the running page | everything slow: kits, status, places, items, chests |
| `y` | the running page | "you take over" (its tab was hidden, or it is a phone and a computer has loaded) |

**The game server, additive** (`server/netd`): `br1` in the party's and the match room's feature lists; `adventure_br` in the
modes a party can start (6 seats) and in the pickup queue (6 people, 30 s, verified adults); a `br` frame with a `to` goes to
that page only, and none carries the ack map. 3v3, 1v1, karate, parties and an older page see no change. Against the server
that is deployed now the page says "The battle royale with friends needs a server update", and the party card says the same.

## 5. Bandwidth

Measured over whole matches (JSON text, without the socket's own few bytes a frame). The plan said about 12 KB a second down.

| | Down | Up |
|---|---|---|
| A page that plays | 11 to 14 KB a second | 0.4 to 3.4 KB a second (less when nothing is pressed) |
| The page that runs the match, 5 others in it | 10 to 18.5 KB a second | 9 to 12.4 KB a second |

A three minute match is about 2.5 MB on a phone. The game server sends the running page's frames to each other page, so
a full room costs it about 80 KB a second out.

## 6. The owner's steps, in order

Run these from the deploy tree's `FEL-full-app/`, after this lane is merged. The secret from `docs/ONLINE-FINISH-PLAN.md` §5
step 1 must exist already (it does if parties work).

1. Note what is serving now, so you can go back:
   ```sh
   gcloud run revisions list --service fel-netd --region us-central1 --project final-evolution-lab --limit 3
   ```
2. Deploy the game server:
   ```sh
   gcloud run deploy fel-netd --source server/netd --project final-evolution-lab --region us-central1 --allow-unauthenticated --min-instances 1 --max-instances 1 --session-affinity --timeout 3600 --set-secrets PARTY_TICKET_SECRET=party-ticket-secret:latest
   ```
3. Check it. `br1` must be in the first list:
   ```sh
   curl -s "$(gcloud run services describe fel-netd --region us-central1 --project final-evolution-lab --format='value(status.url)')/healthz"
   ```
4. Turn the battle royale on. In `lib/net/br/knobs.ts` change `NET_BR_ONLINE = 0` to `NET_BR_ONLINE = 1`; in
   `lib/feel-panel/knobs.ts` change the `def: 0` of `net.brOnline` to `def: 1`. Two tests pin it off and change with it
   (`lib/feel-panel/knobs.test.ts` "lane/br-online", and the list of games a party can start in `lib/net/knobs.test.ts`);
   nothing else does (tried with it on). Or tell a session: "turn net.brOnline on". (The feel panel
   cannot do this: its overrides are off in online games.)
5. Deploy the app the usual way (`docs/OWNER-RUNBOOK.md` §11).
6. Test on real devices: one computer and one phone, not on the same Wi-Fi. Start a party, join by code, Start together,
   Adventure Battle Royale. Then: close the computer's page in the middle of a match (the phone must carry on), and lock
   the phone for ten seconds and come back (your fighter must be yours again).
7. Undo the server, if anything is wrong (put the old revision's name in):
   ```sh
   gcloud run services update-traffic fel-netd --to-revisions PASTE-THE-OLD-REVISION=100 --region us-central1 --project final-evolution-lab
   ```

The page itself is still unlisted (noindex, linked from no menu). With the switch on, a party can start it.

## 7. New numbers, and guesses

Numbers (all in `lib/net/br/`): 45 s for a page that never loads; a page takes over after 3 s of silence, 1 s more for each
place down the order; a bot takes the controls after 2.5 s without buttons (3v3's number); 50 ms of buttons kept in hand;
a correction past 4 m is a jump; names show within 40 m.

- `assumption:` teens and unknown ages follow online 3v3 and parties: invited friends only, no voice, no free text. Names
  show only in a party's match; in a pickup game people are PLAYER 1 to 6. Everybody else's fighter wears the default look.
- `assumption:` a slowed moment (a perfect dodge) slows everyone in the match, as it does offline.
- `assumption:` online the short freeze on a hit is only in your own picture; the match does not stop for it.
- Blows, dodges and spells start when the running page has your button, a round trip later. Moving, jumping, flying,
  grinding and wall running are at once.
- As in 3v3, the running page is trusted: a changed page could cheat. So there are no rewards, stakes or ranks.

## 8. How it was proven

1. **Six clients over a made-up network** (40 to 120 ms each way, 2 % lost; `lib/net/br/online.test.ts`): the same winner,
   places, times out, zone and downs on every page, solo and duo; the running page leaving twice in one match; a cut and a
   return; a dropped page back in its own fighter; a page that never loads; phones never running a match with a computer in the room.
2. **Six clients over real websockets and a real local game server** (`scripts/probes/br-online/match.mts`): a whole match,
   one result; the same with the running page leaving after 30 s; and the oldest server that may still be deployed, against which every page
   says it needs a server update.
3. **Real pages in real browsers** (`scripts/probes/br-online/browsers.mts`): four pages at once in one match, two of them
   phone-sized: the page that ran it closed at 34 s, the other computer took it over, and the three left ended with the same
   result. Two pages, a computer and a phone: the same. Read off the page: names over heads, out and watching, the end screen, a seat
   already taken, an older server, no server. Four is what this machine carried (it draws in software, 2 to 5 frames a second); the
   frame rate and the feel on real devices were not measured.
4. **The phone row**, supers on, all six people within a few metres of each other in an online match: 89 draws, 35 meshes, 6 people,
   145 MB, 560 particles at worst (the row: 104 / 41 / 6 / 203 / 591). `docs/FEEL-PANEL.md` "br-online".
