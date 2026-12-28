/**
 * lib/crews/lines.ts — quality pass 20: every word the crew card shows. Product lines, not policy text. Drafts: not seen on a
 * screen and not approved by the owner yet.
 *
 * A crew is a squad or a team seen as a crew (docs/DESIGN-CREWS-SOCIAL.md §2): nothing here names a new kind of group, and
 * nothing here invites, messages or lists people.
 */

export const CREW_COPY = {
  title: 'Crew',
  members: (n: number): string => `${n} ${n === 1 ? 'member' : 'members'}`,
  home: 'Home',
  noHome: 'No home place picked yet.',
  homeFromTeam: 'From the home court this group already has.',
  standing: 'Crew standing',
  /** The standing is the local player's own step at the home place: no other member's is known to this device. */
  standingOne: (of: number): string => (of <= 1 ? 'Counted from your games on this device.' : `Counted from your games on this device: 1 of ${of} members.`),
  standingOff: 'Crew standing is not counted yet.',
  standingNoHome: 'Pick a home place to see how well it knows you.',
  rivals: 'Crew rivals',
  noRivals: 'No crew rival yet. A city rival turns up after a few close games.',
  rivalAtHome: 'Plays at your home place.',
  rematch: (venue: string): string => (venue ? `Rematch at ${venue}` : 'Rematch'),
  look: 'Crew look',
  lookHow: 'Pick a colour, an emblem and a home place. Nothing is typed.',
  colour: 'Colour',
  emblem: 'Emblem',
  homePick: 'Home place',
  homeNone: 'None',
  reset: 'Back to the group look',
  onDevice: 'The crew look and standing are kept on this device only. Other members do not see them.',
} as const;

/** Every fixed line, for the wording sweep. */
export function allCrewLines(): string[] {
  const fixed: string[] = [];
  for (const v of Object.values(CREW_COPY)) if (typeof v === 'string') fixed.push(v);
  return [
    ...fixed, CREW_COPY.members(1), CREW_COPY.members(5), CREW_COPY.standingOne(1), CREW_COPY.standingOne(5),
    CREW_COPY.rematch(''), CREW_COPY.rematch('The Commons Courts'),
  ];
}
