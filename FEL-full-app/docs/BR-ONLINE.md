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

- **One page is the host.** It steps the real match and sends the world 30 times a second. Every other page sends its
  buttons, moves only its own fighter at once, and draws everyone else a moment behind.
- **Every page holds the same match**, built from the same seed and seat list, so any page can take over.
- **Who hosts:** the first ready page by (computer before phone, then seat order). A phone hosts only when no computer
  in the room has loaded; if one loads later, the phone hands over.
- **The host leaves:** the next page in that order carries on from the last world it got, under a higher number (`ep`).
  A page that sees a higher number stops hosting.
- **Somebody drops, or never loads:** a bot plays their fighter. They get it back when their page returns.
- **Somebody arrives after the start with no seat:** they watch.

## 4. The messages (one new type, `t: 'br'`; everything else is untouched)

| `k` | From | What |
|---|---|---|
| `hi` | every page, once a second | version, phone or computer, loaded or not, tab hidden or not, name, style |
| `go` | the host | seed, mode, who sits where |
| `s` | the host, 30 a second | zone, bodies, shots, last input used per person (packed), plus small patches when a kit, status or item changes |
| `i` | the others, 30 a second | their last inputs (packed, each sent twice) |
| `n` | the others | "I missed a patch, send everything" |
| `f` | the host, to one page or all | everything slow: kits, status, places, items, chests |
| `y` | the host | "you take over" (its tab was hidden, or a computer has loaded and it is a phone) |
| `b` | the room's maker | start now |

An older page ignores the type. The deployed game server relays it, but cannot start or match the mode; the page asks
for the feature name `br1` and says "The battle royale needs a server update" when it is absent.

## 5. Bandwidth

Plan (`ADVENTURE-PLAN.md`): about 12 KB a second down per page. Measured numbers: section 7.

## 6. The owner's steps

Written with the server change (milestone 3); see the end of this file.
