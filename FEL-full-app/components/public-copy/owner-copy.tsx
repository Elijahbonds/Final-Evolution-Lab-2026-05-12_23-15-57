// OwnerCopy — approved public-page copy with the owner's blanks drawn as visible [OWNER: …] markers (ONB-05). A server
// component: the copy is data (lib/creator/creatorCatalog.ts PUBLIC_PAGE_COPY), and a marker stays in the OWNER'S view of the page
// until the owner fills that blank.
//
// PublicCopy is what a page mounts (owner 2026-12-26, "Hide the unfinished sections", then "Hide only the sentence with the blank"):
// the public is shown the finished sentences of a paragraph and not the ones that still hold a blank; the signed-in admin is shown
// all of it with its markers (lib/creator/publicSections.ts). OwnerCopy itself always
// draws the markers; tests/public-pages/unfinished-hidden.test.tsx holds the pages to PublicCopy.
import type { CopyPart } from '@/lib/creator/creatorCatalog';
import { copyWhollyPublic, publicCopyText } from '@/lib/creator/publicSections';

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

/**
 * The copy for this viewer. The owner (the signed-in admin): OwnerCopy, every marker, unchanged. The public: finished copy unchanged;
 * copy with a blank open, only its finished sentences (owner 2026-12-26, "Hide only the sentence with the blank"); nothing at all
 * when no sentence is finished. A sentence the owner holds until it is rewritten (publicSections.ts OWNER_HELD_SENTENCES) counts as
 * not finished for the public.
 */
export function PublicCopy({ parts, className = '', ownerView }: { parts: readonly CopyPart[]; className?: string; ownerView: boolean }) {
  if (ownerView || copyWhollyPublic(parts)) return <OwnerCopy parts={parts} className={className} />;
  const text = publicCopyText(parts);
  if (!text) return null;
  return <OwnerCopy parts={[text]} className={className} />;
}
