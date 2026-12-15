// finish-p10 (NEX-07): the document's two primitives, in a leaf with no imports. doc.ts re-exports both (every caller keeps
// importing them from './doc'); scripts.ts takes them from here, so the script interpreter's value-import graph is
// interpreter → scripts → this file, and never reaches doc.ts (which now sanitises a project's modes through modeDef.ts).
// Moved verbatim from doc.ts.

let idCounter = 0;
/** A short id, unique within a session and very likely across them. */
export function newId(prefix: string): string {
  idCounter = (idCounter + 1) % 1_679_616;
  const rand = typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
    ? Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join('')
    : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  return `${prefix}_${rand.slice(0, 8)}${idCounter.toString(36)}`;
}

export function clampNum(x: unknown, lo: number, hi: number, dflt: number): number {
  const n = typeof x === 'number' ? x : Number.NaN;
  if (!Number.isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, n));
}
