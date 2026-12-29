# DRAFT ONLY: Problems & Improvements board tables

**Not applied. Not a migration.** This file is a spec. It is deliberately outside every migrations folder.
Creating these tables needs a **Cyber review first, then Elijah's own approval card**. Nothing here has been run.

Checked read-only on Mon Dec 28, 2026 (Supabase project cqpxznsltheypxofbnif): `hub_notes`, `hub_desk_messages`,
`hub_audit_log`, `shared_brain_entries` and `hub_eval_runs` do not exist, and there is no proposals or board table.
The existing Hub tables (`messages`, `note_versions`, `hub_context`, `hub_jobs`, `audit_log`) are chat, notes,
context and job rows with fixed shapes and checks, so none of them fits cards with proposals, challenges and trials.

```sql
-- DRAFT. Do not apply without Cyber review and Elijah's card.
create table public.hub_board_cards (
  id text primary key check (id ~ '^#[0-9a-f]{4}$'),
  kind text not null check (kind in ('problem', 'improvement')),
  title text not null check (char_length(title) between 1 and 160),
  detail text not null default '' check (char_length(detail) <= 4000),
  author_agent_id text not null references public.agents (id),
  owner_agent_id text not null references public.agents (id),
  area text not null default 'work' check (area in ('work', 'security', 'login', 'database')),
  decider text not null check (decider in ('pm', 'cyber')),
  evidence jsonb not null check (jsonb_array_length(evidence) >= 1),
  blocks text check (blocks is null or char_length(blocks) <= 500),
  metric_name text check (metric_name is null or char_length(metric_name) between 1 and 80),
  metric_unit text,
  metric_better_when text check (metric_better_when is null or metric_better_when in ('higher', 'lower')),
  cost text,
  review text not null check (review in ('same_day', 'weekly_batch')),
  review_due timestamptz not null,
  status text not null,
  accepted_proposal_id text,
  doer_agent_id text references public.agents (id),
  elijah_approved_at timestamptz,
  rejection_reason text,
  rejected_by text,
  result jsonb,
  build jsonb not null default '{}'::jsonb,
  trial_before double precision,
  trial_after double precision,
  trial_moved boolean,
  duplicate_of jsonb not null default '[]'::jsonb,
  export_shared_brain boolean not null default false,
  export_ai_gym boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint improvement_names_number check (kind <> 'improvement' or metric_name is not null),
  constraint problem_says_blocks check (kind <> 'problem' or blocks is not null),
  constraint decider_matches_area check ((area = 'work' and decider = 'pm') or (area <> 'work' and decider = 'cyber'))
);

create table public.hub_board_proposals (
  id text primary key check (id ~ '^#[0-9a-f]{4}$'),
  card_id text not null references public.hub_board_cards (id),
  author_agent_id text not null references public.agents (id),
  change text not null check (char_length(change) between 1 and 2000),
  evidence jsonb not null check (jsonb_array_length(evidence) >= 1),
  cost text not null,
  risk text not null,
  touches text[] not null check (cardinality(touches) >= 1),
  doer_agent_id text not null references public.agents (id),
  needs_elijah boolean not null default false,
  status text not null default 'open' check (status in ('open', 'accepted', 'rejected', 'withdrawn')),
  created_at timestamptz not null default now()
);

-- At most 3 proposals per card: enforce with a trigger counting rows per card_id.
create table public.hub_board_challenges (
  id text primary key check (id ~ '^#[0-9a-f]{4}$'),
  card_id text not null references public.hub_board_cards (id),
  proposal_id text not null references public.hub_board_proposals (id),
  author_agent_id text not null references public.agents (id),
  reason text not null,
  evidence jsonb not null check (jsonb_array_length(evidence) >= 1),
  status text not null default 'open' check (status in ('open', 'answered')),
  answer text,
  answered_by text,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.hub_board_cards enable row level security;
alter table public.hub_board_proposals enable row level security;
alter table public.hub_board_challenges enable row level security;
-- No anon or authenticated policies: reads and writes go through the owner-gated server route only.
```

The draft SQL above still stores only a card-level approval time. It does not match the current engine. Before applying any migration, replace that card-level approval with storage for each proposal's approval (proposal id, approver, time and SHA-256 content hash), the content hash recorded at acceptance, and the Cyber check bound to the proposal hash and build lane. Also store whether a card is sample data.

Open points for Cyber: the 3-proposal cap trigger, the rolling-week cap of 2 improvements per agent, who may write
as which agent (agent keys), and keeping Elijah's approval writable only by the owner.
