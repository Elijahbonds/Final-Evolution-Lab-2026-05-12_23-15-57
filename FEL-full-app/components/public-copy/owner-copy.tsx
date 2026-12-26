// OwnerCopy — approved public-page copy with the owner's blanks drawn as visible [OWNER: …] markers (ONB-05). A server
// component: the copy is data (lib/creator/creatorCatalog.ts PUBLIC_PAGE_COPY), and a marker stays in the OWNER'S view of the page
// until the owner fills that blank.
//
// PublicCopy is what a page mounts (owner 2026-12-26, "Hide the unfinished sections"): copy that still holds a blank is not drawn for
// the public at all, and is drawn with its markers for the signed-in admin (lib/creator/publicSections.ts). OwnerCopy itself always
// draws the markers; tests/public-pages/unfinished-hidden.test.tsx holds the pages to PublicCopy.
import type { CopyPart } from '@/lib/creator/creatorCatalog';
import { copyFinished } from '@/lib/creator/publicSections';

export function OwnerCopy({ parts, className = '' }: { parts: readonly CopyPart[]; className?: string }) {
  return (
    <p className={className} data-public-copy>
      {parts.map((p, i) => (typeof p === 'string'
        ? <span key={i}>{p}</span>
        : (
          <mark key={i} data-owner-blank={p.owner}
            className="mx-0.5 rounded border border-dashed border-[#F5C518]/70 bg-[#F5C518]/10 px-1 py-0.5 font-mono text-[0.85em] text-[#F5C518]">
            {`[OWNER: ${p.owner}]`}
          </mark>
        )))}
    </p>
  );
}

/** The copy for this viewer: nothing while a blank is open and the viewer is the public; otherwise OwnerCopy, unchanged. */
export function PublicCopy({ parts, className = '', ownerView }: { parts: readonly CopyPart[]; className?: string; ownerView: boolean }) {
  if (!ownerView && !copyFinished(parts)) return null;
  return <OwnerCopy parts={parts} className={className} />;
}
