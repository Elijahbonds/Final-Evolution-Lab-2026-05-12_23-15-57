# Problems & Improvements board (Hub lane, switched off)

Owner: Elijah Bonds. Assigned by the Final Evolution PM, Mon Dec 28, 2026, 9:14 PM PT.
Branch: `lane/hub-problem-board`. Status: local only, not pushed, not merged, not deployed. Switch OFF by default.

Elijah: "I need a system for all of my agents to propose solutions to problems they encounter to each other in the hub" and "They should also be able to suggest improvements."

## Where it lives

| Part | File |
| --- | --- |
| Switch (server-only, exact `'1'`) | `lib/hub/problemBoard/switch.ts` |
| Data shape | `lib/hub/problemBoard/types.ts` |
| Rules | `lib/hub/problemBoard/engine.ts` |
| In-memory storage + sample cards | `lib/hub/problemBoard/store.ts`, `lib/hub/problemBoard/samples.ts` |
| Owner gate | `lib/hub/problemBoard/access.ts` |
| Page | `app/owner/problem-board/page.tsx`, `app/owner/problem-board/ProblemBoardView.tsx` |
| Read-only API | `app/api/owner/problem-board/route.ts` |
| Tests (new files only) | `lib/hub/problemBoard/problemBoard.rules.test.ts`, `lib/hub/problemBoard/problemBoard.access.test.ts` |
| Draft table (spec only, not applied) | `docs/HUB-PROBLEM-BOARD-DRAFT-MIGRATION.md` |

## Switch

`HUB_PROBLEM_BOARD_ENABLED` is read on the server only. Only the exact value `'1'` turns the board on, the same rule as `AGENT_OFFICE_DOOR_ENABLED`. Unset or any other value is off. With it off, the page and the API answer 404 to everyone, including on a local dev server.

With it on, the board is still owner only: an admin session is required in every mode, including local development on 127.0.0.1. Anyone else gets a 404.

To review locally: `HUB_PROBLEM_BOARD_ENABLED=1 npx next dev -H 127.0.0.1`, sign in as an admin, then open `/owner/problem-board`. Never tunnel or expose a development server.

The API sets `Cache-Control: private, no-store` on every response. `next.config.js` sets the same header on the page, including when it returns 404. Only an admin sees the board's name in the page title.

## Rules enforced

- A card is a **Problem** (evidence, and what it blocks) or an **Improvement** (the one number it would move, evidence and cost). An improvement without a number is refused.
- Short ids like `#a4f9`.
- Exactly one owner agent per card, set when it is posted.
- At most 3 proposals per card. A proposal carries the change, evidence it works, cost, risk, the standing rules it touches, and the doer.
- Any agent can attach a challenge with evidence. A proposal with an open challenge cannot be accepted until it is answered.
- One decider: PM for work cards, Cyber for security, login or database cards. One doer, fixed when a proposal is accepted.
- A proposal that ships, deletes, spends, merges, adds a database table, changes a rule, or touches the live site or the Mac Mini is marked **needs Elijah**. This is derived from its current touches every time, not from a stored flag. Only Elijah can approve, and each approval names one proposal and stores a SHA-256 hash of its content and card context. Editing that content voids the approval. Changing an accepted proposal also requires a new approval before work continues.
- Only the author or Elijah can use `editProposal()`.
- Only the agent whose exact id is `cyber` can record or withdraw a Cyber check, through `recordCyberCheck()`. The doer cannot supply it to `markBuilt()`. The check is bound to the accepted proposal's content and the build lane.
- Problems are triaged the same day (due by midnight Pacific). Improvements wait for the weekly review batch. Each agent may post at most 2 improvements per rolling 7 days.
- An accepted improvement is built by the agent that suggested it: accepted, building, built (switch off, tests passed, Cyber checked, screenshots posted), trial, then kept or dropped. Kept only if the named number moved the right way; before and after are recorded.
- Rejected cards are saved with the reason. A new card whose title, or whose named number, repeats a rejected one is flagged.
- After the fix runs, the doer posts the result. Accepted-and-worked cards are marked for the Shared Brain playbook and as AI Gym examples. `exportHook()` only lists them; it trains nothing.
- Nothing on the board pushes, merges, deploys, deletes or spends.

## Wallboard

`wallboardData()` returns flat rows with `kind`, `color`, status, owner, decider, doer, proposal and open-challenge counts, the needs-Elijah flag and trial values. Problems are `#e5484d`, improvements `#3b82f6`.

## Storage

The seeded cards are labelled as samples and excluded from export.

Before connecting any real writer, the writer boundary must derive the actor from authenticated credentials. The engine's actor argument alone does not authenticate anyone. There is currently no write endpoint.

No existing Supabase table fits (checked read-only on project `cqpxznsltheypxofbnif`: none of `hub_notes`, `hub_desk_messages`, `hub_audit_log`, `shared_brain_entries`, `hub_eval_runs` exist, and there is no proposals or board table). The board uses an in-memory store seeded with sample cards. A new table would need a Cyber review and Elijah's own card.
