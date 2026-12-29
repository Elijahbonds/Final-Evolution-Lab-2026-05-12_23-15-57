/**
 * lib/babylon/agents/agentKeys.ts — reaching a body without a mouse. Pure: a key event in, an intention out. No
 * Babylon, no DOM, no scene.
 *
 * WHY NOT THE ARROW KEYS. Both cameras in this scene already own them. The Venice walk camera binds
 * `keysUp = [87, 38]` — W *and* ArrowUp — and WASD with it (lib/adventure/venice/protoScene.ts), and the yard's own
 * ArcRotateCamera takes the arrows through `attachControl`. Binding focus movement to an arrow would move the cursor
 * AND swing the camera on the same press: the reader loses their place and their view at once. Measured in the
 * source, not assumed from Babylon's defaults, and confirmed on the running page by the probe, which presses the
 * movement key and requires the camera's own angles not to budge.
 *
 * So: `j` and `k` move the cursor, Enter commits the camera to it, Escape goes back to the whole yard.
 *
 * BROWSING IS NOT TRAVELLING. `j`/`k` move the cursor and say who is under it; they do not fly the camera. Reading
 * down thirty agents should not mean thirty camera flights, and for anyone listening to this rather than looking at
 * it, a camera move is noise. Enter is the one that travels. That split is the whole accessibility of this: the
 * roster becomes readable without the 3D view having to keep up.
 */

/** What a key press means here. Null for every key that is not ours — most of them. */
export type YardKeyAction = 'next' | 'prev' | 'focus' | 'clear';

/** Keys we claim, and nothing else. Deliberately tiny: an unexpected key must do nothing, not something. */
const NEXT = new Set(['j', 'J']);
const PREV = new Set(['k', 'K']);

/** Element shapes a key press belongs to rather than to us. */
const TYPING = /^(input|textarea|select)$/i;

export interface KeyLike {
  readonly key: string;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
  readonly target?: { readonly tagName?: string; readonly isContentEditable?: boolean } | null;
}

/**
 * What this press means, or null to leave it alone.
 *
 * A held modifier is never ours: Cmd-K, Ctrl-J and the browser's own shortcuts must keep working, and a view that
 * swallowed them would be a bug the owner met once and then stopped using the view.
 */
export function yardKeyAction(e: KeyLike): YardKeyAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const tag = e.target?.tagName;
  if ((tag && TYPING.test(tag)) || e.target?.isContentEditable) return null;   // someone is typing
  if (NEXT.has(e.key)) return 'next';
  if (PREV.has(e.key)) return 'prev';
  if (e.key === 'Enter') return 'focus';
  if (e.key === 'Escape') return 'clear';
  return null;
}

/**
 * Move the cursor through `ids`, wrapping at both ends.
 *
 * `current` not being in the list is an ordinary event, not an error: an agent can leave the roster on any refresh
 * while the cursor still names it. That starts again from the end the reader was heading towards, rather than
 * throwing or quietly doing nothing.
 */
export function stepFocus(ids: readonly string[], current: string | null, delta: 1 | -1): string | null {
  if (ids.length === 0) return null;
  const at = current === null ? -1 : ids.indexOf(current);
  if (at === -1) return delta === 1 ? ids[0] : ids[ids.length - 1];
  const next = (at + delta + ids.length) % ids.length;
  return ids[next];
}

/** The least a row needs for someone to know who they are on. */
export interface Announceable {
  readonly name: string;
  readonly state: string;
  readonly line?: string;
  readonly age?: string;
}

/**
 * What gets read aloud. Name first, because that is what is being answered; then the state, then whatever the row
 * says about it. Written as one spoken sentence, not as a row of fields.
 */
export function announce(row: Announceable | null, at?: { readonly index: number; readonly of: number }): string {
  if (!row) return 'nobody selected';
  const where = at ? `${at.index + 1} of ${at.of}, ` : '';
  const tail = [row.line, row.age].filter((s) => s && s.length > 0).join(', ');
  return `${where}${row.name}, ${row.state}${tail ? `, ${tail}` : ''}`;
}
