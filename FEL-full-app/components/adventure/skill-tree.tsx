'use client';

// Quality pass 16 (audit Phase 13: elemental skill trees; knob advSkills.trees, ships 0). The story's skill screen, opened from
// the pause screen. One tab per element; each tree's nodes in three steps, every node a real button that says its name, its
// cost and its state in words (OWNED / READY / LOCKED, never by colour alone); the picked node's description, and either the
// button that gets it or the plain reason it is not ready yet; the points left; and one "give all points back" with a confirm
// (free, any time: a choice here can always be undone). By pointer, like the rebinding screen: a pad press on the pause screen
// resumes the game. The node names are drafts until the owner names them, and the screen says so.
//
// SkillTreeScreen is the view (plain props, so a test renders every state); SkillTreeEntry is what the pause screen mounts:
// nothing at all while the switch is off or no story is bound.

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Chip, SegmentedTabs } from '@/components/ui/fel';
import { TYPE } from '@/lib/design/type';
import { ELEMENTS, type Element } from '@/lib/babylon/adventure/contracts';
import { blockLine, pointsLeft, skillStatus, spentInTree, spentPoints, type SkillBook, type SkillStatus } from '@/lib/babylon/adventure/skills/progress';
import { skillStory, type SkillSnapshot } from '@/lib/babylon/adventure/skills/resolver';
import { skillTreesOn } from '@/lib/babylon/adventure/skills/switches';
import { ELEMENT_LABEL, LINE_LABEL, SKILL_NAMES_ARE_DRAFT, SKILL_NODES, SKILL_TREES, type SkillNode } from '@/lib/babylon/adventure/skills/trees';

const STATUS_WORD: Record<SkillStatus, string> = { owned: 'OWNED', available: 'READY', locked: 'LOCKED' };
const STATUS_CLASS: Record<SkillStatus, string> = {
  owned: 'border-fel-emerald/60 bg-fel-emerald/15 text-white',
  available: 'border-fel-cyan/70 bg-fel-cyan/10 text-white',
  locked: 'border-fel-wire-15 bg-white/[0.04] text-fel-white-60',
};
const points = (n: number): string => `${n} ${n === 1 ? 'point' : 'points'}`;

export interface SkillTreeScreenProps {
  book: SkillBook;
  partnerElement: Element | null;
  onBuy: (id: string) => void;
  onRefundAll: () => void;
  onClose: () => void;
  /** The tab, the picked node and the confirm it opens on (a test's seam; a player starts on their partner's tree). */
  initialElement?: Element;
  initialNodeId?: string | null;
  initialConfirm?: boolean;
}

export function SkillTreeScreen({ book, partnerElement, onBuy, onRefundAll, onClose, initialElement, initialNodeId = null, initialConfirm = false }: SkillTreeScreenProps) {
  const [element, setElement] = useState<Element>(initialElement ?? partnerElement ?? book.open[0] ?? ELEMENTS[0]);
  const [picked, setPicked] = useState<string | null>(initialNodeId);
  const [confirm, setConfirm] = useState(initialConfirm);
  const tree = SKILL_TREES[element];
  const left = pointsLeft(book.earned, book.owned);
  const spent = spentPoints(book.owned);
  const open = book.open.includes(element);
  const node: SkillNode | null = picked ? SKILL_NODES.get(picked) ?? null : null;
  const shown = node && node.element === element ? node : null;
  const shownStatus = shown ? skillStatus(book, shown.id) : null;
  const why = shown ? blockLine(book, shown) : null;
  return (
    <div className="absolute inset-0 z-30 flex items-start justify-center overflow-y-auto bg-fel-backdrop-80 p-3 sm:items-center" role="dialog" aria-modal="true" aria-label="Skill trees" data-testid="skill-tree">
      <div className="w-full max-w-xl space-y-3 rounded-2xl border border-fel-wire-15 bg-fel-backdrop-80 p-4 font-sans text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={TYPE.heading}>Skills</h2>
          <div className="flex flex-wrap items-center gap-2">
            {SKILL_NAMES_ARE_DRAFT && <Chip tone="warning" testId="skill-draft">Draft names</Chip>}
            <Chip tone={left > 0 ? 'accent' : 'neutral'} testId="skill-points-left">{points(left)} left</Chip>
          </div>
        </div>
        <p className={`${TYPE.small} text-fel-white-70`} data-testid="skill-points-line">
          You have earned {points(book.earned)} from levels, chapters, restored bosses and your partner bond. {spent > 0 ? `${points(spent)} spent.` : 'None spent yet.'}
        </p>
        <div className="-mx-1 overflow-x-auto px-1 pb-1">
          <SegmentedTabs label="Element" idBase="skill-el" value={element}
            items={ELEMENTS.map((e) => ({ id: e, label: ELEMENT_LABEL[e] }))}
            onChange={(id) => { setElement(id as Element); setPicked(null); }} />
        </div>
        <div role="tabpanel" aria-labelledby={`skill-el-${element}`} className="space-y-3" data-testid={`skill-panel-${element}`}>
          <p className={`${TYPE.small} text-fel-white-70`} data-testid="skill-tree-line">
            {open
              ? `${tree.label} tree: ${points(spentInTree(book.owned, element))} spent here.${partnerElement === element ? ' This is your partner element, so its guard and focus skills work for you.' : ''}`
              : `The ${tree.label} tree is closed for now. Learn a ${element} cast in the story, or travel with a ${element} partner, to open it. You can still read it.`}
          </p>
          {([1, 2, 3] as const).map((tier) => (
            <div key={tier}>
              <p className={`${TYPE.label} mb-1 text-fel-white-50`}>Step {tier}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {tree.nodes.filter((n) => n.tier === tier).map((n) => {
                  const st = skillStatus(book, n.id);
                  const on = picked === n.id;
                  return (
                    <button key={n.id} type="button" data-testid={`skill-node-${n.id}`} data-status={st} aria-pressed={on}
                      aria-label={`${n.name}. ${LINE_LABEL[n.line]} skill. Costs ${points(n.cost)}. ${STATUS_WORD[st].toLowerCase()}. ${n.description}`}
                      onClick={(e) => { e.currentTarget.blur(); setPicked(n.id); setConfirm(false); }}
                      className={`min-h-[56px] rounded-xl border px-2 py-1.5 text-left ${STATUS_CLASS[st]} ${on ? 'ring-2 ring-white' : ''}`}>
                      <span className="block text-[14px] font-bold leading-tight">{n.name}</span>
                      <span className="block text-[12px] font-semibold uppercase tracking-[0.08em] text-fel-white-70">{LINE_LABEL[n.line]} · {n.cost} · {STATUS_WORD[st]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="min-h-[96px] rounded-xl border border-fel-wire-10 bg-white/[0.04] p-3" aria-live="polite" data-testid="skill-detail">
          {shown && shownStatus ? (
            <div className="space-y-2">
              <p className="text-base font-bold">{shown.name} <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-fel-white-60">· {STATUS_WORD[shownStatus]}</span></p>
              <p className={`${TYPE.body} text-fel-white-85`}>{shown.description}</p>
              {shownStatus === 'available' && (
                <button type="button" data-testid="skill-buy" onClick={(e) => { e.currentTarget.blur(); onBuy(shown.id); }}
                  className="min-h-[44px] w-full rounded-xl bg-fel-cyan px-4 font-bold text-black">Get it for {points(shown.cost)}</button>
              )}
              {shownStatus === 'owned' && <p className={`${TYPE.small} text-fel-emerald`} data-testid="skill-owned-line">You have this skill.</p>}
              {shownStatus === 'locked' && why && <p className={`${TYPE.small} text-fel-gold`} data-testid="skill-why">{why}</p>}
            </div>
          ) : (
            <p className={`${TYPE.small} text-fel-white-60`}>Tap a skill to read what it does.</p>
          )}
        </div>
        {confirm ? (
          <div className="space-y-2 rounded-xl border border-fel-gold/50 bg-fel-gold/10 p-3" role="alertdialog" aria-label="Give all points back" data-testid="skill-refund-confirm">
            <p className={TYPE.small}>Give back all {points(spent)}? Every skill is put back and every point is yours to spend again. It costs nothing.</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <button type="button" data-testid="skill-refund-yes" onClick={(e) => { e.currentTarget.blur(); setConfirm(false); setPicked(null); onRefundAll(); }}
                className="min-h-[44px] flex-1 rounded-xl bg-fel-gold px-4 font-bold text-black">Yes, give them back</button>
              <button type="button" data-testid="skill-refund-no" onClick={(e) => { e.currentTarget.blur(); setConfirm(false); }}
                className="min-h-[44px] flex-1 rounded-xl border border-fel-wire-25 px-4 font-bold text-fel-white-90">Keep my skills</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            {spent > 0 && (
              <button type="button" data-testid="skill-refund" onClick={(e) => { e.currentTarget.blur(); setConfirm(true); }}
                className="min-h-[44px] flex-1 rounded-xl border border-fel-wire-25 px-4 font-bold text-fel-white-90">Give all points back</button>
            )}
            <button type="button" data-testid="skill-close" onClick={(e) => { e.currentTarget.blur(); onClose(); }}
              className="min-h-[44px] flex-1 rounded-xl bg-fel-wash-15 px-4 font-bold text-white">Back to pause</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** What the entry shows for a snapshot: nothing (off or unbound), the button, or the screen. Pure, for the test. */
export function skillEntryView(on: boolean, snap: Pick<SkillSnapshot, 'bound'>, open: boolean): 'none' | 'button' | 'screen' {
  return !on || !snap.bound ? 'none' : open ? 'screen' : 'button';
}

/** The pause screen's one line: the SKILLS button, and the screen it opens. Renders nothing while advSkills.trees is 0. */
export function SkillTreeEntry({ initialOpen = false, forceOn }: { initialOpen?: boolean; forceOn?: boolean }) {
  const snap = useSyncExternalStore(skillStory.subscribe, skillStory.getSnapshot, skillStory.getServerSnapshot);
  // read after mount (the feel panel lives in the browser), like the title card's switch
  const [on, setOn] = useState(forceOn ?? false);
  const [open, setOpen] = useState(initialOpen);
  useEffect(() => { if (forceOn === undefined) setOn(skillTreesOn()); }, [forceOn]);
  useEffect(() => { if (on) skillStory.refresh(); }, [on, open]);
  const view = skillEntryView(on, snap, open);
  if (view === 'none') return null;
  if (view === 'button') {
    const left = pointsLeft(snap.earned, snap.owned);
    return (
      <button type="button" data-testid="adventure-skills-open" onClick={(e) => { e.currentTarget.blur(); setOpen(true); }}
        className="min-h-[44px] rounded bg-fel-wash-10 px-4 py-1 font-bold">
        SKILLS{left > 0 ? ` · ${points(left).toUpperCase()} TO SPEND` : ''}
      </button>
    );
  }
  return (
    <SkillTreeScreen book={snap} partnerElement={snap.partnerElement}
      onBuy={(id) => { skillStory.buy(id); }} onRefundAll={() => { skillStory.refundAll(); }} onClose={() => setOpen(false)} />
  );
}
