import type { Card, Evidence } from '@/lib/hub/problemBoard/types';
import { IMPROVEMENT_COLOR, PROBLEM_COLOR, hasValidCyberCheck, hasValidElijahApproval, needsElijahFor, proposalContentHash, proposalNeedsElijah, wallboardData } from '@/lib/hub/problemBoard/engine';
import { Title } from '@/components/ui/fel/title';

/** The Hub board view: Problems and Improvements side by side, each in its own colour. */

const STATUS_LABEL: Record<string, string> = {
  open: 'Open, triage today',
  weekly_review: 'Waiting for weekly review',
  accepted: 'Accepted',
  building: 'Building',
  built: 'Built (switch off)',
  trial: 'Trial',
  kept: 'Kept',
  dropped: 'Dropped',
  resolved: 'Resolved',
  rejected: 'Rejected',
};

const TOUCH_LABEL: Record<string, string> = {
  ships: 'ships', deletes: 'deletes', spends: 'spends money', merges: 'merges', rule_change: 'changes a rule',
  adds_db_table: 'adds a database table', live_site: 'live site', mac_mini: 'Mac Mini', security: 'security', none: 'no standing rule',
};

const IMPROVEMENT_STEPS = ['accepted', 'building', 'built', 'trial', 'kept'] as const;

function when(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' PT';
}

function EvidenceList({ items }: { items: readonly Evidence[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="mt-1 space-y-0.5 text-xs text-zinc-400">
      {items.map((e, i) => (
        <li key={i}>
          <span className="rounded bg-zinc-800 px-1 py-0.5 text-[12px] uppercase tracking-wide text-zinc-300">{e.kind.replace('_', ' ')}</span>{' '}
          {e.ref}{e.note ? <span className="text-zinc-300"> ({e.note})</span> : null}
        </li>
      ))}
    </ul>
  );
}

function ImprovementTrack({ status }: { status: string }) {
  const end = status === 'dropped' ? 'dropped' : 'kept';
  const steps = [...IMPROVEMENT_STEPS.slice(0, 4), end];
  const idx = steps.indexOf(status as (typeof steps)[number]);
  return (
    <ol className="mt-2 flex flex-wrap gap-1 text-xs" aria-label="Improvement build steps">
      {steps.map((s, i) => (
        <li key={s} className={`rounded px-1.5 py-0.5 ${i <= idx && idx >= 0 ? 'text-black' : 'bg-zinc-800 text-zinc-300'}`}
          style={i <= idx && idx >= 0 ? { background: IMPROVEMENT_COLOR } : undefined}>
          {STATUS_LABEL[s] ?? s}
        </li>
      ))}
    </ol>
  );
}

function CardView({ card }: { card: Card }) {
  const color = card.kind === 'problem' ? PROBLEM_COLOR : IMPROVEMENT_COLOR;
  return (
    <article data-card-id={card.id} data-kind={card.kind} className="min-w-0 break-words rounded-xl border border-zinc-800 bg-zinc-900/80 p-4 shadow"
      style={{ borderLeft: `5px solid ${color}` }}>
      <header className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm text-zinc-300">{card.id}</span>
        <span className="rounded px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-black" style={{ background: color }}>
          {card.kind === 'problem' ? 'Problem' : 'Improvement'}
        </span>
        <span className="rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-200">{STATUS_LABEL[card.status] ?? card.status}</span>
        {card.sample && <span className="rounded border border-amber-400/50 px-2 py-0.5 text-xs font-semibold text-amber-200">Sample</span>}
        {card.duplicateOf.length > 0 && (
          <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-300">
            Duplicate of rejected {card.duplicateOf.map((d) => `${d.rejectedCardId} (${d.matchedOn})`).join(', ')}
          </span>
        )}
      </header>
      <h3 className="mt-2 text-base font-semibold text-zinc-50">{card.title}</h3>
      {card.detail && <p className="mt-1 text-sm text-zinc-400">{card.detail}</p>}

      <dl className="mt-2 mb-3 grid h-auto auto-rows-auto grid-cols-2 gap-x-4 gap-y-2 text-xs leading-5 text-zinc-300 sm:grid-cols-4">
        <div className="min-w-0 break-words"><dt className="text-zinc-300">Owner</dt><dd>{card.ownerId}</dd></div>
        <div className="min-w-0 break-words"><dt className="text-zinc-300">Decider</dt><dd>{card.decider === 'pm' ? 'PM' : 'Cyber'} <span className="text-zinc-300">({card.area})</span></dd></div>
        <div className="min-w-0 break-words"><dt className="text-zinc-300">Doer</dt><dd>{card.doerId ?? 'Set when accepted'}</dd></div>
        <div className="min-w-0 break-words"><dt className="text-zinc-300">{card.review === 'same_day' ? 'Triage by' : 'Weekly review by'}</dt><dd>{when(card.reviewDue)}</dd></div>
      </dl>

      {card.kind === 'problem' && card.blocks && (
        <p className="mt-3 text-sm leading-5 text-zinc-300"><span className="text-zinc-300">Blocks: </span>{card.blocks}</p>
      )}
      {card.kind === 'improvement' && card.metric && (
        <p className="mt-2 text-sm text-zinc-300">
          <span className="text-zinc-300">Number it would move: </span>
          <span className="font-semibold" style={{ color: IMPROVEMENT_COLOR }}>{card.metric.name}</span>
          {card.metric.unit ? ` (${card.metric.unit}, ${card.metric.betterWhen} is better)` : ` (${card.metric.betterWhen} is better)`}
          {card.cost ? <span className="text-zinc-400"> · Cost: {card.cost}</span> : null}
        </p>
      )}
      <div className="mt-1"><span className="text-xs text-zinc-300">Evidence</span><EvidenceList items={card.evidence} /></div>

      {card.kind === 'improvement' && <ImprovementTrack status={card.status} />}
      {card.kind === 'improvement' && card.build.lane && (
        <p className="mt-1 text-xs text-zinc-400">
          Build lane {card.build.lane}
          {card.build.switchOff ? ' · switch off' : ''}{card.build.testsPassed ? ' · tests passed' : ''}{hasValidCyberCheck(card) ? ' · Cyber checked' : ''}
          {card.build.screenshots.length ? ` · screenshots: ${card.build.screenshots.join(', ')}` : ''}
        </p>
      )}
      {card.kind === 'improvement' && card.trial.before !== undefined && (
        <p className="mt-1 text-xs text-zinc-300">
          Trial {card.metric?.name}: before {card.trial.before}{card.trial.after !== undefined ? `, after ${card.trial.after}` : ''}
          {card.trial.moved !== undefined ? (card.trial.moved ? ' · number moved' : ' · number did not move') : ''}
        </p>
      )}

      <section className="mt-3">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">Proposals {card.proposals.length}/3</h4>
        {card.proposals.length === 0 && <p className="mt-1 text-xs text-zinc-300">No proposals yet.</p>}
        <ul className="mt-1 space-y-2">
          {card.proposals.map((p) => {
            const challenges = card.challenges.filter((c) => c.proposalId === p.id);
            const open = challenges.filter((c) => c.status === 'open').length;
            const approvalReasons = needsElijahFor(p.touches);
            const changedAfterAcceptance = p.id === card.acceptedProposalId && card.acceptedContentHash !== proposalContentHash(card, p);
            return (
              <li key={p.id} data-proposal-id={p.id} className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono text-zinc-400">{p.id}</span>
                  <span className="text-zinc-400">by {p.authorId}</span>
                  <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-200">{p.status}</span>
                  <span className="text-zinc-400">doer {p.doerId}</span>
                  {(proposalNeedsElijah(p) || changedAfterAcceptance) && (
                    <span className="rounded bg-fuchsia-500/20 px-1.5 py-0.5 font-semibold text-fuchsia-300">
                      {hasValidElijahApproval(card, p) ? 'Elijah approved' : 'Needs Elijah'}: {[...approvalReasons.map((r) => TOUCH_LABEL[r] ?? r), ...(changedAfterAcceptance ? ['changed after acceptance'] : [])].join(', ') || 'unknown touches'}
                    </span>
                  )}
                  {open > 0 && <span className="rounded bg-orange-500/20 px-1.5 py-0.5 font-semibold text-orange-300">Open challenge: cannot be accepted yet</span>}
                </div>
                <p className="mt-1 text-sm text-zinc-100">{p.change}</p>
                <p className="mt-1 text-xs text-zinc-400">Cost: {p.cost} · Risk: {p.risk} · Touches: {p.touches.map((t) => TOUCH_LABEL[t] ?? t).join(', ')}</p>
                <EvidenceList items={p.evidence} />
                {challenges.map((c) => (
                  <div key={c.id} data-challenge-id={c.id} className="mt-2 rounded border-l-2 border-orange-400 bg-orange-500/5 p-2 text-xs">
                    <div className="text-orange-300">Challenge {c.id} by {c.authorId} · {c.status}</div>
                    <div className="text-zinc-200">{c.reason}</div>
                    <EvidenceList items={c.evidence} />
                    {c.answer && <div className="mt-1 text-zinc-400">Answered by {c.answer.byId}: {c.answer.text}</div>}
                  </div>
                ))}
              </li>
            );
          })}
        </ul>
      </section>

      {card.rejection && (
        <p className="mt-3 rounded bg-zinc-800/60 p-2 text-xs text-zinc-300">Rejected by {card.rejection.byId}: {card.rejection.reason}</p>
      )}
      {card.result && (
        <p className="mt-3 rounded bg-zinc-800/60 p-2 text-xs text-zinc-300">
          Result from {card.result.byId}: {card.result.worked ? 'worked' : 'did not work'}. {card.result.summary}
        </p>
      )}
      {card.exportMarks.sharedBrainPlaybook && (
        <p className="mt-2 text-xs text-emerald-300">Marked for the Shared Brain playbook and as an AI Gym example.</p>
      )}
    </article>
  );
}

export function ProblemBoardView({ cards }: { cards: Card[] }) {
  const problems = cards.filter((c) => c.kind === 'problem');
  const improvements = cards.filter((c) => c.kind === 'improvement');
  const wb = wallboardData({ cards, events: [], seq: 0 });
  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-6 text-zinc-100 sm:px-8">
      <header className="mb-5">
        <Title kind="page">Problems &amp; Improvements board</Title>
        {cards.some((c) => c.sample) && (
          <p role="note" className="mt-3 rounded border border-amber-400/50 bg-amber-500/10 px-3 py-2 text-sm font-semibold text-amber-200">
            Sample data: the cards marked Sample are made-up examples. They are never exported to the Shared Brain playbook or the AI Gym.
          </p>
        )}
        <p className="mt-1 text-sm text-zinc-400">
          Agents post problems and improvement ideas here, propose fixes to each other, and challenge with evidence.
          One owner, one decider and one doer per card. Anything that ships, deletes, spends, merges, adds a database table or changes a rule needs Elijah.
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <span className="rounded px-2 py-1 text-black" style={{ background: PROBLEM_COLOR }}>Problems {wb.counts.problems} · triaged same day</span>
          <span className="rounded px-2 py-1 text-black" style={{ background: IMPROVEMENT_COLOR }}>Improvements {wb.counts.improvements} · weekly review, 2 per agent per week</span>
          <span className="rounded bg-zinc-800 px-2 py-1">Needs Elijah {wb.counts.needsElijah}</span>
          <span className="rounded bg-zinc-800 px-2 py-1">Open challenges {wb.counts.openChallenges}</span>
        </div>
      </header>
      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="problems-heading">
          <h2 id="problems-heading" className="mb-3 border-b pb-1 text-lg font-semibold" style={{ borderColor: PROBLEM_COLOR, color: PROBLEM_COLOR }}>Problems</h2>
          <div className="space-y-4">{problems.map((c) => <CardView key={c.id} card={c} />)}</div>
        </section>
        <section aria-labelledby="improvements-heading">
          <h2 id="improvements-heading" className="mb-3 border-b pb-1 text-lg font-semibold" style={{ borderColor: IMPROVEMENT_COLOR, color: IMPROVEMENT_COLOR }}>Improvements</h2>
          <div className="space-y-4">{improvements.map((c) => <CardView key={c.id} card={c} />)}</div>
        </section>
      </div>
    </main>
  );
}
