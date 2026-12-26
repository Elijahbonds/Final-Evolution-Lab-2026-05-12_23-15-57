// What the PUBLIC is shown of an unfinished page (owner 2026-12-26: "Hide the unfinished sections").
//
// /team, /work-with-us, /press and /media-kit drew the owner's open blanks in plain sight: yellow [OWNER: …] markers in the approved copy,
// a red "EXAMPLE — draft rate pending…" bar across the top, red EXAMPLE / Unconfirmed badges, example prices and "pending confirmation"
// lines. That was the 2026-10-16 call ("PLACEHOLDER copy … LEAVE AS IS"); this one replaces it. A section that still holds a blank is
// not drawn for the public; the signed-in admin sees every page exactly as before, markers and all, so the owner can find what is left.
//
// Nothing is deleted or rewritten: lib/creator/creatorCatalog.ts keeps every word and every flag, and the rule here only READS them, so
// a section comes back by itself the moment its blank is filled. No words are invented for a hidden section (each page still has
// finished content of its own). Pure: the pages and the tests call the same functions.
import { ownerBlanks, type CopyPart, type CreatorProfile, type MediaKit } from './creatorCatalog';

/**
 * Who sees the owner's markers: the same rule as the admin pages (lib/admin/requireAdmin.ts: role === 'admin' and nothing else).
 * A signed-out visitor, a player and a coach are the public.
 */
export function seesOwnerMarks(viewer: { role?: string | null } | null | undefined): boolean {
  return viewer?.role === 'admin';
}

/** Is this approved copy finished (no blank left in it)? */
export function copyFinished(parts: readonly CopyPart[]): boolean {
  return ownerBlanks(parts).length === 0;
}

/** A line the catalog holds until the owner writes the real one ("… pending confirmation.", an empty line). */
export function linePending(text: string | null | undefined): boolean {
  const t = (text ?? '').trim();
  return t === '' || /\bpending confirmation\b/i.test(t) || /\bplaceholder\b/i.test(t);
}

export interface MediaKitShown {
  /** The profile's bio line (the name, the photo and Inquire are always drawn). */
  bio: boolean;
  highlights: boolean;
  partners: boolean;
  /** The packages to draw; none = the section is not drawn. */
  packages: MediaKit['packages'];
}

/** The media kit's sections for this viewer. The owner's view is everything, as the page drew it before. (The audience numbers are
 *  the page's own older rule and stay with it: hidden from everyone while they are a fixture, TRY-AGE-PLACEHOLDER-1.) */
export function mediaKitShown(kit: MediaKit, profile: CreatorProfile | undefined, owner: boolean): MediaKitShown {
  if (owner) return { bio: true, highlights: true, partners: true, packages: kit.packages };
  return {
    bio: !linePending(profile?.bio),
    highlights: !kit.highlightsArePlaceholder && kit.highlights.some((h) => !linePending(h)),
    partners: kit.partnersConfirmed && kit.pastPartners.length > 0,
    packages: kit.packages.filter((p) => !p.priceIsExample),
  };
}
